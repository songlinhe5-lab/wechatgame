# 自检清单：Wave C6 · `feedback-fx.ts` 剥离飞行与批量落座池 `flight-pool.ts`（`WXG-T-1385`）

- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-game/feedback-fx/flight-pool.ts`（+ 镜像）及修改 `game/beads-game/feedback-fx.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未拆分 `combo` / `wave` / `cue` / `impact` / `powerupFx`（一单仅 1 域）。
- [x] 未修改任何测试文件、未触碰既有 7 份未跟踪 `.meta`（`K-045` / `K-255`）。

## 契约与铁律
- [x] `flight-pool.ts` 行数 `<= 550`，零引 `../feedback-fx.js` 与 `../../beads-game.js`。（实测 512L）
- [x] `FeedbackFx` 保留 `get _flights()` 白盒探针、`writeSnapshot(s: SnapshotFx)` 与 `systems/combo-vfx.ts` 运行时边。（另保留 `_groupLandFx`/`_trayLandFx`/`_placeScaleBase`/`_placeBatchAtMs`/`_activeBatchId`/`_batchOpenForGroup`/`_batchOpenForFlight` 共 8 个只读探针；因 `snapshot-shards` 完备性门为对 `writeSnapshot` 体的文本扫描，飞行/落座系 `s.* =` 写出语句按契约红线留在宿主体内，pool 只供状态读取）
- [x] `FlightSlot` 池构造期预分配，热路径零新增分配，满池回收与即时落座退化逻辑 100% 等价。
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0` 且零 `R-1-child-to-host`
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 6 套件（`snapshot-shards`、`flow-audit-regressions`、`group-land-fx`、`game-view-decoupling`、`scene-vfx`、`ui-golden` 15/15）全绿零漂移（94/94）
- [x] `pnpm run verify` 27/27 PASS
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/flight-pool.ts.meta`（`K-255`）
