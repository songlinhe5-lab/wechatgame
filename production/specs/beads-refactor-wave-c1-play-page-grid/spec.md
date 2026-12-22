# 交接规格：Wave C1 · `play-page.ts` 剥离棋盘绘制 `draw-grid.ts`

- **关联任务单**：`WXG-T-1380`
- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`（`develop` == `origin/develop`，Wave B 全 8/8 包已闭环）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `C2`（`WXG-T-1381`）及 `C3`（`WXG-T-1382`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/view/play-page.ts`（现 4,588L / ~105k tok）中最大的单域为 `#region grid 棋盘网格绘制`（L1586–2797，1,212 行）。本包将其及其独占辅助函数/scratch 抽出至 `games/beads/src/view/play-page/draw-grid.ts`，并将跨 `drawGrid` 与 `play-page.ts` 共用的 11 个轻量纯工具沉淀至 `games/beads/src/view/play-page/shared.ts`。

**一单仅剥 `drawGrid` 一域**（不顺手拆 `drawHud` / `drawTray` / `drawPowerupBand`），将修改棋盘绘制的上下文工作集从 ~105k tok 降至 ~29k tok（-72%），渲染命令流逐字节等价。

## 2. 关键架构防坑（必读）

1. **严守 `R-1-child-to-host` 零反引与零环**：
   - `play-page/draw-grid.ts` 与 `play-page/shared.ts` **均严禁 `import` `../play-page.js`**；
   - `play-page/shared.ts` 不得 `import` `draw-grid.ts`；
   - 依赖严格单向：`play-page.ts` → `draw-grid.ts` → `shared.ts`、`play-page.ts` → `shared.ts`。
2. **保留 `play-page.ts::drawPlayPage` 绘制调用序**：保留 `drawGrid(builder, snap, palette, inks);` 紧接 `drawZoomControls` / `drawTray` / `drawExpandButton` / `drawPowerupBand` / `drawHud`，确保 `tests/play-page.test.ts:98-115` 静态门 100% 零改动通过。
3. **跨测试随迁（`K-183`）**：`games/beads/tests/ux03-render-baseline.test.ts:539-553` 对 `drawGrid` 循环内 `const draft = beadDraft;` 做源码正则守卫（锚点 `function drawGrid(` 至 `function solverIsNamed(`）。本包白名单允许将 `drawGrid` 读取目标切换为 `src/view/play-page/draw-grid.ts`（`drawTray` 守卫继续读 `src/view/play-page.ts`，**严禁**削弱任何断言）。
4. **热路径零分配 & 零裸 hex & L3/L4**：全部模块级 scratch 随迁至 `draw-grid.ts`（若 `clipXmY` 与 `drawSweep` 共用则进 `shared.ts`），不得退化为逐帧分配；零新增裸 hex（遵守 `tests/vfx-theme-and-tray-skins.test.ts` 静态门）。

## 3. 精确拆分清单

### 3.1 新增 `games/beads/src/view/play-page/shared.ts`（目标 `<= 250` 行）

沉淀跨 `drawGrid` 与 `play-page.ts` 共用的轻量纯工具：
- `PLAN_D_URGENT_GLOW`
- `breathe`、`hintAlpha`、`drawIdleHintRing`
- `solverLandStep`、`selectLiftScale`、`drawLiftShadowOn`
- `celadonRimAlpha`、`urgentRimAlpha`
- `comboBoardRect`、`comboBoardRectInto`
- （若 `drawSweep` 共用）`clipXmY`

### 3.2 新增 `games/beads/src/view/play-page/draw-grid.ts`

- `export function drawGrid(...)`（签名与原实现逐字一致）
- 内含 `drawDashedLine`、`drawImpactEffects` 与原 `play-page.ts` 内 `drawGrid` 独占辅助与 scratch：
  - `ironStarPts`、`goldStardustStarPts`、`GOLD_STARDUST_SPARK_COUNT`
  - `ironBandRect`、`ironBandMid`、`ironBandOut`、`ironBandQuad`
  - `ironStateScratch`、`impactScratch`、`impactRingScratch`、`glintSheenPts`
  - `drawApprenticeEndgameCornerMarks`、`drawFocusTargetRing`、`idleRingForBoard`
  - `focusBlockRingAlpha`、`wrongFlashAlpha`、`LOCATE_SMART_RING_MS`
  - `flightIndexForBoard`、`solverIsNamed`、`solverNamedIndex`、`deniedProgressAt`、`groupLandStep`
  - （注：若施工时发现 `ironBandOut` 等仍有 `drawGrid` 外调用点，按 `shared.ts` 单向沉淀，严禁反向引用 `play-page.ts`。）

### 3.3 修改 `games/beads/src/view/play-page.ts`

- 从 `./play-page/draw-grid.js` 导入 `drawGrid`；从 `./play-page/shared.js` 导入共享工具。
- 清理已迁出的定义与未用 import，保持 `drawPlayPage` 与 `drawGear` 公开签名、注释与调用序不变。

### 3.4 修改 `games/beads/tests/ux03-render-baseline.test.ts`（仅限 L538–555）

- 将 `UX03-S6` 的 `drawGrid` 源码守卫读取路径切至 `src/view/play-page/draw-grid.ts`；`drawTray` 保持 `src/view/play-page.ts`；断言强度不变。

## 4. 文件白名单

### 允许新增
- `games/beads/src/view/play-page/shared.ts`
- `games/beads/src/view/play-page/draw-grid.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/shared.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-grid.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/view/play-page.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`（`pnpm run framework:sync` 自动同步）
- `games/beads/tests/ux03-render-baseline.test.ts`（**仅限 L538–555**）
- `production/specs/beads-refactor-wave-c1-play-page-grid/tasks.md`
- `production/specs/beads-refactor-wave-c1-play-page-grid/checklist.md`

### 明确禁止修改
- `games/beads/package.json` 及工作区既有未跟踪 `.meta` 文件（`K-045` / `K-224`）
- `games/beads/src/game/meta-state.ts`（归 `C2`）、`games/beads/src/view/view-model.ts`（归 `C3`）
- `games/beads/src/view/play-page.ts` 的 `drawHud` / `drawTray` / `drawPowerupBand` 逻辑（一单仅剥 1 域）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）

## 5. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/view/play-page.meta`、`play-page/draw-grid.ts.meta`、`play-page/shared.ts.meta` 须待 Cocos Creator 3.8.8 GUI 打开项目自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 6. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/vfx-theme-and-tray-skins.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host` 违例、`ui-golden` 15/15 与 `bead-style-seal` 12/12 逐字节零漂移、`pnpm run verify` 27/27 PASS。
