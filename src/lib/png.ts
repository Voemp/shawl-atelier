import type { RasterImage } from '../core/raster'

const PNG_SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)
const ADAM7_PASSES = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  }
  return value
})

type ColorType = 0 | 2 | 3 | 4 | 6
type SupportedDepth = 1 | 2 | 4 | 8 | 16

interface ParsedPng {
  readonly width: number
  readonly height: number
  readonly depth: SupportedDepth
  readonly colorType: ColorType
  readonly channels: 1 | 2 | 3 | 4
  readonly interlace: 0 | 1
  readonly palette: Uint8Array | undefined
  readonly transparency: Uint8Array | undefined
  readonly idat: readonly Uint8Array[]
}

interface ScanlineLayout {
  readonly x: number
  readonly y: number
  readonly dx: number
  readonly dy: number
  readonly columns: number
  readonly rows: number
  readonly rowLength: number
}

export class PngReadError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'PngReadError'
  }
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

function failIf(condition: boolean, message: string): void {
  if (condition) throw new PngReadError(message)
}

function hasPngSignature(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((value, index) => bytes[index] === value)
}

function isSupportedDepth(value: number): value is SupportedDepth {
  return value === 1 || value === 2 || value === 4 || value === 8 || value === 16
}

function isColorType(value: number): value is ColorType {
  return value === 0 || value === 2 || value === 3 || value === 4 || value === 6
}

function isInterlace(value: number): value is 0 | 1 {
  return value === 0 || value === 1
}

function crc32(bytes: Uint8Array): number {
  let value = 0xffffffff
  for (const byte of bytes) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8)
  return ~value >>> 0
}

function validChunkType(type: string): boolean {
  return /^[a-zA-Z]{2}[A-Z][a-zA-Z]$/.test(type)
}

function chunkType(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3])
}

function parsePng(bytes: Uint8Array): ParsedPng {
  failIf(!hasPngSignature(bytes), '这不是有效的 PNG 文件，请重新选择。')
  failIf(bytes.byteLength < 33, 'PNG 文件不完整。')

  const input = viewOf(bytes)
  failIf(input.getUint32(8) !== 13 || chunkType(bytes, 12) !== 'IHDR', 'PNG 文件头无效。')

  const width = input.getUint32(16)
  const height = input.getUint32(20)
  const depthValue = bytes[24]
  const colorTypeValue = bytes[25]
  const channelsByColorType: Partial<Record<ColorType, 1 | 2 | 3 | 4>> = {
    0: 1,
    2: 3,
    3: 1,
    4: 2,
    6: 4,
  }
  const allowedDepths: Partial<Record<ColorType, readonly number[]>> = {
    0: [1, 2, 4, 8, 16],
    2: [8, 16],
    3: [1, 2, 4, 8],
    4: [8, 16],
    6: [8, 16],
  }
  if (!isSupportedDepth(depthValue) || !isColorType(colorTypeValue)) {
    throw new PngReadError('PNG 使用了不支持的像素格式。')
  }
  const depth = depthValue
  const colorType = colorTypeValue
  const channels = channelsByColorType[colorType]

  failIf(width === 0 || height === 0 || width > 1024 || height > 1024, 'PNG 图片尺寸无效。')
  if (!channels || !allowedDepths[colorType]?.includes(depth)) {
    throw new PngReadError('PNG 使用了不支持的像素格式。')
  }
  if (bytes[26] !== 0 || bytes[27] !== 0 || !isInterlace(bytes[28])) {
    throw new PngReadError('PNG 使用了不支持的压缩方式。')
  }
  const interlace = bytes[28]

  let palette: Uint8Array | undefined
  let transparency: Uint8Array | undefined
  const idat: Uint8Array[] = []
  let sawIdat = false
  let idatEnded = false
  let sawIend = false
  let offset = 8

  while (offset + 12 <= bytes.byteLength) {
    const length = input.getUint32(offset)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const chunkEnd = dataEnd + 4
    failIf(length > 0x7fffffff || chunkEnd > bytes.byteLength, 'PNG 文件不完整。')

    const type = chunkType(bytes, offset + 4)
    failIf(!validChunkType(type), 'PNG chunk 类型无效。')
    failIf(
      input.getUint32(dataEnd) !== crc32(bytes.subarray(offset + 4, dataEnd)),
      'PNG 校验失败。',
    )
    const data = bytes.subarray(dataStart, dataEnd)
    if (sawIdat && type !== 'IDAT') idatEnded = true

    if (type === 'IHDR') {
      failIf(offset !== 8, 'PNG 文件头顺序无效。')
    } else if (type === 'PLTE') {
      failIf(
        palette !== undefined ||
          transparency !== undefined ||
          sawIdat ||
          colorType === 0 ||
          colorType === 4,
        'PNG 调色板位置无效。',
      )
      failIf(data.length === 0 || data.length % 3 !== 0 || data.length > 768, 'PNG 调色板无效。')
      failIf(colorType === 3 && data.length > 3 * (1 << depth), 'PNG 调色板索引范围无效。')
      palette = data
    } else if (type === 'tRNS') {
      failIf(transparency !== undefined || sawIdat, 'PNG 透明色位置无效。')
      const validLength =
        colorType === 3
          ? palette !== undefined && data.length > 0 && data.length <= palette.length / 3
          : colorType === 0
            ? data.length === 2
            : colorType === 2
              ? data.length === 6
              : false
      failIf(!validLength, 'PNG 透明色数据无效。')
      transparency = data
    } else if (type === 'IDAT') {
      failIf(idatEnded || (colorType === 3 && palette === undefined), 'PNG 像素数据顺序无效。')
      idat.push(data)
      sawIdat = true
    } else if (type === 'IEND') {
      failIf(!sawIdat || data.length !== 0 || chunkEnd !== bytes.byteLength, 'PNG 结束标记无效。')
      sawIend = true
      break
    } else {
      failIf((bytes[offset + 4] & 0x20) === 0, 'PNG 包含未知的关键 chunk。')
    }

    offset = chunkEnd
  }

  failIf(!sawIend, 'PNG 缺少结束标记。')
  failIf(colorType === 3 && palette === undefined, '索引色 PNG 缺少调色板。')
  return {
    width,
    height,
    depth,
    colorType,
    channels,
    interlace,
    palette,
    transparency,
    idat,
  }
}

