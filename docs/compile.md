# 打包单文件程序

`bun run compile` 把前端资源、Bun 运行时和本地服务器编译成一个可执行文件。运行这个文件的电脑不需要安装 Bun、Node.js 或任何 npm 包。

## 打包

在项目根目录运行：

```powershell
bun run compile
```

命令先运行 `bun run build`，再裁剪字体并优化前端资源，最后调用 `Bun.build({ compile })` 生成可执行文件。Windows x64 的产物是 `release/shawl-atelier-windows-x64.exe`，其它平台的产物没有后缀。

只修改了 `scripts` 目录或打包配置时，可以复用已有的 `dist/`：

```powershell
bun run compile --skip-web-build
```

`--target` 指定编译目标，多个目标用逗号分隔：

```powershell
bun run compile --skip-web-build --target=bun-linux-x64
bun run compile --skip-web-build --target=bun-darwin-arm64,bun-darwin-x64
```

可用目标有 `bun-windows-x64`、`bun-windows-arm64`、`bun-linux-x64`、`bun-linux-arm64`、`bun-linux-x64-musl`、`bun-linux-arm64-musl`、`bun-darwin-x64` 和 `bun-darwin-arm64`。

本机目标会启用 Bun 的 AOT 提前编译、trim 和 `functionSource: false`。Bun 1.5 的 AOT 只支持当前平台。交叉编译的产物只启用 trim，体积会比本机产物大。

## 打包参数

| 参数                  | 作用                                                |
| --------------------- | --------------------------------------------------- |
| `-t, --target <目标>` | 指定编译目标。多个目标用逗号分隔。                  |
| `--skip-web-build`    | 跳过 `bun run build`，复用已有 `dist/`。            |
| `--no-trim`           | 关闭 AOT 和运行时裁剪。用于排查运行时问题。         |
| `--no-font-subset`    | 不对字体做子集化，保留全部字体分片和 `.woff` 回退。 |
| `-h, --help`          | 显示帮助。                                          |

`scripts/compile.ts` 负责打包，`scripts/optimize-assets.ts` 负责字体子集化，`scripts/compile-server.ts` 是可执行文件的入口。

## 运行可执行文件

双击可执行文件，或在终端运行：

```powershell
.\release\shawl-atelier-windows-x64.exe
```

程序在本机 `127.0.0.1` 上启动 HTTP 服务，并自动打开默认浏览器。关闭窗口或按 `Ctrl+C` 会停止服务。

默认端口是 `38173`。如果端口被其它程序占用，程序会改用随机空闲端口。如果端口上已经有披肩铺在运行，程序会直接打开现有实例。

| 参数                | 作用                                 |
| ------------------- | ------------------------------------ |
| `-p, --port <端口>` | 指定端口。`0` 表示使用随机空闲端口。 |
| `--no-open`         | 启动后不自动打开浏览器。             |
| `-v, --version`     | 显示版本号。                         |
| `-h, --help`        | 显示帮助。                           |

构建可执行文件需要 Bun 1.5.0 或更高版本，以及已安装的依赖。字体子集化使用 `subset-font`，它已列在 `devDependencies` 中。
