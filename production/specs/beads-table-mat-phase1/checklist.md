# WXG-T-1453 · 台面垫一期可感升级与海报双端差异化（验收核对清单）

## 1. 白名单与并发脏文件隔离（K-045 / K-243）
- [x] 本单改动严格限定在 `spec.md §4` 硬白名单（7 份 `src/` 文件 + 2 份 `tests/` 文件 + 7 份自动同步的 `cocos/` 镜像）
- [x] 未触碰、未清理、未暂存任何并发 WIP 脏文件（`skins-geometry.ts`、`menu-meta.ts`、`skins-dual-tab.test.ts`、`bead-styles/*` 等）
- [x] 未手改任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- [x] 未修改 `packages/framework/src/**`、`save-schema.ts`、`meta-save-schema.ts`、`systems-index.md §3`

## 2. 功能与契约验收（`spec.md §3 & §6`）
- [x] **S1**：`registeredSkins()` 精确返回一期 4 款（`warm-paper`, `cool-violet`, `sakura-linen`, `celadon-cloth`），均含合法 `tagline` 与 `posterStamp`（无二期加成字段预留）
- [x] **S1**：`skinById` / `skinLabel` 对 `walnut-light` / `winter-fleece` / `gingham-linen` 保持爷爷条款兼容；`allKnownSkins()` 全部 7 款通过 `S_hsv <= 0.12 && V >= 0.78`
- [x] **S2**：`warm-paper` 在对局桌面、5:4 分享卡、竖版预览弹窗均零新增图元、零印章（历史金样零漂移）
- [x] **S3**：`cool-violet`（四角 L 准星 + 边刻度）、`sakura-linen`（双细边 + 对角小樱花）、`celadon-cloth`（四角回纹）均落于外缘 ≤10% 安全区、alpha 0.10–0.24、全带 `back: true`
- [x] **S4**：`buildPosterRenderModel` 与 `drawPosterPreviewPage` 双端均同步绘制台面垫画芯与左下角 `posterStamp` 印章（`T-Fix-01` 已改用 `UI_FONT.badge` 14px + `≥76×24` 印章框），且与右下角火漆章 `memorialSeal` 零重叠
- [x] **S5**：`confirm-page.ts` 展示 `matSkin.tagline`（`content.y + h * 0.30`），字体经 `frameFont(geo, UI_FONT.cell)` 缩放（K-186）

## 3. 代码质量与工程红线（L2–L5 / R-7）
- [x] `table-mat-surface.ts` 312L（≤320L），零裸 hex、零 `Math.random()`、零 `import 'cc'`、零热路径临时对象/数组分配、仅用 `RenderModel` 12 条冻结命令
- [x] `wood-controls.ts` 净减 187 行（934L→747L，保留 `drawTableMatSurface` 重导出）；`poster-view.ts` 净减 5 行（685L→680L）；`confirm-page.ts` 388L（≤400L）；`table-mat-phase1-upgrade.test.ts` 258L（≤380L）
- [x] 零新增 `config/tuning.js` barrel 导入

## 4. 自动化门禁（执行端自验 + 盲审端复验）
- [x] 定向 vitest：`table-mat-phase1-upgrade` **10/10**、`table-mats` **14/14**、`skin-system` **20/20**（1 skipped）全绿；`poster-share` 21/22（L201 `facet-4-holeless` 属并发脏树 WIP，按 K-243 披露）
- [x] `node tools/scripts/sync-framework-to-cocos.mjs && pnpm run framework:sync:check` 通过（beads 129+298）
- [x] `pnpm run typecheck` 0 错
- [x] `pnpm run check:es5spread` 442 文件 0 错
- [x] `pnpm run check:arch` 维持基线 23 条（零本单新增违例）

## 5. 收口交接（规划/盲审端负责）
- [x] 二次盲审 PASS 后更新 `production/TASKS.md` 与 `production/TASKS-DETAIL.md`
- [x] 执行 `pnpm run check:tasks` 与 `node tools/scripts/kb-sync.mjs --task=WXG-T-1453`
