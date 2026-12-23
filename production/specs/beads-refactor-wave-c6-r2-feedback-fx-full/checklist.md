# 自检清单：Wave C6-R2 · `feedback-fx.ts` 全量深拆三表现池（`WXG-T-1394`）

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `game/beads-game/feedback-fx/{wave-celebration-fx,combo-impact-pool,powerup-locate-fx}.ts`（+ 3 份 `cocos` 镜像）及修改 `game/beads-game/feedback-fx.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、`flight-pool.ts`、`beads-game.ts`、`view-model.ts`（`K-255`）。

## 契约与铁律
- [x] `feedback-fx.ts <= 850L`、`wave-celebration-fx <= 420L`、`combo-impact-pool <= 480L`、`powerup-locate-fx <= 380L`。
- [x] 4 个子模块（含 `flight-pool.ts`）零引 `../feedback-fx.js` / `../../beads-game.js`、彼此零同级互引、零运行时 `view/*`。
- [x] 保留 `systems/combo-vfx.ts` 运行时边、`writeSnapshot(s: SnapshotFx)` 与全部白盒探针（`_flights`/`_host`/`_waveElapsedMs`/`_colorWaveElapsedMs`/`_colorWavePendingIdx`/`_deselectDrop*`/`_endgameAudioOffset`）。
- [x] 定长池构造期预分配，热路径零每帧新增分配，零裸 hex，L2–L5 守住。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 10 套件（含 `ui-golden` 15/15）全绿零漂移
- [x] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/wave-celebration-fx.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/combo-impact-pool.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/powerup-locate-fx.ts.meta`（`K-255`）
