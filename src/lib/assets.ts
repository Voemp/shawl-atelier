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

export type BuiltinResult =
  | {
      readonly ok: true
      readonly images: Readonly<Record<PlayerModel, RasterImage>>
      readonly adapted: PlayerModel | null
    }
  | AssetFailure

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

async function fetchAsset(kind: AssetKind, url: string): Promise<AssetParseResult> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    return await parseAssetBytes(kind, bytes)
  } catch {
    return {
      ok: false,
      error: { code: 'fetch-failed', message: '示例文件载入失败，请重试或上传自己的 PNG。' },
    }
  }
}

type BuiltinSource = ModelSources & { readonly kind: AssetKind; readonly armLayout?: ArmLayout }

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

// 优先使用作者的两张原图。只有一张可用时补齐另一版，并记录实际来源。
export async function fetchBuiltin(preset: BuiltinSource): Promise<BuiltinResult> {
  const { kind, url, slimUrl } = preset
  if (url === null) return adaptSingle(preset, await fetchAsset(kind, slimUrl), 'default')
  if (slimUrl === null) return adaptSingle(preset, await fetchAsset(kind, url), 'slim')

  const [wide, slim] = await Promise.all([fetchAsset(kind, url), fetchAsset(kind, slimUrl)])
  if (!wide.ok) return adaptSingle(preset, slim, 'default')
  if (!slim.ok) return adaptSingle(preset, wide, 'slim')
  return { ok: true, images: { default: wide.image, slim: slim.image }, adapted: null }
}
