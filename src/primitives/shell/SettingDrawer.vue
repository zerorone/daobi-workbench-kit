<template>
  <teleport to="body">
    <div v-if="drawerVisible && resizable && !maximized" class="setting-drawer-resize-handle"
      :class="{ 'setting-drawer-resize-handle--active': drawerResizing }"
      :style="{ right: effectiveWidth, zIndex: zIndex + 1, '--setting-drawer-travel': effectiveWidth }"
      role="separator" aria-orientation="vertical" @mousedown.prevent="onResizeStart">
      <div class="setting-drawer-resize-line" />
    </div>
  </teleport>
  <TDrawer v-model:visible="drawerVisible" v-bind="drawerPassthroughAttrs" :size="effectiveWidth" :z-index="zIndex" placement="right"
    attach="body" destroy-on-close :footer="!hideFooter"
    :class="drawerClass" @before-close="blurActiveElementBeforeClose">
    <template #header>
      <div class="setting-drawer__header-block">
        <div class="setting-drawer__header">
          <div v-if="$slots.headerIcon || icon" class="setting-drawer__header-icon">
            <slot name="headerIcon">
              <TIcon v-if="icon" :name="icon" :load-default-icons="false" />
            </slot>
          </div>
          <div class="setting-drawer__header-text">
            <div class="setting-drawer__title">{{ title }}</div>
            <div v-if="description || $slots.subtitle" class="setting-drawer__subtitle">
              <slot name="subtitle">{{ description }}</slot>
            </div>
          </div>
          <div class="setting-drawer__header-tools">
            <div :id="headerActionsId" class="setting-drawer__header-actions"><slot name="header-actions" /></div>
            <TTooltip v-if="maximizable" :content="maximizeLabel" placement="bottom">
              <button
                type="button"
                class="setting-drawer__maximize"
                :aria-label="maximizeLabel"
                :aria-pressed="maximized"
                @click="maximized = !maximized"
              >
                <FullscreenExitIcon v-if="maximized" />
                <FullscreenIcon v-else />
              </button>
            </TTooltip>
          </div>
        </div>
        <div v-if="$slots['header-extra']" class="setting-drawer__header-extra">
          <slot name="header-extra" />
        </div>
      </div>
    </template>

    <div class="setting-drawer__body">
      <slot />
    </div>
    <template v-if="!hideFooter" #footer>
      <div v-if="$slots['footer-extra']" class="setting-drawer__footer-extra">
        <slot name="footer-extra" />
      </div>
      <div class="setting-drawer__footer">
        <div class="setting-drawer__footer-left">
          <slot name="footer-left" />
        </div>
        <div class="setting-drawer__footer-right">
          <slot name="footer-right">
            <TButton theme="default" variant="outline" :disabled="cancelDisabled" @click="handleCancel">
              {{ cancelText || mergedLabels.cancel }}
            </TButton>
            <TButton theme="primary" :loading="confirmLoading" :disabled="confirmDisabled" @click="handleConfirm">
              {{ confirmText || mergedLabels.save }}
            </TButton>
          </slot>
        </div>
      </div>
    </template>
  </TDrawer>
</template>

<script lang="ts">
import type { InjectionKey, MaybeRefOrGetter } from 'vue'

export interface SettingDrawerLabels {
  fullscreen: string
  exitFullscreen: string
  cancel: string
  save: string
}

export const SETTING_DRAWER_HEADER_ACTIONS_ID: InjectionKey<string> = Symbol('settingDrawerHeaderActionsId')
export const SETTING_DRAWER_DEFAULT_LABELS: InjectionKey<MaybeRefOrGetter<Partial<SettingDrawerLabels>>> =
  Symbol('settingDrawerDefaultLabels')

const defaultLabels: SettingDrawerLabels = {
  fullscreen: '全屏',
  exitFullscreen: '退出全屏',
  cancel: '取消',
  save: '保存',
}
</script>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, provide, ref, toValue, useAttrs, useId, watch } from 'vue'
import { Drawer as TDrawer, Button as TButton, Tooltip as TTooltip, Icon as TIcon } from 'tdesign-vue-next'
import { FullscreenIcon, FullscreenExitIcon } from 'tdesign-icons-vue-next'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  labels?: Partial<SettingDrawerLabels>
  visible: boolean
  title: string
  description?: string
  /** 图标名称由宿主已注册的本地 SVG 图标集解析。 */
  icon?: string
  width?: string
  resizable?: boolean
  minWidth?: number
  maxWidth?: number
  maximizable?: boolean
  storageKey?: string
  confirmLoading?: boolean
  cancelDisabled?: boolean
  confirmDisabled?: boolean
  confirmText?: string
  cancelText?: string
  hideFooter?: boolean
  zIndex?: number
}>(), {
  description: '',
  icon: '',
  width: '560px',
  resizable: true,
  minWidth: 480,
  maxWidth: 1200,
  maximizable: false,
  storageKey: '',
  confirmLoading: false,
  cancelDisabled: false,
  confirmDisabled: false,
  confirmText: '',
  cancelText: '',
  hideFooter: false,
  zIndex: 2500,
})

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()

