# Beads LV-01 全库心流质量与近色/碎点/章内跃迁收敛 Spec

- **Feature**: `beads-lv-01-flow-quality`
- **Task ID**: `WXG-T-1168`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（关卡配色与碎点数据收敛 + 章节展示序重排 + `tuning/gameplay.ts` / `difficulty.ts` / `sync-levels-data.mjs` 门禁⑪⑫分层硬闸升级 + 2026-12-04 全库 207 关校准报告与常驻机验单测）
- **Base Commit**: `d42642fafc22269c15d394140fb53dc5ba515890`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（Track D `TODO-LV-01` & 衔接 `TODO-LV-02`）
  - `production/qa/level-flow-calibration-report-20261130.md`、`games/beads/design/proposals/level-flow-calibration-report-20261130.md`（历史基线，只读留档不删 K-053）
  - `games/beads/src/config/tuning/gameplay.ts`（`FLOW_TIER_TARGETS`、`FLOW_SAWTOOTH_MAX_JUMP`、`FLOW_CLOSE_DELTA_E_GATE`、`FLOW_CLOSE_DELTA_E_TIMING`、`FLOW_OPENING_BLOBS_MIN`）
  - `games/beads/src/game/difficulty.ts`（`difficultyOf`、`DifficultyResult`）
  - `tools/scripts/sync-levels-data.mjs`（门禁⑩ `checkTierScaleGate`、门禁⑪ `checkFlowQualityGate`、门禁⑫ `checkChapterSawtoothGate`、`assembleArcs`）
  - `tools/scripts/calibrate-level-timing.mjs`、`tools/scripts/beads-bot.ts`、`tools/scripts/level-derange.mjs`
  - `games/beads/design/art/specs/artkal-s.json`（210 色品牌色板）
  - `docs/architecture/control-manifest.md`（L1–L5）
  - `knowledge/` 同域教训：`K-045`、`K-046`、`K-053`、`K-148`、`K-151`、`K-166`、`K-222`、`K-239`、`K-241`、`K-243`

## 1. Why & 一手侦察真相 + 用户拍板（Q1–Q4 = A）

对比计划引用的 2026-11-30 旧报告（72 关），2026-12-04 实测全库已扩至 **207 关（mandala 9 关 + A01–A22 共 22 章 198 关）**，一手只读侦察暴露出四类待闭环问题：
1. **近色风险（`ΔE`）**：T0/T1（132 关）`ΔE < 28` 已为 `0 / 132`（但门禁⑪仍处 WARN 灰度未锁硬闸）；T2/T3（66 关）`ΔE < 28` 共 49 关，其中 **`ΔE < 22` 高危近色仅 10 关**（8 关全局色板关 `L00108/110/117/119/126/127/128/136` 均踩 `6 #8E6FD9 ↔ 7 #3D7BF5` `ΔE=21.6`，2 关 `artkal-s` 关 `L00083 笔筒`、`L00092 城堡主楼` `ΔE=20.6/21.0`）。全局 `palette.json` 与 `view/palette.ts` / 金样强绑定，⛔ 不改全局色板。
2. **章内耗时跃迁（`> 1.70×`，门禁⑫ 48 处）**：同档内部 `0` 处；**跨两档结构断崖 2 处**（`A07 P5→P6 L00070 T0 114s→L00071 T2 299s 2.62×`、`A10 P8→P9 L00100 T1 246s→L00101 T3 562s 2.28×`）；BOSS 终章（`T2→T3`）结构性 21 处（`1.79×–2.55×`）；常规升档 24 处（其中 `> 2.0×` 重度尖峰 8 处）。
3. **孤立碎点超标**：4 关孤立碎点超 `2%`（`L00042 孔雀 3.83%`、`L00049 蜜蜂 2.16%`、`L00129 长颈龙 3.05%`、`L00131 剑龙 2.20%`，各仅 4–7 颗碎珠）。
4. **门禁噪音**：门禁⑪ `peakTrayUsed12` 在 198/198 关恒为 12（bot 12 槽贪心填满），导致门禁⑪ 100% 报 WARN 淹没真风险。

