import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { resolveCitationChunkId } from './citationMarkdown.ts'
import {
  getCitationChunkCache,
  setCitationChunkCache,
  type CitationChunkCacheValue,
} from './citationChunkCache.ts'
import {
  useChatReferencesDrawer,
  type ChatReferenceItem,
  type ChatReferencesDrawerContext,
} from './useChatReferencesDrawer.ts'

export type CitationFloatState = {
  visible: boolean
  type: 'kb' | 'web'
  top: number
  left: number
  title: string
  content: string
  url: string
  loading: boolean
  error: string
}

export type CitationPopoverOptions = {
  mode: 'chat' | 'embed'
  getKnowledgeReferences?: () => ChatReferenceItem[] | null | undefined
  isInlineReference?: (ref: ChatReferenceItem) => boolean
  getCacheScope: () => string
  fetchChunk: (chunkId: string) => Promise<{ data?: { content?: unknown } } | undefined>
  notFoundError?: () => string
  loadError: () => string
}

type PopoverRuntime = {
  float: Ref<CitationFloatState>
  rootRef: Ref<HTMLElement | null>
  drawer: ChatReferencesDrawerContext | null
  options: CitationPopoverOptions
  isChat: boolean
  popupSelector: string
  hoverTimer: number | null
  closeTimer: number | null
  activeRequest: symbol | null
  boundRoot: HTMLElement | null
  disposed: boolean
}

type RootEventHandlers = {
  onMouseOver: (e: Event) => void
  onMouseOut: (e: Event) => void
  onClick: (e: Event) => void
  onViewportChange: () => void
}

function createEmptyFloatState(): CitationFloatState {
  return {
    visible: false,
    type: 'kb',
    top: 0,
    left: 0,
    title: '',
    content: '',
    url: '',
    loading: false,
    error: '',
  }
}

function readAttr(el: HTMLElement, name: string): string {
  return el.getAttribute(name) || ''
}

function applyFloatPosition(state: CitationFloatState, el: HTMLElement, offsetY = 0) {
  const rect = el.getBoundingClientRect()
  state.top = rect.bottom + window.scrollY + 6 + offsetY
  state.left = Math.min(rect.left + window.scrollX, window.innerWidth - 320)
}

function applyKbContent(state: CitationFloatState, content: string, error = '') {
  state.content = content
  state.error = error
  state.loading = false
}

function clearOptionalTimer(timer: number | null): null {
  if (timer !== null) window.clearTimeout(timer)
  return null
}

function resolveElementChunkId(el: HTMLElement, options: CitationPopoverOptions): string {
  const raw = readAttr(el, 'data-chunk-id')
  const meta = { doc: readAttr(el, 'data-doc'), kbId: readAttr(el, 'data-kb-id') }
  return resolveCitationChunkId(raw, meta, options.getKnowledgeReferences?.())
}

function findInlineReference(chunkId: string, options: CitationPopoverOptions): ChatReferenceItem | undefined {
  const matcher = options.isInlineReference
  if (!matcher) return undefined
  return options.getKnowledgeReferences?.()?.find(item => item.id === chunkId && matcher(item))
}

function resolveNotFoundError(content: string, options: CitationPopoverOptions): string {
  return !content && options.notFoundError ? options.notFoundError() : ''
}

async function fetchChunkResult(
  chunkId: string,
  options: CitationPopoverOptions,
): Promise<CitationChunkCacheValue> {
  try {
    const res = await options.fetchChunk(chunkId)
    const content = String(res?.data?.content || '').trim()
    const error = resolveNotFoundError(content, options)
    return error ? { content, error } : { content }
  } catch {
    return { content: '', error: options.loadError() }
  }
}

function tryOpenCitationDrawer(
  drawer: ChatReferencesDrawerContext | null,
  options: CitationPopoverOptions,
  payload: { url?: string; chunkId?: string },
): boolean {
  const refs = options.getKnowledgeReferences?.() || []
  if (!drawer || !refs.length) return false
  drawer.open({ references: refs, highlight: payload })
  return true
}

