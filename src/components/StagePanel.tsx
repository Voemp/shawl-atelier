import type { JSX } from '@solidjs/web'

import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/solid/segmented-control'
import { For, Show, createSignal, onSettled } from 'solid-js'

import type { Composition } from '../core/compose'
import type { Asset, PreviewVersion } from '../model/workspace'
import type { BackEquipment } from './stage-cape'

import { DressingStage, type StageAppearance } from './DressingStage'
import { TextureInspector } from './TextureInspector'

interface StagePanelProps extends StageAppearance {
  skin: Asset
  cape: Asset
  onEquipmentChange: (value: BackEquipment) => void
  composition: Composition
  previewVersion: PreviewVersion
  onVersionChange: (version: PreviewVersion) => void
  pending: boolean
  mobileGallery?: JSX.Element
  children?: JSX.Element
}

const equipmentDescription = '背部装备仅用于 3D 预览，切换到「背面」可查看穿戴效果。'
const controlClass = 'max-w-full rounded-full border border-ink/5 bg-[#f0e9e2] p-[3px]'
const segmentClass =
  'min-h-7 cursor-pointer rounded-full px-3 text-xs font-semibold whitespace-nowrap text-muted hover:text-ink data-[checked]:text-card-bright data-[checked]:shadow-[0_4px_10px_-6px_rgba(36,27,34,0.5)] max-[840px]:min-h-9 @max-[27rem]:px-2 @max-[10rem]:px-1'
const versionClass = `${segmentClass} flex-auto data-[checked]:bg-ink`
const equipmentClass = `${segmentClass} data-[checked]:bg-sakura-700`

export function StagePanel(props: StagePanelProps) {
  const viewingSkin = () => props.previewVersion === 'skin'
  const previewImage = () => (viewingSkin() ? props.skin.image : props.composition.image)
  const canEquip = () => !viewingSkin() && Boolean(props.group)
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
            这台设备暂时无法启动 3D 预览。你仍可下载合成的皮肤。
          </output>
        }
      >
        <header class="@container flex min-h-[62px] shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-line bg-card-bright px-[22px] py-[5px] max-[1260px]:px-[18px] max-[720px]:min-h-14 max-[720px]:gap-x-2 max-[720px]:px-4 max-[360px]:px-3 short-desktop:min-h-[52px]">
          <h2 class="m-0 text-sm font-bold tracking-[0.02em] whitespace-nowrap text-ink">
            3D 试穿
          </h2>

          <SegmentedControl
            aria-label="试穿版本"
            value={props.previewVersion}
            onValueChange={(value) => {
              if (value) props.onVersionChange(value)
            }}
            class={`${controlClass} inline-flex @max-[18.5rem]:ml-auto @max-[11rem]:w-full`}
          >
            <SegmentedControlItem value="skin" class={versionClass}>
              原皮肤
            </SegmentedControlItem>
            <SegmentedControlItem value="result" class={versionClass}>
              成品
            </SegmentedControlItem>
          </SegmentedControl>

          <span class="text-xs whitespace-nowrap text-muted max-[720px]:hidden @max-[36rem]:hidden">
            拖动旋转 · 滚轮缩放
          </span>

          <Show when={canEquip()}>
            <div class="ml-auto flex max-w-full items-center gap-2 @max-[18.5rem]:w-full">
              <span class="text-xs font-semibold whitespace-nowrap text-ink-soft @max-[27rem]:hidden">
                背部装备
              </span>
              <SegmentedControl
                aria-label="背部装备"
                aria-description={equipmentDescription}
                title={equipmentDescription}
                value={props.equipment}
                onValueChange={(value) => {
                  if (value) props.onEquipmentChange(value)
                }}
                class={`${controlClass} grid flex-auto grid-cols-3`}
              >
                <SegmentedControlItem value="none" class={equipmentClass}>
                  无
                </SegmentedControlItem>
                <SegmentedControlItem value="cape" class={equipmentClass}>
                  披风
                </SegmentedControlItem>
                <SegmentedControlItem value="elytra" class={equipmentClass}>
                  鞘翅
                </SegmentedControlItem>
              </SegmentedControl>
            </div>
          </Show>
        </header>
      </Show>

      <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_304px] max-[1260px]:grid-cols-[minmax(0,1fr)_296px] max-[840px]:grid-cols-1">
        <Show when={!unavailable()}>
          <DressingStage
            image={previewImage()}
            model={props.model}
            group={props.group}
            equipment={canEquip() ? props.equipment : 'none'}
            subject={viewingSkin() ? `${props.skin.label}原皮肤` : '叠加披肩后的成品皮肤'}
            pending={props.pending && !viewingSkin()}
            onUnavailable={() => setUnavailable(true)}
          />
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
                  cape={props.cape.image}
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
