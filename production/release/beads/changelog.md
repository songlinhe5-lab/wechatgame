# 变更日志（Changelog）· 千面拼豆（beads）

> 遵循 `production/release/version-strategy.md §6`（Keep a Changelog 风格；`存档兼容性` 为强制段）与 `my-skills/wxgame-release-checklist/SKILL.md §3`。
> 面向对象分层：**玩家版**（玩家语言，无工程术语）/ **开发者版**（可追溯到工作项）。
> ⚠ 首发候选稿：发布/提审前按最新 release 产物 `version_label` 与 `games/beads/package.json` 现值回填具体 `1.0.x` 版本号（Q4=甲 / K-243：本批不改 `package.json`）；微信后台版本号以当次上传填写为准。

---

## [1.0.0-rc] - 2026-12-19

### 玩家版

【首发 · 千面拼豆】

■ 欢迎来到暖木工坊
- 点选同色整组珠子，一次归位填回棋盘，把打乱的图案拼回原样
- 普通关与每日挑战逐步解锁，通关攒豆币
- 珠面与台面垫随心装扮，把工坊布置成你喜欢的样子
- 镇店三花猫「咪豆」常驻工坊，每天摸摸它能领豆子
- 每日签到与备料单：领豆币、体力与当日小任务，还有每周宝箱
- 完成目标解锁手艺印章，收集工坊的专属印记
- 好友排行：和好友比比通关成绩（可选，不授权也能正常玩）
- 存档自动同步到云端，换设备也能接着拼
- 主界面入口按进度逐步开放，新号首启更清爽
- 装扮馆新增「珠面 / 台面垫 / 光效 / 道具」四页签，更多装扮与学徒成长可收集
- 新增毕业灵光、清色星尘与三条新音效，画面与动效更顺滑
- 开篇关卡顺序微调，前期节奏更自然；部分关卡名称与图案更准确

■ 一个说明
- 这是首发版本，目前不展示广告；玩法进度会完整保留，放心更新
- 遇到问题欢迎反馈（联系方式以后台公布为准）

感谢你玩《千面拼豆》！

### 开发者版

#### 新增 Added
- 核心玩法：拼豆错位归位（同色整组选中 → 同色空格批量填回，`games/beads/src/game/`）。
- 关卡与每日挑战：`CRAFT_STAMPS` 16 枚手艺印章（4 册 × 4，`tuning/daily-challenge.ts`）；每日挑战连胜/最佳分字段（`META_SAVE_VERSION = 3`，WXG-T-1190）。
- 装扮：5 款台面垫（`config/skins/registry.ts`）+ 8 款珠面（含 4 款匠艺珠面 `config/bead-styles/registry.ts`）；`ShopCatController` 咪豆 FSM 与每日首摸 +5 豆（`SHOP_CAT_PET_REWARD_COINS = 5`）。
- 每日备料单：`BeadsMeta.dailyPrep*` 9 字段 + 广告位守卫 `isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.dailyPrepSwap)`（`canSwapTaskAd=false` 时换任务热区不出现，WXG-T-1333）。
- 云同步：`BeadsCloudSyncController` 冷启 `boot.sync` + 30s 防抖 `doc.batchSave` + CRDT 合并（`mergeBeadsMeta`，`games/beads/src/game/cloud-sync.ts`）；远端熔断策略 `remoteConfig.cloudSync`（`full | readonly | disabled`）。
- 玩家昵称：设置页输入经云函数 `wechat.msgSecCheck` 校验（WXG-T-1265）；好友排行按需申请 `scope.WxFriendInteraction`。
- 发布工程：`preflight:wechat --scheme-a` 方案 A 无广告首发显式放行档（`tools/scripts/check-wechat-launch-preflight.mjs`，WXG-T-1338）；发布四件套与 `privacy-guide-draft.md` / 本变更日志 / `rollback-plan.md` 齐备。
- v4.6 进程与装扮波次（`WXG-T-1355/1357/1358/1360/1361/1362/1363`）：渐进开启（L01 新档首启收窄、入口随进度展开）、装扮馆 4 页签、程序化 `VfxTheme` 光效与 4 套托盘皮肤、S12 良工 9 折券、道具升级入口、毕业灵光，以及 3 条新音效（`sfx_powerup_hourglass` / `sfx_hourglass_thaw` / `sfx_apprentice_rankup`）。
- 内容品控守卫 `games/beads/tests/level-content-quality.test.ts`（`WXG-T-1417`）：23 章每章 9 关名唯一、207 关禁词零命中、A00 首章顺序与档位单调、`L00088` 守恒。

