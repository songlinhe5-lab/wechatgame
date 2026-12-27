# Beads 道具数值重平衡、续命公式重构与 GDD v2.38 原子包 Spec

- **Feature**: `beads-powerup-rebalance-core`
- **Task ID**: `WXG-T-1448`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave 1 / 3；完成后解锁 `WXG-T-1449` 与 `WXG-T-1450`）
- **Base Commit**: `d5026b573a24e832bbd176947d312dfab6e2129c`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md` §3.6 / §3.7 / §3.11（本单按用户 2026-12-27 拍板原子升至 **v2.38**，与代码同批落盘守 `check:frozen-values`）
  - `games/beads/design/gdd/systems-index-changelog.md`
  - `docs/architecture/control-manifest.md`、`tools/scripts/arch-baseline.json`（L1–L5 与体量棘轮红线）
  - `knowledge/lessons/process.md`（`K-053` 语义变更划线留档）、`knowledge/lessons/toolchain.md`（`K-174` 单源派生）
- **上下文读取预算声明**：`systems-index.md` §3.6/§3.7/§3.11（L155–305，≈3.2k tok）+ `gameplay-powerups.ts`（174L，≈2.5k tok）+ `gameplay-timer.ts`（186L，≈2.6k tok）+ `gameplay.ts`（L145–202，≈0.9k tok）+ `systems/powerups.ts`（L530–788，≈3.5k tok）+ `systems/powerup-upgrade.ts`（111L，≈1.5k tok）+ `step-hint-coordinator.ts`（L80–135，≈1.0k tok）+ `panels-rank-ad-coordinator.ts`（L410–445，≈0.8k tok）+ `sim-powerup-2a.mjs` / `sim-powerup-2b.mjs`（≈6.0k tok）≈ **总 22.0k tok**（远低于 60k 阈值）。

## 1. Why

207 关全池基线（错位珠中位 356 / 最大 847，关卡时长中位 243s / 最大 864s）下，既有道具体系存在四项体验失衡：① 永久升阶全型统一 `400/800`（合计 4,800 豆）门槛过高且未区分道具强度；② `randomRestore`（12/15/18）与 `trayRestore` 额外直归（0/1/2）及 `windowRestore` Lv2（仅加权不扩窗）体感偏弱；③ 定格沙漏冻结偏短（12–24s）且受 I-3 结算判星回拨，与失败续命定位冲突，且广告道具强制锁 Lv1 打击升阶正反馈；④ 失败续命公式 `35% [60,300]` 在长关高达 300s 过长且 3★ 档续命可保 3★ 削弱沙漏价值。本单按用户 2026-12-27 拍板一次性原子完成 GDD v2.38 冻结变更、核心重平衡落码与 207 关仿真验证。

## 2. What Changes

- `games/beads/design/gdd/systems-index.md` + `games/beads/design/gdd/systems-index-changelog.md`: 升版 **v2.38**，同步 §3.6 / §3.7 / §3.11 冻结值与口径（K-053 旧义划线留档）。
- `games/beads/src/config/tuning/gameplay-powerups.ts`: 更新四档售价、沙漏参数与分级加成、按型升阶成本表、周预算 240、三件归位道具各阶数值。
- `games/beads/src/config/tuning/gameplay-timer.ts` + `games/beads/src/config/tuning/gameplay.ts`: 重构 `reviveBonusFor(T)` 为 `30% / 5s取整 / [60, 180]`，新增 `REVIVE_STAR_CAP = 2` 并收紧 `computeClearStars(..., revived = true)` 硬封顶 ≤ 2★。
- `games/beads/src/systems/powerup-upgrade.ts` + `games/beads/src/game/meta-state/shop-inventory.ts`: `powerupUpgradeCost(level, type?)` 切按型查表（总池 `4800 → 3200` 豆）。
- `games/beads/src/systems/powerups.ts`: `windowRestore` Lv2 升级为 `6×7 / 7×6` 自动取更密矩形窗口 + 1.5× 选色加权（零 RNG、确定性 tie-break）。
- `games/beads/src/game/beads-game/step-hint-coordinator.ts`: 沙漏冻结不再累加 `_freezeTotalSec`（解除 I-3 判星/速度奖回拨，**严格保留** Layer A 强引导冻表补偿）。
- `games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`: 解除广告领用道具 `levelOverride = 1` 降级，继承玩家永久升阶等级（保留形参供回放确定性重演）。
- `tools/scripts/sim-powerup-2a.mjs` + `tools/scripts/sim-powerup-2b.mjs`: 更新 207 关仿真断言（冻结包络、Lv3 硬顶 0 赚豆、3200 升阶总耗、240 周预算）。
- `games/beads/tests/powerup-rebalance-v238.test.ts`（新增 ≤400L）+ 3 份旧数值单测随迁 + `pnpm run framework:sync` 同步 Cocos 镜像。

## 3. 接口、数据与数值契约

### 3.1 冻结常量与调参真源（`systems-index.md` v2.38 ⇔ `config/tuning/gameplay-*.ts`）

| 符号 | 旧值 | 新值（v2.38） | 落点 |
|---|---|---|---|
| `RANDOM_RESTORE_COUNT` | 12 | **16** | `gameplay-powerups.ts` + §3.6 |
| `POWERUP_BUY_PRICE_HOURGLASS` | 100 | **80**（四档 `60/80/80/150`） | `gameplay-powerups.ts` + §3.6 |
| `HOURGLASS_FREEZE_RATIO` | 0.12 | **0.15** | `gameplay-powerups.ts` + §3.6 |
| `HOURGLASS_FREEZE_MIN_S` / `MAX_S` | `12` / `24` | **`15`** / **`30`** | `gameplay-powerups.ts` + §3.6 |
| `POWERUP_WEEKLY_BUDGET_COINS` | 210 | **240** | `gameplay-powerups.ts` + §3.6 |
| `REVIVE_BONUS_RATIO` / `MAX_SEC` | `0.35` / `300` | **`0.30`** / **`180`**（`MIN=60`，兜底 `180` 不变） | `gameplay-timer.ts` + §3.11 |
| `REVIVE_STAR_CAP` | — | **`2`**（续命通关硬封顶 ≤ 2★） | `gameplay-timer.ts` + §3.7 |

### 3.2 非冻结 2B 升阶与效果契约（`gameplay-powerups.ts`）

- **按型永久升阶豆耗**（四型合计 `3,200` 豆）：
  ```ts
  export const POWERUP_UPGRADE_COSTS_BY_TYPE: Readonly<Record<AllPowerupType, Readonly<Record<2 | 3, number>>>> = Object.freeze({
    trayRestore: Object.freeze({ 2: 200, 3: 400 }),
    randomRestore: Object.freeze({ 2: 250, 3: 500 }),
    hourglass: Object.freeze({ 2: 250, 3: 500 }),
    windowRestore: Object.freeze({ 2: 400, 3: 700 }),
  });
  ```
  - 保留 `POWERUP_UPGRADE_COSTS = Object.freeze({ 2: 250, 3: 500 })` 作单参回落兜底。
- **各阶强度表**：
  - `WINDOW_RESTORE_DIMS: Readonly<Record<PowerupLevel, readonly [number, number]>> = Object.freeze({ 1: [SIDE, SIDE], 2: [6, 7], 3: [7, 7] })`（保留 `WINDOW_RESTORE_SIDES` `{ 1: SIDE, 2: SIDE, 3: 7 }` 兼容）；
  - `RANDOM_RESTORE_COUNTS = Object.freeze({ 1: RANDOM_RESTORE_COUNT, 2: 20, 3: 25 })`；
  - `TRAY_RESTORE_BONUS_COUNTS = Object.freeze({ 1: 0, 2: 4, 3: 8 })`；
  - `HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S: Readonly<Record<PowerupLevel, readonly [number, number]>> = Object.freeze({ 1: [0, 0], 2: [5, 8], 3: [10, 15] })`（`HOURGLASS_FREEZE_LEVEL_BONUS_S` 同步 `{ 1: 0, 2: 5, 3: 10 }`）。
- **核心纯函数签名与语义**：
  - `hourglassFreezeSeconds(levelTime: number, level: PowerupLevel = 1): number`：`[minB, maxB] = HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S[level]`；非有限/≤0 返回 `HOURGLASS_FREEZE_MIN_S + minB`；否则 `clamp(Math.round(levelTime * HOURGLASS_FREEZE_RATIO) + minB, 15 + minB, 30 + maxB)`（Lv1 `[15,30]`、Lv2 `[20,38]`、Lv3 `[25,45]`）。
  - `reviveBonusFor(levelTime: number): number`：非有限/≤0 返回 `REVIVE_BONUS_SEC`（180）；否则 `clamp(Math.round((levelTime * REVIVE_BONUS_RATIO) / 5) * 5, REVIVE_BONUS_MIN_SEC, REVIVE_BONUS_MAX_SEC)`。
  - `computeClearStars(..., revived = false, starTierK?, calmMode = false)`：`calmMode` 仍优先返回 `CALM_MODE_STAR_CAP`（1）；`revived` 返回 `Math.max(1, Math.min(REVIVE_STAR_CAP, Math.round(tier)))`（1★档→1★，2★/3★档→2★）。
  - `powerupUpgradeCost(level: number, type?: AllPowerupType): number | null`：传 `type` 查 `POWERUP_UPGRADE_COSTS_BY_TYPE[type][nextLv]`，缺省回落 `POWERUP_UPGRADE_COSTS[nextLv]`，满阶返 `null`。
  - `densestWindow`（`systems/powerups.ts`）：当 `WINDOW_RESTORE_DIMS[level]` 非正方形（Lv2 `[6, 7]`）时，依次扫描 `(6, 7)` 与 `(7, 6)`（按盘面 `rows/cols` 钳位），取加权错位分最高者；平票优先 `6×7`（横向）、再最小 `r0`、再最小 `c0`；零 RNG 消费。
- **关键工程约束**：
  - **体量棘轮守卫（`arch-baseline.json`）**：`systems/powerups.ts` 硬顶 `maxLines: 789 / maxTokens: 10132`（现 788L！精简旧注释保证改后不超顶）；`step-hint-coordinator.ts` ≤ 644L；`panels-rank-ad-coordinator.ts` ≤ 634L。
  - **强引导隔离**：`step-hint-coordinator.ts` 只移除沙漏块的 `freezeTotalSec += held`，⛔ 不碰 Layer A 强引导块（L118）的 `freezeTotalSec += clockDt` 与 `state-machine-builder.ts`。
  - **测试与切片契约**：新增 `powerup-rebalance-v238.test.ts`（≤ 400L）；直连 `config/tuning/<subfile>.js`，⛔ 新增 `config/tuning.js` barrel 导入。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/powerup-rebalance-v238.test.ts`

