# shawl-atelier

披肩铺，给 Minecraft 皮肤逐像素叠加披肩图层，导出可直接使用的皮肤 PNG。文件解析、合成与导出都在浏览器本机完成，不上传文件。

![披肩铺界面预览](docs/preview.png)

技术栈为 Solid、Vercel UI SDK、Tailwind CSS、TypeScript、Vite 与 Bun；单文件程序用 Bun 打包。

## 功能

- 载入 64×64 皮肤和透明底披肩图层。也支持 64 的整数倍正方形高清贴图，最大 1024×1024。
- 内置示例皮肤 `Skin_Squint.png` 和 7 款披肩图层，可一键切换。
- 3D 试穿支持原皮肤/成品切换、正面/背面/侧面、静态/行走/挥手，可拖动旋转与滚轮缩放。
- 贴图检视提供成品、原皮肤、披肩、改动四个图层。鼠标指向画布可读像素坐标、颜色和透明度。
- 支持点击选择和拖放 PNG。尺寸不符、空图层、原版 64×32 披肩、损坏文件都会给出中文提示，并保留上一个有效文件。
- 输出文件名可编辑，失焦或下载前自动清理非法字符与重复的 `.png` 后缀。

## 合成规则

披肩图层与皮肤像素坐标一一对齐，逐像素处理：

| 披肩像素                | 结果                |
| ----------------------- | ------------------- |
| 透明，alpha = 0         | 保留原皮肤像素      |
| 不透明，alpha = 255     | 直接覆盖为披肩像素  |
| 半透明，0 < alpha < 255 | 按 source-over 混合 |

披肩与皮肤尺寸不同时（例如 64×64 披肩用于 128×128 高清皮肤），披肩按最近邻放大到皮肤尺寸后再合成。

用提供的示例文件核对：`Skin_Squint.png` + `SakuraCape.png` 与 `Skin_SakuraCape.png` 的全部 4096 个像素一致，其中 151 个披肩像素被应用并发生改动。`VanillaCape.png`（353 像素）和 `TikTokCape.png`（325 像素）的合成结果同样与参考成品逐像素一致。

## 技术栈

- **Solid** 与 `@solidjs/web`：信号、派生值、`onSettled`、两段式 `createEffect` 和显式 ref 回调。
- **Vercel UI SDK** `@ui-sdk/solid` + `@ui-sdk/core`：无样式可访问组件，样式全部用 Tailwind 编写。
  - `SegmentedControl`：原皮肤/成品切换。
  - `Tabs` + `TabsIndicator`：贴图检视的四个图层与键盘方向键切换。
  - `ToggleGroup` + `Toggle`：动作与视角控制，单 Tab 停靠与方向键导航。
  - `Field` + `InputGroup` + `Input`：输出文件名输入与标签、聚焦联动。
  - `Button`：下载、恢复示例与重置视角。
- **Tailwind CSS**：`@tailwindcss/vite` 插件、`@theme` 设计变量、状态变体 `data-[selected]` / `data-[pressed]` / `data-[checked]`，以及 `checker`、`stage-grid`、`stage-bloom` 三个自定义 utility。未引入 UI SDK 的默认 `web.css`，保留披肩铺自己的视觉。
- **TypeScript**：tsconfig 启用 `jsx: preserve`、`jsxImportSource: "@solidjs/web"`、严格模式；类型检查由 Bun 内置的 `bun check` 完成，不安装 `typescript` 包。
- **Bun**：包管理与脚本执行（`bun.lock`），以及内置的 `bun check`、`bun lint`、`bun fmt`、`bun test`；测试与类型检查不需要 `vitest`、`typescript` 依赖，lint 与格式化直接读取 `.oxlintrc.json` / `.oxfmtrc.json`，无需安装额外工具。

## 运行

需要 Bun 1.5.0 或更新版本，不再依赖 Node.js 或 pnpm。

```powershell
bun install
bun dev
```

打开终端显示的本地地址，默认是 `http://localhost:5173/`。`bun install` 会自动运行 `prepare`（`simple-git-hooks`）安装提交检查。

## 构建与测试

```powershell
bun run test          # bun test：15 项核心行为测试，包含与 3 份示例成品的逐像素比对
bun run test:watch    # bun test --watch
bun run build         # bun check 类型检查、Solid 编译、Tailwind 生成并输出 dist/
bun run preview       # 预览构建产物
bun run check         # 类型检查：src、scripts、tests、配置文件与 Vite 配置
bun run lint          # bun lint（内置 oxlint），读取 .oxlintrc.json
bun run lint:fix      # lint 并自动修复
bun run fmt           # bun fmt（内置 oxfmt），读取 .oxfmtrc.json：单引号、无分号
bun run fmt:check     # 只检查格式，不写入文件
bun run verify        # 依次运行 fmt:check、lint、check、test、build
```

