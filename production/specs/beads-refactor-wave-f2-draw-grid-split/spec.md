# Wave F2 · `view/play-page/draw-grid.ts` 按绘制层正交切片 Spec

- **Feature**: `beads-refactor-wave-f2-draw-grid-split`
- **Task ID**: `WXG-T-1401`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（结构搬迁，渲染命令序/像素/金样逐字节等价）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 1 · 与 `F0`/`F3a` 并行，零白名单交集）
- **修订版本**：**v1.1（2026-12-23 响应 Trae `d8e65b37d` 缺口回报改单：原 4 子片 → 6 正交子片，在 `L911` 与 `L1255` 自然边界双点切分，彻底消除 `cell-filled` 超 `7,500 tok` 与 `overlays` 贴线风险）**
- **Base Commit**: `1e0cdf6794a639616604bd87be2bdcdb3b927cc8`（改单锚：`d8e65b37d`）
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §2.2 支柱 B、§5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-051`、`K-053`
- **上下文读取预算声明**：`games/beads/src/view/play-page/draw-grid.ts`（1,535L / 25.6k tok，可按底/空锁/填充计算/填充绘制/叠层分段读）+ `games/beads/tests/ux03-render-baseline.test.ts`（L537–569 ≈ 0.8k tok）≈ **26.4k tok**（远低于 60k）。

## 1. Why

`view/play-page/draw-grid.ts`（1,535L / 25,624 tok）内含全仓最长单函数 `drawGrid`（1,120L），导致改动任一局部绘制都必须整读千行。执行端 `d8e65b37d` 实测确认：中文注释密度高（~21 tok/行），若按 4 子片硬搬，`cell-filled` 必超 `7,500 tok` 硬顶，`overlays` 亦贴线风险高。本 v1.1 改单将其拆为 Thin Orchestrator + **6 个低风险正交子片**（全片预留 ≥1,100–3,700 tok 安全余量），零行为/像素变更。

## 2. What Changes

- `games/beads/src/view/play-page/draw-grid.ts`: 保留唯一公开导出 `export function drawGrid(...)`，瘦身至 **≤ 320L / ≤ 5,500 tok**（退出 `check:split-candidates`）。
- 新增 6 个正交子模块（每个均 **≤ 500L 且 ≤ 7,500 tok**）：
  - `games/beads/src/view/play-page/draw-grid/base-helpers.ts`
  - `games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`
  - `games/beads/src/view/play-page/draw-grid/cell-filled-draft.ts`
  - `games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`
  - `games/beads/src/view/play-page/draw-grid/overlays-locate.ts`
  - `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`
- `games/beads/tests/ux03-render-baseline.test.ts`: 仅随迁 L540–556 静态热路径守卫的 `gridSrc` 读取路径至 `cell-filled-draft.ts`（断言强度不削弱，沿用 Wave C1 `WXG-T-1380` 先例）。

## 3. 接口、数据与守卫契约

### 3.1 6 个正交子模块分工（严格满足 `R-7`、`R-1` 与去 barrel 纪律）

| 子模块 | 对应原段 | 上限（行 / tok） | 职责边界 |
|---|---|---|---|
| `draw-grid/base-helpers.ts` | 帧级共享 + L454–526 | ≤ 260L / ≤ 4,500 tok | 纯类型 `GridFrameCtx` / `FilledCellEval`、`drawGridPreBase`（告急宽光晕/剪影描边/残局多点暖纸亮晕）、`idleRingForBoard`、`focusBlockRingAlpha`、`drawApprenticeEndgameCornerMarks` |
| `draw-grid/cell-empty-locked.ts` | L527–670 | ≤ 300L / ≤ 5,500 tok | `locked` 与 `empty` 格分支绘制、`wrongFlashAlpha`、`drawFocusTargetRing`（热路径零分配，复用循环外/模块级 scratch） |
| `draw-grid/cell-filled-draft.ts` | L671–910 | ≤ 400L / ≤ 6,800 tok | `filled` 格属性计算与 `beadDraft` 填充（**保留模块级 `beadDraft` 与 `const draft = beadDraft;` 零分配草稿写法**，产出写入模块级预分配 `FilledCellEval` 槽）+ 单一消费者工具 `flightIndexForBoard` / `groupLandStep` / `solverIsNamed` / `solverNamedIndex` / `deniedProgressAt` |
| `draw-grid/cell-filled-render.ts` | L911–1078 | ≤ 280L / ≤ 5,800 tok | `filled` 格绘制与尾态环组（底图 tile、坑底、抬起影、`drawFilledBead`、M1 落座微光、J1 暖白高光、M4 融釉罩、挡路豆折角、`cwFlash`、`lock`、相 A `named`、G7 `denied`、引导蓝环、闲置提示环；学徒 1 阶角标由 `draw-grid.ts` 统一按 `idleBoard && snap.apprenticeRank === 1` 调 `base-helpers` 或通过回调传入） |
| `draw-grid/overlays-locate.ts` | L1080–1254 | ≤ 300L / ≤ 4,800 tok | 格循环后寻珠暗罩、E1–E3 脉冲/驻留/双编码、`drawDashedLine`、寻珠飞萤、E5 单色齐备末珠柔光扩环 |
| `draw-grid/overlays-finale.ts` | L1255–1490 | ≤ 340L / ≤ 5,500 tok | M4 四拍手作烫熨、DEBUG 轮廓、`drawImpactEffects`、`gold-stardust` 星芒 |

### 3.2 硬约束
- **公开导出与命令流零变化**：`draw-grid.ts` 的 `export function drawGrid(...)` 签名与渲染命令发射顺序 100% 不变（`ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移）。
- **零同级 runtime 互引 & 零 barrel**：6 个子片之间**严禁任何 runtime 同级互引**（仅允许 `import type { GridFrameCtx, FilledCellEval } from './base-helpers.js'`），**严禁反引 `../draw-grid.js`**；所有新增文件一律直连 `../../../config/tuning/<subfile>.js`，**严禁**导入 `../../../config/tuning.js` barrel！
- **热路径零分配**：循环外 `beadDraft` / `FilledCellEval` / scratch 复用语义完全保留，禁止在格循环内新增对象/数组字面量或 `.map/.filter/.slice`。
- **静态测试随迁（唯一授权改动）**：`ux03-render-baseline.test.ts` L542 路径改为 `src/view/play-page/draw-grid/cell-filled-draft.ts`，并相应更新 L553 的函数体定位锚，保持 `not.toMatch(/const\s+draft\s*[:=][^=]*\{/)` 与 `toContain('const draft = beadDraft;')` 断言强度不变。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/play-page/draw-grid/base-helpers.ts`
- `games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`
- `games/beads/src/view/play-page/draw-grid/cell-filled-draft.ts`
- `games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`
- `games/beads/src/view/play-page/draw-grid/overlays-locate.ts`
- `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`

### 允许修改
- `games/beads/src/view/play-page/draw-grid.ts`
- `games/beads/tests/ux03-render-baseline.test.ts`（**仅 L540–556 路径与定位锚随迁**）
- `production/specs/beads-refactor-wave-f2-draw-grid-split/tasks.md`
- `production/specs/beads-refactor-wave-f2-draw-grid-split/checklist.md`

### 明确禁止触碰
- ⛔ 其他 `games/beads/src/view/play-page/*.ts`、`games/beads/src/game/**`、其他任何测试
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1，禁止手造 `.meta`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合，执行端留空 `checklist §5`）

## 5. Out of Scope（明确不做）

- ❌ 不改任何渲染几何、配色、动效曲线或热路径算法逻辑
- ❌ 不修改 `draw-tray.ts`、`draw-hud.ts`、`draw-combo-vfx.ts`
- ❌ 不重录或手改 `ui-golden` / `bead-style-seal` 夹具

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（体量达标 + 零漂移）
- **WHEN** 运行 `pnpm run check:arch` 与 `ux03-render-baseline`、`play-page`、`ui-golden`、`bead-style-seal`、`iron-finale`、`v4-urgent-hint-vfx-ui` 测试
- **THEN** `draw-grid.ts` ≤ 320L / ≤ 5,500 tok，6 子片均 ≤ 500L / ≤ 7,500 tok（且留 ≥1,100 tok 安全余量）且零 barrel/零同级 runtime 互引/零反引宿主；上述测试全绿，`ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移。

### Scenario: 热路径静态守卫与边界
- **WHEN** 运行 `ux03-render-baseline.test.ts` 中的 `UX03-S6`
- **THEN** 仍能精确定位 `cell-filled-draft.ts` 填充格草稿计算体，证实无 `const draft = {` 回流且必含 `const draft = beadDraft;`。

### Scenario: 全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run verify`
- **THEN** `verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `draw-grid.ts` 不再出现在 `check:split-candidates` 列表中。
