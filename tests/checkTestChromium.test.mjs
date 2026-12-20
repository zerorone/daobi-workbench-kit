import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { assertSafeTestChromium } from '../scripts/check-test-chromium.mjs'

const scriptPath = fileURLToPath(new URL('../scripts/check-test-chromium.mjs', import.meta.url))
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('macOS 拒绝系统 Google Chrome.app 及其软链', (t) => {
  const scratch = mkdtempSync(join(tmpdir(), 'chrome-guard-'))
  t.after(() => rmSync(scratch, { recursive: true, force: true }))
  const fakeChrome = join(scratch, 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome')
  mkdirSync(join(scratch, 'Google Chrome.app', 'Contents', 'MacOS'), { recursive: true })
  writeFileSync(fakeChrome, '')
  const link = join(scratch, 'chrome-symlink')
  symlinkSync(fakeChrome, link)

  for (const bad of [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    link,
  ]) {
    assert.throws(() => assertSafeTestChromium(bad, 'darwin'), /Google Chrome/)
  }
})

test('放行 Playwright 专用浏览器、空值与 Linux CI 浏览器', () => {
  for (const [value, platform] of [
    ['', 'darwin'],
    [undefined, 'darwin'],
    ['/Users/tester/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell', 'darwin'],
    ['/usr/bin/google-chrome', 'linux'],
    ['/usr/bin/chromium', 'linux'],
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'linux'],
  ]) {
    assert.doesNotThrow(() => assertSafeTestChromium(value, platform))
  }
})

test('CLI 入口与 package.json / 浏览器测试助手接入 macOS Chrome 守卫与并发上限', () => {
  assert.match(packageJson.scripts.test, /--test-concurrency=2\b/)
  assert.match(packageJson.scripts.pretest, /node scripts\/check-test-chromium\.mjs/)
  const mediaHelper = readFileSync(new URL('./startMediaTestBrowser.mjs', import.meta.url), 'utf8')
  const docCardTest = readFileSync(new URL('./documentCardImage.browser.test.mjs', import.meta.url), 'utf8')
  assert.match(mediaHelper, /assertSafeTestChromium\(/)
  assert.match(docCardTest, /startMediaTestBrowser\(/)
  assert.doesNotMatch(docCardTest, /chromium\.launch\(/)

  const ok = spawnSync(process.execPath, [scriptPath], {
    env: { ...process.env, WEKNORA_TEST_CHROMIUM: '' },
    encoding: 'utf8',
  })
  assert.equal(ok.status, 0, ok.stderr)
  if (process.platform === 'darwin') {
    const blocked = spawnSync(process.execPath, [scriptPath], {
      env: { ...process.env, WEKNORA_TEST_CHROMIUM: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
      encoding: 'utf8',
    })
    assert.notEqual(blocked.status, 0)
    assert.match(blocked.stderr, /Google Chrome/)
  }
})
