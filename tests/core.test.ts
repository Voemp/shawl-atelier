import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import type { RasterImage } from '../src/core/raster'

import { composeShawl } from '../src/core/compose'
import { validateAsset } from '../src/core/contracts'
import { normalizeOutputStem, suggestOutputStem } from '../src/core/filename'
import { parseAssetBytes } from '../src/lib/assets'
import { clampPixel, inspectPixel } from '../src/lib/inspector'
import { decodePngRaster, encodePngRaster } from '../src/lib/png'

function fixture(relativePath: string): Uint8Array {
  return new Uint8Array(readFileSync(fileURLToPath(new URL(relativePath, import.meta.url))))
}

function imageOf(width: number, height: number, pixels: number[][]): RasterImage {
  return { width, height, data: new Uint8ClampedArray(pixels.flat()) }
}

function expectPixels(actual: Uint8ClampedArray, expected: number[][]): void {
  expect(Array.from(actual)).toEqual(expected.flat())
}

function blank(width: number, height: number): RasterImage {
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  }
}

function visible(width: number, height: number): RasterImage {
  const image = blank(width, height)
  image.data[3] = 255
  return image
}

describe('composeShawl', () => {
  it.each([
    ['躯干', 20, 20, 20, 36],
    ['右肩', 44, 16, 44, 32],
    ['左肩', 36, 48, 52, 48],
    ['右腿', 4, 20, 4, 36],
    ['左腿', 20, 52, 4, 52],
    ['头部', 8, 8, 40, 8],
  ] as const)('%s 只移除披肩一层覆盖处的原皮肤二层', (_, x, y, ox, oy) => {
    const skin = blank(64, 64)
    const cape = blank(64, 64)
    const base = (y * 64 + x) * 4
    const outer = (oy * 64 + ox) * 4
    skin.data.fill(255, outer, outer + 8)
    cape.data.set([20, 30, 40, 255], base)

    const { image, stats } = composeShawl(skin, cape)
    expectPixels(image.data.subarray(base, base + 4), [[20, 30, 40, 255]])
    expectPixels(image.data.subarray(outer, outer + 8), [
      [0, 0, 0, 0],
      [255, 255, 255, 255],
    ])
    expect(skin.data[outer + 3]).toBe(255)
    expect(stats).toMatchObject({ appliedPixels: 1, changedPixels: 2 })
  })

  it('高清皮肤保留披肩自身的半透明二层，按最终像素统计改动', () => {
    const skin = blank(128, 128)
    const cape = blank(64, 64)
    const detail = [30, 40, 50, 128]
    cape.data.set([10, 20, 30, 128], (20 * 64 + 20) * 4)
    cape.data.set(detail, (36 * 64 + 20) * 4)
    const outer = (72 * 128 + 40) * 4
    skin.data.set(detail, outer)
    skin.data.fill(255, outer + 4, outer + 8)

    const { image, stats } = composeShawl(skin, cape)
    expectPixels(image.data.subarray(outer, outer + 8), [detail, detail])
    expect(stats).toMatchObject({ appliedPixels: 8, changedPixels: 7 })
  })

  it('reproduces the supplied Sakura example pixel for pixel', async () => {
    const skin = await decodePngRaster(fixture('../src/assets/examples/Skin_Squint.png'))
    const cape = await decodePngRaster(fixture('../src/assets/shawls/SakuraCape.png'))
    const expected = await decodePngRaster(fixture('./fixtures/Skin_SakuraCape.expected.png'))

    const result = composeShawl(skin, cape)

    expect(result.image.width).toBe(64)
    expect(result.image.height).toBe(64)
    expect(Array.from(result.image.data)).toEqual(Array.from(expected.data))
    expect(result.stats).toMatchObject({
      totalPixels: 4096,
      appliedPixels: 151,
      opaquePixels: 151,
      translucentPixels: 0,
      changedPixels: 151,
    })
    expect(result.stats.coverage).toBeCloseTo(151 / 4096, 10)
  })

  it.each([
    ['../src/assets/shawls/VanillaCape.png', 'Skin_VanillaCape.expected.png', 353],
    ['./fixtures/TikTokCape.png', 'Skin_TikTokCape.expected.png', 325],
  ])(
    '与 %s 的历史成品逐像素一致，仅移除遮挡披肩的外层',
    async (capeFile, expectedFile, capePixels) => {
      const skin = await decodePngRaster(fixture('../src/assets/examples/Skin_Squint.png'))
      const cape = await decodePngRaster(fixture(capeFile))
      const expected = await decodePngRaster(fixture(`./fixtures/${expectedFile}`))
      // Vanilla 历史成品留下了 12 个遮挡披肩的躯干外层像素。
      const covered =
        expectedFile === 'Skin_VanillaCape.expected.png'
          ? [
              [19, 37],
              [33, 38],
              [38, 38],
              [34, 39],
              [35, 39],
              [36, 39],
              [37, 39],
              [22, 40],
              [25, 40],
              [22, 41],
              [25, 41],
              [22, 42],
            ]
          : []
      for (const [x, y] of covered) {
        const offset = (y * 64 + x) * 4
        expect(cape.data[offset - 16 * 64 * 4 + 3]).toBe(255)
        expected.data.fill(0, offset, offset + 4)
      }

      const result = composeShawl(skin, cape)

      expect(Array.from(result.image.data)).toEqual(Array.from(expected.data))
      expect(result.stats).toMatchObject({
        appliedPixels: capePixels,
        changedPixels: capePixels + covered.length,
      })
    },
  )

  it('keeps transparent cape pixels, replaces opaque pixels, and blends translucent pixels', () => {
    const skin: RasterImage = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 255, 7, 8, 9, 0, 10, 20, 30, 128]),
    }
    const cape: RasterImage = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([
        0, 0, 0, 0, 100, 150, 200, 128, 250, 240, 230, 255, 100, 200, 40, 64,
      ]),
    }

    const result = composeShawl(skin, cape)

    expectPixels(result.image.data, [
      [10, 20, 30, 255],
      [55, 85, 115, 255],
      [250, 240, 230, 255],
      [46, 92, 34, 160],
    ])
    expect(result.stats).toMatchObject({
      appliedPixels: 3,
      opaquePixels: 1,
      translucentPixels: 2,
      changedPixels: 3,
    })
  })

  it('reports unchanged pixels accurately when the cape repeats the skin', () => {
    const skin = imageOf(2, 2, [
      [10, 20, 30, 255],
      [0, 0, 0, 0],
      [40, 50, 60, 255],
      [70, 80, 90, 255],
    ])
    const cape = imageOf(2, 2, [
      [10, 20, 30, 255],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [70, 80, 90, 128],
    ])

    const result = composeShawl(skin, cape)

    expectPixels(result.image.data, [
      [10, 20, 30, 255],
      [0, 0, 0, 0],
      [40, 50, 60, 255],
      [70, 80, 90, 255],
    ])
    expect(result.stats).toMatchObject({ appliedPixels: 2, changedPixels: 0 })
  })

  it('scales a 64px cape layer onto an HD skin with nearest-neighbour pixels', () => {
    const capeData = new Uint8ClampedArray(64 * 64 * 4)
    // 披肩像素 (1, 0)
    capeData.set([200, 100, 50, 255], 4)
    const cape: RasterImage = { width: 64, height: 64, data: capeData }
    const skin: RasterImage = {
      width: 128,
      height: 128,
      data: new Uint8ClampedArray(128 * 128 * 4).fill(11),
    }
    for (let i = 3; i < skin.data.length; i += 4) skin.data[i] = 255

    const result = composeShawl(skin, cape)

    expect(result.stats).toMatchObject({
      width: 128,
      height: 128,
      appliedPixels: 4,
      changedPixels: 4,
    })
    // 放大两倍后覆盖 (2, 0)、(3, 0)、(2, 1)、(3, 1) 四个像素
    expect(Array.from(result.image.data.subarray(2 * 4, 2 * 4 + 4))).toEqual([200, 100, 50, 255])
    expect(Array.from(result.image.data.subarray((128 + 3) * 4, (128 + 3) * 4 + 4))).toEqual([
      200, 100, 50, 255,
    ])
    expect(Array.from(result.image.data.subarray(4 * 4, 4 * 4 + 4))).toEqual([11, 11, 11, 255])
  })
})

