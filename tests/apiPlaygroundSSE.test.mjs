import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '../src/primitives/utils/apiPlaygroundSSE.ts'

const { consumeApiPlaygroundSSE } = kit

const encoder = new TextEncoder()

function streamFromChunks(chunks, keepOpen = false) {
  let index = 0
  let cancelled = false
  const stream = new ReadableStream({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(encoder.encode(chunks[index++]))
      } else if (!keepOpen) {
        controller.close()
      }
    },
    cancel() {
      cancelled = true
    },
  })
  return { stream, wasCancelled: () => cancelled }
}

test('fails on a terminal error without waiting for the connection to close', { timeout: 2000 }, async () => {
  const fixture = streamFromChunks([
    'event: message\ndata: {"response_type":"error","content":"synthetic provider failure","done":true}\n\n',
  ], true)

  const result = await consumeApiPlaygroundSSE(fixture.stream)

  assert.equal(result.status, 'failed')
  assert.equal(result.error, 'synthetic provider failure')
  assert.equal(fixture.wasCancelled(), true)
})

test('accepts current, legacy, and sentinel completion events', async (t) => {
  const cases = [
    {
      name: 'complete event',
      sse: 'data: {"response_type":"answer","content":"current","done":false}\n\ndata: {"response_type":"complete","content":"","done":true}\n\n',
      answer: 'current',
    },
    {
      name: 'legacy done event',
      sse: 'data: {"response_type":"answer","content":"legacy","done":true}\n\n',
      answer: 'legacy',
    },
    {
      name: 'DONE sentinel',
      sse: 'data: {"response_type":"answer","content":"sentinel","done":false}\n\ndata: [DONE]\n\n',
      answer: 'sentinel',
    },
  ]

  for (const fixture of cases) {
    await t.test(fixture.name, async () => {
      const result = await consumeApiPlaygroundSSE(streamFromChunks([fixture.sse], true).stream)
      assert.equal(result.status, 'success')
      assert.equal(result.answer, fixture.answer)
    })
  }
})

test('does not treat another event type done marker as stream completion', async () => {
  const result = await consumeApiPlaygroundSSE(streamFromChunks([
    'data: {"response_type":"thinking","content":"thought","done":true}\n\n'
      + 'data: {"response_type":"answer","content":"answer","done":false}\n\n'
      + 'data: {"response_type":"complete","content":"","done":true}\n\n',
  ]).stream)

  assert.equal(result.status, 'success')
  assert.equal(result.answer, 'answer')
})

test('ignores frames after a terminal event', async () => {
  const fixture = streamFromChunks([
    'data: {"response_type":"answer","content":"before","done":false}\n\n'
      + 'data: {"response_type":"complete","content":"","done":true}\n\n',
    'data: {"response_type":"answer","content":"after","done":false}\n\n',
  ], true)
  const result = await consumeApiPlaygroundSSE(fixture.stream)

  assert.equal(result.status, 'success')
  assert.equal(result.answer, 'before')
  assert.equal(fixture.wasCancelled(), true)
})

test('reports EOF without a business terminal event as failure', async () => {
  const result = await consumeApiPlaygroundSSE(streamFromChunks([
    'data: {"response_type":"answer","content":"partial","done":false}\n\n',
  ]).stream)

  assert.equal(result.status, 'failed')
  assert.equal(result.reason, 'unexpected-eof')
  assert.equal(result.answer, 'partial')
})

test('keeps valid non-object JSON visible without crashing the parser', async () => {
  const result = await consumeApiPlaygroundSSE(streamFromChunks([
    'data: null\n\ndata: {"response_type":"complete","content":"","done":true}\n\n',
  ]).stream)

  assert.equal(result.status, 'success')
  assert.match(result.raw, /data: null/)
})

test('reassembles an SSE frame split across network chunks', async () => {
  const result = await consumeApiPlaygroundSSE(streamFromChunks([
    'event: message\ndata: {"response_type":"ans',
    'wer","content":"split","done":false}\n',
    '\ndata: {"response_type":"complete","content":"","done":tr',
    'ue}\n\n',
  ]).stream)

  assert.equal(result.status, 'success')
  assert.equal(result.answer, 'split')
})

test('supports CRLF frames and joins multiple data lines', async () => {
  const result = await consumeApiPlaygroundSSE(streamFromChunks([
    'event: message\r\ndata: {"response_type":"answer",\r\n'
      + 'data: "content":"multiline","done":false}\r\n\r\n'
      + 'data: {"response_type":"complete","content":"","done":true}\r\n\r\n',
  ]).stream)

  assert.equal(result.status, 'success')
  assert.equal(result.answer, 'multiline')
})

test('跨字节分块的中文按帧上报，结束时仍处理没有空行的最后一帧', async () => {
  const raw = 'data: {"type":"answer","content":"你好"}\n\ndata: [DONE]'
  const bytes = encoder.encode(raw)
  const offset = bytes.indexOf(0xe4) + 1
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, offset))
      controller.enqueue(bytes.slice(offset))
      controller.close()
    },
  })
  const updates = []
  const result = await consumeApiPlaygroundSSE(stream, value => updates.push(value))
  assert.deepEqual(result, { status: 'success', answer: '你好', raw })
  assert.equal(updates[0].answer, '')
  assert.deepEqual(updates.at(-1), { answer: '你好', raw })
})
