import assert from 'node:assert/strict'
import test from 'node:test'
import { startMediaTestBrowser } from './startMediaTestBrowser.mjs'

const inCI = Boolean(process.env.CI) && process.env.CI !== 'false'
const options = {
  skip: !inCI && (!process.env.WEKNORA_TEST_CHROMIUM || !process.env.WEKNORA_TEST_PLAYWRIGHT),
  timeout: 45_000,
}
const start = (t, query = '') => startMediaTestBrowser(t, query, '/tests/credentialChat.fixture.html')
const css = (locator, name) => locator.evaluate((el, prop) => getComputedStyle(el)[prop], name)
const button = (row, name) => row.getByRole('button', { name, exact: true })

async function checkCredential(page) {
  const row = page.locator('.credential-row').first()
  const edit = button(row, 'Edit')
  assert.ok(await row.locator('.status-icon use').evaluate(el => el.getBBox().width > 0))
  assert.equal(await css(row.locator('.credential-faux-input'), 'borderRadius'), '6px')
  assert.equal(await css(edit, 'height'), '24px')
  assert.equal(await css(edit, 'padding'), '0px 8px')
  assert.equal(await css(edit, 'fontSize'), '12px')
  await edit.click()
  assert.equal(await css(row.locator('.t-input'), 'borderRadius'), '6px')
  const save = button(row, 'Save')
  assert.equal(await css(save, 'height'), '28px')
  assert.equal(await css(save, 'padding'), '0px 12px')
  assert.equal(await save.isDisabled(), true)
  await button(row, 'Cancel').click()
  await button(row, 'Remove').click()
  assert.equal(await row.locator('.danger').textContent(), 'Remove?')
  await button(row, 'Cancel').click()
  assert.deepEqual(await page.evaluate(() => fixture.events), [])
}

