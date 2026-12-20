# Beads Phase 0A — Flow Modifiers Core Spec

> [!CAUTION]
> ⛔ **本交接单（`WXG-T-1346`）已于 2026-12-20 取消作废，禁止任何执行端 IDE 施工。**  
> 原因：按 v3 总蓝图深度 Review，原 v1 下限（`2000ms` / `1500ms` / `lowMidComboGraceSec`）存在提示挂机与残局漏算托盘珠漏洞。请等待风险前置单 **`WXG-T-1348`** 完结后，按替代新单 **`WXG-T-1349`**（新 0A）施工。

- **Feature**: `beads-phase0-flow-modifiers-core`
- **Task ID**: `WXG-T-1346`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（0 期 · 包 0A 逻辑基建，与 WXG-T-1347 0B 白名单零交集并行）`
- **Base Commit**: `924f8b42dd1eaac96cc830b0406660fb77a9f513`
- **Authoritative Sources**:
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（§2 总体架构、§3 0 期详细落地方案）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源；**本单零修改 §3**）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge` 活跃教训：`K-012`（表现层时长不进 §3）、`K-045`（多件提交核归属）、`K-046`（领号防撞）、`K-052`（不决定落子帧）、`K-055`（最近珠判定禁取行主序首项）、`K-243`（不碰并发预存脏件）

## 1. Why

将提示时间与低中阶心流微容错收口为纯数据 `FlowModifier` 修饰器管线，并拆除现役代码中的两处隐蔽耦合陷阱（`_idleNeedMs === IDLE_HINT_DELAY_MS` 精确相等判定、寻珠冷却条分母写死 `4000ms`），为 1–4 期匠艺阶与限时心流强态提供零回归、可隔离、硬钳位的逻辑基建。

## 2. What Changes

- **新增** `games/beads/src/systems/flow-modifiers.ts`：engine-free 纯数据修饰器契约、全局安全钳位 `FLOW_MODIFIER_CLAMPS`、模式隔离表 `FLOW_MODE_POLICY`、默认基线 `DEFAULT_RUN_FLOW_MODIFIERS` 与纯函数 `clampRunFlowModifiers` / `resolveRunFlowModifiers`。
- **修改** `games/beads/src/game/beads-game.ts`：
  - 持有 `_flowMods`（默认 `DEFAULT_RUN_FLOW_MODIFIERS`），暴露 `setFlowModifiers(mods)` 与只读 getter `flowModifiers`；
  - 新增显式布尔 `_idlePenalized` 替代 `_idleNeedMs === IDLE_HINT_DELAY_MS` 判断；
  - `_stepIdleHint`、`triggerLocateHint` 改为消费 `_flowMods`；
  - `flowComboWindowForTier` 消费点仅在 `tier <= 2` 叠加 `_flowMods.lowMidComboGraceSec`（`tier >= 3` 硬短路 `+0`）；
  - `SnapshotSource` 透出 `locateHintCooldownTotalMs`、`hintStyleTier`、`dynamicStrongHintOnUrgent`、`idleEndgameMaxMisplaced`。
- **修改** `games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`：
  - `BeadsSnapshot` / `PLAY_SHARD_FIELDS` 新增只读 `hintStyleTier: HintStyleTier`（初值 `'A'`）；
  - `projectPlayShard` 内寻珠冷却归一分母改为 `Math.max(1, src.locateHintCooldownTotalMs)`，并写入 `s.hintStyleTier`（残局/濒满槽动态升 `'B'` 逻辑就位）。
- **新增** `games/beads/tests/flow-modifiers.test.ts`；**补强** `idle-hint.test.ts`、`flow-hint-core.test.ts`、`snapshot-projection.test.ts`、`snapshot-shards.test.ts`。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/systems/flow-modifiers.ts`

```ts
import {
  HINT_STYLE_TIER,
  IDLE_HINT_DELAY_MS,
  IDLE_HINT_ENDGAME_DELAY_MS,
  IDLE_HINT_ENDGAME_MAX_MISPLACED,
  IDLE_HINT_SELECTED_DELAY_MS,
  LOCATE_HINT_COOLDOWN_MS,
  type HintStyleTier,
} from '../config/tuning.js';

