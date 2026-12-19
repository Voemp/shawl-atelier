# shawl-atelier

披肩铺是一个给 Minecraft 皮肤叠加披肩图层的网页工具。它按像素合成皮肤和披肩图层，并导出可直接使用的 64×64 皮肤 PNG。

![披肩铺界面预览](docs/preview.png)

## 功能

- 载入 64×64 的皮肤和披肩图层。皮肤和披肩也可以是 64 的整数倍正方形贴图，最大 1024×1024。
- 使用内置示例皮肤 `Skin_Squint.png` 和 7 款披肩，也可以选择本机的 PNG。
- 在 3D 预览里对比原皮肤和成品，并切换正面、背面和侧面。预览支持静态、行走和挥手三种动作，可以拖动旋转，也可以用滚轮缩放。
- 在贴图检视里查看成品、原皮肤、披肩和改动四个图层。鼠标指向画布时，可以读取像素坐标、颜色和透明度。
- 调整输出文件名并下载皮肤 PNG。输出文件名会自动清理非法字符和重复的 `.png` 后缀。

## 合成方式

披肩图层与皮肤使用同一套像素坐标，合成逐像素进行。披肩像素透明时保留皮肤像素，不透明时覆盖皮肤像素，半透明时按 source-over 混合。披肩与皮肤尺寸不同时，先把披肩按最近邻放大到皮肤尺寸，再执行合成。

示例文件用于核对合成结果。`Skin_Squint.png` 与 `SakuraCape.png` 的合成结果和 `Skin_SakuraCape.png` 的全部 4096 个像素一致，其中 151 个披肩像素被应用并发生改动。`VanillaCape.png` 和 `TikTokCape.png` 的结果也与对应参考成品逐像素一致。

像素规则、素材校验和文件名处理见[合成与校验参考](docs/reference.md)。

## 文件处理

PNG 的读取、合成、3D 试穿和导出都在浏览器内完成。皮肤和披肩不会上传。字体和内置示例随网站一起发布，无需请求第三方服务。

界面用 Solid、Vercel UI SDK 和 Tailwind CSS 编写，由 Vite 构建。项目用 pnpm 管理依赖，Vitest 运行测试，Oxlint 集成 tsrs 检查代码和类型，Oxfmt 负责格式化。

## 开始使用

推荐使用 Node.js 26.15.1 LTS 和 pnpm 12.30.1。

```powershell
pnpm install
pnpm dev
```

打开终端显示的本地地址，默认是 `http://localhost:5173/`。安装依赖时会通过 `simple-git-hooks` 安装提交钩子，只检查暂存文件。

首次构建前可以用 `pnpm test core` 运行核心测试。直接运行 `pnpm test` 还会检查已有的 `dist/`，需要先构建网站。

## 静态发布

在项目根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build
```

发布 `dist/` 的全部内容。用 `pnpm preview` 在本机预览。需要完整验证时，运行 `pnpm verify`，依次检查代码和格式、构建网站、运行全部测试。

### 部署到 Vercel

个人非商业项目可使用免费的 [Vercel Hobby](https://vercel.com/docs/plans/hobby)。在 Vercel 导入仓库时，保留仓库根目录，选择 Node.js 24，并设置项目环境变量 [`ENABLE_EXPERIMENTAL_COREPACK=1`](https://vercel.com/docs/builds/configure-a-build#corepack)，让构建使用 [package.json](package.json) 指定的 pnpm 版本。

[vercel.json](vercel.json) 已指定构建命令 `pnpm run build` 和发布目录 `dist`。只有 `/assets/` 下带内容哈希的文件使用一年缓存，首页和站点图标沿用平台默认策略。

## 开发文档

- [本地开发与提交检查](docs/development.md) 涵盖开发服务器、字体裁剪和构建验证。
- [参考文档](docs/reference.md) 说明合成规则、素材校验、目录结构和工具配置。

## 许可

项目代码使用 [MIT](LICENSE) 许可证。构建时会将四组字体各自的许可文件复制到 `dist/licenses/`。
