/// <reference lib="dom" />

import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadStageCape } from '../src/components/stage-cape'

function setup() {
  const images: TestImage[] = []
  class TestImage {
    src = ''
    naturalWidth = 64
    naturalHeight = 32
    removeAttribute = vi.fn()
    resolve!: () => void
    reject!: () => void

    decode() {
      images.push(this)
      return new Promise<void>((resolve, reject) => {
        this.resolve = resolve
        this.reject = reject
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
  return { images, viewer, report, select }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('3D cape preview', () => {
  it('clears the previous cape immediately and ignores late success and failure', async () => {
    const { images, viewer, report, select } = setup()
    select('first.png')
    images[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(images[0])

    select('slow.png')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    select('broken.png')
    select('current.png')
    expect(images[1].removeAttribute).toHaveBeenCalledWith('src')
    expect(images[3].src).toBe('current.png')
    images[3].resolve()
    images[1].resolve()
    images[2].reject()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(images[3])
    expect(report).toHaveBeenLastCalledWith('ready')
  })

  it('keeps the original skin or a custom shawl cape-free even during a pending load', async () => {
    const { images, viewer, report, select } = setup()
    select('slow.png')
    select(null)
    images[0].resolve()
    await Promise.resolve()
    expect(images).toHaveLength(1)
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    expect(report).not.toHaveBeenCalled()
  })

  it('does not update the viewer after disposal', async () => {
    const { images, viewer, report, select } = setup()
    select('cape.png')
    viewer.disposed = true
    images[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenCalledExactlyOnceWith(null)
    expect(report).not.toHaveBeenCalled()
  })

  it('times out a stalled request and ignores it after the retry succeeds', async () => {
    vi.useFakeTimers()
    const { images, viewer, report, select } = setup()
    select('cape.png')
    vi.advanceTimersByTime(8000)
    expect(report).toHaveBeenCalledExactlyOnceWith('failed')
    expect(images[0].removeAttribute).toHaveBeenCalledWith('src')
    select('cape.png')
    images[1].resolve()
    images[0].resolve()
    await Promise.resolve()
    vi.advanceTimersByTime(8000)
    expect(report.mock.calls).toEqual([['failed'], ['ready']])
    expect(viewer.loadCape).toHaveBeenLastCalledWith(images[1])
  })

  it('removes a partially applied texture if the viewer rejects the image', async () => {
    const { images, viewer, report, select } = setup()
    select('cape.png')
    viewer.loadCape.mockImplementationOnce(() => {
      throw new Error('Texture upload failed')
    })
    images[0].resolve()
    await Promise.resolve()
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)
    expect(report).toHaveBeenLastCalledWith('failed')
  })

  it('rejects a square shawl, handles a failed decode and allows retry', async () => {
    const { images, viewer, report, select } = setup()
    select('shawl.png')
    images[0].naturalHeight = 64
    images[0].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(viewer.loadCape).toHaveBeenCalledExactlyOnceWith(null)

    select('cape.png')
    images[1].reject()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('failed')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(null)

    select('cape.png')
    images[2].resolve()
    await Promise.resolve()
    expect(report).toHaveBeenLastCalledWith('ready')
    expect(viewer.loadCape).toHaveBeenLastCalledWith(images[2])
  })
})
