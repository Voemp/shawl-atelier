# 官方披风与发行顺序

截至 2026-12-27，披肩铺收录 34 件官方披风，其中 30 件已登记发放日期，4 件待确认。范围包括普通玩家通过购买、登录游戏或参加公开活动能获得的披风，也保留已结束活动的奖励。不收录员工专属、个人特赠、比赛获奖、翻译或其他社区贡献奖励，以及临时展示、测试用或绑定皮肤包的披风。试穿无需登录，也不会给账号发放披风。

新增披风的中文名参考[中文 Minecraft Wiki](https://zh.minecraft.wiki/w/披风)，已有系列保留原短名。Pan 指薄煎饼。[电影活动](https://www.minecraft.net/en-us/article/a-minecraft-movie-live-event)的 Home、Menace 和 Yearn 分别显示为家园、入侵和渴望。两件线下体验披风按活动简称显示，方便区分。

- **村民救援**对应 Minecraft Experience 披风，来自 [Villager Rescue（拯救村民大行动）](https://zh.minecraft.wiki/w/Minecraft_Experience%3A_Villager_Rescue)。
- **月光小径**对应 Moonlight Trail 披风，沿用[线下体验的中文暂译](https://zh.minecraft.wiki/w/Minecraft_Experience%3A_Moonlight_Trail)。

[Snowball Showdown](https://www.minecraft.net/en-us/article/snowball-showdown) 活动时间为 2026-12-26 至 2027-01-02（太平洋时间）。三件队伍披风寒肩、冬翼、扑跃和冠军披风雪崩均可试穿。中文名为站内暂译，发放日期在确认后补录。

## 发行记录

[`released`](../src/core/official-capes.ts) 优先取玩家首次能在 Java 版取得披风的日期，基岩版独有的披风取该版发行日。按[分版本发行记录](https://minecraft.wiki/w/Cape#Cape_release_history)和 [capes.me](https://capes.me/cape-guide) 交叉核对。分批发放取首批，排除内测、创作者提前领取和单纯的预购资格。待发放的披风将 `released` 留为 `null`，按目录顺序放在末尾。表中月日与所在行同年。

| ID                | 短名            | 英文名与资料                                                               | 排序日期   | 获取方式与时间依据                                                                                                                                                                                       |
| ----------------- | --------------- | -------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minecon-2011`    | MINECON 2011    | [MineCon 2011](https://minecraft.wiki/w/MINECON_2011_Cape)                 | 2011-10-10 | MINECON 2011 参会者                                                                                                                                                                                      |
| `minecon-2012`    | MINECON 2012    | [MineCon 2012](https://minecraft.wiki/w/MINECON_2012_Cape)                 | 2012-11-24 | MINECON 2012 参会者                                                                                                                                                                                      |
| `minecon-2013`    | MINECON 2013    | [MineCon 2013](https://minecraft.wiki/w/MINECON_2013_Cape)                 | 2013-10-30 | MINECON 2013 参会者                                                                                                                                                                                      |
| `minecon-2015`    | MINECON 2015    | [MineCon 2015](https://minecraft.wiki/w/MINECON_2015_Cape)                 | 2015-07-09 | MINECON 2015 参会者                                                                                                                                                                                      |
| `minecon-2016`    | MINECON 2016    | [MineCon 2016](https://minecraft.wiki/w/MINECON_2016_Cape)                 | 2016-09-26 | MINECON 2016 参会者                                                                                                                                                                                      |
| `migrator`        | 迁徙者          | [Migrator](https://mcprofiles.me/capes/official/migrator)                  | 2021-07-09 | [账号迁移](https://www.minecraft.net/en-us/article/java-edition-moving-house)分批开放，[06-24 首批迁移，约 07-09 开始发披风](https://minecraft.wiki/w/Migrator_Cape)                                     |
| `vanilla`         | 香草            | [Vanilla](https://mcprofiles.me/capes/official/vanilla)                    | 2022-08-31 | [08-31 起自动发放](https://www.minecraft.net/en-us/article/introducing-vanilla-cape)，06-06 为资格分界日                                                                                                 |
| `progress-pride`  | 进步骄傲        | [Progress Pride](https://minecraft.wiki/w/Progress_Pride_Cape)             | 2023-08-01 | 基岩版独有，在市场限时领取                                                                                                                                                                               |
| `sakura`          | 樱花            | [Cherry Blossom](https://mcprofiles.me/capes/official/cherry-blossom)      | 2023-10-26 | [10-13 投票开启](https://www.minecraft.net/en-us/article/minecraft-live-2023-announcement)，[基岩版先领](https://minecraft.wiki/w/Cherry_Blossom_Cape)                                                   |
| `creeper`         | 15周年          | [15th Anniversary](https://mcprofiles.me/capes/official/15th-anniversary)  | 2024-05-17 | [05-17 官网开放领取](https://www.minecraft.net/en-us/article/the-15th-anniversary-cape)                                                                                                                  |
| `twitch`          | 紫心            | [Purple Heart](https://mcprofiles.me/capes/official/purple-heart)          | 2024-07-01 | [05-15 Twitch 开始发码](https://www.minecraft.net/en-us/article/anniversary-stream-rewards)                                                                                                              |
| `tiktok`          | 追随者          | [Follower’s](https://mcprofiles.me/capes/official/followers)               | 2024-07-01 | [05-18 TikTok 开始发码](https://www.minecraft.net/en-us/article/anniversary-stream-rewards)                                                                                                              |
| `mcc`             | MC Championship | [MCC 15th Year](https://mcprofiles.me/capes/official/mcc-15th-year)        | 2024-08-05 | [07-22 开服](https://www.minecraft.net/en-us/article/mcc-x-minecraft-the-ender-cup-almost-here)，[07-28 基岩版可完成全部挑战](https://minecraft.wiki/w/MCC_15th_Year_Cape)                               |
| `villager-rescue` | 村民救援        | [Minecraft Experience](https://minecraft.wiki/w/Minecraft_Experience_Cape) | 2024-10-23 | [村民救援线下体验](https://www.minecraft.net/en-us/article/minecraft-experience-is-open-for-adventure)于 10-18 开放，Java 版稍后发放                                                                     |
| `eyeblossom`      | 眼眸花          | [Mojang Office](https://mcprofiles.me/capes/official/mojang-office)        | 2024-12-13 | [12-09 开服](https://www.minecraft.net/en-us/article/eerie-mojang-office-party)，[12-13 开放第 5 个挑战](https://minecraft.wiki/w/Mojang_Office_Cape)                                                    |
| `home`            | 家园            | [Home](https://minecraft.wiki/w/Home_Cape)                                 | 2025-03-18 | [电影联动](https://www.minecraft.net/en-us/article/a-minecraft-movie-live-event)，观看 Twitch 直播                                                                                                       |
| `menace`          | 入侵            | [Menace](https://minecraft.wiki/w/Menace_Cape)                             | 2025-03-18 | [电影联动](https://www.minecraft.net/en-us/article/a-minecraft-movie-live-event)，观看 TikTok 直播                                                                                                       |
| `yearn`           | 渴望            | [Yearn](https://minecraft.wiki/w/Yearn_Cape)                               | 2025-04-02 | 电影活动第六项挑战 04-02 已可完成，04-04 正式开放                                                                                                                                                        |
| `common`          | 普通            | [Common](https://minecraft.wiki/w/Common_Cape)                             | 2025-05-06 | 活动期内登录基岩版领取                                                                                                                                                                                   |
| `founders`        | 创始人          | [Founder’s](https://minecraft.wiki/w/Founder%27s_Cape)                     | 2025-05-08 | 基岩版 2019 年先行发放，之后同步至 Java 版                                                                                                                                                               |
| `pan`             | 薄煎饼          | [Pan](https://minecraft.wiki/w/Pan_Cape)                                   | 2025-05-08 | 基岩版 2020 年先行发放，之后同步至 Java 版                                                                                                                                                               |
| `copper`          | 铜              | [Copper](https://mcprofiles.me/capes/official/copper)                      | 2025-10-15 | [10-13 可领码或在基岩版解锁](https://www.minecraft.net/en-us/article/the-copper-cape-quest-is-almost-over)，[Java 延后两天](https://minecraft.wiki/w/Copper_Cape)                                        |
| `zombie-horse`    | 僵尸马          | [Zombie Horse](https://mcprofiles.me/capes/official/zombie-horse)          | 2025-12-18 | [12-12 至 12-15 达成挑战](https://www.minecraft.net/en-us/article/mounts-of-mayhem-challenges)，[12-18 起两版发放](https://minecraft.wiki/w/Zombie_Horse_Cape)                                           |
| `moonlight-trail` | 月光小径        | [Moonlight Trail](https://minecraft.wiki/w/Moonlight_Trail_Cape)           | 2026-05-27 | [月光小径线下体验](https://zh.minecraft.wiki/w/Minecraft_Experience%3A_Moonlight_Trail)于 05-15 开放，Java 版稍后发放                                                                                    |
| `crafter`         | 工匠            | [Crafter](https://minecraft.wiki/w/Crafter_Cape)                           | 2026-05-30 | [鹿特丹 TwitchCon 线下活动](https://www.minecraft.net/en-us/article/join-minecraft-at-twitchcon)，与直播发放的建造者不同                                                                                 |
| `builder`         | 建造者          | [Builder](https://mcprofiles.me/capes/official/builder)                    | 2026-05-30 | [05-30 直播发码](https://www.minecraft.net/en-us/article/minecraft-movie-build-challenge)                                                                                                                |
| `aurora`          | 曙光            | [Aurora](https://mcprofiles.me/capes/official/aurora)                      | 2026-09-29 | [09-29 直播发码](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-capes-promos)                                                                                                             |
| `hero`            | 英雄            | [Hero](https://mcprofiles.me/capes/official/hero)                          | 2026-09-29 | [08-27 公布](https://minecraft.wiki/w/Hero_Cape)，[玩过《地下城》一代的玩家 09-29 起登录二代领取](https://www.minecraft.net/en-us/about-dungeons-ii)                                                     |
| `twisted`         | 扭曲            | [Twisted](https://mcprofiles.me/capes/official/twisted)                    | 2026-09-29 | [预购条款列 06-06 至 09-28](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-date-announce)，[09-29 起登录二代](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-capes-promos) |
| `snow-golem`      | 雪傀儡          | [Snow Golem](https://mcprofiles.me/capes/official/snow-golem)              | 2026-12-01 | [12-01 起在《地下城 II》兑换](https://www.minecraft.net/en-us/article/the-humblers-awaken)                                                                                                               |
| `cold-shoulder`   | 寒肩            | [Cold Shoulder](https://namemc.com/cape/7da3425a5c89a94f)                  | 待发放     | Snowball Showdown                                                                                                                                                                                        |
| `winter-wings`    | 冬翼            | [Winter Wings](https://namemc.com/cape/876b8183778be6cf)                   | 待发放     | Snowball Showdown                                                                                                                                                                                        |
| `pounce`          | 扑跃            | [Pounce](https://namemc.com/cape/6f6cd36fd1dd02de)                         | 待发放     | Snowball Showdown                                                                                                                                                                                        |
| `avalanche`       | 雪崩            | [Avalanche](https://www.minecraft.net/en-us/article/snowball-showdown)     | 待发放     | Snowball Showdown 冠军披风                                                                                                                                                                               |

## 同日顺序

- **2024-07-01** [紫心](https://minecraft.wiki/w/Purple_Heart_Cape)和[追随者](https://minecraft.wiki/w/Follower%27s_Cape)同日开始在 Java 版发放，日内先后未知，按领码日排序。[官网](https://www.minecraft.net/en-us/article/anniversary-stream-rewards)的 07-08 是预计最迟日期。按 Java 版发行日排 **15周年 → 紫心 → 追随者**，按首次公开领取排 **紫心 → 15周年 → 追随者**。
- **2025-03-18、2025-05-08、2026-05-30** 同日先后没有可靠记录。家园与入侵、创始人与薄煎饼、工匠与建造者均沿用 Wiki 发行表的顺序。
- **2026-09-29** 排 **曙光 → 英雄 → 扭曲**。
  - [官网](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-capes-promos)写曙光活动于 9:00 AM PST 开始，[Wiki](https://minecraft.wiki/w/Aurora_Cape) 记为 07:00 UTC。采用实际穿戴记录判断先后。[MCProfiles](https://mcprofiles.me/capes/official/aurora) 在 07:24 UTC 已记录到穿戴者，早于[二代公开发售](https://store.playstation.com/en-us/concept/10008220/)的 08:00 UTC。
  - [英雄](https://minecraft.wiki/w/Hero_Cape)和[扭曲](https://minecraft.wiki/w/Twisted_Cape)均需登录二代。09-22 仅向部分创作者提前发放。两款公开发放的先后无法证实，沿用官方介绍顺序。

## 本地披风精灵图

[原图目录](../src/assets/capes/source)按英文名保存 64×32 PNG。Java 版披风沿用 [NameMC](https://namemc.com/capes) 的拼写。原有 29 件 Java 版披风来自 Mojang 纹理服务器，基岩版独有的 [Progress Pride](https://minecraft.wiki/w/Progress_Pride_Cape#Textures) 使用 Minecraft Wiki 收录的第 4 版贴图。四件 Snowball Showdown 披风使用随设计提供的原图。

运行 `pnpm capes`，按 [披风目录](../src/core/official-capes.ts)顺序将原图从左到右、从上到下排成两列，生成[精灵图](../src/assets/capes/official-capes.png)。当前 34 张原图排满 17 行，尺寸为 128×544。更新目录顺序、名称或原图后重新生成，再运行 `pnpm verify`。[离线测试](../tests/official-capes.test.ts)核对文件名、发放日期、原图 SHA-256 和每格的全部 RGBA 像素。

生产构建只发布带内容哈希的精灵图。图库从每格的 (1, 1) 取 10×16 外侧图案，试穿台使用完整的 64×32 贴图预览披风和鞘翅。加载失败时图库保留系列纹样，在试穿台重试成功后补绘缩略图。皮肤合成和导出独立于背部装备。

## 本地披肩核对

- `Twisted` 宽臂和细臂款的可见颜色都与扭曲吻合，和[电影活动的 Menace](https://www.minecraft.net/en-us/article/a-minecraft-movie-live-event) 没有相同的可见颜色。`Builder` 的倒置铁镐与 [Builder](https://minecraft.wiki/w/Builder_Cape) 一致，[Crafter](https://minecraft.wiki/w/Crafter_Cape) 的铁镐方向相反。
- `Hero` 保留红金配色，`SakuraCape` 的粉色整体较暗。两款披肩上可见像素的 RGB 值都与各自的官方原图不同。64×64 披肩叠加到皮肤上，官方原图仅用于预览披风和鞘翅。
- Cold Shoulder 配雪松、霜眠，Winter Wings 配冰羽、萤翼，Pounce 配绯绒、白尾。六款均提供粗壮和纤细臂型。肩顶和上臂的原有花纹移到内层，外层对应位置留空，领扣、羽片和绒边在外层凸起。斜侧面可看清两层交界。
- Avalanche 配霜冠和金穗，两款均为双层披肩，提供粗壮和纤细版。霜冠的冰晶王冠叠在头部外层，随皮肤一起导出。金穗的围领斜搭在胸前，保留原皮肤的发型和头饰。
