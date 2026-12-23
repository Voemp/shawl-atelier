import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  ATLAS_HEIGHT,
  ATLAS_WIDTH,
  CAPE_HEIGHT,
  CAPE_WIDTH,
  OFFICIAL_CAPES,
  OFFICIAL_CAPE_IDS,
  capePosition,
} from '../src/core/official-capes.ts'
import { decodePngRaster, encodePngRaster } from '../src/lib/png.ts'

const folder = join(import.meta.dirname, '../src/assets/capes')
const data = new Uint8ClampedArray(ATLAS_WIDTH * ATLAS_HEIGHT * 4)
const stride = CAPE_WIDTH * 4

await Promise.all(
  OFFICIAL_CAPE_IDS.map(async (id) => {
    const file = OFFICIAL_CAPES[id].englishName + '.png'
    const image = await decodePngRaster(readFileSync(join(folder, 'source', file)))
    if (image.width !== CAPE_WIDTH || image.height !== CAPE_HEIGHT) {
      throw new Error(
        `${file} 应为 ${CAPE_WIDTH}×${CAPE_HEIGHT}，实际为 ${image.width}×${image.height}`,
      )
    }
    const { x, y } = capePosition(id)
    for (let row = 0; row < CAPE_HEIGHT; row++) {
      const start = row * stride
      data.set(image.data.subarray(start, start + stride), ((y + row) * ATLAS_WIDTH + x) * 4)
    }
  }),
)

const png = await encodePngRaster({ width: ATLAS_WIDTH, height: ATLAS_HEIGHT, data })
writeFileSync(join(folder, 'official-capes.png'), png)
