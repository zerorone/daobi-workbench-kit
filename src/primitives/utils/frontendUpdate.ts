const REFRESH_KEY = 'weknora_frontend_refresh'
const REFRESH_COOLDOWN_MS = 60_000

interface FrontendUpdateOptions {
  currentCommit: string
  readCommit: () => Promise<string>
  storageKey?: string
  storage: Pick<Storage, 'getItem' | 'setItem'>
  now: () => number
  isBusy: () => boolean
  navigate: (target?: string) => void
  notify: (commit: string | null) => void
  reportError: (error: unknown) => void
}

export function createFrontendUpdateController(options: FrontendUpdateOptions) {
  const storageKey = options.storageKey ?? REFRESH_KEY
  let interacted = false
  let navigating = false
  let latest: string | null = null
  let target: string | undefined
  let pending: Promise<string> | null = null

  function rememberRefresh() {
    options.storage.setItem(storageKey, JSON.stringify({ commit: latest, at: options.now() }))
  }

  function canRefreshAutomatically() {
    try {
      const raw = options.storage.getItem(storageKey)
      if (raw) {
        const previous = JSON.parse(raw)
        if (previous.commit === latest || options.now() - previous.at < REFRESH_COOLDOWN_MS) return false
      }
      rememberRefresh()
      return true
    } catch (error) {
      // 无法持久记录时只提示，避免隐私模式或损坏缓存触发刷新循环。
      options.reportError(error)
      return false
    }
  }

  async function check(input: { loginTarget?: string; failedTarget?: string } = {}) {
    if (navigating) return 'reloading' as const
    if (!pending) pending = options.readCommit().finally(() => { pending = null })
    let commit: string
    try {
      commit = await pending
    } catch (error) {
      options.reportError(error)
      return 'unavailable' as const
    }
    if (navigating) return 'reloading' as const
    if (input.loginTarget) interacted = false
    if (commit === options.currentCommit) {
      if (latest) options.notify(null)
      latest = null
      target = undefined
      return 'current' as const
    }
    const changed = latest !== commit
    latest = commit
    target = input.loginTarget ?? input.failedTarget ?? target
    if (!interacted && !options.isBusy() && canRefreshAutomatically()) {
      navigating = true
      options.navigate(target)
      return 'reloading' as const
    }
    if (changed) options.notify(commit)
    return 'updated' as const
  }

  function refresh() {
    if (!latest || navigating) return
    try {
      rememberRefresh()
    } catch (error) {
      options.reportError(error)
    }
    navigating = true
    options.navigate(target)
  }

  return {
    check,
    refresh,
    navigationCompleted: () => { target = undefined },
    // 有过交互就保留现场，交给用户决定刷新时点。
    markInteraction: () => { interacted = true },
  }
}
