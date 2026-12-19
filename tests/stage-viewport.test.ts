/// <reference lib="dom" />

import { afterEach, expect, it, vi } from 'vitest'

import { observeStage } from '../src/components/stage-viewport'

afterEach(() => vi.unstubAllGlobals())

it('redraws the visible stage after a single batch of leave and enter events', () => {
  let resize!: () => void
  let visibility!: (entries: { isIntersecting: boolean }[]) => void
  const disconnect = vi.fn()
  class Observer {
    observe = vi.fn()
    disconnect = disconnect
  }
  vi.stubGlobal(
    'ResizeObserver',
    class extends Observer {
      constructor(callback: typeof resize) {
        super()
        resize = callback
      }
    },
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class extends Observer {
      constructor(callback: typeof visibility) {
        super()
        visibility = callback
      }
    },
  )

  const viewer = {
    width: 704,
    height: 724,
    disposed: false,
    renderPaused: false,
    setSize: vi.fn(),
    render: vi.fn(),
  }
  vi.stubGlobal(
    'HTMLElement',
    class {
      clientWidth = 704
      clientHeight = 724
    },
  )
  const mount = new HTMLElement()
  const stop = observeStage(viewer, mount)
  resize()
  expect(viewer.setSize).not.toHaveBeenCalled()
  visibility([{ isIntersecting: false }, { isIntersecting: true }])
  Object.assign(mount, { clientWidth: 290, clientHeight: 360 })
  resize()
  expect(viewer.setSize).toHaveBeenCalledExactlyOnceWith(290, 360)
  expect(viewer.renderPaused).toBe(false)
  expect(viewer.render).toHaveBeenCalledTimes(1)
  visibility([{ isIntersecting: true }, { isIntersecting: false }])
  Object.assign(mount, { clientWidth: 320 })
  resize()
  expect(viewer.renderPaused).toBe(true)
  expect(viewer.render).toHaveBeenCalledTimes(1)
  stop()
  expect(disconnect).toHaveBeenCalledTimes(2)
})
