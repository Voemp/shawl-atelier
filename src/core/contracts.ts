import { countVisiblePixels, type RasterImage } from './raster'

export const TEXTURE_UNIT = 64
export const MAX_TEXTURE_SIZE = 1024
// Minecraft Java 版官网选图时先检查整个 PNG 的字节数，再检查宽高。
export const JAVA_SKIN_MAX_BYTES = 16 * 1024

export type AssetKind = 'skin' | 'cape'

export type PlayerModel = 'default' | 'slim'

// 只有单版原图时可适配另一种模型，不能两张都缺。
export type ModelSources =
  | { readonly url: string; readonly slimUrl: string | null }
  | { readonly url: null; readonly slimUrl: string }

export type AssetIssueCode = 'skin-dimensions' | 'cape-dimensions' | 'legacy-cape' | 'empty-cape'

export interface AssetIssue {
  readonly code: AssetIssueCode
  readonly message: string
}

type TextureSize = Pick<RasterImage, 'width' | 'height'>

function isUnitMultipleSquare(image: TextureSize): boolean {
  return (
    image.width === image.height &&
    image.width >= TEXTURE_UNIT &&
    image.width <= MAX_TEXTURE_SIZE &&
    image.width % TEXTURE_UNIT === 0
  )
}

export function validateAssetSize(kind: AssetKind, image: TextureSize): AssetIssue | null {
  const { width, height } = image

  if (kind === 'skin') {
    if (!isUnitMultipleSquare(image)) {
      return {
        code: 'skin-dimensions',
        message: `皮肤需要是 64×64，或 64 的整数倍正方形高清皮肤（最大 1024×1024）。当前文件是 ${width}×${height}。`,
      }
    }
    return null
  }

  if (width === height * 2) {
    return {
      code: 'legacy-cape',
      message: `${width}×${height} 是披风材质的比例。披肩请用与皮肤对齐的正方形透明底 PNG，边长为 64 的倍数，最大 1024 像素。`,
    }
  }

  if (!isUnitMultipleSquare(image)) {
    return {
      code: 'cape-dimensions',
      message: `披肩图层需要是 64×64，或 64 的整数倍正方形高清图层（最大 1024×1024）。当前文件是 ${width}×${height}。`,
    }
  }

  return null
}

export function validateAsset(kind: AssetKind, image: RasterImage): AssetIssue | null {
  const sizeIssue = validateAssetSize(kind, image)
  if (sizeIssue) return sizeIssue
  if (kind === 'cape' && countVisiblePixels(image) === 0) {
    return {
      code: 'empty-cape',
      message: '这张披肩图层是全透明的，没有可叠加的像素。请换一张透明底 PNG。',
    }
  }

  return null
}
