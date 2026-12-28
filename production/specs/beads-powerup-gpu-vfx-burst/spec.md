# 《千面拼豆》四道具 GPU 原生粒子与 Shader 爆发特效及 VfxLab 接入 Spec

- **Feature**: `beads-powerup-gpu-vfx-burst`
- **Task ID**: `WXG-T-1455`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（道具全特效双轨合流 2/2：依赖 WXG-T-1454 & WXG-T-1452）`
- **Base Commit**: `cc57dff71f3ab064ea43f3fa1bf9466b88b2e6d2`
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（v2 架构与四档双环防卡顿真源）
  - `production/specs/beads-vfx-gpu-foundation-and-lab/spec.md`（`WXG-T-1452` M1 底座契约）
  - `games/beads/src/config/vfx-events.ts`（统一事件契约与四档预算表）
  - `games/beads/src/systems/vfx-quality-governor.ts`（双环防卡顿与 P0–P3 优先级）
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（449L）& `vfx-lab-controller.ts`（251L）
  - `games/beads/design/gdd/powerups-v2.md`（v2.8）& `systems-index.md §3.6`（零改动）
  - `knowledge/lessons/`：`K-045`、`K-046`、`K-243`、`K-258`
- **上下文读取预算声明**：
  - `games/beads/src/config/vfx-events.ts`（175L，≈ 2.1k tok）
  - `games/beads/src/systems/vfx-quality-governor.ts`（≈ 240L，≈ 3.2k tok）
  - `games/beads/src/game/beads-game/powerup/smart-exec.ts`（≈ 300L，≈ 3.8k tok）
  - `games/beads/src/game/beads-game/powerup/hourglass-flow.ts`（88L，≈ 1.3k tok）
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（449L，≈ 5.8k tok）
  - `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`（251L，≈ 3.2k tok）
  - `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（仅读初始化/render 接线与 `drawPlayPage` 调用段，≈ 3.5k tok）
  - 合计 ≈ **22.9k tok**（远低于 60k 上限）。

> **前置依赖**：必须等待 `WXG-T-1454`（棘轮归零 + `gpuPowerupVfxActive` 退让门）完成后施工；工作树并发脏件严格按 `K-045` 隔离。

## 1. Why

`WXG-T-1452` 已搭好 Cocos 3.8.8 原生 GPU 粒子/Shader 底座与 `VfxLab` 工坊，但尚未接入 4 件核心道具（熨贴片/抖豆筛/扫豆刷/定格沙漏）的爆发特效与真实玩法事件链。本单（2/2）在零新 `.effect`、零 Spine、零主包膨胀的前提下，打通「玩法层单向零分配事件 → `BeadsVfxDirector` GPU 爆发切片 → `BeadsBootstrap` 退让门联动 → `VfxLab` 四道具一键调试」全链路，并严格执行「方案 1 · 语义+主题混合」配色策略。

## 2. What Changes

- `games/beads/src/config/vfx-events.ts`：新增 `VfxPowerupKind`、`PowerupGpuPalette`、`resolvePowerupGpuPalette`、`fillPowerupVfxEvent` 及 `VfxEmitEvent` 5 个扁平标量字段。
- `games/beads/src/systems/vfx-quality-governor.ts`：确认/补充 `powerup-sweep` 在 T3–T0 与 `reduceMotion` 下及 `hourglass` 全屏波 400ms Overdraw 互斥下的确定性决策口径。
- `games/beads/src/game/beads-game/powerup/smart-exec.ts`、`hourglass-flow.ts`、`powerup-coordinator.ts`：使用预分配 `VfxEmitEvent` 复用槽，四道具生效同帧向 `EventBus` 发射 `VFX_EVENT_BUS_TOPIC`（`kind: 'powerup-sweep'`）。
- `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（新增 ≤ 360L）：复用 `vfx-common` 4 个既有 Shader 与导演定长对象池实现四道具 GPU 原生爆发效果。
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（≤ 480L）：`emit(ev)` 对 `powerup-sweep` 薄转发至 `dispatchPowerupGpuFx`；新增只读 `get isReady(): boolean`。
- `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`（≤ 340L）：新增 `[熨贴片]`、`[抖豆筛]`、`[扫豆刷]`、`[定格沙漏]` 4 个调试触发钮。
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`：最小接线订阅 `VFX_EVENT_BUS_TOPIC` 转发至导演，并在导演就绪时传 `gpuPowerupVfxActive: true`。
- `games/beads/tests/powerup-gpu-vfx-events.test.ts`（新增 ≤ 400L）：聚焦单测与 Cocos 壳层静态门禁。
- 同步 `games/beads/cocos/assets/scripts/game/**` 对应镜像（`pnpm run framework:sync`）。

## 3. 接口、数据与数值契约

