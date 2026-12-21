<template>
  <div class="credential-resource">
    <div v-for="{ field, row } in entries" :key="field.key" class="credential-row">
      <div v-if="fields.length > 1" class="credential-row-label">{{ field.label }}</div>
      <div v-if="row.editing" class="credential-edit">
        <TInput v-model="row.draft" type="password" autocomplete="new-password" class="credential-edit-input"
          :placeholder="field.placeholder ?? text?.inputPlaceholder ?? ''" :disabled="!!row.busy" @enter="onSave(field)">
          <template #prefix-icon><TIcon name="lock-on" :load-default-icons="false" /></template>
        </TInput>
        <div class="credential-edit-actions">
          <TButton size="small" variant="text" :disabled="!!row.busy" @click="cancelEdit(field.key)">
            {{ text?.cancel }}
          </TButton>
          <TButton size="small" theme="primary" :loading="row.busy === 'save'" :disabled="!row.draft" @click="onSave(field)">
            {{ text?.save }}
          </TButton>
        </div>
      </div>
      <div v-else-if="row.configured" class="credential-faux-input" :class="{ 'is-confirm-remove': row.pendingRemove }"
        :title="row.pendingRemove ? '' : text?.configured">
        <template v-if="row.pendingRemove">
          <TIcon name="error-circle-filled" class="status-icon warn" :load-default-icons="false" />
          <span class="credential-faux-text danger">{{ text?.confirmRemovePrompt }}</span>
          <div class="credential-actions">
            <TButton size="small" variant="text" :disabled="!!row.busy" @click="row.pendingRemove = false">
              {{ text?.cancel }}
            </TButton>
            <span class="action-divider"></span>
            <TButton size="small" variant="text" theme="danger" :loading="row.busy === 'remove'" @click="confirmRemove(field)">
              {{ text?.confirmRemove }}
            </TButton>
          </div>
        </template>
        <template v-else>
          <TIcon name="check-circle-filled" class="status-icon success" :load-default-icons="false" />
          <span class="credential-faux-text">{{ text?.configured }}</span>
          <div class="credential-actions">
            <TButton size="small" variant="text" @click="row.editing = true">{{ text?.update }}</TButton>
            <span class="action-divider"></span>
            <TButton size="small" variant="text" theme="danger" @click="row.pendingRemove = true">{{ text?.remove }}</TButton>
          </div>
        </template>
      </div>
      <div v-else class="credential-faux-input is-empty" :class="{ 'is-just-removed': row.inlineToast }"
        @click="row.editing = true">
        <template v-if="row.inlineToast">
          <TIcon name="check-circle-filled" class="status-icon success" :load-default-icons="false" />
          <span class="credential-faux-text">{{ text?.removedToast }}</span>
        </template>
        <template v-else>
          <TIcon name="lock-on" class="status-icon muted" :load-default-icons="false" />
          <span class="credential-faux-text muted">{{ text?.unconfigured }}</span>
          <div class="credential-actions">
            <TButton size="small" variant="text" theme="primary" @click.stop="row.editing = true">{{ text?.configure }}</TButton>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" generic="K extends string">
import { computed, inject, onBeforeUnmount, reactive, toValue, watch } from 'vue'
import { Button as TButton, Input as TInput } from 'tdesign-vue-next'
import { Icon as TIcon } from 'tdesign-icons-vue-next'
import {
  CREDENTIAL_RESOURCE_LABELS, type CredentialFieldDef, type CredentialResourceApi,
  type CredentialResourceLabels, type CredentialResourceNotification,
} from './credentialResourceLabels'

const props = defineProps<{
  fields: CredentialFieldDef<K>[]
  api: CredentialResourceApi<K>
  meta: Record<K, { configured: boolean }>
  notify: (payload: CredentialResourceNotification<K>) => void
  labels?: CredentialResourceLabels
}>()
const emit = defineEmits<{ (event: 'changed'): void }>()
const injected = inject(CREDENTIAL_RESOURCE_LABELS, undefined)
const text = computed(() => props.labels ?? toValue(injected))

type Row = {
  configured: boolean
  editing: boolean
  draft: string
  pendingRemove: boolean
  inlineToast: boolean
  busy: 'save' | 'remove' | null
}

const rows = reactive<Record<string, Row>>(Object.create(null))
const entries = computed(() => props.fields.map(field => ({ field, row: rows[field.key] })))
const inlineToastTimers = new Map<K, ReturnType<typeof setTimeout>>()

function syncMeta(meta: Record<K, { configured: boolean }>, onlyNew = false) {
  for (const { key } of props.fields) {
    if (onlyNew && rows[key]) continue
    // 父级刷新只同步配置状态，独立保留每一行的编辑意图和草稿。
    rows[key] ??= { configured: false, editing: false, draft: '', pendingRemove: false, inlineToast: false, busy: null }
    rows[key].configured = !!meta[key]?.configured
    if (!rows[key].configured) rows[key].pendingRemove = false
  }
}

function resetRows() {
  for (const timer of inlineToastTimers.values()) clearTimeout(timer)
  inlineToastTimers.clear()
  // 整行丢弃，旧请求即使晚到也不能写回同名字段或触发通知。
  for (const key of Object.keys(rows)) delete rows[key]
}

