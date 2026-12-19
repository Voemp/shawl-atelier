import { Button } from '@ui-sdk/solid/button'
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { SkinViewer, WalkingAnimation, WaveAnimation } from 'skinview3d'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'

import type { PlayerModel } from '../core/contracts'
import type { CapeId } from '../core/official-capes'
import type { RasterImage } from '../core/raster'

import { IconRotateCcw } from './icons'
import { loadStageCape, type CapeStatus } from './stage-cape'
import { stageSkinCanvas } from './stage-skin'
import { observeStage } from './stage-viewport'
import { StageBackdrop } from './StageBackdrop'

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
  'h-[30px] rounded-full px-2.5 text-xs font-semibold whitespace-nowrap text-ink-soft transition-[background-color,color,transform] duration-200 hover:bg-ink/5 hover:text-ink active:scale-95 data-[pressed]:bg-ink data-[pressed]:text-[#fffaf5] max-[840px]:h-10 @max-[368px]:flex-1'

export interface StageAppearance {
  model: PlayerModel
  capeUrl: string | null
  capeName: string | null
  theme: CapeId | 'neutral'
}

interface DressingStageProps extends StageAppearance {
  image: RasterImage
  subject: string
  pending: boolean
  onUnavailable: () => void
}

function cameraOrbit(activeViewer: SkinViewer) {
  const target = activeViewer.controls.target
  const camera = activeViewer.camera
  const offsetX = camera.position.x - target.x
  const offsetY = camera.position.y - target.y
  const offsetZ = camera.position.z - target.z
  const radius = Math.hypot(offsetX, offsetZ) || camera.position.distanceTo(target)
  const startAngle = Math.atan2(offsetX, offsetZ)

  const placeCamera = (angle: number, scale = 1) => {
    camera.position.set(
      target.x + Math.sin(angle) * radius * scale,
      target.y + offsetY * scale,
      target.z + Math.cos(angle) * radius * scale,
    )
    camera.lookAt(target)
    activeViewer.controls.update()
    activeViewer.render()
  }
  return { startAngle, placeCamera }
}

