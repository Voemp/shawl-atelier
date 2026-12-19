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
  brand.ts         页面与字体构建共用的标题和英文装饰文案
  styles.css       Tailwind 入口、主题变量与自定义 utility
  core/            合成、素材校验、文件名、示例清单
  lib/             PNG 编解码、素材解析、下载与画布工具
  hooks/           createDropTarget 拖放行为
  components/      UI 封装、3D 试穿、贴图检视、导出面板和图标
  assets/examples/ 内置示例 PNG
scripts/
  subset-fonts.ts  Vite 生产构建的字体子集化插件
  subset-font.d.ts subset-font 类型声明
tests/
  core.test.ts     合成、校验、文件名和 PNG 读写测试
  dist.test.ts     构建产物引用、缓存文件名和字体测试
  fixtures/        三份参考成品
docs/              文档和预览图
public/            站点图标
```

`dist/` 是静态发布目录。完整命令见[本地开发](development.md)，托管设置见[静态发布](../README.md#静态发布)。

## 工具配置

- [oxlint.config.ts](../oxlint.config.ts) 同时开启 `typeAware` 和 `typeCheck`。[Oxlint](https://oxc.rs/docs/guide/usage/linter/type-aware) 自动使用 tsrs 提供的 `tsrs-lint`，一次运行即可检查类型感知规则并报告 TypeScript 错误。被 Oxlint 忽略的文件不参与类型检查。
- [oxfmt.config.ts](../oxfmt.config.ts) 设置单引号、无分号和导入分组。两份配置均由各自的 `defineConfig` 提供类型提示。
- [tsconfig.json](../tsconfig.json) 引用两个项目。`tsconfig.app.json` 负责浏览器源码与 Solid JSX，`tsconfig.node.json` 负责工具配置、脚本和测试。

## 数据与隐私

PNG 解析、合成和导出均在客户端完成。3D 预览直接读取本地合成的贴图。页面只需获取站点静态资源，不上传用户文件。
