# TODO-MT-04：每日同图挑战 + 7 日连胜奖励 + 开放数据域好友榜 Spec

- **Feature**: `beads-mt-04-daily-challenge`
- **Task ID**: `WXG-T-1190`
- **Target**: `beads`（含 `packages/framework` 开放数据域 `'daily'` 扩展与 `games/beads/opendata/` 子域）
- **Orchestration Mode**: `跨域编排子包`（确定性每日玩法与一等模式隔离、Meta 存档 v2→v3 与云同步 CRDT、主菜单/弹窗/结算 UX、`ADR-0035` 开放数据域协议与子域、金样本与自动化门禁五域；零改动 `systems-index.md §3` 冻结常量）
- **Base Commit**: `6180e3ddf00a8c7dc10c6b889b8829cac1bf14b1`
- **用户拍板（2026-12-06）**：
  - **Q1 = A**：全员每日同图挑战（零门槛 + 本地日期键 `YYYY-M-D` + FNV-1a 32 位哈希从 `tier ≤ 2` 池选全员同图，防连日重复；免体力不限次，固定 1★ 标准时钟，当日首通领奖、同日可刷高分冲榜；与主线进度/星级/首通账/总榜/LV-04/崩溃快照/回放严格隔离）。
  - **Q2 = A**：主菜单 CTA 右侧「展厅」正上方叠放纸钮「每日」（`x=586, y=ctaBox.y+96, 140×88`，间距 `8px`，零新切图、未完成带红点）；主菜单动作白名单 `10→11`，干净锚官采重抓 5 个菜单底页态金样本并登记 `docs/architecture/ui-architecture-beads.md §12`。
  - **Q3 = A**：每日首通发 `30` 豆，7 日周期第 `3` 天额外 `+30` 豆、第 `7` 天额外 `+80` 豆（第 8 天回滚下一轮，断签清零，同日不重发）；落 `BeadsMeta` v2→v3（+ `META_MIGRATIONS[2]` + `cloud-sync.ts` CRDT 合并），奖励常量属非冻结 playtest 调参位，零改动 `§3`。
  - **Q4 = A**：扩展 `RankBoard` / `RANK_BOARDS` 新增 `'daily'`（`check-core-contracts.mjs --freeze --approve-rfc=ADR-0035` + `pnpm run opendata:protocol`）；微信驱动单键 `beads_daily_score = "<dateKey>:<score>"`，子域按日过滤天然跨天清零；`RankPanel` 支持「总榜 / 今日挑战」双 Tab 切换；真机项按 `ADR-0035 §5.3` 标待真机复验。
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §4.3 & Track E TODO-MT-04`
  - `games/beads/design/proposals/daily-challenge.md`（确定性选图、防连日重复与跨午夜快照）
  - `docs/architecture/adr/ADR-0035-minigame-open-data-domain-friend-leaderboard.md §3.1 / §5.2 / §5.3`
  - `games/beads/design/gdd/systems-index.md §3.6 / §3.7 / §3.14`（本单零改动）
  - `docs/architecture/control-manifest.md §0 / §2 / §3 / §5 / §20`
  - 教训：`K-045` / `K-046` / `K-051` / `K-089` / `K-167` / `K-175` / `K-177` / `K-191` / `K-243` / `K-245`。

---

## 1. Why

补齐长线回访与好友轻比拼闭环：所有玩家每天零门槛同拼一张精选画作，累计 7 日连胜领豆并在 `ADR-0035` 今日好友榜比拼品质分，同时保持主线进度与经济零污染。

---

## 2. What Changes

- **开放数据域（Q4=A）**：`contracts/platform.ts`、`contracts.lock.json`、`core/opendata/protocol.ts`、`drivers/wechat.ts`、`opendata/src/{protocol.generated,rank-data,index}.ts` 扩展 `'daily'` 单键上报与按日过滤。
- **每日内核与配置（Q1/Q3=A）**：新增 `config/tuning/daily-challenge.ts` 与 `systems/daily-challenge.ts`；扩展 `tuning.ts`、`copy-tokens.ts`；升级 `meta-save-schema.ts`（v2→v3）、`meta-state.ts`、`cloud-sync.ts`。
- **一等 `'daily'` 模式与双 Tab 榜（Q1/Q4=A）**：扩展 `state.ts`、`beads-game-types.ts`、`beads-game.ts`、`beads-game/{snapshot-projection,control-map,panel-router,crash-snapshot-io}.ts`、`replay/recorder.ts`、`systems/{clear-panel,rank-panel}.ts`、`config/tuning/rank-panel.ts`、`view/{rank-view,play-page,view-model}.ts`。
- **主菜单入口与每日弹窗（Q2=A）**：新增 `view/daily-challenge-view.ts`；接入 `phase-route-binder.ts`、`view/{meta-types,meta-layout,meta-menu,meta-widgets,meta-view}.ts`、`beads-shell.ts`。
- **测试、镜像与金样本**：新增 `tests/daily-challenge.test.ts`，同步既有锁单测、`framework:sync` 镜像、干净锚 5 态金样本与 `ui-architecture-beads.md §12`。

---

## 3. 接口、数据与数值契约

> 严守零改动 `systems-index.md §3`、`SAVE_VERSION(7)` 与 `palette.ts`/`wood-palette.ts`（零裸 hex/rgba）。

### 3.1 开放数据域协议、驱动与子域（`Q4 = A`）

- `packages/framework/src/contracts/platform.ts` & `core/opendata/protocol.ts`:
  ```ts
  export type RankBoard = 'settle' | 'settle-total' | 'sprint' | 'daily';
  export const RANK_BOARDS = ['settle', 'settle-total', 'sprint', 'daily'] as const;
  ```
  合同锁走 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0035`；子域协议走 `pnpm run opendata:protocol`。
