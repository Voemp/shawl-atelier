import type { AuthorId } from './authors'

import skinSquintUrl from '../assets/examples/Skin_Squint.png?url'
import { OFFICIAL_CAPES, type CapeId } from './official-capes'

export const BUILTIN_SKIN = {
  id: 'Skin_Squint',
  name: '示例皮肤',
  url: skinSquintUrl,
  slimUrl: null,
}

interface Style {
  readonly id: string
  readonly style: string
  readonly author: AuthorId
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
    { id: 'CherryBlossom', style: '花瓣款', author: 'tornpaint' },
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
} satisfies Record<CapeId, [Style, ...Style[]]>

const files = import.meta.glob<string>('../assets/shawls/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})

export interface ShawlPreset extends Style {
  readonly capeId: CapeId
  readonly name: string
  readonly url: string | null
  readonly slimUrl: string | null
}

function makeGroup(id: CapeId) {
  const cape = OFFICIAL_CAPES[id]
  const tileName = 'tileName' in cape ? cape.tileName : cape.name
  const styles: ShawlPreset[] = STYLES[id].map((entry) => {
    const path = `../assets/shawls/${entry.id}`
    const url = files[`${path}.png`] ?? null
    const slimUrl = files[`${path}.slim.png`] ?? null
    if (!url && !slimUrl) throw new Error(`缺少披肩素材 ${entry.id}.png`)
    return {
      id: entry.id,
      style: entry.style,
      author: entry.author,
      capeId: id,
      name: `${tileName}披肩`,
      url,
      slimUrl,
    }
  })
  return { ...cape, id, tileName, styles }
}

export const CAPE_GROUPS = Object.keys(OFFICIAL_CAPES)
  .filter((id): id is CapeId => Object.hasOwn(STYLES, id))
  .map(makeGroup)
  .toSorted((a, b) => a.released.localeCompare(b.released))

export const SHAWLS = CAPE_GROUPS.flatMap((group) => group.styles)
export const DEFAULT_SHAWL = SHAWLS.find((item) => item.id === 'SakuraCape') ?? SHAWLS[0]
