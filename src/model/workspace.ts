import type { AssetKind, PlayerModel } from '../core/contracts'
import type { BuiltinPreset } from '../core/presets'
import type { RasterImage } from '../core/raster'
import type { AssetProblem, BuiltinResult } from '../lib/assets'

import { stripPngExtension } from '../core/filename'
import { fetchBuiltin, parseAssetFile } from '../lib/assets'

interface NamedImage {
  readonly label: string
  readonly fileName: string
  readonly image: RasterImage
}

export type Asset = NamedImage &
  (
    | { readonly kind: 'upload'; readonly preset: null }
    | { readonly kind: 'builtin'; readonly preset: BuiltinPreset; readonly adapted: boolean }
  )

type ModelAssets = Readonly<Record<PlayerModel, Asset>>

export type AssetSource =
  | { readonly kind: 'builtin'; readonly preset: BuiltinPreset }
  | { readonly kind: 'upload'; readonly target: AssetKind; readonly file: File }

export type LoadResult =
  | { readonly ok: true; readonly assets: ModelAssets }
  | { readonly ok: false; readonly error: AssetProblem }

function builtinAssets(
  preset: BuiltinPreset,
  result: Extract<BuiltinResult, { ok: true }>,
): ModelAssets {
  const variant = (model: PlayerModel): Asset => ({
    kind: 'builtin',
    preset,
    adapted: model === result.adapted,
    image: result.images[model],
    label: preset.name,
    fileName: preset.id + (model === 'slim' ? '.slim.png' : '.png'),
  })
  return { default: variant('default'), slim: variant('slim') }
}

export async function loadAssets(source: AssetSource): Promise<LoadResult> {
  if (source.kind === 'builtin') {
    const result = await fetchBuiltin(source.preset)
    if (!result.ok) return result
    return { ok: true, assets: builtinAssets(source.preset, result) }
  }

  const { target, file } = source
  const result = await parseAssetFile(target, file)
  if (!result.ok) return result
  // 自定义 PNG 始终沿用原图，切换模型只改变试穿时的手臂宽度。
  const asset: Asset = {
    kind: 'upload',
    preset: null,
    image: result.image,
    label: stripPngExtension(file.name) || file.name,
    fileName: file.name,
  }
  return { ok: true, assets: { default: asset, slim: asset } }
}

export interface SlotState<T = Asset> {
  readonly asset: T | null
  readonly pending: boolean
  readonly error: AssetProblem | null
}

export type WorkspaceSlots = Record<AssetKind, SlotState<ModelAssets>>

export function selectModel(slot: WorkspaceSlots[AssetKind], model: PlayerModel): SlotState {
  return { ...slot, asset: slot.asset?.[model] ?? null }
}

export type PreviewVersion = 'result' | 'skin'
