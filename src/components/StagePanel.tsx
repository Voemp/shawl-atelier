import type { JSX } from '@solidjs/web'

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/solid/segmented-control'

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
  'relative z-10 h-7 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap text-muted transition-colors duration-200 hover:text-ink data-[checked]:text-[#fffaf5] max-[720px]:px-3'

export function StagePanel(props: StagePanelProps) {
  const viewingSkin = () => props.previewVersion === 'skin'
  const previewImage = () => (viewingSkin() ? props.skin.image : props.composition.image)

  return (
    <section
      class="col-start-2 row-start-1 flex min-h-[clamp(690px,calc(100vh-136px),920px)] flex-col self-stretch overflow-hidden rounded-[22px] border border-line bg-card shadow-card animate-card-in [animation-delay:60ms] max-[1120px]:col-start-auto max-[1120px]:row-start-auto max-[1120px]:min-h-0 max-[720px]:rounded-[18px]"
      aria-label="试穿与贴图检视"
    >
      <header class="flex h-[62px] flex-shrink-0 items-center justify-between gap-3.5 border-b border-line bg-card-bright/70 px-[22px] max-[1260px]:px-[18px] max-[720px]:h-14 max-[720px]:px-4">
        <div class="flex min-w-0 items-center gap-[9px]">
          <span
            class="size-2 flex-shrink-0 rounded-full bg-sakura-500 shadow-[0_0_0_3px_rgba(228,98,178,0.18)]"
            aria-hidden="true"
          />
          <h2 class="m-0 text-sm font-bold tracking-[0.02em] whitespace-nowrap text-ink">
            3D 试穿
          </h2>
          <span class="ml-1 text-[11.5px] whitespace-nowrap text-muted max-[720px]:hidden">
            拖动旋转 · 滚轮缩放
          </span>
        </div>

        <SegmentedControl
          aria-label="试穿版本"
          value={props.previewVersion}
          onValueChange={(value) => {
            if (value) props.onVersionChange(value)
          }}
          class="relative isolate inline-flex flex-shrink-0 rounded-full border border-ink/5 bg-[#f0e9e2] p-[3px]"
        >
          <SegmentedControlIndicator class="absolute top-[var(--segmented-control-indicator-top)] left-[var(--segmented-control-indicator-left)] z-[-1] h-[var(--segmented-control-indicator-height)] w-[var(--segmented-control-indicator-width)] rounded-full bg-ink opacity-0 shadow-[0_4px_10px_-6px_rgba(36,27,34,0.5)] transition-[top,left,width,height,opacity] duration-200 ease-out data-[visible]:opacity-100 data-[activation-direction=none]:transition-none" />
          <SegmentedControlItem value="skin" class={segmentClass}>
            原皮肤
          </SegmentedControlItem>
          <SegmentedControlItem value="result" class={segmentClass}>
            成品
          </SegmentedControlItem>
        </SegmentedControl>
      </header>

      <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_304px] max-[1260px]:grid-cols-[minmax(0,1fr)_296px] max-[1120px]:grid-cols-[minmax(0,1fr)_304px] max-[840px]:grid-cols-1">
        <DressingStage
          image={previewImage()}
          subject={viewingSkin() ? `${props.skin.label}原皮肤` : '叠加披肩后的成品皮肤'}
          pending={props.pending && !viewingSkin()}
        />

        <div class="flex min-h-0 min-w-0 flex-col overflow-y-auto border-l border-line bg-card max-[840px]:overflow-visible max-[840px]:border-t max-[840px]:border-l-0">
          <TextureInspector
            skin={props.skin.image}
            cape={props.cape.image}
            composition={props.composition}
          />
          {props.children}
        </div>
      </div>
    </section>
  )
}
