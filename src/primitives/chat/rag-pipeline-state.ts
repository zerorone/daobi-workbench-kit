/** 短暂等待时隐藏提示，避免快速回答引起闪烁。 */
export const RAG_WAIT_REVEAL_DELAY_MS = 250

/** SSE 断开时可能收不到完成事件，达到上限后提示停滞。 */
export const RAG_WAIT_STALL_DELAY_MS = 60_000

export type RagWaitKind = 'none' | 'preparing' | 'model'

export interface RagPipelineWaitInput {
  isCompleted: boolean
  hasAnswer: boolean
  hasThinkingEvent: boolean
  stepCount: number
  allStepsDone: boolean
  hasCompletedRetrievalStep: boolean
}

/** 仅在检索结束后显示模型等待状态，纯附件问答保留准备提示。 */
export function getRagPipelineWaitKind(state: RagPipelineWaitInput): RagWaitKind {
  if (state.isCompleted || state.hasAnswer || state.hasThinkingEvent) return 'none'
  if (state.stepCount === 0 || !state.allStepsDone) return 'none'
  return state.hasCompletedRetrievalStep ? 'model' : 'preparing'
}

export interface RagWaitView {
  kind: RagWaitKind
  stalled: boolean
}

export interface RagWaitScheduler {
  setTimeout: (callback: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export interface RagWaitController {
  update: (kind: RagWaitKind) => void
  dispose: () => void
}

const defaultScheduler: RagWaitScheduler = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

/** 延迟显示提示，显示后原位切换阶段，长时间没有回答时标记停滞。 */
export function createRagWaitController(
  onChange: (view: RagWaitView) => void,
  scheduler: RagWaitScheduler = defaultScheduler,
): RagWaitController {
  let target: RagWaitKind = 'none'
  let view: RagWaitView = { kind: 'none', stalled: false }
  let revealHandle: unknown
  let stallHandle: unknown

  const cancelTimers = () => {
    if (revealHandle !== undefined) {
      scheduler.clearTimeout(revealHandle)
      revealHandle = undefined
    }
    if (stallHandle !== undefined) {
      scheduler.clearTimeout(stallHandle)
      stallHandle = undefined
    }
  }

  const emit = (next: RagWaitView) => {
    if (next.kind === view.kind && next.stalled === view.stalled) return
    view = next
    onChange(view)
  }

  const armStall = () => {
    stallHandle = scheduler.setTimeout(() => {
      stallHandle = undefined
      emit({ kind: target, stalled: true })
    }, RAG_WAIT_STALL_DELAY_MS)
  }

  return {
    update(kind) {
      if (kind === target) return
      target = kind
      cancelTimers()

      if (kind === 'none') {
        emit({ kind: 'none', stalled: false })
        return
      }

      if (view.kind !== 'none') {
        emit({ kind, stalled: false })
        armStall()
        return
      }

      revealHandle = scheduler.setTimeout(() => {
        revealHandle = undefined
        emit({ kind: target, stalled: false })
        armStall()
      }, RAG_WAIT_REVEAL_DELAY_MS)
    },
    dispose() {
      cancelTimers()
      target = 'none'
    },
  }
}
