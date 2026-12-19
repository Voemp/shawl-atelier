import { describe, expect, it, vi } from 'vitest'

import {
  cameraOrbit,
  type CameraPoint,
  type StageCameraViewer,
} from '../src/components/stage-camera'

const target = { x: 3, y: -4, z: 5 }

function setup(offset: CameraPoint) {
  const position = {
    x: target.x + offset.x,
    y: target.y + offset.y,
    z: target.z + offset.z,
    set(x: number, y: number, z: number) {
      this.x = x
      this.y = y
      this.z = z
    },
  }
  const viewer = {
    camera: { position, lookAt: vi.fn() },
    controls: { target, update: vi.fn() },
    render: vi.fn(),
  } satisfies StageCameraViewer
  const expectOffset = ({ x, y, z }: CameraPoint) => {
    expect(position.x - target.x).toBeCloseTo(x, 10)
    expect(position.y - target.y).toBeCloseTo(y, 10)
    expect(position.z - target.z).toBeCloseTo(z, 10)
  }
  return { viewer, position, expectOffset, ...cameraOrbit(viewer) }
}

describe('stage camera presets', () => {
  it.each([
    { view: 'front', angle: 0, x: 0, z: 20 },
    { view: 'back', angle: Math.PI, x: 0, z: -20 },
    { view: 'side', angle: Math.PI / 2, x: 20, z: 0 },
  ])('levels the $view view from directly above and below the target', ({ angle, x, z }) => {
    for (const y of [20, -20]) {
      const { rotateTo, expectOffset } = setup({ x: 0, y, z: 0 })
      const frame = rotateTo({ angle, reduceMotion: false })
      frame?.(0)
      expectOffset({ x: 0, y, z: 0 })
      frame?.(1)
      expectOffset({ x, y: 0, z })
    }
  })

  it('animates pitch even when the horizontal angle already matches', () => {
    const pitch = -Math.PI / 2 + 1e-6
    const { rotateTo, expectOffset } = setup({
      x: 0,
      y: 20 * Math.sin(pitch),
      z: 20 * Math.cos(pitch),
    })
    const frame = rotateTo({ angle: 0, reduceMotion: false })
    frame?.(0.5)
    expectOffset({ x: 0, y: 20 * Math.sin(pitch / 8), z: 20 * Math.cos(pitch / 8) })
  })

  it('takes the short turn across ±π while easing both angles at constant distance', () => {
    const { rotateTo, position, expectOffset } = setup({ x: -10, y: 10 * Math.SQRT2, z: -10 })
    const frame = rotateTo({ angle: Math.PI, reduceMotion: false })
    frame?.(0.5)
    const x = position.x - target.x
    const y = position.y - target.y
    const z = position.z - target.z
    expect(Math.hypot(x, y, z)).toBeCloseTo(20, 10)
    expect(Math.atan2(x, z)).toBeCloseTo(-Math.PI + Math.PI / 32, 10)
    expect(Math.atan2(y, Math.hypot(x, z))).toBeCloseTo(Math.PI / 32, 10)
    frame?.(1)
    expectOffset({ x: 0, y: 0, z: -20 })
  })

  it('applies reduced motion immediately and renders once around the original target', () => {
    const { rotateTo, viewer, expectOffset } = setup({ x: 0, y: 36, z: 15 })
    expect(rotateTo({ angle: Math.PI / 2, reduceMotion: true })).toBeNull()
    expectOffset({ x: 39, y: 0, z: 0 })
    expect(viewer.camera.lookAt).toHaveBeenCalledExactlyOnceWith(target)
    expect(viewer.controls.update).toHaveBeenCalledTimes(1)
    expect(viewer.render).toHaveBeenCalledTimes(1)
  })
})

it('preserves pitch during keyboard turns and scales the full offset when zooming', () => {
  const { startAngle, placeCamera, viewer, expectOffset } = setup({ x: 0, y: -12, z: 16 })
  placeCamera(startAngle + Math.PI / 2)
  expectOffset({ x: 16, y: -12, z: 0 })
  const turned = cameraOrbit(viewer)
  turned.placeCamera(turned.startAngle, 1.1)
  expectOffset({ x: 17.6, y: -13.2, z: 0 })
  const frame = cameraOrbit(viewer).rotateTo({ angle: Math.PI, reduceMotion: false })
  frame?.(1)
  expectOffset({ x: 0, y: 0, z: -22 })
})
