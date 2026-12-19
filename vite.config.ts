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
    chunkSizeWarningLimit: 1000,
  },
})
