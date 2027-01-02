import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/solid/alert-dialog'

import { shopName } from '../brand'
import { BrandMark } from './BrandMark'
import { IconShieldCheck } from './icons'

interface SiteHeaderProps {
  canReset: boolean
  onReset: () => void
}

export function SiteHeader(props: SiteHeaderProps) {
  return (
    <header class="@container flex min-h-[72px] shrink-0 items-center justify-between gap-4 py-1 max-[720px]:min-h-14 max-[720px]:gap-[6px] short-desktop:min-h-14">
      <div class="flex min-w-0 items-center gap-[11px] max-[720px]:gap-[9px]">
        <BrandMark />
        <div class="flex min-w-0 items-center gap-3.5 max-[720px]:gap-2.5 @max-[28rem]:flex-col @max-[28rem]:items-start @max-[28rem]:gap-0.5">
          <span class="font-display text-[25px] leading-none tracking-[0.05em] whitespace-nowrap text-ink max-[720px]:text-[21px] max-[380px]:text-[20px]">
            {shopName}
          </span>
          <span class="text-xs leading-4 break-keep text-muted @min-[28rem]:border-l @min-[28rem]:border-line-strong @min-[28rem]:pl-3.5 @min-[28rem]:font-medium @min-[28rem]:tracking-[0.03em] @min-[28rem]:max-[720px]:pl-2.5 min-[720px]:text-[13px]">
            Minecraft 皮肤披肩合成
          </span>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2.5 max-[720px]:gap-1 @max-[20rem]:flex-col @max-[20rem]:gap-0">
        <AlertDialog
          onOpenChange={(open, details) => {
            if (!open && details.returnValue === 'confirm') props.onReset()
          }}
        >
          <AlertDialogTrigger
            type="button"
            disabled={!props.canReset}
            title={props.canReset ? '回到示例皮肤与樱花披肩' : '当前已是示例搭配'}
            class="motion-interactive motion-press h-8 rounded-full bg-transparent px-2.5 text-[12.5px] font-semibold whitespace-nowrap text-ink-soft enabled:hover:bg-ink/5 enabled:hover:text-ink disabled:cursor-default disabled:opacity-[0.38] data-[disabled]:cursor-default data-[disabled]:opacity-[0.38] max-[840px]:h-11 max-[720px]:px-2 max-[720px]:text-xs"
          >
            恢复示例
          </AlertDialogTrigger>
          <AlertDialogBackdrop class="fixed inset-0 bg-ink/30 backdrop-blur-[2px] transition-opacity duration-160 ease-ui data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
          <AlertDialogContent class="fixed inset-0 m-auto h-fit w-[min(calc(100vw-2rem),380px)] rounded-[22px] border border-line bg-card p-6 text-ink shadow-card transition-[opacity,scale] duration-180 ease-ui data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none">
            <AlertDialogTitle class="m-0 font-display text-[22px] leading-snug font-normal text-ink">
              恢复示例搭配？
            </AlertDialogTitle>
            <AlertDialogDescription class="mt-2 mb-0 text-[13px] leading-[1.65] text-muted">
              当前皮肤、披肩图层、模型选择和文件名都会回到默认示例。
            </AlertDialogDescription>
            <div class="mt-5 flex items-center justify-end gap-2.5">
              <AlertDialogClose class="motion-interactive motion-press inline-flex h-9 items-center justify-center rounded-full border border-line-strong bg-card-bright px-4 text-[13px] font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink max-[840px]:h-11">
                取消
              </AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                class="motion-interactive motion-press inline-flex h-9 items-center justify-center rounded-full bg-ink px-4 text-[13px] font-semibold text-card-bright shadow-button hover:shadow-button-hover max-[840px]:h-11"
              >
                确认恢复
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
        <span class="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card-bright/70 px-3 text-xs font-semibold whitespace-nowrap text-ink-soft shadow-[0_1px_0_rgba(255,255,255,0.72)_inset] max-[720px]:h-[30px] max-[720px]:gap-[5px] max-[720px]:px-[9px] max-[380px]:hidden">
          <IconShieldCheck class="size-3.5 text-[#3f7a5c] max-[720px]:size-[13px]" />
          只在本机处理
        </span>
      </div>
    </header>
  )
}
