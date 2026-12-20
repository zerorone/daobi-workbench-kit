/** 工具能力与后端 internal/agent/tools/capabilities.go 对齐。anyOf 要求至少一项，allOf 要求全部，未配置时不限制知识库。 */

export type KBCapability = 'vector' | 'keyword' | 'graph' | 'faq';

export interface ToolRequirement {
  anyOf?: KBCapability[];
  allOf?: KBCapability[];
  /** 仅当主工具没有能力要求时，才用辅助工具推导知识库筛选条件。 */
  auxiliary?: boolean;
  /** 工具能否使用用户提及的文件（knowledge_ids）扩展检索范围。 */
  consumesFiles?: boolean;
}

export const TOOL_CAPABILITY_REQUIREMENTS: Record<string, ToolRequirement> = {
  thinking: {},
  todo_write: {},

  // 用向量或关键词索引判断是否支持 RAG 分片检索。
  search_knowledge:      { anyOf: ['vector', 'keyword'], consumesFiles: true },
  // 仅有 Wiki 的知识库也可能包含可供阅读的文档分片。
  read_document:         { anyOf: ['vector', 'keyword'], consumesFiles: true, auxiliary: true },
  list_documents:        { anyOf: ['vector', 'keyword'], consumesFiles: true, auxiliary: true },
  database_query:        { anyOf: ['vector', 'keyword'], consumesFiles: true },
  // 保留旧工具名以兼容历史记录和存量配置。
  knowledge_search:      { anyOf: ['vector', 'keyword'], consumesFiles: true },
  grep_chunks:           { anyOf: ['vector', 'keyword'], consumesFiles: true },
  list_knowledge_chunks: { anyOf: ['vector', 'keyword'], consumesFiles: true },
  get_document_info:     { anyOf: ['vector', 'keyword'], consumesFiles: true },
  wiki_read_source_doc:  { anyOf: ['vector', 'keyword'], consumesFiles: true, auxiliary: true },

  // 数据分析依赖入库时生成的表格摘要和列分片。
  data_analysis: { anyOf: ['vector', 'keyword'], consumesFiles: true },
  data_schema:   { anyOf: ['vector', 'keyword'], consumesFiles: true },
};

/** 合并所选知识库的能力，未知能力按不可用处理。 */
export interface ScopeCapabilities {
  vector: boolean;
  keyword: boolean;
  graph: boolean;
  faq: boolean;
}

/** 调用方负责把缺失原因翻译成用户提示。 */
export type RequirementMissKind = 'none' | 'needsKb' | 'needsRag' | 'needsGraph' | 'needsFaq';

/** scope 表示所选知识库的合并能力，hasAnyKb 用于区分未选库和能力不足。 */
export function evaluateToolRequirement(
  toolName: string,
  scope: ScopeCapabilities,
  hasAnyKb: boolean,
): { ok: boolean; missKind: RequirementMissKind } {
  const req = TOOL_CAPABILITY_REQUIREMENTS[toolName];
  // 未登记的工具默认可用，避免禁用新工具。
  if (!req || (!req.anyOf?.length && !req.allOf?.length)) {
    return { ok: true, missKind: 'none' };
  }

  if (!hasAnyKb) return { ok: false, missKind: 'needsKb' };

  const has = (c: KBCapability): boolean => !!scope[c];

  if (req.allOf && req.allOf.length > 0) {
    for (const c of req.allOf) {
      if (!has(c)) return { ok: false, missKind: primaryMissKind(c) };
    }
  }
  if (req.anyOf && req.anyOf.length > 0) {
    if (!req.anyOf.some(has)) {
      return { ok: false, missKind: primaryMissKind(req.anyOf[0]) };
    }
  }
  return { ok: true, missKind: 'none' };
}

function primaryMissKind(c: KBCapability): RequirementMissKind {
  switch (c) {
    case 'graph':   return 'needsGraph';
    case 'faq':     return 'needsFaq';
    case 'vector':
    case 'keyword': return 'needsRag';
  }
}

/** 从工具推导可用的知识库能力，返回 null 表示无需筛选。 */
export function deriveKbFilterFromTools(
  tools: string[],
): { any_of: KBCapability[] } | null {
  const primary = new Set<KBCapability>();
  const auxiliary = new Set<KBCapability>();
  for (const t of tools) {
    const req = TOOL_CAPABILITY_REQUIREMENTS[t];
    if (!req) continue;
    const target = req.auxiliary ? auxiliary : primary;
    req.anyOf?.forEach(c => target.add(c));
    req.allOf?.forEach(c => target.add(c));
  }
  const caps = primary.size > 0 ? primary : auxiliary;
  if (caps.size === 0) return null;
  return { any_of: Array.from(caps) };
}

/** 快速问答即使没有配置工具，也依赖向量或关键词索引。 */
const QUICK_ANSWER_KB_FILTER: { any_of: KBCapability[] } = {
  any_of: ['vector', 'keyword'],
};

/** 合并模式隐含的能力与工具所需能力。 */
export function deriveKbFilterForAgent(
  agentMode: string | undefined | null,
  allowedTools: string[] | undefined | null,
): { any_of: KBCapability[] } | null {
  const caps = new Set<KBCapability>();
  if (agentMode === 'quick-answer') {
    QUICK_ANSWER_KB_FILTER.any_of.forEach(c => caps.add(c));
  }
  const fromTools = deriveKbFilterFromTools(allowedTools || []);
  fromTools?.any_of.forEach(c => caps.add(c));
  if (caps.size === 0) return null;
  return { any_of: Array.from(caps) };
}

/** 选择知识库时还需计入模式本身的检索要求。 */
export function kbSatisfiesAgentRequirements(
  kbCaps: Partial<ScopeCapabilities> | undefined | null,
  agentMode: string | undefined | null,
  allowedTools: string[] | undefined | null,
): boolean {
  const filter = deriveKbFilterForAgent(agentMode, allowedTools);
  if (!filter) return true;
  if (!kbCaps) return false;
  return filter.any_of.some(c => !!kbCaps[c]);
}

/** 只要知识库满足任一候选能力即可选用。无能力限制时允许任意知识库。 */
export function kbSatisfiesToolRequirements(
  kbCaps: Partial<ScopeCapabilities> | undefined | null,
  allowedTools: string[] | undefined | null,
): boolean {
  const filter = deriveKbFilterFromTools(allowedTools || []);
  if (!filter) return true;
  if (!kbCaps) return false;
  return filter.any_of.some(c => !!kbCaps[c]);
}

/** 没有工具清单时保留文件入口；否则只要一个工具支持文件即可。 */
export function toolsConsumeFiles(
  allowedTools: string[] | undefined | null,
): boolean {
  if (!allowedTools || allowedTools.length === 0) return true;
  for (const t of allowedTools) {
    const req = TOOL_CAPABILITY_REQUIREMENTS[t];
    // 外部工具可能接收文件。
    if (!req) return true;
    if (req.consumesFiles) return true;
  }
  return false;
}
