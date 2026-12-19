# 打包单文件程序

`bun run compile` 把前端资源和本地 HTTP 服务打包成一个可执行文件。把这个文件单独复制到目标电脑即可运行，不需要安装 Bun、Node.js、Zig 或任何 npm 包。

## 打包

构建机需要 Bun 1.5.0 或更高版本。首次打包或更新依赖后，在项目根目录运行：

```powershell
bun install --frozen-lockfile
bun run compile
```

Windows x64 的产物是 `release/shawl-atelier-windows-x64.exe`。文件名包含平台和架构，只有 Windows 版本带 `.exe` 后缀。

打包命令先运行 `bun run build`，然后在临时目录对字体做子集化，保留原始 `dist/`。脚本用 LZMA 无损压缩 HTML、JavaScript、CSS 等资源，直接嵌入已压缩的字体，再用 Zig 编译启动器。Zig 和 LZMA 编码器由开发依赖提供，无需单独安装。首次编译需要建立编译器缓存。

启动器只在内存里解压资源，浏览器收到的文件与打包前的暂存文件逐字节一致。皮肤合成、3D 预览和 PNG 导出仍由原前端处理。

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

目标名称沿用原来的 `bun-` 前缀，也可以省略该前缀。同一命令指定多个目标时，前端只构建和压缩一次。

## 打包参数

| 参数                  | 作用                                                |
| --------------------- | --------------------------------------------------- |
| `-t, --target <目标>` | 指定编译目标。多个目标用逗号分隔。                  |
| `--skip-web-build`    | 跳过 `bun run build`，复用已有 `dist/`。            |
| `--bun`               | 使用原来的 Bun 单文件打包流程，便于对照和排错。     |
| `--no-trim`           | 使用完整 Bun 运行时，关闭 AOT 和裁剪。              |
| `--no-font-subset`    | 不对字体做子集化，保留全部字体分片和 `.woff` 回退。 |
| `-h, --help`          | 显示帮助。                                          |

`--bun` 使用 `Bun.build({ compile })`，本机目标启用 AOT、trim 和 `functionSource: false`，交叉编译只启用 trim。`--bun`、`--no-trim` 和 `--no-font-subset` 都会增大产物。不同打包方式会写入同一目标文件，做对照时请先另存上一份。

## 验证单文件程序

```powershell
bun run test:compile
```

该命令按默认配置重新打包本机版本，检查文件小于 10,000,000 字节，并把单文件复制到临时目录运行。测试会核对命令行参数、实例复用、端口冲突、HTTP 响应和所有资源的内容、类型及缓存策略。测试使用随机端口，不打开浏览器。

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

显式指定的非零端口被其它程序占用时，程序会提示更换端口并退出。
