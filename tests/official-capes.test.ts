import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { OFFICIAL_CAPES, type CapeId } from '../src/core/official-capes'
import { readPixel, type RasterImage } from '../src/core/raster'
import { decodePngRaster } from '../src/lib/png'

// Mojang 返回的 PNG 原始字节的 SHA-256，部分与纹理 URL 末尾的 ID 不同。
const originals = {
  migrator: '2340c0e03dd24a11b15a8b33c2a7e9e32abb2051b2481d0ba7defd635ca7a933',
  vanilla: 'f9a76537647989f9a0b6d001e320dac591c359e9e61a31f4ce11c88f207f0ad4',
  sakura: 'be05a2d92dd043034c9ae6d7c8415e8bc990080ba4dc4c70e9ea92cf9a89705c',
  creeper: '0b4f4ee1bf094876a8454838b7cd07184dce86428b3cab4122b3bb7d67e530b6',
  twitch: '6836989ef37c72e84552410f178740a3d630ed4ecdce14029e6e9e155980d06c',
  tiktok: '77065df71efe39771d3af4832ed62803c551772cc2f78e744d52822ae949f6c6',
  mcc: '56c35628fe1c4d59dd52561a3d03bfa4e1a76d397c8b9c476c2f77cb6aebb1df',
  eyeblossom: '5c29410057e32abec02d870ecb52ec25fb45ea81e785a7854ae8429d7236ca26',
  copper: '5e6f3193e74cd16cdd6637d9bae5484e3a37ff2a14c2d157c659a07810b1bdca',
  'zombie-horse': '6259c7c50e185461155432bfd712d149064acbdeeafa8e7f5e1a521d52987796',
  builder: '762a585b73ae556214e4f7e1fb0c4e9b0ddf6ecf98dcfbd078816235e1756714',
  aurora: 'a91edf44989b415a12dc0599e7fbb2e07295ad82d351ec601249bb63668709a3',
  hero: '36c98d675068807a423e25444336ef118aae9d4983b57ff9de236b1737ef8d1e',
  twisted: 'e47990cfcf9009d4ad1356375134a4a42bc16188c1f392511856d62628f9c891',
  'snow-golem': '8ceca07cadf7ab8ece2cb9506f440ea3c69c28f6e0aec1c01b7c0e995ab40295',
} satisfies Record<CapeId, string>

// 披风和鞘翅共用材质，两个朝外的面都宽 10 像素，不能只看整张图是否透明。
function hasVisibleFace(image: RasterImage, x: number, y: number, height: number) {
  for (let row = y; row < y + height; row++) {
    for (let col = x; col < x + 10; col++) {
      if (readPixel(image, col, row)[3] !== 0) return true
    }
  }
  return false
}

describe('official capes', () => {
  const capes = Object.entries(OFFICIAL_CAPES)
  const checksums = new Map(Object.entries(originals))

  it('keeps the documented release order, including ties', () => {
    const source = readFileSync(new URL('../docs/capes.md', import.meta.url), 'utf8')
    const documented = source
      .split(/\r?\n/)
      .filter((row) => /^\|\s*`/.test(row))
      .map((row) => {
        const [, id, , , date] = row.split('|')
        return [id.trim().replaceAll('`', ''), date.trim()]
      })
    expect(capes.map(([id, cape]) => [id, cape.released])).toEqual(documented)
    const dates = capes.map(([, cape]) => cape.released)
    expect(dates).toEqual(dates.toSorted())
    expect(new Set(capes.map(([, cape]) => cape.texture)).size).toBe(capes.length)
  })

  it.each(capes)('links %s to the official texture server and has a valid date', (id, cape) => {
    expect(checksums.get(id)).toMatch(/^[a-f0-9]{64}$/)
    expect(cape.texture).toMatch(/^https:\/\/textures\.minecraft\.net\/texture\/[a-f0-9]{64}$/)
    expect(new Date(cape.released).toISOString().slice(0, 10)).toBe(cape.released)
  })

  // 常规测试可离线运行。更新目录时从官方地址在线核验尺寸与原始字节。
  if (process.env.CHECK_CAPES === '1') {
    it.each(capes)(
      'verifies the live Java texture for %s',
      async (id, cape) => {
        const response = await fetch(cape.texture, {
          headers: { Origin: 'http://localhost' },
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        })
        expect(response.ok).toBe(true)
        expect(response.headers.get('access-control-allow-origin')).toBe('*')
        const bytes = new Uint8Array(await response.arrayBuffer())
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(checksums.get(id))
        const image = await decodePngRaster(bytes)
        expect([image.width, image.height]).toEqual([64, 32])
        expect(hasVisibleFace(image, 12, 1, 16), '披风背面').toBe(true)
        expect(hasVisibleFace(image, 36, 2, 20), '鞘翅翼面').toBe(true)
      },
      10000,
    )
  }
})
