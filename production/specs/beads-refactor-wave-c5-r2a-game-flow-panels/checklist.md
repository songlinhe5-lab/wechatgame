# 自检清单：Wave C5-R2a · `beads-game.ts` 剥离流程与面板榜单协调器（`WXG-T-1386`）

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-game/run-flow-coordinator.ts`、`game/beads-game/panels-rank-ad-coordinator.ts`（+ 2 份 `cocos` 镜像）及修改 `game/beads-game.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、未触碰 `beads-shell.ts` / `play-page.ts` / 既有协调器 / 工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [x] `run-flow-coordinator.ts` `<= 720` 行（实交 581），`panels-rank-ad-coordinator.ts` `<= 700` 行（实交 632）。
- [x] `beads-game.ts` 仍保留 `unlockAcrossArc`、`importLevel`（`lastPlayedKey:` 恰 2 处、`levelIdentityKeys(` 恰 2 处）、`applySettingsAction`、`_applyPanelAction`、`_lastStars`/`_clearCoins`/`_clearElapsed`/`_clearArtisanOrder*` 字段与 getter、`_reviveAvailable()` 1 行转发。
- [x] 两新文件（含注释）零字面量 `cycle-skin` / `cycle-bead-style`；零引 `../beads-game.js`；零同级互引（含 `powerup-coordinator.ts`）；零运行时 `view/*` 导入。
- [x] `beads-game.ts` 模块地图（L27–48）已登记两个新文件。
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态），零裸 hex。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引（sibling 68→69，新增边仅 `run-flow→effects-dispatch` 运行时导入，同 `powerup-coordinator→solver-fx-queue` 先例；其余均 `import type`）
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 10 套件（含 `ui-golden` 15/15）全绿零漂移（227 passed | 1 skipped，skip 为既有用例）
- [x] `pnpm run verify` PASS：实跑 28 项＝27 PASS + 1 观察项 WARN（`check:split-candidates`，WXG-T-1389 新增登记型门禁，自报不阻断；非本包引入的失败），0 FAIL / 0 SKIP。
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/run-flow-coordinator.ts.meta`（`K-255`）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/panels-rank-ad-coordinator.ts.meta`（`K-255`）
