/// <reference lib="dom" />

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser, type Locator, type Page } from 'playwright-core'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { encodePngRaster } from '../src/lib/png'

const chrome =
  process.env.CHROME_PATH ??
  [
    chromium.executablePath(),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    join(process.env.ProgramFiles ?? 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
  ].find(existsSync)

function delayFetch() {
  const load = window.fetch
  window.fetch = async (...args) => {
    await new Promise((resolve) => setTimeout(resolve, 500))
    return load(...args)
  }
}

async function settled(control: Locator) {
  await control.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((animation) => animation.finished),
    )
  })
}

describe.runIf(chrome)('浏览器控件（需要 Chrome 或 Chromium）', () => {
  let browser: Browser
  let page: Page

  beforeAll(async () => {
    if (!chrome) return
    browser = await chromium.launch({
      executablePath: chrome,
      args: ['--enable-unsafe-swiftshader'],
    })
  })

  afterAll(async () => {
    await browser.close()
  })

  beforeEach(async () => {
    page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      offline: true,
      reducedMotion: 'no-preference',
    })
    const cape = await encodePngRaster({
      width: 64,
      height: 32,
      data: new Uint8ClampedArray(64 * 32 * 4),
    })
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

  afterEach(async () => {
    await page.close()
  })

  async function slowRequests(reload = false) {
    await page.locator('canvas[aria-keyshortcuts*=Home][aria-busy=false]').waitFor()
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
    if (reload) {
      await page.addInitScript(delayFetch)
      await page.reload({ waitUntil: 'domcontentloaded' })
    } else {
      await page.evaluate(delayFetch)
    }
  }

  const select = (name: string | RegExp) =>
    page.getByRole('radio', { name, exact: true }).dispatchEvent('click')

  async function choose(group: string, name: string) {
    const track = page.getByLabel(group, { exact: true })
    const marker = track.locator('.choice-indicator')
    const option = track.getByText(name, { exact: true })
    const transitions = await marker.evaluateHandle((node) => {
      const properties: string[] = []
      node.addEventListener('transitionrun', (event) => {
        if (event instanceof TransitionEvent) properties.push(event.propertyName)
      })
      return properties
    })
    await option.click()
    await settled(track)
    expect(await transitions.jsonValue(), group).toContain('translate')
    await transitions.dispose()
    expect(await marker.getAttribute('data-sliding')).toBeNull()
    const selected = track.locator('[aria-checked=true], [aria-pressed=true], [aria-selected=true]')
    expect(await selected.textContent()).toBe(name)
    const target = await selected.boundingBox()
    const actual = await marker.boundingBox()
    if (!target || !actual) throw new Error(group + ' 缺少可见的选中项或滑块')
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(target[key] - actual[key]), group + ' ' + key).toBeLessThan(0.5)
    }
    return marker.evaluate((node) => getComputedStyle(node).backgroundColor)
  }

  it('各组选中块随操作滑动，停在选中项上，装备与动作使用同一种墨黑色', async () => {
    const equipment = await choose('背部装备', '无')
    expect(equipment).toBe('rgb(36, 27, 34)')
    expect(await choose('动作', '挥手')).toBe(equipment)
    expect(await choose('视角', '侧面')).toBe(equipment)
    expect(await choose('人物模型', '纤细')).toBe(equipment)
    expect(await choose('披肩款式', '花瓣款')).toBe(equipment)
    expect(await choose('试穿版本', '原皮肤')).toBe(equipment)
    expect(await choose('选择要检视的图层', '改动')).toBe('rgb(255, 253, 249)')
  })

  it('香草草方块保留原右侧的阶梯草边，两侧逐像素对称', async () => {
    await page.getByRole('radio', { name: /^香草披风/ }).click()
    const rows = await page
      .locator('[data-theme=vanilla] svg path')
      .first()
      .evaluate((path) => {
        if (!(path instanceof SVGPathElement)) throw new Error('缺少草方块图案')
        return Array.from({ length: 16 }, (_row, y) =>
          Array.from({ length: 16 }, (_column, x) =>
            path.isPointInFill(new DOMPoint(x + 0.5, y + 0.5)) ? '#' : '.',
          ),
        )
      })
    expect(rows.slice(7, 10).map((row) => row.join(''))).toEqual([
      '##.##########.##',
      '##..########..##',
      '##....####....##',
    ])
    for (const row of rows) expect(row).toEqual(row.toReversed())
  })

  it('披风选框在同列向下、向上及跨列切换时都能滑动到目标', async () => {
    const group = '披风系列，按 Java 版发行时间排列'
    await choose(group, '眼眸花')
    await choose(group, '樱花')
    await choose(group, 'Twitch')
    await choose(group, '建造者')
  })

  it.each([1440, 390, 320])('%i 像素宽度下单款与多款的行高和作者位置一致', async (width) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 900 })
    const measure = async (cape: RegExp) => {
      await select(cape)
      await page.locator('[data-name=shawl-author][aria-busy=false]').waitFor()
      return page.getByText('披肩款式', { exact: true }).evaluate((label) => {
        const row = label.parentElement
        const author = row?.nextElementSibling
        if (!row || !author) throw new Error('缺少款式或作者行')
        return {
          height: row.getBoundingClientRect().height,
          labelTop: label.getBoundingClientRect().top + scrollY,
          authorTop: author.getBoundingClientRect().top + scrollY,
        }
      })
    }
    const single = await measure(/^香草披风/)
    expect(await measure(/^MCC披风/)).toEqual(single)
    expect(await measure(/^迁徙者披风/)).toEqual(single)
  })

  it('窄屏放大字号后，披肩说明长短变化不会推移下方图库', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 900 })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '24px'
    })
    const galleryTop = () =>
      page.locator('#cape-gallery-title').evaluate((el) => el.getBoundingClientRect().top + scrollY)
    await page
      .locator('[data-name=asset-cape]')
      .getByText(/系带款 · 粗壮版/)
      .waitFor()
    const top = await galleryTop()
    await select('花瓣款')
    await page
      .locator('[data-name=asset-cape]')
      .getByText(/花瓣款 · 粗壮适配/)
      .waitFor()
    expect(await galleryTop()).toBe(top)
  })

  it('披风图库只有一个随选框移动的对勾，跨在右上角且不遮挡点击', async () => {
    const gallery = page.getByRole('radiogroup', { name: /^披风系列/ })
    const badge = gallery.locator('[data-name=cape-badge]')
    expect(await badge.count()).toBe(1)
    const checkCorner = async () => {
      const offset = await badge.evaluate((element) => {
        const marker = element.closest('.choice-indicator')
        if (!marker) return null
        const { top, right } = marker.getBoundingClientRect()
        const box = element.getBoundingClientRect()
        return {
          crossesTop: box.top < top && box.bottom > top,
          crossesRight: box.left < right && box.right > right,
          pointerEvents: getComputedStyle(element).pointerEvents,
        }
      })
      expect(offset).toEqual({ crossesTop: true, crossesRight: true, pointerEvents: 'none' })
    }
    await checkCorner()
    await gallery.getByText('雪傀儡', { exact: true }).click()
    await settled(gallery)
    await checkCorner()
  })

  it('按住最右侧标签时滑块只在自身中心收缩，松手后恢复原位', async () => {
    const tabs = page.getByRole('tablist')
    const marker = tabs.locator('.choice-indicator')
    await tabs.getByRole('tab', { name: '改动' }).click()
    await settled(tabs)
    const rest = await marker.boundingBox()
    await page.mouse.down()
    await settled(tabs)
    const held = await marker.boundingBox()
    await page.mouse.up()
    await settled(tabs)
    if (!held || !rest) throw new Error('未找到贴图检视滑块')
    expect(held.width).toBeLessThan(rest.width)
    expect(held.x + held.width / 2).toBeCloseTo(rest.x + rest.width / 2)
    expect(await marker.boundingBox()).toEqual(rest)
  })

  it('窄屏查看原皮肤时隐藏装备，版本按钮和画布不会上下跳动', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 900 })
    const versions = page.getByRole('radiogroup', { name: '试穿版本' })
    const equipment = page.getByRole('radiogroup', { name: '背部装备' })
    const stage = page.locator('canvas[aria-keyshortcuts*=Home]')
    const geometry = () => Promise.all([versions.boundingBox(), stage.boundingBox()])
    await equipment.waitFor()
    const before = await geometry()
    await versions.getByRole('radio', { name: '原皮肤' }).click()
    expect(await equipment.count()).toBe(0)
    expect(await geometry()).toEqual(before)
    await versions.getByRole('radio', { name: '成品' }).click()
    expect(await equipment.isVisible()).toBe(true)
    expect(await geometry()).toEqual(before)
  })

  it('窗口改变尺寸时选中块直接对齐，下一次手动切换仍能滑动', async () => {
    await choose('选择要检视的图层', '改动')
    const shifts = await page.evaluateHandle(() => {
      const events: string[] = []
      document.addEventListener('transitionrun', (event) => {
        if (event.target instanceof Element && event.target.matches('.choice-indicator')) {
          events.push(event.propertyName)
        }
      })
      return events
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    await settled(page.getByRole('tablist'))
    expect(await shifts.jsonValue()).toEqual([])
    await shifts.dispose()
    await choose('选择要检视的图层', '成品')
  })

  it('减少动态效果时键盘切换直接就位，自由旋转时取消视角选中', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('radio', { name: '披风', exact: true }).press('ArrowRight')
    const group = page.getByLabel('背部装备', { exact: true })
    const marker = group.locator('.choice-indicator')
    const elytra = group.getByRole('radio', { name: '鞘翅', checked: true })
    expect(await marker.boundingBox()).toEqual(await elytra.boundingBox())
    expect(await marker.evaluate((el) => el.getAnimations().length)).toBe(0)
    const stage = page.locator('canvas[aria-keyshortcuts*=Home]')
    const view = page.getByLabel('视角', { exact: true })
    await stage.press('ArrowRight')
    expect(await view.getByRole('button', { pressed: true }).count()).toBe(0)
    expect(await view.locator('.choice-indicator').isVisible()).toBe(false)
    await stage.press('Home')
    expect(await view.getByRole('button', { pressed: true }).textContent()).toBe('正面')
    expect(await view.locator('.choice-indicator').isVisible()).toBe(true)
  })

  it('强制颜色下单选项、切换按钮和标签页失焦后仍有系统色选中描边', async () => {
    await page.emulateMedia({ forcedColors: 'active' })
    try {
      const expected = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('span'))
        probe.style.outline = '2px solid Highlight'
        const outline = getComputedStyle(probe).outline
        probe.remove()
        return { selected: true, focused: false, outline, outlineOffset: '-2px' }
      })
      const check = async (role: 'radio' | 'button' | 'tab', name: string, state: string) => {
        const option = page.getByRole(role, { name, exact: true })
        await option.click()
        await option.blur()
        await page.mouse.move(0, 0)
        const actual = await option.evaluate((el, attr) => {
          const selected = el.getAttribute(attr) === 'true'
          const { outline, outlineOffset } = getComputedStyle(el)
          return { selected, focused: el.matches(':focus'), outline, outlineOffset }
        }, state)
        expect.soft(actual, name).toEqual(expected)
      }
      await check('radio', '鞘翅', 'aria-checked')
      await check('button', '挥手', 'aria-pressed')
      await check('tab', '改动', 'aria-selected')
    } finally {
      await page.emulateMedia({ forcedColors: null })
    }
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

  it('下载按钮上浮后仍可从原来的下边缘按下', async () => {
    const button = page.getByRole('button', { name: '下载皮肤 PNG' })
    const box = await button.boundingBox()
    if (!box) throw new Error('下载按钮不可见')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1)
    await settled(button)
    await page.mouse.down()
    const pressed = await button.evaluate((el) => el.matches(':active'))
    await page.mouse.move(0, 0)
    await page.mouse.up()
    expect(pressed).toBe(true)
  })

  it('切换披肩立即标记忙碌，等待满 300 毫秒才显示提示，取消后不再闪现', async () => {
    await slowRequests()
    const notice = page.locator('[data-name=stage-pending]')
    await select('花瓣款')
    expect(await page.locator('canvas[aria-busy=true]').count()).toBe(1)
    await page.clock.runFor(299)
    expect(await notice.count()).toBe(0)

    await select('原皮肤')
    await page.clock.runFor(100)
    expect(await notice.count()).toBe(0)

    await select('成品')
    await page.clock.runFor(100)
    expect(await notice.count()).toBe(0)
    await select('白边款')
    await page.clock.runFor(200)
    expect(await notice.allTextContents()).toEqual(['正在更新预览'])
    await page.clock.runFor(300)
    await page.locator('canvas[aria-keyshortcuts*=Home][aria-busy=false]').waitFor()
    expect(await notice.count()).toBe(0)
  })

  it('跨系列切换时，披肩和背部装备接续加载共用一次等待', async () => {
    await slowRequests()
    await page.evaluate(() => {
      HTMLImageElement.prototype.decode = () => new Promise((resolve) => setTimeout(resolve, 500))
    })
    await select(/^香草披风/)
    await page.clock.runFor(300)
    const notice = page.locator('[data-name=stage-pending]')
    expect(await notice.allTextContents()).toEqual(['正在更新预览'])
    await page.clock.runFor(200)
    await page.locator('canvas[aria-label*="正在加载香草披风"]').waitFor()
    expect(await notice.allTextContents()).toEqual(['正在加载披风'])
    await page.clock.runFor(500)
    await page.locator('canvas[aria-label*="穿戴香草披风"]').waitFor()
    expect(await notice.count()).toBe(0)
  })

  it('作者等待满 300 毫秒再显示加载图标，换作者重新计时，切至站外作者立即清理', async () => {
    await slowRequests()
    const spinner = page.locator('[data-name=author-pending]')
    await select('白边款')
    await page.clock.runFor(200)
    await select(/^香草披风/)
    await page.clock.runFor(299)
    expect(await spinner.count()).toBe(0)
    await page.clock.runFor(1)
    expect(await spinner.count()).toBe(1)
    await select(/^樱花披风/)
    await select('花瓣款')
    await page.clock.runFor(600)
    expect(await spinner.count()).toBe(0)
    expect(await page.locator('[data-name=shawl-author]').textContent()).toContain('TornPaint')
  })

  it('作者链接在资料响应前保留平台标识和占位宽度', async () => {
    await page.route('https://atelier.test/api/author*', (route) =>
      route.fulfill({
        json: {
          name: '新作者很长名字',
          avatar: 'https://i0.hdslb.com/bfs/face/example.jpg',
        },
      }),
    )
    await slowRequests()
    const link = page.locator('[data-name=shawl-author]')
    await select('白边款')
    const before = await link.boundingBox()
    expect(await link.locator('[data-name=author-platform]').textContent()).toBe('B 站')
    expect(await link.locator('[data-name=author-name]').textContent()).toBe('查看作者主页')
    await page.clock.runFor(299)
    expect(await link.locator('[data-name=author-platform]').textContent()).toBe('B 站')
    expect(await link.locator('[data-name=author-name]').textContent()).toBe('查看作者主页')
    await page.clock.runFor(201)
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '新作者很长名字',
    )
    expect(await link.locator('[data-name=author-platform]').textContent()).toBe('B 站')
    expect(
      await link.locator('[data-name=author-name]').evaluate((element) => {
        const style = getComputedStyle(element)
        return { minWidth: style.minWidth, maxWidth: style.maxWidth }
      }),
    ).toEqual({ minWidth: '0px', maxWidth: '130px' })
    if (!before || !(await link.boundingBox())) throw new Error('作者链接不可见')
  })

  it('首屏准备试穿台和素材载入提示共用 300 毫秒延迟', async () => {
    await slowRequests(true)
    await page.locator('[data-name=asset-skin]').waitFor()
    const initial = page.getByText('正在准备试穿台')
    const labels = page.getByText('正在载入…')
    await page.clock.runFor(299)
    expect(await initial.count()).toBe(0)
    expect(await labels.count()).toBe(0)
    await page.clock.runFor(1)
    expect(await initial.count()).toBe(1)
    expect(await labels.count()).toBe(2)
    await page.clock.runFor(200)
    await page.getByRole('button', { name: '下载皮肤 PNG' }).waitFor()
    expect(await initial.count()).toBe(0)
    expect(await labels.count()).toBe(0)
  })

  it('恢复示例立即阻止误下载，短等待不遮盖素材或改变导出样式', async () => {
    await select('纤细')
    await slowRequests()
    const exportButton = page.locator('section[aria-labelledby=export-title] button')
    const thumbnails = page.locator('[data-name=asset-dropzone] .loading-feedback')
    await page.getByRole('button', { name: '恢复示例' }).dispatchEvent('click')
    await page.clock.runFor(299)
    expect(await exportButton.isDisabled()).toBe(true)
    expect(await exportButton.textContent()).toBe('下载皮肤 PNG')
    expect(await exportButton.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    expect(await thumbnails.count()).toBe(0)
    await page.clock.runFor(1)
    expect(await exportButton.textContent()).toBe('正在准备皮肤…')
    expect(await thumbnails.count()).toBe(2)
    await page.clock.runFor(200)
    await page.getByRole('button', { name: '下载皮肤 PNG' }).waitFor()
    expect(await exportButton.isEnabled()).toBe(true)
    expect(await thumbnails.count()).toBe(0)
  })
})
