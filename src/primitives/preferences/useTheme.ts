import { ref } from 'vue'
import {
  loadPreference,
  savePreference,
  migratePreferencesIntoUser,
} from './preferenceStorage.ts'

export type ThemeMode = 'light' | 'dark' | 'system'

const THEME_KEY = 'theme'
const DEFAULT_LIGHT_WINDOW_BG: [number, number, number, number] = [238, 238, 238, 255]
let lightWindowBg = DEFAULT_LIGHT_WINDOW_BG

function loadTheme(): ThemeMode {
  const v = loadPreference(THEME_KEY)
  if (v === 'light' || v === 'dark' || v === 'system') return v
  return 'light'
}

const currentTheme = ref<ThemeMode>('light')
let initialized = false

let lastEffective: 'light' | 'dark' | null = null

/** 在 initTheme 前设置桌面浅色底色，网页始终使用皮肤令牌。 */
export function configureTheme(options: { lightWindowBg?: [number, number, number, number] }) {
  const { lightWindowBg: background = DEFAULT_LIGHT_WINDOW_BG } = options
  lightWindowBg = background
  if (lastEffective === 'light') lastEffective = null
}

function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Wails：与原生窗口底色 / 系统深浅色一致，浏览器底色改读共享皮肤变量 --wb-surface-page */
function syncWailsNativeChrome(effective: 'light' | 'dark') {
  const root = document.documentElement
  root.style.colorScheme = effective
  for (const element of [root, document.body, document.getElementById('app')]) {
    if (!element) continue
    element.style.background = 'var(--wb-surface-page)'
    element.style.minHeight = '100%'
  }
  const w = (window as unknown as {
    runtime?: {
      WindowSetDarkTheme?: () => void
      WindowSetLightTheme?: () => void
      WindowSetBackgroundColour?: (r: number, g: number, b: number, a: number) => void
    }
  }).runtime
  if (!w?.WindowSetBackgroundColour) return
  try {
    if (effective === 'dark') {
      w.WindowSetDarkTheme?.()
      w.WindowSetBackgroundColour(24, 24, 24, 255)
    } else {
      w.WindowSetLightTheme?.()
      w.WindowSetBackgroundColour(...lightWindowBg)
    }
  } catch {
    /* 非桌面壳或未注入 runtime */
  }
}

function applyTheme(mode: ThemeMode) {
  const effective = mode === 'system' ? getSystemTheme() : mode
  if (lastEffective === effective) return
  lastEffective = effective
  document.documentElement.setAttribute('theme-mode', effective)
  syncWailsNativeChrome(effective)
}

function readTheme() {
  currentTheme.value = loadTheme()
  initialized = true
}

export function useTheme() {
  if (!initialized) readTheme()

  function setTheme(mode: ThemeMode): boolean {
    if (mode !== 'light' && mode !== 'dark' && mode !== 'system') return false
    currentTheme.value = mode
    savePreference(THEME_KEY, mode)
    applyTheme(mode)
    return true
  }

  return { currentTheme, setTheme }
}

/** 应用挂载前调用一次，监听系统深浅色变化。 */
export function initTheme() {
  readTheme()
  applyTheme(currentTheme.value)

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (currentTheme.value === 'system') {
      applyTheme('system')
    }
  })
}

/** 登录或退出后重新读取当前用户的主题。 */
export function reloadThemeFromStorage() {
  migratePreferencesIntoUser()
  readTheme()
  applyTheme(currentTheme.value)
}
