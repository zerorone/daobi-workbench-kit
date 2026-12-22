export const WORKBENCH_KIT_NAME = '@daobi/workbench-kit'
export { decodePreviewText, prettyPrintJson } from './primitives/media/textPreview'
export {
  FILE_PREVIEW_SNIFF_BYTES,
  getHighlightLang,
  getPreviewMimeType,
  isKnownPreviewableExt,
  isKnownPreviewableFile,
  isValidUTF8,
  resolveFilePreviewExt,
  resolvePreviewKind,
  shouldPrettyPrintJson,
  sniffPreview,
  type FilePreviewKind,
  type FilePreviewSniff,
} from './primitives/media/filePreview'

export type WorkbenchSkin = 'edu' | 'sales'
export type WorkbenchThemeMode = 'light' | 'dark'

export * from './primitives/preferences/preferenceStorage'
export * from './primitives/preferences/useTheme'
export * from './primitives/preferences/useFont'

export { default as ResultItem } from './primitives/command/ResultItem.vue'
export { default as ResultGroup } from './primitives/command/ResultGroup.vue'

export * from './primitives/credentials/credentialResourceLabels'
export { default as CredentialResource } from './primitives/credentials/CredentialResource.vue'

export { default as DeepThink, type DeepThinkLabels, type DeepThinkSession } from './primitives/chat/DeepThink.vue'
export { default as ChatMemoryStep, type ChatMemoryItem, type ChatMemoryStepLabels } from './primitives/chat/ChatMemoryStep.vue'
export {
  default as CommandOutputView,
  type CommandOutputViewLabels,
} from './primitives/chat/CommandOutputView.vue'
export {
  default as ResultTable,
  type ResultTableLabels,
} from './primitives/chat/ResultTable.vue'
export * from './primitives/chat/shellExecResult'
export * from './primitives/chat/skillToolDisplay'
export * from './primitives/chat/mcpDiscovery'
export * from './primitives/chat/retrievalQuery'
export * from './primitives/chat/attachmentParsingCounts'
export * from './primitives/chat/citationChunkCache'
export * from './primitives/chat/useChatReferencesDrawer'
export * from './primitives/chat/useCitationPopover'
export * from './primitives/chat/sessionGrouping'
export * from './primitives/chat/sessionSidebarBuckets'
export * from './primitives/chat/sessionSidebarSourceFilter'
export { default as SessionSourceFilter } from './primitives/chat/SessionSourceFilter.vue'
export * from './primitives/chat/chatQuestionMinimap'
export * from './primitives/chat/useChatQuestionMinimap'
export { default as ChatQuestionMinimap, type ChatQuestionMinimapLabels } from './primitives/chat/ChatQuestionMinimap.vue'
export * from './primitives/chat/htmlEscape'
export * from './primitives/chat/citationMarkdown'
export * from './primitives/chat/sessionMarkdown'
export * from './primitives/chat/useChatSandboxPanel'
export * from './primitives/chat/rewindView'
export * from './primitives/chat/finalAnswer'
export * from './primitives/chat/legacy-tool-names'
export * from './primitives/chat/sessionActivityState'
export * from './primitives/chat/steerStreamFork'
export * from './primitives/chat/tool-capabilities'
export * from './primitives/chat/knowledgeTrace'
export * from './primitives/chat/rag-pipeline-history'
export * from './primitives/chat/rag-pipeline-state'
export * from './primitives/chat/messageTimestamp'
export * from './primitives/chat/messageTimestampLabels'
export { default as MessageTimestamp } from './primitives/chat/MessageTimestamp.vue'
export {
  default as SandboxCommandProgress,
  type SandboxCommandProgressState,
} from './primitives/chat/SandboxCommandProgress.vue'
export * from './primitives/chat/reasoningEffort'
export * from './primitives/chat/ptyEchoPredictor'

export * from './primitives/markdown/markdownEditing'
export * from './primitives/markdown/markdownTableNormalize'
export * from './primitives/media/htmlPreview'

export * from './primitives/utils/records'
export * from './primitives/utils/apiPlaygroundSSE'
export * from './primitives/utils/resourceSorting'
export * from './primitives/utils/wikiLineDiff'
export * from './primitives/utils/traceAxis'
export * from './primitives/utils/artifactLibrary'
export * from './primitives/utils/frontendUpdate'

export { default as AgentAvatar } from './components/AgentAvatar.vue'
export { default as EmptyState } from './components/EmptyState.vue'
export { default as UploadTaskPanelView, type UploadTaskPanelLabels } from './primitives/upload/UploadTaskPanelView.vue'
export * from './primitives/upload/uploadProgress'
export { createUploadTransfers } from './primitives/upload/uploadTransfers'

export {
  createAuthRefreshQueue, isStreamAuthError, StreamAuthError,
  type AuthRefreshQueueOptions, type RefreshAccessTokenOptions, type TokenRefreshResult,
} from './primitives/auth/createAuthRefreshQueue'

