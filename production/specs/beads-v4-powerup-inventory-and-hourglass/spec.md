# Feature Spec — beads-v4-powerup-inventory-and-hourglass

- **Task ID**: `WXG-T-1356`（Wave 3-A；拆出 Wave 3-B = `WXG-T-1361`）
- **Target**: `beads`（`games/beads/`）
- **Orchestration Mode**: Wave 3-A 核心引擎子包（前置 `WXG-T-1360` 已闭合 Wave 2；消费 `WXG-T-1355` 已结案音效 `sfx_powerup_hourglass` / `sfx_hourglass_thaw`；合入后解锁 **`WXG-T-1361`** Wave 3-B 视图与壳层总装）
- **Base Commit**: `0edc095b5221f579e2a34c11be5fc90bb264b6cf`
- **Assets / Audio**: **零视图改动 / 零 PNG 入包 / 零新音效**（`WXG-T-1354` 图标上架留 `WXG-T-1361`；音效直连 `WXG-T-1355` 既成 2 条真采样/DSP）
- **Authoritative Sources**:
  1. 总蓝图：`production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.6 §0 Q9、§2 I-3/I-5/I-6、§6 Wave 3）
  2. 冻结真源：`games/beads/design/gdd/systems-index.md §3.6`（本单升 **v2.37**）+ `systems-index-changelog.md`
  3. 音效资产：`games/beads/src/config/tuning/audio.ts`（`AUDIO_CLIP_POWERUP_HOURGLASS` / `AUDIO_CLIP_HOURGLASS_THAW`）
  4. 用户拍板（2026-12-21）：**A1=A**（拆 3-A / 3-B）、**A2=A**（`100 豆` 四档 `60/80/100/150` + 比例时长 `clamp(round(level.time × 0.12), 12, 24)s` + 老三件提质）、**A3=A**（`hourglassSlotEnabled` 默认 `false` 兼容门）
  5. 命中教训：`K-038`（真实入口自测）、`K-045`（不动无关脏件）、`K-053`（退役常量划线留档）、`K-152`（真源先行/镜像同步）、`K-174`（三方对账/热路径零分配）、`K-186`（L5 只读快照）、`K-243`（存量门禁红如实披露）、`K-267`（断言口径一致）

---

## 1. 背景与目标

`WXG-T-1360` 已闭合 Wave 2（渐进 UI + 学徒轨壳层总装）。按用户拍板 **A1=A**，Wave 3 拆分为：
- **本单 `WXG-T-1356`（Wave 3-A）**：纯引擎核心与真源修订——道具库存化（单型 `≤3` / 总 `≤8` / 7 日滚动周预算 `≤210 豆/周` / 超限固定折 `20 豆/件` / 里程碑与 Boss 首通走 Soft Cap 不折豆）、定格沙漏引擎（I-3 真实流逝判星与速度奖双补偿）、老三件提质（I-5 演出短冻结 `0.8s` + 扫豆刷换出避色 + 抖豆筛优先覆盖托盘同色/稀缺色）、匠人订单修读 `usedCount`、音效/埋点/存档 CRDT 与 **207 关仿真**；**零视图改动、`ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移**。
- **后续 `WXG-T-1361`（Wave 3-B）**：4 槽紧凑道具栏 UI（`4×148+3×24=664px`）、M2 青瓷冻结态与盘缘优先级栈顶、`WXG-T-1354` `ui_powerup_hourglass.png` 双端接线及 `beads-shell.ts` 首赠/库存总装。

---

## 2. 详细契约

### 2.1 `systems-index.md §3.6` v2.37 原子真源与 `tuning/gameplay.ts`

保持现役 **`POWERUP_TYPES = ['windowRestore', 'randomRestore', 'trayRestore'] as const`** 与老三件冻结价 `150 / 80 / 60` **一字不动**（保 3 槽布局与旧单测零破坏），新增：

