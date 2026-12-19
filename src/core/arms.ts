import type { PlayerModel } from './contracts'
import type { RasterImage } from './raster'

export type ArmLayout = 'standard' | 'petals'

// 基础层与外层各占 16×16。通常保留靠近身体的边缘，背面横向与前面相反。
const ARM_REGIONS = [
  { x: 40, y: 16, right: true, outer: false },
  { x: 40, y: 32, right: true, outer: true },
  { x: 32, y: 48, right: false, outer: false },
  { x: 48, y: 48, right: false, outer: true },
] as const

export function adaptArms(
  image: RasterImage,
  target: PlayerModel,
  layout: ArmLayout = 'standard',
): RasterImage {
  const { width, height, data } = image
  const unit = width / 64
  const output = data.slice()
  for (const { x, y, right, outer } of ARM_REGIONS) {
    for (let row = 0; row < 16 * unit; row++) {
      const start = ((y * unit + row) * width + x * unit) * 4
      const copy = (from: number, to: number, columns: number) => {
        const offset = start + from * unit * 4
        output.set(data.subarray(offset, offset + columns * unit * 4), start + to * unit * 4)
      }
      const copyFace = (slim: number, wide: number, padLeft: boolean) => {
        const first = padLeft ? wide + 1 : wide
        if (target === 'slim') {
          copy(first, slim, 3)
          return
        }
        copy(slim, first, 3)
        const edge = padLeft ? wide : wide + 3
        if (layout === 'petals' && outer) {
          // 花瓣尖占满三列，外层只补透明像素。
          const offset = start + edge * unit * 4
          output.fill(0, offset, offset + unit * 4)
        } else {
          copy(padLeft ? slim : slim + 2, edge, 1)
        }
      }
      const cap = row < 4 * unit
      let padLeft = right
      if (layout === 'petals') {
        // 两臂正面到背面的 3 + 4 + 3 列整体右移，保留跨缝的叶尖。
        // 肩顶外层和右肩中间两行的高光贴着左边，改从右边补列。
        const keepLeft = cap && (outer || (right && row >= unit && row < 3 * unit))
        padLeft = !keepLeft
      }
      copyFace(4, 4, padLeft)
      if (cap) {
        copyFace(7, 8, padLeft)
      } else {
        if (target === 'slim') copy(8, 7, 4)
        else copy(7, 8, 4)
        copyFace(11, 12, !padLeft)
      }
      if (target === 'slim') {
        const end = start + (cap ? 12 : 16) * unit * 4
        output.fill(0, end - 2 * unit * 4, end)
      }
    }
  }
  return { width, height, data: output }
}
