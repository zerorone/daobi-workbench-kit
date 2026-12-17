import assert from 'node:assert/strict'
import test from 'node:test'
import * as md from '../src/markdown.ts'
import { decodePreviewText } from '../src/primitives/media/textPreview.ts'
import { pdfScrollWindow, createPdfRenderQueue } from '../src/primitives/pdf/pdfWindowScheduler.ts'
import { createAuthRefreshQueue } from '../src/primitives/auth/createAuthRefreshQueue.ts'

const same = (value) => value
const preview = md.createPreviewMarkdownEngine({
  escapeHTML: (s) => '转义' + s,
  safeMarkdownToHTML: same,
  sanitizeDocumentPreviewHTML: same,
})
const chat = md.createChatMarkdownEngine({
  preserveCitationTags: (text) => ({ text, tags: [] }),
  restoreCitationTags: same,
  stripIncompleteCitationTag: same,
  joinCitationTagsToPreviousLine: same,
  collapseStandaloneCitationParagraphs: same,
  normalizeSandboxArtifactRefs: (text) => text.replace('sandbox:/x', 'local://file()'),
  extractCitationHtmlPlaceholders: (content) => ({ content, htmlSnippets: [] }),
  restoreCitationHtmlPlaceholders: same,
})
const options = {
  renderer: md.createChatMarkdownRenderer(),
  escapeMarkdown: (s) => s.replaceAll('()', ''),
  sanitizeHtml: same,
}
test('预览空白和片段不能用作图片目标', () => {
  for (const v of [undefined, 7, '', ' ', '#pic', '  #pic']) assert.equal(md.isSafePreviewImageHref(v), false)
  assert.doesNotMatch(preview('![](#pic)'), /<img/)
  assert.match(preview('![图](local://x.png)'), /alt="转义图"/)
})
test('预览只对超过自动识别上限的源码直接转义', () => {
  const source = 'var x = 1;' + 'a;'.repeat(16379)
  assert.doesNotMatch(preview('~~~\n' + source + '\n~~~'), /转义/)
  assert.match(preview('~~~\n' + source + 'a\n~~~'), /转义/)
  assert.match(preview('~~~js\n' + source + 'a\n~~~'), /hljs-keyword/)
})
for (const [name, render] of [
  ['预览', preview],
  ['聊天', (s) => chat(s, options)],
])
  test(name + '正文两侧无空格的数学和错误公式', () => {
    assert.match(render('甲$x$乙'), /class="katex"/)
    assert.match(render('$a^$'), /katex-error/)
  })
test('全角开闭括号独立归一，半截图保留前文', () => {
  for (const v of ['![]（local://a)', '![](local://a）'])
    assert.equal(md.normalizeFullwidthMarkdownImageParentheses(v), '![](local://a)')
  assert.equal(md.replaceIncompleteImageWithPlaceholder('已完![标签]'), '已完![标签]')
  assert.match(md.replaceIncompleteImageWithPlaceholder('前文![注](x'), /^前文<span/)
  assert.match(md.normalizeLegacyImageContextMarkup('前文<image url="a">', true), /^前文<span/)
  assert.equal(md.normalizeLegacyImageContextMarkup('前文<image url="a">'), '前文<image url="a">')
})
test('围栏重复行与图片说明保留，空原图取识别文字', () => {
  assert.equal(
    md.normalizeLegacyImageContextMarkup('<image><image_caption>甲 <b>乙</b> 丙</image_caption></image>'),
    '甲 乙 丙',
  )
  assert.equal(
    md.normalizeLegacyImageContextMarkup(
      '<image><image_original> </image_original><image_ocr>甲</image_ocr></image>',
    ),
    '甲',
  )
  assert.equal(
    md.cleanMarkdownProse('~~~\n甲()\n甲()\n~~~\n乙()', options.escapeMarkdown),
    '~~~\n甲()\n甲()\n~~~\n乙',
  )
})
test('只替换最后一个非空可见文本，列表粗体不加标题样式', () => {
  assert.equal(
    md.applyStreamingTailFade('<p>甲</p><p> </p>'),
    '<p><span class="stream-fade-tail">甲</span></p><p> </p>',
  )
  const item = '<li><p><strong>题</strong></p></li>'
  assert.equal(md.markStandaloneStrongParagraphs(item), item)
  assert.equal(
    md.markStandaloneStrongParagraphs('<p><strong>题</strong></p>'),
    '<p class="md-strong-title"><strong>题</strong></p>',
  )
  assert.match(md.wrapChatMarkdownTables('<table><tr></tr></table>'), /chat-markdown-table/)
  assert.equal(md.repairFlankingEmphasis('**甲)**乙'), '<strong>甲)</strong>乙')
})
test('宿主可清空正文和生成新的沙箱目标，行内代码前面的残缺引用保留', () => {
  assert.equal(chat('内容', { ...options, prepareMarkdown: () => '' }), '')
  assert.match(chat('[附件](sandbox:/x)', options), /href="local:\/\/file\(\)"/)
  assert.match(chat('![未完 \n\n`run()`', options), /run\(\)/)
})
test('非标语言回退并向宿主给出识别到的语言', () => {
  const code = md.createMermaidCodeRendererFactory({
    buildCodeBlockHtml: (lang, html, detected) => [lang, detected],
    buildMermaidBlockHtml: same,
  })('id')
  assert.deepEqual(code({ text: ' ' }), ['plaintext', 'plaintext'])
  assert.deepEqual(code({ lang: 'unknown', text: '<x>' }), ['unknown', 'unknown'])
  assert.deepEqual(code({ lang: 'js', text: 'let i = 0' }), ['js', 'js'])
})
test('单边字节不构成 UTF-16 标记', () => {
  assert.equal(decodePreviewText(Uint8Array.of(0x81, 0xfe).buffer), '侢')
  assert.throws(() => decodePreviewText(Uint8Array.of(0x41, 0xff).buffer), TypeError)
})
test('预取包含所有邻页并按页码排序，负优先级在普通任务之前执行', async () => {
  assert.deepEqual(pdfScrollWindow([5, 6], 10), [4, 5, 6, 7])
  const enqueue = createPdfRenderQueue(),
    observed = []
  await Promise.all([0, 1, -1, -1].map((priority, i) => enqueue(async () => observed.push(i), priority)))
  assert.deepEqual(observed, [2, 3, 0, 1])
})
test('刷新错误文案允许宿主明确留空', async () => {
  const a = createAuthRefreshQueue({
    readTokens: () => ({ token: 'a', refreshToken: 'b' }),
    refresh: async () => ({ success: false }),
  })
  await assert.rejects(a.refreshAccessTokenShared({ messages: { tokenRefreshFailed: '' } }), { message: '' })
})