| 常量 / 函数 | 值 / 签名 | 说明 |
|---|---|---|
| `ALL_POWERUP_TYPES` | `['windowRestore', 'randomRestore', 'trayRestore', 'hourglass'] as const` | 全 4 型枚举 |
| `AllPowerupType` | `(typeof ALL_POWERUP_TYPES)[number]` | 全 4 型联合类型 |
| `POWERUP_BUY_PRICE_HOURGLASS` | `100` | 冻结于 `§3.6` v2.37（四档 `60/80/100/150`） |
| `ALL_POWERUP_BUY_PRICES` | `Object.freeze({ windowRestore: 150, randomRestore: 80, trayRestore: 60, hourglass: 100 })` | 全 4 型冻结价表 |
| `powerupBuyPrice(type)` | `(type: AllPowerupType) => number` | 扩签兼容既有 3 型调用 |
| `HOURGLASS_FREEZE_RATIO` | `0.12` | 比例冻结系数 |
| `HOURGLASS_FREEZE_MIN_S` / `MAX_S` | `12` / `24` | 冻结时长下/上限（秒） |
| `HOURGLASS_MAX_USES_PER_LEVEL` | `1` | 每关使用上限 |
| `HOURGLASS_THAW_WARN_S` | `2` | 解冻前提醒阈值（秒） |
| `hourglassFreezeSeconds(levelTime)` | `clamp(round(levelTime × 0.12), 12, 24)` | 非有限/≤0 回落 `12` |
| `POWERUP_CAST_FREEZE_S` | `0.8` | I-5 演出短冻结（秒，不计入 `freezeSec`） |
| `POWERUP_CAST_FREEZE_MAX_PER_LEVEL` | `2` | I-5 每关触发上限 |
| `POWERUP_INV_CAP_PER_TYPE` | `3` | 单型常规库存上限 |
| `POWERUP_INV_CAP_TOTAL` | `8` | 总常规库存上限 |
| `POWERUP_WEEKLY_BUDGET_COINS` | `210` | 7 日滚动周预算（豆/周） |
| `POWERUP_OVERFLOW_CONVERT_COINS` | `20` | 超限固定折豆（豆/件） |

同步更新 `games/beads/design/gdd/systems-index.md` 标题版本至 **v2.37**（`WXG-T-1356`）与 `systems-index-changelog.md`，确保 `pnpm run check:frozen-values` 三方对账 OK。

### 2.2 道具库存化纯模块 `games/beads/src/systems/powerup-inventory.ts`（新建）

**铁律**：纯函数，零引擎/DOM/存档/`Date.now()`/`Math.random()`（L2–L5）；时间窗口一律以 `dateKey: string`（`YYYY-MM-DD`）驱动。

导出：
- 类型：`PowerupInventory`（`Readonly<Record<AllPowerupType, number>>`）、`PowerupGrantSource = 'milestone_first_gift' | 'boss_first_clear' | 'daily_drop' | 'shop_buy' | 'legacy_migrate'`、`PowerupWeeklyGrantEntry = { readonly dateKey: string; readonly type: AllPowerupType; readonly count: number; readonly coinValue: number }`、`PowerupGrantOutcome = { readonly inventory: PowerupInventory; readonly weeklyGrants: readonly PowerupWeeklyGrantEntry[]; readonly added: number; readonly convertedCoins: number; readonly blockedByBudget: boolean; readonly softCap: boolean }`；
- 函数：`defaultPowerupInventory()`、`normalizePowerupInventory(raw)`（负值/非有限钳 0 向下取整）、`totalInventoryCount(inv)`、`pruneWeeklyGrants(entries, todayDateKey)`（保留近 7 个自然日窗口 `[today-6, today]`）、`weeklyBudgetUsed(entries, todayDateKey)`；
- `grantPowerupItem(inv, weeklyGrants, type, count, source, todayDateKey)`：
  - **Soft Cap 源**（`'milestone_first_gift' | 'boss_first_clear'`）：绕过单型 `3`/总 `8` 上限与 7 日周预算，**0 折豆**，全量入库（不计入周预算）；
  - **常规投放源**（`'daily_drop'`）：先按 7 日滚动周预算（`POWERUP_WEEKLY_BUDGET_COINS = 210`，估值按 `powerupBuyPrice(type)` 或 `20` 折算口径统一写清注释并由仿真锁死）拦截超预算件（`blockedByBudget: true`）；通过后单型上限 `3` 或总上限 `8` 溢出件按 `POWERUP_OVERFLOW_CONVERT_COINS = 20` 固定折豆；
  - **商店购买 / 老档迁移**（`'shop_buy' | 'legacy_migrate'`）：受单型/总上限约束但不扣周预算（溢出折豆或拒加返回明确字段）；
- `consumePowerupItem(inv, type)`：余量 `> 0` ⇒ 减 1 返回 `{ ok: true, inventory }`，否则 `{ ok: false, inventory }` 零副作用；
- `migrateLegacyFreeFlags(inv, flags: { window?: boolean; random?: boolean; tray?: boolean })`：老档每型仍未消耗永久免费额度（`!flag`）且库存为 `0` 时迁移 `+1` 件（幂等，仅首次执行）。

