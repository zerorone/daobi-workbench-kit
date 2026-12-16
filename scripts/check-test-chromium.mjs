import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const MACOS_SYSTEM_CHROME = /\/Google Chrome(?: Beta| Canary)?\.app(?:\/|$)/

export function assertSafeTestChromium(
  executablePath = process.env.WEKNORA_TEST_CHROMIUM,
  platform = process.platform,
) {
  if (platform !== 'darwin') return
  const raw = typeof executablePath === 'string' ? executablePath.trim() : ''
  if (!raw) return
  const candidates = [resolve(raw)]
  try {
    candidates.push(realpathSync(raw))
  } catch {
    // 路径不存在时仍按规范化路径拦截系统 Chrome.app，具体存在性由测试启动器校验。
  }
  if (candidates.some((candidate) => MACOS_SYSTEM_CHROME.test(candidate))) {
    throw new Error(
      `macOS 禁止将 WEKNORA_TEST_CHROMIUM 指向系统 Google Chrome.app（${raw}），` +
      '并发启动会触发 code_sign_clone SIGABRT；请改用与当前 Playwright 版本匹配的 ' +
      'chrome-headless-shell 或 Google Chrome for Testing。',
    )
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assertSafeTestChromium()
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
