# 自检清单：Wave C4-R2a · `beads-shell.ts` 剥离元动作与展厅每日协调器（`WXG-T-1387`）

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **类型**：`pure-refactor`

## 白名单与范围
- [ ] 仅新增 `game/beads-shell/meta-action-coordinator.ts`、`game/beads-shell/gallery-daily-coordinator.ts`（+ 2 份 `cocos` 镜像）及修改 `game/beads-shell.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [ ] 未修改任何测试文件、未触碰 `beads-game.ts` / `play-page.ts` / `replay-coordinator.ts` / 工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [ ] `meta-action-coordinator.ts` `<= 620` 行，`gallery-daily-coordinator.ts` `<= 500` 行。
- [ ] `beads-shell.ts` 保留 `btn.slot` 入口且不含 `btn.levelIndex`；`applySettingsAction(` 计数 === 1；保留 `_refreshDailyPrep()` 与 `_evaluateAndUnlockStamps()` 1 行转发。
- [ ] 两新文件（含注释）零字面量 `cycle-skin` / `cycle-bead-style`；零引 `../beads-shell.js`；零同级互引（含 `replay-coordinator.ts`）。
- [ ] 全三文件零 `.sort(`、零裸 hex、零 `Math.random` / `createRng`（L4）。

## 验证与证据
- [ ] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [ ] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [ ] 定向 8 套件（含 `ui-golden` 15/15）全绿零漂移
- [ ] `pnpm run verify` 27/27 PASS
- [ ] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/meta-action-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/gallery-daily-coordinator.ts.meta`（`K-255`）
