import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createRenderer, createSSRApp, h, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as kit from '@daobi/workbench-kit'
import { splitTopLevelSelectors } from '../src/primitives/shell/spotlightGuide.ts'

test('来源筛选在无全局组件时按渠道渲染图标，未知来源回退首项，图片保留替代文字', async () => {
  assert.ok(kit.SessionSourceFilter)
  const sources = [
    { value: 'web', label: '网页' },
    { value: 'api', label: '接口' },
    { value: 'embed:1', label: '嵌入' },
    { value: 'im:1', label: '其它' },
    { value: 'im:2', label: '客服', logo: '/logo.svg' },
  ]
  const render = current => renderToString(h(kit.SessionSourceFilter, { current, sources, inline: true }))
  assert.match(await render('unknown'), />网页</)
  for (const [current, icon] of [['unknown', 'chat'], ['api', 'server'], ['embed:1', 'code'], ['im:1', 'link']]) {
    const html = await render(current)
    assert.match(html, new RegExp('t-icon-' + icon + '\\b'))
    assert.match(html, /aria-haspopup="listbox"/)
    assert.match(html, /aria-expanded="false"/)
    assert.match(html, /t-icon-chevron-down/)
  }
  assert.match(await render('im:2'), /<img[^>]+src="\/logo.svg"[^>]+alt="客服"/)
})

// 通过真实的挂载和测量验证共享包，未渲染的消息不应参与轨道高度计算。
function measureMinimap(clientHeight, bottomInset) {
  const renderer = createRenderer({
    patchProp() {}, insert() {}, remove() {}, setText() {}, setElementText() {},
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    parentNode: () => null, nextSibling: () => null,
  })
  const messages = ['first', 'second', 'third', 'unmounted'].map(id => ({ id, role: 'user' }))
  const anchors = [0, 55, 120].map((top, i) => ({
    dataset: { messageId: messages[i].id },
    getBoundingClientRect: () => ({ top, bottom: top + 20, height: 20 }),
  }))
  const container = {
    clientHeight, scrollHeight: 500, scrollTop: 40, clientWidth: 400, offsetWidth: 400,
    getBoundingClientRect: () => ({ top: 10, left: 0, width: 400 }),
    querySelectorAll: () => anchors, querySelector: () => null,
    addEventListener() {}, removeEventListener() {},
  }
  let frame
  let minimap
  const app = renderer.createApp({
    setup() {
      minimap = kit.useChatQuestionMinimap({ scrollContainer: shallowRef(container), messages })
      return () => null
    },
  })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    requestAnimationFrame(callback) { frame = callback; return 1 },
    getComputedStyle: () => ({ scrollPaddingBottom: bottomInset + 'px', getPropertyValue: () => '' }),
    addEventListener() {}, removeEventListener() {},
  } })
  try {
    app.mount({})
    frame()
    return { trackHeight: minimap.trackHeight.value, visibleIds: [...minimap.visibleIds.value] }
  } finally {
    app.unmount()
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
}

test('小地图按真实锚点居中计算轨道，排除未挂载消息和输入栏遮挡', () => {
  assert.equal(measureMinimap(100, 0).trackHeight, 32)
  assert.equal(measureMinimap(48, 0).trackHeight, 24)
  assert.deepEqual(measureMinimap(100, 0).visibleIds, ['first', 'second'])
  assert.deepEqual(measureMinimap(100, 60).visibleIds, ['first'])
})

