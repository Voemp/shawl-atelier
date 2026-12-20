import { Tabs, TabsPanel } from '@ui-sdk/solid/tabs'
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js'

import type { Composition } from '../core/compose'

import { toHexColor, type RasterImage } from '../core/raster'
import { rasterToCanvas } from '../lib/dom'
import {
  clampPixel,
  inspectorImage,
  inspectPixel,
  retainInspectorImages,
  sameCursor,
  type InspectLayer,
  type InspectorCursor,
  type InspectorImageCache,
  type InspectorSources,
} from '../lib/inspector'
import { ChoiceTabs } from './ChoiceBar'

interface LayerMeta {
  readonly id: InspectLayer
  readonly label: string
  readonly caption: string
}

const SKIN_LAYER: LayerMeta = { id: 'skin', label: '原皮肤', caption: '未加披肩时的皮肤底图。' }
const INSPECT_LAYERS: readonly LayerMeta[] = [
  { id: 'result', label: '成品', caption: '逐像素叠加后的完整皮肤。' },
  SKIN_LAYER,
  { id: 'cape', label: '披肩', caption: '按皮肤尺寸对齐的披肩图层。' },
  { id: 'diff', label: '改动', caption: '高亮改动，色值取自成品。' },
]

const PROBE_HINT = '指向或点按取色 · 方向键移动 · Esc 清除'

interface InspectorPanelViewProps {
  readonly layer: LayerMeta
  readonly skin: RasterImage
  readonly result: RasterImage
  readonly image: RasterImage
}

function InspectorPanelView(props: InspectorPanelViewProps) {
  let canvasEl: HTMLCanvasElement | undefined
  const image = createMemo(() => props.image)
  const result = createMemo(() => props.result)
  const [cursor, setCursor] = createSignal<InspectorCursor | null>(
    () => {
      // 任一素材更换都会生成新的成品，即使新旧尺寸相同也要清除探针。
      result()
      return null
    },
    { equals: sameCursor },
  )

  const probe = createMemo(() => {
    const point = cursor()
    if (!point) return null
    return props.layer.id === 'diff'
      ? inspectPixel(result(), point, props.skin)
      : inspectPixel(image(), point)
  })

  createEffect(image, (current) => {
    if (!canvasEl) return
    try {
      rasterToCanvas(current, canvasEl)
      canvasEl.hidden = false
    } catch {
      canvasEl.hidden = true
    }
  })

  const pointAt = (event: PointerEvent) => {
    const rect = canvasEl?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return
    const current = image()
    const point = clampPixel(
      current,
      ((event.clientX - rect.left) / rect.width) * current.width,
      ((event.clientY - rect.top) / rect.height) * current.height,
    )
    setCursor({ ...point, mode: event.pointerType === 'touch' ? 'touch' : 'hover' })
  }

  const handleKey = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    if (event.key === 'Escape') {
      setCursor(null)
      return
    }
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!dx && !dy) return
    event.preventDefault()
    const { x, y } = probe() ?? { x: 0, y: 0 }
    setCursor({ ...clampPixel(image(), x + dx, y + dy), mode: 'keyboard' })
  }

  return (
    <div class="flex flex-col gap-[9px] short-desktop:gap-1.5">
      <p
        data-name="inspector-caption"
        class="m-0 flex min-h-5 items-center justify-between gap-1.5 text-xs leading-5 text-muted"
      >
        {props.layer.caption}
        <Show when={probe()?.changed}>
          <span class="shrink-0 rounded-full bg-sakura-100 px-1.5 text-xs font-semibold leading-5 text-sakura-700">
            已改动
          </span>
        </Show>
      </p>

      <div
        class="peer checker relative mx-auto w-full border border-ink/10 shadow-pixel [--checker-size:16px] select-none has-[canvas[hidden]]:hidden short-desktop:max-w-[var(--preview-width,clamp(164px,calc(100vh-544px),264px))]"
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch' && cursor()?.mode === 'hover') setCursor(null)
        }}
      >
        <canvas
          ref={(el) => {
            canvasEl = el
          }}
          class="block aspect-square w-full cursor-crosshair touch-manipulation [image-rendering:pixelated] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sakura-700"
          tabindex={0}
          aria-label={`${props.layer.label}图层预览，${PROBE_HINT}`}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Escape"
          onKeyDown={handleKey}
          onFocus={(event) => {
            if (!cursor() && event.currentTarget.matches(':focus-visible')) {
              setCursor({ x: 0, y: 0, mode: 'keyboard' })
            }
          }}
          onBlur={() => {
            if (cursor()?.mode === 'keyboard') setCursor(null)
          }}
          onPointerMove={(event) => {
            if (event.pointerType !== 'touch') pointAt(event)
          }}
          onPointerDown={pointAt}
        >
          {props.layer.label}图层预览
        </canvas>

        <Show when={probe()}>
          {(point) => (
            <span
              class="pointer-events-none absolute shadow-[0_0_0_3px_var(--color-ink)] outline outline-offset-1 outline-white"
              style={`left:${(point().x / image().width) * 100}%;top:${(point().y / image().height) * 100}%;width:${100 / image().width}%;height:${100 / image().height}%`}
              aria-hidden="true"
            />
          )}
        </Show>
      </div>

      <output
        class="hidden rounded-[9px] bg-[#f4eee8] px-2 py-1.5 text-center text-xs leading-6 text-ink-soft peer-has-[canvas[hidden]]:block"
        aria-label="贴图检视提示"
      >
        暂时无法显示贴图。
      </output>
      <output
        class="flex min-h-9 flex-wrap items-center justify-between gap-x-1.5 gap-y-1 rounded-[9px] border border-ink/5 bg-[#f4eee8] px-2 py-1.5 font-mono text-xs text-ink-soft peer-has-[canvas[hidden]]:hidden"
        aria-label="像素探针"
        aria-live={cursor()?.mode === 'hover' ? 'off' : 'polite'}
        aria-atomic="true"
      >
        <Show
          when={probe()}
          fallback={<span class="w-full text-center font-sans text-muted">{PROBE_HINT}</span>}
        >
          {(current) => (
            <>
              <span class="flex gap-2 whitespace-nowrap">
                <span>x {current().x}</span>
                <span>y {current().y}</span>
              </span>
              <span class="flex items-center gap-1">
                <span class="checker block size-[15px] flex-shrink-0 overflow-hidden rounded-[4px] border border-ink/10 [--checker-size:6px]">
                  <Show when={current().pixel[3] > 0}>
                    <span
                      class="block size-full"
                      style={`background:${toHexColor(current().pixel)};opacity:${current().pixel[3] / 255}`}
                    />
                  </Show>
                </span>
                <span class="font-semibold tracking-[0.01em] text-ink">
                  {toHexColor(current().pixel)}
                </span>
              </span>
              <span class="whitespace-nowrap" title="不透明度">
                {current().pixel[3] === 0
                  ? '透明'
                  : `A ${Math.round((current().pixel[3] / 255) * 1000) / 10}%`}
              </span>
            </>
          )}
        </Show>
      </output>
    </div>
  )
}

