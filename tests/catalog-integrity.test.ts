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
import { decodePngRaster } from '../src/lib/png'

const folder = join(import.meta.dirname, '../src/assets/shawls')

// 首项取纹理文件名的前缀，后续按展示顺序列出内置款式。没有款式的披风仍可试穿。
const catalog = {
  'minecon-2011': ['953cac8b779fe413'],
  'minecon-2012': ['a2e8d97ec79100e9'],
  'minecon-2013': ['153b1a0dfcbae953'],
  'minecon-2015': ['b0cc088407004473'],
  'minecon-2016': ['e7dfea16dc83c97d'],
  migrator: ['2340c0e03dd24a11', 'MigratorCape', 'MigratorBlack', 'MigratorRed'],
  vanilla: ['f9a76537647989f9', 'VanillaCape'],
  'progress-pride': ['Progress_Pride_Cape'],
  sakura: ['afd553b39358a24e', 'SakuraCape', 'CherryBlossom', 'SakuraTrim'],
  creeper: ['cd9d82ab17fd9202', '15Year', 'Creeper15Cape', 'Creeper15Coat'],
  twitch: ['cb40a92e32b57fd7', 'PurpleHeart', 'TwitchShawl', 'TwitchCoat'],
  tiktok: ['569b7f2a1d00d26f', 'TikTokShawl', 'Followers', 'TikTokCoat'],
  mcc: ['56c35628fe1c4d59', 'MCCCrown', 'MCC'],
  'villager-rescue': ['7658c5025c77cfac'],
  eyeblossom: ['5c29410057e32abe', 'Eyeblossom'],
  home: ['1de21419009db483'],
  menace: ['dbc21e222528e30d'],
  yearn: ['308b32a9e303155a'],
  common: ['5ec930cdd2629c87'],
  founders: ['99aba02ef05ec6aa'],
  pan: ['28de4a81688ad18b'],
  copper: ['5e6f3193e74cd16c', 'Copper'],
  'zombie-horse': ['a3f6e4f14801f3ea', 'ZombieHorse'],
  'moonlight-trail': ['fe8a02dfe9e390e4'],
  crafter: ['479eacefa3cdd7ac'],
  builder: ['2c579968c64c1719', 'Builder'],
  aurora: ['7c418dfbd37412a5', 'Aurora', 'AuroraHood'],
  hero: ['bb384a1079b9a6f2', 'Hero'],
  twisted: ['24aafc451aa2cc34', 'Twisted'],
  'snow-golem': ['8ceca07cadf7ab8e', 'SnowGolem', 'SnowGolemScarf'],
} satisfies Record<CapeId, [texturePrefix: string, ...styles: string[]]>

describe('披肩目录', () => {
  it('收录 30 件披风，其中 15 件配有 28 款披肩、51 张原图，23 款有双版原图', () => {
    const files = new Set(readdirSync(folder).filter((file) => file.endsWith('.png')))
    const pairs = SHAWLS.filter(({ id }) => files.has(`${id}.png`) && files.has(`${id}.slim.png`))
    expect(CAPE_GROUPS).toHaveLength(30)
    expect(CAPE_GROUPS.filter((group) => group.styles.length)).toHaveLength(15)
    expect(SHAWLS).toHaveLength(28)
    expect(files.size).toBe(51)
    expect(pairs).toHaveLength(23)
  })

  it.each(CAPE_GROUPS)('$id 的官方纹理和款式与系列对应', ({ id, texture, styles }) => {
    const [prefix, ...styleIds] = catalog[id]
    expect(new URL(texture).pathname.split('/').at(-1)?.startsWith(prefix)).toBe(true)
    expect(styles.map((style) => style.id)).toEqual(styleIds)
  })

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
