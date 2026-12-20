import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'

import type { PlayerModel } from '../src/core/contracts'
import type { RasterImage } from '../src/core/raster'

import { adaptArms } from '../src/core/arms'
import { readPixel, toHexColor } from '../src/core/raster'
import { decodePngRaster } from '../src/lib/png'

const columns = {
  slim: {
    right: {
      top: [5, 6, 7, 9, 10, 11, -1, -1],
      side: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, -1, -1],
    },
    left: {
      top: [4, 5, 6, 8, 9, 10, -1, -1],
      side: [4, 5, 6, 8, 9, 10, 11, 13, 14, 15, -1, -1],
    },
  },
  default: {
    right: {
      top: [4, 4, 5, 6, 7, 7, 8, 9],
      side: [4, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13],
    },
    left: {
      top: [4, 5, 6, 6, 7, 8, 9, 9],
      side: [4, 5, 6, 6, 7, 8, 9, 10, 11, 11, 12, 13],
    },
  },
}

function coordinatePixels(width: number) {
  const data = new Uint8ClampedArray(width * width * 4)
  // 每个通道独占 64 个值，低 6 位和高 6 位合起来能区分 1024×1024 上的每个坐标。
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4
      data[offset] = x & 63
      data[offset + 1] = 64 + (y & 63)
      data[offset + 2] = 128 + (x >> 4)
      data[offset + 3] = 192 + (y >> 4)
    }
  }
  return data
}

function expectPixels(image: RasterImage, expected: Uint8ClampedArray) {
  const { data, width } = image
  expect(data).toHaveLength(expected.length)
  // 高清图逐字节扫描，只为首个差异生成断言详情。
  for (let i = 0; i < data.length; i++) {
    if (data[i] === expected[i]) continue
    const pixel = Math.floor(i / 4)
    const position = `(${pixel % width}, ${Math.floor(pixel / width)}) ${'RGBA'[i % 4]}`
    expect(data[i], position).toBe(expected[i])
  }
}

describe.each(['default', 'slim'] satisfies PlayerModel[])('arm UVs for %s', (model) => {
  it.each([1, 2, 3, 16])(
    'moves the six faces of each arm without shifting body, head or legs at %ix',
    (unit) => {
      const width = unit * 64
      const source = coordinatePixels(width)
      const image = { width, height: width, data: source.slice() }
      const result = adaptArms(image, model)
      expectPixels(image, source)
      expect([result.width, result.height]).toEqual([width, width])
      const expected = source.slice()
      for (const [x, y, right] of [
        [40, 16, true],
        [40, 32, true],
        [32, 48, false],
        [48, 48, false],
      ] as const) {
        const { top, side } = columns[model][right ? 'right' : 'left']
        for (let row = 0; row < 16 * unit; row++) {
          const cols = row < 4 * unit ? top : side
          const line = (y * unit + row) * width
          for (const [index, col] of cols.entries()) {
            const dest = (line + (x + 4 + index) * unit) * 4
            if (col < 0) expected.fill(0, dest, dest + unit * 4)
            else {
              const from = (line + (x + col) * unit) * 4
              expected.set(source.subarray(from, from + unit * 4), dest)
            }
          }
        }
      }
      expectPixels(result, expected)
    },
  )
})

