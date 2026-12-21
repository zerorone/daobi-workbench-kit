<template>
  <button
    type="button"
    :class="['cmdk-item', { 'cmdk-item--selected': selected }]"
    :data-cmdk-index="index"
    @click="$emit('primary')"
    @mousemove="$emit('hover', index)"
  >
    <div class="cmdk-item__icon">
      <slot name="icon">
        <TIcon :name="iconName" size="14px" :load-default-icons="false" />
      </slot>
    </div>
    <div class="cmdk-item__body">
      <div class="cmdk-item__title">
        <slot name="title">
          <span>{{ title }}</span>
        </slot>
        <span v-if="badge" :class="['cmdk-item__badge', `cmdk-item__badge--${badgeVariant || 'default'}`]">
          {{ badge }}
        </span>
        <span v-if="score != null" class="cmdk-item__score">{{ (score * 100).toFixed(0) }}%</span>
      </div>
      <div v-if="$slots.subtitle || subtitle" class="cmdk-item__subtitle">
        <slot name="subtitle">
          <span>{{ subtitle }}</span>
        </slot>
      </div>
    </div>
    <div class="cmdk-item__actions">
      <slot name="actions" />
      <span v-if="shortcut" class="cmdk-item__shortcut">
        <kbd>⌘</kbd><kbd>{{ shortcut }}</kbd>
      </span>
    </div>
  </button>
</template>

<script setup lang="ts">
import { Icon as TIcon } from 'tdesign-icons-vue-next'

defineProps<{
  index: number
  selected?: boolean
  iconName?: string
  title?: string
  subtitle?: string
  badge?: string
  badgeVariant?: 'vector' | 'keyword' | 'default'
  score?: number
  shortcut?: number | string
}>()

defineEmits<{
  (e: 'primary'): void
  (e: 'hover', index: number): void
}>()
</script>

<style scoped>
.cmdk-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: var(--wb-space-2) var(--wb-space-3);
  border-radius: var(--wb-radius-md);
  border: none;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  text-align: left;
  font: inherit;
  color: var(--wb-text-primary);
  transition: background-color var(--wb-motion-instant) ease-out;
}

.cmdk-item--selected {
  background: var(--wb-surface-secondary);
}

.cmdk-item__icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--wb-text-secondary);
  margin-top: 2px;
}

.cmdk-item__body {
  flex: 1;
  min-width: 0;
}

.cmdk-item__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--wb-text-sm);
  font-weight: var(--wb-weight-card);
  line-height: 20px;
  white-space: nowrap;
  overflow: hidden;
}

.cmdk-item__title > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
}

.cmdk-item__badge {
  font-size: var(--wb-text-2xs);
  padding: 1px 5px;
  border-radius: 3px;
  font-weight: var(--wb-weight-card);
  flex-shrink: 0;
  line-height: 1.4;
}

.cmdk-item__badge--vector {
  background: color-mix(in srgb, var(--wb-color-primary) 10%, transparent);
  color: var(--wb-color-primary);
}

.cmdk-item__badge--keyword {
  background: color-mix(in srgb, var(--wb-color-warning) 10%, transparent);
  color: var(--wb-color-warning);
}

.cmdk-item__badge--default {
  background: var(--wb-surface-secondary);
  color: var(--wb-text-secondary);
}

.cmdk-item__score {
  margin-left: auto;
  font-size: var(--wb-text-badge);
  color: var(--wb-text-muted);
  flex-shrink: 0;
}

.cmdk-item__subtitle {
  margin-top: 2px;
  font-size: var(--wb-text-xs);
  line-height: 18px;
  color: var(--wb-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-word;
}

.cmdk-item__actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}

.cmdk-item__shortcut {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--wb-text-2xs);
  color: var(--wb-text-muted);
  opacity: 0.55;
  transition: opacity var(--wb-motion-instant) ease-out;
}

.cmdk-item__shortcut kbd {
  display: inline-block;
  padding: 0 4px;
  min-width: 14px;
  font-family: inherit;
  line-height: 14px;
  text-align: center;
  background: var(--wb-surface-secondary);
  border: 1px solid var(--wb-border-default);
  border-radius: 3px;
  color: var(--wb-text-secondary);
}

.cmdk-item--selected .cmdk-item__shortcut {
  opacity: 1;
}

:deep(.search-highlight) {
  background: color-mix(in srgb, var(--wb-color-warning) 35%, transparent);
  color: inherit;
  padding: 0 1px;
  border-radius: 2px;
}
</style>
