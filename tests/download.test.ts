import { afterEach, expect, it, vi } from 'vitest'

import { createDownloadFeedback } from '../src/model/download'

afterEach(() => vi.useRealTimers())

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
