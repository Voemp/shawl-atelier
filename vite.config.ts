import solid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

import { subsetFonts } from './scripts/subset-fonts.ts'

export default defineConfig({
  base: './',
  plugins: [subsetFonts(), solid(), tailwindcss()],
  optimizeDeps: {
    exclude: ['@ui-sdk/core'],
  },
  build: {
    chunkSizeWarningLimit: 1000,
  },
})
