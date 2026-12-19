// 按 Java 版首次公开发放日排列，同日保留展示顺序。日期来源见 docs/capes.md。
export const OFFICIAL_CAPES = {
  migrator: {
    name: '迁徙者',
    released: '2021-07-09',
    texture:
      'https://textures.minecraft.net/texture/2340c0e03dd24a11b15a8b33c2a7e9e32abb2051b2481d0ba7defd635ca7a933',
  },
  vanilla: {
    name: '香草',
    released: '2022-08-31',
    texture:
      'https://textures.minecraft.net/texture/f9a76537647989f9a0b6d001e320dac591c359e9e61a31f4ce11c88f207f0ad4',
  },
  sakura: {
    name: '樱花',
    released: '2023-10-26',
    texture:
      'https://textures.minecraft.net/texture/afd553b39358a24edfe3b8a9a939fa5fa4faa4d9a9c3d6af8eafb377fa05c2bb',
  },
  creeper: {
    name: '15周年',
    released: '2024-05-17',
    texture:
      'https://textures.minecraft.net/texture/cd9d82ab17fd92022dbd4a86cde4c382a7540e117fae7b9a2853658505a80625',
  },
  twitch: {
    name: '紫心',
    tileName: 'Twitch',
    released: '2024-07-01',
    texture:
      'https://textures.minecraft.net/texture/cb40a92e32b57fd732a00fc325e7afb00a7ca74936ad50d8e860152e482cfbde',
  },
  tiktok: {
    name: '追随者',
    tileName: 'TikTok',
    released: '2024-07-01',
    texture:
      'https://textures.minecraft.net/texture/569b7f2a1d00d26f30efe3f9ab9ac817b1e6d35f4f3cfb0324ef2d328223d350',
  },
  mcc: {
    name: 'MC Championship',
    tileName: 'MCC',
    released: '2024-08-05',
    texture:
      'https://textures.minecraft.net/texture/56c35628fe1c4d59dd52561a3d03bfa4e1a76d397c8b9c476c2f77cb6aebb1df',
  },
  eyeblossom: {
    name: '眼眸花',
    released: '2024-12-13',
    texture:
      'https://textures.minecraft.net/texture/5c29410057e32abec02d870ecb52ec25fb45ea81e785a7854ae8429d7236ca26',
  },
  copper: {
    name: '铜',
    released: '2025-10-15',
    texture:
      'https://textures.minecraft.net/texture/5e6f3193e74cd16cdd6637d9bae5484e3a37ff2a14c2d157c659a07810b1bdca',
  },
  'zombie-horse': {
    name: '僵尸马',
    released: '2025-12-18',
    texture:
      'https://textures.minecraft.net/texture/a3f6e4f14801f3ea55e3d95b9b4ef3b5e8802d947f669de93d6ec4b9354a436b',
  },
  builder: {
    name: '建造者',
    released: '2026-05-30',
    texture:
      'https://textures.minecraft.net/texture/2c579968c64c1719740fd8c2a451461879b238002574fce48f7d1a7c36a1c7d4',
  },
  aurora: {
    name: '曙光',
    released: '2026-09-29',
    texture:
      'https://textures.minecraft.net/texture/7c418dfbd37412a55e9f1425c9807a591ad10cf71b1edb576a587be9114c277f',
  },
  hero: {
    name: '英雄',
    released: '2026-09-29',
    texture:
      'https://textures.minecraft.net/texture/bb384a1079b9a6f2811520c7991b6e8150d02e5a96457e44509e30822f72f38e',
  },
  twisted: {
    name: '扭曲',
    released: '2026-09-29',
    texture:
      'https://textures.minecraft.net/texture/24aafc451aa2cc34ddc7265211678585c0ef4da4d32edb75ecec1bd8b5408381',
  },
  'snow-golem': {
    name: '雪傀儡',
    released: '2026-12-01',
    texture:
      'https://textures.minecraft.net/texture/8ceca07cadf7ab8ece2cb9506f440ea3c69c28f6e0aec1c01b7c0e995ab40295',
  },
} as const

export type CapeId = keyof typeof OFFICIAL_CAPES
