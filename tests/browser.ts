import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright-core'

import { encodePngRaster } from '../src/lib/png'

export const chrome =
  process.env.CHROME_PATH ??
  [
    chromium.executablePath(),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    join(process.env.ProgramFiles ?? 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
  ].find(existsSync)

export function launchBrowser() {
  if (!chrome) throw new Error('找不到 Chrome 或 Chromium')
  return chromium.launch({ executablePath: chrome, args: ['--enable-unsafe-swiftshader'] })
}

export async function createTestPage(browser: Browser, devOrigin?: string) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    offline: !devOrigin,
    reducedMotion: 'no-preference',
  })
  const cape = await encodePngRaster({
    width: 64,
    height: 32,
    data: new Uint8ClampedArray(64 * 32 * 4),
  })
  await page.route('**/*', (route) => {
    const { origin, pathname } = new URL(route.request().url())
    if (origin === 'https://textures.minecraft.net' || origin === 'https://minecraft.wiki') {
      return route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(cape),
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
    }
    if (origin === 'https://va.vercel-scripts.com' || pathname.startsWith('/_vercel/')) {
      return route.fulfill({ body: '', contentType: 'text/javascript' })
    }
    if (origin !== (devOrigin ?? 'https://atelier.test')) return route.abort()
    if (pathname === '/api/author') return route.fulfill({ json: {} })
    if (devOrigin) return route.continue()
    return route.fulfill({ path: join('dist', pathname === '/' ? 'index.html' : pathname) })
  })
  return page
}
