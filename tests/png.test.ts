import { decode, encode } from 'fast-png'
import { readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { countVisiblePixels } from '../src/core/raster'
import { decodePngRaster, LowBitDepthAdam7Error, PngReadError } from '../src/lib/png'

function chunk(type: string, data: Uint8Array | number[]): Buffer {
  const bytes = Buffer.alloc(data.length + 12)
  bytes.writeUInt32BE(data.length)
  bytes.write(type, 4)
  bytes.set(data, 8)
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
  return bytes
}

function afterHeader(png: Uint8Array, ...chunks: Buffer[]): Buffer {
  return Buffer.concat([png.subarray(0, 33), ...chunks, png.subarray(33)])
}

function packedAdam7(depth: 1 | 2 | 4, colorType: 0 | 3, size: 2 | 8): Buffer {
  // 全零像素，逐行写入过滤字节和补齐到字节边界的样本。每个子图各自对齐。
  const widths = size === 2 ? [1, 1, 2] : [1, 1, 2, 2, 2, 4, 4, 4, 4, 4, 4, 8, 8, 8, 8]
  const length = widths.reduce((sum, width) => sum + 1 + Math.ceil((width * depth) / 8), 0)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', [0, 0, 0, size, 0, 0, 0, size, depth, colorType, 0, 0, 1]),
    ...(colorType === 3 ? [chunk('PLTE', [10, 20, 30])] : []),
    chunk('IDAT', deflateSync(Buffer.alloc(length))),
    chunk('IEND', []),
  ])
}

describe('PNG 像素格式', () => {
  it('保留附带建议调色板的 RGBA 樱花披肩的所有像素', () => {
    const source = decode(
      readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url)),
    )
    const png = encode({ ...source, palette: Array.from({ length: 256 }, (_, i) => [i, i, i]) })
    const image = decodePngRaster(png)
    expect(countVisiblePixels(image)).toBe(151)
    expect(image.data).toEqual(new Uint8ClampedArray(source.data))
  })

  it('按 RGB 的原始颜色匹配 tRNS，忽略建议调色板', () => {
    const rgb = encode({
      width: 3,
      height: 1,
      channels: 3,
      data: Uint8Array.of(1, 2, 3, 1, 2, 4, 3, 2, 1),
    })
    const png = afterHeader(rgb, chunk('PLTE', [20, 30, 40]), chunk('tRNS', [0, 1, 0, 2, 0, 3]))
    expect([...decodePngRaster(png).data]).toEqual([1, 2, 3, 0, 1, 2, 4, 255, 3, 2, 1, 255])
  })

  it('16 位颜色缩放后即使相同，也仅将精确匹配 tRNS 的像素设为透明', () => {
    const rgb = encode({
      width: 3,
      height: 1,
      depth: 16,
      channels: 3,
      data: Uint16Array.of(257, 514, 771, 258, 514, 771, 65535, 0, 32768),
    })
    const png = afterHeader(rgb, chunk('tRNS', [1, 1, 2, 2, 3, 3]))
    expect([...decodePngRaster(png).data]).toEqual([1, 2, 3, 0, 1, 2, 3, 255, 255, 0, 128, 255])
  })

  it('保留索引色的半透明与透明像素，未指定透明度的颜色不透明', () => {
    const png = encode({
      width: 3,
      height: 1,
      depth: 2,
      channels: 1,
      data: Uint8Array.of(0b00011000),
      palette: [
        [10, 20, 30, 0],
        [40, 50, 60, 128],
        [70, 80, 90, 255],
      ],
    })
    expect([...decodePngRaster(png).data]).toEqual([
      10, 20, 30, 0, 40, 50, 60, 128, 70, 80, 90, 255,
    ])
  })

  it('对非交错灰度图按行解包，缩放前匹配 tRNS', () => {
    const gray = encode({
      width: 2,
      height: 2,
      depth: 2,
      channels: 1,
      data: Uint8Array.of(0x10, 0xb0),
    })
    const png = afterHeader(gray, chunk('tRNS', [0, 1]))
    expect([...decodePngRaster(png).data]).toEqual([
      0, 0, 0, 255, 85, 85, 85, 0, 170, 170, 170, 255, 255, 255, 255, 255,
    ])
  })
})

describe('PNG 数据完整性', () => {
  const gray = encode({ width: 2, height: 1, channels: 1, data: Uint8Array.of(0, 1) })

  it('拒绝缺少 PLTE 的索引图，避免误读成灰度图', () => {
    const header = gray.slice(16, 29)
    header[9] = 3
    const png = Buffer.concat([gray.subarray(0, 8), chunk('IHDR', header), gray.subarray(33)])
    expect(() => decodePngRaster(png)).toThrow(PngReadError)
  })

  it('拒绝 tRNS 内容与 CRC 不一致的文件', () => {
    const png = afterHeader(gray, chunk('tRNS', [0, 1]))
    png[png.indexOf('tRNS') + 5] ^= 1
    expect(() => decodePngRaster(png)).toThrow(PngReadError)
  })

  it('拒绝 CRC 正确但长度错误的 tRNS', () => {
    const png = afterHeader(gray, chunk('tRNS', [0, 0, 0, 1]))
    expect(() => decodePngRaster(png)).toThrow(PngReadError)
  })

  it.each([1, 2, 3, 4, 12, 13])('拒绝尾部截断 %i 字节的视图', (missing) => {
    expect(() => decodePngRaster(gray.subarray(0, -missing))).toThrow(PngReadError)
  })
})

describe('Adam7 交错 PNG', () => {
  const depths: (1 | 2 | 4)[] = [1, 2, 4]
  const colorTypes: (0 | 3)[] = [0, 3]
  const sizes: (2 | 8)[] = [2, 8]

  it.each(depths)('明确区分 %i 位交错索引色和灰度的解码限制', (depth) => {
    for (const colorType of colorTypes) {
      for (const size of sizes) {
        const png = packedAdam7(depth, colorType, size)
        expect(() => decodePngRaster(png)).toThrow(LowBitDepthAdam7Error)
        expect(() => decodePngRaster(png)).toThrow(/Adam7.*非交错/)
      }
    }
  })

  it('不会把低位交错图的 CRC 错误或截断当成解码限制', () => {
    const png = packedAdam7(4, 3, 8)
    png[png.indexOf('PLTE') + 4] ^= 1
    for (const invalid of [png, packedAdam7(2, 0, 8).subarray(0, -1)]) {
      expect(() => decodePngRaster(invalid)).toThrow(PngReadError)
      expect(() => decodePngRaster(invalid)).not.toThrow(LowBitDepthAdam7Error)
    }
  })

  it('正常解码 8 位交错索引图', () => {
    const png = encode(
      {
        width: 2,
        height: 2,
        channels: 1,
        palette: [
          [1, 2, 3],
          [4, 5, 6],
        ],
        data: Uint8Array.of(0, 1, 1, 0),
      },
      { interlace: 'Adam7' },
    )
    expect([...decodePngRaster(png).data]).toEqual([
      1, 2, 3, 255, 4, 5, 6, 255, 4, 5, 6, 255, 1, 2, 3, 255,
    ])
  })
})