const injectedLabels = inject(SETTING_DRAWER_DEFAULT_LABELS, undefined)
const mergedLabels = computed(() => ({ ...defaultLabels, ...toValue(injectedLabels), ...props.labels }))
const attrs = useAttrs()
const headerActionsId = `sdha${useId().replace(/\W/g, '')}`
provide(SETTING_DRAWER_HEADER_ACTIONS_ID, `#${headerActionsId}`)

const drawerPassthroughAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})

const drawerVisible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
})

const resolvedStorageKey = computed(
  () => props.storageKey || `setting-drawer:width:${props.title || 'default'}`
)

const viewportWidth = ref(
  typeof window === 'undefined' ? props.maxWidth : window.innerWidth,
)

const clampWidth = (n: number) => {
  const cap = Math.min(props.maxWidth, viewportWidth.value)
  const floor = Math.min(props.minWidth, cap)
  return Math.max(floor, Math.min(cap, Math.round(n)))
}

const parseWidthToPx = (width: string) => {
  const n = parseInt(width, 10)
  return Number.isFinite(n) ? n : 560
}

const loadStoredWidth = (): number | null => {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(resolvedStorageKey.value)
    if (!raw) return null
    const n = Number(raw)
    if (!Number.isFinite(n)) return null
    return clampWidth(n)
  } catch {
    return null
  }
}

const userWidthPx = ref<number | null>(loadStoredWidth())

const drawerWidthPx = computed(() =>
  clampWidth(userWidthPx.value ?? parseWidthToPx(props.width)),
)

const maximized = ref(false)
const maximizeLabel = computed(() => maximized.value ? mergedLabels.value.exitFullscreen : mergedLabels.value.fullscreen)

watch(drawerVisible, (val) => {
  if (!val) {
    maximized.value = false
    cleanupResize()
  }
})

const effectiveWidth = computed(() =>
  maximized.value ? `${viewportWidth.value}px` : `${drawerWidthPx.value}px`,
)

const persistWidth = (width: number) => {
  const next = clampWidth(width)
  userWidthPx.value = next
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(resolvedStorageKey.value, String(next))
  } catch {
    // 存储不可用时仍保留本次拖拽设置。
  }
}

const drawerResizing = ref(false)

const drawerClass = computed(() => [
  'setting-drawer',
  attrs.class,
  { 'setting-drawer--resizing': drawerResizing.value },
])

let resizeStartX = 0
let resizeStartWidth = 0

function onResizeStart(e: MouseEvent) {
  drawerResizing.value = true
  resizeStartX = e.clientX
  resizeStartWidth = drawerWidthPx.value
  document.addEventListener('mousemove', onResizeMove)
  document.addEventListener('mouseup', onResizeEnd)
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
}

function onResizeMove(e: MouseEvent) {
  const delta = resizeStartX - e.clientX
  userWidthPx.value = clampWidth(resizeStartWidth + delta)
}

function onResizeEnd() {
  cleanupResize()
  persistWidth(drawerWidthPx.value)
}

function cleanupResize() {
  if (!drawerResizing.value) return
  document.removeEventListener('mousemove', onResizeMove)
  document.removeEventListener('mouseup', onResizeEnd)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
  drawerResizing.value = false
}

function onWindowResize() {
  viewportWidth.value = window.innerWidth
}

onMounted(() => {
  if (typeof window === 'undefined') return
  window.addEventListener('resize', onWindowResize, { passive: true })
})

onUnmounted(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('resize', onWindowResize)
  cleanupResize()
})

function blurActiveElementBeforeClose() {
  // 先失焦再销毁输入框，避免自动调整高度时测量已卸载的节点。
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

const handleConfirm = () => emit('confirm')
const handleCancel = () => {
  blurActiveElementBeforeClose()
  emit('cancel')
  emit('update:visible', false)
}
</script>

<style scoped>
.setting-drawer__header-block {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  width: 100%;
  gap: 8px;
}

.setting-drawer__header {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}

.setting-drawer__header-icon {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: var(--wb-radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--wb-color-primary) 10%, transparent);
  color: var(--wb-color-primary);
  font-size: var(--wb-text-body-lg);
  transition: background var(--wb-motion-base) ease;
}

.setting-drawer__header-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 1;
  min-width: 0;
}

.setting-drawer__header-tools {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.setting-drawer__maximize {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--wb-radius-control-sm);
  background: transparent;
  color: var(--wb-text-secondary);
  font-size: var(--wb-text-body-lg);
  cursor: pointer;
  transition: background var(--wb-motion-fast) ease, color var(--wb-motion-fast) ease;
}

