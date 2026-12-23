# 自检清单：Wave C5-R2c · `beads-game.ts` 终拆状态机与启动装配域（`WXG-T-1393`）

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-game/{state-machine-builder,boot-setup-coordinator,lifecycle-debug-coordinator,progression-guide-coordinator}.ts`（+ 4 份 `cocos` 镜像）、修改 `game/beads-game.ts` 与 `step-hint-coordinator.ts`（仅 P2-1）（+ 2 份镜像）及本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、`feedback-fx.ts`、`view-model.ts` 或其余既有协调器（`K-255`）。

## 契约与铁律
- [ ] ⚠ **未达**：`beads-game.ts` 实收 **2925L / 51.5k tok**（目标 `<= 2,600L / <= 36k`，4464→2925 已 -34.5%；Host 字面量装配净增 ~250 行 ⇒ 目标数学不可达，同 C5-R2b 判例，缺口交规划端裁量）。4 新文件达标：`state-machine-builder 413/420`、`boot-setup 553/560`、`lifecycle-debug 417/420`、`progression-guide 262/380`。
- [x] `step-hint-coordinator.ts` 已去除 `PowerupCoordinator` 同级类型引，改为 `Host.buyConfirmAdUsable()`（`WXG-T-1390` P2-1 闭合）。
- [x] `beads-game.ts` 保留 `levelIdentityKeys(` 恰 2、`lastPlayedKey:` 恰 2、`_persistProgress()` + `hit testing` 注释锚、`applySettingsAction`、`_applyPanelAction` 及模块地图登记与白盒字段（镜像注水 5 行留 `_hydrateLedgerMirrors`，守 `save-schema.test.ts` ①②④）。
- [x] 4 新文件零引 `../beads-game.js`、零同级互引（`attachAudioCues` 腿经 Host 回接）、零运行时 `view/*`、零字面量 `cycle-skin`/`cycle-bead-style`。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、`beads-game/` 同级运行时边 = 基线 6（无新增）
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 12 套件（含 `ui-golden` 15/15）全绿零漂移（319 passed / 1 skipped，skip 为既有）
- [x] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/state-machine-builder.ts.meta`（`K-255`；编辑器 12-23 12:29 签发，ver 4.0.24 / UUID 全库唯一，用户令回填）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/boot-setup-coordinator.ts.meta`（`K-255`；同上）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/lifecycle-debug-coordinator.ts.meta`（`K-255`；同上）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/progression-guide-coordinator.ts.meta`（`K-255`；同上）
