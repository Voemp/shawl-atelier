/// <reference types="vite/client" />

import { readFileSync } from 'node:fs'
import { flush } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BUILTIN_SKIN, CAPE_GROUPS, capeGroup, DEFAULT_SHAWL } from '../src/core/presets'
import {
  createWorkspace,
  loadAssets,
  selectedShawl,
  selectModel,
  shawlOutputStem,
} from '../src/model/workspace'

const ribbon = readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url))
const migrator = capeGroup('migrator').styles[0]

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
    expect(shawlOutputStem(wide)).toBe('Skin_樱花_系带款')
    expect(shawlOutputStem(slim)).toBe(shawlOutputStem(wide))
  })

  it.each(CAPE_GROUPS.flatMap(({ name, styles }) => styles.map((preset) => ({ name, preset }))))(
    '$name 的 $preset.style 按披风原名和款式命名，不使用素材 ID、缩写或额外后缀',
    async ({ name, preset }) => {
      const { choose, cape } = setup()
      await choose(preset)
      expect(shawlOutputStem(cape().asset)).toBe(`Skin_${name}_${preset.style}`)
    },
  )

  it('上传的披肩使用自定义标识和原文件名，不沿用上个披风的名称', async () => {
    const { workspace, choose, cape } = setup()
    await choose()
    await workspace.load({
      kind: 'upload',
      target: 'cape',
      file: new File([original], '落樱.png'),
    })
    expect(shawlOutputStem(cape().asset)).toBe('Skin_自定义_落樱')
  })
})

const original = new Uint8Array(ribbon)

function delayedResponse() {
  let resolveResponse: (response: Response) => void
  const pending = new Promise<Response>((resolve) => {
    resolveResponse = resolve
  })
  return {
    pending,
    respond: (ok = true) => resolveResponse(new Response(ok ? original : 'corrupt')),
  }
}

function setup() {
  const fetchImage = vi.fn<typeof fetch>(async () => new Response(original))
  vi.stubGlobal('fetch', fetchImage)
  const workspace = createWorkspace()
  const cape = () => {
    flush()
    return selectModel(workspace.slots().cape, 'default')
  }
  const choose = (preset = DEFAULT_SHAWL) => workspace.load({ kind: 'builtin', preset })
  return { workspace, fetchImage, choose, cape }
}

afterEach(() => vi.unstubAllGlobals())

