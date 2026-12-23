# 交接规格：Wave C3-R2 · `view-model.ts` 全量深拆剩余面板

- **Feature**：`beads-refactor-wave-c3-r2-view-model-full`
- **Task ID**：`WXG-T-1395`
- **Target**：`games/beads`（`view/view-model.ts` 一次性彻底收口并退出 `check:split-candidates`）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 3 收官批 / 方案 C 全量拆透）
- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`、`K-255`
  - 同域先例：`WXG-T-1382`（Wave C3 `clear-panel.ts`）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C5-R2c`（`WXG-T-1393`）及 `C6-R2`（`WXG-T-1394`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C3 剥离 `clear-panel.ts` 后，`games/beads/src/view/view-model.ts` 现 `1,081L / 13.6k tok`。本包一次性剥离剩余 3 个大面板，将宿主瘦身至 **`<= 400L / <= 5.5k tok`**，彻底收口并退出 `check:split-candidates`：

1. `pause-panel.ts`（目标 `<= 320` 行）：`#region pause-panel`（L251–536）。
2. `sprint-settle.ts`（目标 `<= 200` 行）：`#region sprint-settle`（L627–786）。
3. `finish-screen.ts`（目标 `<= 240` 行）：`#region finish-screen`（L868–1037）+ `#region confetti`（L820–866）。

## 2. 关键静态门与零回归防线（零改测试文件！）

1. **保留在 `view-model.ts` 的静态门段**（守 `tests/dialog-template-play.test.ts:181, 218, 313, 316`、`tests/play-page.test.ts:95, 114-117`、`tests/settings-content.test.ts:305-309`、`tests/bead-style-settings.test.ts:1207-1235`、`tests/bead-style-pool.test.ts:343`）：
   - `#region buy-confirm`（`drawBuyConfirm`、`'buy:scrim'`、`snap.buyConfirmPrice > 0`，88L）
   - `#region fail-panel`（31L）
   - `#region banners`（42L）
   - `#region entry-helpers`（`buildBeadsView`、`buildPhasePanel`、`panelOf`、`buildBeadsFrame`）
2. **保留全部公开 re-export**：
   - `export { CALM_SETTLE_HINT } from './view-model/clear-panel.js';`
   - `export { drawPauseResumePill, pauseAssistSubLabel } from './view-model/pause-panel.js';`
   - `export type PlayPanelName`、`export function buildBeadsView / buildPhasePanel / panelOf / buildBeadsFrame`。
3. **架构与禁用模式红线**：
   - 3 新文件**严禁 `import '../view-model.js'`**；
   - `view-model/` 下 4 个子模块（含既有 `clear-panel.ts`）**彼此严禁同级互引**；
   - 均严禁 `dialog-shell` import、`drawModalScrim`、`drawModalFrame`、`settingsContentLabel`、`共 N 款` 写死文案、裸 hex、`cycle-skin` / `cycle-bead-style` 字面量。
4. **热路径零分配**：全部模块级复用槽随迁，零每帧新增分配，色值取 `WOOD_CONTROL_INK` / `palette`。

## 3. 精确拆分清单

### 3.1 新增 3 个面板子模块

1. `games/beads/src/view/view-model/pause-panel.ts`（`<= 320` 行）：迁入 `#region pause-panel`（`drawPausePanel`、`drawPauseContentLeg`、`drawPauseResumePill`、`pauseAssistSubLabel`、`drawPausePillFallback`、`drawPausePlayTriangle` 及所需辅助 `panelLabel` / `pressDy` 或按参数传入）。
2. `games/beads/src/view/view-model/sprint-settle.ts`（`<= 200` 行）：迁入 `#region sprint-settle`（`drawSprintSettleContent`、`drawSprintSettle` 与复用槽/常量）。
3. `games/beads/src/view/view-model/finish-screen.ts`（`<= 240` 行）：迁入 `#region finish-screen`（`drawFinishContentLeg`、`drawFinishPanel`、`drawFinishContent`）+ `#region confetti`（`drawConfetti` 与 `CONFETTI_POINTS`）。

### 3.2 修改 `games/beads/src/view/view-model.ts`（目标 `<= 400L / <= 5.5k tok`）

- 引入并按 §2 re-export；保留 `buy-confirm` / `fail-panel` / `banners` / `entry-helpers` 零行为改动；清理迁出定义与未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/view-model/{pause-panel,sprint-settle,finish-screen}.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model/{pause-panel,sprint-settle,finish-screen}.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/view/view-model.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model.ts`（自动同步）
- `production/specs/beads-refactor-wave-c3-r2-view-model-full/tasks.md`
- `production/specs/beads-refactor-wave-c3-r2-view-model-full/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `view-model/clear-panel.ts`、`beads-game.ts`（归 `C5-R2c`）、`feedback-fx.ts`（归 `C6-R2`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）

## 5. Out of Scope

- 不改 `clear-panel.ts`、不改任何渲染命令序或像素产出、不改文案与颜色。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 渲染暂停/冲刺结算/通关/彩带/买确认/失败/横幅 THEN 渲染命令流与像素 100% 等价，`ui-golden` 15/15 与 `bead-style-seal` 12/12 逐字节零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `view-model.ts <= 400L`（退出 `check:split-candidates`），保 `'buy:scrim'`、`snap.buyConfirmPrice > 0` 与全部原导出；4 子模块零反引、零同级互引、零 `dialog-shell`/裸 hex/禁词。
3. **异常/降级**：WHEN 缺图腿/减弱动效/不同 `mode`（`zen`/`sprint`/`daily`/`normal`）时 THEN 暂停文案与彩带门控与拆分前完全一致。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/view/view-model/{pause-panel,sprint-settle,finish-screen}.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/view-model.test.ts tests/dialog-template-play.test.ts tests/play-page.test.ts tests/settings-content.test.ts tests/artisan-orders.test.ts tests/bead-style-settings.test.ts tests/bead-style-pool.test.ts tests/skin-system.test.ts tests/bead-style-seal.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`view-model.ts <= 400L`、3 新子模块均达行数上限、`ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移、`pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL。
