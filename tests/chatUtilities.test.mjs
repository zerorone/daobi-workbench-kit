import assert from 'node:assert/strict'
import test from 'node:test'
import * as kit from '@daobi/workbench-kit'

test('服务端时间绑定到当前轮，已有用户 ID 和有效时间不会被无效值覆盖', () => {
  const old = { role: 'user', id: 'old' }
  const user = { role: 'user' }
  const assistant = { role: 'assistant' }
  const list = [old, user, assistant]
  const start = '2026-01-01T10:00:00Z'
  const end = '2026-01-01T10:01:00Z'
  kit.bindServerTurnTimestamps(list, {
    user_message_id: 'u', user_created_at: ' ' + start + ' ', assistant_created_at: end, created_at: start,
  }, assistant)
  kit.bindServerTurnTimestamps(list, { user_message_id: 'other', user_created_at: 'bad' }, assistant)
  assert.deepEqual(user, { role: 'user', id: 'u', created_at: start })
  assert.equal(assistant.created_at, end)
  assert.deepEqual(old, { role: 'user', id: 'old' })
  assert.equal(kit.ensureMessageCreatedAt({ created_at: 'bad' }, start).created_at, start)
  assert.equal(kit.ensureMessageCreatedAt(assistant, start).created_at, end)
})

test('时间分隔线按本地跨日或五分钟间隔插入，同轮问答不拆开', () => {
  const row = (time, role = 'user') => ({ role, created_at: '2026-01-01T' + time })
  const first = row('10:00:00')
  assert.equal(kit.shouldShowConversationTimestamp([first], 0), true)
  assert.equal(kit.shouldInsertConversationTimestamp(first, row('10:04:59')), false)
  assert.equal(kit.shouldInsertConversationTimestamp(first, row('10:05:00')), true)
  assert.equal(kit.shouldInsertConversationTimestamp(first, row('10:06:00', 'assistant')), false)
  assert.equal(kit.shouldInsertConversationTimestamp(first, row('bad')), false)
  const midnight = { role: 'user', created_at: '2026-01-02T00:00:01' }
  assert.equal(kit.shouldInsertConversationTimestamp(row('23:59:59'), midnight), true)
  const now = new Date(2026, 0, 1, 10)
  assert.equal(kit.getConversationTimestampModel('2025-12-31T23:59:00', now).kind, 'yesterday')
  assert.equal(kit.getConversationTimestampModel('invalid', now), null)
  assert.equal(kit.formatMessageTimestamp(midnight.created_at), '2026-01-02 00:00')
})

test('推理强度优先使用有效显式偏好，区分未配置和旧版开关', () => {
  assert.equal(kit.levelFromLegacy(false, ' High '), 'high')
  assert.equal(kit.levelFromLegacy(true, 'unknown'), 'auto')
  assert.equal(kit.levelFromLegacy(false), 'off')
  assert.equal(kit.levelFromLegacy(), 'high')
  assert.deepEqual(kit.optionsFor(), ['off', 'auto', 'low', 'medium', 'high'])
  assert.deepEqual(kit.optionsFor({ thinking_levels: [] }), ['off'])
})

test('模型支持的推理强度排序去重，常开模型不能选择关闭', () => {
  const model = { thinking_levels: [' HIGH ', 'auto', 'low', 'high', 'unknown'] }
  const options = kit.optionsFor(model)
  assert.deepEqual(options, ['auto', 'low', 'high'])
  assert.equal(kit.modelCannotDisableThinking(model), true)
  assert.equal(kit.modelCannotDisableThinking({ thinking_levels: ['off', 'high'] }), false)
  assert.equal(kit.clampLevel('off', options), 'auto')
  assert.equal(kit.clampLevel('low', options), 'low')
  assert.equal(kit.clampLevel('max', ['low', 'high']), 'low')
})

function echoFixture() {
  const writes = []
  const predictor = kit.createPtyEchoPredictor(text => writes.push(text))
  return { writes, ...predictor, remote: text => predictor.onRemote(Buffer.from(text)) }
}

test('终端回显跨 UTF-8 分片去重，回车后保留预测并显示远端结果', () => {
  const { writes, onLocal, onRemote } = echoFixture()
  onLocal('中a')
  onLocal('\r')
  const bytes = Buffer.from('中a\r\n输出')
  onRemote(bytes.subarray(0, 2))
  onRemote(bytes.subarray(2, 3))
  onRemote(bytes.subarray(3))
  assert.deepEqual(writes, ['中a', '\r\n输出'])
})

test('终端退格按显示宽度擦除，远端不一致时只撤回未确认部分', () => {
  const { writes, onLocal, remote } = echoFixture()
  onLocal('ab中')
  onLocal('\x7f')
  remote('ac')
  assert.deepEqual(writes, ['ab中', '\b\b  \b\b', '\b \b', 'c'])
})

test('分段到达的敏感输入提示阻止本地回显，普通提示出现后恢复', () => {
  const { writes, onLocal, remote } = echoFixture()
  assert.equal(kit.looksLikeSecretPrompt('密码：'), true)
  assert.equal(kit.looksLikeSecretPrompt('PIN: '), true)
  remote('Pass')
  remote('word: ')
  onLocal('x')
  remote('\r\n')
  onLocal('y')
  assert.deepEqual(writes, ['Pass', 'word: ', '\r\n'])
  remote('$ ')
  onLocal('z')
  assert.deepEqual(writes.slice(-2), ['$ ', 'z'])
})