test('小地图在容器溢出前隐藏，左侧轨道向右展开跟随预览，不另绘滚动条', async () => {
  assert.ok(kit.ChatQuestionMinimap)
  const html = await renderToString(h(kit.ChatQuestionMinimap, { scrollContainer: null, messages: [] }))
  assert.doesNotMatch(html, /<nav/)
  const source = readFileSync(new URL('../src/primitives/chat/ChatQuestionMinimap.vue', import.meta.url), 'utf8')
  assert.match(source, /left: var\(--chat-content-inset, 20px\)/)
  assert.match(source, /top: 50%/)
  assert.match(source, /transform: translateY\(-50%\)/)
  assert.match(source, /question-minimap__bridge/)
  assert.match(source, /CLOSE_DELAY_MS = 180/)
  assert.match(source, /scaleX\(/)
  assert.match(source, /scrollbar-width: none/)
  assert.doesNotMatch(source, /question-minimap__(?:kicker|viewport|row--active)|flex-direction: row-reverse|font: inherit/)
})

test('抽屉保留独立的标题操作区与步骤栏，宽度受视口限制', () => {
  assert.ok(kit.SettingDrawer)
  assert.equal(kit.SETTING_DRAWER_HEADER_ACTIONS_ID.description, 'settingDrawerHeaderActionsId')
  assert.equal(typeof kit.SETTING_DRAWER_DEFAULT_LABELS, 'symbol')
  const source = readFileSync(new URL('../src/primitives/shell/SettingDrawer.vue', import.meta.url), 'utf8')
  assert.match(source, /:id="headerActionsId"/)
  assert.match(source, /<slot name="header-actions"/)
  assert.match(source, /<slot name="header-extra"/)
  assert.match(source, /\.setting-drawer__header-actions:empty\s*\{\s*display: none/)
  assert.match(source, /window\.innerWidth/)
  assert.match(source, /max-width: 100vw/)
})

test('无 window 时引导可挂载、调用公开方法并卸载，关闭不会触发完成', async () => {
  assert.ok(kit.SpotlightGuide)
  assert.equal(typeof window, 'undefined')
  const renderer = createRenderer({
    patchProp() {}, insert() {}, remove() {}, setText() {}, setElementText() {},
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    parentNode: () => null, nextSibling: () => null, querySelector: () => ({}),
  })
  const events = []
  const app = renderer.createApp(kit.SpotlightGuide, {
    active: false, steps: [{ key: 'intro', target: '.target' }],
    'onUpdate:active': value => events.push(value),
    onStepChange: step => events.push(step),
    onFinish: () => events.push('finish'),
  })
  const guide = app.mount({})
  try {
    await guide.open()
    guide.close()
    assert.deepEqual(events, [true, { fromKey: 'intro', toKey: 'intro', index: 0 }, false])
  } finally {
    app.unmount()
  }
})

test('引导 SSR 默认采用步骤原文，支持文案解析和隐藏交互提示', async () => {
  assert.ok(kit.SpotlightGuide)
  const steps = [{ key: 'intro', title: '欢迎', desc: '引导说明', interact: true }]
  const render = async props => {
    const ctx = {}
    await renderToString(createSSRApp(kit.SpotlightGuide, { steps, active: true, ...props }), ctx)
    return ctx.teleports.body
  }
  const html = await render({})
  assert.match(html, /aria-label="欢迎"/)
  assert.match(html, /引导说明/)
  assert.match(html, /跳过引导/)
  assert.doesNotMatch(html, /guide__actions-main/)
  const translated = await render({
    resolveStep: step => ({ title: step.key, desc: '自定义说明' }),
    labels: { skip: '退出', stepOf: (i, n) => '进度 ' + i + '-' + n, interactHint: '' },
  })
  assert.match(translated, /aria-label="intro"/)
  assert.match(translated, /自定义说明/)
  assert.match(translated, /aria-label="退出"/)
  assert.match(translated, /进度 1-1/)
  assert.doesNotMatch(translated, /guide__interact-hint/)
  assert.match(await render({ labels: { interactHint: '点击目标' } }), /点击目标/)
})

test('引导目标选择器仅按顶层逗号拆分，保留伪类、属性引号括号与转义逗号', () => {
  assert.deepEqual(
    splitTopLevelSelectors('.primary:not(.disabled), .fallback'),
    ['.primary:not(.disabled)', '.fallback'],
  )
  assert.deepEqual(
    splitTopLevelSelectors(':is(.a, .b), .c'),
    [':is(.a, .b)', '.c'],
  )
  assert.deepEqual(
    splitTopLevelSelectors('[data-label="a],b"]'),
    ['[data-label="a],b"]'],
  )
  assert.deepEqual(
    splitTopLevelSelectors(`[data-label='a,b'], .fallback`),
    [`[data-label='a,b']`, '.fallback'],
  )
  assert.deepEqual(
    splitTopLevelSelectors('.foo\\,bar, .baz'),
    ['.foo\\,bar', '.baz'],
  )
})
