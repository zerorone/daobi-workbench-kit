import { itemPhase, pickNextToStart, type UploadItem, type UploadOutcome } from './uploadProgress.ts'

interface TransferOptions<T> {
  concurrency: number
  group: (batchId: string) => string
  send: (batchId: string, payload: T, progress: (ratio: number) => void, signal: AbortSignal) => Promise<unknown>
  classify: (result: unknown) => UploadOutcome
  onEnd: (group: string, end: { uploaded: boolean; settled: boolean }) => void
}

type Payload = { file: File }
type Attempt<T> = { payload: T; controller?: AbortController }

function active(item: UploadItem) {
  return item.transfer === 'queued' || item.transfer === 'uploading'
}

function applyOutcome(item: UploadItem, outcome: UploadOutcome) {
  item.transfer = outcome.kind
  if (outcome.kind === 'failed') {
    item.error = outcome.message
    return
  }
  item.resourceId = outcome.resourceId
  if (outcome.kind === 'uploaded') {
    item.loaded = item.size
    item.parseStatus = outcome.parseStatus || 'pending'
  }
}

class Transfers<T extends Payload> {
  private attempts = new Map<string, Attempt<T>>()
  private sequence = 0

  private readonly items: UploadItem[]
  private readonly options: TransferOptions<T>

  constructor(items: UploadItem[], options: TransferOptions<T>) {
    this.items = items
    this.options = options
  }

  private groupOf(item: UploadItem) {
    return this.options.group(item.batchId)
  }

  private settled(group: string) {
    return !this.items.some(item => active(item) && this.groupOf(item) === group)
  }

  private pump() {
    const key = (item: UploadItem) => this.groupOf(item) + ':' + item.size
    for (const item of pickNextToStart(this.items, this.options.concurrency, key)) void this.transfer(item)
  }

  private async transfer(item: UploadItem) {
    const group = this.groupOf(item)
    const attempt = this.attempts.get(item.id)!
    const controller = new AbortController()
    attempt.controller = controller
    item.transfer = 'uploading'
    const progress = (ratio: number) => {
      if (this.attempts.get(item.id)?.controller !== controller || item.transfer !== 'uploading') return
      item.loaded = Math.min(item.size, Math.round(ratio * item.size))
    }
    let result: unknown
    try {
      result = await this.options.send(item.batchId, attempt.payload, progress, controller.signal)
    } catch (error) {
      result = error
    }
    if (attempt.controller !== controller) return
    attempt.controller = undefined
    const outcome = controller.signal.aborted ? undefined : this.options.classify(result)
    this.finish(item, group, outcome)
  }

  private finish(item: UploadItem, group: string, outcome?: UploadOutcome) {
    const uploaded = outcome?.kind === 'uploaded'
    const current = this.attempts.has(item.id)
    // 清空后只有已发送完的保存成功仍需通知，不能写回旧行。
    if (!current && !uploaded) return
    if (current && outcome) {
      applyOutcome(item, outcome)
      if (outcome.kind !== 'failed') this.attempts.delete(item.id)
    }
    this.options.onEnd(group, { uploaded, settled: this.settled(group) })
    if (!current) return
    this.pump()
  }

  add(batchId: string, uploads: T[]) {
    for (const payload of uploads) {
      const id = `upload-${batchId}-${this.sequence++}`
      const { name, webkitRelativePath, size } = payload.file
      this.attempts.set(id, { payload })
      this.items.push({ id, batchId, name, relativePath: webkitRelativePath || '', size, loaded: 0, transfer: 'queued' })
    }
    this.pump()
  }

  cancel(id: string) {
    const item = this.items.find(row => row.id === id)
    if (!item || !active(item) || itemPhase(item) === 'saving') return
    item.transfer = 'cancelled'
    item.loaded = 0
    const controller = this.attempts.get(id)!.controller
    if (controller) controller.abort()
    else {
      const group = this.groupOf(item)
      if (this.settled(group)) {
        this.options.onEnd(group, { uploaded: false, settled: true })
      }
    }
  }

  cancelAll() {
    for (const item of this.items) this.cancel(item.id)
  }

  retry(id: string) {
    const item = this.items.find(row => row.id === id)
    if (!item || (item.transfer !== 'failed' && item.transfer !== 'cancelled')) return
    item.transfer = 'queued'
    item.loaded = 0
    item.error = undefined
    this.pump()
  }

  retryFailed() {
    for (const item of this.items) this.retry(item.id)
  }

  clear() {
    const groups = new Set(this.items.filter(active).map(item => this.groupOf(item)))
    for (const item of this.items) {
      const attempt = this.attempts.get(item.id)
      if (itemPhase(item) !== 'saving') attempt?.controller?.abort()
    }
    this.attempts.clear()
    this.items.splice(0)
    for (const group of groups) this.options.onEnd(group, { uploaded: false, settled: true })
  }
}

export function createUploadTransfers<T extends Payload>(items: UploadItem[], options: TransferOptions<T>) {
  const queue = new Transfers(items, options)
  return {
    add: queue.add.bind(queue),
    cancel: queue.cancel.bind(queue),
    cancelAll: queue.cancelAll.bind(queue),
    retry: queue.retry.bind(queue),
    retryFailed: queue.retryFailed.bind(queue),
    clear: queue.clear.bind(queue),
  }
}
