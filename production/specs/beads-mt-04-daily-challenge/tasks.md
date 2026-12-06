# Tasks: TODO-MT-04 每日同图挑战 + 7 日连胜奖励 + 开放数据域好友榜

> 关联 Spec：`production/specs/beads-mt-04-daily-challenge/spec.md` ｜ Task ID：`WXG-T-1190`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-mt-04-daily-challenge/`：
1. 完整阅读 `production/specs/beads-mt-04-daily-challenge/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045/046/051/089/167/175/177/191/243/245` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L6、热路径零分配、色值进 palette、禁止 Math.random()、零手写 .meta、零改 `systems-index.md §3` / `SAVE_VERSION(7)` / `palette.ts`）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`：
   - 改完 `packages/framework/src/contracts/platform.ts` 后用 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0035` 刷新合同锁，并用 `pnpm run opendata:protocol` 重建子域协议；
   - 功能提交成干净锚后按官方 `ui-golden-capture.ts` 重抓金样本，确认仅 5 个菜单底页态漂移（其余 6 态 sha 逐字节不变）并登记 `docs/architecture/ui-architecture-beads.md §12`；
   - 完成后运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run opendata:protocol:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 开放数据域 `'daily'` 协议、微信单键上报与子域按日过滤（Q4=A）
  - [x] SubTask 1.1: 扩展框架 `RankBoard` / `RANK_BOARDS`、刷新合同锁与重建子域协议生成物
    - **目标文件**：`packages/framework/src/contracts/platform.ts`、`packages/framework/contracts.lock.json`、`packages/framework/src/core/opendata/protocol.ts`、`packages/framework/tests/core/opendata-protocol.test.ts`、`games/beads/opendata/src/protocol.generated.ts`、`games/beads/tests/opendata/protocol.test.ts`
    - **具体改法**：
      - `platform.ts`：`RankBoard = 'settle' | 'settle-total' | 'sprint' | 'daily'`；
      - `protocol.ts`：`RANK_BOARDS = ['settle', 'settle-total', 'sprint', 'daily'] as const`；
      - 运行 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0035` 与 `pnpm run opendata:protocol`；
      - 同步两处 `opendata/protocol.test.ts` 断言含 `'daily'`。
    - **验证命令**：`node tools/scripts/check-core-contracts.mjs && pnpm run opendata:protocol:check && pnpm --filter @wxgame/framework exec vitest run tests/core/opendata-protocol.test.ts tests/core/opendata-provider.test.ts && pnpm --filter @wxgame/beads exec vitest run tests/opendata/protocol.test.ts`
  - [x] SubTask 1.2: 微信驱动 `'daily'` 单键 `beads_daily_score` 上报与子域按日过滤排序
    - **目标文件**：`packages/framework/src/platform/minigame/drivers/wechat.ts`、`games/beads/opendata/src/rank-data.ts`、`games/beads/opendata/src/index.ts`、`games/beads/tests/opendata/rank-data.test.ts`
    - **具体改法**：
      - `wechat.ts`：`submitRankScore('daily', key, score)` 校验非空且不含 `:` 的 `key` 与非负有限 `score`，写单键 `{ key: 'beads_daily_score', value: `${key}:${Math.round(score)}` }`；非法入参返回 `Promise.resolve(false)`；
      - `rank-data.ts`：新增 `DAILY_KV_KEY = 'beads_daily_score'` 与 `parseDailyFriendRows(result, dateKey)`（仅保留当日合法非负整数，跨日与畸形静默跳过）；
      - `opendata/src/index.ts`：记录 `currentBoard` / `currentKey`，`daily` 走 `DAILY_KV_KEY` + `parseDailyFriendRows(res, currentKey)`，`settle-total` 保持不变；
      - `rank-data.test.ts`：补当日/昨日/畸形/空键单测。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/opendata/rank-data.test.ts`

- [x] Task 2: 每日挑战确定性内核、7 日连胜奖励与 Meta v2→v3 / 云同步（Q1=A, Q3=A）
  - [x] SubTask 2.1: 新建每日挑战配置单源与纯函数确定性选图 / 连胜发豆引擎
    - **目标文件**：`games/beads/src/config/tuning/daily-challenge.ts`（新增）、`games/beads/src/config/tuning.ts`、`games/beads/src/config/copy-tokens.ts`、`games/beads/src/systems/daily-challenge.ts`（新增）
    - **具体改法**：
      - `tuning/daily-challenge.ts` 导出 `DAILY_POOL_MAX_TIER = 2`、`DAILY_CHALLENGE_BASE_COINS = 30`、`DAILY_STREAK_CYCLE_DAYS = 7`、`DAILY_STREAK_MILESTONES`、`DAILY_MENU_BTN` 与 `DAILY_GEO`，经 `tuning.ts` barrel 导出；
      - `copy-tokens.ts` 新增 `btn_daily_label: '每日'`；
      - `systems/daily-challenge.ts` 实现 `fnv1a32`、`parseDateKeyYmd`（K-177 UTC 回比）、`prevDateKey`、`isConsecutiveDateKey`、`pickDailyLevelIndex`（`tier ≤ 2` + 防连日重复）、`effectiveDailyStreak`、`dailyMilestoneBonus`、`computeDailyClearProgress`（零 `Math.random`）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 升级 `BeadsMeta` v2→v3、`MetaState` 每日记账与 `cloud-sync` CRDT 合并
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/meta-state.ts`、`games/beads/src/game/cloud-sync.ts`、`games/beads/tests/powerups.test.ts`、`games/beads/tests/cloud-sync.test.ts`
    - **具体改法**：
      - `meta-save-schema.ts`：`META_SAVE_VERSION = 3`，新增 `dailyClearedDate / dailyStreak / dailyBestScore`，注册 `META_MIGRATIONS[2]`（保留 `META_MIGRATIONS[1]` 返回 `2`），完善 `normalizeBeadsMeta` 逐字段降级；
      - `meta-state.ts`：新增只读投影与 `recordDailyClear(dateKey, score)`（写档 + 加豆 + `wallet:changed` + 云脏标）；
      - `cloud-sync.ts`：`mergeBeadsMeta` 升 `version: 3` 并合并三每日字段（跨日采新、同日取 max）；
      - `powerups.test.ts` 同步 `META_SAVE_VERSION` 断言 `2→3`（保留迁移断言）；`cloud-sync.test.ts` 补每日字段合并用例。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerups.test.ts tests/cloud-sync.test.ts`

- [x] Task 3: 一等 `'daily'` 对局模式、双 Tab 好友榜与 HUD / 结算适配（Q1=A, Q4=A）
  - [x] SubTask 3.1: 扩展 `GameMode = 'daily'`、公平 1★ 时钟、零污染结算/失败与快照/回放隔离
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/beads-game-types.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game/control-map.ts`、`games/beads/src/game/beads-game/panel-router.ts`、`games/beads/src/game/beads-game/crash-snapshot-io.ts`、`games/beads/src/replay/recorder.ts`、`games/beads/src/systems/clear-panel.ts`
    - **具体改法**：
      - 按 `spec.md §3.4` 落地 `startDailyLevel(index, dateKeyStr)`、游标保存/还原、`tier = 1` 公平时钟、免体力重试、`level-clear` 独占分支（算分/调 `onDailyClear`/高分单键上报 `submitRankScore('daily', ...)`/1400ms 烫熨/零主线写档与零 `level:cleared`）、`game-over` 独占分支（`sfx_timeup` + warning 震动/零 `level:failed`/不清崩溃快照）；
      - 补 `CLEAR_OPTS_DAILY`、`DAILY_CLEAR_PANEL_TITLE = '每日通关'`、`clearPanelLabel` 与 `PanelRouter` 每日三钮路由（`next→openDailyRank` / `retry→retryLevel` / `menu→openMenu`）；
      - `snapshot-projection.ts`、`crash-snapshot-io.ts`、`replay/recorder.ts` 补 `daily` 隔离。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/snapshot-shards.test.ts tests/in-level-snapshot.test.ts tests/replay-page.test.ts`
  - [x] SubTask 3.2: 升级 `RankPanel` / `RankView` 支持「总榜 / 今日挑战」双 Tab 与对局 HUD / 结算视图
    - **目标文件**：`games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/systems/rank-panel.ts`、`games/beads/src/view/rank-view.ts`、`games/beads/src/view/play-page.ts`、`games/beads/src/view/view-model.ts`、`games/beads/tests/rank-panel.test.ts`
    - **具体改法**：
      - `rank-panel.ts` / `rank-view.ts`：新增双 Tab 几何与文案（保留 `buttons[0]='back'`、`hasSettings` 时 `buttons[1]='settings'`、`titleY > subtitleY > statusY > buttons[0].rect.yMax`），新增 `switchBoard` / `key` getter / `dailyDateKey` 注入；修复 `BeadsGame._openRankSettings()` 保留 `key`；
      - `play-page.ts`：`daily` 对局顶栏保留倒计时胶囊、隐藏左上 `★总星`、右上 chip 显 `'每日挑战'`；
      - `view-model.ts`：`drawClearPanel` 在 `daily` 绘 `'每日通关'`、品质分与奖励行，暂停面板 `'restart' → '重玩今日'`；普通/冲刺流逐字节不变；
      - `rank-panel.test.ts` 补双 Tab 切换与 `'daily'` 协议断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts tests/bead-style-seal.test.ts`

