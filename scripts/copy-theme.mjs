import { cpSync, existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const distDir = resolve(root, 'dist')

for (const dir of ['theme', 'styles']) {
  cpSync(resolve(root, 'src', dir), resolve(distDir, dir), { recursive: true })
}

// Ensure ./style.css always exists as a valid export even before SFC styles are added.
const styleCss = resolve(distDir, 'style.css')
if (!existsSync(styleCss)) {
  writeFileSync(styleCss, '/* @daobi/workbench-kit component styles */\n', 'utf8')
}
