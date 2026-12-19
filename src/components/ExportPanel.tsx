import { Show, createMemo } from 'solid-js';
import { Button } from '@ui-sdk/solid/button';
import { Field, FieldLabel } from '@ui-sdk/solid/field';
import { Input, InputGroup } from '@ui-sdk/solid/input';
import type { ComposeStats } from '../core/compose';
import type { DownloadStatus } from '../model/workspace';
import { IconCheck, IconDownload, IconLockKeyhole } from './icons';

interface ExportPanelProps {
  stats: ComposeStats | null;
  outputStem: string;
  fallbackStem: string;
  ready: boolean;
  pending: boolean;
  status: DownloadStatus;
  error: string | null;
  onChangeStem: (value: string) => void;
  onBlurStem: () => void;
  onDownload: () => void;
}

const countFormatter = new Intl.NumberFormat('zh-CN');

function formatCoverage(stats: ComposeStats): string {
  if (stats.changedPixels === 0) return '0%';
  const percent = stats.coverage * 100;
  if (percent < 0.1) return '<0.1%';
  return `${percent.toFixed(1)}%`;
}

export function ExportPanel(props: ExportPanelProps) {
  const saved = () => props.status === 'saved';
  const buttonLabel = createMemo(() => {
    if (props.pending) return '正在准备皮肤…';
    if (props.status === 'saved') return '已开始下载';
    if (props.status === 'error') return '重新下载 PNG';
    return '下载皮肤 PNG';
  });

  return (
    <section
      class="mt-auto border-t border-dashed border-line-strong bg-[#f8f3ed] px-5 pt-3 pb-[13px] max-[1260px]:px-[18px] max-[840px]:px-5 max-[840px]:pt-4 max-[840px]:pb-[18px] max-[720px]:px-4 max-[720px]:pt-3.5 max-[720px]:pb-[15px]"
      aria-labelledby="export-title"
    >
      <div class="mb-2 flex items-center justify-between gap-3">
        <h2 id="export-title" class="m-0 text-[12.5px] font-bold tracking-[0.06em] text-ink-soft">
          导出皮肤
        </h2>
        <span class="font-mono text-[10.5px] tracking-[0.02em] text-muted">PNG</span>
      </div>

      <Field
        name="output-stem"
        class="flex flex-col gap-1.5 max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px]"
      >
        <FieldLabel class="text-[11px] font-semibold tracking-[0.04em] text-muted">文件名</FieldLabel>
        <InputGroup class="flex h-10 items-center rounded-[11px] border border-line bg-card-bright px-3 transition-[border-color,box-shadow] duration-200 focus-within:border-sakura-500 focus-within:shadow-[0_0_0_3px_rgba(228,98,178,0.14)]">
          <Input
            id="output-stem"
            type="text"
            value={props.outputStem}
            placeholder={props.fallbackStem}
            onValueChange={(value) => props.onChangeStem(value)}
            onBlur={() => props.onBlurStem()}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            class="w-full min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[12.5px] font-medium text-ink outline-none placeholder:text-muted/55"
          />
          <span class="ml-0.5 flex-shrink-0 font-mono text-[12.5px] text-muted">.png</span>
        </InputGroup>
      </Field>

      <dl
        data-name="export-stats"
        class="my-[10px] grid grid-cols-[1.15fr_1fr_1.15fr] border-y border-dashed border-line-strong py-[9px] max-[840px]:mx-auto max-[840px]:w-full max-[840px]:max-w-[380px] max-[720px]:my-[10px]"
      >
        <div class="flex min-w-0 flex-col gap-[3px] pr-[11px]">
          <dt class="text-[10.5px] tracking-[0.02em] whitespace-nowrap text-muted">尺寸</dt>
          <dd class="m-0 flex items-baseline gap-[5px] font-mono text-[13.5px] leading-[1.35] font-semibold whitespace-nowrap text-ink">
            {props.stats ? `${props.stats.width} × ${props.stats.height}` : '—'}
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-[3px] border-l border-line px-[11px]">
          <dt class="text-[10.5px] tracking-[0.02em] whitespace-nowrap text-muted">叠加像素</dt>
          <dd class="m-0 flex items-baseline gap-[5px] font-mono text-[13.5px] leading-[1.35] font-semibold whitespace-nowrap text-ink">
            {props.stats ? countFormatter.format(props.stats.appliedPixels) : '—'}
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-[3px] border-l border-line pl-[11px]">
          <dt class="text-[10.5px] tracking-[0.02em] whitespace-nowrap text-muted">改动像素</dt>
          <dd class="m-0 flex items-baseline gap-[5px] font-mono text-[13.5px] leading-[1.35] font-semibold whitespace-nowrap text-ink">
            {props.stats ? countFormatter.format(props.stats.changedPixels) : '—'}
            <Show when={props.stats}>
              {(stats) => (
                <small class="rounded-[4px] bg-sakura-50 px-1 py-px text-[10px] font-medium text-sakura-700">
                  {formatCoverage(stats())}
                </small>
              )}
            </Show>
          </dd>
        </div>
      </dl>

      <Button
        type="button"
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

      <div class="mt-2 min-h-[17px]">
        <Show
          when={props.error}
          fallback={
            <p class="m-0 flex items-center justify-center gap-1.5 text-center text-[11px] leading-[1.5] text-muted">
              <IconLockKeyhole class="size-[13px]" />
              文件只在本机处理，不会上传。
            </p>
          }
        >
          {(error) => (
            <p
              class="m-0 flex items-center justify-center gap-1.5 text-center text-[11px] leading-[1.5] text-[#a43a50]"
              role="alert"
            >
              {error()}
            </p>
          )}
        </Show>
      </div>
    </section>
  );
}
