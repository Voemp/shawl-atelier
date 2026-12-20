import { createSignal } from 'solid-js'

import type { AssetKind, PlayerModel } from '../core/contracts'
import type { BuiltinPreset } from '../core/presets'
import type { RasterImage } from '../core/raster'
import type { AssetProblem, BuiltinLoader, BuiltinResult } from '../lib/assets'

import { normalizeOutputStem, stripPngExtension, suggestOutputStem } from '../core/filename'
import { OFFICIAL_CAPES } from '../core/official-capes'
import { BUILTIN_SKIN, DEFAULT_SHAWL } from '../core/presets'
import { createBuiltinLoader, fetchBuiltin, parseAssetFile } from '../lib/assets'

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

export async function loadAssets(
  source: AssetSource,
  loadBuiltin: BuiltinLoader = fetchBuiltin,
): Promise<LoadResult> {
  if (source.kind === 'builtin') {
    const result = await loadBuiltin(source.preset)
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

export type SlotState<T = Asset> =
  | { readonly kind: 'loading'; readonly asset: T | null; readonly requested: BuiltinPreset | null }
  | { readonly kind: 'ready'; readonly asset: T }
  | { readonly kind: 'failed'; readonly asset: T | null; readonly error: AssetProblem }

type WorkspaceSlots = Readonly<Record<AssetKind, SlotState<ModelAssets>>>

export function selectModel(slot: SlotState<ModelAssets>, model: PlayerModel): SlotState {
  if (slot.kind === 'ready') return { kind: 'ready', asset: slot.asset[model] }
  return { ...slot, asset: slot.asset?.[model] ?? null }
}

// 控件立即跟随最近一次选择。试穿和导出始终读取已经成功载入的图层。
export function selectedShawl(slot: SlotState) {
  const preset = slot.kind === 'loading' ? slot.requested : slot.asset?.preset
  return preset?.kind === 'cape' ? preset : undefined
}

// 只根据已载入的披肩命名，原皮肤文件名、手臂版型和预览装备都不参与。
export function shawlOutputStem(shawl: Asset | null) {
  if (!shawl) return ''
  if (shawl.kind === 'upload') return suggestOutputStem('自定义', shawl.fileName)
  const { preset } = shawl
  if (preset.kind !== 'cape') return ''
  return suggestOutputStem(OFFICIAL_CAPES[preset.capeId].name, preset.style)
}

export type PreviewVersion = 'result' | 'skin'

export function createWorkspace() {
  // 工作区代表一次页面使用：内置素材在会话内缓存，重复选择不再请求。
  const loadBuiltin = createBuiltinLoader()
  const [slots, setSlots] = createSignal<WorkspaceSlots>({
    skin: { kind: 'loading', asset: null, requested: BUILTIN_SKIN },
    cape: { kind: 'loading', asset: null, requested: DEFAULT_SHAWL },
  })
  const [previewVersion, setPreviewVersion] = createSignal<PreviewVersion>('result')
  const [stemEdit, setStemEdit] = createSignal<string | null>(null)
  const requests = { skin: 0, cape: 0 }
  let stemRevision = 0
  let versionRevision = 0

  function editStem(value: string) {
    stemRevision++
    setStemEdit(value)
  }

  function normalizeStem(suggested: string): string {
    const raw = stemEdit()
    if (raw === null) return suggested
    const stem = normalizeOutputStem(raw, suggested)
    // 失焦和下载只整理已有值。只有输入才能覆盖载入中素材的新建议名。
    setStemEdit(stem === suggested ? null : stem)
    return stem
  }

  function changeVersion(version: PreviewVersion) {
    versionRevision++
    setPreviewVersion(version)
  }

  function updateSlot(
    kind: AssetKind,
    next: (asset: ModelAssets | null) => SlotState<ModelAssets>,
  ) {
    setSlots((previous) => ({ ...previous, [kind]: next(previous[kind].asset) }))
  }

  async function load(source: AssetSource) {
    const kind = source.kind === 'builtin' ? source.preset.kind : source.target
    const requested = source.kind === 'builtin' ? source.preset : null
    const request = ++requests[kind]
    const stemBefore = stemRevision
    const versionBefore = versionRevision
    updateSlot(kind, (asset) => ({ kind: 'loading', asset, requested }))

    const result = await loadAssets(source, loadBuiltin)
    if (request !== requests[kind]) return
    if (!result.ok) {
      updateSlot(kind, (asset) => ({ kind: 'failed', asset, error: result.error }))
      return
    }
    updateSlot(kind, () => ({ kind: 'ready', asset: result.assets }))
    // 只重置这次请求开始后用户没有改过的选择。
    if (versionRevision === versionBefore) setPreviewVersion('result')
    if (stemRevision === stemBefore) setStemEdit(null)
  }

  function dispose() {
    requests.skin++
    requests.cape++
  }

  return { slots, previewVersion, stemEdit, editStem, normalizeStem, changeVersion, load, dispose }
}
