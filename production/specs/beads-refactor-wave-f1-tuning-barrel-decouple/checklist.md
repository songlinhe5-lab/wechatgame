# Checklist: Wave F1 · `config/tuning.ts` barrel 去耦与扇入棘轮

> 关联：`production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1410`

## 1. 契约与白名单
- [x] 全部修改落在 `spec.md §4` 白名单内（140 个签发 importer + 守卫两件 + 本包 tasks/checklist + 镜像 `.ts`）
- [x] `spec.md` 文首含「上下文读取预算声明」
- [x] 官方 `tuningBarrelFanIn.count ≤ 40` 且 `runtimeCount ≤ 40`；`beads-game.ts` 已退出 barrel
  - 实测（2026-12-24 施工 HEAD）：`count = 2`、`runtimeCount = 2`；`importers = [index.ts, view/play-page/draw-powerup-band.ts]`，宿主 L71/L73 两处 barrel 导入已改为 10 条 tuning 叶子直连。
- [x] 未改任何测试；未删 `config/tuning.ts` barrel；未放宽 `fileRatchets`；未改 `BEADS_SLICE_*`
- [x] 留在剩余名额的 importer 已逐条登记路径与理由
  - `games/beads/src/index.ts`：`export * from './config/tuning.js'` 公共入口兼容门面，spec §3.2 规则 6 明示保留。
  - `games/beads/src/view/play-page/draw-powerup-band.ts`：棘轮 498/500 行（headroom 2 行），barrel 一行直连需拆 7 个叶子文件（7 行，超出 headroom；tok 6513/7500 亦仅余 987）——按 spec §6 Scenario「边界」保留 barrel，⛔ 未放宽棘轮。
- [x] 未触碰 `spec.md §5` Out of Scope

### 符号 → 声明叶子文件对账表（SubTask 1.2 产物）
- 解析法：TS AST 沿 barrel `export *` 链把每个被引符号解析到**声明它的叶子文件**（薄桶仅再导出时不作落点）；barrel 全量 952 符号中**零多处导出冲突**（spec §3.2 规则 2 通过，未触发停工）。
- 改写终态接线 = **37 个叶子文件 / 584 个去重符号引用**；完整表可从仓内机械复现：
  `grep -rn "config/tuning/[a-z-]*\.js'" games/beads/src --include='*.ts'`（每条 import 行即「符号 → 叶子」记录）。
- 叶子分布（叶子 → 被用符号数）：audio 35｜bead-style 47｜board 6｜board-camera 14｜board-grid 9｜board-tray 16｜daily-challenge 10｜dialog 16｜gallery 3｜gameplay 7｜gameplay-powerups 31｜gameplay-scoring 31｜gameplay-tiers 9｜gameplay-timer 16｜layout 17｜level-detail 5｜level-select 2｜menu 3｜menu-clear 19｜menu-meta 21｜menu-shop-cat 26｜menu-showcase 9｜menu-textures 4｜menu-wall 19｜motion-feedback 27｜motion-flight 72｜motion-hint 30｜motion-solver 14｜motion-wave 30｜poster 9｜powerup-layout 2｜rank-panel 2｜replay 11｜replay-ui 6｜signin-panel 1｜timeout-panel 2｜visual 3。
- 特殊形态处置：`effects-dispatch.ts` / `beads-shell.ts` 的花括号内注释行随符号迁入对应叶子行（人工改写，注释零丢失）；其余 136 文件由幂等脚本改写。

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`git status` 复核：`.meta` 改动数 = 0）
- [x] L2/L3：无新增 `cc` / DOM / `wx` 依赖
- [x] L4/L5：未使用 `Math.random()`；未改渲染状态所有权
- [x] 只改 import，无逻辑/数值漂移；无新增替代 barrel
  - 证据：`git diff -U0 -- games/beads/src` 全部 hunk 起始行 ≤ 40（文件头部 import 区）；净 −334 行（多行 barrel 折成单行叶子直连）。

## 3. 测试覆盖与自动化门禁
- [x] 零改测试；既有 vitest 全绿（无跳过/假绿）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:arch:selftest`：`FAIL = 0`，`7/10/42` 精确相等，且 `tuningBarrelMaxFanIn === 40`（PASS=85→**89**，新增 R-9 四条口径用例）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run framework:sync:check` 通过
- [x] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**（`beads-game.ts` 仍留拆分候选属预期）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 已执行 `pnpm run framework:sync`，镜像仅为 `.ts`（138 个），无 `.meta`
- [x] 未改 UI 几何/颜色；`ui-golden` 零漂移（由全量门禁 `test` / `harness:smoke` 覆盖，全绿）

## 5. 收尾闭环（盲审 PASS 后已执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1410` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1410` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 盲审结论（2026-12-24）
- **总体结论**：CONCERNS（零 P0/P1）。
- **审阅范围**：施工提交 `010b82f68`；对照签发 Base `c50b1e54c`。工作树干净。
- **复测**：官方 `tuningBarrelFanIn.count = 2`、`runtimeCount = 2`；剩余 importer 为 `index.ts` 与 `view/play-page/draw-powerup-band.ts`。宿主已退出 barrel。`draw-powerup-band.ts` 官方行数 498 / 6,513 tok；直连需 7 个叶子、净增 6 行会到 504，超过未登记文件的 500 行上限，保留 barrel 符合边界条款。`arch-baseline.json` 仅新增 `tuningBarrelMaxFanIn: 40`。`--selftest` **PASS=89** 起算后现树 **PASS=100 FAIL=0**（含 F6 新增用例）。`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**。
- **P2-1**：`systems/flow-modifiers.ts` 仍 `import type { GridLayout } from '../config/tuning/board.js'`。`GridLayout` 声明在 `board-camera.ts`。该行在 F1 开工前已存在，本单只改写 barrel 行，未把它改到叶子。不阻断。

## 7. 存量披露（执行端补扫，只报不修 K-243；待规划端裁定）
收到 P2-1 后全仓复扫同类（「符号经薄桶再导出引用、声明实在子叶子」的 F1 前存量接线）共 **3 处**；均为薄桶直连，不计入 `tuningBarrelFanIn` 官方口径，本单零改写：
1. `systems/flow-modifiers.ts:20`：`import type { GridLayout } from '../config/tuning/board.js'`，声明在 `board-camera.ts:11`（即盲审 P2-1，复扫属实）。
2. `view/bead-outline.ts:35`：`BEAD_CELL` / `BEAD_PITCH` 声明在 `board-grid.ts`，`gridLayoutFor` 声明在 `board-camera.ts`，均经 `board.ts` 再导出（同文件 `TILE_BLEED` 合法，声明就在 board.ts）。
3. `view/dialog-shell.ts:14`：`MENU_TEXTURES` / `UI_PRESS_SINK` 声明在 `menu-textures.ts`，`UI_CONTAINER` 声明在 `menu-shop-cat.ts`，均经 `menu.ts` 再导出。
- ⚠ 2 / 3 两文件不在本单 140 importer 白名单内（从未引过 `config/tuning.ts` barrel），执行端不自扩；建议并 F6 尾批或另立单行小单。
- 合法薄桶直连（符号本体就在薄桶，spec §3.2-1 允许，后续波次勿误改）：`gameplay.js` ← DIFFICULTY / tierSecondsFor / computeClearStars / calmSecondsFor / LEVEL_TIME_MAX / SEC_PER_TAP_BY_TIER / STAR_TIER_K；`board.js` ← TILE_BLEED。