export { default as FacetFilterBar } from './primitives/cards/FacetFilterBar.vue'
export { default as FaveToggle } from './primitives/cards/FaveToggle.vue'
export { default as FileCollectionShell } from './primitives/cards/FileCollectionShell.vue'
export { default as FileViewToggle, type FileViewMode } from './primitives/cards/FileViewToggle.vue'
export { default as MasonryCardWall } from './primitives/cards/MasonryCardWall.vue'
export * from './primitives/cards/resourceSortLabels'
export { default as ResourceSortControl } from './primitives/cards/ResourceSortControl.vue'
export * from './primitives/cards/groupOrder'
export { useGroupDrag } from './primitives/cards/useGroupDrag'
export { default as GroupDragHandle } from './primitives/cards/GroupDragHandle.vue'
export { useFaveBurst, type FaveBurstRun } from './primitives/motion/useFaveBurst'

export {
  acceptsMaterialFile,
  materialFileKey,
  materialFileSizeError,
  selectMaterialFiles,
  type MaterialFileLimits,
} from './primitives/upload/materialFiles'

export {
  collectDroppedFiles,
  setRelativePath,
  traverseEntry,
} from './primitives/upload/collectDroppedFiles'

export {
  useMaterialUploadQueue,
  type MaterialTransport,
  type MaterialUploadItem,
  type MaterialUploadRow,
  type MaterialUploadStatus,
} from './primitives/upload/useMaterialUploadQueue'

export { default as MaterialUploadList } from './primitives/upload/MaterialUploadList.vue'
export { default as MaterialUploader, type MaterialUploaderExpose } from './primitives/upload/MaterialUploader.vue'
export { default as ProgressRing } from './primitives/upload/ProgressRing.vue'

export { default as DocumentCardImage } from './primitives/media/DocumentCardImage.vue'
export {
  createProtectedMediaPool,
  documentCardPool,
  sharedMediaPool,
  type ActiveMediaUrl,
  type LoadedMediaResource,
  type LoadMediaBlobOptions,
  type MediaFailurePolicy,
  type MediaPriority,
  type MediaUrlLease,
  type MediaVariant,
  type ProtectedMediaPool,
  type ProtectedMediaPoolConfig,
  type ReadMediaResource,
  type RetainMediaUrlOptions,
} from './primitives/media/mediaPool'
export {
  applyProtectedFile, isRasterProtectedFile, RESOURCE_PREVIEW_EVENT, responseFileName,
  type LoadedProtectedFile, type ResourcePreviewDetail,
} from './primitives/media/protectedResource'
export {
  acquireProtectedViewerUrl, clearProtectedMediaFailures, hydrateProtectedMedia, releaseProtectedMediaRoot, rewriteProtectedMediaHtml,
  type HydrateProtectedMediaOptions, type ProtectedMediaRequest, type ProtectedViewerUrl,
  type ProtectedViewerUrlOptions, type RewriteProtectedMediaOptions,
} from './primitives/media/protectedRichMedia'
export { useProtectedImageRecovery, type ProtectedImageRecoveryOptions } from './primitives/media/useProtectedImageRecovery'
export { default as MediaImage } from './primitives/media/MediaImage.vue'
export { observeElementVisibility } from './primitives/media/observeElementVisibility'
export {
  convertImageBlobToPng, copyImageBlobToClipboard, normalizeImageBlobToPng,
  type ClipboardCopyEnv, type ImageBlobSource,
} from './primitives/media/copyImageToClipboard'
export {
  useImageCopyAction, type ImageCopyLabels, type ImageCopyOptions, type ImageCopyState,
} from './primitives/media/useImageCopyAction'

export { default as PanelResizeHandle } from './primitives/shell/PanelResizeHandle.vue'
export {
  default as SettingDrawer,
  SETTING_DRAWER_HEADER_ACTIONS_ID,
  SETTING_DRAWER_DEFAULT_LABELS,
  type SettingDrawerLabels,
} from './primitives/shell/SettingDrawer.vue'
export { default as SpotlightGuide } from './primitives/shell/SpotlightGuide.vue'
export type { GuidePlacement, SpotlightGuideStep, SpotlightGuideLabels } from './primitives/shell/spotlightGuide'
export { useArtifactDrawerController, type ArtifactDrawerOptions } from './primitives/shell/useArtifactDrawerController'
export {
  default as SettingsModalShell,
  type SettingsModalNavItem,
  type SettingsModalNavGroup,
  type SettingsModalShellLabels,
} from './primitives/shell/SettingsModalShell.vue'
export {
  useModalShell,
  type ModalShellLabels,
  type ModalShellOptions,
  type ModalShellController,
} from './primitives/shell/useModalShell'
export { useTextChangeMotion } from './primitives/motion/useTextChangeMotion'
export { vStableHtml } from './primitives/motion/stableHtml'
export {
  nextTypewriterReveal,
  useTypewriter,
  type TypewriterOptions,
} from './primitives/motion/useTypewriter'
export {
  useMarqueeSelect,
  type UseMarqueeSelectOptions,
} from './primitives/shell/useMarqueeSelect'
export {
  default as CollapsibleText,
  type CollapsibleTextLabels,
} from './primitives/shell/CollapsibleText.vue'
