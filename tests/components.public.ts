import {
  EmptyState, MaterialUploader, MediaImage, createFrontendUpdateController, sharedMediaPool,
  type MaterialUploaderExpose, type ReadMediaResource, type RetainMediaUrlOptions,
} from '@daobi/workbench-kit'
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
