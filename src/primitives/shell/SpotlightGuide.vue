<template>
  <Teleport to="body">
    <Transition name="guide-fade">
      <div v-if="active && step" class="guide" role="dialog" aria-modal="true" :aria-label="stepContent.title"
        @keydown.esc.prevent="dismiss" @keydown.left.prevent="prev" @keydown.right.prevent="next" tabindex="-1"
        ref="rootRef">
        <template v-if="hole">
          <div class="guide__spot" :style="spotStyle" aria-hidden="true" />
          <div v-for="(piece, i) in backdropPieces" :key="i" class="guide__backdrop guide__backdrop--hit"
            :style="piece" />
        </template>
        <div v-else class="guide__backdrop guide__backdrop--full" />

        <div v-if="hole" class="guide__ring" :style="holeFrameStyle" aria-hidden="true" />

        <div ref="cardRef" class="guide__card" :class="{ 'guide__card--center': !hole }" :style="cardStyle">
          <button type="button" class="guide__close" :aria-label="resolvedLabels.skip" @click="dismiss">
            <CloseIcon size="18px" />
          </button>

          <div class="guide__progress">
            <span v-for="(s, i) in steps" :key="s.key" class="guide__dot"
              :class="{ 'is-active': i === index, 'is-done': i < index }" />
          </div>

          <p class="guide__step-label">{{ resolvedLabels.stepOf(index + 1, steps.length) }}</p>
          <h3 class="guide__title">{{ stepContent.title }}</h3>
          <p class="guide__desc">{{ stepContent.desc }}</p>
          <p v-if="step.interact && resolvedLabels.interactHint" class="guide__interact-hint">{{ resolvedLabels.interactHint }}</p>

          <div class="guide__actions">
            <button type="button" class="guide__skip" @click="dismiss">{{ resolvedLabels.skip }}</button>
            <div v-if="!step.interact" class="guide__actions-main">
              <TButton v-if="index > 0" size="small" variant="outline" @click="prev">
                {{ resolvedLabels.prev }}
              </TButton>
              <TButton v-if="!isLast" size="small" theme="primary" @click="next">
                {{ resolvedLabels.next }}
              </TButton>
              <TButton v-else size="small" theme="primary" @click="finish">
                {{ resolvedLabels.done }}
              </TButton>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, Teleport, Transition, watch } from 'vue'
import { Button as TButton } from 'tdesign-vue-next'
import { CloseIcon } from 'tdesign-icons-vue-next'
import {
  splitTopLevelSelectors,
  type GuidePlacement,
  type SpotlightGuideLabels,
  type SpotlightGuideStep,
} from './spotlightGuide'

const CARD_WIDTH = 340
const GAP = 16
const EDGE = 16
const PAD = 8
const holeRadius = 8
const BACKDROP_COLOR = 'rgba(15, 18, 22, 0.58)'

const props = withDefaults(
  defineProps<{
    active: boolean
    steps: SpotlightGuideStep[]
    resolveStep?: (step: SpotlightGuideStep) => { title: string; desc: string }
    labels?: Partial<SpotlightGuideLabels>
    /** 每步 before 执行后的等待毫秒数 */
    beforeDelayMs?: number
  }>(),
  {
    beforeDelayMs: 280,
  },
)

const emit = defineEmits<{
  'update:active': [value: boolean]
  finish: []
  dismiss: []
  'step-change': [payload: { fromKey?: string; toKey: string; index: number }]
}>()

const defaultLabels: SpotlightGuideLabels = {
  skip: '跳过引导',
  prev: '上一步',
  next: '下一步',
  done: '完成',
  interactHint: '请直接点击高亮区域继续',
  stepOf: (current, total) => current + ' / ' + total,
}
const resolvedLabels = computed(() => ({ ...defaultLabels, ...props.labels }))

const index = ref(0)
const vw = ref(typeof window === 'undefined' ? CARD_WIDTH + 2 * EDGE : window.innerWidth)
const vh = ref(typeof window === 'undefined' ? 0 : window.innerHeight)
const targetRect = ref<DOMRect | null>(null)
const targetEl = ref<HTMLElement | null>(null)
const cardHeight = ref(220)

