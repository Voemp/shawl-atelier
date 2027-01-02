import { Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'

import type { BackEquipment } from './components/stage-cape'
import type { AssetKind, PlayerModel } from './core/contracts'
import type { AssetSource } from './model/workspace'

import { headline } from './brand'
import { AssetSlot } from './components/AssetSlot'
import { CapeGallery } from './components/CapeGallery'
import { ExportPanel } from './components/ExportPanel'
import { ModelPicker } from './components/ModelPicker'
import { OfficialSkinForm } from './components/OfficialSkinForm'
import { SiteFooter } from './components/SiteFooter'
import { SiteHeader } from './components/SiteHeader'
import { preloadStage, StagePanel } from './components/StagePanel'
import { composeShawl, javaTexture } from './core/compose'
import { JAVA_SKIN_MAX_BYTES, TEXTURE_UNIT } from './core/contracts'
import { BUILTIN_SKIN, DEFAULT_SHAWL } from './core/presets'
import { createDelayedLoading } from './hooks/createDelayedLoading'
import { captureGalleryFocus } from './hooks/galleryFocus'
import { downloadBlob } from './lib/dom'
import {
  createDownloadFeedback,
  createPngExport,
  type DownloadFeedback,
  type ExportMode,
} from './model/download'
import { createWorkspace, selectModel, shawlOutputStem } from './model/workspace'

function StagePlaceholder(props: { hasError: boolean; showPending: boolean }) {
  return (
    <section
      class="col-start-2 row-start-1 flex min-h-0 flex-col items-center justify-center self-stretch overflow-hidden rounded-[22px] border border-line bg-card p-10 text-center shadow-card animate-card-in stacked:col-start-auto stacked:row-start-auto max-[720px]:rounded-[18px]"
      aria-live="polite"
    >
      <div class="flex flex-col items-center gap-2 text-ink-soft">
        <Show
          when={props.hasError}
          fallback={
            <Show when={props.showPending}>
              <div class="loading-feedback flex flex-col items-center gap-3.5">
                <span
                  class="size-7 rounded-full border-[2.5px] border-ink/15 border-t-sakura-500 motion-safe:animate-spin"
                  aria-hidden="true"
                />
                <strong class="text-base">正在准备试穿台</strong>
              </div>
            </Show>
          }
        >
          <strong class="text-base">皮肤未能载入</strong>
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
  const [resizing, setResizing] = createSignal(false)
  const workspace = createWorkspace()
  const { slots, previewCape, previewVersion, stemEdit, editStem, changeVersion } = workspace
  let shawlPicker: HTMLButtonElement | undefined
  const [model, setModel] = createSignal<PlayerModel>('default')
  const [equipment, setEquipment] = createSignal<BackEquipment>('cape')
  const [feedback, setFeedback] = createSignal<DownloadFeedback>({ kind: 'idle' })
  const download = createDownloadFeedback(setFeedback)

  const skinSource = createMemo(() => slots().skin)
  const capeSource = createMemo(() => slots().cape)
  const skinSlot = createMemo(() => selectModel(skinSource(), model()))
  const capeSlot = createMemo(() => selectModel(capeSource(), model()))
  const skinAsset = createMemo(() => skinSlot().asset)
  const capeAsset = createMemo(() => capeSlot().asset)
  const [exportMode, setExportMode] = createSignal<ExportMode | null>(() => {
    const skin = skinAsset()
    if (skin && skin.image.width > TEXTURE_UNIT) return 'original'
    // 标准尺寸只在当前搭配编码后仍超限时提供官网版。更换披肩时重新判断。
    capeAsset()
    return null
  })
  const forJava = createMemo(() => exportMode() === 'java')
  const shawlDetail = createMemo(() => {
    const asset = capeAsset()
    if (asset?.kind !== 'builtin' || asset.preset.kind !== 'cape') return '自定义 PNG'
    return `${asset.preset.style} · ${model() === 'slim' ? '纤细' : '粗壮'}${asset.adapted ? '适配' : '版'}`
  })
  const pendingAny = createMemo(
    () => slots().skin.kind === 'loading' || slots().cape.kind === 'loading',
  )
  const showPending = createDelayedLoading(pendingAny)

  // 首屏等示例披肩完成，避免把正在载入误当成空图层。之后更换素材时保留试穿台。
  const shawlInitialized = createMemo<boolean>((ready) => ready || capeSource().kind !== 'loading')
  const stageData = createMemo(() => {
    let skin = skinAsset()
    let cape = capeAsset()
    if (!skin || !shawlInitialized()) return null
    if (!cape) return { skin, cape: null, composition: null, png: null }
    if (forJava()) {
      skin = { ...skin, image: javaTexture(skin.image) }
      cape = { ...cape, image: javaTexture(cape.image) }
    }
    const composition = composeShawl(skin.image, cape.image)
    return { skin, cape, composition, png: createPngExport(composition.image) }
  })

  const suggestedStem = createMemo(() => shawlOutputStem(capeAsset(), forJava()))

  const outputStem = createMemo(() => stemEdit() ?? suggestedStem())

  const isExamplePair = createMemo(() => {
    const current = slots()
    return (
      model() === 'default' &&
      equipment() === 'cape' &&
      previewVersion() === 'result' &&
      skinAsset()?.preset === BUILTIN_SKIN &&
      capeAsset()?.preset === DEFAULT_SHAWL &&
      stemEdit() === null &&
      current.skin.kind === 'ready' &&
      current.cape.kind === 'ready'
    )
  })
  const failedAsset = createMemo(() => {
    const { skin, cape } = slots()
    if (skin.kind === 'failed' && cape.kind === 'failed') return '皮肤和披肩图层'
    if (skin.kind === 'failed') return '皮肤'
    if (cape.kind === 'failed') return '披肩图层'
    return null
  })

  const resetExportFeedback = () => download.update({ kind: 'idle' })
  const load = (source: AssetSource) => {
    resetExportFeedback()
    void workspace.load(source)
  }

  onSettled(() => {
    let frame = 0
    const alignChoices = () => {
      setResizing(true)
      cancelAnimationFrame(frame)
      // 保留一帧给控件的 ResizeObserver 重新定位，避免把换行和改宽当成切换。
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setResizing(false))
      })
    }
    const updateLayout = () => setPhone(narrow.matches)
    window.addEventListener('resize', alignChoices)
    narrow.addEventListener('change', updateLayout)
    void preloadStage()
    load({ kind: 'builtin', preset: BUILTIN_SKIN })
    load({ kind: 'builtin', preset: DEFAULT_SHAWL })
    return () => {
      window.removeEventListener('resize', alignChoices)
      cancelAnimationFrame(frame)
      narrow.removeEventListener('change', updateLayout)
      workspace.dispose()
      download.dispose()
    }
  })

  const pickFile = (target: AssetKind, file: File) => load({ kind: 'upload', target, file })

  const resetExamples = () => {
    setModel('default')
    setEquipment('cape')
    changeVersion('result')
    load({ kind: 'builtin', preset: BUILTIN_SKIN })
    load({ kind: 'builtin', preset: DEFAULT_SHAWL })
  }

  const changeOutputStem = (value: string) => {
    resetExportFeedback()
    editStem(value)
  }

  const normalizeStem = () => workspace.normalizeStem(suggestedStem())

  const downloadSkin = async () => {
    const current = stageData()
    if (!current?.png || pendingAny()) return

    const mode = exportMode()
    const stem = normalizeStem()
    const finish = download.begin()
    try {
      const blob = await current.png()
      if (blob.size > JAVA_SKIN_MAX_BYTES) {
        if (mode === 'java') {
          finish({ kind: 'error', message: '官网版仍超过 16 KiB，请尝试其他浏览器或下载原尺寸。' })
          return
        }
        if (!mode && current === stageData()) setExportMode('original')
      }
      downloadBlob(blob, `${stem}.png`)
      finish({ kind: 'saved' })
    } catch (error) {
      console.error('导出皮肤失败', error)
      finish({ kind: 'error', message: '导出失败，请再试一次。' })
    }
  }

  // 始终订阅试穿台的就绪状态，跨过移动端断点后再重试也能在换位前记住焦点。
  const galleryInStage = createMemo(() => Boolean(stageData()) && phone())
  // 首次载入失败后，重试期间也保留图库，直到它能移入试穿台。
  const galleryVisible = createMemo<boolean>(
    (shown) => shown || !phone() || Boolean(stageData() || failedAsset()),
  )
  const gallery = createMemo(() =>
    galleryVisible() ? (
      <CapeGallery
        slot={capeSlot()}
        group={previewCape()}
        onSelectCape={(group) => {
          if (equipment() === 'none' && (!group.styles.length || capeAsset()?.kind === 'upload')) {
            setEquipment('cape')
          }
          resetExportFeedback()
          void workspace.selectCape(group)
        }}
        onSelect={(preset) => load({ kind: 'builtin', preset })}
        onUpload={() => shawlPicker?.click()}
      />
    ) : null,
  )

  createEffect(
    () => {
      galleryInStage()
      return captureGalleryFocus()
    },
    (restore) => restore?.(),
  )

  return (
    <div
      data-resizing={resizing() ? '' : undefined}
      class="mx-auto flex min-h-screen w-full max-w-[1520px] flex-col px-7 max-[1260px]:px-[22px] stacked:max-w-[980px] max-[720px]:px-3.5"
    >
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
              {headline[0]}
              <span class="inline-block">{headline[1]}</span>
            </h1>
            <p class="mt-2 mb-0 text-[13px] leading-[1.65] text-muted max-[720px]:mt-1 max-[720px]:text-xs short-desktop:mt-1">
              可拖入皮肤和透明底披肩。请用正方形 PNG，边长为 64 的倍数，最大 1024 像素。
            </p>

            <div class="mt-4 flex min-w-0 flex-col gap-3.5 max-[720px]:mt-2.5 max-[720px]:gap-2.5 short-desktop:mt-2 short-desktop:gap-2.5">
              <div class="min-w-0">
                <AssetSlot
                  kind="skin"
                  title="皮肤"
                  slot={skinSlot()}
                  onPickFile={(file) => pickFile('skin', file)}
                >
                  <ModelPicker
                    model={model()}
                    onChange={(next) => {
                      resetExportFeedback()
                      setModel(next)
                    }}
                  />
                </AssetSlot>
                <OfficialSkinForm
                  onLoaded={({ file, model: nextModel }) => {
                    resetExportFeedback()
                    setModel(nextModel)
                    pickFile('skin', file)
                  }}
                />
              </div>
              <AssetSlot
                kind="cape"
                title="披肩图层"
                slot={capeSlot()}
                detail={shawlDetail()}
                onTrigger={(element) => {
                  shawlPicker = element
                }}
                onRemove={() => {
                  shawlPicker?.focus({ preventScroll: true })
                  resetExportFeedback()
                  if (equipment() === 'none') setEquipment('cape')
                  workspace.removeShawl()
                }}
                onPickFile={(file) => pickFile('cape', file)}
              />
            </div>
          </div>

          {galleryInStage() ? null : gallery()}
        </section>

        <Show
          when={stageData()}
          fallback={
            <StagePlaceholder
              hasError={skinSource().kind === 'failed'}
              showPending={showPending()}
            />
          }
        >
          {(data) => (
            <StagePanel
              skin={data().skin}
              cape={data().cape}
              composition={data().composition}
              model={model()}
              group={previewCape()}
              equipment={equipment()}
              onEquipmentChange={setEquipment}
              mobileGallery={galleryInStage() ? gallery() : null}
              previewVersion={previewVersion()}
              onVersionChange={changeVersion}
              pending={pendingAny()}
            >
              <ExportPanel
                stats={data().composition?.stats ?? null}
                mode={exportMode()}
                onChangeMode={(mode) => {
                  resetExportFeedback()
                  setExportMode(mode)
                }}
                outputStem={outputStem()}
                fallbackStem={suggestedStem()}
                pending={pendingAny()}
                showPending={showPending()}
                feedback={feedback()}
                retained={data().composition ? failedAsset() : null}
                onChangeStem={changeOutputStem}
                onBlurStem={normalizeStem}
                onDownload={() => void downloadSkin()}
              />
            </StagePanel>
          )}
        </Show>
      </main>

      <SiteFooter />
    </div>
  )
}