function resetRuntime(rt: PopoverRuntime) {
  rt.activeRequest = null
  rt.hoverTimer = clearOptionalTimer(rt.hoverTimer)
  rt.closeTimer = clearOptionalTimer(rt.closeTimer)
  rt.float.value.visible = false
  applyKbContent(rt.float.value, '')
}

function openWebCitation(rt: PopoverRuntime, el: HTMLElement) {
  rt.activeRequest = null
  const state = rt.float.value
  state.type = 'web'
  state.url = readAttr(el, 'data-url')
  state.title = el.querySelector('.tip-title')?.textContent || ''
  applyKbContent(state, '')
  state.visible = true
  applyFloatPosition(state, el)
}

function closestMatch(node: unknown, selector: string): HTMLElement | null {
  const el = node as Partial<HTMLElement> | null | undefined
  return typeof el?.closest === 'function' ? el.closest(selector) as HTMLElement | null : null
}

function resolveImmediateKbResult(
  chunkId: string,
  scope: string,
  options: CitationPopoverOptions,
): CitationChunkCacheValue | null {
  // 规则/话术等内联引用已随回答下发，chunk 接口拒绝组件托管知识库，直接展示内联内容。
  const inlineRef = findInlineReference(chunkId, options)
  if (inlineRef) {
    const content = String(inlineRef.content || '').trim()
    return { content, error: resolveNotFoundError(content, options) }
  }
  return getCitationChunkCache(scope, chunkId) || null
}

async function openKbCitation(rt: PopoverRuntime, el: HTMLElement) {
  // 嵌入态悬停沿用原始 chunkId 读取，点击打开抽屉高亮时仍走别名解析。
  const chunkId = rt.isChat ? resolveElementChunkId(el, rt.options) : readAttr(el, 'data-chunk-id')
  if (!chunkId) return
  const token = Symbol()
  rt.activeRequest = token
  const state = rt.float.value
  state.type = 'kb'
  state.title = readAttr(el, 'data-doc')
  state.url = ''
  state.visible = true
  applyFloatPosition(state, el, 4)

  const scope = rt.options.getCacheScope()
  const immediate = resolveImmediateKbResult(chunkId, scope, rt.options)
  if (immediate) {
    applyKbContent(state, immediate.content, immediate.error)
    return
  }

  state.loading = true
  state.error = ''
  state.content = ''
  const result = await fetchChunkResult(chunkId, rt.options)
  // 悬停切换、根节点替换或访问范围变化后丢弃迟到响应。
  if (rt.disposed || rt.activeRequest !== token || scope !== rt.options.getCacheScope()) return
  setCitationChunkCache(scope, chunkId, result)
  applyKbContent(state, result.content, result.error)
}

function scheduleRuntimeClose(rt: PopoverRuntime) {
  rt.closeTimer = clearOptionalTimer(rt.closeTimer)
  rt.closeTimer = window.setTimeout(() => {
    rt.closeTimer = null
    if (rt.isChat && document.querySelector(`.citation-kb:hover, .citation-web:hover, ${rt.popupSelector}:hover`)) return
    rt.float.value.visible = false
  }, 120)
}

function handleHoverOver(rt: PopoverRuntime, e: Event) {
  const kbEl = closestMatch(e.target, '.citation-kb')
  const webEl = closestMatch(e.target, '.citation-web')
  if (!kbEl && !webEl) return
  rt.closeTimer = clearOptionalTimer(rt.closeTimer)
  rt.hoverTimer = clearOptionalTimer(rt.hoverTimer)
  rt.hoverTimer = window.setTimeout(() => {
    rt.hoverTimer = null
    if (kbEl) void openKbCitation(rt, kbEl)
    else openWebCitation(rt, webEl!)
  }, kbEl ? 80 : 40)
}

function handleHoverOut(rt: PopoverRuntime, e: Event) {
  if (closestMatch((e as MouseEvent).relatedTarget, `.citation-kb, .citation-web, ${rt.popupSelector}`)) return
  rt.hoverTimer = clearOptionalTimer(rt.hoverTimer)
  scheduleRuntimeClose(rt)
}

