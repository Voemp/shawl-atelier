export interface RasterImage {
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray
}

export type Rgba = readonly [number, number, number, number]

export function readPixel(image: RasterImage, x: number, y: number): Rgba {
  const offset = (y * image.width + x) * 4
  return [
    image.data[offset],
    image.data[offset + 1],
    image.data[offset + 2],
    image.data[offset + 3],
  ]
}

export function countVisiblePixels(image: RasterImage): number {
  let count = 0
  for (let i = 3; i < image.data.length; i += 4) {
    if (image.data[i] !== 0) count += 1
  }
  return count
}

export function toHexColor(pixel: Rgba): string {
  const [r, g, b] = pixel
  return `#${[r, g, b]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`
}
