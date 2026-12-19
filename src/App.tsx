import { Show, createMemo, createSignal, onSettled } from 'solid-js'

import type { AssetKind } from './core/contracts'
import type { RasterImage } from './core/raster'
import type {
  Asset,
  DownloadStatus,
  PreviewVersion,
  SlotState,
  WorkspaceSlots,
} from './model/workspace'

import { headline } from './brand'
import { AssetSlot } from './components/AssetSlot'
import { CapeGallery } from './components/CapeGallery'
import { ExportPanel } from './components/ExportPanel'
import { IconCheck, IconInfo } from './components/icons'
import { SiteHeader } from './components/SiteHeader'
import { StagePanel } from './components/StagePanel'
import { composeShawl } from './core/compose'
import { normalizeOutputStem, stripPngExtension, suggestOutputStem } from './core/filename'
import {
  BUILTIN_CAPES,
  BUILTIN_SKIN,
  DEFAULT_CAPE_ID,
  type BuiltinCapePreset,
} from './core/presets'
import { fetchAsset, parseAssetFile, type AssetParseResult } from './lib/assets'
import { downloadBlob, rasterToCanvas, rasterToPngBlob } from './lib/dom'

let uploadSequence = 0

function defaultCapePreset(): BuiltinCapePreset {
  return BUILTIN_CAPES.find((cape) => cape.id === DEFAULT_CAPE_ID) ?? BUILTIN_CAPES[0]
}

function createAsset(
  kind: AssetKind,
  image: RasterImage,
  label: string,
  fileName: string,
  builtinId: string | null,
): Asset {
  const id = builtinId ? `builtin:${kind}:${builtinId}` : `upload:${kind}:${(uploadSequence += 1)}`
  return {
    id,
    kind,
    label,
    fileName,
    image,
    previewUrl: rasterToCanvas(image).toDataURL('image/png'),
    builtinId,
  }
}

const INITIAL_SLOTS: WorkspaceSlots = {
  skin: { asset: null, pending: true, error: null },
  cape: { asset: null, pending: true, error: null },
}

function StagePlaceholder(props: { hasError: boolean }) {
  return (
    <section
      class="col-start-2 row-start-1 flex min-h-[clamp(690px,calc(100vh-136px),920px)] flex-col items-center justify-center self-stretch overflow-hidden rounded-[22px] border border-line bg-card p-10 text-center shadow-card animate-card-in [animation-delay:60ms] max-[1120px]:col-start-auto max-[1120px]:row-start-auto max-[1120px]:min-h-0 max-[720px]:rounded-[18px]"
      aria-live="polite"
    >
      <div class="flex flex-col items-center gap-2 text-ink-soft">
        <Show
          when={props.hasError}
          fallback={
            <>
              <span
                class="mb-1.5 size-7 animate-spin rounded-full border-[2.5px] border-ink/15 border-t-sakura-500"
                aria-hidden="true"
              />
              <strong class="text-base">正在准备试穿台</strong>
              <span class="max-w-[30em] text-[12.5px] leading-[1.7] text-muted">
                示例皮肤马上就好。
              </span>
            </>
          }
        >
          <strong class="text-base">示例文件没有载入成功</strong>
          <span class="max-w-[30em] text-[12.5px] leading-[1.7] text-muted">
            点击右上角的“恢复示例”再试一次，或直接上传自己的 PNG。
          </span>
        </Show>
      </div>
    </section>
  )
}