describe('披风与披肩独立试穿', () => {
  it('仅试穿披风时移除上一件内置款，取消加载并忽略迟到的披肩', async () => {
    const { workspace, fetchImage, choose, cape } = setup()
    await choose()
    const slow = delayedResponse()
    fetchImage.mockReturnValueOnce(slow.pending)
    const pending = workspace.selectCape(capeGroup('migrator'))
    expect(selectedShawl(cape())).toBe(migrator)
    expect(workspace.previewCape().id).toBe('sakura')
    await workspace.selectCape(capeGroup('minecon-2011'))
    expect(cape()).toEqual({ kind: 'empty', asset: null })
    expect(selectedShawl(cape())).toBeUndefined()
    expect(shawlOutputStem(cape().asset)).toBe('')
    slow.respond()
    await pending
    expect(cape().kind).toBe('empty')
    expect(workspace.previewCape().id).toBe('minecon-2011')
    expect(fetchImage).toHaveBeenCalledTimes(2)
    await workspace.selectCape(capeGroup('sakura'))
    expect(cape().asset?.preset).toBe(DEFAULT_SHAWL)
    expect(workspace.previewCape().id).toBe('sakura')
  })

  it('先选披风再上传，可带着同一张自定义图层试穿全部披风，不改变手动文件名', async () => {
    const { workspace, fetchImage, choose, cape } = setup()
    await workspace.selectCape(capeGroup('common'))
    await workspace.load({ kind: 'upload', target: 'cape', file: new File([original], '落樱.png') })
    const layer = cape().asset
    expect(layer?.kind).toBe('upload')
    expect(workspace.previewCape().id).toBe('common')
    workspace.editStem('试穿')
    workspace.changeVersion('skin')
    flush()
    for (const group of CAPE_GROUPS) {
      void workspace.selectCape(group)
      expect(cape().asset).toBe(layer)
      expect(workspace.previewCape()).toBe(group)
      expect(workspace.previewVersion()).toBe('result')
      expect(workspace.stemEdit()).toBe('试穿')
      expect(selectedShawl(cape())).toBeUndefined()
    }
    expect(fetchImage).not.toHaveBeenCalled()
    await choose(migrator)
    expect(selectedShawl(cape())).toBe(migrator)
    expect(workspace.previewCape().id).toBe('migrator')
    expect(workspace.stemEdit()).toBeNull()
  })

  it('上传失败时仍能试穿当前披风，成功后再次上传失败也保留已有图层', async () => {
    const { workspace, cape } = setup()
    const upload = (file: File) => workspace.load({ kind: 'upload', target: 'cape', file })
    await workspace.selectCape(capeGroup('home'))
    await upload(new File(['bad'], '无效.png'))
    expect(cape()).toMatchObject({ kind: 'failed', asset: null })
    expect(workspace.previewCape().id).toBe('home')
    const loading = upload(new File([original], '自己的披肩.png'))
    expect(cape().kind).toBe('loading')
    await workspace.selectCape(capeGroup('vanilla'))
    await loading
    const layer = cape().asset
    expect(layer?.kind).toBe('upload')
    expect(workspace.previewCape().id).toBe('vanilla')
    await upload(new File(['bad'], '无效.png'))
    expect(cape().kind).toBe('failed')
    expect(cape().asset).toBe(layer)
    expect(workspace.previewCape().id).toBe('vanilla')
  })

  it('从无披肩的披风切到内置款失败时仍保留先前披风', async () => {
    const { workspace, fetchImage, cape } = setup()
    await workspace.selectCape(capeGroup('yearn'))
    fetchImage.mockResolvedValueOnce(new Response('invalid'))
    await workspace.selectCape(capeGroup('migrator'))
    expect(cape()).toMatchObject({ kind: 'failed', asset: null })
    expect(workspace.previewCape().id).toBe('yearn')
  })

  it('在载入内置款时改用自己的图层，沿用刚选中的披风', async () => {
    const { workspace, fetchImage, choose, cape } = setup()
    await choose()
    const slow = delayedResponse()
    fetchImage.mockReturnValueOnce(slow.pending)
    const pending = workspace.selectCape(capeGroup('migrator'))
    expect(selectedShawl(cape())).toBe(migrator)
    await workspace.load({ kind: 'upload', target: 'cape', file: new File([original], '落樱.png') })
    slow.respond()
    await pending
    expect(cape().asset?.kind).toBe('upload')
    expect(workspace.previewCape().id).toBe('migrator')
  })
})

