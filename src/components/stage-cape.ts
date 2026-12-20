import type { SkinViewer } from 'skinview3d'

import type { CapeGroup } from '../core/presets'

export type BackEquipment = 'cape' | 'elytra' | 'none'
export type CapeStatus = 'hidden' | 'loading' | 'ready' | 'failed'

export interface CapeLoadOutcome {
  readonly loadedUrl: string | null
  readonly failed: { readonly url: string; readonly equipment: BackEquipment } | null
}

// 当前选择与加载结果直接决定状态，切换装备或系列时不需要等待 effect 转发。
export function capeStatusFor(
  group: CapeGroup | undefined,
  equipment: BackEquipment,
  { loadedUrl, failed }: CapeLoadOutcome,
): CapeStatus {
  if (!group || equipment === 'none') return 'hidden'
  if (loadedUrl === group.texture) return 'ready'
  return failed?.url === group.texture && failed.equipment === equipment ? 'failed' : 'loading'
}

type CapeViewer = Pick<SkinViewer, 'disposed' | 'loadCape'> & {
  readonly playerObject: Pick<SkinViewer['playerObject'], 'backEquipment'>
}

const thumbnails = new Map<string, HTMLImageElement>()

export function registerCapeThumbnail(thumbnail: HTMLImageElement) {
  const url = thumbnail.src
  thumbnails.set(url, thumbnail)
  return () => {
    if (thumbnails.get(url) === thumbnail) thumbnails.delete(url)
  }
}

export function isCapeTexture(image: HTMLImageElement) {
  return image.naturalWidth === 64 && image.naturalHeight === 32
}

export function createStageCape(viewer: CapeViewer, report: (status: CapeStatus) => void) {
  const failedUrls = new Set<string>()
  let equipment: BackEquipment = 'none'
  let loadedUrl: string | null = null
  let request: ReturnType<typeof createCapeRequest> | undefined

  const disconnect = () => {
    request?.cancel()
    request = undefined
  }

  const show = (status: CapeStatus) => {
    viewer.playerObject.backEquipment =
      status === 'ready' && equipment !== 'none' ? equipment : null
    report(status)
  }

  const select = (url: string | null, next: BackEquipment) => {
    if (viewer.disposed) return
    equipment = next
    // 下载中切换披风和鞘翅，只更新完成时要显示的模型。
    if (request?.url === url && next !== 'none') return
    disconnect()

    // 同系列暂时切到原皮肤或“无”时，保留已就绪的共享材质。
    if (loadedUrl && loadedUrl !== url) {
      viewer.loadCape(null)
      loadedUrl = null
    }
    if (!url || next === 'none') {
      show('hidden')
    } else if (loadedUrl === url) {
      show('ready')
    } else {
      show('loading')
      request = createCapeRequest(viewer, url, failedUrls.has(url), (status) => {
        request = undefined
        if (status === 'ready') {
          failedUrls.delete(url)
          loadedUrl = url
        } else {
          failedUrls.add(url)
        }
        show(status)
      })
      void request.load()
    }
  }

  return { select, disconnect }
}

function createCapeRequest(
  viewer: CapeViewer,
  url: string,
  retry: boolean,
  report: (status: 'ready' | 'failed') => void,
) {
  const controller = new AbortController()
  const { signal } = controller
  let image: HTMLImageElement | undefined
  let objectUrl: string | undefined
  const release = () => {
    clearTimeout(timeout)
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    objectUrl = undefined
  }
  const cancel = (timedOut = false) => {
    controller.abort()
    // 切走时让图库继续加载原图，只中止试穿台自己发起的下载和解码。
    if (image && (timedOut || objectUrl || thumbnails.get(url) !== image)) {
      image.hidden = true
      image.removeAttribute('src')
    }
    release()
  }
  const timeout = setTimeout(() => {
    cancel(true)
    if (!viewer.disposed) report('failed')
  }, 8000)
  const load = async () => {
    try {
      const thumbnail = thumbnails.get(url)
      if (retry || (thumbnail?.complete && !thumbnail.naturalWidth)) {
        // 再设同一 src 可能复用挂起的连接或已解码的错图。失败后才单独请求原地址。
        const response = await fetch(url, {
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
          signal,
        })
        if (!response.ok) throw new Error('披风下载失败')
        const blob = await response.blob()
        if (signal.aborted || viewer.disposed) return
        objectUrl = URL.createObjectURL(blob)
      }
      // 下载期间图库可能已卸载或重建。
      image = thumbnails.get(url) ?? new Image()
      if (!image.src) {
        image.crossOrigin = 'anonymous'
        image.referrerPolicy = 'no-referrer'
      }
      if (objectUrl || !image.src) image.src = objectUrl ?? url
      await image.decode()
      if (signal.aborted || viewer.disposed) return
      // skinview3d 读取元素的显示尺寸。同步绘制时隐藏缩略图，使用原始的 64×32。
      image.hidden = true
      if (!isCapeTexture(image)) {
        report('failed')
        return
      }
      viewer.loadCape(image, { makeVisible: false })
      if (thumbnails.get(url) === image) image.hidden = false
      report('ready')
    } catch {
      if (signal.aborted || viewer.disposed) return
      if (image) image.hidden = true
      viewer.loadCape(null)
      report('failed')
    } finally {
      release()
    }
  }

  return { url, load, cancel }
}
