import type { JSX } from '@solidjs/web'

import { Button } from '@ui-sdk/solid/button'
import { Show, createEffect, createMemo } from 'solid-js'

import type { AssetKind } from '../core/contracts'
import type { RasterImage } from '../core/raster'
import type { SlotState } from '../model/workspace'

import { createDelayedLoading } from '../hooks/createDelayedLoading'
import { createDropTarget } from '../hooks/createDropTarget'
import { rasterToCanvas } from '../lib/dom'
import { IconAlert, IconUpload } from './icons'

interface AssetSlotProps {
  kind: AssetKind
  title: string
  slot: SlotState
  detail?: string
  onPickFile: (file: File) => void
  children?: JSX.Element
}

function AssetThumbnail(props: { image: RasterImage }) {
  let canvas: HTMLCanvasElement | undefined
  createEffect(
    () => props.image,
    (image) => {
      if (!canvas) return
      try {
        rasterToCanvas(image, canvas)
        canvas.hidden = false
      } catch {
        // 画布资源不足时保留文件信息和棋盘格，合成与下载始终直接使用像素。
        canvas.hidden = true
      }
    },
  )
  return (
    <canvas
      ref={(element) => {
        canvas = element
      }}
      aria-hidden="true"
      class="size-full drop-shadow-[0_2px_2px_rgba(36,27,34,0.12)] [image-rendering:pixelated]"
    />
  )
}

