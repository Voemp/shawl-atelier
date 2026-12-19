# 本地开发

按以下步骤启动开发服务器、运行检查和构建项目。

## 准备环境

安装 Bun 1.5.0 或更高版本。项目不依赖 Node.js 或 pnpm。

在项目根目录安装依赖：

```powershell
bun install
```

`prepare` 脚本会运行 `simple-git-hooks`，把提交钩子写入 `.git/hooks/pre-commit`。如果钩子丢失，运行 `bun run prepare` 重新安装。

## 启动开发服务器

```powershell
bun dev
```

打开终端显示的地址，默认是 `http://localhost:5173/`。Vite 会监听源码变化并刷新页面。

## 运行检查和构建

| 命令                   | 作用                                                            |
| ---------------------- | --------------------------------------------------------------- |
| `bun run test`         | 用 `bun test` 运行 15 项测试，包括与 3 份示例成品的逐像素比对。 |
| `bun run test:compile` | 打包本机单文件程序，检查体积、命令行、端口和全部内嵌资源。      |
| `bun run test:watch`   | 用 `bun test --watch` 监听文件变化并重跑测试。                  |
| `bun run check`        | 用 `bun check` 检查 `src`、`scripts`、`tests` 和配置文件。      |
| `bun run lint`         | 用 Bun 内置 lint 工具检查代码，读取 `.oxlintrc.json`。          |
| `bun run lint:fix`     | 运行 lint 并应用自动修复。                                      |
| `bun run fmt`          | 用 Bun 内置格式化工具处理代码，读取 `.oxfmtrc.json`。           |
| `bun run fmt:check`    | 检查格式，不修改文件。                                          |
| `bun run build`        | 先运行 `bun check`，再由 Vite 生成 `dist/`。                    |
| `bun run preview`      | 预览 `dist/` 中的构建产物。                                     |
| `bun run verify`       | 依次运行 `fmt:check`、`lint`、`check`、`test` 和 `build`。      |

## 提交检查

`.git/hooks/pre-commit` 执行 `bun run precommit`，依次完成以下步骤：

1. `bun fmt --staged` 格式化暂存文件，并把修改重新加入暂存区。
2. `bun lint --staged --deny-warnings` 检查暂存文件。出现 warning 也会让命令失败。
3. `bun check` 对整个项目做类型检查。
4. `bun run test` 运行测试。

任一步失败都会阻止提交。紧急情况下可以用 `git commit --no-verify` 跳过钩子，也可以设置环境变量 `SKIP_SIMPLE_GIT_HOOKS=1`。

## 修改工具配置

lint 规则在 `.oxlintrc.json` 中配置。启用 `typeAware` 后，Bun 使用 `bun check` 提供的类型信息，`no-floating-promises` 和 `await-thenable` 等规则会生效。配置中的 `overrides` 对 `scripts` 和 `tests` 关闭 `no-console` 与 `no-await-in-loop`。

格式化规则在 `.oxfmtrc.json` 中配置。当前设置使用单引号、不写分号，并按 oxfmt 文档示例的 `groups` 排序 import。

两个配置的 `$schema` 指向 unpkg 上不带版本号的官方 JSON Schema 地址，供编辑器补全和校验。Bun 内置的 lint 和格式化工具直接读取这两个 JSON 文件，项目不安装 `oxlint` 或 `oxfmt` 包。

完整命令和配置项见[参考文档](reference.md)。
