<template>
  <section
    class="sandbox-command"
    aria-live="off"
    :aria-busy="!progress.done"
    :aria-label="progress.done ? undefined : runningAriaLabel"
  >
    <div class="sandbox-command-heading">
      <code class="sandbox-command-code" :class="{ 'is-running': !progress.done }" :title="progress.command">{{ progress.command }}</code>
      <span class="sandbox-command-elapsed">{{ commandElapsed }}</span>
    </div>
    <pre v-if="progress.output">{{ progress.output }}</pre>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

export interface SandboxCommandProgressState {
  command: string
  started_at: string
  output: string
  done: boolean
}

const props = defineProps<{
  progress: SandboxCommandProgressState
  runningAriaLabel?: string
}>()

const clock = ref(Date.now())
const commandElapsed = computed(() => {
  const started = Date.parse(props.progress.started_at)
  const seconds = Number.isFinite(started) ? Math.max(0, Math.floor((clock.value - started) / 1000)) : 0
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
})

onMounted(() => {
  watch(() => props.progress.done, (done, _, onCleanup) => {
    clock.value = Date.now()
    if (done) return
    const timer = setInterval(() => { clock.value = Date.now() }, 1000)
    onCleanup(() => clearInterval(timer))
  }, { immediate: true })
})
</script>

<style scoped>
.sandbox-command {
  min-width: 0;
  margin: var(--wb-space-2) 0;
  padding: var(--wb-space-2) 10px;
  border-radius: var(--wb-radius-sm);
  background: var(--wb-surface-secondary);
  color: var(--wb-text-secondary);
  font-size: var(--wb-text-xs);
  line-height: 1.5;
}

.sandbox-command code,
.sandbox-command pre {
  font-family: var(--wb-font-family-mono);
  font-size: var(--wb-text-badge);
  line-height: 1.6;
}

.sandbox-command-code {
  display: block;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sandbox-command pre {
  max-height: 160px;
  margin: var(--wb-space-2) 0 0;
  padding-top: var(--wb-space-2);
  overflow: auto;
  overscroll-behavior: contain;
  border-top: 1px solid var(--wb-border-default);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.sandbox-command-heading {
  display: flex;
  align-items: center;
  gap: var(--wb-space-2);
}

.sandbox-command-elapsed {
  flex-shrink: 0;
  color: var(--wb-text-muted);
  font-size: var(--wb-text-badge);
  font-variant-numeric: tabular-nums;
}

@keyframes sandbox-command-shimmer {
  from { background-position: 100% 50%; }
  to { background-position: -100% 50%; }
}

.sandbox-command-code.is-running {
  background-image: linear-gradient(100deg,
    var(--wb-text-muted) 36%, var(--wb-text-primary) 50%, var(--wb-text-muted) 64%);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: sandbox-command-shimmer 1.5s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .sandbox-command-code.is-running {
    animation: none;
    background-image: none;
    color: var(--wb-text-secondary);
  }
}
</style>
