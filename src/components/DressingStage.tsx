import { Button } from '@ui-sdk/solid/button'
import { SkinViewer, WalkingAnimation, WaveAnimation } from 'skinview3d'
import { Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'

import type { PlayerModel } from '../core/contracts'
import type { CapeId } from '../core/official-capes'
import type { CapeGroup } from '../core/presets'
import type { RasterImage } from '../core/raster'

import { createDelayedLoading } from '../hooks/createDelayedLoading'
import { ChoiceToggles } from './ChoiceBar'
import { IconRotateCcw } from './icons'
import { cameraOrbit } from './stage-camera'
import { capeStatusFor, createStageCape, type BackEquipment, type CapeStatus } from './stage-cape'
import { fixFxaaShader } from './stage-fxaa'
import { stageSkinCanvas } from './stage-skin'
import { bindStageGestures } from './stage-touch'
import { observeStage } from './stage-viewport'
import { StageBackdrop } from './StageBackdrop'

type Pose = 'stand' | 'walk' | 'wave'
type CameraView = 'front' | 'back' | 'side'
type Stage = ReturnType<typeof observeStage> & {
  readonly viewer: SkinViewer
  readonly cape: ReturnType<typeof createStageCape>
}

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

export interface StageAppearance {
  model: PlayerModel
  group: CapeGroup
  equipment: BackEquipment
}

interface DressingStageProps extends StageAppearance {
  image: RasterImage
  subject: string
  pending: boolean
  onUnavailable: () => void
}

export function DressingStage(props: DressingStageProps) {
  let mountEl: HTMLDivElement | undefined
  let canvasEl: HTMLCanvasElement | undefined

  const [stage, setStage] = createSignal<Stage | null>(null)
  const [loadedCape, setLoadedCape] = createSignal<CapeId | null>(null)
  const [failedCape, setFailedCape] = createSignal<{
    readonly capeId: CapeId
    readonly equipment: BackEquipment
  } | null>(null)
  const capeStatus = createMemo<CapeStatus>(() =>
    capeStatusFor(props.group, props.equipment, {
      loadedCapeId: loadedCape(),
      failed: failedCape(),
    }),
  )
  let capeTarget: { readonly capeId: CapeId | null; readonly equipment: BackEquipment } = {
    capeId: null,
    equipment: 'none',
  }
  const equipmentName = () => (props.equipment === 'elytra' ? '鞘翅' : '披风')
  const equipmentLabel = () => `${props.group.name}${equipmentName()}`
  const previewPending = () => props.pending || capeStatus() === 'loading'
  const showPending = createDelayedLoading(previewPending)
  const equipmentDescription = () => {
    const status = capeStatus()
    if (status === 'ready') return `穿戴${equipmentLabel()}`
    if (status === 'loading') return `正在加载${equipmentLabel()}`
    if (status === 'failed') return `${equipmentLabel()}加载失败`
    return '无背部装备'
  }
  const previewLabel = () => {
    const model = props.model === 'slim' ? '纤细' : '粗壮'
    return `${props.subject}的 3D 试穿预览，${model}手臂，${equipmentDescription()}。左右方向键旋转，上下方向键缩放，Home 键重置视角。`
  }
  const [pose, setPose] = createSignal<Pose>('stand')
  const [selectedView, setSelectedView] = createSignal<CameraView | null>('front')
  let canRevealEquipment = true
  const setCameraView = (view: CameraView | null) => {
    canRevealEquipment = false
    setSelectedView(view)
  }

  onSettled(() => {
    if (!canvasEl || !mountEl) return
    const canvas = canvasEl
    const mount = mountEl
    let viewer: SkinViewer

    try {
      viewer = new SkinViewer({
        canvas,
        width: Math.max(1, Math.round(mount.clientWidth)),
        height: Math.max(1, Math.round(mount.clientHeight)),
        fov: 48,
        zoom: 0.8,
        pixelRatio: 'match-device',
        enableControls: true,
        renderPaused: true,
      })
    } catch (error) {
      console.error('无法启动皮肤预览', error)
      props.onUnavailable()
      return
    }

    fixFxaaShader(viewer)
    viewer.resetCameraPose()
    viewer.controls.update()
    const viewport = observeStage(viewer, mount)
    const cape = createStageCape(viewer, (status) => {
      const { capeId, equipment } = capeTarget
      if (status === 'ready' && capeId) {
        setLoadedCape(capeId)
        setFailedCape(null)
      } else if (status === 'failed' && capeId) {
        setFailedCape({ capeId, equipment })
      } else if (status === 'loading') {
        setLoadedCape(null)
        setFailedCape(null)
      } else {
        setLoadedCape((current) => (current === capeId ? current : null))
        setFailedCape(null)
      }
      viewport.refresh()
    })
    setStage({ viewer, cape, ...viewport })

    const unbindGestures = bindStageGestures(canvas, () => {
      viewport.setTween(null)
      setCameraView(null)
    })

    // eslint-disable-next-line typescript/consistent-return -- onSettled 的回调允许返回清理函数
    return () => {
      cape.disconnect()
      viewport.disconnect()
      unbindGestures()
      viewer.dispose()
    }
  })

  createEffect(
    () => ({ active: stage(), currentPose: pose() }),
    ({ active, currentPose }) => {
      if (!active) return
      if (currentPose === 'stand') {
        active.viewer.animation = null
      } else {
        const animation =
          currentPose === 'walk' ? new WalkingAnimation() : new WaveAnimation('right')
        animation.speed = currentPose === 'walk' ? 0.9 : 0.85
        active.viewer.animation = animation
      }
      active.refresh()
    },
  )

  createEffect(
    () => ({ active: stage(), image: props.image, model: props.model }),
    ({ active, image, model }, previous) => {
      if (!active) return
      const { viewer } = active
      if (previous?.active !== active || previous.image !== image) {
        try {
          viewer.loadSkin(stageSkinCanvas(image), { model })
        } catch (error) {
          console.error('无法绘制皮肤预览', error)
          queueMicrotask(() => {
            if (!viewer.disposed) props.onUnavailable()
          })
          return
        }
      } else if (previous.model !== model) {
        viewer.playerObject.skin.modelType = model
      } else {
        return
      }
      active.refresh()
    },
  )

  const rotateTo = (view: CameraView, active = stage()) => {
    if (!active || active.viewer.disposed) return
    const targetView = CAMERA_VIEWS.find((item) => item.id === view)
    if (!targetView) return

    setCameraView(view)

    const animate = cameraOrbit(active.viewer).rotateTo({
      angle: targetView.angle,
      reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    })
    active.setTween(animate)
  }

  createEffect(
    () => ({ active: stage(), group: props.group, equipment: props.equipment }),
    ({ active, group, equipment }) => {
      if (!active) return
      const capeId = group.id
      capeTarget = { capeId, equipment }
      active.cape.select(capeId, equipment)
      // 只在初始视角自动转身一次。手动旋转、缩放和重置都保留用户选好的视角。
      if (
        canRevealEquipment &&
        (equipment === 'elytra' || (equipment === 'cape' && !group.styles.length))
      ) {
        rotateTo('back', active)
      }
    },
  )

  const resetCamera = () => {
    const active = stage()
    if (!active || active.viewer.disposed) return
    active.setTween(null)
    active.viewer.resetCameraPose()
    active.viewer.controls.update()
    setCameraView('front')
  }

  const handleCameraKey = (event: KeyboardEvent) => {
    const active = stage()
    if (!active || active.viewer.disposed || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Home') {
      event.preventDefault()
      resetCamera()
      return
    }
    const turn = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const zoom = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!turn && !zoom) return
    event.preventDefault()
    active.setTween(null)
    setCameraView(null)
    const { startAngle, placeCamera } = cameraOrbit(active.viewer)
    placeCamera(startAngle + (turn * Math.PI) / 12, 1.1 ** zoom)
  }

  return (
    <>
      <div class="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <StageBackdrop theme={props.group.id} />
      </div>
      <div
        ref={(el) => {
          mountEl = el
        }}
        class="absolute inset-0 my-auto max-h-[145cqw] max-[840px]:bottom-10 @max-[23rem]:bottom-20"
      >
        <span
          class="pointer-events-none absolute bottom-[12%] left-1/2 h-[clamp(28px,8%,54px)] w-[clamp(144px,42%,300px)] -translate-x-1/2 translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(58,29,46,0.32)_0%,rgba(58,29,46,0.16)_38%,rgba(58,29,46,0)_72%)] blur-[5px]"
          aria-hidden="true"
        />

        <canvas
          ref={(el) => {
            canvasEl = el
          }}
          class="absolute inset-0 z-[1] block size-full cursor-grab touch-pan-y! focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sakura-700 active:cursor-grabbing"
          tabindex={0}
          aria-label={previewLabel()}
          aria-busy={previewPending() ? 'true' : 'false'}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home"
          onKeyDown={handleCameraKey}
        >
          3D 试穿预览
        </canvas>
      </div>

      <Show when={showPending()}>
        <output
          data-name="stage-pending"
          class="loading-feedback pointer-events-none absolute top-4 left-1/2 z-[3] inline-flex h-[30px] -translate-x-1/2 items-center gap-[7px] rounded-full bg-ink/80 px-3 text-xs font-semibold whitespace-nowrap text-[#fffaf5] backdrop-blur-[6px]"
        >
          <span
            class="size-3 rounded-full border-[1.6px] border-white/30 border-t-white motion-safe:animate-spin"
            aria-hidden="true"
          />
          {props.pending ? '正在更新预览' : `正在加载${equipmentName()}`}
        </output>
      </Show>

      <Show when={!props.pending && capeStatus() === 'failed'}>
        <div class="absolute top-3 left-1/2 z-[3] flex -translate-x-1/2 items-center gap-1 rounded-full bg-card-bright pl-3 text-xs whitespace-nowrap text-ink-soft shadow-dock">
          <output>{equipmentName()}加载失败</output>
          <Button
            aria-label={`重试加载${equipmentLabel()}`}
            class="motion-interactive motion-press min-h-9 rounded-full px-3 font-semibold text-sakura-700 hover:bg-sakura-50 max-[840px]:min-h-10"
            onClick={() => {
              canvasEl?.focus({ preventScroll: true })
              const active = stage()
              if (!active) return
              const capeId = props.group.id
              capeTarget = { capeId, equipment: props.equipment }
              active.cape.select(capeId, props.equipment)
            }}
          >
            重试
          </Button>
        </div>
      </Show>

      <div class="absolute bottom-5 left-1/2 z-[4] flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-full border border-white/75 bg-card-bright/85 p-[5px] shadow-dock backdrop-blur-[14px] backdrop-saturate-[1.1] max-[1260px]:bottom-4 max-[840px]:bottom-3 max-[840px]:gap-0.5 max-[840px]:p-1 @max-[23rem]:w-[15.5rem] @max-[23rem]:flex-col @max-[23rem]:items-stretch @max-[23rem]:rounded-[24px]">
        <ChoiceToggles label="动作" items={POSES} value={pose()} onChange={setPose} />

        <span
          class="mx-1 h-[18px] w-px shrink-0 bg-line-strong max-[840px]:mx-0.5 @max-[23rem]:hidden"
          aria-hidden="true"
        />

        <div class="flex items-center gap-0.5">
          <ChoiceToggles
            label="视角"
            items={CAMERA_VIEWS}
            value={selectedView()}
            onChange={rotateTo}
            class="@max-[23rem]:flex-1"
          />
          <Button
            type="button"
            aria-label="重置视角和缩放"
            title="重置视角和缩放"
            onClick={resetCamera}
            class="motion-interactive motion-press grid size-[30px] shrink-0 place-items-center rounded-full p-0 text-muted hover:bg-ink/5 hover:text-ink max-[840px]:size-10"
          >
            <IconRotateCcw class="size-3.5" />
          </Button>
        </div>
      </div>
    </>
  )
}
