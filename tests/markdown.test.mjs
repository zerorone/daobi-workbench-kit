import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createChatMarkdownEngine, createChatMarkdownRenderer, createPreviewMarkdownEngine,
  applyStreamingTailFade, closeDanglingStreamingEmphasis, normalizeLegacyImageContextMarkup,
  replaceIncompleteImageWithPlaceholder, createMermaidCodeRendererFactory, appendMermaidSvgCache, renderMermaidInContainer,
  isSafePreviewImageHref, markdownDomPurifyConfig, MERMAID_CONFIG,
  cleanMarkdownProse, normalizeFullwidthMarkdownImageParentheses, preprocessMathDelimiters,
  repairFlankingEmphasis, stripTrailingStreamingHorizontalRule, stripTrailingStreamingListMarker,
} from '../src/markdown.ts'

const same = text => text
const host = {
  stripIncompleteCitationTag: same, normalizeSandboxArtifactRefs: same,
  preserveCitationTags: text => ({ text, tags: [] }), restoreCitationTags: same,
  joinCitationTagsToPreviousLine: same, collapseStandaloneCitationParagraphs: same,
  extractCitationHtmlPlaceholders: content => ({ content, htmlSnippets: [] }),
  restoreCitationHtmlPlaceholders: same,
}
const renderChatMarkdown = createChatMarkdownEngine(host)

const uuid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const cleanDisplay = text => text.replaceAll(uuid, '').replaceAll('()', '').replaceAll('mcp_read_file', '读取')
const sanitize = html => html.replaceAll('待消毒', '已消毒')
const chatOptions = { renderer: createChatMarkdownRenderer(), escapeMarkdown: cleanDisplay, sanitizeHtml: sanitize }

test('空白或缺失的消息跳过宿主处理，原文含占位符时仍逐段还原代码和目标', () => {
  const reject = () => assert.fail('空消息不应进入宿主处理')
  for (const input of [null, undefined, '', ' \t\n']) {
    assert.equal(renderChatMarkdown(input, { ...chatOptions, escapeMarkdown: reject, sanitizeHtml: reject }), '')
  }
  const source = '\uE0000\uE001 原文() `run()` [文件()](local://file())'
  assert.equal(cleanMarkdownProse(source, cleanDisplay), '\uE0000\uE001 原文 `run()` [文件](local://file())')
})

test('表格转义竖线后正文仍可清理，同一单元格的代码和链接目标原样保留', () => {
  const source = '| 标题 |\r\n| --- |\r\n| 文\\|本() `run()` [课件()](local://file()) |'
  const html = renderChatMarkdown(source, chatOptions)
  assert.match(html, /<div class="chat-markdown-table"><table>/)
  assert.match(html, /<td>文\|本 <code>run\(\)<\/code> <a href="local:\/\/file\(\)">课件<\/a><\/td>/)
})

test('转义竖线的表格按原文定位每个目标和代码，同文及引用内多行不串位', () => {
  for (const count of [1, 3]) {
    const pipe = '\\'.repeat(count) + '|'
    const target = 'local://asset' + pipe + uuid + '/mcp_read_file()'
    const code = '`x' + pipe + 'run()`'
    const cell = '[文' + pipe + '字()](' + target + ') ![图' + pipe + '片()](' + target + ') ' + code
    const row = '> | ' + cell + ' | ' + cell + ' | 正文() |'
    const table = [row, '> | --- | --- | --- |', row, row].join('\r\n')
    const expected = table.replaceAll('字()', '字').replaceAll('片()', '片').replaceAll('正文()', '正文')
    assert.equal(cleanMarkdownProse(table, cleanDisplay), expected)
    for (const streaming of [false, true]) {
      const html = renderChatMarkdown(table, { ...chatOptions, streaming })
      assert.equal(html.split(uuid).length - 1, 12)
      assert.equal(html.split('run()').length - 1, 6)
      assert.doesNotMatch(html, /正文\(\)|字\(\)|片\(\)/)
    }
  }
})

test('无首尾竖线的表格首字符就是代码或图片，单元格边界不吞前后正文', () => {
  const code = '`run()`'
  const image = '![图()](local://' + uuid + '/mcp_read_file())'
  const body = [code + ' | 正文()', '--- | ---', image + ' | ' + code, code + '|尾()'].join('\n')
  const expected = body.replace('正文()', '正文').replace('图()', '图').replace('尾()', '尾')
  assert.equal(cleanMarkdownProse(body, cleanDisplay), expected)
})

