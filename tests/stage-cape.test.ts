/// <reference lib="dom" />

import { PlayerObject, WalkingAnimation, WaveAnimation } from 'skinview3d'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  capeStatusFor,
  createStageCape,
  registerCapeThumbnail,
  type BackEquipment,
} from '../src/components/stage-cape'
import { CAPE_GROUPS } from '../src/core/presets'

function setup() {
  vi.useFakeTimers()
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('png'))
  vi.stubGlobal('fetch', fetch)
  const revoke = vi.spyOn(URL, 'revokeObjectURL')
  const requests: { image: TestImage; resolve: () => void; reject: () => void }[] = []
  class TestImage {
    src = ''
    hidden = false
    naturalWidth = 64
    naturalHeight = 32
    removeAttribute = vi.fn((name: string) => {
      if (name === 'src') this.src = ''
    })

    decode() {
      return new Promise<void>((resolve, reject) => {
        requests.push({ image: this, resolve, reject })
      })
    }
  }
  vi.stubGlobal('Image', TestImage)

  const player = new PlayerObject()
  player.backEquipment = null
  const viewer = { disposed: false, loadCape: vi.fn(), playerObject: player }
  const report = vi.fn()
  const cape = createStageCape(viewer, report)
  const select = (url: string | null, equipment: BackEquipment = 'cape') =>
    cape.select(url, equipment)
  return { requests, fetch, revoke, viewer, player, report, select, disconnect: cape.disconnect }
}

