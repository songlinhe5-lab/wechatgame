# TODO-LV-04 先行收敛批 · `LEVEL_TIME_MAX` 1200s 结构硬顶与 §3 定价漂移追平 Spec

- **Feature**: `beads-lv04-cap-and-sec3-align`
- **Task ID**: `WXG-T-1184`
- **Target**: `beads`（含 `tools/scripts/calibrate-level-timing.mjs` 硬编码同步与 `games/beads/design/` 权威真源）
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `96462bdcc3a92a9b1ac22069164a70fe11ab959d`
- **Upstream & Sibling Relation（K-188 衔接声明）**:
  - 上游计划：`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track D `TODO-LV-04`（第 265 行）
  - 已完工前置批：**`WXG-T-1180`**（`production/specs/beads-lv04-timing-recalib-gate/`，已入库 `b78f91a5..60955c57`）：已完整落地 `t_act` 运行时采集通道、`TimingSampleRing`、`AnalyticsFeature` 透传、`globalThis.__lv04` 抄录柄、`timing-samples.jsonl` 样本台账、`lv04-timing-sample-protocol.md` 规程、升级版 `calibrate-level-timing.mjs`（含 `--samples-confirmed` 机械闸）与分档候选顶草案 `games/beads/design/proposals/sec3-5-level-time-cap-draft.md`。
  - **本单（`WXG-T-1184`）职责边界**：完全复用 `WXG-T-1180` 既有采集仪表与校准管线，**只做尚未落地的纯增量收口**——先行收敛开发期暂放宽值 `LEVEL_TIME_MAX`（2500→1200s）与派生 `REPLAY_SEEK_MAX_MS`（2500000→1200000），并追平 2026-12-02 `47e102eb` 已落码但未回写 `systems-index.md §3` 的三处现役定价参数。普通关 600s 分档顶与全库 207 关二次重标定仍留待真机/外部样本达到 `sec3-5-level-time-cap-draft.md §3` 门槛后的「LV-04 定案批」。
- **User Decisions (2026-12-06 拍板)**:
  - 收敛 `LEVEL_TIME_MAX`：`2500 → 1200`（20 分钟，与 `WXG-T-1180` 草案结构硬顶 1200s 同向一致），同步收敛派生 `REPLAY_SEEK_MAX_MS`：`2500000 → 1200000`；
  - 同批追平 2026-12-02 `47e102eb` 既有 §3 漂移：`STAR_TIER_K = [1.00, 0.80, 0.60]`、`SEC_PER_TAP_BY_TIER = [0.95, 1.00, 1.18, 1.23]`、`MIN_SEC_PER_BEAD_BY_TIER = [0.62, 0.67, 0.74, 1.02]`，并标 `[待外部样本二次校准]`；
  - 本单零重复造 `__lv04` / 采集通道，零盲改现役 207 关 JSON。
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md`（§3.5 / §3.7 / §3.13 / §3.15 数值唯一真源）
  - `games/beads/design/gdd/systems-index-changelog.md`（§6 变更记账正本）
  - `games/beads/design/proposals/sec3-5-level-time-cap-draft.md`（WXG-T-1180 草案，结构硬顶 1200s 推导正本）
  - `games/beads/design/levels/levels-spec.md`、`games/beads/design/concept.md`、`docs/architecture/adr/ADR-0038-beads-bot-replay.md`
  - `games/beads/src/config/tuning/gameplay.ts` & `games/beads/src/config/tuning/replay.ts`
  - `tools/scripts/calibrate-level-timing.mjs` & `tools/scripts/check-frozen-values.mjs`
  - 知识库命中条目：**K-161**（不等先查消费点定漂移方向）、**K-165**（改冻结规则先取证落码态）、**K-188**（并发已交付同职责件只补增量不重造）、**K-190**（冻结表改值必须 `§3 + changelog + 落码` 同批三件套）、**K-192**（SKIP 非已验 + 报告禁反引号等式污染 SKIP 面）、**K-223**（实测回流锚定 2★ 线）。

---

## 1. Why