#### 变更 Changed
- 玩法口径统一为「同色整组归位」（原「一次摆一颗珠」表述作废）；简介口径统一（Q1=甲，见 `mini-program-intro.md`）。
- 发布档默认引擎分离（`games/beads/package.json` `cocosRelease.separateEngine: true`，WXG-T-583）；分包落码后主包 3165.4 KB / 总包 6132.1 KB（2026-12-19 实测，见 `release-checklist.md §1.2`）。
- RC2 封版基线（`WXG-T-1418`，2026-12-24）：release · 引擎分离构建 **v1.0.315**，主包 3521.9 KB（135 文件）/ 分包 textures 1576.3 KB + audio 1407.7 KB = 2984.0 KB / 总包 6505.9 KB；平台 `cli preview` 读数 TOTAL 6,595,986 B / main 3,541,036 B（旧 v1.0.313 主包 3519.7 KB / 总包 6503.7 KB 留档）。
- A00「初见集」首章槽位 3↔4 三源同换（`L00004↔L00003`，`WXG-T-1417` D2）：`arcs.ts` 零 diff，A00 九关墙序 `L1→L2→L4→L3→L5→…→L9`，档位单调 `[0,0,0,1,1,1,1,1,1]`。

#### 修复 Fixed
- 移除每 600 帧 `getPerformance()` 采样（`features/perf-sample-feature.ts` 整删，WXG-T-1269）；`[slotdbg]` 日志挂 `debugInfo`，生产零 `console` 写入（WXG-T-1130）。
- 版本标签发布产物剥「演示版」后缀并打实际 build 号（`version-label.mjs::stampReleaseLabel`）。
- `WXG-T-1416` 动效与渲染热路径 P0/P1（`ca001fdc8`）：E1 `cc.Label` 8px 分桶 + 节点缩放消逐帧 TTF 重光栅化；E2 生产 tint 臂缩放对齐；E3 `drawLiftBeadShadow` / `drawConfetti` / `drawFinishContent` / `drawTray` / `drawGrid` / `drawPowerupBand` 热路径堆分配清理；E4 `reduceMotion` 惯性守卫 + 匠艺 `.meta` UUID 回填 + 规格同步。
- `WXG-T-1417` 内容品控（`bf282574b`）：`L00052` 改「绿叶瓢虫」、`L00163` 改「彩纹陀螺」、`L00088` 改「彩窗钟楼」并去十字架轮廓（37×37 / 359 豆 / 6 色 / `'3'`=20 守恒，`pricing` 按 bot 实测回写）；`systems-index.md` 2 处滞后注记修正。

#### 移除 Removed
- `features/perf-sample-feature.ts`（线上性能上报未启用；首发不做，改走微信数据助手零代码基线，见 `release-checklist.md §6.1` P-4/P-5）。

#### 存档兼容性 Save Compatibility
- **结论：兼容（自动迁移，不丢档）**。
- 存档键：元存档 `wxgame.beads.meta.v1`（`META_SAVE_VERSION = 3`）；run 存档同族 `wxgame.beads.*`。
- 迁移链（`games/beads/src/game/meta-save-schema.ts::META_MIGRATIONS`）：v1→v2 补 `powerupFreeUsedWindow/Random/Tray` 三布尔；v2→v3 补 `dailyClearedDate/dailyStreak/dailyBestScore`；阶段 3 字段（咪豆 `cat*`、印章 `unlockedStampIds/unreadStampIds`、`weeklyChestClaims`、`dailyPrep*`）均为**扁平追加、不升版**，老档缺失由 `normalizeBeadsMeta` 回落默认值。
- **降级边界**（`packages/framework/src/core/save/save-manager.ts`）：若存档 `version > META_SAVE_VERSION`（旧包读到新档），`SaveManager.load()` 按设计重置为出厂档并标记 `wasReset` ⇒ 这是回滚的隐藏代价，预案见 `rollback-plan.md §4`。
- 云同步合并：`mergeBeadsMeta` 做字段级 CRDT（集合并集、每日计数按日取新/同日取大等），两端进度不覆盖互丢。
- 本次 v4.6 / `WXG-T-1416` / `WXG-T-1417` / RC2 发布**未升 `META_SAVE_VERSION`（仍为 3）**，新增字段均为扁平追加、由 `normalizeBeadsMeta` 缺省回落，结论保持**兼容（自动迁移，不丢档）**。

#### 已知问题 Known Issues
- 真机 RC 终验（`RC-01..RC-10`）未完成；软著 / 备案 / 隐私指引提审未闭 ⇒ 首发仍 `NO-GO`（`release-checklist.md §7`）。
- 云开发配额基线与 `remoteConfig.cloudSync` 热调演练需上线前按 `release-checklist.md §6.2` 复核。
