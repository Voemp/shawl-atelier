import { readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { countVisiblePixels } from '../src/core/raster'
import { decodePngRaster, encodePngRaster, PngReadError } from '../src/lib/png'

type BitDepth = 1 | 2 | 4 | 8 | 16

type RawPng = {
  width: number
  height: number
  depth?: BitDepth
  colorType?: 0 | 2 | 3 | 4 | 6
  rows: Uint8Array | number[]
  palette?: number[]
  transparency?: number[]
  interlace?: 0 | 1
}

function rawPng({
  width,
  height,
  depth = 8,
  colorType = 6,
  rows,
  palette,
  transparency,
  interlace = 0,
}: RawPng): Buffer {
  const header = [0, 0, 0, width, 0, 0, 0, height, depth, colorType, 0, 0, interlace]
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    ...(palette ? [chunk('PLTE', palette)] : []),
    ...(transparency ? [chunk('tRNS', transparency)] : []),
    chunk('IDAT', deflateSync(Buffer.from(rows))),
    chunk('IEND', []),
  ])
}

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

type Adam7Fixture = {
  depth: Exclude<BitDepth, 8 | 16>
  colorType: 0 | 3
  size?: 2 | 9 | 64
}

function packedAdam7({ depth, colorType, size = 64 }: Adam7Fixture) {
  const levels = 1 << depth
  const rows = Array.from({ length: size }, (_row, y) =>
    Array.from({ length: size }, (_, x) => ((3 * x + 5 * y) ^ (x >> 3) ^ (y >> 3)) % levels),
  )
  // 用 PNG 规范的 8×8 分布表独立生成子图。每行低位补 1，再按字节做 Sub 过滤。
  const passes = [
    '16462646',
    '77777777',
    '56565656',
    '77777777',
    '36463646',
    '77777777',
    '56565656',
    '77777777',
  ]
  const scanlines: number[] = []
  for (const pass of '1234567') {
    for (const [y, row] of rows.entries()) {
      const bits = row
        .filter((_, x) => passes[y % 8][x % 8] === pass)
        .map((sample) => sample.toString(2).padStart(depth, '0'))
        .join('')
      if (!bits) continue
      scanlines.push(1)
      let previous = 0
      for (let i = 0; i < bits.length; i += 8) {
        const byte = Number.parseInt(bits.slice(i, i + 8).padEnd(8, '1'), 2)
        scanlines.push((byte - previous) & 255)
        previous = byte
      }
    }
  }

  const palette = Array.from({ length: levels }, (_, i) => [13 + i, 241 - i, 11 * i])
  const alpha = [0, 73]
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', [0, 0, 0, size, 0, 0, 0, size, depth, colorType, 0, 0, 1]),
    ...(colorType === 3
      ? [chunk('PLTE', palette.flat()), chunk('tRNS', alpha)]
      : [chunk('tRNS', [0, 1])]),
    chunk('IDAT', deflateSync(Buffer.from(scanlines))),
    chunk('IEND', []),
  ])
  const rgba = rows.flat().flatMap((sample) => {
    if (colorType === 3) return palette[sample].concat(alpha[sample] ?? 255)
    const gray = (sample * 255) / (levels - 1)
    return [gray, gray, gray, sample === 1 ? 0 : 255]
  })
  return { png, rgba: new Uint8ClampedArray(rgba) }
}

