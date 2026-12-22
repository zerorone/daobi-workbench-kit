import assert from 'node:assert/strict'
import test from 'node:test'
import { createRenderer, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as distKit from '../dist/index.js'
import * as records from '../src/primitives/utils/records.ts'
import * as groupOrder from '../src/primitives/cards/groupOrder.ts'
import * as useGroupDragMod from '../src/primitives/cards/useGroupDrag.ts'
import * as shellExecResult from '../src/primitives/chat/shellExecResult.ts'
import * as skillToolDisplay from '../src/primitives/chat/skillToolDisplay.ts'
import * as mcpDiscovery from '../src/primitives/chat/mcpDiscovery.ts'
import * as retrievalQuery from '../src/primitives/chat/retrievalQuery.ts'
import * as attachmentParsingCounts from '../src/primitives/chat/attachmentParsingCounts.ts'
import * as citationChunkCache from '../src/primitives/chat/citationChunkCache.ts'
import * as chatReferencesDrawer from '../src/primitives/chat/useChatReferencesDrawer.ts'
import * as citationPopover from '../src/primitives/chat/useCitationPopover.ts'

const kit = {
  ...distKit,
  ...records,
  ...groupOrder,
  ...useGroupDragMod,
  ...shellExecResult,
  ...skillToolDisplay,
  ...mcpDiscovery,
  ...retrievalQuery,
  ...attachmentParsingCounts,
  ...citationChunkCache,
  ...chatReferencesDrawer,
  ...citationPopover,
}

const flush = async () => {
  await new Promise(resolve => setImmediate(resolve))
  await nextTick()
}

function mountInMemory(component) {
  const host = { children: [] }
  const renderer = createRenderer({
    patchProp() {},
    insert(el, parent) {
      if (parent && Array.isArray(parent.children)) parent.children.push(el)
    },
    remove() {},
    createElement: tag => ({ tag, children: [] }),
    createText: text => ({ text }),
    createComment: text => ({ comment: text }),
    setText() {},
    setElementText() {},
    parentNode: () => host,
    nextSibling: () => null,
  })
  const app = renderer.createApp(component)
  app.mount(host)
  return () => app.unmount()
}

test('records: asRecord 与 parseRecord 安全解析对象和 JSON 字符串', () => {
  assert.deepEqual(kit.asRecord({ a: 1 }), { a: 1 })
  assert.equal(kit.asRecord(null), null)
  assert.equal(kit.asRecord([1, 2]), null)
  assert.equal(kit.asRecord('str'), null)
  assert.deepEqual(kit.parseRecord('{"k":"v"}'), { k: 'v' })
  assert.deepEqual(kit.parseRecord('[1,2]'), {})
  assert.deepEqual(kit.parseRecord('{bad json'), {})
  assert.deepEqual(kit.parseRecord({ x: 2 }), { x: 2 })
  assert.deepEqual(kit.parseRecord(undefined), {})
})

test('groupOrder: 重排不修改原数组，无变化时返回原引用', () => {
  const ids = ['a', 'b', 'c']
  assert.deepEqual(kit.reorderGroupIds(ids, 'c', 'a', 'before'), ['c', 'a', 'b'])
  assert.deepEqual(kit.reorderGroupIds(ids, 'a', 'b', 'after'), ['b', 'a', 'c'])
  assert.deepEqual(ids, ['a', 'b', 'c'])
  assert.equal(kit.reorderGroupIds(ids, 'a', 'a', 'before'), ids)
  assert.equal(kit.reorderGroupIds(ids, 'a', 'b', 'before'), ids)
  assert.equal(kit.reorderGroupIds(ids, 'missing', 'a', 'before'), ids)
  assert.equal(kit.reorderGroupIds(ids, 'a', 'missing', 'after'), ids)
  assert.deepEqual(kit.adjacentGroupOrder(ids, 'b', -1), ['b', 'a', 'c'])
  assert.deepEqual(kit.adjacentGroupOrder(ids, 'b', 1), ['a', 'c', 'b'])
  assert.equal(kit.adjacentGroupOrder(ids, 'a', -1), ids)
  assert.equal(kit.adjacentGroupOrder(ids, 'c', 1), ids)
  assert.equal(kit.adjacentGroupOrder(ids, 'missing', 1), ids)
})

test('useGroupDrag: 固定分组 MIME、阻断外部拖拽并正确计算 before/after 落点', () => {
  const commits = []
  const drag = kit.useGroupDrag(
    (src, dst) => src !== 'locked' && dst !== 'locked',
    (src, dst, pos) => commits.push([src, dst, pos]),
  )

  const makeTransfer = () => {
    const bag = new Map()
    return {
      effectAllowed: '',
      dropEffect: '',
      setData: (type, val) => bag.set(type, val),
      getData: type => bag.get(type),
    }
  }

  // 禁止拖拽的源直接 preventDefault。
  let prevented = false
  drag.startDrag({ dataTransfer: makeTransfer(), preventDefault() { prevented = true } }, 'locked')
  assert.equal(prevented, true)
  assert.equal(drag.dropClass('locked')['group-is-dragging'], false)

  // 正常起拖写入固定 MIME。
  const dt = makeTransfer()
  drag.startDrag({ dataTransfer: dt, preventDefault() {} }, 'g1')
  assert.equal(dt.effectAllowed, 'move')
  assert.equal(dt.getData('application/x-knowledgehub-group'), 'g1')
  assert.equal(drag.dropClass('g1')['group-is-dragging'], true)

  // 上半区 -> before，下半区 -> after。
  const rectEl = { getBoundingClientRect: () => ({ top: 100, height: 40 }) }
  let overPrevented = false
  drag.overGroup({
    clientY: 110,
    currentTarget: rectEl,
    dataTransfer: dt,
    preventDefault() { overPrevented = true },
  }, 'g2')
  assert.equal(overPrevented, true)
  assert.equal(dt.dropEffect, 'move')
  assert.equal(drag.dropClass('g2')['group-drop-before'], true)

  drag.overGroup({
    clientY: 130,
    currentTarget: rectEl,
    dataTransfer: dt,
    preventDefault() {},
  }, 'g2')
  assert.equal(drag.dropClass('g2')['group-drop-after'], true)

  // 落点提交并重置。
  let dropped = false
  let stopped = false
  drag.dropGroup({
    preventDefault() { dropped = true },
    stopPropagation() { stopped = true },
  }, 'g2')
  assert.equal(dropped, true)
  assert.equal(stopped, true)
  assert.deepEqual(commits, [['g1', 'g2', 'after']])
  assert.equal(drag.dropClass('g1')['group-is-dragging'], false)
  assert.equal(drag.dropClass('g2')['group-drop-after'], false)

  // 未起拖的外部 drop 被忽略。
  drag.dropGroup({ preventDefault() {}, stopPropagation() {} }, 'g2')
  assert.equal(commits.length, 1)

  // clearDropTarget / leaveGroup / resetDrag 正常清理。
  drag.startDrag({ dataTransfer: makeTransfer(), preventDefault() {} }, 'g1')
  drag.overGroup({ clientY: 105, currentTarget: rectEl, preventDefault() {} }, 'g2')
  drag.clearDropTarget()
  assert.equal(drag.dropClass('g2')['group-drop-before'], false)
  drag.overGroup({ clientY: 105, currentTarget: rectEl, preventDefault() {} }, 'g2')
  const origNode = globalThis.Node
  class FakeNode {}
  globalThis.Node = FakeNode
  try {
    const child = new FakeNode()
    // 指针仍在当前容器子树内移动时不清空落点。
    drag.leaveGroup({ relatedTarget: child, currentTarget: { contains: target => target === child } })
    assert.equal(drag.dropClass('g2')['group-drop-before'], true)
    // 离开当前容器后清空落点。
    drag.leaveGroup({ relatedTarget: null, currentTarget: { contains: () => false } })
    assert.equal(drag.dropClass('g2')['group-drop-before'], false)
  } finally {
    globalThis.Node = origNode
  }
  drag.resetDrag()
  assert.equal(drag.dropClass('g1')['group-is-dragging'], false)
})

test('shellExecResult: 支持结构化数据、历史围栏解析、旧头剥离与技能脚本命令', () => {
  const structured = kit.buildShellExecView(
    {
      command: 'echo hi',
      work_dir: '/work',
      exit_code: 0,
      duration_ms: 0,
      killed: false,
      stdout_truncated: true,
      stdout_binary: false,
      stderr_binary: true,
      stdout: 'hi',
      stderr: '',
    },
    '{}',
  )
  assert.deepEqual(structured, {
    command: 'echo hi',
    workDir: '/work',
    exitCode: 0,
    durationMs: 0,
    killed: false,
    truncated: true,
    stdoutBinary: false,
    stderrBinary: true,
    stdout: 'hi',
    stderr: '',
  })

  const fenced = kit.buildShellExecView(
    { skill_name: 'pdf', script_path: 'run.py', args: ['--fast'], exit_code: '2', duration_ms: '1500' },
    null,
    '## Stdout\n```\nout line\n```\n## Stderr\n```\nerr line\n```',
  )
  assert.equal(fenced.command, 'pdf/run.py --fast')
  assert.equal(fenced.exitCode, 2)
  assert.equal(fenced.durationMs, 1500)
  assert.equal(fenced.stdout, 'out line')
  assert.equal(fenced.stderr, 'err line')

  const legacy = kit.buildShellExecView(
    null,
    { command: 'pwd', work_dir: '/tmp' },
    '=== Shell Exec ===\n\n**Command**: pwd\n**Exit Code**: 0\nplain body',
  )
  assert.equal(legacy.command, 'pwd')
  assert.equal(legacy.workDir, '/tmp')
  assert.equal(legacy.stdout, 'plain body')

  const scriptNoArgs = kit.buildShellExecView(
    { exit_code: 'NaN', duration_ms: '' },
    { skill_name: 'ocr', script_path: 'parse.sh' },
    '## Standard Output\n```\nstd out\n```\n## Standard Error\n```\nstd err\n```',
  )
  assert.equal(scriptNoArgs.command, 'ocr/parse.sh')
  assert.equal(scriptNoArgs.exitCode, null)
  assert.equal(scriptNoArgs.stdout, 'std out')
  assert.equal(scriptNoArgs.stderr, 'std err')

  const emptyCmd = kit.buildShellExecView({}, {})
  assert.equal(emptyCmd.command, '')

  assert.equal(kit.previewShellCommand('  a   b  c  ', 10), 'a b c')
  assert.equal(kit.previewShellCommand('0123456789', 6), '01234…')
})

test('skillToolDisplay: 保持标题格式、路径解析、diff 计数与文件清单过滤契约', () => {
  assert.equal(kit.isSkillScriptPath('scripts/check.py'), true)
  assert.equal(kit.isSkillScriptPath('README.md'), false)
  assert.equal(kit.formatToolTitleWithDetail('读取技能', 'pdf/SKILL.md'), '读取技能：「pdf/SKILL.md」')
  assert.equal(kit.formatToolTitleWithDetail('读取技能', '   '), '读取技能')
  assert.equal(kit.getEventSkillName({ arguments: '{"skill_name":"xlsx"}' }), 'xlsx')
  assert.equal(kit.getReadSkillTarget({ arguments: { skill_name: 'pdf', file_path: 'a.md' } }), 'pdf/a.md')
  assert.equal(kit.getReadSkillTarget({ tool_data: { file_path: 'only.md' } }), 'only.md')
  assert.equal(kit.getSandboxToolPath({ tool_data: { path: '/tmp/a.txt' } }), '/tmp/a.txt')
  assert.deepEqual(kit.getSandboxDiffStat({ tool_data: { added_lines: 5, removed_lines: '2' } }), { added: 5, removed: 2 })
  assert.equal(kit.getSandboxDiffStat({ tool_data: { added_lines: 0, removed_lines: 0 } }), null)
  assert.equal(kit.sandboxPreviewRemaining({ tool_data: { added_lines: 5, preview: 'l1\nl2\n' } }), 3)
  assert.equal(kit.skillScriptTitleCommand('pdf', 'pdf/run.py --a'), 'run.py --a')
  assert.equal(kit.skillScriptTitleCommand('pdf', 'other.py'), 'other.py')

  assert.deepEqual(kit.skillFileListItems({ files: ['SKILL.md', 'sub/SKILL.md', 'scripts/run.sh', 'guide.md'] }), [
    { name: 'run.sh', path: 'scripts/run.sh', isScript: true },
    { name: 'guide.md', path: 'guide.md', isScript: false },
  ])
  assert.deepEqual(kit.sandboxFileListItems({
    root: '/work',
    entries: [
      { path: '/work/src/a.ts', size: 120, modified_at: '2026-12-22T08:05:00' },
      { path: '/work', name: 'root' },
      { path: '/other/file.txt', size: Number.NaN },
    ],
  }), [
    { name: 'src/a.ts', path: '/work/src/a.ts', size: 120, modifiedAt: '2026-12-22T08:05:00', isScript: true },
    { name: '.', path: '/work', size: undefined, modifiedAt: '', isScript: false },
    { name: '/other/file.txt', path: '/other/file.txt', size: undefined, modifiedAt: '', isScript: false },
  ])
  assert.deepEqual(kit.sandboxFileListItems({ path: '/dir/', entries: [{ name: 'only-name.py' }] }), [
    { name: 'only-name.py', path: '', size: undefined, modifiedAt: '', isScript: true },
  ])
  assert.deepEqual(kit.sandboxFileListItems({ entries: 'bad' }), [])
  assert.equal(kit.formatSandboxModifiedAt('2026-12-22T08:05:00'), '2026-12-22 08:05')
  assert.equal(kit.formatSandboxModifiedAt('not-a-date'), 'not-a-date')
  assert.equal(kit.formatSandboxModifiedAt('  '), '')
})

test('mcpDiscovery: 仅合并白名单目录字段并正确解析描述、行项与 schema 参数', () => {
  const merged = kit.parseMcpDiscovery(
    JSON.stringify({ mode: 'list_tools', total: 1, tools: [{ name: 't1', description: 'd1' }] }),
    { total: 2, tool_name: 'ignored_envelope', extra: 'drop' },
  )
  assert.equal(merged.total, 2)
  assert.equal('tool_name' in merged, false)
  assert.equal('extra' in merged, false)

  assert.equal(kit.mcpDescriptionLead('   '), '')
  assert.equal(kit.mcpDescriptionLead('# Title\n\nSecond'), 'Title')
  assert.equal(kit.mcpDescriptionLead('Intro\n## Section\nBody'), 'Intro')
  assert.equal(kit.mcpDescriptionNeedsExpand('  '), false)
  assert.equal(kit.mcpDescriptionNeedsExpand('short'), false)
  assert.equal(kit.mcpDescriptionNeedsExpand('line1\nline2'), true)
  assert.equal(kit.mcpDescriptionNeedsExpand('a'.repeat(81)), true)

  assert.deepEqual(kit.mcpDiscoveryRows({
    mode: 'list_servers',
    servers: [{ name: 'srv', usage_instructions: 'use me', description: 'fallback', status: 'ready' }, { bad: true }],
  }), [{ name: 'srv', description: 'use me', status: 'ready', serverName: '' }])
  assert.deepEqual(kit.mcpDiscoveryRows({
    mode: 'list_tools',
    tools: [{ name: 't1', description: 'desc', server_name: 's1' }],
  }), [{ name: 't1', description: 'desc', status: '', serverName: 's1' }])
  assert.deepEqual(kit.mcpDiscoveryRows({ mode: 'list_tools', tools: null }), [])

  assert.deepEqual(kit.mcpSchemaParameters({
    required: ['query'],
    properties: {
      query: { type: 'string', description: 'Search text' },
      limit: { type: ['integer', 'null'] },
      filter: { anyOf: [{ type: 'string' }, { type: 'object' }] },
      alt: { oneOf: [{ type: 'number' }, { noType: true }] },
      raw: {},
    },
  }), [
    { name: 'query', type: 'string', required: true, description: 'Search text' },
    { name: 'limit', type: 'integer | null', required: false, description: '' },
    { name: 'filter', type: 'string | object', required: false, description: '' },
    { name: 'alt', type: 'number', required: false, description: '' },
    { name: 'raw', type: '', required: false, description: '' },
  ])
  assert.deepEqual(kit.mcpSchemaParameters(null), [])

  assert.equal(kit.getMcpToolDisplayType('discover_mcp_tools'), 'mcp_discovery')
  assert.equal(kit.getMcpToolDisplayType('call_mcp_tool'), 'mcp_call')
  assert.equal(kit.getMcpToolDisplayType('other'), undefined)
  assert.equal(kit.mcpToolResultOutput({ tool_name: 'call_mcp_tool', error: 'boom' }), 'boom')
  assert.equal(kit.mcpToolResultOutput({ tool_name: 'other', output: 'ok', error: 'boom' }), 'ok')
})

test('retrievalQuery & attachmentParsingCounts: 检索词去重、来源识别与附件计数解析', () => {
  assert.equal(kit.getQueryText('{"query":"退款","queries":["退款","排课"]}'), '退款，排课')
  assert.equal(kit.getQueryText({ query: '["a","b","a"]' }), 'a，b')
  assert.equal(kit.getQueryText('not json'), '')
  assert.equal(kit.getRetrievalSearchSource({ search_source: 'web' }), 'web')
  assert.equal(kit.getRetrievalSearchSource({ search_source: 'web' }, { search_source: 'mixed' }), 'mixed')
  assert.equal(kit.getRetrievalSearchSource(null, { search_source: 'unknown' }), 'knowledge')

  assert.deepEqual(kit.resolveAttachmentParsingCounts({ tool_data: { parsed_count: 3, skipped_count: 1 } }), { parsed: 3, skipped: 1 })
  assert.deepEqual(kit.resolveAttachmentParsingCounts({ output: '已解析 2 个附件，1 个未完成已跳过' }), { parsed: 2, skipped: 1 })
  assert.deepEqual(kit.resolveAttachmentParsingCounts({ output: 'Parsed 4 attachments, 2 skipped' }), { parsed: 4, skipped: 2 })
  assert.deepEqual(kit.resolveAttachmentParsingCounts({ output: '' }), { parsed: 0, skipped: 0 })
})

test('citationChunkCache & useChatReferencesDrawer: 缓存作用域隔离与抽屉开关/高亮契约', () => {
  kit.clearCitationChunkCache()
  kit.setCitationChunkCache('s1', 'c1', { content: 'A' })
  kit.setCitationChunkCache('s2', 'c1', { content: 'B' })
  assert.deepEqual(kit.getCitationChunkCache('s1', 'c1'), { content: 'A' })
  kit.clearCitationChunkCache('s1')
  assert.equal(kit.getCitationChunkCache('s1', 'c1'), undefined)
  assert.deepEqual(kit.getCitationChunkCache('s2', 'c1'), { content: 'B' })
  kit.clearCitationChunkCache()
  assert.equal(kit.getCitationChunkCache('s2', 'c1'), undefined)

  let injectedDrawer = null
  const Child = defineComponent({
    setup() {
      injectedDrawer = kit.useChatReferencesDrawer()
      return () => null
    },
  })
  const Parent = defineComponent({
    setup() {
      kit.provideChatReferencesDrawer()
      return () => h(Child)
    },
  })
  const unmount = mountInMemory(Parent)
  try {
    assert.ok(injectedDrawer)
    const refs = [{ id: 'c1', chunk_ids: ['c1'], metadata: { url: 'https://example.com' } }]
    assert.equal(injectedDrawer.toggle({ references: refs, messageId: 'm1' }), true)
    assert.equal(injectedDrawer.visible.value, true)
    assert.equal(injectedDrawer.messageId.value, 'm1')
    assert.equal(injectedDrawer.sourceKey.value, 'message:m1')
    assert.equal(injectedDrawer.toggle({ references: refs, messageId: 'm1' }), false)
    assert.equal(injectedDrawer.visible.value, false)
    injectedDrawer.open({
      references: [
        { knowledge_id: 'k1' },
        { knowledge_title: 'T1' },
        { metadata: { url: 'https://a.test' } },
        {},
      ],
    })
    assert.equal(injectedDrawer.sourceKey.value, 'k1|T1|https://a.test')
    injectedDrawer.open({ references: refs, sourceKey: 'explicit:key' })
    assert.equal(injectedDrawer.sourceKey.value, 'explicit:key')
    injectedDrawer.setHighlight({ chunkId: 'c1', documentTitle: 'Doc', knowledgeBaseId: 'kb1', key: 'k1' })
    assert.equal(injectedDrawer.visible.value, true)
    assert.equal(injectedDrawer.highlight.value.key, 'k1')
    injectedDrawer.close()
    assert.equal(injectedDrawer.visible.value, false)
    assert.equal(injectedDrawer.highlight.value, null)
  } finally {
    unmount()
  }
})

test('useCitationPopover: 悬停加载、内联来源优先、缓存作用域切换丢弃迟到响应与卸载解绑', async (t) => {
  kit.clearCitationChunkCache()
  const origWin = globalThis.window
  const origDoc = globalThis.document
  const timers = new Map()
  let now = 0
  let nextId = 0

  class FakeEl {
    constructor(className = '', attrs = {}) {
      this.className = className
      this.attrs = attrs
      this.listeners = new Map()
    }
    addEventListener(name, fn) {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set())
      this.listeners.get(name).add(fn)
    }
    removeEventListener(name, fn) { this.listeners.get(name)?.delete(fn) }
    closest(sel) { return sel.split(',').some(s => s.trim() === `.${this.className}`) ? this : null }
    getAttribute(name) { return this.attrs[name] ?? null }
    getBoundingClientRect() { return { bottom: 20, left: 100 } }
    querySelector(sel) { return sel === '.tip-title' ? { textContent: 'Web Title' } : null }
    fire(name, target = this, relatedTarget = null) {
      const event = {
        target, relatedTarget, prevented: false, stopped: false,
        preventDefault() { this.prevented = true },
        stopPropagation() { this.stopped = true },
      }
      for (const fn of this.listeners.get(name) || []) fn(event)
      return event
    }
    get listenerCount() {
      return [...this.listeners.values()].reduce((sum, s) => sum + s.size, 0)
    }
  }

  const fakeWin = Object.assign(new FakeEl(), {
    scrollX: 0, scrollY: 10, innerWidth: 1000,
    setTimeout(fn, delay) { const id = ++nextId; timers.set(id, { at: now + delay, fn }); return id },
    clearTimeout(id) { timers.delete(id) },
  })
  const tick = ms => {
    const end = now + ms
    while (true) {
      const next = [...timers].filter(([, item]) => item.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!next) break
      now = next[1].at
      timers.delete(next[0])
      next[1].fn()
    }
    now = end
  }

  globalThis.window = fakeWin
  globalThis.document = { querySelector: () => null }
  t.after(() => {
    globalThis.window = origWin
    globalThis.document = origDoc
    kit.clearCitationChunkCache()
  })

  const root = ref(new FakeEl('root'))
  const scope = ref('tenant-1')
  const fetches = []
  let popover = null
  let drawerCtx = null

  const Child = defineComponent({
    setup() {
      popover = kit.useCitationPopover(root, {
        mode: 'chat',
        getKnowledgeReferences: () => [
          { id: 'inline-1', knowledge_base_type: 'rule', content: 'Inline rule text' },
          { id: 'remote-1', knowledge_base_type: 'document', knowledge_title: 'Doc' },
        ],
        isInlineReference: item => item.knowledge_base_type === 'rule',
        getCacheScope: () => scope.value,
        fetchChunk: id => new Promise(resolve => { fetches.push({ id, resolve }) }),
        notFoundError: () => 'Not found',
        loadError: () => 'Load failed',
      })
      return () => null
    },
  })
  const Parent = defineComponent({
    setup() {
      drawerCtx = kit.provideChatReferencesDrawer()
      return () => h(Child)
    },
  })
  const unmount = mountInMemory(Parent)

  // 1. 内联引用不触发 fetchChunk。
  const inlineEl = new FakeEl('citation-kb', { 'data-chunk-id': 'inline-1', 'data-doc': 'Rule' })
  root.value.fire('mouseover', inlineEl)
  tick(80)
  await flush()
  assert.equal(fetches.length, 0)
  assert.equal(popover.float.value.content, 'Inline rule text')

  // 2. 远端引用在作用域切换后丢弃迟到响应。
  const remoteEl = new FakeEl('citation-kb', { 'data-chunk-id': 'remote-1', 'data-doc': 'Doc' })
  root.value.fire('mouseover', remoteEl)
  tick(80)
  await flush()
  assert.equal(fetches.length, 1)
  scope.value = 'tenant-2'
  fetches[0].resolve({ data: { content: 'Stale content' } })
  await flush()
  assert.equal(popover.float.value.visible, false)
  assert.equal(kit.getCitationChunkCache('tenant-1', 'remote-1'), undefined)

  // 3. 点击知识与网页引用打开抽屉并传递 highlight。
  const clickEvt = root.value.fire('click', remoteEl)
  assert.equal(clickEvt.prevented, true)
  assert.equal(drawerCtx.visible.value, true)
  assert.deepEqual(drawerCtx.highlight.value, { chunkId: 'remote-1' })

  const webEl = new FakeEl('citation-web', { 'data-url': 'https://web.test' })
  const webClick = root.value.fire('click', webEl)
  assert.equal(webClick.prevented, true)
  assert.deepEqual(drawerCtx.highlight.value, { url: 'https://web.test' })

  // 4. 网页悬停、远端成功与缓存命中、空结果、异常、鼠标移出及视口滚动关闭。
  root.value.fire('mouseover', webEl)
  tick(40)
  assert.equal(popover.float.value.visible, true)
  assert.equal(popover.float.value.type, 'web')
  assert.equal(popover.float.value.title, 'Web Title')

  // 移入浮层不关闭，移出后 120ms 关闭。
  root.value.fire('mouseout', webEl, new FakeEl('chat-citation-float'))
  tick(150)
  assert.equal(popover.float.value.visible, true)
  root.value.fire('mouseout', webEl, new FakeEl('outside'))
  tick(120)
  assert.equal(popover.float.value.visible, false)

  // 远端加载成功并写入缓存，再次悬停直接命中缓存。
  root.value.fire('mouseover', remoteEl)
  tick(80)
  await flush()
  fetches[1].resolve({ data: { content: 'Fresh chunk' } })
  await flush()
  assert.equal(popover.float.value.content, 'Fresh chunk')
  assert.equal(popover.float.value.loading, false)
  fakeWin.fire('scroll')
  tick(120)
  assert.equal(popover.float.value.visible, false)

  root.value.fire('mouseover', remoteEl)
  tick(80)
  await flush()
  assert.equal(fetches.length, 2)
  assert.equal(popover.float.value.content, 'Fresh chunk')

  // 空内容走 notFoundError，异常走 loadError。
  const emptyEl = new FakeEl('citation-kb', { 'data-chunk-id': 'empty-1', 'data-doc': 'Empty' })
  root.value.fire('mouseover', emptyEl)
  tick(80)
  await flush()
  fetches[2].resolve({ data: { content: '   ' } })
  await flush()
  assert.equal(popover.float.value.error, 'Not found')

  unmount()
  assert.equal(root.value.listenerCount, 0)

  // 5. embed 模式无抽屉时点击降级到浮层，失败走 loadError，citation-wiki 阻止默认行为。
  const embedRoot = ref(new FakeEl('embed-root'))
  let embedPop = null
  const EmbedComp = defineComponent({
    setup() {
      embedPop = kit.useCitationPopover(embedRoot, {
        mode: 'embed',
        getCacheScope: () => 'embed-scope',
        fetchChunk: async () => { throw new Error('network') },
        loadError: () => 'Load failed',
      })
      return () => null
    },
  })
  const unmountEmbed = mountInMemory(EmbedComp)
  try {
    const errEl = new FakeEl('citation-kb', { 'data-chunk-id': 'err-1', 'data-doc': 'Err' })
    embedRoot.value.fire('click', errEl)
    await flush()
    assert.equal(embedPop.float.value.visible, true)
    assert.equal(embedPop.float.value.error, 'Load failed')
    embedRoot.value.fire('click', webEl)
    assert.equal(embedPop.float.value.type, 'web')
    const wikiEvt = embedRoot.value.fire('click', new FakeEl('citation-wiki'))
    assert.equal(wikiEvt.prevented, true)
    assert.equal(wikiEvt.stopped, true)
  } finally {
    unmountEmbed()
  }
})

