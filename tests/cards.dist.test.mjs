import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import test from 'node:test'

const root = resolve(import.meta.dirname, '..')

test('构建包导出卡片原语和动效回执，严格检查根入口、Markdown 与 PDF 的公开用法', async () => {
  const kit = await import('@daobi/workbench-kit')
  assert.ok(kit.FacetFilterBar)
  assert.ok(kit.FaveToggle)
  assert.ok(kit.FileViewToggle)
  assert.ok(kit.MasonryCardWall)
  assert.equal(typeof kit.useFaveBurst, 'function')
  assert.equal('createFaveBurstController' in kit, false)

  execFileSync(process.execPath, [
    resolve(root, 'node_modules/typescript/bin/tsc'),
    '--ignoreConfig', '--noEmit', '--strict', '--skipLibCheck', '--target', 'ES2022',
    '--module', 'ESNext', '--moduleResolution', 'Bundler',
    resolve(root, 'tests/useFaveBurst.public.ts'),
    resolve(root, 'tests/fileViewToggle.public.ts'),
    resolve(root, 'tests/components.public.ts'),
  ], { cwd: root, stdio: 'inherit' })
})
