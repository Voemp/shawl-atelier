#!/usr/bin/env bun
/**
 * 披肩铺单文件程序的内置静态服务器。
 *
 * 打包时 scripts/build-standalone.ts 会把前端资源和版本号直接编译进可执行文件，
 * 这里只依赖 Bun 自带的 serve / file / connect / spawnSync，不读取磁盘上的 dist/，
 * 也不引入 node:fs、node:path、fetch 等会增大产物的依赖。
 */
/// <reference path="./virtual-embedded-assets.d.ts" />
import { embeddedAssets as embeddedAssetsRaw } from "virtual:embedded-assets";

declare const __APP_VERSION__: string;

const embeddedAssets = embeddedAssetsRaw as Readonly<Record<string, string>>;

const APP_NAME = "披肩铺";
const APP_VERSION = __APP_VERSION__;
const HOSTNAME = "127.0.0.1";
const DEFAULT_PORT = 38173;
const PING_PATH = "/__shawl_atelier__/ping";
const PING_TOKEN = "shawl-atelier";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

interface StaticAsset {
  readonly embeddedPath: string;
  readonly contentType: string;
  readonly cacheControl: string;
}

interface CliOptions {
  readonly port: number | null;
  readonly openBrowser: boolean;
  readonly help: boolean;
  readonly version: boolean;
}

function buildAssetTable(): Map<string, StaticAsset> {
  const assets = new Map<string, StaticAsset>();
  for (const [urlPath, embeddedPath] of Object.entries(embeddedAssets)) {
    const dot = urlPath.lastIndexOf(".");
    const extension = dot >= 0 ? urlPath.slice(dot).toLowerCase() : "";
    assets.set(urlPath, {
      embeddedPath,
      contentType: MIME_TYPES[extension] ?? "application/octet-stream",
      // Vite 输出的 assets/ 文件名带内容哈希，可以长期缓存；其余文件每次校验。
      cacheControl: urlPath.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    });
  }
  return assets;
}

function createFetchHandler(assets: Map<string, StaticAsset>): (request: Request) => Response {
  return (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { allow: "GET, HEAD", "content-type": "text/plain; charset=utf-8" },
      });
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad Request", {
        status: 400,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    if (pathname === PING_PATH) {
      return new Response(PING_TOKEN, {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }

    const asset = assets.get(pathname === "/" ? "/index.html" : pathname);
    if (!asset) {
      return new Response("404 Not Found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    const headers: Record<string, string> = {
      "content-type": asset.contentType,
      "cache-control": asset.cacheControl,
      "x-content-type-options": "nosniff",
    };
    if (request.method === "HEAD") return new Response(null, { headers });
    return new Response(Bun.file(asset.embeddedPath), { headers });
  };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function parsePort(raw: string): number {
  if (!/^\d+$/.test(raw)) fail(`端口号必须是 0 到 65535 之间的整数，收到：${raw}`);
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    fail(`端口号必须是 0 到 65535 之间的整数，收到：${raw}`);
  }
  return port;
}

function parseCliOptions(argv: string[]): CliOptions {
  let port: number | null = null;
  let openBrowser = true;
  let help = false;
  let version = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--version" || arg === "-v") {
      version = true;
    } else if (arg === "--no-open") {
      openBrowser = false;
    } else if (arg === "--port" || arg === "-p") {
      index += 1;
      const value = argv[index];
      if (value === undefined) fail(`选项 ${arg} 需要一个端口号。`);
      port = parsePort(value);
    } else if (arg.startsWith("--port=")) {
      port = parsePort(arg.slice("--port=".length));
    } else {
      fail(`未知选项：${arg}\n使用 --help 查看可用选项。`);
    }
  }

  return { port, openBrowser, help, version };
}

function printHelp(): void {
  console.log(`${APP_NAME} v${APP_VERSION}

用法：
  shawl-atelier [选项]

选项：
  -p, --port <端口>   指定本地服务端口（默认 ${DEFAULT_PORT}；被占用时自动改用空闲端口，0 表示随机端口）
      --no-open       启动后不自动打开浏览器
  -v, --version       显示版本号
  -h, --help          显示本帮助

程序自带 Bun 运行时与全部前端资源，不需要安装 Node.js、Bun 或任何 npm 包。`);
}