用户已拍板 Q1–Q4 全选推荐案 **A**：
1. **Q1 近色清理**：清零 10 关 `ΔE < 22` 高危近色（8 关补单关 `artkal-s` 色码、2 关换近色码，不动全局 `palette.json` 与金样）+ 锁死 T0/T1 `ΔE ≥ 28` 与全库 `ΔE ≥ 22` 硬闸；T2/T3 的 `22 ≤ ΔE < 28` 留给 `TODO-LV-02` 自动符号兜底。
2. **Q2 锯齿收敛**：修 2 处跨两档断崖（`A07`/`A10`）+ 章内重排压平重度尖峰（仅调 `chapters/*.json` + `manifest.json` 展示轴与 `id` 对齐，不改图案、不动 `mandala`/`A01` 与各章 BOSS）+ 门禁⑫分层定标（禁跨两档硬拦、普通升档严控 `≤ 2.00×`、BOSS 终章单列 `≤ 2.50×` 避免 21 章假红）。
3. **Q3 碎点与噪音**：K-239 局部合并清理 4 关各 4–7 颗孤立碎点并重跑 `beads-bot` 定价，同时剥离门禁⑪ 198/198 恒红的 `peakTrayUsed12` 噪音。
4. **Q4 报告与守卫**：新增 `production/qa/level-flow-calibration-report-20261204.md`（保留 2026-11-30 旧报告留档不删 K-053），导出近色清单衔接 `TODO-LV-02`，并新增 `games/beads/tests/level-flow-quality.test.ts` 常驻守卫。

## 2. What Changes

