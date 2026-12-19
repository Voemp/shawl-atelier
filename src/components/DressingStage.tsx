import { Button } from '@ui-sdk/solid/button'
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { SkinViewer, WalkingAnimation, WaveAnimation } from 'skinview3d'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'

import type { RasterImage } from '../core/raster'

import { watermark } from '../brand'
import { rasterToCanvas } from '../lib/dom'
import { IconRotateCcw } from './icons'

type Pose = 'stand' | 'walk' | 'wave'
type CameraView = 'front' | 'back' | 'side'

const POSES: ReadonlyArray<{ readonly id: Pose; readonly label: string }> = [
  { id: 'stand', label: '静态' },
  { id: 'walk', label: '行走' },
  { id: 'wave', label: '挥手' },
]

const CAMERA_VIEWS: ReadonlyArray<{
  readonly id: CameraView
  readonly label: string
  readonly angle: number
}> = [
  { id: 'front', label: '正面', angle: 0 },
  { id: 'back', label: '背面', angle: Math.PI },
  { id: 'side', label: '侧面', angle: Math.PI / 2 },
]

const toggleClass =
  'h-[30px] rounded-full px-2.5 text-xs font-semibold whitespace-nowrap text-ink-soft transition-[background-color,color,transform] duration-200 hover:bg-ink/5 hover:text-ink active:scale-95 data-[pressed]:bg-ink data-[pressed]:text-[#fffaf5] max-[720px]:h-7 max-[720px]:px-[9px] max-[720px]:text-[11.5px] max-[380px]:px-[7px]'

interface DressingStageProps {
  image: RasterImage
  subject: string
  pending: boolean
}

