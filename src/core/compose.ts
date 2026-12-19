import type { RasterImage } from './raster'

export interface ComposeStats {
  readonly width: number
  readonly height: number
  readonly totalPixels: number
  readonly appliedPixels: number
  readonly opaquePixels: number
  readonly translucentPixels: number
  readonly changedPixels: number
  readonly coverage: number
}

export interface Composition {
  readonly image: RasterImage
  readonly stats: ComposeStats
}

// 只做整像素复制和比较，不依赖字节序。未对齐的子视图需要先复制到对齐的缓冲区。
function pixelWords(data: Uint8ClampedArray): Uint32Array {
  if (data.byteOffset % 4 !== 0) return new Uint32Array(data.slice().buffer)
  return new Uint32Array(data.buffer, data.byteOffset, data.length / 4)
}

function nearestColumns(sourceWidth: number, width: number): Uint32Array {
  const columns = new Uint32Array(width)
  for (let x = 0; x < width; x++) columns[x] = Math.floor((x * sourceWidth) / width)
  return columns
}

export function scaleNearest(image: RasterImage, width: number, height: number): RasterImage {
  if (image.width === width && image.height === height) return image

  const source = pixelWords(image.data)
  const target = new Uint32Array(width * height)
  const columns = nearestColumns(image.width, width)
  let previousRow = -1
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * image.height) / height) * image.width
    const start = y * width
    if (row === previousRow) {
      target.copyWithin(start, start - width, start)
    } else {
      for (let x = 0; x < width; x++) target[start + x] = source[row + columns[x]]
      previousRow = row
    }
  }
  return { width, height, data: new Uint8ClampedArray(target.buffer) }
}

export function buildDiffPreview(skin: RasterImage, result: RasterImage): RasterImage {
  const data = new Uint8ClampedArray(result.data)
  const original = pixelWords(skin.data)
  const preview = pixelWords(data)
  for (let i = 0; i < preview.length; i++) {
    if (original[i] === preview[i]) {
      const alpha = i * 4 + 3
      data[alpha] = Math.round(data[alpha] * 0.16)
    }
  }
  return { width: result.width, height: result.height, data }
}

export function composeShawl(skin: RasterImage, cape: RasterImage): Composition {
  const { width, height } = skin
  const output = new Uint8ClampedArray(skin.data)
  const target = pixelWords(output)
  const source = pixelWords(cape.data)
  const columns = nearestColumns(cape.width, width)
  // 整数倍放大时，透明源像素对应的整段皮肤都能跳过。非整数倍的段长不固定。
  const transparentStep = width % cape.width === 0 ? width / cape.width : 1

  let opaquePixels = 0
  let translucentPixels = 0
  let changedPixels = 0

  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * cape.height) / height) * cape.width
    for (let x = 0; x < width;) {
      const index = row + columns[x]
      const from = index * 4
      const ca = cape.data[from + 3]
      if (ca === 0) {
        x += transparentStep
        continue
      }

      const pixel = y * width + x
      const offset = pixel * 4
      const original = target[pixel]
      const sa = output[offset + 3]
      if (ca === 255) opaquePixels++
      else translucentPixels++
      if (sa === 0 || ca === 255) {
        target[pixel] = source[index]
      } else {
        const capeWeight = ca / 255
        const skinWeight = (sa / 255) * (1 - capeWeight)
        const outAlpha = capeWeight + skinWeight
        for (let c = 0; c < 3; c++) {
          output[offset + c] = Math.round(
            (cape.data[from + c] * capeWeight + output[offset + c] * skinWeight) / outAlpha,
          )
        }
        output[offset + 3] = Math.round(outAlpha * 255)
      }
      if (target[pixel] !== original) changedPixels++
      x++
    }
  }

  const totalPixels = width * height
  return {
    image: { width, height, data: output },
    stats: {
      width,
      height,
      totalPixels,
      appliedPixels: opaquePixels + translucentPixels,
      opaquePixels,
      translucentPixels,
      changedPixels,
      coverage: totalPixels === 0 ? 0 : changedPixels / totalPixels,
    },
  }
}
