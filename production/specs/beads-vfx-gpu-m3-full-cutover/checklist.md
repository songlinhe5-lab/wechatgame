# WXG-T-1459 验收清单（M3 全事件接线与旧轨退场）

## 自动门禁
- [x] `pnpm run framework:sync:check` 通过
- [x] `pnpm run typecheck` 全仓通过
- [x] `pnpm run check:es5spread` 通过
- [x] `vitest` 覆盖 M3 与光效基线 7 套件 46/46 全绿（`vfx-m3-full-cutover`、`vfx-theme-phase1-effects`、`vfx-gpu-foundation-static`、`powerup-gpu-vfx-events`、`powerup-v2-aiming-and-smart-vfx`、`vfx-dual-themes-static`、`vfx-quality-governor`；注：`vfx-theme-manifest` 仅 1 项受并发会话在改 `vfx-theme-loader.ts` 超 280L 影响，按 K-045 未暂存）
- [x] `pnpm run check:tasks` 通过

## [R] 人工 / 编辑器验收
- [x] `[R]` Cocos Creator 3.8.8 导入签发 `games/beads/cocos/assets/scripts/game/view/vfx-event-coords.ts.meta`
- [ ] `[R]` 真机 / 微信开发者工具实测对局内 8 类光效事件触发、双主题装扮馆 2 卡切换与 60fps 稳帧
