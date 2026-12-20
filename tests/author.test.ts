import { once } from 'node:events'
import { createServer } from 'node:http'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import author from '../api/author.ts'
import {
  AUTHOR_UIDS,
  authorCredit,
  parseAuthorProfile,
  selectAuthorState,
  type AuthorProfile,
  type AuthorState,
} from '../src/core/authors.ts'
import { createAuthorProfileLoader, type AuthorProfileFetcher } from '../src/lib/author-profile.ts'

// 客户端只访问本机临时端口，服务端的 fetch 始终由测试替代。
const localFetch = globalThis.fetch
const upstream = vi.fn<typeof fetch>()
const [uid, otherUid] = AUTHOR_UIDS
const face = 'https://i0.hdslb.com/bfs/face/example.jpg'
const card = { mid: uid, name: 'Test', face }
const profile = { name: card.name, avatar: face }
const success = { kind: 'success', uid, profile } satisfies AuthorState
let endpoint: string

function deferred<T>() {
  let resolve: ((value: T) => void) | undefined
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  if (!resolve) throw new Error('未能创建待处理的请求')
  return { promise, resolve }
}

const server = createServer((req, res) => {
  void author(req, res)
})

beforeAll(async () => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local port')
  endpoint = `http://127.0.0.1:${address.port}/api/author`
  return () => server[Symbol.asyncDispose]()
})

