import { validateAsset, type AssetIssueCode, type AssetKind } from '../core/contracts';
import type { RasterImage } from '../core/raster';
import { decodePngRaster, PngReadError } from './png';

export type AssetProblemCode = AssetIssueCode | 'invalid-png' | 'read-failed' | 'fetch-failed';

export interface AssetProblem {
  readonly code: AssetProblemCode;
  readonly message: string;
}

export type AssetParseResult =
  | { readonly ok: true; readonly image: RasterImage }
  | { readonly ok: false; readonly error: AssetProblem };

export function parseAssetBytes(kind: AssetKind, bytes: Uint8Array): AssetParseResult {
  try {
    const image = decodePngRaster(bytes);
    const issue = validateAsset(kind, image);
    if (issue) return { ok: false, error: issue };
    return { ok: true, image };
  } catch (error) {
    const message =
      error instanceof PngReadError ? error.message : 'PNG 文件无法读取，可能已损坏。';
    return { ok: false, error: { code: 'invalid-png', message } };
  }
}

export async function parseAssetFile(kind: AssetKind, file: File): Promise<AssetParseResult> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return parseAssetBytes(kind, bytes);
  } catch {
    return {
      ok: false,
      error: { code: 'read-failed', message: '读取文件失败，请重新选择。' },
    };
  }
}

export async function fetchAsset(kind: AssetKind, url: string): Promise<AssetParseResult> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    return parseAssetBytes(kind, bytes);
  } catch {
    return {
      ok: false,
      error: { code: 'fetch-failed', message: '示例文件载入失败，请刷新页面重试。' },
    };
  }
}
