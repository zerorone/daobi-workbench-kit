import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '@daobi/workbench-kit'

const refs = [
  { id: 'web', chunk_type: 'web_search' },
  { id: 'faq', chunk_type: 'faq' },
  { id: 'doc', knowledge_title: 'A&B.pdf', knowledge_base_id: 'one' },
]

test('引文按文档、FAQ 或序号匹配检索片段，跳过网页并保留未知编号', () => {
  assert.equal(kit.resolveCitationChunkId('1', {}, refs), 'faq')
  assert.equal(kit.resolveCitationChunkId('FAQ-1', {}, refs), 'faq')
  assert.equal(kit.resolveCitationChunkId('DOC-1', {}, refs), 'doc')
  assert.equal(kit.resolveCitationChunkId('1', { doc: ' a&b ' }, refs), 'doc')
  assert.equal(kit.resolveCitationChunkId('99', { kbId: 'one' }, refs), 'doc')
  assert.equal(kit.resolveCitationChunkId('99', {}, refs), '99')
})

test('HTML 转义覆盖属性分隔符，引文占位往返保留正文、链接与文档片段', () => {
  assert.equal(kit.escapeHtml('"<&>'), '&quot;&lt;&amp;&gt;')
  const input = '正文<kb doc="A&B.pdf" chunk_id="1"/><web url="https://a.example.org/?x=1&y=2" title="甲&乙"/>[[x|<标题>]]'
  const { content, htmlSnippets } = kit.extractCitationHtmlPlaceholders(input, refs)
  assert.equal(htmlSnippets.length, 3)
  assert.doesNotMatch(content, /<|\[\[/)
  const html = kit.restoreCitationHtmlPlaceholders(content, htmlSnippets)
  assert.match(html, /^正文<span .*data-chunk-id="doc" data-doc="A&amp;B.pdf"/)
  assert.ok(html.includes('href="https://a.example.org/?x=1&amp;y=2"'))
  assert.ok(html.includes('>甲&amp;乙</span>'))
  assert.ok(html.endsWith('&lt;标题&gt;'))
  assert.equal(kit.preprocessCitationTags('<kb doc="无片段"/><web title="无链接"/>'), '')
})

test('流式引文只隐藏未完成标签，合并相邻引用时保留代码围栏', () => {
  const tag = '<kb doc="手册" chunk_id="1"/>'
  assert.equal(kit.stripIncompleteCitationTag('正文<web url="a'), '正文')
  assert.equal(kit.stripIncompleteCitationTag('正文' + tag), '正文' + tag)
  assert.equal(kit.stripIncompleteCitationTag('a < b'), 'a < b')
  assert.equal(kit.joinCitationTagsToPreviousLine('正文\n\n' + tag + '\n' + tag), '正文 ' + tag + ' ' + tag)
  const fenced = '~~~js\n  a()\n~~~\n' + tag
  assert.equal(kit.joinCitationTagsToPreviousLine(fenced), fenced)
  const { text, tags } = kit.preserveCitationTags(fenced)
  assert.equal(kit.restoreCitationTags(text, tags), fenced)
})

test('独立 Markdown 去重文档来源，网页转为链接并保留代码缩进', () => {
  const input = '正文 <kb doc="手册"/>\n<kb doc="手册"/>\n    a()\n<web title="主页" url="https://example.org"/>'
  assert.deepEqual(kit.stripCitationTagsForMarkdown(input), {
    text: '正文\n    a()\n[主页](https://example.org)', sources: ['手册'],
  })
})

test('插话预览与提前到达的服务器消息合并，保留提及和持久化位置', () => {
  const list = []
  const item = { steer_id: 'local', content: '补充', mentioned_items: [{ id: 'file' }] }
  const preview = kit.previewSteerMessage(list, item)
  assert.equal(kit.previewSteerMessage(list, item), preview)
  const received = { id: 'u', role: 'user', steer_id: 'server' }
  list.push(received)
  assert.equal(kit.reconcileSteerMessageId(list, 'local', 'server'), received)
  kit.discardSteerPreview(list, 'server')
  assert.deepEqual(list, [{ id: 'u', role: 'user', steer_id: 'server', mentioned_items: [{ id: 'file' }] }])
  kit.previewSteerMessage(list, item)
  kit.discardSteerPreview(list, 'local')
  assert.deepEqual(list, [received])
})

test('插话回执封存前段，重放复用后段且单次回答结束不代表整轮完成', () => {
  const first = { id: 'a', request_id: 'r', role: 'assistant', agentEventStream: [{ type: 'thinking' }] }
  const list = [first]
  const user = kit.previewSteerMessage(list, { steer_id: 's', content: '再问' })
  assert.equal(first.is_completed, undefined)
  const last = kit.forkAfterInjectedUser(list, first, user, 's')
  assert.equal(first.agentEventStream[0].done, true)
  assert.equal(kit.isAssistantTurnComplete(first), false)
  assert.equal(kit.persistedAssistantId(last), 'a')
  assert.equal(kit.resetSteerTurnForReplay(list, 'r'), first)
  assert.equal(kit.forkAfterInjectedUser(list, first, user, 's'), last)
  assert.equal(list.length, 3)
  assert.equal(last.is_completed, false)
  last.agentEventStream.push({ type: 'answer', done: true })
  assert.equal(kit.isAssistantTurnComplete(last), false)
  last.agentEventStream.push({ type: 'agent_complete' })
  assert.equal(kit.isAssistantTurnComplete(last), true)
})

test('历史插话以注入事件划分，尾段继承未完成状态和引用，重复展开不新增行', () => {
  const assistant = {
    id: 'a', request_id: 'r', role: 'assistant', content: '后段', is_completed: false,
    knowledge_references: refs,
    agentEventStream: [
      { type: 'answer', content: '前段' },
      ...kit.steerStepEvents({ user_messages_before: ['u'] }),
      { type: 'answer', content: '后段' },
    ],
  }
  const user = { id: 'u', role: 'user', request_id: 'r' }
  const rows = kit.expandSteerForksInHistory([assistant, user])
  assert.deepEqual(rows.map(row => row.id), ['a', 'u', 'a:steer:1'])
  assert.deepEqual(rows.map(row => row.content), ['前段', undefined, '后段'])
  assert.deepEqual(rows[0].knowledge_references, [])
  assert.equal(rows[2].knowledge_references, refs)
  assert.equal(rows[2].is_completed, false)
  assert.equal(kit.persistedAssistantId(rows[2]), 'a')
  assert.deepEqual(kit.expandSteerForksInHistory(rows), rows)
})
