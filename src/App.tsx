import { Show, createMemo, createSignal, onSettled } from 'solid-js'

import type { AssetKind, PlayerModel } from './core/contracts'
import type { RasterImage } from './core/raster'
import type { Asset, DownloadStatus, PreviewVersion, WorkspaceSlots } from './model/workspace'

import { headline } from './brand'
import { AssetSlot } from './components/AssetSlot'
import { CapeGallery } from './components/CapeGallery'
import { ExportPanel } from './components/ExportPanel'
import { ModelPicker } from './components/ModelPicker'
import { SiteFooter } from './components/SiteFooter'
import { SiteHeader } from './components/SiteHeader'
import { StagePanel } from './components/StagePanel'
import { composeShawl } from './core/compose'
import { normalizeOutputStem, stripPngExtension, suggestOutputStem } from './core/filename'
import { CAPE_GROUPS, BUILTIN_SKIN, DEFAULT_SHAWL, SHAWLS, type ShawlPreset } from './core/presets'
import { fetchBuiltin, parseAssetFile, type AssetParseResult } from './lib/assets'
import { downloadBlob, rasterToCanvas, rasterToPngBlob } from './lib/dom'
import { selectModel } from './model/workspace'

function createAsset(
  image: RasterImage,
  label: string,
  fileName: string,
  builtinId: string | null,
): Asset {
  return {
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
      class="col-start-2 row-start-1 flex min-h-0 flex-col items-center justify-center self-stretch overflow-hidden rounded-[22px] border border-line bg-card p-10 text-center shadow-card animate-card-in stacked:col-start-auto stacked:row-start-auto max-[720px]:rounded-[18px]"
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
            </>
          }
        >
          <strong class="text-base">皮肤或披肩图层未能载入</strong>
          <span class="max-w-[30em] text-[12.5px] leading-[1.7] text-muted">
            点击“恢复示例”重试，或上传自己的 PNG。
          </span>
        </Show>
      </div>
    </section>
  )
}

