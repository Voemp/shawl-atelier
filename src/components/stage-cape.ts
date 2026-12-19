import type { SkinViewer } from 'skinview3d'

export type CapeStatus = 'hidden' | 'loading' | 'ready' | 'failed'

export function loadStageCape(
  viewer: Pick<SkinViewer, 'disposed' | 'loadCape'>,
  url: string | null,
  report: (status: 'ready' | 'failed') => void,
): (() => void) | undefined {
  viewer.loadCape(null)
  if (!url) return undefined

  // 直接给 loadCape 传 URL 会在下载结束后自行更换贴图，无法拦截晚到的旧请求。
  const image = new Image()
  let cancelled = false
  const cancel = () => {
    cancelled = true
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
      if (cancelled || viewer.disposed) return
      if (image.naturalWidth !== 64 || image.naturalHeight !== 32) {
        report('failed')
        return
      }
      viewer.loadCape(image)
      report('ready')
    } catch {
      if (cancelled || viewer.disposed) return
      viewer.loadCape(null)
      report('failed')
    } finally {
      clearTimeout(timeout)
    }
  }

  void load()
  return () => {
    clearTimeout(timeout)
    cancel()
  }
}
