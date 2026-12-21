import assert from 'node:assert/strict'
import test from 'node:test'
import { startMediaTestBrowser } from './startMediaTestBrowser.mjs'

const inCI = Boolean(process.env.CI) && process.env.CI !== 'false'
const options = {
  skip: !inCI && (!process.env.WEKNORA_TEST_CHROMIUM || !process.env.WEKNORA_TEST_PLAYWRIGHT),
  timeout: 45_000,
}
const start = t => startMediaTestBrowser(t, '', '/tests/commandChat.fixture.html')

test('悬停上报结果索引，点击或回车触发主操作，分组操作清空结果后隐藏', options, async t => {
  const page = await start(t)
  const item = page.getByRole('button', { name: /Notes/ })
  assert.ok(await item.locator('use').evaluate(el => el.getBBox().width > 0))
  assert.deepEqual(await item.locator('kbd').allTextContents(), ['⌘', '5'])
  await item.hover()
  assert.deepEqual(await page.evaluate(() => commandChat.events.at(-1)), ['hover', 4])
  await item.click()
  await item.press('Enter')
  await page.getByRole('button', { name: 'Clear' }).click()
  assert.deepEqual(await page.evaluate(() => commandChat.events.filter(e => typeof e === 'string')), ['primary', 'primary', 'action'])
  assert.equal(await page.locator('.cmdk-group').count(), 0)
})

test('进度跨分钟刷新，减少动态效果时取消扫光，完成后停止计时并移除标签', options, async t => {
  const page = await start(t)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
  await page.evaluate(() => commandChat.start())
  const section = page.locator('.sandbox-command')
  const elapsed = section.locator('.sandbox-command-elapsed')
  const animation = () => section.locator('code').evaluate(el => getComputedStyle(el).animationName)
  assert.equal(await section.getAttribute('aria-busy'), 'true')
  assert.equal(await section.getAttribute('aria-label'), 'Executing')
  assert.equal(await elapsed.textContent(), '0:59')
  assert.notEqual(await animation(), 'none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await animation(), 'none')
  await page.clock.runFor(1000)
  assert.equal(await elapsed.textContent(), '1:00')
  await page.evaluate(() => commandChat.finish())
  await page.clock.runFor(3000)
  assert.equal(await elapsed.textContent(), '1:00')
  assert.equal(await section.getAttribute('aria-busy'), 'false')
  assert.equal(await section.getAttribute('aria-label'), null)
  assert.equal(await section.locator('pre').textContent(), 'OK')
  await page.evaluate(() => commandChat.start())
  await page.clock.runFor(2000)
  assert.equal(await elapsed.textContent(), '1:01')
})

test('时间戳跟随注入的计算值更新格式', options, async t => {
  const page = await start(t)
  const time = page.locator('time')
  assert.equal(await time.textContent(), '2020/1/2/03:04')
  await page.evaluate(() => commandChat.localize())
  assert.equal(await time.textContent(), '2/1/2020/03:04')
})