### 允许修改
- `games/beads/design/gdd/systems-index.md`
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/design/gdd/powerups-v2.md`（一审追认入白名单：`check:frozen-values` B 面 6 处 `RANDOM_RESTORE_COUNT=12` 追平至 16）
- `games/beads/src/config/tuning/gameplay-powerups.ts`
- `games/beads/src/config/tuning/gameplay-timer.ts`
- `games/beads/src/config/tuning/gameplay.ts`
- `games/beads/src/systems/powerup-upgrade.ts`
- `games/beads/src/systems/powerups.ts`
- `games/beads/src/game/meta-state/shop-inventory.ts`
- `games/beads/src/game/beads-game/step-hint-coordinator.ts`
- `games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动同步上述 `src/` 对应镜像）
- `tools/scripts/sim-powerup-2a.mjs`
- `tools/scripts/sim-powerup-2b.mjs`
- `games/beads/tests/powerup-inventory-and-hourglass.test.ts`
- `games/beads/tests/powerup-upgrade-and-flow-aura.test.ts`
- `games/beads/tests/revive.test.ts`
- `games/beads/tests/powerups.test.ts`（一审追认入白名单：随迁 `RANDOM_RESTORE_COUNT` 12→16）
- `games/beads/tests/tuning.test.ts`（一审追认入白名单：随迁 `computeClearStars` 续命 2★ 硬封顶）
- `games/beads/tests/timeout-view.test.ts`（一审追认入白名单：随迁 `reviveBonusFor(600)` 210→180）
- `games/beads/tests/powerup-bar-m2-ui-and-shell.test.ts`（一审追认入白名单：随迁 0 库存沙漏购后余额 50→70，⛔ 不碰 L350 基线存量债）
- `production/specs/beads-powerup-rebalance-core/tasks.md`
- `production/specs/beads-powerup-rebalance-core/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，本单零新增 `src/**/*.ts`）
- ⛔ `games/beads/src/view/**`、`games/beads/src/game/beads-shell/**`、`games/beads/src/game/meta-state/daily-ads.ts`、`stamps-daily-prep.ts`（分属 Wave 2 / Wave 3）
- ⛔ `packages/framework/src/**`、`games/breakout/**`、工作树中既有并发未提交脏件（如 `bead-styles/*`、`skins-geometry.ts`）

## 5. Out of Scope（明确不做）

- ❌ 每日挑战连胜 / 备料周宝箱 `daily_drop` 投放与 `buyPowerupToInventory`（归 `WXG-T-1449` Wave 2）
- ❌ 装扮馆道具页 3 钮双通道 UI 与库存展示（归 `WXG-T-1450` Wave 3）
- ❌ 新增道具图标 PNG、音效素材或改动存档版本号 `META_SAVE_VERSION` / `SAVE_VERSION`
- ❌ 修改 Layer A 强引导冻表逻辑或回放沙箱 `replay/player.ts` 录制/重演协议

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（重平衡数值、沙漏冲星与广告继承等级）
- **WHEN** `windowRestore` Lv2 在纵向更密的 7×6 错位区触发（带 `focusColor`）、`randomRestore` Lv1/2/3 触发、`trayRestore` Lv2/3 触发、Lv2 沙漏在中位关（243s）冻结 38s 后于 3★ 线内过关、玩家将 `randomRestore` 升至 Lv3 后看激励视频使用该道具
- **THEN** `windowRestore` Lv2 命中 7×6 矩形窗口（`rect.rows=7, rect.cols=6`）且零 RNG 消费；`randomRestore` 分别归位 16/20/25 颗；`trayRestore` 额外直归 4/8 颗；沙漏不累加 `_freezeTotalSec` 且过关可正常获 3★；广告施放按 Lv3（25 颗）生效；四型升满总花费 `200+400+250+500+250+500+400+700 = 3200` 豆。

### Scenario: 边界 / 空状态 / 越界输入（续命公式与 207 关 0 赚豆）
- **WHEN** 对 `T = 0 / NaN / 116 / 243 / 600 / 864` 调 `reviveBonusFor(T)` 与 `hourglassFreezeSeconds(T, 1..3)`，对 `tier = 1/2/3` 调 `computeClearStars(..., revived=true)`，并运行 `sim-powerup-2a.mjs` 与 `sim-powerup-2b.mjs`
- **THEN** `reviveBonusFor` 分别返回 `180 / 180 / 60 / 75 / 180 / 180`（全为 5 的倍数且落 `[60, 180]`）；`hourglassFreezeSeconds` 两端严格落 `[15,30]/[20,38]/[25,45]`；`revived=true` 时 `tier=1→1★`、`tier=2→2★`、`tier=3→2★`（`calmMode=true` 仍恒 `1★`）；全 207 关 Lv3 硬顶（49/25/56）**0 赚豆违例**。

### Scenario: 异常 / 不兼容状态（小盘贴边收缩、满阶拒升与强引导兼容）
- **WHEN** `windowRestore` Lv2 作用在 `5×5` 小盘；`upgradePowerupLevel` 收到非法 `type`、余额不足或已满 Lv3；Layer A 强引导激活期间走帧
- **THEN** `windowRestore` 贴边收缩为 `5×5` 零越界；非法/不足/满阶均返回 `{ ok: false }` 零扣豆；Layer A 强引导仍照常累加 `_freezeTotalSec` 不回归既有引导单测。
