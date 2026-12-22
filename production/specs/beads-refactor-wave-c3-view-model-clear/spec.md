# 交接规格：Wave C3 · `view-model.ts` 剥离过关面板 `clear-panel.ts`

- **关联任务单**：`WXG-T-1382`
- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`（`develop` == `origin/develop`，Wave B 全 8/8 包已闭环）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `C1`（`WXG-T-1380`）及 `C2`（`WXG-T-1381`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/view/view-model.ts`（现 1,608L / ~32.5k tok）中体积最大的单面板为 `#region clear-panel 过关面板与星光`（L843–1344，502 行，占全文件 31%）。本包将其连同独占导出常量 `CALM_SETTLE_HINT`（L676）抽出至 `games/beads/src/view/view-model/clear-panel.ts`（目标 ~520–560 行 / ~10.5k tok），`view-model.ts` 瘦身至 ~1,100L，修改过关结算面板工作集从 ~32.5k tok 降至 ~10.5k tok（-68%），渲染命令流逐字节等价。

**Out of Scope**：本包**不拆** `pause` / `buyConfirm` / `sprintSettle` / `fail` / `confetti` / `finish` / `banners`（一单仅剥 1 面板）。

## 2. 精确契约与零回归防线

### 2.1 新增 `games/beads/src/view/view-model/clear-panel.ts`

依赖红线：**严禁 `import` `../view-model.js`**（确保 `cycles = 0`、`R-1 = 0`）。

- 导出：
  - `export const CALM_SETTLE_HINT = '从容一局 · 封顶1★';`
  - `export function drawClearPanel(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette): void`
- 原样迁入 `#region clear-panel` 全部内部实现与热路径复用槽：
  - `CLEAR_STAR_POINTS`、`CLEAR_SPARK_POINTS`、字体/文案/选项常量、`dailyClearReasonText`
  - `CLEAR_BTN_BUF`、`CLEAR_ROW_IDS`、`CLEAR_EXTRA_BUF`、`_clearSnap` / `_clearPalette` / `_clearLayout`
  - `drawClearContentLeg`、`drawClearPanel`、`drawClearContent`、`drawClearBadgePill`、`drawClearStarSparks`
- 暖木色别名（`GOLD_ACCENT` / `WARM_CREAM_SUB` / `AMBER_TAB_TOP`）直接取自 `../../config/wood-palette.js` 的 `WOOD_CONTROL_INK`（零裸 hex、零回指 `view-model.ts`）。
- 严格继续经 `drawDialogTemplate` 绘制（零 `dialog-shell` import、零 `drawModalScrim`、零四件套直调，满足 `dialog-template-play.test.ts` `ALL_SRC` 扫描与 `check:arch §20-1`）。

### 2.2 修改 `games/beads/src/view/view-model.ts`

- 新增 `import { CALM_SETTLE_HINT, drawClearPanel } from './view-model/clear-panel.js';` 与 `export { CALM_SETTLE_HINT };`（保证外部测试与调用方 `import { CALM_SETTLE_HINT } from '../src/view/view-model.js'` 100% 不变）。
- 删除 `#region clear-panel`（L843–1344）与 L676 `CALM_SETTLE_HINT` 原定义；清理仅被 `clear-panel` 使用的未用 import（如 `CLEAR_*`、`DAILY_CHALLENGE_BASE_COINS`、`DAILY_STREAK_MILESTONES`、`clearPanel*`、`formatDurationCn` 等，按 `typecheck` / 实际引用精确清理）。
- 保留 `buildBeadsView`、`buildPhasePanel` 及所有其他面板零改动（保障 `dialog-template-play.test.ts`、`play-page.test.ts`、`settings-content.test.ts`、`bead-style-settings.test.ts`、`bead-style-pool.test.ts` 全部零修改通过）。

## 3. 文件白名单

### 允许新增
- `games/beads/src/view/view-model/clear-panel.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model/clear-panel.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/view/view-model.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c3-view-model-clear/tasks.md`
- `production/specs/beads-refactor-wave-c3-view-model-clear/checklist.md`

### 明确禁止修改
- `games/beads/package.json` 及工作区既有未跟踪 `.meta` 文件（`K-045` / `K-224`）
- `games/beads/src/view/play-page.ts`（归 `C1`）、`games/beads/src/game/meta-state.ts`（归 `C2`）
- 任何测试文件（本包零断言迁移需求）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）

## 4. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/view/view-model.meta`、`view-model/clear-panel.ts.meta` 须待 Cocos Creator 3.8.8 GUI 打开项目自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 5. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/view-model.test.ts tests/dialog-template-play.test.ts tests/artisan-orders.test.ts tests/bead-style-settings.test.ts tests/bead-style-pool.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、定向 6 套件全绿（`ui-golden` 15/15 零漂移）、`pnpm run verify` 27/27 PASS。