function isAddressInUse(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "EADDRINUSE"
  );
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 探测默认端口上是否已经有一个披肩铺实例（而不是别的程序）。
 * 直接用 Bun.connect 发一个最小的 HTTP/1.1 请求，避免为了一个本机探测引入整套 fetch 栈。
 */
function probeRunningInstance(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let received = "";
    const finish = (result: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish(received.includes(PING_TOKEN)), 800);
    Bun.connect({
      hostname: HOSTNAME,
      port,
      socket: {
        open(ws) {
          ws.write(`GET ${PING_PATH} HTTP/1.1\r\nHost: ${HOSTNAME}\r\nConnection: close\r\n\r\n`);
        },
        data(_ws, chunk) {
          // 响应只是一小段 ASCII（响应头 + PING_TOKEN），逐字节转成字符串即可。
          for (let index = 0; index < chunk.length; index += 1) {
            received += String.fromCharCode(chunk[index]);
          }
          if (received.includes(PING_TOKEN)) finish(true);
        },
        close() {
          finish(received.includes(PING_TOKEN));
        },
        error() {
          finish(false);
        },
        connectError() {
          finish(false);
        },
      },
    }).catch(() => finish(false));
  });
}

function openInBrowser(url: string): void {
  const command =
    process.platform === "win32"
      ? ["cmd", "/c", "start", "", url]
      : process.platform === "darwin"
        ? ["open", url]
        : ["xdg-open", url];
  try {
    // 用 spawnSync 而不是异步的 Bun.spawn：打开浏览器只需要发出命令，
    // 同步版本不会把 Bun 的终端、IPC、UDP 等周边能力带进可执行文件。
    Bun.spawnSync(command, {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      timeout: 5_000,
    });
  } catch {
    // 浏览器打不开不影响使用，终端里已经打印了地址。
  }
}

async function start(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  if (options.version) {
    console.log(`shawl-atelier v${APP_VERSION}`);
    return;
  }

  const assets = buildAssetTable();
  if (!assets.has("/index.html")) {
    fail("可执行文件缺少前端资源，请重新运行打包命令。");
  }

  const fetchHandler = createFetchHandler(assets);
  const tryListen = (port: number) => {
    try {
      return {
        server: Bun.serve({ hostname: HOSTNAME, port, fetch: fetchHandler }),
        error: null as unknown,
      };
    } catch (error) {
      return { server: null, error };
    }
  };

  const explicitPort = options.port !== null;
  const port = options.port ?? DEFAULT_PORT;
  let attempt = tryListen(port);

  if (!attempt.server) {
    if (isAddressInUse(attempt.error)) {
      if (await probeRunningInstance(port)) {
        const url = `http://${HOSTNAME}:${port}/`;
        console.log(`${APP_NAME}已经在运行：${url}`);
        if (options.openBrowser) {
          console.log("正在浏览器中打开…");
          openInBrowser(url);
        }
        return;
      }
      if (explicitPort) {
        fail(
          `无法监听端口 ${port}：${describeError(attempt.error)}\n请换一个端口（--port <端口>），或省略 --port 让程序自动选择。`,
        );
      }
    } else if (explicitPort) {
      fail(`启动本地服务失败：${describeError(attempt.error)}`);
    }

    attempt = tryListen(0);
    if (!attempt.server) {
      fail(`启动本地服务失败：${describeError(attempt.error)}`);
    }
  }

  const server = attempt.server;
  const url = `http://${HOSTNAME}:${server.port}/`;
  console.log(`${APP_NAME} v${APP_VERSION} 已就绪：${url}`);
  console.log("页面只在本机提供，所有文件都在浏览器里处理，不会上传。");
  console.log("关闭此窗口或按 Ctrl+C 即可退出。");
  if (options.openBrowser) {
    console.log("正在浏览器中打开…");
    openInBrowser(url);
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      void server.stop(true).finally(() => process.exit(0));
    });
  }
}

await start();
