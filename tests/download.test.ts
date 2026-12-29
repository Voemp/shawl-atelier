import { afterEach, expect, it, vi } from 'vitest'

import { decodePngRaster } from '../src/lib/png'
import { createDownloadFeedback, createPngExport } from '../src/model/download'

afterEach(() => vi.useRealTimers())

it.each([4, 64 * 4])('相距 %i 字节的像素渐变可无损压到官网 16 KiB 以内', async (step) => {
  // RGBA 各通道有规律地变化，直接压缩整行原始像素会超过官网上限。
  const data = new Uint8ClampedArray(64 * 64 * 4)
  let seed = 18
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = ((data[i - step] ?? 0) + (seed >>> 25) - 64) & 255
  }
  const image = { width: 64, height: 64, data }
  const original = data.slice()
  const blob = await createPngExport(image)()
  expect(blob.size).toBeLessThanOrEqual(16_384)
  expect(data).toEqual(original)
  expect(await decodePngRaster(new Uint8Array(await blob.arrayBuffer()))).toEqual(image)
})

it('每份成品首次下载才编码，并发和重复下载共用结果', async () => {
  const image = { width: 1, height: 1, data: new Uint8ClampedArray([10, 20, 30, 255]) }
  const encode = vi.fn(async () => new Blob(['png']))
  const png = createPngExport(image, encode)
  expect(encode).not.toHaveBeenCalled()
  const first = png()
  expect(png()).toBe(first)
  const blob = await first
  expect(await png()).toBe(blob)
  expect(encode).toHaveBeenCalledExactlyOnceWith(image)
  const next = createPngExport({ ...image, data: image.data.slice() }, encode)
  expect(await next()).not.toBe(blob)
  expect(encode).toHaveBeenCalledTimes(2)
})

it('不缓存编码失败，下一次下载会重试', async () => {
  const encode = vi
    .fn<() => Promise<Blob>>()
    .mockRejectedValueOnce(new Error('失败'))
    .mockResolvedValueOnce(new Blob())
  const png = createPngExport({ width: 1, height: 1, data: new Uint8ClampedArray(4) }, encode)
  await expect(png()).rejects.toThrow('失败')
  await expect(png()).resolves.toBeInstanceOf(Blob)
  expect(encode).toHaveBeenCalledTimes(2)
})

it('改名、更换素材、发起新下载或离开后忽略旧的导出提示', () => {
  vi.useFakeTimers()
  const report = vi.fn()
  const download = createDownloadFeedback(report)
  const first = download.begin()
  download.update({ kind: 'idle' })
  first({ kind: 'saved' })
  expect(report).toHaveBeenCalledExactlyOnceWith({ kind: 'idle' })
  const late = download.begin()
  const latest = download.begin()
  late({ kind: 'error', message: '早前的错误' })
  expect(report).toHaveBeenCalledTimes(1)
  latest({ kind: 'saved' })
  expect(report).toHaveBeenLastCalledWith({ kind: 'saved' })
  const pending = download.begin()
  download.dispose()
  pending({ kind: 'saved' })
  vi.runAllTimers()
  expect(report).toHaveBeenCalledTimes(2)
})

it('does not let an old success timer clear a newer error or shorten the next success', () => {
  vi.useFakeTimers()
  const report = vi.fn()
  const download = createDownloadFeedback(report)
  download.update({ kind: 'saved' })
  const failure = { kind: 'error', message: '导出失败' } as const
  download.update(failure)
  vi.advanceTimersByTime(3000)
  expect(report).toHaveBeenLastCalledWith(failure)
  download.update({ kind: 'saved' })
  vi.advanceTimersByTime(2000)
  download.update({ kind: 'saved' })
  vi.advanceTimersByTime(2000)
  expect(report).toHaveBeenLastCalledWith({ kind: 'saved' })
  vi.advanceTimersByTime(400)
  expect(report).toHaveBeenLastCalledWith({ kind: 'idle' })
})

it('cancels pending feedback on reset and disposal', () => {
  vi.useFakeTimers()
  const report = vi.fn()
  const download = createDownloadFeedback(report)
  download.update({ kind: 'saved' })
  download.update({ kind: 'idle' })
  vi.advanceTimersByTime(3000)
  expect(report).toHaveBeenCalledTimes(2)
  download.update({ kind: 'saved' })
  download.dispose()
  vi.advanceTimersByTime(3000)
  expect(report).toHaveBeenCalledTimes(3)
})
