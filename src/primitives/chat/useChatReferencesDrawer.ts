import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'
import type { CitationKnowledgeRef } from './citationMarkdown'

export type ChatReferenceItem = CitationKnowledgeRef & {
  chunk_ids?: string[]
  metadata?: Record<string, string>
}

export type ChatReferenceHighlightTarget = {
  url?: string
  chunkId?: string
  documentTitle?: string
  knowledgeBaseId?: string
  key?: string
}

export type ChatReferencesDrawerOpenOptions = {
  references: ChatReferenceItem[]
  highlight?: ChatReferenceHighlightTarget | null
  messageId?: string
  sourceKey?: string
}

export type ChatReferencesDrawerContext = {
  visible: Ref<boolean>
  references: Ref<ChatReferenceItem[]>
  highlight: Ref<ChatReferenceHighlightTarget | null>
  messageId: Ref<string>
  sourceKey: Ref<string>
  open: (options: ChatReferencesDrawerOpenOptions) => void
  toggle: (options: ChatReferencesDrawerOpenOptions) => boolean
  close: () => void
  setHighlight: (highlight: ChatReferenceHighlightTarget | null) => void
}

const CHAT_REFERENCES_DRAWER_KEY: InjectionKey<ChatReferencesDrawerContext> = Symbol(
  'chatReferencesDrawer',
)

function referenceFallbackKey(item: ChatReferenceItem): string {
  return item.id || item.knowledge_id || item.knowledge_title || item.metadata?.url || ''
}

function fallbackSourceKey(options: ChatReferencesDrawerOpenOptions): string {
  if (options.sourceKey) return options.sourceKey
  if (options.messageId) return `message:${options.messageId}`
  return options.references.map(referenceFallbackKey).filter(Boolean).join('|')
}

export function provideChatReferencesDrawer(): ChatReferencesDrawerContext {
  const visible = ref(false)
  const references = ref<ChatReferenceItem[]>([])
  const highlight = ref<ChatReferenceHighlightTarget | null>(null)
  const messageId = ref('')
  const sourceKey = ref('')

  const open = (options: ChatReferencesDrawerOpenOptions) => {
    references.value = Array.isArray(options.references) ? options.references : []
    highlight.value = options.highlight ?? null
    messageId.value = options.messageId || ''
    sourceKey.value = fallbackSourceKey(options)
    visible.value = true
  }

  const close = () => {
    visible.value = false
    highlight.value = null
    sourceKey.value = ''
  }

  const toggle = (options: ChatReferencesDrawerOpenOptions) => {
    const nextSourceKey = fallbackSourceKey(options)
    if (visible.value && sourceKey.value && sourceKey.value === nextSourceKey) {
      close()
      return false
    }
    open(options)
    return true
  }

  const setHighlight = (next: ChatReferenceHighlightTarget | null) => {
    highlight.value = next
    if (next && references.value.length) {
      visible.value = true
    }
  }

  const ctx: ChatReferencesDrawerContext = {
    visible,
    references,
    highlight,
    messageId,
    sourceKey,
    open,
    toggle,
    close,
    setHighlight,
  }

  provide(CHAT_REFERENCES_DRAWER_KEY, ctx)
  return ctx
}

export function useChatReferencesDrawer(): ChatReferencesDrawerContext | null {
  return inject(CHAT_REFERENCES_DRAWER_KEY, null)
}
