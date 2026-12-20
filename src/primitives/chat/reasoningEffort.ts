/** 与后端 ReasoningEffort 保持一致，off 关闭推理，auto 使用模型默认强度。 */

export const REASONING_LEVELS = [
  'off',
  'auto',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
] as const

export type ReasoningLevel = (typeof REASONING_LEVELS)[number]

/** 仅在未设置偏好时沿用后端默认值。 */
export const DEFAULT_REASONING_LEVEL: ReasoningLevel = 'high'

/** 尚未加载模型能力时提供的通用选项。 */
export const FALLBACK_REASONING_LEVELS: ReasoningLevel[] = ['off', 'auto', 'low', 'medium', 'high']

export interface ThinkingCapabilities {
  thinking_levels?: ReadonlyArray<string> | null
}

export function isReasoningLevel(value: unknown): value is ReasoningLevel {
  return typeof value === 'string' && (REASONING_LEVELS as ReadonlyArray<string>).includes(value)
}

/** 按标准顺序排列，忽略未知值和重复项。 */
export function canonicalLevels(levels: ReadonlyArray<string> | null | undefined): ReasoningLevel[] {
  if (!levels || levels.length === 0) return []
  const wanted = new Set(levels.map((level) => String(level).trim().toLowerCase()))
  return REASONING_LEVELS.filter((level) => wanted.has(level))
}

/** 显式强度优先，旧版布尔值分别映射为 auto 或 off。 */
export function levelFromLegacy(thinking?: boolean | null, effort?: string | null): ReasoningLevel {
  const normalized = typeof effort === 'string' ? effort.trim().toLowerCase() : ''
  if (isReasoningLevel(normalized)) return normalized
  if (!normalized && thinking == null) return DEFAULT_REASONING_LEVEL
  return thinking === true ? 'auto' : 'off'
}

export function levelEnablesThinking(level: string | null | undefined): boolean {
  return !!level && level !== 'off'
}

export function levelLabelKey(level: string): string {
  return `model.reasoning.levels.${level}`
}

export function levelDescriptionKey(level: string): string {
  return `model.reasoning.levelDescriptions.${level}`
}

export function modelCanThink(capabilities?: ThinkingCapabilities | null): boolean {
  return (capabilities?.thinking_levels?.length ?? 0) > 0
}

export function supportedLevels(capabilities?: ThinkingCapabilities | null): ReasoningLevel[] {
  return canonicalLevels(capabilities?.thinking_levels)
}

/** 严格遵守模型给出的选项，避免向始终开启推理的模型提供关闭选项。 */
export function optionsFor(capabilities?: ThinkingCapabilities | null): ReasoningLevel[] {
  if (!capabilities || !Array.isArray(capabilities.thinking_levels)) {
    return [...FALLBACK_REASONING_LEVELS]
  }
  const levels = canonicalLevels(capabilities.thinking_levels)
  // 没有推理能力时只显示关闭。
  return levels.length > 0 ? levels : ['off']
}

/** 模型声明了可用的推理强度，但不支持关闭。 */
export function modelCannotDisableThinking(capabilities?: ThinkingCapabilities | null): boolean {
  if (!capabilities || !Array.isArray(capabilities.thinking_levels)) return false
  const levels = canonicalLevels(capabilities.thinking_levels)
  return levels.length > 0 && !levels.includes('off')
}

export function clampLevel(level: string | null | undefined, options: ReadonlyArray<ReasoningLevel>): ReasoningLevel {
  if (options.length === 0) return 'off'
  const normalized = typeof level === 'string' ? level.trim().toLowerCase() : ''
  if (isReasoningLevel(normalized) && options.includes(normalized)) return normalized
  // 已保存的强度不可用时优先采用模型默认值。
  if (normalized && options.includes('auto')) return 'auto'
  return options.includes('off') ? 'off' : options[0]
}
