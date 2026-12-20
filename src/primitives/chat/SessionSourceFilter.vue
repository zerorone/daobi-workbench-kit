<template>
  <div class="session-source-filter" :class="{
    'session-source-filter--inline': inline,
    'session-source-filter--emphasized': emphasized,
  }">
    <button ref="triggerRef" type="button" class="session-source-filter__trigger" :aria-expanded="open"
      aria-haspopup="listbox" @click.stop="toggleOpen">
      <span class="session-source-filter__leading">
        <img v-if="currentOption?.logo" :src="currentOption.logo" :alt="currentOption.label"
          class="session-source-filter__logo" />
        <component v-else :is="iconFor(currentOption)" class="session-source-filter__icon" size="14px" />
        <span class="session-source-filter__label" :title="currentOption?.label">{{ currentOption?.label }}</span>
      </span>
      <ChevronDownIcon class="session-source-filter__chevron"
        :class="{ 'session-source-filter__chevron--open': open }" :size="inline ? '10px' : '12px'" />
    </button>
    <Teleport to="body">
      <div v-if="open" ref="panelRef" class="session-source-filter__panel" role="listbox" :style="panelStyle" @click.stop>
        <button v-for="item in sources" :key="item.value" type="button" class="session-source-filter__option"
          :class="{ 'session-source-filter__option--active': item.value === current }" role="option"
          :aria-selected="item.value === current" @click="handleSelect(item.value)">
          <span class="session-source-filter__option-leading">
            <img v-if="item.logo" :src="item.logo" :alt="item.label" class="session-source-filter__logo" />
            <component v-else :is="iconFor(item)" class="session-source-filter__icon" size="14px" />
            <span class="session-source-filter__option-label" :title="item.label">{{ item.label }}</span>
          </span>
          <CheckIcon
            class="session-source-filter__check"
            :class="{ 'session-source-filter__check--visible': item.value === current }"
            size="13px"
          />
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { ChatIcon, ServerIcon, CodeIcon, LinkIcon, ChevronDownIcon, CheckIcon } from 'tdesign-icons-vue-next'
import { DEFAULT_SESSION_BUCKET_KEY, type SessionSourceOption } from './sessionSidebarSourceFilter'

const props = defineProps<{
  sources: SessionSourceOption[]
  current: string
  /** 列表顶部的紧凑触发器 */
  inline?: boolean
  /** 非默认来源时始终显示（便于切回网页对话） */
  emphasized?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', value: string): void
}>()

const PANEL_GAP = 4
const VIEWPORT_MARGIN = 8

const open = ref(false)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})

const currentOption = computed(() =>
  props.sources.find((item) => item.value === props.current) ?? props.sources[0],
)

const iconFor = (item?: SessionSourceOption) => {
  if (!item || item.value === DEFAULT_SESSION_BUCKET_KEY) return ChatIcon
  if (item.value === 'api') return ServerIcon
  if (item.value.startsWith('embed:')) return CodeIcon
  return LinkIcon
}

const updatePanelPosition = (): void => {
  const trigger = triggerRef.value
  const panel = panelRef.value
  if (!trigger || !panel) return
  const rect = trigger.getBoundingClientRect()
  // 等浮层挂载后按真实宽度对齐，短触发器靠左时也能完整显示选项。
  const minWidth = Math.min(Math.max(rect.width, 108), window.innerWidth - VIEWPORT_MARGIN * 2)
  const panelWidth = Math.max(panel.getBoundingClientRect().width, props.inline ? 0 : minWidth)
  const preferredLeft = props.inline ? rect.right - panelWidth : rect.left
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(preferredLeft, window.innerWidth - panelWidth - VIEWPORT_MARGIN),
  )
  panelStyle.value = {
    top: `${rect.bottom + PANEL_GAP}px`,
    left: `${left}px`,
    minWidth: props.inline ? '' : `${minWidth}px`,
  }
}

const removeListeners = (): void => {
  if (typeof document === 'undefined') return
  document.removeEventListener('click', close)
  window.removeEventListener('resize', close)
  window.removeEventListener('scroll', close, true)
}

const close = (): void => {
  open.value = false
  removeListeners()
}

const toggleOpen = (): void => {
  if (open.value) {
    close()
    return
  }
  panelStyle.value = {}
  open.value = true
  nextTick(() => {
    if (!open.value || !triggerRef.value) return
    updatePanelPosition()
    document.addEventListener('click', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
  })
}

const handleSelect = (value: string): void => {
  close()
  if (value === props.current) return
  emit('select', value)
}

onBeforeUnmount(removeListeners)
</script>

<style scoped>
.session-source-filter {
  padding: 2px 0 6px;
}

.session-source-filter--inline {
  padding: 0;
  min-width: 0;
  max-width: 100%;
}

.session-source-filter--inline .session-source-filter__leading {
  gap: 4px;
  flex: 0 1 auto;
}

.session-source-filter__trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  padding: 4px 10px 4px 14px;
  border: 0;
  border-radius: var(--wb-radius-control-sm);
  background: transparent;
  color: var(--wb-text-secondary);
  cursor: pointer;
  transition: background var(--wb-motion-fast) ease, color var(--wb-motion-fast) ease;
  font-family: var(--wb-font-family);
  text-align: left;
}