describe('texture inspector', () => {
  it('rejects a stale HD selection when the example skin replaces it', () => {
    const hd = blank(1024, 1024)
    const example = blank(64, 64)
    const point = { x: 1013, y: 1013 }

    expect(inspectPixel(hd, point)?.pixel).toEqual([0, 0, 0, 0])
    expect(inspectPixel(example, point)).toBeNull()
    expect(inspectPixel(example, { x: 0, y: 0 }, hd)).toBeNull()
  })

  it('keeps pointer and keyboard positions inside each axis without reading the next row', () => {
    const image = blank(64, 64)

    expect(clampPixel(image, -1, 64)).toEqual({ x: 0, y: 63 })
    expect(clampPixel(image, 64, -1)).toEqual({ x: 63, y: 0 })
    expect(clampPixel(image, 12.9, 23.5)).toEqual({ x: 12, y: 23 })
    expect(inspectPixel(image, { x: 64, y: 0 })).toBeNull()
    expect(inspectPixel(image, { x: 1.5, y: 0 })).toBeNull()
  })

  it('shows the actual result colour and detects changes to alpha alone', () => {
    const skin = imageOf(2, 1, [
      [10, 20, 30, 255],
      [40, 50, 60, 120],
    ])
    const result = imageOf(2, 1, [
      [10, 20, 30, 255],
      [40, 50, 60, 200],
    ])

    expect(inspectPixel(result, { x: 0, y: 0 }, skin)?.changed).toBe(false)
    expect(inspectPixel(result, { x: 1, y: 0 }, skin)).toEqual({
      x: 1,
      y: 0,
      pixel: [40, 50, 60, 200],
      changed: true,
    })
  })
})

