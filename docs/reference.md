# 参考

本页列出披肩铺的合成规则、素材校验、输出文件名、目录结构和工具配置。

## 合成规则

披肩图层与皮肤的像素坐标一一对应。合成时逐个处理像素。

| 披肩像素        | 合成结果                |
| --------------- | ----------------------- |
| alpha = 0       | 保留皮肤像素            |
| alpha = 255     | 用披肩像素覆盖皮肤像素  |
| 0 < alpha < 255 | 按 source-over 规则混合 |

披肩尺寸与皮肤不同时，先用最近邻算法把披肩放大到皮肤尺寸。统计结果包含尺寸、叠加像素数、不透明像素数、半透明像素数、改动像素数和改动覆盖率。

## 素材校验

皮肤文件必须是正方形，边长是 64 的整数倍，范围从 64 到 1024。

披肩图层也要满足同样的尺寸要求。披肩图层如果宽是高的 2 倍，会被识别为原版披肩材质并拒绝。披肩图层还要包含至少一个非全透明像素。

文件不是 PNG、已经损坏或无法读取时，界面会给出中文提示。上传失败时会保留上一个有效文件。

## 输出文件名

默认建议名由皮肤文件名和披肩文件名生成。皮肤文件名以 `Skin_` 或 `Skin-` 开头时，保留这个前缀，再接上披肩文件名去掉 `.png` 的部分。其它情况去掉两个文件的 `.png` 后缀，用 `_` 连接。

下载前会清理文件名：去掉结尾的 `.png`，删除匹配 `[<>:"/\\|?*\u0000-\u001f]` 的字符，把连续空白替换成一个空格，去掉末尾的点和空格，最长保留 96 个字符。清理结果为空时回退到默认建议名。

## 内置素材

内置皮肤是 `Skin_Squint.png`。内置披肩的文件名是 `SakuraCape.png`、`VanillaCape.png`、`MigratorCape.png`、`MCChampionship.png`、`15YearCreeperCape.png`、`TikTokCape.png` 和 `TwitchCape.png`。

参考成品位于 `tests/fixtures/`，对应 Sakura、Vanilla 和 TikTok 三款披肩。

## 目录结构

```text
src/
  App.tsx          工作区状态与流程编排
  main.tsx         应用入口和样式导入
  styles.css       Tailwind 入口、主题变量与自定义 utility
  core/            合成、素材校验、文件名、示例清单
  lib/             PNG 编解码、素材解析、下载与画布工具
  hooks/           createDropTarget 拖放行为
  components/      UI 封装、3D 试穿、贴图检视、导出面板和图标
  assets/examples/ 内置示例 PNG
scripts/
  compile.ts                        构建前端、优化资源并编译单文件程序
  compile-native.ts                 压缩资源、生成索引和版本信息，调用 Zig
  build.zig                         原生启动器的编译配置
  launcher.zig                      单文件程序的本机静态服务和启动参数
  optimize-assets.ts                字体子集化和资源裁剪
  server-config.ts                  两种启动器共用的端口、探测路径和帮助文案
  compile-server.ts                 Bun 打包方式的内置静态服务器
  subset-font.d.ts                  subset-font 类型声明
  virtual-embedded-assets.d.ts      虚拟资源模块类型声明
tests/
  core.test.ts                      合成、校验、文件名和 PNG 读写测试
  compile.ts                        本机单文件程序的体积和运行检查
  fixtures/                         三份参考成品
docs/                               文档和预览图
public/                             favicon
```

`dist/`、`release/`、`.bun-cache/` 和 `node_modules/` 是生成目录，不纳入版本库。

## 脚本

| 脚本           | 命令                                                                                                                     | 作用                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `dev`          | `vite`                                                                                                                   | 启动开发服务器                               |
| `build`        | `bun check --no-script && vite build`                                                                                    | 类型检查并构建前端                           |
| `compile`      | `bun run scripts/compile.ts`                                                                                             | 编译单文件可执行程序                         |
| `preview`      | `vite preview`                                                                                                           | 预览构建产物                                 |
| `check`        | `bun check --no-script`                                                                                                  | 类型检查                                     |
| `lint`         | `bun lint --no-script`                                                                                                   | 运行 lint                                    |
| `lint:fix`     | `bun lint --no-script --fix`                                                                                             | 运行 lint 并自动修复                         |
| `fmt`          | `bun fmt --no-script`                                                                                                    | 格式化代码                                   |
| `fmt:check`    | `bun fmt --no-script --check`                                                                                            | 检查格式                                     |
| `test`         | `bun test`                                                                                                               | 运行测试                                     |
| `test:compile` | `bun run compile && bun run tests/compile.ts`                                                                            | 构建并验证本机单文件程序                     |
| `test:watch`   | `bun test --watch`                                                                                                       | 监听文件变化并重跑测试                       |
| `precommit`    | `bun fmt --no-script --staged && bun lint --no-script --staged --deny-warnings && bun check --no-script && bun run test` | 提交前检查                                   |
| `verify`       | `bun run fmt:check && bun run lint && bun run check && bun run test && bun run build`                                    | 依次运行格式检查、lint、类型检查、测试和构建 |
| `prepare`      | `simple-git-hooks`                                                                                                       | 安装 Git 提交钩子                            |

## 工具配置

`.oxlintrc.json` 开启 `typeAware`，类型由 `bun check` 提供。规则分类设置为 `correctness: error`、`suspicious: error` 和 `perf: warn`。启用的插件有 `eslint`、`typescript`、`unicorn`、`oxc`、`import`、`jsx-a11y` 和 `promise`。

除分类规则外，配置还启用 `eqeqeq`、`no-var`、`prefer-const`、`import/no-duplicates`、`import/no-mutable-exports`、`import/no-unassigned-import`、`promise/always-return`、`typescript/consistent-type-imports`、`typescript/no-explicit-any`、`typescript/no-floating-promises`、`typescript/no-misused-promises`、`typescript/await-thenable`、`typescript/switch-exhaustiveness-check` 和 `unicorn/prefer-node-protocol`。`no-console` 在 `src` 中允许 `warn` 和 `error`，在 `scripts` 和 `tests` 中关闭。`scripts` 和 `tests` 还关闭 `no-await-in-loop`。

`.oxfmtrc.json` 设置 `semi: false`、`singleQuote: true`，并使用 oxfmt 文档示例中的 `sortImports.groups`。这个分组顺序与 `eslint-plugin-perfectionist/sort-imports` 的默认顺序一致。其它格式选项使用 oxfmt 默认值。

两个配置都通过 `$schema` 指向 unpkg 上的官方 JSON Schema，地址不带版本号：

- `https://unpkg.com/oxlint/configuration_schema.json`
- `https://unpkg.com/oxfmt/configuration_schema.json`

项目不安装 `oxlint` 和 `oxfmt` 包。Bun 内置的 lint 和格式化工具直接读取这两个 JSON 文件。

`package.json` 中的 `simple-git-hooks.pre-commit` 配置为 `bun run precommit`。`bun install` 运行 `prepare` 脚本后，钩子写入 `.git/hooks/pre-commit`。

`tsconfig.json` 引用两个项目。`tsconfig.app.json` 包含 `src`，启用 `jsx: preserve`、`jsxImportSource: "@solidjs/web"` 和严格模式。`tsconfig.node.json` 包含 `vite.config.ts`、`scripts` 和 `tests`，并使用 `node` 与 `bun` 类型。

## 数据与隐私

PNG 解析、合成和导出都通过浏览器 API 和 `fast-png` 在客户端完成。页面不发送上传请求。单文件程序只在本机 `127.0.0.1` 上提供静态文件。
