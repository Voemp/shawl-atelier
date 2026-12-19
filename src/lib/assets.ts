import type { RasterImage } from '../core/raster'

import { adaptArms } from '../core/arms'
import {
  validateAsset,
  validateAssetSize,
  type AssetIssueCode,
  type AssetKind,
} from '../core/contracts'
import { decodePngRaster, PngReadError } from './png'
import { readPngSize } from './png-header'

export type AssetProblemCode = AssetIssueCode | 'invalid-png' | 'read-failed' | 'fetch-failed'

export interface AssetProblem {
  readonly code: AssetProblemCode
  readonly message: string
}

export type AssetParseResult =
  | { readonly ok: true; readonly image: RasterImage }
  | { readonly ok: false; readonly error: AssetProblem }

export function parseAssetBytes(kind: AssetKind, bytes: Uint8Array): AssetParseResult {
  try {
    // 在解压前拒绝尺寸超限的图片。高度压缩的纯色 PNG 也可能占用大量像素内存。
    const size = readPngSize(bytes)
    if (!size) throw new PngReadError('这不是有效的 PNG 文件，请重新选择。')
    const sizeIssue = validateAssetSize(kind, size)
    if (sizeIssue) return { ok: false, error: sizeIssue }
    const image = decodePngRaster(bytes)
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
    return parseAssetBytes(kind, bytes)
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
    return parseAssetBytes(kind, bytes)
  } catch {
    return {
      ok: false,
      error: { code: 'fetch-failed', message: '示例文件载入失败，请重试或上传自己的 PNG。' },
    }
  }
}

// 两个版本一起生效，切换模型无需重新发请求，下载和试穿始终用同一张图。
export async function fetchBuiltin(
  kind: AssetKind,
  preset: { url: string | null; slimUrl: string | null },
) {
  const [wide, slim] = await Promise.all([
    preset.url ? fetchAsset(kind, preset.url) : null,
    preset.slimUrl ? fetchAsset(kind, preset.slimUrl) : null,
  ])
  if (wide && !wide.ok) return wide
  if (slim && !slim.ok) return slim
  if (wide) return { ...wide, slim: slim?.image ?? adaptArms(wide.image, 'slim') }
  if (slim) return { ...slim, image: adaptArms(slim.image, 'default'), slim: slim.image }
  throw new Error('内置素材至少需要提供一种模型的贴图')
}