describe('asset validation', () => {
  it('accepts 64×64 and HD square textures', () => {
    expect(validateAsset('skin', blank(64, 64))).toBeNull()
    expect(validateAsset('skin', blank(128, 128))).toBeNull()
    expect(validateAsset('cape', visible(64, 64))).toBeNull()
    expect(validateAsset('cape', visible(128, 128))).toBeNull()
  })

  it('rejects a 64×32 skin with a skin-specific message', () => {
    expect(validateAsset('skin', blank(64, 32))?.code).toBe('skin-dimensions')
  })

  it('explains that a 64×32 cape is the wrong format', () => {
    expect(validateAsset('cape', blank(64, 32))?.code).toBe('legacy-cape')
  })

  it('rejects empty or non-square cape layers', () => {
    expect(validateAsset('cape', blank(64, 64))?.code).toBe('empty-cape')
    const nonSquare = visible(96, 96)
    expect(validateAsset('cape', nonSquare)?.code).toBe('cape-dimensions')
  })

  it('rejects HD textures beyond the 1024px limit', () => {
    expect(validateAsset('skin', blank(2048, 2048))?.code).toBe('skin-dimensions')
    expect(validateAsset('cape', visible(2048, 2048))?.code).toBe('cape-dimensions')
    expect(validateAsset('cape', visible(1024, 1024))).toBeNull()
  })

  it('rejects an oversized PNG before attempting to decompress its pixels', async () => {
    // 仅保留文件头，若先完整解码，将得到 invalid-png 而非尺寸错误。
    const bytes = new Uint8Array(40)
    const oversized = await encodePngRaster(blank(2048, 1))
    bytes.set(oversized.subarray(0, 33), 7)
    const header = bytes.subarray(7)
    const skin = await parseAssetBytes('skin', header)
    if (skin.ok) throw new Error('Expected a size error')
    expect(skin.error.code).toBe('skin-dimensions')
    expect(skin.error.message).toContain('2048×1')
    expect(await parseAssetBytes('cape', header)).toMatchObject({
      ok: false,
      error: { code: 'cape-dimensions' },
    })
    const legacy = await encodePngRaster(blank(64, 32))
    expect(await parseAssetBytes('cape', legacy.subarray(0, 33))).toMatchObject({
      ok: false,
      error: { code: 'legacy-cape' },
    })
  })

  it('turns corrupt or non-PNG bytes into an invalid-png result', async () => {
    expect(await parseAssetBytes('skin', new Uint8Array([1, 2, 3, 4]))).toMatchObject({
      ok: false,
      error: { code: 'invalid-png' },
    })
    const truncated = fixture('../src/assets/examples/Skin_Squint.png').slice(0, 80)
    expect(await parseAssetBytes('skin', truncated)).toMatchObject({
      ok: false,
      error: { code: 'invalid-png' },
    })
  })
})

