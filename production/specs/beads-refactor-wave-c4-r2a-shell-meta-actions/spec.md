# 交接规格：Wave C4-R2a · `beads-shell.ts` 剥离元动作与展厅每日协调器

- **Feature**：`beads-refactor-wave-c4-r2a-shell-meta-actions`
- **Task ID**：`WXG-T-1387`
- **Target**：`games/beads`（`beads-shell.ts` 元动作分发与展厅/每日/分享/海报页域剥离）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 1 / 方案 C 全量拆透）
- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`（并发脏文件隔离）、`K-255`（禁手工伪造 `.meta`）
  - 同域先例：`WXG-T-1383`（Wave C4 `replay-coordinator.ts`）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C5-R2a`（`WXG-T-1386`）及 `C1-R2`（`WXG-T-1388`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/game/beads-shell.ts`（现 `4,071L / 60.1k tok`）中最大连续域为 `#region meta-action-dispatch`（850L）及相邻的 `#region share-prep-actions`（68L）与 `#region daily-poster-pages`（127L）。本包将其剥离为 2 个独立单向协调模块，预期将宿主降至 `~3,050L / ~45k tok`（其余域留待 `C4-R2b` 拆透）：

1. `meta-action-coordinator.ts`（目标 `<= 620` 行）：`_applyMetaAction` 全量分发逻辑（L2214–2796）。
2. `gallery-daily-coordinator.ts`（目标 `<= 500` 行）：展厅 8 方法（L2798–2954）+ 每日/备料/印章刷新 4 方法（L2955–3061）+ `#region share-prep-actions`（L3322–3389）+ `#region daily-poster-pages`（L3391–3517）。

## 2. 关键静态门与白盒防坑（零改测试文件！）

1. **保留 `btn.slot` 在 `beads-shell.ts`**（守 `tests/meta-menu-wall.test.ts:420-421`）：
   - `BeadsShell._applyMetaAction(btn: MetaButton): boolean` 入口先判：
     `if (btn.id === 'pick-level') return this._metaActions.pickLevelSlot(btn.slot);`
     再委派 `return this._metaActions.applyMetaAction(btn);`。
   - 严禁在 `beads-shell.ts` 中出现 `btn.levelIndex`。
2. **保留唯一 1 处 `applySettingsAction(` 在 `beads-shell.ts`**（守 `tests/bead-style-settings.test.ts:630-631` 计数 === 1）：
   - 通过 `MetaActionCoordinatorHost.forwardSettingsAction: (action) => this.play.applySettingsAction(action)` 注入。
3. **两新文件内（含注释！）严禁出现字面量 `cycle-skin` 或 `cycle-bead-style`**（原 L2789 注释须改写为“设置页选项动作”，守 `tests/skin-system.test.ts:361-389` 与 `tests/bead-style-settings.test.ts:617-628`）。
4. **保留 2 个 1 行白盒私有转发探针**：
   - `private _refreshDailyPrep(): void { this._galleryDaily.refreshDailyPrep(); }`（守 `tests/phase3-final-assembly.test.ts:338`）
   - `private _evaluateAndUnlockStamps(): void { this._galleryDaily.evaluateAndUnlockStamps(); }`（守 `tests/phase3-final-assembly.test.ts:423`、`tests/progressive-ui-and-shell.test.ts:729, 735`）
5. **架构依赖红线**：
   - 两新文件**严禁 `import '../beads-shell.js'`**；
   - 两新文件间及与 `replay-coordinator.ts` 之间**严禁同级互引**（`MetaActionCoordinator` 调展厅/每日/分享动作统一经 Host 回调）；
   - 全文件零 `.sort(`（守 `meta-menu-wall.test.ts:425-427`）、零裸 hex、零 `Math.random` / `createRng`（L4）。

## 3. 接口、数据与数值契约

### 3.1 新增 `games/beads/src/game/beads-shell/meta-action-coordinator.ts`（`<= 620` 行）

- 导出 `MetaActionCoordinatorHost`（最小单向宿主接口：只读 getter + 写口 + `forwardSettingsAction` + 展厅/每日/分享/海报回调）。
- 导出 `class MetaActionCoordinator`：
  - `pickLevelSlot(slot: number | undefined): boolean`（原 `case 'pick-level'` 逻辑，供宿主 `btn.slot` 入口路由）
  - `applyMetaAction(btn: MetaButton): boolean`（完整等价迁入原 `_applyMetaAction` 全量分支）

