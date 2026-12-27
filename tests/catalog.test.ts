/// <reference types="vite/client" />

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { adaptArms } from '../src/core/arms'
import { authorCredit } from '../src/core/authors'
import { validateAsset, type ModelSources } from '../src/core/contracts'
import { OFFICIAL_CAPES } from '../src/core/official-capes'
import { CAPE_GROUPS, DEFAULT_SHAWL, SHAWLS } from '../src/core/presets'
import { countVisiblePixels } from '../src/core/raster'
import { STAGE_THEMES } from '../src/core/stage-themes'
import { fetchBuiltin } from '../src/lib/assets'
import { decodePngRaster, encodePngRaster } from '../src/lib/png'

const folder = join(import.meta.dirname, '../src/assets/shawls')

function read(file: string) {
  return decodePngRaster(readFileSync(join(folder, file)))
}

function asDataUrl(url: string) {
  const file = new URL(url, 'http://localhost').pathname.split('/').at(-1)
  if (!file) throw new Error('No file name in ' + url)
  return 'data:image/png;base64,' + readFileSync(join(folder, file)).toString('base64')
}

function dataSources({ url, slimUrl }: ModelSources): ModelSources {
  if (url === null) return { url, slimUrl: asDataUrl(slimUrl) }
  return { url: asDataUrl(url), slimUrl: slimUrl && asDataUrl(slimUrl) }
}

