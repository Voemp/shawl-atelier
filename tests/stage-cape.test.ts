/// <reference lib="dom" />

import { PlayerObject, WalkingAnimation, WaveAnimation } from 'skinview3d'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createStageCape,
  markCapeThumbnailFailed,
  type BackEquipment,
} from '../src/components/stage-cape'

function setup() {
  const requests: { image: TestImage; resolve: () => void; reject: () => void }[] = []
  class TestImage {
    src = ''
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
  return { requests, viewer, player, report, select, disconnect: cape.disconnect }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('3D back equipment preview', () => {
  it('shares one decode and texture across both models, even when switching mid-load', async () => {
    const { requests, viewer, player, select, report } = setup()
    select('cape.png')
    select('cape.png', 'elytra')
    expect(player.backEquipment).toBeNull()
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

  it('reuses only the matching failed thumbnail and keeps it visible after changing capes', async () => {
    const { requests, viewer, report, select } = setup()
    const thumbnail = new Image()
    thumbnail.src = 'cape.png'
    const forget = markCapeThumbnailFailed(thumbnail)
    expect(thumbnail.hidden).toBe(true)

    select('other.png')
    requests[0].resolve()
    await Promise.resolve()
    expect(thumbnail.hidden).toBe(true)

    select('cape.png')
    requests[1].reject()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(thumbnail.hidden).toBe(true)

    select('cape.png')
    requests[2].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(thumbnail, { makeVisible: false })
    expect(thumbnail.crossOrigin).toBe('anonymous')
    expect(thumbnail.referrerPolicy).toBe('no-referrer')
    expect(thumbnail.hidden).toBe(false)

    select(null)
    expect(thumbnail.src).toBe('cape.png')
    select('cape.png')
    expect(requests[3].image).not.toBe(thumbnail)
    select(null)
    forget()
  })

  it('forgets a failed thumbnail even when the gallery unmounts mid-retry', async () => {
    const { requests, select } = setup()
    const thumbnail = new Image()
    thumbnail.src = 'cape.png'
    const forget = markCapeThumbnailFailed(thumbnail)
    select('cape.png')
    forget()
    requests[0].resolve()
    await Promise.resolve()
    expect(thumbnail.hidden).toBe(true)

    select(null)
    select('cape.png')
    expect(requests[1].image).not.toBe(thumbnail)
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

  it('times out a stalled request and ignores it after the retry succeeds', async () => {
    vi.useFakeTimers()
    const { requests, viewer, player, report, select } = setup()
    const thumbnail = new Image()
    thumbnail.src = 'cape.png'
    const forget = markCapeThumbnailFailed(thumbnail)
    select('cape.png')
    vi.advanceTimersByTime(8000)
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(thumbnail.src).toBe('')
    expect(thumbnail.hidden).toBe(true)
    select('cape.png', 'elytra')
    expect(requests[1].image).toBe(thumbnail)
    expect(thumbnail.src).toBe('cape.png')
    requests[1].resolve()
    requests[0].resolve()
    await Promise.resolve()
    vi.advanceTimersByTime(8000)
    expect(report.mock.calls).toEqual([['loading'], ['failed'], ['loading'], ['ready']])
    expect(player.backEquipment).toBe('elytra')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(thumbnail, { makeVisible: false })
    expect(thumbnail.hidden).toBe(false)
    forget()
  })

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

  it('rejects a square shawl, handles a failed decode and allows retry', async () => {
    const { requests, viewer, report, select } = setup()
    select('shawl.png')
    requests[0].image.naturalHeight = 64
    requests[0].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(viewer.loadCape).not.toHaveBeenCalled()

    select('cape.png')
    requests[1].reject()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)

    select('cape.png')
    requests[2].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('ready')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[2].image, { makeVisible: false })
  })
})