### 2.3 `games/beads/src/systems/powerups.ts` 扩展（老三件提质 + 沙漏计数）

1. 保留 `POWERUP_LABELS` 三键不变，新增 `ALL_POWERUP_LABELS: Readonly<Record<AllPowerupType, string>> = { ...POWERUP_LABELS, hourglass: '定格沙漏' }`。
2. `PowerupInputs` 新增可选字段（**未传时行为与旧版逐位一致，保既有 `powerups.test.ts` 全绿**）：
   - `readonly preferredColors?: readonly number[];`：`randomRestore` 优先从 `colorIdx ∈ preferredColors` 的错位珠中经注入 `rng` 无放回抽取，不足再从其余错位珠补至 `RANDOM_RESTORE_COUNT`（12）颗；
   - `readonly avoidTargetColorIdx?: number;`：`trayRestore` 换出珠落点 `empties` 优先避开 `targetColor === avoidTargetColorIdx` 的空格（由调用方传已过滤或携带色标的可选清单 `emptyAvoidIndices?`，或直接由 `beads-game.ts` 预排序/传 `preferredEmpties`；推荐加可选 `readonly preferredEmpties?: readonly AffectedCell[];` 保持 `PowerupSystem` 对 grid 完全零读取），不足再回落其余 `empties`。
3. `PowerupSystem` 新增：
   - `_hourglassUsedThisLevel = 0`（随 `reset()` 清零、`restoreUses` 可选恢复 `hourglass`）；
   - `usedCount` 计入 `_hourglassUsedThisLevel`（匠人订单 `no-powerup` 与 C7 扣分天然覆盖沙漏）；
   - `get hourglassUsedThisLevel(): number`、`canUseHourglass(mode: GameMode): boolean`（`mode !== 'zen' && _hourglassUsedThisLevel < HOURGLASS_MAX_USES_PER_LEVEL`）、`recordHourglassUse(): boolean`。

### 2.4 核心运行时、音效、埋点、快照与存档 CRDT

1. **`games/beads/src/game/beads-game-types.ts`**：
   - `BeadsGameOptions` 新增可选：`readonly onConsumePowerupInventory?: (type: AllPowerupType) => boolean;`、`readonly onPowerupPurchase?: (type: PowerupType) => boolean;`（保持原签名兼容，或新增 `readonly onHourglassPurchase?: () => boolean;` 避免破坏既有 3 型壳回调）；
   - `BeadsEvents` 新增 `'hourglass:activated': { durationSec: number; remainingSec: number; source: 'inventory' | 'purchase' }`、`'hourglass:thaw-warn': { remainingSec: number }`、`'powerup_inventory_used': { type: AllPowerupType; levelId: string; mode: GameMode; source: 'inventory' | 'purchase' }`。
2. **`games/beads/src/game/beads-game.ts`**：
   - **兼容门（A3=A）**：新增 `hourglassSlotEnabled` getter + `setHourglassSlotEnabled(enabled: boolean)`（**默认 `false`**）；
   - **`useHourglass(): boolean`**：检查 `playing` 相位 + `this._powerups.canUseHourglass(this._mode)` + `_freezeRemainingSec <= 0`；优先调 `onConsumePowerupInventory?.('hourglass')`，返回 `false`/未注入则调 `onHourglassPurchase?.()`；成功 ⇒ `recordHourglassUse()`、设 `_freezeRemainingSec = hourglassFreezeSeconds(level.time)`、`_freezeThawWarned = false`、发 `hourglass:activated` 与 `powerup_inventory_used`；
   - **I-3 精确双补偿**：
     - 冻结期间（`_freezeRemainingSec > 0`）：主时钟 `remaining` 不减（保命不判负），累加 `_freezeTotalSec += frozenDt`；当 `_freezeRemainingSec <= HOURGLASS_THAW_WARN_S` 且 `!_freezeThawWarned` ⇒ 置位并发 `hourglass:thaw-warn`；
     - 结算判星：`realElapsed = Math.max(0, total + reviveBonusSec + starJudgeBonusSec - remaining + _freezeTotalSec)` 走 `computeClearStars`（同真实总耗时星级误差 `=== 0`）；
     - 速度奖：`effectiveRemaining = Math.max(0, remaining - _freezeTotalSec)` 派生 `effectiveRatio` 传入 `computeNormalLevelScore` / `normalSettleScore`（速度分误差 `=== 0`）；
   - **I-5 演出短冻结**：`trayRestore` / `windowRestore` 成功使用且 `_castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL`（2）⇒ 设 `_castFreezeRemainingSec = POWERUP_CAST_FREEZE_S`（0.8s）并递增计数；期间暂停连击衰减计时器与倒计时显示，**绝不累加 `_freezeTotalSec`**；任何有效手动操作（选珠/落珠/取回）立即置 `_castFreezeRemainingSec = 0`；道具归位不计 streak；
   - **老三件提质接线**：调用 `powerups.request/purchase` 时为 `randomRestore` 注入 `preferredColors`（托盘持色 + 盘面最稀缺错位色）、为 `trayRestore` 注入 `preferredEmpties`（避开当前选中色目标格）；
   - **匠人订单修复**：`beads-game.ts:4071` 改为 `powerupsUsed: game._powerups.usedCount`。
   - 换关/重试/冲刺初始化一律清零 `_freezeRemainingSec` / `_freezeTotalSec` / `_freezeThawWarned` / `_castFreezeRemainingSec` / `_castFreezeCountThisLevel`。
