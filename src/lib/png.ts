import { convertIndexedToRgb, decode, encode, hasPngSignature, type DecodedPng } from 'fast-png'

import type { RasterImage } from '../core/raster'

export class PngReadError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'PngReadError'
  }
}

function createOutput(pixelCount: number): Uint8ClampedArray {
  return new Uint8ClampedArray(pixelCount * 4)
}

function fromIndexedPng(decoded: DecodedPng, out: Uint8ClampedArray): void {
  const rgb = convertIndexedToRgb(decoded)
  const pixelCount = decoded.width * decoded.height
  const channels = rgb.length / pixelCount

  for (let index = 0; index < pixelCount; index += 1) {
    const source = index * channels
    const target = index * 4
    out[target] = rgb[source]
    out[target + 1] = rgb[source + 1]
    out[target + 2] = rgb[source + 2]
    out[target + 3] = channels === 4 ? rgb[source + 3] : 255
  }
}

function grayscaleSamples({ data, width, height, depth }: DecodedPng): DecodedPng['data'] {
  if (depth === 8 || depth === 16) return data

  const values = new Uint8Array(width * height)
  const perByte = 8 / depth
  const mask = (1 << depth) - 1
  const rowBytes = Math.ceil((width * depth) / 8)

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowBytes
    for (let x = 0; x < width; x += 1) {
      const byte = data[rowStart + Math.floor(x / perByte)]
      const shift = 8 - depth * ((x % perByte) + 1)
      values[y * width + x] = (byte >> shift) & mask
    }
  }
  return values
}

function fromGrayscalePng(decoded: DecodedPng, out: Uint8ClampedArray): void {
  const { width, height, depth } = decoded
  const values = grayscaleSamples(decoded)
  const maxValue = (1 << depth) - 1
  const transparentGray = decoded.transparency?.[0]

  for (let index = 0; index < width * height; index += 1) {
    const raw = values[index]
    const gray = Math.round((raw * 255) / maxValue)
    const target = index * 4
    out[target] = gray
    out[target + 1] = gray
    out[target + 2] = gray
    out[target + 3] = raw === transparentGray ? 0 : 255
  }
}

function fromGrayscaleAlphaPng(decoded: DecodedPng, out: Uint8ClampedArray): void {
  const { width, height, depth, data } = decoded
  const maxValue = (1 << depth) - 1
  for (let index = 0; index < width * height; index += 1) {
    const gray = Math.round((data[index * 2] * 255) / maxValue)
    const alpha = Math.round((data[index * 2 + 1] * 255) / maxValue)
    const target = index * 4
    out[target] = gray
    out[target + 1] = gray
    out[target + 2] = gray
    out[target + 3] = alpha
  }
}

function fromTruecolorPng(decoded: DecodedPng, out: Uint8ClampedArray): void {
  const { width, height, depth, data, transparency: key } = decoded
  const maxValue = (1 << depth) - 1

  for (let index = 0; index < width * height; index += 1) {
    const source = index * 3
    const rawR = data[source]
    const rawG = data[source + 1]
    const rawB = data[source + 2]
    const target = index * 4
    out[target] = Math.round((rawR * 255) / maxValue)
    out[target + 1] = Math.round((rawG * 255) / maxValue)
    out[target + 2] = Math.round((rawB * 255) / maxValue)
    out[target + 3] = rawR === key?.[0] && rawG === key[1] && rawB === key[2] ? 0 : 255
  }
}

function fromRgbaPng(decoded: DecodedPng, out: Uint8ClampedArray): void {
  const { depth, data } = decoded
  if (depth === 8) {
    out.set(data)
    return
  }
  const maxValue = (1 << depth) - 1
  for (let index = 0; index < out.length; index += 1) {
    out[index] = Math.round((data[index] * 255) / maxValue)
  }
}

function toStraightRgba(decoded: DecodedPng, colorType: number): Uint8ClampedArray {
  // 低位深的灰度和索引色逐行按字节对齐，包括经 Adam7 还原的整图。
  const { width, height, depth, channels, data } = decoded
  if (depth < 8 && (channels !== 1 || data.length !== Math.ceil((width * depth) / 8) * height)) {
    throw new PngReadError('PNG 的低位深像素数据有误。')
  }

  // 索引色的 tRNS 已由 fast-png 合入调色板。灰度和 RGB 的透明色键每通道恰好一个样本。
  if (decoded.transparency && decoded.transparency.length !== channels) {
    throw new PngReadError('PNG 的透明色数据长度有误。')
  }

  const out = createOutput(width * height)
  switch (channels) {
    case 1:
      // 只有颜色类型 3 使用索引。RGB 和 RGBA 也可以带建议调色板 PLTE。
      if (colorType === 3) fromIndexedPng(decoded, out)
      else fromGrayscalePng(decoded, out)
      break
    case 2:
      fromGrayscaleAlphaPng(decoded, out)
      break
    case 3:
      fromTruecolorPng(decoded, out)
      break
    case 4:
      fromRgbaPng(decoded, out)
      break
    default:
      throw new PngReadError('这个 PNG 使用了不支持的像素格式。')
  }
  return out
}

export function decodePngRaster(bytes: Uint8Array): RasterImage {
  if (!hasPngSignature(bytes)) {
    throw new PngReadError('这不是有效的 PNG 文件，请重新选择。')
  }

  try {
    const decoded = decode(bytes, { checkCrc: true })
    // DecodedPng 没有暴露 IHDR 中的颜色类型。
    const colorType = bytes[25]
    return {
      width: decoded.width,
      height: decoded.height,
      data: toStraightRgba(decoded, colorType),
    }
  } catch (error) {
    if (error instanceof PngReadError) throw error
    throw new PngReadError('PNG 文件无法读取，可能已损坏。', { cause: error })
  }
}

export function encodePngRaster(image: RasterImage): Uint8Array {
  return encode({
    width: image.width,
    height: image.height,
    data: image.data,
    channels: 4,
    depth: 8,
  })
}
