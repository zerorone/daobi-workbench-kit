import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '../src/primitives/markdown/markdownTableNormalize.ts'

test('移除空表头和前置分隔行，按真正的表头列数补齐分隔行', () => {
  const input = '开头\n| | |\n| :--- | ---: |\n| 甲 | 乙 |\n| 1 | 2 |\n结尾'
  const fixed = '开头\n| 甲 | 乙 |\n| --- | --- |\n| 1 | 2 |\n结尾'
  assert.equal(kit.normalizeSpuriousTablePrefixes(input), fixed)
  assert.equal(kit.normalizeSpuriousTablePrefixes(fixed), fixed)
})

test('保留已有的对齐、表格间正文和单行内容', () => {
  const input = '| 左 | 右 |\n| :--- | ---: |\n| 1 | 2 |\n正文\n| 独立 |'
  assert.equal(kit.normalizeSpuriousTablePrefixes(input), input)
  assert.equal(kit.normalizeSpuriousTablePrefixes(''), '')
})
