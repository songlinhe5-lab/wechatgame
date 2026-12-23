# Wave F3a · `view/meta-layout.ts` 按锚定菜单与二级弹窗切片 Spec

- **Feature**: `beads-refactor-wave-f3a-meta-layout-split`
- **Task ID**: `WXG-T-1402`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（结构搬迁，零行为/热区/缓存键改动，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 1 · 与 `F0`/`F2` 并行，零白名单交集）
- **Base Commit**: `1e0cdf6794a639616604bd87be2bdcdb3b927cc8`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §2.2 支柱 B、§5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-051`
- **上下文读取预算声明**：`games/beads/src/view/meta-layout.ts`（1,129L / 15.0k tok）≈ **15.0k tok**（远低于 60k）。

## 1. Why

`view/meta-layout.ts` 是 `check:split-candidates` 中除两核心宿主外改动热度最高的文件（`1,129L × 68 次改动`），混居主菜单锚定几何、二级弹窗布局、缓存键计算与基础板框。本单将其拆出 2 个正交子模块，使宿主降破 500L 退出 `check:split-candidates`，同时守住零改测试。

## 2. What Changes

- `games/beads/src/view/meta-layout.ts`: 保持全部既有导出符号 100% 向后兼容，瘦身至 **≤ 500L / ≤ 7,000 tok**（退出 `check:split-candidates`）。
- 新增 `games/beads/src/view/meta-layout/menu-anchored.ts`（≤ 320L / ≤ 5,500 tok）。
- 新增 `games/beads/src/view/meta-layout/secondary-overlays.ts`（≤ 380L / ≤ 6,000 tok）。

## 3. 接口、数据与守卫契约

### 3.1 2 个正交子模块分工（严格满足 `R-7`、`R-1` 与去 barrel 纪律）
1. **`meta-layout/menu-anchored.ts`（≤ 320L）**：迁出 `DEFAULT_MENU_ANCHORS`、`AnchoredMenuGeo`、`_anchoredGeo`、`anchoredGeo`、`shopCatMenuHitBox`、`anchoredGeoV2`、`menuLayoutAnchored`（内部自含 1 行 `mkBox` 工具避免依赖宿主）。
2. **`meta-layout/secondary-overlays.ts`（≤ 380L）**：迁出 `LAYOUT_KEY_SPAN`、`layoutCacheKey`、`dismissBand`、`twoButtonConfirmLayout`、`skinConfirmLayout`、`staminaEmptyLayout`、`resumeConfirmLayout`、`levelDetailLayout(band)`、`galleryLayout`、`galleryCardLayout`、`dailyLayout`、`announcementsLayout`、`noticeAlertLayout`（所需 `DetailBand` 由 `meta-layout.ts` 传参注入，零反引宿主）。

### 3.2 关键防坑（零改测试 + 零 barrel + 零裸 hex）
- **`signinLayout`（含 `signinCellLayout(` 调用）必须留在 `games/beads/src/view/meta-layout.ts`**，确保 `tests/signin-content.test.ts:157` 无需任何修改即可通过！
- 保留 `meta-layout.ts` 全部现有导出：`box`、`inBox`、`overlayPlate`、`signinPlate`、`levelDetailPlate`、`DetailBand`、`levelDetailBand`、`LevelsBand`、`levelsBand`、`settingsViewport`、`settingsScrollLimit`、`LAYOUT_KEY_SPAN`、`layoutCacheKey`、`DEFAULT_MENU_ANCHORS`、`AnchoredMenuGeo`、`anchoredGeo`、`shopCatMenuHitBox`、`metaLayout`、`hitTestMeta`（对子模块导出采用显式 `export { ... } from './meta-layout/...js'` 转发）。
- 两个新子片**彼此零同级互引、零反引 `../meta-layout.js`**；所有新文件一律直连 `../../config/tuning/<subfile>.js`，**严禁**导入 `../../config/tuning.js` barrel；严守零裸 hex / L3 / L4。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/meta-layout/menu-anchored.ts`
- `games/beads/src/view/meta-layout/secondary-overlays.ts`

### 允许修改
- `games/beads/src/view/meta-layout.ts`
- `production/specs/beads-refactor-wave-f3a-meta-layout-split/tasks.md`
- `production/specs/beads-refactor-wave-f3a-meta-layout-split/checklist.md`

### 明确禁止触碰
- ⛔ **所有 `games/beads/tests/**`（零改测试）**
- ⛔ 其他 `games/beads/src/view/*.ts`、`games/beads/src/game/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1，禁止手造 `.meta`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合，执行端留空 `checklist §5`）

## 5. Out of Scope（明确不做）

- ❌ 不调整任何按钮坐标、热区尺寸、缓存键跨度公式或弹窗几何
- ❌ 不修改 `meta-view.ts`、`meta-menu.ts` 或任何调用方 import 路径

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试 + 退出拆分候选）
- **WHEN** 运行 `pnpm run check:arch` 与全部 10 个定向测试套件（含 `signin-content`、`vfx-theme-and-tray-skins`、`menu-anchors`、`meta-level-detail`、`arc-level-select-page`、`dialog-center`、`cat-stamps-prep-ui`、`powerup-upgrade-ui-and-aura-shell`、`architecture-features`、`ui-golden`）
- **THEN** `meta-layout.ts` ≤ 500L / ≤ 7,000 tok，2 个新子片均 ≤ 450L / ≤ 6,500 tok 且零 barrel/零互引/零反引宿主；10 套件全绿且 `ui-golden` 15/15 零漂移。

### Scenario: 静态约束与向后兼容
- **WHEN** 全仓 `pnpm run typecheck` 与 `pnpm run verify` 运行
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `meta-layout.ts` 不再出现在 `check:split-candidates` 列表中。
