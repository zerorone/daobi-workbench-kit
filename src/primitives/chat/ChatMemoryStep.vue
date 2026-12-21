<template>
  <div
    class="chat-memory-step"
    :class="variant === 'root'
      ? 'memory-root'
      : ['tree-child', 'memory-step', { 'tree-child-last': isLast }]"
  >
    <div
      class="memory-header"
      role="button"
      tabindex="0"
      :aria-expanded="expanded"
      @click="emit('toggle')"
      @keydown.enter.prevent="emit('toggle')"
      @keydown.space.prevent="emit('toggle')"
    >
      <TIcon :load-default-icons="false" v-if="variant !== 'root'" class="memory-icon" name="bookmark" />
      <span class="memory-name">{{ labels.summary(memories.length) }}</span>
      <TIcon :load-default-icons="false" class="memory-chevron" :name="expanded ? 'chevron-down' : 'chevron-right'" />
    </div>

    <div v-if="expanded" class="memory-detail-content">
      <div v-for="memory in memories" :key="memory.id" class="memory-row">
        <span class="memory-kind">{{ labels.kindLabel(memory.kind) }}</span>
        <span class="memory-text">{{ memory.content }}</span>
        <button
          type="button"
          class="memory-forget"
          :disabled="forgettingId === memory.id"
          :title="labels.forgetTitle"
          @click.stop="emit('forget', memory.id)"
        >
          <TIcon :load-default-icons="false" name="delete" />
        </button>
      </div>
      <p class="memory-hint">{{ labels.hint }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Icon as TIcon } from 'tdesign-icons-vue-next'

export interface ChatMemoryItem {
  id: string
  kind: string
  content: string
}

export interface ChatMemoryStepLabels {
  summary: (count: number) => string
  forgetTitle: string
  hint: string
  kindLabel: (kind: string) => string
}

withDefaults(defineProps<{
  memories: ChatMemoryItem[]
  labels: ChatMemoryStepLabels
  expanded?: boolean
  variant?: 'step' | 'root'
  isLast?: boolean
  forgettingId?: string | null
}>(), { expanded: false, variant: 'step', isLast: false, forgettingId: null })

const emit = defineEmits<{
  (event: 'toggle'): void
  (event: 'forget', id: string): void
}>()
</script>

<style scoped>
.memory-header {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--wb-space-3);
  min-height: 24px;
  cursor: pointer;
  user-select: none;
}

.memory-header:focus-visible {
  outline: 1px solid var(--wb-border-default);
}

.memory-header:focus-visible .memory-name { color: var(--wb-text-primary); }

/* 宿主时间线在单根节点上为图标预留 42px 左内边距。 */
.memory-icon {
  position: absolute;
  left: -42px;
  top: 3px;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--wb-text-muted);
}

.memory-name {
  font-size: var(--wb-text-md);
  line-height: 1.55;
  font-weight: var(--wb-weight-body);
  color: var(--wb-text-secondary);
  overflow-wrap: anywhere;
}

.memory-chevron {
  flex-shrink: 0;
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
}

.memory-root { margin: 0; }
.memory-root .memory-header { gap: 6px; min-height: 22px; line-height: 22px; }
.memory-root .memory-chevron { font-size: var(--wb-text-md); color: currentColor; }

.memory-detail-content {
  width: 100%;
  margin-top: var(--wb-space-1);
  font-size: var(--wb-text-sm);
  line-height: 1.55;
  color: var(--wb-text-secondary);
}

.memory-row {
  display: flex;
  width: 100%;
  align-items: baseline;
  gap: var(--wb-space-2);
  padding: 2px 0;
}

.memory-kind {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 3px;
  background: var(--wb-surface-secondary);
  color: var(--wb-text-muted);
  font-size: var(--wb-text-xs);
  line-height: 18px;
}

.memory-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }

.memory-forget {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--wb-text-muted);
  font-size: var(--wb-text-sm);
  line-height: 1;
  cursor: pointer;
  transition: opacity var(--wb-motion-fast) ease, color var(--wb-motion-fast) ease;
}

.memory-forget:focus-visible { color: var(--wb-color-danger); }
.memory-forget:disabled { cursor: default; opacity: .5; }

@media (hover: hover) {
  .memory-root .memory-header:hover .memory-name { color: var(--wb-text-primary); }
  .memory-row:not(:hover) .memory-forget:enabled:not(:focus-visible) { opacity: 0; }
  .memory-forget:enabled:hover { color: var(--wb-color-danger); }
}

.memory-hint { margin: 6px 0 0; color: var(--wb-text-muted); }

@media (prefers-reduced-motion: reduce) {
  .memory-forget { transition: none; }
}
</style>