describe('shawl catalog', () => {
  it('groups each style once, in release order, with a theme and an attribution', () => {
    expect(CAPE_GROUPS.map((group) => group.id)).toEqual(Object.keys(OFFICIAL_CAPES))
    expect(new Set(SHAWLS.map((shawl) => shawl.id)).size).toBe(SHAWLS.length)
    expect(DEFAULT_SHAWL.id).toBe('SakuraCape')
    const sakura = CAPE_GROUPS.find((group) => group.id === 'sakura')
    expect(sakura?.styles.map((item) => item.style)).toEqual(['系带款', '花瓣款', '白边款'])
    for (const cape of CAPE_GROUPS) {
      expect(cape.englishName).toBeTruthy()
      expect(new Set(cape.styles.map((item) => item.style)).size).toBe(cape.styles.length)
      expect(STAGE_THEMES[cape.id].motif).toBeTruthy()
      for (const item of cape.styles) {
        expect(item.capeId).toBe(cape.id)
        expect(authorCredit(item.author).href).toMatch(/^https:\/\//)
      }
    }
    expect(Object.keys(STAGE_THEMES).toSorted()).toEqual(Object.keys(OFFICIAL_CAPES).toSorted())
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
    ] as const)
      expect(links.get(id)).toBe('https://space.bilibili.com/170651403')
    for (const id of [
      'SakuraTrim',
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
    ] as const)
      expect(links.get(id)).toBe('https://space.bilibili.com/373100342')
    for (const id of [
      'ColdShoulderCedar',
      'ColdShoulderFrostSleep',
      'WinterWingsIceFeather',
      'WinterWingsGlowwing',
      'PounceCrimsonVelvet',
      'PounceWhiteTail',
      'AvalancheFrostCrown',
      'AvalancheGoldTassel',
    ] as const) {
      expect(links.get(id)).toBe('https://space.bilibili.com/274872752')
    }
    expect(links.get('SakuraCape')).toBe('https://space.bilibili.com/1752638200')
    expect(links.get('CherryBlossom')).toBe('https://www.planetminecraft.com/member/tornpaint/')
  })

  it.each(SHAWLS)('resolves both models for $id and prefers original pixels', async (item) => {
    const result = await fetchBuiltin({ ...item, ...dataSources(item) })
    if (!result.ok) throw new Error(result.error.message)
    const { default: wide, slim } = result.images
    expect(validateAsset('cape', wide)).toBeNull()
    expect(validateAsset('cape', slim)).toBeNull()
    expect(result.adapted).toBe(!item.url ? 'default' : !item.slimUrl ? 'slim' : null)
    if (item.url) expect(wide.data).toEqual((await read(item.id + '.png')).data)
    if (item.slimUrl) expect(slim.data).toEqual((await read(item.id + '.slim.png')).data)
    if (!item.url) {
      if (item.id === 'CherryBlossom') expect(item.armLayout).toBe('petals')
      expect(wide.data).toEqual(adaptArms(slim, 'default', item.armLayout).data)
    }
    if (!item.slimUrl) expect(slim.data).toEqual(adaptArms(wide, 'slim').data)
  })

  it('花瓣布局只在需要补版时生效，未声明时仍用通用适配', async () => {
    const slimUrl = asDataUrl('CherryBlossom.slim.png')
    const original = await read('CherryBlossom.slim.png')
    const standard = await fetchBuiltin({ kind: 'cape', url: null, slimUrl })
    if (!standard.ok) throw new Error(standard.error.message)
    expect(standard.images.default.data).toEqual(adaptArms(original, 'default').data)

    const preset = { kind: 'cape', armLayout: 'petals', slimUrl } as const
    const fallback = await fetchBuiltin({ ...preset, url: 'data:image/png;base64,AA==' })
    if (!fallback.ok) throw new Error(fallback.error.message)
    expect(fallback.adapted).toBe('default')
    expect(fallback.images.default.data).toEqual(adaptArms(original, 'default', 'petals').data)

    const direct = await fetchBuiltin({ ...preset, url: asDataUrl('SakuraCape.png') })
    if (!direct.ok) throw new Error(direct.error.message)
    expect(direct.adapted).toBeNull()
    expect(direct.images.default.data).toEqual((await read('SakuraCape.png')).data)
    expect(direct.images.slim.data).toEqual(original.data)
  })

  it.each(['default', 'slim'] as const)(
    'adapts the surviving original if %s is corrupt',
    async (failed) => {
      const slim = failed === 'slim'
      const corrupt = 'data:image/png;base64,AA=='
      const file = slim ? 'VanillaCape.png' : 'VanillaCape.slim.png'
      const good = asDataUrl(file)
      const result = await fetchBuiltin({
        kind: 'cape',
        url: slim ? good : corrupt,
        slimUrl: slim ? corrupt : good,
      })
      if (!result.ok) throw new Error(result.error.message)
      const original = await read(file)
      expect(result.adapted).toBe(failed)
      expect(result.images[slim ? 'default' : 'slim'].data).toEqual(original.data)
      expect(result.images[failed].data).toEqual(adaptArms(original, failed).data)
    },
  )

  it('returns a recoverable failure if both originals are unreadable', async () => {
    const url = 'data:image/png;base64,AA=='
    expect(await fetchBuiltin({ kind: 'cape', url, slimUrl: url })).toMatchObject({
      ok: false,
      error: { code: 'invalid-png' },
    })
  })

  it('rejects an adaptation whose only visible pixel was on the removed arm edge', async () => {
    const data = new Uint8ClampedArray(64 * 64 * 4)
    data[(36 * 64 + 44) * 4 + 3] = 255
    const png = await encodePngRaster({ width: 64, height: 64, data })
    const url = 'data:image/png;base64,' + Buffer.from(png).toString('base64')
    expect(await fetchBuiltin({ kind: 'cape', url, slimUrl: null })).toMatchObject({
      ok: false,
      error: { code: 'empty-cape' },
    })
  })

  it('樱花系带款和花瓣款经过版型往返转换后能恢复原始像素', async () => {
    const ribbon = await read('SakuraCape.png')
    const petals = await read('CherryBlossom.slim.png')
    const slim = adaptArms(ribbon, 'slim')
    const wide = adaptArms(petals, 'default', 'petals')
    const reference = await decodePngRaster(
      readFileSync(join(import.meta.dirname, 'fixtures/SakuraCape.slim.png')),
    )
    expect(slim.data).toEqual(reference.data)
    expect(countVisiblePixels(slim)).toBe(151)
    expect(adaptArms(slim, 'default').data).toEqual(ribbon.data)
    expect(adaptArms(wide, 'slim', 'petals').data).toEqual(petals.data)
  })
})
