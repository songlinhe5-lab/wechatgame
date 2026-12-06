# §3 变更单（草案）：`LEVEL_TIME_MAX` 分档候选顶 —— 普通 600s / BOSS 1200s

| 项 | 值 |
|---|---|
| 文档性质 | **§3 变更单草案**（设计轨，只提案不落值）。本批（WXG-T-1180 开闸批）⛔ 不改 `systems-index.md` §3、⛔ 不改 `tuning` 冻结值、⛔ 不改任何关卡 JSON |
| 作者 | 施工端（Qoder） |
| 日期 | 2026-12-06 |
| 任务号 | **WXG-T-1180**（TODO-LV-04 开闸批；定案批另领号消费本单） |
| 状态 | **草案 · 待真机样本定案**（样本通道见 `production/qa/beads/lv04-timing-sample-protocol.md`，当前 BLOCKED） |
| 先行收敛注记（WXG-T-1184，2026-12-06） | 结构硬顶 `LEVEL_TIME_MAX=1200` 与派生 `REPLAY_SEEK_MAX_MS=1200000` **已先行落地**（§3.5/§3.15 v2.13 + `tuning` 落码 + 镜像同步）；本草案仅余 **普通关 600s 分档顶** 与 **207 关真机样本重标定** 待定案批收口（§3 门槛） |
| 上游 | `production/specs/beads-lv04-timing-recalib-gate/spec.md` §3.5；用户 2026-12-05 拍板「两阶段·先开闸不定案」+「分档候选顶 600/1200」 |
| 证据真源 | `production/qa/beads/level-timing-recalib-baseline-20261206.md`（T3 基线报告，分析器 = `tools/scripts/calibrate-level-timing.mjs`） |
| 权威来源 | §3 数值唯一真源 = `design/gdd/systems-index.md` §3（本单定案后才落表）；现役值 `tuning/gameplay.ts:39`（`LEVEL_TIME_MAX = 2500`） |

## §1 变更内容（定案批执行，本批零改动）

| 项 | 旧（§3 现役 v1.47） | 新（候选） | 说明 |
|---|---|---|---|
| `LEVEL_TIME_MAX_NORMAL` | —（无此常量，单值 2500 通吃） | **600 s** | 普通关（非章末位）1★ 时钟上限 |
| `LEVEL_TIME_MAX_BOSS` | — | **1200 s** | BOSS 关 1★ 时钟上限；BOSS 判定复用现成谓词 `isBossLevelId`（`config/tuning/menu.ts:965`，源 `ARCS.levelRefs`；离线侧 = 章 JSON levels 末位） |
| `LEVEL_TIME_MAX` | 2500（开发期验证档） | **保留，角色改「结构硬顶 = 两档候选顶最大值」**（= 1200）**【已由 WXG-T-1184 先行落地：现值即 1200】** | clamp / 关表校验 / bot 规模闸先过结构硬顶，再按 tier/BOSS 过分档顶（分档腿仍待定案批，本批只有单值硬顶）；「结构硬顶 > 分档顶」留导入迁移缓冲带（旧 2500 顶格盘可临时容纳，现库读数 0 关需要） |
| 语义不变项 | `time` = 1★ 时钟（v1.50 ③）；`T₁ = clamp(ceil(need ÷ STAR_TIER_K[1]), LEVEL_TIME_MIN, 顶值)` | 同左 | 本单只动**顶值**，不动定价公式与星级系数 |

## §2 候选值推导（可重算）

1. **现库分布**（规划期扫描 207 关，spec §1）：普通 184 关 max **569s**（p95 415）；BOSS 23 关 332–**864s**；无一关 ≥1000s ⇒ 600/1200 下现库零越界（普通余量 +5.4%、BOSS 余量 +39%）。
2. **门禁⑦秒量纲自洽**：`NORMAL_STEPS_MAX 160 × SEC_PER_STEP 3.0 = 480s` ≤ 600 —— 普通关步数上限换算的秒预算与候选顶同量纲、留 25% 节奏余量（levels-spec §5.0 T1 判据链）。
3. **最紧 BOSS 实测**（levels-spec §5.0.1，2026-12-02）：L00092（BOSS、12 槽）`t_act` 峰值 **644s**、48 槽 190s；644 ≤ 1200 余量近倍。
4. **T3 重算复核**（基线报告 §6，`capFeasibility`）：按现役斜率 `[0.95, 1.00, 1.18, 1.23]` 与 `STAR_TIER_K[1]=0.8` 全库重算 T1 ⇒ 越界 **普通 0 / BOSS 0**。此数随斜率回调而变，**定案批必须用新斜率重跑分析器**（见 §3 前置）。
5. **为何不再单值**：2500 = 开发期验证档（`gameplay.ts:23-39` 自注「上线前必须按 playtest 回调」；§3.5 v1.47 挂账「clamp 与规模闸两处空转，上线前须与三档时钟一并重裁」）。普通/BOSS 体量差 ≈1.5×（569 vs 864），单顶值要么误杀 BOSS 要么放空普通。

