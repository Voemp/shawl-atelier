/// <reference lib="dom" />

import { afterEach, expect, it, vi } from 'vitest'

import { rasterToCanvas, rasterToPngBlob } from '../src/lib/dom'
import { decodePngRaster } from '../src/lib/png'

afterEach(() => vi.unstubAllGlobals())

it('同尺寸绘制复用画布和像素缓冲区，只写入指定视图', () => {
  const bytes = new Uint8ClampedArray([1, 12, 34, 56, 0, 111, 222, 17, 128, 2])
  const image = { width: 2, height: 1, data: bytes.subarray(1, 9) }
  const draw = vi.fn<(image: ImageData) => void>()
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ putImageData: draw }),
  }
  vi.stubGlobal('document', { createElement: () => canvas })
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray
      constructor(data: Uint8ClampedArray) {
        this.data = data
      }
    },
  )
  const target = rasterToCanvas(image)
  expect(target.width).toBe(2)
  expect(target.height).toBe(1)
  Object.freeze(canvas)
  expect(rasterToCanvas(image, target)).toBe(target)
  expect(draw).toHaveBeenCalledTimes(2)
  const pixels = draw.mock.calls[1][0].data
  expect(pixels.buffer).toBe(bytes.buffer)
  expect([...pixels]).toEqual([12, 34, 56, 0, 111, 222, 17, 128])

  const shared = new Uint8ClampedArray(new SharedArrayBuffer(8))
  shared.set(image.data)
  rasterToCanvas({ ...image, data: shared }, target)
  expect(draw.mock.calls[2][0].data.buffer).toBeInstanceOf(ArrayBuffer)
  expect(draw.mock.calls[2][0].data).toEqual(image.data)
})

it('无法取得 2D 上下文时仍能独立导出原始像素', async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) })
  const image = { width: 1, height: 1, data: new Uint8ClampedArray([44, 55, 66, 0]) }
  expect(() => rasterToCanvas(image)).toThrow('无法创建 2D 画布')
  const blob = await rasterToPngBlob(image)
  expect(blob.type).toBe('image/png')
  expect(await decodePngRaster(new Uint8Array(await blob.arrayBuffer()))).toEqual(image)
})