async function checkThought(page) {
  const header = page.locator('.think-header')
  const content = page.locator('.content-inner')
  const dot = page.locator('.thinking-dot')
  assert.equal(await css(page.locator('.thinking-text'), 'fontSize'), '12px')
  assert.equal(await css(content, 'fontSize'), '13px')
  assert.equal(await header.isDisabled(), true)
  assert.notEqual(await css(dot, 'animationName'), 'none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await css(dot, 'animationName'), 'none')
  assert.equal(await css(page.locator('.indicator-ring'), 'animationName'), 'none')
  await page.evaluate(() => { fixture.session.value.thinkContent = 'Streaming\n'.repeat(80) })
  const scroll = await content.evaluate(el => {
    const probe = document.createElement('div')
    probe.style.background = 'color-mix(in srgb, var(--wb-text-primary) 14%, transparent)'
    document.body.append(probe)
    const expected = getComputedStyle(probe).backgroundColor
    probe.remove()
    return {
      thumb: getComputedStyle(el, '::-webkit-scrollbar-thumb').backgroundColor,
      width: getComputedStyle(el, '::-webkit-scrollbar').width,
      expected, top: el.scrollTop, remaining: el.scrollHeight - el.clientHeight - el.scrollTop,
    }
  })
  assert.equal(scroll.width, '4px')
  assert.notEqual(scroll.expected, 'rgba(0, 0, 0, 0)')
  assert.equal(scroll.thumb, scroll.expected)
  assert.ok(scroll.top > 0 && Math.abs(scroll.remaining) < 1)
  await page.evaluate(() => { fixture.session.value.thinking = false })
  assert.equal(await content.isVisible(), false)
  assert.equal(await css(page.locator('.done-text'), 'fontSize'), '12px')
  const success = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.color = 'var(--wb-color-success)'
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  assert.equal(await css(page.locator('svg.done-icon'), 'fill'), success)
  assert.equal(await css(page.locator('.status-icon.success'), 'color'), success)
  await header.click()
  assert.equal(await content.isVisible(), true)
  await header.press('Enter')
  assert.equal(await content.isVisible(), false)
}

async function checkMemory(page) {
  const step = page.locator('.timeline > .chat-memory-step.tree-child.memory-step.tree-child-last')
  const header = step.locator('.memory-header')
  const icon = step.locator('.memory-icon')
  assert.equal(await css(step, 'paddingLeft'), '42px')
  assert.equal(await css(icon, 'left'), '-42px')
  assert.equal((await icon.boundingBox()).x, (await step.boundingBox()).x)
  assert.ok(await icon.locator('use').evaluate(el => el.getBBox().width > 0))
  assert.equal(await css(step.locator('.memory-name'), 'fontSize'), '14px')
  await header.press('Enter')
  assert.equal(await header.getAttribute('aria-expanded'), 'true')
  assert.equal(await css(step.locator('.memory-detail-content'), 'fontSize'), '13px')
  assert.equal(await css(step.locator('.memory-kind').first(), 'fontSize'), '12px')
  await step.locator('.memory-row').first().hover()
  const forget = button(step, 'Forget')
  await forget.first().click()
  assert.equal(await forget.first().isDisabled(), true)
  assert.equal(await forget.last().isDisabled(), false)
  assert.deepEqual(await page.evaluate(() => fixture.events), [['forget', 'one']])
  await header.press('Space')
  assert.equal(await step.locator('.memory-row').count(), 0)
  await header.click()
  assert.equal(await step.locator('.memory-row').count(), 2)
}

for (const skin of ['edu', 'sales']) {
  for (const mode of ['light', 'dark']) {
    test(skin + '/' + mode + ' 凭证控件尺寸、思考折叠与滚动条、时间线对齐与遗忘操作', options, async t => {
      const page = await start(t, '?skin=' + skin + '&mode=' + mode)
      assert.equal(await page.locator('html').getAttribute('data-wb-skin'), skin)
      assert.equal(await page.locator('html').getAttribute('theme-mode'), mode)
      await checkCredential(page)
      await checkThought(page)
      await checkMemory(page)
    })
  }
}

test('并行编辑保留草稿，刷新元数据与保存只结束当前字段，删除需二次确认', options, async t => {
  const page = await start(t)
  const first = page.locator('.credential-row').first()
  const second = page.locator('.credential-row').last()
  await page.evaluate(() => { fixture.ready.value = 'Configured' })
  assert.equal(await first.locator('.credential-faux-text').textContent(), 'Configured')
  await button(first, 'Edit').click()
  await first.getByPlaceholder('Value').fill('sample')
  await button(second, 'Set').click()
  await second.getByPlaceholder('Custom').fill('draft')
  await page.evaluate(() => { fixture.meta.value.first.configured = false })
  assert.equal(await first.locator('input').inputValue(), 'sample')
  await first.locator('input').press('Enter')
  assert.equal(await first.locator('.credential-faux-text').textContent(), 'Configured')
  await page.evaluate(() => { fixture.fields.value = fixture.fields.value.map(f => ({ ...f, label: f.label + ' field' })) })
  assert.equal(await first.locator('.credential-row-label').textContent(), 'First field')
  assert.equal(await first.locator('.credential-faux-text').textContent(), 'Configured')
  assert.equal(await second.locator('input').inputValue(), 'draft')
  await button(second, 'Cancel').click()
  assert.equal(await second.locator('.credential-faux-text').textContent(), 'Empty')
  await button(first, 'Remove').click()
  assert.deepEqual(await page.evaluate(() => fixture.events), [
    ['save', ['first'], true], { kind: 'saved', field: 'first', message: 'Saved' }, 'changed',
  ])
  await button(first, 'Confirm').click()
  assert.equal(await first.locator('.is-just-removed .credential-faux-text').textContent(), 'Removed')
  assert.deepEqual(await page.evaluate(() => fixture.events.slice(3)), [['remove', 'first'], 'changed'])
})

test('失败通知保留错误对象，保存失败保留输入，移除失败可重试', options, async t => {
  const page = await start(t)
  const row = page.locator('.credential-row').first()
  await page.evaluate(() => {
    fixture.saveError = new Error('Rejected')
    fixture.removeError = { code: 409 }
    fixture.api.value = {
      async save() { throw fixture.saveError },
      async remove() { throw fixture.removeError },
    }
  })
  await button(row, 'Edit').click()
  await row.locator('input').fill('sample')
  await button(row, 'Save').click()
  assert.equal(await row.locator('input').inputValue(), 'sample')
  await button(row, 'Cancel').click()
  await button(row, 'Remove').click()
  await button(row, 'Confirm').click()
  assert.equal(await button(row, 'Confirm').isEnabled(), true)
  assert.deepEqual(await page.evaluate(() => fixture.events.map(({ kind, field, message, error }, i) =>
    [kind, field, message, error === (i ? fixture.removeError : fixture.saveError)])), [
    ['save-error', 'first', 'Rejected', true], ['remove-error', 'first', 'Remove failed', true],
  ])
})

test('资源切换丢弃忙碌状态与草稿，迟到的保存和删除均不影响新资源', options, async t => {
  const page = await start(t)
  const first = page.locator('.credential-row').first()
  const second = page.locator('.credential-row').last()
  await page.evaluate(() => {
    fixture.original = fixture.api.value
    fixture.api.value = {
      remove: () => new Promise(resolve => { fixture.finishRemove = resolve }),
      save: () => new Promise(resolve => { fixture.finishSave = resolve }),
    }
  })
  await button(first, 'Remove').click()
  await button(first, 'Confirm').click()
  await button(second, 'Set').click()
  await second.locator('input').fill('draft')
  await button(second, 'Save').click()
  assert.equal(await button(first, 'Confirm').isDisabled(), true)
  assert.equal(await button(second, 'Save').isDisabled(), true)
  await page.evaluate(() => {
    fixture.api.value = fixture.original
    fixture.meta.value = { first: { configured: true }, second: { configured: false } }
  })
  await button(second, 'Set').click()
  assert.equal(await second.locator('input').inputValue(), '')
  assert.equal(await second.locator('input').isEnabled(), true)
  await second.locator('input').fill('new')
  await page.evaluate(() => {
    fixture.finishRemove()
    fixture.finishSave({ first: { configured: false }, second: { configured: true } })
  })
  assert.equal(await first.locator('.credential-faux-text').textContent(), 'Ready')
  assert.equal(await second.locator('input').inputValue(), 'new')
  assert.deepEqual(await page.evaluate(() => fixture.events), [])
})
