import type { SkinViewer } from 'skinview3d'

export type CameraPoint = Readonly<Pick<SkinViewer['camera']['position'], 'x' | 'y' | 'z'>>

export interface StageCameraViewer {
  readonly camera: {
    readonly position: CameraPoint & { set(x: number, y: number, z: number): void }
    lookAt(target: CameraPoint): void
  }
  readonly controls: { readonly target: CameraPoint; update(): void }
  render(): void
}

export interface CameraPreset {
  readonly angle: number
  readonly reduceMotion: boolean
}

export function cameraOrbit(viewer: StageCameraViewer) {
  const { camera, controls } = viewer
  const { target } = controls
  const x = camera.position.x - target.x
  const y = camera.position.y - target.y
  const z = camera.position.z - target.z
  const distance = Math.hypot(x, y, z)
  const startAngle = Math.atan2(x, z)
  const startPitch = Math.atan2(y, Math.hypot(x, z))

  const place = (angle: number, pitch: number, radius = distance) => {
    const horizontal = radius * Math.cos(pitch)
    camera.position.set(
      target.x + horizontal * Math.sin(angle),
      target.y + radius * Math.sin(pitch),
      target.z + horizontal * Math.cos(angle),
    )
    camera.lookAt(target)
    controls.update()
    viewer.render()
  }

  const placeCamera = (angle: number, scale = 1) => place(angle, startPitch, distance * scale)

  const rotateTo = ({ angle, reduceMotion }: CameraPreset) => {
    const turn = angle - startAngle
    const delta = Math.atan2(Math.sin(turn), Math.cos(turn))
    if (reduceMotion || (Math.abs(delta) < 0.001 && Math.abs(startPitch) < 0.001)) {
      place(angle, 0)
      return null
    }

    return (progress: number) => {
      const remaining = (1 - progress) ** 3
      place(startAngle + delta * (1 - remaining), startPitch * remaining)
    }
  }

  return { startAngle, placeCamera, rotateTo }
}
