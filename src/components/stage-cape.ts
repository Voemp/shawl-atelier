import type { SkinViewer } from 'skinview3d'

export type CapeStatus = 'hidden' | 'loading' | 'ready' | 'failed'

const failedThumbnails = new Map<string, HTMLImageElement>()

export function markCapeThumbnailFailed(thumbnail: HTMLImageElement) {
  const url = thumbnail.src
  thumbnail.hidden = true
  failedThumbnails.set(url, thumbnail)
  return () => {
    if (failedThumbnails.get(url) === thumbnail) failedThumbnails.delete(url)
  }
}

export function loadStageCape(
  viewer: Pick<SkinViewer, 'disposed' | 'loadCape'>,
  url: string | null,
  report: (status: 'ready' | 'failed') => void,
): (() => void) | undefined {
  viewer.loadCape(null)
  if (!url) return undefined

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
      viewer.loadCape(image)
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

  void load()
  return () => {
    clearTimeout(timeout)
    cancel()
  }
}