3. **`games/beads/src/config/tuning/audio.ts`**：`powerupClipForType` 补 `case 'hourglass': return AUDIO_CLIP_POWERUP_HOURGLASS;`。
4. **`games/beads/src/game/beads-game/effects-dispatch.ts`**：订阅 `hourglass:activated → sfx(AUDIO_CLIP_POWERUP_HOURGLASS)`、`hourglass:thaw-warn → sfx(AUDIO_CLIP_HOURGLASS_THAW)`。
5. **`games/beads/src/features/analytics-feature.ts`**：补 `sub('powerup_inventory_used', iaaParams)`。
6. **快照只读字段**（`state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`，全中性默认值保金样零变化）：
   - `hourglassFreezeRemainingSec: 0`
   - `hourglassFreezeTotalSec: 0`
   - `hourglassUsedThisLevel: 0`
   - `hourglassSlotEnabled: false`
   - `castFreezeActive: false`
7. **存档与 CRDT**（`meta-save-schema.ts` / `meta-state.ts` / `cloud-sync.ts`，**不升 `META_SAVE_VERSION`**）：
   - `BeadsMeta` 新增 4 个扁平可选字段：`powerupInventory?: Partial<Record<AllPowerupType, number>>`、`powerupWeeklyGrants?: PowerupWeeklyGrantEntry[]`、`powerupMilestoneGiftMask?: number`、`powerupInventoryMigrated?: boolean`；
   - `normalizeBeadsMeta` 安全清洗默认中性值；
   - `MetaState` 暴露 `powerupInventory`、`grantPowerup(type, count, source)`、`consumePowerup(type)`、`claimMilestonePowerupGift(bit, type)`、`migrateLegacyPowerupFreeOnce()`；
   - `cloud-sync.ts` 对 `powerupInventory`（取每型 `Math.max` 或按时间戳/保守不回退策略明确注释）、`powerupWeeklyGrants`（按条目去重并裁 7 日窗）、`powerupMilestoneGiftMask`（按位 `|`）、`powerupInventoryMigrated`（布尔 `||`）做 CRDT 确定性合并。

### 2.5 207 关仿真脚本 `tools/scripts/sim-powerup-2a.mjs`（新建）

遍历全库 207 关（直读 `levels-data.ts` 或 `manifest.json`）：
1. 校验每关 `hourglassFreezeSeconds(level.time) ∈ [12, 24]`；
2. 模拟冻结局 vs 无冻结同真实耗时局：断言 **星级误差 `=== 0`** 且 **速度分误差 `=== 0`**（I-3）；
3. 校验四档 `60/80/100/150` 在各关「不赚豆」判据（0 违例）；
4. 校验 7 日滚动周预算 `≤210 豆/周` 与超限折 `20 豆/件`；
5. 末行输出 `SIM_2A_JSON:{levels:207,minFreeze:12,maxFreeze:24,starErrMax:0,speedErrMax:0,noProfitViolations:0,weeklyBudgetCap:210}` 并退出码 `0`。

---

## 3. 硬白名单（Hard Whitelist）

### 允许新增（3 文件）
- `games/beads/src/systems/powerup-inventory.ts`
- `tools/scripts/sim-powerup-2a.mjs`
- `games/beads/tests/powerup-inventory-and-hourglass.test.ts`

