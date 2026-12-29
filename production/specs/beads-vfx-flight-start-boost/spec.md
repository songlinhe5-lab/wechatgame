# WXG-T-1466 规格书：飞豆拖尾 `flight-start` 张力增强与粒子释放修复

- **Task ID**: `WXG-T-1466`
- **Slug**: `beads-vfx-flight-start-boost`
- **Orchestration Mode**: `轻量单域`（无前置调研、无多阶段拆分，单次闭环落码与自测）
- **Base Commit**: `68378b26eb4f53b79f185b25e0862d146c4d1e98`
- **Predecessor**: `WXG-T-1465`（`beads-vfx-flight-start-polish`，已二次盲审 PASS；本单承接真机目检反馈）
- **Date**: `2026-12-29`

---

## 1. 背景与真机问题诊断

`WXG-T-1465` 真机实测确认：飞豆轨迹对齐、珠色混合与两套珠面材质均正常，但整体视觉反馈偏收，「轨迹看起来像一条弧线，还可以再夸张一点」。

经代码与 `.plist` 复核，定位到 4 处压制表现力的根因：
1. **隐藏发射率瓶颈（主因）**：`vfx-pool-runner.ts:154` 硬写 `ps.emissionRate = Math.max(4, count * 2.2)`，将 `.plist` 中配置的 `55–58/s` 覆写压低至 `22–26/s`。在 `155ms` 的单次飞行内，实际仅来得及发射 `22 × 0.155 ≈ 3.4` 颗 `10–12px` 极小粒子，肉眼几乎不可见。
2. **随弧粒子回收窗口偏短**：`_tickPsArray:295` 在飞行结束后仅保留 `360ms` 宽限（`ae >= s.durationMs + 360`），若提升粒子寿命至 `0.38–0.50s`（含方差上限 `0.64s`），尾段粒子会被提前截断。
3. **丝带偏细、衰减偏快**：`bw0` 上限仅 `20px`（`cell * 0.44`），`spawnRibbonArc` 内部与调用侧均将 `peakAlphaMul` 钳制在 `0.72`（`0.60 * mp.alphaMul`），且 `segDurRatio = 0.65` 导致拖尾偏短像细线。
4. **缺少运动光核与起飞张力**：当前仅有 `70ms` / `cell * 0.9` 的极弱起飞静态微闪，缺少随豆飞行的彗星头光核（`softGlow`）来制造「带光拖尾」的层次感。

---

## 2. 上下文读取预算与顺序

执行端开工前只需按序读取以下 4 份文件（总计约 700 行，严禁盲扫无关目录）：
1. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（当前 311 行）
2. `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`
3. `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`
4. `games/beads/tests/vfx-flight-start-polish.test.ts`（当前 307 行）

---

## 3. 核心数值与行为契约

### 3.1 解除随弧粒子发射率瓶颈并延长自然消散宽限（`vfx-pool-runner.ts`）

- **发射率动态计算（`spawnParticlePreset`）**：
  - 将 `followArc = arcToX !== undefined && arcToY !== undefined` 提前计算；
  - 当 `followArc === true` 时：
    ```ts
    ps.emissionRate = Math.max(40, Math.round(count / Math.max(0.08, arcDurMs * 0.001)));
    ```
    （确保 `155ms` 内能将 `count = 12–14` 颗粒子完整沿弧撒出，不再被压成 3 颗）；
  - 当 `followArc === false` 时：**保持原值** `Math.max(4, count * 2.2)`，不影响其他 5 类事件粒子。
- **随弧粒子自然消散宽限（`_tickPsArray`）**：
  - 将 `if (ae >= s.durationMs + 360)` 调整为 `if (ae >= s.durationMs + 640)`，确保 `vfx-sakura` 最长粒子寿命（`0.50 + 0.14 = 0.64s`）自然衰减完后再回收槽位，不截断尾段飘散。

### 3.2 双主题 `flight-trail.plist` 粒子张力放大

保持 `vfx-theme-manifest.ts` 与 `theme-manifest.json` 的 `maxParticlesT3`（`12` / `14`）不变，仅调优两份 `.plist` 的尺寸、扩散速度、重力、发射方差与寿命：

