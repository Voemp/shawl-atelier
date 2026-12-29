import type { RasterImage } from './raster'

import { TEXTURE_UNIT } from './contracts'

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

export function javaTexture(image: RasterImage): RasterImage {
  const scaled = scaleNearest(image, TEXTURE_UNIT, TEXTURE_UNIT)
  const data = scaled === image ? image.data.slice() : scaled.data
  // 右臂两层右侧的 8×32 不参与粗壮或纤细模型渲染。只在官网副本中留空，
  // 让即使各通道都难压缩的贴图也有空间容纳 PNG 文件头和行过滤字节。
  for (let y = 16; y < 48; y++) {
    data.fill(0, (y * TEXTURE_UNIT + 56) * 4, (y + 1) * TEXTURE_UNIT * 4)
  }
  return { width: TEXTURE_UNIT, height: TEXTURE_UNIT, data }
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

// 64×64 皮肤中各部位的基础层起点、外层起点、正面宽度和侧面宽度。
const layers = [
  [0, 0, 32, 0, 8, 8], // 头
  [16, 16, 16, 32, 8, 4], // 躯干
  [40, 16, 40, 32, 4, 4], // 右臂
  [32, 48, 48, 48, 4, 4], // 左臂
  [0, 16, 0, 32, 4, 4], // 右腿
  [16, 48, 0, 48, 4, 4], // 左腿
] as const

function clearCoveredOuterLayer(
  output: Uint8ClampedArray,
  width: number,
  cape: RasterImage,
  columns: Uint32Array,
) {
  const unit = width / 64
  const target = pixelWords(output)
  for (const [x, y, ox, oy, face, depth] of layers) {
    for (let row = 0; row < 16 * unit; row++) {
      // 顶面和底面两侧是未使用的留白。
      const inset = row < depth * unit ? depth * unit : 0
      const end = 2 * (face + depth) * unit - inset
      const sourceRow = Math.floor(((y * unit + row) * cape.height) / width) * cape.width
      const outer = (oy * unit + row) * width + ox * unit
      for (let col = inset; col < end; col++) {
        if (output[(outer + col) * 4 + 3] === 0) continue
        const base = sourceRow + columns[x * unit + col]
        if (cape.data[base * 4 + 3] !== 0) target[outer + col] = 0
      }
    }
  }
}

export function composeShawl(skin: RasterImage, cape: RasterImage): Composition {
  const { width, height } = skin
  const output = new Uint8ClampedArray(skin.data)
  const target = pixelWords(output)
  const source = pixelWords(cape.data)
  const columns = nearestColumns(cape.width, width)
  // 先移除会遮挡披肩的原皮肤外层，再叠加披肩自己的两层。
  if (width === height && width % 64 === 0) {
    clearCoveredOuterLayer(output, width, cape, columns)
  }
  // 整数倍放大时，透明源像素对应的整段皮肤都能跳过。非整数倍的段长不固定。
  const transparentStep = width % cape.width === 0 ? width / cape.width : 1

  let opaquePixels = 0
  let translucentPixels = 0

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
      x++
    }
  }

  const totalPixels = width * height
  const original = pixelWords(skin.data)
  let changedPixels = 0
  for (let i = 0; i < totalPixels; i++) {
    if (target[i] !== original[i]) changedPixels++
  }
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