export function AssetSlot(props: AssetSlotProps) {
  let inputEl: HTMLInputElement | undefined
  const drop = createDropTarget((file) => props.onPickFile(file))
  const showPending = createDelayedLoading(() => props.slot.kind === 'loading')

  const slotError = () => {
    const slot = props.slot
    return slot.kind === 'failed' ? slot.error : null
  }
  const badge = () => {
    const asset = props.slot.asset
    return asset ? `${asset.image.width} × ${asset.image.height}` : 'PNG'
  }

  const name = createMemo(() => {
    const slot = props.slot
    const label =
      slot.asset?.label ??
      (slot.kind === 'loading' ? slot.requested?.name : null) ??
      `选择${props.title}`
    const chars = Array.from(label)
    return { start: chars.slice(0, -6).join(''), end: chars.slice(-6).join('') }
  })

  const subtitle = () => {
    const asset = props.slot.asset
    if (!asset) return showPending() ? '正在载入…' : '点击或拖入 PNG'
    if (props.kind === 'skin') return `${badge()} · PNG`
    return props.detail ?? asset.fileName
  }

  return (
    <section
      class="@container min-w-0"
      aria-labelledby={`${props.kind}-title`}
      aria-busy={props.slot.kind === 'loading' ? 'true' : 'false'}
      data-name={`asset-${props.kind}`}
    >
      <div class="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 max-[720px]:mb-1 short-desktop:mb-1.5">
        <h2
          class="m-0 text-[12.5px] font-bold tracking-[0.06em] whitespace-nowrap text-ink-soft"
          id={`${props.kind}-title`}
        >
          {props.title}
        </h2>
        {props.children ?? (
          <span class="font-mono text-xs tracking-[0.02em] whitespace-nowrap text-muted">
            {badge()}
          </span>
        )}
      </div>

      <div
        data-name="asset-dropzone"
        class={[
          'motion-interactive relative rounded-[14px] border bg-card-bright',
          'hover:border-ink/25 hover:shadow-slot-hover',
          slotError() ? 'border-[#be3758]/45 bg-[#fffafb]' : 'border-line',
          drop.isDragging()
            ? 'border-sakura-500 bg-sakura-50 shadow-[0_0_0_3px_rgba(228,98,178,0.18)]'
            : '',
        ]}
        onDragEnter={drop.onDragEnter}
        onDragOver={drop.onDragOver}
        onDragLeave={drop.onDragLeave}
        onDrop={drop.onDrop}
      >
        <Button
          type="button"
          class="group motion-interactive motion-press grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-[11px] gap-y-1.5 rounded-[inherit] bg-transparent p-2.5 text-left text-inherit [--press-scale:0.99] focus-visible:outline-offset-[-3px] max-[1120px]:gap-x-2 max-[1120px]:px-2 max-[720px]:py-2 @max-[16rem]:grid-cols-[auto_minmax(0,1fr)] @max-[12rem]:px-1.5 short-desktop:py-2"
          aria-label={
            props.kind === 'cape' && props.slot.asset?.kind === 'builtin'
              ? '上传自定义披肩图层 PNG'
              : `${props.slot.asset ? '更换' : '选择'}${props.title} PNG`
          }
          aria-describedby={`${props.kind}-name${slotError() ? ` ${props.kind}-error` : ''}`}
          title={props.slot.asset?.fileName}
          onClick={() => inputEl?.click()}
        >
          <span class="checker relative grid size-12 place-items-center overflow-hidden rounded-[9px] border border-ink/10 max-[720px]:size-10 @max-[16rem]:row-span-2">
            <Show
              when={props.slot.asset}
              fallback={
                <span
                  class="block size-4 rounded-[4px] border-[1.5px] border-dashed border-ink/25"
                  aria-hidden="true"
                />
              }
            >
              {(asset) => <AssetThumbnail image={asset().image} />}
            </Show>
            <Show when={showPending()}>
              <span
                class="loading-feedback pointer-events-none absolute inset-0 grid place-items-center bg-card/60"
                aria-hidden="true"
              >
                <span class="size-[18px] rounded-full border-2 border-ink/15 border-t-sakura-600 motion-safe:animate-spin" />
              </span>
            </Show>
          </span>

          <span class="@container flex min-w-0 flex-col gap-[3px]">
            <span
              data-name="asset-name"
              id={`${props.kind}-name`}
              class="flex min-w-0 text-[13.5px] leading-[1.35] font-semibold whitespace-nowrap text-ink"
            >
              <span class="truncate">{name().start}</span>
              <span class="shrink-0">{name().end}</span>
            </span>
            <span
              class={[
                'text-xs tracking-[-0.01em] text-balance text-muted',
                props.kind === 'skin' && 'font-mono',
                props.slot.asset?.preset?.kind === 'cape' &&
                  '@max-[6.5rem]:min-h-[2lh] @max-[3.5rem]:min-h-[3lh]',
              ]}
            >
              {subtitle()}
            </span>
          </span>

          <span
            class="motion-interactive inline-flex h-7 items-center justify-self-start gap-1 rounded-full bg-[#f4ede6] px-2.5 text-xs font-semibold whitespace-nowrap text-ink-soft group-hover:bg-ink group-hover:text-card max-[380px]:px-2"
            aria-hidden="true"
          >
            <IconUpload class="size-[13px]" />
            {props.kind === 'cape' && props.slot.asset?.kind === 'builtin'
              ? '自定义'
              : props.slot.asset
                ? '更换'
                : '上传'}
          </span>
        </Button>

        <Show when={drop.isDragging()}>
          <span
            data-name="drop-veil"
            class="pointer-events-none absolute inset-0 grid place-items-center rounded-[inherit] bg-sakura-50/90 text-xs font-bold tracking-[0.02em] text-sakura-700"
          >
            松手即可载入
          </span>
        </Show>

        <input
          ref={(el) => {
            inputEl = el
          }}
          type="file"
          accept="image/png,.png"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) props.onPickFile(file)
          }}
        />
      </div>

      <Show when={slotError()}>
        {(error) => (
          <p
            data-name="slot-error"
            id={`${props.kind}-error`}
            class="mx-0.5 mt-2 mb-0 flex items-start gap-[7px] text-xs leading-[1.55] text-[#a43a50]"
            role="alert"
          >
            <IconAlert class="mt-px size-[15px] flex-shrink-0" />
            <span class="wrap-anywhere">
              <Show when={props.slot.asset}>
                <strong class="block font-semibold">更换未生效，已保留上一张{props.title}。</strong>
              </Show>
              {error().message}
            </span>
          </p>
        )}
      </Show>
    </section>
  )
}