### 允许修改（15 文件 + 自动同步镜像 + `tasks.md`/`checklist.md`）
- `games/beads/design/gdd/systems-index.md`
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/src/config/tuning/gameplay.ts`
- `games/beads/src/config/tuning/audio.ts`
- `games/beads/src/systems/powerups.ts`
- `games/beads/src/game/beads-game-types.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/features/analytics-feature.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/cloud-sync.ts`
- 自动同步的 Cocos 镜像文件（经 `pnpm run framework:sync` 生成）
- `production/specs/beads-v4-powerup-inventory-and-hourglass/tasks.md`
- `production/specs/beads-v4-powerup-inventory-and-hourglass/checklist.md`

### 严禁修改
- 所有视图文件（`games/beads/src/view/**`、`powerup-layout.ts`）——留给 `WXG-T-1361`
- `games/beads/src/game/beads-shell.ts`、`BeadsBootstrap.ts`、`dev/harness/main.ts`——留给 `WXG-T-1361`
- `games/beads/cocos/assets/textures/**`（暂不上架 `ui_powerup_hourglass.png`）
- 所有 golden / seal 夹具与既有 `powerups.test.ts` 等存量单测
- 任何 `.scene` / `.prefab` / `.meta`（L1）
- 并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`（K-045）

---

## 4. Out of Scope（本单不做）

- **`WXG-T-1361`（Wave 3-B）**：4 槽紧凑道具栏 UI、M2 暖木青瓷冻结态、盘缘唯一优先级栈顶、`WXG-T-1354` `ui_powerup_hourglass.png` 双端接线、`beads-shell.ts` 首赠（L04/L09/L18/L27）与库存总装；
- **`WXG-T-1357`（Wave 4）**：程序化 `VfxTheme` 与托盘皮肤；
- **`WXG-T-1358`（Wave 5）**：道具 `Lv1–Lv3` 升级、`SOLVER_MAX_CELLS≥64`、广告锁 `Lv1`、轨道二 A′。

---

## 5. 验收场景（8 Scenarios）

1. **§3.6 v2.37 三方对账**：`systems-index.md`、`tuning/gameplay.ts` 与测试对 `POWERUP_BUY_PRICE_HOURGLASS=100`、四档 `60/80/100/150`、比例/上限常量一致，`check:frozen-values` PASS。
2. **库存上限、固定折豆与 7 日滚动周预算**：单型 `>3` 或总 `>8` 溢出件按 `20 豆/件` 折豆；7 日窗外条目被裁剪；常规投放超 `210 豆/周` 返回 `blockedByBudget: true` 且零新增/零折豆。
3. **Soft Cap、老档迁移与 CRDT**：`milestone_first_gift` / `boss_first_clear` 可突破 `3/8` 与周预算且 `0` 折豆；`migrateLegacyPowerupFreeOnce` 幂等迁移未用免费额度；`cloud-sync` 合并 4 字段单调不丢数据且不升 `META_SAVE_VERSION`。
4. **定格沙漏触发、限次与禅意禁用**：`useHourglass()` 冻结期间倒计时不减、不判负；同关第 2 次返回 `false`；禅意模式返回 `false`；余 `≤2s` 恰发 1 次 `hourglass:thaw-warn`。
5. **I-3 判星与速度奖零误差双补偿**：同真实总耗时下，沙漏局与无冻结局的 `stars` 误差 `=== 0`、速度分误差 `=== 0`。
6. **I-5 演出短冻结与零 streak**：`trayRestore` / `windowRestore` 触发 `0.8s` 短冻结（暂停连击衰减与倒计时显示，不计入 `hourglassFreezeTotalSec`），手动有效操作即止，每关限 2 次，道具归位不增加 `streak`。
7. **老三件提质、匠人订单、双音效与埋点**：传 `preferredColors` 时抖豆筛优先覆盖并维持 12 颗；传 `preferredEmpties` 时扫豆刷避开目标色；使用沙漏后匠人订单 `no-powerup` 判负；`hourglass:activated`/`hourglass:thaw-warn` 触发对应音效；库存消耗发 `powerup_inventory_used` 并由 `AnalyticsFeature` 转发。
8. **207 关仿真与零漂移**：`node tools/scripts/sim-powerup-2a.mjs` 退出码 `0` 且 `SIM_2A_JSON` 满足 `starErrMax === 0`、`speedErrMax === 0`、`noProfitViolations === 0`；默认 `hourglassSlotEnabled: false` 下 `powerups.test.ts`、`ui-golden` **15/15**、`bead-style-seal` **12/12** 零改动全绿。
