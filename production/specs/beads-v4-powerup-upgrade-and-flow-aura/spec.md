# WXG-T-1358 · Wave 5-A：道具 Lv1–3 升级、扩容解环、广告锁 Lv1 与轨道二【灵光心流 A′】核心

| 字段 | 值 |
|---|---|
| **Task ID** | `WXG-T-1358` |
| **Feature** | `beads-v4-powerup-upgrade-and-flow-aura` |
| **Wave** | Wave 5-A · 2B 期纯核心引擎 + 207 关仿真（拆包自原 Wave 5） |
| **Base Commit** | `8a3dd98ae8f1d21c56f35b854845fe8ecfa52017`（`HEAD` = `origin/develop`） |
| **前置已闭合** | `WXG-T-1356`（Wave 3-A 库存与沙漏）· `WXG-T-1361`（Wave 3-B 4 槽与 M2 UI）· `WXG-T-1357`（Wave 4 程序化 `VfxTheme` 与 S12 9 折券） |
| **解锁下游** | `WXG-T-1362`（Wave 5-B 道具升级 UI 入口、灵光盘框光韵与壳层总装） |
| **用户拍板** | `D1 = A` · `D2 = A` · `D3 = A` · `D4 = A`（2026-12-22） |
| **资产约束** | **0 Figma / 0 PNG / 0 新音效 / 0 视图改动**（金样 `ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移） |

---

## §0 背景与设计原则

1. **D1=A 拆包隔离**：Wave 5-A 仅交付纯核心引擎、持久化/CRDT、重演修饰器头与 207 关 bot 仿真；**零触碰** `games/beads/src/view/**` 与 `games/beads/src/game/beads-shell.ts`，确保现有视图、壳层单测与金样零漂移；UI 升级入口、毕业盘框光韵渲染及 `BeadsShell` 兼容门总装统一留至 `WXG-T-1362`（Wave 5-B）。
2. **D4=A §3.6 冻结表保持不变**：`games/beads/design/gdd/systems-index.md §3.6` 的 Lv1 冻结常量（`SIDE = 6`、`RANDOM_RESTORE_COUNT = 12`、`HOURGLASS_FREEZE_*`）一字不动；`SOLVER_MAX_CELLS` 仅在 `config/tuning/motion.ts` 扩容至 `64`（解环器单次点名队列容量）；新增 2B 升级参数与轨道二【灵光心流 A′】常数全部落 `config/tuning/gameplay.ts` 非冻结调参位。
3. **三条不变量红线**：
   - **I-2（零局内倍率污染榜单）**：轨道二【灵光心流 A′】绝不增加任何局内分数倍率；未毕业仅临时体验 `rank + 1`（硬钳 `>= 4500ms`），毕业满阶转局外 `+10` 豆/局（日上限 `30` 豆）与视觉光韵标记。
   - **I-3（沙漏双补偿零误差）**：Lv1/Lv2/Lv3 定格沙漏在 207 关仿真中 `starErrMax === 0` 且 `speedErrMax === 0`。
   - **I-6（广告锁 Lv1）**：激励视频赠送的道具施放强制按 `Lv1` 参数执行，无论玩家道具是否已升至 Lv2/Lv3。

---

## §1 范围与文件白名单（硬约束）

### 1.1 允许新建

| 路径 | 职责 |
|---|---|
| `games/beads/src/systems/powerup-upgrade.ts` | 道具 Lv1–3 升级纯函数、费用/效果查询、升级执行、归一化、CRDT 逐型 `Math.max` 合并 |
| `games/beads/src/systems/flow-aura.ts` | 轨道二【灵光心流 A′】纯状态机、有效阶位解析、通关结算与日上限 `30` 豆、CRDT 合并 |
| `tools/scripts/sim-powerup-2b.mjs` | 207 关 2B 仿真器（5 条验证腿，末行输出 `SIM_2B_JSON:{...}`） |
| `games/beads/tests/powerup-upgrade-and-flow-aura.test.ts` | 专项单测（覆盖 8 大核心场景） |

### 1.2 允许修改

| 路径 | 改动范围 |
|---|---|
| `games/beads/src/config/tuning/motion.ts` | 仅将 `SOLVER_MAX_CELLS` 扩容为 `Math.max(SIDE * SIDE, 64)`（不改 `SIDE = 6`），同步注释说明支持 `7×7 = 49` 窗口 |
| `games/beads/src/config/tuning/gameplay.ts` | 新增非冻结 2B 常量与 `PowerupLevel` 类型；扩展 `hourglassFreezeSeconds(levelTime, level = 1)`（默认 `1` 逐位兼容） |
| `games/beads/src/config/tuning.ts` | re-export 新增常量与类型 |
| `games/beads/src/systems/powerups.ts` | `PowerupInputs` 增可选 `level?`、`focusColor?`、`preferredEmptiesSecondary?`；`PowerupOutcome` `'used'` 增可选 `effectiveLevel?`、`trayBonusCount?`；`densestWindow` 支持 `side` + 可选 `focusColor` `+0.5` 加权；`randomRestore` 按等级取 `12/15/18`；`trayRestore` 双避让 + 透传 `trayBonusCount`；新增 `selectTrayBonusCells(pool, count, preferredColors?)` 纯方法 |
| `games/beads/src/game/meta-save-schema.ts` | `BeadsMeta` 扁平追加可选字段：`powerupLevels?`、`flowAuraCharge?`、`flowAuraArmed?`、`flowAuraCoinDate?`、`flowAuraCoinsToday?`；`META_SAVE_VERSION` 保持 `3` 不变 |
| `games/beads/src/game/meta-state.ts` | 新增 `powerupLevels`、`powerupLevel(type)`、`powerupUpgradeCost(type)`、`upgradePowerup(type)`、`flowAuraState`、`settleFlowAuraOnClear(...)` |
| `games/beads/src/game/cloud-sync.ts` | CRDT 合并接入 `mergePowerupLevels` 与 `mergeFlowAuraState` |
| `games/beads/src/game/state.ts` | `BeadsSnapshot` 新增只读标量 `flowAuraActive: boolean`、`flowAuraGraduated: boolean`，默认 `false` |
| `games/beads/src/game/snapshot-shards.ts` | 最小追加 `flowAuraActive`、`flowAuraGraduated` |
| `games/beads/src/game/beads-game/snapshot-projection.ts` | 投影 `flowAuraActive`、`flowAuraGraduated` |
| `games/beads/src/game/beads-game-types.ts` | 若 `BeadsGameOptions` / 事件载荷需扩展 `effectiveLevel` / `powerupLevels`，做最小可选追加 |
| `games/beads/src/game/beads-game.ts` | 新增 `setPowerupLevels`、`setFlowAuraActive`、`getReplayModifiers`；`_powerupInputs(levelOverride?)`；`_onAdRewarded` 强制 `levelOverride = 1`（I-6）；`_applyPowerupUse` 额外直归珠；`_activateHourglass` 传等级；`setApprenticeFlow` 叠加 A′；`_reportCommand('usePowerup', ...)` 记可选 `level` |
| `games/beads/src/replay/recorder.ts` | `ReplayRecording` 新增可选 `modifiers?: ReplayModifiersSnapshot` 兼容 v1；`usePowerup` 命令可选 `level` |
| `games/beads/src/replay/player.ts` | 解析可选 `usePowerup.level` 并透传至重演命令 |
| `games/beads/src/replay/sandbox.ts` | 按录像头 `modifiers` 与命令级 `level` 精确复现 |
| `games/beads/src/index.ts` | 按需导出新系统符号 |
| `games/beads/cocos/assets/scripts/**` | **仅由 `pnpm run framework:sync` 自动镜像同步**，严禁手工改写或手造 `.meta` |

### 1.3 明确禁改红线

- ⛔ `packages/framework/**`
- ⛔ `games/beads/src/view/**`（含 `play-page.ts`、`skins-content.ts`、`palette.ts` —— 零视图改动）
- ⛔ `games/beads/src/game/beads-shell.ts`（壳层总装归 Wave 5-B `WXG-T-1362`）
- ⛔ `games/beads/design/gdd/systems-index.md`（D4=A 不改 §3 冻结表）
- ⛔ `games/beads/tests/fixtures/**`（金样与封箱夹具零改动）
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ 并发工作树脏件（K-045）：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`、以及 6 个未跟踪 Cocos `.meta` 文件

---

## §2 详细技术契约

### 2.1 `SOLVER_MAX_CELLS` 扩容与非冻结调参常量

- `games/beads/src/config/tuning/motion.ts`：
  ```ts
  export const SOLVER_MAX_CELLS = Math.max(SIDE * SIDE, 64);
  ```
  - `SIDE` 维持 `6` 不变；`SOLVER_MAX_CELLS = 64` 足以无截断容纳 `7×7 = 49` 颗 `windowRestore` Lv3 点名与 `64 × 2 = 128` 交换落点槽位。
  - 既有测试 `tests/solver-vfx.test.ts` 已引用 `SOLVER_MAX_CELLS` 常量而非字面量 `36`，无需改写旧测试。
- `games/beads/src/config/tuning/gameplay.ts`（非冻结调参位，全 `Object.freeze`，遵守 `check:es5spread` 禁对象展开）：
  ```ts
  export type PowerupLevel = 1 | 2 | 3;
  export const POWERUP_MAX_LEVEL = 3;
  export const POWERUP_UPGRADE_COSTS: Readonly<Record<2 | 3, number>> = Object.freeze({ 2: 400, 3: 800 });
  export const WINDOW_RESTORE_SIDES: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: SIDE, 2: SIDE, 3: 7 });
  export const RANDOM_RESTORE_COUNTS: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: RANDOM_RESTORE_COUNT, 2: 15, 3: 18 });
  export const TRAY_RESTORE_BONUS_COUNTS: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: 0, 2: 1, 3: 2 });
  export const HOURGLASS_FREEZE_LEVEL_BONUS_S: Readonly<Record<PowerupLevel, number>> = Object.freeze({ 1: 0, 2: 2, 3: 4 });
  export const FLOW_AURA_CHARGE_REQUIRED = 2;
  export const FLOW_AURA_MIN_COMBO_TIER = 2;
  export const FLOW_AURA_GRADUATED_COINS = 10;
  export const FLOW_AURA_DAILY_COIN_CAP = 30;
  ```
- `hourglassFreezeSeconds(levelTime: number, level: PowerupLevel = 1): number`：
  - `bonus = HOURGLASS_FREEZE_LEVEL_BONUS_S[level] ?? 0`
  - `minS = HOURGLASS_FREEZE_MIN_S + bonus`、`maxS = HOURGLASS_FREEZE_MAX_S + bonus`
  - `base = !Number.isFinite(levelTime) || levelTime <= 0 ? HOURGLASS_FREEZE_MIN_S : Math.min(HOURGLASS_FREEZE_MAX_S, Math.max(HOURGLASS_FREEZE_MIN_S, Math.round(levelTime * HOURGLASS_FREEZE_RATIO)))`
  - 返回 `Math.min(maxS, Math.max(minS, base + bonus))`（等价于 `Lv1: [12, 24]s`、`Lv2: [14, 26]s`、`Lv3: [16, 28]s`，保证每升 1 阶实得稳定 `+2s`）。

### 2.2 四件道具 Lv1–Lv3 效果与升级契约（D2=A）

升级费用统一：`Lv1 → Lv2 = 400` 豆、`Lv2 → Lv3 = 800` 豆（单件 `1,200` 豆，4 件共回收 `4,800` 豆）。

| 道具（单价） | Lv1（冻结基线） | Lv2 | Lv3 | 207 关不赚豆硬顶 |
|---|---|---|---|---|
| 熨贴片 `windowRestore`（150 豆） | `6×6` 原选窗与 tie-break | `6×6` 选色加权最密集窗（`focusColor` `+0.5`） | `7×7` 选色加权最密集窗（≤49 颗，`SOLVER_MAX_CELLS=64` 零截断） | `cap=49`（`minM=182` ⇒ `ceil(182/49)-1 = 3` ⇒ `450 > 90`） |
| 抖豆筛 `randomRestore`（80 豆） | `12` 颗（优选色） | `15` 颗（优选色） | `18` 颗（优选色） | `cap=18`（`ceil(182/18)-1 = 10` ⇒ `800 > 90`） |
| 扫豆刷 `trayRestore`（60 豆） | 全清托盘 + 避选中色目标格 | 全清 + 双避让 + 额外直归 `1` 错位珠 | 全清 + 双避让 + 额外直归 `2` 错位珠 | `cap=50`（`48+2`；`ceil(182/50)-1 = 3` ⇒ `180 > 90`） |
| 定格沙漏 `hourglass`（100 豆） | `0.12` `[12, 24]s` | `+2s` `[14, 26]s` | `+4s` `[16, 28]s` | 非清零型，单关限 `1` 次，I-3 零误差 |

**关键实现约束**：
1. **熨贴片 `densestWindow(pool, dims, side, focusColor?)`**：
   - 未传 `focusColor` 或 `focusColor < 0` 时，权重恒为 `1`（严格逐位等价 Lv1 整数计数与先到者胜 tie-break）。
   - 传 `focusColor >= 0` 时，窗内每颗 `b.colorIdx === focusColor` 错位珠计 `1.5`，其余计 `1`（建议用整数化 `×2`：`+3` / `+2` 避免浮点误差）。
2. **扫豆刷 `trayRestore` 额外直归珠守恒**：
   - ⛔ **严禁**把额外直归珠塞入 `_execTrayPlan`（会破坏 `#empty ≡ t` 守恒）。
   - 在 `_applyPowerupUse` 调用 `_execTrayPlan(outcome.trayPlan)` **同步完结后**，仅当 `trayBonusCount > 0 && !this._grid.isComplete()` 时，从最新 `this._misplacedBeads()` 经 `this._powerups.selectTrayBonusCells(pool, trayBonusCount, preferredColors)`（确定性 `Rng`）点名额外错位珠，并交由 `this._armSolverFx(bonusCells, 'trayRestore')` 走既有 G2′ 动画与归位落地。
   - `Lv1`（`trayBonusCount === 0` 或未传）时**零额外调用、零 RNG 消费**。
   - **双避让换出池**：`preferredEmpties` = 避开当前选中色目标格；`preferredEmptiesSecondary` = 在 `preferredEmpties` 基础上再避开托盘原有持色目标格。抽取优先级：`preferredEmptiesSecondary` 非空 → `preferredEmpties` 非空 → 全量 `landings`（`Rng` 消费次数恒等于 `1 + 换出次数`）。
3. **默认等级与向后兼容**：
   - `PowerupSystem` 与 `BeadsGame` 未注入等级时默认全 `1`，所有存量单测、RNG seed 断言、金样帧 100% 逐位不变。
   - 升级费用与等级表落 `systems/powerup-upgrade.ts`：`normalizePowerupLevels`（非法/越界回 `1`，取整钳至 `[1, 3]`）、`powerupUpgradeCost(level)`（`1→400`、`2→800`、`3→null`）、`upgradePowerupLevel(levels, coins, type)`（余额不足/已满阶返回原值与 `ok: false`）、`mergePowerupLevels(a, b)`（逐型 `Math.max` 单调合并）。

### 2.3 I-6 广告锁 `Lv1` 全链路

- `beads-game.ts` `_powerupInputs(levelOverride?: PowerupLevel)`：
  - `effectiveLevel = levelOverride ?? this._powerupLevels[type]`（按请求道具类型取值；未注入默认 `1`）。
  - 免费腿、库存腿、豆购腿走玩家当前等级（`levelOverride` 缺省）。
  - `_onAdRewarded()` 中 `kind === 'powerup'` 分支**强制传入 `levelOverride = 1`**，即 `this._powerups.purchase(type, pool, this._powerupInputs(1))`。
- `PowerupOutcome` `'used'` 携带 `effectiveLevel`（当输入显式传 `level` 或大于 `1` 时必带）。
- `_reportCommand('usePowerup', ...)`：当 `effectiveLevel === 1 && this._powerupLevels[type] > 1` 或显式 `levelOverride === 1` 时必须写入 `{ powerup: type, level: 1 }`；或统一在 `effectiveLevel !== undefined` 且（`levelOverride === 1` 或 `effectiveLevel > 1`）时写入 `level`，保证重演可区分广告锁 Lv1 与玩家高阶施放，同时兼容旧录像缺省 `level` 按 `1` 处理。

### 2.4 轨道二【灵光心流 A′】（`systems/flow-aura.ts`，D3=A）

- **状态字段（扁平追加至 `BeadsMeta`，`META_SAVE_VERSION` 维持 `3`）**：
  - `flowAuraCharge?: number`（`0 | 1`，满 `2` 自动转 `armed` 并归 `0`）
  - `flowAuraArmed?: boolean`（下一普通关是否待激活灵光）
  - `flowAuraCoinDate?: string`（`YYYY-MM-DD`，跨日归零）
  - `flowAuraCoinsToday?: number`（今日已领毕业灵光豆，硬顶 `30`）
- **纯函数接口**：
  1. `normalizeFlowAuraState(raw?)`：清洗越界/非法值为安全默认态 `{ charge: 0, armed: false, coinDate: '', coinsToday: 0 }`。
  2. `resolveEffectiveApprenticeRankWithAura(mode, rank, auraArmed)`:
     - `mode !== 'normal'`（`daily` / `sprint` / `zen`）或 `!auraArmed` ⇒ `{ effectiveRank: rank, auraActive: false, auraBenefit: 'none' }`（每日/冲刺后续仍由 `resolveRunFlowModifiers` 锁定 `TIER0_FLOW_MODIFIERS` 固定 0 阶）。
     - `mode === 'normal' && auraArmed && rank < 4` ⇒ `{ effectiveRank: (rank + 1) as ApprenticeRank, auraActive: true, auraBenefit: 'rank-preview' }`。
     - `mode === 'normal' && auraArmed && rank >= 4` ⇒ `{ effectiveRank: 4, auraActive: true, auraBenefit: 'graduated-aura' }`。
     - ⛔ 绝不因 `rank-preview` 提前置位 `s12HandedOff`（`定心印` 开局提示仅在真实 `s12HandedOff === true` 时触发）；且输出必须经 `resolveRunFlowModifiers` 确保中盘/寻珠冷却硬钳 `>= 4500ms`。
  3. `settleFlowAuraOnClear(state, input)`:
     - `input`: `{ mode: GameMode; maxComboTier: number; wasAuraActive: boolean; isGraduated: boolean; today: string }`
     - 非 `'normal'`：原样返回，零充能、零消耗、零发豆。
     - `wasAuraActive === true`：消耗清零 `armed = false, charge = 0`（防永动）；若 `isGraduated === true`，按 `today` 跨日重置 `coinsToday` 后计算 `bonusCoins = Math.min(FLOW_AURA_GRADUATED_COINS, Math.max(0, FLOW_AURA_DAILY_COIN_CAP - coinsToday))`，累加 `coinsToday += bonusCoins`。
     - `wasAuraActive === false`：若 `maxComboTier >= FLOW_AURA_MIN_COMBO_TIER`（2），`charge += 1`；若 `charge >= FLOW_AURA_CHARGE_REQUIRED`（2），置 `armed = true, charge = 0`。
     - 返回 `{ state: nextState, bonusCoins, armedNow }`。
  4. `mergeFlowAuraState(local, remote)`（CRDT）：
     - `armed = local.armed || remote.armed`
     - 若 `armed` 为 `true`，`charge = 0`；否则 `charge = Math.min(FLOW_AURA_CHARGE_REQUIRED - 1, Math.max(local.charge, remote.charge))`
     - `coinDate` 取较新日期；同日取 `Math.max(coinsToday)`，不同日取较新日期对应 `coinsToday`（防跨日双领/回退）。
- **局内只读快照字段**：`BeadsSnapshot` 新增 `flowAuraActive: boolean` 与 `flowAuraGraduated: boolean`（默认 `false`），供 Wave 5-B `WXG-T-1362` 绘制毕业盘缘光韵。
- **零视图零壳层改动**：本包仅在 `BeadsGame` 暴露 `setFlowAuraActive(armed: boolean)` 与 `setPowerupLevels(levels: Partial<Record<AllPowerupType, PowerupLevel>>)`，不改 `beads-shell.ts` 与 `view/**`。

### 2.5 录像头修饰器与重演兼容（`src/replay/*`）

- `ReplayModifiersSnapshot`（新增至 `recorder.ts`，`ReplayRecording.modifiers?` 可选字段，`v` 维持 `1` 向后兼容）：
  ```ts
  export interface ReplayModifiersSnapshot {
    readonly powerupLevels?: Readonly<Record<AllPowerupType, PowerupLevel>>;
    readonly flowAuraActive?: boolean;
    readonly apprenticeRank?: number;
  }
  ```
- `ReplayRecorder` 开局时调用 `game.getReplayModifiers?.()` 采样并写入 `recording.modifiers`（仅在存在非默认状态或显式提供时写入，保旧录像测试零破坏）。
- `ReplayPlayer` 与 `ReplaySandbox`：
  - 装配影子局前将 `recording.modifiers` 注入影子 `BeadsGame`（`setPowerupLevels`、`setFlowAuraActive` 等）。
  - `usePowerup` 命令支持可选 `args.level`（`1 | 2 | 3`）；重演执行时按该 `level` 覆盖（精确复现广告锁 `Lv1` 与高阶道具行为）；缺省按录像头等级或 `1`。

### 2.6 207 关 2B 仿真器（`tools/scripts/sim-powerup-2b.mjs`）

复用 `tools/scripts/sim-powerup-2a.mjs` 的 TS 钩子自重放模式（`--experimental-transform-types` + `lib/ts-js-resolve.mjs`，全部 import 真源常量与函数，严禁复写公式 K-174），校验 5 条腿：
1. **腿 1（冻结包络 Lv1–Lv3）**：逐关校验 `hourglassFreezeSeconds(lv.time, level)` 分别落在 `[12,24]`、`[14,26]`、`[16,28]` 且两端钳位可达。
2. **腿 2（I-3 双补偿 Lv1–Lv3）**：Lv1/Lv2/Lv3 下全 207 关 `starErrMax === 0` 且 `speedErrMax === 0`。
3. **腿 3（Lv3 硬顶不赚豆）**：按 Lv3 最大硬顶 `windowRestore: 49`、`randomRestore: 18`、`trayRestore: 50` 校验全 207 关 `(ceil(M / cap) - 1) × price > R`（普通 90 / BOSS 180），要求 `noProfitViolations === 0`。
4. **腿 4（`SOLVER_MAX_CELLS` 与 7×7 容量）**：断言 `SOLVER_MAX_CELLS >= 49`（实值 `64`），`WINDOW_RESTORE_SIDES[3] ** 2 <= SOLVER_MAX_CELLS`。
5. **腿 5（轨道二 A′ 钳位/模式公平/日限 + 广告锁 Lv1）**：
   - 全阶 `rank ∈ {0..4}` × `armed=true` 下 `normal` 模式 `idleDelayMs >= 4500`、`selectedIdleDelayMs >= 4500`、`locateCooldownMs >= 4500`；
   - `daily`/`sprint` 恒等 `TIER0_FLOW_MODIFIERS`；`zen` 禁用灵光；
   - 毕业连领 4 次灵光通关，前 3 次各 `+10`、第 4 次 `+0`，日累计恰好 `30`；
   - 升级总豆耗 = `4 × (400 + 800) = 4800`。

末行输出：`SIM_2B_JSON:{"levels":207,"solverMaxCells":64,"lv3WindowCap":49,"lv3RandomCap":18,"lv3TrayCap":50,"starErrMax":0,"speedErrMax":0,"noProfitViolations":0,"auraDailyCap":30,"upgradeTotalCoins":4800}`，任一违例退出码 `1`。

### 2.7 ES5 与热路径铁律

- **禁对象展开**：新代码避开 `{ ...obj }` 扩展写（`check:es5spread`），显式写出字段名。
- **热路径零分配**：`update` / `step` / `buildRenderModel` 中不新增数组/对象分配；`flowAuraActive` / `flowAuraGraduated` 为纯布尔标量。
- **确定性**：严禁 `Math.random()` 与 `Date.now()`（L4；日期由入参 `today` 注入）。

---

## §3 验收与门禁标准

1. 定向 Vitest 全绿（零 skip 退化）：
   - `powerup-upgrade-and-flow-aura.test.ts`（新专项：8 大场景全覆盖）
   - `powerup-inventory-and-hourglass.test.ts`（40 例零回归）
   - `powerups.test.ts`（32 例零回归）
   - `solver-vfx.test.ts`（扩容 `SOLVER_MAX_CELLS = 64` 后全绿）
   - `flow-modifiers.test.ts`、`apprentice-track.test.ts`
   - `meta-state.test.ts`、`cloud-sync.test.ts`
   - 全部 `replay-*.test.ts`
   - `ui-golden.test.ts`（**15/15 逐字节零漂移**）
   - `bead-style-seal.test.ts`（**12/12 逐字节零漂移**）
2. 仿真脚本双绿：
   - `node tools/scripts/sim-powerup-2b.mjs`（exit 0，0 违例）
   - `node tools/scripts/sim-powerup-2a.mjs`（exit 0，零回归）
3. 工程门禁：
   - `node tools/scripts/check-frozen-values.mjs --game=beads`（`STATUS: OK`，`§3.6` 零漂移）
   - `pnpm run framework:sync` + `pnpm run framework:sync:check` PASS
   - `pnpm run verify` 全过（如主仓既有陈旧 `build/wechatgame` 触发 `check:cocos-mask`，按 K-243 如实披露）
4. `[R]` 真机/编辑器待测项：新增镜像 `games/beads/cocos/assets/scripts/game/systems/{powerup-upgrade,flow-aura}.ts` 待 Cocos Creator 3.8.8 GUI 打开自动签发 `.meta`（严禁手造，L1），并随 `WXG-T-1362` Wave 5-B 联调真机验收。
