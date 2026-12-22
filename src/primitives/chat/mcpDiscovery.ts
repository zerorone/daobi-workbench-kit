import { asRecord, parseRecord } from '../utils/records.ts'

const DISCOVERY_FIELDS = [
  'mode', 'servers', 'tools', 'total', 'has_more', 'next_cursor', 'next_step',
  'notice', 'status', 'name', 'description', 'input_schema', 'tool_ref', 'server_id',
  'server_name',
] as const

export type McpDiscoveryRow = {
  name: string
  description: string
  status: string
  serverName: string
}

export type McpSchemaParameter = {
  name: string
  type: string
  required: boolean
  description: string
}

export type McpToolDisplayType = 'mcp_discovery' | 'mcp_call'

function discoveryOverlay(data?: unknown): Record<string, unknown> {
  const extra = asRecord(data) || {}
  const overlay: Record<string, unknown> = {}
  for (const key of DISCOVERY_FIELDS) {
    if (key in extra) overlay[key] = extra[key]
  }
  return overlay
}

/**
 * 历史 MCP 发现事件只把完整 JSON 存在 output 中；实时 SSE 则会把整包事件挂到 tool_data。
 * 此处只合并白名单目录字段，避免事件外壳覆盖或污染目录内容。
 */
export function parseMcpDiscovery(output?: string, data?: unknown): Record<string, unknown> {
  const parsed = typeof output === 'string' ? parseRecord(output) : {}
  return { ...parsed, ...discoveryOverlay(data) }
}

export function mcpDescriptionLead(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const beforeHeading = trimmed.split(/\n#{1,6}\s+/)[0] || trimmed
  const withoutHeadings = beforeHeading.replace(/^#{1,6}\s+/gm, '')
  const firstBlock = withoutHeadings.split(/\n\s*\n/)[0] || withoutHeadings
  return firstBlock.replace(/\s+/g, ' ').trim()
}

export function mcpDescriptionNeedsExpand(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (trimmed.includes('\n')) return true
  return [...mcpDescriptionLead(trimmed)].length > 80
}

function stringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function normalizeDiscoveryRow(value: unknown): McpDiscoveryRow[] {
  const row = asRecord(value)
  if (!row || typeof row.name !== 'string') return []
  const description = stringOrEmpty(row.usage_instructions) || stringOrEmpty(row.description)
  return [{
    name: row.name,
    description,
    status: stringOrEmpty(row.status),
    serverName: stringOrEmpty(row.server_name),
  }]
}

export function mcpDiscoveryRows(data: Record<string, unknown>): McpDiscoveryRow[] {
  const source = data.mode === 'list_servers' ? data.servers : data.tools
  if (!Array.isArray(source)) return []
  return source.flatMap(normalizeDiscoveryRow)
}

function formatSchemaType(property: Record<string, unknown>): string {
  const type = property.type
  if (typeof type === 'string') return type
  if (Array.isArray(type)) return type.join(' | ')
  const variants = property.anyOf || property.oneOf
  if (!Array.isArray(variants)) return ''
  return variants
    .flatMap(variant => {
      const variantType = asRecord(variant)?.type
      return typeof variantType === 'string' ? [variantType] : []
    })
    .join(' | ')
}

export function mcpSchemaParameters(schema: unknown): McpSchemaParameter[] {
  const definition = asRecord(schema) || {}
  const required = Array.isArray(definition.required) ? definition.required : []
  const properties = asRecord(definition.properties) || {}
  return Object.entries(properties).map(([name, value]) => {
    const property = asRecord(value) || {}
    return {
      name,
      type: formatSchemaType(property),
      required: required.includes(name),
      description: typeof property.description === 'string' ? property.description : '',
    }
  })
}

export function getMcpToolDisplayType(toolName?: string): McpToolDisplayType | undefined {
  if (toolName === 'discover_mcp_tools') return 'mcp_discovery'
  if (toolName === 'call_mcp_tool') return 'mcp_call'
  return undefined
}

export function mcpToolResultOutput(event: {
  tool_name?: string
  output?: string
  error?: string
}): string | undefined {
  if (!getMcpToolDisplayType(event.tool_name)) return event.output
  return event.output || event.error
}
