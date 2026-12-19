# 官方披风与发行顺序

[`released`](../src/core/official-capes.ts) 取普通玩家首次能在 Java 版取得披风的日期，按[分版本发行记录](https://minecraft.wiki/w/Cape)和 [capes.me](https://capes.me/) 交叉核对。分批发放取首批，排除内测、创作者提前领取和单纯的预购资格。表中月日与所在行同年，沿用来源日期。

英文名链接到 MCProfiles 的纹理索引。同一系列的缩略图、披风和鞘翅共用一张 64×32 的官方衣装纹理。浏览器从 `texture` 指向的 Mojang 服务器直接读取 PNG，网站不打包或转发原图。官方服务器不可用时，选择器保留系列配色和纹样，试穿台可重试，皮肤合成和导出仍在本机完成。

常规测试离线核对发放日期、来源域名和顺序。更新目录时，设置环境变量 `CHECK_CAPES=1` 再运行 `pnpm test`。[联网测试](../tests/official-capes.test.ts)核对每张原图的跨域响应、尺寸和 SHA-256，并分别检查披风背面和鞘翅翼面是否有可见像素。部分纹理 ID 与文件 SHA-256 不同，请以下载到的原始字节为准。

| ID             | 短名            | 纹理索引                                                                  | Java 首发  | 公开活动与首次可领时间                                                                                                                                                                                   |
| -------------- | --------------- | ------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrator`     | 迁徙者          | [Migrator](https://mcprofiles.me/capes/official/migrator)                 | 2021-07-09 | [账号迁移](https://www.minecraft.net/en-us/article/java-edition-moving-house)分批开放，[06-24 首批迁移，约 07-09 开始发披风](https://minecraft.wiki/w/Migrator_Cape)                                     |
| `vanilla`      | 香草            | [Vanilla](https://mcprofiles.me/capes/official/vanilla)                   | 2022-08-31 | [08-31 起自动发放](https://www.minecraft.net/en-us/article/introducing-vanilla-cape)，06-06 为资格分界日                                                                                                 |
| `sakura`       | 樱花            | [Cherry Blossom](https://mcprofiles.me/capes/official/cherry-blossom)     | 2023-10-26 | [10-13 投票开启](https://www.minecraft.net/en-us/article/minecraft-live-2023-announcement)，[基岩版先领](https://minecraft.wiki/w/Cherry_Blossom_Cape)                                                   |
| `creeper`      | 15周年          | [15th Anniversary](https://mcprofiles.me/capes/official/15th-anniversary) | 2024-05-17 | [05-17 官网开放领取](https://www.minecraft.net/en-us/article/the-15th-anniversary-cape)                                                                                                                  |
| `twitch`       | 紫心            | [Purple Heart](https://mcprofiles.me/capes/official/purple-heart)         | 2024-07-01 | [05-15 Twitch 开始发码](https://www.minecraft.net/en-us/article/anniversary-stream-rewards)                                                                                                              |
| `tiktok`       | 追随者          | [Follower’s](https://mcprofiles.me/capes/official/followers)              | 2024-07-01 | [05-18 TikTok 开始发码](https://www.minecraft.net/en-us/article/anniversary-stream-rewards)                                                                                                              |
| `mcc`          | MC Championship | [MCC 15th Year](https://mcprofiles.me/capes/official/mcc-15th-year)       | 2024-08-05 | [07-22 开服](https://www.minecraft.net/en-us/article/mcc-x-minecraft-the-ender-cup-almost-here)，[07-28 基岩版可完成全部挑战](https://minecraft.wiki/w/MCC_15th_Year_Cape)                               |
| `eyeblossom`   | 眼眸花          | [Mojang Office](https://mcprofiles.me/capes/official/mojang-office)       | 2024-12-13 | [12-09 开服](https://www.minecraft.net/en-us/article/eerie-mojang-office-party)，[12-13 开放第 5 个挑战](https://minecraft.wiki/w/Mojang_Office_Cape)                                                    |
| `copper`       | 铜              | [Copper](https://mcprofiles.me/capes/official/copper)                     | 2025-10-15 | [10-13 可领码或在基岩版解锁](https://www.minecraft.net/en-us/article/the-copper-cape-quest-is-almost-over)，[Java 延后两天](https://minecraft.wiki/w/Copper_Cape)                                        |
| `zombie-horse` | 僵尸马          | [Zombie Horse](https://mcprofiles.me/capes/official/zombie-horse)         | 2025-12-18 | [12-12 至 12-15 达成挑战](https://www.minecraft.net/en-us/article/mounts-of-mayhem-challenges)，[12-18 起两版发放](https://minecraft.wiki/w/Zombie_Horse_Cape)                                           |
| `builder`      | 建造者          | [Builder](https://mcprofiles.me/capes/official/builder)                   | 2026-05-30 | [05-30 直播发码](https://www.minecraft.net/en-us/article/minecraft-movie-build-challenge)                                                                                                                |
| `aurora`       | 曙光            | [Aurora](https://mcprofiles.me/capes/official/aurora)                     | 2026-09-29 | [09-29 直播发码](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-capes-promos)                                                                                                             |
| `hero`         | 英雄            | [Hero](https://mcprofiles.me/capes/official/hero)                         | 2026-09-29 | [08-27 公布](https://minecraft.wiki/w/Hero_Cape)，[玩过《地下城》一代的玩家 09-29 起登录二代领取](https://www.minecraft.net/en-us/about-dungeons-ii)                                                     |
| `twisted`      | 扭曲            | [Twisted](https://mcprofiles.me/capes/official/twisted)                   | 2026-09-29 | [预购条款列 06-06 至 09-28](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-date-announce)，[09-29 起登录二代](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-capes-promos) |
| `snow-golem`   | 雪傀儡          | [Snow Golem](https://mcprofiles.me/capes/official/snow-golem)             | 2026-12-01 | [12-01 起在《地下城 II》兑换](https://www.minecraft.net/en-us/article/the-humblers-awaken)                                                                                                               |

## 同日顺序

- **2024-07-01** [紫心](https://minecraft.wiki/w/Purple_Heart_Cape)和[追随者](https://minecraft.wiki/w/Follower%27s_Cape)同日开始在 Java 版发放，日内先后未知，按领码日排序。[官网](https://www.minecraft.net/en-us/article/anniversary-stream-rewards)的 07-08 是预计最迟日期。按 Java 首发排 **15周年 → 紫心 → 追随者**，按首次公开领取排 **紫心 → 15周年 → 追随者**。
- **2026-09-29** 排 **曙光 → 英雄 → 扭曲**。
  - [官网](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-capes-promos)写曙光活动于 9:00 AM PST 开始，[Wiki](https://minecraft.wiki/w/Aurora_Cape) 记为 07:00 UTC。采用实际穿戴记录判断先后。[MCProfiles](https://mcprofiles.me/capes/official/aurora) 在 07:24 UTC 已记录到穿戴者，早于[二代公开发售](https://store.playstation.com/en-us/concept/10008220/)的 08:00 UTC。
  - [英雄](https://minecraft.wiki/w/Hero_Cape)和[扭曲](https://minecraft.wiki/w/Twisted_Cape)均需登录二代。09-22 仅向部分创作者提前发放。两款公开发放的先后无法证实，沿用官方介绍顺序。

## 本地披肩核对

- `Twisted` 宽臂和细臂款的可见颜色都与扭曲吻合，和[电影活动的 Menace](https://www.minecraft.net/en-us/article/a-minecraft-movie-live-event) 没有相同的可见颜色。`Builder` 的倒置铁镐与 [Builder](https://minecraft.wiki/w/Builder_Cape) 一致，[Crafter](https://minecraft.wiki/w/Crafter_Cape) 的铁镐方向相反。
- `Hero` 保留红金配色，`SakuraCape` 的粉色整体较暗。两款披肩上可见像素的 RGB 值都与各自的官方原图不同。64×64 披肩叠加到皮肤上，官方原图仅用于预览披风和鞘翅。