### 3.2 新增 `games/beads/src/game/beads-shell/gallery-daily-coordinator.ts`（`<= 500` 行）

- 导出 `GalleryDailyCoordinatorHost`（最小单向宿主接口）。
- 导出 `class GalleryDailyCoordinator`，完整等价迁入：
  - 展厅 8 方法：`openGallery`、`syncGalleryOwnership`、`stepGalleryArc`、`refreshGallery`、`openGalleryCard`、`selectGalleryStyle`、`closeGalleryCard`、`closeGallery`
  - 每日/备料/印章刷新 4 方法：`refreshDaily`、`refreshDailyPrep`、`refreshStamps`、`evaluateAndUnlockStamps`
  - 分享与备料 6 方法：`openSkinsFromClear`、`shareClearPostcard`、`requestPrepSwap`、`finishPrepSwapRewarded`、`finishPrepSwapDismissed`、`finishPrepSwapError`
  - 每日与海报页 7 方法：`startDaily`、`startGalleryZen`、`posterModel`、`shareGalleryPoster`、`shareFinishPoster`、`clearDetailLevel`、`clearSkinConfirm`

### 3.3 修改 `games/beads/src/game/beads-shell.ts`

- 构造期一次性装配 `this._metaActions` 与 `this._galleryDaily`（零每帧分配）。
- `_applyMetaAction` 保留 `btn.slot` 路由与唯一 `forwardSettingsAction` 委托；保留 `_refreshDailyPrep()` 与 `_evaluateAndUnlockStamps()` 1 行私有转发；其余原站点改为 1 行委派。
- 删除迁出后的旧实现并清理未用 import；保留 `meta-menu-wall` 与 `bead-style-settings` 相关结构不变。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/src/game/beads-shell/gallery-daily-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/meta-action-coordinator.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/game/beads-shell/gallery-daily-coordinator.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c4-r2a-shell-meta-actions/tasks.md`
- `production/specs/beads-refactor-wave-c4-r2a-shell-meta-actions/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `games/beads/src/game/beads-game.ts`（归 `C5-R2a`）、`games/beads/src/view/play-page.ts`（归 `C1-R2`）
- `games/beads/src/game/beads-shell/replay-coordinator.ts`
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有未跟踪 `.meta` 与外部 `checklist.md`（`K-045`）

## 5. Out of Scope

- 不拆 `#region menu-transitions-import`（L3519–3645）、`#region init-lifecycle`、`#region progressive-assembly`、`#region menu-start-stamina`、`#region menu-input-view`（留待 **Wave C4-R2b / Batch 2**）。
- 不改 `ReplayCoordinator`、不改 `btn.slot` 槽位语义、不改 `open-profile` 等已撤除入口。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 在菜单/选关/详情/展厅/每日/备料单/印章/分享/海报页触发任意元动作 THEN 状态机迁移、事件、奖励与 UI 金样 100% 等价，8 个定向套件全绿且 `ui-golden` 零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `beads-shell.ts` 含 `btn.slot`、不含 `btn.levelIndex`、`applySettingsAction(` 计数 === 1、零 `.sort(`；两新文件（含注释）不含 `cycle-skin`/`cycle-bead-style`，零 `R-1-child-to-host`、零同级互引、零 `Math.random`/`createRng`。
3. **异常/边界状态**：WHEN `pickLevelSlot(undefined)` 或未解锁槽位、或备料单换任务广告失败/取消时 THEN 保持原安全返回与错误收尾，不抛异常、不漏锁。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-shell/meta-action-coordinator.ts.meta`、`gallery-daily-coordinator.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/meta-menu-wall.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts tests/phase3-final-assembly.test.ts tests/progressive-ui-and-shell.test.ts tests/cat-stamps-prep-ui.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`meta-action-coordinator.ts <= 620` 行、`gallery-daily-coordinator.ts <= 500` 行、定向 8 套件全绿、`pnpm run verify` 27/27 PASS。
