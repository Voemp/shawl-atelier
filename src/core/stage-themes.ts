import type { CapeId } from './official-capes'

export type StageTheme = CapeId | 'neutral'

interface StagePalette {
  stops: [string, string, string]
  ink: string
  accent: string
  motif: string
}

// 纹样使用 16 × 16 的像素格，樱花沿用原有花瓣。
export const STAGE_THEMES: Record<StageTheme, StagePalette> = {
  neutral: {
    stops: ['#f8f8f7', '#ededef', '#dcdddf'],
    ink: '#5c5e66',
    accent: '#5c5e66',
    motif: '',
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
      'M4 0h12v12h-1v1h-1v1h-1v1h-1v1H0V4h1V3h1v1h10v2h1V3h1V2h1V1h-1v1h-1v1H2V2h1V1h1z M5 6H4v1H2v1H1v7h10V7h-1V6H9v1H8v1H7v1H6V8H5z M14 6v1h-1v1h-1v5h1v-1h1v-1h1V6z M3 9h1v1H3z M13 9h1v1h-1z M8 10h2v1H8z M5 11h1v1H5z M2 12h2v1H2z M8 13h1v1H8z',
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
}
