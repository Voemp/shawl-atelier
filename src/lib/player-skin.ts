import type { PlayerModel } from '../core/contracts'

import { isPlayerModel, parsePlayerNameHeader, parsePlayerQuery } from '../core/player-skin'

export interface FetchedOfficialSkin {
  readonly file: File
  readonly name: string
  readonly model: PlayerModel
}

export type FetchOfficialSkinResult =
  | { readonly ok: true; readonly data: FetchedOfficialSkin }
  | { readonly ok: false; readonly message: string; readonly aborted?: boolean }

function errorMessage(status: number, code: string | null): string {
  if (status === 400 || code === 'invalid_player') {
    return '请输入 3–16 位字母、数字或下划线组成的玩家名，或有效的 UUID。'
  }
  if (status === 404 && code === 'skin_not_found') return '该账号当前没有自定义皮肤。'
  if (status === 404) return '未找到对应的正版账号，请检查拼写。'
  if (status === 429) return '查询过于频繁，请稍后再试。'
  if (status === 504) return '连接 Mojang 接口超时，请重试。'
  return '获取皮肤失败，请稍后重试。'
}

export async function fetchOfficialSkin(
  input: string,
  signal?: AbortSignal,
): Promise<FetchOfficialSkinResult> {
  const query = parsePlayerQuery(input)
  if (!query) return { ok: false, message: errorMessage(400, 'invalid_player') }

  let response: Response
  try {
    response = await fetch(`/api/skin?q=${encodeURIComponent(query.value)}`, {
      cache: 'no-store',
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
        : AbortSignal.timeout(10000),
    })
  } catch {
    if (signal?.aborted) return { ok: false, message: '', aborted: true }
    return { ok: false, message: '连接正版皮肤接口失败，请确认网络或稍后重试。' }
  }

  if (!response.ok) {
    let code: string | null = null
    try {
      const body: unknown = await response.json()
      if (
        typeof body === 'object' &&
        body !== null &&
        'error' in body &&
        typeof body.error === 'string'
      ) {
        code = body.error
      }
    } catch {
      // 忽略非 JSON 错误体，沿用状态码提示。
    }
    return { ok: false, message: errorMessage(response.status, code) }
  }

  const blob = await response.blob()
  const modelHeader = response.headers.get('X-Skin-Model')
  const model: PlayerModel = isPlayerModel(modelHeader) ? modelHeader : 'default'
  const name = parsePlayerNameHeader(response.headers.get('X-Player-Name')) ?? query.value
  const file = new File([blob], `${name}.png`, { type: 'image/png' })
  return { ok: true, data: { file, name, model } }
}
