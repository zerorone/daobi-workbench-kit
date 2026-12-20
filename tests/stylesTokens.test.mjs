import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('Markdown 引用块用共享主色混合出 13% 不透明度的背景', () => {
  const styles = readFileSync(new URL('../src/styles/markdown.less', import.meta.url), 'utf8')
  const background = styles.match(/\bblockquote\s*\{[^}]*?background-color:\s*([^;]+);/)
  assert.equal(background?.[1], 'color-mix(in srgb, var(--wb-color-primary) 13%, transparent)')
})
