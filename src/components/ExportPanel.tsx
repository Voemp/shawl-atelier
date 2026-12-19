import { Button } from '@ui-sdk/solid/button'
import { Field, FieldLabel } from '@ui-sdk/solid/field'
import { Input, InputGroup } from '@ui-sdk/solid/input'
import { Show, createMemo } from 'solid-js'

import type { ComposeStats } from '../core/compose'
import type { DownloadFeedback } from '../model/download'

import { IconCheck, IconDownload, IconLockKeyhole } from './icons'

interface ExportPanelProps {
  stats: ComposeStats | null
  outputStem: string
  fallbackStem: string
  ready: boolean
  pending: boolean
  feedback: DownloadFeedback
  retained: string | null
  onChangeStem: (value: string) => void
  onBlurStem: () => void
  onDownload: () => void
}

const countFormatter = new Intl.NumberFormat('zh-CN')

function formatCoverage(stats: ComposeStats): string {
  if (stats.changedPixels === 0) return '0%'
  const percent = stats.coverage * 100
  if (percent < 0.1) return '<0.1%'
  return `${percent.toFixed(1)}%`
}

export function ExportPanel(props: ExportPanelProps) {
  const saved = () => props.feedback.kind === 'saved'
  const errorMessage = () => (props.feedback.kind === 'error' ? props.feedback.message : null)
  const buttonLabel = createMemo(() => {
    if (props.pending) return '正在准备皮肤…'
    if (saved()) return '已开始下载'
    if (errorMessage()) return '重新下载 PNG'
    return '下载皮肤 PNG'
  })

  return (
    <section
      class="bg-[#f8f3ed] px-5 pt-3 pb-[13px] max-[1260px]:px-[18px] max-[840px]:p-4 short-desktop:py-2.5"
      aria-labelledby="export-title"
    >
      <h2
        id="export-title"
        class="mx-auto mb-2 max-w-[380px] text-sm font-bold text-ink short-desktop:mb-1.5"
      >
        导出皮肤
      </h2>

      <p class="mx-auto mb-2 max-w-[380px] text-xs leading-[1.6] text-muted">
        PNG 只包含皮肤和披肩。披风与鞘翅仅供预览。
      </p>

      <Field name="output-stem" class="mx-auto w-full max-w-[380px]">
        <FieldLabel class="sr-only">文件名</FieldLabel>
        <InputGroup class="flex h-10 items-center rounded-[11px] border border-muted/75 bg-card-bright px-3 transition-[border-color,box-shadow] duration-200 focus-within:border-sakura-700 focus-within:shadow-[0_0_0_3px_rgba(228,98,178,0.14)] max-[840px]:h-11">
          <Input
            id="output-stem"
            type="text"
            value={props.outputStem}
            title={`${props.outputStem || props.fallbackStem}.png`}
            placeholder={props.fallbackStem}
            onValueChange={(value) => props.onChangeStem(value)}
            onBlur={() => props.onBlurStem()}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            class="w-full min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[12.5px] font-medium text-ink outline-none placeholder:text-muted max-[840px]:text-base"
          />
          <span class="ml-0.5 flex-shrink-0 font-mono text-[12.5px] text-muted">.png</span>
        </InputGroup>
      </Field>

      <dl
        data-name="export-stats"
        class="mx-auto my-2.5 grid w-full max-w-[380px] gap-y-1 border-y border-dashed border-line-strong py-2 text-xs leading-[18px] text-muted short-desktop:my-1.5 short-desktop:gap-y-0.5 short-desktop:py-1.5"
      >
        <div class="flex items-baseline justify-between gap-2">
          <dt>尺寸</dt>
          <dd class="font-mono text-[13.5px] font-semibold text-ink">
            {props.stats ? `${props.stats.width} × ${props.stats.height}` : '—'}
          </dd>
        </div>
        <div class="flex items-baseline justify-between gap-2">
          <dt>叠加像素</dt>
          <dd class="font-mono text-[13.5px] font-semibold text-ink">
            {props.stats ? countFormatter.format(props.stats.appliedPixels) : '—'}
          </dd>
        </div>
        <div class="flex items-baseline justify-between gap-2">
          <dt>改动像素</dt>
          <dd class="flex flex-wrap items-baseline justify-end gap-x-2 font-mono text-[13.5px] font-semibold text-ink">
            <Show when={props.stats}>
              {(stats) => (
                <small class="rounded-[4px] bg-sakura-50 px-1 text-xs font-medium text-sakura-700">
                  {formatCoverage(stats())}
                </small>
              )}
            </Show>
            {props.stats ? countFormatter.format(props.stats.changedPixels) : '—'}
          </dd>
        </div>
      </dl>

      <Show when={props.retained}>
        <p id="export-retained" class="mx-auto mb-2 max-w-[380px] text-xs leading-5 text-[#a43a50]">
          更换未生效，导出仍使用上一次载入的{props.retained}。
        </p>
      </Show>

      <Button
        type="button"
        aria-describedby={props.retained ? 'export-retained' : undefined}
        disabled={!props.ready}
        data-saved={saved() ? '' : undefined}
        onClick={() => props.onDownload()}
        class="group flex h-12 w-full items-center justify-between gap-3 rounded-[13px] bg-ink pr-2.5 pl-[18px] text-[13.5px] font-semibold tracking-[0.02em] text-[#fffaf5] shadow-button transition-[transform,background-color,box-shadow,opacity] duration-200 hover:-translate-y-px hover:bg-[#35242f] hover:shadow-button-hover active:translate-y-0 active:scale-[0.995] disabled:cursor-default disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0 data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[disabled]:shadow-none data-[saved]:bg-[#2e5a48] data-[saved]:hover:bg-[#2e5a48] max-[840px]:mx-auto max-[840px]:max-w-[380px] max-[720px]:h-[46px]"
      >
        <span>{buttonLabel()}</span>
        <Show
          when={saved()}
          fallback={
            <span
              class="grid size-[31px] flex-shrink-0 place-items-center rounded-[9px] bg-sakura-400 text-ink transition-[background-color,transform] duration-200 group-hover:translate-y-px group-hover:bg-sakura-300"
              aria-hidden="true"
            >
              <IconDownload class="size-[17px]" />
            </span>
          }
        >
          <span
            class="grid size-[31px] flex-shrink-0 place-items-center rounded-[9px] bg-[#bfe3cb] text-[#1f4738]"
            aria-hidden="true"
          >
            <IconCheck class="size-[17px]" />
          </span>
        </Show>
      </Button>

      <Show
        when={errorMessage()}
        fallback={
          <p class="mt-2 hidden items-center justify-center gap-1.5 text-center text-xs leading-[1.5] text-muted max-[380px]:flex">
            <IconLockKeyhole class="size-[13px]" />
            文件只在本机处理，不会上传。
          </p>
        }
      >
        {(error) => (
          <p class="mt-2 text-center text-xs leading-[1.5] text-[#a43a50]" role="alert">
            {error()}
          </p>
        )}
      </Show>
    </section>
  )
}