beforeEach(() => {
  vi.stubGlobal('fetch', upstream.mockReset())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function request(query: string, status: number, init?: RequestInit) {
  const response = await localFetch(`${endpoint}?${query}`, init)
  expect(response.status).toBe(status)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(response.headers.get('content-type')).toMatch(/^application\/json/)
  return response
}

it.each(AUTHOR_UIDS)('keeps the profile link without presenting %s as a name', (id) => {
  const credit = authorCredit(id)
  expect(credit.href).toBe(`https://space.bilibili.com/${id}`)
  expect(credit.name).not.toContain(id)
})

it('reuses a pending or successful request across styles and retries a failure', () => {
  const loading = selectAuthorState(uid)
  expect(loading).toEqual({ kind: 'loading', uid })
  expect(selectAuthorState(uid, loading)).toBe(loading)
  expect(selectAuthorState(uid, success)).toBe(success)
  expect(selectAuthorState(uid, { kind: 'failed', uid })).toEqual(loading)
})

it('drops old data when switching back before the next author responds', () => {
  const pending = selectAuthorState(otherUid, success)
  expect(pending).toEqual({ kind: 'loading', uid: otherUid })
  expect(selectAuthorState(uid, pending)).toEqual({ kind: 'loading', uid })
  const external = selectAuthorState(null, success)
  expect(external).toEqual({ kind: 'external', uid: null })
  expect(selectAuthorState(uid, external)).toEqual({ kind: 'loading', uid })
})

it('shares an in-flight request and reuses the cached profile for the same author', async () => {
  const pending = deferred<AuthorProfile | null>()
  const fetchProfile = vi.fn<AuthorProfileFetcher>(() => pending.promise)
  const loader = createAuthorProfileLoader(fetchProfile)

  expect(loader.peek(uid)).toBeUndefined()
  const first = loader.load(uid)
  const second = loader.load(uid)
  expect(second).toBe(first)
  expect(fetchProfile).toHaveBeenCalledExactlyOnceWith(uid)

  pending.resolve(profile)
  expect(await first).toEqual(profile)
  expect(await second).toEqual(profile)
  expect(loader.peek(uid)).toEqual(profile)
  expect(await loader.load(uid)).toEqual(profile)
  expect(fetchProfile).toHaveBeenCalledTimes(1)
})

it('does not cache failures and allows a later retry for the same author', async () => {
  const failed = deferred<AuthorProfile | null>()
  const fetchProfile = vi
    .fn<AuthorProfileFetcher>()
    .mockImplementationOnce(() => failed.promise)
    .mockResolvedValueOnce(profile)
  const loader = createAuthorProfileLoader(fetchProfile)

  const first = loader.load(uid)
  const concurrent = loader.load(uid)
  expect(concurrent).toBe(first)
  failed.resolve(null)
  expect(await first).toBeNull()
  expect(await concurrent).toBeNull()
  expect(loader.peek(uid)).toBeUndefined()

  expect(await loader.load(uid)).toEqual(profile)
  expect(await loader.load(uid)).toEqual(profile)
  expect(fetchProfile).toHaveBeenCalledTimes(2)
})

it('turns a rejected profile request into a retryable failure', async () => {
  const fetchProfile = vi
    .fn<AuthorProfileFetcher>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(profile)
  const loader = createAuthorProfileLoader(fetchProfile)

  expect(await loader.load(uid)).toBeNull()
  expect(loader.peek(uid)).toBeUndefined()
  expect(await loader.load(uid)).toEqual(profile)
  expect(await loader.load(uid)).toEqual(profile)
  expect(fetchProfile).toHaveBeenCalledTimes(2)
})

it('clears a synchronously throwing request so the author can be retried', async () => {
  const fetchProfile = vi
    .fn<AuthorProfileFetcher>()
    .mockImplementationOnce(() => {
      throw new Error('sync failure')
    })
    .mockResolvedValueOnce(profile)
  const loader = createAuthorProfileLoader(fetchProfile)

  expect(await loader.load(uid)).toBeNull()
  expect(loader.peek(uid)).toBeUndefined()
  expect(await loader.load(uid)).toEqual(profile)
  expect(fetchProfile).toHaveBeenCalledTimes(2)
})

it.each([
  null,
  '<html>Static hosting</html>',
  { name: 'Test' },
  { ...profile, name: ' ' },
  { ...profile, name: 123 },
  { ...profile, name: 'x'.repeat(65) },
  { ...profile, avatar: 'https://i0.hdslb.com.evil.test/bfs/face/avatar.jpg' },
])('rejects an invalid profile at the browser boundary (%#)', (value) => {
  expect(parseAuthorProfile(uid, value)).toBeNull()
})

it.each(AUTHOR_UIDS)(
  'fetches only the configured mid %s and returns only public fields',
  async (mid) => {
    upstream.mockResolvedValueOnce(
      Response.json({ code: 0, data: { card: { ...card, mid, sign: 'extra' }, following: true } }),
    )
    const response = await request(`uid=${mid}`, 200, {
      headers: { Cookie: 'private', Authorization: 'private', Referer: 'https://example.org/' },
    })
    expect(await response.json()).toEqual({ name: card.name, avatar: face })
    const signal = upstream.mock.calls[0]?.[1]?.signal
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(upstream).toHaveBeenCalledExactlyOnceWith(
      `https://api.bilibili.com/x/web-interface/card?mid=${mid}`,
      {
        headers: { Accept: 'application/json' },
        signal,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      },
    )
  },
)

it.each([200, 502])('同一作者只合并进行中的查询，返回 %i 后立即释放', async (status) => {
  const gate = deferred<void>()
  upstream.mockImplementation(async () => {
    await gate.promise
    return Response.json({ code: status === 200 ? 0 : -1, data: { card } })
  })

  const first = request(`uid=${uid}`, status)
  await once(server, 'request')
  const second = request(`uid=${uid}`, status)
  await once(server, 'request')
  upstream.mockResolvedValueOnce(
    Response.json({ code: 0, data: { card: { ...card, mid: otherUid } } }),
  )
  const other = await request(`uid=${otherUid}`, 200)
  gate.resolve()
  const responses = await Promise.all([first, second])
  expect(upstream).toHaveBeenCalledTimes(2)
  expect(await other.json()).toEqual(profile)
  for (const result of await Promise.all(responses.map((response) => response.json()))) {
    expect(result).toEqual(status === 200 ? profile : { error: 'upstream_failed' })
  }
  upstream.mockResolvedValueOnce(Response.json({ code: 0, data: { card } }))
  await request(`uid=${uid}`, 200)
  expect(upstream).toHaveBeenCalledTimes(3)
})

it('reads fresh data for each request and upgrades CDN URLs to HTTPS', async () => {
  upstream.mockResolvedValueOnce(Response.json({ code: 0, data: { card } }))
  const first = await request(`uid=${uid}`, 200)
  expect(await first.json()).toEqual({ name: card.name, avatar: face })
  const updated = { mid: Number(uid), name: 'New', face: 'http://i2.hdslb.com/bfs/face/new.png' }
  upstream.mockResolvedValueOnce(Response.json({ code: 0, data: { card: updated } }))
  const second = await request(`uid=${uid}`, 200)
  expect(await second.json()).toEqual({
    name: 'New',
    avatar: 'https://i2.hdslb.com/bfs/face/new.png',
  })
})

it.each([
  uid,
  `  ${uid}  `,
  `${uid.slice(0, 3)} ${uid.slice(3)}`,
  `UID ${uid}`,
  'uid: 123',
  'ＵＩＤ　１２３',
])('rejects UID placeholders at both profile boundaries (%s)', async (name) => {
  expect(parseAuthorProfile(uid, { ...profile, name })).toBeNull()
  upstream.mockResolvedValueOnce(Response.json({ code: 0, data: { card: { ...card, name } } }))
  const response = await request(`uid=${uid}`, 502)
  expect(await response.json()).toEqual({ error: 'upstream_failed' })
})

it('preserves numeric nicknames unrelated to the requested UID', async () => {
  const name = '123456789'
  expect(parseAuthorProfile(uid, { ...profile, name })).toEqual({ name, avatar: face })
  upstream.mockResolvedValueOnce(Response.json({ code: 0, data: { card: { ...card, name } } }))
  const response = await request(`uid=${uid}`, 200)
  expect(await response.json()).toEqual({ name, avatar: face })
})

it.each([
  '',
  'uid=',
  'uid=-1',
  'uid=1.5',
  `uid=0${uid}`,
  `uid=${uid}&uid=${uid}`,
  `uid=${uid}&file=x`,
])('rejects invalid query %s locally', async (query) => {
  await request(query, 400)
  expect(upstream).not.toHaveBeenCalled()
})

it('rejects unknown authors and methods without making an upstream request', async () => {
  await request('uid=1', 404)
  const response = await request(`uid=${uid}`, 405, { method: 'POST', body: 'private' })
  expect(response.headers.get('allow')).toBe('GET')
  expect(upstream).not.toHaveBeenCalled()
})

it.each([
  { mid: '1' },
  { name: '   ' },
  { name: 'Test\nName' },
  { name: 123 },
  { face: null },
  { face: 'https://i0.hdslb.com.evil.test/bfs/face/a.jpg' },
  { face: 'https://evil.test@i0.hdslb.com/bfs/face/a.png' },
  { face: 'https://i0.hdslb.com/bfs/face/a.jpg?tracking=1' },
  { face: 'https://i0.hdslb.com/bfs/face/../a.png' },
  { face: 'data:image/svg+xml,invalid' },
])('rejects invalid card fields %j', async (fields) => {
  upstream.mockResolvedValueOnce(Response.json({ code: 0, data: { card: { ...card, ...fields } } }))
  const response = await request(`uid=${uid}`, 502)
  expect(await response.json()).toEqual({ error: 'upstream_failed' })
})

it.each([
  Response.json({ code: -412, data: { card } }),
  Response.json({ code: 0, data: null }),
  Response.json({ code: 0, data: { card } }, { status: 429 }),
  new Response(JSON.stringify({ code: 0, data: { card } })),
  new Response('private', { headers: { 'Content-Type': 'application/json' } }),
  new Response('private', { status: 403 }),
  Response.json({ code: 0, data: { card }, extra: 'x'.repeat(65536) }),
])('handles upstream errors or invalid bodies without exposing details (%#)', async (result) => {
  upstream.mockResolvedValueOnce(result)
  const response = await request(`uid=${uid}`, 502)
  expect(await response.json()).toEqual({ error: 'upstream_failed' })
})

it('distinguishes network errors from a deadline expiry without waiting for real timers', async () => {
  upstream.mockRejectedValue(new Error('private'))
  const failed = await request(`uid=${uid}`, 502)
  expect(await failed.json()).toEqual({ error: 'upstream_failed' })

  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
  const expired = await request(`uid=${uid}`, 504)
  expect(await expired.json()).toEqual({ error: 'upstream_timeout' })
  expect(timeout).toHaveBeenCalledWith(5000)
})
