import { once } from 'node:events'
import { createServer } from 'node:http'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import skin from '../api/skin.ts'
import {
  MAX_REMOTE_SKIN_BYTES,
  parseMojangProfileTextures,
  parsePlayerQuery,
} from '../src/core/player-skin.ts'
import { fetchOfficialSkin } from '../src/lib/player-skin.ts'

const localFetch = globalThis.fetch
const upstream = vi.fn<typeof fetch>()
const sampleUuid = '069a79f444e94726a5befca90e38aaf5'
const dashedUuid = '069a79f4-44e9-4726-a5be-fca90e38aaf5'
const sampleTextureHash = '1a2b3c4d5e6f708192a3b4c5d6e7f809'
const samplePng = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])

let endpoint: string

function encodeTextures(url: string, model?: 'slim' | 'classic') {
  const payload = {
    textures: {
      SKIN: model ? { url, metadata: { model } } : { url },
    },
  }
  return [{ name: 'textures', value: Buffer.from(JSON.stringify(payload)).toString('base64') }]
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

const server = createServer((req, res) => {
  void skin(req, res)
})

beforeAll(async () => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local port')
  endpoint = `http://127.0.0.1:${address.port}/api/skin`
  return () => server[Symbol.asyncDispose]()
})

beforeEach(() => {
  vi.stubGlobal('fetch', upstream.mockReset())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('解析玩家名与带/不带连字符的 UUID', () => {
  expect(parsePlayerQuery('  Notch  ')).toEqual({ kind: 'name', value: 'Notch' })
  expect(parsePlayerQuery(sampleUuid)).toEqual({ kind: 'uuid', value: sampleUuid })
  expect(parsePlayerQuery(dashedUuid)).toEqual({ kind: 'uuid', value: sampleUuid })
  expect(parsePlayerQuery('ab')).toBeNull()
  expect(parsePlayerQuery('too_long_minecraft_name')).toBeNull()
  expect(parsePlayerQuery('bad name!')).toBeNull()
  expect(parsePlayerQuery('')).toBeNull()
})

it('解析 Mojang textures 属性并拒绝非官方地址', () => {
  const url = `http://textures.minecraft.net/texture/${sampleTextureHash}`
  expect(parseMojangProfileTextures(encodeTextures(url, 'slim'))).toEqual({
    url: `https://textures.minecraft.net/texture/${sampleTextureHash}`,
    model: 'slim',
  })
  expect(parseMojangProfileTextures(encodeTextures(url))).toEqual({
    url: `https://textures.minecraft.net/texture/${sampleTextureHash}`,
    model: 'default',
  })
  expect(
    parseMojangProfileTextures(encodeTextures('https://example.com/texture/1234567890abcdef')),
  ).toBeNull()
  expect(parseMojangProfileTextures([])).toBeNull()
})

it('通过玩家名查询正版皮肤并返回 PNG 与模型头', async () => {
  const textureUrl = `http://textures.minecraft.net/texture/${sampleTextureHash}`
  upstream
    .mockResolvedValueOnce(jsonResponse({ id: sampleUuid, name: 'Notch' }))
    .mockResolvedValueOnce(
      jsonResponse({
        id: sampleUuid,
        name: 'Notch',
        properties: encodeTextures(textureUrl, 'slim'),
      }),
    )
    .mockResolvedValueOnce(
      new Response(samplePng, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    )

  const response = await localFetch(`${endpoint}?q=notch`)
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toBe('image/png')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(response.headers.get('x-skin-model')).toBe('slim')
  expect(response.headers.get('x-player-name')).toBe('Notch')
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(samplePng)
  expect(upstream).toHaveBeenCalledTimes(3)
})

it('通过 UUID 查询时跳过用户名解析步骤', async () => {
  const textureUrl = `https://textures.minecraft.net/texture/${sampleTextureHash}`
  upstream
    .mockResolvedValueOnce(
      jsonResponse({
        id: sampleUuid,
        name: 'Alex',
        properties: encodeTextures(textureUrl),
      }),
    )
    .mockResolvedValueOnce(
      new Response(samplePng, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    )

  const response = await localFetch(`${endpoint}?q=${dashedUuid}`)
  expect(response.status).toBe(200)
  expect(response.headers.get('x-skin-model')).toBe('default')
  expect(response.headers.get('x-player-name')).toBe('Alex')
  expect(upstream).toHaveBeenCalledTimes(2)
})

it('处理非法参数、不支持的方法、不存在的账号与超限图片', async () => {
  expect((await localFetch(`${endpoint}?q=a`)).status).toBe(400)
  expect((await localFetch(`${endpoint}?q=Notch`, { method: 'POST' })).status).toBe(405)

  upstream.mockResolvedValueOnce(new Response(null, { status: 404 }))
  expect((await localFetch(`${endpoint}?q=NoSuchUser`)).status).toBe(404)

  upstream.mockResolvedValueOnce(new Response(null, { status: 429 }))
  expect((await localFetch(`${endpoint}?q=RateUser`)).status).toBe(429)

  const textureUrl = `https://textures.minecraft.net/texture/${sampleTextureHash}`
  upstream
    .mockResolvedValueOnce(
      jsonResponse({
        id: sampleUuid,
        name: 'BigSkin',
        properties: encodeTextures(textureUrl),
      }),
    )
    .mockResolvedValueOnce(
      new Response(new Uint8Array(MAX_REMOTE_SKIN_BYTES + 1), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    )
  expect((await localFetch(`${endpoint}?q=${sampleUuid}`)).status).toBe(502)
})

it('客户端辅助函数正确构造 File 与中文错误提示', async () => {
  const invalid = await fetchOfficialSkin('!')
  expect(invalid.ok).toBe(false)
  expect(upstream).not.toHaveBeenCalled()

  upstream.mockResolvedValueOnce(
    new Response(samplePng, {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'X-Skin-Model': 'slim',
        'X-Player-Name': 'Steve',
      },
    }),
  )
  const ok = await fetchOfficialSkin('Steve')
  expect(ok.ok).toBe(true)
  if (ok.ok) {
    expect(ok.data.name).toBe('Steve')
    expect(ok.data.model).toBe('slim')
    expect(ok.data.file.name).toBe('Steve.png')
    expect(ok.data.file.type).toBe('image/png')
  }

  upstream.mockResolvedValueOnce(jsonResponse({ error: 'player_not_found' }, 404))
  const missing = await fetchOfficialSkin('MissingUser')
  expect(missing).toEqual({ ok: false, message: '未找到对应的正版账号，请检查拼写。' })
})
