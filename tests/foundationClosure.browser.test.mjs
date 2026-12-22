import assert from 'node:assert/strict'
import test from 'node:test'
import { startMediaTestBrowser } from './startMediaTestBrowser.mjs'

const inCI = Boolean(process.env.CI) && process.env.CI !== 'false'
const options = {
  skip: !inCI && (!process.env.WEKNORA_TEST_CHROMIUM || !process.env.WEKNORA_TEST_PLAYWRIGHT),
  timeout: 45_000,
}
const start = (t, query = '') => startMediaTestBrowser(t, query, '/tests/foundationClosure.fixture.html')
const css = (locator, prop) => locator.evaluate((el, name) => getComputedStyle(el)[name], prop)
const tokenColor = (page, token) => page.evaluate(name => {
  const probe = document.createElement('div')
  probe.style.color = `var(${name})`
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}, token)

async function checkResourceSort(page) {
  const trigger = page.locator('.resource-sort-trigger')
  assert.equal(await css(trigger, 'height'), '28px')
  assert.equal(await css(trigger, 'borderRadius'), '6px')
  assert.equal(await css(trigger, 'fontSize'), '12px')
  assert.match(await trigger.textContent(), /Sort · Newest/)

  await trigger.click()
  const panel = page.locator('.resource-sort-panel')
  await panel.waitFor({ state: 'visible' })
  assert.equal(await css(panel.locator('.resource-sort-group__label').first(), 'fontSize'), '13px')
  assert.equal(await css(panel.locator('.resource-sort-group__description').first(), 'fontSize'), '11px')
  assert.equal(await css(panel.locator('.resource-sort-option').first(), 'fontSize'), '13px')

  await panel.getByRole('menuitemradio', { name: 'A-Z' }).click()
  assert.equal(await page.evaluate(() => fixture.sortValue.value), 'name_asc')
  assert.match(await trigger.textContent(), /Sort · A-Z/)
}

async function checkDragHandle(page) {
  const handle = page.locator('.group-drag-handle')
  assert.equal(await css(handle, 'width'), '24px')
  assert.equal(await css(handle, 'height'), '28px')
  assert.equal(await css(handle, 'borderRadius'), '4px')
  assert.equal(await handle.getAttribute('aria-label'), 'Reorder group')
  assert.equal(await handle.getAttribute('title'), 'Drag or press Alt+Up/Down')

  await handle.focus()
  await handle.press('Alt+ArrowUp')
  await handle.press('Alt+ArrowDown')
  assert.deepEqual(await page.evaluate(() => fixture.dragMoves), [-1, 1])
}

async function checkCommandOutput(page) {
  const danger = await tokenColor(page, '--wb-color-danger')
  const secondary = await tokenColor(page, '--wb-surface-secondary')
  assert.equal(await css(page.locator('.shell-exec-command'), 'backgroundColor'), secondary)
  assert.equal(await css(page.locator('.shell-exec-command'), 'borderRadius'), '6px')
  assert.equal(await css(page.locator('.shell-exec-command-text'), 'fontSize'), '12px')
  assert.equal(await css(page.locator('.shell-exec-meta .is-error'), 'color'), danger)
  assert.equal(await css(page.locator('.shell-exec-stream.is-stderr .shell-exec-stream-label'), 'color'), danger)
  assert.match(await page.locator('.shell-exec-meta').textContent(), /Exit 2/)
  assert.match(await page.locator('.shell-exec-meta').textContent(), /1\.5s/)
  assert.match(await page.locator('.shell-exec-meta').textContent(), /Timed out/)
  assert.match(await page.locator('.shell-exec-meta').textContent(), /Truncated/)

  // 切换到空输出与 0ms/exitCode=0，验证零值分支和空态文案。
  await page.evaluate(() => {
    fixture.shellView.value = {
      command: 'true', workDir: '', exitCode: 0, durationMs: 0,
      killed: false, truncated: false, stdoutBinary: false, stderrBinary: false, stdout: '', stderr: '',
    }
  })
  assert.match(await page.locator('.shell-exec-meta').textContent(), /Exit 0/)
  assert.match(await page.locator('.shell-exec-meta').textContent(), /0ms/)
  assert.equal(await page.locator('.shell-exec-meta .is-error').count(), 0)
  assert.equal((await page.locator('.shell-exec-empty').textContent()).trim(), 'No output')
}

async function checkResultTable(page) {
  const secondary = await tokenColor(page, '--wb-surface-secondary')
  const table = page.locator('.results-table')
  assert.equal(await css(table, 'fontSize'), '12px')
  assert.equal(await css(table.locator('thead'), 'backgroundColor'), secondary)
  const cells = await table.locator('tbody td').allTextContents()
  assert.deepEqual(cells.map(s => s.trim()), ['1', 'Alpha', '{"ok":true}', 'NULL'])

  await page.evaluate(() => { fixture.tableRows.value = [] })
  assert.equal((await page.locator('.no-results').textContent()).trim(), 'No records')
}

for (const skin of ['edu', 'sales']) {
  for (const mode of ['light', 'dark']) {
    test(`${skin}/${mode} Foundation 收口原语样式与交互契约`, options, async t => {
      const page = await start(t, `?skin=${skin}&mode=${mode}`)
      assert.equal(await page.locator('html').getAttribute('data-wb-skin'), skin)
      assert.equal(await page.locator('html').getAttribute('theme-mode'), mode)
      await checkResourceSort(page)
      await checkDragHandle(page)
      await checkCommandOutput(page)
      await checkResultTable(page)
    })
  }
}
