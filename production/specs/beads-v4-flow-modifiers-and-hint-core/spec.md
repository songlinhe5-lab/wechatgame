# Wave 1-A · v4 心流修饰器安全钳位、残局拆雷与交互核心 Spec

- **Feature**: `beads-v4-flow-modifiers-and-hint-core`
- **Task ID**: `WXG-T-1349`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（Wave 1-A · 纯工程核心，0 Figma / 0 新音效）`
- **Base Commit**: `4b93577fa6f79da10c937e15992c029f75b9d8c8`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（v2.34：§3.7 整体门票 `21★`、§3.14 梯次豆冻结真源）
  - `games/beads/design/gdd/craft-stamps.md`（v1.1：S12 `定心印` 接入 `FlowModifier` 口径）
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.5 终稿总蓝图）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/lessons/` 命中条目：`K-045` / `K-052` / `K-053` / `K-055` / `K-170` / `K-243`

## 1. Why

替代已取消的旧单 `WXG-T-1346`，在不触碰任何视图渲染文件、不新增美术/音频资产的前提下，一次性完成 Wave 1 逻辑层地基：`flow-modifiers.ts` 安全钳位管线、`arcGateStars` 回调 `21★`、匠人订单 `combo-flow` 校准至 32 颗、废除 20s 退避改出错/盲点轻提示、统一残局口径、升级 `pickBestNextHint`、复建寻珠路由、补齐点空白取消选中、接入 M5 长局声景微调与 3 项核心埋点，并向 Wave 1-B（`WXG-T-1350`）导出全部只读快照字段。

## 2. What Changes

- **新增** `games/beads/src/systems/flow-modifiers.ts`：定义 `RunFlowModifiers`、硬钳位（中盘全项 `>= 4500ms`）、0 阶双态防退坑保底、模式基准（每日/冲刺统一固定）及 S12 `定心印` 开局提示槽位。
- `games/beads/src/systems/arc-ticket.ts`：`arcGateStars` 由 `24★` 口径回调为 `21★` 口径（短章 1–2 关不变）。
- `games/beads/src/systems/clear-panel.ts`：普通关匠人订单 `combo-flow` 阈值由 `7` 校准至 `FLOW_COMBO_TIERS[1]`（`32` 颗 / Lv2）。
- `games/beads/src/systems/idle-hint.ts`：`pickBestNextHint` 补齐视口优先、空槽容量、`[WXG-T-1318]` 交换环自落位守卫与距带中心最近代表珠。
- `games/beads/src/config/tuning/motion.ts`：新增纯表现常量（非 `§3`，K-052）与 `visualUrgentThresholdSec(timeTotal)` 纯函数。
- `games/beads/src/game/state.ts` & `games/beads/src/game/snapshot-shards.ts` & `games/beads/src/game/beads-game/snapshot-projection.ts`：扩展 `PLAY_SHARD_FIELDS` / `FX_SHARD_FIELDS` 只读字段；冷却分母改读 `modifiers.locateCooldownMs`；`showLocateHint` 改由 `playing && locateHintEnabled && !onboarding` 驱动（默认 `false` 保金样零漂移）。
- `games/beads/src/game/beads-game/feedback-fx.ts`：`armLocatePulse` 增 `source`/`kind` 与 `1.2s` 驻留段；新增 `armColorCompleteRing`；落子五声音阶支持收官期 `+1` 档。
- `games/beads/src/game/beads-game/game-settings.ts`：新增幂等 `setBgmDuck(ducked)` 供 U1 告急段 `0.85×` BGM 退让。
- `games/beads/src/game/beads-game/hud-router.ts`：复建 `hitLocateHintButton(x, y)` 路由分支。
- `games/beads/src/game/beads-game/board-camera-controller.ts`：`_refreshOffscreenArrow` 残局口径统一 `grid.misplacedCount + tray.holdingCount`。
- `games/beads/src/game/beads-game/board-tap-router.ts` & `games/beads/src/game/beads-game.ts`：注入 `setFlowModifiers`；废除 `IDLE_HINT_REPEAT_MS`（20s 退避）并实现出错/盲点直给轻提示；残局双口径统一；智能续选/兜底/主动寻珠三源分级 + 满槽挡路绕行；点 `PUZZLE_BAND` 内 `void` 空白静默取消选中（播 `110ms` `armDeselectDrop`）；`urgentVisual` `+2s` 迟滞防抖与 `urgentSprint`；联动 `setBgmDuck` 与收官音阶 `+1` 档；发射 `hint_triggered` / `level_fail_reason`。
- `games/beads/src/game/beads-shell.ts` & `games/beads/src/features/analytics-feature.ts`：发射/转发 `arc_gate_blocked` 及上述 2 项埋点。
- `games/beads/tests/flow-modifiers.test.ts`（新增）及受影响单测同步。

