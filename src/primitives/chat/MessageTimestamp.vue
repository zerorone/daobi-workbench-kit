<template>
  <time v-if="label" class="conversation-time" :datetime="model?.datetime">{{ label }}</time>
</template>

<script setup lang="ts">
import { computed, inject, toValue } from 'vue'
import { getConversationTimestampModel } from './conversationTime.ts'
import { MESSAGE_TIMESTAMP_LABELS, type MessageTimestampLabels } from './messageTimestampLabels.ts'

const props = defineProps<{
  value?: unknown
  labels?: MessageTimestampLabels
}>()

const injected = inject(MESSAGE_TIMESTAMP_LABELS, undefined)
const model = computed(() => getConversationTimestampModel(props.value))
const label = computed(() => {
  const stamp = model.value
  if (!stamp) return ''
  const labels = props.labels ?? toValue(injected)
  if (!labels) return ''
  const { kind, time, year, month, day } = stamp
  switch (kind) {
    case 'today': return labels.formatToday(time)
    case 'yesterday': return labels.formatYesterday(time)
    case 'thisYear': return labels.formatThisYear(month, day, time)
    case 'otherYear': return labels.formatOtherYear(year, month, day, time)
  }
})
</script>

<style scoped>
.conversation-time {
  display: block;
  width: 100%;
  padding: var(--wb-space-1) 0 var(--wb-space-2);
  color: var(--wb-text-muted);
  font-size: var(--wb-text-xs);
  font-variant-numeric: tabular-nums;
  line-height: 20px;
  text-align: center;
  user-select: none;
}
</style>
