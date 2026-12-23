# 自检清单：Wave C5-R2b · `beads-game.ts` 剥离棋盘交互与逐帧步进协调器（`WXG-T-1390`）

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **类型**：`pure-refactor`

## 白名单与范围
- [ ] 仅新增 `game/beads-game/{board-interaction-coordinator,step-hint-coordinator}.ts`（+ 2 份 `cocos` 镜像）及修改 `game/beads-game.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [ ] 未修改任何测试文件、既有协调器、`beads-shell.ts`、`meta-state.ts` 或工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [ ] `board-interaction-coordinator.ts <= 780` 行，`step-hint-coordinator.ts <= 640` 行。
- [ ] `beads-game.ts` 保留 `_persistProgress()` + `hit testing` 注释锚（`collapseStars` 在内、`levelIdentityKeys(` 为 0）、`lastPlayedKey:` 恰 2、`levelIdentityKeys(` 恰 2、全部既有静态门与白盒权威字段，且模块地图已登记 2 新文件。
- [ ] 两新文件零引 `../beads-game.js`、零同级互引、零运行时 `view/*`、零字面量 `cycle-skin`/`cycle-bead-style`。
- [ ] 热路径零新增每帧分配，L2–L5 守住，零裸 hex。

## 验证与证据
- [ ] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [ ] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [ ] 定向 12 套件（含 `ui-golden` 15/15）全绿零漂移
- [ ] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [ ] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/board-interaction-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/step-hint-coordinator.ts.meta`（`K-255`）