describe('PNG boundary', () => {
  it('round-trips RGBA pixels including hidden colour under zero alpha', async () => {
    const source: RasterImage = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([12, 34, 56, 0, 200, 100, 50, 128]),
    }

    const encoded = await encodePngRaster(source)
    const decoded = await decodePngRaster(encoded)

    expect(decoded.width).toBe(2)
    expect(decoded.height).toBe(1)
    expect(Array.from(decoded.data)).toEqual(Array.from(source.data))
  })
})

describe('output file names', () => {
  it.each([
    ['樱花', '花瓣款', 'Skin_樱花_花瓣款'],
    ['15周年', '长款', 'Skin_15周年_长款'],
    ['MC Championship', '带王冠', 'Skin_MC Championship_带王冠'],
    ['紫心', '紫心披肩', 'Skin_紫心_紫心披肩'],
    ['Skin_樱花', 'skin_花瓣款', 'Skin_Skin_樱花_skin_花瓣款'],
    ['自定义', '我的  星空.v2.slim.PNG', 'Skin_自定义_我的  星空.v2.slim'],
    ['自定义', '草图.png.png', 'Skin_自定义_草图.png'],
    ['自定义', 'Skin_夜樱.png', 'Skin_自定义_Skin_夜樱'],
    ['自定义', 'Skin_雪披风.png', 'Skin_自定义_Skin_雪披风'],
    ['自定义', 'skin_SKIN_ 雪.png', 'Skin_自定义_skin_SKIN_ 雪'],
    [' 自/定义 ', '  星\\空:\u0000?.png ', 'Skin_自定义_星空'],
    ['自定义', ' ...?.png', 'Skin_自定义'],
    ['自定义', 'Skin_.png', 'Skin_自定义_Skin_'],
    ['自定义', '', 'Skin_自定义'],
    ['<>|', '花瓣款', 'Skin_花瓣款'],
    ['', '', 'Skin'],
  ])('用披风名「%s」和披肩名「%s」生成下载建议名', (capeName, shawlName, expected) => {
    const suggested = suggestOutputStem(capeName, shawlName)
    expect(suggested).toBe(expected)
    expect(normalizeOutputStem(suggested, suggested)).toBe(expected)
  })

  it('限制完整建议名的长度，为 .png 预留空间并避免截断字符', () => {
    const name = 'a'.repeat(86)
    expect(suggestOutputStem('自定义', name + '🌸.png')).toBe('Skin_自定义_' + name)
    expect(suggestOutputStem('自定义', name + '.v2.png')).toBe('Skin_自定义_' + name)
    expect(suggestOutputStem('自定义', '星'.repeat(80))).toBe('Skin_自定义_' + '星'.repeat(78))
    const longCape = 'x'.repeat(90)
    expect(suggestOutputStem(longCape, '长款')).toBe('Skin_' + longCape)
  })

  it('保留手动命名，清空或只剩无效字符时回退到建议名', () => {
    const suggested = suggestOutputStem('樱花', '花瓣款')
    expect(normalizeOutputStem('  我的/披肩?.png ', suggested)).toBe('我的披肩')
    expect(normalizeOutputStem('', suggested)).toBe('Skin_樱花_花瓣款')
    expect(normalizeOutputStem('<|?*>', suggested)).toBe('Skin_樱花_花瓣款')
    expect(normalizeOutputStem(' ... ', suggested)).toBe('Skin_樱花_花瓣款')
  })

  it.each([
    ['备份.png.png', '备份'],
    ['  草图.png.v2  备份?.PNG .pNg. ', '草图.png.v2 备份'],
    ['a'.repeat(94) + '.png.png', 'a'.repeat(94)],
    ['a'.repeat(92) + '.png备份', 'a'.repeat(92)],
    ['星'.repeat(82) + '.PNG备份', '星'.repeat(82)],
  ])('手动输入「%s」时，失焦和下载两次清理得到相同的文件名', (raw, expected) => {
    const suggested = suggestOutputStem('樱花', '花瓣款')
    const stem = normalizeOutputStem(raw, suggested)
    expect(stem).toBe(expected)
    expect(normalizeOutputStem(stem, suggested)).toBe(stem)
  })

  it('手动名称清空后回退到建议名，保留自定义原名中的 .png', () => {
    const suggested = suggestOutputStem('自定义', '草图.png.png')
    expect(normalizeOutputStem('', suggested)).toBe('Skin_自定义_草图.png')
    expect(normalizeOutputStem('.png.PNG', suggested)).toBe('Skin_自定义_草图.png')
  })
})
