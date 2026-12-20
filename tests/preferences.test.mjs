import assert from 'node:assert/strict'
import test from 'node:test'
import * as storage from '../src/primitives/preferences/preferenceStorage.ts'
import { configureTheme, useTheme, initTheme, reloadThemeFromStorage } from '../src/primitives/preferences/useTheme.ts'
import {
  SANS_STACKS, MONO_STACKS, FONT_SCALES, FONT_SIZE_SCALES, useFont, initFont, reloadFontFromStorage,
  detectPlatform, visibleSansKeys, visibleMonoKeys,
} from '../src/primitives/preferences/useFont.ts'

function installGlobal(t, key, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, value })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, key, original)
    else delete globalThis[key]
  })
}

function preferences(t, initial = {}) {
  const items = new Map(Object.entries(initial))
  installGlobal(t, 'localStorage', {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
  })
  return items
}

test('首次加载先迁移当前用户，已有值优先，其次匿名值，再次旧键；来源一律清理', t => {
  const items = preferences(t, {
    weknora_user: '{"id":42}',
    WeKnora_42_theme: 'dark', WeKnora_anon_theme: 'light', WeKnora_theme: 'system',
    WeKnora_anon_font_sans: 'georgia', WeKnora_font_sans: 'times',
    WeKnora_font_mono: 'menlo', WeKnora_anon_font_size: 'large',
  })
  assert.equal(storage.readUserId(), '42')
  assert.equal(storage.userKey('theme'), 'WeKnora_42_theme')
  assert.equal(storage.loadPreference('theme'), 'dark')
  assert.deepEqual(Object.fromEntries(items), {
    weknora_user: '{"id":42}', WeKnora_42_theme: 'dark', WeKnora_42_font_sans: 'georgia',
    WeKnora_42_font_mono: 'menlo', WeKnora_42_font_size: 'large',
  })
  items.set('WeKnora_font_size', 'small')
  items.delete('WeKnora_42_font_size')
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('font_size'), null)
  storage.resetMigrationLatch()
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('font_size'), 'small')
  items.set('weknora_user', '{"id":"next"}')
  items.set('WeKnora_anon_font_mono', '')
  items.set('WeKnora_font_mono', 'consolas')
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), null)
  assert.equal(storage.loadPreference('font_mono'), '')
  assert.equal(storage.loadPreference('font_size'), null)
  items.set('WeKnora_anon_theme', 'dark')
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), null)
})

test('未登录或用户数据损坏时仅访问匿名键，登录后才允许迁移', t => {
  const items = preferences(t, { WeKnora_theme: 'system', weknora_user: '{' })
  assert.equal(storage.readUserId(), 'anon')
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), null)
  storage.savePreference('theme', 'light')
  assert.equal(items.get('WeKnora_anon_theme'), 'light')
  items.set('weknora_user', '{"id":"new"}')
  assert.equal(storage.loadPreference('theme'), null)
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), 'light')
  assert.equal(items.has('WeKnora_theme'), false)
  assert.equal(items.has('WeKnora_anon_theme'), false)
})

test('存储不可用时读取回退，写入告警，删除不抛错', t => {
  const deny = () => { throw new Error('存储不可用') }
  installGlobal(t, 'localStorage', { getItem: deny, setItem: deny, removeItem: deny })
  const warn = t.mock.method(console, 'warn', () => {})
  assert.equal(storage.readUserId(), 'anon')
  assert.equal(storage.safeGetItem('key'), null)
  storage.safeSetItem('key', 'value')
  assert.equal(warn.mock.callCount(), 1)
  storage.safeRemoveItem('key')
})

test('迁移写入失败时保留来源并释放锁，存储恢复后可重试完成', t => {
  const items = preferences(t, {
    weknora_user: '{"id":"retry"}',
    WeKnora_anon_theme: 'dark',
  })
  const warn = t.mock.method(console, 'warn', () => {})
  const write = t.mock.method(localStorage, 'setItem', () => { throw new Error('配额已满') })
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), null)
  assert.equal(items.get('WeKnora_anon_theme'), 'dark')
  assert.equal(warn.mock.callCount(), 1)
  write.mock.restore()
  items.set('weknora_user', '{"id":"unrelated"}')
  storage.resetMigrationLatch()
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), null)
  items.set('weknora_user', '{"id":"retry"}')
  storage.migratePreferencesIntoUser()
  assert.equal(storage.loadPreference('theme'), 'dark')
  assert.equal(items.has('WeKnora_anon_theme'), false)
})

