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
    motif: 'M7 15V9H4V8H2V6H1V3h4v1h2v2h2V4h2V3h4v3h-1v2h-2v1H9v6z',
  },
  creeper: {
    stops: ['#f5faed', '#e2efd2', '#c5dda9'],
    ink: '#31582b',
    accent: '#54933c',
    motif:
      'M7 0h2v4H7z M7 12h2v4H7z M0 7h4v2H0z M12 7h4v2h-4z M2 2h2v2H2z M12 2h2v2h-2z M2 12h2v2H2z M12 12h2v2h-2z M6 6h4v4H6z',
  },
  tiktok: {
    stops: ['#f1f8fa', '#deebef', '#c1d3dd'],
    ink: '#164356',
    accent: '#21949a',
    motif: 'M6 3h3V2h4V1h2v11h-2v2H9v-4h2V9h2V4H9v1H8v8H6v2H2v-4h2v-1h2z',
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
    motif: 'M1 4h2v2h2v1h1V5h1V2h2v3h1v2h1V6h2V4h2v4h-1v3H2V8H1z M2 12h12v2H2z',
  },
  eyeblossom: {
    stops: ['#f5f3f7', '#e6e3eb', '#cdc9d8'],
    ink: '#494358',
    accent: '#ca742e',
    motif: 'M1 4h2v2h2V4h2V2h2v2h2v2h2V4h2v7h-2v2h-3v2H6v-2H3v-2H1z M5 8v3h6V8z',
  },
  copper: {
    stops: ['#fdf6f2', '#f5e5dc', '#e4c6b5'],
    ink: '#7d4029',
    accent: '#ae582d',
    motif: 'M5 0h6v2h2v2h2v8h-2v2h-2v2H5v-2H3v-2H1V4h2V2h2z M5 5v6h6V5z M7 7h2v2H7z',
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
    motif: 'M5 1h7v2h2v2h1v3h-2V6h-2V5h-1v3H8v2H6v2H4v2H2v-2H1v-2h2V8h2V6h2V4H5V3H2V2h3z',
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
    motif: 'M7 1h2v2h1v7h3V9h2v3H9v3H7v-3H1V9h2v1h3V3h1z',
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
