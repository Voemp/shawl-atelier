import { For, Show } from 'solid-js'

import type { BuiltinCapePreset } from '../core/presets'

import { IconCheck } from './icons'

interface CapeGalleryProps {
  capes: readonly BuiltinCapePreset[]
  selectedId: string | null
  onSelect: (cape: BuiltinCapePreset) => void
}

export function CapeGallery(props: CapeGalleryProps) {
  return (
    <section aria-labelledby="cape-gallery-title">
      <div class="mb-2 flex items-center justify-between gap-3">
        <h2
          id="cape-gallery-title"
          class="m-0 text-[12.5px] font-bold tracking-[0.06em] text-ink-soft"
        >
          示例披肩
        </h2>
        <span class="font-mono text-[10.5px] tracking-[0.02em] text-muted">
          {props.capes.length} 款
        </span>
      </div>

      <div class="grid grid-cols-4 gap-x-[7px] gap-y-2 max-[720px]:gap-x-1 max-[720px]:gap-y-1.5">
        <For each={props.capes}>
          {(cape) => {
            const selected = () => props.selectedId === cape.id
            return (
              <button
                type="button"
                data-name="cape-tile"
                class="group flex flex-col items-center gap-[5px] rounded-xl border border-transparent px-1 pt-[5px] pb-1.5 text-ink-soft transition-[background-color,border-color,transform,box-shadow] duration-200 hover:-translate-y-px hover:bg-[#f6f0e9] data-[selected]:border-sakura-300 data-[selected]:bg-sakura-50 data-[selected]:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.7)]"
                aria-pressed={selected() ? 'true' : 'false'}
                aria-label={`使用${cape.name}，文件 ${cape.fileName}`}
                title={`${cape.name} · ${cape.fileName}`}
                data-selected={selected() ? '' : undefined}
                onClick={() => props.onSelect(cape)}
              >
                <span class="checker relative block size-[54px] overflow-hidden rounded-[10px] border border-ink/10 max-[720px]:size-[50px] max-[380px]:size-[46px]">
                  <img
                    src={cape.url}
                    alt=""
                    draggable={false}
                    class="block size-full object-contain [image-rendering:pixelated]"
                  />
                  <Show when={selected()}>
                    <span
                      class="absolute right-[3px] bottom-[3px] grid size-[17px] place-items-center rounded-full bg-ink text-white shadow-[0_0_0_2px_var(--color-sakura-50)]"
                      aria-hidden="true"
                    >
                      <IconCheck class="size-[11px]" />
                    </span>
                  </Show>
                </span>
                <span class="max-w-full truncate text-[11px] leading-[1.2] font-semibold text-ink-soft group-data-[selected]:font-bold group-data-[selected]:text-ink">
                  {cape.tileName}
                </span>
              </button>
            )
          }}
        </For>
      </div>
    </section>
  )
}
