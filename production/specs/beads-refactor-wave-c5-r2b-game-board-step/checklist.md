# 自检清单：Wave C5-R2b · `beads-game.ts` 剥离棋盘交互与逐帧步进协调器（`WXG-T-1390`）

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-game/{board-interaction-coordinator,step-hint-coordinator}.ts`（+ 2 份 `cocos` 镜像）及修改 `game/beads-game.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、既有协调器、`beads-shell.ts`、`meta-state.ts` 或工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [x] `board-interaction-coordinator.ts <= 780` 行（⚠️ 用户裁定 2026-12-23 放宽至 **≤870**：逐字迁入正文即 789 行，780 与「完整等价迁入」数学冲突；实落 **870**），`step-hint-coordinator.ts <= 640` 行（实落 **640**）。
- [x] `beads-game.ts` 保留 `_persistProgress()` + `hit testing` 注释锚（`collapseStars` 在内、`levelIdentityKeys(` 为 0）、`lastPlayedKey:` 恰 2、`levelIdentityKeys(` 恰 2、全部既有静态门与白盒权威字段，且模块地图已登记 2 新文件。
- [x] 两新文件零引 `../beads-game.js`、零同级互引、零运行时 `view/*`、零字面量 `cycle-skin`/`cycle-bead-style`。
- [x] 热路径零新增每帧分配，L2–L5 守住，零裸 hex。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 12 套件（含 `ui-golden` 15/15）全绿零漂移（12 files / 308 tests）
- [x] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/board-interaction-coordinator.ts.meta`（`K-255`）（编辑器重导入签发 2026-12-23 10:05，`ver 4.0.24` / `typescript`，uuid `d63edd36-eb94-4fd8-a05a-032050eb840c` 全库唯一，随本单入库）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/step-hint-coordinator.ts.meta`（`K-255`）（编辑器重导入签发 2026-12-23 10:05，uuid `e4f4805e-abb6-44aa-a010-b311232d4af2` 全库唯一，随本单入库）
