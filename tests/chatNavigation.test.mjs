import assert from 'node:assert/strict'
import test from 'node:test'
import { createSSRApp, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as kit from '@daobi/workbench-kit'

test('日期分组置顶优先，组内保留顺序，平铺时仅分离置顶项', () => {
  const old = { id: 'old' }
  const pinned = { id: 'p', is_pinned: true }
  const recent = { id: 'new' }
  const other = { id: 'other' }
  const rows = [old, pinned, recent, other]
  const options = {
    pinnedLabel: '置顶',
    bucketLabels: { pinned: '置顶', today: '今天', earlier: '更早' },
    categorizeDate: row => row === recent ? 'today' : 'earlier',
  }
  assert.deepEqual(kit.groupSessions('date', rows, options), [
    { key: 'pinned', label: '置顶', items: [pinned] },
    { key: 'today', label: '今天', items: [recent] },
    { key: 'earlier', label: '更早', items: [old, other] },
  ])
  assert.deepEqual(kit.groupSessions('none', rows, options), [
    { key: 'pinned', label: '置顶', items: [pinned] },
    { key: 'all', label: '', items: [old, recent, other] },
  ])
})

test('会话来源依次识别 IM、嵌入渠道、两类 API 用户和网页', () => {
  const api = { id: 'a', user_id: 'api_external_user:42' }
  const embed = { ...api, description: 'embed_channel: abc ' }
  const key = row => kit.originGroupKey(kit.resolveSessionOrigin(row))
  assert.equal(key({ ...embed, im_platform: ' IM1 ' }), 'im:im1')
  assert.equal(key(embed), 'embed:abc')
  assert.equal(key(api), 'api')
  assert.equal(key({ id: 'b', user_id: 'api_tenant_key:123' }), 'api')
  assert.equal(key({ id: 'c', description: 'embed_channel: ' }), 'web')
})

const labels = { web: '网页', api: '接口', imPlatform: name => name, embedChannel: name => name }

test('默认只显示网页，管理员渠道按探测结果显示，来源选项仅为 IM 生成图标', () => {
  const args = [['im1'], { abc: '客服' }, labels]
  assert.deepEqual(kit.buildBucketDefinitions(...args).map(d => d.key), ['web'])
  const defs = kit.buildBucketDefinitions(...args, { includeAdminChannelBuckets: true })
  assert.deepEqual(defs.map(d => d.key), ['im:im1', 'embed:abc', 'api', 'web'])
  const [im, embed, api, web] = defs.map(kit.createEmptyBucket)
  assert.equal(kit.bucketVisible(web), true)
  assert.equal(kit.bucketVisible(im), false)
  const channels = [im, embed, api].map((b, i) => kit.applyBucketCountProbe(b, i === 2 ? 0 : 1))
    .filter(kit.bucketVisible)
  assert.equal(kit.shouldShowSessionSourceFilter(0), false)
  assert.equal(kit.shouldShowSessionSourceFilter(channels.length), true)
  assert.deepEqual(kit.buildSessionSourceOptions('网页', channels, name => name + '.svg'), [
    { value: 'web', label: '网页' },
    { value: 'im:im1', label: 'im1', logo: 'im1.svg' },
    { value: 'embed:abc', label: '客服', logo: undefined },
  ])
})

test('侧栏翻页和跨桶合并去重，移除会话只调整命中的桶', () => {
  const [api, web] = kit.buildBucketDefinitions([], {}, labels, { includeAdminChannelBuckets: true })
    .map(kit.createEmptyBucket)
  const a = { id: 'a' }, b = { id: 'b' }, c = { id: 'c' }
  const first = kit.mergeBucketPage(web, [a], 2, 1)
  assert.equal(kit.bucketHasMore(first), true)
  const second = kit.mergeBucketPage(first, [{ ...a, title: '重复' }, b, b], 2, 2)
  assert.deepEqual(second.items, [a, b])
  assert.equal(kit.bucketHasMore(second), false)
  assert.equal(kit.prependSessionToWebBucket(second, a), second)
  const buckets = { web: second, api: kit.mergeBucketPage(api, [a, c], 2, 1) }
  assert.deepEqual(kit.flattenBucketItems(buckets, ['api', 'web']), [a, c, b])
  assert.equal(kit.findSessionBucketKey(buckets, 'c'), 'api')
  const next = kit.removeSessionFromBuckets(buckets, 'c')
  assert.equal(kit.findSessionBucketKey(next, 'c'), null)
  assert.deepEqual([next.api.total, next.web.total, buckets.api.total], [1, 2, 2])
})

const messages = [
  { id: 'q', role: 'user', content: '问题' },
  { id: 'a', role: 'assistant', content: '开头' },
  { id: 'b', role: 'assistant', content: '结尾' },
  { id: 'file', role: 'user', attachments: [{}] },
]

test('问答导航合并分段回答，忽略消息间空白和输入栏遮挡', () => {
  const turns = kit.collectOutlineMessages(messages)
  assert.deepEqual(turns[0].messageIds, ['q', 'a', 'b'])
  assert.equal(turns[0].answerContent, '开头\n\n结尾')
  assert.equal(turns[1].hasAttachments, true)
  assert.equal(kit.questionDisplayText(turns[1].content, '附件'), '附件')
  const bounds = kit.groupOutlineBounds(turns, [
    { id: 'q', offsetTop: 0, offsetBottom: 20 },
    { id: 'a', offsetTop: 80, offsetBottom: 300 },
    { id: 'b', offsetTop: 300, offsetBottom: 300 },
    { id: 'file', offsetTop: 310, offsetBottom: 350 },
  ])
  assert.deepEqual([...kit.visibleMessageIds(bounds, 20, 60)], [])
  assert.deepEqual([...kit.visibleMessageIds(bounds, 150, 100)], ['q'])
  assert.deepEqual([...kit.visibleMessageIds(bounds, 250, 100, 40)], ['q'])
  assert.deepEqual([...kit.visibleMessageIds(bounds, 250, 100)], ['q', 'file'])
  assert.equal(kit.activeQuestionId(bounds, 238), 'file')
})

test('小地图只在有溢出和足够边距时显示，轨道与视口不越界', () => {
  assert.equal(kit.shouldShowQuestionMinimap(true, 1, 43), false)
  assert.equal(kit.shouldShowQuestionMinimap(true, 1, 44), true)
  assert.equal(kit.shouldShowQuestionMinimap(false, 1, 44), false)
  assert.equal(kit.questionMinimapTrackHeight(100, 400), 200)
  const ticks = kit.mapQuestionTicks([{ id: 'a' }, { id: 'b' }], 24)
  assert.deepEqual(ticks.map(t => t.yPx), [8, 16])
  assert.equal(kit.nearestTickId(ticks, 15), 'b')
  assert.deepEqual(kit.viewportBand(990, 10, 1000, 100), { topPx: 84, heightPx: 16 })
})

test('无浏览器环境下组合函数可生成问答目录，挂载前隐藏小地图', async () => {
  const html = await renderToString(createSSRApp({
    setup() {
      const map = kit.useChatQuestionMinimap({ scrollContainer: ref(null), messages: ref(messages) })
      return () => h('div', { 'data-visible': String(map.visible.value) }, map.questions.value.map(q => q.id).join(','))
    },
  }))
  assert.equal(html, '<div data-visible="false">q,file</div>')
})
