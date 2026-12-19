/// <reference types="vite/client" />

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { DEFAULT_SHAWL } from '../src/core/presets'
import { loadAssets } from '../src/model/workspace'

const ribbon = readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url))

describe('workspace assets', () => {
  it('loads an upload without a DOM or canvas and leaves it untouched for both models', async () => {
    const file = new File([new Uint8Array(ribbon)], '自定义.png')
    const result = await loadAssets({ kind: 'upload', target: 'cape', file })
    if (!result.ok) throw new Error(result.error.message)
    expect(result.assets.default).toBe(result.assets.slim)
    expect(result.assets.slim).toMatchObject({
      kind: 'upload',
      preset: null,
      label: '自定义',
      fileName: '自定义.png',
    })
  })

  it('keeps both models attached to the preset and labels only the adapted model', async () => {
    const preset = {
      ...DEFAULT_SHAWL,
      url: 'data:image/png;base64,' + ribbon.toString('base64'),
      slimUrl: null,
    }
    const result = await loadAssets({ kind: 'builtin', preset })
    if (!result.ok) throw new Error(result.error.message)
    const { default: wide, slim } = result.assets
    expect(wide).toMatchObject({ kind: 'builtin', adapted: false, fileName: 'SakuraCape.png' })
    expect(slim).toMatchObject({ kind: 'builtin', adapted: true, fileName: 'SakuraCape.slim.png' })
    expect(wide.preset).toBe(preset)
    expect(slim.preset).toBe(preset)
  })
})
