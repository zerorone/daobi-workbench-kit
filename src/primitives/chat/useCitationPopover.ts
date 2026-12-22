import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { resolveCitationChunkId } from './citationMarkdown'
import {
  getCitationChunkCache,
  setCitationChunkCache,
  type CitationChunkCacheValue,
} from './citationChunkCache'
import { useChatReferencesDrawer, type ChatReferenceItem } from './useChatReferencesDrawer'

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

async function fetchChunkResult(
  chunkId: string,
  options: CitationPopoverOptions,
): Promise<CitationChunkCacheValue> {
  try {
    const res = await options.fetchChunk(chunkId)
    const content = String(res?.data?.content || '').trim()
    return {
      content,
      ...(!content && options.notFoundError ? { error: options.notFoundError() } : {}),
    }
  } catch {
    return { content: '', error: options.loadError() }
  }
}

/** 共享引用浮层交互生命周期；访问权限、内联来源判定与错误文案由消费端注入。 */
export function useCitationPopover(rootRef: Ref<HTMLElement | null>, options: CitationPopoverOptions) {
  const referencesDrawer = useChatReferencesDrawer()
  const isChat = options.mode === 'chat'
  const popupSelector = `.${options.mode}-citation-float`
  const float = ref<CitationFloatState>({
    visible: false,
    type: 'kb',
    top: 0,
    left: 0,
    title: '',
    content: '',
    url: '',
    loading: false,
    error: '',
  })

  let hoverTimer: number | null = null
  let closeTimer: number | null = null
  let requestVersion = 0
  let boundRoot: HTMLElement | null = null
  let disposed = false

  const cancelHover = () => {
    if (hoverTimer !== null) window.clearTimeout(hoverTimer)
    hoverTimer = null
  }

  const cancelClose = () => {
    if (closeTimer !== null) {
      window.clearTimeout(closeTimer)
      closeTimer = null
    }
  }

  const reset = () => {
    requestVersion++
    cancelHover()
    cancelClose()
    float.value.visible = false
    float.value.loading = false
    float.value.content = ''
    float.value.error = ''
  }

  const applyKbContent = (content: string, error = '') => {
    float.value.content = content
    float.value.error = error
    float.value.loading = false
  }

  const resolveChunkId = (el: HTMLElement) => {
    const raw = el.getAttribute('data-chunk-id') || ''
    return resolveCitationChunkId(raw, {
      doc: el.getAttribute('data-doc') || '',
      kbId: el.getAttribute('data-kb-id') || '',
    }, options.getKnowledgeReferences?.()) || raw
  }

  const positionFor = (el: HTMLElement, offsetY = 0) => {
    const rect = el.getBoundingClientRect()
    float.value.top = rect.bottom + window.scrollY + 6 + offsetY
    float.value.left = Math.min(rect.left + window.scrollX, window.innerWidth - 320)
  }

  const openWeb = (el: HTMLElement) => {
    requestVersion++
    float.value.type = 'web'
    float.value.url = el.getAttribute('data-url') || ''
    float.value.title = el.querySelector('.tip-title')?.textContent || ''
    applyKbContent('')
    float.value.visible = true
    positionFor(el)
  }

  const findInlineReference = (chunkId: string): ChatReferenceItem | undefined => {
    const matcher = options.isInlineReference
    if (!matcher) return undefined
    return options.getKnowledgeReferences?.()?.find(item => item.id === chunkId && matcher(item))
  }

  const openKb = async (el: HTMLElement) => {
    // 嵌入态悬停沿用原始 chunkId 读取，点击打开抽屉高亮时仍走别名解析。
    const chunkId = isChat ? resolveChunkId(el) : el.getAttribute('data-chunk-id') || ''
    if (!chunkId) return
    const version = ++requestVersion
    float.value.type = 'kb'
    float.value.title = el.getAttribute('data-doc') || ''
    float.value.url = ''
    float.value.visible = true
    positionFor(el, 4)

    // 规则/话术等内联引用已随回答下发，chunk 接口拒绝组件托管知识库，直接展示内联内容。
    const inlineRef = findInlineReference(chunkId)
    if (inlineRef) {
      const content = String(inlineRef.content || '').trim()
      applyKbContent(content, !content && options.notFoundError ? options.notFoundError() : '')
      return
    }

    const scope = options.getCacheScope()
    const cached = getCitationChunkCache(scope, chunkId)
    if (cached) {
      applyKbContent(cached.content, cached.error || '')
      return
    }

    float.value.loading = true
    float.value.error = ''
    float.value.content = ''
    const result = await fetchChunkResult(chunkId, options)
    // 悬停切换、根节点替换或访问范围变化后丢弃迟到响应。
    if (disposed || version !== requestVersion || scope !== options.getCacheScope()) return
    setCitationChunkCache(scope, chunkId, result)
    applyKbContent(result.content, result.error || '')
  }

  const scheduleClose = () => {
    cancelClose()
    closeTimer = window.setTimeout(() => {
      closeTimer = null
      if (isChat && document.querySelector(`.citation-kb:hover, .citation-web:hover, ${popupSelector}:hover`)) return
      float.value.visible = false
    }, 120)
  }

  const onMouseOver = (e: Event) => {
    const target = e.target as HTMLElement
    const kbEl = target.closest?.('.citation-kb') as HTMLElement | null
    const webEl = target.closest?.('.citation-web') as HTMLElement | null
    if (!kbEl && !webEl) return
    cancelClose()
    cancelHover()
    hoverTimer = window.setTimeout(() => {
      hoverTimer = null
      if (kbEl) void openKb(kbEl)
      else if (webEl) openWeb(webEl)
    }, kbEl ? 80 : 40)
  }

  const onMouseOut = (e: Event) => {
    const rt = (e as MouseEvent).relatedTarget as HTMLElement | null
    if (rt?.closest?.(`.citation-kb, .citation-web, ${popupSelector}`)) return
    cancelHover()
    scheduleClose()
  }

  const openDrawerForCitation = (payload: { url?: string; chunkId?: string }) => {
    const refs = options.getKnowledgeReferences?.() || []
    if (!referencesDrawer || !refs.length) return false
    referencesDrawer.open({ references: refs, highlight: payload })
    return true
  }

  const onClick = (e: Event) => {
    const target = e.target as HTMLElement
    const webEl = target.closest?.('.citation-web') as HTMLElement | null
    if (webEl) {
      e.preventDefault()
      e.stopPropagation()
      const url = webEl.getAttribute('data-url') || ''
      if (!openDrawerForCitation({ url })) openWeb(webEl)
      return
    }

    const kbEl = target.closest?.('.citation-kb') as HTMLElement | null
    if (kbEl) {
      e.preventDefault()
      e.stopPropagation()
      const chunkId = resolveChunkId(kbEl)
      if (!openDrawerForCitation({ chunkId })) void openKb(kbEl)
      return
    }

    if (!isChat && target.closest?.('.citation-wiki')) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const onViewportChange = () => {
    if (float.value.visible) scheduleClose()
  }

  const unbind = () => {
    boundRoot?.removeEventListener('mouseover', onMouseOver, true)
    boundRoot?.removeEventListener('mouseout', onMouseOut, true)
    boundRoot?.removeEventListener('click', onClick, true)
    window.removeEventListener('scroll', onViewportChange, true)
    window.removeEventListener('resize', onViewportChange, true)
    boundRoot = null
  }

  const rebind = () => {
    if (disposed || boundRoot === rootRef.value) return
    unbind()
    reset()
    boundRoot = rootRef.value
    if (!boundRoot) return
    boundRoot.addEventListener('mouseover', onMouseOver, true)
    boundRoot.addEventListener('mouseout', onMouseOut, true)
    boundRoot.addEventListener('click', onClick, true)
    if (isChat) {
      window.addEventListener('scroll', onViewportChange, true)
      window.addEventListener('resize', onViewportChange, true)
    }
  }

  watch(rootRef, rebind, { flush: 'post' })
  watch(options.getCacheScope, reset, { flush: 'sync' })
  onMounted(rebind)
  onBeforeUnmount(() => {
    disposed = true
    unbind()
    reset()
  })

  return { float, rebind, cancelClose, scheduleClose }
}
