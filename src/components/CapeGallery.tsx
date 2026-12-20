import { Button } from '@ui-sdk/solid/button'
import { SegmentedControlItem } from '@ui-sdk/solid/segmented-control'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'

import { CAPE_GROUPS, capeGroup, type CapeGroup, type ShawlPreset } from '../core/presets'
import { STAGE_THEMES } from '../core/stage-themes'
import { selectedShawl, type SlotState } from '../model/workspace'
import { AuthorCredit } from './AuthorCredit'
import { ChoiceBar, ChoiceItem } from './ChoiceBar'
import { IconCheck, IconUpload } from './icons'
import { isCapeTexture, registerCapeThumbnail } from './stage-cape'

interface CapeGalleryProps {
  slot: SlotState
  group: CapeGroup
  onSelectCape: (group: CapeGroup) => void
  onSelect: (preset: ShawlPreset) => void
  onUpload: () => void
}

const withShawls = CAPE_GROUPS.filter((cape) => cape.styles.length > 0)

function capeName(cape: CapeGroup) {
  return cape.englishName === cape.name ? cape.name : `${cape.name} · ${cape.englishName}`
}

function styleSummary(cape: CapeGroup) {
  return cape.styles.length ? `${cape.styles.length} 款披肩` : '暂无内置披肩'
}

