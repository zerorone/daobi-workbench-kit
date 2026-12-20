/**
 * Shared file-preview type resolution used by DocumentPreview, chat
 * attachments, and skill-generated artifacts.
 *
 * Unknown extensions are not immediately rejected: callers can fetch a
 * short byte prefix and run sniffPreview() so skill outputs without a
 * conventional suffix (or with a misleading one) still open when the
 * content is HTML, SVG, JSON-like text, PDF, images, audio, or video.
 */

export type FilePreviewKind =
  | 'pdf'
  | 'docx'
  | 'pptx'
  | 'image'
  | 'excel'
  | 'text'
  | 'markdown'
  | 'html'
  | 'audio'
  | 'video'
  | 'mermaid'
  | 'unsupported'

export type FilePreviewSniff = {
  kind: FilePreviewKind
  ext: string
}

const KIND_BY_EXT: Record<string, FilePreviewKind> = {}

function register(kind: FilePreviewKind, exts: string[]) {
  for (const ext of exts) {
    KIND_BY_EXT[ext] = kind
  }
}

register('pdf', ['pdf'])
// .doc (Word 97-2003) and .ppt (PowerPoint 97-2003) are legacy OLE2 binary
// formats, while the docx/pptx previewers only parse OOXML (ZIP/XML) and
// would fail with a raw zip error; leaving them unregistered degrades to the
// unsupported-preview state with a download entry instead.
register('docx', ['docx'])
register('pptx', ['pptx'])
register('image', [
  'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tiff', 'tif', 'svg', 'svgz',
  'ico', 'avif', 'apng', 'jfif', 'pjpeg', 'pjp', 'heic', 'heif',
])
register('excel', ['xlsx', 'xls', 'csv', 'tsv', 'tab'])
register('markdown', ['md', 'markdown', 'mdown', 'mkd', 'mdx'])
register('html', ['html', 'htm', 'xhtml'])
register('audio', ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'oga', 'aac', 'opus', 'weba'])
register('video', ['mp4', 'webm', 'ogv', 'm4v', 'mov'])
register('mermaid', ['mmd', 'mermaid'])
register('text', [
  'txt', 'text', 'log', 'out', 'err',
  'json', 'jsonc', 'json5', 'geojson', 'ipynb', 'jsonl', 'ndjson', 'har',
  'xml', 'xsl', 'xsd', 'dtd',
  'css', 'scss', 'less', 'sass', 'styl',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'mts', 'cts',
  'vue', 'svelte', 'astro',
  'py', 'pyi', 'pyw', 'java', 'kt', 'kts', 'scala', 'groovy', 'gradle',
  'go', 'rs', 'rb', 'php', 'cs', 'fs', 'fsx',
  'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hxx', 'hh',
  'swift', 'mm',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd',
  'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'config', 'env', 'properties',
  'editorconfig', 'gitignore', 'dockerignore', 'npmignore', 'gitattributes',
  'sql', 'graphql', 'gql', 'proto', 'prisma',
  'r', 'lua', 'pl', 'pm', 'tcl',
  'dart', 'ex', 'exs', 'erl', 'hrl', 'hs', 'lhs', 'ml', 'mli',
  'clj', 'cljs', 'cljc', 'lisp', 'el', 'scm', 'rkt',
  'vim', 'diff', 'patch',
  'makefile', 'mk', 'cmake', 'dockerfile',
  'tf', 'hcl', 'nix', 'zig', 'nim',
  'asm', 's',
  'rst', 'adoc', 'asciidoc', 'org', 'tex', 'latex',
  'lock', 'sum', 'mod',
])

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  tab: 'text/tab-separated-values',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  tiff: 'image/tiff',
  tif: 'image/tiff',
  svg: 'image/svg+xml',
  svgz: 'image/svg+xml',
  ico: 'image/x-icon',
  avif: 'image/avif',
  apng: 'image/apng',
  heic: 'image/heic',
  heif: 'image/heif',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  json: 'application/json',
  geojson: 'application/geo+json',
  xml: 'application/xml',
  html: 'text/html',
  htm: 'text/html',
  xhtml: 'application/xhtml+xml',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  ts: 'text/typescript',
  py: 'text/x-python',
  java: 'text/x-java',
  go: 'text/x-go',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  aac: 'audio/aac',
  opus: 'audio/opus',
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  mmd: 'text/plain',
  mermaid: 'text/plain',
}