| 参数 | `vfx-classic` 旧值 → **新值** | `vfx-sakura` 旧值 → **新值** |
|---|---|---|
| `maxParticles` | `10` → **`14`** | `12` → **`16`** |
| `duration` | `0.16` → **`0.18`** | `0.18` → **`0.20`** |
| `emissionRate` | `55` → **`85`** | `58` → **`85`** |
| `particleLifespan` | `0.24` → **`0.38`** | `0.34` → **`0.50`** |
| `particleLifespanVariance` | `0.08` → **`0.10`** | `0.12` → **`0.14`** |
| `startParticleSize` | `10` → **`18`** | `12` → **`22`** |
| `startParticleSizeVariance` | `3` → **`4`** | `3` → **`5`** |
| `finishParticleSize` | `2` → **`4`** | `4` → **`6`** |
| `finishParticleSizeVariance` | `1` → **`1`** | `1` → **`2`** |
| `speed` | `14` → **`36`** | `18` → **`44`** |
| `speedVariance` | `8` → **`16`** | `10` → **`18`** |
| `gravityx` | `0` → **`0`** | `-14` → **`-22`** |
| `gravityy` | `-10` → **`-22`** | `-18` → **`-26`** |
| `sourcePositionVariancex` | `6` → **`14`** | `8` → **`18`** |
| `sourcePositionVariancey` | `6` → **`14`** | `8` → **`18`** |

> 其余颜色、旋转、混合模式键保持原样，不破坏 `vfx-dual-themes-static.test.ts` 校验。

### 3.3 丝带加宽、提亮与滞留延长（`vfx-pool-runner.ts`）

- `spawnRibbonArc` 内部峰值透明钳制：
  - 将 `Math.min(0.72, peakAlphaMul)` 提升为 **`Math.min(0.86, peakAlphaMul)`**（默认参数仍保留 `0.72`，不影响道具等其他调用方）。
- `spawnEventQuad` 的 `flight-start` 分支：
  - 基础带宽：`bw0 = Math.min(32, Math.max(22, cell * 0.62)) * batch.ribbonWidthMul`（旧：`min(20, max(14, cell * 0.44))`）；
  - 峰值透明：`Math.min(0.86, 0.80 * mp.alphaMul)`（旧：`min(0.72, 0.60 * mp.alphaMul)`）；
  - 单段时长比：`segDurRatio = 0.80`（旧：`0.65`）；
  - 延时铺展比：`delaySpanRatio = 0.30`（旧：`0.35`）；
  - 仍保持 `upArcOnly = true` 与 `flightRibbonTaperWidth` 头宽尾细单调渐细不变。

### 3.4 起飞闪光强化 + 随弧彗星头光核（`vfx-pool-runner.ts`）

- **起飞闪光（`batch.emitLaunchFlash`）**：
  - 尺寸：`cell * 1.45 * mp.flashScale`（旧：`cell * 0.9`）；
  - 时长：`120ms`（旧：`70ms`）；
  - 缩放：`baseScale = 0.50 → endScale = 1.35`，缓动 `'outExpo'`（旧：`0.72 → 1.08`）。
- **随弧彗星头光核（新增，复用 `_flightPool`，零新增池、零额外 DrawCall）**：
  - 触发条件：`if (batch.emitLaunchFlash || batch.emitTrailParticles)`（单飞与连飞主领/交替珠触发，批量次珠仍由 `resolveFlightBatchPlan` 节流，防 6 珠连飞过曝）；
  - 调用 `q('flight-start', sL.x, sL.y, eL.x, eL.y, 0.85, 1.15, dur, 1, 'particle', false, pal.flashHex, cell * 1.25 * mp.flashScale, cell * 1.25 * mp.flashScale, del, lift, 'softGlow', 0, 0, 0, 0, 'outQuad', true)`；
- **`QuadSlot` 纯向上弧线支持（`_tickQuadArray`）**：
  - `QuadSlot` 新增布尔字段 `upArcOnly: boolean`（默认 `false`），`_activateQuad` 与 `emit` 末尾新增可选参数 `upArcOnly = false`；
  - `_tickQuadArray` 在 `slot.curveLiftPx !== 0` 时：
    - 若 `slot.upArcOnly === true`：`cx = (slot.startX + slot.endX) * 0.5`，`cy = (slot.startY + slot.endY) * 0.5 + slot.curveLiftPx`（与 `drawFlights`、`spawnRibbonArc(upArcOnly=true)`、`followArc` 粒子三方完全同源重合）；
    - 若 `slot.upArcOnly === false`：保持原法向偏移公式，确保 `powerup-gpu-fx` 与 `victory-finale` 零漂移。

