# Beads Phase 0B — Hint Clarity & Urgent Visual UI/UE Spec

> [!CAUTION]
> ⛔ **本交接单（`WXG-T-1347`）已于 2026-12-20 取消作废，禁止任何执行端 IDE 施工。**  
> 原因：按 v3 总蓝图深度 Review，需补齐倒计时告急 `+2s` 迟滞防抖、E1–E3 基础提示增强及 `rank-panel.ts` 旧文案订正。请等待风险前置单 **`WXG-T-1348`** 完结后，按替代新单 **`WXG-T-1350`**（新 0B）施工。

- **Feature**: `beads-phase0-hint-urgent-ui`
- **Task ID**: `WXG-T-1347`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（0 期 · 包 0B UI/UE 视觉与动效，与 WXG-T-1346 0A 白名单零交集并行）`
- **Base Commit**: `924f8b42dd1eaac96cc830b0406660fb77a9f513`
- **Authoritative Sources**:
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（§2–§3、§6 V1–V8）
  - `games/beads/design/gdd/systems-index.md §3.8`（无真位移震屏、闪烁 ≤ 3Hz；**本单零修改 §3**，视觉告急分界沿 `TIMER_CALM_FRAC` 表现层判例）
  - `games/beads/src/view/palette.ts`（`palette.panel`、`palette.danger`、`palette.hintBlue`，禁新增裸 hex）
  - `games/beads/src/view/bead-outline.ts`（既有 `back: true` 剪影轮廓缓存通道）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge` 活跃教训：`K-012`、`K-045`、`K-046`、`K-052`、`K-243`

## 1. Why

现役对局内存在三处显著的视觉感知盲区：① 倒计时告急仅靠顶栏红木牌，玩家视线锁在中部盘面时极易漏看；② `locatePulse` 收拢圆环为单层细线，在彩珠密集区易被淹没；③ 挡路豆四角折线仅 2px 无底衬，难以读出「先腾洞」。本包在不改动 `§3` 音频 `TIMER_URGENT_T = 10` 及不依赖 0A 逻辑的前提下，独立交付全部 0 期 UI/UE 清晰度升级与 Harness 对比探针。

## 2. What Changes

- **修改** `games/beads/src/config/tuning/motion.ts`：新增表现层动态视觉告急阈值常量与纯函数 `visualUrgentThresholdSec`、零分配闹钟单拍缩放/轻摆标量函数 `urgentClockScale` / `urgentClockAngleRad`、定位脉冲与挡路豆白衬线宽常量。
- **修改** `games/beads/src/view/bead-outline.ts`：保持既有 `drawBoardOutline` 默认行为逐字节不变；新增 `drawBoardUrgentOutline`，复用 `_boardCache` 几何走 `back: true` 底图通道叠加珊瑚红警示呼吸轮廓（珠面零覆盖、热路径零分配）。
- **修改** `games/beads/src/view/play-page.ts`：
  - 新增 dev-only 覆写钩子 `setHintUiDebugOverrides` / `resetHintUiDebugOverrides`（Cocos 生产构建永不调用）；
  - 闲置环/落子环优先读 `snap.hintStyleTier`（兼容 0A 合入前后，回落 `HINT_STYLE_TIER`）；
  - `locatePulse` 收拢圆环补暖白外衬（`palette.panel`）；
  - 挡路豆四角折线加粗至 `3px` 并补暖白底衬；
  - 视觉告急态（`clamp(10%, 10s, 20s)`，禅意永不触发）渲染：盘面剪影外轮廓 1Hz 珊瑚红呼吸 + 放大态（`snap.panoramaMode`）屏幕左右极轻软红边缘兜底 + 顶栏闹钟图标每秒单拍 `1.0→1.14→1.0` 放大与 `±10°` 钟摆轻晃（300ms 停稳，零位移震屏）。
