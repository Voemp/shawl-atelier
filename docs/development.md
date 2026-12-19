# 本地开发

推荐使用 Node.js 24。项目在 [package.json](../package.json) 中指定 pnpm 12.30.1，安装时使用仓库内的 `pnpm-lock.yaml`。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的地址，默认是 `http://localhost:5173/`。Vite 会监听源码变化并刷新页面。

## 检查和构建

| 命令                     | 作用                                                     |
| ------------------------ | -------------------------------------------------------- |
| `pnpm test core`         | 只运行核心测试，包括三份示例成品的逐像素比对，无需构建。 |
| `pnpm test core --watch` | 监听变化并重跑相关的核心测试。                           |
| `pnpm test`              | 用 Vitest 运行全部测试，包括对已有 `dist/` 的检查。      |
| `pnpm lint`              | 用 Oxlint 同时报告 lint 问题和 TypeScript 类型错误。     |
| `pnpm lint:fix`          | 应用可自动修复的 lint 建议。                             |
| `pnpm check`             | 依次运行 `pnpm lint` 和 `pnpm fmt:check`。               |
| `pnpm fmt`               | 用 Oxfmt 格式化代码和文档。                              |
| `pnpm fmt:check`         | 检查格式，不写入文件。                                   |
| `pnpm build`             | 用 Vite 裁剪字体并生成静态网站 `dist/`。                 |
| `pnpm preview`           | 在本机预览 `dist/`。                                     |
| `pnpm verify`            | 依次执行 `pnpm check`、`pnpm build` 和 `pnpm test`。     |

`pnpm test` 不会自动构建。首次构建前，产物测试会因缺少 `dist/` 而失败。改动字体、资源路径或构建配置后，用 `pnpm verify` 重新构建并核对资源引用、哈希文件名和字体声明。

## 字体与缓存

开发服务器直接加载 Fontsource 样式。生产构建时，[字体插件](../scripts/subset-fonts.ts) 从 `src/` 和 `index.html` 收集字符，为正文和等宽字体额外保留可打印 ASCII。文件名中缺少的字形由系统字体补齐。标题和英文装饰的文案集中在 [src/brand.ts](../src/brand.ts)，修改这些文字时更新该文件。

插件只保留用到的 WOFF2 分片，并把裁剪后的字体交给 Vite 内联或生成带哈希的文件名。[vercel.json](../vercel.json) 为 `/assets/` 下的文件设置了一年缓存。发布时保持 `dist/` 内容不变，避免在 `public/assets/` 放置固定文件名的资源。

## 提交检查

安装依赖时，项目的 `prepare` 脚本通过 `simple-git-hooks` 安装提交钩子。修改 [package.json](../package.json) 中的钩子命令后，运行 `pnpm run prepare` 更新本地钩子。

提交前，`pnpm exec lint-staged` 只处理匹配规则的暂存文件。

- JavaScript 和 TypeScript 文件先由 Oxfmt 格式化，再由 Oxlint 检查代码和类型。警告和错误都会阻止提交。
- JSON、JSONC、YAML、Markdown、CSS 和 HTML 文件只用 Oxfmt 格式化。

检查通过后，`lint-staged` 会将格式化结果重新暂存。提交钩子不运行测试。需要检查整个项目时运行 `pnpm verify`。

目录结构和工具配置见[参考文档](reference.md)。
