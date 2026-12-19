/// <reference types="vite/client" />

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { adaptArms } from '../src/core/arms'
import { authorCredit } from '../src/core/authors'
import { validateAsset } from '../src/core/contracts'
import { OFFICIAL_CAPES } from '../src/core/official-capes'
import { CAPE_GROUPS, DEFAULT_SHAWL, SHAWLS } from '../src/core/presets'
import { countVisiblePixels } from '../src/core/raster'
import { STAGE_THEMES } from '../src/core/stage-themes'
import { fetchBuiltin } from '../src/lib/assets'
import { decodePngRaster } from '../src/lib/png'

const folder = join(import.meta.dirname, '../src/assets/shawls')

function read(file: string) {
  return decodePngRaster(readFileSync(join(folder, file)))
}

function asDataUrl(url: string | null) {
  if (url === null) return null
  const file = new URL(url, 'http://localhost').pathname.split('/').at(-1)
  if (!file) throw new Error('No file name in ' + url)
  return 'data:image/png;base64,' + readFileSync(join(folder, file)).toString('base64')
}

describe('shawl catalog', () => {
  it('groups each style once, in release order, with a theme and an attribution', () => {
    expect(CAPE_GROUPS.map((group) => group.id)).toEqual(Object.keys(OFFICIAL_CAPES))
    expect(new Set(SHAWLS.map((shawl) => shawl.id)).size).toBe(SHAWLS.length)
    expect(DEFAULT_SHAWL.id).toBe('SakuraCape')
    for (const cape of CAPE_GROUPS) {
      expect(cape.styles.length).toBeGreaterThan(0)
      expect(new Set(cape.styles.map((item) => item.style)).size).toBe(cape.styles.length)
      expect(STAGE_THEMES[cape.id].motif).toBeTruthy()
      for (const item of cape.styles) {
        expect(item.capeId).toBe(cape.id)
        expect(authorCredit(item.author).href).toMatch(/^https:\/\//)
      }
    }
    expect(STAGE_THEMES.neutral.motif).toBe('')
  })

  it('accounts for every source file and keeps the model-specific originals', () => {
    const listed = SHAWLS.flatMap((preset) => [
      ...(preset.url ? [preset.id + '.png'] : []),
      ...(preset.slimUrl ? [preset.id + '.slim.png'] : []),
    ])
    const pngs = readdirSync(folder).filter((name) => name.endsWith('.png'))
    expect(listed.toSorted()).toEqual(pngs.toSorted())
  })

  it('links the creator of each individual style, including shared cape groups', () => {
    const links = new Map(SHAWLS.map((item) => [item.id, authorCredit(item.author).href]))
    for (const id of [
      'MigratorCape',
      'MigratorBlack',
      'MigratorRed',
      'VanillaCape',
      'TikTokShawl',
      'TikTokCoat',
      'TwitchShawl',
      'TwitchCoat',
      'Creeper15Cape',
      'Creeper15Coat',
    ])
      expect(links.get(id)).toBe('https://space.bilibili.com/170651403')
    for (const id of [
      '15Year',
      'Followers',
      'PurpleHeart',
      'MCC',
      'MCCCrown',
      'Eyeblossom',
      'Copper',
      'ZombieHorse',
      'Builder',
      'Aurora',
      'AuroraHood',
      'Twisted',
      'Hero',
      'SnowGolem',
      'SnowGolemScarf',
    ])
      expect(links.get(id)).toBe('https://space.bilibili.com/373100342')
    expect(links.get('SakuraCape')).toBe('https://space.bilibili.com/1752638200')
    expect(links.get('CherryBlossom')).toBe('https://www.planetminecraft.com/member/tornpaint/')
  })

  it.each(SHAWLS)('resolves both models for $id and prefers original pixels', async (item) => {
    const result = await fetchBuiltin('cape', {
      url: asDataUrl(item.url),
      slimUrl: asDataUrl(item.slimUrl),
    })
    if (!result.ok) throw new Error(result.error.message)
    expect(validateAsset('cape', result.image)).toBeNull()
    expect(validateAsset('cape', result.slim)).toBeNull()
    if (item.url) expect(result.image.data).toEqual(read(item.id + '.png').data)
    if (item.slimUrl) expect(result.slim.data).toEqual(read(item.id + '.slim.png').data)
    if (!item.url) expect(result.image.data).toEqual(adaptArms(result.slim, 'default').data)
    if (!item.slimUrl) expect(result.slim.data).toEqual(adaptArms(result.image, 'slim').data)
  })

  it('keeps both cherry blossom designs pixel-exact through a round trip', () => {
    const ribbon = read('SakuraCape.png')
    const petals = read('CherryBlossom.slim.png')
    const slim = adaptArms(ribbon, 'slim')
    const wide = adaptArms(petals, 'default')
    const reference = decodePngRaster(
      readFileSync(join(import.meta.dirname, 'fixtures/SakuraCape.slim.png')),
    )
    expect(slim.data).toEqual(reference.data)
    expect(countVisiblePixels(slim)).toBe(151)
    expect(adaptArms(slim, 'default').data).toEqual(ribbon.data)
    expect(adaptArms(wide, 'slim').data).toEqual(petals.data)
  })
})
