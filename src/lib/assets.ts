import type { RasterImage } from '../core/raster'

import { adaptArms, type ArmLayout } from '../core/arms'
import {
  validateAsset,
  validateAssetSize,
  type AssetIssueCode,
  type AssetKind,
  type ModelSources,
  type PlayerModel,
} from '../core/contracts'
import { decodePngRaster, PngReadError } from './png'
import { readPngSize } from './png-header'

export type AssetProblemCode = AssetIssueCode | 'invalid-png' | 'read-failed' | 'fetch-failed'

export interface AssetProblem {
  readonly code: AssetProblemCode
  readonly message: string
}

type AssetFailure = { readonly ok: false; readonly error: AssetProblem }

export type AssetParseResult = { readonly ok: true; readonly image: RasterImage } | AssetFailure

export type AssetLoader = (
  kind: AssetKind,
  url: string,
  cache?: RequestCache,
) => Promise<AssetParseResult>

export type BuiltinResult =
  | {
      readonly ok: true
      readonly images: Readonly<Record<PlayerModel, RasterImage>>
      readonly adapted: PlayerModel | null
    }
  | AssetFailure

export type BuiltinSource = ModelSources & {
  readonly kind: AssetKind
  readonly armLayout?: ArmLayout
}

export type BuiltinLoader = (preset: BuiltinSource) => BuiltinResult | Promise<BuiltinResult>

export async function parseAssetBytes(
  kind: AssetKind,
  bytes: Uint8Array,
): Promise<AssetParseResult> {
  try {
    // 在解压前拒绝尺寸超限的图片。高度压缩的纯色 PNG 也可能占用大量像素内存。
    const size = readPngSize(bytes)
    if (!size) throw new PngReadError('这不是有效的 PNG 文件，请重新选择。')
    const sizeIssue = validateAssetSize(kind, size)
    if (sizeIssue) return { ok: false, error: sizeIssue }
    const image = await decodePngRaster(bytes)
    const issue = validateAsset(kind, image)
    if (issue) return { ok: false, error: issue }
    return { ok: true, image }
  } catch (error) {
    const message = error instanceof PngReadError ? error.message : 'PNG 文件无法读取，可能已损坏。'
    return { ok: false, error: { code: 'invalid-png', message } }
  }
}

export async function parseAssetFile(kind: AssetKind, file: File): Promise<AssetParseResult> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    return await parseAssetBytes(kind, bytes)
  } catch {
    return {
      ok: false,
      error: { code: 'read-failed', message: '读取文件失败，请重新选择。' },
    }
  }
}

const fetchAsset: AssetLoader = async (kind, url, cache = 'default') => {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache })
  if (!response.ok) return fetchFailure()
  const bytes = new Uint8Array(await response.arrayBuffer())
  return parseAssetBytes(kind, bytes)
}

function adaptSingle(
  preset: BuiltinSource,
  original: AssetParseResult,
  target: PlayerModel,
): BuiltinResult {
  if (!original.ok) return original
  const adapted = adaptArms(original.image, target, preset.armLayout)
  const issue = validateAsset(preset.kind, adapted)
  if (issue) return { ok: false, error: issue }
  const images =
    target === 'slim'
      ? { default: original.image, slim: adapted }
      : { default: adapted, slim: original.image }
  return { ok: true, images, adapted: target }
}

async function resolveBuiltin(
  preset: BuiltinSource,
  loadAsset: AssetLoader,
): Promise<BuiltinResult> {
  const { kind, url, slimUrl } = preset
  if (url === null) return adaptSingle(preset, await loadAsset(kind, slimUrl), 'default')
  if (slimUrl === null) return adaptSingle(preset, await loadAsset(kind, url), 'slim')

  const [wide, slim] = await Promise.all([loadAsset(kind, url), loadAsset(kind, slimUrl)])
  if (!wide.ok) return adaptSingle(preset, slim, 'default')
  if (!slim.ok) return adaptSingle(preset, wide, 'slim')
  return { ok: true, images: { default: wide.image, slim: slim.image }, adapted: null }
}

function fetchFailure(): AssetFailure {
  return {
    ok: false,
    error: { code: 'fetch-failed', message: '示例文件载入失败，请重试或上传自己的 PNG。' },
  }
}

// 配置中缺少的版型才允许用适配版，因此只有这种结果可以长期复用。
function expectedAdaptation(preset: BuiltinSource): PlayerModel | null {
  if (preset.url === null) return 'default'
  if (preset.slimUrl === null) return 'slim'
  return null
}

function builtinKey(preset: BuiltinSource) {
  return [preset.kind, preset.url ?? '', preset.slimUrl ?? '', preset.armLayout ?? ''].join('\0')
}

// 一次页面使用中，每个内置文件只请求和解码一次；临时失败不进入缓存，可以重试。
export function createBuiltinLoader(loadAsset: AssetLoader = fetchAsset): BuiltinLoader {
  // null 只标记上次读取失败。重试时绕过 HTTP 缓存，避免再次读到长期缓存的错误页。
  const assets = new Map<string, Promise<AssetParseResult> | null>()
  const results = new Map<string, ReturnType<BuiltinLoader>>()

  const readAsset = (kind: AssetKind, url: string): Promise<AssetParseResult> => {
    const key = `${kind}\0${url}`
    const cached = assets.get(key)
    if (cached) return cached
    const request = (async () => {
      try {
        return await loadAsset(kind, url, cached === null ? 'reload' : 'default')
      } catch {
        return fetchFailure()
      }
    })().then((result) => {
      if (!result.ok) assets.set(key, null)
      return result
    })
    assets.set(key, request)
    return request
  }

  return (preset) => {
    const key = builtinKey(preset)
    const cached = results.get(key)
    if (cached) return cached
    const request = resolveBuiltin(preset, readAsset).then((result) => {
      if (result.ok && result.adapted === expectedAdaptation(preset)) results.set(key, result)
      else results.delete(key)
      return result
    })
    results.set(key, request)
    return request
  }
}

// 优先使用作者的两张原图。只有一张可用时补齐另一版，并记录实际来源。
export const fetchBuiltin: BuiltinLoader = createBuiltinLoader()
