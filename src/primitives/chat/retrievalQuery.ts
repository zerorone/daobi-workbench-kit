import { parseRecord } from '../utils/records.ts'

export type RetrievalSearchSource = 'knowledge' | 'web' | 'mixed'

function parseJsonStringArray(text: string): string[] | null {
  if (!text.startsWith('[')) return null
  try {
    const parsed = JSON.parse(text)
    if (Array.isArray(parsed)) {
      return parsed.filter((q): q is string => typeof q === 'string' && Boolean(q.trim()))
    }
  } catch {
    // 非合法 JSON 数组时按单条查询字符串处理。
  }
  return null
}

function collectQueryStrings(value: unknown): string[] {
  if (value == null) return []
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    return parseJsonStringArray(trimmed) || [trimmed]
  }
  if (Array.isArray(value)) {
    return value.filter((q): q is string => typeof q === 'string' && Boolean(q.trim()))
  }
  return []
}

export function getQueryText(args: unknown): string {
  const record = parseRecord(args)
  const queries = [
    ...collectQueryStrings(record.query),
    ...collectQueryStrings(record.queries),
  ]
  return Array.from(new Set(queries)).join('，')
}

export function getRetrievalSearchSource(
  args: unknown,
  toolData?: Record<string, unknown> | null,
): RetrievalSearchSource {
  const fromArgs = args && typeof args === 'object'
    ? String((args as Record<string, unknown>).search_source || '')
    : ''
  const fromData = toolData ? String(toolData.search_source || '') : ''
  const source = (fromData || fromArgs).trim()
  if (source === 'web' || source === 'mixed') return source
  return 'knowledge'
}
