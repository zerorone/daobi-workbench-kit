import assert from 'node:assert/strict'
import test from 'node:test'
import { computed, createRenderer, createSSRApp, h, nextTick, ref, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as kit from '../dist/index.js'

const labels = {
  configured: 'Ready', unconfigured: 'Empty', configure: 'Set', update: 'Edit', remove: 'Remove',
  confirmRemovePrompt: 'Remove?', confirmRemove: 'Confirm', inputPlaceholder: 'Value', cancel: 'Cancel', save: 'Save',
  savedToast: 'Saved', removedToast: 'Removed', saveFailed: 'Save failed', removeFailed: 'Remove failed',
}

async function credentials(fields, provided, local) {
  assert.ok(kit.CredentialResource)
  assert.equal(typeof kit.CREDENTIAL_RESOURCE_LABELS, 'symbol')
  const app = createSSRApp(kit.CredentialResource, {
    fields, labels: local, api: {}, notify: assert.fail,
    meta: { first: { configured: true }, second: { configured: false } },
  })
  if (provided) app.provide(kit.CREDENTIAL_RESOURCE_LABELS, provided)
  return renderToString(app)
}

test('凭证通过对象、ref、计算值或 getter 注入文案，显式传入优先，缺省时留空', async () => {
  const first = { key: 'first', label: 'First field' }
  for (const provided of [labels, ref(labels), computed(() => labels), () => labels]) {
    const html = await credentials([first], provided)
    assert.match(html, />Ready</)
    assert.doesNotMatch(html, /First field|credential-row-label/)
  }
  const local = await credentials([first], labels, { ...labels, configured: 'Local' })
  assert.match(local, />Local</)
  assert.doesNotMatch(local, /Ready/)
  const empty = await credentials([first])
  assert.match(empty, /credential-faux-text[^>]*><\/span>/)
  assert.doesNotMatch(empty, /undefined|\p{Script=Han}/u)
})

test('多字段各自显示标题与配置状态', async () => {
  const html = await credentials([{ key: 'first', label: 'First field' }, { key: 'second', label: 'Second field' }], labels)
  assert.match(html, /First field.*Ready.*Edit.*Remove.*Second field.*Empty.*Set/s)
})

const thinkLabels = { thinking: 'Running', completed: 'Done', completedAlt: 'Finished' }

test('流式思考显示脉冲和转义文本，历史内容初始折叠，完成图标支持插槽', async () => {
  assert.ok(kit.DeepThink)
  const render = (deepSession, slots) => renderToString(h(kit.DeepThink, { deepSession, labels: thinkLabels }, slots))
  const running = await render({ thinking: true, thinkContent: '<code>' })
  assert.match(running, /thinking-dot.*indicator-ring.*Running.*&lt;code&gt;/s)
  assert.doesNotMatch(running, /done-icon|display:none/)
  const done = await render({ thinking: false, thinkContent: 'Result' })
  assert.match(done, /<svg[^>]*fill="currentColor"[^>]*aria-label="Finished"/)
  assert.match(done, /Done.*display:\s*none.*Result/s)
  const custom = await render(undefined, { 'done-icon': () => h('i', 'Custom') })
  assert.match(custom, /<i[^>]*>Custom<\/i>/)
  assert.doesNotMatch(custom, /done-icon|<img/)
})

test('记忆行由宿主翻译五种类型，默认折叠，根节点不带时间线缩进', async () => {
  assert.ok(kit.ChatMemoryStep)
  const kinds = ['profile', 'preference', 'fact', 'task', 'interest']
  const memories = kinds.map(kind => ({ kind, id: kind, content: '<' + kind + '>' }))
  const labels = { summary: n => n + ' used', kindLabel: kind => 'Label ' + kind, hint: 'Help', forgetTitle: 'Forget' }
  const render = props => renderToString(h(kit.ChatMemoryStep, { memories, labels, ...props }))
  const collapsed = await render({})
  assert.match(collapsed, /^<div class="chat-memory-step tree-child memory-step"/)
  assert.match(collapsed, /aria-expanded="false".*t-icon-bookmark.*5 used.*t-icon-chevron-right/s)
  assert.doesNotMatch(collapsed, /memory-row|tree-child-last/)
  const root = await render({ variant: 'root', isLast: true, expanded: true, forgettingId: 'task' })
  assert.match(root, /^<div class="chat-memory-step memory-root"/)
  assert.doesNotMatch(root, /tree-child|t-icon-bookmark/)
  assert.match(root, /t-icon-chevron-down.*title="Forget".*Help/s)
  assert.equal(root.match(/<button[^>]* disabled/g)?.length, 1)
  for (const kind of kinds) {
    assert.ok(root.includes('Label ' + kind))
    assert.ok(root.includes('&lt;' + kind + '&gt;'))
  }
})

// 挂载真实按钮并按可见文案触发点击，时间由测试时钟推进。
function mountRows(t) {
  const make = (tag, text = '') => ({ tag, text, children: [], addEventListener() {}, removeEventListener() {} })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: make } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  const renderer = createRenderer({
    createElement: tag => make(tag), createText: text => make('text', text), createComment: () => make('comment'),
    setText(el, text) { el.text = text }, setElementText(el, text) { el.text = text; el.children = [] },
    patchProp(el, name, _, value) { el[name] = value },
    insert(el, parent, anchor) {
      el.parent = parent
      parent.children.splice(anchor ? parent.children.indexOf(anchor) : parent.children.length, 0, el)
    },
    remove(el) { el.parent.children.splice(el.parent.children.indexOf(el), 1) },
    parentNode: el => el.parent,
    nextSibling: el => el.parent.children[el.parent.children.indexOf(el) + 1],
  })
  const root = make('root')
  const api = shallowRef({ async remove() {} })
  const fields = ref(['one', 'two'].map(key => ({ key, label: key })))
  const meta = { one: { configured: true }, two: { configured: true } }
  const app = renderer.createApp(() => h(kit.CredentialResource, { fields: fields.value, labels, meta, api: api.value, notify: assert.fail }))
  app.mount(root)
  const nodes = node => [node, ...node.children.flatMap(nodes)]
  const texts = () => nodes(root).map(el => el.text).filter(Boolean)
  async function click(name) {
    const target = nodes(root).find(el => el.tag === 'button' && nodes(el).some(child => child.text === name))
    assert.ok(target, name)
    await target.onClick()
    await nextTick()
  }
  return {
    texts, click, async remove() { await click('Remove'); await click('Confirm') },
    async setFields(keys) {
      fields.value = keys.map(key => ({ key, label: key }))
      await nextTick()
    },
    async changeResource() {
      api.value = { async remove() {} }
      meta.one.configured = meta.two.configured = false
      await nextTick()
    },
    unmount: () => app.unmount(),
  }
}