## 3. 接口、数据与数值契约

### 3.1 `systems/flow-modifiers.ts`
- `export interface RunFlowModifiers`：
  - `readonly idleDelayMs: number`（无选中中盘兜底；`>= 4500`）
  - `readonly selectedIdleDelayMs: number`（选中态中盘兜底；`>= 4500`）
  - `readonly idleEndgameMaxUnplaced: number`（残局触发阈值，统一对比 `grid.misplacedCount + tray.holdingCount`）
  - `readonly idleEndgameDelayMs: number`（残局停顿阈值）
  - `readonly locateEnabled: boolean`（左下主动「寻珠指路」启用门；0–1 阶 `false`）
  - `readonly locateCooldownMs: number`（主动寻珠冷却；`>= 4500`）
  - `readonly openingHintDelayMs: number | null`（S12 `定心印` 开局提示槽位，首点即撤；默认 `null`）
  - `readonly hintStyleTier: HintStyleTier`（`'A' | 'B'`，残局/危急可自动升 `'B'`）
  - **硬约束**：禁止包含 `lowMidComboGraceSec` 与 `flowActionScoreBonus`。
- `export const FLOW_MODIFIER_CLAMPS = Object.freeze({ minMidgameIdleMs: 4500, minSelectedIdleMs: 4500, minLocateCooldownMs: 4500 })`
- `export const TIER0_FLOW_MODIFIERS: RunFlowModifiers`：`idleDelayMs: 10000`、`selectedIdleDelayMs: 10000`、`idleEndgameMaxUnplaced: 4`、`idleEndgameDelayMs: 8000`、`locateEnabled: false`、`locateCooldownMs: 7000`、`openingHintDelayMs: null`、`hintStyleTier: 'A'`。
- `export const DEFAULT_RUN_FLOW_MODIFIERS: RunFlowModifiers`：向后兼容既有测试默认基线，但全项经 `clampRunFlowModifiers` 钳制 `>= 4500ms`，且 `locateEnabled: false`（与 `WXG-T-1309` 现网金样一致）。
- `export const FLOW_MODE_POLICY`：`daily` / `sprint` 固定统一基准（忽略个人学徒阶与 S12 印记）；`zen` 允许基础提示；`normal` 允许经钳位的个人修饰器。
- `export function clampRunFlowModifiers(mods: RunFlowModifiers): RunFlowModifiers`
- `export function resolveRunFlowModifiers(mode: GameMode, raw?: Partial<RunFlowModifiers>): RunFlowModifiers`

### 3.2 `systems/arc-ticket.ts` 与 `systems/clear-panel.ts` 与 `systems/idle-hint.ts`
- `arcGateStars(levelCount: number): number`：`levelCount <= 0 ? 0 : levelCount <= 2 ? levelCount : levelCount * STAR_MAX - Math.floor(levelCount * 2 / 3)`（9 关 `21★` / 6 关 `14★` / 3 关 `7★`）。
- `clear-panel.ts`：`artisanOrderForLevel` 剔除门改用 `FLOW_COMBO_TIERS[1]`（`32`）；`ARTISAN_ORDER_COPY['combo-flow'].desc = '单局连击达32颗'`；`evaluateArtisanOrder` 改判 `flowComboTierForStreak(ctx.maxPlaceCombo) >= 2`。
- `idle-hint.ts`：`pickBestNextHint(grid, tray, avoidColorMask, out, layout?, bandCx?, bandCy?)` 后三参可选；档位与择优序：① 托盘可放 → ② 盘面已有同色洞可直填 → ③ 拿开能露闭环洞（`freeCount > 0`、`groupSize <= freeCount` 优先、过 `[WXG-T-1318]` 交换环自落位守卫）；同档内视口（`PUZZLE_BAND`）内候选优先于视口外，组内代表珠取距 `(bandCx, bandCy)` 最近（守 `K-055`），热路径零分配。