---

## 4. 硬白名单与红线约束

### 4.1 允许修改的文件（硬白名单）
1. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
2. `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`
3. `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`
4. `games/beads/tests/vfx-flight-start-polish.test.ts`
5. 结单状态回填：`production/specs/beads-vfx-flight-start-boost/{tasks,checklist}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`

### 4.2 不可突破的工程红线
- **`vfx-pool-runner.ts` 行数上限 ≤ 320 行**（当前 311 行，修改后须严格 ≤ 320 行，严禁触发架构棘轮）。
- **零新增 `.ts` 文件**，**零手工修改或新建 `.meta` 文件**（避免 L1 `.meta` 债）。
- **零 `Math.random`**、**零裸 `wx.` / `tt.`**、**零热路径新对象分配**、**零硬编码主题 ID**。
- **不修改 `vfx-events.ts`**：4 种珠面材质配置（`FLIGHT_MAT_*`）与 `resolveFlightBatchPlan` 批量节流策略已真机确认无问题，本单保持原样，不引入跨端同步面。
- **脏树隔离（K-045 / K-243）**：严禁触碰、暂存或还原工作树中白名单以外的既有未提交文件。

---

## 5. 范围外（Out of Scope）

- 不改 `games/beads/src/config/vfx-events.ts`、`vfx-theme-manifest.ts` 及 `theme-manifest.json`。
- 不改 `impact` / `combo` / `color-wave` / `iron-finale` / `victory-finale` 及四道具特效。
- 不改 `BeadsBootstrap.ts`、`vfx-director.ts`、`vfx-theme-loader.ts` 或 `dev/harness/*`。
- 不引入新贴图、新 Shader 或新 `ParticleSystem2D` 池槽位。

---

## 6. 可验证场景（WHEN / THEN）

1. **WHEN** 触发 `flight-start` 且 `reduceMotion = false`（`cellSize = 56`, `durationMs = 155`, `beadCount = 1`）
   **THEN** `spawnRibbonArc` 生成的丝带首段带宽位于 `[22, 32]` 区间（未乘材质系数前 `56 * 0.62 = 34.72` 钳制为 `32`），`peakAlpha` 不超过 `Math.round(255 * 0.86)`，`segDur = Math.round(155 * 0.80)`；同时 `_flightPool` 激活 2 个 `softGlow` quad（1 个 `120ms` 原地起飞闪光 + 1 个 `155ms` 随弧彗星头光核）。
2. **WHEN** 彗星头光核执行 `tick(dtMs)`（`elapsedMs = durationMs * 0.5`）
   **THEN** 其坐标严格落在纯向上二次贝塞尔曲线 `cx = (sx+ex)*0.5, cy = (sy+ey)*0.5 + lift` 上，与同参数丝带中点及 `followArc` 粒子发射器位置一致；同时 `upArcOnly = false` 的普通弯弧 quad 仍走法向偏移，行为零回退。
3. **WHEN** 触发 `flight-start` 随弧粒子（`followArc = true`, `arcDurMs = 155`, `count = 12`）
   **THEN** `ps.emissionRate` 被设为 `Math.max(40, Math.round(12 / 0.155)) = 77`（`>= 40`），且在 `elapsedMs = 155 + 400` 时槽位仍处于激活状态（未被提前截断），至 `elapsedMs >= 155 + 640` 后自动回收归零；非随弧预设（如 `impact`）的 `ps.emissionRate` 仍保持 `Math.max(4, count * 2.2)`。
4. **WHEN** 触发 6 珠批量连飞（`beadCount = 6`, `flightOrder = 0..5`）
   **THEN** 仅 `emitLaunchFlash || emitTrailParticles` 为真的珠子生成彗星头光核，次珠不叠加光核，整体不超 `_flightPool` 容量上限且不产生过曝。
5. **WHEN** 解析双主题 `flight-trail.plist`
   **THEN** 14 项调优数值严格匹配 §3.2 契约，且全部 8 套 GPU VFX 单元测试与静态门禁全绿。
