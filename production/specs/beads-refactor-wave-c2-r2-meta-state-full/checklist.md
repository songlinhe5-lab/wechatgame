# 自检清单：Wave C2-R2 · `meta-state.ts` 全量深拆四业务域（`WXG-T-1392`）

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/meta-state/{shop-cat,stamps-daily-prep,daily-ads,shop-inventory}.ts`（+ 4 份 `cocos` 镜像）及修改 `game/meta-state.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、`stamina-economy.ts`、`meta-save-schema.ts`、`beads-game.ts`、`beads-shell.ts` 或工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [x] `meta-state.ts <= 650L`、`shop-cat <= 290L`、`stamps-daily-prep <= 360L`、`daily-ads <= 210L`、`shop-inventory <= 450L`。（实测 466 / 290 / 356 / 196 / 443）
- [x] 5 个子模块（含 `stamina-economy.ts`）零引 `../meta-state.js`、零引 `SaveManager`、彼此零同级互引。
- [x] 保留全部公开导出（`ShopCatController*`、`dateKey`、`ClearCoinGrant`、`MetaState` 等）与 `get _anchor()` 白盒探针；`reloadFromStorage()`/`applyMergedMeta()` 统一水合 5 控制器。（仓内无 `reloadFromStorage`，构造期装载即首次水合，等价保留）
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()`），零裸 hex。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 10 套件全绿（273/273）
- [x] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/meta-state/shop-cat.ts.meta`（`K-255`，上机确认 2026-12-23）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/meta-state/stamps-daily-prep.ts.meta`（`K-255`，上机确认 2026-12-23）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/meta-state/daily-ads.ts.meta`（`K-255`，上机确认 2026-12-23）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/meta-state/shop-inventory.ts.meta`（`K-255`，上机确认 2026-12-23）
