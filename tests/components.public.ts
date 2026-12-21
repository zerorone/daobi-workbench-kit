import {
  EmptyState, MaterialUploader, MediaImage, createFrontendUpdateController, sharedMediaPool,
  ResultItem, ResultGroup, SandboxCommandProgress, MessageTimestamp, MESSAGE_TIMESTAMP_LABELS,
  CredentialResource, CREDENTIAL_RESOURCE_LABELS, DeepThink, ChatMemoryStep,
  type CredentialFieldDef, type CredentialResourceApi, type CredentialResourceLabels, type CredentialResourceNotification,
  type DeepThinkSession, type DeepThinkLabels, type ChatMemoryItem, type ChatMemoryStepLabels,
  type SandboxCommandProgressState, type MessageTimestampFormatter, type MessageTimestampLabels,
  type MaterialUploaderExpose, type ReadMediaResource, type RetainMediaUrlOptions,
} from '@daobi/workbench-kit'
import { computed, provide, ref } from 'vue'
import { ensureMermaidInitialized, normalizeCachedMermaidSvgs, type CachedMermaidSvgHtml } from '@daobi/workbench-kit/markdown'
import { PdfViewer } from '@daobi/workbench-kit/pdf'

type EmptyProps = InstanceType<typeof EmptyState>['$props']
const empty: EmptyProps = { title: '暂无内容', compact: true }
const titleRequired: {} extends EmptyProps ? false : true = true
const titleIsText: { title: number } extends EmptyProps ? false : true = true

declare const uploader: InstanceType<typeof MaterialUploader>
const actions: MaterialUploaderExpose = uploader
actions.chooseFolder()
const selected: number = actions.addFiles([])

declare const viewer: InstanceType<typeof PdfViewer>
viewer.captureReading()

const mermaid = await ensureMermaidInitialized()
const svg: string = (await mermaid.render('diagram', 'graph TD; A-->B')).svg
const cached: CachedMermaidSvgHtml = [svg, null]
const diagrams: string[] = normalizeCachedMermaidSvgs(cached)

declare const read: ReadMediaResource
const image: InstanceType<typeof MediaImage>['$props'] = { resourceKey: 'photo', read, requireRasterMime: true }
const lease: RetainMediaUrlOptions = { read, requireRasterMime: image.requireRasterMime, onUpdate() {} }
sharedMediaPool.retainUrl(new AbortController().signal, image.resourceKey, lease).release()

declare const updateOptions: Parameters<typeof createFrontendUpdateController>[0]
createFrontendUpdateController({ ...updateOptions, storageKey: 'custom_refresh' }).refresh()

const result: InstanceType<typeof ResultItem>['$props'] = {
  index: 0, badgeVariant: 'vector', shortcut: 1, onHover: (index: number) => index, onPrimary() {},
}
const group: InstanceType<typeof ResultGroup>['$props'] = { label: 'Results', count: 1, action: 'Clear', onAction() {} }
// @ts-expect-error 分组操作事件不携带参数。
group.onAction?.('Clear')
const progress: SandboxCommandProgressState = { command: 'npm test', started_at: '', output: '', done: false }
const command: InstanceType<typeof SandboxCommandProgress>['$props'] = { progress, runningAriaLabel: 'Executing' }
// @ts-expect-error 进度对象必须包含完成状态。
const incomplete: SandboxCommandProgressState = { command: 'npm test', started_at: '', output: '' }

const formatToday: MessageTimestampFormatter = time => time
const labels: MessageTimestampLabels = {
  formatToday,
  formatYesterday: time => 'Yesterday ' + time,
  formatThisYear: (month, day, time) => [month, day, time].join('/'),
  formatOtherYear: (year, month, day, time) => [year, month, day, time].join('/'),
}
provide(MESSAGE_TIMESTAMP_LABELS, labels)
provide(MESSAGE_TIMESTAMP_LABELS, ref(labels))
provide(MESSAGE_TIMESTAMP_LABELS, computed(() => labels))
provide(MESSAGE_TIMESTAMP_LABELS, () => labels)
const stamp: InstanceType<typeof MessageTimestamp>['$props'] = { value: progress.started_at, labels }

type Key = 'primary' | 'secondary'
const fields: CredentialFieldDef<Key>[] = [{ key: 'primary', label: 'Primary', placeholder: 'Value' }]
const meta = { primary: { configured: true }, secondary: { configured: false } }
const api: CredentialResourceApi<Key> = {
  async save(patch) {
    const value: string | undefined = patch.primary
    return meta
  },
  async remove(field) { const key: Key = field },
}
const credentialLabels: CredentialResourceLabels = {
  configured: 'Ready', unconfigured: 'Empty', configure: 'Set', update: 'Edit', remove: 'Remove',
  confirmRemovePrompt: 'Remove?', confirmRemove: 'Confirm', inputPlaceholder: 'Value', cancel: 'Cancel', save: 'Save',
  savedToast: 'Saved', removedToast: 'Removed', saveFailed: 'Save failed', removeFailed: 'Remove failed',
}
provide(CREDENTIAL_RESOURCE_LABELS, computed(() => credentialLabels))
provide(CREDENTIAL_RESOURCE_LABELS, () => credentialLabels)
CredentialResource({ fields, meta, api, onChanged() {}, notify(payload) {
  const notification: CredentialResourceNotification<Key> = payload
  // @ts-expect-error 字段名应从调用方推断，不能扩大成任意字符串或丢失类型。
  const invalid: 'unknown' = payload.field
} })
type CredentialProps = Parameters<typeof CredentialResource<Key>>[0]
// @ts-expect-error 缺少通知回调时不允许挂载。
const missingNotify: CredentialProps = { fields, meta, api, labels: credentialLabels }
// @ts-expect-error 不允许提交未声明的字段。
api.save({ other: 'value' })
// @ts-expect-error 删除操作也只接受本资源字段。
api.remove('other')

const deepSession: DeepThinkSession = { thinking: false, thinkContent: 'Content' }
const deepLabels: DeepThinkLabels = { thinking: 'Running', completed: 'Done' }
type ThinkProps = InstanceType<typeof DeepThink>['$props']
const thought: ThinkProps = { labels: deepLabels }
// @ts-expect-error 思考文案必须由宿主提供。
const missingThinkLabels: ThinkProps = { deepSession }

const memories: ChatMemoryItem[] = [{ id: 'one', kind: 'fact', content: 'Content' }]
const memoryLabels: ChatMemoryStepLabels = { summary: String, kindLabel: kind => kind, hint: 'Hint', forgetTitle: 'Forget' }
type MemoryProps = InstanceType<typeof ChatMemoryStep>['$props']
const memory: MemoryProps = {
  memories, labels: memoryLabels, variant: 'root', forgettingId: null, onToggle() {}, onForget(id) { const key: string = id },
}
// @ts-expect-error 遗忘事件只传标识符。
memory.onForget?.(memories[0])
// @ts-expect-error 记忆文案必须由宿主提供。
const missingMemoryLabels: MemoryProps = { memories }
