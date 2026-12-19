import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from '@ui-sdk/solid/tabs'
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js'

import { scaleNearest, type Composition } from '../core/compose'
import { toHexColor, type RasterImage } from '../core/raster'
import { clampPixel, inspectPixel, type PixelPoint } from '../lib/inspector'

type InspectLayer = 'result' | 'skin' | 'cape' | 'diff'

interface LayerMeta {
  readonly id: InspectLayer
  readonly label: string
  readonly caption: string
}

const INSPECT_LAYERS: readonly LayerMeta[] = [
  { id: 'result', label: '成品', caption: '逐像素叠加后的完整皮肤。' },
  { id: 'skin', label: '原皮肤', caption: '未加披肩时的皮肤底图。' },
  { id: 'cape', label: '披肩', caption: '按皮肤尺寸对齐的披肩图层。' },
  { id: 'diff', label: '改动', caption: '高亮改动，色值取自成品。' },
]

const PROBE_HINT = '指向或点按取色 · 方向键移动 · Esc 清除'

interface Cursor extends PixelPoint {
  readonly mode: 'hover' | 'touch' | 'keyboard'
}

function buildDiffPreview(skin: RasterImage, result: RasterImage): RasterImage {
  const data = new Uint8ClampedArray(skin.data.length)
  for (let offset = 0; offset < skin.data.length; offset += 4) {
    const changed =
      skin.data[offset] !== result.data[offset] ||
      skin.data[offset + 1] !== result.data[offset + 1] ||
      skin.data[offset + 2] !== result.data[offset + 2] ||
      skin.data[offset + 3] !== result.data[offset + 3]

    if (changed) {
      data[offset] = result.data[offset]
      data[offset + 1] = result.data[offset + 1]
      data[offset + 2] = result.data[offset + 2]
      data[offset + 3] = result.data[offset + 3]
    } else {
      data[offset] = skin.data[offset]
      data[offset + 1] = skin.data[offset + 1]
      data[offset + 2] = skin.data[offset + 2]
      data[offset + 3] = Math.round(skin.data[offset + 3] * 0.16)
    }
  }
  return { width: skin.width, height: skin.height, data }
}

interface InspectorPanelViewProps {
  layer: LayerMeta
  image: RasterImage
  skin: RasterImage
  result: RasterImage
}

function InspectorPanelView(props: InspectorPanelViewProps) {
  let canvasEl: HTMLCanvasElement | undefined
  const [cursor, setCursor] = createSignal<Cursor | null>(null)

  const probe = createMemo(() => {
    const point = cursor()
    if (!point) return null
    return props.layer.id === 'diff'
      ? inspectPixel(props.result, point, props.skin)
      : inspectPixel(props.image, point)
  })

  createEffect(
    () => props.image,
    (image) => {
      if (!canvasEl) return
      canvasEl.width = image.width
      canvasEl.height = image.height
      canvasEl
        .getContext('2d')
        ?.putImageData(
          new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
          0,
          0,
        )
    },
  )

  const pointAt = (event: PointerEvent) => {
    const rect = canvasEl?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return
    const image = props.image
    const point = clampPixel(
      image,
      ((event.clientX - rect.left) / rect.width) * image.width,
      ((event.clientY - rect.top) / rect.height) * image.height,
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
    setCursor({ ...clampPixel(props.image, x + dx, y + dy), mode: 'keyboard' })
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
        class="checker relative mx-auto w-full border border-ink/10 shadow-pixel [--checker-size:16px] select-none short-desktop:max-w-[var(--preview-width,clamp(164px,calc(100vh-544px),264px))]"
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
              style={`left:${(point().x / props.image.width) * 100}%;top:${(point().y / props.image.height) * 100}%;width:${100 / props.image.width}%;height:${100 / props.image.height}%`}
              aria-hidden="true"
            />
          )}
        </Show>
      </div>

      <output
        class="flex min-h-9 flex-wrap items-center justify-between gap-x-1.5 gap-y-1 rounded-[9px] border border-ink/5 bg-[#f4eee8] px-2 py-1.5 font-mono text-xs text-ink-soft"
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
  skin: RasterImage
  cape: RasterImage
  composition: Composition
  expanded: boolean
}

export function TextureInspector(props: TextureInspectorProps) {
  const layers = createMemo<Record<InspectLayer, RasterImage>>(() => ({
    result: props.composition.image,
    skin: props.skin,
    cape: scaleNearest(props.cape, props.skin.width, props.skin.height),
    diff: buildDiffPreview(props.skin, props.composition.image),
  }))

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

      <Tabs
        defaultValue="result"
        class="flex flex-col gap-[9px] max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px] short-desktop:gap-1.5"
      >
        <TabsList
          aria-label="选择要检视的图层"
          class="relative isolate grid grid-cols-4 gap-[3px] rounded-[11px] border border-ink/5 bg-[#f0e9e2] p-[3px]"
        >
          <For each={INSPECT_LAYERS}>
            {(layer) => (
              <TabsTab
                value={layer.id}
                class="relative z-10 h-[29px] rounded-lg px-1 text-xs font-semibold whitespace-nowrap text-muted transition-colors duration-200 hover:text-ink data-[selected]:text-ink max-[840px]:h-10"
              >
                {layer.label}
              </TabsTab>
            )}
          </For>
          <TabsIndicator class="absolute top-[var(--active-tab-top)] left-[var(--active-tab-left)] z-0 h-[var(--active-tab-height)] w-[var(--active-tab-width)] rounded-lg bg-card-bright opacity-0 shadow-[0_2px_6px_-3px_rgba(52,30,43,0.3),0_0_0_1px_rgba(36,27,34,0.05)] transition-[top,left,width,height,opacity] duration-200 ease-out data-[visible]:opacity-100 data-[activation-direction=none]:transition-none" />
        </TabsList>

        <For each={INSPECT_LAYERS}>
          {(layer) => (
            <TabsPanel value={layer.id}>
              <Show when={layers()} keyed>
                {(images) => (
                  <InspectorPanelView
                    layer={layer}
                    image={images[layer.id]}
                    skin={images.skin}
                    result={images.result}
                  />
                )}
              </Show>
            </TabsPanel>
          )}
        </For>
      </Tabs>
    </aside>
  )
}
