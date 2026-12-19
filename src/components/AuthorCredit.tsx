import { Show, createEffect, createMemo, createSignal } from 'solid-js'

import { authorCredit, type AuthorId, type AuthorUid } from '../core/authors'

interface AuthorProfile {
  uid: AuthorUid
  name: string
  avatar: string
}

async function fetchProfile(uid: AuthorUid, signal: AbortSignal): Promise<AuthorProfile | null> {
  try {
    const response = await fetch(`/api/author?uid=${uid}`, { signal, cache: 'no-store' })
    if (!response.ok) return null
    const data: unknown = await response.json()
    if (
      !data ||
      typeof data !== 'object' ||
      !('name' in data) ||
      !('avatar' in data) ||
      typeof data.name !== 'string' ||
      typeof data.avatar !== 'string'
    )
      return null
    return { uid, name: data.name, avatar: data.avatar }
  } catch {
    return null
  }
}

export function AuthorCredit(props: { author: AuthorId }) {
  const credit = createMemo(() => authorCredit(props.author))
  const uid = createMemo(() => credit().uid)
  const [profile, setProfile] = createSignal<AuthorProfile | null>(null)
  const visible = () => (profile()?.uid === uid() ? profile() : null)
  const [failedAvatar, setFailedAvatar] = createSignal<string | null>(null)

  createEffect(uid, (id) => {
    const request = new AbortController()
    const load = async () => {
      const data = id ? await fetchProfile(id, request.signal) : null
      if (!request.signal.aborted) {
        setFailedAvatar(null)
        setProfile(data)
      }
    }
    void load()
    return () => request.abort()
  })

  return (
    <div class="flex min-h-8 min-w-0 items-center justify-between gap-2 text-xs text-muted">
      <span class="shrink-0">披肩作者</span>
      <a
        data-name="shawl-author"
        href={credit().href}
        target="_blank"
        rel="noopener noreferrer"
        title={`在${credit().platform}查看作者主页`}
        class="group inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded text-[13px] font-semibold text-ink-soft hover:text-sakura-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-700"
      >
        <Show when={visible()?.avatar && visible()?.avatar !== failedAvatar()}>
          <img
            referrerpolicy="no-referrer"
            src={visible()?.avatar}
            onError={(event) => setFailedAvatar(event.currentTarget.src)}
            class="size-6 shrink-0 rounded-full border border-line object-cover"
            alt=""
          />
        </Show>
        <span class="truncate underline decoration-current/30 underline-offset-4 group-hover:decoration-current">
          {visible()?.name || credit().name}
        </span>
        <Show when={!uid() || visible()}>
          <span class="shrink-0 text-xs font-normal text-muted" aria-hidden="true">
            {uid() ? 'B 站' : credit().platform}
          </span>
        </Show>
        <svg viewBox="0 0 12 12" fill="none" class="size-3 shrink-0" aria-hidden="true">
          <path d="M2.5 9.5 9.5 2.5m-6 0h6v6" stroke="currentColor" stroke-width="1.4" />
        </svg>
        <span class="sr-only">
          {!uid() || visible() ? `的${credit().platform}主页` : ''}（在新标签页打开）
        </span>
      </a>
    </div>
  )
}
