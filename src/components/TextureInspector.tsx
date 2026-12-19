import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from '@ui-sdk/solid/tabs';
import { scaleNearest, type Composition } from '../core/compose';
import { readPixel, toHexColor, type RasterImage } from '../core/raster';

type InspectLayer = 'result' | 'skin' | 'cape' | 'diff';

interface LayerMeta {
  readonly id: InspectLayer;
  readonly label: string;
  readonly caption: string;
}

const INSPECT_LAYERS: readonly LayerMeta[] = [
  { id: 'result', label: '成品', caption: '逐像素叠加后的完整皮肤。' },
  { id: 'skin', label: '原皮肤', caption: '未加披肩时的皮肤底图。' },
  { id: 'cape', label: '披肩', caption: '透明底图层，只有带颜色的像素会叠加。' },
  { id: 'diff', label: '改动', caption: '高亮实际变化的像素，其余区域淡化。' },
];

const CANVAS_SIZE = 512;

function buildDiffPreview(skin: RasterImage, result: RasterImage): RasterImage {
  const data = new Uint8ClampedArray(skin.data.length);
  for (let offset = 0; offset < skin.data.length; offset += 4) {
    const changed =
      skin.data[offset] !== result.data[offset] ||
      skin.data[offset + 1] !== result.data[offset + 1] ||
      skin.data[offset + 2] !== result.data[offset + 2] ||
      skin.data[offset + 3] !== result.data[offset + 3];

    if (changed) {
      data[offset] = result.data[offset];
      data[offset + 1] = result.data[offset + 1];
      data[offset + 2] = result.data[offset + 2];
      data[offset + 3] = result.data[offset + 3];
    } else {
      data[offset] = skin.data[offset];
      data[offset + 1] = skin.data[offset + 1];
      data[offset + 2] = skin.data[offset + 2];
      data[offset + 3] = Math.round(skin.data[offset + 3] * 0.16);
    }
  }
  return { width: skin.width, height: skin.height, data };
}

function pixelChanged(skin: RasterImage, result: RasterImage, x: number, y: number): boolean {
  const offset = (y * skin.width + x) * 4;
  return (
    skin.data[offset] !== result.data[offset] ||
    skin.data[offset + 1] !== result.data[offset + 1] ||
    skin.data[offset + 2] !== result.data[offset + 2] ||
    skin.data[offset + 3] !== result.data[offset + 3]
  );
}

interface InspectorPanelViewProps {
  layer: LayerMeta;
  image: RasterImage;
  skin: RasterImage;
  result: RasterImage;
}

