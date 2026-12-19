import assert from 'node:assert/strict'
import { describe, expect, it } from 'vitest'

import type { RasterImage } from '../src/core/raster'

import { composeShawl, scaleNearest } from '../src/core/compose'

function raster(width: number, height: number, offset: number): RasterImage {
  const size = width * height * 4
  const bytes = new Uint8ClampedArray(offset + size + 5).fill(197)
  return { width, height, data: bytes.subarray(offset, offset + size) }
}

describe('高清贴图的最近邻采样', () => {
  it.each([
    [64, 64, 1024, 1024, 0],
    [192, 192, 320, 320, 1],
    [192, 192, 512, 512, 2],
    [320, 320, 192, 192, 4],
    [7, 13, 11, 5, 3],
  ])('从 %i×%i 到 %i×%i，保留偏移 %i 下的所有通道和覆盖统计', (w, h, width, height, offset) => {
    const cape = raster(w, h, offset)
    const skin = raster(width, height, 1)
    const alphas = [0, 1, 128, 254, 255]
    for (let i = 0; i < w * h; i++) {
      cape.data.set([i % 251, Math.floor(i / w) % 253, i % 241, alphas[i % 5]], i * 4)
    }
    for (let i = 3; i < skin.data.length; i += 4) skin.data[i] = 0
    const beforeSkin = skin.data.slice()
    const beforeCape = cape.data.slice()
    const aligned = new Uint8ClampedArray(skin.data.length)
    const expected = skin.data.slice()
    let opaque = 0
    let translucent = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = (Math.floor((y * h) / height) * w + Math.floor((x * w) / width)) * 4
        const to = (y * width + x) * 4
        const alpha = cape.data[from + 3]
        for (let c = 0; c < 4; c++) {
          aligned[to + c] = cape.data[from + c]
          if (alpha !== 0) expected[to + c] = cape.data[from + c]
        }
        if (alpha === 255) opaque++
        else if (alpha !== 0) translucent++
      }
    }

    const scaled = scaleNearest(cape, width, height)
    const { image, stats } = composeShawl(skin, cape)
    assert.deepEqual(scaled.data, aligned)
    assert.deepEqual(image.data, expected)
    expect(stats).toEqual({
      width,
      height,
      totalPixels: width * height,
      opaquePixels: opaque,
      translucentPixels: translucent,
      appliedPixels: opaque + translucent,
      changedPixels: opaque + translucent,
      coverage: (opaque + translucent) / (width * height),
    })
    assert.deepEqual(skin.data, beforeSkin)
    assert.deepEqual(cape.data, beforeCape)
  })

  it('同尺寸复用原图，合成另存并保持半透明混色舍入、透明 RGB 和实际改动数', () => {
    const skin = raster(5, 1, 2)
    const cape = raster(5, 1, 3)
    skin.data.set([0, 0, 0, 4, 11, 22, 33, 0, 50, 60, 70, 255, 7, 8, 9, 255, 3, 4, 5, 128])
    cape.data.set([134, 0, 0, 60, 255, 0, 0, 0, 50, 60, 70, 128, 7, 8, 9, 255, 3, 4, 5, 128])
    expect(scaleNearest(cape, 5, 1)).toBe(cape)
    const { image, stats } = composeShawl(skin, cape)
    expect(image.data.buffer).not.toBe(skin.data.buffer)
    expect(image.data.buffer).not.toBe(cape.data.buffer)
    // 第一像素按原浮点运算顺序恰好落在 127.5 以下，提前合并权重会变成 128。
    expect([...image.data]).toEqual([
      127, 0, 0, 63, 11, 22, 33, 0, 50, 60, 70, 255, 7, 8, 9, 255, 3, 4, 5, 192,
    ])
    expect(stats).toMatchObject({
      appliedPixels: 4,
      opaquePixels: 1,
      translucentPixels: 3,
      changedPixels: 2,
      coverage: 2 / 5,
    })
  })
})
