import { describe, expect, it } from 'vitest'

import { adaptArms } from '../src/core/arms'

const columns = {
  slim: {
    right: {
      top: [5, 6, 7, 9, 10, 11, -1, -1],
      side: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, -1, -1],
    },
    left: {
      top: [4, 5, 6, 8, 9, 10, -1, -1],
      side: [4, 5, 6, 8, 9, 10, 11, 13, 14, 15, -1, -1],
    },
  },
  default: {
    right: {
      top: [4, 4, 5, 6, 7, 7, 8, 9],
      side: [4, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13],
    },
    left: {
      top: [4, 5, 6, 6, 7, 8, 9, 9],
      side: [4, 5, 6, 6, 7, 8, 9, 10, 11, 11, 12, 13],
    },
  },
}

describe.each(['default', 'slim'] as const)('arm UVs for %s', (model) => {
  it.each([1, 2])(
    'moves the six faces of each arm without shifting body, head or legs at %ix',
    (unit) => {
      const width = unit * 64
      const source = Uint8ClampedArray.from(
        { length: width * width * 4 },
        (_, i) => (Math.floor(i / 4) % width) + 1,
      )
      const image = { width, height: width, data: source.slice() }
      const result = adaptArms(image, model)
      expect(image.data).toEqual(source)
      const expected = source.slice()
      for (const [x, y, right] of [
        [40, 16, true],
        [40, 32, true],
        [32, 48, false],
        [48, 48, false],
      ] as const) {
        const { top, side } = columns[model][right ? 'right' : 'left']
        for (let row = 0; row < 16 * unit; row++) {
          const cols = row < 4 * unit ? top : side
          for (const [index, col] of cols.entries()) {
            const dest = ((y * unit + row) * width + (x + 4 + index) * unit) * 4
            if (col < 0) expected.fill(0, dest, dest + unit * 4)
            else
              for (let px = 0; px < unit; px++)
                expected.fill((x + col) * unit + px + 1, dest + px * 4, dest + px * 4 + 4)
          }
        }
      }
      expect(result.data).toEqual(expected)
    },
  )
})
