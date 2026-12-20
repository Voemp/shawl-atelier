import { describe, expect, it } from 'vitest'

import type { RasterImage } from '../src/core/raster'

import {
  inspectorImage,
  inspectPixel,
  retainInspectorImages,
  sameCursor,
  type InspectorImageCache,
} from '../src/lib/inspector'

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

describe('检视器图层缓存', () => {
  const skin = { width: 2, height: 1, data: new Uint8ClampedArray(8) }
  const cape = { width: 1, height: 1, data: new Uint8ClampedArray([1, 2, 3, 255]) }
  const result = { ...skin, data: new Uint8ClampedArray([1, 2, 3, 255, 1, 2, 3, 255]) }
  const sources = { skin, cape, result }

  it('图层隐藏时换图也会释放旧引用，只保留仍适用的预览', () => {
    const cache = retainInspectorImages(sources)
    inspectorImage('cape', sources, cache)
    inspectorImage('diff', sources, cache)
    const current = retainInspectorImages(sources, cache)
    expect(current.cape).toBe(cache.cape)
    expect(current.diff).toBe(cache.diff)
    const replaced = {
      width: skin.width,
      height: skin.height,
      get data(): Uint8ClampedArray {
        throw new Error('未查看图层时不应读取像素')
      },
    }
    const sameSize = retainInspectorImages({ skin: replaced, result: replaced, cape }, current)
    expect(sameSize.diff).toBeUndefined()
    expect(sameSize.cape).toBe(cache.cape)
    expect(retainInspectorImages({ skin, cape: replaced, result: replaced }, current)).toEqual({})
    expect(retainInspectorImages({ skin: cape, cape, result: cape }, current)).toEqual({})
  })

  it('切回图层直接复用预览，不再读取像素', () => {
    let reads = 0
    const track = (image: RasterImage) => ({
      ...image,
      get data() {
        reads++
        return image.data
      },
    })
    const images = { skin: track(skin), cape: track(cape), result: track(result) }
    const cache: InspectorImageCache = {}
    const diff = inspectorImage('diff', images, cache)
    const scaled = inspectorImage('cape', images, cache)
    const initialReads = reads
    expect(inspectorImage('skin', images, cache)).toBe(images.skin)
    expect(inspectorImage('result', images, cache)).toBe(images.result)
    expect(inspectorImage('diff', { ...images }, cache)).toBe(diff)
    expect(inspectorImage('cape', { ...images }, cache)).toBe(scaled)
    expect(reads).toBe(initialReads)
  })

  it('检视器实例之间不共享缓存', () => {
    const cache: InspectorImageCache = {}
    const other: InspectorImageCache = {}
    expect(inspectorImage('diff', sources, cache)).not.toBe(inspectorImage('diff', sources, other))
    expect(inspectorImage('cape', sources, cache)).not.toBe(inspectorImage('cape', sources, other))
  })

  it('同尺寸更换原皮肤或成品都使差异图失效，且只保留最近一张', () => {
    const cache: InspectorImageCache = {}
    const first = inspectorImage('diff', sources, cache)
    const next = { ...sources, skin: result }
    const faded = inspectorImage('diff', next, cache)
    expect(faded.data[3]).toBe(41)
    expect(inspectorImage('diff', { ...next, result: skin }, cache).data[3]).toBe(0)
    expect(inspectorImage('diff', sources, cache)).not.toBe(first)
  })

  it('披肩仅按原图和目标宽高缓存，更换同尺寸皮肤仍可复用', () => {
    const cache: InspectorImageCache = {}
    const first = inspectorImage('cape', sources, cache)
    expect(inspectorImage('cape', { skin: result, cape, result: skin }, cache)).toBe(first)
    const nextCape = { ...cape, data: new Uint8ClampedArray([5, 6, 7, 8]) }
    expect(inspectorImage('cape', { ...sources, cape: nextCape }, cache).data[4]).toBe(5)
    expect(inspectorImage('cape', sources, cache)).not.toBe(first)
    const taller = { width: 2, height: 2, data: new Uint8ClampedArray(16) }
    expect(inspectorImage('cape', { ...sources, skin: taller }, cache).height).toBe(2)
    const narrower = { width: 1, height: 2, data: new Uint8ClampedArray(8) }
    expect(inspectorImage('cape', { ...sources, skin: narrower }, cache).width).toBe(1)
  })
})

it('只跳过同一像素同一输入方式的探针更新，切换方式、移动和清除仍生效', () => {
  const hover = { x: 1, y: 2, mode: 'hover' } as const
  expect(sameCursor(hover, { ...hover })).toBe(true)
  expect(sameCursor(hover, { ...hover, mode: 'touch' })).toBe(false)
  expect(sameCursor(hover, { ...hover, mode: 'keyboard' })).toBe(false)
  expect(sameCursor(hover, { ...hover, x: 0 })).toBe(false)
  expect(sameCursor(hover, { ...hover, y: 0 })).toBe(false)
  expect(sameCursor(hover, null)).toBe(false)
  expect(sameCursor(null, hover)).toBe(false)
  expect(sameCursor(null, null)).toBe(true)
})
