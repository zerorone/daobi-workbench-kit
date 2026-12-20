import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, 'src/index.ts'),
        markdown: resolve(import.meta.dirname, 'src/markdown.ts'),
        pdf: resolve(import.meta.dirname, 'src/pdf.ts'),
      },
      formats: ['es'],
      fileName: (_format, name) => name + '.js',
      cssFileName: 'style',
    },
    cssCodeSplit: false,
    rolldownOptions: {
      external: /^(?:vue|tdesign-vue-next|tdesign-icons-vue-next|pdfjs-dist|marked|marked-katex-extension|katex|dompurify|highlight\.js|mermaid)(?:\/|$)/,
    },
  },
})
