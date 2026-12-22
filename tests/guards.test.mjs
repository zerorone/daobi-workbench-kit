import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import test, { after } from 'node:test'
import * as ts from 'typescript/ast'
import { API } from 'typescript/sync'
import { parse } from 'vue/compiler-sfc'

const ROOT = resolve(import.meta.dirname, '..')
const SRC_ROOT = join(ROOT, 'src')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const PEER_DEPS = new Set(Object.keys(pkg.peerDependencies ?? {}))
const parser = new API()
after(() => parser.close())

test('共享包保持零直接运行时依赖，不要求安装 Less', () => {
  assert.deepEqual(Object.keys(pkg.dependencies ?? {}), [])
  for (const section of ['devDependencies', 'peerDependencies', 'optionalDependencies']) {
    assert.equal(pkg[section]?.less, undefined, section)
  }
})

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function collectImports(source, file = 'sample.ts') {
  if (file.endsWith('.vue')) {
    const { descriptor, errors } = parse(source, { filename: file })
    assert.deepEqual(errors, [], file)
    source = [descriptor.script, descriptor.scriptSetup].map(script => script?.content).join('\n')
  }
  const specs = []
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) specs.push(node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && ts.isImportExpression(node.expression)) {
      const [target] = node.arguments
      assert.ok(target && ts.isStringLiteralLikeNode(target), file + ' 动态导入必须使用固定路径')
      specs.push(target.text)
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specs.push(node.argument.literal.text)
    }
    node.forEachChild(visit)
  }
  using lease = parser.createSourceFile(file, source, { scriptKind: file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS })
  visit(lease.sourceFile)
  return specs
}

test('依赖白名单同时检查静态、动态和类型导入，拒绝未声明包与不可判定的模块名', () => {
  const imports = [
    "import 'vue'", "const lazy = import('undeclared/sub')", 'export { x } from "./ok"',
    'type T = typeof import("@scope/pkg")', 'import(`@/private`)', "import(/* 异步 */ 'tdesign-vue-next/sub')",
  ]
  assert.deepEqual(collectImports(imports.join('\n')), ['vue', 'undeclared/sub', './ok', '@scope/pkg', '@/private', 'tdesign-vue-next/sub'])
  assert.throws(() => collectImports('import(name)'), /动态导入/)
  assert.throws(() => collectImports('import(`pkg/$' + '{name}`)'), /动态导入/)
})

