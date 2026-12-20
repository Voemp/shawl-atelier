import { wordmark } from '../brand'

const linkClass =
  'motion-interactive motion-press inline-flex min-h-6 items-center rounded-sm px-1 underline decoration-muted/40 underline-offset-4 hover:text-ink hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-sakura-700 max-[840px]:min-h-11'

export function SiteFooter() {
  return (
    <footer class="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-xs text-muted short-desktop:py-0.5">
      <div class="flex items-baseline gap-x-2 gap-y-0.5 max-[380px]:flex-col">
        <span>© 2026 Voemp</span>
        <span aria-hidden="true" class="max-[380px]:hidden">
          ·
        </span>
        <span class="font-latin text-[13px] italic">{wordmark}</span>
      </div>

      <span class="text-center leading-relaxed max-[840px]:order-first max-[840px]:w-full max-[840px]:pt-2 max-[840px]:text-balance">
        非 Minecraft 官方工具，与 Mojang 或 Microsoft 无关联，未获其认可。
      </span>

      <nav aria-label="项目与开发者" class="flex shrink-0 items-center gap-2">
        <a
          href="https://github.com/Voemp/shawl-atelier"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub 仓库（在新标签页打开）"
          class={linkClass}
        >
          GitHub
        </a>
        <a
          href="https://voemp.top/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="开发者主页（在新标签页打开）"
          class={linkClass}
        >
          开发者主页
        </a>
      </nav>
    </footer>
  )
}
