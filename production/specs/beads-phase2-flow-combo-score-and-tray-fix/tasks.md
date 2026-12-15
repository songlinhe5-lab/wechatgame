# Tasks: 阶段 2 感官升级包 D1——真机托盘热修、心流四阶连击、关卡分与通用飞钟结算

> **执行端启动指令（可直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `my-skills/wxgame-handoff-exec/SKILL.md` 承接本交接包：先通读 `production/specs/beads-phase2-flow-combo-score-and-tray-fix/spec.md`、`tasks.md` 与 `checklist.md`，严格在 `spec.md §4` 文件白名单与 L1–L5 红线内顺序完成 Task 1–7（**零新增 `games/beads/src/**/*.ts`**、零改动 `packages/framework/**` 与 `.meta`、冲刺契约零改动）。完成后跑完 `pnpm run framework:sync`、干净 worktree 官采重抓 `clear` 单态金样（其余 10 态零漂移）、定向 `vitest` 与全量 `pnpm run verify`，勾完 `tasks.md` / `checklist.md`（保留 `§4 [R]` 未勾）并 `commit` + `push` 至 `origin/develop`，回传提交 hash 与工具调用清单触发盲审。

- **Task ID**: `WXG-T-1291` ｜ **Base Commit**: `82862fb8`

---

## Task 1：真机 P1 托盘单源门控修复 + 冻结规范文档 v2.27 + 拷入 3 张新 UI 切图
- [x] **T1.1 · 修复真机无广告/禅意托盘 12 槽点不中（Q1-B）**
  - 目标：`games/beads/src/game/beads-game.ts`、`games/beads/src/view/play-page.ts`
  - 改法：`BeadsGame` 抽取 `_trayCanExpand()`（`mode !== 'zen' && _tray.canExpand && (_debugPlaytest || isPlacementAdUsable(...))`），将 `_trayDrawRows()` 与全部 3 处 `trayCanExpand` getter 统一指向它；`play-page.ts::drawBrushPowerupFx` 同步加 `snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0` 后调用 `flightTrayLayoutFor(rows)`。
- [x] **T1.2 · 同步规范与变更单 v2.27 + 拷入 `WXG-T-1292` 3 张切图**
  - 目标：`games/beads/design/gdd/systems-index.md`、`systems-index-changelog.md`、`games/beads/design/gdd/score-combo.md`、`docs/architecture/ui-architecture-beads.md`、`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/config/bitmap-assets.ts`、`games/beads/cocos/assets/textures/{ui_combo_plaque_wood_9s.png,ui_combo_plaque_gold_9s.png,ui_badge_new_best.png}`
  - 改法：在 `systems-index.md` §3.10 登记 `FLOW_COMBO_*`、`LEVEL_SCORE_*`、`SETTLE_SCORE_MAX = 999999` 与 D6 修订注，保留冲刺 C2/C3/C4 原值；追加 v2.27 changelog；在 `ui-architecture-beads.md §12` 登记 `clear` 单态金样变更；自 `design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready/` 原样拷入 3 张 PNG 并登记于 `DIALOG_CONTENT_TEXTURES` + `BITMAP_ASSETS`（⛔ 禁止手造 `.meta`）。
- 验证：`node tools/scripts/check-frozen-values.mjs --game=beads`（在 T2 写完常量后一并验证全绿）。

## Task 2：心流四阶递减连击与新版关卡分纯函数 + 存档/云合并扩展
- [x] **T2.1 · 冻结常量与纯函数落码**
  - 目标：`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/config/tuning/motion.ts`
  - 改法：按 `spec.md §3.2–§3.3` 新增 `FLOW_COMBO_*`、`LEVEL_SCORE_*`、调整 `SETTLE_SCORE_MAX = 999999`；实现 `flowComboTierForStreak`、`flowComboWindowForTier`、`flowComboMultiplierForTier`、`computeFlowBeatPoints`、`levelDifficultyMultiplier`、`clockTierMultiplier`、`computeNormalLevelScore`；保留 `COMBO_*` 与 `normalSettleScore` 原签名原值零破坏。
