# 《千面拼豆》GPU 光效 M3：全量 8 类事件接线、旧程序化特效退场与双主题装扮馆收口 Spec

- **Feature**: `beads-vfx-gpu-m3-full-cutover`
- **Task ID**: `WXG-T-1459`
- **Target**: `beads`
- **Base Commit**: `1d4d3bc00`
- **Prerequisite**: `WXG-T-1452`（M1）、`WXG-T-1456`（M2-0）、`WXG-T-1457`（M2-1/M2-2）全部已合入主干。
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（§3.1 / §7 / §8）
  - `production/specs/beads-vfx-gpu-m2-framework-split-and-particles/spec.md`（`WXG-T-1456`）
  - `production/specs/beads-vfx-gpu-m2-dual-themes/spec.md`（`WXG-T-1457`）

## 1. 目标与范围

1. **8 类 `vfx:emit` 事件全量接线**：在既有 `powerup-sweep`（`WXG-T-1455`）基础上，于玩法层（`FeedbackFx` + `core-systems-wiring.ts`）补齐其余 7 类只读零分配事件发射：`flight-start`、`flight-end`、`impact`、`combo`、`color-wave`、`iron-finale`、`victory-finale`。
2. **宿主坐标锚定与状态联动**：新增纯函数 `games/beads/src/view/vfx-event-coords.ts`（≤ 120L）将棋盘格/盘面矩形坐标原地换算为 Y-down 设计像素；`BeadsBootstrap.ts` 转发事件前增量同步 `vfxThemeId`、`reduceMotion`、`liveDesignHeight()` 并为 `gpuPowerupVfxActive` 增加 `tier > 0` 守卫。
3. **下线旧程序化矢量特效与多余 3 套主题配置**：
   - `games/beads/src/config/vfx-themes.ts` 收口为一期双主题 `classic`（经典原木）+ `window-sakura`（晴窗樱落），彻底移除旧 3 套主题配置（`warm-wood-origin`、`celadon-ripple`、`gold-stardust`）；
   - `games/beads/src/config/tuning/menu-shop-cat.ts` 的 `VFX_THEME_PRICES_COINS` 收口为仅保留 `'window-sakura': 500`；
   - 存量存档中的旧主题 ID（`warm-wood-origin` / `celadon-ripple` / `gold-stardust` / `starlight` / `celadon` / `neon`）经既有 `isRegisteredVfxThemeId` 与 `resolveActiveVfxThemeId` 无损回退至 `classic`；
   - `draw-grid/overlays-finale.ts` 清理 `WXG-T-1447` 旧多主题程序化矢量分支（`amber-bloom`/`sakura-petal`/`water-ripple`/`gold-glint` 与 `gold-stardust` 星尘窗），并在 `gpuPowerupVfxActive === true` 时对 2D 冲击环、烫熨热汽/星屑与通关礼花退让（默认 Canvas2D / T0 仍保轻量兜底）。

## 2. 硬边界

- ⛔ 禁止手改任何 `.scene` / `.prefab` / `.meta` 文件（`vfx-event-coords.ts.meta` 留 `[R]` 由 Cocos Creator 3.8.8 签发）。
- ⛔ 禁止触碰并发工作树脏文件（`K-045`：`flight-pool.ts`、`meta-save-schema.ts`、`draw-combo-vfx.ts`、`skins-geometry.ts`、`confirm-page.ts` 等）。
- ⛔ 禁止触碰 `WXG-T-1458` 专属文件（`powerup-vfx-coords.ts`、`powerup-gpu-fx.ts`、`vfx-theme-loader.ts`、`vfx-pool-runner.ts`）。
- ⛔ 严守零 `Math.random()`、热路径零分配（复用模块级 `VfxEmitEvent` 槽）、`games/beads/src/` 零 `cc` 导入、`framework:sync:check` / `typecheck` / `check:es5spread` 全绿。

## 3. 验收标准

- **AC-1**：8 类 `VfxEventKind` 均在真实玩法路径中触发 `vfx:emit`（单测覆盖 `flight-start`/`flight-end`/`impact`/`combo`/`color-wave`/`iron-finale`/`victory-finale` + 既有 `powerup-sweep`），且复用同一 `VfxEmitEvent` 实例（零分配）。
- **AC-2**：`registeredVfxThemes()` 严格返回 2 套主题 `['classic', 'window-sakura']`；`VFX_THEME_PRICES_COINS` 仅含 `'window-sakura': 500`；旧 ID（`warm-wood-origin`/`celadon-ripple`/`gold-stardust`/`starlight`/`celadon`/`neon`）在 `normalizeSettings` 与 `normalizeMetaSave` 中无损回退至 `classic`。
- **AC-3**：`overlays-finale.ts` 已下线旧 `WXG-T-1447` 多主题矢量分支；`gpuPowerupVfxActive === true` 时 `drawPlayPage` / `drawGrid` 抑制 2D 冲击环与通关礼花；`gpuPowerupVfxActive === false` 时默认经典态渲染与金样逐字节一致。
- **AC-4**：`BeadsBootstrap.ts` 同步 `vfxThemeId`/`reduceMotion`/`liveDesignHeight()` + `resolveGameplayVfxDesignCoords`，且 `gpuPowerupVfxActive` 含 `tier > 0` 守卫。