watch(() => props.api, () => {
  resetRows()
  syncMeta(props.meta)
}, { flush: 'sync' })
watch(() => props.meta, meta => syncMeta(meta), { immediate: true, deep: true })
// 切换语言也会重建字段列表，不能用尚未刷新的父级快照覆盖本地保存结果；已移除字段须同步清理状态与定时器。
watch(() => props.fields.map(field => field.key), keys => {
  const active = new Set<string>(keys)
  for (const key of Object.keys(rows)) {
    if (active.has(key)) continue
    clearTimeout(inlineToastTimers.get(key as K))
    inlineToastTimers.delete(key as K)
    delete rows[key]
  }
  syncMeta(props.meta, true)
})
onBeforeUnmount(resetRows)

function cancelEdit(key: K) {
  const row = rows[key]
  row.editing = false
  row.draft = ''
}

function errorMessage(error: unknown, fallback = '') {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message || fallback
  }
  return fallback
}

async function onSave(field: CredentialFieldDef<K>) {
  const { key } = field
  const row = rows[key]
  if (!row.draft || row.busy) return
  row.busy = 'save'
  try {
    const updated = await props.api.save({ [key]: row.draft } as Partial<Record<K, string>>)
    if (rows[key] !== row) return
    syncMeta(updated)
    row.editing = false
    row.draft = ''
  } catch (error) {
    if (rows[key] === row) {
      props.notify({ kind: 'save-error', field: key, message: errorMessage(error, text.value?.saveFailed), error })
    }
    return
  } finally {
    row.busy = null
  }
  props.notify({ kind: 'saved', field: key, message: text.value?.savedToast ?? '' })
  emit('changed')
}

async function confirmRemove(field: CredentialFieldDef<K>) {
  const { key } = field
  const row = rows[key]
  if (row.busy) return
  row.busy = 'remove'
  try {
    await props.api.remove(key)
  } catch (error) {
    if (rows[key] === row) {
      props.notify({ kind: 'remove-error', field: key, message: errorMessage(error, text.value?.removeFailed), error })
    }
    return
  } finally {
    row.busy = null
  }
  if (rows[key] !== row) return
  row.configured = false
  row.pendingRemove = false
  row.inlineToast = true
  clearTimeout(inlineToastTimers.get(key))
  inlineToastTimers.set(key, setTimeout(() => {
    row.inlineToast = false
    inlineToastTimers.delete(key)
  }, 2400))
  emit('changed')
}
</script>

<style scoped>
.credential-resource,
.credential-edit {
  display: flex;
  flex-direction: column;
  gap: var(--wb-space-2);
}

.credential-row-label {
  font-size: var(--wb-text-sm);
  font-weight: var(--wb-weight-card);
  color: var(--wb-text-primary);
  margin-bottom: var(--wb-space-1);
  line-height: 1.4;
}

.credential-faux-input {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  gap: var(--wb-space-2);
  height: 32px;
  padding: 0 var(--wb-space-1) 0 var(--wb-space-3);
  background: var(--wb-surface-panel);
  border: 1px solid var(--wb-border-default);
  border-radius: var(--wb-radius-control-sm);
  font-size: var(--wb-text-sm);
  transition: border-color var(--wb-motion-fast) ease, background-color var(--wb-motion-fast) ease;
}

.credential-faux-input.is-empty { cursor: pointer; }

@media (hover: hover) {
  .credential-faux-input:hover { border-color: var(--wb-color-primary-hover); }
  .is-empty:hover { background: var(--wb-surface-panel-hover); }
}

.credential-faux-input.is-just-removed {
  background: var(--wb-color-success-1);
  border-color: var(--wb-color-success-2);
}

.credential-faux-input.is-confirm-remove {
  background: var(--wb-color-danger-1);
  border-color: var(--wb-color-danger-2);
}

.is-just-removed,
.is-confirm-remove {
  animation: credential-flash var(--wb-motion-base) ease;
}

@keyframes credential-flash {
  from { background: var(--wb-surface-panel); border-color: var(--wb-border-default); }
}

.credential-faux-text {
  flex: 1;
  min-width: 0;
  color: var(--wb-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.credential-faux-text.danger { font-weight: var(--wb-weight-card); }
.status-icon { flex-shrink: 0; font-size: var(--wb-text-lg); }
.status-icon.success { color: var(--wb-color-success); }
.status-icon.warn, .credential-faux-text.danger { color: var(--wb-color-danger); }
.status-icon.muted, .credential-faux-text.muted { color: var(--wb-text-muted); }

.credential-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.credential-actions :deep(.t-button--variant-text) {
  height: 24px;
  padding: 0 var(--wb-space-2);
  font-size: var(--wb-text-xs);
  border-radius: var(--wb-radius-sm);
}

.action-divider {
  width: 1px;
  height: 14px;
  background: var(--wb-border-default);
  margin: 0 2px;
}

.credential-edit { gap: 6px; }
.credential-edit :deep(.t-input) { border-radius: var(--wb-radius-control-sm); }

.credential-edit-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--wb-space-1);
}

.credential-edit-actions :deep(.t-button) {
  height: 28px;
  padding: 0 var(--wb-space-3);
  font-size: var(--wb-text-xs);
}

@media (prefers-reduced-motion: reduce) {
  .credential-faux-input { transition: none; animation: none; }
}
</style>
