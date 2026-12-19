import type { JSX } from '@solidjs/web'

import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/solid/segmented-control'
import { For, Show, createSignal, onSettled } from 'solid-js'

import type { Composition } from '../core/compose'
import type { Asset, PreviewVersion } from '../model/workspace'

import { DressingStage } from './DressingStage'
import { TextureInspector } from './TextureInspector'

interface StagePanelProps {
  skin: Asset
  cape: Asset
  composition: Composition
  previewVersion: PreviewVersion
  onVersionChange: (version: PreviewVersion) => void
  pending: boolean
  children?: JSX.Element
}

const segmentClass =
  'h-7 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap text-muted hover:text-ink data-[checked]:bg-ink data-[checked]:text-[#fffaf5] data-[checked]:shadow-[0_4px_10px_-6px_rgba(36,27,34,0.5)] max-[840px]:h-9 max-[720px]:px-3'

export function StagePanel(props: StagePanelProps) {
  const viewingSkin = () => props.previewVersion === 'skin'
  const previewImage = () => (viewingSkin() ? props.skin.image : props.composition.image)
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
            这台设备暂时无法启动 3D 预览。你仍可检视贴图并下载合成的皮肤。
          </output>
        }
      >
        <header class="flex h-[62px] flex-shrink-0 items-center justify-between gap-3.5 border-b border-line bg-card-bright px-[22px] max-[1260px]:px-[18px] max-[720px]:h-14 max-[720px]:px-4 short-desktop:h-[52px]">
          <div class="flex min-w-0 items-center gap-3">
            <h2 class="m-0 text-sm font-bold tracking-[0.02em] whitespace-nowrap text-ink">
              3D 试穿
            </h2>
            <span class="text-xs whitespace-nowrap text-muted max-[720px]:hidden">
              拖动旋转 · 滚轮缩放
            </span>
          </div>

          <SegmentedControl
            aria-label="试穿版本"
            value={props.previewVersion}
            onValueChange={(value) => {
              if (value) props.onVersionChange(value)
            }}
            class="inline-flex shrink-0 rounded-full border border-ink/5 bg-[#f0e9e2] p-[3px]"
          >
            <SegmentedControlItem value="skin" class={segmentClass}>
              原皮肤
            </SegmentedControlItem>
            <SegmentedControlItem value="result" class={segmentClass}>
              成品
            </SegmentedControlItem>
          </SegmentedControl>
        </header>
      </Show>

      <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_304px] max-[1260px]:grid-cols-[minmax(0,1fr)_296px] max-[840px]:grid-cols-1">
        <Show when={!unavailable()}>
          <DressingStage
            image={previewImage()}
            subject={viewingSkin() ? `${props.skin.label}原皮肤` : '叠加披肩后的成品皮肤'}
            pending={props.pending && !viewingSkin()}
            onUnavailable={() => setUnavailable(true)}
          />
        </Show>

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
