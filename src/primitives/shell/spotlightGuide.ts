export type GuidePlacement = 'right' | 'left' | 'bottom' | 'top'

export interface SpotlightGuideStep {
  key: string
  title?: string
  desc?: string
  /** 高亮目标的 CSS 选择器；缺省表示居中卡片 */
  target?: string
  placement?: GuidePlacement
  before?: () => void | Promise<void>
  /** 目标不存在时是否跳过该步骤 */
  optional?: boolean
  /** 为 true 时引导用户直接点击高亮区域，不展示「下一步」 */
  interact?: boolean
}

export interface SpotlightGuideLabels {
  skip: string
  prev: string
  next: string
  done: string
  interactHint?: string
  stepOf: (current: number, total: number) => string
}

/** 按顶层逗号拆分 CSS 选择器列表，忽略引号、转义与括号内部逗号 */
export function splitTopLevelSelectors(selector: string): string[] {
  const parts: string[] = []
  let current = ''
  let quote: '' | '"' | "'" = ''
  let escaped = false
  let parenDepth = 0
  let bracketDepth = 0

  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]
    if (escaped) {
      current += ch
      escaped = false
      continue
    }
    if (ch === '\\') {
      current += ch
      escaped = true
      continue
    }
    if (quote) {
      current += ch
      if (ch === quote) quote = ''
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      current += ch
      continue
    }
    if (ch === '(') {
      parenDepth++
      current += ch
      continue
    }
    if (ch === ')') {
      if (parenDepth > 0) parenDepth--
      current += ch
      continue
    }
    if (ch === '[') {
      bracketDepth++
      current += ch
      continue
    }
    if (ch === ']') {
      if (bracketDepth > 0) bracketDepth--
      current += ch
      continue
    }
    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = current.trim()
      if (trimmed) parts.push(trimmed)
      current = ''
      continue
    }
    current += ch
  }

  const trimmed = current.trim()
  if (trimmed) parts.push(trimmed)
  return parts
}
