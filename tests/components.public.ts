import {
  EmptyState, MaterialUploader, MediaImage, createFrontendUpdateController, sharedMediaPool,
  ResultItem, ResultGroup, SandboxCommandProgress, MessageTimestamp, MESSAGE_TIMESTAMP_LABELS,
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
