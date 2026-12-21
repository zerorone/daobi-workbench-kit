import assert from 'node:assert/strict'
import test from 'node:test'
import { reactive } from 'vue'
import * as kit from '../src/primitives/chat/sessionActivityState.ts'

const { createSessionActivityState } = kit

test('tracks multiple sessions and keeps detached replies until completion', async () => {
  const entries = reactive({})
  let completed = false
  const requested = []
  const state = createSessionActivityState(entries, async id => {
    requested.push(id)
    return [{ id: 'reply-a', role: 'assistant', is_completed: completed }]
  })
  state.update('a', true, 'reply-a')
  state.update('b', true, 'reply-b')
  state.detach('a')
  await state.refresh()
  assert.deepEqual(requested, ['a'])
  assert.ok(entries.a)
  assert.ok(entries.b)
  completed = true
  await state.refresh()
  assert.equal(entries.a, undefined)
  state.update('b', false)
  assert.deepEqual(Object.keys(entries), [])
})

test('a stale poll cannot clear a reattached stream or a new turn', async () => {
  const entries = reactive({})
  let resolve
  const state = createSessionActivityState(entries, () => new Promise(done => { resolve = done }))
  state.update('a', true, 'old')
  state.detach('a')
  const poll = state.refresh()
  state.update('a', true, 'new')
  resolve([{ id: 'old', role: 'assistant', is_completed: true }])
  await poll
  assert.equal(entries.a?.messageId, 'new')
  assert.equal(entries.a?.detached, false)
})

test('handles navigation before the assistant message arrives and clears deleted sessions', async () => {
  const entries = reactive({})
  let messages = []
  const state = createSessionActivityState(entries, async () => messages)
  state.update('a', true)
  state.detach('a')
  await state.refresh()
  assert.ok(entries.a)
  messages = [{ id: 'reply', role: 'assistant', is_completed: false }]
  await state.refresh()
  assert.equal(entries.a?.messageId, 'reply')
  messages = []
  await state.refresh()
  assert.equal(entries.a, undefined)
})

test('transient failures preserve the marker and repeated failures clear it', async () => {
  const entries = reactive({})
  const state = createSessionActivityState(entries, async () => { throw new Error('offline') })
  state.update('a', true)
  state.detach('a')
  await state.refresh()
  assert.ok(entries.a)
  await state.refresh()
  await state.refresh()
  assert.equal(entries.a, undefined)
})

test('clearing activity while a poll is in flight cannot restore old account state', async () => {
  const entries = reactive({})
  let resolve
  const state = createSessionActivityState(entries, () => new Promise(done => { resolve = done }))
  state.update('a', true, 'reply')
  state.detach('a')
  const poll = state.refresh()
  state.clear()
  resolve([{ id: 'reply', role: 'assistant', is_completed: false }])
  await poll
  assert.deepEqual(Object.keys(entries), [])
})

test('only opted-in tracked completed messages emit once, never missing rows or errors', async () => {
  const entries = reactive({})
  const notices = []
  const state = createSessionActivityState(entries, async id => id === 'missing' ? [] : [{ id: 'reply', role: 'assistant', is_completed: true }], id => { notices.push(id) })
  for (const id of ['agent', 'ordinary', 'missing']) {
    state.update(id, true, 'reply', id !== 'ordinary')
    state.detach(id)
  }
  await state.refresh()
  await state.refresh()
  assert.deepEqual(notices, ['agent'])
})

test('account changes and new turns suppress stale completion callbacks', async () => {
  for (const clear of [true, false]) {
    const entries = reactive({})
    let resolve
    let count = 0
    const state = createSessionActivityState(entries, () => new Promise(done => { resolve = done }), () => { count++ })
    state.update('a', true, 'old', true)
    state.detach('a')
    const poll = state.refresh()
    if (clear) state.clear()
    else state.update('a', true, 'new', true)
    resolve([{ id: 'old', role: 'assistant', is_completed: true }])
    await poll
    assert.equal(count, 0)
  }
})