function InspectorPanelView(props: InspectorPanelViewProps) {
  let canvasEl: HTMLCanvasElement | undefined;
  const [hover, setHover] = createSignal<{ x: number; y: number } | null>(null);

  const probe = createMemo(() => {
    const point = hover();
    if (!point) return null;
    const source = props.layer.id === 'diff' ? props.result : props.image;
    const pixel = readPixel(source, point.x, point.y);
    const changed =
      props.layer.id === 'diff' ? pixelChanged(props.skin, props.result, point.x, point.y) : false;
    return { x: point.x, y: point.y, pixel, changed };
  });

  createEffect(
    () => props.image,
    (image) => {
      if (!canvasEl) return;
      const context = canvasEl.getContext('2d');
      if (!context) return;

      const buffer = document.createElement('canvas');
      buffer.width = image.width;
      buffer.height = image.height;
      const bufferContext = buffer.getContext('2d');
      if (!bufferContext) return;
      bufferContext.putImageData(
        new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
        0,
        0,
      );

      context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      context.imageSmoothingEnabled = false;
      context.drawImage(buffer, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    },
  );

  const locatePixel = (clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const relativeX = Math.min(0.999999, Math.max(0, (clientX - rect.left) / rect.width));
    const relativeY = Math.min(0.999999, Math.max(0, (clientY - rect.top) / rect.height));
    return {
      x: Math.min(props.image.width - 1, Math.floor(relativeX * props.image.width)),
      y: Math.min(props.image.height - 1, Math.floor(relativeY * props.image.height)),
    };
  };

  return (
    <div class="flex flex-col gap-[9px]">
      <p
        data-name="inspector-caption"
        class="m-0 flex min-h-[19px] flex-wrap items-center gap-1.5 text-[11.5px] leading-[1.55] text-muted"
      >
        {props.layer.caption}
        <Show when={probe()?.changed}>
          <span class="inline-flex h-[18px] items-center rounded-full bg-sakura-100 px-1.5 text-[10px] font-bold tracking-[0.02em] text-sakura-700">
            已改动
          </span>
        </Show>
      </p>

      <div
        class="checker relative overflow-hidden rounded-[14px] border border-ink/10 shadow-pixel [--checker-size:16px] select-none"
        onPointerLeave={() => setHover(null)}
      >
        <canvas
          ref={(el) => {
            canvasEl = el;
          }}
          class="block aspect-square w-full cursor-crosshair touch-manipulation [image-rendering:pixelated]"
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          aria-label={`${props.layer.label}图层预览，指向画布可查看像素颜色`}
          onPointerMove={(event) => {
            if (event.pointerType === 'touch') return;
            setHover(locatePixel(event.clientX, event.clientY, event.currentTarget));
          }}
          onPointerDown={(event) => {
            setHover(locatePixel(event.clientX, event.clientY, event.currentTarget));
          }}
        >
          {props.layer.label}图层预览
        </canvas>

        <Show when={hover()}>
          {(point) => (
            <span
              class="pointer-events-none absolute box-border border-[1.5px] border-white/95 bg-white/15 outline-[1.5px] outline-ink/80 [outline-offset:-2px]"
              style={`left:${(point().x / props.image.width) * 100}%;top:${(point().y / props.image.height) * 100}%;width:${100 / props.image.width}%;height:${100 / props.image.height}%`}
              aria-hidden="true"
            />
          )}
        </Show>
      </div>

      <div
        class="flex h-[30px] items-center gap-2.5 overflow-hidden rounded-[9px] border border-ink/5 bg-[#f4eee8] px-2.5 font-mono text-[10.5px] whitespace-nowrap text-ink-soft"
        aria-label="像素探针"
      >
        <Show
          when={probe()}
          fallback={
            <span class="w-full text-center font-sans text-[11px] tracking-[0.01em] text-muted">
              指向贴图，查看像素坐标与颜色
            </span>
          }
        >
          {(current) => (
            <>
              <span class="flex-shrink-0 text-muted">
                x {current().x} · y {current().y}
              </span>
              <span class="flex min-w-0 flex-1 items-center gap-1.5">
                <span class="checker block size-[15px] flex-shrink-0 overflow-hidden rounded-[4px] border border-ink/10 [--checker-size:6px]">
                  <Show when={current().pixel[3] > 0}>
                    <span
                      class="block size-full"
                      style={`background:${toHexColor(current().pixel)};opacity:${Math.max(0.18, current().pixel[3] / 255)}`}
                    />
                  </Show>
                </span>
                <span class="font-semibold tracking-[0.01em] text-ink">
                  {current().pixel[3] === 0 ? '透明' : toHexColor(current().pixel)}
                </span>
              </span>
              <span class="flex-shrink-0 text-muted">
                A {Math.round((current().pixel[3] / 255) * 100)}%
              </span>
            </>
          )}
        </Show>
      </div>
    </div>
  );
}

interface TextureInspectorProps {
  skin: RasterImage;
  cape: RasterImage;
  composition: Composition;
}

export function TextureInspector(props: TextureInspectorProps) {
  const layers = createMemo<Record<InspectLayer, RasterImage>>(() => ({
    result: props.composition.image,
    skin: props.skin,
    cape: scaleNearest(props.cape, props.skin.width, props.skin.height),
    diff: buildDiffPreview(props.skin, props.composition.image),
  }));

  return (
    <aside
      class="flex flex-col gap-[9px] bg-card px-5 pt-[18px] pb-2.5 max-[1260px]:px-[18px] max-[1260px]:pb-2.5 max-[840px]:px-5 max-[840px]:pt-[18px] max-[840px]:pb-2.5 max-[720px]:px-4 max-[720px]:pt-[15px] max-[720px]:pb-2.5"
      aria-labelledby="inspector-title"
    >
      <div class="flex items-baseline justify-between gap-2.5">
        <h2 id="inspector-title" class="m-0 text-sm font-bold text-ink">
          贴图检视
        </h2>
        <span class="font-mono text-[10.5px] text-muted">
          {props.skin.width} × {props.skin.height}
        </span>
      </div>

      <Tabs
        defaultValue="result"
        class="flex flex-col gap-[9px] max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px]"
      >
        <TabsList
          aria-label="选择要检视的图层"
          class="relative isolate grid grid-cols-4 gap-[3px] rounded-[11px] border border-ink/5 bg-[#f0e9e2] p-[3px]"
        >
          <For each={INSPECT_LAYERS}>
            {(layer) => (
              <TabsTab
                value={layer.id}
                class="relative z-10 h-[29px] rounded-lg px-1 text-xs font-semibold whitespace-nowrap text-muted transition-colors duration-200 hover:text-ink data-[selected]:text-ink"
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
              <InspectorPanelView
                layer={layer}
                image={layers()[layer.id]}
                skin={props.skin}
                result={props.composition.image}
              />
            </TabsPanel>
          )}
        </For>
      </Tabs>
    </aside>
  );
}
