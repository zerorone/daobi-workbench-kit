import { marked, type Token, type Tokens } from 'marked'

// 列表和引用中的 raw 已剥掉行首标记。按行定位到原文，保留缩进、引用层级和原换行。
function sourceSpan(source: string, raw: string, cursor: number) {
  const lines = raw.split('\n')
  const start = source.indexOf(lines[0], cursor)
  if (start < 0) return
  let end = start + lines[0].length
  for (const line of lines.slice(1)) {
    const offset = nextLineOffset(source, line, end)
    if (offset < 0) return
    end = offset + line.length
  }
  return { start, end }
}

function nextLineOffset(source: string, line: string, end: number) {
  const newline = source.indexOf('\n', end)
  return newline < 0 ? -1 : source.indexOf(line, newline + 1)
}

function children(token: Token): Token[] {
  if (token.type === 'list') return token.items

  // 引用会在最终解析前被宿主提取，不能让它作为 HTML 块吞掉后续 Markdown。
  if (token.type === 'html' && token.block && /^\s*<(?:kb|web)\b/i.test(token.raw)) {
    const rest = token.raw.replace(/^(?:[ \t]*<(?:kb|web)\b[^>]*>[ \t]*\n)+/i, '')
    if (rest !== token.raw) return marked.lexer(rest, { gfm: true, breaks: true })
  }
  return 'tokens' in token ? token.tokens ?? [] : []
}

function targetOffset(raw: string) {
  const { link, reflink } = marked.Lexer.rules.inline.gfm
  const label = (link.exec(raw) ?? reflink.exec(raw))?.[1]
  // 自动链接和简写引用的文字本身就是目标。
  return label === undefined ? 0 : raw.indexOf('[') + label.length + 2
}

interface Span { start: number; end: number; block?: boolean; diagram?: boolean }

// 只在流式末尾试补同宽反引号，交给 Marked 判定是否能形成完整代码段。
function streamingCode(text: string, start: number) {
  const open = /(?<![\\`])`+(?!`)/.exec(text)
  if (!open) return
  const body = text.slice(open.index).trimEnd()
  const closed = body + open[0]
  if (marked.Lexer.rules.inline.gfm.code.exec(closed)?.[0] !== closed) return
  return { start: start + open.index, end: start + open.index + body.length, closer: open[0] }
}

// Marked 只在表格中移除转义竖线前的最后一个反斜杠。记录分词后的每个边界在原行的位置。
function tableLine(raw: string) {
  const offsets = [0]
  let text = ''
  let escaped = false
  for (let i = 0; i < raw.length; i++) {
    if (escaped && raw[i] === '|') {
      text = text.slice(0, -1)
      offsets.pop()
    }
    escaped = raw[i] === '\\' && !escaped
    text += raw[i]
    offsets.push(i + 1)
  }
  return { text, offsets }
}

type Protect = (span: Span) => void

function tableParts(source: string, token: Tokens.Table, cursor: number, normalizing: boolean, protect: Protect) {
  const lines = token.raw.split('\n')
  for (const [row, cells] of [token.header, ...token.rows].entries()) {
    const raw = lines[row ? row + 1 : 0]
    const start = source.indexOf(raw, cursor)
    cursor = start + raw.length
    const { text, offsets } = tableLine(raw)
    protectedParts(text, cells.flatMap(cell => cell.tokens), 0, normalizing, part => {
      protect({ start: start + offsets[part.start], end: start + offsets[part.end] })
    })
  }
}

function protectedParts(source: string, tokens: Token[], cursor: number, normalizing: boolean, protect: Protect) {
  for (const token of tokens) {
    const raw = token.raw.replace(/\n+$/, '')
    if (!raw) continue
    const span = sourceSpan(source, raw, cursor)
    if (!span) continue
    cursor = span.end
    protectToken(source, token, span, normalizing, protect)
  }
}

function protectToken(source: string, token: Token, span: Span, normalizing: boolean, protect: Protect) {
  switch (token.type) {
    case 'code': return protect({ ...span, block: true, diagram: token.lang === 'mermaid' })
    case 'codespan':
    case 'def': return protect(span)
    case 'link':
    case 'image': return linkParts(source, token, span, normalizing, protect)
    case 'table': return tableParts(source, token as Tokens.Table, span.start, normalizing, protect)
    default: return protectedParts(source, children(token), span.start, normalizing, protect)
  }
}

function linkParts(source: string, token: Token, span: Span, normalizing: boolean, protect: Protect) {
  const offset = targetOffset(token.raw)
  if (offset) protectedParts(source, children(token), span.start, normalizing, protect)
  if (normalizing && (!offset || /^sandbox:/i.test(token.raw.slice(offset + 1).trimStart()))) return
  protect({ start: offset ? span.end - (token.raw.length - offset) : span.start, end: span.end })
}

// 围栏结束后紧跟引用时，合行逻辑不能把引用接到围栏末尾。
function blockBreaks(source: string, span: Span) {
  if (!span.block) return ''
  return /^[\r\n]+(?=[ \t]*<(?:kb|web)\b)/i.exec(source.slice(span.end))?.[0] ?? ''
}

// 保留一次性正文上下文，避免每段单独编号引用或把每段结尾误判为流式尾部。
export function protectMarkdown(source: string, options: {
  normalizing?: boolean
  streaming?: boolean
  prepareDiagram?: (code: string) => string
} = {}) {
  let prefix = '\uE000'
  while (source.includes(prefix)) prefix += '\uE000'
  const marker = new RegExp(prefix + '(\\d+)\\uE001', 'g')
  const originals: string[] = []
  let text = ''
  let cursor = 0
  function protect(span: Span, suffix = '') {
    text += source.slice(cursor, span.start) + prefix + originals.length + '\uE001'
    const original = source.slice(span.start, span.end)
    const lineBreaks = blockBreaks(source, span)
    const value = span.diagram && options.prepareDiagram ? options.prepareDiagram(original) : original
    originals.push(value + suffix + lineBreaks)
    cursor = span.end + lineBreaks.length
  }
  const tokens = marked.lexer(source, { gfm: true, breaks: true })
  protectedParts(source, tokens, 0, Boolean(options.normalizing), protect)
  const pending = options.streaming && streamingCode(source.slice(cursor), cursor)
  if (pending) protect(pending, pending.closer)
  return protectedProse(text + source.slice(cursor), marker, originals)
}

function protectedProse(text: string, marker: RegExp, originals: string[]) {
  return {
    text,
    restore: (value: string) => value.replace(marker, (_, index) => originals[index]),
    tail: (value: string, transform: (tail: string) => string) => {
      const last = Array.from(value.matchAll(marker)).at(-1)
      const start = last ? last.index + last[0].length : 0
      return value.slice(0, start) + transform(value.slice(start))
    },
    clean: (value: string, transform: (text: string) => string) => {
      const parts = value.split(marker)
      return parts.map((part, i) => i % 2 ? originals[Number(part)] : part && transform(part)).join('')
    },
  }
}

export function convertMath(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, '$$$$$1$$$$')
    .replace(/\\\(([\s\S]*?)\\\)/g, '$$$1$$')
}
