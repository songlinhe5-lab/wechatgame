# 任务清单：Wave B7 · 纯类型契约 `data-contract.ts` 清零 `typeOnly` 载荷直引（`WXG-T-1379`）

- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`
- **并行性**：与 `B2b`（`WXG-T-1377`）及 `B4a`（`WXG-T-1378`）零文件重叠，可立即并行施工。
- **关键坑点**：`data-contract.ts` **严禁** `export type { ... } from './levels-data.js'`（必须直接声明结构等价接口）；严禁改 `levels-data.ts` / `data-facade.ts` / `games/beads/package.json`（`K-045`）；新增 `.meta` 严格留 `[R]` 未勾选（`K-255`）。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/config/data-contract.ts`（`<= 150` 行）
  - 零 runtime 代码、零 `import` 生成载荷。
  - 逐字段对齐 `levels-data.ts:14-111` 直接声明 `export interface BeadsLevelRaw` 与 `export interface LevelsData`（保留所有 `readonly` / `?` / 字面量联合）。
- [x] **T2**：修改精确 11 处 `type-only` import 路径（`levels-data.js` → `data-contract.js`，每文件仅改该 1 行）
  1. `games/beads/src/game/beads-game/menu-projection.ts`（L10）
  2. `games/beads/src/game/beads-shell.ts`（L100）
  3. `games/beads/src/game/level-import.ts`（L25）
  4. `games/beads/src/game/state/panel.ts`（L8）
  5. `games/beads/src/game/step-bounds.ts`（L24）
  6. `games/beads/src/ui/play-binding.ts`（L26）
  7. `games/beads/src/view/bead-outline.ts`（L36）
  8. `games/beads/src/view/level-select-view-model.ts`（L12）
  9. `games/beads/src/view/menu-signage.ts`（L67）
  10. `games/beads/src/view/meta-menu.ts`（L17）
  11. `games/beads/src/view/meta-types.ts`（L12）
- [ ] **T3**：同步镜像与架构/门禁验证
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json` 核验 `typeOnly === 0`、`!typeOnly === 3`（全在 `data-facade.ts`）、`cycles.length === 0`、`data-contract.ts <= 150` 行
  - `pnpm run typecheck && pnpm run levels:check && pnpm run palettes:check && pnpm run check:arch && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/levels.test.ts tests/snapshot-shards.test.ts tests/meta-menu-wall.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
  - 实况：除 `pnpm run verify` 外全部通过；verify 26/27 PASS，唯一 FAIL = `selftest:fast` → `check:secrets:selftest` 写系统 temp 目录 `dropped.key` 被沙箱拦截（`CODEBUDDY_BROKER_DENY`，非本单代码改动），待用户在非沙箱终端复跑。
- [x] **T4**：核对 `git diff --name-only` 100% 落在白名单内、排除 `games/beads/package.json`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并附工具调用报告表回传盲审。
  - 说明：本单改动 100% 在白名单内；工作树另有并发会话 WIP（`games/beads/package.json`、`beads-game.ts`、`board-tap-router.ts`、`board-tap-router.test.ts` 及其镜像）未触碰、未暂存。
