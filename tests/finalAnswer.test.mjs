import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '../src/primitives/chat/finalAnswer.ts'

test('只去掉答案外层标签、围栏和开头前缀，保留正文及缩进', () => {
  for (const text of ['<final_answer><answer> 结论 </answer></final_answer>', '```answer\n结论\n```', '最终答案： 结论', 'Final Answer: 结论']) {
    assert.equal(kit.unwrapFinalAnswerWrappers(text), '结论')
  }
  const text = '  例如 <answer>正文</answer> 不应删除。  '
  assert.equal(kit.unwrapFinalAnswerWrappers(text), text)
})

test('合并思考和答案事件时忽略思考块与空白，空串或不同短句不得合并', () => {
  const thinking = '<think>草稿</think><answer>第一个\n  第二个</answer>'
  assert.equal(kit.normaliseForComparison(thinking), '第一个 第二个')
  assert.equal(kit.thinkingEqualsAnswer(thinking, '第一个 第二个'), true)
  assert.equal(kit.thinkingEqualsAnswer('<think>草稿</think>', ''), false)
  assert.equal(kit.thinkingEqualsAnswer('第一项', '第二项'), false)
  const edge = '内容'.repeat(25)
  assert.equal(kit.thinkingEqualsAnswer(edge + edge, edge + ' ' + edge), true)
  assert.equal(kit.thinkingEqualsAnswer(edge + edge, edge + '新增说明' + edge), false)
})
