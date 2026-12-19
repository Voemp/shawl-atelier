/// <reference lib="dom" />

import { afterEach, expect, it, vi } from 'vitest'

import { bindStageGestures } from '../src/components/stage-touch'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  vi.stubGlobal('HTMLCanvasElement', EventTarget)
  const canvas = new HTMLCanvasElement()
  const cancelPreset = vi.fn()
  const orbitMove = vi.fn()
  const disconnect = bindStageGestures(canvas, cancelPreset)
  canvas.addEventListener('pointermove', orbitMove)
  const pointer = (type: 'pointerdown' | 'pointermove', overrides: Partial<PointerEvent> = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerType: 'touch',
      isPrimary: true,
      buttons: 1,
      clientX: 100,
      clientY: 100,
      ...overrides,
    })
    canvas.dispatchEvent(event)
    return event
  }
  return { canvas, pointer, cancelPreset, orbitMove, disconnect }
}

it('keeps the preset on taps and slight finger movement', () => {
  const { pointer, cancelPreset, orbitMove } = setup()
  pointer('pointerdown')
  pointer('pointermove', { clientX: 104, clientY: 98 })
  expect(cancelPreset).not.toHaveBeenCalled()
  expect(orbitMove).not.toHaveBeenCalled()
})

it('leaves vertical drags to native scrolling without rotating before pointer cancellation', () => {
  const { pointer, cancelPreset, orbitMove } = setup()
  pointer('pointerdown')
  const vertical = pointer('pointermove', { clientX: 102, clientY: 86 })
  pointer('pointermove', { clientX: 124, clientY: 84 })
  expect(vertical.defaultPrevented).toBe(false)
  expect(cancelPreset).not.toHaveBeenCalled()
  expect(orbitMove).not.toHaveBeenCalled()
})

it('allows a horizontal drag after a scroll and interrupts the preset only once', () => {
  const { pointer, cancelPreset, orbitMove } = setup()
  pointer('pointerdown')
  pointer('pointermove', { clientY: 119 })
  pointer('pointerdown')
  pointer('pointermove', { clientX: 89, clientY: 98 })
  pointer('pointermove', { clientX: 80, clientY: 75 })
  expect(cancelPreset).toHaveBeenCalledTimes(1)
  expect(orbitMove).toHaveBeenCalledTimes(2)
})

it('passes both fingers to OrbitControls for pinch zoom regardless of direction', () => {
  const { pointer, cancelPreset, orbitMove } = setup()
  pointer('pointerdown')
  pointer('pointerdown', { isPrimary: false, clientY: 150 })
  pointer('pointermove', { clientY: 91 })
  pointer('pointermove', { isPrimary: false, clientY: 159 })
  expect(cancelPreset).toHaveBeenCalledTimes(1)
  expect(orbitMove).toHaveBeenCalledTimes(2)
})

it('ignores a drag entering from outside once the previous pointer was released', () => {
  const { canvas, pointer, cancelPreset } = setup()
  pointer('pointerdown', { pointerType: 'mouse' })
  canvas.dispatchEvent(new Event('lostpointercapture'))
  pointer('pointermove', { pointerType: 'mouse', clientY: 150 })
  expect(cancelPreset).not.toHaveBeenCalled()
})

it('preserves mouse drag and wheel behaviour and removes listeners on disposal', () => {
  const { canvas, pointer, cancelPreset, orbitMove, disconnect } = setup()
  pointer('pointerdown', { pointerType: 'mouse' })
  expect(cancelPreset).not.toHaveBeenCalled()
  pointer('pointermove', { pointerType: 'mouse', clientY: 101 })
  expect(orbitMove).toHaveBeenCalledOnce()
  canvas.dispatchEvent(new Event('wheel'))
  expect(cancelPreset).toHaveBeenCalledTimes(2)
  pointer('pointerdown')
  disconnect()
  pointer('pointermove', { clientY: 110 })
  canvas.dispatchEvent(new Event('wheel'))
  expect(orbitMove).toHaveBeenCalledTimes(2)
  expect(cancelPreset).toHaveBeenCalledTimes(2)
})
