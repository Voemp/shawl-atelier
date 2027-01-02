import type { IncomingMessage, ServerResponse } from 'node:http'

// Vercel 的 Node 函数按 ESM 加载编译后的 .js 文件。
import {
  MAX_REMOTE_SKIN_BYTES,
  parseMojangProfileTextures,
  parsePlayerQuery,
  type PlayerQuery,
} from '../src/core/player-skin.js'

const profileByNameEndpoint = 'https://api.mojang.com/users/profiles/minecraft'
const sessionProfileEndpoint = 'https://sessionserver.mojang.com/session/minecraft/profile'

class SkinApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

interface SkinPayload {
  readonly name: string
  readonly model: 'default' | 'slim'
  readonly bytes: Uint8Array
}

const pending = new Map<string, { signal: AbortSignal; task: Promise<SkinPayload> }>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function readLimitedBytes(response: Response, limit: number): Promise<Uint8Array> {
  if (!response.body) throw new SkinApiError(502, 'upstream_failed')
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > limit) throw new SkinApiError(502, 'upstream_failed')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function fetchJson(url: string, signal: AbortSignal, allowNotFound: boolean) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  if (allowNotFound && (response.status === 404 || response.status === 204)) {
    await response.body?.cancel()
    return null
  }
  if (response.status === 429) {
    await response.body?.cancel()
    throw new SkinApiError(429, 'rate_limited')
  }
  if (
    !response.ok ||
    !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
  ) {
    await response.body?.cancel()
    throw new SkinApiError(502, 'upstream_failed')
  }
  const bytes = await readLimitedBytes(response, 64 * 1024)
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
}

async function loadSkin(query: PlayerQuery, signal: AbortSignal): Promise<SkinPayload> {
  let uuid: string
  let name: string
  if (query.kind === 'name') {
    const profile = await fetchJson(
      `${profileByNameEndpoint}/${encodeURIComponent(query.value)}`,
      signal,
      true,
    )
    if (!profile) throw new SkinApiError(404, 'player_not_found')
    if (!isRecord(profile) || typeof profile.id !== 'string' || typeof profile.name !== 'string') {
      throw new SkinApiError(502, 'upstream_failed')
    }
    const parsed = parsePlayerQuery(profile.id)
    if (parsed?.kind !== 'uuid') throw new SkinApiError(502, 'upstream_failed')
    uuid = parsed.value
    name = profile.name
  } else {
    uuid = query.value
    name = query.value
  }

  const session = await fetchJson(`${sessionProfileEndpoint}/${uuid}`, signal, true)
  if (!session) throw new SkinApiError(404, 'player_not_found')
  if (!isRecord(session)) throw new SkinApiError(502, 'upstream_failed')
  if (typeof session.name === 'string') name = session.name

  const texture = parseMojangProfileTextures(session.properties)
  if (!texture) throw new SkinApiError(404, 'skin_not_found')

  const imageResponse = await fetch(texture.url, {
    headers: { Accept: 'image/png' },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  if (imageResponse.status === 429) {
    await imageResponse.body?.cancel()
    throw new SkinApiError(429, 'rate_limited')
  }
  if (
    !imageResponse.ok ||
    !/^image\/png(?:\s*;|$)/i.test(imageResponse.headers.get('content-type') ?? '')
  ) {
    await imageResponse.body?.cancel()
    throw new SkinApiError(502, 'upstream_failed')
  }
  const bytes = await readLimitedBytes(imageResponse, MAX_REMOTE_SKIN_BYTES)
  return { name, model: texture.model, bytes }
}

function requestSkin(query: PlayerQuery) {
  const key = `${query.kind}:${query.value.toLowerCase()}`
  const current = pending.get(key)
  if (current) return current
  const signal = AbortSignal.timeout(8000)
  const task = loadSkin(query, signal).finally(() => {
    pending.delete(key)
  })
  const request = { signal, task }
  pending.set(key, request)
  return request
}

function sendJson(res: ServerResponse, status: number, body: Record<string, string>) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

export default async function skin(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    sendJson(res, 405, { error: 'method_not_allowed' })
    return
  }
  const { searchParams } = new URL(req.url ?? '/', 'http://localhost')
  const raw = searchParams.get('q')
  const query = raw ? parsePlayerQuery(raw) : null
  if (searchParams.size !== 1 || !query) {
    sendJson(res, 400, { error: 'invalid_player' })
    return
  }

  const { signal, task } = requestSkin(query)
  try {
    const result = await task
    res.statusCode = 200
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('X-Skin-Model', result.model)
    res.setHeader('X-Player-Name', result.name)
    res.end(result.bytes)
  } catch (error) {
    if (error instanceof SkinApiError) sendJson(res, error.status, { error: error.code })
    else if (signal.aborted) sendJson(res, 504, { error: 'upstream_timeout' })
    else sendJson(res, 502, { error: 'upstream_failed' })
  }
}
