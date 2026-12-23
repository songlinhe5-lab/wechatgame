# 自检清单：Wave C4-R2a · `beads-shell.ts` 剥离元动作与展厅每日协调器（`WXG-T-1387`）

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-shell/meta-action-coordinator.ts`、`game/beads-shell/gallery-daily-coordinator.ts`（+ 2 份 `cocos` 镜像）及修改 `game/beads-shell.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、未触碰 `beads-game.ts` / `play-page.ts` / `replay-coordinator.ts` / 工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [x] `meta-action-coordinator.ts` `<= 620` 行，`gallery-daily-coordinator.ts` `<= 500` 行（实测 620 / 491）。
- [x] `beads-shell.ts` 保留 `btn.slot` 入口且不含 `btn.levelIndex`；`applySettingsAction(` 计数 === 1；保留 `_refreshDailyPrep()` 与 `_evaluateAndUnlockStamps()` 1 行转发。
- [x] 两新文件（含注释）零字面量 `cycle-skin` / `cycle-bead-style`；零引 `../beads-shell.js`；零同级互引（含 `replay-coordinator.ts`）。
- [x] 全三文件零 `.sort(`、零裸 hex、零 `Math.random` / `createRng`（L4）。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 8 套件（含 `ui-golden` 15/15）全绿零漂移（197 passed / 1 skipped）
- [x] `pnpm run verify` 通过（非沙箱复跑：PASS 27 + WARN 1 观察项 `check:split-candidates` + SKIP 0 + FAIL 0，共 28 项；`test` / `harness:build` / `harness:smoke` / `selftest:fast` 全绿）
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/meta-action-coordinator.ts.meta`（`K-255`；uuid `0ec8c978-f6c2-412f-8405-fe7784d22edf`，ver 4.0.24）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/gallery-daily-coordinator.ts.meta`（`K-255`；uuid `5dd55312-b090-4412-8b32-b2178f4d32d1`，ver 4.0.24）
