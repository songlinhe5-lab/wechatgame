# 自检清单：Wave C3 · `view-model.ts` 剥离过关面板 `clear-panel.ts`（`WXG-T-1382`）

- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`
- **类型**：`pure-refactor`

## 白名单与范围
- [ ] 仅新增 `view/view-model/clear-panel.ts`（+ 镜像）及修改 `view/view-model.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [ ] 未拆分 `pause` / `buyConfirm` / `sprintSettle` / `fail` / `finish`（一单仅 1 面板）。
- [ ] 未修改任何测试文件、`games/beads/package.json` 及既有未跟踪 `.meta`（`K-045` / `K-224`）。
- [ ] 未手工创建/编辑任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）。

## 契约与铁律
- [ ] `view-model/clear-panel.ts` 零引 `../view-model.js`、零 `dialog-shell` import、零 `drawModalScrim`、零裸 hex。
- [ ] `view-model.ts` 继续 `export { CALM_SETTLE_HINT }`，外部调用方 100% 兼容。
- [ ] 热路径复用槽（`CLEAR_STAR_POINTS` / `CLEAR_SPARK_POINTS` / `CLEAR_BTN_BUF` / `CLEAR_EXTRA_BUF`）原样保留零新增分配。
- [ ] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [ ] `analyze-beads-arch.mjs --json`：`cycles.length === 0` 且零 `R-1-child-to-host`
- [ ] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [ ] 定向 6 套件（`view-model`、`dialog-template-play`、`artisan-orders`、`bead-style-settings`、`bead-style-pool`、`ui-golden` 15/15）全绿零漂移
- [ ] `pnpm run verify` 27/27 PASS
- [ ] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/view-model.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/view-model/clear-panel.ts.meta`（`K-255`）
