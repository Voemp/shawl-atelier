import { countVisiblePixels, type RasterImage } from './raster';

export const TEXTURE_UNIT = 64;
export const MAX_TEXTURE_SIZE = 1024;

export type AssetKind = 'skin' | 'cape';

export type AssetIssueCode =
  | 'skin-dimensions'
  | 'cape-dimensions'
  | 'legacy-cape'
  | 'empty-cape';

export interface AssetIssue {
  readonly code: AssetIssueCode;
  readonly message: string;
}

function isUnitMultipleSquare(image: RasterImage): boolean {
  return (
    image.width === image.height &&
    image.width >= TEXTURE_UNIT &&
    image.width <= MAX_TEXTURE_SIZE &&
    image.width % TEXTURE_UNIT === 0
  );
}

export function validateAsset(kind: AssetKind, image: RasterImage): AssetIssue | null {
  const { width, height } = image;

  if (kind === 'skin') {
    if (!isUnitMultipleSquare(image)) {
      return {
        code: 'skin-dimensions',
        message: `皮肤需要是 64×64，或 64 的整数倍正方形高清皮肤（最大 1024×1024）。当前文件是 ${width}×${height}。`,
      };
    }
    return null;
  }

  if (width === height * 2) {
    return {
      code: 'legacy-cape',
      message: `这看起来是 ${width}×${height} 的原版披肩材质。请改用 64×64 的透明底披肩图层，像素位置与皮肤一一对应。`,
    };
  }

  if (!isUnitMultipleSquare(image)) {
    return {
      code: 'cape-dimensions',
      message: `披肩图层需要是 64×64，或 64 的整数倍正方形高清图层（最大 1024×1024）。当前文件是 ${width}×${height}。`,
    };
  }

  if (countVisiblePixels(image) === 0) {
    return {
      code: 'empty-cape',
      message: '这张披肩图层是全透明的，没有可叠加的像素。请换一张透明底 PNG。',
    };
  }

  return null;
}