1. **开发期上限长期空转**：现库 207 关最大 `time` 仅 **864s**（14.4 min，`L00137 暴龙王`），规模闸 `steps × SEC_PER_STEP(3.0)` 最大 **717s**（24 槽 239 步）/ **825s**（12 槽 275 步），`LEVEL_TIME_MAX = 2500s`（41.7 min）与 `REPLAY_SEEK_MAX_MS = 2500000` 全池 0 关命中。先行收敛至 **1200s（20 分钟）** 为现最大 BOSS 关留足 **+39%** 上浮余量、规模闸收至 400 步，并与 `WXG-T-1180` 草案（结构硬顶 = 1200s）完全兼容。
2. **既有 §3 三方漂移待机械闭环（K-190 / K-192）**：2026-12-02 `47e102eb` 已把代码与 207 关 JSON 切至 `STAR_TIER_K = [1.00, 0.80, 0.60]`、`SEC_PER_TAP_BY_TIER = [0.95, 1.00, 1.18, 1.23]`、`MIN_SEC_PER_BEAD_BY_TIER = [0.62, 0.67, 0.74, 1.02]`，但 `systems-index.md §3` 仍停在旧值，且因非原子表项落入 `check:frozen-values` SKIP 面被静默漏检。本单将其全部规范为干净原子表行，纳入 A 面机械硬守。
3. **校准脚本遗留旧硬编码**：`tools/scripts/calibrate-level-timing.mjs:319` 仍硬编码 `Math.min(2500, ...)`，须改为动态读取 `LEVEL_TIME_MAX`（1200）消除第二真源。

---

## 2. What Changes

- **§3 冻结常量变更单与下游文档对齐（K-190 三件套）**：
  - `games/beads/design/gdd/systems-index.md`（升版本至 **v2.13**）：
    - §3.5 新增三行干净原子行：`LEVEL_TIME_MAX` = `**1200 s**`、`SEC_PER_TAP_BY_TIER` = `**[0.95, 1.00, 1.18, 1.23]**`、`MIN_SEC_PER_BEAD_BY_TIER` = `**[0.62, 0.67, 0.74, 1.02]**`（后两者标 `[待外部样本二次校准]`）；
    - §3.7 `STAR_TIER_K` 值列归一为干净原子数组 `**[1.00, 0.80, 0.60]**`（括号说明移入说明列，退出 SKIP 盲区、纳入 A 面机械校验）；
    - §3.13 规模闸备注更新 `LEVEL_TIME_MAX = 1200`（`1200 ÷ 3.0 = 400` 批量动作，旧 2500 标为历史开发档）；
    - §3.15 `REPLAY_SEEK_MAX_MS` 改为 **`1200000`**（派生 = `LEVEL_TIME_MAX` 1200s × 1000）。
  - `games/beads/design/gdd/systems-index-changelog.md`：末尾追加 **v2.13** 完整变更行（保留旧行不删 K-053）。
  - `games/beads/design/levels/levels-spec.md`、`games/beads/design/concept.md`、`docs/architecture/adr/ADR-0038-beads-bot-replay.md`：同步现行条款为 `1200` / `1200000`；`levels-spec.md` 第 181 行旧 `2500s` 与第 459 行旧 `[1.00, 0.85, 0.70]` 标清「旧值/历史」语义防 B 面漂移。
  - `games/beads/design/proposals/sec3-5-level-time-cap-draft.md`：在表头与 §1/§4 加注记「结构硬顶 `LEVEL_TIME_MAX=1200` 与 `REPLAY_SEEK_MAX_MS=1200000` 已由 `WXG-T-1184` 先行落地；普通关 600s 分档顶与 207 关重标定仍待真机样本达门槛后由定案批收口」。
- **代码常量落盘与 Cocos 镜像同步（零新增 `src/*.ts` 守 L1）**：
  - `games/beads/src/config/tuning/gameplay.ts`：`export const LEVEL_TIME_MAX = 1200;`（注释记 v2.13 上线结构硬顶收敛，保留 v1.47 历史注）。
  - `games/beads/src/config/tuning/replay.ts`：`export const REPLAY_SEEK_MAX_MS = 1200000;`（注释同步 `LEVEL_TIME_MAX(1200s) × 1000`）。
  - `pnpm run framework:sync` 自动同步 2 个 Cocos 镜像文件（⛔ 禁止手改镜像）。
  - 注：`apps/beads-studio/server.mjs:720/1586` 已通过 `readTuningConst(..., 'LEVEL_TIME_MAX')` 动态读取真源，零改动自动跟随至 `1200`。
- **离线校准分析器硬编码消除**：
  - `tools/scripts/calibrate-level-timing.mjs`：第 319 行 `Math.min(2500, ...)` 改为使用从 `tuning/gameplay.ts` 动态解析的 `LEVEL_TIME_MAX`（fallback `1200`），避免分析器与真源漂移。
  - `tools/scripts/calibrate-level-timing.test.mjs`：补充 1 条断言验证 `deriveProposedTimes`（或高 `t2` 场景）严格受 `LEVEL_TIME_MAX = 1200` 上钳，不再越过 1200。