## 代码质量与提交检查

- **Lint**：[.oxlintrc.json](.oxlintrc.json) 带 `$schema`，启用 `options.typeAware`（类型由 `bun check` 提供），`correctness` / `suspicious` 报错、`perf` 警告，并开启 import / jsx-a11y / promise 等插件；额外启用 `eqeqeq`、`prefer-const`、`no-var`、`typescript/no-explicit-any`、`no-floating-promises`、`no-misused-promises`、`await-thenable`、`consistent-type-imports`、`switch-exhaustiveness-check`、`unicorn/prefer-node-protocol` 等规则；`no-console` 在 `src` 中只允许 `warn` / `error`，在 `scripts`、`tests` 中关闭。
- **格式化**：[.oxfmtrc.json](.oxfmtrc.json) 带 `$schema`，只设置 `singleQuote: true`、`semi: false` 与 `sortImports`（采用 oxfmt 文档示例中的 `groups` 配置，顺序与 `eslint-plugin-perfectionist/sort-imports` 默认一致）；`printWidth: 100`、`tabWidth: 2`、`trailingComma: "all"` 都是 oxfmt 默认值，`.gitignore` 忽略项与锁文件会自动跳过，不再重复配置。
- **提交钩子**：使用 `simple-git-hooks`，在 `package.json` 的 `simple-git-hooks.pre-commit` 中配置 `bun run precommit`，它会写入 `.git/hooks/pre-commit`。`bun run precommit` 依次运行 `bun fmt --staged`（格式化暂存文件并重新暂存）、`bun lint --staged --deny-warnings`、`bun check` 和 `bun run test`，任一步失败都会阻止提交。
- **启用方式**：`prepare` 脚本为 `simple-git-hooks`，`bun install` 时自动安装钩子，也可手动运行 `bun run prepare`。紧急情况下可用 `git commit --no-verify` 跳过，或设置环境变量 `SKIP_SIMPLE_GIT_HOOKS=1`。
- Bun 内置的 linter / formatter 直接读取这两个 JSON 配置，因此 `package.json` 不安装 `oxlint`、`oxfmt` 包；`$schema` 使用 unpkg 上官方包的不锁版本地址（`https://unpkg.com/oxlint/configuration_schema.json` 与 `https://unpkg.com/oxfmt/configuration_schema.json`），供编辑器补全与校验。

开发模式与生产预览都通过了 47 项真实 Chrome 浏览器核对，覆盖：

- Sakura 与 Vanilla 下载文件与参考成品逐像素一致，高清 128×128 合成结果一致。
- UI SDK 组件交互：Tabs 方向键切换、SegmentedControl 方向键切换、ToggleGroup 视角与动作、Input 受控输入与失焦清洗。
- 拖放披肩、四类非法上传提示、恢复示例、文件名清洗。
- 1440×900 首屏完整展示，320 / 390 / 820 宽度无横向溢出，零 JS 错误与零 Solid 诊断告警。

## 单文件程序（Bun 1.5.0）

项目可以用 Bun 1.5.0 打包成一个自带运行时和全部前端资源的可执行文件。最终用户不需要安装 Node.js、Bun，也不需要 `npm install`，双击即可在浏览器里使用。

```powershell
# 构建前端（bun check + vite build）并打包当前平台
bun run compile

# 复用已有 dist/，只重新打包
bun run compile --skip-web-build

# 交叉编译其它平台（--target 可用逗号分隔多个目标）
bun run compile --skip-web-build --target=bun-linux-x64
bun run compile --skip-web-build --target=bun-darwin-arm64,bun-darwin-x64
```

- 打包脚本是 `scripts/compile.ts`，资源优化在 `scripts/optimize-assets.ts`，运行时入口是 `scripts/compile-server.ts`。
- 产物输出到 `release/shawl-atelier-<平台>-<架构>[.exe]`，例如 Windows x64 为 `release/shawl-atelier-windows-x64.exe`。只有 Windows 目标会带 `.exe` 后缀，其它平台是无后缀的可执行文件。
- 运行时由内置的 `Bun.serve` 在 `127.0.0.1` 提供页面并自动打开默认浏览器。默认端口 `38173`；被其它程序占用时自动换一个空闲端口，如果占用者已经是披肩铺则直接打开它。关闭窗口或按 `Ctrl+C` 即可退出。
- 运行参数：`--port <端口>`（`0` 为随机端口）、`--no-open`（不自动打开浏览器）、`--version`、`--help`。
- 打包机只需要 Bun 1.5.0+ 与已安装的依赖（含 `subset-font`），不再需要 Node.js 或 pnpm；`bun run compile` 会先调用 `bun run build`，生成的单文件程序不依赖这些工具。