describe('workspace requests', () => {
  it.each([true, false])(
    'keeps the last A in A → B → A even if the earlier B resolves with success=%s',
    async (ok) => {
      const { fetchImage, choose, cape } = setup()
      const second = CAPE_GROUPS.find((group) => group.id === 'sakura')?.styles[1]
      if (!second) throw new Error('Missing second style')
      await choose()
      const firstAsset = cape().asset
      const slow = delayedResponse()
      fetchImage.mockReturnValueOnce(slow.pending)
      const loading = choose(second)
      expect(cape().kind).toBe('loading')
      expect(selectedShawl(cape())).toBe(second)
      expect(cape().asset).toBe(firstAsset)
      const returned = choose()
      expect(selectedShawl(cape())).toBe(DEFAULT_SHAWL)
      await returned
      const lastAsset = cape().asset
      slow.respond(ok)
      await loading
      expect(cape().kind).toBe('ready')
      expect(cape().asset).toBe(lastAsset)
      expect(cape().asset?.preset).toBe(DEFAULT_SHAWL)
    },
  )

  it('reverts the selection on failure and preserves the last successful file', async () => {
    const { workspace, choose, cape } = setup()
    await choose()
    const previous = cape().asset
    const loading = workspace.load({
      kind: 'upload',
      target: 'cape',
      file: new File(['bad'], 'bad.png'),
    })
    expect(selectedShawl(cape())).toBeUndefined()
    await loading
    expect(cape().kind).toBe('failed')
    expect(cape().asset).toBe(previous)
    expect(selectedShawl(cape())).toBe(DEFAULT_SHAWL)
  })

  it('切回已载入的披肩不再请求素材', async () => {
    const { fetchImage, choose, cape } = setup()
    const petals = CAPE_GROUPS.find((group) => group.id === 'sakura')?.styles[1]
    if (!petals) throw new Error('Missing 樱花花瓣款')
    await choose()
    await choose(petals)
    await choose()
    await choose(petals)
    expect(fetchImage).toHaveBeenCalledTimes(2)
    expect(cape().asset?.preset).toBe(petals)
  })

  it('命中缓存时一次更新切换款式和下载名，不产生加载状态', async () => {
    const { workspace, choose, cape } = setup()
    await choose()
    await choose(migrator)
    workspace.changeVersion('skin')
    workspace.editStem('手动名')
    flush()
    const changed = choose()
    expect(cape().kind).toBe('ready')
    expect(cape().asset?.preset).toBe(DEFAULT_SHAWL)
    expect(workspace.previewVersion()).toBe('result')
    expect(workspace.stemEdit()).toBeNull()
    workspace.editStem('缓存命中后修改')
    await changed
    flush()
    expect(workspace.stemEdit()).toBe('缓存命中后修改')
  })

  it('重选当前款或取消慢请求时保留同一份贴图对象', async () => {
    const { workspace, fetchImage, choose, cape } = setup()
    await choose()
    const asset = cape().asset
    const before = workspace.slots().cape
    await choose()
    flush()
    expect(workspace.slots().cape).toBe(before)
    const slow = delayedResponse()
    fetchImage.mockReturnValueOnce(slow.pending)
    const loading = choose(migrator)
    expect(cape().kind).toBe('loading')
    const restored = choose()
    expect(cape().kind).toBe('ready')
    expect(cape().asset).toBe(asset)
    slow.respond()
    await Promise.all([loading, restored])
    expect(cape().asset).toBe(asset)
  })

  it('respects edits made while both slots are loading independently', async () => {
    const { workspace, fetchImage, choose, cape } = setup()
    const slow = delayedResponse()
    fetchImage.mockReturnValueOnce(slow.pending)
    const skin = workspace.load({ kind: 'builtin', preset: BUILTIN_SKIN })
    const layer = choose()
    workspace.editStem('新的文件名')
    workspace.changeVersion('skin')
    await layer
    expect(cape().kind).toBe('ready')
    expect(workspace.slots().skin.kind).toBe('loading')
    slow.respond()
    await skin
    flush()
    expect(workspace.slots().skin.kind).toBe('ready')
    expect(workspace.stemEdit()).toBe('新的文件名')
    expect(workspace.previewVersion()).toBe('skin')
    await choose()
    flush()
    expect(workspace.stemEdit()).toBeNull()
    expect(workspace.previewVersion()).toBe('result')
  })

  it.each([false, true])('载入期间失焦只保留实际输入过的文件名（输入 %s）', async (edited) => {
    const { workspace, fetchImage, choose, cape } = setup()
    await choose()
    const previous = shawlOutputStem(cape().asset)
    workspace.editStem('上次手动名')
    flush()
    const slow = delayedResponse()
    fetchImage.mockReturnValueOnce(slow.pending)
    const loading = choose(migrator)
    if (edited) workspace.editStem(' 新/名字.png ')
    flush()
    expect(workspace.normalizeStem(previous)).toBe(edited ? '新名字' : '上次手动名')
    slow.respond()
    await loading
    const next = shawlOutputStem(cape().asset)
    expect(next).not.toBe(previous)
    expect(workspace.stemEdit() ?? next).toBe(edited ? '新名字' : next)
  })

  it('resets only untouched controls and ignores a late response after disposal', async () => {
    const { workspace, fetchImage, choose, cape } = setup()
    workspace.changeVersion('skin')
    const layer = choose()
    workspace.editStem('保留名字')
    await layer
    flush()
    expect(workspace.stemEdit()).toBe('保留名字')
    expect(workspace.previewVersion()).toBe('result')
    const slow = delayedResponse()
    fetchImage.mockReturnValueOnce(slow.pending)
    const inFlight = choose(migrator)
    const asset = cape().asset
    workspace.dispose()
    slow.respond()
    await inFlight
    expect(cape().asset).toBe(asset)
    expect(workspace.stemEdit()).toBe('保留名字')
  })
})