function getLayouts(png: ParsedPng): readonly ScanlineLayout[] {
  const passes = png.interlace === 1 ? ADAM7_PASSES : ([[0, 0, 1, 1]] as const)
  return passes
    .filter(([x, y]) => x < png.width && y < png.height)
    .map(([x, y, dx, dy]) => {
      const columns = Math.ceil((png.width - x) / dx)
      const rows = Math.ceil((png.height - y) / dy)
      const rowLength = Math.ceil((columns * png.channels * png.depth) / 8)
      return { x, y, dx, dy, columns, rows, rowLength }
    })
}

async function inflate(parts: readonly Uint8Array[], expectedLength: number): Promise<Uint8Array> {
  const stream = new Blob(parts.map(blobPart))
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
  const output = new Uint8Array(expectedLength)
  let offset = 0
  for await (const value of stream) {
    failIf(value.length > expectedLength - offset, 'PNG 解压后的像素数据过多。')
    output.set(value, offset)
    offset += value.length
  }
  failIf(offset !== expectedLength, 'PNG 解压后的像素数据不完整。')
  return output
}

function paeth(left: number, up: number, upperLeft: number): number {
  const a = Math.abs(up - upperLeft)
  const b = Math.abs(left - upperLeft)
  const c = Math.abs(left + up - 2 * upperLeft)
  return a <= b && a <= c ? left : b <= c ? up : upperLeft
}

function restoreFilter(
  row: Uint8Array,
  previous: Uint8Array,
  bytesPerPixel: number,
  filter: number,
) {
  failIf(filter > 4, 'PNG 使用了无效的行过滤器。')
  if (filter === 0) return
  for (let index = 0; index < row.length; index += 1) {
    const left = index >= bytesPerPixel ? row[index - bytesPerPixel] : 0
    const up = previous[index]
    const upperLeft = index >= bytesPerPixel ? previous[index - bytesPerPixel] : 0
    row[index] +=
      filter === 1
        ? left
        : filter === 2
          ? up
          : filter === 3
            ? (left + up) >>> 1
            : paeth(left, up, upperLeft)
  }
}

function sampleAt(row: Uint8Array, index: number, depth: SupportedDepth, maximum: number): number {
  if (depth === 8) return row[index]
  if (depth === 16) return (row[index * 2] << 8) | row[index * 2 + 1]
  return (row[(index * depth) >>> 3] >>> (8 - depth - ((index * depth) & 7))) & maximum
}

function scaleSample(sample: number, depth: SupportedDepth, maximum: number): number {
  return depth === 8 ? sample : Math.round((sample * 255) / maximum)
}

