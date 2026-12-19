import { once } from 'node:events'
import { createServer } from 'node:http'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import author from '../api/author.ts'
import { AUTHOR_UIDS, authorCredit } from '../src/core/authors.ts'

// 客户端只访问本机临时端口，服务端的 fetch 始终由测试替代。
const localFetch = globalThis.fetch
const upstream = vi.fn<typeof fetch>()
const [uid] = AUTHOR_UIDS
const face = 'https://i0.hdslb.com/bfs/face/example.jpg'
const card = { mid: uid, name: 'Test', face }
let endpoint: string

beforeAll(async () => {
  const server = createServer((req, res) => {
    void author(req, res)
  }).listen(0, '127.0.0.1')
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
