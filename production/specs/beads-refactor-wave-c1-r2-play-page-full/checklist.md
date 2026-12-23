# 自检清单：Wave C1-R2 · `play-page.ts` 全量深拆四渲染域（`WXG-T-1388`）

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `view/play-page/{draw-hud,draw-tray,draw-combo-vfx,draw-powerup-band}.ts`（+ 4 份 `cocos` 镜像）、修改 `view/play-page.ts` 与 `view/play-page/shared.ts`（+ 2 份 `cocos` 镜像）、`tests/ux03-render-baseline.test.ts`（仅 L538–560）与本包 `tasks.md`/`checklist.md`。
- [x] 未改动 `draw-grid.ts`、其余测试文件、`beads-game.ts` / `beads-shell.ts`、工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [x] `play-page.ts <= 480L`、`shared.ts <= 330L`、`draw-hud.ts <= 650L`、`draw-tray.ts <= 700L`、`draw-combo-vfx.ts <= 820L`、`draw-powerup-band.ts <= 520L`。
- [x] 5 个 `draw-*.ts` 均零引 `../play-page.js`、彼此零同级互引；`shared.ts` 零引宿主与 `draw-*.ts`。
- [x] `play-page.ts` 保留 exact 6 条调用序、`export function drawGear(` 函数声明包装及 `hudTimerCy`/`drawHollowOutlinedText` 透传。
- [x] 全量 scratch 随迁热路径零每帧分配；零裸 hex、零 `starsTotal`、L3/L4 守住。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 8 套件（`ui-golden` 15/15、`bead-style-seal` 12/12）逐字节零漂移全绿
- [ ] `pnpm run verify` 27/27 PASS（实跑 28 项：26 PASS + 1 WARN `check:split-candidates`（观察项）+ 1 FAIL `selftest:fast → check:secrets:selftest`：沙箱拦截 `/var/folders/.../T/.../dropped.key` 写入 exit 1，非代码改动所致，待沙箱外重跑）
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page/draw-hud.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page/draw-tray.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page/draw-combo-vfx.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page/draw-powerup-band.ts.meta`（`K-255`）