### 3.1 事件与方案 1 配色契约（`games/beads/src/config/vfx-events.ts`，≤ 260L）
- `export type VfxPowerupKind = 'windowRestore' | 'randomRestore' | 'trayRestore' | 'hourglass';`
- `VfxEmitEvent` 追加 5 个扁平标量字段（`createVfxEmitEvent` / `resetVfxEmitEvent` 均置 `0`）：
  `anchorRow: number; anchorCol: number; radiusPx: number; beadCount: number; freezeSec: number;`
- `export interface PowerupGpuPalette { readonly primaryHex: string; readonly secondaryHex: string; readonly flashHex: string; readonly semanticLocked: boolean; }`
- `export function resolvePowerupGpuPalette(kind: VfxPowerupKind, themeId: VfxThemeId): PowerupGpuPalette`（**方案 1 锁定**）：
  - `hourglass`（任何主题）：`primaryHex: '#6CC6B5'`, `secondaryHex: '#D8F3EC'`, `flashHex: '#FFFFFF'`, `semanticLocked: true`
  - `windowRestore`：`classic` → `#E0B866 / #F7E0B0 / #FFF9EE`；`window-sakura` → `#FF9EB8 / #FFE0EA / #FFF9FC`（`semanticLocked: false`）
  - `randomRestore`：`classic` → `#78C2AD / #D2F0E6 / #FFFFFF`；`window-sakura` → `#FFB0C8 / #FFDCE8 / #FFFFFF`（`semanticLocked: false`）
  - `trayRestore`：`classic` → `#E59B5E / #F9DCC0 / #FFF8EE`；`window-sakura` → `#F48FB1 / #FFE3EC / #FFFFFF`（`semanticLocked: false`）
- `export function fillPowerupVfxEvent(out: VfxEmitEvent, params: { readonly powerupKind: VfxPowerupKind; readonly x: number; readonly y: number; readonly toX?: number; readonly toY?: number; readonly rectX?: number; readonly rectY?: number; readonly rectW?: number; readonly rectH?: number; readonly anchorRow?: number; readonly anchorCol?: number; readonly radiusPx?: number; readonly beadCount?: number; readonly freezeSec?: number; readonly durationMs: number; readonly colorHex?: string; }): VfxEmitEvent`（原地覆写复用 `out`，热路径零分配）。

### 3.2 四道具发射载荷（单向 EventBus，零 `cc`/DOM/`wx`/`Math.random()`）
- `windowRestore`：`durationMs: 650`，携带 `rectX/rectY/rectW/rectH`、`anchorRow/anchorCol`、`beadCount`
- `randomRestore`：`durationMs: 620`，携带 `x/y`、`radiusPx`、`anchorRow/anchorCol`、`beadCount`
- `trayRestore`：`durationMs: 560`，携带 `x/y`（托盘起点）→ `toX/toY`（盘面集群中心）、`beadCount`
- `hourglass`：`durationMs: 680`，携带 `x/y`（沙漏卡中心）→ `toX/toY`（顶部倒计时胶囊）、`freezeSec`
- 注：`games/beads/src/**` 不直接 import `view/palette.ts`；若玩法层缺设计像素坐标，传格/锚点 + `0` 默认值由 `BeadsBootstrap` / `BeadsVfxDirector` 按当前棋盘几何解析，保持 L5 解耦。

### 3.3 GPU 四道具爆发切片（`games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`，≤ 360L）
- 规范硬约束：相对导入 **禁止带 `.js` 后缀**；禁止裸 `wx.`/`tt.`（仅 `globalThis`）；禁止 `Math.random()`（使用确定性 LCG）；禁止 `cc_spriteTexture`；禁止局内 `instantiate`（仅复用导演预热定长池）。
- 视觉映射（全复用 `vfx-common` 4 个既有 Shader）：
  - `windowRestore`：白热冲压闪光 + `vfx-rim-flow` 窗口热浪边框 + `vfx-particle-add` 蒸汽/樱瓣迸发（≤ 680ms）
  - `randomRestore`：`vfx-ring-dissolve`（T3/T2）/ `vfx-ring-lite`（T1/T0）局域筛圈扩散波 + LCG 星爆微粒（≤ 650ms）
  - `trayRestore`：托盘→盘面扇形流光拖尾 + 落点收束光斑（≤ 600ms）
  - `hourglass`：跨屏青瓷彗星拖尾 + 顶栏爆开的全屏青瓷径向冰霜波（恒锁青瓷语义色，≤ 680ms，服从 400ms Overdraw 互斥）
- 四档降级：T3/T2 全效（`vfx-ring-dissolve` + `vfx-rim-flow` + 全粒子）；T1 省采（`vfx-ring-lite` 0 纹理采样 + 45% 粒子）；T0 极速（`vfx-ring-lite` + 20% 粒子，关闭全屏 Overdraw 叠层）；`reduceMotion` 极简定位微闪、零散射。

