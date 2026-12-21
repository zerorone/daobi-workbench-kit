export function shouldApplyRewindLocally(currentSessionId: string, sourceSessionId: string): boolean {
  return Boolean(currentSessionId) && currentSessionId === sourceSessionId
}

export function rewindPrefillText(role: unknown, content: unknown): string {
  if (role !== 'user') {
    return ''
  }
  return String(content ?? '')
}

export function rewindBlockedByOutgoingWork(state: {
  isReplying?: boolean
  isStreaming?: boolean
  isRecovering?: boolean
}): boolean {
  return Boolean(state.isReplying || state.isStreaming || state.isRecovering)
}

export function canReplaceRewindTranscript(
  currentSessionId: string,
  sourceSessionId: string,
  reloadError: unknown,
): boolean {
  if (reloadError) {
    return false
  }
  return shouldApplyRewindLocally(currentSessionId, sourceSessionId)
}

export function rewindHistoryHasMore(batchLength: number, limit: number): boolean {
  return batchLength >= limit
}

export function keepMessagesThroughRewindPoint<T extends { id?: unknown }>(
  messages: T[],
  messageId: string,
  role: unknown,
  isMatch: (message: T) => boolean = (message) => String(message.id || '') === messageId,
): T[] {
  const index = messages.findIndex(isMatch)
  if (index < 0) {
    return messages
  }
  if (role === 'user') {
    return messages.slice(0, index)
  }
  return messages.slice(0, index + 1)
}

export interface RewindCandidateMessage {
  id?: unknown
  role?: unknown
  is_completed?: unknown
}

export function resolveRewindAffordance(
  messages: RewindCandidateMessage[],
  messageId: string,
  opts: { embeddedMode?: boolean; outgoingWork?: boolean } = {},
): { canRewind: boolean } {
  return { canRewind: rewindableMessageIds(messages, opts).has(messageId) }
}

/** 一次扫描整段对话，任一未结束的回复都会阻止所有消息回退。 */
export function rewindableMessageIds(
  messages: RewindCandidateMessage[],
  opts: { embeddedMode?: boolean; outgoingWork?: boolean } = {},
): Set<string> {
  const ids = new Set<string>()
  if (opts.embeddedMode || opts.outgoingWork) {
    return ids
  }
  for (const message of messages) {
    if (message.role === 'assistant' && message.is_completed === false) {
      return new Set<string>()
    }
    const id = String(message.id || '')
    if (id && (message.role === 'assistant' || message.role === 'user')) {
      ids.add(id)
    }
  }
  return ids
}

export function rewindHttpConflictCode(err: unknown): string {
  if (!err || typeof err !== 'object') {
    return ''
  }
  const rec = err as { code?: unknown; status?: unknown; $httpStatus?: unknown }
  const status = rec.status ?? rec.$httpStatus
  if (status !== 409) {
    return ''
  }
  return typeof rec.code === 'string' ? rec.code : ''
}

export function rewindConflictI18nKey(code: string): string {
  if (code === 'REWIND_NO_CHECKPOINT') {
    return 'chat.rewind.noCheckpoint'
  }
  if (code === 'REWIND_SANDBOX_REPLACED') {
    return 'chat.rewind.sandboxReplaced'
  }
  return 'chat.rewind.busy'
}