@media (hover: hover) {
  .setting-drawer__maximize:hover {
    background: var(--wb-surface-panel-hover);
    color: var(--wb-text-primary);
  }
}

.setting-drawer__maximize:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--wb-color-primary) 25%, transparent);
}

.setting-drawer__header-actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
}

.setting-drawer__header-actions:empty {
  display: none;
}

.setting-drawer__header-actions :deep(.t-button) {
  white-space: nowrap;
}

.setting-drawer__header-extra {
  width: 100%;
  min-width: 0;
}

.setting-drawer__title {
  font-size: var(--wb-text-body-lg);
  font-weight: var(--wb-weight-title);
  line-height: 1.4;
  color: var(--wb-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.setting-drawer__subtitle {
  font-size: var(--wb-text-xs);
  line-height: 1.45;
  color: var(--wb-text-secondary);
}

.setting-drawer__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  animation: setting-drawer-body-in 0.28s ease both;
}

@keyframes setting-drawer-body-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.setting-drawer__body :deep(.setting-drawer__section) {
  padding: 12px 0 16px;
  border-bottom: 1px solid var(--wb-border-default);
  display: flex;
  flex-direction: column;
  gap: 14px;
  animation: setting-drawer-section-in 0.32s ease both;
}

.setting-drawer__body :deep(.setting-drawer__section:first-child) {
  padding-top: 0;
  animation-delay: 0.04s;
}

.setting-drawer__body :deep(.setting-drawer__section:nth-child(2)) {
  animation-delay: 0.08s;
}

.setting-drawer__body :deep(.setting-drawer__section:nth-child(3)) {
  animation-delay: 0.12s;
}

.setting-drawer__body :deep(.setting-drawer__section:last-child) {
  border-bottom: none;
  padding-bottom: 0;
}

@keyframes setting-drawer-section-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.setting-drawer__body :deep(.setting-drawer__section-title) {
  font-size: var(--wb-text-sm);
  font-weight: var(--wb-weight-title);
  color: var(--wb-text-primary);
  margin: 0 0 4px;
  user-select: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.setting-drawer__body :deep(.setting-drawer__section-title::before) {
  content: '';
  width: 3px;
  height: 14px;
  background: var(--wb-color-primary);
  border-radius: 2px;
}

.setting-drawer__footer-extra {
  margin-bottom: 12px;
  min-width: 0;
  text-align: left;
}

.setting-drawer__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.setting-drawer__footer-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.setting-drawer__footer-right {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

@media (prefers-reduced-motion: reduce) {
  .setting-drawer__body,
  .setting-drawer__body :deep(.setting-drawer__section) {
    animation: none;
  }
}
</style>

<!-- 抽屉外框由 TDesign 渲染，全局样式限定在抽屉类名内。 -->
<style>
.setting-drawer {
  max-width: 100vw;
}

.setting-drawer .t-drawer__content-wrapper {
  min-width: 0;
  max-width: 100vw;
  overflow-x: hidden;
}

.setting-drawer .t-drawer__header {
  padding: 10px 18px;
  border-bottom: 1px solid var(--wb-border-default);
}

.setting-drawer .t-drawer__body {
  padding: 16px 18px;
}

.setting-drawer .t-drawer__footer {
  padding: 10px 18px;
  border-top: 1px solid var(--wb-border-default);
  box-shadow: 0 -2px 8px rgba(15, 23, 42, 0.04);
}

.setting-drawer-resize-handle {
  position: fixed;
  top: 0;
  bottom: 0;
  width: 12px;
  margin-left: -6px;
  cursor: col-resize;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: setting-drawer-resize-handle-in 0.28s cubic-bezier(0.38, 0, 0.24, 1) both;
}

@keyframes setting-drawer-resize-handle-in {
  from {
    transform: translateX(var(--setting-drawer-travel));
  }

  to {
    transform: translateX(0);
  }
}

.setting-drawer-resize-line {
  width: 2px;
  height: 48px;
  border-radius: 1px;
  background: var(--wb-border-default);
  opacity: 0.55;
  transition: opacity var(--wb-motion-fast) ease, background var(--wb-motion-fast) ease;
}

.setting-drawer-resize-handle--active .setting-drawer-resize-line {
  opacity: 1;
  background: var(--wb-color-primary);
}

@media (hover: hover) {
  .setting-drawer-resize-handle:hover .setting-drawer-resize-line {
    opacity: 1;
    background: var(--wb-color-primary);
  }
}

.t-drawer.setting-drawer--resizing .t-drawer__content-wrapper {
  transition: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .setting-drawer-resize-handle {
    animation: none;
  }
}
</style>
