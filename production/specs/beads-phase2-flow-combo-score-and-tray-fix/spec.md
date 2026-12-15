# Spec: 阶段 2 感官升级包 D1——真机托盘热修、心流四阶连击、关卡分与通用飞钟结算

- **Feature**: `beads-phase2-flow-combo-score-and-tray-fix`
- **Task ID**: `WXG-T-1291`（阶段 2 `2.8d-1` 包 D1；优先收编真机 P1 托盘点不中热修 + 心流四阶递减连击 + 关卡分与排行闭环 + 暖木铜牌/锻金光晕飘字 + 原 `WXG-T-1282` `TODO-J4-3` 核心半「通用 `+Xs` 飞钟弹跳 + 结算星屑与数字滚动」）
- **Target**: `games/beads`（纯游戏侧 + 同步 Cocos 镜像；**零改动** `packages/framework/**`；**零新增 `games/beads/src/**/*.ts`**）
- **Orchestration Mode**: 跨域编排子包（规划 / 玩法数值 / 动效呈现 / 存档与排行 / QA 基线，承接 `WXG-T-1273` 感官升级与 2026-12-15 真机反馈拍板）
- **Base Commit**: `82862fb8`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md` §3.10 / §3.11（本单顺延至 **v2.27**：修订 D6 结算展示关卡分、新增普通关 `FLOW_COMBO_*` 四阶递减连击与 `LEVEL_SCORE_*` 新版 C7 关卡分常量、抬升 `SETTLE_SCORE_MAX`；注：v2.26 `AUDIO_CLIP_TOTAL = 32` 已由前置声音批 `WXG-T-1293` 落地）
  - **前置已落库资产（直接消费，禁止再改生图/烧音）**：
    - `WXG-T-1292`（`2.8d-0A` Figma MCP 暖木 UI 切图）：`games/beads/design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready/{ui_combo_plaque_wood_9s.png,ui_combo_plaque_gold_9s.png,ui_badge_new_best.png}`（本单拷入 `games/beads/cocos/assets/textures/` 并接入 `DIALOG_CONTENT_TEXTURES` + `BITMAP_ASSETS` 走 `menuBitmapReady` 双腿；`ui_curtain_linen.jpg` 留归包 D2）
    - `WXG-T-1293`（`2.8d-0B` ElevenLabs 真采样 v3）：`AUDIO_CLIP_COMBO_FEVER`（`sfx_combo_fever`）、`AUDIO_CLIP_TIME_BONUS`（`sfx_time_bonus`）、`AUDIO_CLIP_NEW_BEST`（`sfx_new_best`）已于 `AUDIO_CLIP_TOTAL = 32` 烧入 `audioAssets.ts`（95.6 KB / 120 KB），本单直接接线派发！
  - `games/beads/design/gdd/score-combo.md`、`games/beads/design/ux/ux-spec.md` §3.4 / §5、`docs/architecture/ui-architecture-beads.md` §12（登记 `clear` 单态金样变更）
  - `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` & `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`
  - 知识库必读：`K-052`（动效时长影响事件帧即玩法时序）、`K-167`（干净 detached worktree 官采金样两遍自证）、`K-186`（整体缩放统一换算器）、`K-249`（固定槽位池满优先回收已到期槽）、`K-253`（金样 rig 位图可达性）

---

## 1. 背景与用户拍板（2026-12-15）

ABC 包真机实测暴露 1 个 P1 Bug 与 4 项心流瓶颈，用户拍板 `Q1-B / Q2-A / Q3-A / Q4-A`：

1. **真机 P1 托盘点不中热修（Q1-B）**：`WXG-T-1289` 把 `snap.trayCanExpand` 绑定 `isPlacementAdUsable` 后，`play-page.ts::drawTray` 在无广告位/禅意下画 `1` 行，但 `beads-game.ts::_trayDrawRows()` 漏接门控仍算 `2` 行，导致命中区上移 `48px`，真机 12 槽 100% 点不中；顺带修 `drawBrushPowerupFx`。
2. **心流四阶递减连击（Q3-A + D-4）**：改用递减窗 `[3.2,3.0,2.4,1.9,1.5]s`、四阶 `[3,6,10,15]`、倍率 `[1.0,1.5,2.5,4.0,5.0]`、取回限续 1 次 `40%` 窗、直填 `×1.2`；仅高阶奖时（Lv3 `+4s` / Lv4 `+6s` / Lv4 每 `+5` 拍 `+3s`）并按 D-4 累计补偿保判星公平。冲刺与匠人订单保持零回归。
3. **关卡分与排行闭环（Q2-A + Q4-A）**：局内无常驻计分板，连击时滑出暖木心流胶囊 + 落点跳分；普通关结算切换新版 C7 关卡分，复用 `settleBestByUid`（上限 `999999`，无损兼容老档并续接 `settleTotalOf` 好友总榜），新增可选稀疏字段 `bestComboByUid`（`SAVE_VERSION` 保持 `7`）。
4. **暖木演出 + 通用飞钟 + `ClearPanel` 定稿（收编 `J4-3` 核心半）**：S2 清色与高阶连击共用 `550ms` 暖金弧飞 + 闹钟弹跳；飘字升格为暖木铜牌/锻金宽匾 + 3 层 α 光晕 + 微星拖尾 + Lv4 盘缘温光（≤1.5Hz）；`ClearPanel` 一次定稿（星屑 + `360ms` 滚动 + 锻金新纪录印章），仅重抓 `clear` 1 态金样。

---

## 2. 架构边界与铁律约束

- **L1**：零新增/编辑 `.scene` / `.prefab` / `.meta`；零新增 `games/beads/src/**/*.ts`。
- **L2 / L3**：零改动 `packages/framework/**`；`games/beads/src` 无 `import 'cc'`。
- **L4**：零 `Math.random()`（星屑、光晕、微星拖尾与飞钟弧线全部确定性公式/黄金角派生）。
- **L5**：`buildRenderModel()` 只读；所有心流胶囊 / 飞钟 / 计时胶囊弹跳 / 结算滚动状态均由 `BeadsGame`/`FeedbackFx` 投影进 `BeadsSnapshot` 并登记于 `snapshot-shards.ts`。
- **热路径零分配 & ES5 合规**：飞钟池（4 槽）、飘字池（4 槽）、星屑/胶囊顶点 scratch 均预分配复用；源码零对象 spread（`check:es5spread` 全绿）；零裸 hex（全走 `WOOD_CONTROL_INK` / `palette`）。
- **§3.8 红线**：零位移屏震；Lv4 Fever 盘缘流动呼吸 ≤ `1.5Hz`（< 3Hz 红线）；所有单次包络 0 往复；`reduceMotion` 全链路优雅退化（静态终值/静态柔金框/无弹跳形变）。
- **音频包体**：直接消费 `WXG-T-1293` 已烧入的 3 条新 clip（`AUDIO_CLIP_COMBO_FEVER` / `AUDIO_CLIP_TIME_BONUS` / `AUDIO_CLIP_NEW_BEST`），本单**零新增音频文件**，`AUDIO_CLIP_TOTAL = 32` 不动。
- **美术资产双腿（K-253）**：将 `WXG-T-1292` 产出之 3 张 `cocos-ready` PNG 拷入 `games/beads/cocos/assets/textures/` 并登记于 `DIALOG_CONTENT_TEXTURES`（`comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge`）与 `BITMAP_ASSETS`；视图侧走 `menuBitmapReady(...) ? blit : 程序化暖木兜底` 双腿（保证 headless/单测/金样 rig 零缺图崩坏，`check:assets` 0 孤儿 0 死登记；`.png.meta` 留待用户本地开 Cocos Creator 自动生成，⛔ 严禁手造 `.meta`）。

---

## 3. 接口、数据与数值契约

### 3.1 真机 P1 托盘单源门控修复（`beads-game.ts` & `play-page.ts`）

- `BeadsGame` 新增唯一私有判定方法 `_trayCanExpand(): boolean`：
  ```ts
  private _trayCanExpand(): boolean {
    return this._mode !== 'zen'
      && this._tray.canExpand
      && (this._debugPlaytest || isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.trayExpand));
  }
  ```
- `_trayDrawRows()` 与全部 3 处 `trayCanExpand` getter（`snapshotSource` / `hud` / `controls`）**统一改调 `this._trayCanExpand()`**（根治渲染 `rows = 1` vs 命中 `rows = 2` 错位 `48px`）。
- `play-page.ts::drawBrushPowerupFx` 同步改用 `const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);` 后再调 `flightTrayLayoutFor(rows)`。

### 3.2 心流四阶连击与关卡分冻结常量（`systems-index.md` v2.27 ↔ `config/tuning/gameplay.ts`）

> ⛔ `COMBO_WINDOW_S = 5.0`、`COMBO_STREAK_TIERS = [2, 4, 7]`、`COMBO_TIER_MULTIPLIERS = [2, 3, 5]`、`SCORE_PER_BEAD = 10` 及 `normalSettleScore()` 保持原值原签名（保障 `SprintTracker`、`daily` 与 `artisan-orders` 零回归）。

在 `config/tuning/gameplay.ts` 新增并经 `config/tuning.ts` 导出（同步登记 `systems-index.md §3.10` v2.27，标量常量须逐一过 `check:frozen-values`）：

| 常量名 | 值 | 语义 |
|---|---:|---|
| `FLOW_COMBO_TIERS` | `[3, 6, 10, 15]` | 普通关动作拍四阶阈值（Lv1 顺手 / Lv2 一气呵成 / Lv3 行云流水 / Lv4 匠心入微 Fever） |
| `FLOW_COMBO_WINDOWS_S` | `[3.2, 3.0, 2.4, 1.9, 1.5]` | 对应 Lv0..Lv4 衰减窗口（秒），越高级越难维持 |
| `FLOW_COMBO_MULTIPLIERS` | `[1.0, 1.5, 2.5, 4.0, 5.0]` | 对应 Lv0..Lv4 关卡落珠分倍率（封顶 `×5.0`） |
| `FLOW_COMBO_RETRIEVE_EXTEND_RATIO` | `0.4` | 盘→托取回在活跃连击期内至多续 1 次当前档窗口的 `40%`（封顶当前档窗口，零增 streak；下次落子重置续窗权） |
| `FLOW_COMBO_DIRECT_FILL_MUL` | `1.2` | 盘内直填精准落子单拍得分加成 |
| `FLOW_COMBO_BONUS_SEC_LV3` | `4` | Lv3 首次达成奖励时间（秒） |
| `FLOW_COMBO_BONUS_SEC_LV4` | `6` | Lv4 首次达成奖励时间（秒） |
| `FLOW_COMBO_MILESTONE_STEP` | `5` | Lv4 之后每 `+5` 拍触发里程碑（`20 / 25 / 30…`） |
| `FLOW_COMBO_MILESTONE_BONUS_SEC` | `3` | Lv4 里程碑奖励时间（秒） |
| `LEVEL_SCORE_PER_BEAD` | `100` | 普通关单颗归位基础分 |
| `LEVEL_SCORE_SPEED_SCALE` | `1500` | 结算余时占比速度奖满额 |
| `LEVEL_SCORE_STAR3_BONUS` | `1000` | 3★ 满星技艺奖 |
| `LEVEL_SCORE_NO_POWERUP_BONUS` | `500` | 零道具无瑕技艺奖 |
| `LEVEL_SCORE_NO_EXPAND_BONUS` | `300` | 未扩托盘技艺奖 |
| `LEVEL_SCORE_CALM_MUL` | `0.5` | 从容一局（1★ 封顶）关卡分系数 |
| `LEVEL_SCORE_TIER_MULS` | `[1.0, 1.25, 1.55, 1.9]` | 关卡难度系数（`level.tier` 0=简单 / 1=中等 / 2=难 / 3=超难） |
| `LEVEL_SCORE_BOSS_MUL` | `2.2` | Boss 关难度系数（覆盖 `tier` 系数） |
| `LEVEL_SCORE_CLOCK_MULS` | `[1.0, 1.15, 1.3]` | 进场选档挑战乘区（1★=`1.0` / 2★=`1.15` / 3★=`1.3`） |
| `SETTLE_SCORE_MAX` | `999999` | 抬升单关历史最高分钳制上界（`settleBestByUid` 兼容 0–4200 老档，无损保留） |

配套纯函数（同驻 `config/tuning/gameplay.ts` 并经 `config/tuning.ts` 导出）：
- `flowComboTierForStreak(streak: number): number` → 返回 `0..4`；
- `flowComboWindowForTier(tier: number): number` → 钳 `[0, 4]` 返 `FLOW_COMBO_WINDOWS_S[t]`；
- `flowComboMultiplierForTier(tier: number): number` → 钳 `[0, 4]` 返 `FLOW_COMBO_MULTIPLIERS[t]`；
- `computeFlowBeatPoints(placedCount: number, tier: number, isDirectFill: boolean): number` → `Math.round(Math.max(0, placedCount) * LEVEL_SCORE_PER_BEAD * flowComboMultiplierForTier(tier) * (isDirectFill ? FLOW_COMBO_DIRECT_FILL_MUL : 1))`；
- `levelDifficultyMultiplier(levelTier: number, isBoss: boolean): number` → Boss 返 `2.2`，否则钳 `[0, 3]` 返 `LEVEL_SCORE_TIER_MULS[t]`；
- `clockTierMultiplier(entryTier: number): number` → 钳 `[1, 3]` 返 `LEVEL_SCORE_CLOCK_MULS[t - 1]`；
- `computeNormalLevelScore(params: NormalLevelScoreParams): number`：
  ```ts
  export interface NormalLevelScoreParams {
    readonly runPoints: number;
    readonly stars: number;
    readonly ratio: number;
    readonly powerupsUsed: number;
    readonly expandUsed: boolean;
    readonly levelTier: number;
    readonly isBoss: boolean;
    readonly entryTier: number;
    readonly calmMode: boolean;
  }
  ```
  算式：`raw = max(0, runPoints) + Math.round(clamp01(ratio) * LEVEL_SCORE_SPEED_SCALE) + (stars >= 3 ? LEVEL_SCORE_STAR3_BONUS : 0) + (powerupsUsed <= 0 ? LEVEL_SCORE_NO_POWERUP_BONUS : 0) + (!expandUsed ? LEVEL_SCORE_NO_EXPAND_BONUS : 0)`；再乘 `levelDifficultyMultiplier * clockTierMultiplier * (calmMode ? LEVEL_SCORE_CALM_MUL : 1)`，四舍五入后钳 `[0, SETTLE_SCORE_MAX]`。

### 3.3 动效常量、通用飞钟与四阶连击纯函数（`config/tuning/motion.ts` / `systems/combo-vfx.ts` / `view/scene-vfx.ts`）

- `config/tuning/motion.ts` 新增（呈现层参数，不进 §3）：
  - `COMBO_TOAST_LV4_MS = 850`、`COMBO_STAR_COUNT_LV4 = 10`、`COMBO_VFX_LV4_MS = 420`；
  - `TIME_FLY_POOL_MAX = 4`、`TIME_FLY_MS = 550`、`TIMER_BOUNCE_MS = 260`、`TIMER_BOUNCE_SCALE_MAX = 1.14`；
  - `CLEAR_ROLL_MS = 360`、`CLEAR_STAR_SPARK_COUNT = 6`、`CLEAR_STAR_SPARK_MS = 360`；
  - `FLOW_FEVER_RIM_PERIOD_MS = 900`（`1.11 Hz ≤ 1.5 Hz < 3 Hz`）。
- `systems/combo-vfx.ts`：
  - `comboVfxSpec(tier)` 支持 `tier === 4`（`{ tier: 4, kind: 'burst', durationMs: COMBO_VFX_LV4_MS }`）；`comboStarCount(4)` 返回 `COMBO_STAR_COUNT_LV4`；
  - `comboToastText(streak, tier)`：在普通关四阶下 `streak < 3` 返 `''`（兼容 sprint 传 `tier === 1 && streak >= 2` 不破坏既有单测：**修正**——保持 `streak < 2` 返 `''`，`tier === 1` 返 `×${streak}`，`tier === 2` 返 `一气呵成 ×${streak}`，`tier === 3` 返 `行云流水 ×${streak}`，`tier >= 4` 返 `匠心入微 ×${streak}`；普通关只在 `streak >= 3` 时入队）；
  - `systems/clear-panel.ts` 新增导出 `CLEAR_COMBO_TIER4_PREFIX = '匠心入微'`，更新 `clearComboLabel(maxCombo)` 按 `flowComboTierForStreak(n)` 输出（`< 6` 空 / `6..9` 一气呵成 / `10..14` 行云流水 / `≥ 15` 匠心入微）。
- `view/scene-vfx.ts` 新增 3 个零分配纯函数：
  1. `timeFlyPointInto(progress, x0, y0, x1, y1, out)`：二次贝塞尔柔和上弧（控制点中点向左/上偏 `56px`），`alpha` 前 `15%` 淡入、末 `20%` 收拢；
  2. `timerBounceScale(progress, reduceMotion)`：`reduceMotion` 返 `1`，否则单峰 `1 + (TIMER_BOUNCE_SCALE_MAX - 1) * sin(π·p)`；
  3. `rollDisplayInt(target, elapsedMs, durationMs, reduceMotion)`：`reduceMotion` 或 `elapsedMs >= durationMs` 返 `Math.round(target)`，否则 ease-out cubic `Math.round(target * (1 - (1 - t)^3))`。

### 3.4 状态、事件、存档与快照字段契约

- `beads-game-types.ts`：
  - `'timer:bonus'` 的 `reason` 放宽为 `'color-clear' | 'combo-bonus'`（向后兼容）。
- `game/save-schema.ts` & `game/cloud-sync.ts`：
  - `BeadsSave` 新增可选稀疏账 `bestComboByUid?: Record<string, number>`（单关历史最高连击，`normalizeBeadsSave` 缺省归 `{}`、单值钳 `[0, 9999]`、`SAVE_VERSION` 保持 `7` 不升版；`mergeCloudSave` 按 `Math.max` CRDT 合并）。
- `BeadsGame` 运行态与触发：
  - 新增 `_runFlowScore = 0`（局内动作拍落珠分累计，换关/重试清零，随 `CrashSnapshot` 保留以防杀进程丢分）、`_retrieveExtendedSincePlace = false`（本轮落子间隙是否已续过 1 次窗，每次有效落子复位 `false`）、`_comboBonusTimeGivenMask = 0`（bit 0 = Lv3 首次加时、bit 1 = Lv4 首次加时，防断连后反复刷同一档首达加时！Lv4 每 +5 拍里程碑按 `_comboBonusMilestoneCount` 上限钳每关最多 6 次防恶意刷表）、`_clearIsNewBest = false`、`_clearScorePrevBest = 0`、`_clearPanelAgeMs = 0`（结算面板打开后累积 ms，驱动 `360ms` 滚动与星屑）。
  - `_armPlaceActionBeat(row, col, batchId, pushedFlight, placedCount, isDirectFill)`：
    - 先算 `nextStreak = this._placeStreak + 1`、`tier = flowComboTierForStreak(nextStreak)`、`windowS = flowComboWindowForTier(tier)`；
    - 置 `this._placeWindow = windowS`、`this._placeWindowMax = windowS`、`this._retrieveExtendedSincePlace = false`；
    - 累加 `beatPoints = computeFlowBeatPoints(placedCount, tier, isDirectFill)` 到 `this._runFlowScore`；
    - 判定是否触发高阶加时 `bonusSec`（仅 `this._mode === 'normal'`）：
      - 首次达 Lv3（`tier === 3` 且未发过 Lv3 首达）⇒ `+4s`；
      - 首次达 Lv4（`tier === 4` 且未发过 Lv4 首达）⇒ `+6s`；
      - Lv4 后每 `+5` 拍（`streak > 15 && (streak - 15) % 5 === 0` 且里程碑加时次数 `< 6`）⇒ `+3s`；
    - 若 `bonusSec > 0`：立即调用 `this._timer.addTime(bonusSec, this._timer.total)`，实际到账 `(after - before)` 按 D-4 累计进 `this._normalColorBonusSec`（非 Boss 关保护判星不逃课），并发 `'timer:bonus'`（`reason: 'combo-bonus', colorIdx: 0`）；
    - 将 `beatPoints` 与 `bonusSec` 一并写入 `_pendingCombos` 槽，在末珠真实触底帧 `_fireComboBeat` 引爆：弹强化飘字（带 `+beatPoints`）、播对应四阶 VFX、`bonusSec > 0` 时调用 `this._fx.armTimeBonusFly(bonusSec, 1, row, col)` 飞向闹钟！
  - S2 清色奖秒 `_maybeColorCue`：发 `'timer:bonus'`（`reason: 'color-clear'`）同帧，计算该色已归位格重心 `(centerRow, centerCol)`，调用 `this._fx.armTimeBonusFly(seconds, 0, centerRow, centerCol)` 飞向闹钟！
  - 结算 `level-clear` 普通关分支：`game._lastSettleScore = computeNormalLevelScore(...)`；对比 `prevBest = game._settleBestByUid[settleKey] ?? 0`，记录 `_clearIsNewBest = game._lastSettleScore > prevBest`（首通有分亦标新纪录），刷新 `_settleBestByUid` 与 `_bestComboByUid` 并沿既有 `settleTotalOf` 通道上榜。
- `game/state.ts` & `game/snapshot-shards.ts` & `snapshot-projection.ts` 新增快照字段（全部登记对应片）：
  - **play / fx 片**：
    - `flowComboStreak: number`（当前活跃连击拍，非 normal 或 0 时为 0）
    - `flowComboTier: number`（`0..4`）
    - `flowComboMultiplier: number`（`1..5`）
    - `flowComboWindowRatio: number`（`0..1`，剩余窗 / 当前档满窗）
    - `comboToastPoints: number[]`（长度 `COMBO_TOAST_POOL_MAX`，与现有 `comboToast*` 并列）
    - `timeFlyCount: number`、`timeFlySeconds: number[]`、`timeFlyReason: number[]`、`timeFlyRows: number[]`、`timeFlyCols: number[]`、`timeFlyProgress: number[]`（长度 `TIME_FLY_POOL_MAX = 4`）
    - `timerBounceProgress: number`（`0..1`，0 = 未弹跳）
  - **clear 片**：
    - `clearScore: number`（本局关卡总分；普通/每日结算投影）
    - `clearIsNewBest: boolean`（是否刷新本关纪录）
    - `clearDifficultyMul: number`（`难度 × 选档` 综合倍率，供结算副行展示）
    - `clearPanelAgeMs: number`（结算打开后经过 ms，驱动 `360ms` 分数/豆数滚动与星屑；静态默认帧为 `0`；金样测试 `clear` 稳态设为 `>= CLEAR_ROLL_MS` 保证终值确定性渲染）

### 3.5 视图渲染与声振契约（`play-page.ts` / `view-model.ts` / `effects-dispatch.ts`）

1. **倒计时胶囊弹跳（`play-page.ts::drawHud`）**：`snap.timerBounceProgress > 0` 时对胶囊宽高与暖金外光按 `timerBounceScale` 居中缩放；为 `0` 时与现代码逐字节一致（静态 `play` 零漂移）。
2. **暖木心流胶囊（`play-page.ts::drawFlowComboCapsule`）**：仅 `snap.mode === 'normal' && snap.flowComboTier >= 1 && snap.flowComboWindowRatio > 0` 绘制，锚在闹钟胶囊正下方 `10px` 净空处（`188×34` 暗胡桃木底 + 锻金描边 + 左侧倍率徽标 `×1.5/×2.5/×4/×5` + 右侧 `连击 ×N` + 底部 `5px` 实时收缩熔金进度条；`reduceMotion` 静态无动画闪动）。
3. **Lv4 Fever 盘缘流光（`play-page.ts::drawComboVfx`）**：`snap.flowComboTier >= 4 && snap.flowComboWindowRatio > 0` 时沿盘面外缘绘双层暖金温光框（正弦呼吸周期 `FLOW_FEVER_RIM_PERIOD_MS = 900ms`，α ∈ `[0.16, 0.34]`；`reduceMotion` 恒定 `0.24` 静止框）。
4. **飘字美术升级（`play-page.ts::drawComboVfx` §3）**：
   - Lv1：暖金描边浮字 + 下行小号 `+N` 跳分；
   - Lv2：胡桃木圆角小铜牌底框 + 琥珀金描边 + 暖金字 + `+N` + 4 枚微星；
   - Lv3：锻金压花牌 + 2 层 α 叠层柔光晕 + 拖尾微星 + `+N`；
   - Lv4：熔金宽匾 + 3 层 α 叠层柔光晕（`0.18 / 0.11 / 0.06`）+ 弧线流金星尾 + `+N`；
5. **通用 `+Xs` 飞钟通道（`play-page.ts::drawTimeBonusFlies`）**：遍历 `snap.timeFlyCount`，调用 `timeFlyPointInto` 自起格中心沿弧飞向闹钟胶囊中心，绘暖金圆角微牌 `+Xs`（`reason === 1` 叠琥珀金外环区分高连击加时）与 2 枚随行微星；`reduceMotion` 在起格上方原地淡出 `+Xs`。
6. **结算面板（`view-model.ts::drawClearContent`）**：
   - 逐星入场时为最新落地星绘 `6` 枚放射暖金星屑（仅在 `0 < clearStarPopProgress < 1 && !reduceMotion` 时绘制）；
   - 普通关展示 `rollDisplayInt(snap.clearScore, snap.clearPanelAgeMs, CLEAR_ROLL_MS, snap.reduceMotion)` 暖金总分（带千分位）+ `clearIsNewBest` 时右侧盖锻金「新纪录」胶囊印章；发豆行 `+N 豆` 同走 `rollDisplayInt`；
   - 全部坐标严守 `CLEAR_CONTENT_BAND`（`456×256`）内零重叠，经 `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。
7. **声振四阶升级与真采样接线（`effects-dispatch.ts` & `beads-game.ts`）**：
   - 普通关 `combo:up`：`tier 1..3` 沿既有 `sfx_combo_t1/t2/t3` + 触觉 `light`/`medium`/`medium`；**`tier >= 4`（Lv4 Fever 达成与每 +5 拍里程碑）直接派发 `AUDIO_CLIP_COMBO_FEVER` + 触觉 `heavy`**；
   - `timer:bonus`（`reason === 'combo-bonus'` 或 `'color-clear'` 飞钟到达闹钟帧）：直接派发 **`AUDIO_CLIP_TIME_BONUS`** + 触觉 `light`；
   - 结算面板揭晓且 `clearIsNewBest === true` 时：派发 **`AUDIO_CLIP_NEW_BEST`** + 触觉 `success`。
8. **3 张新暖木 UI 贴图双腿接线（`config/tuning/dialog.ts` / `config/bitmap-assets.ts` / `play-page.ts` / `view-model.ts`）**：
   - `comboPlaqueWood`（`ui_combo_plaque_wood_9s.png`，9-slice `nineSliceFx`）→ Lv2 铜牌飘字 & Lv1–Lv2 心流胶囊底板（缺图走程序化暗胡桃木圆角底框）；
   - `comboPlaqueGold`（`ui_combo_plaque_gold_9s.png`，9-slice `nineSliceFx`）→ Lv3/Lv4 锻金宽匾飘字 & Lv3–Lv4 心流胶囊底板（缺图走程序化锻金框 + 多层 α 光晕）；
   - `newBestBadge`（`ui_badge_new_best.png`）→ 结算木牌「新纪录」徽章底图（右侧缎带叠清晰锐利 `新纪录` 文字；缺图走程序化锻金胶囊）。

---

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增（1 份测试文件 + 3 张从 `WXG-T-1292` `cocos-ready/` 拷入的 UI 切图，零新增 `src/*.ts`、零新增 `.meta`）
- `games/beads/tests/flow-combo-score-and-tray-fix.test.ts`
- `games/beads/cocos/assets/textures/ui_combo_plaque_wood_9s.png`（自 `design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready/` 原样拷入）
- `games/beads/cocos/assets/textures/ui_combo_plaque_gold_9s.png`（同上）
- `games/beads/cocos/assets/textures/ui_badge_new_best.png`（同上）

### 允许修改
- **规范与变更单（4 件）**：
  - `games/beads/design/gdd/systems-index.md`（v2.27：D6 修订注 + §3.10 `FLOW_COMBO_*` / `LEVEL_SCORE_*` / `SETTLE_SCORE_MAX`）
  - `games/beads/design/gdd/systems-index-changelog.md`（追加 v2.27 行）
  - `games/beads/design/gdd/score-combo.md`（同步普通关四阶心流连击与新版 C7 关卡分）
  - `docs/architecture/ui-architecture-beads.md`（§12 登记 `clear` 单态金样变更）
- **源码（18 件，同步生成 Cocos 镜像 18 件，零新增 `src/*.ts`）**：
  - `games/beads/src/config/tuning/gameplay.ts`
  - `games/beads/src/config/tuning/motion.ts`
  - `games/beads/src/config/tuning/dialog.ts`（登记 `comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge` 三键）
  - `games/beads/src/config/bitmap-assets.ts`（登记 3 张新贴图路径，保证 `check:assets` 0 孤儿 0 死登记）
  - `games/beads/src/systems/combo-vfx.ts`
  - `games/beads/src/systems/clear-panel.ts`
  - `games/beads/src/game/beads-game-types.ts`
  - `games/beads/src/game/save-schema.ts`
  - `games/beads/src/game/cloud-sync.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/game/beads-game/effects-dispatch.ts`
  - `games/beads/src/game/beads-game/snapshot-projection.ts`
  - `games/beads/src/view/scene-vfx.ts`
  - `games/beads/src/view/play-page.ts`
  - `games/beads/src/view/view-model.ts`
  *(注：共 18 件源码 + 18 件对应 `games/beads/cocos/assets/scripts/game/**` 镜像，由 `pnpm run framework:sync` 自动写入)*
- **随迁测试与金样（按需，不得削弱断言）**：
  - `games/beads/tests/combo-audio-sync.test.ts`
  - `games/beads/tests/clear-panel.test.ts`（或既有结算面板单测）
  - `games/beads/tests/save-schema.test.ts`
  - `games/beads/tests/ui-golden.test.ts` 及其 `clear` 单态金样夹具（仅 `clear` 1 态允许更新，其余 10 态零改动）
- **交接进度**：
  - `production/specs/beads-phase2-flow-combo-score-and-tray-fix/tasks.md`
  - `production/specs/beads-phase2-flow-combo-score-and-tray-fix/checklist.md`

### ⛔ 严禁触碰
- `packages/framework/**`
- 任何 `.scene` / `.prefab` / `.meta` 与 `games/beads/cocos/settings/**`
- `games/beads/src/systems/sprint.ts`（冲刺契约不动）
- 任何音频资产（`sfx-raw/*`、`audioAssets.ts`、`audio-voices.ts` —— 3 条新采样已由 `WXG-T-1293` 预烧入，本单只消费不重烧）与白名单外的美术贴图资产
- `clear` 之外的任何 UI 金样夹具及 `bead-style-seal` 封箱夹具期望值

---

## 5. Out of Scope（本单明确不做，归 `2.8d-2` 包 D2）

- 380ms 暖木工坊进关卷帘轻转场（归包 D2）
- 取消选中 `110ms` 缓落归位 & 托盘扩容 `220ms` 抽屉展开（归包 D2）
- `WXG-T-1283`（`JV-1` 48×48 全开感官性能压测）与 `WXG-T-1284`（`JV-2` 真机多端体感听觉终验卡）（归包 D2）
- 局内常驻实时总分 HUD 数字（用户已拍板 Q2-A：先不加，体验后再定）
- 单关微信好友榜 UI 面板（本单先把每关最高分与最高连击写进存档并续接既有总榜）

---

## 6. 验收场景（WHEN / THEN）

1. **S1 · 托盘 12 槽命中回归**：WHEN `isPlacementAdUsable(..., trayExpand) === false` 或 `mode === 'zen'`（1 行 12 槽）点击 `trayLayout(1)` 槽心 `c`；THEN `hitTraySlot` 返 `c`、`selectTraySlot(c)` 发 `tray:selected`；点击旧幽灵行（上方 48px）不中托盘并透传盘面。
2. **S2 · 四阶递减窗与取回限续**：WHEN 普通关连击达 `3 / 6 / 10 / 15`；THEN 档位 `Lv1..Lv4`、窗口 `3.0/2.4/1.9/1.5s`、倍率 `×1.5/×2.5/×4.0/×5.0`；活跃期首次盘→托取回续窗 `+40%`（封顶满窗、零增 streak），同间隙第二次不再续窗直至下次有效落子；超窗/错色归 0。
3. **S3 · 高阶奖时 + 飞钟 + D-4 防逃课**：WHEN 达 `Lv1/Lv2`；THEN 无奖时。WHEN 首达 `Lv3/Lv4` 或里程碑 `20`；THEN 奖 `+4s/+6s/+3s`（首达不重领、里程碑封顶 6 次），触底帧发 `timer:bonus(combo-bonus)` + `timeFly` 飞钟 → `timerBounceProgress > 0`；到账秒计入 D-4 补偿不破判星。S2 清色奖秒复用同通道。
4. **S4 · 关卡分、存档兼容与总榜**：WHEN 1★ vs 3★ 同操作通关；THEN 3★ 分恰为 1★ 的 `1.30×`，叠加难度 `1.25..2.2×`、直填 `×1.2`、从容 `0.5×`。WHEN 载入旧 v7 `settleBestByUid: { L00001: 3800 }`；THEN 旧值保留、`bestComboByUid` 归 `{}`，新分 `8500` 置 `clearIsNewBest = true` 并上报 `settle-total`；云合并取 `Math.max`。
5. **S5 · 视觉演出与 `reduceMotion`**：WHEN `flowComboTier === 0`；THEN 心流胶囊/飘字/Fever 盘缘/飞钟均 **0 图元**（`play` 金样零漂移）。WHEN `Lv1..Lv4`；THEN 依次展示胶囊、铜牌/宽匾/多层光晕/微星与 Lv4 盘缘温光（≤1.5Hz）；`reduceMotion` 退化静态且结算直出终值。
6. **S6 · 官采重抓与门禁**：WHEN detached worktree 重抓 `clear` 金样；THEN 两遍 sha 全等，仅 `clear` 更新，其余 10 态与 `bead-style-seal` 12/12 零漂移，`pnpm run verify` 26/26 全绿。
