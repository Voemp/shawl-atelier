import type { RasterImage } from '../core/raster'

import { JAVA_SKIN_MAX_BYTES, TEXTURE_UNIT } from '../core/contracts'
import { encodePngBlob } from '../lib/png'

export type ExportMode = 'original' | 'java'

export type DownloadFeedback =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saved' }
  | { readonly kind: 'error'; readonly message: string }

function encodeSkin(image: RasterImage) {
  const standard = image.width === TEXTURE_UNIT && image.height === TEXTURE_UNIT
  return encodePngBlob(image, standard ? JAVA_SKIN_MAX_BYTES : Infinity)
}

// 每份合成结果独立持有，第一次下载才编码。改名和切换预览都能复用同一份 PNG。
export function createPngExport(image: RasterImage, encode = encodeSkin) {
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
