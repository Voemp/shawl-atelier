/// <reference lib="dom" />

import { PlayerObject, WalkingAnimation, WaveAnimation } from 'skinview3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CapeId } from '../src/core/official-capes'

import { capeStatusFor, createStageCape, type BackEquipment } from '../src/components/stage-cape'
import { capeGroup } from '../src/core/presets'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 64, height: 32 }) })
})
afterEach(() => vi.unstubAllGlobals())

function setup(readTexture: (id: CapeId) => Promise<HTMLCanvasElement>) {
  const player = new PlayerObject()
  player.backEquipment = null
  const viewer = { disposed: false, loadCape: vi.fn(), playerObject: player }
  const report = vi.fn()
  const cape = createStageCape(viewer, report, readTexture)
  const select = (id: CapeId | null, equipment: BackEquipment = 'cape') =>
    cape.select(id, equipment)
  return { player, viewer, report, readTexture, select, disconnect: cape.disconnect }
}

describe('cape status derivation', () => {
  it('跟随当前披风 ID、加载结果和装备类型同步变化', () => {
    const group = capeGroup('sakura')
    const clean = { loadedCapeId: null, failed: null }
    expect(capeStatusFor(undefined, 'cape', clean)).toBe('hidden')
    expect(capeStatusFor(group, 'none', { loadedCapeId: group.id, failed: null })).toBe('hidden')
    expect(capeStatusFor(group, 'cape', clean)).toBe('loading')
    expect(capeStatusFor(group, 'elytra', { loadedCapeId: group.id, failed: null })).toBe('ready')
    const failed = { capeId: group.id, equipment: 'cape' as const }
    expect(capeStatusFor(group, 'cape', { loadedCapeId: null, failed })).toBe('failed')
    expect(capeStatusFor(group, 'elytra', { loadedCapeId: null, failed })).toBe('loading')
    expect(capeStatusFor(group, 'none', { loadedCapeId: null, failed })).toBe('hidden')
    expect(
      capeStatusFor(group, 'cape', {
        loadedCapeId: null,
        failed: { capeId: 'cold-shoulder', equipment: 'cape' },
      }),
    ).toBe('loading')
    expect(capeStatusFor(group, 'cape', { loadedCapeId: 'cold-shoulder', failed: null })).toBe(
      'loading',
    )
  })
})