- **修改** `dev/harness/main.ts`：解析 `?hintTier=A|B` 与 `?forceUrgent=1`（仅 dev 页面）。
- **新增** `games/beads/tests/phase0-hint-urgent-ui.test.ts`。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/config/tuning/motion.ts`

```ts
/** [2026-12-20 0期包0B] 视觉告急阈值（表现层，同 TIMER_CALM_FRAC 判例不进 §3；音频仍守 §3 TIMER_URGENT_T=10）。 */
export const URGENT_VISUAL_FRAC = 0.10;
export const URGENT_VISUAL_MIN_S = 10;
export const URGENT_VISUAL_MAX_S = 20;

export const URGENT_OUTLINE_PERIOD_MS = 1000; // 1Hz（≤ 3Hz 红线）
export const URGENT_OUTLINE_ALPHA_MIN = 0.25;
export const URGENT_OUTLINE_ALPHA_MAX = 0.72;
export const URGENT_OUTLINE_ALPHA_STATIC = 0.65;
export const URGENT_OUTLINE_HALO_EXTRA_W = 4;

export const URGENT_EDGE_GLOW_ALPHA_MIN = 0.10;
export const URGENT_EDGE_GLOW_ALPHA_MAX = 0.24;
export const URGENT_EDGE_GLOW_ALPHA_STATIC = 0.20;
export const URGENT_EDGE_GLOW_WIDTH = 28;

export const URGENT_CLOCK_BEAT_MS = 300;
export const URGENT_CLOCK_SCALE_PEAK = 1.14;
export const URGENT_CLOCK_SCALE_STATIC = 1.08;
export const URGENT_CLOCK_SWING_RAD = (10 * Math.PI) / 180;

export const LOCATE_PULSE_HALO_LINEWIDTH = 5.5;
export const LOCATE_PULSE_MAIN_LINEWIDTH = 3;
export const LOCATE_PULSE_HALO_ALPHA_SCALE = 0.72;

export const FOCUS_BLOCK_CORNER_LINEWIDTH = 3;
export const FOCUS_BLOCK_HALO_LINEWIDTH = 5.5;
export const FOCUS_BLOCK_HALO_ALPHA_SCALE = 0.65;

