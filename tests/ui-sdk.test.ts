/// <reference lib="dom" />

import type { createAgent } from '@ui-sdk/solid/agent'

import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { expect, it, onTestFinished } from 'vitest'

import { encodePngRaster } from '../src/lib/png'
import { chrome, createTestPage, launchBrowser } from './browser'

declare global {
  interface Window {
    atelierTestAgent: ReturnType<typeof createAgent>
  }
}

it.runIf(chrome)(
  '开发模式下 UI SDK 能识别并操作工作区，Solid 不报告响应式异常',
  {
    timeout: 20000,
  },
  async () => {
    const server = await createServer({
      cacheDir: 'node_modules/.vite-ui-test',
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    })
    onTestFinished(() => server.close())
    await server.listen()
    const url = server.resolvedUrls?.local[0]
    if (!url) throw new Error('测试服务未启动')
    const browser = await launchBrowser()
    onTestFinished(() => browser.close())
    const page = await createTestPage(browser, new URL(url).origin)
    const diagnostics: string[] = []
    page.on('pageerror', (error) => diagnostics.push(error.message))
    page.on('console', (message) => {
      if (
        ['error', 'warning'].includes(message.type()) &&
        /\[[A-Z][A-Z_]+\]/.test(message.text())
      ) {
        diagnostics.push(message.text())
      }
    })
    await page.goto(new URL('/tests/agent.html', url).href)
    await page.getByRole('button', { name: '重置视角和缩放' }).waitFor()
    const snapshot = await page.evaluate(() => window.atelierTestAgent.snapshot())
    const controls = snapshot.filter(
      (entry) => !entry.offPage && !['closed', 'more'].includes(entry.component),
    )
    for (const control of controls) expect(control.label, control.component).toBeTruthy()
    const labels = controls.map((entry) => entry.label)
    expect(labels).toEqual(
      expect.arrayContaining([
        '更换皮肤 PNG',
        '上传自定义披肩图层 PNG',
        '人物模型',
        '筛选披风',
        '披风系列，按发行时间排列',
        '披肩款式',
        '试穿版本',
        '背部装备',
        '动作',
        '视角',
        '选择要检视的图层',
        '文件名',
        '下载皮肤 PNG',
      ]),
    )

    const choices = [
      ['筛选披风', '全部 34'],
      ['人物模型', '纤细'],
      ['披肩款式', '花瓣款'],
      ['选择要检视的图层', '改动'],
    ]
    const steps = choices.map(([ref, label]) => {
      const group = controls.find((entry) => entry.label === ref)
      const item = group?.items?.find((option) => option.label === label)
      if (!item) throw new Error(`${ref} 缺少选项 ${label}`)
      return { ref, action: 'setValue', args: [item.label] }
    })
    const result = await page.evaluate(
      (actions) => window.atelierTestAgent.act({ steps: actions }),
      steps,
    )
    expect(result.ok, result.error?.message).toBe(true)
    await page.getByText('花瓣款 · 纤细版').waitFor()
    await page.locator('canvas[aria-label^=改动]').waitFor()
    const png = readFileSync('src/assets/shawls/SakuraCape.png')
    const upload = await page.evaluate(
      (bytes) => {
        const file = new File([Uint8Array.from(bytes)], '本地贴图.png', { type: 'image/png' })
        return window.atelierTestAgent.act({
          steps: [{ ref: '上传自定义披肩图层 PNG', action: 'addFiles', args: [[file]] }],
        })
      },
      [...png],
    )
    expect(upload.ok, upload.error?.message).toBe(true)
    await page.getByText('自定义 PNG', { exact: true }).waitFor()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_自定义_本地贴图')
    const switched = await page.evaluate(async () => {
      const agent = window.atelierTestAgent
      const ref = '披风系列，按发行时间排列'
      const found = await agent.query({ within: ref })
      if ('error' in found) throw new Error(found.error)
      const item = found[0].items?.find((choice) => choice.label.startsWith('薄煎饼'))
      if (!item) throw new Error('缺少薄煎饼披风')
      return agent.act({ steps: [{ ref, action: 'setValue', args: [item.label] }] })
    })
    expect(switched.ok, switched.error?.message).toBe(true)
    await page.locator('canvas[aria-label*="穿戴薄煎饼披风"]').waitFor()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_自定义_本地贴图')
    const data = new Uint8ClampedArray(128 * 128 * 4).fill(255)
    await page.locator('[data-name=asset-skin] input[type=file]').setInputFiles({
      name: '高清.png',
      mimeType: 'image/png',
      buffer: Buffer.from(await encodePngRaster({ width: 128, height: 128, data })),
    })
    await page.getByRole('radio', { name: '官网版 64×64' }).waitFor()
    const converted = await page.evaluate(() => {
      const agent = window.atelierTestAgent
      const ref = '导出版本'
      const mode = agent.snapshot().find((entry) => entry.label === ref)
      const item = mode?.items?.find((choice) => choice.label === '官网版 64×64')
      if (!item) throw new Error('导出版本缺少官网版')
      return agent.act({ steps: [{ ref, action: 'setValue', args: [item.label] }] })
    })
    expect(converted.ok, converted.error?.message).toBe(true)
    await page.locator('[data-name=export-stats]').getByText('64 × 64').waitFor()
    expect(await page.getByLabel('文件名').inputValue()).toBe('Skin_Java_自定义_本地贴图')
    expect(diagnostics).toEqual([])
  },
)
