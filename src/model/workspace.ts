import { createSignal } from 'solid-js'

import type { AssetKind, PlayerModel } from '../core/contracts'
import type { BuiltinPreset, CapeGroup } from '../core/presets'
import type { RasterImage } from '../core/raster'
import type { AssetProblem, BuiltinLoader, BuiltinResult } from '../lib/assets'

import { normalizeOutputStem, stripPngExtension, suggestOutputStem } from '../core/filename'
import { OFFICIAL_CAPES } from '../core/official-capes'
import { BUILTIN_SKIN, capeGroup, DEFAULT_SHAWL } from '../core/presets'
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

function builtinAssets(preset: BuiltinPreset, result: BuiltinResult): LoadResult {
  if (!result.ok) return result
  const variant = (model: PlayerModel): Asset => ({
    kind: 'builtin',
    preset,
    adapted: model === result.adapted,
    image: result.images[model],
    label: preset.name,
    fileName: preset.id + (model === 'slim' ? '.slim.png' : '.png'),
  })
  return { ok: true, assets: { default: variant('default'), slim: variant('slim') } }
}

export function loadAssets(
  source: AssetSource,
  loadBuiltin: BuiltinLoader = fetchBuiltin,
): LoadResult | Promise<LoadResult> {
  if (source.kind === 'upload') return loadUpload(source.target, source.file)
  const result = loadBuiltin(source.preset)
  return result instanceof Promise
    ? result.then((data) => builtinAssets(source.preset, data))
    : builtinAssets(source.preset, result)
}

async function loadUpload(target: AssetKind, file: File): Promise<LoadResult> {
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
  | { readonly kind: 'empty'; readonly asset: null }
  | { readonly kind: 'loading'; readonly asset: T | null; readonly requested: BuiltinPreset | null }
  | { readonly kind: 'ready'; readonly asset: T }
  | { readonly kind: 'failed'; readonly asset: T | null; readonly error: AssetProblem }

type WorkspaceSlot = SlotState<ModelAssets>
type WorkspaceSlots = Readonly<Record<AssetKind, WorkspaceSlot>>

function readySlot(current: WorkspaceSlot, next: ModelAssets): WorkspaceSlot {
  const { asset } = current
  // 取消慢请求或恢复示例时保留对象标识，避免相同图层再次合成并上传到 GPU。
  if (
    asset &&
    asset.default.preset === next.default.preset &&
    asset.default.image === next.default.image &&
    asset.slim.image === next.slim.image
  ) {
    return current.kind === 'ready' ? current : { kind: 'ready', asset }
  }
  return { kind: 'ready', asset: next }
}

export function selectModel(slot: SlotState<ModelAssets>, model: PlayerModel): SlotState {
  if (slot.kind === 'empty') return slot
  if (slot.kind === 'ready') return { kind: 'ready', asset: slot.asset[model] }
  return { ...slot, asset: slot.asset?.[model] ?? null }
}

// 控件立即跟随最近一次选择。试穿和导出始终读取已经成功载入的图层。
export function selectedShawl(slot: SlotState) {
  const preset = slot.kind === 'loading' ? slot.requested : slot.asset?.preset
  return preset?.kind === 'cape' ? preset : undefined
}

// 用已载入的披肩和导出版本命名，原皮肤文件名、手臂版型和预览装备都不参与。
export function shawlOutputStem(shawl: Asset | null, forJava = false) {
  if (!shawl) return ''
  if (shawl.kind === 'upload') return suggestOutputStem('自定义', shawl.fileName, forJava)
  const { preset } = shawl
  if (preset.kind !== 'cape') return ''
  return suggestOutputStem(OFFICIAL_CAPES[preset.capeId].name, preset.style, forJava)
}

export type PreviewVersion = 'result' | 'skin'

export function createWorkspace() {
  // 工作区代表一次页面使用：内置素材在会话内缓存，重复选择不再请求。
  const loadBuiltin = createBuiltinLoader()
  const [slots, setSlots] = createSignal<WorkspaceSlots>({
    skin: { kind: 'loading', asset: null, requested: BUILTIN_SKIN },
    cape: { kind: 'loading', asset: null, requested: DEFAULT_SHAWL },
  })
  const [previewCape, setPreviewCape] = createSignal(capeGroup(DEFAULT_SHAWL.capeId))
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

  function updateSlot(kind: AssetKind, next: (current: WorkspaceSlot) => WorkspaceSlot) {
    setSlots((previous) => {
      const slot = next(previous[kind])
      return slot === previous[kind] ? previous : { ...previous, [kind]: slot }
    })
  }

  async function load(source: AssetSource) {
    const kind = source.kind === 'builtin' ? source.preset.kind : source.target
    const requested = source.kind === 'builtin' ? source.preset : null
    // 上传打断内置款加载时，沿用图库已选中的披风。读取期间再次换披风，以新选择为准。
    const previous = slots().cape
    const target = requested ?? (previous.kind === 'loading' ? previous.requested : null)
    const capeBefore = previewCape()
    const request = ++requests[kind]
    const stemBefore = stemRevision
    const versionBefore = versionRevision
    let result = loadAssets(source, loadBuiltin)
    if (result instanceof Promise) {
      updateSlot(kind, ({ asset }) => ({ kind: 'loading', asset, requested }))
      result = await result
    }
    if (request !== requests[kind]) return
    if (!result.ok) {
      updateSlot(kind, ({ asset }) => ({ kind: 'failed', asset, error: result.error }))
      return
    }
    updateSlot(kind, (current) => readySlot(current, result.assets))
    if (kind === 'cape' && target?.kind === 'cape' && previewCape() === capeBefore) {
      setPreviewCape(capeGroup(target.capeId))
    }
    // 只重置这次请求开始后用户没有改过的选择。
    if (versionRevision === versionBefore) setPreviewVersion('result')
    if (stemRevision === stemBefore) setStemEdit(null)
  }

  function previewWithoutShawl(group: CapeGroup) {
    requests.cape++
    updateSlot('cape', () => ({ kind: 'empty', asset: null }))
    setPreviewCape(group)
    changeVersion('result')
    setStemEdit(null)
  }

  async function selectCape(group: CapeGroup) {
    const slot = slots().cape
    const custom = slot.asset?.default.kind === 'upload' ? slot.asset : null
    // 换披风会取消尚未到达的内置款。用户正在读取或已载入的图层可以搭配任意披风。
    if (slot.kind === 'loading' && slot.requested === null) {
      updateSlot('cape', () => ({ ...slot, asset: custom }))
    } else if (custom) {
      requests.cape++
      updateSlot('cape', (current) => readySlot(current, custom))
    } else {
      const first = group.styles.at(0)
      if (first) await load({ kind: 'builtin', preset: first })
      else previewWithoutShawl(group)
      return
    }
    setPreviewCape(group)
    changeVersion('result')
    if (!custom) setStemEdit(null)
  }

  function dispose() {
    requests.skin++
    requests.cape++
  }

  return {
    slots,
    previewCape,
    selectCape,
    removeShawl: () => previewWithoutShawl(previewCape()),
    previewVersion,
    stemEdit,
    editStem,
    normalizeStem,
    changeVersion,
    load,
    dispose,
  }
}