test('主题跟随系统并同步原生窗口，手动模式忽略系统变化，切换用户重新取值', t => {
  const items = preferences(t, { WeKnora_anon_theme: 'invalid' })
  const root = { style: {}, setAttribute(key, value) { this[key] = value } }
  const body = { style: {} }
  const app = { style: {} }
  const media = Object.assign(new EventTarget(), { matches: false })
  const calls = []
  installGlobal(t, 'document', { documentElement: root, body, getElementById: id => id === 'app' ? app : null })
  installGlobal(t, 'window', {
    matchMedia(query) {
      assert.equal(query, '(prefers-color-scheme: dark)')
      return media
    },
    runtime: {
      WindowSetLightTheme: () => calls.push('light'),
      WindowSetDarkTheme: () => calls.push('dark'),
      WindowSetBackgroundColour: (...rgba) => calls.push(rgba),
    },
  })
  items.set('WeKnora_anon_theme', 'dark')
  const { currentTheme, setTheme } = useTheme()
  assert.equal(currentTheme.value, 'dark')
  items.set('WeKnora_anon_theme', 'invalid')
  assert.equal(useTheme().currentTheme.value, 'dark')
  initTheme()
  assert.equal(currentTheme, useTheme().currentTheme)
  assert.equal(currentTheme.value, 'light')
  assert.equal(root['theme-mode'], 'light')
  assert.deepEqual(calls, ['light', [238, 238, 238, 255]])
  for (const el of [root, body, app]) {
    assert.equal(el.style.background, 'var(--wb-surface-page)')
    assert.equal(el.style.minHeight, '100%')
  }
  assert.equal(setTheme('unknown'), false)
  assert.equal(items.get('WeKnora_anon_theme'), 'invalid')
  assert.equal(setTheme('system'), true)
  assert.equal(items.get('WeKnora_anon_theme'), 'system')
  assert.equal(calls.length, 2)
  media.matches = true
  media.dispatchEvent(new Event('change'))
  assert.equal(root['theme-mode'], 'dark')
  assert.equal(root.style.colorScheme, 'dark')
  assert.deepEqual(calls.slice(2), ['dark', [24, 24, 24, 255]])
  configureTheme({ lightWindowBg: [247, 249, 251, 255] })
  assert.equal(setTheme('dark'), true)
  media.matches = false
  media.dispatchEvent(new Event('change'))
  assert.equal(calls.length, 4)
  items.set('weknora_user', '{"id":"sales"}')
  items.set('WeKnora_sales_theme', 'light')
  reloadThemeFromStorage()
  assert.equal(currentTheme.value, 'light')
  assert.equal(items.has('WeKnora_anon_theme'), false)
  assert.deepEqual(calls.slice(4), ['light', [247, 249, 251, 255]])
  configureTheme({})
  assert.equal(setTheme('light'), true)
  assert.deepEqual(calls.slice(6), ['light', [238, 238, 238, 255]])
  delete window.runtime.WindowSetDarkTheme
  delete window.runtime.WindowSetLightTheme
  items.set('WeKnora_sales_theme', 'dark')
  reloadThemeFromStorage()
  assert.equal(currentTheme.value, 'dark')
  items.set('WeKnora_sales_theme', 'system')
  reloadThemeFromStorage()
  assert.equal(currentTheme.value, 'system')
  assert.deepEqual(calls.slice(8), [[24, 24, 24, 255], [238, 238, 238, 255]])
  delete window.runtime
  assert.equal(setTheme('dark'), true)
  assert.equal(items.get('WeKnora_sales_theme'), 'dark')
  assert.equal(root['theme-mode'], 'dark')
})

