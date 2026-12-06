# Spec: 封箱复取器与判据夹具同源根治（frame78 1838 ≠ 1836）

- **Feature**: `beads-seal-recapture-drain`
- **Task ID**: `WXG-T-1181`
- **Target**: `beads`（仅 `games/beads/tests/**`，⛔ 不进 `src/`）
- **Orchestration Mode**: 轻量单域（测试工装同源重构 + 既有缺陷收口）
- **Base Commit**: 规划时 `d8baf462` · 施工时 `c600bf8c`（= origin/develop `f1f5888c` 之下一提交）
- **领号撞号披露（K-137 只披露不代填）**：规划阶段读台账时头注为「已分配至 1179 / 下一可用 1180」，
  施工期间并发会话（LV-04 校准开闸批）已占 **WXG-T-1180**（`c600bf8c`）⇒ 本单改领 **WXG-T-1181**，
  代码注释 / 交接件 / 台账已全量改号（无残留 1180 引用）。
- **Authoritative Sources**:
  - `production/specs/beads-lv03-tier-badge-calm-timer/checklist.md` §P2-3（缺陷登记正本）
  - `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json` → `s3.frame78` / `provenance.s3_frame_recheck_t1179`
  - `production/qa/beads/test-cases-k-ledger-2.md` §K.5.1（封箱基准判据台账）
  - `docs/architecture/adr/0033-*`（容器体系）· `knowledge/lessons/**`：K-042 真源单一、K-051 禁纸面值、K-060 反证腿、K-243 存量缺陷只报不修

## 1. Why

WXG-T-1179 盲审登记 P2-3：官方复取器 `bead-style-seal-recapture.ts` 跑出的 frame78 读数
**1838（container 2/2）** ≠ 判据基准 **1836（container 1/1）**，即「基准不可再生」。
运行时取证（规划期 `/tmp/probe-seal.mjs`）钉死根因：

| 腿 | 事实 |
|---|---|
| 直接因 | 复取器的 `halfBoardHarness()` 缺 `harness.advance(0.3)`（WXG-T-1149 `66b0a714` 只加进测试侧）⇒ 飞行池未回收（`flightCount = 32`） |
| 放大因 | `play-page.ts:764 if (toTray) builder.beginContainer('flightsTray')` 在 `flightCount > 0` 时**无条件成对开容器**（T-1154 / T-1169），本路零珠 ⇒ 白 +2 条命令 |
| 结构因 | 同一封箱夹具在 `bead-style-seal.test.ts` / `bead-style-seal-recapture.ts` / `bead-style-framediff.ts` **各写一遍** ⇒ 一次排空策略变更必然漏改；且出帧入口分裂（测试 `buildBeadsFrame` vs 工具 `buildBeadsView`） |

本次交付 = **同源根治 + 静态门**：夹具只留一份，丢排空当场抛错，读数漂移在结构上不可能再现。

## 2. What Changes

- `games/beads/tests/seal-fixture.ts`（**新增**，唯一真源）：`sealLevel` / `sealHalfBoardHarness`（78 填 + `advance(0.3)` + 空池静态门）/ `sealEmptyHarness` / `serializeFlow` / `renderSealFlow`（统一 `buildBeadsFrame`）。
- `games/beads/tests/bead-style-seal.test.ts`：删私有 `halfBoardHarness` / `renderModel` / `serialize`，改 import 共享件；判据与期望值一字未改。
- `games/beads/tests/bead-style-seal-recapture.ts`：删同名私有夹具，改 import；出帧入口 `buildBeadsView` → `buildBeadsFrame`；96/45 参数矩阵保持本文件私有（K-051）。
- `games/beads/tests/bead-style-framediff.ts`：删同名私有夹具与 `serialize`，改 import；登记 `ARMS` 存量失效（只报不修，见 §5）。
- 台账与 QA 正本：`production/TASKS.md` / `TASKS-DETAIL.md` 领号回填，`test-cases-k-ledger-2.md` 追加同源口径行，T-1179 checklist P2-3 交叉引用。

⛔ **夹具 JSON 零改动**（`wxg-t-211-s3-seal.json` 及其 `provenance` / `recheckLedger` 均未动）——
基准 1836 本就正确，本次只让工具追上它。

## 3. 接口、数据与数值契约

- **导出符号与签名**（`games/beads/tests/seal-fixture.ts`）：
  - `export function sealHalfBoardHarness(saveKey: string): { harness: Harness; filled: number }`
  - `export function sealEmptyHarness(saveKey: string): Harness`
  - `export function serializeFlow(model: RenderModel): string[]`
  - `export function renderSealFlow(harness: Harness): string[]`