export default function App() {
  const narrow = window.matchMedia('(width < 720px)')
  const [phone, setPhone] = createSignal(narrow.matches)
  const [slots, setSlots] = createSignal<WorkspaceSlots>(INITIAL_SLOTS)
  const [model, setModel] = createSignal<PlayerModel>('default')
  const [showCape, setShowCape] = createSignal(true)
  const [previewVersion, setPreviewVersion] = createSignal<PreviewVersion>('result')
  const [stemEdit, setStemEdit] = createSignal<string | null>(null)
  const [downloadStatus, setDownloadStatus] = createSignal<DownloadStatus>('idle')
  const [downloadError, setDownloadError] = createSignal<string | null>(null)

  const requestIds = { skin: 0, cape: 0 }
  let downloadTimer: number | undefined

  const skinSlot = createMemo(() => selectModel(slots().skin, model()))
  const capeSlot = createMemo(() => selectModel(slots().cape, model()))
  const skinAsset = createMemo(() => skinSlot().asset)
  const capeAsset = createMemo(() => capeSlot().asset)
  const shawl = createMemo(() => SHAWLS.find((preset) => preset.id === capeAsset()?.builtinId))
  const group = createMemo(() => CAPE_GROUPS.find((cape) => cape.id === shawl()?.capeId))
  const shawlDetail = createMemo(() => {
    const item = shawl()
    if (!item) return '自定义 PNG'
    const slim = model() === 'slim'
    const original = slim ? item.slimUrl : item.url
    return `${item.style} · ${slim ? '纤细' : '粗壮'}${original ? '版' : '适配'}`
  })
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
      model() === 'default' &&
      showCape() &&
      previewVersion() === 'result' &&
      skinAsset()?.builtinId === BUILTIN_SKIN.id &&
      capeAsset()?.builtinId === DEFAULT_SHAWL.id &&
      !current.skin.error &&
      !current.cape.error
    )
  })
  const failedAsset = createMemo(() => {
    const { skin, cape } = slots()
    if (skin.error && cape.error) return '皮肤和披肩图层'
    if (skin.error) return '皮肤'
    if (cape.error) return '披肩图层'
    return null
  })

  const updateSlot = (
    kind: AssetKind,
    next: (slot: WorkspaceSlots[AssetKind]) => WorkspaceSlots[AssetKind],
  ) => {
    setSlots((previous) => ({ ...previous, [kind]: next(previous[kind]) }))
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

  const beginRequest = (kind: AssetKind): number => {
    resetExportFeedback()
    requestIds[kind] += 1
    const requestId = requestIds[kind]
    updateSlot(kind, (slot) => ({ ...slot, pending: true, error: null }))
    return requestId
  }

  const commitResult = (
    kind: AssetKind,
    requestId: number,
    result: AssetParseResult & { slim?: RasterImage },
    label: string,
    fileName: string,
    builtinId: string | null,
  ) => {
    if (requestIds[kind] !== requestId) return
    if (result.ok) {
      const wide = createAsset(result.image, label, fileName, builtinId)
      const slim =
        result.slim && builtinId
          ? createAsset(result.slim, label, `${builtinId}.slim.png`, builtinId)
          : wide
      updateSlot(kind, () => ({ asset: { default: wide, slim }, pending: false, error: null }))
      setPreviewVersion('result')
      setStemEdit(null)
    } else {
      updateSlot(kind, (slot) => ({ ...slot, pending: false, error: result.error }))
    }
  }

  const loadBuiltin = async (kind: AssetKind, preset: ShawlPreset | typeof BUILTIN_SKIN) => {
    const requestId = beginRequest(kind)
    const result = await fetchBuiltin(kind, preset)
    commitResult(kind, requestId, result, preset.name, `${preset.id}.png`, preset.id)
  }

  onSettled(() => {
    const updateLayout = () => setPhone(narrow.matches)
    narrow.addEventListener('change', updateLayout)
    void loadBuiltin('skin', BUILTIN_SKIN)
    void loadBuiltin('cape', DEFAULT_SHAWL)
    return () => {
      narrow.removeEventListener('change', updateLayout)
      requestIds.skin++
      requestIds.cape++
      clearDownloadTimer()
    }
  })

  const pickFile = async (kind: AssetKind, file: File) => {
    const requestId = beginRequest(kind)
    const result = await parseAssetFile(kind, file)
    const label = stripPngExtension(file.name) || file.name
    commitResult(kind, requestId, result, label, file.name, null)
  }

  const resetExamples = () => {
    setModel('default')
    setShowCape(true)
    setPreviewVersion('result')
    void loadBuiltin('skin', BUILTIN_SKIN)
    void loadBuiltin('cape', DEFAULT_SHAWL)
  }

  const changeOutputStem = (value: string) => {
    resetExportFeedback()
    setStemEdit(value)
  }

  const normalizeStem = () => {
    const suggested = suggestedStem() || 'Skin_WithCape'
    const stem = normalizeOutputStem(outputStem(), suggested)
    setStemEdit(stem === suggested ? null : stem)
    return stem
  }

  const downloadSkin = () => {
    const current = stageData()
    if (!current || pendingAny()) return

    const stem = normalizeStem()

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

  const Gallery = () => (
    <CapeGallery
      selected={shawl()}
      group={group()}
      custom={capeAsset()?.builtinId === null}
      onSelect={(preset) => void loadBuiltin('cape', preset)}
    />
  )

  return (
    <div class="mx-auto flex min-h-screen w-full max-w-[1520px] flex-col px-7 max-[1260px]:px-[22px] stacked:max-w-[980px] max-[720px]:px-3.5">
      <SiteHeader canReset={!isExamplePair()} onReset={resetExamples} />

      <main class="grid flex-1 grid-cols-[356px_minmax(0,1fr)] items-start gap-x-[18px] gap-y-4 max-[1260px]:grid-cols-[326px_minmax(0,1fr)] max-[1120px]:grid-cols-[302px_minmax(0,1fr)] max-[1260px]:gap-x-4 max-[1260px]:gap-y-3.5 stacked:grid-cols-1 max-[720px]:gap-3">
        <section
          class="col-start-1 row-start-1 flex min-w-0 flex-col self-stretch rounded-[22px] border border-line bg-card px-[22px] pt-6 pb-5 shadow-card animate-card-in max-[1260px]:px-[18px] max-[1120px]:px-4 stacked:min-[720px]:grid stacked:grid-cols-2 stacked:gap-x-6 max-[720px]:rounded-[18px] max-[720px]:p-3.5 short-desktop:py-3.5"
          aria-labelledby="page-title"
        >
          <div class="min-w-0">
            <h1
              id="page-title"
              class="m-0 font-display text-[27px] leading-[1.3] font-normal text-ink max-[1260px]:text-[25px] max-[1120px]:text-[23px] max-[720px]:text-[clamp(20px,6vw,26px)]"
            >
              {headline.join('')}
            </h1>
            <p class="mt-2 mb-0 text-[13px] leading-[1.65] text-muted max-[720px]:mt-1 max-[720px]:text-xs short-desktop:mt-1">
              可拖入皮肤和透明底披肩。请用正方形 PNG，边长为 64 的倍数，最大 1024 像素。
            </p>

            <div class="mt-4 flex min-w-0 flex-col gap-3.5 max-[720px]:mt-2.5 max-[720px]:gap-2.5 short-desktop:mt-2 short-desktop:gap-2.5">
              <AssetSlot
                kind="skin"
                title="皮肤"
                slot={skinSlot()}
                onPickFile={(file) => void pickFile('skin', file)}
              >
                <ModelPicker
                  model={model()}
                  onChange={(next) => {
                    resetExportFeedback()
                    setModel(next)
                  }}
                />
              </AssetSlot>
              <AssetSlot
                kind="cape"
                title="披肩图层"
                slot={capeSlot()}
                detail={shawlDetail()}
                onPickFile={(file) => void pickFile('cape', file)}
              />
            </div>
          </div>

          <Show when={!phone() || (!stageData() && failedAsset())}>
            <Gallery />
          </Show>
        </section>

        <Show when={stageData()} fallback={<StagePlaceholder hasError={Boolean(failedAsset())} />}>
          {(data) => (
            <StagePanel
              skin={data().skin}
              cape={data().cape}
              composition={data().composition}
              model={model()}
              capeUrl={group()?.texture ?? null}
              capeName={group()?.name ?? null}
              showCape={showCape()}
              onCapeChange={setShowCape}
              theme={group()?.id ?? 'neutral'}
              mobileGallery={phone() ? <Gallery /> : null}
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
                retained={failedAsset()}
                onChangeStem={changeOutputStem}
                onBlurStem={normalizeStem}
                onDownload={downloadSkin}
              />
            </StagePanel>
          )}
        </Show>
      </main>

      <SiteFooter />
    </div>
  )
}
