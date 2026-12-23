import atlasUrl from '../assets/capes/official-capes.png?url'
import {
  ATLAS_HEIGHT,
  ATLAS_WIDTH,
  CAPE_HEIGHT,
  CAPE_WIDTH,
  capePosition,
  type CapeId,
} from '../core/official-capes'
import { rasterToCanvas } from './dom'
import { decodePngRaster } from './png'
import { readPngSize } from './png-header'

// null 表示上次失败，重试时跳过可能已缓存的错误响应。
let atlasRequest: Promise<HTMLCanvasElement> | null | undefined
let loadedAtlas: HTMLCanvasElement | undefined
const thumbnails = new Map<HTMLCanvasElement, CapeId>()

async function fetchAtlas(retry: boolean) {
  const response = await fetch(atlasUrl, {
    cache: retry ? 'reload' : 'default',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('披风精灵图加载失败。')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const size = readPngSize(bytes)
  if (size?.width !== ATLAS_WIDTH || size.height !== ATLAS_HEIGHT) {
    throw new Error('披风精灵图尺寸与目录不匹配。')
  }
  return rasterToCanvas(await decodePngRaster(bytes))
}

function drawThumbnail(atlas: HTMLCanvasElement, target: HTMLCanvasElement, id: CapeId) {
  const { x, y } = capePosition(id)
  // 披风外侧图案在每格的 (1, 1)，直接按原始像素绘制。
  target.getContext('2d')?.drawImage(atlas, x + 1, y + 1, 10, 16, 0, 0, 10, 16)
}

// 图库和 3D 共用一次加载。失败时保留挂载中的缩略图，重试成功后一起补绘。
function loadAtlas() {
  if (!atlasRequest) {
    atlasRequest = fetchAtlas(atlasRequest === null).then(
      (atlas) => {
        loadedAtlas = atlas
        for (const [target, id] of thumbnails) drawThumbnail(atlas, target, id)
        thumbnails.clear()
        return atlas
      },
      (error: unknown) => {
        atlasRequest = null
        throw error
      },
    )
  }
  return atlasRequest
}

export function registerCapeThumbnail(target: HTMLCanvasElement, id: CapeId) {
  if (loadedAtlas) {
    drawThumbnail(loadedAtlas, target, id)
  } else {
    thumbnails.set(target, id)
    if (atlasRequest === undefined) {
      // 初次加载失败保留底纹，由试穿台触发重试，避免每个缩略图单独请求。
      void loadAtlas().catch(() => {})
    }
  }
  return () => {
    thumbnails.delete(target)
  }
}

export async function loadCapeTexture(id: CapeId) {
  const atlas = await loadAtlas()
  const { x, y } = capePosition(id)
  const canvas = document.createElement('canvas')
  canvas.width = CAPE_WIDTH
  canvas.height = CAPE_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建披风贴图画布。')
  context.drawImage(atlas, x, y, CAPE_WIDTH, CAPE_HEIGHT, 0, 0, CAPE_WIDTH, CAPE_HEIGHT)
  return canvas
}