test('字体在初始化和切换账号时应用用户设置，系统字体释放覆盖，字号缩放整页', t => {
  const items = preferences(t, {
    weknora_user: '{"id":"reader"}', WeKnora_reader_font_sans: 'georgia',
    WeKnora_reader_font_mono: 'menlo', WeKnora_reader_font_size: 'large',
  })
  const styles = new Map()
  const style = {
    setProperty: (key, value) => styles.set(key, value),
    removeProperty: key => styles.delete(key),
  }
  installGlobal(t, 'document', { documentElement: { style } })
  assert.equal(SANS_STACKS.system, 'var(--wb-skin-font-family)')
  assert.deepEqual(FONT_SIZE_SCALES, { small: 0.875, normal: 1, large: 1.125 })
  assert.equal(FONT_SIZE_SCALES, FONT_SCALES)
  initFont()
  items.set('WeKnora_reader_font_sans', 'times')
  const font = useFont()
  assert.equal(font.currentSans.value, 'georgia')
  items.set('WeKnora_reader_font_sans', 'georgia')
  assert.equal(font.currentSans, useFont().currentSans)
  assert.deepEqual(Object.fromEntries(styles), {
    '--wb-user-font-family': SANS_STACKS.georgia,
    '--wb-user-font-family-mono': MONO_STACKS.menlo,
    zoom: '1.125',
  })
  assert.equal(font.setSansFont('constructor'), false)
  assert.equal(font.setMonoFont('missing'), false)
  assert.equal(font.setFontSize('tiny'), false)
  assert.equal(items.get('WeKnora_reader_font_sans'), 'georgia')
  assert.equal(font.setSansFont('system'), true)
  assert.equal(font.setMonoFont('consolas'), true)
  assert.equal(font.setFontSize('normal'), true)
  assert.equal(font.setFontSize('small'), true)
  assert.equal(items.get('WeKnora_reader_font_sans'), 'system')
  assert.equal(items.get('WeKnora_reader_font_mono'), 'consolas')
  assert.equal(items.get('WeKnora_reader_font_size'), 'small')
  assert.deepEqual(Object.fromEntries(styles), { '--wb-user-font-family-mono': MONO_STACKS.consolas, zoom: '0.875' })
  items.set('weknora_user', '{"id":"other"}')
  items.set('WeKnora_font_sans', 'yahei')
  items.set('WeKnora_other_font_mono', 'invalid')
  items.set('WeKnora_other_font_size', 'invalid')
  reloadFontFromStorage()
  assert.equal(font.currentSans.value, 'yahei')
  assert.equal(font.currentMono.value, 'system')
  assert.equal(font.currentSize.value, 'normal')
  assert.deepEqual(Object.fromEntries(styles), { '--wb-user-font-family': SANS_STACKS.yahei, zoom: '1' })
})

test('字体选项优先识别平台提示，缺少提示时按浏览器标识回退', t => {
  installGlobal(t, 'navigator', { userAgentData: { platform: 'Windows' }, userAgent: 'Macintosh' })
  assert.equal(detectPlatform(), 'windows')
  assert.deepEqual(visibleMonoKeys(), ['system', 'consolas', 'cascadia', 'monospace'])
  navigator.userAgentData.platform = 'Chrome OS'
  assert.equal(detectPlatform(), 'linux')
  navigator.userAgentData.platform = 'macOS'
  navigator.userAgent = 'Windows'
  assert.equal(detectPlatform(), 'mac')
  delete navigator.userAgentData
  assert.equal(detectPlatform(), 'windows')
  navigator.userAgent = 'Macintosh'
  assert.deepEqual(visibleSansKeys(), ['system', 'pingfang', 'georgia', 'sans-serif'])
  navigator.userAgent = 'Linux'
  assert.deepEqual(visibleSansKeys(), ['system', 'noto-cjk', 'dejavu-serif', 'sans-serif'])
  navigator.userAgent = 'unknown'
  assert.equal(detectPlatform(), 'mac')
  delete globalThis.navigator
  assert.equal(detectPlatform(), 'mac')
})
