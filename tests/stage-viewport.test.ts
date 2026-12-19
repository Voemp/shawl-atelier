/// <reference lib="dom" />

import { WalkingAnimation } from 'skinview3d'
import { afterEach, expect, it, vi } from 'vitest'

import { observeStage } from '../src/components/stage-viewport'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  let resize: () => void
  let pixels: () => void
  let visibility: (entries: { isIntersecting: boolean }[]) => void
  let painted = false
  const mutations: string[] = []
  const resetCanvas = () => {
    painted = false
    mutations.push('width', 'height')
  }
  const takeRecords = () => mutations.splice(0)
  const flushPixels = () => {
    if (takeRecords().length) pixels()
  }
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
    'MutationObserver',
    class extends Observer {
      takeRecords = takeRecords

      constructor(callback: typeof pixels) {
        super()
        pixels = callback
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

  let now = 0
  let id = 0
  const frames = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key))
  const tick = (ms = 16) => {
    now += ms
    const pending = [...frames.values()]
    frames.clear()
    for (const callback of pending) callback(now)
  }

  const page = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', page)
  vi.stubGlobal('HTMLCanvasElement', EventTarget)
  vi.stubGlobal(
    'HTMLElement',
    class {
      clientWidth = 704
      clientHeight = 724
    },
  )
  const mount = new HTMLElement()
  const controls = new EventTarget()
  const viewer: Parameters<typeof observeStage>[0] = {
    canvas: new HTMLCanvasElement(),
    controls,
    width: 704,
    height: 724,
    disposed: false,
    animation: null,
    renderPaused: true,
    setSize: vi.fn((width: number, height: number) => {
      viewer.width = width
      viewer.height = height
      resetCanvas()
    }),
    render: vi.fn(() => {
      painted = true
    }),
  }
  const stage = observeStage(viewer, mount)
  return {
    viewer,
    stage,
    tick,
    frames,
    disconnect,
    painted: () => painted,
    flushPixels,
    resize: (width: number, height: number) => {
      Object.assign(mount, { clientWidth: width, clientHeight: height })
      resize()
    },
    pixelRatioChange: () => {
      resetCanvas()
      flushPixels()
    },
    orbit: () => controls.dispatchEvent(new Event('change')),
    intersect: (...states: boolean[]) =>
      visibility(states.map((isIntersecting) => ({ isIntersecting }))),
    hide: (hidden: boolean) => {
      page.hidden = hidden
      page.dispatchEvent(new Event('visibilitychange'))
    },
    lose: () => viewer.canvas.dispatchEvent(new Event('webglcontextlost')),
    restore: () => viewer.canvas.dispatchEvent(new Event('webglcontextrestored')),
  }
}

it('renders static changes once per frame, then leaves no loop running', () => {
  const { viewer, stage, tick, frames, intersect, orbit } = setup()
  stage.refresh()
  expect(frames.size).toBe(0)
  intersect(true)
  stage.refresh()
  stage.refresh()
  tick()
  expect(viewer.renderPaused).toBe(true)
  expect(viewer.render).toHaveBeenCalledTimes(1)
  expect(frames.size).toBe(0)
  orbit()
  orbit()
  tick()
  expect(viewer.render).toHaveBeenCalledTimes(2)
  expect(frames.size).toBe(0)
})

it.each(['static', 'walking'])(
  'repaints the %s model before each resize callback returns',
  (pose) => {
    const { viewer, tick, frames, resize, painted, flushPixels, intersect } = setup()
    if (pose === 'walking') viewer.animation = new WalkingAnimation()
    intersect(false, true)
    for (let i = 1; i <= 3; i++) {
      resize(290 + i * 2, 360)
      expect(painted()).toBe(true)
      flushPixels()
      expect(viewer.render).toHaveBeenCalledTimes(i)
      expect(viewer.renderPaused).toBe(pose === 'static')
      expect(frames.size).toBe(0)
      tick()
    }
    resize(296, 360)
    resize(0, 0)
    expect(viewer.setSize).toHaveBeenCalledTimes(3)
    expect(viewer.setSize).toHaveBeenLastCalledWith(296, 360)
    expect(viewer.render).toHaveBeenCalledTimes(3)
    expect(frames.size).toBe(0)
  },
)

it.each(['static', 'walking'])('repaints a standalone DPR change immediately while %s', (pose) => {
  const { viewer, tick, frames, painted, pixelRatioChange, intersect, orbit } = setup()
  if (pose === 'walking') viewer.animation = new WalkingAnimation()
  intersect(true)
  tick()
  orbit()
  pixelRatioChange()
  expect(painted()).toBe(true)
  expect(frames.size).toBe(0)
  tick()
  expect(viewer.render).toHaveBeenCalledTimes(pose === 'static' ? 2 : 1)
  expect(viewer.setSize).not.toHaveBeenCalled()
})

it('skips resize and DPR redraws while off screen, hidden or missing a WebGL context', () => {
  const { viewer, tick, frames, resize, pixelRatioChange, intersect, hide, lose, restore } = setup()
  intersect(true, false)
  resize(320, 360)
  pixelRatioChange()
  intersect(true)
  hide(true)
  resize(330, 360)
  pixelRatioChange()
  hide(false)
  lose()
  resize(340, 360)
  pixelRatioChange()
  expect(viewer.render).not.toHaveBeenCalled()
  expect(frames.size).toBe(0)
  restore()
  tick()
  expect(viewer.render).toHaveBeenCalledTimes(1)
  expect(frames.size).toBe(0)
})