function CapeThumbnail(props: { cape: CapeGroup }) {
  const palette = () => STAGE_THEMES[props.cape.id]
  let thumbnail: HTMLImageElement | undefined
  onSettled(() => thumbnail && registerCapeThumbnail(thumbnail))

  return (
    <span
      aria-hidden="true"
      class="relative grid aspect-[5/8] h-(--cape-height) place-items-center overflow-hidden drop-shadow-[0_2px_2px_rgba(36,27,34,0.14)]"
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
  let viewport: HTMLDivElement | undefined
  const [filter, setFilter] = createSignal<'all' | 'paired'>('paired')
  const groups = createMemo(() => (filter() === 'paired' ? withShawls : CAPE_GROUPS))
  const selected = createMemo(() => selectedShawl(props.slot))
  const selectedGroup = createMemo(() => {
    const style = selected()
    return style ? capeGroup(style.capeId) : props.group
  })
  const custom = () => props.slot.asset?.kind === 'upload'

  // 只滚动图库，避免首次打开或恢复示例时将整个页面拉到试穿台下方。
  function revealCape() {
    const tile = viewport?.querySelector<HTMLElement>('[data-name="cape-tile"][data-checked]')
    if (!tile || !viewport) return
    const top = tile.getBoundingClientRect().top - viewport.getBoundingClientRect().top
    if (top < 4 || top + tile.offsetHeight > viewport.clientHeight - 4) {
      viewport.scrollTop += top - (viewport.clientHeight - tile.offsetHeight) / 2
    }
  }

  createEffect(
    () => [groups(), selectedGroup()],
    () => {
      const frame = requestAnimationFrame(revealCape)
      return () => cancelAnimationFrame(frame)
    },
  )
  onSettled(() => {
    const observer = new ResizeObserver(revealCape)
    if (viewport) observer.observe(viewport)
    return () => observer.disconnect()
  })
  return (
    <section
      class="@container mt-3.5 flex min-w-0 flex-1 flex-col stacked:mt-0 max-[720px]:p-3.5 short-desktop:mt-2"
      aria-labelledby="cape-gallery-title"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <h2 id="cape-gallery-title" class="text-[13px] font-bold tracking-[0.04em] text-ink-soft">
            选择披风
          </h2>
          <span
            class={[
              'text-xs text-muted @max-[16rem]:hidden',
              filter() === 'paired' && '@min-[16.5rem]:hidden',
            ]}
          >
            上下滚动
          </span>
        </div>
        <ChoiceBar
          label="筛选披风"
          variant="pill"
          value={filter()}
          onChange={setFilter}
          class="inline-flex rounded-full bg-paper-deep/70 p-[3px]"
        >
          <ChoiceItem value="all" class="min-h-6 px-2 max-[840px]:min-h-8">
            全部 {CAPE_GROUPS.length}
          </ChoiceItem>
          <ChoiceItem value="paired" class="min-h-6 px-2 max-[840px]:min-h-8">
            有披肩 {withShawls.length}
          </ChoiceItem>
        </ChoiceBar>
      </div>

      <div
        class="cape-viewport"
        ref={(element) => {
          viewport = element
        }}
      >
        <ChoiceBar
          label="披风系列，按发行时间排列"
          variant="gallery"
          badge={
            <span
              aria-hidden="true"
              data-name="cape-badge"
              class="absolute -top-1 -right-1 grid size-3.5 place-items-center rounded-full bg-sakura-700 text-white ring-2 ring-card"
            >
              <IconCheck class="size-2.5" />
            </span>
          }
          value={groups().includes(selectedGroup()) ? selectedGroup().id : null}
          onChange={(value) => {
            const group = CAPE_GROUPS.find((cape) => cape.id === value)
            if (group) props.onSelectCape(group)
          }}
          class="grid grid-cols-5 gap-x-1 gap-y-(--row-gap) @max-[16.5rem]:grid-cols-4 @max-[13.5rem]:grid-cols-3"
        >
          <For each={groups()}>
            {(cape) => (
              <SegmentedControlItem
                data-name="cape-tile"
                value={cape.id}
                title={`${capeName(cape)} · ${cape.edition} ${cape.released} · ${styleSummary(cape)}`}
                aria-label={`${cape.styles.length ? cape.tileName : cape.name}披风，${styleSummary(cape)}`}
                class="choice-item motion-interactive group min-w-0 border border-transparent px-0 py-1.5 max-[720px]:py-1 short-desktop:py-1"
              >
                <span class="choice-label flex-col gap-1.5 max-[720px]:gap-1 short-desktop:gap-1">
                  <CapeThumbnail cape={cape} />
                  <span class="text-xs leading-[1.25] font-medium whitespace-nowrap group-data-[checked]:font-bold">
                    {cape.tileName}
                  </span>
                </span>
              </SegmentedControlItem>
            )}
          </For>
        </ChoiceBar>
      </div>

      <div class="pt-2 max-[720px]:pt-1 short-desktop:pt-1">
        <div class="flex min-h-[88px] flex-col justify-center gap-2 border-t border-dashed border-line-strong pt-3 max-[720px]:min-h-0 max-[720px]:pt-2 short-desktop:min-h-[78px] short-desktop:gap-1 short-desktop:pt-2">
          <Show when={props.slot.kind === 'failed'}>
            <p class="text-xs font-medium text-sakura-700">
              {props.slot.asset ? '更换失败，已保留原披肩。' : '披肩加载失败，请重新选择。'}
            </p>
          </Show>
          <Show
            when={selected()}
            fallback={
              <div class="flex flex-col gap-1.5">
                <span class="text-[13px] font-semibold text-ink-soft">
                  {capeName(selectedGroup())}
                  {'bedrockOnly' in selectedGroup() ? ' · 仅基岩版' : ''}
                </span>
                <div class="flex flex-wrap items-center justify-between gap-1.5 text-xs text-muted">
                  <span>{custom() ? '正在使用自定义披肩' : styleSummary(selectedGroup())}</span>
                  <Show
                    when={selectedGroup().styles.at(0)}
                    fallback={
                      <Show when={!custom()}>
                        <Button
                          type="button"
                          onClick={() => props.onUpload()}
                          class="motion-interactive motion-press inline-flex min-h-8 items-center gap-1 rounded-full bg-sakura-100/70 px-3 font-semibold text-sakura-700 hover:bg-sakura-100 max-[840px]:min-h-10"
                        >
                          <IconUpload class="size-[13px]" />
                          上传披肩
                        </Button>
                      </Show>
                    }
                  >
                    {(preset) => (
                      <Button
                        type="button"
                        onClick={() => props.onSelect(preset())}
                        class="motion-interactive motion-press min-h-8 rounded-full bg-paper-deep/70 px-3 font-semibold text-ink-soft hover:bg-paper-deep max-[840px]:min-h-10"
                      >
                        {custom() ? '换用内置款' : '使用内置款'}
                      </Button>
                    )}
                  </Show>
                </div>
              </div>
            }
          >
            {(current) => (
              <>
                <div class="shawl-style-row items-center justify-between justify-items-start gap-x-2 gap-y-1">
                  <span class="text-xs text-muted">披肩款式</span>
                  <Show
                    when={selectedGroup().styles.length > 1}
                    fallback={
                      <span class="text-[13px] font-semibold text-ink-soft">{current().style}</span>
                    }
                  >
                    <ChoiceBar
                      label="披肩款式"
                      variant="compact"
                      value={current().id}
                      onChange={(value) => {
                        const preset = selectedGroup().styles.find((item) => item.id === value)
                        if (preset) props.onSelect(preset)
                      }}
                      class="inline-flex max-w-full flex-wrap rounded-[10px] bg-paper-deep/70"
                    >
                      <For each={selectedGroup().styles}>
                        {(style) => (
                          <ChoiceItem
                            value={style.id}
                            class="flex-auto px-2 max-[1120px]:px-[6px] @max-[15rem]:px-[6px]"
                          >
                            {style.style}
                          </ChoiceItem>
                        )}
                      </For>
                    </ChoiceBar>
                  </Show>
                </div>
                <AuthorCredit author={current().author} styleId={current().id} />
              </>
            )}
          </Show>
        </div>
      </div>
    </section>
  )
}
