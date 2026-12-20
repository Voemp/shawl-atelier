import { Button } from '@ui-sdk/solid/button'
import { Show, createEffect, createMemo, createSignal } from 'solid-js'

import {
  authorCredit,
  parseAuthorProfile,
  selectAuthorState,
  type AuthorId,
  type AuthorState,
  type AuthorUid,
} from '../core/authors'
import { createDelayedLoading } from '../hooks/createDelayedLoading'
import { IconRotateCcw } from './icons'

async function fetchProfile(uid: AuthorUid, signal: AbortSignal) {
  try {
    const response = await fetch(`/api/author?uid=${uid}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      cache: 'no-store',
    })
    if (!response.ok) return null
    return parseAuthorProfile(uid, await response.json())
  } catch {
    return null
  }
}

export function AuthorCredit(props: { author: AuthorId; styleId: string }) {
  let link: HTMLAnchorElement | undefined
  const credit = createMemo(() => authorCredit(props.author))
  const uid = createMemo(() => credit().uid)
  const styleId = createMemo(() => props.styleId)
  const [state, setState] = createSignal<AuthorState>((previous) => {
    // 同作者切款只重试失败的请求，换作者则在本次渲染中清空旧资料。
    styleId()
    return selectAuthorState(uid(), previous)
  })
  const profile = createMemo(() => {
    const current = state()
    return current.kind === 'success' ? current.profile : null
  })
  const authorName = createMemo(() => profile()?.name ?? (uid() ? '查看作者主页' : credit().name))
  const authorPlatform = createMemo(() => (uid() ? 'B 站' : credit().platform))
  const showPending = createDelayedLoading(() => {
    const current = state()
    return current.kind === 'loading' ? current.uid : null
  })

  function startRequest(id: AuthorUid) {
    const request = new AbortController()
    const load = async () => {
      const data = await fetchProfile(id, request.signal)
      if (request.signal.aborted) return
      setState(data ? { kind: 'success', uid: id, profile: data } : { kind: 'failed', uid: id })
    }
    void load()
    return () => request.abort()
  }

  createEffect(state, (current) =>
    current.kind === 'loading' ? startRequest(current.uid) : undefined,
  )

  function retry() {
    link?.focus({ preventScroll: true })
    setState((current) => (current.kind === 'failed' ? selectAuthorState(current.uid) : current))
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
        <Show when={state().kind === 'failed'}>
          <Button
            aria-label="重试加载作者资料"
            title="作者资料加载失败，点击重试"
            onClick={retry}
            class="motion-interactive motion-press grid size-8 place-items-center rounded-full text-sakura-700 hover:bg-sakura-50 focus-visible:outline-2 focus-visible:outline-sakura-700"
          >
            <IconRotateCcw />
          </Button>
        </Show>
        <output class="sr-only">
          {showPending()
            ? '正在加载作者资料'
            : state().kind === 'failed'
              ? '作者资料加载失败'
              : profile()?.name}
        </output>
      </span>
      <a
        ref={(el) => {
          link = el
        }}
        data-name="shawl-author"
        aria-busy={state().kind === 'loading' ? 'true' : 'false'}
        href={credit().href}
        target="_blank"
        rel="noopener noreferrer"
        title={`在${credit().platform}查看作者主页`}
        class="group motion-interactive motion-press ml-auto inline-flex min-h-8 min-w-0 items-center gap-[6px] rounded text-[13px] font-semibold text-ink-soft hover:text-sakura-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-700"
      >
        <Show when={uid()}>
          <span class="size-6 shrink-0" aria-hidden="true">
            <Show when={profile()?.avatar} keyed>
              {(avatar) => (
                <img
                  referrerpolicy="no-referrer"
                  src={avatar}
                  onError={(event) => {
                    event.currentTarget.hidden = true
                  }}
                  class="size-6 rounded-full border border-line object-cover"
                  alt=""
                />
              )}
            </Show>
          </span>
        </Show>
        <span
          data-name="author-name"
          class={[
            'motion-interactive min-w-0 max-w-[min(10em,32vw)] shrink truncate underline decoration-current/30 underline-offset-4 group-hover:decoration-current',
          ]}
        >
          {authorName()}
        </span>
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
          {!uid() || profile() ? `的${credit().platform}主页` : ''}（在新标签页打开）
        </span>
      </a>
    </div>
  )
}