const HIGHLIGHT_LANG_BY_EXT: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  py: 'python',
  pyi: 'python',
  rb: 'ruby',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  fish: 'bash',
  yml: 'yaml',
  md: 'markdown',
  mdx: 'markdown',
  rs: 'rust',
  kt: 'kotlin',
  kts: 'kotlin',
  pl: 'perl',
  pm: 'perl',
  conf: 'ini',
  cfg: 'ini',
  env: 'ini',
  properties: 'ini',
  editorconfig: 'ini',
  log: 'plaintext',
  vue: 'xml',
  svelte: 'xml',
  astro: 'xml',
  html: 'xml',
  htm: 'xml',
  xhtml: 'xml',
  svg: 'xml',
  less: 'css',
  scss: 'scss',
  sass: 'scss',
  ipynb: 'json',
  geojson: 'json',
  jsonc: 'json',
  json5: 'json',
  jsonl: 'json',
  ndjson: 'json',
  har: 'json',
  proto: 'protobuf',
  gql: 'graphql',
  ps1: 'powershell',
  bat: 'dos',
  cmd: 'dos',
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  cmake: 'cmake',
  tf: 'hcl',
  hcl: 'hcl',
  dart: 'dart',
  ex: 'elixir',
  exs: 'elixir',
  erl: 'erlang',
  hs: 'haskell',
  fs: 'fsharp',
  clj: 'clojure',
  lisp: 'lisp',
  vim: 'vim',
  diff: 'diff',
  patch: 'diff',
  tex: 'latex',
  prisma: 'javascript',
  mmd: 'plaintext',
  mermaid: 'plaintext',
}

const JSON_PRETTY_EXTS = new Set(['json', 'jsonc', 'geojson', 'ipynb', 'har'])

const SNIFF_BYTES = 16384

/** Strip a leading dot and lowercase. Prefers an explicit type over the filename suffix. */
export function resolveFilePreviewExt(fileName?: string, fileType?: string): string {
  const normalizedType = String(fileType || '')
    .trim()
    .replace(/^\./, '')
    .toLowerCase()
  if (normalizedType) return normalizedType
  const name = String(fileName || '')
  const dot = name.lastIndexOf('.')
  if (dot < 0) return ''
  return name.slice(dot + 1).toLowerCase()
}

export function resolvePreviewKind(ext: string): FilePreviewKind {
  if (!ext) return 'unsupported'
  return KIND_BY_EXT[ext.toLowerCase()] || 'unsupported'
}

export function isKnownPreviewableExt(ext: string): boolean {
  return resolvePreviewKind(ext) !== 'unsupported'
}

export function isKnownPreviewableFile(fileName?: string, fileType?: string): boolean {
  return isKnownPreviewableExt(resolveFilePreviewExt(fileName, fileType))
}

export function getPreviewMimeType(ext: string): string {
  return MIME_BY_EXT[ext?.toLowerCase()] || 'application/octet-stream'
}

export function getHighlightLang(ext: string): string {
  const lower = ext?.toLowerCase() || ''
  return HIGHLIGHT_LANG_BY_EXT[lower] || lower
}

export function shouldPrettyPrintJson(ext: string): boolean {
  return JSON_PRETTY_EXTS.has(ext?.toLowerCase())
}

/**
 * True when `bytes` is well-formed UTF-8. A truncated trailing sequence at
 * the end of a prefix sample is tolerated so sniffing a slice does not
 * reject valid text files.
 */
export function isValidUTF8(bytes: Uint8Array, allowTruncatedEnd = false): boolean {
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i]
    let remaining: number
    if (b <= 0x7F) {
      remaining = 0
    } else if ((b & 0xE0) === 0xC0) {
      remaining = 1
    } else if ((b & 0xF0) === 0xE0) {
      remaining = 2
    } else if ((b & 0xF8) === 0xF0) {
      remaining = 3
    } else {
      return false
    }
    if (i + remaining >= bytes.length) {
      return allowTruncatedEnd
    }
    for (let j = 1; j <= remaining; j++) {
      if ((bytes[i + j] & 0xC0) !== 0x80) return false
    }
    i += 1 + remaining
  }
  return true
}

interface MagicMatcher {
  offset: number
  pattern: string | readonly number[]
}

interface MagicRule {
  minLength: number
  checks: readonly MagicMatcher[]
  result: FilePreviewSniff
}

