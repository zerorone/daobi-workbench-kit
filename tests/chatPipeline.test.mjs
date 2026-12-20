import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '@daobi/workbench-kit'

test('工具区分未配置知识库和缺少检索能力，兼容旧名与未知工具', () => {
  const scope = { vector: false, keyword: false, graph: true, faq: false }
  assert.deepEqual(kit.evaluateToolRequirement('search_knowledge', scope, false), { ok: false, missKind: 'needsKb' })
  assert.deepEqual(kit.evaluateToolRequirement('search_knowledge', scope, true), { ok: false, missKind: 'needsRag' })
  assert.deepEqual(kit.evaluateToolRequirement('knowledge_search', { ...scope, keyword: true }, true),
    { ok: true, missKind: 'none' })
  assert.deepEqual(kit.evaluateToolRequirement('external_tool', scope, false), { ok: true, missKind: 'none' })
  assert.equal(kit.toolsConsumeFiles(['thinking', 'todo_write']), false)
  assert.equal(kit.toolsConsumeFiles(['external_tool']), true)
  assert.equal(kit.toolsConsumeFiles(['read_document']), true)
})

test('快速问答隐含检索要求，辅助工具单独使用时仍按能力筛选', () => {
  assert.equal(kit.deriveKbFilterFromTools(['thinking']), null)
  assert.deepEqual(kit.deriveKbFilterFromTools(['read_document', 'list_documents']), { any_of: ['vector', 'keyword'] })
  assert.equal(kit.kbSatisfiesToolRequirements(null, []), true)
  assert.equal(kit.kbSatisfiesToolRequirements(null, ['read_document']), false)
  assert.equal(kit.kbSatisfiesAgentRequirements({ graph: true }, 'quick-answer', []), false)
  assert.equal(kit.kbSatisfiesAgentRequirements({ vector: true }, 'quick-answer', []), true)
})

test('图谱并行任务按首尾时间聚合，只统计叶节点，保留原始分片明细', () => {
  assert.equal(kit.knowledgeSpansPayloadHasTrace({ trace: {} }), false)
  assert.equal(kit.knowledgeSpansPayloadHasTrace({ trace: {}, current_attempt: 1 }), true)
  const first = { name: 'postprocess.graph.chunk[0]', kind: 'task', status: 'done',
    started_at: '2026-01-01T00:00:00Z', duration_ms: 3000 }
  const second = { name: 'postprocess.graph.chunk[1]', kind: 'task', status: 'failed',
    started_at: '2026-01-01T00:00:01Z', finished_at: '2026-01-01T00:00:04Z' }
  const pending = { name: 'postprocess.summary', kind: 'task', status: 'pending' }
  const stage = { name: 'postprocess', kind: 'stage', status: 'running', children: [first, pending, second] }
  const grouped = kit.groupPostprocessGraphSpans(stage)
  const graph = grouped.children[0]
  assert.deepEqual(graph.children, [first, second])
  assert.equal(graph.status, 'failed')
  assert.equal(graph.duration_ms, 4000)
  assert.equal(grouped.children[1], pending)
  assert.equal(stage.children.length, 3)
  assert.deepEqual(kit.summarizePostprocessTasks({ children: [grouped] }),
    { running: 1, failed: 1, completed: 1, other: 0, total: 3 })
  const active = kit.groupPostprocessGraphSpans({ ...stage, children: [second, { ...first, status: 'running' }] })
  assert.equal(active.children[0].status, 'running')
  assert.equal(active.children[0].finished_at, null)
})

test('历史恢复只根据实际引文补检索事件，保留已有回答并可重复调用', () => {
  const refs = [{ knowledge_id: 'd' }, { knowledge_id: 'd' }, { chunk_type: 'web_search' }]
  const answer = { type: 'answer', content: '已有回答', done: true }
  const item = { is_completed: false, content: '正文', knowledge_references: refs, agentEventStream: [answer] }
  kit.ensureRagPipelineHistoryStream(item)
  assert.deepEqual(item.agentEventStream, [answer])
  item.is_completed = true
  kit.ensureRagPipelineHistoryStream(item)
  kit.ensureRagPipelineHistoryStream(item)
  assert.deepEqual(item.agentEventStream.map(e => e.tool_name ?? e.type), ['query_understand', 'knowledge_search', 'answer'])
  assert.deepEqual(item.agentEventStream[1].tool_data, {
    count: 3, doc_count: 2, web_count: 1, search_source: 'mixed', kb_counts: { d: 2 }, results: refs,
  })
  assert.equal(item.agentEventStream[2], answer)
  const plain = { is_completed: true, content: '纯文本' }
  kit.ensureRagPipelineHistoryStream(plain)
  assert.deepEqual(plain.agentEventStream, [{ type: 'answer', content: '纯文本', done: true }])
  assert.equal(kit.hasRagPipelineToolEvents(plain.agentEventStream), false)
})

test('全部步骤完成后按是否已检索区分等待状态，思考或回答到达后立即隐藏', () => {
  const state = { isCompleted: false, hasAnswer: false, hasThinkingEvent: false,
    stepCount: 1, allStepsDone: true, hasCompletedRetrievalStep: true }
  assert.equal(kit.getRagPipelineWaitKind(state), 'model')
  assert.equal(kit.getRagPipelineWaitKind({ ...state, hasCompletedRetrievalStep: false }), 'preparing')
  for (const change of [{ stepCount: 0 }, { allStepsDone: false }, { hasAnswer: true },
    { hasThinkingEvent: true }, { isCompleted: true }]) {
    assert.equal(kit.getRagPipelineWaitKind({ ...state, ...change }), 'none')
  }
})

test('等待提示延迟出现，切换阶段重置超时，快速完成和销毁均取消回调', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const states = []
  const controller = kit.createRagWaitController(view => states.push(view))
  controller.update('model')
  t.mock.timers.tick(249)
  controller.update('none')
  t.mock.timers.tick(1)
  assert.deepEqual(states, [])
  controller.update('preparing')
  t.mock.timers.tick(250)
  assert.deepEqual(states, [{ kind: 'preparing', stalled: false }])
  t.mock.timers.tick(1000)
  controller.update('model')
  t.mock.timers.tick(59_999)
  assert.equal(states.length, 2)
  assert.deepEqual(states.at(-1), { kind: 'model', stalled: false })
  t.mock.timers.tick(1)
  assert.deepEqual(states.at(-1), { kind: 'model', stalled: true })
  controller.update('none')
  assert.deepEqual(states.at(-1), { kind: 'none', stalled: false })
  controller.update('model')
  controller.dispose()
  t.mock.timers.tick(61_000)
  assert.equal(states.length, 4)
})