export default function App() {
  const [slots, setSlots] = createSignal<WorkspaceSlots>(INITIAL_SLOTS)
  const [previewVersion, setPreviewVersion] = createSignal<PreviewVersion>('result')
  const [stemEdit, setStemEdit] = createSignal<string | null>(null)
  const [downloadStatus, setDownloadStatus] = createSignal<DownloadStatus>('idle')
  const [downloadError, setDownloadError] = createSignal<string | null>(null)

  const requestIds = { skin: 0, cape: 0 }
  let downloadTimer: number | undefined

  const skinAsset = createMemo(() => slots().skin.asset)
  const capeAsset = createMemo(() => slots().cape.asset)
  const pendingAny = createMemo(() => slots().skin.pending || slots().cape.pending)

  const composition = createMemo(() => {
    const skin = skinAsset()
    const cape = capeAsset()
    return skin && cape ? composeShawl(skin.image, cape.image) : null
  })

  const stageData = createMemo(() => {
    const skin = skinAsset()
    const cape = capeAsset()
    const composed = composition()
    if (!skin || !cape || !composed) return null
    return { skin, cape, composition: composed }
  })

  const suggestedStem = createMemo(() => {
    const skin = skinAsset()
    const cape = capeAsset()
    return skin && cape ? suggestOutputStem(skin.fileName, cape.fileName) : ''
  })

  const outputStem = createMemo(() => stemEdit() ?? suggestedStem())

  const ready = createMemo(() => Boolean(stageData() && !pendingAny()))
  const isExamplePair = createMemo(() => {
    const current = slots()
    return (
      current.skin.asset?.builtinId === BUILTIN_SKIN.id &&
      current.cape.asset?.builtinId === DEFAULT_CAPE_ID &&
      !current.skin.error &&
      !current.cape.error
    )
  })
  const hasLoadError = createMemo(() => Boolean(slots().skin.error || slots().cape.error))

  const updateSlot = (kind: AssetKind, next: (slot: SlotState) => SlotState) => {
    setSlots((previous) => ({ ...previous, [kind]: next(previous[kind]) }))
  }

  const beginRequest = (kind: AssetKind): number => {
    requestIds[kind] += 1
    const requestId = requestIds[kind]
    updateSlot(kind, (slot) => ({ ...slot, pending: true, error: null }))
    return requestId
  }

  const clearDownloadTimer = () => {
    if (downloadTimer !== undefined) {
      window.clearTimeout(downloadTimer)
      downloadTimer = undefined
    }
  }

  const resetExportFeedback = () => {
    clearDownloadTimer()
    setDownloadStatus('idle')
    setDownloadError(null)
  }

  const commitResult = (
    kind: AssetKind,
    requestId: number,
    result: AssetParseResult,
    makeAsset: (image: RasterImage) => Asset,
  ) => {
    if (requestIds[kind] !== requestId) return
    if (result.ok) {
      const asset = makeAsset(result.image)
      updateSlot(kind, () => ({ asset, pending: false, error: null }))
      setPreviewVersion('result')
      setStemEdit(null)
      resetExportFeedback()
    } else {
      updateSlot(kind, (slot) => ({ ...slot, pending: false, error: result.error }))
    }
  }

  const commitBuiltin = (
    kind: AssetKind,
    requestId: number,
    result: AssetParseResult,
    preset: { id: string; name: string; fileName: string },
  ) => {
    commitResult(kind, requestId, result, (image) =>
      createAsset(kind, image, preset.name, preset.fileName, preset.id),
    )
  }

  onSettled(() => {
    let cancelled = false
    const capePreset = defaultCapePreset()
    const skinRequest = (requestIds.skin += 1)
    const capeRequest = (requestIds.cape += 1)

    const loadExamples = async () => {
      const [skinResult, capeResult] = await Promise.all([
        fetchAsset('skin', BUILTIN_SKIN.url),
        fetchAsset('cape', capePreset.url),
      ])
      if (cancelled) return
      commitBuiltin('skin', skinRequest, skinResult, BUILTIN_SKIN)
      commitBuiltin('cape', capeRequest, capeResult, capePreset)
    }
    void loadExamples()

    return () => {
      cancelled = true
      clearDownloadTimer()
    }
  })

  const loadBuiltinCape = async (preset: BuiltinCapePreset) => {
    const requestId = beginRequest('cape')
    const result = await fetchAsset('cape', preset.url)
    commitBuiltin('cape', requestId, result, preset)
  }

  const pickFile = async (kind: AssetKind, file: File) => {
    const requestId = beginRequest(kind)
    const result = await parseAssetFile(kind, file)
    const label = stripPngExtension(file.name) || file.name
    commitResult(kind, requestId, result, (image) =>
      createAsset(kind, image, label, file.name, null),
    )
  }

  const resetExamples = async () => {
    const capePreset = defaultCapePreset()
    setPreviewVersion('result')
    resetExportFeedback()

    const skinRequest = beginRequest('skin')
    const capeRequest = beginRequest('cape')
    const [skinResult, capeResult] = await Promise.all([
      fetchAsset('skin', BUILTIN_SKIN.url),
      fetchAsset('cape', capePreset.url),
    ])
    commitBuiltin('skin', skinRequest, skinResult, BUILTIN_SKIN)
    commitBuiltin('cape', capeRequest, capeResult, capePreset)
  }

  const changeOutputStem = (value: string) => {
    resetExportFeedback()
    setStemEdit(value)
  }

  const normalizeStem = () => {
    setStemEdit(normalizeOutputStem(outputStem(), suggestedStem() || 'Skin_WithCape'))
  }

  const downloadSkin = () => {
    const current = stageData()
    if (!current || pendingAny()) return

    const fallback = suggestedStem() || 'Skin_WithCape'
    const stem = normalizeOutputStem(outputStem(), fallback)
    setStemEdit(stem)

    try {
      const blob = rasterToPngBlob(current.composition.image)
      downloadBlob(blob, `${stem}.png`)
      setDownloadError(null)
      setDownloadStatus('saved')
      clearDownloadTimer()
      downloadTimer = window.setTimeout(() => {
        setDownloadStatus('idle')
        downloadTimer = undefined
      }, 2400)
    } catch (error) {
      console.error('导出皮肤失败', error)
      setDownloadStatus('error')
      setDownloadError('导出失败，请再试一次。')
    }
  }

  return (
    <div class="mx-auto flex min-h-screen w-full max-w-[1520px] flex-col px-7 max-[1260px]:px-[22px] max-[1120px]:max-w-[980px] max-[720px]:max-w-none max-[720px]:px-3.5">
      <SiteHeader canReset={!isExamplePair()} onReset={() => void resetExamples()} />

      <main class="grid flex-1 grid-cols-[340px_minmax(0,1fr)] items-start gap-x-[18px] gap-y-4 pb-3.5 max-[1260px]:grid-cols-[320px_minmax(0,1fr)] max-[1260px]:gap-x-4 max-[1260px]:gap-y-3.5 max-[1120px]:grid-cols-1 max-[1120px]:gap-3.5 max-[720px]:gap-3 max-[720px]:pb-3.5">
        <section
          class="col-start-1 row-start-1 flex min-w-0 flex-col self-stretch rounded-[22px] border border-line bg-card px-6 pt-[26px] pb-[22px] shadow-card animate-card-in max-[1260px]:px-5 max-[1260px]:pt-6 max-[1260px]:pb-[22px] max-[1120px]:col-span-full max-[1120px]:grid max-[1120px]:grid-cols-2 max-[1120px]:items-start max-[1120px]:gap-x-[22px] max-[720px]:block max-[720px]:rounded-[18px] max-[720px]:px-[18px] max-[720px]:pt-[22px] max-[720px]:pb-5"
          aria-labelledby="page-title"
        >
          <div class="min-w-0 max-[1120px]:col-span-full">
            <p class="mt-0 mb-[11px] text-[11px] font-bold tracking-[0.16em] text-sakura-700 max-[720px]:mb-[9px]">
              Minecraft 皮肤工作台
            </p>
            <h1
              id="page-title"
              class="m-0 font-display text-[36px] leading-[1.22] font-normal tracking-[0.015em] text-ink max-[720px]:text-[32px]"
            >
              {headline[0]}
              <br />
              {headline[1]}
            </h1>
            <p class="mt-3 mb-0 max-w-[30em] text-[13px] leading-[1.75] text-muted max-[720px]:mt-2.5 max-[720px]:text-[12.5px]">
              载入 64×64 皮肤和透明底披肩图层，逐像素叠在一起。下载的 PNG 直接就能作为皮肤使用。
            </p>
          </div>

          <div class="mt-[22px] flex min-w-0 flex-col gap-3.5 max-[1120px]:col-start-1 max-[1120px]:mt-5 max-[720px]:mt-[18px] max-[720px]:gap-3">
            <AssetSlot
              kind="skin"
              title="皮肤"
              hint="64 × 64"
              slot={slots().skin}
              onPickFile={(file) => void pickFile('skin', file)}
            />
            <AssetSlot
              kind="cape"
              title="披肩图层"
              hint="64 × 64"
              slot={slots().cape}
              onPickFile={(file) => void pickFile('cape', file)}
            />
          </div>

          <div class="mt-5 min-w-0 max-[1120px]:col-start-2 max-[1120px]:mt-5 max-[720px]:mt-[18px]">
            <CapeGallery
              capes={BUILTIN_CAPES}
              selectedId={capeAsset()?.builtinId ?? null}
              onSelect={(preset) => void loadBuiltinCape(preset)}
            />
          </div>

          <p class="mt-auto flex items-start gap-2 border-t border-dashed border-line-strong pt-3.5 text-[11.5px] leading-[1.65] text-muted max-[1120px]:col-span-full max-[1120px]:mt-[18px] max-[720px]:mt-[18px] max-[720px]:pt-[13px]">
            <IconInfo class="mt-0.5 size-3.5 flex-shrink-0 text-sakura-600" />
            <span>
              披肩图层是 64×64 透明底 PNG，像素位置与皮肤对齐。原版 64×32
              披肩材质需要先转换成这种图层。
            </span>
          </p>
        </section>

        <Show when={stageData()} fallback={<StagePlaceholder hasError={hasLoadError()} />}>
          {(data) => (
            <StagePanel
              skin={data().skin}
              cape={data().cape}
              composition={data().composition}
              previewVersion={previewVersion()}
              onVersionChange={(version) => setPreviewVersion(version)}
              pending={pendingAny()}
            >
              <ExportPanel
                stats={data().composition.stats}
                outputStem={outputStem()}
                fallbackStem={suggestedStem() || 'Skin_WithCape'}
                ready={ready()}
                pending={pendingAny()}
                status={downloadStatus()}
                error={downloadError()}
                onChangeStem={changeOutputStem}
                onBlurStem={normalizeStem}
                onDownload={downloadSkin}
              />
            </StagePanel>
          )}
        </Show>
      </main>

      <footer class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 pt-0.5 pb-[22px] text-[11.5px] text-muted max-[720px]:flex-col max-[720px]:items-start max-[720px]:gap-y-1.5 max-[720px]:px-0.5 max-[720px]:pb-[18px] max-[720px]:text-[11px]">
        <span class="inline-flex items-center gap-2">
          <span
            class="grid size-[17px] flex-shrink-0 place-items-center rounded-full bg-[rgba(63,122,92,0.14)] text-[#3f7a5c]"
            aria-hidden="true"
          >
            <IconCheck class="size-[11px]" />
          </span>
          示例核对：Skin_Squint + SakuraCape 与示例成品 151 / 151 像素一致
        </span>
        <span class="tracking-[0.01em]">
          合成规则：透明像素保留 · 半透明按 alpha 混合 · 不透明直接覆盖
        </span>
      </footer>
    </div>
  )
}