test('移除反馈保留 2400ms，到期后恢复未配置状态', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const rows = mountRows(t)
  await rows.remove()
  t.mock.timers.tick(2399)
  await nextTick()
  assert.ok(rows.texts().includes('Removed'))
  t.mock.timers.tick(1)
  await nextTick()
  assert.ok(rows.texts().includes('Empty'))
  assert.ok(!rows.texts().includes('Removed'))
  rows.unmount()
})

test('切换资源清理所有移除反馈，卸载不重复清理', async t => {
  const start = t.mock.method(globalThis, 'setTimeout', () => Symbol('timer'))
  const clear = t.mock.method(globalThis, 'clearTimeout', () => {})
  const rows = mountRows(t)
  await rows.remove()
  await rows.remove()
  assert.equal(rows.texts().filter(value => value === 'Removed').length, 2)
  const timers = start.mock.calls.filter(call => call.arguments[1] === 2400).map(call => call.result)
  assert.equal(timers.length, 2)
  const cleared = () => clear.mock.calls.map(call => call.arguments[0]).filter(id => timers.includes(id))
  assert.deepEqual(cleared(), [])
  await rows.changeResource()
  assert.deepEqual(cleared(), timers)
  assert.equal(rows.texts().filter(value => value === 'Empty').length, 2)
  rows.unmount()
  assert.deepEqual(cleared(), timers)
})

test('带移除提示的凭证行卸载时取消未到期的定时器', async t => {
  const start = t.mock.method(globalThis, 'setTimeout', () => Symbol('timer'))
  const clear = t.mock.method(globalThis, 'clearTimeout', () => {})
  const rows = mountRows(t)
  await rows.remove()
  const timer = start.mock.calls.find(call => call.arguments[1] === 2400).result
  const cancellations = () => clear.mock.calls.filter(call => call.arguments[0] === timer).length
  assert.equal(cancellations(), 0)
  rows.unmount()
  assert.equal(cancellations(), 1)
})

test('动态移除字段时取消该字段的移除定时器，不影响保留字段', async t => {
  const start = t.mock.method(globalThis, 'setTimeout', () => Symbol('timer'))
  const clear = t.mock.method(globalThis, 'clearTimeout', () => {})
  const rows = mountRows(t)
  await rows.remove()
  await rows.remove()
  const [firstTimer, secondTimer] = start.mock.calls.filter(call => call.arguments[1] === 2400).map(call => call.result)
  assert.ok(firstTimer && secondTimer)
  await rows.setFields(['two'])
  assert.deepEqual(
    clear.mock.calls.map(call => call.arguments[0]).filter(id => id === firstTimer || id === secondTimer),
    [firstTimer],
  )
  await rows.setFields(['one', 'two'])
  assert.ok(rows.texts().includes('Ready'))
  rows.unmount()
})