## §3 定案条件（样本门槛，缺一不得落值）

| 前置 | 判据 | 出处 |
|---|---|---|
| 真机外部首通样本 | 每难度档有效首通 **n ≥ 8 且跨 ≥3 名玩家** ⇒ 直取分档 `t_act ÷ pricing.taps` 均值改 `SEC_PER_TAP_BY_TIER`（须 T0→T3 单调，否则回落统一缩放）；**n ∈ [3,8)** ⇒ 只允许统一缩放保四档形状（v1.1 判例，WXG-T-1075）；**n < 3** ⇒ 仅逐关 `pricing.source='playtest'` 覆盖，⛔ 动该档斜率 | 规程 §3；levels-spec §5.0.1-2/3 |
| 越界 = 0 | 以**定案批新斜率**重跑 `capFeasibility`，普通 >600 / BOSS >1200 计数必须 **0**；否则先重算越界关或上调候选顶 | 基线报告 §6；分析器机械闸 |
| `--samples-confirmed` | `calibrate-level-timing.mjs --apply` 须显式带该旗标（机械闸拦截，WXG-T-1180 已落码）；只有样本过门槛且人工确认后才允许 | 分析器头注 |
| `MIN_SEC_PER_BEAD_BY_TIER` | 同门槛一并复核（防止单价回调后地板价反超） | spec §3.5 |

**当前读数（2026-12-06 基线，内部样本 45 条）**：全档 `playtest-only` / `uniform-scale`，未过 direct 门槛 ⇒ **本单不具备定案条件**，候选值仅作定案批靶值。

## §4 下游影响清单（定案批施工面，本批零改动）

| 落点 | 影响 |
|---|---|
| `level-import.ts` clamp ×2 | 需 tier/BOSS 感知入参；`measuredLevelTime` 现签名无 tier ⇒ **接口变更点** |
| `beads-bot.ts` 规模闸 | `taps × SEC_PER_TAP ≤ LEVEL_TIME_MAX` 改分档顶；`simpleTestLevel` 顶格用途（2500 夹具）同步改钉 |
| `apps/beads-studio/server.mjs:720/1586` | 入关闸 422 判据改分档 |
| `REPLAY_SEEK_MAX_MS`（§3.15） | 派生值随结构硬顶改 ⇒ **1,200,000【已由 WXG-T-1184 先行落地】** |
| 难度分 `D = 100 × T / LEVEL_TIME_MAX` | 分母第三次漂移（420→2500→1200），历史 D 仍不可跨档比较（§6 v1.47 登记延续） |
| `systems-index.md` §3.5 / §3.13 / §3.15 表行 + changelog 新行 | 落值 + 旧句按 K-053 划线留档 |
| `levels-spec.md` §5.0 版本表 | 公式 v1.1 → v1.2 行 |
| `concept.md:42` / `score-combo.md:43` | 文案引用的顶值同步 |
| `tuning.test.ts` / `level-import.test.ts` | 约 5 处顶值断言改档 |
| `check:frozen-values` | 三方对账（§3 ↔ tuning ↔ 文档）随落值刷新 |

## §5 存档兼容登记

- `time` 变更不影响 v5 存档 `starsByUid`（判例 **K-151**）：星级在通关时已固化入档，历史成绩不回溯重算；老玩家对新 `time` 只会拿到**更好或持平**的星级（顶值收紧不改已获奖星）。
- 已入库关 `time` 若超新分档顶（本批读数 = 0 关），定案批须逐关重算而非静默 clamp——静默改值会让 `pricing` 溯源字段与 `time` 脱钩。

## §6 定案后动作序（供定案批照抄）

1. 真机样本回填 `timing-samples.jsonl` → 重跑分析器出新基线报告（§3 门槛全过才继续）；
2. `SEC_PER_TAP_BY_TIER`（或统一缩放系数）回调 + `--apply --samples-confirmed` 重算越界关；
3. 本单 §1 值落 `systems-index.md` §3 + changelog、§4 清单逐件改、全门禁绿（`pnpm run verify` + `check:frozen-values` + `levels:check`）；
4. 本单状态改「已采纳」并记落表版本号；未走完 1–3 前本单永远停在草案。