- `packages/framework/src/platform/minigame/drivers/wechat.ts`：`submitRankScore(board, key, score)` 在 `board === 'daily'` 时要求 `key` 非空且不含 `:`、`score` 为非负有限数（否则返回 `Promise.resolve(false)`），写单键 `{ key: 'beads_daily_score', value: `${key}:${Math.round(score)}` }`；`'settle-total'` 维持不变。
- `games/beads/opendata/src/rank-data.ts` & `index.ts`:
  - 导出 `DAILY_KV_KEY = 'beads_daily_score'` 与 `parseDailyFriendRows(result, dateKey): FriendRow[]`（严格拆为恰 1 个 `:` 的 `<date>:<nonNegInt>`，仅保留 `date === dateKey && dateKey !== ''`，其余静默跳过）。
  - `index.ts` 记录 `currentBoard` / `currentKey`（供 `rank:refresh` 复用）：`daily` 拉 `[DAILY_KV_KEY]` 走 `parseDailyFriendRows(res, currentKey)`；其余沿用 `[TOTAL_KV_KEY]` 与 `parseFriendRows`。

### 3.2 每日选图与 7 日连胜奖励（`Q1 = A`, `Q3 = A`）

- `games/beads/src/config/tuning/daily-challenge.ts`（非冻结调参位）：
  - `DAILY_POOL_MAX_TIER = 2`、`DAILY_CHALLENGE_BASE_COINS = 30`、`DAILY_STREAK_CYCLE_DAYS = 7`
  - `DAILY_STREAK_MILESTONES = [{ day: 3, bonusCoins: 30 }, { day: 7, bonusCoins: 80 }] as const`
  - `DAILY_MENU_BTN = { x: 586, gapY: 8, w: 140, h: 88 } as const`
  - `DAILY_GEO`（复用 `LEVEL_DETAIL_GEO.plate` 581×1044）：`plate / title / close` 同 `LEVEL_DETAIL_GEO`；`art: { cx: 380, yDown: 660, size: 224 }`；`streakRow: { x: 132, yDown: 748, cellW: 64, cellH: 64, gapX: 8 }`（`7×64+6×8=496` 齐边 `[132, 628]`）；`statusYDown: 848`、`hintYDown: 896`；`btnRank: { x: 132, yDown: 1038, w: 236, h: 88 }`、`btnStart: { x: 392, yDown: 1038, w: 236, h: 88 }`（间距 `24px`，`≥ TOUCH_MIN(88)`）。
