import { ref } from 'vue'
import {
  loadPreference,
  savePreference,
  migratePreferencesIntoUser,
} from './preferenceStorage.ts'

// 持久化键跨平台通用，仅在选择器中过滤当前平台不可用的字体。
export type FontKey =
  | 'system'
  | 'pingfang'
  | 'georgia'
  | 'yahei'
  | 'times'
  | 'noto-cjk'
  | 'dejavu-serif'
  | 'sans-serif'

export type MonoFontKey =
  | 'system'
  | 'menlo'
  | 'monaco'
  | 'consolas'
  | 'cascadia'
  | 'dejavu-mono'
  | 'liberation-mono'
  | 'monospace'

export type FontSizeKey = 'small' | 'normal' | 'large'

const SANS_KEY = 'font_sans'
const MONO_KEY = 'font_mono'
const SIZE_KEY = 'font_size'

export const SANS_STACKS: Record<FontKey, string> = {
  system: 'var(--wb-skin-font-family)',
  pingfang:
    '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", -apple-system, BlinkMacSystemFont, sans-serif',
  georgia:
    'Georgia, "Times New Roman", "Songti SC", "SimSun", serif',
  yahei:
    '"Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", Tahoma, Arial, sans-serif',
  times:
    '"Times New Roman", Times, Georgia, "SimSun", "Songti SC", serif',
  'noto-cjk':
    '"Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", "WenQuanYi Micro Hei", "Microsoft YaHei", sans-serif',
  'dejavu-serif':
    '"DejaVu Serif", "Liberation Serif", "Noto Serif", Georgia, "Times New Roman", serif',
  'sans-serif': 'sans-serif',
}

export const MONO_STACKS: Record<MonoFontKey, string> = {
  system:
    'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  menlo: 'Menlo, Monaco, Consolas, "Courier New", monospace',
  monaco: 'Monaco, Menlo, Consolas, "Courier New", monospace',
  consolas: 'Consolas, "Courier New", Menlo, Monaco, monospace',
  cascadia:
    '"Cascadia Code", "Cascadia Mono", Consolas, "Courier New", monospace',
  'dejavu-mono':
    '"DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace',
  'liberation-mono':
    '"Liberation Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace',
  monospace: 'monospace',
}

export const FONT_SCALES: Record<FontSizeKey, number> = {
  small: 0.875,
  normal: 1,
  large: 1.125,
}

export { FONT_SCALES as FONT_SIZE_SCALES }

export type Platform = 'mac' | 'windows' | 'linux'

function platformFromUserAgent(userAgent: string): Platform {
  if (/mac os x|macintosh|iphone|ipad/i.test(userAgent)) return 'mac'
  if (/windows/i.test(userAgent)) return 'windows'
  if (/linux|android|cros/i.test(userAgent)) return 'linux'
  return 'mac'
}

/** 优先读取平台提示，旧版浏览器回退到 UA，未知平台沿用 mac。 */
export function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'mac'
  const { userAgentData, userAgent } = navigator as Navigator & { userAgentData?: { platform?: string } }
  const hint = userAgentData?.platform
  if (typeof hint === 'string') {
    if (/mac/i.test(hint)) return 'mac'
    if (/win/i.test(hint)) return 'windows'
    if (/linux|android|chrome os/i.test(hint)) return 'linux'
  }
  return platformFromUserAgent(userAgent)
}

const SANS_KEYS_BY_PLATFORM: Record<Platform, FontKey[]> = {
  mac: ['system', 'pingfang', 'georgia', 'sans-serif'],
  windows: ['system', 'yahei', 'times', 'sans-serif'],
  linux: ['system', 'noto-cjk', 'dejavu-serif', 'sans-serif'],
}

const MONO_KEYS_BY_PLATFORM: Record<Platform, MonoFontKey[]> = {
  mac: ['system', 'menlo', 'monaco', 'monospace'],
  windows: ['system', 'consolas', 'cascadia', 'monospace'],
  linux: ['system', 'dejavu-mono', 'liberation-mono', 'monospace'],
}

