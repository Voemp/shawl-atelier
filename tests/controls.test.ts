/// <reference lib="dom" />

import type { Browser, Locator, Page } from 'playwright-core'

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { scaleNearest } from '../src/core/compose'
import { OFFICIAL_CAPES, OFFICIAL_CAPE_IDS } from '../src/core/official-capes'
import { decodePngRaster, encodePngRaster } from '../src/lib/png'
import { chrome, createTestPage, launchBrowser } from './browser'

function delayFetch() {
  const load = window.fetch
  window.fetch = async (...args) => {
    await new Promise((resolve) => setTimeout(resolve, 500))
    return load(...args)
  }
}

type FetchWindow = Window & { assetFetches?: string[] }

function trackAssetFetches() {
  const calls: string[] = []
  const load = window.fetch
  ;(window as FetchWindow).assetFetches = calls
  window.fetch = (input, init) => {
    calls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    return load(input, init)
  }
}

function readAssetFetches() {
  return ((window as FetchWindow).assetFetches ?? []).filter((url) => {
    if (url.startsWith('data:image/png')) return true
    const { origin, pathname } = new URL(url, location.href)
    return origin === location.origin && pathname.endsWith('.png')
  }).length
}

function clearAssetFetches() {
  const state = window as FetchWindow
  if (state.assetFetches) state.assetFetches.length = 0
}

