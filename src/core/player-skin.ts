import type { PlayerModel } from './contracts'

export const MAX_REMOTE_SKIN_BYTES = 1024 * 1024

export type PlayerQuery =
  | { readonly kind: 'name'; readonly value: string }
  | { readonly kind: 'uuid'; readonly value: string }

const usernamePattern = /^[A-Za-z0-9_]{3,16}$/
const uuidPattern = /^([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i
const textureUrlPattern = /^https?:\/\/textures\.minecraft\.net\/texture\/([0-9a-f]{16,128})$/i

export function parsePlayerQuery(input: string): PlayerQuery | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (usernamePattern.test(trimmed)) return { kind: 'name', value: trimmed }
  const match = uuidPattern.exec(trimmed)
  if (match) return { kind: 'uuid', value: match.slice(1).join('').toLowerCase() }
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function decodeBase64Json(raw: string): unknown {
  const binary = atob(raw)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  return JSON.parse(text)
}

export interface OfficialSkinTexture {
  readonly url: string
  readonly model: PlayerModel
}

export function parseMojangProfileTextures(properties: unknown): OfficialSkinTexture | null {
  if (!Array.isArray(properties)) return null
  const entry = properties.find(
    (item): item is Record<string, unknown> =>
      isRecord(item) && item.name === 'textures' && typeof item.value === 'string',
  )
  const rawValue = entry?.value
  if (typeof rawValue !== 'string') return null

  let payload: unknown
  try {
    payload = decodeBase64Json(rawValue)
  } catch {
    return null
  }
  if (!isRecord(payload) || !isRecord(payload.textures) || !isRecord(payload.textures.SKIN)) {
    return null
  }

  const skin = payload.textures.SKIN
  if (typeof skin.url !== 'string') return null
  const hash = textureUrlPattern.exec(skin.url)?.[1]
  if (!hash) return null

  const metadata = isRecord(skin.metadata) ? skin.metadata : null
  const model: PlayerModel = metadata?.model === 'slim' ? 'slim' : 'default'
  return {
    url: `https://textures.minecraft.net/texture/${hash}`,
    model,
  }
}

export function isPlayerModel(value: string | null): value is PlayerModel {
  return value === 'default' || value === 'slim'
}

export function parsePlayerNameHeader(value: string | null): string | null {
  if (!value) return null
  return usernamePattern.test(value) ? value : null
}