type HoleRect = { x: number; y: number; width: number; height: number }

const measureNeighborGap = (el: HTMLElement, r: DOMRect) => {
  let above = PAD
  const prev = el.previousElementSibling
  if (prev) {
    above = Math.max(0, r.top - prev.getBoundingClientRect().bottom)
  }

  let below = PAD
  const next = el.nextElementSibling
  if (next) {
    below = Math.max(0, next.getBoundingClientRect().top - r.bottom)
  } else {
    const mb = parseFloat(getComputedStyle(el).marginBottom) || 0
    below = Math.max(0, PAD - mb)
  }

  return { above, below }
}

const computeHighlightHole = (el: HTMLElement, r: DOMRect): HoleRect => {
  const { above, below } = measureNeighborGap(el, r)
  const inset = Math.min(PAD, above, below)

  let x = r.left - inset
  let y = r.top - inset
  let width = r.width + inset * 2
  let height = r.height + inset * 2

  if (x < 0) {
    width += x
    x = 0
  }
  if (y < 0) {
    height += y
    y = 0
  }
  const rightOverflow = x + width - vw.value
  if (rightOverflow > 0) {
    width -= rightOverflow
  }
  const bottomOverflow = y + height - vh.value
  if (bottomOverflow > 0) {
    height -= bottomOverflow
  }

  return { x, y, width, height }
}

const rootRef = ref<HTMLElement | null>(null)
const cardRef = ref<HTMLElement | null>(null)

let retryTimer: ReturnType<typeof setTimeout> | null = null
const cancelRetry = () => {
  if (retryTimer !== null) clearTimeout(retryTimer)
  retryTimer = null
}

const step = computed(() => props.steps[index.value] ?? props.steps[0])
const isLast = computed(() => index.value === props.steps.length - 1)
const stepContent = computed(() => props.resolveStep?.(step.value) ?? {
  title: step.value.title ?? '',
  desc: step.value.desc ?? '',
})

const hole = computed(() => {
  const el = targetEl.value
  const r = targetRect.value
  if (!el || !r) return null
  return computeHighlightHole(el, r)
})

const backdropPieces = computed(() => {
  const h = hole.value
  if (!h) return []
  const w = vw.value
  const v = vh.value
  return [
    { top: '0px', left: '0px', width: `${w}px`, height: `${h.y}px` },
    {
      top: `${h.y + h.height}px`,
      left: '0px',
      width: `${w}px`,
      height: `${Math.max(0, v - h.y - h.height)}px`,
    },
    { top: `${h.y}px`, left: '0px', width: `${h.x}px`, height: `${h.height}px` },
    {
      top: `${h.y}px`,
      left: `${h.x + h.width}px`,
      width: `${Math.max(0, w - h.x - h.width)}px`,
      height: `${h.height}px`,
    },
  ]
})

const holeFrameStyle = computed(() => {
  if (!hole.value) return {}
  return {
    left: `${hole.value.x}px`,
    top: `${hole.value.y}px`,
    width: `${hole.value.width}px`,
    height: `${hole.value.height}px`,
    borderRadius: `${holeRadius}px`,
  }
})

const spotStyle = computed(() => ({
  ...holeFrameStyle.value,
  boxShadow: `0 0 0 9999px ${BACKDROP_COLOR}`,
}))

const overlaps = (
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)