function decodePixels(
  png: ParsedPng,
  raw: Uint8Array,
  layouts: readonly ScanlineLayout[],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(png.width * png.height * 4)
  const bytesPerPixel = Math.ceil((png.channels * png.depth) / 8)
  const maximum = (1 << png.depth) - 1
  const transparency = png.transparency
  const transparencyKey =
    transparency && png.colorType !== 3
      ? Array.from({ length: png.channels }, (_, index) =>
          viewOf(transparency).getUint16(index * 2),
        )
      : []
  let offset = 0

  for (const layout of layouts) {
    let previous: Uint8Array = new Uint8Array(layout.rowLength)
    for (let rowIndex = 0; rowIndex < layout.rows; rowIndex += 1) {
      const filter = raw[offset]
      offset += 1
      const row = raw.subarray(offset, offset + layout.rowLength)
      offset += layout.rowLength
      restoreFilter(row, previous, bytesPerPixel, filter)
      previous = row

      const start = ((layout.y + rowIndex * layout.dy) * png.width + layout.x) * 4
      if (png.colorType === 6 && png.depth === 8 && layout.dx === 1) {
        data.set(row, start)
        continue
      }

      for (let column = 0; column < layout.columns; column += 1) {
        const target = start + column * layout.dx * 4
        const source = column * png.channels
        const first = sampleAt(row, source, png.depth, maximum)

        if (png.colorType === 3) {
          const paletteIndex = first
          const palette = png.palette
          if (!palette || paletteIndex * 3 + 2 >= palette.length) {
            throw new PngReadError('PNG 调色板索引越界。')
          }
          data[target] = palette[paletteIndex * 3]
          data[target + 1] = palette[paletteIndex * 3 + 1]
          data[target + 2] = palette[paletteIndex * 3 + 2]
          data[target + 3] = png.transparency?.[paletteIndex] ?? 255
        } else if (png.colorType === 0 || png.colorType === 4) {
          const gray = scaleSample(first, png.depth, maximum)
          data[target] = gray
          data[target + 1] = gray
          data[target + 2] = gray
          data[target + 3] =
            png.colorType === 4
              ? scaleSample(sampleAt(row, source + 1, png.depth, maximum), png.depth, maximum)
              : first === transparencyKey[0]
                ? 0
                : 255
        } else {
          const green = sampleAt(row, source + 1, png.depth, maximum)
          const blue = sampleAt(row, source + 2, png.depth, maximum)
          data[target] = scaleSample(first, png.depth, maximum)
          data[target + 1] = scaleSample(green, png.depth, maximum)
          data[target + 2] = scaleSample(blue, png.depth, maximum)
          data[target + 3] =
            png.colorType === 6
              ? scaleSample(sampleAt(row, source + 3, png.depth, maximum), png.depth, maximum)
              : first === transparencyKey[0] &&
                  green === transparencyKey[1] &&
                  blue === transparencyKey[2]
                ? 0
                : 255
        }
      }
    }
  }
  return data
}

export async function decodePngRaster(bytes: Uint8Array): Promise<RasterImage> {
  try {
    const png = parsePng(bytes)
    const layouts = getLayouts(png)
    const expectedLength = layouts.reduce(
      (total, layout) => total + (layout.rowLength + 1) * layout.rows,
      0,
    )
    const raw = await inflate(png.idat, expectedLength)
    return { width: png.width, height: png.height, data: decodePixels(png, raw, layouts) }
  } catch (error) {
    if (error instanceof PngReadError) throw error
    throw new PngReadError('PNG 文件无法读取，可能已损坏。', { cause: error })
  }
}

function createChunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const output = new Uint8Array(data.length + 12)
  const outputView = viewOf(output)
  outputView.setUint32(0, data.length)
  output.set(new TextEncoder().encode(type), 4)
  output.set(data, 8)
  outputView.setUint32(data.length + 8, crc32(output.subarray(4, data.length + 8)))
  return output
}

function blobPart(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  // Blob 会复制传入的视图，但不能直接接收共享缓冲区。
  return bytes.buffer instanceof ArrayBuffer
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes)
}

async function compressRows(image: RasterImage, filter: 0 | 1 | 2): Promise<Uint8Array> {
  const stride = image.width * 4
  const rows = new Uint8Array((stride + 1) * image.height)
  for (let row = 0; row < image.height; row += 1) {
    const source = row * stride
    const offset = row * (stride + 1)
    rows[offset] = filter
    rows.set(image.data.subarray(source, source + stride), offset + 1)
    if (!filter) continue

    // Sub 取原图左邻像素，Up 取原图上邻像素。第一列或第一行没有对应的邻居。
    const distance = filter === 1 ? 4 : stride
    const start = filter === 1 || row === 0 ? distance : 0
    for (let x = start; x < stride; x += 1) {
      rows[offset + 1 + x] -= image.data[source + x - distance]
    }
  }
  return new Uint8Array(
    await new Response(
      new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate')),
    ).arrayBuffer(),
  )
}

export async function encodePngBlob(image: RasterImage, targetBytes = Infinity): Promise<Blob> {
  failIf(
    !Number.isInteger(image.width) ||
      !Number.isInteger(image.height) ||
      image.width < 1 ||
      image.height < 1 ||
      image.width * image.height > 1_048_576 ||
      image.data.length !== image.width * image.height * 4,
    '像素数据尺寸无效。',
  )

  const header = new Uint8Array(13)
  const headerView = viewOf(header)
  headerView.setUint32(0, image.width)
  headerView.setUint32(4, image.height)
  header.set([8, 6], 8)

  const ihdr = createChunk('IHDR', header)
  const iend = createChunk('IEND', new Uint8Array())
  const pack = (compressed: Uint8Array) =>
    new Blob([PNG_SIGNATURE, ihdr, createChunk('IDAT', compressed), iend], { type: 'image/png' })
  const plain = pack(await compressRows(image, 0))
  if (plain.size <= targetBytes) return plain

  const [sub, up] = await Promise.all([compressRows(image, 1), compressRows(image, 2)])
  const filtered = pack(sub.length < up.length ? sub : up)
  return filtered.size < plain.size ? filtered : plain
}

export async function encodePngRaster(image: RasterImage): Promise<Uint8Array<ArrayBuffer>> {
  const blob = await encodePngBlob(image)
  return new Uint8Array(await blob.arrayBuffer())
}
