# Acceptance Checklist: beads-table-mat-phase1-polish (`WXG-T-1464`)

## 1. 功能与视觉收口（对应 `spec.md §2–§3`）
- [x] **P0-A 局内边缘装饰提质**：3 款付费垫外缘装饰线改取 `skin.uiTint.woodFrameTint`（`alpha 0.20–0.24`）；`sakura-linen` 具备 `back: true` 亚麻虚线压边与放大后的角落小樱花（`petalR ≤ 5.8 * s`，严守外缘 ≤ 10%）；`warm-paper` 严格零新增图元。
- [x] **P0-B 装扮馆预览三面同源**：`drawTableMatPreviewSwatch` 同步使用主题色源与 `sakura-linen` 虚线内框；`allKnownSkins()` 全量 7 款满足 S6（零 `clip`/`unclip`/`blit`）与 K-186（`scale = 0.5 / 1` 命令数一致）。
- [x] **P1 海报双线主题方印与外衬联动**：`drawTableMatPosterStamp` 输出双线框 + `skin.uiTint.woodFrameTint` 印泥字色；`poster-view.ts` 5:4 分享卡与竖版预览弹窗外衬响应 `matSkin.tokens.panel`（`warm-paper` 零漂移）。

## 2. 红线与棘轮护栏
- [x] `table-mat-surface.ts` 466L ≤ 480L，`drawTableMatPreviewSwatch` 102L ≤ 120L，`poster-view.ts` 680L ≤ 680L。
- [x] 零裸 hex、零 `Math.random()`、零 `import 'cc'`、零 `.meta` 手改、零热路径临时分配。
- [x] 工作树隔离（K-045 / K-243）：仓内 16 份无关既有脏文件全程未修改、未暂存、未还原。

## 3. 自动化门禁
- [x] `pnpm run typecheck`
- [x] `pnpm run check:es5spread`
- [x] `pnpm run framework:sync:check`
- [x] `pnpm run check:tasks`
- [x] `pnpm --filter @wxgame/beads test -- tests/table-mat-phase1-upgrade.test.ts tests/table-mat-phase1-closeout.test.ts tests/table-mats.test.ts tests/skin-system.test.ts`（52 passed | 1 skipped；注：`poster-share.test.ts` 21/22，唯一红为 L201 既有关联珠面样式 `'facet-4-holeless'`/`'matte'` 存量债，与本单无关，按 K-243 如实披露）

## 4. 人工目检 `[R]`
- [ ] `[R]` 对照 Harness 最新实帧图与微信开发者工具 / 真机，确认 4 款对局桌面、装扮馆预览卡与 5:4 分享海报主题辨识度达标且不干扰拼豆读色。
