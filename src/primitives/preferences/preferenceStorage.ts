const PREFERENCE_SUFFIXES = [
  'theme',
  'font_sans',
  'font_mono',
  'font_size',
] as const

export function readUserId(): string {
  try {
    const raw = localStorage.getItem('weknora_user')
    const { id } = JSON.parse(raw || '{}')
    return id ? String(id) : 'anon'
  } catch {
    return 'anon'
  }
}

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    // 写入失败仍允许界面继续更新。
    console.warn(`[WeKnora] failed to persist preference "${key}":`, err)
  }
}

export function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // 禁用存储时允许清理失败。
  }
}

export function userKey(suffix: string): string {
  return `WeKnora_${readUserId()}_${suffix}`
}

// 首次使用偏好时才迁移，单独导入展示组件不应写入存储。
let initialMigrationPending = true
let migratedForUser: string | null = null
let retryForUser: string | null = null

export function loadPreference(suffix: string): string | null {
  if (initialMigrationPending) migratePreferencesIntoUser()
  return safeGetItem(userKey(suffix))
}

export function savePreference(suffix: string, value: string): void {
  if (initialMigrationPending) migratePreferencesIntoUser()
  safeSetItem(userKey(suffix), value)
}

function migratePreference(userId: string, suffix: string): boolean {
  const target = `WeKnora_${userId}_${suffix}`
  const anonKey = `WeKnora_anon_${suffix}`
  const legacyKey = `WeKnora_${suffix}`
  if (safeGetItem(target) === null) {
    const source = safeGetItem(anonKey) ?? safeGetItem(legacyKey)
    if (source === null) return true
    safeSetItem(target, source)
    if (safeGetItem(target) !== source) return false
  }
  safeRemoveItem(anonKey)
  safeRemoveItem(legacyKey)
  return true
}

/** 登录后只迁移一次，依次优先保留当前用户、匿名和旧键的值。 */
export function migratePreferencesIntoUser(): void {
  initialMigrationPending = false
  const userId = readUserId()
  if (userId === 'anon' || migratedForUser === userId) return
  // 写入失败时，当前会话内剩余来源只允许原账号重试。
  if (retryForUser && retryForUser !== userId) return
  retryForUser = userId
  for (const suffix of PREFERENCE_SUFFIXES) {
    if (!migratePreference(userId, suffix)) return
  }
  retryForUser = null
  migratedForUser = userId
}

export function resetMigrationLatch(): void {
  migratedForUser = null
}
