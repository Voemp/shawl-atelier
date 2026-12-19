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

// 首项取官方纹理 URL 中的 ID 前 16 位，后续按展示顺序列出款式，第一款为默认款。
const catalog = {
  migrator: ['2340c0e03dd24a11', 'MigratorCape', 'MigratorBlack', 'MigratorRed'],
  vanilla: ['f9a76537647989f9', 'VanillaCape'],
  sakura: ['afd553b39358a24e', 'SakuraCape', 'CherryBlossom'],
  creeper: ['cd9d82ab17fd9202', '15Year', 'Creeper15Cape', 'Creeper15Coat'],
  twitch: ['cb40a92e32b57fd7', 'PurpleHeart', 'TwitchShawl', 'TwitchCoat'],
  tiktok: ['569b7f2a1d00d26f', 'TikTokShawl', 'Followers', 'TikTokCoat'],
  mcc: ['56c35628fe1c4d59', 'MCCCrown', 'MCC'],
  eyeblossom: ['5c29410057e32abe', 'Eyeblossom'],
  copper: ['5e6f3193e74cd16c', 'Copper'],
  'zombie-horse': ['a3f6e4f14801f3ea', 'ZombieHorse'],
  builder: ['2c579968c64c1719', 'Builder'],
  aurora: ['7c418dfbd37412a5', 'Aurora', 'AuroraHood'],
  hero: ['bb384a1079b9a6f2', 'Hero'],
  twisted: ['24aafc451aa2cc34', 'Twisted'],
  'snow-golem': ['8ceca07cadf7ab8e', 'SnowGolem', 'SnowGolemScarf'],
} satisfies Record<CapeId, [texturePrefix: string, firstStyle: string, ...others: string[]]>

describe('披肩目录', () => {
  it('收录 15 个系列、27 款、49 张原图，其中 22 款有双版原图', () => {
    const files = new Set(readdirSync(folder).filter((file) => file.endsWith('.png')))
    const pairs = SHAWLS.filter(({ id }) => files.has(`${id}.png`) && files.has(`${id}.slim.png`))
    expect(CAPE_GROUPS).toHaveLength(15)
    expect(SHAWLS).toHaveLength(27)
    expect(files.size).toBe(49)
    expect(pairs).toHaveLength(22)
  })

  it.each(CAPE_GROUPS)('$id 的官方纹理和款式与系列对应', ({ id, texture, styles }) => {
    const [prefix, ...styleIds] = catalog[id]
    expect(texture.split('/').at(-1)?.slice(0, 16)).toBe(prefix)
    expect(styles.map((style) => style.id)).toEqual(styleIds)
  })
})

// 粗壮原图与历史样本相差 4 个像素，纤细原图与自动适配版相差 8 个像素。
// 独立基准按手臂列映射表处理示例皮肤，再按原图的二值透明度逐像素选色，取整张 RGBA 的摘要。
const tiktokRgbaHashes = {
  default: 'd6cb851e79d8e408ddd39cdbe3e8b043f91a4e62b1b1d96033e28355db852748',
  slim: '780c81443112a6826b50e80c2029831339d077a9d004a374868b968e09634dbe',
} satisfies Record<PlayerModel, string>

it.each(['default', 'slim'] satisfies PlayerModel[])(
  '现用 TikTokShawl 与 %s 版示例皮肤的合成像素符合基准',
  (model) => {
    const skin = decodePngRaster(readFileSync(join(folder, '../examples/Skin_Squint.png')))
    const file = model === 'slim' ? 'TikTokShawl.slim.png' : 'TikTokShawl.png'
    const shawl = decodePngRaster(readFileSync(join(folder, file)))
    const { image } = composeShawl(model === 'slim' ? adaptArms(skin, model) : skin, shawl)
    expect(createHash('sha256').update(image.data).digest('hex')).toBe(tiktokRgbaHashes[model])
  },
)
