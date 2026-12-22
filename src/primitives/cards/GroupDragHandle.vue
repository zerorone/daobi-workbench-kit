<script setup lang="ts">
defineProps<{
  label: string
  title: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  start: [event: DragEvent]
  end: []
  move: [direction: -1 | 1]
}>()

const DOTS: ReadonlyArray<readonly [number, number]> = [
  [4, 4], [10, 4], [4, 9], [10, 9], [4, 14], [10, 14],
]
</script>

<template>
  <button
    type="button"
    class="group-drag-handle"
    :draggable="!disabled"
    :disabled="disabled"
    :aria-label="label"
    :title="title"
    @click.stop
    @dragstart.stop="emit('start', $event)"
    @dragend.stop="emit('end')"
    @keydown.alt.up.prevent.stop="emit('move', -1)"
    @keydown.alt.down.prevent.stop="emit('move', 1)"
  >
    <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">
      <circle v-for="(point, i) in DOTS" :key="i" :cx="point[0]" :cy="point[1]" r="1.2" />
    </svg>
  </button>
</template>

<style scoped>
.group-drag-handle {
  display: inline-flex;
  flex: 0 0 24px;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--wb-radius-sm);
  background: transparent;
  color: var(--wb-text-secondary);
  cursor: grab;
  touch-action: auto;
}

.group-drag-handle:hover:not(:disabled) {
  color: var(--wb-color-primary);
  background: var(--wb-surface-panel-hover);
}

.group-drag-handle:active:not(:disabled) {
  cursor: grabbing;
}

.group-drag-handle:focus-visible {
  outline: 2px solid var(--wb-color-primary);
  outline-offset: -2px;
}

.group-drag-handle:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (pointer: coarse) {
  .group-drag-handle {
    width: 32px;
    flex-basis: 32px;
    min-height: 44px;
  }
}
</style>
