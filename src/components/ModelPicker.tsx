import type { JSX } from '@solidjs/web'

import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/solid/segmented-control'

import type { PlayerModel } from '../core/contracts'

interface ModelPickerProps {
  model: PlayerModel
  onChange: (model: PlayerModel) => void
}

const optionClass =
  'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap text-muted hover:text-ink data-[checked]:bg-ink data-[checked]:text-card-bright max-[840px]:h-9 @max-[12rem]:px-1.5'

function Silhouette(props: { slim?: boolean }): JSX.Element {
  return (
    <svg class="size-4" viewBox="0 0 18 18" aria-hidden="true" fill="currentColor">
      <path d="M5 0h8v7H5zM5 8h8v10H5z" />
      <path d={props.slim ? 'M1 8h3v10H1zM14 8h3v10h-3z' : 'M0 8h4v10H0zM14 8h4v10h-4z'} />
    </svg>
  )
}

export function ModelPicker(props: ModelPickerProps) {
  return (
    <SegmentedControl
      aria-label="人物模型"
      value={props.model}
      onValueChange={(value) => {
        if (value) props.onChange(value)
      }}
      class="inline-flex shrink-0 rounded-full bg-paper-deep/70 p-[3px]"
    >
      <SegmentedControlItem value="default" class={optionClass} title="粗壮 · 手臂宽 4 像素">
        <Silhouette />
        粗壮
      </SegmentedControlItem>
      <SegmentedControlItem value="slim" class={optionClass} title="纤细 · 手臂宽 3 像素">
        <Silhouette slim />
        纤细
      </SegmentedControlItem>
    </SegmentedControl>
  )
}
