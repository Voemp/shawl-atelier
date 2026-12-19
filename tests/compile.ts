// 运行 bun run test:compile，使用真正的本机单文件程序核对体积、启动行为和全部资源。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import pkg from '../package.json'
import { optimizeDistAssets } from '../scripts/optimize-assets'
import { HOSTNAME, PING_PATH, PING_TOKEN, serverHelp } from '../scripts/server-config'

const root = path.resolve(import.meta.dir, '..')
const platform = process.platform === 'win32' ? 'windows' : process.platform
const filename = `${pkg.name}-${platform}-${process.arch}${platform === 'windows' ? '.exe' : ''}`
const cwd = fs.mkdtempSync(path.join(root, '.bun-cache', 'check-'))
const exe = path.join(cwd, filename)

function run(...args: string[]) {
  return Bun.spawnSync([exe, '--no-open', ...args], { cwd, timeout: 3000 })
}

async function checkServer(expected: string): Promise<void> {
  const app = Bun.spawn([exe, '--no-open', '--port=0'], {
    cwd,
    stdout: 'pipe',
    stderr: 'inherit',
    timeout: 20_000,
  })
  try {
    const reader = app.stdout.getReader()
    const log = new TextDecoder().decode((await reader.read()).value)
    const url = log.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    assert.ok(url, `没有收到本机服务地址：${log}`)
    const get = (pathname: string, method = 'GET') =>
      fetch(new URL(pathname, url), { method, signal: AbortSignal.timeout(5000) })

    const second = run('-p', new URL(url).port)
    assert.equal(second.exitCode, 0, second.stderr.toString())
    assert.ok(second.stdout.toString().includes(`已经在运行：${url}`))
    const ping = await get(PING_PATH)
    assert.equal(ping.headers.get('cache-control'), 'no-store')
    assert.equal(await ping.text(), PING_TOKEN)
    const index = await Bun.file(path.join(expected, 'index.html')).text()
    assert.equal(await (await get('/')).text(), index)
    assert.equal(await (await get('/%69ndex.html?v=1')).text(), index)
    const head = await get('/', 'HEAD')
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    assert.equal((await get('/%ff')).status, 400)
    assert.equal((await get('/missing')).status, 404)
    const post = await get('/', 'POST')
    assert.equal(post.status, 405)
    assert.equal(post.headers.get('allow'), 'GET, HEAD')

    const files = [...new Bun.Glob('**/*').scanSync({ cwd: expected, onlyFiles: true })]
    await Promise.all(
      files.map(async (name) => {
        const file = Bun.file(path.join(expected, name))
        const pathname = `/${name.replaceAll('\\', '/')}`
        const response = await get(pathname)
        assert.equal(response.status, 200, pathname)
        assert.equal(response.headers.get('content-type'), file.type, pathname)
        assert.equal(response.headers.get('x-content-type-options'), 'nosniff', pathname)
        assert.equal(
          response.headers.get('cache-control'),
          pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
          pathname,
        )
        assert.ok(Buffer.from(await response.arrayBuffer()).equals(await file.bytes()), pathname)
      }),
    )
    console.log(`✓ ${files.length} 个内嵌文件的内容、类型和缓存策略均与预期一致。`)
  } finally {
    app.kill()
    await app.exited
  }
}

async function checkPortConflict(): Promise<void> {
  const busy = Bun.serve({ hostname: HOSTNAME, port: 0, fetch: () => new Response('other app') })
  try {
    const child = Bun.spawn([exe, '--no-open', '--port', String(busy.port)], {
      cwd,
      stdout: 'ignore',
      stderr: 'pipe',
      timeout: 3000,
    })
    assert.equal(await child.exited, 1)
    assert.match(await child.stderr.text(), /无法监听端口/)
  } finally {
    await busy.stop(true)
  }
}

try {
  fs.copyFileSync(path.join(root, 'release', filename), exe)
  const size = fs.statSync(exe).size
  assert.ok(size < 10_000_000, `${filename} 超出 10 MB：${size} 字节`)
  assert.equal(run('-v').stdout.toString().trim(), `${pkg.name} v${pkg.version}`)
  assert.equal(run('--help').stdout.toString().trim(), serverHelp(pkg.version, false))
  for (const arg of ['-p', '--port=-1', '--port=65536', '--port=+1', '--port=', '--unknown']) {
    assert.equal(run(arg).exitCode, 1, arg)
  }
  const expected = path.join(cwd, 'expected')
  await optimizeDistAssets({
    projectRoot: root,
    sourceDist: path.join(root, 'dist'),
    outputDist: expected,
  })
  await checkServer(expected)
  await checkPortConflict()
  console.log(`✓ ${filename}（${size} 字节），命令行、实例复用和端口冲突检查通过。`)
} finally {
  fs.rmSync(cwd, { recursive: true, force: true })
}