- **单测守卫**：
  - `games/beads/tests/lv04-cap-and-frozen-align.test.ts`（新增）：专项钉死 `LEVEL_TIME_MAX === 1200`、`REPLAY_SEEK_MAX_MS === LEVEL_TIME_MAX * 1000 === 1200000`、全库 207 关 `time ≤ 1200` 且 `steps × SEC_PER_STEP ≤ 1200`、`validateBeadsLevel` 拒绝 `time = 1201`、`measuredLevelTime*` 在 1200 精准钳位。
  - `games/beads/tests/tuning.test.ts`、`level-import.test.ts`、`misplaced-assembler.test.ts`：最小注释/断言对齐（⛔ 禁止削弱任何既有断言）。

---

## 3. 接口、数据与数值契约

| 常量 | 锁定现值 | 代码真源 | §3 落位 | A 面机械守 |
|---|---|---|---|---|
| `LEVEL_TIME_MAX` | `1200`（原 `2500`） | `games/beads/src/config/tuning/gameplay.ts` | `systems-index.md §3.5` | ✅ 新增原子行 |
| `REPLAY_SEEK_MAX_MS` | `1200000`（原 `2500000`） | `games/beads/src/config/tuning/replay.ts` | `systems-index.md §3.15` | ✅ 原有原子行更新 |
| `STAR_TIER_K` | `[1.00, 0.80, 0.60]` | `games/beads/src/config/tuning/gameplay.ts` | `systems-index.md §3.7` | ✅ 值列去附注转原子 |
| `SEC_PER_TAP_BY_TIER` | `[0.95, 1.00, 1.18, 1.23]` | `games/beads/src/config/tuning/gameplay.ts` | `systems-index.md §3.5` | ✅ 新增原子行 |
| `MIN_SEC_PER_BEAD_BY_TIER` | `[0.62, 0.67, 0.74, 1.02]` | `games/beads/src/config/tuning/gameplay.ts` | `systems-index.md §3.5` | ✅ 新增原子行 |