function deferred() {
  let settle: (() => void) | undefined
  const promise = new Promise<void>((resolve) => {
    settle = resolve
  })
  return {
    promise,
    resolve() {
      if (!settle) throw new Error('Deferred is not ready')
      settle()
    },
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
    browser = await launchBrowser()
  })

  afterAll(async () => {
    await browser.close()
  })

  beforeEach(async () => {
    page = await createTestPage(browser)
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

  async function authorView() {
    return page.locator('[data-name=shawl-author]').evaluate((link) => {
      const texts = new Map<string, string>()
      for (const element of link.querySelectorAll('[data-name]')) {
        const name = element.getAttribute('data-name')
        if (name) texts.set(name, element.textContent.trim())
      }
      return {
        text: link.textContent.trim(),
        name: texts.get('author-name') ?? '',
        platform: texts.get('author-platform') ?? '',
        href: link.getAttribute('href') ?? '',
        busy: link.getAttribute('aria-busy') ?? '',
        spinner: Boolean(document.querySelector('[data-name=author-pending]')),
        retry: Boolean(document.querySelector('button[aria-label="重试加载作者资料"]')),
      }
    })
  }

  function holdAuthorRoutes(names: Record<string, string>) {
    const requests: string[] = []
    const pending: Array<{
      uid: string
      released: boolean
      release: () => void
      settled: Promise<void>
    }> = []
    const arrivals: Array<() => void> = []

    void page.route('https://atelier.test/api/author*', async (route) => {
      const uid = new URL(route.request().url()).searchParams.get('uid') ?? ''
      requests.push(uid)
      for (const wake of arrivals.splice(0)) wake()
      const gate = deferred()
      const handled = deferred()
      pending.push({
        uid,
        released: false,
        release: () => gate.resolve(),
        settled: handled.promise,
      })
      await gate.promise
      await route.fulfill({
        json: {
          name: names[uid] ?? '作者',
          avatar: `https://i0.hdslb.com/bfs/face/${uid}.jpg`,
        },
      })
      handled.resolve()
    })

    return {
      requests,
      async waitFor(count: number) {
        if (requests.length >= count) return
        await new Promise<void>((resolve) => {
          const check = () => {
            if (requests.length >= count) resolve()
            else arrivals.push(check)
          }
          check()
        })
      },
      async release(uid: string) {
        const request = pending.find((item) => item.uid === uid && !item.released)
        if (!request) throw new Error('没有待释放的作者请求：' + uid)
        request.released = true
        request.release()
        await request.settled
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
        )
      },
    }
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
    const group = '披风系列，按发行时间排列'
    await choose(group, '眼眸花')
    await choose(group, '樱花')
    await choose(group, 'Twitch')
    await choose(group, '建造者')
  })

  it('默认选中有披肩，切到全部后可查看没有内置款的披风', async () => {
    const filters = page.getByRole('radiogroup', { name: '筛选披风' })
    const gallery = page.getByRole('radiogroup', { name: /^披风系列/ })
    const hint = page.getByText('上下滚动', { exact: true })
    expect(await hint.isVisible()).toBe(true)
    expect(await filters.getByRole('radio', { name: /^有披肩/, checked: true }).count()).toBe(1)
    expect(await gallery.getByRole('radio').count()).toBe(19)
    expect(await gallery.getByRole('radio', { name: /暂无内置披肩/ }).count()).toBe(0)
    await filters.getByRole('radio', { name: /^全部/ }).click()
    expect(await hint.isVisible()).toBe(true)
    expect(await gallery.getByRole('radio').count()).toBe(34)
    expect(await gallery.getByRole('radio', { name: /暂无内置披肩/ }).count()).toBe(15)
    expect(await gallery.getByRole('radio', { name: /^樱花披风/, checked: true }).count()).toBe(1)
  })

  it(
    '浏览全部披风并试穿八款冬日披肩，两种臂型与鞘翅共用一次本地精灵图请求',
    { timeout: 20000 },
    async () => {
      const requests: string[] = []
      page.on('request', (request) => {
        const { hostname, pathname } = new URL(request.url())
        if (
          /official-capes-.*\.png$/.test(pathname) ||
          /minecraft\.(net|wiki)$|namemc\.com$/.test(hostname)
        ) {
          requests.push(request.url())
        }
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.reload()
      await page.locator('canvas[aria-label*="穿戴樱花披风"]').waitFor()
      await select(/^全部/)
      const gallery = page.getByRole('radiogroup', { name: /^披风系列/ })
      const thumbs = gallery.locator('canvas')
      const pixels = await thumbs.evaluateAll((canvases) =>
        canvases.map((canvas) => {
          if (!(canvas instanceof HTMLCanvasElement)) return []
          const context = canvas.getContext('2d')
          return context ? Array.from(context.getImageData(0, 0, 10, 16).data) : []
        }),
      )
      const faces = await Promise.all(
        OFFICIAL_CAPE_IDS.map(async (id) => {
          const file = OFFICIAL_CAPES[id].englishName + '.png'
          const image = await decodePngRaster(readFileSync(join('src/assets/capes/source', file)))
          const face: number[] = []
          for (let y = 1; y <= 16; y++) {
            const start = (y * image.width + 1) * 4
            face.push(...image.data.subarray(start, start + 40))
          }
          return face
        }),
      )
      expect(pixels).toEqual(faces)
      await select(/^有披肩/)

      async function tryPair(name: string, english: string, first: string, second: string) {
        const tile = gallery.getByRole('radio', { name: new RegExp(english) })
        expect(await tile.getAttribute('title')).toContain('待发放')
        await tile.click()
        await page.locator(`canvas[aria-label*="穿戴${name}披风"]`).waitFor()
        const icons = page.locator('[data-theme] svg')
        expect(await icons.count()).toBe(2)
        const motifs = await icons.evaluateAll((nodes) => nodes.map((node) => node.innerHTML))
        expect(motifs[0]).toBe(motifs[1])
        expect(await icons.first().locator('path').count()).toBe(1)
        await page.getByText(first + ' · 粗壮版', { exact: true }).waitFor()
        const author = page.locator('a[href="https://space.bilibili.com/274872752"]')
        await author.waitFor()
        expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_' + name + '_' + first)
        await select('纤细')
        await page.getByText(first + ' · 纤细版', { exact: true }).waitFor()
        await select(second)
        await page.getByText(second + ' · 纤细版', { exact: true }).waitFor()
        await author.waitFor()
        expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_' + name + '_' + second)
        await select('鞘翅')
        await page.locator(`canvas[aria-label*="穿戴${name}鞘翅"]`).waitFor()
        await select('粗壮')
        await page.getByText(second + ' · 粗壮版', { exact: true }).waitFor()
        await select('披风')
      }
      await tryPair('冷肩', 'Cold Shoulder', '雪松', '霜眠')
      await tryPair('冬翼', 'Winter Wings', '冰羽', '萤翼')
      await tryPair('扑跃', 'Pounce', '绯绒', '白尾')
      await tryPair('雪崩', 'Avalanche', '霜冠', '金穗')
      expect(requests).toHaveLength(1)
      expect(requests[0]).toMatch(/^https:\/\/atelier\.test\/assets\/official-capes-[\w-]+\.png$/)
    },
  )

  it('精灵图加载失败仍能导出，重试同步恢复缩略图与试穿台', async () => {
    let ready = false
    let retries = 0
    await page.route('**/assets/official-capes-*.png', (route) => {
      if (!ready) return route.fulfill({ status: 503, body: '' })
      retries++
      return route.fulfill({ path: join('dist', new URL(route.request().url()).pathname) })
    })
    await page.reload()
    const retry = page.getByRole('button', { name: '重试加载樱花披风' })
    await retry.waitFor()
    expect(await page.getByRole('button', { name: '下载皮肤 PNG' }).isEnabled()).toBe(true)
    const visible = () =>
      page.locator('[data-name=cape-tile] canvas').evaluateAll(
        (nodes) =>
          nodes.filter(
            (node) =>
              node instanceof HTMLCanvasElement &&
              node
                .getContext('2d')
                ?.getImageData(0, 0, 10, 16)
                .data.some((v, i) => i % 4 === 3 && v > 0),
          ).length,
      )
    expect(await visible()).toBe(0)
    ready = true
    await retry.click()
    await page.locator('canvas[aria-label*="穿戴樱花披风"]').waitFor()
    expect(await visible()).toBe(19)
    expect(retries).toBe(1)
  })

  it('无配套款时单独试穿披风和鞘翅，筛选不换装，恢复示例后重新显示内置款', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const gallery = page.getByRole('radiogroup', { name: /^披风系列/ })
    const stage = page.locator('canvas[aria-keyshortcuts*=Home]')
    const download = page.getByRole('button', { name: '下载皮肤 PNG' })
    await select(/^全部/)
    await select('无')
    await select('原皮肤')
    await select(/^MINECON 2011披风/)
    await page.locator('canvas[aria-label*="穿戴MINECON 2011披风"]').waitFor()
    expect(await page.getByRole('button', { name: '背面', pressed: true }).count()).toBe(1)
    expect(await page.getByText('暂无内置披肩', { exact: true }).isVisible()).toBe(true)
    expect(await page.locator('[data-name=shawl-author]').count()).toBe(0)
    expect(await page.getByRole('radiogroup', { name: '披肩款式' }).count()).toBe(0)
    expect(await page.locator('canvas[aria-label^=原皮肤图层]').count()).toBe(1)
    expect(await page.getByLabel('文件名').inputValue()).toBe('')
    expect(await page.getByLabel('文件名').isDisabled()).toBe(true)
    expect(await download.isDisabled()).toBe(true)
    expect(await download.getAttribute('aria-busy')).toBe('false')

    await select('鞘翅')
    await select(/^有披肩/)
    expect(await gallery.getByRole('radio').count()).toBe(19)
    expect(await gallery.getByRole('radio', { checked: true }).count()).toBe(0)
    expect(await stage.getAttribute('aria-label')).toContain('穿戴MINECON 2011鞘翅')
    await select(/^全部/)
    await gallery
      .getByRole('radio', { name: /^MINECON 2011披风/, checked: true })
      .press('ArrowRight')
    await page.locator('canvas[aria-label*="穿戴MINECON 2012鞘翅"]').waitFor()
    await select(/^入侵披风/)
    await page.getByText('入侵 · Menace', { exact: true }).waitFor()
    await page.locator('canvas[aria-label*="穿戴入侵鞘翅"]').waitFor()
    await page.getByRole('button', { name: '恢复示例' }).click()
    await page.getByRole('alertdialog', { name: '恢复示例搭配？' }).waitFor()
    await page.getByRole('button', { name: '确认恢复' }).click()
    await page.locator('canvas[aria-label*="穿戴樱花披风"]').waitFor()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_樱花_系带款')
    expect(await download.isEnabled()).toBe(true)
    expect(await page.locator('canvas[aria-label^=成品图层]').count()).toBe(1)
  })

  it('从披风下方上传后可跨系列试穿，导出只叠加本地图层，显式换用内置款才替换', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('button', { name: '侧面', exact: true }).click()
    await select(/^全部/)
    await select(/^月光小径披风/)
    await page.locator('canvas[aria-label*="穿戴月光小径披风"]').waitFor()
    expect(await page.getByRole('button', { name: '侧面', pressed: true }).count()).toBe(1)
    const requests = await trackImportRequests()
    const picker = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: '上传披肩', exact: true }).click()
    await (
      await picker
    ).setFiles({
      name: '月光.png',
      mimeType: 'image/png',
      buffer: readFileSync('src/assets/shawls/SakuraCape.png'),
    })
    await page.getByText('正在使用自定义披肩').waitFor()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_自定义_月光')
    expect(await page.getByRole('radio', { name: /^月光小径披风/, checked: true }).count()).toBe(1)
    await page.getByLabel('文件名').fill('保留名字')
    await select('鞘翅')
    await select(/^薄煎饼披风/)
    await page.locator('canvas[aria-label*="穿戴薄煎饼鞘翅"]').waitFor()
    await select(/^香草披风/)
    await page.locator('canvas[aria-label*="穿戴香草鞘翅"]').waitFor()
    expect(await page.locator('[data-name=shawl-author]').count()).toBe(0)
    expect(await page.locator('#cape-name').textContent()).toBe('月光')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: '下载皮肤 PNG' }).click()
    const result = await download
    expect(result.suggestedFilename()).toBe('保留名字.png')
    const actual = await decodePngRaster(readFileSync(await result.path()))
    const expected = await decodePngRaster(
      readFileSync('tests/fixtures/Skin_SakuraCape.expected.png'),
    )
    expect(actual.data).toEqual(expected.data)
    expect(requests).toEqual([])
    await page.getByRole('button', { name: '换用内置款' }).click()
    await page.getByText('经典款 · 粗壮版').waitFor()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_香草_经典款')
    expect(await page.locator('[data-name=shawl-author]').count()).toBe(1)
    await page.getByRole('button', { name: '移除披肩' }).press('Space')
    expect(
      await page
        .getByRole('button', { name: '选择披肩图层 PNG' })
        .evaluate((el) => el.matches(':focus')),
    ).toBe(true)
    expect(await page.getByRole('button', { name: '下载皮肤 PNG' }).isDisabled()).toBe(true)
    expect(await page.locator('canvas[aria-label*="穿戴香草鞘翅"]').count()).toBe(1)
    await page.getByRole('button', { name: '使用内置款' }).click()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_香草_经典款')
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

  it('窄屏页脚声明位于版权和链接上方，宽屏仍在两者之间', async () => {
    const footer = page.getByRole('contentinfo')
    const check = async (width: number) => {
      await page.setViewportSize({ width, height: 800 })
      const [notice, copyright, links] = await Promise.all([
        footer.getByText(/^非 Minecraft 官方工具/).boundingBox(),
        footer.getByText(/©.*Voemp/).boundingBox(),
        footer.getByRole('navigation', { name: '项目与开发者' }).boundingBox(),
      ])
      if (!notice || !copyright || !links) throw new Error('页脚信息不完整')
      if (width < 840) {
        expect(notice.y + notice.height, `${width}px`).toBeLessThanOrEqual(
          Math.min(copyright.y, links.y),
        )
      } else {
        expect(notice.x).toBeGreaterThanOrEqual(copyright.x + copyright.width)
        expect(notice.x + notice.width).toBeLessThanOrEqual(links.x)
      }
    }
    await check(320)
    await check(839)
    await check(840)
  })

  it('各屏宽的下载区均移除本机处理提示，窄屏导出失败时仍可重试', async () => {
    const panel = page.locator('section[aria-labelledby=export-title]')
    const check = async (width: number) => {
      await page.setViewportSize({ width, height: 800 })
      await panel.getByRole('button', { name: '下载皮肤 PNG' }).waitFor()
      expect(await panel.textContent(), `${width}px`).not.toContain('文件只在本机处理，不会上传。')
    }
    await check(1440)
    await check(380)
    await check(320)

    await page.evaluate(() => {
      const create = URL.createObjectURL.bind(URL)
      URL.createObjectURL = () => {
        URL.createObjectURL = create
        throw new Error('模拟下载失败')
      }
    })
    await panel.getByRole('button', { name: '下载皮肤 PNG' }).click()
    await panel.getByRole('alert').waitFor()
    const download = page.waitForEvent('download')
    await panel.getByRole('button', { name: '重新下载 PNG' }).click()
    await download
    await panel.getByRole('alert').waitFor({ state: 'detached' })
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

  it('改名和预览原皮肤时复用成品 PNG，切换模型后重新编码', async () => {
    const exported = await page.evaluateHandle(() => {
      const blobs: Blob[] = []
      const create = URL.createObjectURL.bind(URL)
      URL.createObjectURL = (source) => {
        if (source instanceof Blob && source.type === 'image/png') blobs.push(source)
        return create(source)
      }
      return blobs
    })
    const saveAs = async () => {
      const download = page.waitForEvent('download')
      await page.locator('section[aria-labelledby=export-title] button').click()
      return (await download).suggestedFilename()
    }
    expect(await saveAs()).toBe('Skin_樱花_系带款.png')
    await page.getByLabel('文件名').fill('另存一份')
    await select('原皮肤')
    expect(await saveAs()).toBe('另存一份.png')
    await select('纤细')
    expect(await saveAs()).toBe('另存一份.png')
    expect(
      await exported.evaluate((files) => [
        files.length,
        files[0] === files[1],
        files[1] === files[2],
      ]),
    ).toEqual([3, true, false])
    await exported.dispose()
  })

  async function trackImportRequests() {
    // 初始试穿完成后，导入和导出均无需联网。记录所有请求，不依赖文件名或编码方式。
    await page.locator('canvas[aria-keyshortcuts*=Home][aria-busy=false]').waitFor()
    const requests: string[] = []
    page.on('request', (request) => {
      requests.push(`${request.method()} ${request.url()}`)
    })
    return requests
  }

  async function downloadSkin() {
    const event = page.waitForEvent('download')
    await page.getByRole('button', { name: '下载皮肤 PNG' }).click()
    const download = await event
    const bytes = readFileSync(await download.path())
    return { bytes, image: await decodePngRaster(bytes), name: download.suggestedFilename() }
  }

  it('高清成品可切换到官网版，预览和下载同步，原尺寸仍能无损取回', async () => {
    const requests = await trackImportRequests()
    const skin = await decodePngRaster(readFileSync('src/assets/examples/Skin_Squint.png'))
    const input = page.locator('[data-name=asset-skin] input[type=file]')
    await input.setInputFiles({
      name: '高清.png',
      mimeType: 'image/png',
      buffer: Buffer.from(await encodePngRaster(scaleNearest(skin, 1024, 1024))),
    })
    const stats = page.locator('[data-name=export-stats]')
    await stats.getByText('1024 × 1024').waitFor()
    await page.getByLabel('文件名').fill('手动命名')
    const original = await downloadSkin()
    expect(original.bytes.length).toBeGreaterThan(16_384)
    expect(original.image.width).toBe(1024)
    const panel = page.getByRole('region', { name: '导出皮肤' })
    expect(await panel.textContent()).toContain('16 KiB')
    const target = panel.getByRole('radio', { name: '官网版 64×64' })
    await target.press('Space')
    await stats.getByText('64 × 64').waitFor()
    const preview = page.locator('canvas[aria-label^=成品]')
    expect(await preview.getAttribute('width')).toBe('64')
    const compact = await downloadSkin()
    expect(compact.name).toBe('手动命名.png')
    expect(compact.bytes.length).toBeLessThanOrEqual(16_384)
    expect(compact.image).toEqual(scaleNearest(original.image, 64, 64))

    await panel.getByRole('radio', { name: '原尺寸' }).click()
    await stats.getByText('1024 × 1024').waitFor()
    expect(await preview.getAttribute('width')).toBe('1024')
    expect((await downloadSkin()).bytes.equals(original.bytes)).toBe(true)
    expect(requests).toEqual([])
  })

  it('64×64 无损压缩仍超限时提示官网版，切换后保留所有模型像素', async () => {
    const data = new Uint8ClampedArray(64 * 64 * 4)
    let seed = 18
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      data[i] = seed >>> 24
    }
    const layer = new Uint8ClampedArray(data.length)
    layer.set([150, 30, 40, 255], (20 * 64 + 55) * 4)
    const input = page.locator('[data-name=asset-skin] input[type=file]')
    await input.setInputFiles({
      name: '复杂.png',
      mimeType: 'image/png',
      buffer: Buffer.from(await encodePngRaster({ width: 64, height: 64, data })),
    })
    await page.locator('[data-name=asset-cape] input[type=file]').setInputFiles({
      name: '点.png',
      mimeType: 'image/png',
      buffer: Buffer.from(await encodePngRaster({ width: 64, height: 64, data: layer })),
    })
    await page.getByText('自定义 PNG', { exact: true }).waitFor()
    const target = page.getByRole('radio', { name: '官网版 64×64' })
    expect(await target.count()).toBe(0)
    const original = await downloadSkin()
    expect(original.bytes.length).toBeGreaterThan(16_384)
    expect(await page.getByRole('region', { name: '导出皮肤' }).textContent()).toContain('16 KiB')
    await target.click()
    const compact = await downloadSkin()
    expect(compact.name).toBe('Skin_Java_自定义_点.png')
    expect(compact.bytes.length).toBeLessThanOrEqual(16_384)
    const expected = original.image.data.slice()
    for (let y = 16; y < 48; y++) expected.fill(0, (y * 64 + 56) * 4, (y + 1) * 64 * 4)
    expect(compact.image.data).toEqual(expected)

    await input.setInputFiles('src/assets/examples/Skin_Squint.png')
    await target.waitFor({ state: 'detached' })
    expect((await downloadSkin()).bytes.length).toBeLessThanOrEqual(16_384)
  })

  it('键盘选择支持重选同一 PNG，错误文件不替换素材，上传内容仅在本机合成和导出', async () => {
    const requests = await trackImportRequests()
    const zone = page.locator('[data-name=asset-skin]')
    const trigger = zone.getByRole('button', { name: '更换皮肤 PNG' })
    const picker = page.waitForEvent('filechooser')
    await trigger.press('Space')
    const skin = new Uint8ClampedArray(128 * 128 * 4)
    skin.set([10, 20, 30, 255], skin.length - 4)
    const file = {
      name: '本地样本.png',
      mimeType: 'image/png',
      buffer: Buffer.from(await encodePngRaster({ width: 128, height: 128, data: skin })),
    }
    await (await picker).setFiles(file)
    await zone.getByText('128 × 128 · PNG').waitFor()
    expect(await trigger.evaluate((el) => el.matches(':focus'))).toBe(true)
    const input = zone.locator('input[type=file]')
    expect(await input.inputValue()).toBe('')
    await input.setInputFiles({ ...file, buffer: Buffer.from('bad') })
    await zone.getByRole('alert').waitFor()
    expect(await zone.getByRole('alert').textContent()).toContain('已保留上一张皮肤')
    await input.setInputFiles(file)
    await zone.getByRole('alert').waitFor({ state: 'detached' })
    expect(await input.inputValue()).toBe('')

    const layer = new Uint8ClampedArray(64 * 64 * 4)
    layer.set([120, 140, 160, 255])
    const png = await encodePngRaster({ width: 64, height: 64, data: layer })
    const cape = page.locator('[data-name=asset-cape]')
    const upload = cape.getByRole('button', { name: '上传自定义披肩图层 PNG' })
    await upload.focus()
    await upload.evaluate(
      (button, bytes) => {
        const clipboardData = new DataTransfer()
        clipboardData.items.add(
          new File([Uint8Array.from(bytes)], '粘贴.png', { type: 'image/png' }),
        )
        button.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
        )
      },
      [...png],
    )
    await cape.getByText('自定义 PNG').waitFor()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: '下载皮肤 PNG' }).click()
    const result = await download
    expect(result.suggestedFilename()).toBe('Skin_自定义_粘贴.png')
    const image = await decodePngRaster(readFileSync(await result.path()))
    expect([image.width, image.height]).toEqual([128, 128])
    expect([...image.data.subarray(0, 8)]).toEqual([120, 140, 160, 255, 120, 140, 160, 255])
    expect([...image.data.subarray(-4)]).toEqual([10, 20, 30, 255])
    expect(requests).toEqual([])
  })

  it('拖入混合文件只读取选中的 PNG，单独拖入错误格式时保留上一张', async () => {
    const requests = await trackImportRequests()
    const zone = page.locator('[data-name=asset-cape] [data-name=asset-dropzone]')
    const png = readFileSync(join('src', 'assets', 'shawls', 'SakuraCape.png'))
    const mixed = await page.evaluateHandle(
      (bytes) => {
        const transfer = new DataTransfer()
        transfer.items.add(new File(['bad'], '无效.jpg', { type: 'image/jpeg' }))
        transfer.items.add(new File([Uint8Array.from(bytes)], '拖入.png', { type: 'image/png' }))
        return transfer
      },
      [...png],
    )
    await zone.dispatchEvent('dragenter', { dataTransfer: mixed })
    await zone.locator('[data-name=drop-veil]').waitFor()
    await zone.dispatchEvent('drop', { dataTransfer: mixed })
    await zone.getByText('自定义 PNG').waitFor()
    expect(await zone.locator('[data-name=drop-veil]').isVisible()).toBe(false)
    expect(await page.locator('#cape-name').textContent()).toBe('拖入')
    expect(await page.locator('#cape-error').count()).toBe(0)
    await mixed.evaluate((transfer) => transfer.items.remove(1))
    await zone.dispatchEvent('drop', { dataTransfer: mixed })
    await page.locator('#cape-error').waitFor()
    expect(await page.locator('#cape-name').textContent()).toBe('拖入')
    expect(await page.getByRole('button', { name: '下载皮肤 PNG' }).isEnabled()).toBe(true)
    await mixed.dispose()
    expect(requests).toEqual([])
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

  it('精灵图已就绪时跨系列切换只等待披肩，背部装备无需额外解码', async () => {
    await slowRequests()
    await page.evaluate(trackAssetFetches)
    await select(/^香草披风/)
    await page.clock.runFor(300)
    const notice = page.locator('[data-name=stage-pending]')
    expect(await notice.allTextContents()).toEqual(['正在更新预览'])
    await page.clock.runFor(200)
    await page.locator('canvas[aria-label*="穿戴香草披风"]').waitFor()
    expect(await notice.count()).toBe(0)
    expect(await page.evaluate(readAssetFetches)).toBe(2)
  })

  it('首次读取精灵图期间切换系列和装备，完成后只显示最新选择', async () => {
    const gate = deferred()
    let requests = 0
    await page.route('**/assets/official-capes-*.png', async (route) => {
      requests++
      await gate.promise
      await route.fulfill({ path: join('dist', new URL(route.request().url()).pathname) })
    })
    try {
      await page.reload()
      await page.locator('canvas[aria-label*="正在加载樱花披风"]').waitFor()
      await select(/^冬翼披风/)
      await page.locator('canvas[aria-label*="正在加载冬翼披风"]').waitFor()
      await page.getByText('正在加载披风', { exact: true }).waitFor()
      await select('鞘翅')
      await page.locator('canvas[aria-label*="正在加载冬翼鞘翅"]').waitFor()
      await page.getByText('正在加载鞘翅', { exact: true }).waitFor()
    } finally {
      gate.resolve()
    }
    await page.locator('canvas[aria-label*="穿戴冬翼鞘翅"]').waitFor()
    expect(await page.locator('[data-name=stage-pending]').count()).toBe(0)
    expect(requests).toBe(1)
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

  it('切换披肩时保留上一位作者，资料就绪后再整体替换并复用缓存', async () => {
    const authors = holdAuthorRoutes({
      '1752638200': '作者丙',
      '170651403': '作者乙',
      '373100342': '作者甲',
    })
    await select('白边款')
    await authors.waitFor(1)
    expect((await authorView()).name).toBe('')
    await authors.release('373100342')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者甲',
    )
    expect((await authorView()).busy).toBe('false')

    await select(/^香草披风/)
    await authors.waitFor(2)
    const pending = await authorView()
    expect(pending).toMatchObject({
      name: '作者甲',
      platform: 'B 站',
      href: 'https://space.bilibili.com/373100342',
      busy: 'true',
      spinner: false,
      retry: false,
    })
    expect(pending.text).not.toMatch(/查看作者主页|作者资料/)

    await authors.release('170651403')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者乙',
    )
    expect(await authorView()).toMatchObject({
      name: '作者乙',
      platform: 'B 站',
      href: 'https://space.bilibili.com/170651403',
      busy: 'false',
      spinner: false,
    })

    await select(/^15周年披风/)
    await page.waitForFunction(() =>
      document
        .querySelector('[data-name=shawl-author]')
        ?.getAttribute('href')
        ?.endsWith('/373100342'),
    )
    expect((await authorView()).name).toBe('作者甲')
    expect(authors.requests).toEqual(['373100342', '170651403'])

    await select(/^香草披风/)
    await page.waitForFunction(() =>
      document
        .querySelector('[data-name=shawl-author]')
        ?.getAttribute('href')
        ?.endsWith('/170651403'),
    )
    expect((await authorView()).name).toBe('作者乙')
    expect(authors.requests).toEqual(['373100342', '170651403'])
  })

  it('同一作者切款复用进行中的请求和已完成资料', async () => {
    const authors = holdAuthorRoutes({
      '373100342': '作者甲',
      '170651403': '作者乙',
    })
    await select(/^15周年披风/)
    await authors.waitFor(1)
    await authors.release('373100342')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者甲',
    )

    await select('长款')
    await authors.waitFor(2)
    expect(await authorView()).toMatchObject({ name: '作者甲', busy: 'true' })
    expect(authors.requests).toEqual(['373100342', '170651403'])

    await select('外套')
    expect(await authorView()).toMatchObject({ name: '作者甲', busy: 'true' })
    expect(authors.requests).toEqual(['373100342', '170651403'])

    await authors.release('170651403')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者乙',
    )
    expect(await authorView()).toMatchObject({ name: '作者乙', busy: 'false', spinner: false })
    expect(authors.requests).toEqual(['373100342', '170651403'])

    await select('长款')
    expect(await authorView()).toMatchObject({
      name: '作者乙',
      href: 'https://space.bilibili.com/170651403',
      busy: 'false',
    })
    expect(authors.requests).toEqual(['373100342', '170651403'])
  })

  it('快速切回已缓存作者时忽略迟到资料，并把已完成资料留在缓存', async () => {
    const authors = holdAuthorRoutes({
      '373100342': '作者甲',
      '170651403': '作者乙',
    })
    await select('白边款')
    await authors.waitFor(1)
    await authors.release('373100342')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者甲',
    )

    await select(/^香草披风/)
    await authors.waitFor(2)
    expect((await authorView()).name).toBe('作者甲')

    await select(/^MCC披风/)
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-name=shawl-author]')
          ?.getAttribute('href')
          ?.endsWith('/373100342') &&
        document.querySelector('[data-name=shawl-author]')?.getAttribute('aria-busy') === 'false',
    )
    expect((await authorView()).name).toBe('作者甲')

    await authors.release('170651403')
    expect(await authorView()).toMatchObject({
      name: '作者甲',
      href: 'https://space.bilibili.com/373100342',
      busy: 'false',
    })
    expect(authors.requests).toEqual(['373100342', '170651403'])

    await select(/^香草披风/)
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者乙',
    )
    expect(authors.requests).toEqual(['373100342', '170651403'])
  })

  it('作者资料失败后保留主页链接，可手动重试，同作者切款也会自动重试', async () => {
    const names: Record<string, string> = {
      '373100342': '作者甲',
      '170651403': '作者乙',
      '1752638200': '作者丙',
    }
    const attempts = new Map<string, number>()
    const failedOnce = new Set(['170651403', '1752638200'])
    await page.route('https://atelier.test/api/author*', (route) => {
      const uid = new URL(route.request().url()).searchParams.get('uid') ?? ''
      const attempt = (attempts.get(uid) ?? 0) + 1
      attempts.set(uid, attempt)
      if (failedOnce.has(uid) && attempt === 1) {
        return route.fulfill({ status: 502, json: { error: 'upstream_failed' } })
      }
      return route.fulfill({
        json: {
          name: names[uid] ?? '作者',
          avatar: `https://i0.hdslb.com/bfs/face/${uid}.jpg`,
        },
      })
    })
    const retry = page.getByRole('button', { name: '重试加载作者资料' })

    await select(/^15周年披风/)
    await select('长款')
    await retry.waitFor()
    const failed = await authorView()
    expect(failed).toMatchObject({
      name: '',
      platform: 'B 站',
      href: 'https://space.bilibili.com/170651403',
      busy: 'false',
      retry: true,
    })
    expect(failed.text).not.toMatch(/查看作者主页|作者资料/)
    expect(attempts.get('170651403')).toBe(1)

    await select('外套')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者乙',
    )
    expect(attempts.get('170651403')).toBe(2)
    expect(await retry.count()).toBe(0)
    expect(await authorView()).toMatchObject({ busy: 'false', retry: false })

    await select(/^樱花披风/)
    await retry.waitFor()
    expect(await authorView()).toMatchObject({
      name: '',
      platform: 'B 站',
      href: 'https://space.bilibili.com/1752638200',
      busy: 'false',
      retry: true,
    })
    expect(attempts.get('1752638200')).toBe(1)

    await retry.click()
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者丙',
    )
    expect(attempts.get('1752638200')).toBe(2)
    expect(await retry.count()).toBe(0)
    expect(await authorView()).toMatchObject({ name: '作者丙', busy: 'false' })
  })

  it('首屏作者资料就绪前不闪现占位文案，加载完成后直接显示昵称', async () => {
    const authors = holdAuthorRoutes({ '1752638200': '作者甲' })
    await page.reload()
    await page.locator('[data-name=shawl-author][aria-busy=true]').waitFor()
    await authors.waitFor(1)
    const pending = await authorView()
    expect(pending).toMatchObject({
      name: '',
      platform: 'B 站',
      href: 'https://space.bilibili.com/1752638200',
      busy: 'true',
    })
    expect(pending.text).not.toMatch(/查看作者主页|作者资料/)
    expect(await page.locator('[data-name=author-name]').count()).toBe(0)

    await authors.release('1752638200')
    await page.waitForFunction(
      () => document.querySelector('[data-name=author-name]')?.textContent === '作者甲',
    )
    expect(await authorView()).toMatchObject({
      name: '作者甲',
      platform: 'B 站',
      busy: 'false',
      spinner: false,
    })
  })

  it('示例皮肤先载入时，首屏不会闪现尚未添加披肩的提示和禁用的下载按钮', async () => {
    const shawl = readFileSync('src/assets/shawls/SakuraCape.png').toString('base64')
    await page.addInitScript((png) => {
      const load = window.fetch
      window.fetch = async (...args) => {
        if (args[0] === 'data:image/png;base64,' + png) {
          await new Promise<void>((resolve) => {
            window.addEventListener('release-shawl', () => resolve(), { once: true })
          })
        }
        return load(...args)
      }
    }, shawl)
    await page.reload()
    await page.locator('[data-name=asset-skin][aria-busy=false]').waitFor()
    expect(await page.locator('[data-name=asset-cape][aria-busy=true]').count()).toBe(1)
    expect(await page.getByText('添加披肩后可导出。', { exact: false }).count()).toBe(0)
    const download = page.getByRole('button', { name: '下载皮肤 PNG' })
    expect(await download.count()).toBe(0)
    await page.evaluate(() => window.dispatchEvent(new Event('release-shawl')))
    await download.waitFor()
    expect(await download.isEnabled()).toBe(true)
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

  it('3D 模块加载期间可切换款式并导出，加载完成后预览最新选择', async () => {
    const gate = deferred()
    await page.route('**/assets/three-*.js', async (route) => {
      await gate.promise
      await route.fallback()
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    const stage = page.locator('canvas[aria-keyshortcuts*=Home]')
    try {
      await page.getByText('正在准备 3D 试穿').waitFor()
      expect(await stage.count()).toBe(0)
      await select('花瓣款')
      await select('纤细')
      await page.locator('[data-name=asset-cape]').getByText('花瓣款 · 纤细版').waitFor()
      await page.getByRole('tab', { name: '改动' }).click()
      await page.locator('canvas[aria-label^=改动]').waitFor()
      const download = page.waitForEvent('download')
      await page.getByRole('button', { name: '下载皮肤 PNG' }).click()
      expect((await download).suggestedFilename()).toBe('Skin_樱花_花瓣款.png')
    } finally {
      gate.resolve()
    }
    await stage.waitFor()
    expect(await stage.getAttribute('aria-label')).toContain('纤细手臂')
    expect(await page.getByRole('tab', { name: '改动' }).getAttribute('aria-selected')).toBe('true')
  })

  it('3D 模块下载失败时保留贴图检视和导出', async () => {
    await page.route('**/assets/DressingStage-*.js', (route) => route.abort())
    await page.reload()
    await page.locator('[data-name=stage-fallback]').waitFor()
    await page.locator('canvas[aria-label^=成品]').waitFor()
    expect(await page.getByRole('button', { name: '下载皮肤 PNG' }).isEnabled()).toBe(true)
  })

  it('切换披肩立即阻止误下载，短等待不遮盖素材或改变导出样式', async () => {
    await slowRequests()
    const exportButton = page.locator('section[aria-labelledby=export-title] button')
    const thumbnails = page.locator('[data-name=asset-dropzone] .loading-feedback')
    await select('白边款')
    await page.clock.runFor(299)
    expect(await exportButton.isDisabled()).toBe(true)
    expect(await exportButton.textContent()).toBe('下载皮肤 PNG')
    expect(await exportButton.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    expect(await thumbnails.count()).toBe(0)
    await page.clock.runFor(1)
    expect(await exportButton.textContent()).toBe('正在准备皮肤…')
    expect(await thumbnails.count()).toBe(1)
    await page.clock.runFor(200)
    await page.getByRole('button', { name: '下载皮肤 PNG' }).waitFor()
    expect(await exportButton.isEnabled()).toBe(true)
    expect(await thumbnails.count()).toBe(0)
  })

  it('切回已载入的披肩复用缓存，不再重复读取素材', async () => {
    await page.evaluate(trackAssetFetches)

    await select('花瓣款')
    await page.locator('[data-name=asset-cape]').getByText('花瓣款 · 粗壮适配').waitFor()
    expect(await page.evaluate(readAssetFetches)).toBe(1)

    const busy = await page
      .locator('section[aria-labelledby=export-title] button')
      .evaluateHandle((button) => {
        const changes: string[] = []
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            if (record.oldValue === 'true' || button.getAttribute('aria-busy') === 'true')
              changes.push('busy')
          }
        })
        observer.observe(button, { attributeFilter: ['aria-busy'], attributeOldValue: true })
        return changes
      })
    await page.evaluate(clearAssetFetches)
    await select('系带款')
    await page.locator('[data-name=asset-cape]').getByText('系带款 · 粗壮版').waitFor()
    await select('花瓣款')
    await page.locator('[data-name=asset-cape]').getByText('花瓣款 · 粗壮适配').waitFor()
    expect(await page.evaluate(readAssetFetches)).toBe(0)
    expect(await busy.jsonValue()).toEqual([])
    await busy.dispose()

    await page.evaluate(clearAssetFetches)
    await select(/^香草披风/)
    await page.waitForFunction(() => {
      const input = document.querySelector<HTMLInputElement>('#output-stem')
      return input?.value === 'Skin_香草_经典款'
    })
    expect(await page.evaluate(readAssetFetches)).toBe(2)
    await page.evaluate(clearAssetFetches)
    await select(/^樱花披风/)
    await page.locator('[data-name=asset-cape]').getByText('系带款 · 粗壮版').waitFor()
    await select(/^香草披风/)
    await page.waitForFunction(() => {
      const input = document.querySelector<HTMLInputElement>('#output-stem')
      return input?.value === 'Skin_香草_经典款'
    })
    expect(await page.evaluate(readAssetFetches)).toBe(0)
  })

  it('恢复示例前需要确认，取消或 Escape 不重置，确认后复用已载入的示例素材', async () => {
    await select('纤细')
    await page.evaluate(trackAssetFetches)
    const exportButton = page.locator('section[aria-labelledby=export-title] button')
    const reset = page.getByRole('button', { name: '恢复示例' })
    const dialog = page.getByRole('alertdialog', { name: '恢复示例搭配？' })

    await reset.click()
    await dialog.waitFor()
    await page.getByRole('button', { name: '取消' }).click()
    await dialog.waitFor({ state: 'hidden' })
    expect(
      await page.locator('[data-name=asset-cape]').getByText('系带款 · 纤细适配').count(),
    ).toBe(1)

    await reset.click()
    await dialog.waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    expect(
      await page.locator('[data-name=asset-cape]').getByText('系带款 · 纤细适配').count(),
    ).toBe(1)

    await reset.click()
    await dialog.waitFor()
    await page.getByRole('button', { name: '确认恢复' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.locator('[data-name=asset-cape]').getByText('系带款 · 粗壮版').waitFor()
    expect(await exportButton.isEnabled()).toBe(true)
    expect(await exportButton.textContent()).toBe('下载皮肤 PNG')
    expect(await page.locator('[data-name=asset-dropzone] .loading-feedback').count()).toBe(0)
    expect(await page.evaluate(readAssetFetches)).toBe(0)
  })
})
