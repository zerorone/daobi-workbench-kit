export interface EditorState {
  value: string
  start: number
  end: number
}

/** 返回 null 表示由浏览器处理本次按键。 */
export type EditorPatch = EditorState | null

const INDENT = '  '

const LIST_LINE_RE = /^([ \t]*)([-*+]|\d+[.)])[ \t]+(\[[ xX]\][ \t]+)?(.*)$/

const lineStartAt = (value: string, index: number): number => {
  if (index <= 0) return 0
  const previousBreak = value.lastIndexOf('\n', index - 1)
  return previousBreak === -1 ? 0 : previousBreak + 1
}

const lineEndAt = (value: string, index: number): number => {
  const nextBreak = value.indexOf('\n', index)
  return nextBreak === -1 ? value.length : nextBreak
}

export function continueListOnEnter({ value, start, end }: EditorState): EditorPatch {
  if (start !== end) return null

  const lineStart = lineStartAt(value, start)
  const match = LIST_LINE_RE.exec(value.slice(lineStart, start))
  if (!match) return null

  const [, indent, marker, checkbox, content] = match
  if (!content.trim()) {
    const nextValue = value.slice(0, lineStart) + value.slice(start)
    return { value: nextValue, start: lineStart, end: lineStart }
  }

  const nextMarker = /^\d+[.)]$/.test(marker)
    ? `${parseInt(marker, 10) + 1}${marker.slice(-1)}`
    : marker
  const prefix = `\n${indent}${nextMarker} ${checkbox ? '[ ] ' : ''}`
  const caret = start + prefix.length
  return { value: value.slice(0, start) + prefix + value.slice(start), start: caret, end: caret }
}

const hasLineBreak = (value: string, start: number, end: number) =>
  value.slice(start, end).includes('\n')

function mapSelectedLines(
  { value, start, end }: EditorState,
  transform: (line: string) => string,
): EditorState {
  const blockStart = lineStartAt(value, start)
  const blockEnd = lineEndAt(value, end)
  const rewritten = value.slice(blockStart, blockEnd).split('\n').map(transform).join('\n')
  return {
    value: value.slice(0, blockStart) + rewritten + value.slice(blockEnd),
    start: blockStart,
    end: blockStart + rewritten.length,
  }
}

/** 只接管多行选区或列表项，其他位置保留 Tab 切换焦点的行为。 */
export function indentOnTab(state: EditorState, outdent: boolean): EditorPatch {
  const { value, start, end } = state
  const multiLine = hasLineBreak(value, start, end)
  const lineStart = lineStartAt(value, start)
  const inList = LIST_LINE_RE.test(value.slice(lineStart, lineEndAt(value, end)))
  if (!multiLine && !inList) return null

  if (outdent) {
    return mapSelectedLines(state, (line) => line.replace(/^(?: {1,2}|\t)/, ''))
  }
  if (multiLine) {
    return mapSelectedLines(state, (line) => (line.trim() ? INDENT + line : line))
  }
  const indented = mapSelectedLines(state, (line) => INDENT + line)
  const caret = start + INDENT.length
  return { ...indented, start: caret, end: caret + (end - start) }
}

export function countContent(value: string): { characters: number; lines: number } {
  const text = value ?? ''
  return {
    characters: text.length,
    lines: text ? text.split('\n').length : 0,
  }
}
