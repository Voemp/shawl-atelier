import type { PlayerModel } from './contracts'
import type { RasterImage } from './raster'

// 每条手臂的基础层与外层各占一块 16×16 的贴图。保留靠近身体的边缘，
// 顶、底、前、后面各裁掉或补齐最外一列，两侧深度仍为 4，背面横向与前面相反。
const ARM_REGIONS = [
  { x: 40, y: 16, right: true },
  { x: 40, y: 32, right: true },
  { x: 32, y: 48, right: false },
  { x: 48, y: 48, right: false },
] as const

export function adaptArms(image: RasterImage, target: PlayerModel): RasterImage {
  const { width, height, data } = image
  const unit = width / 64
  const output = data.slice()
  for (const { x, y, right } of ARM_REGIONS) {
    for (let row = 0; row < 16 * unit; row++) {
      const start = ((y * unit + row) * width + x * unit) * 4
      const copy = (from: number, to: number, columns: number) => {
        const offset = start + from * unit * 4
        output.set(data.subarray(offset, offset + columns * unit * 4), start + to * unit * 4)
      }
      const cap = row < 4 * unit
      const front = right ? 5 : 4
      const back = right ? 12 : 13
      if (target === 'slim') {
        copy(front, 4, 3)
        if (cap) {
          copy(front + 4, 7, 3)
        } else {
          copy(8, 7, 4)
          copy(back, 11, 3)
        }
        const end = start + (cap ? 12 : 16) * unit * 4
        output.fill(0, end - 2 * unit * 4, end)
      } else {
        copy(4, front, 3)
        copy(right ? 4 : 6, right ? 4 : 7, 1)
        if (cap) {
          copy(7, front + 4, 3)
          copy(right ? 7 : 9, right ? 8 : 11, 1)
        } else {
          copy(7, 8, 4)
          copy(11, back, 3)
          copy(right ? 13 : 11, right ? 15 : 12, 1)
        }
      }
    }
  }
  return { width, height, data: output }
}
