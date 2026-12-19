import type { SkinViewer } from 'skinview3d'

export type BackEquipment = 'cape' | 'elytra' | 'none'
export type CapeStatus = 'hidden' | 'loading' | 'ready' | 'failed'

type CapeViewer = Pick<SkinViewer, 'disposed' | 'loadCape'> & {
  readonly playerObject: Pick<SkinViewer['playerObject'], 'backEquipment'>
}

const failedThumbnails = new Map<string, HTMLImageElement>()

export function markCapeThumbnailFailed(thumbnail: HTMLImageElement) {
  const url = thumbnail.src
  thumbnail.hidden = true
  failedThumbnails.set(url, thumbnail)
  return () => {
    if (failedThumbnails.get(url) === thumbnail) failedThumbnails.delete(url)
  }
}

export function createStageCape(viewer: CapeViewer, report: (status: CapeStatus) => void) {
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
      request = createCapeRequest(viewer, url, (status) => {
        request = undefined
        if (status === 'ready') loadedUrl = url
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
  report: (status: 'ready' | 'failed') => void,
) {
  // 直接给 loadCape 传 URL 会在下载结束后自行更换贴图，无法拦截晚到的旧请求。
  // 复用同一张失败的缩略图，禁用缓存时重试也只需一次请求。
  const image = failedThumbnails.get(url) ?? new Image()
  let pending = true
  const cancel = () => {
    if (!pending) return
    pending = false
    image.removeAttribute('src')
  }
  const timeout = setTimeout(() => {
    cancel()
    if (!viewer.disposed) report('failed')
  }, 8000)
  const load = async () => {
    try {
      image.crossOrigin = 'anonymous'
      image.referrerPolicy = 'no-referrer'
      image.src = url
      await image.decode()
      if (!pending || viewer.disposed) return
      if (image.naturalWidth !== 64 || image.naturalHeight !== 32) {
        report('failed')
        return
      }
      // skinview3d 把完整的 64×32 贴图绑定到两个模型，避免默认强制显示披风。
      viewer.loadCape(image, { makeVisible: false })
      if (failedThumbnails.get(url) === image) {
        failedThumbnails.delete(url)
        image.hidden = false
      }
      report('ready')
    } catch {
      if (!pending || viewer.disposed) return
      viewer.loadCape(null)
      report('failed')
    } finally {
      pending = false
      clearTimeout(timeout)
    }
  }

  return {
    url,
    load,
    cancel() {
      clearTimeout(timeout)
      cancel()
    },
  }
}
