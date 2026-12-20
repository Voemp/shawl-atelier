import type { IncomingMessage, ServerResponse } from 'node:http'

// Vercel 的 Node 函数按 ESM 加载编译后的 .js 文件。
import {
  isBilibiliAuthor,
  parseAuthorProfile,
  type AuthorProfile,
  type AuthorUid,
} from '../src/core/authors.js'

const cardEndpoint = 'https://api.bilibili.com/x/web-interface/card'
const pending = new Map<AuthorUid, { signal: AbortSignal; profile: Promise<AuthorProfile> }>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function readCard(response: Response): Promise<unknown> {
  if (
    !response.ok ||
    !response.body ||
    !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
  ) {
    await response.body?.cancel()
    throw new Error('Invalid card response')
  }

  // 按解压后的实际字节数限制响应，即使上游没有提供 Content-Length。
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > 64 * 1024) throw new Error('Card too large')
    chunks.push(chunk)
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
}

async function loadAuthor(uid: AuthorUid, signal: AbortSignal) {
  const response = await fetch(`${cardEndpoint}?mid=${uid}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  const result = await readCard(response)
  if (
    !isRecord(result) ||
    result.code !== 0 ||
    !isRecord(result.data) ||
    !isRecord(result.data.card)
  ) {
    throw new Error('Missing card')
  }
  const { mid, name, face } = result.data.card
  if (mid !== uid && mid !== Number(uid)) throw new Error('Unexpected author')
  const profile = parseAuthorProfile(uid, { name, avatar: face })
  if (!profile) throw new Error('Invalid card')
  return profile
}

// 同一实例内只合并重叠请求，成功和失败都不跨请求保存。
function requestAuthor(uid: AuthorUid) {
  const current = pending.get(uid)
  if (current) return current
  const signal = AbortSignal.timeout(5000)
  const profile = loadAuthor(uid, signal).finally(() => {
    pending.delete(uid)
  })
  const request = { signal, profile }
  pending.set(uid, request)
  return request
}

export default async function author(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  function send(status: number, body: Record<string, string>) {
    res.statusCode = status
    res.end(JSON.stringify(body))
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return send(405, { error: 'method_not_allowed' })
  }
  const { searchParams } = new URL(req.url ?? '/', 'http://localhost')
  const uid = searchParams.get('uid')
  if (searchParams.size !== 1 || !uid || !/^[1-9]\d{0,19}$/.test(uid)) {
    return send(400, { error: 'invalid_uid' })
  }
  if (!isBilibiliAuthor(uid)) return send(404, { error: 'author_not_found' })

  const { signal, profile } = requestAuthor(uid)
  try {
    return send(200, await profile)
  } catch {
    if (signal.aborted) return send(504, { error: 'upstream_timeout' })
    return send(502, { error: 'upstream_failed' })
  }
}