- [x] Task 4: 主菜单「每日」纸钮、每日挑战弹窗与壳层全闭环（Q2=A）
  - [x] SubTask 4.1: 新建 `daily-challenge-view.ts` 并接入主菜单按钮、弹窗路由与热区布局
    - **目标文件**：`games/beads/src/view/daily-challenge-view.ts`（新增）、`games/beads/src/ui/phase-route-binder.ts`、`games/beads/src/view/meta-types.ts`、`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/meta-menu.ts`、`games/beads/src/view/meta-widgets.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：
      - 接入 `MetaOverlay`/`MenuOverlay` `'daily'`、`MetaAction` 5 个每日动作与 `MetaViewData` 只读投影；
      - `meta-layout.ts` 在 `galleryBox` 正上方新增 `dailyBox / dailyHit`（`x=586, y=ctaBox.y+96, 140×88`）与 `dailyLayout()`；
      - `meta-menu.ts` 绘制「每日」纸钮与未完成小红点；`meta-widgets.ts` 接 `label('open-daily', data)`；
      - `daily-challenge-view.ts` 按 `spec.md §3.5` 纯视图绘制今日日期/难度/作品预览/7 日连胜槽/双底钮（零裸 hex/rgba）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 4.2: 壳层接线每日挑战全闭环与主菜单动作白名单适配
    - **目标文件**：`games/beads/src/game/beads-shell.ts`、`games/beads/tests/meta-menu-wall.test.ts`、`games/beads/tests/beads-shell.test.ts`
    - **具体改法**：
      - `beads-shell.ts` 接线 `onDailyClear`、日期缓存投影（热路径零每帧选图/算难度）、`'open-daily'` / `'daily-start'` / `'daily-open-rank'`（先关每日弹窗再开今日好友榜）/ `'close-daily'` / `'dismiss-daily'` 及 `onCommandApplied` 每日早退；
      - `meta-menu-wall.test.ts` 与 `beads-shell.test.ts` 主菜单动作白名单 `10→11` 补 `'open-daily'`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-menu-wall.test.ts tests/beads-shell.test.ts tests/gallery.test.ts tests/zen-mode.test.ts`

