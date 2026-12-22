import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { sourceDeclarationPaths, verifyPackContents } from '../scripts/verify-pack-contents.mjs'

const { exports: publicExports, sideEffects } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const exportedFiles = Object.values(publicExports)
  .flatMap(target => typeof target === 'string' ? [target] : Object.values(target))
const pkg = {
  name: '@daobi/workbench-kit',
  version: '0.2.1',
  exports: publicExports,
}
const identity = {
  ...pkg,
  sourceCommit: '0123456789abcdef0123456789abcdef01234567',
}

function tarFixture(t, files = {}, duplicate) {
  const root = mkdtempSync(join(tmpdir(), 'workbench-pack-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const entries = {
    'package.json': JSON.stringify(pkg),
    ...Object.fromEntries(exportedFiles.map(path => [path.slice(2), /\.(css|less)$/.test(path) ? ':root {}' : 'export {}'])),
    ...Object.fromEntries(sourceDeclarationPaths().map(path => [path, 'export {}'])),
    'dist/provenance.json': JSON.stringify({ sourceCommit: identity.sourceCommit }),
    ...files,
  }
  const paths = []
  for (const [path, body] of Object.entries(entries)) {
    if (body === null) continue
    const member = `package/${path}`
    paths.push(member)
    const file = join(root, member)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, body)
  }
  const tgz = join(root, 'daobi-workbench-kit-0.2.1.tgz')
  if (duplicate) paths.push(`package/${duplicate}`)
  execFileSync('tar', ['-czf', tgz, '-C', root, ...paths])
  return tgz
}

test('打包验收接受具有完整导出和正确源码提交的测试归档', (t) => {
  assert.doesNotThrow(() => verifyPackContents(tarFixture(t), identity))
})

test('凭证、卡片和聊天组件的公开声明不要求消费方开启 TypeScript 扩展名导入', () => {
  for (const file of [
    'chat/MessageTimestamp', 'credentials/CredentialResource', 'chat/DeepThink', 'chat/ChatMemoryStep',
    'cards/ResourceSortControl', 'cards/GroupDragHandle', 'chat/CommandOutputView', 'chat/ResultTable',
  ]) {
    const declaration = new URL('../dist/primitives/' + file + '.d.vue.ts', import.meta.url)
    assert.doesNotMatch(readFileSync(declaration, 'utf8'), /['"]\.{1,2}\/[^'"]+\.ts['"]/, file)
  }
})

test('打包验收拒绝混入没有源码的历史声明', t => {
  const extra = 'dist/components/Removed.d.ts'
  assert.throws(() => verifyPackContents(tarFixture(t, { [extra]: 'export {}' }), identity), {
    message: '归档包含非预期声明 package/' + extra,
  })
})

const sharedStyles = [
  'dropdown-menu', 'markdown', 'chat-markdown', 'chat-hljs', 'chat-hljs-dark', 'artifact-file-icon',
  'chat-message-shared', 'chat-resource-chips', 'chat-citations', 'chat-timeline-loading', 'suggested-questions',
  'resource-card', 'provider-card', 'settings-section', 'channel-panel-list', 'tool-results',
  'artifact-filter-tabs',
].map(name => name + '.less').concat(['group-tone.css', 'group-order.css'])

test('共享 Less 与 CSS 子路径逐个导出原样复制的样式表', () => {
  assert.deepEqual(sideEffects, ['**/*.css', '**/*.less'])
  for (const name of sharedStyles) {
    const path = 'styles/' + name
    assert.equal(publicExports['./' + path], './dist/' + path)
    const exported = new URL(import.meta.resolve(pkg.name + '/' + path))
    assert.equal(readFileSync(exported, 'utf8'), readFileSync(new URL('../src/' + path, import.meta.url), 'utf8'), name)
  }
})

