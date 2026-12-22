import assert from 'node:assert/strict'
import test from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as kit from '../dist/index.js'

test('SSR: ResourceSortControl、GroupDragHandle、CommandOutputView 与 ResultTable 正常渲染', async () => {
  const sortHtml = await renderToString(createSSRApp(() => h(kit.ResourceSortControl, {
    modelValue: 'name_asc',
    labels: {
      title: 'Sort',
      updatedTime: { label: 'Updated', description: 'By updated' },
      createdTime: { label: 'Created', description: 'By created' },
      name: { label: 'Name', description: 'By name' },
      options: {
        recentlyUpdated: 'Newest', earliestUpdated: 'Oldest',
        recentlyCreated: 'Latest', earliestCreated: 'Earliest',
        nameAscending: 'A-Z', nameDescending: 'Z-A',
      },
    },
  })))
  assert.match(sortHtml, /Sort · A-Z/)

  const handleHtml = await renderToString(createSSRApp(() => h(kit.GroupDragHandle, {
    label: 'Drag group',
    title: 'Drag or Alt+Arrow',
  })))
  assert.match(handleHtml, /aria-label="Drag group"/)
  assert.match(handleHtml, /title="Drag or Alt\+Arrow"/)

  const cmdHtml = await renderToString(createSSRApp(() => h(kit.CommandOutputView, {
    view: kit.buildShellExecView({ command: 'echo ok', exit_code: 0, duration_ms: 0, stdout: 'ok' }, null),
    labels: {
      workDir: 'Dir', exitCode: 'Exit', killed: 'Killed', truncated: 'Truncated',
      binarySuppressed: 'Binary', stdout: 'Stdout', stderr: 'Stderr', emptyOutput: 'No output',
    },
  })))
  assert.match(cmdHtml, /echo ok/)
  assert.match(cmdHtml, /Exit 0/)
  assert.match(cmdHtml, /0ms/)

  const tableHtml = await renderToString(createSSRApp(() => h(kit.ResultTable, {
    columns: ['id', 'meta', 'emptyCol'],
    rows: [{ id: 1, meta: { ok: true }, emptyCol: null }],
    labels: { empty: 'No rows', nullValue: 'NULL' },
  })))
  assert.match(tableHtml, /\{&quot;ok&quot;:true\}/)
  assert.match(tableHtml, /NULL/)

  const emptyTableHtml = await renderToString(createSSRApp(() => h(kit.ResultTable, {
    columns: ['id'],
    rows: [],
    labels: { empty: 'No rows', nullValue: 'NULL' },
  })))
  assert.match(emptyTableHtml, /No rows/)
})