interface TextureInspectorProps {
  readonly skin: RasterImage
  readonly cape: RasterImage | null
  readonly composition: Composition | null
  readonly expanded: boolean
}

export function TextureInspector(props: TextureInspectorProps) {
  // 检视器持有可复用的预览。移除披肩时连同旧图层缓存一起释放。
  const sources = createMemo<(InspectorSources & { cache: InspectorImageCache }) | null>(
    (previous) => {
      if (!props.cape || !props.composition) return null
      const current = { skin: props.skin, cape: props.cape, result: props.composition.image }
      return { ...current, cache: retainInspectorImages(current, previous?.cache) }
    },
  )

  return (
    <aside
      class={[
        'mx-auto flex w-full min-w-0 flex-col gap-[9px] bg-card px-5 pt-[18px] pb-2.5 max-[1260px]:px-[18px] max-[840px]:border-t max-[840px]:border-line max-[840px]:p-4 short-desktop:gap-1.5 short-desktop:pt-3 short-desktop:pb-2',
        props.expanded && 'max-w-[clamp(320px,calc(100vh-248px),554px)] [--preview-width:100%]',
      ]}
      aria-labelledby="inspector-title"
    >
      <div class="flex items-baseline justify-between gap-2.5 max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px]">
        <h2 id="inspector-title" class="m-0 text-sm font-bold text-ink">
          贴图检视
        </h2>
        <span class="font-mono text-xs text-muted">
          {props.skin.width} × {props.skin.height}
        </span>
      </div>

      <Show
        when={sources()}
        fallback={
          <div class="flex flex-col gap-[9px] max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px] short-desktop:gap-1.5">
            <span class="flex h-[37px] items-center text-xs font-semibold text-ink-soft max-[840px]:h-12">
              原皮肤
            </span>
            <InspectorPanelView
              layer={SKIN_LAYER}
              skin={props.skin}
              result={props.skin}
              image={props.skin}
            />
          </div>
        }
      >
        {(current) => (
          <Tabs
            defaultValue="result"
            class="flex flex-col gap-[9px] max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px] short-desktop:gap-1.5"
          >
            <ChoiceTabs label="选择要检视的图层" items={INSPECT_LAYERS} />

            <For each={INSPECT_LAYERS}>
              {(layer) => (
                <TabsPanel value={layer.id}>
                  {(state) => (
                    <Show when={state.selected}>
                      <InspectorPanelView
                        layer={layer}
                        image={inspectorImage(layer.id, current(), current().cache)}
                        skin={props.skin}
                        result={current().result}
                      />
                    </Show>
                  )}
                </TabsPanel>
              )}
            </For>
          </Tabs>
        )}
      </Show>
    </aside>
  )
}