it('preserves one camera tween across synchronous resize and DPR redraws', () => {
  const { viewer, stage, tick, frames, intersect, resize, pixelRatioChange, orbit } = setup()
  intersect(true)
  const move = vi.fn(orbit)
  stage.setTween(move)
  resize(290, 360)
  expect(viewer.render).toHaveBeenCalledTimes(1)
  expect(frames.size).toBe(1)
  tick(110)
  expect(move).toHaveBeenCalledExactlyOnceWith(0.5)
  pixelRatioChange()
  expect(viewer.render).toHaveBeenCalledTimes(3)
  expect(frames.size).toBe(1)
  tick(110)
  expect(move).toHaveBeenCalledTimes(2)
  expect(move).toHaveBeenLastCalledWith(1)
  expect(viewer.render).toHaveBeenCalledTimes(4)
  expect(frames.size).toBe(0)
})

it('only runs the native animation when both the page and the stage are visible', () => {
  const { viewer, stage, tick, frames, intersect, orbit, hide, lose, restore } = setup()
  intersect(true)
  viewer.animation = new WalkingAnimation()
  stage.refresh()
  orbit()
  expect(frames.size).toBe(0)
  expect(viewer.renderPaused).toBe(false)
  hide(true)
  expect(viewer.renderPaused).toBe(true)
  intersect(false)
  hide(false)
  expect(viewer.renderPaused).toBe(true)
  intersect(true)
  expect(viewer.renderPaused).toBe(false)
  lose()
  expect(viewer.renderPaused).toBe(true)
  restore()
  expect(viewer.renderPaused).toBe(false)
  expect(viewer.render).not.toHaveBeenCalled()
  viewer.animation = null
  stage.refresh()
  tick()
  expect(viewer.renderPaused).toBe(true)
  expect(viewer.render).toHaveBeenCalledTimes(1)
  expect(frames.size).toBe(0)
})

it('waits for visibility and a restored WebGL context before redrawing static changes', () => {
  const { viewer, stage, tick, frames, intersect, lose, restore, hide } = setup()
  intersect(true)
  lose()
  stage.refresh()
  hide(true)
  restore()
  expect(frames.size).toBe(0)
  hide(false)
  tick()
  expect(viewer.render).toHaveBeenCalledTimes(1)
  lose()
  restore()
  tick()
  expect(viewer.render).toHaveBeenCalledTimes(2)
  expect(frames.size).toBe(0)
})

it('coalesces camera changes during a tween and ends on the requested angle after re-entry', () => {
  const { viewer, stage, tick, frames, intersect, orbit } = setup()
  intersect(true)
  const move = vi.fn(orbit)
  stage.setTween(move)
  tick(110)
  expect(move).toHaveBeenCalledExactlyOnceWith(0.5)
  expect(viewer.render).toHaveBeenCalledTimes(1)
  expect(frames.size).toBe(1)
  intersect(false)
  tick(200)
  expect(move).toHaveBeenCalledTimes(1)
  intersect(true)
  tick()
  expect(move).toHaveBeenLastCalledWith(1)
  expect(viewer.render).toHaveBeenCalledTimes(2)
  expect(frames.size).toBe(0)
})

it('does not render or queue another frame when a camera update pauses the stage', () => {
  const { viewer, stage, tick, frames, intersect, lose, restore } = setup()
  viewer.animation = new WalkingAnimation()
  intersect(true)
  stage.setTween((progress) => {
    if (progress < 1) lose()
  })
  tick(110)
  expect(viewer.renderPaused).toBe(true)
  expect(viewer.render).not.toHaveBeenCalled()
  expect(frames.size).toBe(0)
  restore()
  expect(viewer.renderPaused).toBe(false)
  expect(frames.size).toBe(1)
  tick(110)
  expect(viewer.render).not.toHaveBeenCalled()
  expect(frames.size).toBe(0)
})

it('allows user input to interrupt a tween and disconnects pending work and listeners', () => {
  const { viewer, stage, tick, frames, intersect, orbit, hide, restore, disconnect } = setup()
  intersect(true)
  const move = vi.fn()
  stage.setTween(move)
  stage.setTween(null)
  orbit()
  tick()
  expect(move).not.toHaveBeenCalled()
  expect(viewer.render).toHaveBeenCalledTimes(1)
  stage.refresh()
  stage.disconnect()
  expect(disconnect).toHaveBeenCalledTimes(3)
  orbit()
  hide(false)
  restore()
  expect(frames.size).toBe(0)
})

it('ignores queued observer notifications after disconnecting an animated stage', () => {
  const { viewer, stage, tick, frames, intersect, resize, pixelRatioChange } = setup()
  viewer.animation = new WalkingAnimation()
  intersect(true)
  const move = vi.fn()
  stage.setTween(move)
  expect(frames.size).toBe(1)
  stage.disconnect()
  intersect(true)
  resize(290, 360)
  pixelRatioChange()
  stage.refresh()
  expect(viewer.renderPaused).toBe(true)
  expect(frames.size).toBe(0)
  tick()
  expect(move).not.toHaveBeenCalled()
  expect(viewer.setSize).not.toHaveBeenCalled()
  expect(viewer.render).not.toHaveBeenCalled()
})
