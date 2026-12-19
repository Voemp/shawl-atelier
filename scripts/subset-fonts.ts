import type { Plugin } from 'vite'

import fs from 'node:fs'
import path from 'node:path'
import subsetFont from 'subset-font'

import { headline, shopName, watermark, wordmark } from '../src/brand.ts'

// 标题和英文装饰只用固定文案，正文和文件名按源码与可打印 ASCII 裁剪。
const fixedText: Record<string, string> = {
  'zcool-xiaowei': shopName + headline.join(''),
  fraunces: wordmark + watermark,
}

function* codePoints(text: string) {
  for (const char of text) {
    const point = char.codePointAt(0)
    if (point !== undefined) yield point
  }
}

function collectCodePoints(root: string): number[] {
  const src = path.join(root, 'src')
  const sources = fs
    .readdirSync(src, { encoding: 'utf8', recursive: true })
    .filter((file) => /\.(tsx?|css|html)$/.test(file))
  const points = new Set<number>()
  // 用户文件名、坐标和统计数字是动态的，保留全部可打印 ASCII。
  for (let point = 0x20; point <= 0x7e; point++) points.add(point)
  for (const file of ['index.html', ...sources.map((name) => path.join('src', name))]) {
    const text = fs.readFileSync(path.join(root, file), 'utf8')
    for (const point of codePoints(text)) {
      if (point > 0x7e) points.add(point)
    }
  }
  return [...points].toSorted((a, b) => a - b)
}

function inRange(points: number[], range: string): number[] {
  const ranges = range.split(',').map((token) => {
    const match = /^U\+([\da-f]+)(?:-([\da-f]+))?$/i.exec(token.trim())
    if (!match) throw new Error(`无法解析 Fontsource 字符范围 ${token}`)
    const start = Number.parseInt(match[1], 16)
    return [start, match[2] ? Number.parseInt(match[2], 16) : start]
  })
  return points.filter((point) => ranges.some(([start, end]) => start <= point && point <= end))
}

export function subsetFonts(): Plugin {
  let root: string
  let directory: string
  let points: number[]

  return {
    name: 'subset-fontsource',
    apply: 'build',
    enforce: 'pre',
    // 从同一份字库裁出标题，避免为几个汉字重复打包多份字体表。
    config: () => ({
      resolve: {
        alias: {
          '@fontsource/zcool-xiaowei/400.css':
            '@fontsource/zcool-xiaowei/chinese-simplified-400.css',
        },
      },
    }),
    configResolved(config) {
      root = config.root
      fs.mkdirSync(config.cacheDir, { recursive: true })
      directory = fs.mkdtempSync(path.join(config.cacheDir, 'fonts-'))
    },
    buildStart() {
      points = collectCodePoints(root)
    },
    async transform(css, id) {
      const family = /\/@fontsource(?:-variable)?\/([^/]+)\/[^/]+\.css$/.exec(id)?.[1]
      if (!family) return null

      const fontDir = path.dirname(id)
      this.emitFile({
        type: 'asset',
        fileName: `licenses/${family}.txt`,
        source: fs.readFileSync(path.join(fontDir, 'LICENSE')),
      })

      // 同一字形可能出现在多个分片中，按 CSS 的优先级从最后一条声明开始选取。
      const faces: string[] = []
      const text = fixedText[family]
      const remaining = new Set(text ? codePoints(text) : points)
      for (const [face] of [...css.matchAll(/@font-face\s*\{[^}]+\}/g)].toReversed()) {
        const range = /unicode-range:\s*([^;]+);/i.exec(face)
        const src = /url\(['"]?(\.\/files\/[\w-]+\.woff2)['"]?\)\s*(format\([^)]+\))/.exec(face)
        if (!src) throw new Error(`无法解析 Fontsource 字体声明 ${id}`)
        const used = range ? inRange([...remaining], range[1]) : [...remaining]
        if (!used.length) continue
        for (const point of used) remaining.delete(point)

        // 让 Vite 读取裁剪后的二进制，再内联或生成带内容哈希的 URL。
        const input = fs.readFileSync(path.resolve(fontDir, src[1]))
        const subset = await subsetFont(input, String.fromCodePoint(...used), {
          targetFormat: 'woff2',
        })
        const output = path.join(directory, path.basename(src[1]))
        fs.writeFileSync(output, subset)
        const url = path.relative(fontDir, output).replaceAll('\\', '/')
        const unicode = used.map((point) => `U+${point.toString(16)}`).join(',')
        const rule = range ? face.replace(range[0], '') : face
        faces.unshift(
          rule.replace(/src:[^;]+;/, `src: url("${url}") ${src[2]}; unicode-range: ${unicode};`),
        )
      }
      if (!faces.length) throw new Error(`没有匹配的 Fontsource 字体分片 ${id}`)
      return faces.join('\n')
    },
    closeBundle() {
      fs.rmSync(directory, { recursive: true, force: true })
    },
  }
}
