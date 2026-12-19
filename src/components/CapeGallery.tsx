import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/solid/segmented-control'
import { For, Show, createMemo, onSettled } from 'solid-js'

import { CAPE_GROUPS, SHAWLS, type CapeGroup, type ShawlPreset } from '../core/presets'
import { STAGE_THEMES } from '../core/stage-themes'
import { selectedShawl, type SlotState } from '../model/workspace'
import { AuthorCredit } from './AuthorCredit'
import { IconCheck } from './icons'
import { isCapeTexture, registerCapeThumbnail } from './stage-cape'

interface CapeGalleryProps {
  slot: SlotState
  onSelect: (preset: ShawlPreset) => void
}

function CapeThumbnail(props: { cape: CapeGroup }) {
  const palette = () => STAGE_THEMES[props.cape.id]
  let thumbnail: HTMLImageElement | undefined
  onSettled(() => thumbnail && registerCapeThumbnail(thumbnail))

  return (
    <span
      aria-hidden="true"
      class="relative grid aspect-[5/8] h-12 place-items-center overflow-hidden drop-shadow-[0_2px_2px_rgba(36,27,34,0.14)] max-[720px]:h-8 short-desktop:h-[clamp(32px,calc(20vh-112px),40px)]"
      style={{ 'background-color': palette().stops[2] }}
    >
      <Show
        when={palette().motif !== 'bloom'}
        fallback={<span class="stage-bloom size-[3px] [--unit:3px]" />}
      >
        <svg class="w-2/3" viewBox="0 0 16 16" shape-rendering="crispEdges">
          <path d={palette().motif} fill={palette().ink} fill-rule="evenodd" />
        </svg>
      </Show>
      {/* 外侧图案位于 (1, 1)，宽 10 高 16。官方源不可达时保留系列纹样。 */}
      <img
        ref={(element) => {
          thumbnail = element
        }}
        crossorigin="anonymous"
        referrerpolicy="no-referrer"
        alt=""
        draggable={false}
        onLoad={(event) => {
          if (!isCapeTexture(event.currentTarget)) event.currentTarget.hidden = true
        }}
        onError={(event) => {
          event.currentTarget.hidden = true
        }}
        src={props.cape.texture}
        class="absolute top-[-6.25%] left-[-10%] h-[200%] w-[640%] max-w-none [image-rendering:pixelated]"
      />
    </span>
  )
}

export function CapeGallery(props: CapeGalleryProps) {
  const selected = createMemo(() => selectedShawl(props.slot))
  const selectedGroup = createMemo(() => CAPE_GROUPS.find((item) => item.id === selected()?.capeId))
  return (
    <section
      class="@container mt-5 flex min-w-0 flex-1 flex-col stacked:mt-0 max-[720px]:p-3.5 short-desktop:mt-2"
      aria-labelledby="cape-gallery-title"
    >
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2 max-[720px]:mb-1.5 short-desktop:mb-1">
        <h2 id="cape-gallery-title" class="text-[13px] font-bold tracking-[0.04em] text-ink-soft">
          按披风选披肩
        </h2>
        <span class="text-xs text-muted">
          {CAPE_GROUPS.length} 组 · {SHAWLS.length} 款
        </span>
      </div>

      <SegmentedControl
        aria-label="披风系列，按 Java 版发行时间排列"
        value={selectedGroup()?.id ?? null}
        onValueChange={(value) => {
          const group = CAPE_GROUPS.find((cape) => cape.id === value)
          if (group) props.onSelect(group.styles[0])
        }}
        class="grid grid-cols-5 gap-x-1 gap-y-1.5 @max-[15rem]:grid-cols-4 @max-[12rem]:grid-cols-3 max-[720px]:gap-y-0.5 short-desktop:gap-y-0.5"
      >
        <For each={CAPE_GROUPS}>
          {(cape) => (
            <SegmentedControlItem
              data-name="cape-tile"
              value={cape.id}
              title={`${cape.name}披风 · Java 版 ${cape.released} · ${cape.styles.length} 款披肩`}
              aria-label={`${cape.tileName}披风，${cape.styles.length} 款披肩`}
              class="group relative flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-[11px] border border-transparent px-0 py-1.5 text-ink-soft transition-[background-color,border-color] duration-150 hover:bg-paper-deep/65 data-[checked]:border-sakura-600 data-[checked]:bg-sakura-50 data-[checked]:text-sakura-700 max-[720px]:gap-1 max-[720px]:py-1 short-desktop:gap-1 short-desktop:py-1"
            >
              <CapeThumbnail cape={cape} />
              <span class="text-xs leading-[1.25] font-medium whitespace-nowrap group-data-[checked]:font-bold">
                {cape.tileName}
              </span>
              <span
                class="absolute top-1 right-1 hidden size-3.5 place-items-center rounded-full bg-sakura-700 text-white group-data-[checked]:grid"
                aria-hidden="true"
              >
                <IconCheck class="size-2.5" />
              </span>
            </SegmentedControlItem>
          )}
        </For>
      </SegmentedControl>

      <div class="mt-1 pt-4 max-[720px]:mt-0 max-[720px]:pt-2.5 short-desktop:pt-2">
        <div class="flex min-h-[88px] flex-col justify-center gap-2 border-t border-dashed border-line-strong pt-3 max-[720px]:min-h-0 max-[720px]:pt-2 short-desktop:min-h-[78px] short-desktop:gap-1 short-desktop:pt-2">
          <Show when={props.slot.kind === 'failed'}>
            <p class="text-xs font-medium text-sakura-700">
              {props.slot.asset ? '更换失败，已保留原披肩。' : '披肩加载失败，请重新选择。'}
            </p>
          </Show>
          <Show
            when={selectedGroup()}
            fallback={
              <Show when={props.slot.kind !== 'loading' && props.slot.asset?.kind === 'upload'}>
                <p class="text-xs leading-relaxed text-muted">
                  自定义披肩使用中性背景。请确认图层与所选手臂宽度一致。
                </p>
              </Show>
            }
          >
            {(group) => (
              <>
                <div class="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span class="shrink-0 text-xs text-muted">披肩款式</span>
                  <Show
                    when={group().styles.length > 1}
                    fallback={
                      <span class="text-[13px] font-semibold text-ink-soft">
                        {selected()?.style}
                      </span>
                    }
                  >
                    <SegmentedControl
                      aria-label="披肩款式"
                      value={selected()?.id ?? null}
                      onValueChange={(value) => {
                        const preset = group().styles.find((item) => item.id === value)
                        if (preset) props.onSelect(preset)
                      }}
                      class="inline-flex max-w-full flex-wrap rounded-[10px] bg-paper-deep/70 p-[3px]"
                    >
                      <For each={group().styles}>
                        {(style) => (
                          <SegmentedControlItem
                            value={style.id}
                            class="h-7 flex-auto rounded-[8px] px-[8px] text-xs font-semibold whitespace-nowrap text-muted hover:text-ink data-[checked]:bg-ink data-[checked]:text-card-bright max-[1120px]:px-[6px] max-[840px]:h-9"
                          >
                            {style.style}
                          </SegmentedControlItem>
                        )}
                      </For>
                    </SegmentedControl>
                  </Show>
                </div>
                <Show when={selected()}>
                  {(style) => <AuthorCredit author={style().author} styleId={style().id} />}
                </Show>
              </>
            )}
          </Show>
        </div>
      </div>
    </section>
  )
}