const cardStyle = computed(() => {
  const w = Math.min(CARD_WIDTH, vw.value - EDGE * 2)
  const h = cardHeight.value
  const h0 = hole.value

  if (!h0) {
    return {
      width: `${w}px`,
      left: `${(vw.value - w) / 2}px`,
      top: `${Math.max(EDGE, vh.value * 0.32 - h / 2)}px`,
    }
  }

  const holeBox = { left: h0.x, top: h0.y, right: h0.x + h0.width, bottom: h0.y + h0.height }
  const order: GuidePlacement[] = (() => {
    const pref = step.value.placement ?? 'right'
    const all: GuidePlacement[] = ['right', 'left', 'bottom', 'top']
    return [pref, ...all.filter((p) => p !== pref)]
  })()

  const candidates: Record<GuidePlacement, { left: number; top: number }> = {
    right: { left: holeBox.right + GAP, top: h0.y + h0.height / 2 - h / 2 },
    left: { left: holeBox.left - w - GAP, top: h0.y + h0.height / 2 - h / 2 },
    bottom: { left: h0.x + h0.width / 2 - w / 2, top: holeBox.bottom + GAP },
    top: { left: h0.x + h0.width / 2 - w / 2, top: holeBox.top - h - GAP },
  }

  for (const place of order) {
    const c = candidates[place]
    const left = Math.min(Math.max(EDGE, c.left), vw.value - w - EDGE)
    const top = Math.min(Math.max(EDGE, c.top), vh.value - h - EDGE)
    const cardBox = { left, top, right: left + w, bottom: top + h }
    if (!overlaps(cardBox, holeBox)) {
      return { width: `${w}px`, left: `${left}px`, top: `${top}px` }
    }
  }

  const left = Math.min(Math.max(EDGE, (vw.value - w) / 2), vw.value - w - EDGE)
  const top = Math.min(Math.max(EDGE, holeBox.bottom + GAP), vh.value - h - EDGE)
  return { width: `${w}px`, left: `${left}px`, top: `${top}px` }
})

const queryTarget = (selector?: string): HTMLElement | null => {
  if (!selector) return null
  // 按顶层逗号依次尝试候选目标，保持声明顺序优先，同时完整保留伪类、属性引号与转义中的逗号。
  for (const part of splitTopLevelSelectors(selector)) {
    for (const el of document.querySelectorAll<HTMLElement>(part)) {
      const r = el.getBoundingClientRect()
      if (r.width > 2 && r.height > 2) return el
    }
  }
  return null
}

const measureCard = async () => {
  await nextTick()
  if (cardRef.value) cardHeight.value = cardRef.value.offsetHeight
}

const locate = async (retry = 0) => {
  if (typeof window === 'undefined' || !step.value) return
  cancelRetry()
  vw.value = window.innerWidth
  vh.value = window.innerHeight

  const cur = step.value
  if (!cur.target) {
    targetEl.value = null
    targetRect.value = null
    await measureCard()
    return
  }

  const el = queryTarget(cur.target)
  if (!el) {
    targetEl.value = null
    targetRect.value = null
    if (retry < 12) {
      retryTimer = setTimeout(() => locate(retry + 1), 120)
      return
    }
    if (cur.optional) {
      if (isLast.value) finish()
      else next()
      return
    }
    await measureCard()
    return
  }

  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  targetEl.value = el
  targetRect.value = el.getBoundingClientRect()
  await measureCard()
}

const goTo = async (i: number) => {
  if (i < 0 || i >= props.steps.length) return
  cancelRetry()
  const fromKey = props.steps[index.value]?.key
  index.value = i
  emit('step-change', { fromKey, toKey: step.value.key, index: i })
  const { before } = step.value
  await before?.()
  const delay = before ? props.beforeDelayMs : 0
  if (delay > 0) {
    await new Promise((r) => setTimeout(r, delay))
  }
  if (!props.active || i !== index.value || !rootRef.value) return
  await locate()
  await nextTick()
  rootRef.value?.focus()
}

const next = () => goTo(index.value + 1)
const prev = () => goTo(index.value - 1)

const close = () => {
  cancelRetry()
  emit('update:active', false)
  targetEl.value = null
  targetRect.value = null
}

const finish = () => {
  emit('finish')
  close()
}

const dismiss = () => {
  emit('dismiss')
  finish()
}

const onViewportChange = () => {
  if (!props.active) return
  locate()
}

// 调用公开方法触发 v-model 回写时，避免重复执行首步的 before。
let opening = false
const open = async () => {
  opening = true
  index.value = 0
  emit('update:active', true)
  await nextTick()
  opening = false
  await goTo(0)
}

onMounted(() => {
  if (props.active && typeof window !== 'undefined') goTo(0)
})

