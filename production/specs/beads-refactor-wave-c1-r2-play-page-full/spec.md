# 交接规格：Wave C1-R2 · `play-page.ts` 全量深拆四渲染域

- **Feature**：`beads-refactor-wave-c1-r2-play-page-full`
- **Task ID**：`WXG-T-1388`
- **Target**：`games/beads`（`view/play-page.ts` 一次性彻底收口为轻量入口壳）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 1 / 方案 C 全量拆透）
- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`（并发脏文件隔离）、`K-183`（静态守卫随迁口径）、`K-255`（禁手工伪造 `.meta`）
  - 同域先例：`WXG-T-1380`（Wave C1 `draw-grid.ts` + `shared.ts`）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C5-R2a`（`WXG-T-1386`）及 `C4-R2a`（`WXG-T-1387`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C1 剥离 `draw-grid.ts` 后，`games/beads/src/view/play-page.ts` 现 `2,946L / 42.0k tok`。本包一次性剥离剩余 4 个渲染域至 `games/beads/src/view/play-page/`，将宿主瘦身至 **`<= 480L / <= 8k tok`**，彻底收口对局渲染入口：

1. `draw-hud.ts`（目标 `<= 650` 行）：`#region nav-zoom-controls` + `#region hud`。
2. `draw-tray.ts`（目标 `<= 700` 行）：`#region tray`（`drawTray` + `drawExpandButton`）+ `idleRingForTray` + `trayFullAlpha`。
3. `draw-combo-vfx.ts`（目标 `<= 820` 行）：`#region flying-beads` + `#region combo-vfx`。
4. `draw-powerup-band.ts`（目标 `<= 520` 行）：`#region iron-sweep-scratch` + `#region powerup-sweep-band`。

## 2. 关键静态门与架构防坑（必读）

1. **严守单向依赖与零同级互引**：
   - 5 个 `draw-*.ts`（含既有 `draw-grid.ts`）**严禁 `import '../play-page.js'`**，且**彼此之间严禁任何同级互引**；
   - 跨域共享纯函数一律下沉至 `./shared.ts`；`shared.ts` 严禁 `import '../play-page.js'` 或任何 `draw-*.ts`。
2. **保留 `play-page.ts` 静态门精确字面量**（守 `tests/play-page.test.ts:98-119` 零改动绿）：
   - `drawPlayPage` 内按序保留 exact 6 条调用：
     `drawGrid(builder, snap, palette, inks);` → `drawZoomControls(builder, snap, palette, zoomControlsVisible);` → `drawTray(builder, snap, palette, inks);` → `drawExpandButton(builder, snap, palette);` → `drawPowerupBand(builder, snap, palette);` → `drawHud(builder, snap, palette);`
   - **必须保留函数声明形式**：
     `export function drawGear(builder: RenderModelBuilder, cx: number, cy: number, palette: BeadsPalette): void { drawGearIcon(builder, cx, cy, palette); }`
     （**不得写成 `export { drawGear }`**，否则 `tests/play-page.test.ts:113` 失败）。
   - 透传 `export { hudTimerCy } from './play-page/shared.js';` 与 `export { drawHollowOutlinedText } from './play-page/draw-hud.js';`（守 `tests/v4-urgent-hint-vfx-ui.test.ts` 零改动绿）。
3. **精准跨测试随迁（`K-183`，仅限 1 文件 20 行）**：
   - `games/beads/tests/ux03-render-baseline.test.ts`（**仅限 L538–560**）：按 `WXG-T-1380` 先例，将 `drawTray` 源码守卫读取路径由 `src/view/play-page.ts` 切换至 `src/view/play-page/draw-tray.ts`（锚点 `function drawTray(` → `function drawExpandButton(` 不变，断言强度零削弱）。
4. **热路径零分配 / 零裸 hex / 零 `starsTotal` / L3–L4**：全量模块级 scratch 随迁零每帧分配；零裸 hex（`vfx-theme-and-tray-skins.test.ts`）；零 `starsTotal`（`stars-total-hud.test.ts`）。

## 3. 精确拆分清单

### 3.1 修改 `games/beads/src/view/play-page/shared.ts`（目标 `<= 330` 行）

下沉跨域共享的 3 个纯渲染/布局函数：
- `drawWoodFrame9s`（`drawTray` 与 `drawPowerupBand` 共用）
- `hudTimerCy`（`drawHud` 与 `drawTimeBonusFlies` 共用）
- `drawGear`（`drawHud` 与 `play-page.ts` 兼容包装导出共用）

### 3.2 新增 4 个渲染子模块

