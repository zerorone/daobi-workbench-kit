import { marked, type Renderer, type Tokens } from 'marked'
import markedKatex from 'marked-katex-extension'
import { convertMath, protectMarkdown } from './markdownProse.ts'

export type CachedMermaidSvgHtml = string | readonly (string | null | undefined)[] | null | undefined

interface ChatMarkdownHost<Reference> {
  stripIncompleteCitationTag(text: string): string
  preserveCitationTags(text: string): { text: string; tags: string[] }
  normalizeSandboxArtifactRefs(text: string): string
  restoreCitationTags(text: string, tags: string[]): string
  joinCitationTagsToPreviousLine(text: string): string
  extractCitationHtmlPlaceholders(text: string, refs?: Reference[] | null): { content: string; htmlSnippets: string[] }
  restoreCitationHtmlPlaceholders(html: string, snippets: string[]): string
  collapseStandaloneCitationParagraphs(html: string): string
}

const STREAMING_IMAGE_PLACEHOLDER =
  '<span class="streaming-image-loading"><span class="streaming-image-loading__skeleton"></span></span>'

let markedConfigured = false

export type ImageRendererArgs = {
  href: string
  title: string | null
  text: string
}

export type ChatMarkdownRendererOptions = {
  codeRenderer?: Renderer['code']
  imageRenderer?: (args: ImageRendererArgs) => string
  invalidImageHtml?: (href: string) => string
  isValidImageUrl?: (href: string) => boolean
}

export type RenderChatMarkdownOptions<Reference> = {
  renderer: Renderer
  escapeMarkdown: (markdown: string) => string
  sanitizeHtml: (html: string) => string
  streaming?: boolean
  collapseStandaloneCitations?: boolean
  knowledgeReferences?: Reference[] | null
  cachedMermaidSvgHtml?: CachedMermaidSvgHtml
  injectCachedMermaidSvg?: (html: string, cachedSvgHtml?: CachedMermaidSvgHtml) => string
  prepareMarkdown?: (markdown: string, cachedSvgHtml?: CachedMermaidSvgHtml) => string
}

export function configureMarkedForChatMarkdown(): void {
  if (markedConfigured) return
  marked.use({ breaks: true, gfm: true })
  marked.use(markedKatex({ throwOnError: false, nonStandard: true }))
  markedConfigured = true
}

export function cleanMarkdownProse(markdown: string, clean: (text: string) => string): string {
  const prose = protectMarkdown(markdown)
  return prose.clean(prose.text, clean)
}

export function preprocessMathDelimiters(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return ''
  return cleanMarkdownProse(rawText, convertMath)
}

export function replaceIncompleteImageWithPlaceholder(content: string): string {
  if (!content) return ''
  const prose = protectMarkdown(content)
  return prose.restore(prose.tail(prose.text, replaceImageTail))
}

function replaceImageTail(content: string): string {
  const start = content.lastIndexOf('![')
  if (start < 0) return content
  const tail = content.slice(start)
  if (!tail.includes(']') || (tail.includes('](') && !tail.includes(')'))) {
    return content.slice(0, start) + STREAMING_IMAGE_PLACEHOLDER
  }
  return content
}

const LEGACY_IMAGE_BLOCK_RE = /<image\b([^>]*)>([\s\S]*?)<\/images?>/gi
const LEGACY_IMAGES_WRAPPER_RE = /<\/?images\b[^>]*>/gi
const LEGACY_IMAGE_ORIGINAL_RE = /<image_original>([\s\S]*?)<\/image_original>/i
const LEGACY_IMAGE_CAPTION_RE = /<image_caption>([\s\S]*?)<\/image_caption>/i
const LEGACY_IMAGE_OCR_RE = /<image_ocr>([\s\S]*?)<\/image_ocr>/i
const IMAGE_URL_SCHEME = '(?:https?|resource|storage|local|minio|s3|cos|tos|oss|obs|ks3)'
const FULLWIDTH_IMAGE_OPEN_RE = new RegExp(`(!\\[[^\\]\\n]*\\])（(?=${IMAGE_URL_SCHEME}://)`, 'gi')
const FULLWIDTH_IMAGE_CLOSE_RE = new RegExp(
  `(!\\[[^\\]\\n]*\\]\\(${IMAGE_URL_SCHEME}://[^）\\n]*?)）`,
  'gi',
)