export type FlowModeKind = 'normal' | 'boss' | 'zen' | 'daily' | 'sprint';

export interface RunFlowModifiers {
  readonly craftRank: number;
  readonly idleDelayMs: number;
  readonly idleEndgameDelayMs: number;
  readonly idleEndgameMaxMisplaced: number;
  readonly selectedIdleDelayMs: number;
  readonly locateCooldownMs: number;
  readonly hintStyleTier: HintStyleTier;
  readonly dynamicStrongHintOnUrgent: boolean;
  readonly lowMidComboGraceSec: number;
  readonly flowActionScoreBonus: number;
  readonly buffActive: boolean;
}

export interface FlowModePolicy {
  readonly allowCraftRank: boolean;
  readonly allowFlowBuff: boolean;
  readonly allowFlowActionBonus: boolean;
}

export interface ResolveFlowModifiersInput {
  readonly mode: FlowModeKind;
  readonly craftRank?: number;
  readonly override?: Partial<RunFlowModifiers>;
}

export const FLOW_MODIFIER_CLAMPS = Object.freeze({
  idleDelayMinMs: 2000,
  idleEndgameDelayMinMs: 1800,
  idleEndgameMaxMisplacedMax: 12,
  selectedIdleDelayMinMs: 2200,
  locateCooldownMinMs: 1500,
  lowMidComboGraceMaxSec: 0.3,
  flowActionScoreBonusMax: 0.15,
});

export const FLOW_MODE_POLICY: Readonly<Record<FlowModeKind, FlowModePolicy>> = Object.freeze({
  normal: Object.freeze({ allowCraftRank: true, allowFlowBuff: true, allowFlowActionBonus: true }),
  boss: Object.freeze({ allowCraftRank: true, allowFlowBuff: true, allowFlowActionBonus: true }),
  zen: Object.freeze({ allowCraftRank: true, allowFlowBuff: true, allowFlowActionBonus: false }),
  daily: Object.freeze({ allowCraftRank: true, allowFlowBuff: false, allowFlowActionBonus: false }),
  sprint: Object.freeze({ allowCraftRank: true, allowFlowBuff: false, allowFlowActionBonus: false }),
});

export const DEFAULT_RUN_FLOW_MODIFIERS: Readonly<RunFlowModifiers> = Object.freeze({
  craftRank: 0,
  idleDelayMs: IDLE_HINT_DELAY_MS,
  idleEndgameDelayMs: IDLE_HINT_ENDGAME_DELAY_MS,
  idleEndgameMaxMisplaced: IDLE_HINT_ENDGAME_MAX_MISPLACED,
  selectedIdleDelayMs: IDLE_HINT_SELECTED_DELAY_MS,
  locateCooldownMs: LOCATE_HINT_COOLDOWN_MS,
  hintStyleTier: HINT_STYLE_TIER,
  dynamicStrongHintOnUrgent: false,
  lowMidComboGraceSec: 0,
  flowActionScoreBonus: 0,
  buffActive: false,
});