export function visualUrgentThresholdSec(timeTotal: number): number;
export function urgentClockScale(pulseClockMs: number, reduceMotion: boolean): number;
export function urgentClockAngleRad(pulseClockMs: number, reduceMotion: boolean): number;
```

- `visualUrgentThresholdSec(timeTotal)`：`!Number.isFinite(timeTotal) || timeTotal <= 0` ⇒ `URGENT_VISUAL_MIN_S`；否则 `Math.max(URGENT_VISUAL_MIN_S, Math.min(URGENT_VISUAL_MAX_S, Math.round(timeTotal * URGENT_VISUAL_FRAC)))`。
- `urgentClockScale` / `urgentClockAngleRad`（**双标量纯函数，零对象分配**）：
  - `reduceMotion === true` ⇒ 恒返回 `URGENT_CLOCK_SCALE_STATIC`（`1.08`）与 `0`；
  - 否则取 1000ms 周期内相位 `t = ((pulseClockMs % 1000) + 1000) % 1000`：若 `t < URGENT_CLOCK_BEAT_MS`，令 `p = t / URGENT_CLOCK_BEAT_MS`，`scale = 1 + (URGENT_CLOCK_SCALE_PEAK - 1) * Math.sin(p * Math.PI)`、`angleRad = URGENT_CLOCK_SWING_RAD * (1 - p) * Math.sin(p * Math.PI * 2)`；其余 700ms 恒返回 `1` 与 `0`。

### 3.2 `games/beads/src/view/bead-outline.ts`

- 保留 `drawBoardOutline(builder, snap, color)` 原样零变化。
- 新增 `export function drawBoardUrgentOutline(builder: RenderModelBuilder, snap: BeadsSnapshot, dangerColor: string, alpha: number): void`：复用 `_boardCache`（若缓存未命中先构建，与 `drawBoardOutline` 同源形状），逐条 `polygon` 打 `back: true`（底图通道，绝不覆盖珠面），`fill: dangerColor`、`alpha`（循环外预建 `paint` 对象或传 `withAlpha(dangerColor, alpha)`，热路径零分配）。如需外扩软红晕，可基于 `shapes` 描边或同步叠加微弱底晕，但不得越界覆盖珠面。

### 3.3 `games/beads/src/view/play-page.ts`

- 新增 dev-only 钩子（Cocos 生产永不调用，判例同 `setShowSafeGuides`）：
  ```ts
  export interface HintUiDebugOverrides {
    readonly hintTier?: HintStyleTier | null;
    readonly forceUrgent?: boolean;
  }
  export function setHintUiDebugOverrides(opts: HintUiDebugOverrides): void;
  export function resetHintUiDebugOverrides(): void;
  ```
- **档位读取兼容门**：`const effectiveHintTier = _dbgHintTier ?? (snap as { readonly hintStyleTier?: HintStyleTier }).hintStyleTier ?? HINT_STYLE_TIER;`（0A 合入前读 `HINT_STYLE_TIER`，0A 合入后自动消费 `snap.hintStyleTier`）。
- **视觉告急判定**：`const visualUrgent = snap.mode !== 'zen' && snap.phase === 'playing' && (_dbgForceUrgent || (snap.remaining > 0 && snap.remaining <= visualUrgentThresholdSec(snap.timeTotal)));`。
- **HUD 闹钟**：`visualUrgent` 时按 `urgentClockScale` 缩放 `iconR` 并绕 `(icx, timerCy)` 以 `urgentClockAngleRad` 旋转表针（若需同步旋转时钟外圈/指针均围绕图标自身圆心，**零位移抖动**）；**常态及 `snap.urgent === false && !visualUrgent` 帧零新增命令**。
- **盘面剪影红边**：紧接 `drawBoardOutline(builder, snap, palette.shadowInk)` 后，当 `!hideBoard && boardScale <= 1 && visualUrgent` 时调用 `drawBoardUrgentOutline(builder, snap, palette.danger, urgentOutlineA)`。
- **放大态屏幕边缘微光兜底**：当 `visualUrgent && snap.panoramaMode` 时，在 `x = 0` 与 `x = DESIGN_W - URGENT_EDGE_GLOW_WIDTH`（纵向 `PUZZLE_BAND.yMin..PUZZLE_BAND.yMax`）绘制两条极轻软红边缘带（`fill: withAlpha(palette.danger, edgeA)`，不遮挡顶栏与托盘）。
- **`locatePulse` 暖白外衬**：先画 `builder.circle(lx, ly, pr, { stroke: withAlpha(palette.panel, pa * LOCATE_PULSE_HALO_ALPHA_SCALE), lineWidth: LOCATE_PULSE_HALO_LINEWIDTH })`，再画蓝主环（`lineWidth: LOCATE_PULSE_MAIN_LINEWIDTH`）。
- **挡路豆四角**：先以 `withAlpha(palette.panel, blockRingA * FOCUS_BLOCK_HALO_ALPHA_SCALE)` + `FOCUS_BLOCK_HALO_LINEWIDTH` 画暖白底衬角线，再以 `focusInk` + `FOCUS_BLOCK_CORNER_LINEWIDTH`（3px）画主色角线。

### 3.4 `dev/harness/main.ts`

- 仅在 `isBeads && !isDialogPreview` 分支下解析 URL 参数：
  - `?hintTier=A` 或 `?hintTier=B` → `setHintUiDebugOverrides({ hintTier })`；
  - `?forceUrgent=1` → `setHintUiDebugOverrides({ forceUrgent: true })`（同时支持二者组合）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/phase0-hint-urgent-ui.test.ts`

