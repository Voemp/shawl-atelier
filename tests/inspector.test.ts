import { describe, expect, it } from 'vitest'

import type { RasterImage } from '../src/core/raster'

import { inspectorImage, inspectPixel } from '../src/lib/inspector'

describe('按需读取检视图层', () => {
  it('查看原皮肤和成品时直接引用原图，不读披肩或构造改动贴图', () => {
    const skin: RasterImage = {
      width: 1,
      height: 1,
      get data(): Uint8ClampedArray {
        throw new Error('未选中改动图，无需比较像素')
      },
    }
    const result = { width: 1, height: 1, data: new Uint8ClampedArray([0, 128, 255, 64]) }
    const sources = {
      get cape(): RasterImage {
        throw new Error('未选中披肩')
      },
      skin,
      result,
    }
    expect(inspectorImage('result', sources)).toBe(result)
    expect(inspectorImage('skin', sources)).toBe(skin)
  })

  it('查看披肩时按皮肤尺寸对齐，不读取成品', () => {
    const image = inspectorImage('cape', {
      skin: { width: 2, height: 1, data: new Uint8ClampedArray(8) },
      cape: { width: 1, height: 1, data: new Uint8ClampedArray([17, 18, 19, 0]) },
      get result(): RasterImage {
        throw new Error('未选中成品')
      },
    })
    expect([...image.data]).toEqual([17, 18, 19, 0, 17, 18, 19, 0])
  })

  it('改动图仅淡化未变像素，探针读取成品的真实颜色和透明度', () => {
    const bytes = new Uint8ClampedArray([1, 10, 20, 30, 255, 4, 5, 6, 50, 7, 8, 9, 0, 2])
    const skin = { width: 3, height: 1, data: bytes.subarray(1, 13) }
    const result = { ...skin, data: skin.data.slice() }
    result.data[7] = 100
    result.data[8] = 33
    const preview = inspectorImage('diff', { skin, result, cape: skin })
    expect([...preview.data]).toEqual([10, 20, 30, 41, 4, 5, 6, 100, 33, 8, 9, 0])
    expect(inspectPixel(result, { x: 0, y: 0 }, skin)?.pixel).toEqual([10, 20, 30, 255])
    expect(inspectPixel(result, { x: 1, y: 0 }, skin)?.changed).toBe(true)
    expect(inspectPixel(result, { x: 2, y: 0 }, skin)?.changed).toBe(true)
    expect(skin.data[3]).toBe(255)
  })
})
