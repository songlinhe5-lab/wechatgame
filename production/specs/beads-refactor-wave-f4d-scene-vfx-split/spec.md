# Wave F4d · `view/scene-vfx.ts` 按四类表现包络切片 Spec

- **Feature**: `beads-refactor-wave-f4d-scene-vfx-split`
- **Task ID**: `WXG-T-1407`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零包络数值/曲线/输出槽语义变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 3 · 与 `F4c`/`F5a`/`F5b` 并行，零白名单交集）
- **Base Commit**: `5ab6a85f9d0159aa00b7610db8bb155e575c2fcf`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：`games/beads/src/view/scene-vfx.ts`（1,102L / 12,568 tok）≈ **12.6k tok**（远低于 60k）。

## 1. Why

`view/scene-vfx.ts`（1,102L / 12,568 tok，`check:split-candidates` 热点）是 **54 项**纯无状态表现包络函数/输出槽/常量的聚合（解环波、烫豆终章、触底冲击、道具、飞钟、托盘、告急钟）。全仓零源码读取型静态测试指向它。本单拆为显式 re-export 薄门面 + 4 个零同级互引纯子片，宿主退出 `check:split-candidates`。规划原写宿主 `≤480L`；本单按纯门面收到 **≤140L**。

## 2. What Changes

- `games/beads/src/view/scene-vfx.ts`：改为**纯显式 re-export 门面**（`export { … } from './scene-vfx/<x>.js'` + `export type { … }`），54 项既有导出名、签名、值 100% 不变，调用方 import 路径零改动；**≤ 140L / ≤ 2,000 tok**。
- 新增 4 个纯函数子片于 `games/beads/src/view/scene-vfx/`（各 ≤ 380L 且 ≤ 4,500 tok）。

## 3. 接口、数据与守卫契约

### 3.1 子片分工（按符号归属，原行号仅供定位）

| 子片 | 上限 | 迁出内容 |
|---|---|---|
| `scene-vfx/board-and-wave.ts` | ≤ 330L / ≤ 4,000 tok | 原 L116–335：解环器/成组落座/抬升/扫光/波纹/`colorWavePulse` 全部包络与输出槽 |
| `scene-vfx/finale-and-confetti.ts` | ≤ 360L / ≤ 4,000 tok | 原 L336–583：`IronFinaleState`、`ironFinaleEnvelope`、`ironCellFuseProgress`、`deniedPressScale`、`confetti*` |
| `scene-vfx/impact-and-powerups.ts` | ≤ 360L / ≤ 4,000 tok | 原 L584–847：`ImpactSquashState`/`ImpactRingState`/`impactSquashEnvelope`/`impactRingEnvelope`/`batchPulseScale`/`neighborRippleScale`/`flightArcScale`/`IronPowerupEnvelope`/`ironPowerupEnvelopeInto`/`sieveRattleOffsetX`/`sieveHopLiftPx`/`brushStreamlinePointInto` |
| `scene-vfx/ui-motion-and-hints.ts` | ≤ 360L / ≤ 4,000 tok | 自 `TIME_FLY_ARC_OFFSET`（原 L848）起至文末：`TimeFlyPoint`/`timeFlyPointInto`/`timerBounceScale`/`rollDisplayInt`/`curtain*`/`deselectDropLiftRatio`/`trayExpand*`/`SandwichRingWidths`/`sandwichRingWidths`/`LOCATE_PULSE_MIN_*`/`locatePulseScreenRadius`/`UrgentClockState`/`urgentClockEnvelope` |

> ⚠️ 切缝：`TIME_FLY_ARC_OFFSET`（L848）与 `timeFlyPointInto`（L860）必须同落 `ui-motion-and-hints.ts`；各符号的前置 JSDoc 随符号搬迁。签发时实测导出 **54** 项（旧草稿写 55，以本数为准，`K-051`）。

### 3.2 共享小工具处理（零同级互引）
- 实测跨段真实依赖**仅** 5 个私有工具：`easeInOut`/`easeIn`/`easeOut`（原 L91–108）、`clamp01`（L349）、`clamp`（L992）。`easeInOutSine`（L354）仅终章段使用，随 `finale-and-confetti.ts`。按 F4b 判例，在**实际使用的子片内各留逐字同构私有副本**（每份 ≤ 6L，文件头注明「同构副本，改动须同步」），⛔ 不新建共享 runtime 模块、⛔ 子片间 runtime 互引。
- 其余跨段命中若仅为注释引用，无需处理。

### 3.3 硬约束
- **导出 100% 向后兼容**：54 项导出（值 + 类型）全部经门面转出，零改名、零新增运行时导出；门面零逻辑。
- **切片隔离与去 barrel**：4 子片零同级 runtime 互引、严禁反引 `../scene-vfx.js`；原 L14–74 自 `../config/tuning.js` 的 barrel 导入，按符号改为直连 `../../config/tuning/<subfile>.js`（**严禁**任何新文件导入 `config/tuning.js`）；`resolveBeadMaterialImpact` 直连对应 config 子件。
- **热路径零分配**：模块级输出槽随其唯一写函数落同一子片，单实例语义不变。
- 零裸 hex、L3、L4；L1 禁手造或暂存 `.meta`。
- **存量/环境红只报不修**（`K-243`）；抽取前 `git fetch` 对远端（`K-183`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/scene-vfx/board-and-wave.ts`
- `games/beads/src/view/scene-vfx/finale-and-confetti.ts`
- `games/beads/src/view/scene-vfx/impact-and-powerups.ts`
- `games/beads/src/view/scene-vfx/ui-motion-and-hints.ts`
- 上述 4 件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（⛔ 不含 `.meta`）

### 允许修改
- `games/beads/src/view/scene-vfx.ts`（及其 Cocos 镜像 `.ts`）
- `production/specs/beads-refactor-wave-f4d-scene-vfx-split/tasks.md`
- `production/specs/beads-refactor-wave-f4d-scene-vfx-split/checklist.md`

### 明确禁止触碰
- ⛔ 所有 `games/beads/tests/**`（零改测试）
- ⛔ 任何 `scene-vfx` 调用方（`view/**`、`game/**`）的 import 路径；`packages/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审端闭合）

## 5. Out of Scope

- ❌ 不改任何包络数值、时长、曲线或 reduce-motion 分支
- ❌ 不把调用方改为直连子片（门面保持唯一入口）
- ❌ 不扩编 `BEADS_SLICE_DIRS`（交 Batch 4 `F6`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试）
- **WHEN** 运行 `pnpm run check:arch` 与定向 10 套件（`scene-vfx`、`confetti`、`iron-finale`、`impact-and-flight-feel`、`denied-press`、`group-land-fx`、`solver-vfx`、`flight-fx`、`phase2-transition-polish-and-perf`、`ui-golden`）
- **THEN** 门面 ≤ 140L / ≤ 2,000 tok，4 子片均 ≤ §3.1 上限且零 barrel / 零同级 runtime 互引；10 套件全绿，`ui-golden` 15/15 零漂移。

### Scenario: 边界 / 切缝与导出计数
- **WHEN** 对照改前导出清单逐项核门面
- **THEN** 54 项导出零缺漏；`TIME_FLY_ARC_OFFSET` 与 `timeFlyPointInto` 同在 `ui-motion-and-hints.ts`；调用方仍只 import `view/scene-vfx.js`。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**，且 `scene-vfx.ts` 不再出现在 `check:split-candidates` 列表；白名单外红项只报不修。