- **夹具参数（冻结，与 §11.2 / 夹具登记一致）**：`cols: 13`、`rows: 12`、`pattern: '1231231231231' × 12`、`noAssemble: true`、前 6 行按 `grid.requiredColor` 填满 ⇒ `filled = 78` / `fillableTotal = 156`。
- **排空时长**：`harness.advance(0.3)`（来源：`FLIGHT_DURATION_MS = 155` + `fillPop 120`，WXG-T-1149 判例；⛔ 不在本件另调数值）。
- **静态门**：排空后 `if (harness.game.snapshot.flightCount !== 0) throw` ⇒ 任何调用方丢排空当场红。
- **出帧入口**：`buildBeadsFrame(builder, snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS)`（测试/harness 口径正本）。⛔ 生产绘制腿仍走 `buildBeadsView`，本件不得反向改 `src/`。
- **polygon 序列化**：经 `polygonVertices(model, c)` 解引用为值语义（ADR-0024 / T-1179 R-2），⛔ 不存引用。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/seal-fixture.ts`
- `production/specs/beads-seal-recapture-drain/{spec,tasks,checklist}.md`

### 允许修改
- `games/beads/tests/bead-style-seal.test.ts`
- `games/beads/tests/bead-style-seal-recapture.ts`
- `games/beads/tests/bead-style-framediff.ts`
- `production/TASKS.md`（头注号段 + 主表一行）· `production/TASKS-DETAIL.md`（新增 `## WXG-T-1181`）
- `production/qa/beads/test-cases-k-ledger-2.md`（只追加口径行）
- `production/specs/beads-lv03-tier-badge-calm-timer/checklist.md`（仅 P2-3 行加交叉引用，⛔ 不改判词）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`（含 `provenance` / `recheckLedger`）
- ⛔ `games/beads/src/**`（含 `play-page.ts:764` 空容器浪费 = C 口径，另单处置）、`packages/framework/**`、Cocos 镜像
- ⛔ `src/config/tuning.ts`、`design/gdd/systems-index.md §3` 冻结常量
- ⛔ `tests/ui-golden*`（另一套夹具体系，用途不同）· `tests/ui-warm-paper-tokens.test.ts::sealStyleHarness`

## 5. Out of Scope（明确不做）

- ❌ **生产运行期空容器对**：`flightCount > 0` 但本路零珠时 `drawFlights` 仍发 `flightsTray` 空对（浪费、非正确性缺陷）——需 `src/` 改动 + 第二十九次封箱复评，另单。
- ❌ **`bead-style-framediff.ts` 的 ARMS 失效**：2026-11-29 风格池收敛后 `lineart-18` / `dual-tone-13` 已退出 `registeredStyleIds()`（仍有绘制器），且现池 matte/jelly/pearl 与 facet-4 同构 ⇒ 「臂间 total 必互异」护栏必红。本单只把夹具改成同源，**差分对象重定** 属规划端决策（已在 §5 与本文件头注登记，K-243 只报不修）。
- ❌ **夹具 `s3.frame78.flow` 字段的自不一致**：实测 `sha256(flow.join('\n')) !== s3.frame78.sha`，差异仅 1 行（`1822` 计时器文本 `fill` 为旧值 `#2A2E43`，现码 `#6E7288`）⇒ 该字段是历史取证副本，无任何判据引用（只被 `WXG211_DUMP_FLOW` 通道对照用）。⛔ 本单不改夹具 JSON；如需刷新须走「重抓 + 登记」流程。
- ❌ 把 96/45 参数矩阵搬进共享件（K-051：参数只能来自登记，不外溢）。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径 —— 复取器追上判据
- **WHEN** 干净工作树跑 `WXG211_CAPTURE=s3 … node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/bead-style-seal-recapture.ts`
- **THEN** 控制台 `frame78 total=1836 kinds={"polygon":376,"rect":936,"line":353,"circle":159,"container":1,"containerEnd":1,"text":10} frame0=1290`；产出与 `__fixtures__` 的 `s3` 节点**逐字段规范化（键序无关）全等**：`frame78{total,kinds,sha,filled,fillableTotal}` / `frame0` / `legacyFlow` 96 值 / `facetNonHoleLayers` 45 值 / `facetHoleLayer` 45 值 / `fixture` 五节，且 `sha256(flow.join('\n')) === s3.frame78.sha`。

### Scenario: 边界 / 空状态
- **WHEN** `sealEmptyHarness` 出 frame0
- **THEN** `total = 1290`、`sha = e05c8342…b676`（与夹具一致）⇒ 非珠体族零变更自证成立；`sealHalfBoardHarness` 返回 `filled = 78` 且 `flightCount = 0`（门未误报）。

### Scenario: 异常 / 丢排空（静态门）
- **WHEN** 删去夹具内 `harness.advance(0.3)`（变异 M1）
- **THEN** `sealHalfBoardHarness` 当场抛 `封箱夹具未回收飞行池（flightCount=32）…`，`bead-style-seal` **2 例红**（不是静默少 2 条命令）；恢复即 12/12 绿。

### Scenario: 异常 / 夹具参数漂移
- **WHEN** `rows: 12` 改 `11`（M2）⇒ **3 例红**；`polygonVertices` 解引用摘掉（M3）⇒ **2 例红**。
- **AND** 把出帧入口退回 `buildBeadsView`（M4）⇒ 仍 12/12 绿（两入口在无面板 playing 帧逐字节等价）⇒ 如实记录：入口分裂本身不被判据守，靠「同源单入口」消除，⛔ 不得据此声称判据覆盖了入口选择。