### 体积与运行时优化

Windows x64 产物的实测变化（同一台机器）：

| 项目                      | 第一版（仅 trim）     | 当前版本                             |
| ------------------------- | --------------------- | ------------------------------------ |
| 可执行文件                | 100.5 MB              | **64.8 MB**（完整运行时为 165.8 MB） |
| 内嵌前端资源              | 281 个文件 / 10.75 MB | **39 个文件 / 1.06 MB**              |
| 启动到就绪                | 约 15.5 ms            | **约 12 ms**                         |
| 空闲内存（工作集 / 私有） | 13.5 MB / 47.8 MB     | **12.3 MB / 42.3 MB**                |
| 载入全部资源后工作集      | 25.2 MB               | **14.1 MB**                          |

具体做法：

- **AOT + trim**：本机目标启用 Bun 1.5 的 `aot`、`trim` 与 `functionSource: false`，去掉 JIT、解释器、CLI、打包器等用不到的运行时部分。Bun 1.5 的 AOT 只能编译当前平台，交叉编译目标仍启用 trim 但不带 AOT（Linux x64 约 86 MB）。
- **不依赖 Node 兼容层**：打包脚本用虚拟模块 `virtual:embedded-assets` 把每个前端文件以 `with { type: "file" }` 交给 Bun 内嵌，资源枚举与读取使用 `Bun.Glob` / `Bun.file`，运行时入口只调用 `Bun.serve`、`Bun.file`、`Bun.connect`、`Bun.spawnSync`，MIME 类型由 `Bun.file().type` 推断，不再引入 `node:fs`、`node:path`、`fetch`；检测已运行实例用 `Bun.connect` 发一个最小 HTTP 请求，打开浏览器用 `Bun.spawnSync`。
- **字体子集化**：`scripts/optimize-assets.ts` 扫描 `src/` 与 `index.html` 里实际出现的字符，用 `subset-font`（HarfBuzz WASM）对 `@font-face` 分片做子集化，只保留用到的 34 个分片并去掉 `.woff` 旧格式回退，字体从约 10 MB 降到 0.22 MB，CSS 从 293.5 KB 降到 88.8 KB。用户输入的文件名里若有子集之外的字符，会按字体栈回退到系统字体显示。
- 可选打包参数：`--no-trim` 关闭 AOT 与运行时裁剪（排错用，产物更大）、`--no-font-subset` 保留完整字体分片。

## 目录

```text
src/
  core/          纯函数领域逻辑：合成、素材尺寸校验、文件名、示例清单
  lib/            PNG 编解码、文件解析、浏览器下载与画布适配
  hooks/          createDropTarget 拖放行为
  components/     UI SDK 封装、3D 试穿、贴图检视、导出面板与图标
  assets/examples/  内置示例 PNG
  App.tsx        工作区信号、派生值与流程编排
  styles.css     Tailwind 4 入口、主题变量、基础层与自定义 utilities
scripts/
  compile.ts                 打包单文件程序：前端构建、字体优化、Bun 编译与资源内嵌
  optimize-assets.ts         前端资源优化：字体子集化、移除未用分片与 .woff 回退
  compile-server.ts          单文件程序内置的本地静态服务器（AOT 友好、无 Node 兼容层依赖）
  subset-font.d.ts           subset-font 的类型声明
  virtual-embedded-assets.d.ts  虚拟资源模块的类型声明
.oxlintrc.json               oxlint 配置（bun lint 读取）
.oxfmtrc.json                oxfmt 配置（bun fmt 读取：单引号、无分号）
tests/
  core.test.ts   合成、校验、文件名与 PNG 读写测试
  fixtures/      Sakura、Vanilla、TikTok 示例参考成品
public/          favicon
release/         单文件程序输出（不提交）
docs/preview.png README 预览图
bun.lock         Bun 锁文件
```

## 说明

- 工具处理的是“皮肤图层格式”披肩：透明底 PNG，像素位置已经与皮肤对齐。Minecraft 官方 64×32 披肩材质不是这种格式，工具会识别并提示，不会强行叠加。
- 输出文件名使用“草稿覆盖值 + 当前建议名”两个来源：素材更换时丢弃草稿，输入时写入草稿，避免用 effect 镜像派生状态。
- 内置示例素材位于 `src/assets/examples/`，来自任务提供的示例文件夹。
- 字体随构建产物打包，运行时不请求外部网络。单文件程序里的字体经过子集化，只包含界面实际用到的字符（外加可打印 ASCII）。

## 许可

本项目基于 [MIT](LICENSE) 许可证开源。
