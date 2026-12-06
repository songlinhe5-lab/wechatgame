# Spec · beads LV-04：全池倒计时二次校准「开闸批」（采集通道 + 台账规程 + 分析器 + §3 变更单草案）

- **Feature**：beads-lv04-timing-recalib-gate
- **Task ID**：WXG-T-1180
- **Target**：`games/beads`（game 事件 + diagnostics + features 透传；零视图/零玩法逻辑改动）＋ `tools/scripts`（分析器）＋ `production/qa`（台账/规程/基线报告）＋ `games/beads/design/proposals`（草案）
- **Orchestration Mode**：轻量单域（采集/校准单域，不跨职责域）
- **Base Commit**：`74e273fd`
- **Authoritative Sources**：
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md:265` TODO-LV-04（⛔ 本批只补进度注，不勾框）
  - `games/beads/design/levels/levels-spec.md` §5.0.1（校准协议正本：25%/15% 阈值 + 公式版本表 + 内部样本留档）
  - `games/beads/design/gdd/systems-index.md` §3（⛔ 本单零改动；:283 规模闸行自认「2500 空转，上线前须重裁」）
  - `games/beads/src/config/tuning/gameplay.ts:23-39`（`LEVEL_TIME_MAX=2500` 开发暂放宽值注释；⛔ 冻结值零改动）
  - `production/qa/beads/ux04-device-stress-protocol.md`（BLOCKED 规程体例范本）
  - `production/specs/beads-lv03-tier-badge-calm-timer/`（交接包体例范本）
  - 教训：K-036/K-051（⛔ 实测前预填数字）、K-053（不删史）、K-142（push 双取证）、K-151（uid 存档零损）
- **用户拍板（2026-12-06，AskUserQuestion 两问）**：
  1. 本单范围 = **两阶段·先开闸不定案**：本批交付采集通道 + 台账/规程 + 分析器 + §3 变更单草案；⛔ 不改 §3、不改 tuning 冻结值、不改 207 关 `time/starTierK/pricing`；全池重算与定案留待样本到位后的执行批。
  2. 上限口径 = **分档候选顶：普通 600s / BOSS 1200s**（写入变更单草案供定案批消费，本批不落值）。
- **工作树披露（2026-12-06 开工实测）**：基线工作树含**外部在途改动**（staged：`games/beads/package.json` + `cocos/.../idle-hint.ts.meta`；unstaged：`bead-style-{framediff,seal-recapture,seal.test}.ts`；untracked：`tests/seal-fixture.ts`），非本批产物 ⇒ ⛔ 不触碰、不提交、不回滚；本批 commit 一律 `git commit -- <白名单路径>` 只带本批文件。

---

## 1. 背景与现状（已实测取证）

| 事实 | 证据 |
|---|---|
| 现库 207 关：普通 184 关 max **569s**（p95 415）；BOSS 23 关 332–**864s**；无一关 ≥1000s | 规划期扫描 `singles/L*.json` + `chapters/*.json` 末位判 BOSS |
| ⇒ 候选顶 600/1200 下**现库零越界**（普通余量 +5.4%、BOSS 余量 +39%）；600 与门禁⑦ `NORMAL_STEPS_MAX 160 × SEC_PER_STEP 3.0 = 480s` 秒量纲自洽 | 同上 |
| `LEVEL_TIME_MAX=2500` clamp 与规模闸空转，§3.5 v1.47 自认「上线前须重裁」 | `systems-index.md:283`、`tuning/gameplay.ts:23-39` |
| 外部玩家样本今天不可得：无 AppID/上传；`telemetryEndpoint` 仅单测出现 | AGENTS.md §1、`beads-plugins.ts` |
| 既有内部样本：A01 九关首通 + 2026-12-02 四档（L00012/59/199/92）× 12/24/48 槽 × 3 次 | `levels-spec §5.0.1`（452-464 行） |
| 采集所需数据全部已有 getter：`elapsedPlayingMs` / `tapsThisLevel` / `actionsThisLevel`；`level:cleared` 发射点可取 `level.time` 与 `prevStars===0`（首通判定） | `beads-game.ts:2221-2242, 2700-2732`；失败发射点 `:2753` |
| 抄录柄先例 = `__ux04`（debugAllowed 挂载、dispose 对称删除）；样本环宿主 = 既有 `diagnostics/shell-perf-probe.ts`（已有 Cocos 镜像 + `.meta`）⇒ **零新增 src 文件、零新 `.meta` 需求**（L1） | `beads-shell.ts:690-707, 821` |
| BOSS 谓词现成：`isBossLevelId`（源 `ARCS.levelRefs`） | `config/tuning/menu.ts:965` |

## 2. 设计决策（已拍板，不再议）

- 两阶段：本批**只开闸**（通道/台账/分析器/草案），定案批另开（消费草案 + 达标样本）。
- 分档候选顶 600/1200 只进草案，⛔ 不进 tuning / §3 / 关卡 JSON。
- 零新增 src 文件：样本环挂既有 `shell-perf-probe.ts`（镜像 `.meta` 已在库，L1 无编辑器不伪造）。
- 事件 payload **只增不改既有键**；⛔ 不加 `filledRatio`（需新投影，YAGNI）。
- 样本环 push 仅事件驱动（过关/失败），非热路径；定长 64 槽预分配，满则覆盖最旧；无 `Math.random()`。
- `TIMING_SAMPLE_RING_MAX` 为诊断层常量，⛔ 不进 systems-index §3（同 `TIMER_CALM_FRAC` 判例）。
- 内部样本迁移只搬 `levels-spec` 已留档读数，⛔ 不新造数据；外部样本格一律留白待实测（K-036/K-051）。
- 不建遥测后端/网关收集口（`wx.reportEvent` 通道已存在，缺 AppID 与后台事件注册 ⇒ 登记解除条件）。

## 3. 接口、数据与数值契约

### 3.1 事件 payload 增字段（T1）

| 件 | 契约 |
|---|---|
| `beads-game-types.ts` | `'level:cleared'` 增 `elapsedMs: number; taps: number; actions: number; timeTotal: number; firstClear: boolean`；`'level:failed'` 增 `elapsedMs / taps / actions / timeTotal`（失败 = 截尾样本，无 firstClear） |
| `beads-game.ts` cleared 发射（:2732） | 取 `game.elapsedPlayingMs`（有效对局毫秒，不含暂停/后台）、`game.tapsThisLevel`、`game.actionsThisLevel`、`level.time`；`firstClear = prevStars === 0`（发射点已有 `prevStars`） |
| `beads-game.ts` failed 发射（:2753） | 同四字段（无 firstClear） |
| `analytics-feature.ts` | 透传新字段（`?? 0` / `?? false` 兜底）⇒ 上线后 `wx.reportEvent` 通道自动获得样本（`PlatformAnalyticsSink` 已 flatten 标量） |

### 3.2 样本环 + 抄录柄（T1）

| 件 | 契约 |
|---|---|
| `diagnostics/shell-perf-probe.ts` | 新增 `TimingSampleRing`：`TIMING_SAMPLE_RING_MAX = 64` 定长槽预分配；`push(sample)` 仅事件驱动，满则覆盖最旧；`rows(): string` 输出 JSONL；`count()` / `clear()` |
| `beads-shell.ts` | 订阅 `level:cleared` / `level:failed` 入环；`debugAllowed` 时挂 `globalThis.__lv04 = { rows(), count(), clear() }`（仿 `__ux04` :690-707）；dispose 对称 `delete`（仿 :821） |

### 3.3 样本台账（T2）

- `production/qa/beads/timing-samples.jsonl`（入库；已 `git check-ignore` 验证不在 evidence 忽略规则内）：每行 `{uid, player, source, tier, firstClear, tActS, taps, actions, timeTotal, trayCap, device, ts, task}`。
- 本批迁入既有内部样本：A01 九关（`source:'internal'`，真源注记）+ 2026-12-02 四档 36 条读数（含 `trayCap`/`run`）。
- `production/qa/beads/lv04-timing-sample-protocol.md`：仿 ux04 体例 —— §0 BLOCKED 状态表与解除条件（AppID + 开发成员权限 + iOS/Android 各 ≥1 台）；采集脚本（每设备逐关首通、`__lv04.rows()` 单行抄录回 jsonl）；**空白回填表**（⛔ 实测前禁预填）；样本充分性判据（§3.5）；上线后被动通道说明（`wx.reportEvent` 需后台注册自定义事件，登记为解除项）。

### 3.4 分析器（T3，`tools/scripts/calibrate-level-timing.mjs`）

- 样本装载：默认读 T2 jsonl（`--samples <path>` 可覆写）；文件缺失回落内嵌 `A01_PLAYTEST_TACT` 基线（保留，K-053 不删史）；外部样本按 uid 取**首通中位数**覆盖内嵌值。
- 重构为可测纯函数并导出（`main()` 加 ESM 入口守卫）：
  - `aggregateSamples`：uid 聚合 / 首通中位数；
  - `thresholdVerdict`：§5.0.1-2 原阈值 —— 单关 `|t_act−T2|/T2 > 25%`、全池均值 `> 15%` ⇒ 打印「校准触发」+ 触发关清单；
  - `tierRateProposal`：分档 `t_act ÷ pricing.taps` 加权均值 + 单调性检查 + n 规则；
  - `capFeasibility`：建议斜率重算 T1，按章末位 BOSS 判定统计普通 >600 / BOSS >1200 越界数。
- `--apply` 机械闸：无 `--samples-confirmed` 旗标时 `--apply` 直接 exit 1（本批 checklist 禁跑 `--apply`）。
- 报告：`--write-report production/qa/beads/level-timing-recalib-baseline-20261206.md` 首版基线（仅内部样本，显式标「不定案·样本不足」）；既有 §1–§3 输出格式与门禁体检零回归。
- selftest：新增 `tools/scripts/calibrate-level-timing.test.mjs`（`node --test`：中位数聚合、25%/15% 触发边界、n 规则三档、cap 越界计数、`--apply` 闸），追加进根 `package.json` `test` 脚本（与 `pattern-legibility.test.mjs` 同列 ⇒ 自动进 `verify`）。

### 3.5 变更单草案（T4，`games/beads/design/proposals/sec3-5-level-time-cap-draft.md`）

- **候选值**：`LEVEL_TIME_MAX_NORMAL = 600` / `LEVEL_TIME_MAX_BOSS = 1200`；`LEVEL_TIME_MAX` 角色改「结构硬顶 = 两档最大值」；BOSS 谓词复用 `isBossLevelId`。推导证据 = §1 表（569/864、零越界、480s 门禁⑦自洽、2026-12-02 最紧 BOSS 12 槽 583s）。
- **定案条件（样本门槛）**：每难度档有效首通样本 **n ≥ 8 且跨 ≥3 名玩家** ⇒ 允许直取分档均值改 `SEC_PER_TAP_BY_TIER`；**n ∈ [3,8)** ⇒ 只允许统一缩放保形状（v1.1 判例）；**n < 3** ⇒ 仅逐关 `pricing.source='playtest'` 覆盖。定案时 `capFeasibility` 越界数必须为 0，否则先重算越界关或上调候选顶。`MIN_SEC_PER_BEAD_BY_TIER` 同门槛复核。
- **下游影响清单（定案批施工面，本批零改动）**：`level-import.ts` clamp ×2 需 tier/BOSS 感知入参（`measuredLevelTime` 无 tier ⇒ 接口变更点）、`beads-bot.ts` 规模闸与 `simpleTestLevel` 顶格用途、`apps/beads-studio/server.mjs:720/1586` 入关闸、`REPLAY_SEEK_MAX_MS` 派生（⇒1,200,000）、D 分母再漂移登记、`systems-index §3.5/§3.13/§3.15` 表行 + changelog 新行、`levels-spec §5.0` 版本表、`concept.md:42` / `score-combo.md:43`、`tuning.test.ts` / `level-import.test.ts` 5 处断言、`check:frozen-values` 三方对账。
- **存档兼容**：`time` 变更不影响 v5 `starsByUid`（K-151），草案登记。

## 4. 文件变更白名单（Hard Whitelist）

**允许新增**：
- `production/specs/beads-lv04-timing-recalib-gate/{spec,tasks,checklist}.md`
- `games/beads/tests/timing-sample-probe.test.ts`
- `tools/scripts/calibrate-level-timing.test.mjs`
- `production/qa/beads/timing-samples.jsonl`
- `production/qa/beads/lv04-timing-sample-protocol.md`
- `production/qa/beads/level-timing-recalib-baseline-20261206.md`
- `games/beads/design/proposals/sec3-5-level-time-cap-draft.md`

**允许修改**：
- `games/beads/src/game/beads-game.ts`（仅两 `_emit` 增字段）
- `games/beads/src/game/beads-game-types.ts`（仅两事件类型）
- `games/beads/src/features/analytics-feature.ts`（仅透传）
- `games/beads/src/diagnostics/shell-perf-probe.ts`（仅新增 TimingSampleRing）
- `games/beads/src/game/beads-shell.ts`（仅订阅入环 + `__lv04` 挂/删）
- `games/beads/tests/architecture-features.test.ts`（仅 :135-136 track 精确断言更新）
- `tools/scripts/calibrate-level-timing.mjs`
- 根 `package.json`（仅 test 脚本追加 selftest）
- Cocos 镜像既有件（仅经 `pnpm run framework:sync` 机械同步）
- `games/beads/design/levels/levels-spec.md`（仅 §5.0.1 追加新小节，历史读数表零改动）
- `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（仅 TODO-LV-04 行进度注，不勾框）
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（领号 + 收尾回填）
- `knowledge/**`（仅经 `kb:sync` 收尾）

**禁止触碰**：`systems-index.md` / changelog；`tuning/**` 任何冻结值；207 关 JSON `time/starTierK/pricing`；`palette.json`；`src/view/**`；金样夹具/复取器；`.scene`/`.prefab`/`.meta`（镜像同步除外，本批零新增镜像件）；`packages/framework/**`；`apps/beads-studio/**`；`games/breakout/**`；历史校准报告（K-053）；`--apply` 执行；**工作树外部在途改动**（见头部披露）。

## 5. Out of Scope

- 全池重算 / 定案 / `--apply` 写回（定案批，样本达标后另开）。
- §3 / tuning / 关卡 JSON 任何数值改动。
- 遥测后端、网关收集口、`wx.reportEvent` 后台事件注册（登记解除条件，不建）。
- `filledRatio` 等新投影字段（YAGNI）。
- 真机实测本体（BLOCKED：AppID/权限/设备未齐，规程留白）。

## 6. 验收场景（WHEN / THEN）

1. **主路径·事件字段**：WHEN 过关/失败 THEN 事件五字段（failed 四字段）齐且与 `elapsedPlayingMs/tapsThisLevel/actionsThisLevel/level.time` getter 逐值一致；首通 `firstClear=true`、复刷 `false`。
2. **边界·样本环**：WHEN 连续 push >64 THEN 环满覆盖最旧、`count()≤64`；`rows()` 每行可 `JSON.parse`；WHEN `debugAllowed=false` THEN 零 `__lv04` 柄；WHEN dispose THEN 柄对称删除。
3. **主路径·analytics**：WHEN 过关 THEN track 收到新字段（`architecture-features.test.ts` 断言更新后绿）；旧形状 payload（无新字段）⇒ `?? 0`/`?? false` 兜底不 throw。
4. **主路径·分析器**：WHEN 吃内部样本出基线报告 THEN 阈值触发判定、分档 n 规则、cap 越界 = 0/0 输出在；WHEN 无 `--samples-confirmed` 跑 `--apply` THEN exit≠0 且零 JSON 写回；selftest 全绿。
5. **文档**：规程 BLOCKED 表 + 空白回填表在、零预填数字；草案含候选值/推导/门槛/下游清单；`check:frozen-values` 绿（§3 未动）。
6. **门禁**：typecheck / check:arch / check:es5spread / levels:check / framework:sync:check / cocos:check / 定向 vitest / `pnpm run verify`（⛔ SKIP 当 PASS）/ check:links / check:tasks 全绿。