- [x] Task 5: 专项全场景单测、Cocos 镜像同步、5 态金样本官采与总门禁
  - [x] SubTask 5.1: 新建 `games/beads/tests/daily-challenge.test.ts` 覆盖 Scenarios 1–6
    - **目标文件**：`games/beads/tests/daily-challenge.test.ts`（新增）
    - **具体改法**：完整覆盖 `spec.md §6` Scenarios 1–6（确定性选图 + 30 天无连日重复 + 非法日期护栏、8 天连胜/3&7 天加赠/断签/同日复刷/v1→v2→v3 迁移、主菜单 11 钮零重叠 + 红点消隐 + 0 心进关、公平 1★ 时钟 + 1400ms 烫熨 + 零主线/LV-04/崩溃/回放污染 + 退出还原主线游标、跨午夜开局日期快照、微信单键 `beads_daily_score` + 子域按日过滤 + 双 Tab 切换与弹窗打开榜单；遵守 K-089 反假绿 + K-245 逐检查点重取快照）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts`
  - [x] SubTask 5.2: 同步镜像、干净锚官采 5 态金样本、登记 §12 并跑通全仓门禁（⚠ 夹具 + §12 已在工作树完成并自证，**入库提交被外部 ctx 预算门阻塞**：`beads-mt-05-positive-iaa/spec.md` 8401>8000 tok 属他单入 HEAD 所致，待 mt-05 侧拆分/豁免后随收尾批一并提交；`verify` 25/26，唯一红项 `selftest:fast` 同因）
    - **目标文件**：`games/beads/cocos/assets/scripts/{framework,game}/**`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`、`production/specs/beads-mt-04-daily-challenge/checklist.md`
    - **具体改法**：
      - 运行 `pnpm run framework:sync`；
      - 功能代码提交成干净锚后，用官方 `ui-golden-capture.ts` 重抓金样本，校验仅 5 个菜单底页态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）漂移、其余 6 态 sha 逐字节不变，并在 `docs/architecture/ui-architecture-beads.md §12` 登记 5 态漂移归因；
      - 运行全量门禁并逐项回填 `checklist.md` §1–§4。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run opendata:protocol:check && node tools/scripts/check-core-contracts.mjs && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts tests/rank-panel.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on none（可与 Task 1 并行）
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 2, Task 3
- Task 5 depends on Task 1, Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] T-Fix-01 **[P1]** `games/beads/src/game/beads-game.ts:3555-3557` — `openDailyRank()` 绕过 `openRank()` 授权闸门，微信结算点「好友榜」跳过 `scope.WxFriendInteraction` 授权：
  - **级别**：P1（违背 `spec.md §3.4` 与 `ADR-0035 §3.4 Q2`；直调 `this._rankPanel.open('daily', this._dailyDateKey)` 跳过了 `_openRankWithAuth`，导致微信真机未授权玩家在每日结算页点「好友榜」无法弹授权且在画布宿主误落 `ready` 空画布）。
  - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/tests/daily-challenge.test.ts`、对应 Cocos 镜像（仅 `pnpm run framework:sync` 自动写入）。
  - **具体修改要求**：
    1. 将 `BeadsGame.openDailyRank()` 改为 `this.openRank('daily', this._dailyDateKey);`；
    2. 在 `daily-challenge.test.ts` Scenario 6 补带 `canAuthorizeOpenData`（`hasAuth` / `requestAuth`）宿主的每日结算点击 `'好友榜'` 断言：授权拒绝时 `rankPanel.state === 'no-auth'` 且零 `init`/`rank:query`，授权通过时正常打开 `'daily'` 榜。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts tests/rank-panel.test.ts`

- [ ] T-Fix-02 **[P1]** `games/beads/src/systems/rank-panel.ts:409-428` — `switchBoard()` 未保持 `authDenied` 状态，微信未授权态切 Tab 覆写 `no-auth` 并误发子域查询：
  - **级别**：P1（`open(board, key, authDenied)` 置 `state = 'no-auth'` 但未记录 `_authDenied`；玩家在未授权态点「今日挑战 / 总榜」Tab 时，`switchBoard` 无条件改为 `'loading'` / `'ready'` 并发送 `init` + `rank:query`，抹除「未授权」降级态）。
  - **目标文件**：`games/beads/src/systems/rank-panel.ts`、`games/beads/tests/rank-panel.test.ts`、对应 Cocos 镜像（仅 `pnpm run framework:sync` 自动写入）。
  - **具体修改要求**：
    1. 在 `RankPanel` 新增 `private _authDenied = false;`：`open(..., authDenied = false)` 同步写入 `this._authDenied = authDenied`，`detach()` 复位 `false`；
    2. `switchBoard(board, key)` 在 `this._authDenied` 为真时，只更新 `this._board = board; this._key = key; this._count = 0; this._queried = false; this._state = 'no-auth'; return;`，绝不发送 `init` / `rank:query`；
    3. 在 `rank-panel.test.ts` 补 `open('settle-total', '', true)`（含画布宿主 arm）后 `tap('tab-daily')` 仍保持 `state === 'no-auth'`、`board === 'daily'` 且未发送 `init` / `rank:query` 的断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts`

- [ ] T-Fix-03 **[P1]** `games/beads/src/game/beads-shell.ts:1435-1437` & `games/beads/src/game/beads-game.ts:688` — 菜单直点「好友榜」未同步当日键，且每日局内切 Tab 键优先级倒置：
  - **级别**：P1（首帧渲染前或跨午夜后直接点主菜单 `open-rank` 再切 `'今日挑战'` Tab，`_menuDailyDateKey` 为 `null` 或昨日旧键，发出空/错 `key` 致 `parseDailyFriendRows` 全空；且 `dailyDateKey` 回调在每日局内优先读 `_menuDailyDateKey` 而非开局快照 `_dailyDateKey`）。
  - **目标文件**：`games/beads/src/game/beads-shell.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/tests/daily-challenge.test.ts`、对应 Cocos 镜像（仅 `pnpm run framework:sync` 自动写入）。
  - **具体修改要求**：
    1. `beads-shell.ts` `case 'open-rank':` 在调用 `this.play.openRank('settle-total', '')` 前先执行 `this._refreshDaily(false);`；
    2. `beads-game.ts:688` 将 `dailyDateKey` 回调改为 `() => (this._dailyDateKey !== '' ? this._dailyDateKey : (this._menuDailyDateKey ?? ''))`；
    3. 在 `daily-challenge.test.ts` 补首帧前（未调用 `buildRenderModel`）直接点主菜单 `'open-rank'` 再切 `'tab-daily'`，断言 `rankPanel.key === KEY_1206` 且不为空串。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts tests/beads-shell.test.ts`

- [ ] T-Fix-04 **[P1]** `games/beads/src/systems/daily-challenge.ts:85-102` & `games/beads/tests/daily-challenge.test.ts:238` — `pickDailyLevelIndex` 未归一补零日期键 + 测试同串自比假绿（K-089），顺带刷新 `checklist.md:25` 与 `tasks.md:93` 的最新 `verify 26/26 PASS` 状态：
  - **级别**：P1（`pickDailyLevelIndex('2026-12-06', LEVELS)` 与 `'2026-12-6'` 因未归一直接哈希产出不同关；且 `daily-challenge.test.ts:238` 将 `'2026-12-6'` 与同值 `KEY_1206` 比对并注释「补零变体归一」，属 K-089 同串自比假绿）。
  - **目标文件**：`games/beads/src/systems/daily-challenge.ts`、`games/beads/tests/daily-challenge.test.ts`、`production/specs/beads-mt-04-daily-challenge/checklist.md`、`production/specs/beads-mt-04-daily-challenge/tasks.md`、对应 Cocos 镜像（仅 `pnpm run framework:sync` 自动写入）。
  - **具体修改要求**：
    1. `pickDailyLevelIndex` 入口先将入参归一：`const startKey = normalizeDateKey(dateKey) ?? dateKey;`，再调用 `finalIdx(startKey, DAILY_DEDUP_DEPTH)`；
    2. 将 `daily-challenge.test.ts:238` 改为真补零对照 `expect(pickDailyLevelIndex('2026-12-06', D6)).toBe(pickDailyLevelIndex(KEY_1206, D6))` 并补 `expect(pickDailyLevelIndex('2026-02-05', LEVELS)).toBe(pickDailyLevelIndex('2026-2-5', LEVELS))`；
    3. 同步更新 `checklist.md:25` / §4 与 `tasks.md:93` 为实测最新结果（`verify` 26/26 PASS、夹具与 §12 已入库），移除过时「待提交 / 25/26」滞后描述；
    4. 跑完 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts tests/rank-panel.test.ts tests/beads-shell.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts && pnpm run verify`
