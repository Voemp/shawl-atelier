#!/usr/bin/env bun
/**
 * 将披肩铺打包为单文件可执行程序（需要 Bun 1.5.0 或更新版本）。
 *
 * 流程：
 *   1. 运行现有前端构建 `bun run build`（tsc + vite build），得到 dist/
 *   2. 把 dist/ 复制到暂存目录并优化资源：字体按界面用到的字符子集化、去掉旧格式 .woff
 *   3. 生成虚拟模块 virtual:embedded-assets，把每个前端文件以 `with { type: "file" }` 内嵌
 *   4. 用 Bun.build({ compile }) 打包单个可执行文件：
 *      - AOT + trim + functionSource: false：不携带 JIT / 解释器 / CLI / 未用到的 API
 *      - 入口 scripts/standalone-server.ts 只依赖 Bun 自带 API，不引入 node:fs / fetch
 *
 * 用法：
 *   bun run build:standalone                                  # 当前平台
 *   bun run build:standalone --target=bun-linux-x64           # 交叉编译
 *   bun run build:standalone --skip-web-build                 # 复用已有 dist/
 */
import fs from "node:fs";
import path from "node:path";
import type { BunPlugin } from "bun";
import pkg from "../package.json";
import { optimizeDistAssets } from "./optimize-assets";

const root = path.resolve(import.meta.dir, "..");
const distDir = path.join(root, "dist");
const stagingDir = path.join(root, ".bun-cache", "standalone-dist");
const serverEntry = path.join(root, "scripts", "standalone-server.ts");
const releaseDir = path.join(root, "release");

const TARGETS = [
  "bun-windows-x64",
  "bun-windows-arm64",
  "bun-linux-x64",
  "bun-linux-arm64",
  "bun-linux-x64-musl",
  "bun-linux-arm64-musl",
  "bun-darwin-x64",
  "bun-darwin-arm64",
] as const;

type Target = (typeof TARGETS)[number];

const MIN_BUN_VERSION = "1.5.0";
const VIRTUAL_ASSETS_ID = "virtual:embedded-assets";

interface BuildOptions {
  readonly targets: Target[];
  readonly skipWebBuild: boolean;
  readonly trim: boolean;
  readonly fontSubset: boolean;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function compareVersions(a: string, b: string): number {
  const left = a.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const right = b.split(".").map((part) => Number.parseInt(part, 10) || 0);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function ensureBunVersion(): void {
  if (compareVersions(Bun.version, MIN_BUN_VERSION) < 0) {
    fail(`需要 Bun ${MIN_BUN_VERSION} 或更新版本（当前 ${Bun.version}）。`);
  }
}

function hostPlatformTarget(): Target | null {
  const platform =
    process.platform === "win32" ? "windows" : process.platform === "darwin" ? "darwin" : "linux";
  const architecture = process.arch === "arm64" ? "arm64" : "x64";
  const candidate = `bun-${platform}-${architecture}`;
  return (TARGETS as readonly string[]).includes(candidate) ? (candidate as Target) : null;
}

function hostTarget(): Target {
  const target = hostPlatformTarget();
  if (target) return target;
  fail(`暂不支持当前平台 ${process.platform}-${process.arch}，请用 --target 显式指定目标。`);
}

function parseTargets(raw: string): Target[] {
  const targets: Target[] = [];
  for (const piece of raw.split(",").map((item) => item.trim()).filter(Boolean)) {
    const candidate = piece.startsWith("bun-") ? piece : `bun-${piece}`;
    if (!(TARGETS as readonly string[]).includes(candidate)) {
      fail(`未知目标：${piece}\n可用目标：${TARGETS.join("、")}`);
    }
    targets.push(candidate as Target);
  }
  if (targets.length === 0) fail("--target 不能为空。");
  return targets;
}

function printHelp(): void {
  console.log(`把披肩铺打包成单个可执行文件（Bun ${MIN_BUN_VERSION}+）。

用法：
  bun run build:standalone [选项]

选项：
  -t, --target <目标>   编译目标，可用逗号分隔多个（默认当前平台）
      --skip-web-build  跳过 tsc + vite build，直接复用现有 dist/
      --no-trim         关闭 AOT 与运行时裁剪（排错用，产物更大、内存占用更高）
      --no-font-subset  不对字体做子集化（保留全部字体分片和 .woff 回退）
  -h, --help            显示本帮助

可用目标：
  ${TARGETS.join("\n  ")}

产物输出到 release/ 目录，文件名形如 shawl-atelier-<平台>-<架构>[.exe]。
当前平台的产物会启用 AOT + trim（最小、启动最快）；交叉编译的产物启用 trim 但不带 AOT（Bun 1.5 的 AOT 只能编译本机平台）。`);
}

function parseArgs(argv: string[]): BuildOptions {
  const targets: Target[] = [];
  let skipWebBuild = false;
  let trim = true;
  let fontSubset = true;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--skip-web-build") {
      skipWebBuild = true;
    } else if (arg === "--no-trim") {
      trim = false;
    } else if (arg === "--no-font-subset") {
      fontSubset = false;
    } else if (arg === "--target" || arg === "-t") {
      index += 1;
      const value = argv[index];
      if (value === undefined) fail(`选项 ${arg} 需要一个目标名称。`);
      targets.push(...parseTargets(value));
    } else if (arg.startsWith("--target=")) {
      targets.push(...parseTargets(arg.slice("--target=".length)));
    } else {
      fail(`未知参数：${arg}\n使用 --help 查看用法。`);
    }
  }