function parseCssVarGraph(cssTexts) {
  const graph = new Map()
  const declRe = /(--[\w-]+)\s*:\s*([^;]+);/g
  const varRe = /var\(\s*(--[\w-]+)/g
  for (const text of cssTexts) {
    let m
    while ((m = declRe.exec(text))) {
      const name = m[1]
      const value = m[2]
      const refs = graph.get(name) ?? new Set()
      let vm
      while ((vm = varRe.exec(value))) {
        refs.add(vm[1])
      }
      graph.set(name, refs)
    }
  }
  return graph
}

function checkThemeContract(cssTexts) {
  const graph = parseCssVarGraph(cssTexts)
  const violations = []
  for (const [name, refs] of graph.entries()) {
    if (name.startsWith('--wb-')) {
      for (const ref of refs) {
        if (/^--(?:kh|sd|app)-/.test(ref)) {
          violations.push(`反向引用违规: ${name} -> ${ref}`)
        }
      }
    }
  }
  // DFS cycle detection
  const visiting = new Set()
  const visited = new Set()
  function dfs(node, trail) {
    if (visiting.has(node)) {
      violations.push(`CSS 变量成环: ${[...trail, node].join(' -> ')}`)
      return
    }
    if (visited.has(node)) return
    visiting.add(node)
    for (const next of graph.get(node) ?? []) {
      dfs(next, [...trail, node])
    }
    visiting.delete(node)
    visited.add(node)
  }
  for (const node of graph.keys()) dfs(node, [])
  return violations
}

test('依赖白名单：src 禁止 @/ 别名，外部 import 必须在 peerDependencies 中声明', () => {
  const codeFiles = walk(SRC_ROOT).filter((f) => /\.(ts|tsx|vue|mjs|js)$/.test(f))
  for (const file of codeFiles) {
    const rel = relative(ROOT, file)
    const text = readFileSync(file, 'utf8')
    for (const spec of collectImports(text, rel)) {
      assert.ok(!spec.startsWith('@/'), `${rel} 禁止使用应用别名: ${spec}`)
      assert.ok(!spec.startsWith('tdesign-vue-next/'), `${rel} 必须从 TDesign 顶层导入: ${spec}`)
      if (spec.startsWith('.') || spec.startsWith('/')) continue
      const pkgName = spec.startsWith('@')
        ? spec.split('/').slice(0, 2).join('/')
        : spec.split('/')[0]
      assert.ok(
        PEER_DEPS.has(pkgName),
        `${rel} 引入未在 peerDependencies 声明的包: ${pkgName} (${spec})`,
      )
    }
  }
})

function assertNoImplicitTDesignTags(rel, text) {
  assert.doesNotMatch(text, /<t-[a-z]/i, `${rel} 不得隐式使用全局 TDesign 组件，请显式导入或改用 slot`)
}

test('模板守卫：Vue SFC 禁止隐式使用任何全局 TDesign 标签', () => {
  const vueFiles = walk(SRC_ROOT).filter((f) => f.endsWith('.vue'))
  for (const file of vueFiles) {
    const rel = relative(ROOT, file)
    const text = readFileSync(file, 'utf8')
    assertNoImplicitTDesignTags(rel, text)
  }
  // 反例自检：除 icon/loading 外，任意隐式 <t-*> 全局标签均须拦截，显式 PascalCase 导入放行。
  for (const bad of ['<t-icon name="check" />', '<t-loading />', '<t-button>OK</t-button>', '<t-popup />']) {
    assert.throws(() => assertNoImplicitTDesignTags('src/example.vue', bad), /不得隐式使用全局 TDesign 组件/)
  }
  assertNoImplicitTDesignTags('src/example.vue', '<TPopup><TIcon :load-default-icons="false" /></TPopup>')
})

const heavyFontWeight = /font-weight\s*:\s*(?:[7-9]\d{2}|1000|bold(?:er)?)\b/i

test('样式守卫：全包禁止 700+ 重黑字重与界面 emoji/勾叉符号', () => {
  const styleFiles = walk(SRC_ROOT).filter((f) => /\.(css|less|vue)$/.test(f))
  for (const file of styleFiles) {
    const rel = relative(ROOT, file)
    const text = readFileSync(file, 'utf8')
    assert.doesNotMatch(
      text,
      heavyFontWeight,
      `${rel} 禁止使用 700+ 重黑字重`,
    )
    assert.doesNotMatch(
      text,
      /[\p{Extended_Pictographic}\u2713\u2714\u2717\u2718]/u,
      `${rel} 禁止使用 emoji 或勾叉符号`,
    )
  }
})

test('分皮肤守卫：sales 皮肤禁止教辅红色或旧绿色', () => {
  const salesSkin = readFileSync(join(SRC_ROOT, 'theme/skins/sales.css'), 'utf8')
  assert.doesNotMatch(salesSkin, /#(?:b42332|07c05f)\b/i, 'sales.css 不得包含 #b42332 或 #07c05f')
})

function assertDecoupledStyles(rel, text) {
  if (!/\.(css|less|vue|ts|tsx|mjs|js)$/.test(rel)) return
  assert.doesNotMatch(
    text,
    /var\(\s*--(?:sd|kh|app)-/,
    `${rel} 禁止右值引用应用旧变量 (--sd-*/--kh-*/--app-*)`,
  )
  if (rel.startsWith('src/components/') || rel.startsWith('src/primitives/') || rel.startsWith('src/styles/')) {
    assert.doesNotMatch(
      text,
      /var\(\s*--td-/,
      `${rel} 禁止组件/原语绕过 --wb-* 直接引用 --td-*`,
    )
    assert.doesNotMatch(
      text,
      /--(?:sd|kh|app)-[\w-]+\s*:/,
      `${rel} 禁止组件/原语声明应用旧变量`,
    )
  }
  if (rel.startsWith('src/styles/')) {
    assert.doesNotMatch(text, heavyFontWeight, rel + ' 禁止使用 700+ 重黑字重')
    assert.doesNotMatch(text, /@\//, rel + ' 禁止使用应用别名')
    assert.doesNotMatch(text, /var\(\s*--(?!wb-|logo-url\s*\))/, rel + ' 禁止引用非共享变量')
  }
}

test('样式解耦守卫：全包禁止右值引用旧前缀变量，组件、原语与迁入样式禁止引用 --td-* 或声明旧前缀变量', () => {
  for (const file of walk(SRC_ROOT)) {
    assertDecoupledStyles(relative(ROOT, file).split(sep).join('/'), readFileSync(file, 'utf8'))
  }
})

test('共享 Less 拒绝旧变量、TDesign 变量、应用别名和重黑字重', () => {
  const check = text => assertDecoupledStyles('src/styles/example.less', text)
  for (const prefix of ['sd', 'kh', 'app']) {
    assert.throws(() => check('color: var( --' + prefix + '-accent)'), /右值引用应用旧变量/)
  }
  assert.throws(() => check('color: var(--td-error-color, red)'), /直接引用 --td-/)
  assert.throws(() => check('background: var(--side-bar-bg-color)'), /非共享变量/)
  assert.throws(() => check('color: var(--weknora-faq-color, blue)'), /非共享变量/)
  assert.throws(() => check("@import (reference) '@/styles/demo.less'"), /应用别名/)
  assert.throws(() => check("mask-image: url('@/img/book.svg')"), /应用别名/)
  for (const weight of ['700', '850', '999', '1000', 'bold', 'bolder']) {
    assert.throws(() => check('font-weight: ' + weight), /700\+ 重黑字重/)
  }
  check('mask-image: var(--logo-url); font-weight: var(--wb-weight-title)')
})

test('动效脚本不能通过内联样式绕过共享令牌', () => {
  const file = 'src/primitives/motion/useFaveBurst.ts'
  const check = value => assertDecoupledStyles(file, `dot.style.backgroundColor = '${value}'`)
  assert.throws(() => check('var(--td-error-color, currentColor)'), /直接引用 --td-/)
  for (const prefix of ['sd', 'kh', 'app']) {
    assert.throws(() => check(`var( --${prefix}-accent)`), /右值引用应用旧变量/)
  }
  assert.throws(() => assertDecoupledStyles(file, `el.style.cssText = '--sd-accent: currentColor'`), /声明应用旧变量/)
  check('color-mix(in srgb, currentColor 80%, var(--wb-surface-panel))')
})

test('主题变量契约：--wb-* 单向解析且全图无环，反向引用反例必须被拦截', () => {
  const cssFiles = walk(join(SRC_ROOT, 'theme')).filter((f) => f.endsWith('.css'))
  const texts = cssFiles.map((f) => readFileSync(f, 'utf8'))
  assert.deepEqual(checkThemeContract(texts), [])

  // 反例：--wb-* 反向引用 --sd-* 必须报错
  const badReverse = checkThemeContract([...texts, ':root { --wb-bad: var(--sd-accent); }'])
  assert.ok(badReverse.some((msg) => msg.includes('反向引用违规')), '反向引用反例未触发拦截')

  // 反例：变量成环必须报错
  const badCycle = checkThemeContract([
    ':root { --wb-a: var(--wb-b); --wb-b: var(--wb-a); }',
  ])
  assert.ok(badCycle.some((msg) => msg.includes('CSS 变量成环')), '变量成环反例未触发拦截')
})

const themeCss = (file) => readFileSync(join(SRC_ROOT, 'theme', file), 'utf8')

function skinTokens(skin, mode) {
  const selectorPrefix = ':root[data-wb-skin'
  const skinSelector = `${selectorPrefix}="${skin}"]`
  const modeSelector = `[theme-mode="${mode}"]`
  const selectors = new Set([':root', skinSelector, skinSelector + modeSelector, selectorPrefix + ']' + modeSelector])
  const tokens = new Map()
  for (const file of ['base.css', `skins/${skin}.css`, 'tdesign.css', 'legacy.css']) {
    const css = themeCss(file).replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, selectorList, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!selectorList.split(',').some((selector) => selectors.has(selector.trim()))) continue
      for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        tokens.set(name, value.trim())
      }
    }
  }
  return tokens
}

function computedToken(tokens, name) {
  const value = tokens.get(name)
  assert.notEqual(value, undefined, `未定义主题变量 ${name}`)
  // 字体栈允许用户覆盖，未指定时从内向外展开嵌套的默认值。
  let result = value
  while (result.includes('var(')) {
    const expanded = result.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]+))?\)/g, (_, dependency, fallback) => {
      if (!tokens.has(dependency) && fallback !== undefined) return fallback.trim()
      return computedToken(tokens, dependency)
    })
    assert.notEqual(expanded, result, '无法解析 ' + name + ' 的取值 ' + result)
    result = expanded
  }
  return result
}

