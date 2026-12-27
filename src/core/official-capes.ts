// 按 Java 版首次发放日排列，基岩版独有披风使用该版日期。同日顺序和来源见 docs/capes.md。
export const OFFICIAL_CAPES = {
  'minecon-2011': {
    name: 'MINECON 2011',
    englishName: 'MineCon 2011',
    tileName: 'MC 2011',
    released: '2011-10-10',
  },
  'minecon-2012': {
    name: 'MINECON 2012',
    englishName: 'MineCon 2012',
    tileName: 'MC 2012',
    released: '2012-11-24',
  },
  'minecon-2013': {
    name: 'MINECON 2013',
    englishName: 'MineCon 2013',
    tileName: 'MC 2013',
    released: '2013-10-30',
  },
  'minecon-2015': {
    name: 'MINECON 2015',
    englishName: 'MineCon 2015',
    tileName: 'MC 2015',
    released: '2015-07-09',
  },
  'minecon-2016': {
    name: 'MINECON 2016',
    englishName: 'MineCon 2016',
    tileName: 'MC 2016',
    released: '2016-09-26',
  },
  migrator: {
    name: '迁徙者',
    englishName: 'Migrator',
    released: '2021-07-09',
  },
  vanilla: {
    name: '香草',
    englishName: 'Vanilla',
    released: '2022-08-31',
  },
  'progress-pride': {
    name: '进步骄傲',
    englishName: 'Progress Pride',
    bedrockOnly: true,
    released: '2023-08-01',
  },
  sakura: {
    name: '樱花',
    englishName: 'Cherry Blossom',
    released: '2023-10-26',
  },
  creeper: {
    name: '15周年',
    englishName: '15th Anniversary',
    released: '2024-05-17',
  },
  twitch: {
    name: '紫心',
    englishName: 'Purple Heart',
    tileName: 'Twitch',
    released: '2024-07-01',
  },
  tiktok: {
    name: '追随者',
    englishName: 'Follower’s',
    tileName: 'TikTok',
    released: '2024-07-01',
  },
  mcc: {
    name: 'MC Championship',
    englishName: 'MCC 15th Year',
    tileName: 'MCC',
    released: '2024-08-05',
  },
  'villager-rescue': {
    name: '村民救援',
    englishName: 'Minecraft Experience',
    released: '2024-10-23',
  },
  eyeblossom: {
    name: '眼眸花',
    englishName: 'Mojang Office',
    released: '2024-12-13',
  },
  home: {
    name: '家园',
    englishName: 'Home',
    released: '2025-03-18',
  },
  menace: {
    name: '入侵',
    englishName: 'Menace',
    released: '2025-03-18',
  },
  yearn: {
    name: '渴望',
    englishName: 'Yearn',
    released: '2025-04-02',
  },
  common: {
    name: '普通',
    englishName: 'Common',
    released: '2025-05-06',
  },
  founders: {
    name: '创始人',
    englishName: 'Founder’s',
    released: '2025-05-08',
  },
  pan: {
    name: '薄煎饼',
    englishName: 'Pan',
    released: '2025-05-08',
  },
  copper: {
    name: '铜',
    englishName: 'Copper',
    released: '2025-10-15',
  },
  'zombie-horse': {
    name: '僵尸马',
    englishName: 'Zombie Horse',
    released: '2025-12-18',
  },
  'moonlight-trail': {
    name: '月光小径',
    englishName: 'Moonlight Trail',
    released: '2026-05-27',
  },
  crafter: {
    name: '工匠',
    englishName: 'Crafter',
    released: '2026-05-30',
  },
  builder: {
    name: '建造者',
    englishName: 'Builder',
    released: '2026-05-30',
  },
  aurora: {
    name: '曙光',
    englishName: 'Aurora',
    released: '2026-09-29',
  },
  hero: {
    name: '英雄',
    englishName: 'Hero',
    released: '2026-09-29',
  },
  twisted: {
    name: '扭曲',
    englishName: 'Twisted',
    released: '2026-09-29',
  },
  'snow-golem': {
    name: '雪傀儡',
    englishName: 'Snow Golem',
    released: '2026-12-01',
  },
  'cold-shoulder': {
    name: '寒肩',
    englishName: 'Cold Shoulder',
    released: null,
  },
  'winter-wings': {
    name: '冬翼',
    englishName: 'Winter Wings',
    released: null,
  },
  pounce: {
    name: '扑跃',
    englishName: 'Pounce',
    released: null,
  },
  avalanche: {
    name: '雪崩',
    englishName: 'Avalanche',
    released: null,
  },
} as const

export type CapeId = keyof typeof OFFICIAL_CAPES

// 构建和试穿按同一目录定位。未确认发放日的披风排在最后。
export const OFFICIAL_CAPE_IDS = Object.keys(OFFICIAL_CAPES).filter((id): id is CapeId =>
  Object.hasOwn(OFFICIAL_CAPES, id),
)
export const CAPE_WIDTH = 64
export const CAPE_HEIGHT = 32
const columns = 2
export const ATLAS_WIDTH = columns * CAPE_WIDTH
export const ATLAS_HEIGHT = Math.ceil(OFFICIAL_CAPE_IDS.length / columns) * CAPE_HEIGHT

export function capePosition(id: CapeId) {
  const index = OFFICIAL_CAPE_IDS.indexOf(id)
  return { x: (index % columns) * CAPE_WIDTH, y: Math.floor(index / columns) * CAPE_HEIGHT }
}
