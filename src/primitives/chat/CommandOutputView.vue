<template>
  <div class="shell-exec-result">
    <div v-if="view.command" class="shell-exec-command">
      <span class="shell-exec-prompt" aria-hidden="true">$</span>
      <pre class="shell-exec-command-text">{{ view.command }}</pre>
    </div>

    <div v-if="hasMeta" class="shell-exec-meta">
      <span v-if="view.workDir">{{ labels.workDir }} {{ view.workDir }}</span>
      <span v-if="view.exitCode !== null" :class="{ 'is-error': view.exitCode !== 0 }">
        {{ labels.exitCode }} {{ view.exitCode }}
      </span>
      <span v-if="durationLabel">{{ durationLabel }}</span>
      <span v-if="view.killed">{{ labels.killed }}</span>
      <span v-if="view.truncated">{{ labels.truncated }}</span>
    </div>

    <div v-if="view.stdoutBinary || view.stderrBinary" class="shell-exec-note">
      {{ labels.binarySuppressed }}
    </div>

    <div v-if="view.stdout" class="shell-exec-stream">
      <div class="shell-exec-stream-label">{{ labels.stdout }}</div>
      <pre class="shell-exec-stream-body">{{ view.stdout }}</pre>
    </div>

    <div v-if="view.stderr" class="shell-exec-stream is-stderr">
      <div class="shell-exec-stream-label">{{ labels.stderr }}</div>
      <pre class="shell-exec-stream-body">{{ view.stderr }}</pre>
    </div>

    <div
      v-if="!view.stdout && !view.stderr && !view.stdoutBinary && !view.stderrBinary"
      class="shell-exec-empty"
    >
      {{ labels.emptyOutput }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ShellExecView } from './shellExecResult'

export interface CommandOutputViewLabels {
  workDir: string
  exitCode: string
  killed: string
  truncated: string
  binarySuppressed: string
  stdout: string
  stderr: string
  emptyOutput: string
}

const props = defineProps<{
  view: ShellExecView
  labels: CommandOutputViewLabels
}>()

const hasMeta = computed(() =>
  Boolean(
    props.view.workDir
    || props.view.exitCode !== null
    || props.view.durationMs !== null
    || props.view.killed
    || props.view.truncated,
  ),
)

const durationLabel = computed(() => {
  const ms = props.view.durationMs
  if (ms == null) return ''
  if (ms < 1000) return `${Math.round(ms)}ms`
  const seconds = ms / 1000
  if (seconds < 10) return `${seconds.toFixed(1)}s`
  return `${Math.round(seconds)}s`
})
</script>

<style scoped>
.shell-exec-result {
  display: flex;
  flex-direction: column;
  gap: var(--wb-space-2);
  min-width: 0;
}

.shell-exec-command {
  display: flex;
  align-items: flex-start;
  gap: var(--wb-space-2);
  padding: 10px var(--wb-space-3);
  border: 1px solid var(--wb-border-default);
  border-radius: var(--wb-radius-control-sm);
  background: var(--wb-surface-secondary);
}

.shell-exec-prompt {
  flex-shrink: 0;
  margin-top: 1px;
  font-family: var(--wb-font-family-mono);
  font-size: var(--wb-text-xs);
  font-weight: var(--wb-weight-title);
  line-height: 1.55;
  color: var(--wb-text-muted);
}

.shell-exec-command-text {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-family: var(--wb-font-family-mono);
  font-size: var(--wb-text-xs);
  line-height: 1.55;
  color: var(--wb-text-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.shell-exec-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wb-space-1) var(--wb-space-3);
  font-size: var(--wb-text-xs);
  line-height: 1.4;
  color: var(--wb-text-muted);
}

.shell-exec-meta .is-error {
  color: var(--wb-color-danger);
}

.shell-exec-note,
.shell-exec-empty {
  font-size: var(--wb-text-xs);
  line-height: 1.4;
  color: var(--wb-text-muted);
}

.shell-exec-stream {
  min-width: 0;
  border: 1px solid var(--wb-border-default);
  border-radius: var(--wb-radius-control-sm);
  overflow: hidden;
  background: var(--wb-surface-panel);
}

.shell-exec-stream.is-stderr .shell-exec-stream-label {
  color: var(--wb-color-danger);
}

.shell-exec-stream-label {
  padding: 6px var(--wb-space-3);
  font-size: var(--wb-text-xs);
  font-weight: var(--wb-weight-card);
  line-height: 1.4;
  color: var(--wb-text-secondary);
  background: var(--wb-surface-secondary);
  border-bottom: 1px solid var(--wb-border-default);
}

.shell-exec-stream-body {
  margin: 0;
  padding: 10px var(--wb-space-3);
  max-height: 280px;
  overflow: auto;
  font-family: var(--wb-font-family-mono);
  font-size: var(--wb-text-xs);
  line-height: 1.55;
  color: var(--wb-text-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.shell-exec-stream-body::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.shell-exec-stream-body::-webkit-scrollbar-thumb {
  background: var(--wb-border-default);
  border-radius: var(--wb-radius-sm);
}
</style>
