import { Show } from 'solid-js'

import { watermark } from '../brand'
import { STAGE_THEMES, type StageTheme } from '../core/stage-themes'

export function StageBackdrop(props: { theme: StageTheme }) {
  const palette = () => STAGE_THEMES[props.theme]
  const background = () => {
    const [center, middle, edge] = palette().stops
    return `radial-gradient(120% 82% at 50% 28%, ${center} 0%, ${middle} 48%, ${edge} 100%)`
  }
  return (
    <div
      class="absolute inset-0 overflow-hidden select-none"
      data-theme={props.theme}
      style={{ background: background(), color: palette().ink }}
    >
      <span class="absolute bottom-[78px] left-6 font-latin text-[clamp(64px,7vw,118px)] leading-[0.8] font-[380] italic tracking-[-0.04em] opacity-[0.075] max-[720px]:bottom-[68px] max-[720px]:left-3.5 max-[720px]:text-[64px] @max-[368px]:bottom-[116px]">
        {watermark}
      </span>
      <span class="stage-grid absolute -right-[20%] -bottom-[12%] -left-[20%] h-[46%] opacity-[0.075]" />
      <Show when={palette().motif}>
        <Show
          when={palette().motif === 'bloom'}
          fallback={
            <>
              <svg
                class="absolute top-[14%] left-[8%] size-7 opacity-50 max-[720px]:size-5"
                viewBox="0 0 16 16"
                shape-rendering="crispEdges"
              >
                <path d={palette().motif} fill={palette().accent} fill-rule="evenodd" />
              </svg>
              <svg
                class="absolute top-[26%] right-[7%] size-5 opacity-35 max-[720px]:size-4"
                viewBox="0 0 16 16"
                shape-rendering="crispEdges"
              >
                <path d={palette().motif} fill={palette().accent} fill-rule="evenodd" />
              </svg>
            </>
          }
        >
          <span class="stage-bloom absolute top-[15%] left-[9%] size-[6px] [--unit:6px]" />
          <span class="stage-bloom absolute top-[27%] right-[8%] size-[4px] opacity-75 [--unit:4px]" />
        </Show>
      </Show>
    </div>
  )
}
