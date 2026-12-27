import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  ATLAS_WIDTH,
  ATLAS_HEIGHT,
  OFFICIAL_CAPES,
  OFFICIAL_CAPE_IDS,
  capePosition,
  type CapeId,
} from '../src/core/official-capes'
import { readPixel, type RasterImage } from '../src/core/raster'
import { decodePngRaster } from '../src/lib/png'

// 保留原图的 SHA-256，裁切结果另按像素比对。
const originals = {
  'minecon-2011': '953cac8b779fe41383e675ee2b86071a71658f2180f56fbce8aa315ea70e2ed6',
  'minecon-2012': 'a2e8d97ec79100e90a75d369d1b3ba81273c4f82bc1b737e934eed4a854be1b6',
  'minecon-2013': '153b1a0dfcbae953cdeb6f2c2bf6bf79943239b1372780da44bcbb29273131da',
  'minecon-2015': 'b0cc08840700447322d953a02b965f1d65a13a603bf64b17c803c21446fe1635',
  'minecon-2016': 'e7dfea16dc83c97df01a12fabbd1216359c0cd0ea42f9999b6e97c584963e980',
  migrator: '2340c0e03dd24a11b15a8b33c2a7e9e32abb2051b2481d0ba7defd635ca7a933',
  vanilla: 'f9a76537647989f9a0b6d001e320dac591c359e9e61a31f4ce11c88f207f0ad4',
  'progress-pride': 'f186d1a8b2311b130afe04c1599fb04d1895c0e62106e3dc03fceefe2707e43f',
  sakura: 'be05a2d92dd043034c9ae6d7c8415e8bc990080ba4dc4c70e9ea92cf9a89705c',
  creeper: '0b4f4ee1bf094876a8454838b7cd07184dce86428b3cab4122b3bb7d67e530b6',
  twitch: '6836989ef37c72e84552410f178740a3d630ed4ecdce14029e6e9e155980d06c',
  tiktok: '77065df71efe39771d3af4832ed62803c551772cc2f78e744d52822ae949f6c6',
  mcc: '56c35628fe1c4d59dd52561a3d03bfa4e1a76d397c8b9c476c2f77cb6aebb1df',
  'villager-rescue': '7658c5025c77cfac7574aab3af94a46a8886e3b7722a895255fbf22ab8652434',
  eyeblossom: '5c29410057e32abec02d870ecb52ec25fb45ea81e785a7854ae8429d7236ca26',
  home: '25fec8a55e1ff6b57f13612b56c532bb70bcdebc689e5b683538fad918e664dc',
  menace: 'ff0a0e197fda64b781c8fb80380057af1f8c917d74219762611fd5cf5fc59298',
  yearn: '2be4829b0f2949f58feec51e57d51610f1bae595f19d179d35c31ed9b00409a2',
  common: '5ec930cdd2629c8771655c60eebeb867b4b6559b0e6d3bc71c40c96347fa03f0',
  founders: '99aba02ef05ec6aa4d42db8ee43796d6cd50e4b2954ab29f0caeb85f96bf52a1',
  pan: '28de4a81688ad18b49e735a273e086c18f1e3966956123ccb574034c06f5d336',
  copper: '5e6f3193e74cd16cdd6637d9bae5484e3a37ff2a14c2d157c659a07810b1bdca',
  'zombie-horse': '6259c7c50e185461155432bfd712d149064acbdeeafa8e7f5e1a521d52987796',
  'moonlight-trail': 'fe8a02dfe9e390e44ff33d69feef9d3943f76d3901015bbd50f0b67722d288bd',
  crafter: 'd085c31aa7123d267b5f8984efd35292bbfe9056bd8f024524d67637c39634f0',
  builder: '762a585b73ae556214e4f7e1fb0c4e9b0ddf6ecf98dcfbd078816235e1756714',
  aurora: 'a91edf44989b415a12dc0599e7fbb2e07295ad82d351ec601249bb63668709a3',
  hero: '36c98d675068807a423e25444336ef118aae9d4983b57ff9de236b1737ef8d1e',
  twisted: 'e47990cfcf9009d4ad1356375134a4a42bc16188c1f392511856d62628f9c891',
  'snow-golem': '8ceca07cadf7ab8ece2cb9506f440ea3c69c28f6e0aec1c01b7c0e995ab40295',
  'cold-shoulder': '333d34d7829ef8fe14c2c017b85a43d4ece18cedf596e0d5ebd0c61c5a8c873d',
  'winter-wings': '4df5ad2aa5c424cf22aa6ff178641b4f1b0e5841251004281e66b04fc940eab0',
  pounce: '474c8cc8bf4eef94710d47c9dba1d21088150b63192efc6d6c400f46dab4f3a0',
  avalanche: '21c29e92c044fd199784ae86bce4b1e8ef8ddafb8d47d8d6bd59e30dde0ba031',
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

describe('本地披风目录与精灵图', () => {
  const folder = join(import.meta.dirname, '../src/assets/capes')
  const atlas = decodePngRaster(readFileSync(join(folder, 'official-capes.png')))

  it('与文档顺序和发放日相符，待发放的系列排在最后', () => {
    const source = readFileSync(new URL('../docs/capes.md', import.meta.url), 'utf8')
    const documented = source
      .split(/\r?\n/)
      .filter((row) => /^\|\s*`/.test(row))
      .map((row) => {
        const [, id, name, link, date] = row.split('|')
        return [
          id.trim().replaceAll('`', ''),
          name.trim(),
          link.trim().split(']')[0].slice(1),
          date.trim(),
        ]
      })
    const capes = Object.entries(OFFICIAL_CAPES)
    expect(
      capes.map(([id, cape]) => [id, cape.name, cape.englishName, cape.released ?? '待发放']),
    ).toEqual(documented)
    const dates = capes.map(([, cape]) => cape.released ?? '待发放')
    expect(dates).toEqual(dates.toSorted())
    expect(capes.filter(([, cape]) => !cape.released).map(([id]) => id)).toEqual([
      'cold-shoulder',
      'winter-wings',
      'pounce',
      'avalanche',
    ])
    expect(OFFICIAL_CAPES['progress-pride'].bedrockOnly).toBe(true)
  })

  it('原图按英文名一一归档，精灵图尺寸正确且小于单图总和', async () => {
    const files = readdirSync(join(folder, 'source')).filter((name) => name.endsWith('.png'))
    expect(files.toSorted()).toEqual(
      OFFICIAL_CAPE_IDS.map((id) => OFFICIAL_CAPES[id].englishName + '.png').toSorted(),
    )
    const bytes = files.reduce(
      (sum, file) => sum + readFileSync(join(folder, 'source', file)).length,
      0,
    )
    expect(readFileSync(join(folder, 'official-capes.png')).length).toBeLessThan(bytes)
    const image = await atlas
    expect([image.width, image.height]).toEqual([ATLAS_WIDTH, ATLAS_HEIGHT])
    expect(new Set(OFFICIAL_CAPE_IDS.map((id) => JSON.stringify(capePosition(id)))).size).toBe(
      files.length,
    )
  })

  it.each(OFFICIAL_CAPE_IDS)('%s 保留完整的披风、背面及鞘翅像素', async (id) => {
    const { englishName, released } = OFFICIAL_CAPES[id]
    if (released) expect(new Date(released).toISOString().slice(0, 10)).toBe(released)
    const png = readFileSync(join(folder, 'source', englishName + '.png'))
    expect(createHash('sha256').update(png).digest('hex')).toBe(originals[id])
    const image = await decodePngRaster(png)
    expect([image.width, image.height]).toEqual([64, 32])
    expect(hasVisibleFace(image, 1, 1, 16), '披风缩略图').toBe(true)
    expect(hasVisibleFace(image, 12, 1, 16), '披风背面').toBe(true)
    expect(hasVisibleFace(image, 36, 2, 20), '鞘翅翼面').toBe(true)
    const { x, y } = capePosition(id)
    const sprite = await atlas
    const rowBytes = image.width * 4
    for (let row = 0; row < image.height; row++) {
      const start = ((y + row) * sprite.width + x) * 4
      expect(sprite.data.subarray(start, start + rowBytes)).toEqual(
        image.data.subarray(row * rowBytes, (row + 1) * rowBytes),
      )
    }
  })
})
