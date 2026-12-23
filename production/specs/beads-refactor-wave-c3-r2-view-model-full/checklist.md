# 自检清单：Wave C3-R2 · `view-model.ts` 全量深拆剩余面板（`WXG-T-1395`）

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `view/view-model/{pause-panel,sprint-settle,finish-screen}.ts`（+ 3 份 `cocos` 镜像）及修改 `view/view-model.ts`（+ 镜像）与本包 `tasks.md`/`checklist.md`。
- [x] 未修改任何测试文件、`clear-panel.ts`、`beads-game.ts`、`feedback-fx.ts`（`K-255`）。

## 契约与铁律
- [x] `view-model.ts <= 400L`、`pause-panel <= 320L`、`sprint-settle <= 200L`、`finish-screen <= 240L`。
- [x] 4 子模块（含 `clear-panel.ts`）零引 `../view-model.js`、彼此零同级互引、零 `dialog-shell`、零 `drawModalScrim`/`drawModalFrame`、零裸 hex、零禁词。
- [x] `view-model.ts` 保留 `buy-confirm`（`'buy:scrim'`、`snap.buyConfirmPrice > 0`）、`fail-panel`、`banners`、`entry-helpers` 及全部公开 re-export。
- [x] 热路径复用槽全随迁，L2–L5 守住。

## 验证与证据
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [x] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [x] 定向 10 套件（`ui-golden` 15/15、`bead-style-seal` 12/12）逐字节零漂移全绿
- [x] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/view-model/pause-panel.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/view-model/sprint-settle.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/view/view-model/finish-screen.ts.meta`（`K-255`）
