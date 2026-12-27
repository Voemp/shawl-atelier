import type { ArmLayout } from './arms'
import type { AuthorId } from './authors'
import type { ModelSources } from './contracts'

import skinSquintUrl from '../assets/examples/Skin_Squint.png?url'
import { OFFICIAL_CAPES, OFFICIAL_CAPE_IDS, type CapeId } from './official-capes'

export const BUILTIN_SKIN = {
  kind: 'skin',
  id: 'Skin_Squint',
  name: '示例皮肤',
  url: skinSquintUrl,
  slimUrl: null,
} as const

interface Style {
  readonly id: string
  readonly style: string
  readonly author: AuthorId
  readonly armLayout?: ArmLayout
}

// id 对应同名 PNG，作者提供的细臂版用 .slim.png。每组第一款为默认款。
const STYLES = {
  migrator: [
    { id: 'MigratorCape', style: '长款', author: '170651403' },
    { id: 'MigratorBlack', style: '黑金短款', author: '170651403' },
    { id: 'MigratorRed', style: '红金短款', author: '170651403' },
  ],
  vanilla: [{ id: 'VanillaCape', style: '经典款', author: '170651403' }],
  sakura: [
    { id: 'SakuraCape', style: '系带款', author: '1752638200' },
    { id: 'CherryBlossom', style: '花瓣款', author: 'tornpaint', armLayout: 'petals' },
    { id: 'SakuraTrim', style: '白边款', author: '373100342' },
  ],
  twitch: [
    { id: 'PurpleHeart', style: '紫心披肩', author: '373100342' },
    { id: 'TwitchShawl', style: '短披肩', author: '170651403' },
    { id: 'TwitchCoat', style: '外套', author: '170651403' },
  ],
  creeper: [
    { id: '15Year', style: '短款', author: '373100342' },
    { id: 'Creeper15Cape', style: '长款', author: '170651403' },
    { id: 'Creeper15Coat', style: '外套', author: '170651403' },
  ],
  tiktok: [
    { id: 'TikTokShawl', style: '长披肩', author: '170651403' },
    { id: 'Followers', style: '短披肩', author: '373100342' },
    { id: 'TikTokCoat', style: '外套', author: '170651403' },
  ],
  mcc: [
    { id: 'MCCCrown', style: '带王冠', author: '373100342' },
    { id: 'MCC', style: '无王冠', author: '373100342' },
  ],
  eyeblossom: [{ id: 'Eyeblossom', style: '经典款', author: '373100342' }],
  hero: [{ id: 'Hero', style: '经典款', author: '373100342' }],
  twisted: [{ id: 'Twisted', style: '经典款', author: '373100342' }],
  copper: [{ id: 'Copper', style: '经典款', author: '373100342' }],
  'zombie-horse': [{ id: 'ZombieHorse', style: '经典款', author: '373100342' }],
  aurora: [
    { id: 'Aurora', style: '无帽', author: '373100342' },
    { id: 'AuroraHood', style: '连帽', author: '373100342' },
  ],
  builder: [{ id: 'Builder', style: '经典款', author: '373100342' }],
  'snow-golem': [
    { id: 'SnowGolem', style: '无围巾', author: '373100342' },
    { id: 'SnowGolemScarf', style: '带围巾', author: '373100342' },
  ],
  'cold-shoulder': [
    { id: 'ColdShoulderCedar', style: '雪松', author: '274872752' },
    { id: 'ColdShoulderFrostSleep', style: '霜眠', author: '274872752' },
  ],
  'winter-wings': [
    { id: 'WinterWingsIceFeather', style: '冰羽', author: '274872752' },
    { id: 'WinterWingsGlowwing', style: '萤翼', author: '274872752' },
  ],
  pounce: [
    { id: 'PounceCrimsonVelvet', style: '绯绒', author: '274872752' },
    { id: 'PounceWhiteTail', style: '白尾', author: '274872752' },
  ],
  avalanche: [
    { id: 'AvalancheFrostCrown', style: '霜冠', author: '274872752' },
    { id: 'AvalancheGoldTassel', style: '金穗', author: '274872752' },
  ],
} as const satisfies Partial<Record<CapeId, readonly [Style, ...Style[]]>>

const files: Partial<Record<string, string>> = import.meta.glob<string>('../assets/shawls/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})

type CatalogStyle = Style & (typeof STYLES)[keyof typeof STYLES][number]

export type ShawlPreset = CatalogStyle &
  ModelSources & {
    readonly kind: 'cape'
    readonly capeId: CapeId
    readonly name: string
  }

export type BuiltinPreset = ShawlPreset | typeof BUILTIN_SKIN

function sources(id: CatalogStyle['id']): ModelSources {
  const path = `../assets/shawls/${id}`
  const url = files[`${path}.png`] ?? null
  const slimUrl = files[`${path}.slim.png`] ?? null
  if (url) return { url, slimUrl }
  if (slimUrl) return { url: null, slimUrl }
  throw new Error(`缺少披肩素材 ${id}.png 或 ${id}.slim.png`)
}

function makeGroup(id: CapeId) {
  const cape = OFFICIAL_CAPES[id]
  const tileName = 'tileName' in cape ? cape.tileName : cape.name
  const preset = (entry: CatalogStyle): ShawlPreset => ({
    ...entry,
    ...sources(entry.id),
    kind: 'cape',
    capeId: id,
    name: `${tileName}披肩`,
  })
  const catalog: Partial<Record<CapeId, readonly CatalogStyle[]>> = STYLES
  const styles = catalog[id]?.map(preset) ?? []
  const edition = 'bedrockOnly' in cape ? '基岩版' : 'Java 版'
  return { ...cape, id, tileName, edition, styles }
}

export type CapeGroup = ReturnType<typeof makeGroup>

export const CAPE_GROUPS = OFFICIAL_CAPE_IDS.map(makeGroup)

export function capeGroup(id: CapeId): CapeGroup {
  const group = CAPE_GROUPS.find((cape) => cape.id === id)
  if (!group) throw new Error(`未知披风 ${id}`)
  return group
}

const defaultShawl = capeGroup('sakura').styles.at(0)
if (!defaultShawl) throw new Error('缺少默认樱花披肩')
export const DEFAULT_SHAWL = defaultShawl
export const SHAWLS = CAPE_GROUPS.flatMap((group) => group.styles)