test('命令、凭证与聊天组件只使用原生作用域样式，令牌在两种皮肤的明暗模式下均可解析', () => {
  const files = [
    'command/ResultItem', 'command/ResultGroup', 'chat/SandboxCommandProgress', 'chat/MessageTimestamp',
    'credentials/CredentialResource', 'chat/DeepThink', 'chat/ChatMemoryStep',
    'cards/ResourceSortControl', 'cards/GroupDragHandle', 'chat/CommandOutputView', 'chat/ResultTable',
  ]
  const tokens = ['edu', 'sales'].flatMap(skin => ['light', 'dark'].map(mode => skinTokens(skin, mode)))
  for (const file of files) {
    const filename = join(SRC_ROOT, 'primitives', file + '.vue')
    const source = readFileSync(filename, 'utf8')
    const { descriptor, errors } = parse(source, { filename })
    assert.deepEqual(errors, [], file)
    assert.equal(descriptor.styles.length, 1, file)
    const [style] = descriptor.styles
    assert.equal(style.scoped, true, file)
    assert.equal(style.lang, undefined, file)
    assert.doesNotMatch(style.content, /@import|var\(\s*--(?!wb-)/, file)
    const refs = [...style.content.matchAll(/var\(\s*(--wb-[\w-]+)/g)]
    assert.ok(refs.length, file)
    for (const [, key] of refs) {
      for (const theme of tokens) assert.ok(computedToken(theme, key).trim(), file + ' ' + key)
    }
    assert.doesNotMatch(source, /\$t\(|vue-i18n|@daobi\/workbench-kit/, file)
    for (const [icon] of source.matchAll(/<TIcon\b[^>]*>/g)) {
      assert.match(icon, /:load-default-icons="false"/, file)
    }
  }
})

test('共享 Less 和 CSS 的每个令牌在两种皮肤的明暗模式下都能完整解析', t => {
  const files = walk(join(SRC_ROOT, 'styles')).filter(file => /\.(less|css)$/.test(file))
  assert.equal(files.filter(file => file.endsWith('.less')).length, 17)
  assert.equal(files.filter(file => file.endsWith('.css')).length, 2)
  const refs = new Set()
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    for (const [, key] of source.matchAll(/var\(\s*(--wb-[\w-]+)/g)) {
      if (file === join(SRC_ROOT, 'styles/group-tone.css') && key.startsWith('--wb-tone-')) {
        assert.match(source, new RegExp(key + '\\s*:'))
      } else refs.add(key)
    }
  }
  assert.ok(refs.size > 0)
  for (const skin of ['edu', 'sales']) {
    for (const mode of ['light', 'dark']) {
      const tokens = skinTokens(skin, mode)
      for (const key of refs) {
        const value = computedToken(tokens, key)
        assert.ok(value.trim(), [skin, mode, key].join('/'))
        assert.doesNotMatch(value, /var\(/, [skin, mode, key].join('/'))
      }
      t.diagnostic([skin, mode].join('/') + ' 完整解析 ' + refs.size + ' 个共享令牌')
    }
  }
})

test('分组色板保留标签与圆点选择器，明暗亮度、色度和八种色相均有定义', () => {
  const source = readFileSync(join(SRC_ROOT, 'styles/group-tone.css'), 'utf8')
  assert.doesNotMatch(source, /--(?!wb-)[\w-]+\s*:/)
  for (const selector of ['.edu-group-tag.t-tag', '.edu-group-dot']) {
    assert.ok(source.includes(selector + '[data-tone]'))
    assert.ok(source.includes(selector + '[data-tone="none"]'))
  }
  for (const root of [':root', ':root[theme-mode="dark"]']) {
    const block = source.split(root + ' {')[1].split('}')[0]
    assert.match(block, /--wb-tone-l-text:\s*[\d.]+%/)
    assert.match(block, /--wb-tone-l-soft:\s*[\d.]+%/)
    assert.match(block, /--wb-tone-c:\s*[\d.]+/)
  }
  for (let i = 0; i < 8; i++) {
    assert.ok(source.includes('[data-tone="' + i + '"] { --wb-tone-h:'))
  }
})

test('引用图标使用两份独立的内联单色蒙版，标准属性与兼容属性一致', () => {
  const source = readFileSync(join(SRC_ROOT, 'styles/chat-citations.less'), 'utf8')
  const masks = [...source.matchAll(/mask-image:\s*url\(['"]data:image\/svg\+xml,([^'"]+)['"]\)/g)]
    .map(([, svg]) => decodeURIComponent(svg))
  assert.equal(masks.length, 4)
  assert.equal(masks[0], masks[1])
  assert.equal(masks[2], masks[3])
  assert.notEqual(masks[0], masks[2])
  for (const svg of masks) {
    assert.match(svg, /<svg\b.*<path\b.*<\/svg>/s)
    assert.match(svg, /stroke="#000"/)
    assert.doesNotMatch(svg, /#07c05f|currentColor/i)
  }
})

test('未选皮肤和模式时，根节点仍保留原有字号、圆角、间距、动效与字体', () => {
  const legacy = themeCss('legacy.css')
  const root = legacy.match(/:root\s*\{([^}]+)\}/)?.[1] ?? ''
  const tokens = new Map()
  for (const [, key, value] of (themeCss('base.css') + root).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(key, value.trim())
  }
  for (const [group, names, values, unit] of [
    ['radius', 'xs sm md lg xl pill', [4, 6, 8, 10, 12, 999], 'px'],
    ['text', '2xs xs sm md base lg xl 2xl 3xl 4xl 5xl 6xl 7xl', [10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 26, 28, 32], 'px'],
    ['space', '1 2 3 4 5 6 8 10', [4, 8, 12, 16, 20, 24, 32, 40], 'px'],
    ['motion', 'instant fast base slow', [120, 150, 200, 300], 'ms'],
  ]) {
    names.split(' ').forEach((name, i) => {
      const key = '--app-' + group + '-' + name
      assert.equal(computedToken(tokens, key), values[i] + unit, key)
    })
  }
  for (const font of ['font-family', 'font-family-mono']) {
    assert.equal(tokens.get('--app-' + font), 'var(--wb-' + font + ')')
  }
  assert.equal(legacy.match(/--app-font-family(?:-mono)?\s*:/g).length, 2)
  assert.match(themeCss('base.css'), /@keyframes wk-spin\s*\{\s*from\s*\{\s*transform: rotate\(0deg\);\s*\}\s*to\s*\{\s*transform: rotate\(360deg\);\s*\}\s*\}/)
})

test('两种皮肤的明暗模式保留恒亮头像字色和共享控件语义色', () => {
  for (const skin of ['edu', 'sales']) {
    for (const mode of ['light', 'dark']) {
      const tokens = skinTokens(skin, mode)
      for (const [token, light, dark] of [
        ['color-on-gradient', '#ffffff', '#ffffff'],
        ['surface-active', '#e7e7e7', '#4b4b4b'],
        ['surface-secondary-hover', '#eee', '#383838'],
        ['surface-component', '#e7e7e7', '#383838'],
        ['border-strong', '#dcdcdc', '#5e5e5e'],
        ['text-disabled', 'rgba(0, 0, 0, 0.26)', 'rgba(255, 255, 255, 0.22)'],
        ['color-warning', '#ed7b2f', '#cf6e2d'],
        ['color-danger-1', '#fdecee', '#472324'],
        ['color-danger-2', '#f9d7d9', '#5e2a2d'],
        ['color-success-1', '#e8f8f2', '#193a2a'],
        ['color-success-2', '#bcebdc', '#1a4230'],
        ['color-faq', '#0052d9', '#0052d9'],
      ]) {
        assert.equal(computedToken(tokens, '--wb-' + token), mode === 'light' ? light : dark, [skin, mode, token].join('/'))
      }
    }
  }
})

test('迁移的工作台与登录旧令牌只直接读取共享令牌', () => {
  const legacy = themeCss('legacy.css')
  for (const [, name, value] of legacy.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    assert.match(value.trim(), /^var\(--wb-[\w-]+\)$/, name)
  }
  for (const skin of ['edu', 'sales']) {
    for (const mode of ['light', 'dark']) {
      const tokens = skinTokens(skin, mode)
      tokens.set('--wb-surface-page', '#123456')
      assert.equal(computedToken(tokens, '--kh-ui-paper'), '#123456', `${skin}/${mode}`)
      if (skin === 'sales') assert.equal(computedToken(tokens, '--sd-surface-page'), '#123456')
      tokens.set('--wb-login-accent', '#123456')
      assert.equal(computedToken(tokens, '--kh-color-accent'), '#123456', `${skin}/${mode}`)
      assert.notEqual(computedToken(tokens, '--kh-ui-accent'), '#123456', `${skin}/${mode}`)
    }
  }
})

test('设置壳与现有 TDesign 消费者共用两种皮肤的明暗取值', () => {
  for (const [skin, mode, sidebar, hover, success] of [
    ['edu', 'light', '#f9f9f9', '#f3f3f3', '#00a870'],
    ['edu', 'dark', '#181818', '#2c2c2c', '#059465'],
    ['sales', 'light', '#f7f9fb', '#f1f5f9', '#00a870'],
    ['sales', 'dark', '#181818', '#2c2c2c', '#059465'],
  ]) {
    const tokens = skinTokens(skin, mode)
    for (const [shared, alias, expected] of [
      ['--wb-surface-modal-sidebar', '--td-bg-color-settings-modal', sidebar],
      ['--wb-surface-panel-hover', '--td-bg-color-container-hover', hover],
      ['--wb-color-success', '--td-success-color', success],
    ]) {
      assert.equal(computedToken(tokens, shared), expected, `${skin}/${mode} ${shared}`)
      assert.equal(tokens.get(alias), `var(${shared})`, `${skin}/${mode} ${alias}`)
    }
  }
})

test('保留两端卡片、焦点和教辅写真登录的明暗差异', () => {
  for (const [mode, eduFocus, eduError, salesAccent] of [
    ['light', 'oklch(43% 0.14 25)', 'oklch(47% 0.18 25)', '#2b7a78'],
    ['dark', 'oklch(85% 0.11 25)', 'oklch(79% 0.1 25)', '#80c7bf'],
  ]) {
    const edu = skinTokens('edu', mode)
    const sales = skinTokens('sales', mode)
    assert.equal(computedToken(edu, '--kh-ui-radius'), '18px')
    assert.equal(computedToken(sales, '--kh-ui-radius'), '12px')
    assert.equal(computedToken(edu, '--kh-ui-focus'), eduFocus)
    assert.equal(computedToken(sales, '--kh-ui-focus'), salesAccent)
    assert.equal(computedToken(edu, '--kh-color-paper'), 'oklch(28% 0.06 25)')
    assert.equal(computedToken(edu, '--kh-color-ink'), 'oklch(23% 0.015 25)')
    assert.equal(computedToken(edu, '--kh-color-accent'), 'oklch(57% 0.22 25)')
    assert.equal(computedToken(edu, '--kh-color-error'), eduError)
    assert.equal(computedToken(sales, '--kh-color-accent'), salesAccent)
    assert.equal(sales.get('--sd-font-family'), 'var(--wb-font-family)')
  }
})
