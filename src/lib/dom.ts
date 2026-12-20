import type { RasterImage } from '../core/raster'

import { encodePngRaster } from './png'

export function rasterToCanvas(
  image: RasterImage,
  canvas = document.createElement('canvas'),
): HTMLCanvasElement {
  if (canvas.width !== image.width) canvas.width = image.width
  if (canvas.height !== image.height) canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器无法创建 2D 画布。')
  const { data } = image
  // ImageData 可以直接读取普通缓冲区的视图，但不接受共享缓冲区。
  const pixels =
    data.buffer instanceof ArrayBuffer
      ? new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8ClampedArray(data)
  context.putImageData(new ImageData(pixels, image.width, image.height), 0, 0)
  return canvas
}

export async function rasterToPngBlob(image: RasterImage): Promise<Blob> {
  const bytes = await encodePngRaster(image)
  return new Blob([new Uint8Array(bytes)], { type: 'image/png' })
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
