import assert from 'node:assert/strict'
import test from 'node:test'
import {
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
} from '../src/primitives/media/filePreview.ts'

test('resolveFilePreviewExt 优先使用显式类型并去除前导点与空白', () => {
  assert.equal(resolveFilePreviewExt('chart.html', '.HTML'), 'html')
  assert.equal(resolveFilePreviewExt('chart.html', ' .PDF '), 'pdf')
  assert.equal(resolveFilePreviewExt('kb_stats.csv', ''), 'csv')
  assert.equal(resolveFilePreviewExt('archive.tar.GZ', undefined), 'gz')
  assert.equal(resolveFilePreviewExt('.env', ''), 'env')
  assert.equal(resolveFilePreviewExt('..md', ''), 'md')
  assert.equal(resolveFilePreviewExt('trailing.', ''), '')
  assert.equal(resolveFilePreviewExt('noext', ''), '')
  assert.equal(resolveFilePreviewExt(undefined, undefined), '')
})

test('resolvePreviewKind 覆盖办公文档、表格、网页、媒体与源码', () => {
  assert.equal(resolvePreviewKind('html'), 'html')
  assert.equal(resolvePreviewKind('csv'), 'excel')
  assert.equal(resolvePreviewKind('xlsx'), 'excel')
  assert.equal(resolvePreviewKind('xls'), 'excel')
  assert.equal(resolvePreviewKind('pdf'), 'pdf')
  assert.equal(resolvePreviewKind('docx'), 'docx')
  assert.equal(resolvePreviewKind('pptx'), 'pptx')
  assert.equal(resolvePreviewKind('doc'), 'unsupported')
  assert.equal(resolvePreviewKind('ppt'), 'unsupported')
  assert.equal(resolvePreviewKind('png'), 'image')
  assert.equal(resolvePreviewKind('svg'), 'image')
  assert.equal(resolvePreviewKind('md'), 'markdown')
  assert.equal(resolvePreviewKind('mp4'), 'video')
  assert.equal(resolvePreviewKind('mp3'), 'audio')
  assert.equal(resolvePreviewKind('mmd'), 'mermaid')
  assert.equal(resolvePreviewKind('vue'), 'text')
  assert.equal(resolvePreviewKind('exe'), 'unsupported')
  assert.equal(isKnownPreviewableExt('html'), true)
  assert.equal(isKnownPreviewableExt('bin'), false)
  assert.equal(isKnownPreviewableFile('report.pdf'), true)
  assert.equal(isKnownPreviewableFile('archive.bin'), false)
  assert.equal(isKnownPreviewableFile('archive.bin', '.MD'), true)
})

class PreviewBytes extends Uint8Array {
  #reads = 0

  get length() {
    assert.ok(++this.#reads <= 32 + 2 * this.byteLength, 'UTF-8 检查未向前推进')
    return super.length
  }
}

function sniffText(text) {
  return sniffPreview(new PreviewBytes(new TextEncoder().encode(text)))
}

test('isValidUTF8 与 sniffPreview 覆盖魔数表、克隆隔离、文本识别与采样边界', () => {
  const ascii = value => new PreviewBytes(new TextEncoder().encode(value))
  const raw = (...values) => PreviewBytes.from(values)

  assert.equal(isValidUTF8(raw()), true)
  assert.equal(isValidUTF8(raw(0xE4, 0xB8, 0xAD)), true)
  assert.equal(isValidUTF8(raw(0xE4, 0xB8), false), false)
  assert.equal(isValidUTF8(raw(0xE4, 0xB8), true), true)
  assert.equal(isValidUTF8(raw(0xFF), true), false)

  const pdfFirst = sniffPreview(ascii('%PDF'))
  assert.deepEqual(pdfFirst, { kind: 'pdf', ext: 'pdf' })
  pdfFirst.ext = 'mutated'
  assert.deepEqual(sniffPreview(ascii('%PDF')), { kind: 'pdf', ext: 'pdf' })

  assert.deepEqual(sniffPreview(raw(0x89, 0x50, 0x4E, 0x47, 0, 0, 0, 0)), { kind: 'image', ext: 'png' })
  assert.deepEqual(sniffPreview(raw(0xFF, 0xD8, 0xFF)), { kind: 'image', ext: 'jpg' })
  assert.deepEqual(sniffPreview(ascii('RIFF0000WEBP')), { kind: 'image', ext: 'webp' })
  assert.deepEqual(sniffPreview(ascii('RIFF0000WAVE')), { kind: 'audio', ext: 'wav' })
  assert.deepEqual(sniffPreview(ascii('0000ftyp')), { kind: 'video', ext: 'mp4' })
  assert.deepEqual(sniffPreview(ascii('RIFFftypWEBP')), { kind: 'image', ext: 'webp' })
  assert.deepEqual(sniffPreview(ascii('ID3\x00ftyp')), { kind: 'video', ext: 'mp4' })

  assert.deepEqual(sniffText('\uFEFF   <!DOCTYPE HTML><html><body>ok</body></html>'), { kind: 'html', ext: 'html' })
  assert.deepEqual(sniffText('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), { kind: 'image', ext: 'svg' })
  assert.deepEqual(sniffText('flowchart TD\n  A-->B'), { kind: 'mermaid', ext: 'mmd' })
  assert.deepEqual(sniffText('{"cells": [], "nbformat": 4}'), { kind: 'text', ext: 'ipynb' })

  const pastWindow = new PreviewBytes(FILE_PREVIEW_SNIFF_BYTES + 2)
  pastWindow.fill(0x61)
  pastWindow[FILE_PREVIEW_SNIFF_BYTES - 1] = 0xE4
  pastWindow[FILE_PREVIEW_SNIFF_BYTES] = 0x00
  pastWindow[FILE_PREVIEW_SNIFF_BYTES + 1] = 0xFF
  assert.deepEqual(sniffPreview(pastWindow), { kind: 'text', ext: 'txt' })
  assert.deepEqual(sniffPreview(raw(0x00, 0x01, 0x02, 0x03)), { kind: 'unsupported', ext: '' })
})

test('MIME、高亮语言映射与 JSON 格式化判定保持稳定', () => {
  assert.equal(shouldPrettyPrintJson('JSON'), true)
  assert.equal(shouldPrettyPrintJson('ipynb'), true)
  assert.equal(shouldPrettyPrintJson('jsonl'), false)
  assert.equal(getPreviewMimeType('HTML'), 'text/html')
  assert.equal(getPreviewMimeType('unknown'), 'application/octet-stream')
  assert.equal(getHighlightLang('HTML'), 'xml')
  assert.equal(getHighlightLang('ts'), 'typescript')
  assert.equal(getHighlightLang(''), '')
})