export function clampRunFlowModifiers(raw: RunFlowModifiers): RunFlowModifiers;
export function resolveRunFlowModifiers(input: ResolveFlowModifiersInput): RunFlowModifiers;
```

- **钳位与清洗规则**：`clampRunFlowModifiers` 须将 `NaN` / `±Infinity` / 负值清洗为安全默认值；各下限/上限严格对齐 `FLOW_MODIFIER_CLAMPS`；`hintStyleTier` 非 `'A'|'B'` 回落 `HINT_STYLE_TIER`；`craftRank` 取非负整数。
- **模式隔离规则**：`resolveRunFlowModifiers` 按 `FLOW_MODE_POLICY[input.mode]` 处理：
  - `allowFlowBuff === false`（`daily`/`sprint`）⇒ 强制 `buffActive = false`；
  - `allowFlowActionBonus === false`（`zen`/`daily`/`sprint`）⇒ 强制 `flowActionScoreBonus = 0`；
  - 0A 阶段 `craftRank` 映射表尚未接入（1 期接入），默认保留 `DEFAULT_RUN_FLOW_MODIFIERS` 数值，仅当传入 `override` 时叠加再经策略过滤与钳位。

### 3.2 `games/beads/src/game/beads-game.ts`

- 新增私有字段 `private _flowMods: RunFlowModifiers = DEFAULT_RUN_FLOW_MODIFIERS;` 与 `private _idlePenalized = false;`。
- 新增公共接口：
  - `get flowModifiers(): RunFlowModifiers`（只读返回 `this._flowMods`）
  - `setFlowModifiers(mods: RunFlowModifiers): void`（先经 `clampRunFlowModifiers(mods)` 落存；若当前 `!this._idlePenalized`，同步更新 `this._idleNeedMs = this._flowMods.idleDelayMs`）
- `_stepIdleHint`：
  - 选中态防卡壳阈值改为 `this._flowMods.selectedIdleDelayMs`；
  - 残局加速判据改为 `!this._idlePenalized && this._grid.misplacedCount > 0 && this._grid.misplacedCount <= this._flowMods.idleEndgameMaxMisplaced ? this._flowMods.idleEndgameDelayMs : this._idleNeedMs`。
- `_resetIdleHint`：置 `this._idlePenalized = false` 且 `this._idleNeedMs = this._flowMods.idleDelayMs`。
- `_settleIdleTap`（未选中分支）：置 `this._idlePenalized = true` 且 `this._idleNeedMs = IDLE_HINT_REPEAT_MS`。
- `triggerLocateHint`：冷却赋值改为 `this._locateCooldownMs = this._flowMods.locateCooldownMs`。
- 连击窗口两处消费点（`flowComboWindowForTier`）：新增私有零分配辅助方法 `private _comboWindowForTier(tier: number): number` → `flowComboWindowForTier(tier) + (tier <= 2 ? this._flowMods.lowMidComboGraceSec : 0)`（**`tier >= 3` 硬短路 `+0`**，绝不动 `Lv3/Lv4`）。
- `SnapshotSource` getter 透出：`locateHintCooldownTotalMs`、`hintStyleTier`、`dynamicStrongHintOnUrgent`、`idleEndgameMaxMisplaced`。

### 3.3 `state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`

- `BeadsSnapshot` 新增 `hintStyleTier: HintStyleTier`；`createPlayShard()` 初值为 `'A'`；`PLAY_SHARD_FIELDS` 登记 `'hintStyleTier'`（紧邻 `idleHintSlots`）。
- `projectPlayShard` 保持**单行函数签名且行末 `{`**（`snapshot-shards.test.ts` 正则守卫）：
  - `s.locateHintCooldown = src.machine.current === 'playing' ? Math.min(1, Math.max(0, src.locateHintCooldownMs) / Math.max(1, src.locateHintCooldownTotalMs)) : 0;`
  - 保持 `s.showLocateHint = false` 不变（`[WXG-T-1309]`）；
  - 函数体内直写 `s.hintStyleTier`：若 `src.dynamicStrongHintOnUrgent && src.machine.current === 'playing' && ((src.grid.misplacedCount > 0 && src.grid.misplacedCount <= src.idleEndgameMaxMisplaced) || src.tray.freeCount <= SMART_URGENT_FREE_SLOTS)` ⇒ `'B'`，否则 `src.hintStyleTier`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/systems/flow-modifiers.ts`
- `games/beads/tests/flow-modifiers.test.ts`
- `games/beads/cocos/assets/scripts/game/systems/flow-modifiers.ts`（仅由 `pnpm run framework:sync` 生成）

### 允许修改
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/tests/idle-hint.test.ts`
- `games/beads/tests/flow-hint-core.test.ts`
- `games/beads/tests/snapshot-projection.test.ts`
- `games/beads/tests/snapshot-shards.test.ts`
- `production/specs/beads-phase0-flow-modifiers-core/tasks.md`
- `production/specs/beads-phase0-flow-modifiers-core/checklist.md`
- 上述源码对应的 Cocos 镜像文件（仅由 `pnpm run framework:sync` 生成）

### 明确禁止触碰
- ⛔ `games/beads/src/view/**`、`games/beads/src/config/tuning/motion.ts`、`dev/harness/**`（归并行包 0B `WXG-T-1347`）
- ⛔ `games/beads/design/gdd/systems-index.md`、`games/beads/src/systems/timer.ts`（本批零改 §3 与音频 `TIMER_URGENT_T = 10`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/breakout/**`、`packages/framework/src/core/**`、预存未提交的 `games/beads/package.json` 与 `detail-tips.ts.meta`

## 5. Out of Scope（明确不做）

- ❌ 任何 UI/UE 视图绘制改动、倒计时外轮廓告急与 Harness 探针（归 0B `WXG-T-1347`）
- ❌ 1 期匠艺阶 `2 / 5 / 9 / 12 / 15+` 数值表与 `MetaState` / `BeadsShell` 接线
- ❌ 2 期道具库存化、定格沙漏、轨道二【灵光心流】与 `+12%` 顺手分
- ❌ 修改 `TIMER_URGENT_T = 10` 或重抓金样（`ui-golden` 必须 13/13 零漂移）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 默认零回归主路径
- **WHEN** 未调用 `setFlowModifiers`（或注入 `DEFAULT_RUN_FLOW_MODIFIERS`）
- **THEN** 闲置 `4000ms`、残局（`≤6`）`3500ms`、罚时 `20000ms`、选中防卡壳 `4500ms`、寻珠 CD `4000ms`、连击窗增量 `0`、`snap.hintStyleTier === 'A'` 与改前完全一致，且 `ui-golden` 13/13 零漂移。

### Scenario 2: 动态修饰器生效与冷却条归一化
- **WHEN** 注入 `{ idleDelayMs: 3000, idleEndgameDelayMs: 2500, idleEndgameMaxMisplaced: 9, selectedIdleDelayMs: 3200, locateCooldownMs: 2500, lowMidComboGraceSec: 0.2 }`
- **THEN** 寻珠触发瞬间 `snap.locateHintCooldown === 1`（按 `2500ms` 归一化而非 `4000ms`）；`_idlePenalized === false` 时 `9` 颗错位珠按 `2500ms` 加速；`tier 0/1/2` 连击窗各 `+0.2s`，`tier 3/4` 连击窗增量为 `0`。

### Scenario 3: 边界、越界钳位与异常输入
- **WHEN** 传入 `idleDelayMs: 500`、`selectedIdleDelayMs: NaN`、`locateCooldownMs: 100`、`lowMidComboGraceSec: 2.0`、`flowActionScoreBonus: 0.9`、`hintStyleTier: 'X'`
- **THEN** `clampRunFlowModifiers` 返回 `idleDelayMs: 2000`、`selectedIdleDelayMs: 4500`（回落默认）、`locateCooldownMs: 1500`、`lowMidComboGraceSec: 0.3`、`flowActionScoreBonus: 0.15`、`hintStyleTier: 'A'`，无抛错、无 NaN。

### Scenario 4: 模式隔离（榜单公平）
- **WHEN** 调用 `resolveRunFlowModifiers({ mode: 'daily' | 'sprint', override: { buffActive: true, flowActionScoreBonus: 0.12 } })`
- **THEN** 返回值强制 `buffActive === false` 且 `flowActionScoreBonus === 0`。

### Scenario 5: `_idlePenalized` 显式状态机
- **WHEN** 自定义 `idleDelayMs = 3000`，先发生一次未选中点空进入罚时，再在残局（`≤6` 颗）等待
- **THEN** 仍严格等待 `IDLE_HINT_REPEAT_MS (20000ms)`（不提前触发残局加速）；一旦重新选中复位 `_idlePenalized = false`，下一轮残局加速正常按 `idleEndgameDelayMs` 生效。

### Scenario 6: 3 阶动态切 `'B'` 档预置通道
- **WHEN** 注入 `{ dynamicStrongHintOnUrgent: true, hintStyleTier: 'A', idleEndgameMaxMisplaced: 9 }`
- **THEN** 错位珠 `≤9` 或托盘空槽 `≤ SMART_URGENT_FREE_SLOTS` 且 `playing` 时 `snap.hintStyleTier === 'B'`；否则 `'A'`。
