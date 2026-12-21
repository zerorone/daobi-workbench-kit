import assert from 'node:assert/strict'
import test from 'node:test'
import { createRenderer, h, ref } from 'vue'
import * as kit from '../src/primitives/chat/useChatSandboxPanel.ts'
import { useArtifactDrawerController } from '../src/primitives/shell/useArtifactDrawerController.ts'

function mountPanel(t, storage) {
  const viewport = Object.assign(new EventTarget(), { innerWidth: 1920 })
  for (const [key, value] of Object.entries({ window: viewport, localStorage: storage })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const renderer = createRenderer({ insert() {}, remove() {}, createComment: () => ({}) })
  let panel
  const child = {
    setup() {
      panel = kit.useChatSandboxPanel()
      return () => null
    },
  }
  const app = renderer.createApp({
    setup() {
      kit.provideChatSandboxPanel()
      return () => h(child)
    },
  })
  app.mount({})
  const resize = width => {
    viewport.innerWidth = width
    viewport.dispatchEvent(new Event('resize'))
  }
  return { panel, resize, unmount: () => app.unmount() }
}

const denied = () => { throw new Error('拒绝访问') }
for (const storage of [undefined, { getItem: denied, setItem: denied }]) {
  const reason = storage ? '存储读写被拒' : '无存储'
  test(reason + '时仍可使用面板，卸载后停止限制宽度', t => {
    const { panel, resize, unmount } = mountPanel(t, storage)
    assert.equal(panel.width.value, 420)
    panel.setWidth(700)
    resize(1100)
    assert.equal(panel.width.value, 620)
    resize(1600)
    assert.equal(panel.width.value, 700)
    unmount()
    resize(800)
    assert.equal(panel.width.value, 700)
  })
}

test('视口暂时缩窄保留持久化宽度，手动拖拽受上下限约束', t => {
  const values = new Map([['sandbox_panel_width', '1200']])
  const { panel, resize, unmount } = mountPanel(t, {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
  })
  resize(1280)
  assert.equal(panel.width.value, 800)
  assert.equal(values.get('sandbox_panel_width'), '1200')
  resize(1920)
  assert.equal(panel.width.value, 1200)
  panel.setWidth(200)
  assert.equal(values.get('sandbox_panel_width'), '320')
  panel.setWidth(1800)
  assert.equal(panel.width.value, 1200)
  unmount()
})

test('同一文件夹切换开关，不同消息切换焦点，连续预览不关闭', t => {
  const { panel, unmount } = mountPanel(t)
  const messageId = ref('a')
  const { openArtifactDrawer } = useArtifactDrawerController({
    hasArtifacts: ref(true), messageId, embeddedMode: () => false, sandboxPanel: panel,
  })
  openArtifactDrawer()
  assert.equal(panel.artifactFocus.value.messageId, 'a')
  openArtifactDrawer()
  assert.equal(panel.visible.value, false)
  assert.equal(panel.artifactFocus.value, null)
  openArtifactDrawer()
  messageId.value = 'b'
  openArtifactDrawer()
  assert.equal(panel.artifactFocus.value.messageId, 'b')
  panel.open('terminal')
  openArtifactDrawer()
  assert.equal(panel.activeTab.value, 'artifacts')
  openArtifactDrawer(0)
  const first = panel.artifactFocus.value.nonce
  openArtifactDrawer(0)
  assert.equal(panel.visible.value, true)
  assert.equal(panel.artifactFocus.value.previewIndex, 0)
  assert.ok(panel.artifactFocus.value.nonce > first)
  panel.clearArtifactFocus()
  assert.equal(panel.artifactFocus.value, null)
  unmount()
})
