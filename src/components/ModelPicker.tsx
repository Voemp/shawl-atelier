import type { JSX } from '@solidjs/web'

import type { PlayerModel } from '../core/contracts'

import { ChoiceBar, ChoiceItem } from './ChoiceBar'

interface ModelPickerProps {
  model: PlayerModel
  onChange: (model: PlayerModel) => void
}

const optionClass = 'h-7 px-3 max-[840px]:h-9 @max-[12rem]:px-1.5'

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
    <ChoiceBar
      label="人物模型"
      variant="pill"
      value={props.model}
      onChange={props.onChange}
      class="inline-flex shrink-0 rounded-full bg-paper-deep/70 p-[3px]"
    >
      <ChoiceItem value="default" class={optionClass} title="粗壮 · 手臂宽 4 像素">
        <Silhouette />
        粗壮
      </ChoiceItem>
      <ChoiceItem value="slim" class={optionClass} title="纤细 · 手臂宽 3 像素">
        <Silhouette slim />
        纤细
      </ChoiceItem>
    </ChoiceBar>
  )
}