- `games/beads/src/systems/daily-challenge.ts`（零 `Math.random`）：
  - 导出：`fnv1a32(input)`、`parseDateKeyYmd(key)`（K-177 UTC 回比防越位）、`prevDateKey(key)`（UTC 日减 1 零 DST 漂移）、`isConsecutiveDateKey(prev, next)`、`pickDailyLevelIndex(dateKey, levels)`、`effectiveDailyStreak(clearedDate, streak, todayKey)`、`dailyMilestoneBonus(cycleDay)`、`computeDailyClearProgress(prev, dateKey, score): DailyClearOutcome`。
  - **选图规则**：筛 `difficultyOf(lv).tier <= DAILY_POOL_MAX_TIER`（空则回落全表）；`rawIdx(k) = fnv1a32('beads-daily-v1:' + k) % pool.length`；若 `pool.length > 1` 且 `prevDateKey(k)` 存在且 `rawIdx(k) === rawIdx(prevDateKey(k))` ⇒ `(rawIdx(k) + 1) % pool.length`。全员同日严格同图、相邻两日绝不重复。
  - **执行期裁定（2026-12-06，用户批准）**：上式移位判据由「昨日 rawIdx」改为「昨日**最终**选图」（递归 `finalIdx`，深度 7 封顶）——原式在三日碰撞链（raw(d2)=raw(d1) 移位后与 raw(d3) 相撞）下违反「相邻两日绝不重复」承诺；修后严格成立。测试腿 `daily-challenge.test.ts` S1 反例已转绿。
  - **发豆与连胜**：同日复通 `totalCoins = 0`、`streak` 不变、`bestScore = max`；当日首通若连续则 `streak + 1` 否则 `1`，`cycleDay = ((streak - 1) % 7) + 1`，`totalCoins = 30 + dailyMilestoneBonus(cycleDay)`（第 3 天 `60`、第 7 天 `110`、第 8 天回滚 `cycleDay=1` 发 `30`）。

### 3.3 Meta 存档 v2→v3 与云同步（`Q3 = A`）

- `meta-save-schema.ts`：`META_SAVE_VERSION = 3`，`BeadsMeta` 新增 `dailyClearedDate: string`、`dailyStreak: number`、`dailyBestScore: number`（默认 `'' / 0 / 0`）；注册 `META_MIGRATIONS[2]`（`META_MIGRATIONS[1]` 仍返 `version: 2`）；`normalizeBeadsMeta` 对空日期强制清零 `streak/bestScore` 并钳 `dailyBestScore ∈ [0, SETTLE_SCORE_MAX]`。
- `meta-state.ts`：新增只读 `todayDateKey / dailyClearedDate / dailyClearedToday / dailyStreak / dailyCycleDay / dailyBestScoreToday` 及 `recordDailyClear(dateKey, score): DailyClearOutcome`（落盘 + 加豆 + `wallet:changed` + 云脏标）。
- `cloud-sync.ts`：`mergeBeadsMeta` 升 `version: 3`——按 `pickLatestDateKey` 选新日期，同日对 `dailyStreak / dailyBestScore` 取 `Math.max`，跨日采新日期侧值。

### 3.4 一等 `'daily'` 模式、结算与双 Tab 好友榜（`Q1 = A`, `Q4 = A`）

