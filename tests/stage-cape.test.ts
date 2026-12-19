/// <reference lib="dom" />

import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadStageCape, markCapeThumbnailFailed } from '../src/components/stage-cape'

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

  const viewer = { disposed: false, loadCape: vi.fn() }
  const report = vi.fn()
  let cleanup: (() => void) | undefined
  const select = (url: string | null) => {
    cleanup?.()
    cleanup = loadStageCape(viewer, url, report)
  }
  return { requests, viewer, report, select }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('3D cape preview', () => {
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
    expect(viewer.loadCape).toHaveBeenLastCalledWith(thumbnail)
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

    select('cape.png')
    expect(requests[1].image).not.toBe(thumbnail)
    select(null)
  })

  it('clears the previous cape immediately and ignores late success and failure', async () => {
    const { requests, viewer, report, select } = setup()
    select('first.png')
    requests[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[0].image)

    select('slow.png')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    select('broken.png')
    select('current.png')
    expect(requests[1].image.removeAttribute).toHaveBeenCalledWith('src')
    expect(requests[3].image.src).toBe('current.png')
    requests[3].resolve()
    requests[1].resolve()
    requests[2].reject()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[3].image)
    expect(report).toHaveBeenLastCalledWith('ready')
  })

  it('keeps the original skin or a custom shawl cape-free even during a pending load', async () => {
    const { requests, viewer, report, select } = setup()
    select('slow.png')
    select(null)
    requests[0].resolve()
    await Promise.resolve()
    expect(requests).toHaveLength(1)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    expect(report).not.toHaveBeenCalled()
  })

  it('does not update the viewer after disposal', async () => {
    const { requests, viewer, report, select } = setup()
    select('cape.png')
    viewer.disposed = true
    requests[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenCalledExactlyOnceWith(null)
    expect(report).not.toHaveBeenCalled()
  })

  it('times out a stalled request and ignores it after the retry succeeds', async () => {
    vi.useFakeTimers()
    const { requests, viewer, report, select } = setup()
    const thumbnail = new Image()
    thumbnail.src = 'cape.png'
    const forget = markCapeThumbnailFailed(thumbnail)
    select('cape.png')
    vi.advanceTimersByTime(8000)
    expect(report).toHaveBeenCalledExactlyOnceWith('failed')
    expect(thumbnail.src).toBe('')
    expect(thumbnail.hidden).toBe(true)
    select('cape.png')
    expect(requests[1].image).toBe(thumbnail)
    expect(thumbnail.src).toBe('cape.png')
    requests[1].resolve()
    requests[0].resolve()
    await Promise.resolve()
    vi.advanceTimersByTime(8000)
    expect(report.mock.calls).toEqual([['failed'], ['ready']])
    expect(viewer.loadCape).toHaveBeenLastCalledWith(thumbnail)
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
    expect(viewer.loadCape).toHaveBeenCalledExactlyOnceWith(null)

    select('cape.png')
    requests[1].reject()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)

    select('cape.png')
    requests[2].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('ready')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(requests[2].image)
  })
})