### 3.4 测试与切片契约
- 新增 `games/beads/tests/powerup-gpu-vfx-events.test.ts`（≤ 400L）；
- `games/beads/src/**` 不新增 `config/tuning.js` barrel 导入；
- `vfx-events.ts` / `vfx-quality-governor.ts` 变更后须运行 `pnpm run framework:sync` 并过 `framework:sync:check`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`
- `games/beads/tests/powerup-gpu-vfx-events.test.ts`

### 允许修改
- `games/beads/src/config/vfx-events.ts`
- `games/beads/src/systems/vfx-quality-governor.ts`
- `games/beads/src/game/beads-game/powerup/smart-exec.ts`
- `games/beads/src/game/beads-game/powerup/hourglass-flow.ts`
- `games/beads/src/game/beads-game/powerup-coordinator.ts`（仅若需转发 EventBus 发射）
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `games/beads/src/ui/play-binding.ts`（2026-12-28 盲审追认：`renderPlayPage` 新增可选布尔参数 `gpuPowerupVfxActive = false`，复用模块级 `Object.freeze({ gpuPowerupVfxActive: true })`，热路径零分配）
- `games/beads/src/view/view-model.ts`（2026-12-28 盲审追认：第 70 行 `if (replayMode)` 放宽为 `if (replayMode || options?.gpuPowerupVfxActive === true)` 透传 `options` 至 `drawPlayPage`，保持 `replayMode === false` 正常绘制 `drawConfetti`/`drawBanners`/`drawBuyConfirm`，默认 5 参路径零金样漂移）
- `games/beads/src/game/beads-shell.ts`（2026-12-28 盲审追认：`BeadsShellOptions` 新增 `readonly isGpuPowerupVfxActive?: () => boolean;`，`_bindPlayRoutes` 透传 `play: (b) => renderPlayPage(this.play, b, options.isGpuPowerupVfxActive?.() === true)`；⚠ 棘轮硬红线：当前 895L / 上限 895L & 15,031 tok，改动后必须严格 ≤ 895 行且 ≤ 15,031 tok，可通过精简 1–2 行冗余注释零增量守住 `check:arch`）
- `games/beads/cocos/assets/scripts/game/**`（仅 `pnpm run framework:sync` 对应镜像）
- `production/specs/beads-powerup-gpu-vfx-burst/tasks.md`
- `production/specs/beads-powerup-gpu-vfx-burst/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1；`powerup-gpu-fx.ts.meta` 留 `[R]` 由 Cocos 编辑器签发）
- ⛔ `games/beads/cocos/settings/v2/packages/engine.json`
- ⛔ `games/beads/cocos/assets/bundles/vfx-common/effects/*.effect`（复用 M1 既有 4 Shader）
- ⛔ `packages/framework/src/**` 与 `games/breakout/**`
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量与工作树并发脏文件（K-045）

## 5. Out of Scope（明确不做）

- ❌ 不新增 `.effect` Shader 文件
- ❌ 不引入 Spine 运行时或 `.skel` 骨骼资源
- ❌ 不制作 `vfx-classic` / `vfx-sakura` 最终手绘美术合图（美术轨另开）
- ❌ 不修改 `§3.6` 冻结数值或道具结算规则

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 四道具事件真链与零分配载荷
- **WHEN** 分别触发 `windowRestore`、`randomRestore`、`trayRestore`、`hourglass`
- **THEN** `EventBus` 各收到 1 次 `vfx:emit`（`kind: 'powerup-sweep'`），`powerupKind`、`durationMs`、`beadCount`/`freezeSec` 与对应锚点/矩形参数准确且 `fillPowerupVfxEvent` 复用同一对象引用（热路径零分配）。

### Scenario 2: 方案 1 双主题配色与沙漏语义锁色
- **WHEN** 分别在 `classic` 与 `window-sakura` 下调用 `resolvePowerupGpuPalette`
- **THEN** `windowRestore`/`randomRestore`/`trayRestore` 返回主题区分色板且 `semanticLocked === false`；`hourglass` 在两主题下均返回 `#6CC6B5` 主色且 `semanticLocked === true`。

### Scenario 3: 四档降级与 400ms Overdraw 互斥
- **WHEN** 经 `VfxQualityGovernor.decideEmit('powerup-sweep', ...)` 在 T3/T2/T1/T0 与 `400ms` 互斥窗内求值
- **THEN** T3/T2 放行全效溶解环；T1/T0 切 `useLiteRingShader: true` 且粒子按 `0.45/0.20` 缩放；P1 优先级不被 P2 满池挤掉；`hourglass` 全屏波触发 400ms 互斥静音 `rimFlow`。

### Scenario 4: `reduceMotion` 退化
- **WHEN** `reduceMotion === true` 发射任意道具爆发事件
- **THEN** 不产全屏闪烁与扩散粒子散射，仅放行极简无散射提示或按策略静音，UI 浮牌与冻结进度条仍清晰可读。

### Scenario 5: 导演缺失 / 未就绪安全回退
- **WHEN** `BeadsBootstrap` 环境中未挂载或未完成 `BeadsVfxDirector` 预热（`isReady === false`）
- **THEN** 不抛错、`gpuPowerupVfxActive` 保持 `false`，画面无缝沿用既有 2D 道具爆发特效。
