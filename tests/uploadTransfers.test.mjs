import assert from 'node:assert/strict'
import test from 'node:test'
import { createUploadTransfers } from '../src/primitives/upload/uploadTransfers.ts'

const flush = () => new Promise(resolve => setImmediate(resolve))
function setup() {
  const calls = [], items = [], ends = []
  const transfers = createUploadTransfers(items, {
    concurrency: 2,
    group: id => id.split('-')[0],
    send(batch, payload, progress, signal) {
      const { promise, resolve, reject } = Promise.withResolvers()
      calls.push({ batch, payload, progress, signal, resolve, reject })
      return promise
    },
    classify: result => result,
    onEnd: (group, end) => ends.push([group, end]),
  })
  return { transfers, calls, items, ends }
}
const file = (name, size = 100) => ({ file: { name, size } })

test('面板独立持有的回调只操作所属队列，重试恢复相对路径和相同文件', async () => {
  const { transfers, calls, items, ends } = setup()
  const { add, cancel, cancelAll, retry, retryFailed, clear } = transfers
  const input = file('乙', 70)
  input.file.webkitRelativePath = '目录/乙'
  add('a-1', [file('甲'), input])
  const [first, second] = items
  assert.deepEqual(items.map(item => item.loaded), [0, 0])
  assert.equal(new Set(items.map(item => item.id)).size, 2)
  cancel('不存在')
  retry('不存在')
  retry(first.id)
  assert.equal(calls.length, 2)
  calls[1].progress(0.5)
  cancel(second.id)
  assert.equal(calls[0].signal.aborted, false)
  assert.equal(calls[1].signal.aborted, true)
  assert.equal(second.loaded, 0)
  assert.equal(first.relativePath, '')
  calls[1].reject({ kind: 'failed' })
  await flush()
  retry(second.id)
  assert.equal(second.loaded, 0)
  assert.equal(calls[2].payload, input)
  assert.equal(second.relativePath, '目录/乙')
  assert.equal(second.transfer, 'uploading')
  cancelAll()
  calls[0].reject({ kind: 'failed' })
  calls[2].reject({ kind: 'failed' })
  await flush()
  assert.deepEqual(items.map(item => item.transfer), ['cancelled', 'cancelled'])
  retryFailed()
  assert.equal(calls.length, 5)
  clear()
  assert.deepEqual(items, [])
  assert.deepEqual(ends.at(-1), ['a', { uploaded: false, settled: true }])
})

test('按组与大小串行，同组取消后再试，已失效的进度和成功结果不写回', async () => {
  const { transfers, calls, items, ends } = setup()
  transfers.add('a-1', [file('甲'), file('乙')])
  transfers.add('b-1', [file('丙')])
  assert.deepEqual(calls.map(c => c.payload.file.name), ['甲', '丙'])
  const { id } = items[0]
  transfers.cancel(id)
  transfers.retry(id)
  calls[2].progress(0.15)
  calls[0].progress(1)
  calls[0].resolve({ kind: 'uploaded', resourceId: '旧' })
  await flush()
  assert.equal(items[0].loaded, 15)
  assert.equal(items[0].resourceId, undefined)
  assert.deepEqual(ends, [])
  calls[2].reject({ kind: 'duplicate', resourceId: '重复' })
  await flush()
  assert.equal(items[0].resourceId, '重复')
  assert.equal(items[0].transfer, 'duplicate')
  assert.equal(calls[3].payload.file.name, '乙')
  assert.deepEqual(ends, [['a', { uploaded: false, settled: false }]])
})

test('排队项取消时通知所属组，清空阻断旧回调，迟到的进度不改写已移除的行', async () => {
  const { transfers, calls, items, ends } = setup()
  transfers.add('a-1', [file('甲'), file('乙', 200)])
  transfers.add('b-1', [file('等待')])
  const [first, second, waiting] = items
  transfers.cancel(waiting.id)
  assert.deepEqual(ends, [['b', { uploaded: false, settled: true }]])
  calls[0].progress(0.256)
  calls[1].progress(1.5)
  assert.equal(first.loaded, 26)
  assert.equal(second.loaded, 200)
  transfers.clear()
  calls[0].progress(1)
  calls[1].progress(0)
  calls[0].resolve({ kind: 'uploaded' })
  calls[1].reject({ kind: 'failed', message: '保存失败' })
  await flush()
  assert.equal(first.loaded, 26)
  assert.equal(second.loaded, 200)
  assert.equal(ends.length, 2)
})

test('完成后不再接受进度，默认解析中，已成功的行不能重试或取消', async () => {
  const { transfers, calls, items } = setup()
  const input = file('甲')
  input.file.webkitRelativePath = '目录/甲'
  transfers.add('a-1', [input])
  calls[0].resolve({ kind: 'uploaded', resourceId: '一' })
  await flush()
  const [item] = items
  calls[0].progress(0.2)
  transfers.cancel(item.id)
  transfers.retryFailed()
  assert.equal(item.relativePath, '目录/甲')
  assert.equal(item.transfer, 'uploaded')
  assert.equal(item.loaded, 100)
  assert.equal(item.parseStatus, 'pending')
  assert.equal(calls.length, 1)
  transfers.clear()
  assert.equal(items.length, 0)
})

test('取消后允许重试，清空只中止未发完的传输，迟到的保存成功仍通知所属组', async () => {
  const { transfers, calls, items, ends } = setup()
  transfers.add('a-1', [file('甲'), file('乙', 200), file('丙')])
  calls[0].progress(1)
  transfers.cancelAll()
  assert.deepEqual(items.map(x => x.transfer), ['uploading', 'cancelled', 'cancelled'])
  assert.equal(calls[1].signal.aborted, true)
  calls[1].reject({ kind: 'failed', message: '中止' })
  await flush()
  transfers.retryFailed()
  calls[2].reject({ kind: 'failed', message: '中断' })
  await flush()
  assert.equal(items[1].error, '中断')
  transfers.retry(items[1].id)
  assert.equal(items[1].error, undefined)
  transfers.clear()
  assert.equal(calls[0].signal.aborted, false)
  assert.equal(calls[3].signal.aborted, true)
  assert.equal(items.length, 0)
  transfers.add('a-2', [file('新')])
  calls[0].resolve({ kind: 'uploaded' })
  calls[3].resolve({ kind: 'uploaded' })
  await flush()
  assert.equal(items.length, 1)
  assert.deepEqual(ends.slice(-2), [['a', { uploaded: false, settled: true }], ['a', { uploaded: true, settled: false }]])
  calls[4].resolve({ kind: 'uploaded', resourceId: '新', parseStatus: 'completed' })
  await flush()
  assert.equal(items[0].parseStatus, 'completed')
  assert.equal(items[0].loaded, 100)
  assert.deepEqual(ends.at(-1), ['a', { uploaded: true, settled: true }])
})