describe('PNG 像素格式', () => {
  it.each([ArrayBuffer, SharedArrayBuffer])(
    '正确读取带偏移的 %s 视图且不改写输入',
    async (BufferType) => {
      const bytes = readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url))
      const padded = new Uint8Array(new BufferType(bytes.length + 8))
      padded.set(bytes, 3)
      const input = padded.subarray(3, 3 + bytes.length)
      const result = await decodePngRaster(input)
      expect(result).toEqual(await decodePngRaster(bytes))
      expect(Buffer.from(input)).toEqual(bytes)
    },
  )

  it('保留附带建议调色板的 RGBA 樱花披肩的所有像素', async () => {
    const source = await decodePngRaster(
      readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url)),
    )
    const png = afterHeader(
      await encodePngRaster(source),
      chunk('PLTE', Array.from({ length: 256 }, (_, i) => [i, i, i]).flat()),
    )
    const image = await decodePngRaster(png)
    expect(countVisiblePixels(image)).toBe(151)
    expect(image.data).toEqual(new Uint8ClampedArray(source.data))
  })

  it('按 RGB 的原始颜色匹配 tRNS，忽略建议调色板', async () => {
    const rgb = rawPng({
      width: 3,
      height: 1,
      colorType: 2,
      rows: [0, 1, 2, 3, 1, 2, 4, 3, 2, 1],
    })
    const png = afterHeader(rgb, chunk('PLTE', [20, 30, 40]), chunk('tRNS', [0, 1, 0, 2, 0, 3]))
    expect([...(await decodePngRaster(png)).data]).toEqual([1, 2, 3, 0, 1, 2, 4, 255, 3, 2, 1, 255])
  })

  it('16 位颜色缩放后即使相同，也仅将精确匹配 tRNS 的像素设为透明', async () => {
    const rgb = rawPng({
      width: 3,
      height: 1,
      depth: 16,
      colorType: 2,
      rows: [0, 1, 1, 2, 2, 3, 3, 1, 2, 2, 2, 3, 3, 255, 255, 0, 0, 128, 0],
    })
    const png = afterHeader(rgb, chunk('tRNS', [1, 1, 2, 2, 3, 3]))
    expect([...(await decodePngRaster(png)).data]).toEqual([
      1, 2, 3, 0, 1, 2, 3, 255, 255, 0, 128, 255,
    ])
  })

  it('保留索引色的半透明与透明像素，未指定透明度的颜色不透明', async () => {
    const png = rawPng({
      width: 3,
      height: 1,
      depth: 2,
      colorType: 3,
      rows: [0, 0b00011000],
      palette: [10, 20, 30, 40, 50, 60, 70, 80, 90],
      transparency: [0, 128, 255],
    })
    expect([...(await decodePngRaster(png)).data]).toEqual([
      10, 20, 30, 0, 40, 50, 60, 128, 70, 80, 90, 255,
    ])
  })

  it('对非交错灰度图按行解包，缩放前匹配 tRNS', async () => {
    const gray = rawPng({
      width: 2,
      height: 2,
      depth: 2,
      colorType: 0,
      rows: [0, 0x10, 0, 0xb0],
    })
    const png = afterHeader(gray, chunk('tRNS', [0, 1]))
    expect([...(await decodePngRaster(png)).data]).toEqual([
      0, 0, 0, 255, 85, 85, 85, 0, 170, 170, 170, 255, 255, 255, 255, 255,
    ])
  })
})

describe('PNG 解压后的扫描行长度', () => {
  type WhitePngFixture = {
    width: number
    height: number
    interlace: 0 | 1
    rows: number[]
    missing: number
  } & ({ colorType: 0; depth: BitDepth } | { colorType: 2 | 4 | 6; depth: 8 | 16 })

  const rgbaRowLengths = Array.from({ length: 64 }, () => 64 * 4)
  // rows 只计每行的像素字节。3×2 的 Adam7 图只有第 1、4、6、7 趟非空，各有 1、1、1、3 个像素。
  const cases = [
    {
      width: 64,
      height: 64,
      depth: 8,
      colorType: 6,
      interlace: 0,
      rows: rgbaRowLengths,
      missing: 128,
    },
    { width: 5, height: 2, depth: 2, colorType: 0, interlace: 0, rows: [2, 2], missing: 1 },
    { width: 3, height: 2, depth: 16, colorType: 4, interlace: 0, rows: [12, 12], missing: 1 },
    { width: 3, height: 2, depth: 1, colorType: 0, interlace: 1, rows: [1, 1, 1, 1], missing: 1 },
    { width: 3, height: 2, depth: 8, colorType: 2, interlace: 1, rows: [3, 3, 3, 9], missing: 1 },
    { width: 3, height: 2, depth: 16, colorType: 6, interlace: 1, rows: [8, 8, 8, 24], missing: 1 },
  ] satisfies WhitePngFixture[]

  for (const { width, height, depth, colorType, interlace, rows, missing } of cases) {
    const label = `${width}×${height} ${depth} 位${interlace ? '交错' : '非交错'}白图`
    const scanlines = Buffer.concat(
      rows.map((length) => {
        const row = Buffer.alloc(1 + length, 255)
        row[0] = 0
        return row
      }),
    )
    // 重新压缩并计算 CRC，确保损坏样本只有解压后的长度不符。
    const png = (data: Uint8Array) =>
      Buffer.concat([
        Buffer.from('89504e470d0a1a0a', 'hex'),
        chunk('IHDR', [0, 0, 0, width, 0, 0, 0, height, depth, colorType, 0, 0, interlace]),
        chunk('IDAT', deflateSync(data)),
        chunk('IEND', []),
      ])

    it(`完整还原 ${label}的所有像素`, async () => {
      expect((await decodePngRaster(png(scanlines))).data).toEqual(
        new Uint8ClampedArray(width * height * 4).fill(255),
      )
    })

    it(`拒绝末行缺少 ${missing} 字节的 ${label}`, async () => {
      await expect(decodePngRaster(png(scanlines.subarray(0, -missing)))).rejects.toThrow(
        PngReadError,
      )
    })

    it(`拒绝多出一个字节的 ${label}`, async () => {
      const extra = Buffer.concat([scanlines, Buffer.alloc(1)])
      await expect(decodePngRaster(png(extra))).rejects.toThrow(PngReadError)
    })
  }
})