- `state.ts`：`GameMode = 'normal' | 'sprint' | 'zen' | 'daily'`（零改动 `BeadsSnapshot` 字段与 `snapshot-shards.ts`）。
- `beads-game-types.ts`：`BeadsGameOptions` 新增可选 `onDailyClear?: (dateKey: string, settleScore: number, stars: number) => ClearCoinGrant | null | undefined`。
- `beads-game.ts`：
  - 新增 `startDailyLevel(index: number, dateKeyStr: string): void` 与 `get dailyDateKey(): string`；入参安全钳位，进入前保存主线 `_levelIndex`，`exitToMenu()` 还原 `mode = 'normal'`、主线游标与清 `_dailyDateKey`；
  - `_setupLevel` 当 `mode === 'daily'` 强制 `_tierThisLevel = 1`（全员同用 `1.00× level.time`）；照常允许道具、托盘扩槽与倒计时；`_isOnboardingActive` 与 Boss 加时保持 `mode === 'normal'`；
  - `level-clear` `onEnter` 独占 `daily` 分支：用 tier=1 算星与 `normalSettleScore`，调 `onDailyClear`，分数创当日新高时调 `submitRankScore('daily', dailyDateKey, score)`，走 1400ms 烫熨；**严禁**改主线星/首通/品质分/解锁/存档、不清崩溃快照、不 emit `level:cleared`；
  - `game-over` `onEnter` 独占 `daily` 分支：直接播 `AUDIO_CLIP_TIMEUP` + `haptic:trigger('warning')`，不 emit `level:failed`、不清崩溃快照；
  - `retryLevel` / `_resetLevelForArtifact` 免体力且不清普通关崩溃快照；`CrashSnapshotIO.write` / `ReplayRecorder.tick` / `BeadsShell.onCommandApplied` 在 `daily` 早退；`snapshot-projection.ts` 置 `clearReplayAvailable = false`。
- `clear-panel.ts` / `control-map.ts` / `panel-router.ts` / `view-model.ts` / `play-page.ts`:
  - `DAILY_CLEAR_PANEL_TITLE = '每日通关'`、`CLEAR_OPTS_DAILY` 冻结单例；按钮文案 `'next'→'好友榜'`、`'retry'→'冲高分'`、`'menu'→'回主界面'`；
  - `panel-router.ts`：`next→openDailyRank()`、`retry→retryLevel()`、`menu→openMenu()`；
  - `view-model.ts`：`daily` 结算显 `'每日通关'`、星级、用时、品质分与 `clearCoins.reason`；暂停面板 `'restart'→'重玩今日'`；
  - `play-page.ts`：`daily` 对局顶栏保留倒计时胶囊、隐藏左上 `★总星`、右上 chip 显 `'每日挑战'`；普通/冲刺流零漂移。
- `rank-panel.ts` / `tuning/rank-panel.ts` / `rank-view.ts`:
  - `RankPanelAction = 'back' | 'settings' | 'close' | 'tab-total' | 'tab-daily'`；`buttons[0]` 维持 `'back'`、`hasSettings` 时 `buttons[1]` 维持 `'settings'`，后接 `close / tab-total / tab-daily`（两 Tab `w=240, gap=29`，视觉 `h=56`、热区 `h=88` 居中 `cyDown=192`，保持 `titleY > subtitleY > statusY > buttons[0].rect.yMax`）；
  - 新增 `RANK_PANEL_SUBTITLE_DAILY = '今日挑战'`、`RANK_DAILY_RULE_LINES`、`RankPanelOptions.dailyDateKey?: () => string`、`key` getter 与 `switchBoard(board, key)`；`_openRankSettings()` 重开保留 `this._rankPanel.key`。

### 3.5 主菜单入口、每日弹窗与壳层闭环（`Q2 = A`）

