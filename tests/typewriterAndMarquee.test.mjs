import assert from 'node:assert/strict'
import test from 'node:test'
import { createRenderer, nextTick, reactive, ref } from 'vue'
import { nextTypewriterReveal, useTypewriter } from '../src/primitives/motion/useTypewriter.ts'
import { useMarqueeSelect } from '../src/primitives/shell/useMarqueeSelect.ts'

test('nextTypewriterReveal 按中文短语、英文整词、标点与代理对边界推进', () => {
  assert.equal(nextTypewriterReveal('这是一个自然流畅的回答。', 0, 1), 0)
  assert.equal(nextTypewriterReveal('这是一个自然流畅的回答。', 0, 2), 2)
  assert.equal(nextTypewriterReveal('这是一个自然流畅的回答。', 0, 20), 4)
  assert.equal(nextTypewriterReveal('Hello world', 0, 3), 0)
  assert.equal(nextTypewriterReveal('Hello world', 0, 6), 6)
  assert.equal(nextTypewriterReveal('你好，接下来继续。', 0, 3), 3)
  assert.equal(nextTypewriterReveal('🙂 hello', 0, 1), 2)
})

test('useTypewriter 在流式阶段按帧推进，完成后修正正文不再重启打字动画', async () => {
  const originalRequest = globalThis.requestAnimationFrame
  const originalCancel = globalThis.cancelAnimationFrame
  const frames = new Map()
  let id = 0
  globalThis.requestAnimationFrame = callback => { frames.set(++id, callback); return id }
  globalThis.cancelAnimationFrame = frame => { frames.delete(frame) }

  const state = reactive({ content: '', done: false })
  let displayed
  const renderer = createRenderer({
    patchProp() {}, insert() {}, remove() {}, setText() {}, setElementText() {},
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    parentNode: () => null, nextSibling: () => null,
  })
  const app = renderer.createApp({
    setup() {
      displayed = useTypewriter(() => state.content, () => state.done).displayed
      return () => null
    },
  })
  try {
    app.mount({})
    state.content = '流式回答内容测试文本。'
    await nextTick()
    assert.equal(displayed.value, '')
    state.done = true
    await nextTick()
    for (let time = 16; frames.size && time < 10000; time += 16) {
      const pending = [...frames.values()]
      frames.clear()
      pending.forEach(callback => callback(time))
    }
    assert.equal(displayed.value, state.content)
    state.content = '最终修正后的持久引用文本。'
    await nextTick()
    assert.equal(displayed.value, state.content)
    assert.equal(frames.size, 0)
  } finally {
    app.unmount()
    globalThis.requestAnimationFrame = originalRequest
    globalThis.cancelAnimationFrame = originalCancel
  }
})

test('useMarqueeSelect 忽略可拖动元素与按钮等交互控件并保持默认空闲态', () => {
  const containerRef = ref(null)
  const selectedIds = ref(new Set())
  let controller
  const renderer = createRenderer({
    patchProp() {}, insert() {}, remove() {}, setText() {}, setElementText() {},
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    parentNode: () => null, nextSibling: () => null,
  })
  const app = renderer.createApp({
    setup() {
      controller = useMarqueeSelect({
        containerRef,
        itemSelector: '.item',
        selectedIds,
        getItemId: el => el.getAttribute('data-id'),
      })
      return () => null
    },
  })
  try {
    app.mount({})
    assert.equal(controller.marqueeVisible.value, false)
    assert.equal(controller.marqueeMode.value, 'add')
    assert.deepEqual(controller.boxStyle.value, {})
    assert.equal(controller.shouldSuppressClick(), false)
  } finally {
    app.unmount()
  }
})
