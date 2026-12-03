# Checklist: TODO-FLOW-05 · DEC-1 (2A+2C) 与 DEC-2 智能续选

> 关联：`production/specs/beads-flow-05-smart-cadence/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1151`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（首轮 3 件测试文件已于 blind review 追认补录；T-Fix 返工仅触 `beads-game.ts` / `play-page.ts` / `smart-cadence.test.ts` / `play-page.test.ts` + 镜像产物，均在白名单）
- [x] `SMART_AUTO_SELECT_DELAY_MS`、`TRAY_FULL_ALERT_MS`、`DIRECT_FILL_FLASH_MS`、`SMART_AUTO_SELECT_DEFAULT` 在 `motion.ts` 与 `systems-index.md §3` 完全一致
- [x] `hitTrayPanel`、`SmartSelectProposal`、`decideSmartAutoSelectAfterPlace`、`decideSmartAutoSelectAfterRetrieve` 签名与 `spec.md §3` 一致
- [x] `BeadsSettings.smartAutoSelect` 默认 `true`，缺字段旧档向后兼容，且未 bump `SAVE_VERSION`
- [x] `input-control.md` 已升 v2.17 同步 `2A/2C` 裁定；未触碰 `spec.md §5` 任何 Out of Scope 项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta` 文件
- [x] L2/L3：`packages/framework/src/**` 零改动，`games/beads/src/**` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与色板：`update` / `step` / `buildRenderModel` 热路径零不必要对象分配，未改动 `palette.ts` 也未新增裸 hex

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/smart-cadence.test.ts` 真实断言 `spec.md §6` 全部 8 个场景（`T-Fix-03` 已补 5 条边界/负向/渲染断言：部分收纳告警链 / colorWave 让位门 / 树③屏外负例 / 切比雪夫最近 hint / 微光点强化零漂移）
- [x] 未选中默认帧下 `trayFullAlertProgress === 0`、`hintRow === -1`，既有金样本与默认帧零漂移
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links` 与 `pnpm run check:tasks` 通过
- [x] `pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts` 与相关定向用例全绿
- [x] `pnpm run verify` 非短路门禁执行完毕（如存在既有基线 `SKIP`/`FAIL`，已核实与本单无关并逐项列出）

## 4. 框架镜像（Cocos）
- [x] 已执行 `pnpm run framework:sync`，`pnpm run framework:sync:check` 与 `pnpm run cocos:check` 通过

## 5. 收尾闭环（Neon 盲审 PASS 后执行）
- [x] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` 已将 `TODO-FLOW-05` 标为 `[x]`
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已更新 `WXG-T-1151` 完成状态与实测摘要（Neon 二轮盲审 PASS：`fd4707d6`，148 文件 2006 passed）
- [x] `pnpm run kb:sync -- --task=WXG-T-1151` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0；活跃条目 236）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