test('SSR: ResourceSortControl、GroupDragHandle、CommandOutputView 与 ResultTable 正常渲染', async () => {
  const sortHtml = await renderToString(createSSRApp(() => h(kit.ResourceSortControl, {
    modelValue: 'name_asc',
    labels: {
      title: 'Sort',
      updatedTime: { label: 'Updated', description: 'By updated' },
      createdTime: { label: 'Created', description: 'By created' },
      name: { label: 'Name', description: 'By name' },
      options: {
        recentlyUpdated: 'Newest', earliestUpdated: 'Oldest',
        recentlyCreated: 'Latest', earliestCreated: 'Earliest',
        nameAscending: 'A-Z', nameDescending: 'Z-A',
      },
    },
  })))
  assert.match(sortHtml, /Sort · A-Z/)

  const handleHtml = await renderToString(createSSRApp(() => h(kit.GroupDragHandle, {
    label: 'Drag group',
    title: 'Drag or Alt+Arrow',
  })))
  assert.match(handleHtml, /aria-label="Drag group"/)
  assert.match(handleHtml, /title="Drag or Alt\+Arrow"/)

  const cmdHtml = await renderToString(createSSRApp(() => h(kit.CommandOutputView, {
    view: kit.buildShellExecView({ command: 'echo ok', exit_code: 0, duration_ms: 0, stdout: 'ok' }, null),
    labels: {
      workDir: 'Dir', exitCode: 'Exit', killed: 'Killed', truncated: 'Truncated',
      binarySuppressed: 'Binary', stdout: 'Stdout', stderr: 'Stderr', emptyOutput: 'No output',
    },
  })))
  assert.match(cmdHtml, /echo ok/)
  assert.match(cmdHtml, /Exit 0/)
  assert.match(cmdHtml, /0ms/)

  const tableHtml = await renderToString(createSSRApp(() => h(kit.ResultTable, {
    columns: ['id', 'meta', 'emptyCol'],
    rows: [{ id: 1, meta: { ok: true }, emptyCol: null }],
    labels: { empty: 'No rows', nullValue: 'NULL' },
  })))
  assert.match(tableHtml, /\{&quot;ok&quot;:true\}/)
  assert.match(tableHtml, /NULL/)

  const emptyTableHtml = await renderToString(createSSRApp(() => h(kit.ResultTable, {
    columns: ['id'],
    rows: [],
    labels: { empty: 'No rows', nullValue: 'NULL' },
  })))
  assert.match(emptyTableHtml, /No rows/)
})