- `copy-tokens.ts` / `meta-widgets.ts`：新增 `btn_daily_label: '每日'` 接入 `label('open-daily', data)`。
- `phase-route-binder.ts` / `meta-types.ts` / `meta-layout.ts` / `meta-menu.ts` / `meta-view.ts`：
  - `MetaOverlay` / `MenuOverlay` 增 `'daily'`（`scrimAlpha: UI_SCRIM.alpha`）；`MetaAction` 增 `'open-daily' | 'daily-start' | 'daily-open-rank' | 'close-daily' | 'dismiss-daily'`；
  - `AnchoredMenuGeo` 增 `dailyBox / dailyHit`（`x=586, y=ctaBox.y+96, 140×88`）；`meta-menu.ts` 在 `galleryBox` 上方绘「每日」纸钮，未完成当日时右上绘小红点（`palette.danger`, `MENU_SIGNIN_DOT_R`）；
  - `MetaViewData` 增只读每日投影（壳层按日期键缓存，热路径零每帧重算）。
- `view/daily-challenge-view.ts`（新增）：纯视图渲染 `drawDailyChallengePage`（日期/难度/作品预览/7 日连胜槽含第 3、7 天加赠标/底双钮 `'今日好友榜'` 与 `'开始挑战'`/`'再刷高分'`）。
- `beads-shell.ts`：接线 `onDailyClear`、日期缓存投影与 5 动作；`'daily-start'` 0 心直进；`'daily-open-rank'` 先关 `'daily'` 弹窗再调 `play.openRank('daily', dk)` 防遮挡。

