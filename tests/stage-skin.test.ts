/// <reference lib="dom" />

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { SkinObject } from 'skinview3d'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PlayerModel } from '../src/core/contracts'
import type { RasterImage } from '../src/core/raster'

import { stageSkinCanvas } from '../src/components/stage-skin'
import { composeShawl, javaTexture } from '../src/core/compose'
import { decodePngRaster } from '../src/lib/png'

// 从 skinview3d 自己的依赖中解析，确保测试运行的是 loadSkin 使用的那一版。
const utils: unknown = createRequire(import.meta.resolve('skinview3d'))('skinview-utils')
assert(typeof utils === 'object' && utils !== null && 'loadSkinToCanvas' in utils)
const { loadSkinToCanvas } = utils
assert(typeof loadSkinToCanvas === 'function')

// Node 缺少 Canvas，只实现方形贴图在 2D 画布上的整图读写和矩形清除。
class TestCanvas {
  width = 0
  height = 0
  data = new Uint8ClampedArray()

  getContext() {
    return this
  }

  putImageData(image: ImageData) {
    this.data = image.data.slice()
  }

  drawImage(source: TestCanvas) {
    this.data = source.data.slice()
  }

  getImageData() {
    return { data: this.data }
  }

  clearRect(x: number, y: number, width: number, height: number) {
    for (let row = y; row < y + height; row++) {
      const start = (row * this.width + x) * 4
      this.data.fill(0, start, start + width * 4)
    }
  }
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => new TestCanvas() })
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray
      constructor(data: Uint8ClampedArray) {
        this.data = data
      }
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

const models: PlayerModel[] = ['default', 'slim']
describe.each(models)('stage skin for %s', (model) => {
  let shawl: RasterImage

  beforeAll(async () => {
    const file =
      model === 'slim' ? './fixtures/SakuraCape.slim.png' : '../src/assets/shawls/SakuraCape.png'
    shawl = await decodePngRaster(readFileSync(new URL(file, import.meta.url)))
  })

  it('预览和官网版清空的区域均不与模型内外层的任何面重叠', () => {
    const skin = new SkinObject()
    skin.modelType = model
    const data = new Uint8ClampedArray(64 * 64 * 4).fill(255)
    const copy = javaTexture({ width: 64, height: 64, data })
    expect(data.every((value) => value === 255)).toBe(true)
    let faces = 0
    skin.traverse((part) => {
      if (!('geometry' in part)) return
      const { geometry } = part
      assert(
        geometry instanceof Object &&
          'getAttribute' in geometry &&
          typeof geometry.getAttribute === 'function',
      )
      const uv: unknown = geometry.getAttribute('uv')
      assert(uv instanceof Object && 'array' in uv && uv.array instanceof Float32Array)
      // 每面四个 UV 顶点，V 轴从下往上。64×64 的左上角像素覆盖所有高清尺寸的同一像素。
      for (let i = 0; i < uv.array.length; i += 8) {
        const [u, v, u2, v2, u3, v3, u4, v4] = uv.array.subarray(i, i + 8)
        const left = Math.min(u, u2, u3, u4) * 64
        const right = Math.max(u, u2, u3, u4) * 64
        const top: number = (1 - Math.max(v, v2, v3, v4)) * 64
        const bottom = (1 - Math.min(v, v2, v3, v4)) * 64
        expect(left >= 1 || top >= 1).toBe(true)
        for (let y = top; y < bottom; y++) {
          const row = copy.data.subarray((y * 64 + left) * 4, (y * 64 + right) * 4)
          assert(!row.includes(0), `官网版清除了第 ${faces + 1} 个面的第 ${y} 行`)
        }
        faces++
      }
    })
    expect(faces).toBe(6 * 2 * 6)
  })

  describe.each([64, 128, 192, 1024])('%i px', (width) => {
    it.each([255, 128, 0])('preserves Sakura and the front hat pixel with alpha %i', (alpha) => {
      const data = new Uint8ClampedArray(width * width * 4).fill(255)
      const frontAlpha = (8 * width + 40) * (width / 64) * 4 + 3
      data[frontAlpha] = alpha
      const { image, stats } = composeShawl({ width, height: width, data }, shawl)
      expect(stats.changedPixels).toBeGreaterThan(0)
      const expected = Buffer.from(image.data)
      const canvas = new TestCanvas()
      loadSkinToCanvas(canvas, stageSkinCanvas(image))
      expect([canvas.width, canvas.height]).toEqual([width, width])
      expect(canvas.data[frontAlpha]).toBe(alpha)
      expect(Buffer.from(image.data).equals(expected)).toBe(true)
      expect(Buffer.from(canvas.data).subarray(4).equals(expected.subarray(4))).toBe(true)
    })
  })
})
