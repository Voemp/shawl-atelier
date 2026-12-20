import type { RasterImage } from '../core/raster'

import { encodePngBlob } from '../lib/png'

export type DownloadFeedback =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saved' }
  | { readonly kind: 'error'; readonly message: string }

// 每份合成结果独立持有，第一次下载才编码。改名和切换预览都能复用同一份 PNG。
export function createPngExport(image: RasterImage, encode = encodePngBlob) {
  let encoded: Promise<Blob> | undefined
  return () => {
    encoded ??= encode(image).catch((error: unknown) => {
      encoded = undefined
      throw error
    })
    return encoded
  }
}

export function createDownloadFeedback(report: (state: DownloadFeedback) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let revision = 0

  function dispose() {
    revision++
    clearTimeout(timer)
    timer = undefined
  }

  function update(state: DownloadFeedback) {
    dispose()
    report(state)
    if (state.kind === 'saved') {
      timer = setTimeout(() => update({ kind: 'idle' }), 2400)
    }
  }

  function begin() {
    dispose()
    const request = revision
    return (state: DownloadFeedback) => {
      if (request === revision) update(state)
    }
  }

  return { begin, update, dispose }
}
