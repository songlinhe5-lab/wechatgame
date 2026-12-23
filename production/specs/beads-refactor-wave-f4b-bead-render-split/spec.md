# Wave F4b · `view/bead-render.ts` 按类型契约、基元、填充珠与空槽切片 Spec

- **Feature**: `beads-refactor-wave-f4b-bead-render-split`
- **Task ID**: `WXG-T-1405`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零绘制几何/色值/命令流/热路径分配变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 2 · 与 `F3b`/`F4a` 并行，零白名单交集）
- **Base Commit**: `db469e3ef598792c3217a4d5504a1d512b8fc283`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §2.2 支柱 B、§5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-051`、`K-053`
- **上下文读取预算声明**：`games/beads/src/view/bead-render.ts`（1,485L / 23.3k tok）≈ **23.3k tok**（远低于 60k）。

## 1. Why

`view/bead-render.ts`（1,485L / 23,315 tok，`check:split-candidates` ×15 次改动）是全仓珠体/格面渲染基石，同时包含大段类型定义、运行时句柄注册、基元/包络、`drawFilledBead` 与 `drawEmptySocket`。本单将其拆为薄宿主 + 4 个正交子模块（含零运行时纯 `types.ts`），使宿主降破 320L 退出 `check:split-candidates`，且守住零改测试与封箱零漂移。

## 2. What Changes

- `games/beads/src/view/bead-render.ts`: 宿主持有模块级单态 `runtimeState`（`_bakeRuntime` / `_baking` / `_tintRuntime` / `tintBlitOpts`）、`set/get` / `createWhitelistBeadTintRuntime` / `createDefaultBakeRuntime`，经模块级预分配 `runtimeCtx` 槽（零每格分配）透传至各子片，并显式转发全部 24 项既有导出及既有 re-export（L97/L108）；瘦身至 **≤ 320L / ≤ 4,800 tok**（退出 `check:split-candidates`）。
- 新增 4 个正交子模块（各 ≤ 380L 且 ≤ 5,800 tok）：
  - `games/beads/src/view/bead-render/types.ts`
  - `games/beads/src/view/bead-render/primitives.ts`
  - `games/beads/src/view/bead-render/filled-bead.ts`
  - `games/beads/src/view/bead-render/empty-socket.ts`

## 3. 接口、数据与守卫契约

### 3.1 4 个正交子模块分工（严格满足 `R-7`、`R-1` 与去 barrel 纪律）

| 子模块 | 上限（行 / tok） | 迁出内容 |
|---|---|---|
| `bead-render/types.ts` | ≤ 280L / ≤ 5,000 tok | 纯类型契约（零运行时代码）：`BeadBakeRuntime`、`BeadTintRuntime`、`FilledBeadOptions`、`FillPopEnvelope`、`TargetTileOptions`、`EmptySocketTintOptions`、`BeadRenderRuntimeCtx` |
| `bead-render/primitives.ts` | ≤ 340L / ≤ 5,000 tok | `fillPopEnvelope`、`drawTargetTileImpl`、`drawDebugCellOutline`/`dashedRect`/`dashEdge`、`drawLiftBeadShadow`、`drawLockedBead`、`SELECTED_SHADOW_ALPHA`、`drawStateRing` |
| `bead-render/filled-bead.ts` | ≤ 340L / ≤ 5,800 tok | `drawLiveHole`、`drawFilledBeadImpl` 及模块级复用槽 `styleInput` / `polyWorld` / `lerpMix` / `focusDimFx`（严守零每帧分配） |
| `bead-render/empty-socket.ts` | ≤ 320L / ≤ 5,200 tok | `drawSocketTintBaseImpl`、`socketTintArmActiveImpl`、`drawGhostSymbol`、`drawEmptySocketImpl`、`neutralEndpoints`（`drawTargetTile` 经 `runtimeCtx` 注入，零同级 runtime 互引） |

### 3.2 硬约束
- **导出 100% 向后兼容**：保留 `bead-render.ts` 全部 24 项既有导出及 L97/L108 既有 re-export，公共签名零改动。
- **零同级 runtime 互引 & 零 barrel**：4 个子片之间**仅允许 `import type` 自 `./types.js`**，严禁任何 runtime 同级互引、**严禁反引 `../bead-render.js`**；所有新增文件直连 `../../config/tuning/<subfile>.js`，**严禁**导入 `../../config/tuning.js` barrel。
- **热路径零分配 & 封箱零漂移**：`tintBlitOpts` / `styleInput` / `polyWorld` / `runtimeCtx` 模块级复用语义不变；`ui-golden` 15/15 与 `bead-style-seal` 12/12 逐字节零漂移；严守 L1（禁手造或暂存 `.meta`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/bead-render/types.ts`
- `games/beads/src/view/bead-render/primitives.ts`
- `games/beads/src/view/bead-render/filled-bead.ts`
- `games/beads/src/view/bead-render/empty-socket.ts`

### 允许修改
- `games/beads/src/view/bead-render.ts`
- `production/specs/beads-refactor-wave-f4b-bead-render-split/tasks.md`
- `production/specs/beads-refactor-wave-f4b-bead-render-split/checklist.md`

### 明确禁止触碰
- ⛔ **所有 `games/beads/tests/**`（零改测试）**
- ⛔ 其他 `games/beads/src/**`、`packages/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1，禁止手造或暂存工作树既有 `.meta`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合，执行端留空 `checklist §5`）

## 5. Out of Scope（明确不做）

- ❌ 不改任何珠体/空槽几何、色板端点、tint/bake 开关逻辑或封箱夹具
- ❌ 不修改 `view/bead-styles/**` 或任何调用方 import 路径

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试 + 封箱/金样零漂移）
- **WHEN** 运行 `pnpm run check:arch` 与定向 8 套件（`bead-render`、`bead-render-baked`、`bead-tint-arm`、`bead-style-seal`、`bead-style-ledger`、`fill-pop`、`ghost-symbol`、`ui-golden`）
- **THEN** `bead-render.ts` ≤ 320L / ≤ 4,800 tok，4 子片均 ≤ 380L / ≤ 5,800 tok 且零 barrel/零同级 runtime 互引/零反引宿主；8 套件全绿，`ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移。

### Scenario: 全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `bead-render.ts` 不再出现在 `check:split-candidates` 列表中。
