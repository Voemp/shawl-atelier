import creeperCapeUrl from '../assets/examples/Creeper15Cape.png?url'
import mccCapeUrl from '../assets/examples/MCChampionship.png?url'
import migratorCapeUrl from '../assets/examples/MigratorCape.png?url'
import sakuraCapeUrl from '../assets/examples/SakuraCape.png?url'
import skinSquintUrl from '../assets/examples/Skin_Squint.png?url'
import tiktokCapeUrl from '../assets/examples/TikTokCape.png?url'
import twitchCapeUrl from '../assets/examples/TwitchCape.png?url'
import vanillaCapeUrl from '../assets/examples/VanillaCape.png?url'

export interface BuiltinSkinPreset {
  readonly id: string
  readonly name: string
  readonly fileName: string
  readonly url: string
}

export interface BuiltinCapePreset {
  readonly id: string
  readonly name: string
  readonly tileName: string
  readonly fileName: string
  readonly url: string
}

export const BUILTIN_SKIN: BuiltinSkinPreset = {
  id: 'squint',
  name: '示例皮肤',
  fileName: 'Skin_Squint.png',
  url: skinSquintUrl,
}

export const BUILTIN_CAPES: readonly BuiltinCapePreset[] = [
  {
    id: 'sakura',
    name: '樱花披肩',
    tileName: '樱花',
    fileName: 'SakuraCape.png',
    url: sakuraCapeUrl,
  },
  {
    id: 'vanilla',
    name: '香草披肩',
    tileName: '香草',
    fileName: 'VanillaCape.png',
    url: vanillaCapeUrl,
  },
  {
    id: 'migrator',
    name: '迁徙者披肩',
    tileName: '迁徙者',
    fileName: 'MigratorCape.png',
    url: migratorCapeUrl,
  },
  { id: 'mcc', name: 'MCC 披肩', tileName: 'MCC', fileName: 'MCChampionship.png', url: mccCapeUrl },
  {
    id: 'creeper',
    name: '苦力怕 15 周年披肩',
    tileName: '苦力怕',
    fileName: '15YearCreeperCape.png',
    url: creeperCapeUrl,
  },
  {
    id: 'tiktok',
    name: 'TikTok 披肩',
    tileName: 'TikTok',
    fileName: 'TikTokCape.png',
    url: tiktokCapeUrl,
  },
  {
    id: 'twitch',
    name: 'Twitch 披肩',
    tileName: 'Twitch',
    fileName: 'TwitchCape.png',
    url: twitchCapeUrl,
  },
]

export const DEFAULT_CAPE_ID = 'sakura'
