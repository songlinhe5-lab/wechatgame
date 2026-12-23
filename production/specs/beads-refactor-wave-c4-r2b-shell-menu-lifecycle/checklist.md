# 自检清单：Wave C4-R2b · `beads-shell.ts` 终拆菜单流与渐进过渡域（`WXG-T-1391`）

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **类型**：`pure-refactor`

## 白名单与范围
- [ ] 仅新增 `game/beads-shell/{menu-start-coordinator,menu-input-view-coordinator,progressive-transition-coordinator,shell-init-coordinator}.ts`（+ 4 份 `cocos` 镜像）、修改 `game/beads-shell.ts` 与 `meta-action-coordinator.ts`（仅 L41–42 去重）（+ 2 份 `cocos` 镜像）及本包 `tasks.md`/`checklist.md`。
- [ ] 未修改任何测试文件、`replay-coordinator.ts`、`gallery-daily-coordinator.ts`、`beads-game.ts`、`meta-state.ts` 或工作区既有脏文件（`K-045` / `K-255`）。

## 契约与铁律
- [ ] `beads-shell.ts <= 1,750L`、`menu-start <= 460L`、`menu-input-view <= 480L`、`progressive-transition <= 450L`、`shell-init <= 430L`。
- [ ] `meta-action-coordinator.ts` 已去除 L41–42 重复声明行（`WXG-T-1387` P2-1 闭合）。
- [ ] 保留 `PhaseRouteBinder` / 唯一 `buildMetaView(` / 唯一 `renderPlayPage(` / `_uiRoot.draw` / `btn.slot` / 唯一 `applySettingsAction(` / 白盒转发与字段。
- [ ] 全部 7 个协调器零引 `../beads-shell.js`、零同级互引、零 `.sort(`、零 RNG、零裸 hex、零禁词 `cycle-skin`/`cycle-bead-style`。

## 验证与证据
- [ ] `analyze-beads-arch.mjs --json`：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引
- [ ] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [ ] 定向 13 套件（含 `ui-golden` 15/15）全绿零漂移
- [ ] `pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL
- [ ] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/menu-start-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/menu-input-view-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/progressive-transition-coordinator.ts.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-shell/shell-init-coordinator.ts.meta`（`K-255`）