export function DressingStage(props: DressingStageProps) {
  let mountEl: HTMLDivElement | undefined
  let canvasEl: HTMLCanvasElement | undefined
  let viewer: SkinViewer | null = null
  let tweenId: number | null = null

  const [viewerReady, setViewerReady] = createSignal(false)
  const [capeRetry, setCapeRetry] = createSignal(0)
  const capeUrl = createMemo(() => (viewerReady() ? props.capeUrl : null))
  const [capeStatus, setCapeStatus] = createSignal<CapeStatus>(() =>
    capeUrl() ? 'loading' : 'hidden',
  )
  const capeLabel = () => `${props.capeName ?? ''}披风`
  const previewPending = () => props.pending || capeStatus() === 'loading'
  const previewLabel = () => {
    const model = props.model === 'slim' ? '纤细' : '粗壮'
    const cape = capeStatus() === 'ready' ? `穿戴${capeLabel()}` : '无披风'
    return `${props.subject}的 3D 试穿预览，${model}手臂，${cape}。左右方向键旋转，上下方向键缩放，Home 键重置视角。`
  }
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
        fov: 48,
        zoom: 0.8,
        pixelRatio: 'match-device',
        enableControls: true,
      })
    } catch (error) {
      console.error('无法启动皮肤预览', error)
      props.onUnavailable()
      return
    }

    const activeViewer = viewer
    activeViewer.autoRotate = false
    activeViewer.resetCameraPose()
    setViewerReady(true)
    setCameraView('front')

    const stopObserving = observeStage(activeViewer, mount)

    const handleUserOrbit = () => {
      cancelTween()
      setCameraView(null)
    }
    canvas.addEventListener('pointerdown', handleUserOrbit)
    canvas.addEventListener('wheel', handleUserOrbit, { passive: true })

    // eslint-disable-next-line typescript/consistent-return -- onSettled 的回调允许返回清理函数
    return () => {
      stopObserving()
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
    () => ({ url: capeUrl(), retry: capeRetry() }),
    ({ url }) => (viewer ? loadStageCape(viewer, url, setCapeStatus) : undefined),
  )

  createEffect(
    () => ({ ready: viewerReady(), image: props.image, model: props.model }),
    ({ ready, image, model }, previous) => {
      if (!ready || !viewer) return
      if (!previous?.ready || previous.image !== image) {
        viewer.loadSkin(stageSkinCanvas(image), { model })
      } else if (previous.model !== model) {
        viewer.playerObject.skin.modelType = model
      }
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

    const { startAngle, placeCamera } = cameraOrbit(viewer)
    const delta = Math.atan2(
      Math.sin(targetView.angle - startAngle),
      Math.cos(targetView.angle - startAngle),
    )
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reduceMotion || Math.abs(delta) < 0.001) {
      placeCamera(targetView.angle)
      return
    }

    const startedAt = performance.now()
    const duration = 220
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

  const handleCameraKey = (event: KeyboardEvent) => {
    if (!viewer || viewer.disposed || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Home') {
      event.preventDefault()
      resetCamera()
      return
    }
    const turn = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const zoom = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!turn && !zoom) return
    event.preventDefault()
    cancelTween()
    setCameraView(null)
    const { startAngle, placeCamera } = cameraOrbit(viewer)
    placeCamera(startAngle + (turn * Math.PI) / 12, 1.1 ** zoom)
  }

  return (
    <div class="relative isolate @container min-w-0 overflow-hidden max-[840px]:h-[480px] max-[720px]:h-[400px] max-[420px]:h-[440px]">
      <div class="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <StageBackdrop theme={props.theme} />
      </div>
      <div
        ref={(el) => {
          mountEl = el
        }}
        class="absolute inset-0 my-auto max-h-[145cqw] max-[840px]:bottom-10 @max-[368px]:bottom-20"
      >
        <span
          class="pointer-events-none absolute bottom-[12%] left-1/2 h-[clamp(28px,8%,54px)] w-[clamp(144px,42%,300px)] -translate-x-1/2 translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(58,29,46,0.32)_0%,rgba(58,29,46,0.16)_38%,rgba(58,29,46,0)_72%)] blur-[5px]"
          aria-hidden="true"
        />

        <canvas
          ref={(el) => {
            canvasEl = el
          }}
          class="absolute inset-0 z-[1] block size-full cursor-grab touch-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sakura-700 active:cursor-grabbing"
          tabindex={0}
          aria-label={previewLabel()}
          aria-busy={previewPending() ? 'true' : 'false'}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home"
          onKeyDown={handleCameraKey}
        >
          3D 试穿预览
        </canvas>
      </div>

      <Show when={previewPending()}>
        <output
          data-name="stage-pending"
          class="pointer-events-none absolute top-4 left-1/2 z-[3] inline-flex h-[30px] -translate-x-1/2 items-center gap-[7px] rounded-full bg-ink/80 px-3 text-xs font-semibold whitespace-nowrap text-[#fffaf5] backdrop-blur-[6px]"
        >
          <span
            class="size-3 animate-spin rounded-full border-[1.6px] border-white/30 border-t-white"
            aria-hidden="true"
          />
          {props.pending ? '正在更新预览' : '正在加载披风'}
        </output>
      </Show>

      <Show when={!props.pending && capeStatus() === 'failed'}>
        <div class="absolute top-3 left-1/2 z-[3] flex -translate-x-1/2 items-center gap-1 rounded-full bg-card-bright pl-3 text-xs whitespace-nowrap text-ink-soft shadow-dock">
          <output>披风加载失败</output>
          <Button
            aria-label={`重试加载${capeLabel()}`}
            class="min-h-9 rounded-full px-3 font-semibold text-sakura-700 hover:bg-sakura-50 max-[840px]:min-h-10"
            onClick={() => {
              canvasEl?.focus({ preventScroll: true })
              setCapeStatus('loading')
              setCapeRetry((attempt) => attempt + 1)
            }}
          >
            重试
          </Button>
        </div>
      </Show>

      <div class="absolute bottom-5 left-1/2 z-[4] flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-full border border-white/75 bg-card-bright/85 p-[5px] shadow-dock backdrop-blur-[14px] backdrop-saturate-[1.1] max-[1260px]:bottom-4 max-[840px]:bottom-3 max-[840px]:gap-0.5 max-[840px]:p-1 @max-[368px]:w-[248px] @max-[368px]:flex-col @max-[368px]:items-stretch @max-[368px]:rounded-[24px]">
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
          class="mx-1 h-[18px] w-px shrink-0 bg-line-strong max-[840px]:mx-0.5 @max-[368px]:hidden"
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
            class="flex items-center gap-0.5 @max-[368px]:flex-1"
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
            class="grid size-[30px] shrink-0 place-items-center rounded-full p-0 text-muted transition-colors duration-200 hover:bg-ink/5 hover:text-ink max-[840px]:size-10"
          >
            <IconRotateCcw class="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
