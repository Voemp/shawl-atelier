import type { CapeId } from './official-capes'

export type StageTheme = CapeId

interface StagePalette {
  stops: [string, string, string]
  ink: string
  accent: string
  motif: string
}

// 纹样使用 16 × 16 的像素格，樱花沿用原有花瓣。
const palettes = {
  'minecon-2016': {
    stops: ['#f8f8f7', '#ededef', '#dcdddf'],
    ink: '#5c5e66',
    accent: '#8554a7',
    motif: 'M1 6h6v3H1z M9 6h6v3H9z',
  },
  sakura: {
    stops: ['#fdf7f9', '#f8e9ee', '#efd9df'],
    ink: '#563045',
    accent: '#563045',
    motif: 'bloom',
  },
  migrator: {
    stops: ['#fff8f5', '#f7e6e3', '#e8c9c7'],
    ink: '#8d3836',
    accent: '#c55752',
    motif:
      'M7 0h2v2h2v2h2v2h2v4h-2v2h-2v2H9v2H7v-2H5v-2H3v-2H1V6h2V4h2V2h2z M7 4v2H5v4h2v2h2v-2h2V6H9V4z',
  },
  vanilla: {
    stops: ['#f7faf1', '#e6f1dd', '#d2e4c8'],
    ink: '#38593e',
    accent: '#639b4c',
    motif:
      'M7 0h2v1h2v1h2v1h2v1h1v8h-2v1h-2v1h-2v1H9v1H7v-1H6v-1H4v-1H2v-1H0V4h1V3h2V2h2V1h2z M3 4H2v1h1z M13 4v1h1V4z M4 5v1h2v1h4V6h2V5h-2v1H6V5H5z M3 7v1h1v1h2v1H7v3H5v-1H3v-1H2V7z M13 7v1h-1v1h-2v1H9v3h2v-1h2v-1h1V7z',
  },
  creeper: {
    stops: ['#f5faed', '#e2efd2', '#c5dda9'],
    ink: '#31582b',
    accent: '#54933c',
    motif: 'M2 2h4v4H2z M10 6V2h4v4z M6 6h4v2h2v6h-2v-2H6v2H4V8h2z',
  },
  tiktok: {
    stops: ['#f1f8fa', '#deebef', '#c1d3dd'],
    ink: '#164356',
    accent: '#21949a',
    motif: 'M7 1h3v2h1v1h2v1h1v2h-3V6h-1v7H9v1H8v1H4v-1H3v-1H2v-3h1V9h1V8h2v2H5v2h2z',
  },
  twitch: {
    stops: ['#fbf8ff', '#eee6ff', '#dfd1f9'],
    ink: '#593587',
    accent: '#9354d0',
    motif: 'M1 4h2V2h4v2h2V2h4v2h2v5h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1z',
  },
  mcc: {
    stops: ['#fffaf1', '#fceecf', '#f5dab0'],
    ink: '#824c31',
    accent: '#b26a1f',
    motif: 'M1 4h3v2h2V4h4v2h2V4h3v6H1z M1 11h14v2H1z',
  },
  eyeblossom: {
    stops: ['#f5f3f7', '#e6e3eb', '#cdc9d8'],
    ink: '#494358',
    accent: '#ca742e',
    motif:
      'M5 1h6v1h1v1H4V2h1z M1 3h2v1h1v2h2v1h4V6h2V4h1V3h2v3h-1v1h-2v1h-2v1H9v3h1v-1h1v-1h3v2h-2v1h-2v1H9v1H7v-1H6v-1H4v-1H2v-2h3v1h1v1h1V9H6V8H4V7H2V6H1z M7 4h2v2H7z',
  },
  copper: {
    stops: ['#fdf6f2', '#f5e5dc', '#e4c6b5'],
    ink: '#7d4029',
    accent: '#ae582d',
    motif:
      'M9 2h4v1h1v1h1v1h-2v1h-2v1H9v1H7v1H4V8H2v1h2v1h1v3h1v-3h1V9h2V8h2V7h2V6h2V5h1v4h-1v1h-2v1h-2v1H9v1H7v1H3v-1H2v-1H0V7h1V6h2V5h2V4h2V3h2z',
  },
  'zombie-horse': {
    stops: ['#f8f9f0', '#eaeedb', '#d0d8ba'],
    ink: '#46562a',
    accent: '#728b35',
    motif: 'M1 2h4v3H4v5h2v2h4v-2h2V5h-1V2h4v9h-2v2h-2v2H5v-2H3v-2H1z',
  },
  builder: {
    stops: ['#fcf7f2', '#f4e8da', '#e5ceb7'],
    ink: '#784f37',
    accent: '#925633',
    motif:
      'M4 2h6v1h2V2h2v2h-1v2h1v6h-1v1h-1v-1h-1V8H9v1H8v1H7v1H6v1H5v1H4v1H3v1H1v-2h1v-1h1v-1h1v-1h1V9h1V8h1V7h1V5H4V4H3V3h1z',
  },
  aurora: {
    stops: ['#f6fbff', '#e2f4f7', '#cde2ef'],
    ink: '#456b8e',
    accent: '#6891bd',
    motif: 'M7 0h2v4h2v2h2v1h3v2h-3v1h-2v2H9v4H7v-4H5v-2H3V9H0V7h3V6h2V4h2z',
  },
  hero: {
    stops: ['#fff6f4', '#fce2df', '#edc7bf'],
    ink: '#912b30',
    accent: '#c33c42',
    motif:
      'M15 3v1h-1v1h-1v1h-1v1h-1v1h-1v1H9v1H7v1h1v1h2v2H7v-1H6v-1H5v1H4v1H3v2H0v-3h2v-1h1v-1h1v-1H3V9H2V6h2v2h1v1h1V7h1V6h1V5h1V4h1V3h1V2h1V1h1V0h3v3z',
  },
  twisted: {
    stops: ['#f0f7f8', '#d7e9eb', '#afcdd4'],
    ink: '#134459',
    accent: '#126579',
    motif: 'M2 1h12v2H4v8h6V7H8v2H6V5h6v8H2z M13 6h2v9H6v-1h7z',
  },
  'snow-golem': {
    stops: ['#fbfdfe', '#eaf3fa', '#d5e6f3'],
    ink: '#335c84',
    accent: '#548cbd',
    motif:
      'M7 0h2v3h2v2H9v2h2V5h2v2h3v2h-3v2h-2V9H9v2h2v2H9v3H7v-3H5v-2h2V9H5v2H3V9H0V7h3V5h2v2h2V5H5V3h2z',
  },
  'cold-shoulder': {
    stops: ['#eaf8f3', '#c8eee3', '#a6dfd0'],
    ink: '#075a4d',
    // 冻尸：额前的冰棱、横眼和低垂的嘴。
    accent: '#197568',
    motif: 'M0 0h16v16H0z M1 2h14v1H7v1H5v2H3V4H1z M2 8h4v2H2z M10 8h4v2h-4z M6 12h4v2H6z',
  },
  'winter-wings': {
    stops: ['#f1f7ff', '#dceaff', '#bed5fb'],
    ink: '#234a88',
    // 悦灵：方头、亮眼、展开的双翼和悬空的小尾巴。
    accent: '#187ba9',
    motif:
      'M3 0h10v8h-2v1h2V7h1V5h1V4h1v6h-1v1h-2v3h-2v-2h-1v2H9v2H7v-2H6v-2H5v2H3v-3H1v-1H0V4h1v1h1v2h1v2h2V8H3z M5 3h2v3H5z M9 3h2v3H9z',
  },
  pounce: {
    stops: ['#fff3f1', '#f6dcda', '#efc2c4'],
    ink: '#782d49',
    // 白狐：两端的方耳、宽眼距和居中的短吻。
    accent: '#ce415a',
    motif:
      'M0 0h4v4h8V0h4v16H0z M1 2h2v2H1z M13 2h2v2h-2z M1 9h2v2H1z M13 9h2v2h-2z M2 13h3v-2h6v2h3v2H2z M6 12h4v2H6z',
  },
  avalanche: {
    stops: ['#f2fcff', '#d6f1f8', '#addce9'],
    ink: '#235b74',
    // 王冠中央留出冰晶的轮廓。
    accent: '#c2691b',
    motif: 'M0 3h3v2h1v1h2V3h1V1h2v2h1v3h2V5h1V3h3v9H0z M7 6h2v1h1v2H9v1H7V9H6V7h1z M1 13h14v2H1z',
  },
} satisfies Record<string, StagePalette>

