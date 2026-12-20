import type { JSX } from '@solidjs/web'

import { For, Loading, Show, createSignal, lazy, onSettled } from 'solid-js'

import type { Composition } from '../core/compose'
import type { Asset, PreviewVersion } from '../model/workspace'
import type { StageAppearance } from './DressingStage'
import type { BackEquipment } from './stage-cape'

import { createDelayedLoading } from '../hooks/createDelayedLoading'
import { ChoiceBar, ChoiceItem } from './ChoiceBar'
import { TextureInspector } from './TextureInspector'

interface StagePanelProps extends StageAppearance {
  skin: Asset
  cape: Asset | null
  onEquipmentChange: (value: BackEquipment) => void
  composition: Composition | null
  previewVersion: PreviewVersion
  onVersionChange: (version: PreviewVersion) => void
  pending: boolean
  mobileGallery?: JSX.Element
  children?: JSX.Element
}

const equipmentDescription = '背部装备仅用于 3D 预览，切换到「背面」可查看穿戴效果。'
const controlClass = 'max-w-full rounded-full border border-ink/5 bg-[#f0e9e2] p-[3px]'
const segmentClass =
  'min-h-7 px-3 max-[840px]:min-h-9 @max-[27rem]:px-2 @min-[16.5rem]:@max-[18.5rem]:px-1 @max-[10rem]:px-1'

function StageLoadFailure(props: { onUnavailable: () => void }) {
  onSettled(() => props.onUnavailable())
  return null
}

const DressingStage = lazy(
  () => import('./DressingStage').catch(() => ({ DressingStage: StageLoadFailure })),
  { export: 'DressingStage' },
)

export const preloadStage = DressingStage.preload

function StageLoading() {
  const visible = createDelayedLoading(() => true)
  return (
    <div class="grid size-full place-items-center" aria-busy="true">
      <Show when={visible()}>
        <output class="loading-feedback text-sm text-muted">正在准备 3D 试穿</output>
      </Show>
    </div>
  )
}

export function StagePanel(props: StagePanelProps) {
  const viewingSkin = () => props.previewVersion === 'skin'
  const previewImage = () =>
    viewingSkin() ? props.skin.image : (props.composition?.image ?? props.skin.image)
  const [unavailable, setUnavailable] = createSignal(false)

  // 移动端先导出再检视，DOM 顺序也跟随布局，保证 Tab 键顺序一致。
  const narrow = window.matchMedia('(width < 840px)')
  const [stacked, setStacked] = createSignal(narrow.matches)
  const expandInspector = () => unavailable() && !stacked()

  onSettled(() => {
    const update = () => setStacked(narrow.matches)
    narrow.addEventListener('change', update)
    return () => narrow.removeEventListener('change', update)
  })

  return (
    <section
      class="col-start-2 row-start-1 flex min-h-0 flex-col self-stretch overflow-hidden rounded-[22px] border border-line bg-card shadow-card animate-card-in stacked:col-start-auto stacked:row-start-auto max-[720px]:rounded-[18px]"
      aria-label="试穿、贴图检视与导出"
    >
      <Show
        when={!unavailable()}
        fallback={
          <output
            data-name="stage-fallback"
            class="border-b border-line bg-sakura-50 px-5 py-4 text-[13px] leading-relaxed text-ink-soft"
          >
            暂时无法启动 3D 预览。你仍可检视贴图{props.cape ? '并下载合成的皮肤。' : '。'}
          </output>
        }
      >
        <header class="@container flex min-h-[62px] shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-line bg-card-bright px-[22px] py-[5px] max-[1260px]:px-[18px] max-[720px]:min-h-14 max-[720px]:gap-x-2 max-[720px]:px-4 max-[360px]:px-3 short-desktop:min-h-[52px]">
          <h2 class="m-0 text-sm font-bold tracking-[0.02em] whitespace-nowrap text-ink">
            3D 试穿
          </h2>

          <ChoiceBar
            label="试穿版本"
            variant="pill"
            value={props.previewVersion}
            onChange={props.onVersionChange}
            class={`${controlClass} inline-flex @max-[16.5rem]:ml-auto @max-[11rem]:w-full`}
          >
            <ChoiceItem value="skin" class={`${segmentClass} flex-auto`}>
              原皮肤
            </ChoiceItem>
            <ChoiceItem value="result" class={`${segmentClass} flex-auto`}>
              {props.cape ? '成品' : '试穿'}
            </ChoiceItem>
          </ChoiceBar>

          <span class="text-xs whitespace-nowrap text-muted max-[720px]:hidden @max-[36rem]:hidden">
            拖动旋转 · 滚轮缩放
          </span>

          <div
            class="ml-auto flex max-w-full items-center gap-2 inert:invisible @max-[16.5rem]:w-full"
            inert={viewingSkin()}
          >
            <span class="text-xs font-semibold whitespace-nowrap text-ink-soft @max-[27rem]:hidden">
              背部装备
            </span>
            <ChoiceBar
              label="背部装备"
              description={equipmentDescription}
              variant="pill"
              value={props.equipment}
              onChange={props.onEquipmentChange}
              class={`${controlClass} grid flex-auto grid-cols-3`}
            >
              <ChoiceItem value="none" class={segmentClass}>
                无
              </ChoiceItem>
              <ChoiceItem value="cape" class={segmentClass}>
                披风
              </ChoiceItem>
              <ChoiceItem value="elytra" class={segmentClass}>
                鞘翅
              </ChoiceItem>
            </ChoiceBar>
          </div>
        </header>
      </Show>

      <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_304px] max-[1260px]:grid-cols-[minmax(0,1fr)_296px] max-[840px]:grid-cols-1">
        <Show when={!unavailable()}>
          <div class="relative isolate @container min-w-0 overflow-hidden max-[840px]:h-[480px] max-[720px]:h-[400px] max-[420px]:h-[440px]">
            <Loading fallback={<StageLoading />}>
              <DressingStage
                image={previewImage()}
                model={props.model}
                group={props.group}
                equipment={viewingSkin() ? 'none' : props.equipment}
                subject={
                  viewingSkin() || !props.cape
                    ? `未加披肩的${props.skin.label}`
                    : '叠加披肩后的成品皮肤'
                }
                pending={props.pending && !viewingSkin()}
                onUnavailable={() => setUnavailable(true)}
              />
            </Loading>
          </div>
        </Show>

        {props.mobileGallery}

        <div
          class={
            expandInspector()
              ? 'contents'
              : 'flex min-w-0 flex-col border-l border-line bg-card max-[840px]:border-t max-[840px]:border-l-0'
          }
        >
          <For each={stacked() ? ['export', 'inspector'] : ['inspector', 'export']}>
            {(panel) =>
              panel === 'export' ? (
                <div
                  class={
                    expandInspector()
                      ? 'border-l border-line bg-[#f8f3ed] pt-1'
                      : 'mt-auto border-t border-dashed border-line-strong max-[840px]:border-0'
                  }
                >
                  {props.children}
                </div>
              ) : (
                <TextureInspector
                  skin={props.skin.image}
                  cape={props.cape?.image ?? null}
                  composition={props.composition}
                  expanded={expandInspector()}
                />
              )
            }
          </For>
        </div>
      </div>
    </section>
  )
}