// 规则顺序决定魔数优先级（如 RIFF 高于 ftyp，ftyp 高于 ID3），不可随意重排。
const MAGIC_RULES: readonly MagicRule[] = [
  { minLength: 4, checks: [{ offset: 0, pattern: '%PDF' }], result: { kind: 'pdf', ext: 'pdf' } },
  { minLength: 8, checks: [{ offset: 0, pattern: [0x89, 0x50, 0x4E, 0x47] }], result: { kind: 'image', ext: 'png' } },
  { minLength: 3, checks: [{ offset: 0, pattern: [0xFF, 0xD8, 0xFF] }], result: { kind: 'image', ext: 'jpg' } },
  { minLength: 6, checks: [{ offset: 0, pattern: 'GIF' }], result: { kind: 'image', ext: 'gif' } },
  {
    minLength: 12,
    checks: [{ offset: 0, pattern: 'RIFF' }, { offset: 8, pattern: 'WEBP' }],
    result: { kind: 'image', ext: 'webp' },
  },
  {
    minLength: 12,
    checks: [{ offset: 0, pattern: 'RIFF' }, { offset: 8, pattern: 'WAVE' }],
    result: { kind: 'audio', ext: 'wav' },
  },
  {
    minLength: 12,
    checks: [{ offset: 0, pattern: 'RIFF' }, { offset: 8, pattern: 'AVI ' }],
    result: { kind: 'video', ext: 'avi' },
  },
  { minLength: 8, checks: [{ offset: 4, pattern: 'ftyp' }], result: { kind: 'video', ext: 'mp4' } },
  { minLength: 4, checks: [{ offset: 0, pattern: [0x1A, 0x45, 0xDF, 0xA3] }], result: { kind: 'video', ext: 'webm' } },
  { minLength: 3, checks: [{ offset: 0, pattern: 'ID3' }], result: { kind: 'audio', ext: 'mp3' } },
  { minLength: 4, checks: [{ offset: 0, pattern: 'fLaC' }], result: { kind: 'audio', ext: 'flac' } },
]

function matchesBytes(bytes: Uint8Array, offset: number, pattern: string | readonly number[]): boolean {
  for (let i = 0; i < pattern.length; i++) {
    const expected = typeof pattern === 'string' ? pattern.charCodeAt(i) : pattern[i]
    if (bytes[offset + i] !== expected) return false
  }
  return true
}

function looksLikeMermaid(head: string): boolean {
  const line = head.split(/\r?\n/, 1)[0].trim()
  if (/^(graph|flowchart)\s+[A-Za-z-]+\b/i.test(line)) return true
  return /^(sequenceDiagram|classDiagram|erDiagram|gantt|pie\b|mindmap|gitGraph|stateDiagram|journey|C4Context|requirementDiagram|quadrantChart|sankey-beta|xychart-beta|block-beta|timeline)\b/i.test(line)
}

function sniffFromMagic(bytes: Uint8Array): FilePreviewSniff | null {
  // 缓存一次 length，避免规则遍历重复触发上层自定义字节视图的读取计数。
  const len = bytes.length
  for (const rule of MAGIC_RULES) {
    if (len >= rule.minLength && rule.checks.every((check) => matchesBytes(bytes, check.offset, check.pattern))) {
      return { ...rule.result }
    }
  }
  return null
}

function looksLikeHtml(head: string): boolean {
  const headLower = head.slice(0, 512).toLowerCase()
  return (
    headLower.startsWith('<!doctype html') ||
    headLower.startsWith('<html') ||
    /^<(?:head|body|div|table|section|article|main|header|footer|nav|script|style|meta|link|span|p|h[1-6]|canvas|form|ul|ol|pre|template)[\s>]/i.test(head)
  )
}

function looksLikeSvg(head: string): boolean {
  if (/^<svg[\s>]/i.test(head)) return true
  const xmlHead = head.slice(0, 2048)
  return /^<\?xml\b/i.test(xmlHead) && /<svg[\s>]/i.test(xmlHead)
}

function looksLikeNotebook(head: string): boolean {
  return (
    (head.startsWith('{') || head.startsWith('[')) &&
    /"cells"\s*:/.test(head) &&
    /"nbformat"\s*:/.test(head)
  )
}

function classifyTextPreview(head: string): FilePreviewSniff {
  if (looksLikeHtml(head)) return { kind: 'html', ext: 'html' }
  if (looksLikeSvg(head)) return { kind: 'image', ext: 'svg' }
  if (looksLikeMermaid(head)) return { kind: 'mermaid', ext: 'mmd' }
  if (looksLikeNotebook(head)) return { kind: 'text', ext: 'ipynb' }
  return { kind: 'text', ext: 'txt' }
}

/**
 * Infer a preview kind from a byte prefix. Used when the filename has no
 * known extension, or when callers want a second opinion on unlabeled
 * skill output.
 */
export function sniffPreview(bytes: Uint8Array): FilePreviewSniff {
  if (!bytes || bytes.length === 0) {
    return { kind: 'text', ext: 'txt' }
  }
  const magic = sniffFromMagic(bytes)
  if (magic) return magic

  const sample = bytes.subarray(0, Math.min(bytes.length, SNIFF_BYTES))
  if (sample.includes(0) || !isValidUTF8(sample, true)) {
    return { kind: 'unsupported', ext: '' }
  }

  const head = new TextDecoder('utf-8').decode(sample).replace(/^\uFEFF/, '').trimStart()
  return classifyTextPreview(head)
}

export { SNIFF_BYTES as FILE_PREVIEW_SNIFF_BYTES }