const pickaxe = 'M4 2h8v1h2v2h1v3h-2V6h-2V5H9v10H7V5H5v1H3v2H1V5h1V3h2z'
const portal = 'M2 1h12v14H2z M4 3v10h8V3z M6 5h4v6H6z'

export const STAGE_THEMES: Record<StageTheme, StagePalette> = {
  ...palettes,
  'minecon-2011': { ...palettes.migrator, motif: palettes.creeper.motif },
  'minecon-2012': { ...palettes['snow-golem'], motif: pickaxe },
  'minecon-2013': {
    ...palettes.vanilla,
    motif: 'M1 1h14v4H9v3h5v7H2V8h5V5H1z M4 10v3h8v-3z',
  },
  'minecon-2015': {
    ...palettes.twisted,
    motif: 'M1 2h14v12H1z M3 4v2h10V4z M3 8v4h10V8h-3v2H6V8z',
  },
  'progress-pride': {
    ...palettes.sakura,
    motif: 'M1 2h3v2h2v2h2v2H6v2H4v2H1v-2h2V8h2V6H3V4H1z M9 2h6v2H9z M10 6h5v2h-5z M9 10h6v2H9z',
  },
  'villager-rescue': {
    ...palettes.twitch,
    motif: 'M2 1h12v12h-4v2H6v-2H2z M4 6v2h2V6z M10 6v2h2V6z M7 8v5h2V8z',
  },
  home: { ...palettes.aurora, motif: portal, accent: '#1689ad' },
  menace: { ...palettes.hero, motif: portal, ink: '#742341' },
  yearn: { ...palettes.eyeblossom, motif: portal, accent: '#906a36' },
  common: { ...palettes.vanilla, motif: 'M2 2h12v12H2z M4 4v8h8V4z M5 7h2v2h2V7h2V5H9v2H7V5H5z' },
  founders: { ...palettes.mcc, motif: palettes.creeper.motif },
  pan: {
    ...palettes.aurora,
    motif: 'M5 2h6v1h2v2h2v2H1V5h2V3h2z M1 8h14v2H1z M2 11h12v2H2z',
    accent: '#a2681e',
  },
  'moonlight-trail': {
    ...palettes['snow-golem'],
    motif:
      'M5 1h6v1h2v2h1v5h-2v2h-2v1H6v-1H4V9H2V4h1V2h2z M7 3v1H5v4h2v1h4V7H8V3z M6 13h4v1h2v1H4v-1h2z',
    accent: '#287e8c',
  },
  crafter: { ...palettes.builder, motif: pickaxe },
}
