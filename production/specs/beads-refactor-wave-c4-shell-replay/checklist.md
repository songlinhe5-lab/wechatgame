# 自检清单：Wave C4 · `beads-shell.ts` 剥离回放协调器 `replay-coordinator.ts`（`WXG-T-1383`）

- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-shell/replay-coordinator.ts`（+ 镜像）及修改 `game/beads-shell.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 保留 `_tickBotAssist` 在 `beads-shell.ts`，未拆 `daily` / `shop` / `progression`（一单仅 1 域）。
- [x] 未修改任何测试文件、未触碰既有 7 份未跟踪 `.meta`（`K-045` / `K-255`）。

## 契约与铁律
- [x] `replay-coordinator.ts` 行数 `<= 380`，零引 `../beads-shell.js`。
- [x] `BeadsShell` 公开 API（`buildBotDemo` / `enterReplay` / `replayViewModel` / `tapReplay` / `replayRecorder`）100% 兼容。
- [x] `tick(dt)` 执行顺序、淡出吞输入、暂停弹窗退场吞输入与 `reduceMotion` 行为 100% 等价。
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0` 且零 `R-1-child-to-host`
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 6 套件（`beads-shell`、`replay-page`、`replay-facility`、`bot-driver`、`meta-menu-wall`、`ui-golden` 15/15）全绿零漂移
- [x] `pnpm run verify` 27/27 PASS
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell.meta`（`K-255`）—— 已签发入库 `4de7d46bc`（uuid `731451c8`，importer `directory`）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/replay-coordinator.ts.meta`（`K-255`）—— 已签发入库 `4de7d46bc`（uuid `7fea73ec`，importer `typescript`）
