import { buildDiffPreview, scaleNearest } from '../core/compose'
import { readPixel, type RasterImage } from '../core/raster'

export interface InspectorSources {
  readonly skin: RasterImage
  readonly cape: RasterImage
  readonly result: RasterImage
}

export type InspectLayer = keyof InspectorSources | 'diff'

export function inspectorImage(layer: InspectLayer, sources: InspectorSources): RasterImage {
  switch (layer) {
    case 'skin':
    case 'result':
      return sources[layer]
    case 'cape':
      return scaleNearest(sources.cape, sources.skin.width, sources.skin.height)
    case 'diff':
      return buildDiffPreview(sources.skin, sources.result)
    default: {
      const exhaustive: never = layer
      return exhaustive
    }
  }
}

export interface PixelPoint {
  readonly x: number
  readonly y: number
}

export function clampPixel(image: RasterImage, x: number, y: number): PixelPoint {
  return {
    x: Math.min(image.width - 1, Math.max(0, Math.floor(x))),
    y: Math.min(image.height - 1, Math.max(0, Math.floor(y))),
  }
}

export function inspectPixel(image: RasterImage, point: PixelPoint, original?: RasterImage) {
  const { x, y } = point
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= image.width ||
    y >= image.height ||
    (original && (original.width !== image.width || original.height !== image.height))
  ) {
    return null
  }

  const pixel = readPixel(image, x, y)
  const offset = (y * image.width + x) * 4
  const changed = original
    ? pixel.some((channel, index) => channel !== original.data[offset + index])
    : false
  return { x, y, pixel, changed }
}
