<template>
  <div class="deep-think">
    <button type="button" class="think-header" :disabled="deepSession?.thinking" :aria-expanded="expanded"
      @click="folded = !folded">
      <span v-if="deepSession?.thinking" class="thinking-status">
        <span class="thinking-indicator" aria-hidden="true">
          <span class="thinking-dot indicator-dot"></span>
          <span class="indicator-ring"></span>
        </span>
        <span class="thinking-text">{{ labels.thinking }}</span>
      </span>
      <span v-else class="done-status">
        <slot name="done-icon">
          <svg class="done-icon" viewBox="0 0 16 16" fill="currentColor" :aria-label="labels.completedAlt"
            :role="labels.completedAlt ? 'img' : undefined" :aria-hidden="!labels.completedAlt">
            <path fill-rule="evenodd" d="M8 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm-1-4 5-5-1-1-4 4-2-2-1 1 3 3Z" />
          </svg>
        </slot>
        <span class="done-text">{{ labels.completed }}</span>
      </span>
      <TIcon :name="expanded ? 'chevron-up' : 'chevron-down'" class="toggle-icon" :load-default-icons="false" />
    </button>
    <div v-show="expanded" class="think-content">
      <div ref="content" class="content-inner">{{ deepSession?.thinkContent }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Icon as TIcon } from 'tdesign-icons-vue-next'

export interface DeepThinkSession {
  thinking?: boolean
  thinkContent?: string
}

export interface DeepThinkLabels {
  thinking: string
  completed: string
  completedAlt?: string
}

const props = defineProps<{
  deepSession?: DeepThinkSession
  labels: DeepThinkLabels
}>()

const folded = ref(props.deepSession?.thinking === false)
const expanded = computed(() => !!props.deepSession?.thinking || !folded.value)
const content = ref<HTMLDivElement>()

watch(() => props.deepSession?.thinking, thinking => {
  if (thinking === false) folded.value = true
})

// 等本次流式内容实际写入后再量取滚动高度。
watch(() => props.deepSession?.thinkContent, () => {
  if (props.deepSession?.thinking && content.value) content.value.scrollTop = content.value.scrollHeight
}, { flush: 'post' })
</script>

<style scoped>
.deep-think {
  display: flex;
  flex-direction: column;
  width: 100%;
  box-sizing: border-box;
  margin: -8px 0 10px;
  overflow: hidden;
  border-radius: var(--wb-radius-md);
  background-color: var(--wb-surface-panel);
  border: .5px solid var(--wb-border-default);
  box-shadow: 0 2px 4px color-mix(in srgb, var(--wb-color-primary) 8%, transparent);
  font-size: var(--wb-text-xs);
  transition: border-color var(--wb-motion-base) ease, box-shadow var(--wb-motion-base) ease, background-color var(--wb-motion-base) ease;
}

.think-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 14px;
  border: 0;
  background: transparent;
  color: var(--wb-text-primary);
  font: inherit;
  font-weight: var(--wb-weight-card);
  cursor: pointer;
  user-select: none;
}

.think-header:disabled { cursor: default; }
@media (hover: hover) {
  .think-header:enabled:hover { background-color: color-mix(in srgb, var(--wb-color-primary) 4%, transparent); }
}

.thinking-status,
.done-status {
  display: flex;
  align-items: center;
  gap: var(--wb-space-2);
  white-space: nowrap;
}

.thinking-indicator,
.done-icon {
  width: 16px;
  height: 16px;
}

.thinking-indicator {
  position: relative;
  display: grid;
  place-items: center;
}

.thinking-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--wb-color-primary);
  animation: pulse-dot 1.8s ease-in-out infinite;
}

.indicator-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px solid var(--wb-color-primary);
  opacity: 0;
  animation: pulse-ring 1.8s ease-out infinite;
}

.done-icon { color: var(--wb-color-success); }
.toggle-icon { font-size: var(--wb-text-md); color: var(--wb-color-primary); }
.think-content { border-top: 1px solid var(--wb-surface-secondary); }

.content-inner {
  padding: var(--wb-space-2) 14px;
  font-size: var(--wb-text-sm);
  line-height: 1.6;
  color: var(--wb-text-secondary);
  max-height: 200px;
  overflow-y: auto;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.content-inner::-webkit-scrollbar { width: 4px; }
.content-inner::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--wb-text-primary) 14%, transparent);
  border-radius: 2px;
}

@keyframes pulse-dot {
  0%, 100% { transform: scale(.85); opacity: .6; }
  50% { transform: scale(1.1); opacity: 1; }
}

@keyframes pulse-ring {
  from { transform: scale(.5); opacity: .6; }
  to { transform: scale(1.2); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .thinking-dot, .indicator-ring { animation: none; }
  .deep-think { transition: none; }
}
</style>
