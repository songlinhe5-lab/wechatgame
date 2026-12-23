# 自检清单：Wave C5-R2c · `beads-game.ts` 终拆状态机与启动装配域（`WXG-T-1393`）

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **类型**：`pure-refactor`

## 白名单与范围
- [ ] 仅新增 `game/beads-game/{state-machine-builder,boot-setup-coordinator,lifecycle-debug-coordinator,progression-guide-coordinator}.ts`（+ 4 份 `cocos` 镜像）、修改 `game/beads-game.ts` 与 `step-hint-coordinator.ts`（仅 P2-1）（+ 2 份镜像）及本包 `tasks.md`/`checklist.md`。
- [ ] 未修改任何测试文件、`feedback-fx.ts`、`view-model.ts` 或其余既有协调器（`K-255`）。

## 契约与铁律
- [ ] `beads-game.ts <= 2,600L`、`state-machine-builder <= 420L`、`boot-setup <= 560L`、`lifecycle-debug <= 420L`、`progression-guide <= 380L`。
- [ ] `step-hint-coordinator.ts` 已去除 `PowerupCoordinator` 同级类型引，改为 `Host.buyConfirmAdUsable()`（`WXG-T-1390` P2-1 闭合）。
- [ ] `beads-game.ts` 保留 `levelIdentityKeys(` 恰 2、`lastPlayedKey:` 恰 2、`_persistProgress()` + `hit testing` 注释锚、`applySettingsAction`、`_applyPanelAction` 及模块地图登记与白盒字段。
- [ ] 4 新文件零引 `../beads-game.js`、零同级互引、零运行时 `view/*`、零字面量 `cycle-skin`/`cycle-bead-style`。

## 验证与证据
- [ ] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [ ] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [ ] 定向 12 套件（含 `ui-golden` 15/15）全绿零漂移
- [ ] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [ ] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/state-machine-builder.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/boot-setup-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/lifecycle-debug-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/progression-guide-coordinator.ts.meta`（`K-255`）
