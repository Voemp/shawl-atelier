import solid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'

import author from './api/author.ts'
import { subsetFonts } from './scripts/subset-fonts.ts'

function registerAuthor(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, res, next) => {
    if (req.url?.split('?', 1)[0] === '/api/author') {
      void author(req, res)
    } else {
      next()
    }
  })
}

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'author-api',
      configureServer: registerAuthor,
      configurePreviewServer: registerAuthor,
    },
    subsetFonts(),
    solid(),
    tailwindcss(),
  ],
  optimizeDeps: {
    exclude: ['@ui-sdk/core'],
  },
  build: {
    // 默认系带款随入口到达，其余披肩按需获取，并通过带哈希的 URL 独立缓存。
    assetsInlineLimit: (file) =>
      file.includes('/assets/shawls/') ? file.endsWith('/SakuraCape.png') : undefined,
    rolldownOptions: {
      output: {
        codeSplitting: {
          // 3D 库单独按内容缓存，调整界面、目录和贴图时无需重新下载渲染引擎。
          groups: [{ name: 'three', test: /\/node_modules\/three\// }],
        },
      },
    },
  },
})
