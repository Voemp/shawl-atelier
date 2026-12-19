import type { RasterImage } from '../core/raster'

import { rasterToCanvas } from '../lib/dom'

export function stageSkinCanvas(image: RasterImage): HTMLCanvasElement {
  const canvas = rasterToCanvas(image)
  // skinview-utils 会清空全不透明皮肤的外层。只在预览画布上清除两种模型均未使用的左上角像素。
  canvas.getContext('2d')?.clearRect(0, 0, 1, 1)
  return canvas
}
