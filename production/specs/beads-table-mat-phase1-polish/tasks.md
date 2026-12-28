# Tasks: beads-table-mat-phase1-polish (`WXG-T-1464`)

- [x] **T1**：升级 `games/beads/src/view/table-mat-surface.ts`（新增零分配 `drawDashedRect`；3 款付费垫局内边缘装饰改用 `skin.uiTint.woodFrameTint` 色源；`sakura-linen` 补亚麻虚线压边并放大角落小樱花至 `petalR = 5.8 * s`；`drawTableMatPosterStamp` 升级主题色双线方印；`drawTableMatPreviewSwatch` 同步三面同源且保 S6/K-186；整文件 466L ≤ 480L，`drawTableMatPreviewSwatch` 102L ≤ 120L）。
- [x] **T2**：更新 `games/beads/src/view/poster-view.ts` 两处画框外衬底色联动 `matSkin.tokens.panel`（暖纸零漂移，整文件 680L ≤ 680L）。
- [x] **T3**：执行 `pnpm run framework:sync` 同步 2 份 Cocos 镜像（`table-mat-surface.ts`、`poster-view.ts`）。
- [x] **T4**：更新 `games/beads/tests/table-mat-phase1-upgrade.test.ts` 与 `table-mat-phase1-closeout.test.ts` 补齐 P0+P1 新断言，并跑通全套自动化门禁（`typecheck` / `check:es5spread` / `framework:sync:check` / `check:tasks` / `check:links` / 4 套件 52/52+1skip）。
- [x] **T5**：刷新 Harness 4 款台面垫实帧对照图供用户目检，回填台账 `production/TASKS.md` 与 `production/TASKS-DETAIL.md`，仅暂存白名单文件并提交。