watch(
  () => props.active,
  (active, previous, onCleanup) => {
    if (!active) return
    if (previous === false && !opening) open()
    if (typeof window === 'undefined') return
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    onCleanup(() => {
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
      cancelRetry()
    })
  },
  { immediate: true },
)

defineExpose({ open, close })
</script>

<style scoped>
.guide {
  position: fixed;
  inset: 0;
  z-index: 5000;
  outline: none;
  pointer-events: none;
}

.guide__backdrop {
  position: fixed;
  pointer-events: auto;
  background: rgba(15, 18, 22, 0.58);
  transition:
    top 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    left 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    width 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    height 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}

.guide__backdrop--full {
  inset: 0;
}

.guide__backdrop--hit {
  background: transparent;
}

.guide__spot {
  position: fixed;
  box-sizing: border-box;
  pointer-events: none;
  background: transparent;
  transition:
    top 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    left 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    width 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    height 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    border-radius 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}

.guide__ring {
  position: fixed;
  box-sizing: border-box;
  pointer-events: none;
  border: 2px solid var(--wb-color-primary);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--wb-color-primary) 18%, transparent);
  transition:
    top 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    left 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    width 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    height 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}

.guide__card {
  position: fixed;
  box-sizing: border-box;
  z-index: 1;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 18px 14px;
  border-radius: 14px;
  background: var(--wb-surface-panel);
  border: 1px solid var(--wb-border-default);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.18);
  color: var(--wb-text-primary);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  transition:
    top 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    left 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}

.guide__card--center {
  max-width: calc(100vw - 32px);
}

.guide__close {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--wb-radius-md);
  background: transparent;
  color: var(--wb-text-secondary);
  cursor: pointer;
}

@media (hover: hover) {
  .guide__close:hover {
    background: var(--wb-surface-panel-hover);
    color: var(--wb-text-primary);
  }
}

.guide__progress {
  display: flex;
  gap: 5px;
}

.guide__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--wb-surface-component);
  transition: width var(--wb-motion-base) ease, background var(--wb-motion-base) ease;
}

.guide__dot.is-active {
  width: 16px;
  border-radius: var(--wb-radius-round);
  background: var(--wb-color-primary);
}

.guide__dot.is-done {
  background: color-mix(in srgb, var(--wb-color-primary) 40%, transparent);
}

.guide__step-label {
  margin: 6px 0 0;
  font-size: var(--wb-text-xs);
  color: var(--wb-text-muted);
}

.guide__title {
  margin: 0;
  padding-right: 24px;
  font-size: var(--wb-text-2xl);
  font-weight: var(--wb-weight-title);
  line-height: 26px;
}

.guide__desc {
  margin: 0;
  font-size: var(--wb-text-md);
  line-height: 22px;
  color: var(--wb-text-secondary);
}

.guide__interact-hint {
  margin: 0;
  font-size: var(--wb-text-sm);
  line-height: 20px;
  color: var(--wb-color-primary);
  font-weight: var(--wb-weight-card);
}

.guide__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--wb-border-default);
}

.guide__skip {
  border: none;
  background: transparent;
  padding: 0;
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
  cursor: pointer;
}

@media (hover: hover) {
  .guide__skip:hover {
    color: var(--wb-text-secondary);
  }
}

.guide__actions-main {
  display: flex;
  gap: 8px;
}

.guide-fade-enter-active,
.guide-fade-leave-active {
  transition: opacity var(--wb-motion-base) ease;
}

.guide-fade-enter-from,
.guide-fade-leave-to {
  opacity: 0;
}

@media (max-width: 720px) {
  .guide__card {
    left: 16px !important;
    right: 16px;
    width: auto !important;
    top: auto !important;
    bottom: 16px;
    max-height: 56vh;
  }
}

@media (prefers-reduced-motion: reduce) {
  .guide__backdrop,
  .guide__spot,
  .guide__ring,
  .guide__card,
  .guide__dot,
  .guide-fade-enter-active,
  .guide-fade-leave-active {
    transition: none;
  }
}
</style>
