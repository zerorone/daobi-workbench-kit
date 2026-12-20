import { EmptyState, MaterialUploader, type MaterialUploaderExpose } from '@daobi/workbench-kit'
import { ensureMermaidInitialized } from '@daobi/workbench-kit/markdown'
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
