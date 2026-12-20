# 披肩目录与作者

每个系列对应一件官方披风。每个款式单独关联作者，即使两款披肩搭配同一件披风，署名也可以不同。粗壮和纤细是同一款的两种手臂版型。

## 原作者

下表按作品链接到作者主页。网站从 B 站实时读取昵称和头像。连接中断时，用户仍可点击作者主页链接。

| 作者主页                                                                          | 收录作品                                                                                                                        |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [樱花系带款作者 · B 站](https://space.bilibili.com/1752638200)                    | 樱花系带款（原有樱花披肩）                                                                                                      |
| [TornPaint · Planet Minecraft](https://www.planetminecraft.com/member/tornpaint/) | 樱花花瓣款，见[原作品页](https://www.planetminecraft.com/skin/skin-for-cherry-blossom-cape/)                                    |
| [迁徙者、香草等款式作者 · B 站](https://space.bilibili.com/170651403)             | 迁徙者三款、香草、15 周年长款（旧版）和外套、Twitch 短披肩和外套、TikTok 长披肩和外套                                           |
| [樱花白边款、MCC 等款式作者 · B 站](https://space.bilibili.com/373100342)         | 樱花白边款、15 周年短款、Twitch 紫心披肩、TikTok 短披肩、MCC 两款、眼眸花、铜、僵尸马、建造者、曙光两款、英雄、扭曲、雪傀儡两款 |

## 模型适配

[目录](../src/core/presets.ts)收录 15 个系列、28 款披肩，共 51 张原始图层。包括樱花白边款在内的 23 款均有作者提供的粗壮和纤细两版原图。樱花系带款和三款迁徙者只有粗壮原图，樱花花瓣款只有纤细原图。缺少的版型或未能载入的单个版型由[手臂贴图转换](../src/core/arms.ts)在浏览器里生成，界面会标注“粗壮适配”或“纤细适配”。

适配只调整双臂的基础层和外层，默认保留贴近身体的边缘。樱花花瓣款在 `STYLES` 中配置了 `armLayout: 'petals'`。从纤细版适配到粗壮版时，外层补透明列，左肩基础层用邻近的粉色布料填空，保留花瓣和叶片的形状。作者原图不变。

樱花系带款和花瓣款经过版型往返转换均可恢复原始像素。[樱花系带款的纤细版 PNG](../tests/fixtures/SakuraCape.slim.png)是从试穿台导出的透明图层，作为回归测试样本保留。署名沿用原作者，纤细版由披肩铺适配。

## 新增款式

1. 确认素材的使用范围和作者主页。已有作者直接复用 [`authors.ts`](../src/core/authors.ts) 中的标识。新增 B 站作者只需将其 UID 字符串加入 `AUTHOR_UIDS`，作者资料接口也使用这份名单。其他平台在 `EXTERNAL_AUTHORS` 登记署名、平台和主页。
2. 把透明 PNG 放进 [`src/assets/shawls/`](../src/assets/shawls/)。粗壮原版命名为 `<id>.png`，纤细原版命名为 `<id>.slim.png`。至少提供一种版型，文件名区分大小写。保留作者原件，自动生成的适配版不放进这个目录。
3. 在 [`presets.ts`](../src/core/presets.ts) 的 `STYLES` 对应系列中添加一条记录。`id` 是全站唯一的文件名前缀，`style` 是款式名，`author` 指向作者。每组第一款在选中该系列时默认载入，首次打开页面使用 `defaultGroup` 指定系列的第一款。
4. 在[目录测试](../tests/catalog.test.ts)中核对作者链接，更新[系列与款式基准](../tests/catalog-integrity.test.ts)，运行 `pnpm verify`。用两种模型查看肩部、手臂背面和贴图改动。

## 新增披风系列

1. 在 [`official-capes.ts`](../src/core/official-capes.ts) 中填写稳定的系列标识、`name`、Java 版首次公开发放日期 `released` 和官方 64×32 纹理地址 `texture`。卡片可另用 `tileName`，导出建议名仍取披风原名 `name` 和款式名 `style`。按日期排列，遇到同日发放时沿用配置顺序。
2. 在 `STYLES` 里添加该系列的款式，并在 [`stage-themes.ts`](../src/core/stage-themes.ts) 中配置同一标识的背景。用同一色系的三个浅色值和小幅像素纹样，保持人物轮廓清晰。`neutral` 留给自定义图层。
3. 在[披风记录](capes.md)中注明时间依据。在[纹理测试](../tests/official-capes.test.ts)中登记原始 PNG 的 SHA-256，并按记录中的步骤联网核验。
