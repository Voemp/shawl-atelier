import fs from 'node:fs'
import path from 'node:path'

import pkg from '../package.json'
import {
  APP_NAME,
  DEFAULT_PORT,
  HOSTNAME,
  PING_PATH,
  PING_TOKEN,
  serverHelp,
} from './server-config'

export const NATIVE_TARGETS = {
  'bun-windows-x64': 'x86_64-windows-gnu',
  'bun-windows-arm64': 'aarch64-windows-gnu',
  'bun-linux-x64': 'x86_64-linux-gnu',
  'bun-linux-arm64': 'aarch64-linux-gnu',
  'bun-linux-x64-musl': 'x86_64-linux-musl',
  'bun-linux-arm64-musl': 'aarch64-linux-musl',
  'bun-darwin-x64': 'x86_64-macos',
  'bun-darwin-arm64': 'aarch64-macos',
} as const

export type Target = keyof typeof NATIVE_TARGETS

export interface EmbeddedFile {
  readonly urlPath: string
  readonly diskPath: string
}

// 文本资源合并压缩，已压缩的字体直接嵌入，避免启动时解压整套字体。
export async function prepareNativeBundle(directory: string, files: EmbeddedFile[]): Promise<void> {
  const { lzma } = await import('@napi-rs/lzma')
  const text = { chunks: [] as Buffer[], size: 0 }
  const fonts = { chunks: [] as Buffer[], size: 0 }
  const entries = files.map(({ urlPath, diskPath }) => {
    const data = fs.readFileSync(diskPath)
    const group = /\.woff2?$/i.test(urlPath) ? fonts : text
    const start = group.size
    group.chunks.push(data)
    group.size += data.length
    const mime = Bun.file(diskPath).type
    return `    .{ .path = ${JSON.stringify(urlPath)}, .mime = ${JSON.stringify(mime)}, .font = ${group === fonts}, .start = ${start}, .end = ${group.size} },`
  })

  const compressed = lzma.compressSync(Buffer.concat(text.chunks))
  fs.writeFileSync(path.join(directory, 'assets.lzma'), compressed)
  fs.writeFileSync(path.join(directory, 'fonts.bin'), Buffer.concat(fonts.chunks))
  fs.writeFileSync(
    path.join(directory, 'assets.zig'),
    `pub const name = ${JSON.stringify(APP_NAME)};
pub const version = ${JSON.stringify(pkg.version)};
pub const help = ${JSON.stringify(serverHelp(pkg.version, false))};
pub const host = ${JSON.stringify(HOSTNAME)};
pub const port = ${DEFAULT_PORT};
pub const ping_path = ${JSON.stringify(PING_PATH)};
pub const ping_token = ${JSON.stringify(PING_TOKEN)};
pub const data = @embedFile("assets.lzma");
pub const fonts = @embedFile("fonts.bin");
pub const size = ${text.size};
pub const files = [_]struct { path: []const u8, mime: []const u8, start: usize, end: usize, font: bool }{
${entries.join('\n')}
};
`,
  )
  console.log(
    `→ LZMA 无损压缩：${text.size} → ${compressed.length} 字节，另含 ${fonts.size} 字节字体`,
  )
}

function writeWindowsResource(directory: string): void {
  const filename = path.join(directory, 'version.rc')
  const version = `${pkg.version}.0`
  const numbers = version.replaceAll('.', ',')
  fs.writeFileSync(
    filename,
    `#pragma code_page(65001)
1 VERSIONINFO
FILEVERSION ${numbers}
PRODUCTVERSION ${numbers}
FILETYPE 1
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904B0"
    BEGIN
      VALUE "FileDescription", "${pkg.description}"
      VALUE "FileVersion", "${version}"
      VALUE "ProductName", "${APP_NAME}"
      VALUE "ProductVersion", "${version}"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x409, 1200
  END
END
`,
  )
}

export function compileNative(target: Target, directory: string, outfile: string): void {
  // 直接运行锁文件指定的平台二进制，免去 Node.js 和全局 Zig。
  const cli = path.dirname(Bun.resolveSync('@zigc/cli/package.json', import.meta.dir))
  const bin = process.platform === 'win32' ? 'zig.exe' : 'zig'
  const zig = Bun.resolveSync(`@zigc/${process.platform}-${process.arch}/bin/${bin}`, cli)
  const lib = path.dirname(Bun.resolveSync('@zigc/lib/package.json', cli))
  const windows = target.startsWith('bun-windows-')
  if (windows) writeWindowsResource(directory)
  const result = Bun.spawnSync(
    [
      zig,
      'build',
      `-Dtarget=${NATIVE_TARGETS[target]}`,
      `-Dbundle=${directory}`,
      '--cache-dir',
      path.join(directory, '..', 'zig'),
      '--prefix',
      directory,
    ],
    {
      cwd: import.meta.dir,
      env: { ...process.env, ZIG_LIB_DIR: lib },
      stdout: 'inherit',
      stderr: 'inherit',
    },
  )
  if (result.exitCode !== 0) throw new Error(`编译 ${target} 失败（退出码 ${result.exitCode}）。`)
  const output = path.join(directory, 'bin', `${pkg.name}${windows ? '.exe' : ''}`)
  fs.renameSync(output, outfile)
}
