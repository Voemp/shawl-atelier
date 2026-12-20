import { Button } from '@ui-sdk/solid/button'
import { Show, createMemo } from 'solid-js'

import type { AuthorId } from '../core/authors'

import { createDelayedLoading } from '../hooks/createDelayedLoading'
import { createAuthorProfile } from '../model/author'
import { IconRotateCcw } from './icons'

export function AuthorCredit(props: { author: AuthorId; styleId: string }) {
  let link: HTMLAnchorElement | undefined
  const { visibleCredit, profile, pendingUid, failed, retry } = createAuthorProfile(
    () => props.author,
    () => props.styleId,
  )
  const showPending = createDelayedLoading(pendingUid)
  const authorName = createMemo(
    () => profile()?.name ?? (visibleCredit().uid ? '' : visibleCredit().name),
  )
  const authorPlatform = createMemo(() => (visibleCredit().uid ? 'B 站' : visibleCredit().platform))

  function retryProfile() {
    link?.focus({ preventScroll: true })
    retry()
  }

  return (
    <div class="flex min-h-8 min-w-0 items-center justify-between gap-x-2 gap-y-1 text-xs text-muted @max-[16rem]:flex-wrap">
      <span class="inline-flex shrink-0 items-center gap-1">
        披肩作者
        <Show when={showPending()}>
          <span
            data-name="author-pending"
            aria-hidden="true"
            class="loading-feedback size-3 rounded-full border-[1.5px] border-current border-t-transparent motion-safe:animate-spin"
          />
        </Show>
        <Show when={failed()}>
          <Button
            aria-label="重试加载作者资料"
            title="作者资料加载失败，点击重试"
            onClick={retryProfile}
            class="motion-interactive motion-press grid size-8 place-items-center rounded-full text-sakura-700 hover:bg-sakura-50 focus-visible:outline-2 focus-visible:outline-sakura-700"
          >
            <IconRotateCcw />
          </Button>
        </Show>
        <output class="sr-only">
          {showPending() ? '正在加载作者资料' : failed() ? '作者资料加载失败' : profile()?.name}
        </output>
      </span>
      <a
        ref={(el) => {
          link = el
        }}
        data-name="shawl-author"
        aria-busy={pendingUid() ? 'true' : 'false'}
        href={visibleCredit().href}
        target="_blank"
        rel="noopener noreferrer"
        title={`在${visibleCredit().platform}查看作者主页`}
        class="group motion-interactive motion-press ml-auto inline-flex min-h-8 min-w-0 items-center gap-[6px] rounded text-[13px] font-semibold text-ink-soft hover:text-sakura-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-700"
      >
        <Show when={profile()?.avatar} keyed>
          {(avatar) => (
            <img
              referrerpolicy="no-referrer"
              src={avatar}
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
              class="size-6 shrink-0 rounded-full border border-line object-cover"
              alt=""
            />
          )}
        </Show>
        <Show when={authorName()}>
          {(name) => (
            <span
              data-name="author-name"
              class="motion-interactive min-w-0 max-w-[min(10em,32vw)] shrink truncate underline decoration-current/30 underline-offset-4 group-hover:decoration-current"
            >
              {name()}
            </span>
          )}
        </Show>
        <span
          data-name="author-platform"
          class="shrink-0 text-xs font-normal text-muted"
          aria-hidden="true"
        >
          {authorPlatform()}
        </span>
        <svg viewBox="0 0 12 12" fill="none" class="size-3 shrink-0" aria-hidden="true">
          <path d="M2.5 9.5 9.5 2.5m-6 0h6v6" stroke="currentColor" stroke-width="1.4" />
        </svg>
        <span class="sr-only">
          {profile() || !visibleCredit().uid
            ? `的${visibleCredit().platform}主页`
            : `${visibleCredit().platform}主页`}
          （在新标签页打开）
        </span>
      </a>
    </div>
  )
}