---

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/config/tuning/daily-challenge.ts`
- `games/beads/src/systems/daily-challenge.ts`
- `games/beads/src/view/daily-challenge-view.ts`
- `games/beads/tests/daily-challenge.test.ts`
- 上述 3 份 `src/**` 对应的 `games/beads/cocos/assets/scripts/game/**` 镜像件（仅 `framework:sync` 生成）

### 允许修改
- Framework：`packages/framework/src/contracts/platform.ts`、`packages/framework/contracts.lock.json`、`packages/framework/src/core/opendata/protocol.ts`、`packages/framework/src/platform/minigame/drivers/wechat.ts`、`packages/framework/tests/core/opendata-protocol.test.ts`
- OpenData：`games/beads/opendata/src/{protocol.generated,rank-data,index}.ts`、`games/beads/tests/opendata/{protocol,rank-data}.test.ts`
- Beads 配置/存档：`games/beads/src/config/{tuning,copy-tokens}.ts`、`games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/game/{meta-save-schema,meta-state,cloud-sync}.ts`
- Beads 玩法/榜单：`games/beads/src/game/{state,beads-game-types,beads-game,beads-shell}.ts`、`games/beads/src/game/beads-game/{snapshot-projection,control-map,panel-router,crash-snapshot-io}.ts`、`games/beads/src/replay/recorder.ts`、`games/beads/src/systems/{clear-panel,rank-panel}.ts`
- Beads UI：`games/beads/src/ui/phase-route-binder.ts`、`games/beads/src/view/{meta-types,meta-layout,meta-menu,meta-widgets,meta-view,rank-view,play-page,view-model}.ts`
- Cocos 镜像：上述改动对应的 `games/beads/cocos/assets/scripts/{framework,game}/**`（仅 `framework:sync` 写入）
- 既有锁单测与文档：`games/beads/tests/{powerups,meta-menu-wall,beads-shell,rank-panel,cloud-sync}.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`、`production/specs/beads-mt-04-daily-challenge/{tasks,checklist}.md`
- **执行期用户授权追补（2026-12-06，三项均为本单改动的必然机械同步，⛔ 不削弱断言）**：
  - `games/beads/tests/meta-state.test.ts`（§8-23 落盘 version 断言 `2→3`：v1→v2→v3 链式迁移后持久化恒为当前档）
  - `games/beads/tests/bead-style-settings.test.ts`（`defaultAlphaPages` 穷尽集补 `'daily'` 弹窗路由）
  - `games/breakout/cocos/assets/scripts/framework/**`（`framework:sync` 对平台合同改动的跨游戏镜像刷新，不入库则 `framework:sync:check` 必红）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；`systems-index.md`（§3）；`save-schema.ts`（`SAVE_VERSION=7`）；`palette.ts` / `wood-palette.ts`；`wxg-t-211-s3-seal.json`；`games/breakout/**` 及白名单外文件（K-243）。

---

## 5. Out of Scope（明确不做）

- ❌ 自建后端/全服榜/群榜/历史日榜；Boss 关 0.93× 紧时限/3 次机会；补签卡/镜像派生器；`TODO-MT-05` IAA 广告位；新增位图或音频资产；真机实测（按 `ADR-0035 §5.3` 标待真机复验）。

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 确定性同图与防连日重复
- **WHEN** 同日多次调用与连续 30 日逐日调用 `pickDailyLevelIndex`（含跨月/闰年与非法日期 `'2026-2-30'`）
- **THEN** 同日结果恒等且 `tier ≤ 2`；相邻两日零重复；非法日期 `parseDateKeyYmd` 返回 `null`（K-177）；零 `Math.random`。

### Scenario 2: 7 日连胜周期、断签、同日复刷与 Meta v2→v3 / 云合并
- **WHEN** 连续 8 天首通、同日二次通关（更高/更低分）、断签 1 天后再通、载入 v1/v2 老档与脏字段、双端 `mergeBeadsMeta`
- **THEN** 第 1/2/4/5/6/8 天 `30` 豆、第 3 天 `60` 豆、第 7 天 `110` 豆、第 8 天 `cycleDay=1`；同日复刷 `0` 豆且取 `max(score)`；断签归 0 再通置 1；v1→v2→v3 无损迁移且脏字段降级；云合并跨日采新、同日取 max。

### Scenario 3: 主菜单「每日」纸钮、红点与 0 心进关
- **WHEN** 0 体力且未通今日，在主菜单点「每日」→ 点「开始挑战」
- **THEN** 11 枚菜单钮零重叠、`dailyBox` 为 `140×88` 带红点；弹窗零重叠；0 心免体力进入 `mode === 'daily'` 且零广告弹窗。

### Scenario 4: 公平 1★ 时钟、1400ms 烫熨与零主线污染
- **WHEN** 主线游标在 L5 且今日关主线已有 3★、另有普通关录像与崩溃快照，完成每日通关或超时失败
- **THEN** 时钟恒 `1.00× level.time`；通关走 1400ms 烫熨进 `'每日通关'` 三钮面板并上报高分；超时播 `sfx_timeup` 可免体力重玩；全程零 `level:cleared` / `level:failed`，主线数据/录像/崩溃快照逐字节不变；退出还原 L5 且主菜单红点消失。

### Scenario 5: 跨午夜边界锁定
- **WHEN** `2026-12-6 23:58` 开局、`2026-12-7 00:02` 通关
- **THEN** 连胜记账、发豆与 `submitRankScore('daily', key, score)` 均以开局 `'2026-12-6'` 入账。

### Scenario 6: `ADR-0035` 单键上报、子域按日过滤与双 Tab 好友榜
- **WHEN** 微信驱动上报合法/非法每日分、子域解析含今日/昨日/脏 KV 的好友列表、`RankPanel` 切 Tab 及从每日弹窗/结算打开榜单
- **THEN** 仅合法调用写 `beads_daily_score = "<dateKey>:<score>"`；子域仅保留今日合法行并降序稳定排；双 Tab 零重叠且兼容 `buttons[0]='back'`，切换重发 `init` + `rank:query`，每日弹窗跳榜先关弹窗无遮挡。

### Scenario 7: 全仓门禁、协议/合同锁与 5 态金样本自证
- **WHEN** 跑合同锁、协议门、同步门、类型/架构/es5spread/冻结值/台账/全量 `verify` 与金样本/封箱对拍
- **THEN** 全部门禁全绿；干净锚两遍自证仅 5 菜单底页态漂移并登记 §12，其余 6 态与 S3 封箱零漂移。
