import type { JSX } from '@solidjs/web'

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/solid/segmented-control'
import { TabsIndicator, TabsList, TabsTab } from '@ui-sdk/solid/tabs'
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { For, Show } from 'solid-js'

interface ChoiceProps<T extends string> {
  label: string
  value: T | null
  onChange: (value: T) => void
  class?: string
}

interface ChoiceList<T extends string> {
  items: readonly { readonly id: T; readonly label: string }[]
}

interface ChoiceBarProps<T extends string> extends ChoiceProps<T> {
  variant: 'pill' | 'compact' | 'gallery'
  description?: string
  badge?: JSX.Element
  children: JSX.Element
}

function trackSlide(event: TransitionEvent) {
  if (event.propertyName !== 'translate' || !(event.target instanceof HTMLElement)) return
  event.target.toggleAttribute('data-sliding', event.type === 'transitionrun')
}

const slideEvents = {
  onTransitionRun: trackSlide,
  onTransitionCancel: trackSlide,
  onTransitionEnd: trackSlide,
}

export function ChoiceBar<T extends string>(props: ChoiceBarProps<T>) {
  return (
    <SegmentedControl
      aria-label={props.label}
      aria-description={props.description}
      title={props.description}
      class={['choice-track', props.class]}
      data-variant={props.variant}
      value={props.value}
      onValueChange={(next) => {
        if (next !== null) props.onChange(next)
      }}
    >
      <SegmentedControlIndicator class="choice-indicator" {...slideEvents}>
        {props.badge}
      </SegmentedControlIndicator>
      {props.children}
    </SegmentedControl>
  )
}

export function ChoiceItem(props: {
  value: string
  title?: string
  class?: string
  children: JSX.Element
}) {
  return (
    <SegmentedControlItem
      value={props.value}
      title={props.title}
      class={['choice-item motion-interactive', props.class]}
    >
      <span class="choice-label">{props.children}</span>
    </SegmentedControlItem>
  )
}

export function ChoiceTabs(props: ChoiceList<string> & { label: string }) {
  return (
    <TabsList
      aria-label={props.label}
      data-variant="inset"
      class="choice-track grid auto-cols-fr grid-flow-col gap-[3px] rounded-[11px] border border-ink/5 bg-[#f0e9e2] p-[3px]"
    >
      <TabsIndicator class="choice-indicator" />
      <For each={props.items}>
        {(item) => (
          <TabsTab
            value={item.id}
            class="choice-item motion-interactive h-[29px] px-1 max-[840px]:h-10"
          >
            <span class="choice-label">{item.label}</span>
          </TabsTab>
        )}
      </For>
    </TabsList>
  )
}

export function ChoiceToggles<T extends string>(props: ChoiceProps<T> & ChoiceList<T>) {
  const index = () => props.items.findIndex((item) => item.id === props.value)
  return (
    <ToggleGroup<T>
      aria-label={props.label}
      data-variant="dock"
      class={['choice-track grid auto-cols-fr grid-flow-col', props.class]}
      deselectable={false}
      value={props.value === null ? [] : [props.value]}
      onValueChange={(values) => {
        const next = values.at(0)
        if (next) props.onChange(next)
      }}
    >
      {/* 拖动视角后允许无选中项。工具栏等宽，用第一列定位滑块，不额外测量 DOM。 */}
      <Show when={index() >= 0}>
        <span
          aria-hidden="true"
          class="choice-indicator"
          {...slideEvents}
          data-visible=""
          style={{ '--choice-index': index() }}
        />
      </Show>
      <For each={props.items}>
        {(item) => (
          <Toggle
            value={item.id}
            class="choice-item motion-interactive h-[30px] px-2.5 max-[840px]:h-10 @max-[23rem]:px-0"
          >
            <span class="choice-label">{item.label}</span>
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  )
}
