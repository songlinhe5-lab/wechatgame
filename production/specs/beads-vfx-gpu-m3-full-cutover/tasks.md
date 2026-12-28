# WXG-T-1459 施工任务清单（M3 全事件接线与旧轨退场）

- [x] **T1**：`games/beads/src/config/vfx-events.ts` 新增原地零分配 `fillGameplayVfxEvent` 辅助函数。
- [x] **T2**：`games/beads/src/config/vfx-themes.ts` 与 `games/beads/src/config/tuning/menu-shop-cat.ts` 收口为一期双主题（`classic` / `window-sakura`），移除旧 3 套主题配置与定价。
- [x] **T3**：`games/beads/src/game/beads-game/feedback-fx.ts` 与 `core-systems-wiring.ts` 接入 `emitVfx` 回调，补齐其余 7 类 `vfx:emit` 事件发射（`flight-start`、`flight-end`、`impact`、`combo`、`color-wave`、`iron-finale`、`victory-finale`）。
- [x] **T4**：新增纯函数 `games/beads/src/view/vfx-event-coords.ts`（≤ 120L），实现非道具类 7 种事件的格坐标/盘面矩形 → Y-down 设计像素原地换算。
- [x] **T5**：`overlays-finale.ts` 下线 `WXG-T-1447` 旧多主题程序化矢量分支；`play-page.ts` / `draw-grid.ts` / `overlays-finale.ts` 接入 `gpuPowerupVfxActive` 退让门抑制 2D 冲击环、烫熨星屑与通关礼花；`theme-cards.ts` 清理已下线旧主题分支。
- [x] **T6**：`BeadsBootstrap.ts` 转发 `vfx:emit` 前同步 `vfxThemeId` / `reduceMotion` / `liveDesignHeight()` + `resolveGameplayVfxDesignCoords`，并为 `gpuPowerupVfxActive` 增加 `tier > 0` 守卫。
- [x] **T7**：同步 `pnpm run framework:sync`，更新既有 2 份旧 5 主题单测（`vfx-theme-and-tray-skins.test.ts` / `vfx-theme-phase1-effects.test.ts`）并新增 `games/beads/tests/vfx-m3-full-cutover.test.ts`，M3 核心门禁跑绿。