.session-source-filter__trigger[aria-expanded='true'] {
  background: var(--wb-surface-panel-hover);
  color: var(--wb-text-primary);
}

@media (hover: hover) {
  .session-source-filter__trigger:hover {
    background: var(--wb-surface-panel-hover);
    color: var(--wb-text-primary);
  }
}

.session-source-filter--inline .session-source-filter__trigger {
  width: auto;
  max-width: 100%;
  min-height: 0;
  gap: 2px;
  padding: 0;
  border-radius: 0;
  color: var(--wb-text-disabled);
  justify-content: flex-end;
}

.session-source-filter--inline .session-source-filter__trigger[aria-expanded='true'] {
  background: transparent;
  color: var(--wb-text-muted);
}

@media (hover: hover) {
  .session-source-filter--inline .session-source-filter__trigger:hover {
    background: transparent;
    color: var(--wb-text-muted);
  }
}

.session-source-filter__leading,
.session-source-filter__option-leading {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1 1 auto;
}

.session-source-filter__label,
.session-source-filter__option-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--wb-text-xs);
  font-weight: var(--wb-weight-card);
  line-height: 18px;
  letter-spacing: 0.01em;
}

.session-source-filter--inline .session-source-filter__label {
  font-size: var(--wb-text-badge);
  font-weight: var(--wb-weight-title);
  line-height: 16px;
  color: inherit;
}

.session-source-filter__logo {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  object-fit: contain;
  opacity: 0.82;
}

.session-source-filter--inline .session-source-filter__logo {
  width: 12px;
  height: 12px;
  opacity: 0.7;
}

.session-source-filter__icon {
  flex: 0 0 auto;
  color: var(--wb-text-muted);
}

.session-source-filter--inline .session-source-filter__icon {
  font-size: var(--wb-text-xs) !important;
  color: var(--wb-text-disabled);
}

.session-source-filter__chevron {
  flex: 0 0 auto;
  color: var(--wb-text-muted);
  transition: transform 0.18s ease, color var(--wb-motion-fast) ease;
}

.session-source-filter__chevron--open {
  transform: rotate(180deg);
  color: var(--wb-text-secondary);
}

.session-source-filter--inline .session-source-filter__chevron {
  color: var(--wb-text-disabled);
  opacity: 0.85;
  font-size: var(--wb-text-2xs) !important;
}

.session-source-filter__panel {
  position: fixed;
  box-sizing: border-box;
  z-index: 3000;
  width: max-content;
  min-width: 108px;
  max-width: min(200px, calc(100vw - 16px));
  padding: 4px;
  border: 1px solid var(--wb-border-default);
  border-radius: var(--wb-radius-md);
  background: var(--wb-surface-panel);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.05), 0 0 1px rgba(0, 0, 0, 0.04);
}

.session-source-filter__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--wb-radius-sm);
  background: transparent;
  color: var(--wb-text-primary);
  cursor: pointer;
  transition: background var(--wb-motion-fast) ease, color var(--wb-motion-fast) ease;
  font-family: var(--wb-font-family);
  text-align: left;
  white-space: nowrap;
}

@media (hover: hover) {
  .session-source-filter__option:hover {
    background: var(--wb-surface-panel-hover);
  }
}

.session-source-filter__option--active {
  background: var(--wb-surface-secondary);
  color: var(--wb-color-primary);
}

.session-source-filter__option--active .session-source-filter__icon {
  color: var(--wb-color-primary);
}

.session-source-filter__option--active .session-source-filter__logo {
  opacity: 0.92;
  filter: none;
}

.session-source-filter__option-label {
  font-size: var(--wb-text-md);
  font-weight: var(--wb-weight-body);
  line-height: 20px;
  letter-spacing: normal;
}

.session-source-filter__check {
  flex: 0 0 13px;
  width: 13px;
  margin-left: 2px;
  color: var(--wb-color-primary);
  font-size: var(--wb-text-xs) !important;
  visibility: hidden;
}

.session-source-filter__check--visible {
  visibility: visible;
}

@media (prefers-reduced-motion: reduce) {
  .session-source-filter__trigger,
  .session-source-filter__chevron,
  .session-source-filter__option {
    transition: none;
  }
}
</style>
