import assert from 'node:assert/strict'
import test from 'node:test'
import { computed, createCommentVNode, createRenderer, createSSRApp, Fragment, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as kit from '@daobi/workbench-kit'

test('命令结果保留选中态、图标、零分、徽标和快捷键提示', async () => {
  assert.ok(kit.ResultItem, '根入口应导出 ResultItem')
  const html = await renderToString(h(kit.ResultItem, {
    index: 0, selected: true, iconName: 'search', title: 'Report', subtitle: 'Draft',
    badge: 'Docs', badgeVariant: 'keyword', score: 0, shortcut: 3,
  }))
  assert.match(html, /<button[^>]+type="button"[^>]*cmdk-item--selected/)
  assert.match(html, /data-cmdk-index="0"/)
  assert.match(html, /href="#t-icon-search"/)
  assert.match(html, />Report</)
  assert.match(html, />Draft</)
  assert.match(html, /cmdk-item__badge--keyword[^>]*>Docs</)
  assert.match(html, /cmdk-item__score[^>]*>0%</)
  assert.match(html, /<kbd[^>]*>⌘<\/kbd><kbd[^>]*>3<\/kbd>/)
})

test('命令结果将标题和副标题中的 HTML 作为纯文本转义', async () => {
  const html = await renderToString(h(kit.ResultItem, {
    index: 0, title: '<b>Notes & tasks</b>', subtitle: '<em title="draft">Preview</em>',
  }))
  assert.ok(html.includes('&lt;b&gt;Notes &amp; tasks&lt;/b&gt;'))
  assert.ok(html.includes('&lt;em title=&quot;draft&quot;&gt;Preview&lt;/em&gt;'))
  assert.doesNotMatch(html, /<b>|<em\b/)
})

test('结果的四个插槽替换默认内容，保留徽标与百分比', async () => {
  assert.ok(kit.ResultItem, '根入口应导出 ResultItem')
  const html = await renderToString(h(kit.ResultItem, {
    index: 1, iconName: 'search', title: 'Fallback', badge: 'File', score: 0.876,
  }, {
    icon: () => h('i', 'Icon'), title: () => h('strong', 'Title'),
    subtitle: () => h('em', 'Subtitle'), actions: () => h('span', 'Open'),
  }))
  for (const text of ['Icon', 'Title', 'Subtitle', 'Open', 'File', '88%']) assert.ok(html.includes('>' + text + '<'))
  assert.match(html, /cmdk-item__badge--default/)
  assert.doesNotMatch(html, /t-icon-search|Fallback|cmdk-item--selected|<kbd/)
})

test('结果组没有内容时隐藏，有内容时保留零计数及可选操作', async () => {
  assert.ok(kit.ResultGroup, '根入口应导出 ResultGroup')
  const group = (slot, action) => renderToString(h(kit.ResultGroup, { label: 'Recent', count: 0, action }, slot))
  for (const slot of [undefined, () => [], () => [createCommentVNode('v-if')], () => h(Fragment, ['  '])]) {
    assert.doesNotMatch(await group(slot, 'Clear'), /cmdk-group|Recent|Clear/)
  }
  const content = () => h('span', 'Notes')
  const html = await group(content, 'Clear')
  assert.match(html, /cmdk-group__label[^>]*>Recent</)
  assert.match(html, /cmdk-group__count[^>]*>\(0\)</)
  assert.match(html, /cmdk-group__action[^>]*>Clear</)
  assert.match(html, /cmdk-group__body.*>Notes</)
  assert.doesNotMatch(await group(content), /cmdk-group__(?:action|spacer)/)
})

test('命令进度在服务端按起点计时，缺少运行文案时省略标签，完成后显示原样输出', async t => {
  assert.ok(kit.SandboxCommandProgress, '根入口应导出 SandboxCommandProgress')
  const now = Date.parse('2026-06-15T12:00:00Z')
  t.mock.timers.enable({ apis: ['Date'], now })
  const progress = { command: 'npm test', started_at: '2026-06-15T11:58:55Z', output: '', done: false }
  const render = (changes, runningAriaLabel) => renderToString(h(kit.SandboxCommandProgress, {
    progress: { ...progress, ...changes }, runningAriaLabel,
  }))
  const running = await render()
  assert.match(running, /aria-busy="true"/)
  assert.match(running, /is-running[^>]*title="npm test"[^>]*>npm test</)
  assert.match(running, />1:05</)
  assert.doesNotMatch(running, /aria-label|<pre|\p{Script=Han}/u)
  assert.match(await render({}, 'Executing'), /aria-label="Executing"/)
  for (const started_at of ['invalid', '2026-06-15T12:01:00Z']) {
    assert.match(await render({ started_at }), />0:00</)
  }
  const finished = await render({ done: true, output: '<ok>' }, 'Executing')
  assert.match(finished, /aria-busy="false"/)
  assert.match(finished, /<pre[^>]*>&lt;ok&gt;</)
  assert.doesNotMatch(finished, /is-running|aria-label|\p{Script=Han}/u)
})

test('运行中的命令进度卸载时清除自己的定时器', t => {
  const timer = Symbol('timer')
  const start = t.mock.method(globalThis, 'setInterval', () => timer)
  const clear = t.mock.method(globalThis, 'clearInterval', () => {})
  const renderer = createRenderer({
    createElement: () => ({}), createComment: () => ({}), createText: () => ({}),
    insert() {}, remove() {}, patchProp() {}, setElementText() {}, setText() {},
  })
  const app = renderer.createApp(kit.SandboxCommandProgress, {
    progress: { command: 'npm test', started_at: new Date().toISOString(), output: '', done: false },
  })
  app.mount({})
  assert.equal(start.mock.callCount(), 1)
  assert.equal(clear.mock.callCount(), 0)
  app.unmount()
  assert.equal(clear.mock.callCount(), 1)
  assert.equal(clear.mock.calls[0].arguments[0], timer)
})

const labels = {
  formatToday: time => 'Today ' + time,
  formatYesterday: time => 'Yesterday ' + time,
  formatThisYear: (month, day, time) => [month, day, time].join('/'),
  formatOtherYear: (year, month, day, time) => [year, month, day, time].join('/'),
}

async function timestamp(value, local, provided) {
  assert.ok(kit.MessageTimestamp, '根入口应导出 MessageTimestamp')
  assert.equal(typeof kit.MESSAGE_TIMESTAMP_LABELS, 'symbol')
  const app = createSSRApp(kit.MessageTimestamp, { value, labels: local })
  if (provided) app.provide(kit.MESSAGE_TIMESTAMP_LABELS, provided)
  return renderToString(app)
}

test('时间戳按本地日期选择四种格式，保留原始 datetime', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 5, 15, 12).getTime() })
  for (const [date, expected] of [
    ['2026-06-15', 'Today 09:08'], ['2026-06-14', 'Yesterday 09:08'],
    ['2026-04-03', '4/3/09:08'], ['2025-12-07', '2025/12/7/09:08'],
  ]) {
    const value = date + 'T09:08:07'
    const html = await timestamp(value, labels)
    assert.match(html, /<time class="conversation-time"/)
    assert.ok(html.includes('datetime="' + value + '"'))
    assert.ok(html.includes('>' + expected + '</time>'))
  }
})

test('时间戳支持对象、ref、计算值和 getter 注入，显式文案优先，缺少文案或有效时间则隐藏', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 5, 15, 12).getTime() })
  const value = '2020-01-02T03:04:05'
  for (const provided of [labels, ref(labels), computed(() => labels), () => labels]) {
    assert.match(await timestamp(value, undefined, provided), />2020\/1\/2\/03:04</)
  }
  const local = { ...labels, formatOtherYear: () => 'Override' }
  assert.match(await timestamp(value, local, labels), />Override</)
  assert.doesNotMatch(await timestamp(value), /<time|\p{Script=Han}/u)
  for (const empty of [undefined, null, '', '  ', 'invalid', 42]) {
    assert.doesNotMatch(await timestamp(empty, labels), /<time|\p{Script=Han}/u)
  }
})
