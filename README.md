# 披肩铺

披肩铺是一个给 Minecraft 皮肤加披肩的网页工具。选好披肩后，你可以旋转 3D 模型，从不同角度查看角色行走或挥手时的效果。

下载的皮肤 PNG 已包含披肩图案，尺寸与原皮肤相同。图片只在本机浏览器中处理，不会上传。

![示例皮肤穿上樱花披肩后的 3D 预览和成品贴图](docs/preview.png)

## 使用方法

[在本机启动披肩铺](#本地开发)后，页面会载入示例皮肤和樱花披肩。

1. 在**皮肤**栏点击**更换**，或直接拖入自己的皮肤 PNG。
2. 在**示例披肩**中选一款，或把自制的透明底 PNG 拖到**披肩图层**栏。
3. 在 **3D 试穿**中切换**原皮肤**和**成品**。要对比像素，在**贴图检视**中选择**改动**。
4. 在**导出皮肤**中确认文件名，点击**下载皮肤 PNG**。

在**贴图检视**中，指向或点按贴图可查看像素坐标、颜色和不透明度。用 Tab 键聚焦贴图后，按方向键逐像素移动，按 Esc 清除读数。

## 本地开发

项目用 Solid 和 TypeScript 编写，由 Vite 构建。推荐使用 Node.js 26.15.1 LTS 和 pnpm 12.30.1。

```sh
git clone --config core.autocrlf=false https://github.com/Voemp/shawl-atelier.git
cd shawl-atelier
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址，默认是 `http://localhost:5173/`。

提交前运行 `pnpm verify`，检查代码、类型和格式，构建网站并运行全部测试。

## 许可证

项目代码采用 [MIT 许可证](LICENSE)。
