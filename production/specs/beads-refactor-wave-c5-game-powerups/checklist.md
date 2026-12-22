# 自检清单：Wave C5 · `beads-game.ts` 剥离道具协调器 `powerup-coordinator.ts`（`WXG-T-1384`）

- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-game/powerup-coordinator.ts`（+ 镜像）及修改 `game/beads-game.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] `_openFailModal` / `_setFailConfirming` 留在 `beads-game.ts`；未动 `solver-fx-queue.ts` / `board-tap-router.ts` / `feedback-fx.ts`。
- [x] 未修改任何测试文件、未触碰既有 7 份未跟踪 `.meta`（`K-045` / `K-255`）。

## 契约与铁律
- [x] `powerup-coordinator.ts` 行数 `<= 700`（实 693L），零引 `../beads-game.js`。
- [x] `beads-game.ts` 保留 `_powerups`、`_solverFx` 与 1 行私有转发 `_powerupInputs()`（兼容既有白盒单测）。
- [x] 模块地图已登记 `powerup-coordinator.ts`；RNG 消费序、事件载荷、守恒哨兵与购买确认闸门 100% 等价。
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0` 且零 `R-1-child-to-host`
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 6 套件（`powerups`、`powerups-account`、`powerup-inventory-and-hourglass`、`powerup-upgrade-and-flow-aura`、`solver-vfx`、`ui-golden` 15/15）全绿零漂移（147 tests）
- [x] `pnpm run verify` 27/27 PASS
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/powerup-coordinator.ts.meta`（`K-255`）
  - 已上机签发（2026-12-23）：`ver 4.0.24` / `importer typescript` / `uuid 3edaa82d-8ac1-456d-af57-6eb79da997d0`，已登记于 `cocos/library/.assets-info.json` 且全工程唯一；⛔ 非脚本伪造（`sync-framework-to-cocos.mjs` 明确不产 `.meta`）。