### 3.3 `config/tuning/motion.ts` 新增表现常量（非 `§3`，K-052）
- `LOCATE_HOLD_MS = 1200`
- `URGENT_VISUAL_RATIO = 0.10`、`URGENT_VISUAL_MIN_S = 10`、`URGENT_VISUAL_MAX_S = 20`、`URGENT_VISUAL_HYSTERESIS_S = 2`、`URGENT_SPRINT_S = 5`
- `ERROR_HINT_WRONG_STREAK = 2`、`ERROR_HINT_BLIND_STREAK = 3`
- `ENDGAME_AUDIO_UNPLACED_MAX = 10`、`URGENT_BGM_DUCK_VOLUME = 0.85`、`COLOR_COMPLETE_RING_MS = 380`
- `export function visualUrgentThresholdSec(timeTotal: number): number`：`Math.min(20, Math.max(10, Math.round(Math.max(0, timeTotal) * 0.10)))`

### 3.4 快照分片扩展（供 `WXG-T-1350` 只读消费，L5）
- **`PLAY_SHARD_FIELDS` 新增**：
  - `urgentVisual: boolean`（带 `+2s` 迟滞防抖：进入 `remaining <= T_vis`，退出 `remaining > T_vis + 2`）
  - `urgentSprint: boolean`（`urgentVisual && remaining <= 5`）
  - `remainingUnplaced: number`（`grid.misplacedCount + tray.holdingCount`）
  - `fillableTotal: number`（盘面非 `void` 总格数，供 3px 进度条）
  - `hintStyleTier: HintStyleTier`（残局/濒满槽可动态升 `'B'`）
- **`FX_SHARD_FIELDS` 新增**：
  - `locatePulseSource: number`（`0=none | 1=active | 2=idle | 3=smart`）
  - `locatePulseKind: number`（`0=none | 1=empty | 2=blocking | 3=misplaced`）
  - `locateHoldProgress: number`（`0..1`，收拢 700ms 后进入 `1200ms` 驻留，任意有效操作清零）
  - `colorCompleteRingRow: number`、`colorCompleteRingCol: number`、`colorCompleteRingColorIdx: number`、`colorCompleteRingProgress: number`

### 3.5 `FeedbackFx` / `GameSettings` / `HudRouter` / 埋点
- `FeedbackFx.armLocatePulse(row, col, color, source = 1, kind = 1): void`、`clearLocateHold(): void`、`armColorCompleteRing(row, col, color): void`（烫熨激活时跳过）。
- 落子五声音阶：当 `remainingUnplaced > 0 && remainingUnplaced <= ENDGAME_AUDIO_UNPLACED_MAX` 时基调索引 `+1` 档（仍钳数组尾档）。
- `GameSettings.setBgmDuck(ducked: boolean): void`：幂等（状态未变零调用）；仅 `!bgmMuted` 时 `services.audio.play(this._bgmClip, { loop: true, volume: ducked ? 0.85 : 1 })`。
- `HudRouterHost` 增 `readonly showLocateHint: boolean`；`playing && h.showLocateHint && hitLocateHintButton(x, y)` → 托管先接管 → `sfx(AUDIO_CLIP_UI_TAP)` → `triggerLocateHint()`。
- 埋点事件名（扁平基元字段经 `AnalyticsFeature` 透传）：`hint_triggered`、`level_fail_reason`、`arc_gate_blocked`。

### 3.6 出错/盲点轻提示与点空白取消选中
- 废除 `IDLE_HINT_REPEAT_MS` 20s 退避（保留 `_idleAvoidMask` 换色，残局加速不再被误关）。
- 选中态连错 `2` 次 `wrong` 拒填 ⇒ 轻环标 1 个同色最近空格（0 空格标挡路豆；满槽无路转托盘可直清组，`source=2`）；无选中态连点 `3` 次已就位珠/空槽 ⇒ 轻亮 1 颗可动错位珠；任意有效选中/落子/取回清零计数。
- `playing` 相位点击 `PUZZLE_BAND` 内 `void` 空白底面（非珠格、非托盘、非 HUD）且存在选中锚 ⇒ 静默清选中并播 `110ms` `armDeselectDrop`（零音效、零事件污染）。
- S12 `定心印` 开局提示槽位：`openingHintDelayMs` 到点触发轻环，玩家首次有效点击即撤。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/systems/flow-modifiers.ts`
- `games/beads/tests/flow-modifiers.test.ts`

### 允许修改
- `games/beads/src/systems/arc-ticket.ts`
- `games/beads/src/systems/clear-panel.ts`
- `games/beads/src/systems/idle-hint.ts`
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/game/beads-game/hud-router.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/features/analytics-feature.ts`
- 直接受影响的既有单测（如 `arc-ticket*.test.ts`、`idle-hint*.test.ts`、`artisan-order*.test.ts`、`snapshot-shards.test.ts`、`snapshot-projection.test.ts`、`flow-hint-core.test.ts`）
- 由 `pnpm run framework:sync` 自动写入的 Cocos 镜像文件
- `production/specs/beads-v4-flow-modifiers-and-hint-core/tasks.md`
- `production/specs/beads-v4-flow-modifiers-and-hint-core/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/src/view/**`（全归 `WXG-T-1350`）
- ⛔ `games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/config/bead-material-feedback.ts`（归 `WXG-T-1350`）
- ⛔ `games/beads/design/levels/**`、`games/beads/design/art/**`、`games/beads/design/audio/**`（归独立资产轨 `1352/1354/1355`）
- ⛔ `packages/framework/src/core/**`、`games/beads/design/gdd/systems-index.md`、`games/beads/package.json`