describe('本地披风精灵图的 3D 预览', () => {
  it('同一披风切换披风和鞘翅时只裁切一次，并保留装备状态', async () => {
    const pending = deferred<HTMLCanvasElement>()
    const texture = document.createElement('canvas')
    const readTexture = vi.fn(() => pending.promise)
    const { player, viewer, report, select } = setup(readTexture)
    select('cold-shoulder')
    select('cold-shoulder', 'elytra')
    expect(player.backEquipment).toBeNull()
    expect(readTexture).toHaveBeenCalledExactlyOnceWith('cold-shoulder')
    expect(report).toHaveBeenCalledExactlyOnceWith('loading')

    pending.resolve(texture)
    await Promise.resolve()
    expect(player.elytra.visible).toBe(true)
    expect(player.cape.visible).toBe(false)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(texture, { makeVisible: false })
    expect(report).toHaveBeenLastCalledWith('ready')

    select('cold-shoulder', 'cape')
    expect(player.elytra.visible).toBe(false)
    expect(player.cape.visible).toBe(true)
    select('cold-shoulder', 'none')
    expect(player.backEquipment).toBeNull()
    expect(report).toHaveBeenLastCalledWith('hidden')
    select('cold-shoulder', 'elytra')
    expect(player.backEquipment).toBe('elytra')
    expect(readTexture).toHaveBeenCalledExactlyOnceWith('cold-shoulder')
    expect(viewer.loadCape).toHaveBeenCalledTimes(1)
  })

  it('切换披风时忽略已失效的裁切结果，并移除旧贴图', async () => {
    const first = deferred<HTMLCanvasElement>()
    const second = deferred<HTMLCanvasElement>()
    const firstTexture = document.createElement('canvas')
    const secondTexture = document.createElement('canvas')
    const readTexture = vi.fn((id: string) => (id === 'sakura' ? first.promise : second.promise))
    const { player, viewer, select } = setup(readTexture)
    select('sakura')
    select('cold-shoulder')

    first.resolve(firstTexture)
    await Promise.resolve()
    expect(viewer.loadCape).not.toHaveBeenCalled()
    second.resolve(secondTexture)
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(secondTexture, { makeVisible: false })
    expect(player.backEquipment).toBe('cape')

    select('sakura')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    expect(player.backEquipment).toBeNull()
    expect(readTexture).toHaveBeenCalledTimes(3)
  })

  it('当前选择的本地资源读取失败后可重试', async () => {
    const texture = document.createElement('canvas')
    const readTexture = vi
      .fn<() => Promise<HTMLCanvasElement>>()
      .mockRejectedValueOnce(new Error('atlas failed'))
      .mockResolvedValueOnce(texture)
    const { player, viewer, report, select } = setup(readTexture)

    select('cold-shoulder')
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(player.backEquipment).toBeNull()

    select('cold-shoulder')
    await Promise.resolve()
    expect(readTexture).toHaveBeenCalledTimes(2)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(texture, { makeVisible: false })
    expect(player.backEquipment).toBe('cape')
    expect(report).toHaveBeenLastCalledWith('ready')
  })

  it('在行走、挥手和重置动作时保留背部装备', async () => {
    const texture = document.createElement('canvas')
    const read = vi.fn(async () => texture)
    const { player, select } = setup(read)
    select('winter-wings', 'elytra')
    await Promise.resolve()
    for (const animation of [new WalkingAnimation(), new WaveAnimation('right')]) {
      for (const equipment of ['elytra', 'cape', 'none'] as const) {
        select('winter-wings', equipment)
        animation.update(player, 1 / 60)
        animation.update(player, 1 / 60)
        expect(player.elytra.visible).toBe(equipment === 'elytra')
        expect(player.cape.visible).toBe(equipment === 'cape')
        player.resetJoints()
        expect(player.backEquipment).toBe(equipment === 'none' ? null : equipment)
      }
    }
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('试穿台拒绝贴图时清空残留材质，可以重新应用', async () => {
    const texture = document.createElement('canvas')
    const { viewer, select, report, player } = setup(async () => texture)
    viewer.loadCape.mockImplementationOnce(() => {
      throw new Error('贴图应用失败')
    })
    select('pounce')
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    expect(report).toHaveBeenLastCalledWith('failed')
    select('pounce', 'elytra')
    await Promise.resolve()
    expect(player.backEquipment).toBe('elytra')
    expect(report).toHaveBeenLastCalledWith('ready')
  })

  it('重复选回同一系列时忽略前次请求迟到的失败', async () => {
    const stale = deferred<HTMLCanvasElement>()
    const texture = document.createElement('canvas')
    const read = vi.fn(async () => texture).mockReturnValueOnce(stale.promise)
    const { player, select, report } = setup(read)
    select('pounce')
    select('pounce', 'none')
    select('pounce', 'elytra')
    await Promise.resolve()
    stale.reject(new Error('迟到的错误'))
    await Promise.resolve()
    expect(player.backEquipment).toBe('elytra')
    expect(report).toHaveBeenLastCalledWith('ready')
  })

  it.each(['移除', '隐藏', '断开', '销毁'])('%s后不再应用未完成结果', async (action) => {
    const pending = deferred<HTMLCanvasElement>()
    const { viewer, select, disconnect } = setup(() => pending.promise)
    select('cold-shoulder')
    if (action === '移除') select(null)
    if (action === '隐藏') select('cold-shoulder', 'none')
    if (action === '断开') disconnect()
    if (action === '销毁') viewer.disposed = true
    pending.resolve(document.createElement('canvas'))
    await Promise.resolve()
    expect(viewer.loadCape).not.toHaveBeenCalled()
  })
})
