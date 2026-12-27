/// <reference types="vite/client" />

import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import type { PlayerModel } from '../src/core/contracts'
import type { CapeId } from '../src/core/official-capes'

import { adaptArms } from '../src/core/arms'
import { composeShawl } from '../src/core/compose'
import { CAPE_GROUPS, SHAWLS } from '../src/core/presets'
import { readPixel } from '../src/core/raster'
import { decodePngRaster } from '../src/lib/png'

const folder = join(import.meta.dirname, '../src/assets/shawls')

// 按展示顺序列出内置款式。没有款式的披风仍可试穿。
const catalog = {
  'minecon-2011': [],
  'minecon-2012': [],
  'minecon-2013': [],
  'minecon-2015': [],
  'minecon-2016': [],
  migrator: ['MigratorCape', 'MigratorBlack', 'MigratorRed'],
  vanilla: ['VanillaCape'],
  'progress-pride': [],
  sakura: ['SakuraCape', 'CherryBlossom', 'SakuraTrim'],
  creeper: ['15Year', 'Creeper15Cape', 'Creeper15Coat'],
  twitch: ['PurpleHeart', 'TwitchShawl', 'TwitchCoat'],
  tiktok: ['TikTokShawl', 'Followers', 'TikTokCoat'],
  mcc: ['MCCCrown', 'MCC'],
  'villager-rescue': [],
  eyeblossom: ['Eyeblossom'],
  home: [],
  menace: [],
  yearn: [],
  common: [],
  founders: [],
  pan: [],
  copper: ['Copper'],
  'zombie-horse': ['ZombieHorse'],
  'moonlight-trail': [],
  crafter: [],
  builder: ['Builder'],
  aurora: ['Aurora', 'AuroraHood'],
  hero: ['Hero'],
  twisted: ['Twisted'],
  'snow-golem': ['SnowGolem', 'SnowGolemScarf'],
  'cold-shoulder': ['ColdShoulderCedar', 'ColdShoulderFrostSleep'],
  'winter-wings': ['WinterWingsIceFeather', 'WinterWingsGlowwing'],
  pounce: ['PounceCrimsonVelvet', 'PounceWhiteTail'],
  avalanche: ['AvalancheFrostCrown', 'AvalancheGoldTassel'],
} satisfies Record<CapeId, string[]>

describe('披肩目录', () => {
  it('收录 34 件披风，其中 19 件配有 36 款披肩、67 张原图，31 款有双版原图', () => {
    const files = new Set(readdirSync(folder).filter((file) => file.endsWith('.png')))
    const pairs = SHAWLS.filter(({ id }) => files.has(`${id}.png`) && files.has(`${id}.slim.png`))
    expect(CAPE_GROUPS).toHaveLength(34)
    expect(CAPE_GROUPS.filter((group) => group.styles.length)).toHaveLength(19)
    expect(SHAWLS).toHaveLength(36)
    expect(files.size).toBe(67)
    expect(pairs).toHaveLength(31)
  })

  it.each(CAPE_GROUPS)('$id 的款式与系列对应', ({ id, styles }) => {
    expect(styles.map((style) => style.id)).toEqual(catalog[id])
  })

  const winterStyles = [
    ...catalog['cold-shoulder'],
    ...catalog['winter-wings'],
    ...catalog.pounce,
    ...catalog.avalanche,
  ]
  it.each(winterStyles.flatMap((id) => [id + '.png', id + '.slim.png']))(
    '%s 两肩露出内层花纹，袖边保留在外层',
    async (file) => {
      const image = await decodePngRaster(readFileSync(join(folder, file)))
      const width = file.endsWith('.slim.png') ? 3 : 4
      // 右臂外层在基础层下方，左臂外层在基础层右侧。
      for (const [innerX, innerY, outerX, outerY] of [
        [44, 16, 44, 32],
        [36, 48, 52, 48],
      ]) {
        const colors = new Set<string>()
        for (let y = 0; y < 6; y++) {
          for (let x = 0; x < width; x++) {
            const inner = readPixel(image, innerX + x, innerY + y)
            expect(inner[3]).toBe(255)
            expect(readPixel(image, outerX + x, outerY + y)[3]).toBe(0)
            colors.add(inner.join(','))
          }
        }
        expect(colors.size).toBeGreaterThan(1)
        for (let x = 0; x < width; x++) {
          expect(readPixel(image, outerX + x, outerY + 7)[3]).toBe(255)
        }
      }
    },
  )

  it.each(['.png', '.slim.png'])(
    '雪崩 %s 仅霜冠在头部外层环绕王冠，金穗保留原头部',
    async (suffix) => {
      const crown = await decodePngRaster(
        readFileSync(join(folder, 'AvalancheFrostCrown' + suffix)),
      )
      const tassel = await decodePngRaster(
        readFileSync(join(folder, 'AvalancheGoldTassel' + suffix)),
      )
      // 头部占前 16 行，左半为基础层，右半为外层。王冠只占顶面边缘和四周最上方三行。
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 64; x++) {
          expect(readPixel(tassel, x, y)[3]).toBe(0)
          const band = x >= 32 && y >= 8 && y <= 10
          const rim = x >= 40 && x < 48 && y < 8 && (x === 40 || x === 47 || y === 0 || y === 7)
          const alpha = readPixel(crown, x, y)[3]
          if (!band && !rim) expect(alpha).toBe(0)
          if (band && y === 9) expect(alpha).toBe(255)
        }
      }
    },
  )

  // 白边款从任一版自动适配到另一版，都会与作者原图相差 8 个像素。
  it.each([
    ['SakuraTrim.png', 'aa46303b217af1335225296ccbd47f87af795e82b9c342977ae8901a23c0b734'],
    ['SakuraTrim.slim.png', '7ca0f8fcb2867effce70d08a4b6bd007d325330aae6eb36e3983f89e085c4c32'],
  ])('樱花白边款 %s 保留作者提供的 PNG 原件', (file, hash) => {
    const png = readFileSync(join(folder, file))
    expect(createHash('sha256').update(png).digest('hex')).toBe(hash)
  })
})

// 粗壮原图与历史样本相差 4 个像素，纤细原图与自动适配版相差 8 个像素。
// 独立基准按手臂列映射表处理示例皮肤，再按原图的二值透明度逐像素选色，取整张 RGBA 的摘要。
const tiktokRgbaHashes = {
  default: '6857781c589b968a9f75658e6e4c1a4c9fa3ca44702be881118a94b4dbca1495',
  slim: 'cb9466f5049b5878a3198ab0eab48bb673ffcb96c4b7ae0b370327d488772680',
} satisfies Record<PlayerModel, string>

it.each(['default', 'slim'] satisfies PlayerModel[])(
  '现用 TikTokShawl 与 %s 版示例皮肤的合成像素符合基准',
  async (model) => {
    const skin = await decodePngRaster(readFileSync(join(folder, '../examples/Skin_Squint.png')))
    const file = model === 'slim' ? 'TikTokShawl.slim.png' : 'TikTokShawl.png'
    const shawl = await decodePngRaster(readFileSync(join(folder, file)))
    const { image } = composeShawl(model === 'slim' ? adaptArms(skin, model) : skin, shawl)
    expect(createHash('sha256').update(image.data).digest('hex')).toBe(tiktokRgbaHashes[model])
  },
)
