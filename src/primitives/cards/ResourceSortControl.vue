<template>
  <TPopup
    v-model:visible="panelVisible"
    trigger="click"
    placement="bottom-right"
    overlay-class-name="resource-sort-popup"
    :overlay-inner-style="{ padding: 0 }"
  >
    <template #content>
      <div class="resource-sort-panel" role="menu" :aria-label="labels.title">
        <section v-for="group in groups" :key="group.key" class="resource-sort-group">
          <div class="resource-sort-group__heading">
            <div class="resource-sort-group__label">{{ group.label }}</div>
            <div class="resource-sort-group__description">{{ group.description }}</div>
          </div>
          <div class="resource-sort-group__options">
            <button
              v-for="option in group.options"
              :key="option.value"
              type="button"
              class="resource-sort-option"
              :class="{ active: modelValue === option.value }"
              role="menuitemradio"
              :aria-checked="modelValue === option.value"
              @click.stop="selectOption(option.value)"
            >
              <span>{{ optionLabel(option) }}</span>
              <TIcon
                v-if="modelValue === option.value"
                name="check"
                size="14px"
                :load-default-icons="false"
              />
            </button>
          </div>
        </section>
      </div>
    </template>
    <button
      type="button"
      class="resource-sort-trigger"
      :class="{ active: panelVisible }"
      :title="`${labels.title}: ${activeLabel}`"
      :aria-label="`${labels.title}: ${activeLabel}`"
    >
      <TIcon name="filter-sort" size="16px" :load-default-icons="false" />
      <span class="resource-sort-trigger__label">{{ labels.title }} · {{ activeLabel }}</span>
      <TIcon
        name="chevron-down"
        size="14px"
        class="resource-sort-trigger__caret"
        :class="{ open: panelVisible }"
        :load-default-icons="false"
      />
    </button>
  </TPopup>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Popup as TPopup } from 'tdesign-vue-next'
import { Icon as TIcon } from 'tdesign-icons-vue-next'
import {
  RESOURCE_SORT_OPTIONS,
  getResourceSortOption,
  type ResourceSortOption,
  type ResourceSortValue,
} from '../utils/resourceSorting'
import type { ResourceSortControlLabels } from './resourceSortLabels'

const props = defineProps<{
  modelValue: ResourceSortValue
  labels: ResourceSortControlLabels
}>()

const emit = defineEmits<{
  'update:modelValue': [value: ResourceSortValue]
}>()

const panelVisible = ref(false)

const optionLabel = (option: ResourceSortOption) => props.labels.options[option.labelKey]

const groups = computed(() => [
  {
    key: 'updated_at',
    label: props.labels.updatedTime.label,
    description: props.labels.updatedTime.description,
    options: RESOURCE_SORT_OPTIONS.filter(option => option.sortBy === 'updated_at'),
  },
  {
    key: 'created_at',
    label: props.labels.createdTime.label,
    description: props.labels.createdTime.description,
    options: RESOURCE_SORT_OPTIONS.filter(option => option.sortBy === 'created_at'),
  },
  {
    key: 'name',
    label: props.labels.name.label,
    description: props.labels.name.description,
    options: RESOURCE_SORT_OPTIONS.filter(option => option.sortBy === 'name'),
  },
])

const activeLabel = computed(() => optionLabel(getResourceSortOption(props.modelValue)))

function selectOption(value: ResourceSortValue) {
  panelVisible.value = false
  emit('update:modelValue', value)
}
</script>

<style scoped>
.resource-sort-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  max-width: 180px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--wb-border-default);
  border-radius: var(--wb-radius-control-sm);
  background: var(--wb-surface-secondary);
  color: var(--wb-text-secondary);
  font-family: var(--wb-font-family);
  font-size: var(--wb-text-xs);
  cursor: pointer;
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--wb-surface-panel) 72%, transparent);
  transition: color var(--wb-motion-instant) ease, background-color var(--wb-motion-instant) ease, border-color var(--wb-motion-instant) ease;
}

.resource-sort-trigger:hover,
.resource-sort-trigger.active {
  color: var(--wb-color-primary);
  border-color: color-mix(in srgb, var(--wb-color-primary) 38%, var(--wb-border-default));
  background: var(--wb-color-primary-light);
}

.resource-sort-trigger__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resource-sort-trigger__caret {
  flex-shrink: 0;
  transition: transform var(--wb-motion-fast) ease;
}

.resource-sort-trigger__caret.open {
  transform: rotate(180deg);
}

.resource-sort-panel {
  width: 330px;
  max-width: calc(100vw - 32px);
  padding: 6px;
  box-sizing: border-box;
  color: var(--wb-text-primary);
}

.resource-sort-group {
  padding: 7px 6px 8px;
}

.resource-sort-group + .resource-sort-group {
  border-top: 1px solid var(--wb-border-default);
}

.resource-sort-group__heading {
  padding: 0 4px 6px;
}

.resource-sort-group__label {
  font-size: var(--wb-text-sm);
  line-height: 20px;
  font-weight: var(--wb-weight-title);
}

.resource-sort-group__description {
  margin-top: 1px;
  color: var(--wb-text-secondary);
  font-size: var(--wb-text-badge);
  line-height: 17px;
}

.resource-sort-group__options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}

.resource-sort-option {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--wb-radius-control-sm);
  background: transparent;
  color: var(--wb-text-primary);
  font-family: var(--wb-font-family);
  font-size: var(--wb-text-sm);
  cursor: pointer;
}

.resource-sort-option:hover {
  background: var(--wb-surface-secondary);
}

.resource-sort-option.active {
  background: var(--wb-color-primary-light);
  color: var(--wb-color-primary);
  font-weight: var(--wb-weight-card);
}

@media (prefers-reduced-motion: reduce) {
  .resource-sort-trigger,
  .resource-sort-trigger__caret {
    transition: none;
  }
}
</style>