export function DressingStage(props: DressingStageProps) {
  let mountEl: HTMLDivElement | undefined
  let canvasEl: HTMLCanvasElement | undefined
  let viewer: SkinViewer | null = null
  let tweenId: number | null = null

  const [viewerReady, setViewerReady] = createSignal(false)
  const [webglError, setWebglError] = createSignal(false)
  const [pose, setPose] = createSignal<Pose>('stand')
  const [cameraView, setCameraView] = createSignal<CameraView | null>('front')
  const selectedView = createMemo<CameraView[]>(() => {
    const view = cameraView()
    return view ? [view] : []
  })

  const cancelTween = () => {
    if (tweenId !== null) {
      cancelAnimationFrame(tweenId)
      tweenId = null
    }
  }

  onSettled(() => {
    if (!canvasEl || !mountEl) return
    const canvas = canvasEl
    const mount = mountEl

    try {
      viewer = new SkinViewer({
        canvas,
        width: Math.max(1, Math.round(mount.clientWidth)),
        height: Math.max(1, Math.round(mount.clientHeight)),
        model: 'auto-detect',
        fov: 48,
        zoom: 0.8,
        pixelRatio: 'match-device',
        enableControls: true,
      })
    } catch (error) {
      console.error('无法启动皮肤预览', error)
      setWebglError(true)
      return
    }

    const activeViewer = viewer
    activeViewer.autoRotate = false
    activeViewer.resetCameraPose()
    setViewerReady(true)
    setCameraView('front')

    const resize = () => {
      if (activeViewer.disposed) return
      const rect = mount.getBoundingClientRect()
      activeViewer.setSize(
        Math.max(1, Math.round(rect.width)),
        Math.max(1, Math.round(rect.height)),
      )
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()

    const handleUserOrbit = () => {
      cancelTween()
      setCameraView(null)
    }
    canvas.addEventListener('pointerdown', handleUserOrbit)
    canvas.addEventListener('wheel', handleUserOrbit, { passive: true })

    // eslint-disable-next-line typescript/consistent-return -- onSettled 的回调允许返回清理函数
    return () => {
      observer.disconnect()
      cancelTween()
      canvas.removeEventListener('pointerdown', handleUserOrbit)
      canvas.removeEventListener('wheel', handleUserOrbit)
      activeViewer.dispose()
      viewer = null
    }
  })

  createEffect(
    () => (viewerReady() ? pose() : null),
    (currentPose) => {
      if (!viewer || !currentPose) return
      if (currentPose === 'stand') {
        viewer.animation = null
        return
      }
      if (currentPose === 'walk') {
        const animation = new WalkingAnimation()
        animation.speed = 0.9
        viewer.animation = animation
        return
      }
      const animation = new WaveAnimation('right')
      animation.speed = 0.85
      viewer.animation = animation
    },
  )

  createEffect(
    () => ({ ready: viewerReady(), image: props.image }),
    ({ ready, image }) => {
      if (!ready || !viewer) return
      viewer.loadSkin(rasterToCanvas(image), { model: 'auto-detect' })
      viewer.render()
    },
  )

  const handlePoseChange = (values: string[]) => {
    const next = values[0]
    if (next === 'stand' || next === 'walk' || next === 'wave') setPose(next)
  }

  const rotateTo = (view: CameraView) => {
    if (!viewer || viewer.disposed) return
    const targetView = CAMERA_VIEWS.find((item) => item.id === view)
    if (!targetView) return

    cancelTween()
    setCameraView(view)

    const activeViewer = viewer
    const target = activeViewer.controls.target
    const camera = activeViewer.camera
    const offsetX = camera.position.x - target.x
    const offsetZ = camera.position.z - target.z
    const radius = Math.hypot(offsetX, offsetZ) || camera.position.distanceTo(target)
    const startAngle = Math.atan2(offsetX, offsetZ)
    const delta = Math.atan2(
      Math.sin(targetView.angle - startAngle),
      Math.cos(targetView.angle - startAngle),
    )
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const placeCamera = (angle: number) => {
      camera.position.set(
        target.x + Math.sin(angle) * radius,
        camera.position.y,
        target.z + Math.cos(angle) * radius,
      )
      camera.lookAt(target)
      activeViewer.controls.update()
      activeViewer.render()
    }

    if (reduceMotion || Math.abs(delta) < 0.001) {
      placeCamera(targetView.angle)
      return
    }

    const startedAt = performance.now()
    const duration = 380
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      placeCamera(startAngle + delta * eased)
      if (progress < 1) {
        tweenId = requestAnimationFrame(step)
      } else {
        tweenId = null
      }
    }
    tweenId = requestAnimationFrame(step)
  }

  const resetCamera = () => {
    if (!viewer || viewer.disposed) return
    cancelTween()
    viewer.resetCameraPose()
    viewer.controls.update()
    viewer.render()
    setCameraView('front')
  }

  return (
    <div
      ref={(el) => {
        mountEl = el
      }}
      class="relative isolate h-full min-h-[620px] overflow-hidden bg-[radial-gradient(120%_82%_at_50%_28%,#fdf7f9_0%,#f8e9ee_48%,#efd9df_100%)] max-[1120px]:h-auto max-[1120px]:min-h-[650px] max-[840px]:h-[540px] max-[840px]:min-h-[540px] max-[720px]:h-[480px] max-[720px]:min-h-[480px]"
    >
      <div class="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <span class="absolute bottom-[78px] left-6 font-latin text-[clamp(64px,7vw,118px)] leading-[0.8] font-[380] italic tracking-[-0.04em] text-[rgba(86,48,69,0.075)] select-none max-[720px]:bottom-[68px] max-[720px]:left-3.5 max-[720px]:text-[64px]">
          {watermark}
        </span>
        <span class="stage-grid absolute -right-[20%] -bottom-[12%] -left-[20%] h-[46%] opacity-80" />
        <span class="absolute bottom-[8%] left-1/2 h-[54px] w-[clamp(190px,38%,300px)] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(58,29,46,0.32)_0%,rgba(58,29,46,0.16)_38%,rgba(58,29,46,0)_72%)] blur-[5px]" />
        <span class="stage-bloom absolute top-[15%] left-[9%] size-[6px] [--unit:6px]" />
        <span class="stage-bloom absolute top-[27%] right-[8%] size-[4px] opacity-75 [--unit:4px]" />
      </div>

      <canvas
        ref={(el) => {
          canvasEl = el
        }}
        class={[
          'absolute inset-0 z-[1] block size-full cursor-grab touch-none outline-none active:cursor-grabbing',
          webglError() && 'invisible',
        ]}
        aria-label={`${props.subject} 的 3D 试穿预览，可拖动旋转与滚轮缩放`}
      >
        3D 试穿预览
      </canvas>

      <Show when={webglError()}>
        <output
          data-name="stage-fallback"
          class="absolute inset-0 z-[2] flex flex-col items-center justify-center gap-2 px-8 pt-8 pb-24 text-center text-ink-soft"
        >
          <strong class="text-[15px]">这台设备暂时无法启动 3D 预览</strong>
          <span class="max-w-[28em] text-[12.5px] leading-[1.7] text-muted">
            合成本身不受影响，仍可在贴图检视中查看像素并下载皮肤。
          </span>
        </output>
      </Show>

      <Show when={props.pending}>
        <output
          data-name="stage-pending"
          class="pointer-events-none absolute top-4 left-1/2 z-[3] inline-flex h-[30px] -translate-x-1/2 items-center gap-[7px] rounded-full bg-ink/80 px-3 text-[11.5px] font-semibold whitespace-nowrap text-[#fffaf5] backdrop-blur-[6px]"
        >
          <span
            class="size-3 animate-spin rounded-full border-[1.6px] border-white/30 border-t-white"
            aria-hidden="true"
          />
          正在换上新的图层
        </output>
      </Show>

      <div class="absolute bottom-5 left-1/2 z-[4] flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-full border border-white/75 bg-card-bright/85 p-[5px] shadow-dock backdrop-blur-[14px] backdrop-saturate-[1.1] max-[1260px]:bottom-4 max-[720px]:bottom-3 max-[720px]:gap-0.5 max-[720px]:p-1">
        <ToggleGroup
          aria-label="动作"
          value={[pose()]}
          deselectable={false}
          onValueChange={handlePoseChange}
          class="flex items-center gap-0.5"
        >
          <For each={POSES}>
            {(item) => (
              <Toggle value={item.id} class={toggleClass}>
                {item.label}
              </Toggle>
            )}
          </For>
        </ToggleGroup>

        <span
          class="mx-1 h-[18px] w-px flex-shrink-0 bg-line-strong max-[720px]:mx-0.5"
          aria-hidden="true"
        />

        <div class="flex items-center gap-0.5">
          <ToggleGroup
            aria-label="视角"
            value={selectedView()}
            deselectable={false}
            onValueChange={(values) => {
              const next = values.at(0)
              if (next) rotateTo(next)
            }}
            class="flex items-center gap-0.5"
          >
            <For each={CAMERA_VIEWS}>
              {(item) => (
                <Toggle value={item.id} class={toggleClass}>
                  {item.label}
                </Toggle>
              )}
            </For>
          </ToggleGroup>
          <Button
            type="button"
            aria-label="重置视角和缩放"
            title="重置视角和缩放"
            onClick={resetCamera}
            class="grid size-[30px] place-items-center rounded-full p-0 text-muted transition-colors duration-200 hover:bg-ink/5 hover:text-ink max-[720px]:size-7"
          >
            <IconRotateCcw class="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