  return {
    targets: [...new Set(targets.length > 0 ? targets : [hostTarget()])],
    skipWebBuild,
    trim,
    fontSubset,
  };
}

function runWebBuild(): void {
  console.log("→ 构建前端（bun run build）…");
  const result = Bun.spawnSync([process.execPath, "run", "build"], {
    cwd: root,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  if (result.exitCode !== 0) {
    fail(`前端构建失败（退出码 ${result.exitCode ?? "未知"}）。`);
  }
}

interface EmbeddedFile {
  readonly urlPath: string;
  readonly diskPath: string;
}

function listEmbeddedFiles(directory: string, urlPrefix = ""): EmbeddedFile[] {
  const files: EmbeddedFile[] = [];
  const entries = fs
    .readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    const diskPath = path.join(directory, entry.name);
    const urlPath = `${urlPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...listEmbeddedFiles(diskPath, urlPath));
    } else if (entry.isFile()) {
      files.push({ urlPath, diskPath });
    }
  }
  return files;
}

/**
 * 把暂存目录里的每个前端文件包装成 `import assetN from "..." with { type: "file" }`，
 * 由 Bun 打包器嵌入可执行文件，并导出 URL 路径 → 内嵌路径的映射。
 * 运行时因此不再需要 node:fs / node:path 去扫描目录。
 */
function createEmbeddedAssetsPlugin(assetsRoot: string): BunPlugin {
  return {
    name: "embedded-assets",
    setup(build) {
      build.onResolve({ filter: /^virtual:embedded-assets$/ }, () => ({
        path: VIRTUAL_ASSETS_ID,
        namespace: "embedded-assets",
      }));
      build.onLoad({ filter: /.*/, namespace: "embedded-assets" }, () => {
        const files = listEmbeddedFiles(assetsRoot);
        const lines = files.map(
          (file, index) =>
            `import asset${index} from ${JSON.stringify(file.diskPath)} with { type: "file" };`,
        );
        lines.push("export const embeddedAssets = {");
        files.forEach((file, index) => {
          lines.push(`  ${JSON.stringify(file.urlPath)}: asset${index},`);
        });
        lines.push("};");
        return { contents: lines.join("\n"), loader: "js", resolveDir: root };
      });
    },
  };
}

function outputPathFor(target: Target): string {
  const suffix = target.slice("bun-".length);
  // 只有 Windows 需要 .exe 后缀，其它平台保持无后缀的可执行文件。
  const extension = target.startsWith("bun-windows") ? ".exe" : "";
  return path.join(releaseDir, `${pkg.name}-${suffix}${extension}`);
}

async function compileTarget(target: Target, options: BuildOptions): Promise<void> {
  const outfile = outputPathFor(target);
  fs.mkdirSync(path.dirname(outfile), { recursive: true });

  const canSetWindowsMetadata = process.platform === "win32" && target.startsWith("bun-windows");
  // Bun 1.5 的 AOT 只能编译当前运行平台；交叉编译目标仍然启用 trim，只是不带 AOT。
  const canUseAot = options.trim && target === hostPlatformTarget();
  console.log(`→ 打包 ${target} → ${path.relative(root, outfile)}`);
  const startedAt = performance.now();

  const executableSize = {
    minify: true as const,
    sourcemap: "none" as const,
    plugins: [createEmbeddedAssetsPlugin(stagingDir)],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  };

  let result: Awaited<ReturnType<typeof Bun.build>>;
  try {
    result = await Bun.build({
      ...executableSize,
      entrypoints: [serverEntry],
      compile: {
        target,
        outfile,
        autoloadDotenv: false,
        autoloadBunfig: false,
        ...(options.trim
          ? {
              trim: true as const,
              ...(canUseAot ? { aot: true, functionSource: false } : {}),
            }
          : {}),
        ...(canSetWindowsMetadata
          ? {
              windows: {
                title: "披肩铺",
                description: pkg.description,
                version: pkg.version,
              },
            }
          : {}),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/EPERM|EBUSY|EACCES/i.test(message)) {
      fail(
        `无法写入 ${path.relative(root, outfile)}：文件可能正在运行。\n请先关闭正在运行的披肩铺窗口，再重新运行打包命令。`,
      );
    }
    throw error;
  }

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    fail(`打包 ${target} 失败。`);
  }

  const size = fs.statSync(outfile).size;
  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  console.log(`  ✓ ${outfile}（${(size / 1024 / 1024).toFixed(1)} MB，用时 ${seconds} s）`);
}

async function main(): Promise<void> {
  ensureBunVersion();
  const options = parseArgs(process.argv.slice(2));

  if (!options.skipWebBuild) runWebBuild();
  if (!fs.existsSync(path.join(distDir, "index.html"))) {
    fail("dist/index.html 不存在，请先运行 bun run build 或去掉 --skip-web-build。");
  }

  const mb = (bytes: number): string => (bytes / 1024 / 1024).toFixed(2);
  if (options.fontSubset) {
    console.log("→ 优化前端资源（字体子集化）…");
    const summary = await optimizeDistAssets({
      projectRoot: root,
      sourceDist: distDir,
      outputDist: stagingDir,
    });
    console.log(
      `  资源：${summary.originalFiles} 个文件 / ${mb(summary.originalBytes)} MB → ${summary.files} 个文件 / ${mb(summary.bytes)} MB`,
    );
    console.log(
      `  字体：保留 ${summary.fontBlocksKept} 个分片、移除 ${summary.fontBlocksDropped} 个未用分片；子集后 ${mb(summary.fontBytesAfter)} MB（原 ${mb(summary.fontBytesBefore)} MB）`,
    );
    console.log(
      `  CSS：${(summary.cssBytesBefore / 1024).toFixed(1)} KB → ${(summary.cssBytesAfter / 1024).toFixed(1)} KB`,
    );
  } else {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.cpSync(distDir, stagingDir, { recursive: true });
  }

  const staged = listEmbeddedFiles(stagingDir);
  const stagedBytes = staged.reduce((total, file) => total + fs.statSync(file.diskPath).size, 0);
  console.log(`→ 内嵌前端资源：${staged.length} 个文件，共 ${mb(stagedBytes)} MB`);

  for (const target of options.targets) {
    await compileTarget(target, options);
  }

  fs.rmSync(stagingDir, { recursive: true, force: true });
  console.log("全部完成。把 release/ 里的可执行文件单独发给用户即可运行。");
}

await main();
