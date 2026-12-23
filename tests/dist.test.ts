import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseSync } from 'vite'
import { expect, it } from 'vitest'

import { headline, shopName, watermark, wordmark } from '../src/brand'
import { DEFAULT_SHAWL } from '../src/core/presets'

const dist = path.resolve(import.meta.dirname, '../dist')
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    path.relative(dist, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'),
  )

function* imports(name: string, code: string) {
  const { module, errors } = parseSync(name, code)
  expect(errors, name).toEqual([])
  for (const entry of module.staticImports) yield entry.moduleRequest.value
  for (const statement of module.staticExports) {
    for (const entry of statement.entries) {
      if (entry.moduleRequest) yield entry.moduleRequest.value
    }
  }
  for (const { moduleRequest } of module.dynamicImports) {
    // Vite 的分块路径可能使用单引号、双引号或模板字符串。
    const specifier = code.slice(moduleRequest.start, moduleRequest.end)
    const literal = /^(["'`])([^"'`]+)\1$/.exec(specifier)
    if (literal) yield literal[2]
  }
  for (const [, url] of code.matchAll(/new URL\(["'`]([^"'`]+)["'`],\s*import\.meta\.url\)/g))
    yield url
}

it('resolves local references from index.html and only caches reachable hashed assets', () => {
  const reachable = new Set(['index.html'])
  function reference(from: string, url: string) {
    if (url.startsWith('data:') || url.startsWith('#')) return
    const target = new URL(url, `https://site.invalid/${from}`)
    const name = decodeURIComponent(target.pathname.slice(1))
    expect(target.origin, `${from} 引用了外部资源 ${url}`).toBe('https://site.invalid')
    expect(files, `${from} 引用的 ${url} 不存在`).toContain(name)
    reachable.add(name)
  }

  for (const name of reachable) {
    const file = readFileSync(path.join(dist, name))
    expect(file.length, name).toBeGreaterThan(0)
    if (name.endsWith('.html')) {
      for (const [, url] of file.toString().matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
        reference(name, url)
      }
    } else if (name.endsWith('.js')) {
      for (const url of imports(name, file.toString())) reference(name, url)
    } else if (name.endsWith('.css')) {
      for (const [, url] of file.toString().matchAll(/url\(["']?([^"')]+)["']?\)/g))
        reference(name, url)
    } else if (name.endsWith('.woff2')) {
      expect(file.toString('ascii', 0, 4), name).toBe('wOF2')
    }
  }

  for (const name of files) {
    if (!name.startsWith('assets/')) continue
    expect(name, '长期缓存的资源缺少哈希').toMatch(/-[\w-]{8}\.[\w.]+$/)
    expect(reachable.has(name), `未引用的资源 ${name}`).toBe(true)
  }
})

const atlasFiles = files.filter((file) => /^assets\/official-capes-[\w-]{8}\.png$/.test(file))

it('生产构建只发布一张本地披风精灵图，不包含外部纹理地址', () => {
  expect(atlasFiles).toHaveLength(1)
  expect(readFileSync(path.join(dist, atlasFiles[0]))).toEqual(
    readFileSync(path.join(import.meta.dirname, '../src/assets/capes/official-capes.png')),
  )
  for (const name of files.filter((file) => file.endsWith('.js'))) {
    expect(readFileSync(path.join(dist, name), 'utf8')).not.toMatch(
      /textures\.minecraft\.net|minecraft\.wiki|namemc\.com/,
    )
  }
})

it('首屏只内置默认披肩，其他原图按内容哈希单独缓存', () => {
  const folder = path.resolve(import.meta.dirname, '../src/assets/shawls')
  const remaining = new Set(
    readdirSync(folder).filter(
      (name) => name.endsWith('.png') && name !== `${DEFAULT_SHAWL.id}.png`,
    ),
  )
  for (const file of files) {
    if (!file.startsWith('assets/') || !file.endsWith('.png')) continue
    if (atlasFiles.includes(file)) continue
    const original = path.basename(file).replace(/-[\w-]{8}\.png$/, '.png')
    expect(remaining.delete(original), file).toBe(true)
    expect(readFileSync(path.join(dist, file))).toEqual(readFileSync(path.join(folder, original)))
  }
  expect([...remaining]).toEqual([])
})

it('keeps WOFF2 coverage for the interface and printable ASCII file names', () => {
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x20 + i)).join('')
  const required = new Map([
    ['Noto Sans SC Variable', new Set(ascii + '皮肤披肩合成')],
    ['JetBrains Mono Variable', new Set(ascii)],
    ['ZCOOL XiaoWei', new Set(shopName + headline.join(''))],
    ['Fraunces Variable', new Set(wordmark + watermark)],
  ])
  for (const name of files.filter((file) => file.endsWith('.css'))) {
    const css = readFileSync(path.join(dist, name), 'utf8')
    expect(css).not.toMatch(/\.woff\b|font\/woff\b/)
    for (const [face] of css.matchAll(/@font-face\s*\{[^}]+\}/g)) {
      const family = /font-family:\s*['"]?([^;'"]+)/.exec(face)?.[1]
      const range = /unicode-range:\s*([^;}]+)/.exec(face)?.[1]
      if (!family || !range) throw new Error('缺少字体名称或字符范围')
      expect(face).toMatch(/url\(['"]?(?:data:font\/woff2;base64,d09GM|[^)]+\.woff2['"]?\))/)
      const missing = required.get(family)
      if (!missing) continue
      for (const [, first, last] of range.matchAll(/U\+([\da-f]+)(?:-([\da-f]+))?/gi)) {
        const start = Number.parseInt(first, 16)
        const end = last ? Number.parseInt(last, 16) : start
        for (const char of missing) {
          const point = char.codePointAt(0)
          if (point !== undefined && point >= start && point <= end) missing.delete(char)
        }
      }
    }
  }
  for (const [family, missing] of required) {
    expect([...missing], `${family} 缺少字形`).toEqual([])
  }
})