- **严格不变常量**：`LEVEL_TIME_MIN = 30`、`SEC_PER_STEP = 3.0`、`STAR_TIER_MIN_GAP = 4`、`STAR_TIER_FLOOR = [30, 26, 22]`、`NORMAL_STEPS_MIN = 9`、`NORMAL_STEPS_MAX = 160`、`BOSS_STEPS_MIN = 68`、`REVIVE_BONUS_*`、`BOSS_COLOR_CLEAR_BONUS_SEC` **一律不动**。
- **外部接口零破坏**：不改变任何函数签名、类结构、事件 payload 或存档版本。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/tests/lv04-cap-and-frozen-align.test.ts`

### 允许修改
- **权威文档与 §3 变更单**：
  - `games/beads/design/gdd/systems-index.md`
  - `games/beads/design/gdd/systems-index-changelog.md`
  - `games/beads/design/levels/levels-spec.md`
  - `games/beads/design/concept.md`
  - `games/beads/design/proposals/sec3-5-level-time-cap-draft.md`
  - `docs/architecture/adr/ADR-0038-beads-bot-replay.md`
- **游戏常量源码（仅改既有 2 件，零新增 `src/*.ts`）**：
  - `games/beads/src/config/tuning/gameplay.ts`
  - `games/beads/src/config/tuning/replay.ts`
- **Cocos 镜像（仅由 `pnpm run framework:sync` 自动重写，禁止手改）**：
  - `games/beads/cocos/assets/scripts/game/config/tuning/gameplay.ts`
  - `games/beads/cocos/assets/scripts/game/config/tuning/replay.ts`
- **校准脚本与自测**：
  - `tools/scripts/calibrate-level-timing.mjs`
  - `tools/scripts/calibrate-level-timing.test.mjs`
- **既有单测（最小必要注释/断言对齐，禁削弱）**：
  - `games/beads/tests/tuning.test.ts`
  - `games/beads/tests/level-import.test.ts`
  - `games/beads/tests/misplaced-assembler.test.ts`
- **交接与台账收口件**：
  - `production/specs/beads-lv04-cap-and-sec3-align/tasks.md`
  - `production/specs/beads-lv04-cap-and-sec3-align/checklist.md`
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（仅追加 `WXG-T-1184` 先行收敛注记，不勾选 `TODO-LV-04` 框）
  - `production/TASKS.md`
  - `production/TASKS-DETAIL.md`
  - `ctx/index.json`、`ctx/BUDGET.md`、`ctx/hot-files.md`、`memory/INDEX.md`（仅由 `ctx:build` / pre-commit 自动刷新）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），以及禁止在 `games/beads/src/**` 新增 `.ts` 文件
- ⛔ `WXG-T-1180` 已交付的运行时采集链路（`beads-game.ts` / `beads-shell.ts` / `shell-perf-probe.ts` / `analytics-feature.ts` / `timing-samples.jsonl` / `lv04-timing-sample-protocol.md`）
- ⛔ `games/beads/design/levels/singles/L*.json`、`manifest.json`、`games/beads/src/config/levels-data.ts`（不盲改 207 关 JSON）
- ⛔ `games/breakout/**`、`packages/framework/**`、`games/beads/tests/__fixtures__/**`（金样本与封箱快照零触碰、零重抓）

---

## 5. Out of Scope（明确不做）

- ❌ 普通关 `LEVEL_TIME_MAX_NORMAL = 600` 分档硬顶与 `level-import.ts` / `beads-bot.ts` / `server.mjs` 分档接口改造（归真机样本达门槛后的「LV-04 定案批」，见 `sec3-5-level-time-cap-draft.md §3/§4`）
- ❌ 批量重算或覆写 207 关 JSON 的 `time` / `starTierK`（不得跑 `--apply`）
- ❌ 修改或重写 `WXG-T-1180` 已落地的 `__lv04` / `TimingSampleRing` / `AnalyticsFeature` 采集通道
- ❌ 修改 `REVIVE_BONUS_*` / `BOSS_COLOR_CLEAR_BONUS_SEC` 的数值及 §3.11 登记
- ❌ 任何渲染/UI/音频改动或金样本重抓

---

## 6. 验收场景（WHEN / THEN）

### Scenario S1: §3 与代码及下游文档三方机械对账（K-190 / K-192）
- **WHEN** 运行 `pnpm run check:frozen-values`
- **THEN** `LEVEL_TIME_MAX`（1200）、`REPLAY_SEEK_MAX_MS`（1200000）、`STAR_TIER_K`（[1, 0.8, 0.6]）、`SEC_PER_TAP_BY_TIER`（[0.95, 1, 1.18, 1.23]）、`MIN_SEC_PER_BEAD_BY_TIER`（[0.62, 0.67, 0.74, 1.02]）全部出现在 A 面校验集且零不一致，B 面零不一致，总体 `STATUS: OK`，且 `STAR_TIER_K` 从 SKIP·§3 列表中消失、文档 SKIP 计数不增加。

### Scenario S2: 全库 207 关在新结构硬顶下零越界 + 越界拒收
- **WHEN** 扫描全库 207 关 `LEVELS` 并将 `time = 1200` 与 `time = 1201` 分别送入 `validateBeadsLevel`
- **THEN** 全库 207 关满足 `LEVEL_TIME_MIN <= time <= 1200` 且 `steps × SEC_PER_STEP <= 1200`（最大 `time = 864s`、最大规模闸 `717s`）；`time = 1200` 校验通过，`time = 1201` 被确定性拒收并含 `time 1201 outside [30, 1200]` 错误。

### Scenario S3: 定价与回放边界函数精准上钳（正常 + 边界 + 极端输入）
- **WHEN** 调用 `measuredLevelTime(1000)`、`measuredLevelTimeByTaps(2000, 3)`、`levelTimeFor(30)`、`measuredLevelTimeByFlow`（极大 `taps/steps12`）与检查 `REPLAY_SEEK_MAX_MS`
- **THEN** 上述定价函数返回值精准上钳至 `1200`（`clamped: true`），`REPLAY_SEEK_MAX_MS === LEVEL_TIME_MAX * 1000 === 1200000`；负值/NaN 等异常入参仍安全兜底不抛错。

### Scenario S4: 校准分析器消除 2500 硬编码并与现役真源同源
- **WHEN** 运行 `node --test tools/scripts/calibrate-level-timing.test.mjs` 且构造 `t2 > 1200` 的合成样本调用 `calibrate-level-timing.mjs` 的时间推导函数
- **THEN** 推导出的建议 `t1` 被精准钳位在 `1200`（而非旧硬编码 `2500`），且全套 11+ 例 selftest 全绿、`--apply` 无 `--samples-confirmed` 机械闸保持有效。
