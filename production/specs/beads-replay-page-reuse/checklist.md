# Checklist — `beads-replay-page-reuse`（`WXG-T-1342`）

## 契约与白名单
- [ ] 所有改动均位于 `spec.md §4` 允许修改白名单内
- [ ] 未新增任何 PNG/JPG 切图资产（零新切图）
- [ ] 未触碰 `games/beads/tests/fixtures/wxg-t-298-ui-golden.json`
- [ ] 未触碰任何 `.scene` / `.prefab` / `.meta`（L1）
- [ ] 未触碰 `packages/framework/src/core/**`（L2）
- [ ] `games/*/src` 未新增 `import 'cc'`（L3）
- [ ] 未引入 `Math.random()`（L4）
- [ ] 视图层保持零状态、只读 `snapshot`（L5）

## 功能与视觉核对
- [ ] 移除 `REPLAY_COVER_TOP/BOTTOM` 硬遮罩覆盖法
- [ ] `buildBeadsView` / `drawPlayPage` 默认路径（未传 `replayMode`）零改动
- [ ] `replayMode: true` 跳过 `drawHud` / `drawPowerupBand` / `drawExpandButton` / `drawCameraNavigation` / `drawLevelEnterCurtain` / `shakeS`
- [ ] 顶栏左退出、中状态牌、下镂空关标与底部传输带均复用暖木资源（`btnCircle` / `hudTimerWood` / `drawHollowOutlinedText` / `WOOD_CONTROL_INK`）
- [ ] 长屏/刘海/胶囊/底部安全区（`hudDy` / `safeTop` / `capsuleBottom` / `safeBottom`）绘制与命中严格同源
- [ ] 进度条含圆形滑块且支持点击 + 拖动 seek，淡出吞输入
- [ ] `drawReplayEndBar` 原样保留未回归
- [ ] 零新增裸 hex 色值

## 自动化验证
- [ ] `pnpm --filter @wxgame/beads exec vitest run tests/replay-page.test.ts` PASS
- [ ] `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts` PASS（13/13）
- [ ] `pnpm run typecheck` PASS
- [ ] `pnpm run verify` PASS
- [ ] 完成后 `git commit` + `git push` 并回传工具调用报告表