1. **10 关 `ΔE < 22` 高危近色清零**（不改 `pattern` / `misplaced` / 全局 `palette.json`）：8 关补单关 `palette: 'artkal-s'` + `paletteCodes` 并将冲突对调离至 `minDeltaE ≥ 23`（底线 `≥ 22`）；2 关（`L00083` / `L00092`）微调对应冲突色码至 `minDeltaE ≥ 23`。
2. **4 关孤立碎点局部合并收敛**（`L00042`、`L00049`、`L00129`、`L00131`）：按 K-239 将 size ≤ 2 孤立碎珠原地改色为 8-邻域最频非空邻色（`N` 与 `C` 严格不变 ⇒ 档位与门禁⑩不漂移），重建 `misplaced` 保珠色多重集守恒（K-222），重跑 `beads-bot` 更新 `pricing` 与 `time`，使 4 关全部 `islandRatio ≤ 2.0%`。
3. **14 章章内展示序重排**（`A02/A03/A04/A05/A06/A07/A08/A09/A10/A11/A15/A19/A21/A22`；⛔ 严禁动 `mandala` 与 `A01` 保 `powerups-account` 18 关与金样零漂移，⛔ 每章末位 BOSS 不动守 K-166）：按 `(tier, t2)` 升序重排各章前 8 关，同步重排 `manifest.json` 对应章内 `order` 并回写 `singles/L*.json` 的 `id`（保持每章 `levelRefs` 为单段连续递增区间 `[[start, end]]`，100% 满足 `arcs.test.ts` 与 `starsByUid` v5 存档零损）。跨两档断崖 `2 → 0`、普通重度尖峰 `> 2.0×` `8 → 0`（A02–A22 普通最大 `≤ 1.89×`，含 A01 全库 `≤ 1.97× ≤ 2.00×`）、BOSS 最大 `≤ 2.49× ≤ 2.50×`。
4. **门禁⑪⑫分层硬闸升级与同步**：扩展 `tuning/gameplay.ts`、`difficulty.ts`、`sync-levels-data.mjs` 及 `sync-levels-data.test.mjs`，执行 `levels:sync` 与 `framework:sync`。
5. **2026-12-04 体检报告与常驻机验单测**：新增 `production/qa/level-flow-calibration-report-20261204.md` 与 `games/beads/tests/level-flow-quality.test.ts`。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/config/tuning/gameplay.ts` 新增常量（`tuning.ts` barrel 自动透传）
```ts
/** 全库（含 T2/T3）不可跌破的最小 CIE76 色距红线（ΔE < 22 一律硬拦）。 */
export const FLOW_CLOSE_DELTA_E_HARD_FLOOR = 22;
/** 章内普通相邻升档/同档关 2★ 时长硬拦倍率上限（(1.70, 2.00] 保留 WARN 观察哨）。 */
export const FLOW_SAWTOOTH_HARD_JUMP = 2.00;
/** 章末 BOSS（T2 → T3）2★ 时长结构性硬拦倍率上限（≤ 2.50× 不报假红）。 */
export const FLOW_BOSS_MAX_JUMP = 2.50;
```
- ⛔ 不改 `systems-index.md §3` 冻结表，不改既有 `FLOW_*` 常量数值。

### 3.2 `games/beads/src/game/difficulty.ts`
- `DifficultyResult` 新增：`readonly closePairs22: number;`（与 `closePairs28` / `closePairs25` 同循环计算：`if (de < FLOW_CLOSE_DELTA_E_HARD_FLOOR) closePairs22++;`）。

### 3.3 `tools/scripts/sync-levels-data.mjs` 门禁⑪/⑫ 契约
- **`checkFlowQualityGate(gameName, rows, targets, options)`**：
  - `options = { openingBlobsMin = 2, strict = process.env.BEADS_FLOW_STRICT === '1', enforceHardFloor = false, includePeakTray = true }`；
  - 每行 `row` 支持可选 `closePairs22?: number`；
  - `hardFails`（当 `enforceHardFloor === true` 时无条件 `throw new Error(...)`）：`tier <= 1 && closePairs28 > 0`、`closePairs22 > 0`、`islandRatio > spec.islandCap`、`hasMisplaced && openingBlobs < openingBlobsMin`；
  - `softFails`（WARN 或 `strict === true` 时 throw）：`n ∉ [nMin, nMax]`、`cEff < cEffMin`、`maxShare > maxShareCap`，以及（仅当 `includePeakTray === true` 时）`peakTrayUsed12 > spec.peakTrayMax12`；
  - 生产调用点传 `{ openingBlobsMin: t.FLOW_OPENING_BLOBS_MIN, enforceHardFloor: true, includePeakTray: false }`；不传新选项时 100% 向后兼容既有 `sync-levels-data.test.mjs` 断言。
- **`checkChapterSawtoothGate(gameName, chapters, maxJump, options)`**：
  - `options = { strict = process.env.BEADS_FLOW_STRICT === '1', hardJump = Infinity, bossMaxJump = Infinity, forbidSkipTier = false }`；
  - `hardFails`（任一条命中即无条件 `throw`）：① `forbidSkipTier && curr.tier - prev.tier >= 2`；② `curr.tier < 3 && curr.tier >= prev.tier && prev.t2 > 0 && curr.t2 > prev.t2 * hardJump`；③ `curr.tier === 3 && prev.t2 > 0 && prev.t2 > prev.t2 * bossMaxJump`；
  - `softWarns`：仅当 `curr.tier < 3 || !Number.isFinite(bossMaxJump)` 且 `curr.tier >= prev.tier && prev.t2 > 0 && prev.t2 > prev.t2 * maxJump`；
  - 生产调用点传 `{ hardJump: t.FLOW_SAWTOOTH_HARD_JUMP, bossMaxJump: t.FLOW_BOSS_MAX_JUMP, forbidSkipTier: true }`；不传新选项时 100% 向后兼容既有单测。

### 3.4 关卡数据精确修复契约
- **10 关近色修复**：`L00083`、`L00092`、`L00108`、`L00110`、`L00117`、`L00119`、`L00126`、`L00127`、`L00128`、`L00136`。修复后 `difficultyOf` 实测全部满足 `minDeltaE ≥ 22.0`（推荐目标 `≥ 23.0`）且 `closePairs22 === 0`；`pattern` / `misplaced` / `N` / `C` / `tier` / `time` 零改动。
- **4 关孤立碎点修复**：`L00042`、`L00049`、`L00129`、`L00131`。仅将 size ≤ 2 孤立碎珠原地改为 8-邻域最频非空邻色（`N`、`C`、`tier` 不变），按 K-222 同步重建 `misplaced`（保持逐色多重集与 `pattern` 严格守恒、`openingBlobs ≥ 2`），重跑 `beads-bot` 写回合法 `pricing` + `time`（通过 `levels:check` 全 12 道门禁），修复后 4 关全部 `islandRatio ≤ 0.02`。
- **14 章章内展示序重排**：`A02`、`A03`、`A04`、`A05`、`A06`、`A07`、`A08`、`A09`、`A10`、`A11`、`A15`、`A19`、`A21`、`A22`（若 `A14` 因碎点重算需要微调一并按同法处理；⛔ 严禁动 `mandala` 与 `A01`；⛔ 每章末位 BOSS 不动）。在碎点修复与 bot 重算完成**之后**，各章前 8 关按 `(tier, t2)` 升序排，同步调整 `manifest.json` 对应章内 `entries[].order` 并回写 `singles/L*.json` 的 `id`（保持 `lv.id === index + 1` 且每章 `ARCS[i].levelRefs` 为单段连续递增区间 `[[start, end]]`）。
- **版本与存档兼容**：不增删关卡、`DEMO_LEVEL_COUNT` 保持 `207`、不改 `uid`（`starsByUid` v5 存档 100% 零损）；`manifest.json` 的 `contentVersion` 递增 `207 → 208`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/level-flow-quality.test.ts`
- `production/qa/level-flow-calibration-report-20261204.md`

