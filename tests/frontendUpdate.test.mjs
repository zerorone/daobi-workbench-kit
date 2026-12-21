import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '../src/primitives/utils/frontendUpdate.ts'

const { createFrontendUpdateController } = kit

function fixture(storage = new Map()) {
  const navigations = []
  const notices = []
  const options = {
    currentCommit: 'aaaaaaa',
    readCommit: async () => 'bbbbbbb',
    storage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => { storage.set(key, value) },
    },
    now: () => 100_000,
    isBusy: () => false,
    navigate: (target) => { navigations.push(target) },
    notify: (commit) => { notices.push(commit) },
    reportError: (_error) => {},
  }
  return { options, navigations, notices, storage }
}

test('an untouched old page automatically refreshes when the deployed commit changes', async () => {
  const f = fixture()
  const controller = createFrontendUpdateController(f.options)
  assert.equal(await controller.check(), 'reloading')
  assert.deepEqual(f.navigations, [undefined])
  assert.equal(f.storage.size, 1)
})

test('editing during the version request prevents automatic refresh and explicit refresh keeps the route', async () => {
  const f = fixture()
  let release
  f.options.readCommit = () => new Promise(resolve => { release = resolve })
  const controller = createFrontendUpdateController(f.options)
  const checking = controller.check({ failedTarget: '/platform/edu-rules?draft=1' })
  controller.markInteraction()
  release('bbbbbbb')
  assert.equal(await checking, 'updated')
  assert.deepEqual(f.navigations, [])
  assert.deepEqual(f.notices, ['bbbbbbb'])
  controller.refresh()
  assert.deepEqual(f.navigations, ['/platform/edu-rules?draft=1'])
})

test('successful login may refresh past the completed login form without losing the destination', async () => {
  const f = fixture()
  const controller = createFrontendUpdateController(f.options)
  controller.markInteraction()
  assert.equal(await controller.check({ loginTarget: '/platform/creatChat' }), 'reloading')
  assert.deepEqual(f.navigations, ['/platform/creatChat'])
})

test('the same target version cannot cause another automatic reload after a stale HTML response', async () => {
  const f = fixture()
  await createFrontendUpdateController(f.options).check()
  const second = fixture(f.storage)
  assert.equal(await createFrontendUpdateController(second.options).check(), 'updated')
  assert.deepEqual(second.navigations, [])
})

test('rapid version oscillation prompts instead of repeatedly refreshing', async () => {
  const f = fixture()
  await createFrontendUpdateController(f.options).check()
  const second = fixture(f.storage)
  second.options.currentCommit = 'bbbbbbb'
  second.options.readCommit = async () => 'aaaaaaa'
  assert.equal(await createFrontendUpdateController(second.options).check(), 'updated')
  assert.deepEqual(second.navigations, [])
})

test('offline checks and unchanged versions never reload or announce an update', async () => {
  const f = fixture()
  f.options.readCommit = async () => { throw new Error('offline') }
  const controller = createFrontendUpdateController(f.options)
  assert.equal(await controller.check(), 'unavailable')
  f.options.readCommit = async () => 'aaaaaaa'
  assert.equal(await controller.check(), 'current')
  assert.deepEqual(f.navigations, [])
  assert.deepEqual(f.notices, [])
})

test('unavailable session storage requires explicit refresh', async () => {
  const f = fixture()
  f.options.storage.getItem = () => { throw new Error('storage denied') }
  const controller = createFrontendUpdateController(f.options)
  assert.equal(await controller.check(), 'updated')
  assert.deepEqual(f.navigations, [])
  controller.refresh()
  assert.equal(f.navigations.length, 1)
})

test('concurrent triggers share one request and navigate only once', async () => {
  const f = fixture()
  let reads = 0
  f.options.readCommit = async () => { reads++; return 'bbbbbbb' }
  const controller = createFrontendUpdateController(f.options)
  await Promise.all([controller.check(), controller.check(), controller.check()])
  assert.equal(reads, 1)
  assert.equal(f.navigations.length, 1)
})

test('successful navigation cancels a previously failed destination before manual refresh', async () => {
  const f = fixture()
  const controller = createFrontendUpdateController(f.options)
  controller.markInteraction()
  await controller.check({ failedTarget: '/platform/edu-rules' })
  controller.navigationCompleted()
  controller.refresh()
  assert.deepEqual(f.navigations, [undefined], 'refresh the page the user now chose, not the earlier failed route')
})

test('a restored running generation or queued upload is never auto-refreshed', async () => {
  const f = fixture()
  f.options.isBusy = () => true
  const controller = createFrontendUpdateController(f.options)
  assert.equal(await controller.check(), 'updated')
  assert.deepEqual(f.navigations, [])
})

test('自定义键独立读写冷却记录，默认键保持兼容，手动刷新也写入自定义键', async () => {
  const { storage, options } = fixture()
  assert.equal(await createFrontendUpdateController(options).check(), 'reloading')
  const previous = storage.get('weknora_frontend_refresh')
  assert.deepEqual(JSON.parse(previous), { commit: 'bbbbbbb', at: 100_000 })
  const custom = { ...options, storageKey: 'other_refresh' }
  assert.equal(await createFrontendUpdateController(custom).check(), 'reloading')
  assert.equal(storage.get('other_refresh'), previous)
  const controller = createFrontendUpdateController({ ...custom, readCommit: async () => 'ccccccc' })
  assert.equal(await controller.check(), 'updated')
  controller.refresh()
  assert.equal(JSON.parse(storage.get('other_refresh')).commit, 'ccccccc')
  assert.equal(storage.get('weknora_frontend_refresh'), previous)
})
