<template>
  <div class="database-query-display">
    <div v-if="rows && rows.length > 0" class="results-table-container">
      <table class="results-table">
        <thead>
          <tr>
            <th v-for="column in columns" :key="column">{{ column }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="index">
            <td v-for="column in columns" :key="column">
              {{ formatValue(row[column]) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="no-results">
      {{ labels.empty }}
    </div>
  </div>
</template>

<script setup lang="ts">
export interface ResultTableLabels {
  empty: string
  nullValue: string
}

const props = withDefaults(defineProps<{
  columns?: string[]
  rows?: Record<string, unknown>[]
  labels: ResultTableLabels
}>(), {
  columns: () => [],
  rows: () => [],
})

function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return props.labels.nullValue
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}
</script>

<style scoped>
.database-query-display {
  font-size: var(--wb-text-sm);
  color: var(--wb-text-primary);
}

.results-table-container {
  overflow-x: auto;
  border: 1px solid var(--wb-border-default);
  border-radius: var(--wb-radius-control-sm);
  background: var(--wb-surface-panel);
}

.results-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--wb-text-xs);
}

.results-table thead {
  background: var(--wb-surface-secondary);
  border-bottom: 2px solid var(--wb-border-default);
}

.results-table thead th {
  padding: 10px var(--wb-space-3);
  text-align: left;
  font-weight: var(--wb-weight-title);
  color: var(--wb-text-primary);
  white-space: nowrap;
}

.results-table tbody tr {
  border-bottom: 1px solid var(--wb-border-default);
}

.results-table tbody tr:hover {
  background: var(--wb-surface-secondary);
}

.results-table tbody tr:last-child {
  border-bottom: none;
}

.results-table tbody td {
  padding: 10px var(--wb-space-3);
  color: var(--wb-text-primary);
  vertical-align: top;
  max-width: 400px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.no-results {
  padding: var(--wb-space-8);
  text-align: center;
  color: var(--wb-text-muted);
  font-style: italic;
  background: var(--wb-surface-secondary);
  border-radius: var(--wb-radius-control-sm);
  border: 1px solid var(--wb-border-default);
}
</style>