describe('TornPaint 樱花花瓣款的粗壮版', () => {
  let original: RasterImage
  let wide: RasterImage

  beforeAll(async () => {
    original = await decodePngRaster(
      readFileSync(new URL('../src/assets/shawls/CherryBlossom.slim.png', import.meta.url)),
    )
    wide = adaptArms(original, 'default', 'petals')
  })

  it('两臂外层的六朵十字花各保留五个原色像素，肩顶跨到内侧的花瓣保持原位', () => {
    // 按花心定位，独立重建预期外层。整块比较也能捕获花瓣尖旁边多出的像素。
    const expected = new Uint8ClampedArray(original.data.length)
    for (const [x, y, destX] of [
      [45, 37, 46],
      [42, 39, 42],
      [52, 39, 53], // 右臂前、外、后
      [53, 53, 54],
      [56, 54, 57],
      [60, 53, 62], // 左臂背面的整朵花跟随深绿叶片，花瓣尖仍盖住一格深绿
    ]) {
      for (const [dx, dy] of [
        [0, -1],
        [-1, 0],
        [0, 0],
        [1, 0],
        [0, 1],
      ]) {
        const pixel = readPixel(original, x + dx, y + dy)
        expect(pixel[3]).toBe(255)
        expected.set(pixel, ((y + dy) * 64 + destX + dx) * 4)
      }
    }
    for (const [x, y] of [
      [52, 49],
      [53, 49],
      [52, 50],
      [53, 50],
      [49, 52],
      [50, 52],
    ]) {
      expected.set(readPixel(original, x, y), (y * 64 + x) * 4)
    }
    for (const [x, y] of [
      [40, 32],
      [48, 48],
    ]) {
      for (let row = y; row < y + 16; row++) {
        const offset = (row * 64 + x) * 4
        expect(wide.data.slice(offset, offset + 64), `外层 (${x}, ${row})`).toEqual(
          expected.slice(offset, offset + 64),
        )
      }
    }
  })

  it('左肩顶两片叶子之间只补粉色布料，背面首行的深绿也保持两格', () => {
    const row = (x: number, y: number) => [0, 1, 2, 3].map((dx) => readPixel(wide, x + dx, y))
    const dark = readPixel(original, 36, 48)
    const light = readPixel(original, 38, 49)
    const shade = readPixel(original, 38, 48)
    const cloth = readPixel(original, 38, 50)

    expect(row(36, 48)).toEqual([dark, dark, shade, shade])
    // 第二行前两格被外层花瓣遮住，露出的两格只在外侧保留叶尖。
    expect(row(36, 49)).toEqual([readPixel(original, 36, 49), light, cloth, light])
    expect(row(44, 52)).toEqual([shade, shade, dark, dark])
    expect(readPixel(wide, 42, 52)).toEqual(light)
  })

  it.each([3, 4])('%i 列左肩顶及相邻各面在花瓣遮挡后露出四格深绿、两格浅绿', (width) => {
    const image = width === 3 ? original : wide
    let dark = 0
    let light = 0
    const scan = (x: number, y: number, length: number) => {
      for (let col = x; col < x + length; col++) {
        // 正视各面采样像素中心，左臂外层的 UV 横坐标比基础层多 16。
        if (readPixel(image, col + 16, y)[3] !== 0) continue
        const color = toHexColor(readPixel(image, col, y))
        if (color === '#788A25') dark++
        if (color === '#AABD21') light++
      }
    }
    for (let y = 48; y < 52; y++) scan(36, y, width)
    scan(32, 52, 4 + width + 4 + width)
    expect({ dark, light }).toEqual({ dark: 4, light: 2 })
  })

  it('右臂内侧与背面、左臂正面与外侧的叶尖跨缝仍各占两列', () => {
    for (const [x, y] of [
      [50, 23],
      [38, 55],
    ]) {
      for (const row of [y, y + 1]) {
        for (let col = x - 1; col <= x + 2; col++) {
          expect(readPixel(wide, col + 1, row)).toEqual(readPixel(original, col, row))
        }
      }
    }
  })

  it('肩顶与前后面拼缝逐像素对齐，右肩的三个浅粉色高光不拉伸', () => {
    for (const [x, y] of [
      [40, 16],
      [32, 48],
    ]) {
      for (let col = 0; col < 4; col++) {
        expect(readPixel(wide, x + 4 + col, y)).toEqual(readPixel(wide, x + 15 - col, y + 4))
        expect(readPixel(wide, x + 4 + col, y + 3)).toEqual(readPixel(wide, x + 4 + col, y + 4))
      }
    }
    for (const y of [17, 18]) {
      for (const x of [44, 45, 46, 47]) {
        expect(readPixel(wide, x, y)).toEqual(readPixel(original, Math.min(x, 46), y))
      }
    }
  })
})