### 允许修改
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/view/bead-outline.ts`
- `games/beads/src/view/play-page.ts`
- `dev/harness/main.ts`
- `production/specs/beads-phase0-hint-urgent-ui/tasks.md`
- `production/specs/beads-phase0-hint-urgent-ui/checklist.md`
- 上述源码对应的 Cocos 镜像文件（仅由 `pnpm run framework:sync` 生成）

### 明确禁止触碰
- ⛔ `games/beads/src/systems/**`、`games/beads/src/game/**`（归并行包 0A `WXG-T-1346`）
- ⛔ `games/beads/design/gdd/systems-index.md`（零修改 §3 `TIMER_URGENT_T = 10`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/breakout/**`、`packages/framework/src/core/**`、预存未提交的 `games/beads/package.json` 与 `detail-tips.ts.meta`

## 5. Out of Scope（明确不做）

- ❌ `FlowModifier` 修饰器管线、匠艺阶 `2/5/9/12/15+` 数值表、`MetaState`/`BeadsGame` 改动（归 0A 与 1 期）
- ❌ 修订音频心跳阈值 `TIMER_URGENT_T = 10` 或 `timer.ts`
- ❌ 重抓金样（默认非告急、无脉冲、无挡路豆帧必须零新增命令，`ui-golden` 13/13 零漂移）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 动态视觉告急阈值边界
- **WHEN** 调用 `visualUrgentThresholdSec(timeTotal)`，入参依次为 `40 / 60 / 100 / 150 / 300 / 0 / NaN`
- **THEN** 返回值依次为 `10 / 10 / 10 / 15 / 20 / 10 / 10`。

### Scenario 2: 默认非告急帧零回归
- **WHEN** `remaining > visualUrgentThresholdSec(timeTotal)` 且未设 `forceUrgent`、无 `locatePulse`、无挡路豆
- **THEN** 不发出告急外轮廓 `polygon`、不发出屏幕边缘红带、闹钟保持 `scale = 1 / angle = 0`，`ui-golden` 13/13 零漂移。

### Scenario 3: 告急外轮廓、放大边晕与闹钟单拍轻摆
- **WHEN** `mode === 'normal'`、`phase === 'playing'`、`remaining = 12`、`timeTotal = 150`（阈值 15s）
- **THEN** 发出 `back: true` + `palette.danger` 剪影外轮廓 `polygon`；`pulseClock = 150ms` 时闹钟 `scale ≈ 1.14` 且 `angleRad !== 0`，`pulseClock = 500ms` 时归位 `scale === 1 / angleRad === 0`；当 `panoramaMode === true` 时左右各绘制 1 条宽 `28` 的软红边缘带；将 `remaining` 调回 `16` 时上述告急图元立即全部消失。

### Scenario 4: 禅意模式绝对静音/无红边
- **WHEN** `mode === 'zen'`，即便 `remaining = 5` 或调用 `setHintUiDebugOverrides({ forceUrgent: true })`
- **THEN** 不绘制告急外轮廓、不绘制屏幕边晕、闹钟不摇晃。

### Scenario 5: 定位脉冲与挡路豆暖白底衬
- **WHEN** `locatePulseProgress > 0` 或 `blockCueOn === true`
- **THEN** 定位脉冲依次发出 `palette.panel` 白衬圆（线宽 `5.5`）与 `palette.hintBlue` 主圆（线宽 `3`）；挡路豆依次发出 `palette.panel` 白衬角线（线宽 `5.5`）与 `focusInk` 角线（线宽 `3`）。

### Scenario 6: D1 减弱动效静态退化
- **WHEN** `snap.reduceMotion === true` 且处于视觉告急态
- **THEN** 外轮廓 `alpha` 恒为 `0.65`、屏幕边晕 `alpha` 恒为 `0.20`、闹钟 `scale === 1.08` 且 `angleRad === 0`，零往复、零抖动。