function mountThumbnail() {
  const thumbnail = new Image()
  thumbnail.src = 'cape.png'
  return { thumbnail, forget: registerCapeThumbnail(thumbnail) }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('cape status derivation', () => {
  it('跟随当前选择和加载结果同步变化，切走或换装备后不保留旧状态', () => {
    const group = CAPE_GROUPS.find((item) => item.id === 'sakura')
    if (!group) throw new Error('Missing sakura group')
    const clean = { loadedUrl: null, failed: null }
    expect(capeStatusFor(undefined, 'cape', clean)).toBe('hidden')
    expect(capeStatusFor(group, 'none', { loadedUrl: group.texture, failed: null })).toBe('hidden')
    expect(capeStatusFor(group, 'cape', clean)).toBe('loading')
    expect(capeStatusFor(group, 'elytra', { loadedUrl: group.texture, failed: null })).toBe('ready')
    const failed = { url: group.texture, equipment: 'cape' as const }
    expect(capeStatusFor(group, 'cape', { loadedUrl: null, failed })).toBe('failed')
    expect(capeStatusFor(group, 'elytra', { loadedUrl: null, failed })).toBe('loading')
    expect(capeStatusFor(group, 'none', { loadedUrl: null, failed })).toBe('hidden')
    expect(
      capeStatusFor(group, 'cape', {
        loadedUrl: null,
        failed: { url: 'other.png', equipment: 'cape' },
      }),
    ).toBe('loading')
    expect(capeStatusFor(group, 'cape', { loadedUrl: 'other.png', failed: null })).toBe('loading')
  })
})

describe('3D back equipment preview', () => {
  it('shares one decode and texture across both models, even when switching mid-load', async () => {
    const { requests, fetch, viewer, player, select, report } = setup()
    select('cape.png')
    select('cape.png', 'elytra')
    expect(player.backEquipment).toBeNull()
    expect(requests[0].image).toMatchObject({
      src: 'cape.png',
      crossOrigin: 'anonymous',
      referrerPolicy: 'no-referrer',
    })
    expect(requests[0].image.removeAttribute).not.toHaveBeenCalled()
    expect(report).toHaveBeenCalledExactlyOnceWith('loading')
    requests[0].resolve()
    await Promise.resolve()
    expect(player.elytra.visible).toBe(true)
    expect(player.cape.visible).toBe(false)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[0].image, { makeVisible: false })

    select('cape.png', 'cape')
    expect(player.elytra.visible).toBe(false)
    expect(player.cape.visible).toBe(true)
    select('cape.png', 'none')
    expect(player.backEquipment).toBeNull()
    expect(report).toHaveBeenLastCalledWith('hidden')
    select('cape.png', 'elytra')
    expect(player.backEquipment).toBe('elytra')
    expect(report).toHaveBeenLastCalledWith('ready')
    expect(requests).toHaveLength(1)
    expect(fetch).not.toHaveBeenCalled()
    expect(viewer.loadCape).toHaveBeenCalledTimes(1)
  })

  it('keeps the selected model through native walking, waving and pose resets', async () => {
    const { player, select, requests } = setup()
    select('cape.png', 'elytra')
    requests[0].resolve()
    await Promise.resolve()
    for (const animation of [new WalkingAnimation(), new WaveAnimation('right')]) {
      for (const equipment of ['elytra', 'cape', 'none'] as const) {
        select('cape.png', equipment)
        animation.update(player, 1 / 60)
        animation.update(player, 1 / 60)
        expect(player.elytra.visible).toBe(equipment === 'elytra')
        expect(player.cape.visible).toBe(equipment === 'cape')
        player.resetJoints()
        expect(player.backEquipment).toBe(equipment === 'none' ? null : equipment)
      }
    }
    expect(requests).toHaveLength(1)
  })

  it('只为失败的披风重新请求一次，切换装备和系列后仍复用恢复的缩略图', async () => {
    const { requests, fetch, revoke, viewer, player, report, select } = setup()
    const { thumbnail, forget } = mountThumbnail()

    select('other.png')
    expect(requests[0].image).not.toBe(thumbnail)
    requests[0].resolve()
    await Promise.resolve()

    select('cape.png')
    expect(requests[1].image).toBe(thumbnail)
    requests[1].reject()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(thumbnail.hidden).toBe(true)

    select('cape.png')
    select('cape.png', 'elytra')
    await vi.advanceTimersByTimeAsync(0)
    const signal = fetch.mock.calls[0][1]?.signal
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(fetch).toHaveBeenCalledExactlyOnceWith('cape.png', {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal,
    })
    expect(thumbnail.src).toMatch(/^blob:/)
    expect(thumbnail.hidden).toBe(true)
    requests[2].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(thumbnail, { makeVisible: false })
    expect(player.backEquipment).toBe('elytra')
    expect(revoke).toHaveBeenCalledExactlyOnceWith(thumbnail.src)
    expect(thumbnail.hidden).toBe(false)

    select(null)
    expect(thumbnail.hidden).toBe(false)
    select('cape.png')
    expect(requests[3].image).toBe(thumbnail)
    requests[3].resolve()
    await Promise.resolve()
    expect(player.backEquipment).toBe('cape')
    expect(fetch).toHaveBeenCalledTimes(1)
    forget()
  })

  it('切回原皮肤时保留图库正在下载的原图，回来无需额外请求', async () => {
    const { requests, fetch, select, viewer, player } = setup()
    const { thumbnail, forget } = mountThumbnail()
    select('cape.png')
    select('cape.png', 'none')
    requests[0].resolve()
    await vi.advanceTimersByTimeAsync(8000)
    expect(viewer.loadCape).not.toHaveBeenCalled()
    expect(thumbnail.src).toBe('cape.png')
    expect(thumbnail.hidden).toBe(false)
    select('cape.png', 'elytra')
    requests[1].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenCalledExactlyOnceWith(thumbnail, { makeVisible: false })
    expect(player.backEquipment).toBe('elytra')
    expect(fetch).not.toHaveBeenCalled()
    forget()
  })

  it('forgets a failed thumbnail even when the gallery unmounts mid-retry', async () => {
    const { requests, select, revoke } = setup()
    const { thumbnail, forget } = mountThumbnail()
    select('cape.png')
    requests[0].reject()
    await Promise.resolve()
    select('cape.png')
    await vi.advanceTimersByTimeAsync(0)
    forget()
    requests[1].resolve()
    await Promise.resolve()
    expect(thumbnail.hidden).toBe(true)
    expect(revoke).toHaveBeenCalledExactlyOnceWith(thumbnail.src)

    select(null)
    select('cape.png')
    expect(requests[2].image).not.toBe(thumbnail)
    select(null)
  })

  it('clears the previous cape immediately and ignores late success and failure', async () => {
    const { requests, viewer, player, report, select } = setup()
    select('first.png')
    requests[0].resolve()
    await Promise.resolve()
    expect(player.backEquipment).toBe('cape')

    select('slow.png', 'elytra')
    expect(player.backEquipment).toBeNull()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    select('broken.png')
    select('current.png', 'elytra')
    expect(requests[1].image.removeAttribute).toHaveBeenCalledWith('src')
    expect(requests[3].image.src).toBe('current.png')
    requests[3].resolve()
    requests[1].resolve()
    requests[2].reject()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[3].image, { makeVisible: false })
    expect(player.backEquipment).toBe('elytra')
    expect(report).toHaveBeenLastCalledWith('ready')
  })

  it('keeps the original skin or a custom shawl cape-free even during a pending load', async () => {
    const { requests, player, report, select } = setup()
    select('slow.png', 'none')
    expect(requests).toHaveLength(0)
    select('slow.png', 'elytra')
    select('slow.png', 'none')
    requests[0].resolve()
    await Promise.resolve()
    expect(requests).toHaveLength(1)
    expect(requests[0].image.src).toBe('')
    expect(player.backEquipment).toBeNull()
    expect(report).toHaveBeenLastCalledWith('hidden')
    select(null, 'elytra')
    expect(requests).toHaveLength(1)
    expect(player.backEquipment).toBeNull()
  })

  it('disconnects pending work before the viewer is disposed', async () => {
    const { requests, select, disconnect, report } = setup()
    select('cape.png', 'elytra')
    disconnect()
    requests[0].resolve()
    await Promise.resolve()
    expect(requests[0].image.src).toBe('')
    expect(report).toHaveBeenCalledExactlyOnceWith('loading')
  })

  it('does not update the viewer after disposal', async () => {
    const { requests, viewer, report, select } = setup()
    select('cape.png')
    viewer.disposed = true
    requests[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).not.toHaveBeenCalled()
    expect(report).toHaveBeenCalledExactlyOnceWith('loading')
  })

  it('首个缩略图挂起 8 秒后独立重试，旧请求晚到不会覆盖鞘翅', async () => {
    const { requests, fetch, revoke, viewer, player, report, select } = setup()
    const { thumbnail, forget } = mountThumbnail()
    select('cape.png')
    expect(fetch).not.toHaveBeenCalled()
    vi.advanceTimersByTime(8000)
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(thumbnail.src).toBe('')
    expect(thumbnail.hidden).toBe(true)
    select('cape.png', 'elytra')
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(requests[1].image).toBe(thumbnail)
    expect(thumbnail.src).toMatch(/^blob:/)
    requests[1].resolve()
    requests[0].resolve()
    await Promise.resolve()
    vi.advanceTimersByTime(8000)
    expect(report.mock.calls).toEqual([['loading'], ['failed'], ['loading'], ['ready']])
    expect(player.backEquipment).toBe('elytra')
    expect(viewer.loadCape).toHaveBeenCalledTimes(1)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(thumbnail, { makeVisible: false })
    expect(thumbnail.hidden).toBe(false)
    expect(revoke).toHaveBeenCalledExactlyOnceWith(thumbnail.src)
    forget()
  })

  it('缩略图已断图时选中即重取，服务返回错误状态或超时后仍能再次重试', async () => {
    const { requests, fetch, select, report, player } = setup()
    const { thumbnail, forget } = mountThumbnail()
    Object.assign(thumbnail, { complete: true, naturalWidth: 0, hidden: true })
    fetch.mockResolvedValueOnce(new Response('error', { status: 503 }))
    select('cape.png')
    await vi.advanceTimersByTimeAsync(0)
    expect(requests).toHaveLength(0)
    expect(report).toHaveBeenLastCalledWith('failed')

    select('cape.png')
    vi.advanceTimersByTime(8000)
    expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(true)
    expect(report).toHaveBeenLastCalledWith('failed')
    select('cape.png', 'elytra')
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(requests).toHaveLength(1)
    requests[0].image.naturalWidth = 64
    requests[0].resolve()
    await Promise.resolve()
    expect(player.backEquipment).toBe('elytra')
    expect(thumbnail.hidden).toBe(false)
    forget()
  })

  it('重试下载中切换系列会中止请求，迟到的响应不再解码', async () => {
    const { requests, fetch, select, viewer, player } = setup()
    select('cape.png')
    requests[0].reject()
    await Promise.resolve()
    select('cape.png')
    select('other.png', 'elytra')
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true)
    requests[1].resolve()
    await vi.advanceTimersByTimeAsync(8000)
    expect(requests).toHaveLength(2)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[1].image, { makeVisible: false })
    expect(player.backEquipment).toBe('elytra')
  })

  it.each(['隐藏', '卸载', '超时', '解码失败'])(
    '重试解码期间%s，及时释放临时地址且忽略迟到结果',
    async (reason) => {
      const { requests, select, player, revoke, disconnect, report } = setup()
      const { thumbnail, forget } = mountThumbnail()
      select('cape.png')
      requests[0].reject()
      await Promise.resolve()
      select('cape.png')
      await vi.advanceTimersByTimeAsync(0)
      const url = thumbnail.src
      expect(url).toMatch(/^blob:/)
      if (reason === '隐藏') select('cape.png', 'none')
      if (reason === '卸载') disconnect()
      if (reason === '超时') vi.advanceTimersByTime(8000)
      if (reason === '解码失败') {
        requests[1].reject()
        await Promise.resolve()
      }
      expect(revoke).toHaveBeenCalledExactlyOnceWith(url)
      const calls = report.mock.calls.length
      requests[1].resolve()
      await vi.advanceTimersByTimeAsync(8000)
      expect(report).toHaveBeenCalledTimes(calls)
      expect(revoke).toHaveBeenCalledTimes(1)
      expect(thumbnail.hidden).toBe(true)
      expect(player.backEquipment).toBeNull()
      forget()
    },
  )

  it('removes a partially applied texture if the viewer rejects the image', async () => {
    const { requests, viewer, report, select } = setup()
    select('cape.png')
    viewer.loadCape.mockImplementationOnce(() => {
      throw new Error('Texture upload failed')
    })
    requests[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    expect(report).toHaveBeenLastCalledWith('failed')
  })

  it('可解码的 64×64 错图始终隐藏，每次重试都重新取图，恢复后同步显示披风', async () => {
    const { requests, fetch, revoke, viewer, player, report, select } = setup()
    const { thumbnail, forget } = mountThumbnail()
    select('cape.png')
    requests[0].image.naturalHeight = 64
    requests[0].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(thumbnail.hidden).toBe(true)
    expect(viewer.loadCape).not.toHaveBeenCalled()

    select('cape.png')
    await vi.advanceTimersByTimeAsync(0)
    const wrong = thumbnail.src
    expect(wrong).toMatch(/^blob:/)
    requests[1].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(revoke).toHaveBeenCalledExactlyOnceWith(wrong)
    expect(thumbnail.hidden).toBe(true)
    expect(viewer.loadCape).not.toHaveBeenCalled()

    select('cape.png')
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(thumbnail.src).not.toBe(wrong)
    requests[2].image.naturalHeight = 32
    requests[2].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('ready')
    expect(viewer.loadCape).toHaveBeenCalledExactlyOnceWith(thumbnail, { makeVisible: false })
    expect(player.backEquipment).toBe('cape')
    expect(thumbnail.hidden).toBe(false)
    expect(revoke).toHaveBeenCalledTimes(2)
    forget()
  })
})