### 允许修改
- `games/beads/src/config/tuning/gameplay.ts`
- `games/beads/src/game/difficulty.ts`
- `games/beads/src/config/levels-data.ts`（仅经 `pnpm run levels:sync` 生成）
- `games/beads/src/config/arcs.ts`（仅经 `pnpm run levels:sync` 生成）
- `games/beads/design/levels/manifest.json`（仅章内 `order` 重排与 `contentVersion` 递增）
- `games/beads/design/levels/chapters/{A02,A03,A04,A05,A06,A07,A08,A09,A10,A11,A14,A15,A19,A21,A22}.json`
- `games/beads/design/levels/singles/L*.json`（仅限：① 10 关近色 `palette`/`paletteCodes`；② `L00042`/`L00049`/`L00129`/`L00131` 的 `pattern`/`misplaced`/`pricing`/`time`；③ 重排章节内各关 `id` 字段对齐）
- `tools/scripts/sync-levels-data.mjs`
- `tools/scripts/sync-levels-data.test.mjs`
- `tools/scripts/calibrate-level-timing.mjs`（同步支持 `ΔE < 22` 统计与分层跃迁输出）
- `games/beads/cocos/assets/scripts/game/**`（仅经 `pnpm run framework:sync` 生成）
- `ctx/{index.json,BUDGET.md,hot-files.md}`、`memory/INDEX.md`（仅经 `pnpm run ctx:build` 生成）
- `production/specs/beads-lv-01-flow-quality/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**` 与 `games/breakout/**`
- ⛔ `games/beads/design/levels/palette.json`、`games/beads/src/view/**`（含 `palette.ts`）与 `games/beads/tests/__fixtures__/**`
- ⛔ `games/beads/design/levels/chapters/{mandala,A01}.json` 与 `games/beads/design/levels/singles/L00001..L00020.json`（前 18 关零改动，保 `powerups-account.test.ts` 与 `save-schema.test.ts` 零漂移）
- ⛔ `games/beads/design/gdd/systems-index.md`（本单零改 `§3` 冻结常量）
- ⛔ `production/qa/level-flow-calibration-report-20261130.md`、`games/beads/design/forensics/level-flow-calibration-report-20261130.md`、`games/beads/design/proposals/level-flow-calibration-report-20261130.md`（历史基线留档禁删改 K-053）
- ⛔ `games/beads/tests/{ui-golden,bead-style-seal,powerups-account,arcs,difficulty,save-schema}.test.ts`（须零改动全绿）
- ⛔ 工作区既有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）

