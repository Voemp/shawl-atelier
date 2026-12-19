import type { JSX } from '@solidjs/web'

import { Field, FieldDescription, FieldLabel } from '@ui-sdk/solid/field'
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/solid/segmented-control'
import { Switch, SwitchThumb } from '@ui-sdk/solid/switch'
import { For, Show, createSignal, onSettled } from 'solid-js'

import type { Composition } from '../core/compose'
import type { Asset, PreviewVersion } from '../model/workspace'

import { DressingStage, type StageAppearance } from './DressingStage'
import { TextureInspector } from './TextureInspector'

interface StagePanelProps extends StageAppearance {
  skin: Asset
  cape: Asset
  onCapeChange: (visible: boolean) => void
  composition: Composition
  previewVersion: PreviewVersion
  onVersionChange: (version: PreviewVersion) => void
  pending: boolean
  mobileGallery?: JSX.Element
  children?: JSX.Element
}

const segmentClass =
  'h-7 flex-auto rounded-full px-3.5 text-xs font-semibold whitespace-nowrap text-muted hover:text-ink data-[checked]:bg-ink data-[checked]:text-[#fffaf5] data-[checked]:shadow-[0_4px_10px_-6px_rgba(36,27,34,0.5)] max-[840px]:h-9 max-[720px]:px-3 max-[360px]:px-2'

export function StagePanel(props: StagePanelProps) {
  const viewingSkin = () => props.previewVersion === 'skin'
  const previewImage = () => (viewingSkin() ? props.skin.image : props.composition.image)
  const canWearCape = () => !viewingSkin() && Boolean(props.group)
  const capeDescription = () => `${props.group?.name ?? ''}披风仅用于 3D 预览，关闭可查看背面披肩。`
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
        <header class="@container flex min-h-[62px] shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-line bg-card-bright px-[22px] py-[5px] max-[1260px]:px-[18px] max-[720px]:min-h-14 max-[720px]:gap-x-2.5 max-[720px]:px-4 max-[360px]:gap-x-2 max-[360px]:px-3 short-desktop:min-h-[52px]">
          <div class="mr-auto flex min-h-10 items-center gap-3">
            <h2 class="m-0 text-sm font-bold tracking-[0.02em] whitespace-nowrap text-ink">
              3D 试穿
            </h2>
            <span class="text-xs whitespace-nowrap text-muted max-[720px]:hidden">
              拖动旋转 · 滚轮缩放
            </span>
          </div>

          <Show when={canWearCape()}>
            <Field
              class="relative inline-flex min-h-10 shrink-0 items-center gap-2 max-[360px]:gap-1.5"
              title={capeDescription()}
            >
              <FieldLabel class="cursor-pointer text-xs font-semibold whitespace-nowrap text-ink-soft select-none after:absolute after:inset-0">
                披风
              </FieldLabel>
              <Switch
                checked={props.showCape}
                onCheckedChange={(checked) => props.onCapeChange(checked)}
                class="relative inline-flex h-5 w-9 cursor-pointer items-center rounded-full bg-muted p-0.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-700 data-[checked]:bg-sakura-700"
              >
                <SwitchThumb class="block size-4 rounded-full bg-card-bright shadow-sm transition-transform duration-150 ease-out data-[checked]:translate-x-4" />
              </Switch>
              <FieldDescription class="sr-only">{capeDescription()}</FieldDescription>
            </Field>
          </Show>

          <SegmentedControl
            aria-label="试穿版本"
            value={props.previewVersion}
            onValueChange={(value) => {
              if (value) props.onVersionChange(value)
            }}
            class="inline-flex shrink-0 rounded-full border border-ink/5 bg-[#f0e9e2] p-[3px] @max-[16rem]:w-full"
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
            model={props.model}
            group={props.group}
            showCape={props.showCape && canWearCape()}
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