- `games/beads/src/view/play-page/draw-hud.ts`（`<= 650` 行）：迁入 `drawCameraNavigation`、`drawOpeningTag`、`drawZoomControls`、`dangerAlpha`、`drawHollowOutlinedText`、`drawLocateHintButton`、`drawHud`、`drawFlowComboCapsule`（从 `./shared.js` 导入 `hudTimerCy` 与 `drawGear`）。
- `games/beads/src/view/play-page/draw-tray.ts`（`<= 700` 行）：迁入 `idleRingForTray`、`trayFullAlpha`、`drawTray`、`drawExpandButton` 及对应模块级 scratch（`trayEmptySocketOpts`、`trayFilledSocketOpts`、`trayBeadDraft` 等）；从 `./shared.js` 导入 `drawWoodFrame9s` 等。
- `games/beads/src/view/play-page/draw-combo-vfx.ts`（`<= 820` 行）：迁入 `#region flying-beads`（`drawFlights` 及辅助/scratch）与 `#region combo-vfx`（`drawComboVfx`、`drawTimeBonusFlies` 及辅助/scratch）；从 `./shared.js` 导入 `hudTimerCy` 等。
- `games/beads/src/view/play-page/draw-powerup-band.ts`（`<= 520` 行）：迁入 `#region iron-sweep-scratch`（`ironFxScratch`、`brushPtScratch`、`cfxRect`、`cfxWave`、`cfxWaveClip`、`cfxStar`）与 `#region powerup-sweep-band`（`drawSweep`、`drawIronPowerupFx`、`drawSievePowerupFx`、`drawBrushPowerupFx`、`drawPowerupBand`、`drawPowerupGlyph`）；从 `./shared.js` 导入 `drawWoodFrame9s` 与 `clipXmY`。

### 3.3 修改 `games/beads/src/view/play-page.ts`（瘦身至 `<= 480L / <= 8k tok`）

- 保留 `PlayPageRenderOptions`、`drawPlayPage`（含 `drawLevelEnterCurtain`）与精确 6 条调用序。
- 保留 `export function drawGear(...)` 薄包装函数，透传 `hudTimerCy` 与 `drawHollowOutlinedText`。
- 清理全部迁出定义与未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/play-page/draw-hud.ts`
- `games/beads/src/view/play-page/draw-tray.ts`
- `games/beads/src/view/play-page/draw-combo-vfx.ts`
- `games/beads/src/view/play-page/draw-powerup-band.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-hud.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-tray.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-combo-vfx.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-powerup-band.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/play-page/shared.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`（`pnpm run framework:sync` 自动同步）
- `games/beads/cocos/assets/scripts/game/view/play-page/shared.ts`（`pnpm run framework:sync` 自动同步）
- `games/beads/tests/ux03-render-baseline.test.ts`（**仅限 L538–560**）
- `production/specs/beads-refactor-wave-c1-r2-play-page-full/tasks.md`
- `production/specs/beads-refactor-wave-c1-r2-play-page-full/checklist.md`

### 明确禁止修改
- `games/beads/src/view/play-page/draw-grid.ts`
- 除 `ux03-render-baseline.test.ts`（L538–560）外的任何测试文件
- `games/beads/src/game/beads-game.ts`（归 `C5-R2a`）、`games/beads/src/game/beads-shell.ts`（归 `C4-R2a`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有未跟踪 `.meta` 与外部 `checklist.md`（`K-045`）

## 5. Out of Scope

- 不改动 `draw-grid.ts`、不改动任何绘制命令序与像素产出、不改动 `meta-menu.ts`。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 渲染任意对局帧（含常规/回放/缩放/道具扫光/连击特效/托盘展开）THEN 渲染命令流与像素 100% 等价，`ui-golden` 15/15 与 `bead-style-seal` 12/12 逐字节零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `play-page.ts` `<= 480L` 且含 exact 6 条调用序与 `export function drawGear(`；5 个 `draw-*.ts` 零 `R-1-child-to-host`、零同级互引；`ux03-render-baseline.test.ts` 仅切换 `drawTray` 读取路径，断言强度不变。
3. **异常/降级**：WHEN `replayMode=true`、`DBG_HIDE_*` 位开启或 `reduceMotion=true` 时 THEN 各显隐分支与静态呼吸回退与拆分前完全一致。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/view/play-page/draw-hud.ts.meta`、`draw-tray.ts.meta`、`draw-combo-vfx.ts.meta`、`draw-powerup-band.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/v4-urgent-hint-vfx-ui.test.ts tests/stars-total-hud.test.ts tests/flow-audit-regressions.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`play-page.ts <= 480` 行、`shared.ts <= 330` 行、`ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移、`pnpm run verify` 27/27 PASS。