- [x] **T2.2 · 四阶连击视觉纯函数与结算文案**
  - 目标：`games/beads/src/systems/combo-vfx.ts`、`games/beads/src/systems/clear-panel.ts`、`games/beads/src/view/scene-vfx.ts`
  - 改法：扩展 `comboVfxSpec(4)` / `comboStarCount(4)` / `comboToastText`（Lv4「匠心入微」）；`clear-panel.ts` 导出 `CLEAR_COMBO_TIER4_PREFIX = '匠心入微'` 并同步 `clearComboLabel`（不动 `evaluateArtisanOrder`）；`scene-vfx.ts` 实现零分配 `timeFlyPointInto`、`timerBounceScale`、`rollDisplayInt`。
- [x] **T2.3 · 存档与云端 CRDT 扩展（无损兼容 v7）**
  - 目标：`games/beads/src/game/save-schema.ts`、`games/beads/src/game/cloud-sync.ts`、`games/beads/src/game/beads-game-types.ts`
  - 改法：`BeadsSave` 新增可选稀疏字段 `bestComboByUid?: Record<string, number>`（缺省 `{}`、单值钳 `[0, 9999]`、`SAVE_VERSION` 维持 `7`）；`mergeCloudSave` 按 `Math.max` 合并；`beads-game-types.ts` 放宽 `'timer:bonus'.reason` 为 `'color-clear' | 'combo-bonus'`。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts tests/cloud-sync.test.ts tests/artisan-orders.test.ts tests/sprint.test.ts` & `node tools/scripts/check-frozen-values.mjs --game=beads`

## Task 3：游戏核心接入（递减窗口、取回限续、高阶加时飞钟、关卡分结算与声振）
- [x] **T3.1 · `FeedbackFx` 扩展通用飞钟池、计时弹跳与飘字跳分**
  - 目标：`games/beads/src/game/beads-game/feedback-fx.ts`
  - 改法：预分配 4 槽 `_timeFlies` 池 + `armTimeBonusFly(seconds, reasonKind, row, col)` + 到达触爆 `_timerBounceElapsedMs = 0`；飘字槽追加 `points` 标量；`resetForLevel()` 与 `clearComboFx()` 完整复位全部新字段（防跨关串档）。
- [x] **T3.2 · `BeadsGame` 心流连击、D-4 补偿加时与新版关卡分结算**
  - 目标：`games/beads/src/game/beads-game.ts`
  - 改法：更新 `_armPlaceActionBeat`（四阶递减窗口、累加 `_runFlowScore`、直填 `×1.2`、仅 Lv3 `+4s` / Lv4 `+6s` / 每+5拍 `+3s` 限 6 次且按 D-4 累计补偿进 `_normalColorBonusSec`、触底引爆飘字与飞钟）；更新取回续窗（最多续 1 次 `40%`，落子复位）；S2 `_maybeColorCue` 同接 `armTimeBonusFly`（该色重心格）；普通关结算切 `computeNormalLevelScore`，更新 `_clearIsNewBest` / `_settleBestByUid` / `_bestComboByUid` 并维持 `settleTotalOf` 总榜上报；`level-clear` 打开面板后在 `update` 推进 `_clearPanelAgeMs`（换关清零）。
- [x] **T3.3 · 快照分片投影与声振四阶升级（接入 `WXG-T-1293` 3 条新采样）**
  - 目标：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`
  - 改法：按 `spec.md §3.4` 补齐快照字段并登记 `snapshot-shards.ts`；`effects-dispatch.ts` 接入 `AUDIO_CLIP_COMBO_FEVER`（Lv4 Fever + `heavy` 短震）、`AUDIO_CLIP_TIME_BONUS`（飞钟加时 + `light` 短震）与 `AUDIO_CLIP_NEW_BEST`（结算破纪录 + `success` 短震）。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/combo-audio-sync.test.ts tests/effects-dispatch.test.ts tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts`

## Task 4：强感官暖木视图（心流胶囊 / 铜牌与锻金光晕飘字 / Fever 盘缘 / 飞钟弹跳 / 结算滚动与星屑）
- [x] **T4.1 · 对局页 `play-page.ts`**
  - 目标：`games/beads/src/view/play-page.ts`
  - 改法：① `drawHud` 接入 `timerBounceScale` 胶囊弹跳；② 新增 `drawFlowComboCapsule`（仅 `flowComboTier >= 1 && flowComboWindowRatio > 0` 绘制，静态零图元；优先 `blit` `comboPlaqueWood`/`comboPlaqueGold` 9-slice，缺图走程序化暖木框）；③ `drawComboVfx` 新增 Lv4 Fever 流动盘缘温光（≤1.5Hz，守 §3.8）并将飘字升格为 Lv1 暖金浮字 / Lv2 胡桃木铜牌（`comboPlaqueWood` 双腿）/ Lv3 锻金 2 层光晕（`comboPlaqueGold` 双腿）/ Lv4 熔金宽匾 3 层 α 光晕 + 微星拖尾 + `+points` 跳分；④ 新增 `drawTimeBonusFlies` 弧飞微牌 + 随行微星；全部零裸 hex、热路径零分配、`reduceMotion` 退化完整。
- [x] **T4.2 · 结算页 `view-model.ts`**
  - 目标：`games/beads/src/view/view-model.ts`
  - 改法：`drawClearContent` 接入逐星落定 `6` 枚暖金星屑、`360ms` `rollDisplayInt` 关卡总分滚动 + 锻金「新纪录」印章（`newBestBadge` 位图双腿，缺图程序化锻金胶囊）、`360ms` 豆数滚动；全部落在 `CLEAR_CONTENT_BAND` 内零重叠且经 `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts tests/bead-style-seal.test.ts`

## Task 5：专项单测、随迁单测与 `clear` 单态金样官采重抓
- [x] **T5.1 · 编写专项回归套件**
  - 目标：`games/beads/tests/flow-combo-score-and-tray-fix.test.ts`（新增）
  - 改法：完整覆盖 `spec.md §6` Scenario 1–6（无广告/禅意托盘 12 槽全命中与幽灵行透传、四阶递减窗口与取回限续 1 次、仅高阶加时 + D-4 不逃课 + 通用飞钟到达触发计时弹跳、关卡分难度/选档/直填/从容/破纪录/老档兼容与云合并、静态帧零图元与 Lv1–Lv4 铜牌/光晕/Fever/reduceMotion 断言）。
- [x] **T5.2 · 随迁旧单测 & 干净 worktree 重抓 `clear` 金样**
  - 目标：`games/beads/tests/combo-audio-sync.test.ts`、`games/beads/tests/clear-panel.test.ts`、`games/beads/tests/save-schema.test.ts`、`games/beads/tests/ui-golden.test.ts`（及 `clear` 单态金样）
  - 改法：按新契约随迁受影响断言（绝不削弱覆盖）；按 K-167 在干净 detached worktree 跑两遍确定性官采，仅更新 `clear` 1 态金样，证实其余 10 态 sha 零漂移。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/flow-combo-score-and-tray-fix.test.ts tests/combo-audio-sync.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

## Task 6：Cocos 镜像同步与全仓质量门自验
- [x] **T6.1 · 同步镜像**：运行 `pnpm run framework:sync` 并确认 `pnpm run framework:sync:check` 与 `node tools/scripts/check-assets.mjs` 通过（18 件源码镜像一致，0 孤儿 0 死登记，零新增 `.meta`）。
- [x] **T6.2 · 全量验证**：运行 `pnpm run typecheck`、`node tools/scripts/check-frozen-values.mjs --game=beads`、`pnpm run verify`，要求 **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（如实披露读数，禁止把 SKIP 报 PASS）。

## Task 7：勾选交接清单与提交推送
- [x] 勾选本文件 Task 1–6 与 `checklist.md §1–§4`（保留 `§4 [R]` 真机听感/目检与 `§5` 盲审收口未勾）。
- [x] 核对 `git status -s` 严格落在 `spec.md §4` 白名单内（⛔ 不夹带本机 `information.json` 或无关脏件），`git commit`（禁 `--no-verify`）→ `git fetch origin` → `git push origin develop`，回传提交 hash 与工具调用清单等待盲审。

---

## Review Fix Queue
*(由盲审端在发现缺陷时追加 `T-Fix-01..N`，当前为空)*