## 5. Out of Scope（明确不做）

- ❌ `ghostSymbol` 近色关自动浅显示或对局快捷切换 UI（归下一单 `TODO-LV-02`）
- ❌ 选关九宫格/详情木牌难度角标与倒计时视觉焦虑解耦（归 `TODO-LV-03`）
- ❌ `LEVEL_TIME_MAX = 2500` 收缩或基于真机新样本重标定 `SEC_PER_TAP_BY_TIER`（归 `TODO-LV-04`）
- ❌ 重画任何关卡母版或改动 `T2/T3` 处于 `22 ≤ ΔE < 28` 的 39 关色码（留作 `TODO-LV-02` 精确触发集）
- ❌ 修改全局 `palette.json`、`src/view/**`、UI 金样或增删关卡

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 近色红线全库清零与硬闸守卫
- **WHEN** 全库 207 关运行 `difficultyOf` 与 `checkFlowQualityGate(..., { enforceHardFloor: true })`
- **THEN** ① T0/T1 全 132 关 `closePairs28 === 0`；② 全库 198 新口径关（含修复后 10 关）`closePairs22 === 0` 且 `minDeltaE ≥ 22`；③ `palette.json` 与 `L00001..L00020` 零改动；④ 向 `checkFlowQualityGate(..., { enforceHardFloor: true })` 注入 `closePairs22=1` 或 T1 `closePairs28=1` 必 throw（即使 `strict: false`）。

### Scenario S2: 4 关孤立碎点清零与珠色守恒
- **WHEN** 检验 `L00042`、`L00049`、`L00129`、`L00131`
- **THEN** ① 4 关全部 `islandRatio ≤ 0.02`；② `N`、`C`、`tier` 与修复前一致（门禁⑩零漂移）；③ `misplaced` 与 `pattern` 多重集严格守恒（`validateBeadsLevel` 通过）且 `openingBlobs ≥ 2`；④ `pricing` 与 `time` 经 `beads-bot` 重算并通过 `levels:check` 全部 12 道门禁。

### Scenario S3: 全 22 章心流跃迁收敛与双轴完整
- **WHEN** 检验 A01–A22 共 22 章展示序与 `checkChapterSawtoothGate`
- **THEN** ① 全 22 章跨两档断崖 = `0`、同档跃迁 = `0`、普通相邻关最大 `T2` 倍率 `≤ 2.00×`（A02–A22 `≤ 1.90×`）、BOSS 终章最大 `≤ 2.50×`；② 每章末位均为 `boss`（`tier === 3`）、`ARCS[i].levelRefs` 全部为有序不相交单段连续区间、`mandala` 与 `A01` 零改动；③ `checkChapterSawtoothGate` 注入跨两档或普通 `> 2.00×` 或 BOSS `> 2.50×` 必 throw，注入普通 `1.80×` 仅 WARN、BOSS `2.30×` 放行。

### Scenario S4: 全量回归、报告交付与镜像同步
- **WHEN** 运行同步脚本、全量单测与仓内门禁
- **THEN** ① `production/qa/level-flow-calibration-report-20261204.md` 落地且完整列出 `T2/T3` `22 ≤ ΔE < 28` 触发集供 `TODO-LV-02` 消费；② `levels:sync`、`levels:check`（门禁⑪不再因 `peakTrayUsed12` 刷 198 关 WARN，门禁⑫不再刷 21 条 BOSS 假红）、`framework:sync:check` 全绿；③ `level-flow-quality.test.ts` 与 `sync-levels-data.test.mjs` 全绿，既有 `arcs` / `difficulty` / `powerups-account` / `save-schema` / `ui-golden` / `bead-style-seal` 零改动全绿，`pnpm run verify` 26/26 全绿。
