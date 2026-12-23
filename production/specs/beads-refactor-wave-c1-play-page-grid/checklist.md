# 自检清单：Wave C1 · `play-page.ts` 剥离棋盘绘制 `draw-grid.ts`（`WXG-T-1380`）

- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `view/play-page/{shared,draw-grid}.ts`（+ 镜像）及修改 `view/play-page.ts`（+ 镜像）、`tests/ux03-render-baseline.test.ts`（仅 L538–555）与本包 `tasks.md`/`checklist.md`。
- [x] 未顺手拆分 `drawHud` / `drawTray` / `drawPowerupBand`（一单仅 1 域）。
- [x] 未触碰、还原或暂存 `games/beads/package.json` 及既有未跟踪 `.meta`（`K-045` / `K-224`）。
- [x] 未手工创建/编辑任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）。

## 契约与铁律
- [x] `play-page/shared.ts` `<= 250` 行，零引 `../play-page.js` 与 `./draw-grid.js`；`draw-grid.ts` 零引 `../play-page.js`。
- [x] `drawPlayPage` 绘制调用序与 `drawGear` 导出不变。
- [x] 热路径零新增分配（scratch 全随迁）、零裸 hex、L3/L4 守住。
- [x] `ux03-render-baseline.test.ts` 仅切换 `drawGrid` 读取路径，断言强度未削弱。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0` 且零 `R-1-child-to-host`
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 5 套件（`play-page`、`ux03-render-baseline`、`ui-golden` 15/15、`bead-style-seal` 12/12、`vfx-theme-and-tray-skins`）全绿零漂移
- [x] `pnpm run verify` 27/27 PASS
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page.meta`（`K-255`）—— 已签发入库 `4de7d46bc`（uuid `6753cab8`，importer `directory`）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page/draw-grid.ts.meta`（`K-255`）—— 已签发入库 `4de7d46bc`（uuid `6cbf3ea9`，importer `typescript`）
- [x] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/play-page/shared.ts.meta`（`K-255`）—— 已签发入库 `4de7d46bc`（uuid `5eccb019`，importer `typescript`）