## 5. Out of Scope（明确不做）

- ❌ 任何视图绘制、宽光晕、夹心环、3px 进度条 UI（归 `WXG-T-1350`）
- ❌ 学徒阶状态机 0→4 阶、梯次首通豆、渐进功能开启、`INTERSTITIAL_MIN_CLEARS` 3→9（归 `WXG-T-1351`）
- ❌ M4 过关烫豆四拍手作仪式（归 `WXG-T-1353`）
- ❌ 道具库存化、定格沙漏、Figma 生图、音频新采样（归 `1354/1355/1356`）

## 6. 验收场景（WHEN / THEN）

### Scenario: I-1 钳位与模式公平
- **WHEN** 传入 `idleDelayMs: 1200` / `selectedIdleDelayMs: 2000` / `locateCooldownMs: 1000`；或在 `daily` / `sprint` 模式传入个人满配修饰器
- **THEN** `clampRunFlowModifiers` 将三项全部钳至 `>= 4500`；`daily`/`sprint` 输出与 0 阶号逐字节一致。

### Scenario: 废除 20s 退避 + 出错/盲点轻提示 + 0 阶双态保底
- **WHEN** 0 阶下无选中或选中态停顿 `10s`（或 `remainingUnplaced <= 4` 停顿 `8s`）；或选中态连错 2 次；或无选中态连点 3 次已就位珠/空槽；或点空后立刻进入残局
- **THEN** 双态均触发克制兜底提示；连错 2 次/盲点 3 次当场轻标对应目标（有效动作清零计数）；点空不触发 20s 锁死且残局加速仍生效。

### Scenario: 残局统一口径与满槽挡路绕行
- **WHEN** 盘面 `misplacedCount = 2` 且托盘 `holdingCount = 5`（合计 7），阈值 `6`；或主动寻珠命中 `blocking` 且 `tray.freeCount === 0`
- **THEN** `_stepIdleHint` 与 `_refreshOffscreenArrow` 均不判残局；满槽挡路自动绕行回落 `pickBestNextHint` 指托盘可直清组。

### Scenario: 整体门票 21★ 与匠人订单 32 颗
- **WHEN** 调用 `arcGateStars(9)`、`arcGateStars(6)`、`arcGateStars(2)` 与 `artisanOrderForLevel`（`fillableTotal = 20` vs `40`）
- **THEN** 分别返回 `21`、`14`、`2`；`fillableTotal = 20` 不派 `combo-flow`，`combo-flow` 文案含 `32颗` 且 `maxPlaceCombo = 31` 判否、`32` 判真。

### Scenario: 告急迟滞防抖、点空白取消选中与声景微调
- **WHEN** `timeTotal = 150s`（`T_vis = 15s`）加时使剩余从 `15s` 跳回 `16s` 再到 `18s`；或在选中态点击 `PUZZLE_BAND` 内 `void` 空白；或 `remainingUnplaced` 降至 `10`
- **THEN** `16s` 时 `urgentVisual` 仍维持 `true`、`18s` 才退出并恢复 BGM 音量 `1`；点 `void` 清选中并播 `110ms` `armDeselectDrop`；收官 `<=10` 颗落子音阶基调 `+1` 档且不越界；默认 `showLocateHint === false`，`ui-golden` 13/13 零漂移。
