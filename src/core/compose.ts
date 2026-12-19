import type { RasterImage } from './raster';

export interface ComposeStats {
  readonly width: number;
  readonly height: number;
  readonly totalPixels: number;
  readonly appliedPixels: number;
  readonly opaquePixels: number;
  readonly translucentPixels: number;
  readonly changedPixels: number;
  readonly coverage: number;
}

export interface Composition {
  readonly image: RasterImage;
  readonly stats: ComposeStats;
}

export function scaleNearest(image: RasterImage, width: number, height: number): RasterImage {
  if (image.width === width && image.height === height) return image;

  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(image.height - 1, Math.floor((y * image.height) / height));
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.floor((x * image.width) / width));
      const sourceOffset = (sourceY * image.width + sourceX) * 4;
      const targetOffset = (y * width + x) * 4;
      data[targetOffset] = image.data[sourceOffset];
      data[targetOffset + 1] = image.data[sourceOffset + 1];
      data[targetOffset + 2] = image.data[sourceOffset + 2];
      data[targetOffset + 3] = image.data[sourceOffset + 3];
    }
  }
  return { width, height, data };
}

export function composeShawl(skin: RasterImage, cape: RasterImage): Composition {
  const { width, height } = skin;
  const layer = scaleNearest(cape, width, height);
  const output = new Uint8ClampedArray(skin.data.length);

  let appliedPixels = 0;
  let opaquePixels = 0;
  let translucentPixels = 0;
  let changedPixels = 0;

  for (let offset = 0; offset < skin.data.length; offset += 4) {
    const sr = skin.data[offset];
    const sg = skin.data[offset + 1];
    const sb = skin.data[offset + 2];
    const sa = skin.data[offset + 3];

    const cr = layer.data[offset];
    const cg = layer.data[offset + 1];
    const cb = layer.data[offset + 2];
    const ca = layer.data[offset + 3];

    let or = sr;
    let og = sg;
    let ob = sb;
    let oa = sa;

    if (ca !== 0) {
      appliedPixels += 1;
      if (ca === 255) {
        opaquePixels += 1;
      } else {
        translucentPixels += 1;
      }

      if (sa === 0 || ca === 255) {
        or = cr;
        og = cg;
        ob = cb;
        oa = ca;
      } else {
        const capeWeight = ca / 255;
        const skinWeight = (sa / 255) * (1 - capeWeight);
        const outAlpha = capeWeight + skinWeight;
        or = Math.round((cr * capeWeight + sr * skinWeight) / outAlpha);
        og = Math.round((cg * capeWeight + sg * skinWeight) / outAlpha);
        ob = Math.round((cb * capeWeight + sb * skinWeight) / outAlpha);
        oa = Math.round(outAlpha * 255);
      }
    }

    output[offset] = or;
    output[offset + 1] = og;
    output[offset + 2] = ob;
    output[offset + 3] = oa;

    if (or !== sr || og !== sg || ob !== sb || oa !== sa) {
      changedPixels += 1;
    }
  }

  const totalPixels = width * height;
  return {
    image: { width, height, data: output },
    stats: {
      width,
      height,
      totalPixels,
      appliedPixels,
      opaquePixels,
      translucentPixels,
      changedPixels,
      coverage: totalPixels === 0 ? 0 : changedPixels / totalPixels,
    },
  };
}