export function visibleSansKeys(platform: Platform = detectPlatform()): FontKey[] {
  return SANS_KEYS_BY_PLATFORM[platform]
}

export function visibleMonoKeys(platform: Platform = detectPlatform()): MonoFontKey[] {
  return MONO_KEYS_BY_PLATFORM[platform]
}

const DEFAULT_SANS: FontKey = 'system'
const DEFAULT_MONO: MonoFontKey = 'system'
const DEFAULT_SIZE: FontSizeKey = 'normal'

const isFontKey = (v: string | null): v is FontKey =>
  typeof v === 'string' && Object.hasOwn(SANS_STACKS, v)

const isMonoFontKey = (v: string | null): v is MonoFontKey =>
  typeof v === 'string' && Object.hasOwn(MONO_STACKS, v)

const isFontSizeKey = (v: string | null): v is FontSizeKey =>
  v === 'small' || v === 'normal' || v === 'large'

function loadSans(): FontKey {
  const v = loadPreference(SANS_KEY)
  return isFontKey(v) ? v : DEFAULT_SANS
}

function loadMono(): MonoFontKey {
  const v = loadPreference(MONO_KEY)
  return isMonoFontKey(v) ? v : DEFAULT_MONO
}

function loadSize(): FontSizeKey {
  const v = loadPreference(SIZE_KEY)
  return isFontSizeKey(v) ? v : DEFAULT_SIZE
}

const currentSans = ref<FontKey>(DEFAULT_SANS)
const currentMono = ref<MonoFontKey>(DEFAULT_MONO)
const currentSize = ref<FontSizeKey>(DEFAULT_SIZE)
let initialized = false

function readFonts() {
  currentSans.value = loadSans()
  currentMono.value = loadMono()
  currentSize.value = loadSize()
  initialized = true
}

// 只更新发生变化的属性，减少整页样式重算。
const lastApplied: { sans: string; mono: string; scale: string } = {
  sans: '',
  mono: '',
  scale: '',
}

function applyFamily(style: CSSStyleDeclaration, kind: 'sans' | 'mono', stack: string) {
  if (lastApplied[kind] === stack) return
  const property = kind === 'sans' ? '--wb-user-font-family' : '--wb-user-font-family-mono'
  if (stack) style.setProperty(property, stack)
  else style.removeProperty(property)
  lastApplied[kind] = stack
}

function applyFont() {
  const root = document.documentElement
  if (!root) return
  applyFamily(root.style, 'sans', currentSans.value === 'system' ? '' : SANS_STACKS[currentSans.value])
  applyFamily(root.style, 'mono', currentMono.value === 'system' ? '' : MONO_STACKS[currentMono.value])
  const scale = String(FONT_SCALES[currentSize.value])
  if (lastApplied.scale !== scale) {
    // 整页缩放也能覆盖显式指定像素字号的元素。
    root.style.setProperty('zoom', scale)
    lastApplied.scale = scale
  }
}

export function useFont() {
  if (!initialized) readFonts()

  function setSansFont(key: FontKey): boolean {
    if (!isFontKey(key)) return false
    currentSans.value = key
    savePreference(SANS_KEY, key)
    applyFont()
    return true
  }

  function setMonoFont(key: MonoFontKey): boolean {
    if (!isMonoFontKey(key)) return false
    currentMono.value = key
    savePreference(MONO_KEY, key)
    applyFont()
    return true
  }

  function setFontSize(key: FontSizeKey): boolean {
    if (!isFontSizeKey(key)) return false
    currentSize.value = key
    savePreference(SIZE_KEY, key)
    applyFont()
    return true
  }

  return {
    currentSans,
    currentMono,
    currentSize,
    setSansFont,
    setMonoFont,
    setFontSize,
  }
}

/** 挂载前应用已保存的字体偏好。 */
export function initFont() {
  if (!initialized) readFonts()
  applyFont()
}

/** 登录或退出后重新读取当前用户的字体。 */
export function reloadFontFromStorage() {
  migratePreferencesIntoUser()
  readFonts()
  applyFont()
}