test('引用后的表格从行首保护代码，链接名称仍可清理', () => {
  const code = '`run() ' + uuid + '`'
  const table = ['<kb id="a"/>', code + ' | 标题()', '---|---', code + ' | [名字()](/file/' + uuid + ')'].join('\n')
  assert.equal(cleanMarkdownProse(table, cleanDisplay), table.replace('标题()', '标题').replace('名字()', '名字'))
})

test('转义的竖线只属于链接文字，重复行中的目标原样保留', () => {
  const link = '[甲\\|乙()](/x/' + uuid + ')'
  const table = [link + '|文字()', '---|---', link + '|[名字()](/file/' + uuid + ')'].join('\n')
  assert.equal(cleanMarkdownProse(table, cleanDisplay), table.replaceAll('()', ''))
})

test('表头转义的反引号属于正文，下一行同文代码仍受保护', () => {
  const code = '`run() ' + uuid + '`'
  const row = code + '|[名字()](/file/' + uuid + ')'
  const table = ['\\' + code + '|文字()', '---|---', row].join('\n')
  assert.equal(cleanMarkdownProse(table, cleanDisplay), ['\\`run `|文字', '---|---', row.replace('名字()', '名字')].join('\n'))
})

test('两段代码之间的未完成图片不替换为尾部占位', () => {
  const text = '`run()` ![未完 `run()` 尾()'
  assert.equal(replaceIncompleteImageWithPlaceholder(text), text)
})

test('流式行内代码遇到不同宽度的结束符保留原文', () => {
  assert.equal(closeDanglingStreamingEmphasis('甲 `` .`'), '甲 `` .`')
})

test('偶数反斜杠后仍然分列，下一格和表外的代码不丢反斜杠', () => {
  const block = '| 甲 | 乙 |\n|---|---|\n| 正文()\\\\| `x\\|run()` |\n\n`表外\\|run()`'
  assert.equal(cleanMarkdownProse(block, cleanDisplay), block.replace('正文()', '正文'))
})

test('同文目标按语法位置保护，保留原换行，公开预处理器共用相同边界', () => {
  assert.equal(cleanMarkdownProse('正文() [空]()', cleanDisplay), '正文 [空]()')
  assert.equal(cleanMarkdownProse('(run()) [同名](run())', cleanDisplay), '(run) [同名](run())')
  assert.equal(normalizeFullwidthMarkdownImageParentheses('![]（https://a.test/x）'), '![](https://a.test/x)')
  const sample = ['> - ~~~~text', '>   **a)**b \\(x\\) run() ![a]（local://x）', '>   ~~~', '>   ![未完'].join('\r\n')
  for (const transform of [preprocessMathDelimiters, repairFlankingEmphasis, normalizeFullwidthMarkdownImageParentheses,
    closeDanglingStreamingEmphasis, replaceIncompleteImageWithPlaceholder]) assert.equal(transform(sample), sample)
  assert.equal(stripTrailingStreamingHorizontalRule('~~~\n---'), '~~~\n---')
  assert.equal(stripTrailingStreamingListMarker('~~~\n1'), '~~~\n1')
})

test('未完成图片和未完成引用只处理尾部，不能截走后续代码，已识别的目标不做全角修复', () => {
  const code = '~~~text\nrun()\n~~~'
  const image = '![a](local://dir/img）name.png)'
  assert.equal(normalizeFullwidthMarkdownImageParentheses(image), image)
  assert.equal(cleanMarkdownProse('`run()`', () => '正文'), '`run()`')
  assert.equal(replaceIncompleteImageWithPlaceholder('![未完成\n\n' + code), '![未完成\n\n' + code)
  const render = createChatMarkdownEngine({ ...host, stripIncompleteCitationTag: text => text.replace(/<kb [^>]*$/, '') })
  for (const start of ['![未完成', '<image url="a">', '<kb doc="a"']) {
    const html = render(start + '\n\n' + code, { ...chatOptions, streaming: true })
    assert.ok(html.includes('run()'), html)
  }
})

test('独占一行的引用转换后，下一行代码和目标仍保留，正文继续清理', () => {
  const render = createChatMarkdownEngine({ ...host,
    extractCitationHtmlPlaceholders: content => ({ content: content.replace('<kb doc="文档"/>', '来源'), htmlSnippets: [] }),
  })
  const html = render('<kb doc="文档"/>\n`run()` [文字()](local://run())', chatOptions)
  assert.match(html, /来源<br><code>run\(\)<\/code> <a href="local:\/\/run\(\)">文字<\/a>/)
})

