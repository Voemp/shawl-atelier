import { buildDiffPreview, scaleNearest } from '../core/compose'
import { readPixel, type RasterImage } from '../core/raster'

export interface InspectorSources {
  readonly skin: RasterImage
  readonly cape: RasterImage
  readonly result: RasterImage
}

export type InspectLayer = keyof InspectorSources | 'diff'

export interface InspectorImageCache {
  cape?: { source: RasterImage; image: RasterImage }
  diff?: { skin: RasterImage; result: RasterImage; image: RasterImage }
}

export function inspectorImage(
  layer: InspectLayer,
  sources: InspectorSources,
  cache: InspectorImageCache = {},
): RasterImage {
  switch (layer) {
    case 'skin':
    case 'result':
      return sources[layer]
    case 'cape': {
      const cape = sources.cape
      const { width, height } = sources.skin
      const cached = cache.cape
      if (
        cached?.source === cape &&
        cached.image.width === width &&
        cached.image.height === height
      ) {
        return cached.image
      }
      const image = scaleNearest(cape, width, height)
      cache.cape = { source: cape, image }
      return image
    }
    case 'diff': {
      const skin = sources.skin
      const result = sources.result
      const cached = cache.diff
      if (cached?.skin === skin && cached.result === result) return cached.image
      const image = buildDiffPreview(skin, result)
      cache.diff = { skin, result, image }
      return image
    }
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

export interface InspectorCursor extends PixelPoint {
  readonly mode: 'hover' | 'touch' | 'keyboard'
}

export function sameCursor(a: InspectorCursor | null, b: InspectorCursor | null): boolean {
  return a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.mode === b.mode)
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
