import { describe, expect, it } from 'vitest'

import type { PlayerModel } from '../src/core/contracts'
import type { RasterImage } from '../src/core/raster'

import { adaptArms } from '../src/core/arms'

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