export function normalizeFullwidthMarkdownImageParentheses(content: string): string {
  if (!content || (!content.includes('（') && !content.includes('）'))) return content

  const code = protectMarkdown(content, { normalizing: true })
  return code.restore(normalizeImageParentheses(code.text))
}

function normalizeImageParentheses(content: string): string {
  return content.replace(FULLWIDTH_IMAGE_OPEN_RE, '$1(').replace(FULLWIDTH_IMAGE_CLOSE_RE, '$1)')
}

function legacyImageField(body: string, pattern: RegExp): string {
  const value = body.match(pattern)?.[1] || ''
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

function escapeMarkdownImageAlt(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]')
}

function legacyImageBlockToMarkdown(attributes: string, body: string): string {
  const original = body.match(LEGACY_IMAGE_ORIGINAL_RE)?.[1]?.trim()
  if (original) return original

  const urlMatch = attributes.match(/\burl\s*=\s*(["'])(.*?)\1/i)
  const url = urlMatch && urlMatch[2].trim()
  const label = legacyImageField(body, LEGACY_IMAGE_CAPTION_RE) || legacyImageField(body, LEGACY_IMAGE_OCR_RE)
  if (!url) return label

  const alt = escapeMarkdownImageAlt(label || 'image')
  return `![${alt}](${url})`
}

function normalizeLegacyImageSegment(content: string): string {
  return content
    .replace(
      LEGACY_IMAGE_BLOCK_RE,
      (_match, attributes: string, body: string) => legacyImageBlockToMarkdown(attributes, body),
    )
    .replace(LEGACY_IMAGES_WRAPPER_RE, '')
}

export function normalizeLegacyImageContextMarkup(content: string, streaming = false): string {
  if (!content) return content
  const prose = protectMarkdown(content)
  return prose.restore(normalizeImageContext(prose, streaming))
}

function normalizeImageContext(prose: ReturnType<typeof protectMarkdown>, streaming: boolean): string {
  const normalized = normalizeLegacyImageSegment(prose.text)
  return streaming ? prose.tail(normalized, replaceLegacyTail) : normalized
}

function replaceLegacyTail(text: string): string {
  const opening = Array.from(text.matchAll(/<image(?:\s|>)/gi)).at(-1)
  if (opening) return text.slice(0, opening.index) + STREAMING_IMAGE_PLACEHOLDER
  return text.replace(/(^|\n)[ \t]*<i(?:m(?:a(?:g(?:e(?:[ \t][^>\n]*)?)?)?)?)?$/i, '$1' + STREAMING_IMAGE_PLACEHOLDER)
}

export function stripTrailingStreamingHorizontalRule(content: string): string {
  const prose = protectMarkdown(content)
  return prose.restore(stripRule(prose.text))
}

function stripRule(content: string): string {
  return content.replace(/(^|\n)[ \t]{0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/, '$1')
}

function maskMatches(text: string, regex: RegExp): string {
  return text.replace(regex, (match) => match.replace(/[^\n]/g, '\u0000'))
}

function isOdd(text: string, marker: RegExp): boolean {
  const matches = text.match(marker)
  return matches ? matches.length % 2 === 1 : false
}

export function closeDanglingStreamingEmphasis(text: string): string {
  if (!text || !/[*~`]/.test(text)) return text
  const prose = protectMarkdown(text, { streaming: true })
  return prose.restore(balanceEmphasis(prose.text))
}

function balanceEmphasis(text: string): string {
  const working = text.replace(/[*~]+[ \t]*$/, '')
  const masked = working.replace(/^(\s*)([*+-])(\s)/gm, '$1\u0000$3')

  const needStrike = isOdd(masked, /~~/g)
  const withoutBold = maskMatches(masked, /\*\*/g)
  const needBold = isOdd(masked, /\*\*/g)
  const needItalic = isOdd(withoutBold, /\*/g)

  const closers = (needItalic ? '*' : '') + (needBold ? '**' : '') + (needStrike ? '~~' : '')
  const body = working.trimEnd()
  return body + closers + working.slice(body.length)
}

const FLANKING_BOLD = /(?<!\*)\*\*(?=\S)([^*\n]*?\p{P})\*\*(?=[\p{L}\p{N}])/gu
const FLANKING_STRIKE = /(?<!~)~~(?=\S)([^~\n]*?\p{P})~~(?=[\p{L}\p{N}])/gu
const FLANKING_ITALIC = /(?<![*\p{L}\p{N}])\*(?=\S)([^*\n]*?\p{P})\*(?=[\p{L}\p{N}])/gu

const FLANKING_BOLD_OPEN = /(?<=[\p{L}\p{N}])\*\*(?=\p{P})([^*\n]+?)\*\*/gu
const FLANKING_STRIKE_OPEN = /(?<=[\p{L}\p{N}])~~(?=\p{P})([^~\n]+?)~~/gu

function repairFlankingEmphasisSegment(segment: string): string {
  return segment
    .replace(FLANKING_BOLD, '<strong>$1</strong>')
    .replace(FLANKING_BOLD_OPEN, '<strong>$1</strong>')
    .replace(FLANKING_STRIKE, '<del>$1</del>')
    .replace(FLANKING_STRIKE_OPEN, '<del>$1</del>')
    .replace(FLANKING_ITALIC, '<em>$1</em>')
}

export function repairFlankingEmphasis(text: string): string {
  if (!text || !/[*~]/.test(text)) return text
  return cleanMarkdownProse(text, repairFlankingEmphasisSegment)
}

export function stripTrailingStreamingListMarker(text: string): string {
  const prose = protectMarkdown(text)
  return prose.restore(stripListMarker(prose.text))
}

function stripListMarker(text: string): string {
  return text.replace(/(^|\n)[ \t]*(?:[-*+]|[-=]{2,}|\d{1,9}[.)]?)[ \t]*$/, '$1')
}

const TAIL_TEXT_RE = />([^<>]+)</g

export function applyStreamingTailFade(html: string, tailLength = 24): string {
  if (!html) return html

  let lastMatch: RegExpExecArray | null = null
  let match: RegExpExecArray | null
  TAIL_TEXT_RE.lastIndex = 0
  while ((match = TAIL_TEXT_RE.exec(html)) !== null) {
    if (match[1].trim()) lastMatch = match
  }
  if (!lastMatch) return html
  if (html.lastIndexOf('<code', lastMatch.index) > html.lastIndexOf('</code>', lastMatch.index)) return html

  const text = lastMatch[1]

  const textStart = lastMatch.index + 1
  const textEnd = textStart + text.length
  const chars = Array.from(text)
  const tailChars = chars.slice(Math.max(0, chars.length - tailLength))
  const tail = tailChars.join('')

  const tailTrimmed = tail.replace(/^\s+/, '')
  if (!tailTrimmed) return html
  const head = text.slice(0, text.length - tailTrimmed.length)
  const wrapped = `${head}<span class="stream-fade-tail">${tailTrimmed}</span>`
  return html.slice(0, textStart) + wrapped + html.slice(textEnd)
}

export function createChatMarkdownRenderer(options: ChatMarkdownRendererOptions = {}): Renderer {
  const renderer = new marked.Renderer()

  const { imageRenderer } = options
  if (imageRenderer) {
    renderer.image = ({ href, title, text }: Tokens.Image) => {
      if (!href.trim()) return ''
      if (options.isValidImageUrl && !options.isValidImageUrl(href)) {
        return options.invalidImageHtml?.(href) ?? ''
      }
      return imageRenderer({ href, title: title || null, text })
    }
  }

  if (options.codeRenderer) {
    renderer.code = options.codeRenderer
  }

  return renderer
}

export function wrapChatMarkdownTables(html: string): string {
  if (!html || !html.includes('<table')) return html
  return html.replace(
    /<table\b[\s\S]*?<\/table>/gi,
    (tableHtml) => `<div class="chat-markdown-table">${tableHtml}</div>`,
  )
}

const STANDALONE_STRONG_PARAGRAPH_RE =
  /<p>\s*<strong>((?:(?!<\/strong>)[\s\S])*?)<\/strong>\s*<\/p>/g

export function markStandaloneStrongParagraphs(html: string): string {
  if (!html || !html.includes('<strong>')) return html
  return html.replace(
    STANDALONE_STRONG_PARAGRAPH_RE,
    (match: string, inner: string, offset: number, full: string) => {
      if (/<li>\s*$/.test(full.slice(0, offset))) return match
      return `<p class="md-strong-title"><strong>${inner}</strong></p>`
    },
  )
}

function prepareChatMarkdown<Reference>(
  rawText: string, host: ChatMarkdownHost<Reference>, options: RenderChatMarkdownOptions<Reference>,
) {
  const streaming = Boolean(options.streaming)
  const prepare = (value: string) => options.prepareMarkdown?.(value, options.cachedMermaidSvgHtml) ?? value
  const normalizing = /!\[[^\]\n]*\](?:（|\([^\n]*）)|\]\(\s*sandbox:/i.test(rawText)
  const code = protectMarkdown(rawText, { streaming, normalizing, prepareDiagram: prepare })
  const images = normalizeImageContext(code, streaming)
  const normalized = host.normalizeSandboxArtifactRefs(normalizeImageParentheses(images))
  // 只有图像或沙箱引用产生了新目标，才需要对新语法重新分词。
  const prose = normalized === code.text && !normalizing ? code : protectMarkdown(code.restore(normalized))
  const text = streaming ? stripListMarker(stripRule(prose.text)) : prose.text
  const { text: tagSafe, tags } = host.preserveCitationTags(prose.tail(text, host.stripIncompleteCitationTag))
  const restored = host.restoreCitationTags(convertMath(prose.tail(tagSafe, replaceImageTail)), tags)
  const inline = host.joinCitationTagsToPreviousLine(restored)
  const balanced = streaming ? stripListMarker(balanceEmphasis(inline)) : inline
  const { content, htmlSnippets } = host.extractCitationHtmlPlaceholders(
    repairFlankingEmphasisSegment(prepare(balanced)), options.knowledgeReferences,
  )
  return { escapedMarkdown: prose.clean(content, options.escapeMarkdown), htmlSnippets }
}

export function createChatMarkdownEngine<Reference>(host: ChatMarkdownHost<Reference>) {
  return function renderChatMarkdown(rawMarkdown: unknown, options: RenderChatMarkdownOptions<Reference>): string {
    const rawText = String(rawMarkdown || '')
    if (!rawText.trim()) return ''

    configureMarkedForChatMarkdown()

    const { escapedMarkdown, htmlSnippets } = prepareChatMarkdown(rawText, host, options)
    const html = marked.parse(escapedMarkdown, {
      renderer: options.renderer,
      breaks: true,
      async: false,
    }) as string
    const restoredHtml = host.restoreCitationHtmlPlaceholders(html, htmlSnippets)
    const citationHtml = options.collapseStandaloneCitations === false
      ? restoredHtml
      : host.collapseStandaloneCitationParagraphs(restoredHtml)
    const tableWrappedHtml = wrapChatMarkdownTables(citationHtml)
    const strongTitleHtml = markStandaloneStrongParagraphs(tableWrappedHtml)
    const sanitized = options.sanitizeHtml(strongTitleHtml)
    const withMermaid = options.injectCachedMermaidSvg
      ? options.injectCachedMermaidSvg(sanitized, options.cachedMermaidSvgHtml)
      : sanitized
    return options.streaming ? applyStreamingTailFade(withMermaid) : withMermaid
  }
}