test('围栏之后的引用不会吞掉结束标记，宿主仍可替换 Mermaid 图表和插入缓存', () => {
  const render = createChatMarkdownEngine({
    ...host,
    joinCitationTagsToPreviousLine: text => text.replace(/([^`\n])\n+(?=<kb)/g, '$1 '),
    extractCitationHtmlPlaceholders: content => ({ content: content.replace('<kb/>', '来源'), htmlSnippets: [] }),
  })
  const diagram = '```mermaid\nA-->B\n```'
  const html = render('```\nrun()\n```\n<kb/>\n\n' + diagram, {
    ...chatOptions, cachedMermaidSvgHtml: '缓存图',
    prepareMarkdown: text => text.replace(diagram, '图表加载'),
    injectCachedMermaidSvg: (html, cached) => html.replace('图表加载', cached),
  })
  assert.match(html, /run\(\)\n<\/code><\/pre>\s*<p>来源<\/p>/)
  assert.match(html, /<p>缓存图<\/p>/)
})

for (const [name, render] of [
  ['聊天', text => renderChatMarkdown(text, chatOptions)],
  ['预览', createPreviewMarkdownEngine({ escapeHTML: same, safeMarkdownToHTML: cleanDisplay, sanitizeDocumentPreviewHTML: sanitize })],
]) {
  test(name + '只转换正文公式，行内、长围栏、引用和列表中的代码保持原文', () => {
    const sample = String.raw`\(x\) \[y\] run()`
    const html = render([
      String.raw`待消毒 \(z\)`, '`' + sample + '`', '~~~~text', '~~~', sample, '~~~~', '',
      '> ~~~text', '> ' + sample, '> ~~~', '', '- ~~~text', '  ' + sample, '  ~~~',
    ].join('\n'))
    assert.match(html, /已消毒/)
    assert.match(html, /class="katex"/)
    assert.equal(html.split(sample).length - 1, 4, html)
  })

  test(name + '清理正文和链接标签，保留嵌套括号目标、图片、自动链接和引用定义', () => {
    const path = '/' + uuid + '/mcp_read_file(a())'
    const link = 'https://example.org' + path
    const image = 'local://bucket' + path + '.png'
    const html = render([
      'mcp_read_file() ' + uuid + '正文', '[mcp_read_file()](' + link + ')', '![图片](' + image + ')',
      '<' + link + '>', '[引用][ref]', '', '[ref]: ' + link,
    ].join('\n'))
    assert.match(html, /^<p>读取 正文<br>/)
    assert.ok(html.includes('href="' + link + '">读取</a>'), html)
    assert.ok(html.includes('src="' + image + '"'), html)
    assert.equal(html.split('href="' + link + '"').length - 1, 3, html)
  })
}

test('聊天流式处理不改写多反引号代码、未闭合围栏内的引用、强调和未完成图片', () => {
  const render = createChatMarkdownEngine({
    ...host, stripIncompleteCitationTag: text => text.replace(/<kb [^>]*$/, ''),
    normalizeSandboxArtifactRefs: text => text.replaceAll('sandbox:示例', '已归一'),
    extractCitationHtmlPlaceholders: content => ({ content: content.replaceAll('[[示例]]', '引用'), htmlSnippets: [] }),
  })
  const options = { ...chatOptions, streaming: true, prepareMarkdown: text => text.replaceAll('待准备', '已准备') }
  const sample = 'a`b **a)**b [[示例]] sandbox:示例 待准备 ![示例]（local://a） ![未完'
  const html = render('[[示例]] sandbox:示例 待准备 ``' + sample + '`` 结束', options)
  assert.ok(html.includes('<code>' + sample + '</code>'), html)
  assert.match(html, /引用 已归一 已准备/)
  const code = render('~~~text\n' + sample + '\n<image url="local://a">\n<kb doc="未完', options)
  assert.ok(code.includes(sample), code)
  assert.match(code, /&lt;image url=&quot;local:\/\/a&quot;&gt;/)
  assert.match(code, /&lt;kb doc=&quot;未完/)
  assert.doesNotMatch(code, /streaming-image-loading/)
})

test('流式自动闭合的行内代码也先隔离，空目标与无效图片不传给渲染器', () => {
  const example = 'run() \\(x\\) ![未完'
  const html = renderChatMarkdown('正文() `' + example, { ...chatOptions, streaming: true })
  assert.equal(html.trim(), '<p>正文 <code>' + example + '</code></p>')
  const images = []
  const renderer = createChatMarkdownRenderer({
    imageRenderer: image => { images.push(image); return '图片' }, isValidImageUrl: href => href.startsWith('local:'),
  })
  const content = renderChatMarkdown('![图](local://a() "标题") ![空]() ![坏](bad)', { ...chatOptions, renderer })
  assert.deepEqual(images, [{ href: 'local://a()', title: '标题', text: '图' }])
  assert.equal(content.trim(), '<p>图片  </p>')
})

test('引用只提取正文，保留每条来源和顺序，默认折叠且允许明确关闭，最后消毒', () => {
  const refs = ['甲', '乙']
  const render = createChatMarkdownEngine({
    ...host,
    extractCitationHtmlPlaceholders(text, references) {
      const htmlSnippets = []
      const content = text.replace(/<kb (\d)\/>/g, (_, i) => {
        const index = htmlSnippets.push('<span class="citation">' + references[i] + '待消毒</span>') - 1
        return '@@ref' + index + '@@'
      })
      return { content, htmlSnippets }
    },
    restoreCitationHtmlPlaceholders: (html, snippets) => html.replace(/@@ref(\d+)@@/g, (_, i) => snippets[i]),
    collapseStandaloneCitationParagraphs: html => html.replaceAll('</p>\n<p><span class="citation">', ' <span class="citation">'),
  })
  for (const collapseStandaloneCitations of [undefined, true, false]) {
    const html = render('正文 `<kb 0/>`\n\n<kb 1/>\n\n<kb 0/>', { ...chatOptions, knowledgeReferences: refs, collapseStandaloneCitations })
    const join = collapseStandaloneCitations === false ? '</p>\n<p>' : ' '
    assert.equal(html.trim(), '<p>正文 <code>&lt;kb 0/&gt;</code>' + join + '<span class="citation">乙已消毒</span>' + join + '<span class="citation">甲已消毒</span></p>')
  }
})

test('渲染前使用宿主清理后的正文，渲染后再交给宿主消毒', () => {
  const html = renderChatMarkdown('原始文本', {
    renderer: createChatMarkdownRenderer(),
    escapeMarkdown: () => '**已清理**',
    sanitizeHtml: value => value.replace('已清理', '已消毒'),
  })
  assert.match(html, /<strong>已消毒<\/strong>/)
  assert.doesNotMatch(html, /原始文本/)
})

test('正文执行宿主清理，行内代码和围栏示例保持原文且不可执行', () => {
  const clean = text => text.replaceAll('()', '').replace(/<iframe>.*?<\/iframe>/g, '')
  const markdown = '正文() <iframe>隐藏</iframe> `run()` \n\n~~~html\n<iframe>示例()</iframe>\n~~~'
  const html = renderChatMarkdown(markdown, { renderer: createChatMarkdownRenderer(), escapeMarkdown: clean, sanitizeHtml: same })
  assert.doesNotMatch(html, /正文\(\)|隐藏|<iframe>/)
  assert.ok(html.includes('<code>run()</code>'))
  assert.ok(html.includes('&lt;iframe&gt;示例()&lt;/iframe&gt;'))
  const preview = createPreviewMarkdownEngine({ escapeHTML: same, safeMarkdownToHTML: clean, sanitizeDocumentPreviewHTML: same })
  assert.ok(preview(markdown).includes('示例()'))
  for (const text of ['``a`run()``', '~~~js\nrun()', '````js\n```\nrun()\n````']) {
    assert.ok(renderChatMarkdown(text, {renderer: createChatMarkdownRenderer(), escapeMarkdown: clean, sanitizeHtml: same}).includes('run()'))
  }
})

test('预览保留公式、高亮和合法图片，拒绝危险图片地址', () => {
  const render = createPreviewMarkdownEngine({ escapeHTML: same, safeMarkdownToHTML: same, sanitizeDocumentPreviewHTML: same })
  const html = render('$x$\n\n![说明](https://example.org/a.png)\n\n~~~js\nconst n = 1\n~~~')
  assert.match(html, /class="katex"/)
  assert.match(html, /hljs-keyword/)
  assert.match(html, /loading="lazy"/)
  assert.ok(markdownDomPurifyConfig.ALLOWED_ATTR.includes('loading'))
  assert.equal(isSafePreviewImageHref('javascript:alert(1)'), false)
  assert.doesNotMatch(render('![图片](javascript:alert(1))'), /<img/)
})

test('图表手动渲染，保留严格模式、布局与主题', () => {
  const { layout, look, theme, securityLevel, startOnLoad } = MERMAID_CONFIG
  assert.deepEqual([layout, look, theme, securityLevel, startOnLoad], ['dagre', 'classic', 'base', 'strict', false])
})

test('流式尾部保留列表、代码和未闭合强调的边界', () => {
  for (const [input, output] of [
    ['**标题 ', '**标题** '], ['*斜体', '*斜体*'], ['~~删除', '~~删除~~'], ['* 项目', '* 项目'],
    ['尾部**', '尾部'], ['`x*y', '`x*y`'], ['```js\n*x', '```js\n*x'], ['`*`', '`*`'],
  ]) assert.equal(closeDanglingStreamingEmphasis(input), output)
  const html = renderChatMarkdown('**开头\n---', {
    renderer: createChatMarkdownRenderer(), escapeMarkdown: same, sanitizeHtml: same, streaming: true,
    prepareMarkdown: same, injectCachedMermaidSvg: same, collapseStandaloneCitations: false,
  })
  assert.match(html, /stream-fade-tail.*开头/)
  assert.doesNotMatch(html, /<hr/)
  assert.equal(applyStreamingTailFade('<br>'), '<br>')
  assert.equal(applyStreamingTailFade('<p>甲乙</p>', 1), '<p>甲<span class="stream-fade-tail">乙</span></p>')
})

test('流式图片保留文字、代码例子和未闭合占位', () => {
  const render = normalizeLegacyImageContextMarkup
  assert.equal(render('<images><image url="local://a"><image_caption>原[图]</image_caption></image></images>'), '![原\\[图\\]](local://a)')
  assert.equal(render('<image><image_ocr> 识别 </image_ocr></image>'), '识别')
  assert.equal(render('<image><image_original>![图](url)</image_original></image>'), '![图](url)')
  assert.match(render('<image url="local://a">', true), /streaming-image-loading/)
  assert.match(render('<ima', true), /streaming-image-loading/)
  for (const value of ['![', '![文本](未完']) assert.match(replaceIncompleteImageWithPlaceholder(value), /streaming-image-loading/)
  assert.equal(replaceIncompleteImageWithPlaceholder('![文本](完整)'), '![文本](完整)')
  const renderer = createChatMarkdownRenderer({ imageRenderer: ({ href }) => '图' + href,
    isValidImageUrl: url => url.startsWith('local:'), invalidImageHtml: () => '拒绝' })
  const html = renderChatMarkdown('![甲](local://a) ![乙](other) ![丙]()', { renderer, escapeMarkdown: same, sanitizeHtml: same })
  assert.equal(html.trim(), '<p>图local://a 拒绝 </p>')
})

test('代码高亮、图表占位、缓存和空图表各走对应路径', async () => {
  const code = createMermaidCodeRendererFactory({buildCodeBlockHtml: (lang, body) => lang + body,
    buildMermaidBlockHtml: (body, attrs) => attrs + body })('样本')
  assert.match(code({lang:'js', text:'let a = 1'}), /hljs-keyword/)
  const renderer = createChatMarkdownRenderer({ codeRenderer: code })
  assert.match(renderChatMarkdown('~~~js\nlet a = 1\n~~~', { renderer, escapeMarkdown: same, sanitizeHtml: same }), /hljs-keyword/)
  assert.match(code({lang:'mermaid', text:'A-->B'}), /data-mermaid="false"/)
  assert.match(code({text:'甲'}), /甲/)
  assert.match(code({lang:'unknown', text:'<b>'}), /&lt;b&gt;/)
  assert.deepEqual(await appendMermaidSvgCache(['旧', ' '], ['已有图'], 'file'), ['已有图', ''])
  await renderMermaidInContainer(null)
  const changes = []
  const rendered = { querySelector: () => ({}), setAttribute: (...pair) => changes.push(pair) }
  const empty = { querySelector: () => null, textContent: ' ' }
  await renderMermaidInContainer({ querySelectorAll: () => [rendered, empty] })
  assert.deepEqual(changes, [['data-mermaid', 'true']])
  const render = createPreviewMarkdownEngine({escapeHTML: same, safeMarkdownToHTML: same, sanitizeDocumentPreviewHTML: same})
  assert.match(render('~~~\n' + 'a'.repeat(33000) + '\n~~~'), /a{33000}/)
  assert.match(render('~~~\n123\n~~~'), /123/)
})

test('Mermaid 初始化实际注入宿主深色主题', async t => {
  const { ensureMermaidInitialized } = await import('../src/markdown.ts')
  await import('mermaid')
  globalThis.document = { documentElement: { getAttribute: name => name === 'theme-mode' ? 'dark' : null } }
  t.after(() => { delete globalThis.document })
  const mermaid = await ensureMermaidInitialized()
  const theme = mermaid.mermaidAPI.getConfig().themeVariables
  assert.equal(theme.primaryColor, '#475569')
  assert.equal(theme.mainBkg, '#1e293b')
})

test('严格清洗后的图表须使用 SVG 文本标签', () => {
  assert.equal(MERMAID_CONFIG.htmlLabels, false)
})
