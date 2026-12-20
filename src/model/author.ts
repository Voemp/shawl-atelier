import { createEffect, createMemo, createSignal } from 'solid-js'

import {
  authorCredit,
  selectAuthorState,
  type AuthorId,
  type AuthorProfile,
  type AuthorState,
} from '../core/authors'
import { authorProfileLoader } from '../lib/author-profile'

interface AuthorView {
  readonly credit: ReturnType<typeof authorCredit>
  readonly profile: AuthorProfile | null
}

export function createAuthorProfile(
  readAuthor: () => AuthorId,
  readStyle: () => string,
  loader = authorProfileLoader,
) {
  const author = createMemo(readAuthor)
  const styleId = createMemo(readStyle)
  const selected = createMemo(() => authorCredit(author()))
  const [state, setState] = createSignal<AuthorState>((previous) => {
    const { uid } = selected()
    // 只有失败后切款才需要重试。同一款的素材加载进度不会触发重试。
    if (uid) styleId()
    const next = selectAuthorState(uid, previous)
    if (next.kind !== 'loading' || next === previous) return next
    const profile = loader.peek(next.uid)
    return profile ? { kind: 'success', uid: next.uid, profile } : next
  })

  const request = createMemo(() => {
    const current = state()
    return current.kind === 'loading' ? current : null
  })
  const pendingUid = () => request()?.uid ?? null

  // 提交选择后才发请求，避免挂起图库。失败和切款可能同批发生，重试要区分同 UID 的两次加载。
  createEffect(request, (current) => {
    if (!current) return () => {}
    const { uid } = current
    let active = true
    void loader.load(uid).then((profile) => {
      if (!active) return null
      return setState(profile ? { kind: 'success', uid, profile } : { kind: 'failed', uid })
    })
    return () => {
      active = false
    }
  })

  const view = createMemo<AuthorView | null>((previous) => {
    const current = state()
    if (current.kind === 'loading') return previous ?? null
    return { credit: selected(), profile: current.kind === 'success' ? current.profile : null }
  })
  const visibleCredit = createMemo(() => view()?.credit ?? selected())
  const profile = () => view()?.profile ?? null
  const failed = () => state().kind === 'failed'

  function retry() {
    setState((current) => (current.kind === 'failed' ? selectAuthorState(current.uid) : current))
  }

  return { visibleCredit, profile, pendingUid, failed, retry }
}