test('打包验收拒绝缺少包内来源、EmptyState 声明或兼容样式的测试归档', (t) => {
  assert.throws(
    () => verifyPackContents(tarFixture(t, { 'dist/provenance.json': null }), identity),
    /缺少.*dist\/provenance\.json/,
  )
  assert.throws(
    () => verifyPackContents(tarFixture(t, { 'dist/components/EmptyState.d.vue.ts': null }), identity),
    /缺少.*EmptyState\.d\.vue\.ts/,
  )
  assert.throws(
    () => verifyPackContents(tarFixture(t, { 'dist/theme/legacy.css': null }), identity),
    /缺少.*theme\/legacy\.css/,
  )
})

for (const declaration of [
  'DocumentCardImage.d.vue.ts',
  'documentCardImages.d.ts',
  'observeDocumentCardImage.d.ts',
  'mediaPool.d.ts',
  'protectedResource.d.ts',
  'protectedRichMedia.d.ts',
  'useProtectedImageRecovery.d.ts',
  'observeElementVisibility.d.ts',
  'MediaImage.d.vue.ts',
  'copyImageToClipboard.d.ts',
  'useImageCopyAction.d.ts',
]) {
  test(`打包验收拒绝缺少 ${declaration} 的归档`, (t) => {
    const path = `dist/primitives/media/${declaration}`
    assert.throws(
      () => verifyPackContents(tarFixture(t, { [path]: null }), identity),
      { message: `归档缺少 package/${path}` },
    )
  })
}

for (const declaration of [
  'shell/PanelResizeHandle.d.vue.ts',
  'shell/SettingsModalShell.d.vue.ts',
  'shell/SettingDrawer.d.vue.ts',
  'shell/SpotlightGuide.d.vue.ts',
  'shell/spotlightGuide.d.ts',
  'shell/useModalShell.d.ts',
  'shell/useMarqueeSelect.d.ts',
  'preferences/preferenceStorage.d.ts',
  'preferences/useTheme.d.ts',
  'preferences/useFont.d.ts',
  'command/ResultItem.d.vue.ts',
  'command/ResultGroup.d.vue.ts',
  'credentials/CredentialResource.d.vue.ts',
  'credentials/credentialResourceLabels.d.ts',
  'chat/DeepThink.d.vue.ts',
  'chat/ChatMemoryStep.d.vue.ts',
  'chat/sessionGrouping.d.ts',
  'chat/sessionSidebarBuckets.d.ts',
  'chat/sessionSidebarSourceFilter.d.ts',
  'chat/chatQuestionMinimap.d.ts',
  'chat/useChatQuestionMinimap.d.ts',
  'chat/SessionSourceFilter.d.vue.ts',
  'chat/ChatQuestionMinimap.d.vue.ts',
  'chat/htmlEscape.d.ts',
  'chat/citationMarkdown.d.ts',
  'chat/sessionMarkdown.d.ts',
  'chat/useChatSandboxPanel.d.ts',
  'chat/rewindView.d.ts',
  'chat/finalAnswer.d.ts',
  'chat/legacy-tool-names.d.ts',
  'chat/sessionActivityState.d.ts',
  'markdown/markdownEditing.d.ts',
  'markdown/markdownTableNormalize.d.ts',
  'markdown/mermaidStreaming.d.ts',
  'media/htmlPreview.d.ts',
  'utils/apiPlaygroundSSE.d.ts',
  'utils/resourceSorting.d.ts',
  'utils/wikiLineDiff.d.ts',
  'utils/traceAxis.d.ts',
  'utils/artifactLibrary.d.ts',
  'utils/frontendUpdate.d.ts',
  'chat/steerStreamFork.d.ts',
  'chat/tool-capabilities.d.ts',
  'chat/knowledgeTrace.d.ts',
  'chat/rag-pipeline-history.d.ts',
  'chat/rag-pipeline-state.d.ts',
  'chat/messageTimestamp.d.ts',
  'chat/MessageTimestamp.d.vue.ts',
  'chat/messageTimestampLabels.d.ts',
  'chat/SandboxCommandProgress.d.vue.ts',
  'chat/reasoningEffort.d.ts',
  'chat/ptyEchoPredictor.d.ts',
  'media/filePreview.d.ts',
  'motion/stableHtml.d.ts',
  'motion/useTypewriter.d.ts',
  'motion/useTextChangeMotion.d.ts',
  'motion/useFaveBurst.d.ts',
  'cards/FacetFilterBar.d.vue.ts',
  'cards/FaveToggle.d.vue.ts',
  'cards/FileViewToggle.d.vue.ts',
  'cards/MasonryCardWall.d.vue.ts',
  'cards/ResourceSortControl.d.vue.ts',
  'cards/resourceSortLabels.d.ts',
  'cards/GroupDragHandle.d.vue.ts',
  'cards/useGroupDrag.d.ts',
  'cards/groupOrder.d.ts',
  'utils/records.d.ts',
  'chat/shellExecResult.d.ts',
  'chat/skillToolDisplay.d.ts',
  'chat/mcpDiscovery.d.ts',
  'chat/retrievalQuery.d.ts',
  'chat/attachmentParsingCounts.d.ts',
  'chat/citationChunkCache.d.ts',
  'chat/useChatReferencesDrawer.d.ts',
  'chat/useCitationPopover.d.ts',
  'chat/CommandOutputView.d.vue.ts',
  'chat/ResultTable.d.vue.ts',
]) {
  const path = `dist/primitives/${declaration}`
  test(`打包验收拒绝缺少 ${declaration} 的归档`, (t) => {
    assert.throws(
      () => verifyPackContents(tarFixture(t, { [path]: null }), identity),
      { message: `归档缺少 package/${path}` },
    )
  })
}