describe('PNG 数据完整性', () => {
  const gray = rawPng({ width: 2, height: 1, colorType: 0, rows: [0, 0, 1] })

  it('拒绝缺少 PLTE 的索引图，避免误读成灰度图', async () => {
    const header = gray.subarray(16, 29)
    header[9] = 3
    const png = Buffer.concat([gray.subarray(0, 8), chunk('IHDR', header), gray.subarray(33)])
    await expect(decodePngRaster(png)).rejects.toThrow(PngReadError)
  })

  it('拒绝 tRNS 内容与 CRC 不一致的文件', async () => {
    const png = afterHeader(gray, chunk('tRNS', [0, 1]))
    png[png.indexOf('tRNS') + 5] ^= 1
    await expect(decodePngRaster(png)).rejects.toThrow(PngReadError)
  })

  it('拒绝 CRC 正确但长度错误的 tRNS', async () => {
    const png = afterHeader(gray, chunk('tRNS', [0, 0, 0, 1]))
    await expect(decodePngRaster(png)).rejects.toThrow(PngReadError)
  })

  it('拒绝被辅助 chunk 分隔的 IDAT 数据', async () => {
    const source = rawPng({ width: 1, height: 1, colorType: 6, rows: [0, 1, 2, 3, 255] })
    const idatLength = source.readUInt32BE(33)
    const compressed = source.subarray(41, 41 + idatLength)
    const png = Buffer.concat([
      source.subarray(0, 33),
      chunk('IDAT', compressed.subarray(0, 1)),
      chunk('tEXt', [116, 101, 115, 116, 0, 1]),
      chunk('IDAT', compressed.subarray(1)),
      chunk('IEND', []),
    ])
    await expect(decodePngRaster(png)).rejects.toThrow(PngReadError)
  })

  it.each([1, 2, 3, 4, 12, 13])('拒绝尾部截断 %i 字节的视图', async (missing) => {
    await expect(decodePngRaster(gray.subarray(0, -missing))).rejects.toThrow(PngReadError)
  })
})

describe('Adam7 交错 PNG', () => {
  const depths: Adam7Fixture['depth'][] = [1, 2, 4]
  const colorTypes: Adam7Fixture['colorType'][] = [0, 3]
  const sizes = [2, 9, 64] satisfies Adam7Fixture['size'][]

  for (const colorType of colorTypes) {
    const label = colorType === 3 ? '索引色' : '灰度'
    for (const size of sizes) {
      it.each(depths)(`逐像素还原 ${size}×${size} %i 位${label}图的颜色与透明度`, async (depth) => {
        const { png, rgba } = packedAdam7({ depth, colorType, size })
        expect(await decodePngRaster(png)).toEqual({ width: size, height: size, data: rgba })
      })
    }
  }

  it('拒绝低位交错图的 CRC 错误和截断', async () => {
    const { png } = packedAdam7({ depth: 4, colorType: 3 })
    png[png.indexOf('PLTE') + 4] ^= 1
    await expect(decodePngRaster(png)).rejects.toThrow(PngReadError)
    const gray = packedAdam7({ depth: 2, colorType: 0 })
    await expect(decodePngRaster(gray.png.subarray(0, -1))).rejects.toThrow(PngReadError)
  })

  it('拒绝 CRC 正确但像素索引超出调色板范围的交错图', async () => {
    const { png } = packedAdam7({ depth: 2, colorType: 3, size: 2 })
    const invalid = Buffer.concat([
      png.subarray(0, 33),
      chunk('PLTE', [13, 241, 0, 14, 240, 11]),
      png.subarray(png.indexOf('tRNS') - 4),
    ])
    await expect(decodePngRaster(invalid)).rejects.toThrow(PngReadError)
  })

  it('拒绝 CRC 正确但最后一行缺少样本的交错图', async () => {
    const { png } = packedAdam7({ depth: 1, colorType: 0, size: 2 })
    // 2×2 的三个非空子图各需一个过滤字节和一个样本字节。
    const truncated = Buffer.concat([
      png.subarray(0, png.indexOf('IDAT') - 4),
      chunk('IDAT', deflateSync(Buffer.alloc(5))),
      chunk('IEND', []),
    ])
    await expect(decodePngRaster(truncated)).rejects.toThrow(PngReadError)
  })

  it('正常解码 8 位交错索引图', async () => {
    const png = rawPng({
      width: 2,
      height: 2,
      colorType: 3,
      interlace: 1,
      rows: [0, 0, 0, 1, 0, 1, 0],
      palette: [1, 2, 3, 4, 5, 6],
    })
    expect([...(await decodePngRaster(png)).data]).toEqual([
      1, 2, 3, 255, 4, 5, 6, 255, 4, 5, 6, 255, 1, 2, 3, 255,
    ])
  })
})
