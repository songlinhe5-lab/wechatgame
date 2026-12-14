# Checklist: 阶段 2 第二单——「一气呵成」连击进结算展示与印章事件钩子

> 关联：`production/specs/beads-phase2-combo-clear-display/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1230`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，未触碰 `ctx/savings-baseline.json` 与并发脏件）
- [x] `clearComboLabel`、`CLEAR_COMBO_MIN_TIER/TIER2_PREFIX/TIER3_PREFIX`、`BeadsGame.maxPlaceCombo`、`BeadsEvents['level:cleared'].maxCombo/maxComboTier`、`CrashSnapshot.maxPlaceCombo`、`BeadsSnapshot.clearMaxCombo` 签名与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`systems-index.md`、`save-schema.ts`、`meta-save-schema.ts`、`play-page.ts`、`tuning/menu.ts` 均零改动）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态；`clearMaxCombo` 仅进 `PANEL_SHARD_FIELDS`
- [x] 热路径零分配：快照投影原地写入、结算绘制走既有 `GOLD_ACCENT` / `TEXT_SHADOW_DARK` 与 `frame*` 换算（K-186），无裸 hex 与无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] `tests/combo-clear-display.test.ts` 覆盖全部 Scenario 1–5（纯函数边界、真输入链断连保峰与 `level:cleared` 钩子、四态排他优先级、E2 大字号 + opening 缩放 K-186、崩溃恢复保值与老快照降级、续时同局保值），未削弱既有断言
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [x] 定向 `vitest` 与 `tests/ui-golden.test.ts` 全绿（11 态中仅 `clear` 态 `+1 text`，其余 10 态零漂移）
- [x] `pnpm run verify` 全量门禁通过（如实披露 PASS/WARN/SKIP/FAIL，禁止把 SKIP 报 PASS）—— 本批实测 **PASS 24 / WARN 0 / SKIP 0 / FAIL 1**：唯一红项 `check:cocos-mask` = **存量红**（BD-61 型 4 纹理「源改过未 reimport」：`detail/ui_tray_inner_9s` / `ui_powerup_card_9s` / `ui_hud_timer_wood` / `ui_hud_timer_urgent`；本批 diff 零纹理 / 零构建产物，K-243 只报不修，重建须 Cocos 编辑器出包）；`selftest:fast` 的 `ctx:check` 红项系上批 K-265/K-266 提交遗留索引过期，已随本批 `ctx:build` 收敛

## 4. 视觉基线与 Cocos 镜像
- [x] `docs/architecture/ui-architecture-beads.md` §12 已先新增日期戳登记行，且与干净隔离树官采重抓的 `wxg-t-298-ui-golden.json` 同笔提交通过 `check-golden-registration --staged`
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 2.6）与 `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md`（回填 `WXG-T-1230`）已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1230` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 规划/盲审端复核记录（2026-12-14，Antigravity / Neon）
- **一轮盲审**（`d8d87bc3..0e662849`，合并 `4ae99886`）：裁定 **`PASS（零 P0 / 零 P1 / 零 P2）`**。
  - 白名单硬核验：25 件全部命中 `spec.md §4`（9 份 beads 源码 + 9 份对应 Cocos 镜像 + 1 份专项测试 + `ui-architecture-beads.md` §12 日期戳登记行 + `wxg-t-298-ui-golden.json` 仅 `clear` 1 态 `total 499→500 / text 21→22`，余 10 态零漂移 + `tasks/checklist` + pre-commit `ctx` 产物）；零 `.meta`/L0/§3/存档/`play-page`/`ctx/savings-baseline.json` 越界改动。
  - 逐行复核：`clearComboLabel` 复用 `tierForStreak`（零魔法阈值、非有限数守卫）、`_maxPlaceCombo` 断连保留/续时保留/换关与开冲刺归零、`CrashSnapshot` 可选保值不升 `CRASH_VERSION`、`clearMaxCombo` 仅进 `PANEL_SHARD_FIELDS` 守 D6、`drawClearContent` 三级排他与 K-186 换算全部吻合契约。
  - 实测门禁：定向 11 套件 **162/162**（含 `combo-clear-display.test.ts` **9/9**、`ui-golden.test.ts` **13/13**、`daily-challenge` 27/27、`zen-mode` 8/8）、`framework:sync:check` OK、`check:frozen-values` OK、`pnpm run verify` **26/26 PASS | 0 WARN | 0 SKIP | 0 FAIL**；`kb:sync --task=WXG-T-1230` 新增 0 / 修改 0 / 激活 0 / 归档 0。
