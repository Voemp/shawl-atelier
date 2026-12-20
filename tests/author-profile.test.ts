import { createRoot, createSignal, flush } from 'solid-js'
import { expect, it, onTestFinished, vi } from 'vitest'

import {
  AUTHOR_UIDS,
  authorCredit,
  type AuthorId,
  type AuthorProfile,
  type AuthorUid,
} from '../src/core/authors'
import { createDelayedLoading } from '../src/hooks/createDelayedLoading'
import { createAuthorProfileLoader, type AuthorProfileFetcher } from '../src/lib/author-profile'
import { createAuthorProfile } from '../src/model/author'

const [a, b] = AUTHOR_UIDS
const alice = { name: '甲', avatar: 'https://i0.hdslb.com/bfs/face/a.jpg' }
const bob = { name: '乙', avatar: 'https://i0.hdslb.com/bfs/face/b.jpg' }

function setup() {
  vi.useFakeTimers()
  const requests = new Map<AuthorUid, (profile: AuthorProfile | null) => void>()
  const fetchProfile = vi.fn<AuthorProfileFetcher>(
    (uid) => new Promise((resolve) => requests.set(uid, resolve)),
  )
  const loader = createAuthorProfileLoader(fetchProfile)
  const load = vi.spyOn(loader, 'load')
  const model = createRoot((dispose) => {
    const [selection, setSelection] = createSignal<{ author: AuthorId; id: string }>({
      author: a,
      id: '1',
    })
    const author = createAuthorProfile(
      () => selection().author,
      () => selection().id,
      loader,
    )
    const spinner = createDelayedLoading(author.pendingUid)
    function select(id: AuthorId, style = '1') {
      setSelection({ author: id, id: style })
      flush()
    }
    return { ...author, spinner, selection, select, dispose }
  })
  onTestFinished(() => {
    model.dispose()
    vi.useRealTimers()
  })
  flush()

  async function respond(uid: AuthorUid, profile: AuthorProfile | null) {
    const finish = requests.get(uid)
    if (!finish) throw new Error('没有待处理的作者请求')
    requests.delete(uid)
    finish(profile)
    await vi.advanceTimersByTimeAsync(0)
    flush()
  }

  return { ...model, fetchProfile, loader, load, respond }
}

it('切换立即生效，等待时保留完整署名，同作者切款不重复订阅或重新计时', async () => {
  const model = setup()
  expect(model.pendingUid()).toBe(a)
  expect(model.visibleCredit().href).toBe(authorCredit(a).href)
  expect(model.profile()).toBeNull()
  await model.respond(a, alice)

  model.select(b)
  expect(model.selection().author).toBe(b)
  expect(model.pendingUid()).toBe(b)
  vi.advanceTimersByTime(200)
  model.select(b, '2')
  vi.advanceTimersByTime(99)
  flush()
  expect(model.spinner()).toBe(false)
  vi.advanceTimersByTime(1)
  flush()
  expect(model.spinner()).toBe(true)
  expect(model.visibleCredit().href).toBe(authorCredit(a).href)
  expect(model.profile()).toBe(alice)
  await model.respond(b, bob)
  expect(model.spinner()).toBe(false)
  expect(model.visibleCredit().href).toBe(authorCredit(b).href)
  expect(model.profile()).toBe(bob)
  model.select(b, '3')
  expect(model.load).toHaveBeenCalledTimes(2)
})

it('换作者重新计时，站外作者立即显示，迟到的成功资料只进入缓存', async () => {
  const model = setup()
  vi.advanceTimersByTime(200)
  model.select(b)
  vi.advanceTimersByTime(299)
  flush()
  expect(model.spinner()).toBe(false)
  vi.advanceTimersByTime(1)
  flush()
  expect(model.spinner()).toBe(true)
  model.select('tornpaint')
  expect(model.spinner()).toBe(false)
  expect(model.pendingUid()).toBeNull()
  await model.respond(b, bob)
  await model.respond(a, null)
  expect(model.visibleCredit()).toEqual(authorCredit('tornpaint'))
  expect(model.failed()).toBe(false)
  model.select(b)
  expect(model.pendingUid()).toBeNull()
  expect(model.profile()).toBe(bob)
  expect(model.load).toHaveBeenCalledTimes(2)
})

it('切回请求中的作者只发一次请求，迟到的响应不会覆盖当前署名', async () => {
  const model = setup()
  model.select(b)
  model.select(a)
  await model.respond(a, alice)
  await model.respond(b, bob)
  expect(model.profile()).toBe(alice)
  expect(model.visibleCredit().uid).toBe(a)
  model.select(b)
  expect(model.profile()).toBe(bob)
  expect(model.fetchProfile).toHaveBeenCalledTimes(2)
})

it('请求结束与选择新作者在同一批更新时，旧结果不会替换新选择', async () => {
  const model = setup()
  const change = model.loader.load(a).then(() => model.select(b))
  await model.respond(a, alice)
  await change
  expect(model.pendingUid()).toBe(b)
  expect(model.visibleCredit().uid).toBe(b)
  expect(model.profile()).toBeNull()
  await model.respond(b, bob)
  expect(model.profile()).toBe(bob)
})

it('失败与同作者切款在同一批更新时，重试仍有对应的请求', async () => {
  const model = setup()
  const change = model.loader.load(a).then(() => model.select(a, '2'))
  await model.respond(a, null)
  await change
  expect(model.fetchProfile).toHaveBeenCalledTimes(2)
  await model.respond(a, alice)
  expect(model.profile()).toBe(alice)
})

it('失败保留本人的主页，同款更新不重试，切款和手动操作可分别重试', async () => {
  const model = setup()
  await model.respond(a, alice)
  model.select(b)
  await model.respond(b, null)
  expect(model.visibleCredit().href).toBe(authorCredit(b).href)
  expect(model.profile()).toBeNull()
  model.select(b)
  expect(model.failed()).toBe(true)
  expect(model.load).toHaveBeenCalledTimes(2)
  model.select(b, '2')
  expect(model.pendingUid()).toBe(b)
  await model.respond(b, null)
  expect(model.failed()).toBe(true)
  model.retry()
  flush()
  expect(model.failed()).toBe(false)
  expect(model.pendingUid()).toBe(b)
  await model.respond(b, bob)
  expect(model.profile()).toBe(bob)
  expect(model.fetchProfile).toHaveBeenCalledTimes(4)
})

it('卸载清理延时，已发出的请求仍可填充页面缓存', async () => {
  const model = setup()
  model.dispose()
  await model.respond(a, alice)
  expect(vi.getTimerCount()).toBe(0)
  expect(model.loader.peek(a)).toBe(alice)
})
