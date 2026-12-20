import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

const items = new Map([['weknora_user', '{"id":"before"}'], ['WeKnora_theme', 'dark']])
const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => items.get(key) ?? null,
  setItem: (key, value) => items.set(key, value),
  removeItem: key => items.delete(key),
} })
const kit = await import('@daobi/workbench-kit')
if (before) Object.defineProperty(globalThis, 'localStorage', before)
else delete globalThis.localStorage

test('仅导入包根和头像不会迁移存储', () => {
  assert.equal(items.get('WeKnora_theme'), 'dark')
  assert.equal(items.has('WeKnora_before_theme'), false)
})

test('包根公开存储、主题和字体接口，字号新旧名称共用同一张表', () => {
  for (const name of [
    'loadPreference', 'savePreference', 'safeGetItem', 'safeSetItem', 'safeRemoveItem',
    'readUserId', 'userKey', 'migratePreferencesIntoUser', 'resetMigrationLatch',
    'configureTheme', 'useTheme', 'initTheme', 'reloadThemeFromStorage',
    'useFont', 'initFont', 'reloadFontFromStorage', 'detectPlatform', 'visibleSansKeys', 'visibleMonoKeys',
  ]) assert.equal(typeof kit[name], 'function', name)
  assert.equal(kit.SANS_STACKS.system, 'var(--wb-skin-font-family)')
  assert.equal(kit.MONO_STACKS.monospace, 'monospace')
  assert.equal(kit.FONT_SIZE_SCALES.normal, 1)
  assert.equal(kit.FONT_SIZE_SCALES, kit.FONT_SCALES)
})

function avatar(name, size) {
  assert.ok(kit.AgentAvatar)
  return renderToString(createSSRApp({ render: () => h(kit.AgentAvatar, { name, size }) }))
}

test('头像默认中号，英文首字母大写，中文保留，空白显示问号', async () => {
  const medium = await avatar(' alpha ')
  assert.match(medium, /class="agent-avatar"/)
  assert.match(medium, />A<\/span>/)
  assert.match(medium, /class="agent-sparkles"/)
  const small = await avatar(' 教辅', 'small')
  assert.match(small, /agent-avatar-small/)
  assert.match(small, />教<\/span>/)
  const large = await avatar('   ', 'large')
  assert.match(large, /agent-avatar-large/)
  assert.match(large, />\?<\/span>/)
})

test('头像按完整名称稳定选择渐变和文字阴影，尺寸不改变配色', async () => {
  for (const size of ['small', 'medium', 'large']) {
    const html = await avatar('A', size)
    assert.match(html, /linear-gradient\(135deg, #4facfe 0%, #00f2fe 100%\)/)
    assert.match(html, /text-shadow:0 1px 2px #00f2fe80, 0 0 8px #4facfe30/)
  }
  assert.match(await avatar('AA'), /linear-gradient\(135deg, #667eea 0%, #764ba2 100%\)/)
})

test('构建样式保留三档头像的尺寸、圆角、字号、字体、恒亮文字和阴影', () => {
  const css = readFileSync(new URL('../dist/style.css', import.meta.url), 'utf8')
    .replace(/\[data-v-[\w-]+\]/g, '')
  const rules = new Map([...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) =>
    [selector.trim(), Object.fromEntries(body.split(';').filter(Boolean).map(item => item.trim().split(/:\s*/)))]))
  for (const [selector, size, radius, shadow, fontSize] of [
    ['.agent-avatar', '32px', 'var(--wb-radius-md)', 'var(--wb-shadow-avatar)', 'var(--wb-text-md)'],
    ['.agent-avatar-small', '22px', '5px', 'none', 'var(--wb-text-badge)'],
    ['.agent-avatar-large', '48px', 'var(--wb-radius-modal)', undefined, 'var(--wb-text-xl)'],
  ]) {
    const rule = rules.get(selector)
    assert.equal(rule.width, size)
    assert.equal(rule.height, size)
    assert.equal(rule['border-radius'], radius)
    if (shadow) assert.equal(rule['box-shadow'], shadow)
    const letter = selector === '.agent-avatar' ? '.agent-avatar-letter' : selector + ' .agent-avatar-letter'
    assert.equal(rules.get(letter)['font-size'], fontSize)
  }
  const letter = rules.get('.agent-avatar-letter')
  assert.equal(letter['font-weight'], 'var(--wb-weight-title)')
  assert.equal(letter['font-family'], 'var(--wb-font-family)')
  assert.equal(letter.color, 'var(--wb-color-on-gradient)')
})
