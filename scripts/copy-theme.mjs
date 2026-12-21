import { cpSync, existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import pkg from '../package.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const distDir = resolve(root, 'dist')

cpSync(resolve(root, 'src/theme'), resolve(distDir, 'theme'), { recursive: true })
// 按公开子路径原样复制 Less 与 CSS，缺少源文件时构建直接失败。
for (const [path, target] of Object.entries(pkg.exports)) {
  if (path.startsWith('./styles/')) cpSync(resolve(root, 'src', path), resolve(root, target))
}

// 没有组件样式时也保留有效的样式入口。
const styleCss = resolve(distDir, 'style.css')
if (!existsSync(styleCss)) {
  writeFileSync(styleCss, '/* @daobi/workbench-kit component styles */\n', 'utf8')
}