for (const path of [
  ...sharedStyles.map(name => 'dist/styles/' + name),
  'dist/components/AgentAvatar.d.vue.ts',
  'dist/markdown.js', 'dist/markdown.d.ts', 'dist/pdf.js', 'dist/pdf.d.ts',
]) {
  test(`打包验收拒绝缺少 ${path} 的归档`, (t) => {
    assert.throws(() => verifyPackContents(tarFixture(t, { [path]: null }), identity), {
      message: `归档缺少 package/${path}`,
    })
  })
}

test('打包验收拒绝包内导出路径漂移', (t) => {
  const exports = { ...publicExports, './theme/legacy.css': './dist/theme/unused.css' }
  assert.throws(
    () => verifyPackContents(tarFixture(t, { 'package.json': JSON.stringify({ ...pkg, exports }) }), identity),
    /package\.json.*exports/,
  )
})

test('打包验收拒绝归档内身份与目标提交不一致', (t) => {
  assert.throws(
    () => verifyPackContents(tarFixture(t, {
      'dist/provenance.json': JSON.stringify({ sourceCommit: 'b'.repeat(40) }),
    }), identity),
    /sourceCommit/,
  )
  assert.throws(
    () => verifyPackContents(tarFixture(t, {
      'package.json': JSON.stringify({ ...pkg, version: '0.2.0' }),
    }), identity),
    /package\.json.*name.*version/,
  )
  assert.throws(
    () => verifyPackContents(tarFixture(t), { ...identity, version: '0.2.2' }),
    /文件名.*0\.2\.2/,
  )
})

test('打包验收拒绝重复的身份文件并定位空的身份字段', (t) => {
  assert.throws(
    () => verifyPackContents(tarFixture(t, {}, 'package.json'), identity),
    /重复成员.*package\.json/,
  )
  assert.throws(
    () => verifyPackContents(tarFixture(t, { 'package.json': 'null' }), identity),
    /package\.json.*name.*version/,
  )
  assert.throws(
    () => verifyPackContents(tarFixture(t, { 'dist/provenance.json': 'null' }), identity),
    /包内 provenance\.json 的 sourceCommit 必须等于完整的预期提交/,
  )
})
