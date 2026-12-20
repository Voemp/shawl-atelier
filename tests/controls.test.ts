/// <reference lib="dom" />

import { encode } from 'fast-png'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser, type Locator, type Page } from 'playwright-core'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const chrome =
  process.env.CHROME_PATH ??
  [
    chromium.executablePath(),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    join(process.env.ProgramFiles ?? 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
  ].find(existsSync)

async function settled(control: Locator) {
  await control.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((animation) => animation.finished),
    )
  })
}

describe.runIf(chrome)('浏览器控件（需要 Chrome 或 Chromium）', () => {
  let browser: Browser | undefined
  let page: Page

  beforeAll(async () => {
    if (!chrome) return
    browser = await chromium.launch({
      executablePath: chrome,
      args: ['--enable-unsafe-swiftshader'],
    })
    page = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
    const cape = encode({ width: 64, height: 32, data: new Uint8Array(64 * 32 * 4) })
    await page.route('**/*', (route) => {
      const { origin, pathname } = new URL(route.request().url())
      if (origin === 'https://textures.minecraft.net') {
        return route.fulfill({
          contentType: 'image/png',
          body: Buffer.from(cape),
          headers: { 'Access-Control-Allow-Origin': '*' },
        })
      }
      if (origin !== 'https://atelier.test') return route.abort()
      if (pathname === '/api/author') return route.fulfill({ json: {} })
      if (pathname.startsWith('/_vercel/'))
        return route.fulfill({ body: '', contentType: 'text/javascript' })
      return route.fulfill({ path: join('dist', pathname === '/' ? 'index.html' : pathname) })
    })
  })
  afterAll(async () => {
    await browser?.close()
  })

  beforeEach(async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('https://atelier.test')
    await page.getByRole('button', { name: '下载皮肤 PNG' }).waitFor()
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSAnimation && a.animationName === 'card-in')
          .map((a) => a.finished),
      )
    })
  })

  it('下载图标在按钮上浮、按下和成功后始终垂直居中', async () => {
    const button = page.locator('section[aria-labelledby="export-title"] button')
    const position = async () => {
      await settled(button)
      return button.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const icon = element.querySelector('svg')?.getBoundingClientRect()
        if (!icon) throw new Error('下载按钮缺少图标')
        const y = box.y + box.height / 2
        return { y, offset: icon.y + icon.height / 2 - y }
      })
    }
    const idle = await position()
    await button.hover()
    const hover = await position()
    await page.mouse.down()
    const press = await position()
    await page.mouse.up()
    await page.getByRole('button', { name: '已开始下载' }).waitFor()
    const saved = await position()
    expect(hover.y).toBeLessThan(idle.y)
    expect(press.y).toBeGreaterThan(hover.y)
    for (const state of [idle, hover, press, saved]) expect(state.offset).toBeCloseTo(0)
  })
})
