export interface SessionActivity {
  messageId: string
  detached: boolean
  failures: number
  notifyCompletion?: boolean
}

interface ActivityMessage {
  [key: string]: unknown
  id: string
  role: string
  is_completed: boolean
}

// 每次更新都替换条目，避免旧轮询响应清掉新一轮或已重新连接的会话。
export function createSessionActivityState(
  entries: Record<string, SessionActivity>,
  fetchMessages: (sessionId: string) => Promise<ActivityMessage[]>,
  onCompleted?: (sessionId: string, message: ActivityMessage) => void,
) {
  const pending = new Set<string>()

  function update(sessionId: string, running: boolean, messageId = '', notifyCompletion = false) {
    if (!sessionId) return
    if (running) entries[sessionId] = { messageId, detached: false, failures: 0, notifyCompletion }
    else delete entries[sessionId]
  }

  function detach(sessionId: string) {
    const entry = entries[sessionId]
    if (entry) entries[sessionId] = { ...entry, detached: true }
  }

  async function refresh() {
    await Promise.all(Object.entries(entries).map(async ([sessionId, entry]) => {
      if (!entry.detached || pending.has(sessionId)) return
      pending.add(sessionId)
      try {
        const messages = await fetchMessages(sessionId)
        if (entries[sessionId] !== entry) return
        const message = entry.messageId
          ? messages.find(message => message.id === entry.messageId)
          : messages.find(message => message.role === 'assistant' && !message.is_completed)
        if (message?.is_completed || (!message && entry.messageId)) {
          delete entries[sessionId]
          if (message?.is_completed && entry.notifyCompletion) onCompleted?.(sessionId, message)
        } else if (message) {
          entries[sessionId] = { ...entry, messageId: message.id, detached: true, failures: 0 }
        } else if (++entry.failures >= 3) {
          delete entries[sessionId]
        }
      } catch (error) {
        if (entries[sessionId] !== entry) return
        const status = (error as { status?: number })?.status
        if (status === 403 || status === 404 || ++entry.failures >= 3) {
          delete entries[sessionId]
        }
      } finally {
        pending.delete(sessionId)
      }
    }))
  }

  function clear() {
    for (const sessionId of Object.keys(entries)) delete entries[sessionId]
  }

  return { update, detach, refresh, clear }
}