function handleWebClick(rt: PopoverRuntime, e: Event, webEl: HTMLElement) {
  e.preventDefault()
  e.stopPropagation()
  if (!tryOpenCitationDrawer(rt.drawer, rt.options, { url: readAttr(webEl, 'data-url') })) {
    openWebCitation(rt, webEl)
  }
}

function handleKbClick(rt: PopoverRuntime, e: Event, kbEl: HTMLElement) {
  e.preventDefault()
  e.stopPropagation()
  const chunkId = resolveElementChunkId(kbEl, rt.options)
  if (!tryOpenCitationDrawer(rt.drawer, rt.options, { chunkId })) void openKbCitation(rt, kbEl)
}

function dispatchCitationClick(rt: PopoverRuntime, e: Event) {
  const webEl = closestMatch(e.target, '.citation-web')
  if (webEl) return handleWebClick(rt, e, webEl)
  const kbEl = closestMatch(e.target, '.citation-kb')
  if (kbEl) return handleKbClick(rt, e, kbEl)
  if (!rt.isChat && closestMatch(e.target, '.citation-wiki')) {
    e.preventDefault()
    e.stopPropagation()
  }
}

function bindRootListeners(root: HTMLElement, isChat: boolean, handlers: RootEventHandlers) {
  root.addEventListener('mouseover', handlers.onMouseOver, true)
  root.addEventListener('mouseout', handlers.onMouseOut, true)
  root.addEventListener('click', handlers.onClick, true)
  if (isChat) {
    window.addEventListener('scroll', handlers.onViewportChange, true)
    window.addEventListener('resize', handlers.onViewportChange, true)
  }
}

function unbindRootListeners(root: HTMLElement | null, handlers: RootEventHandlers) {
  root?.removeEventListener('mouseover', handlers.onMouseOver, true)
  root?.removeEventListener('mouseout', handlers.onMouseOut, true)
  root?.removeEventListener('click', handlers.onClick, true)
  window.removeEventListener('scroll', handlers.onViewportChange, true)
  window.removeEventListener('resize', handlers.onViewportChange, true)
}

function syncRootBinding(rt: PopoverRuntime, handlers: RootEventHandlers) {
  if (rt.disposed || rt.boundRoot === rt.rootRef.value) return
  unbindRootListeners(rt.boundRoot, handlers)
  rt.boundRoot = null
  resetRuntime(rt)
  rt.boundRoot = rt.rootRef.value
  if (rt.boundRoot) bindRootListeners(rt.boundRoot, rt.isChat, handlers)
}

/** 共享引用浮层交互生命周期；访问权限、内联来源判定与错误文案由消费端注入。 */
export function useCitationPopover(rootRef: Ref<HTMLElement | null>, options: CitationPopoverOptions) {
  const rt: PopoverRuntime = {
    float: ref<CitationFloatState>(createEmptyFloatState()),
    rootRef,
    drawer: useChatReferencesDrawer(),
    options,
    isChat: options.mode === 'chat',
    popupSelector: `.${options.mode}-citation-float`,
    hoverTimer: null,
    closeTimer: null,
    activeRequest: null,
    boundRoot: null,
    disposed: false,
  }
  const handlers: RootEventHandlers = {
    onMouseOver: e => handleHoverOver(rt, e),
    onMouseOut: e => handleHoverOut(rt, e),
    onClick: e => dispatchCitationClick(rt, e),
    onViewportChange: () => { if (rt.float.value.visible) scheduleRuntimeClose(rt) },
  }
  const rebind = () => syncRootBinding(rt, handlers)
  const cancelClose = () => { rt.closeTimer = clearOptionalTimer(rt.closeTimer) }
  const scheduleClose = () => scheduleRuntimeClose(rt)

  watch(rootRef, rebind, { flush: 'post' })
  watch(options.getCacheScope, () => resetRuntime(rt), { flush: 'sync' })
  onMounted(rebind)
  onBeforeUnmount(() => {
    rt.disposed = true
    unbindRootListeners(rt.boundRoot, handlers)
    rt.boundRoot = null
    resetRuntime(rt)
  })

  return { float: rt.float, rebind, cancelClose, scheduleClose }
}
