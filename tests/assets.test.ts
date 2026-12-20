import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

import type { AssetLoader, AssetParseResult, BuiltinSource } from '../src/lib/assets'

import { createBuiltinLoader } from '../src/lib/assets'
import { decodePngRaster } from '../src/lib/png'

const wide = await decodePngRaster(
  readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url)),
)

function success(): AssetParseResult {
  return { ok: true, image: wide }
}

function failure(): AssetParseResult {
  return {
    ok: false,
    error: { code: 'fetch-failed', message: '示例文件载入失败，请重试或上传自己的 PNG。' },
  }
}

function both(overrides: Partial<BuiltinSource> = {}): BuiltinSource {
  return { kind: 'cape', url: 'wide.png', slimUrl: 'slim.png', ...overrides }
}

describe('内置披肩缓存', () => {
  it.each([404, 503, 200])(
    '重试时绕过浏览器缓存的错误响应（HTTP %i），成功后继续复用',
    async (status) => {
      const bytes = readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url))
      const load = createBuiltinLoader()
      const preset = both({ slimUrl: null })
      const request = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation((_url, options) =>
          Promise.resolve(
            options?.cache === 'reload'
              ? new Response(bytes)
              : new Response('<html>暂不可用</html>', { status }),
          ),
        )
      try {
        expect(await load(preset)).toMatchObject({ ok: false })
        const retry = load(preset)
        expect(load(preset)).toBe(retry)
        const result = await retry
        expect(result.ok).toBe(true)
        expect(load(preset)).toBe(result)
        expect(request).toHaveBeenCalledTimes(2)
      } finally {
        request.mockRestore()
      }
    },
  )

  it('请求超时后释放记录，再次选择可以重试', async () => {
    const bytes = readFileSync(new URL('../src/assets/shawls/SakuraCape.png', import.meta.url))
    const preset = both({ url: 'data:image/png;base64,' + bytes.toString('base64'), slimUrl: null })
    const load = createBuiltinLoader()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(AbortSignal.abort())
    try {
      expect(await load(preset)).toMatchObject({ ok: false, error: { code: 'fetch-failed' } })
      expect(timeout).toHaveBeenCalledWith(8000)
      expect(await load(preset)).toMatchObject({ ok: true })
    } finally {
      timeout.mockRestore()
    }
  })

  it('并发和重复选择同一款时只读取两个版本一次', async () => {
    const read = vi.fn<AssetLoader>(() => Promise.resolve(success()))
    const load = createBuiltinLoader(read)
    const preset = both()
    const first = load(preset)
    const second = load(preset)
    expect(second).toBe(first)
    const [result, again] = await Promise.all([first, second])
    expect(result.ok).toBe(true)
    expect(again).toBe(result)
    expect(await load(preset)).toBe(result)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('粗壮和纤细版共用一个地址时只读取一次', async () => {
    const read = vi.fn<AssetLoader>(() => Promise.resolve(success()))
    const load = createBuiltinLoader(read)
    await load(both({ slimUrl: 'wide.png' }))
    expect(read).toHaveBeenCalledExactlyOnceWith('cape', 'wide.png', 'default')
  })

  it('失败不进入缓存，之后可以重试并复用成功结果', async () => {
    const read = vi
      .fn<AssetLoader>()
      .mockResolvedValueOnce(failure())
      .mockResolvedValueOnce(success())
    const load = createBuiltinLoader(read)
    const preset = both({ slimUrl: null })
    expect(await load(preset)).toMatchObject({ ok: false, error: { code: 'fetch-failed' } })
    const result = await load(preset)
    expect(result.ok).toBe(true)
    expect(await load(preset)).toBe(result)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('单个版本临时失败得到的适配结果不缓存，下一次仍会补齐原图', async () => {
    let slimReads = 0
    const read = vi.fn<AssetLoader>((_kind, url) => {
      if (url === 'slim.png' && ++slimReads === 1) return Promise.resolve(failure())
      return Promise.resolve(success())
    })
    const load = createBuiltinLoader(read)
    const preset = both()
    expect(await load(preset)).toMatchObject({ ok: true, adapted: 'slim' })
    const complete = await load(preset)
    expect(complete).toMatchObject({ ok: true, adapted: null })
    expect(await load(preset)).toBe(complete)
    expect(read.mock.calls.filter(([, url]) => url === 'slim.png')).toHaveLength(2)
    expect(read.mock.calls.filter(([, url]) => url === 'wide.png')).toHaveLength(1)
  })

  it('同步抛错和异步拒绝都会转成可重试的读取失败', async () => {
    const read = vi
      .fn<AssetLoader>()
      .mockImplementationOnce(() => {
        throw new Error('同步失败')
      })
      .mockRejectedValueOnce(new Error('网络失败'))
      .mockResolvedValueOnce(success())
    const load = createBuiltinLoader(read)
    const preset = both({ slimUrl: null })
    expect(await load(preset)).toMatchObject({ ok: false, error: { code: 'fetch-failed' } })
    expect(await load(preset)).toMatchObject({ ok: false, error: { code: 'fetch-failed' } })
    expect(await load(preset)).toMatchObject({ ok: true })
    expect(read).toHaveBeenCalledTimes(3)
  })
})
