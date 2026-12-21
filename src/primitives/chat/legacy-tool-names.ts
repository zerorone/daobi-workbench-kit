/** 仅迁移配置中的旧工具名，历史调用事件保留原名。空字符串表示该工具已下线。 */
export const LEGACY_TOOL_NAME_MAP: Readonly<Record<string, string>> = Object.freeze({
  knowledge_search: 'search_knowledge',
  grep_chunks: 'search_knowledge',
  query_knowledge_graph: 'search_knowledge',
  list_knowledge_chunks: 'read_document',
  get_document_info: 'read_document',
  wiki_read_source_doc: 'read_document',
  wiki_search: '',
  wiki_read_page: '',
  wiki_write_page: '',
  wiki_replace_text: '',
  wiki_rename_page: '',
  wiki_delete_page: '',
  wiki_flag_issue: '',
  wiki_read_issue: '',
  wiki_update_issue: '',
})

export function normalizeLegacyToolName(toolName: string): string {
  return LEGACY_TOOL_NAME_MAP[toolName] ?? toolName
}

export function normalizeLegacyToolNames(
  tools: readonly unknown[] | undefined | null,
): string[] {
  if (!Array.isArray(tools) || tools.length === 0) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tools) {
    if (typeof raw !== 'string') continue
    const name = normalizeLegacyToolName(raw.trim())
    if (!name || seen.has(name)) continue
    seen.add(name)
    out.push(name)
  }
  return out
}

export function allowedToolsInclude(
  tools: readonly string[] | undefined | null,
  toolName: string,
): boolean {
  if (!tools || tools.length === 0) return false
  const target = normalizeLegacyToolName(toolName)
  return !!target && tools.some(t => normalizeLegacyToolName(t) === target)
}
