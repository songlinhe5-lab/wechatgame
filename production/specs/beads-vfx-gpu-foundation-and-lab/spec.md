# 《千面拼豆》GPU 原生光效底座、四档防卡顿导演与 VfxLab 工坊（M1）Spec

- **Feature**: `beads-vfx-gpu-foundation-and-lab`
- **Task ID**: `WXG-T-1452`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（GPU 光效重构 M1/3：底座与调试工坊）`
- **Base Commit**: `d1621d59fd1a697486582b98cb174f4f3660d7ac`
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（用户已拍板锁定的 v2 架构与四档双环防卡顿方案）
  - `games/beads/cocos/assets/effects/tint-mask.effect`（Cocos 3.8.8 自定义 Shader 规避 `cc_spriteTexture` 唯一先例）
  - `games/beads/cocos/settings/v2/packages/engine.json`（Cocos 引擎模块裁剪真源）
  - `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（Cocos 壳层无 `.js` 后缀导入与 `globalThis` 平台访问规范）
  - `knowledge/lessons/cross-ide.md`（`K-045` 并发脏件零夹带、`K-046` 防撞号）
- **上下文读取预算声明**：
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（≈ 3.2k tok）
  - `games/beads/cocos/assets/effects/tint-mask.effect`（≈ 0.5k tok）
  - `games/beads/cocos/settings/v2/packages/engine.json`（≈ 0.9k tok）
  - `games/beads/cocos/assets/scripts/BeadsBootstrap.ts` L1–L110（≈ 1.6k tok）
  - 合计 ≈ **6.2k tok**（远低于 60k 上限，无需分段）。

## 1. Why

将《千面拼豆》光效彻底从程序化矢量绘制迁至「Cocos Creator 3.8.8 原生 GPU 粒子（`particle-2d`）+ 自定义 `.effect` Shader + Asset Bundle 分包」底座。本单（M1/3）先交付**零侵入现役玩法的 GPU 光效基础设施**：统一事件契约、四档静态定档与双环防卡顿逻辑核心、4 个公共 Shader + 无缝 Perlin 噪点图、Cocos 壳层 `BeadsVfxDirector`（对象池 + 1×1 px 屏外预热 + 单合图合批）与 `VfxLabController`（可视化调试工坊），为 M2 双主题美术打磨与 M3 玩法接线/旧代码退场奠基。

## 2. What Changes

- `games/beads/cocos/settings/v2/packages/engine.json`：开启 `"particle-2d": { "_value": true }` 并加入 `includeModules`（保持 `"spine"` 等其余模块 `false`）。
- `games/beads/src/config/vfx-events.ts`（+ Cocos 镜像）：引擎无关的 8 类光效事件契约、四档预算常量表与零分配复位/优先级工具函数。
- `games/beads/src/systems/vfx-quality-governor.ts`（+ Cocos 镜像）：纯逻辑四档静态定档（含 iOS `-1` 机型映射、高分屏填充率扣分、历史降级记忆）与双环防卡顿状态机（内环预算抢占 / 80ms 狂点节流 / 400ms 全屏 Overdraw 互斥 / `dt > 33ms` 触控让位 + 外环 30 帧 P90 迟滞单局只降不升 / 内存告警）。
- `tools/scripts/gen-vfx-noise.mjs` & `games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png`：确定性种子生成 128×128 无缝灰度噪点 PNG（≤ 16 KB，零 `Math.random()`）。
- `games/beads/cocos/assets/bundles/vfx-common/effects/*.effect`：4 个公共自定义 Shader（`vfx-particle-add.effect`、`vfx-ring-dissolve.effect`、`vfx-ring-lite.effect`、`vfx-rim-flow.effect`）。
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`：`BeadsVfxDirector` Cocos 组件（坐标映射、分包加载、1×1 px 屏外预热管线、定长对象池、合批约束、双环防卡顿驱动与 HUD 指标读出）。
- `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`：`VfxLabController` Cocos 组件（供 `VfxLab.scene` 使用：双主题切换、8 事件一键触发、舞台点按、0.1x–1.0x 慢放与单步、T3–T0 四档秒切、12 次/秒狂点雪崩压测、实时性能 HUD）。
- `games/beads/tests/vfx-quality-governor.test.ts` & `games/beads/tests/vfx-gpu-foundation-static.test.ts`：聚焦单元测试与静态门禁守卫。

## 3. 接口、数据与数值契约

> 所有导出符号、数值阈值均与 `2026-12-27-vfx-gpu-architecture-design.md §3 / §5 / §6` 严格一致；零 `Math.random()`；`games/beads/src/**` 零 `cc`/DOM/`wx` 依赖。

### 3.1 事件契约（`games/beads/src/config/vfx-events.ts`，≤ 200L）
- `export type VfxThemeId = 'classic' | 'window-sakura';`
- `export type VfxQualityTier = 0 | 1 | 2 | 3;`（`0=T0极速`, `1=T1标准`, `2=T2高质`, `3=T3极致`）
- `export type VfxQualityPreference = 'auto' | 'ultra' | 'standard' | 'low';`
- `export type VfxEventKind = 'flight-start' | 'flight-end' | 'impact' | 'combo' | 'color-wave' | 'powerup-sweep' | 'iron-finale' | 'victory-finale';`
- `export type VfxPriority = 0 | 1 | 2 | 3;`（`0=P0 通关/烫熨`, `1=P1 单色齐备/连击/道具扫光`, `2=P2 落豆`, `3=P3 飞珠拖尾`）
- `export const VFX_EVENT_BUS_TOPIC = 'vfx:emit' as const;`
- `export interface VfxEmitEvent`: 扁平可复用载荷（零嵌套对象分配）：
  `kind: VfxEventKind; x: number; y: number; toX: number; toY: number; cellSize: number; colorHex: string; tier: number; stage: number; durationMs: number; powerupKind: string; rectX: number; rectY: number; rectW: number; rectH: number;`
- `export interface VfxTierBudget`:
  `readonly tier: VfxQualityTier; readonly emitRateScale: number; readonly maxActiveParticles: number; readonly useDissolveShader: boolean; readonly allowRimFlow: boolean; readonly allowFullscreenOverlay: boolean; readonly allowAmbientDust: boolean; readonly victoryBurstShort: boolean;`
- `export const VFX_TIER_BUDGETS: readonly [VfxTierBudget, VfxTierBudget, VfxTierBudget, VfxTierBudget]`（冻结四档表）：
  - `T0 (0)`: `emitRateScale: 0.20`, `maxActiveParticles: 24`, `useDissolveShader: false`, `allowRimFlow: false`, `allowFullscreenOverlay: false`, `allowAmbientDust: false`, `victoryBurstShort: true`
  - `T1 (1)`: `emitRateScale: 0.45`, `maxActiveParticles: 55`, `useDissolveShader: false`, `allowRimFlow: true`, `allowFullscreenOverlay: true`, `allowAmbientDust: false`, `victoryBurstShort: false`
  - `T2 (2)`: `emitRateScale: 0.75`, `maxActiveParticles: 100`, `useDissolveShader: true`, `allowRimFlow: true`, `allowFullscreenOverlay: true`, `allowAmbientDust: false`, `victoryBurstShort: false`
  - `T3 (3)`: `emitRateScale: 1.00`, `maxActiveParticles: 160`, `useDissolveShader: true`, `allowRimFlow: true`, `allowFullscreenOverlay: true`, `allowAmbientDust: true`, `victoryBurstShort: false`
- `export const VFX_GOVERNOR_TUNING`:
  `rapidTapWindowMs: 80`, `rapidTapScale: 0.5`, `overdrawMutexMs: 400`, `frameSpikeSkipMs: 33`, `p90WindowFrames: 30`, `p90DowngradeThresholdMs: 22`, `p90ConsecutiveWindows: 2`, `frameSampleMaxMs: 250`, `highDpiPixelThreshold: 3200000`, `historyDowngradeStreakThreshold: 2`, `poolCapImpact: 8`, `poolCapFlight: 4`, `poolCapOverlay: 1`.
- `export function priorityForVfxEvent(kind: VfxEventKind): VfxPriority`
- `export function createVfxEmitEvent(): VfxEmitEvent` / `export function resetVfxEmitEvent(ev: VfxEmitEvent, kind: VfxEventKind): VfxEmitEvent`

### 3.2 四档定档与双环防卡顿核心（`games/beads/src/systems/vfx-quality-governor.ts`，≤ 360L）
- `export interface DeviceCapabilityProbe`:
  `benchmarkLevel: number; platform: string; model: string; pixelRatio: number; screenWidth: number; screenHeight: number; webgl2: boolean; maxTextureSize: number; historicalDowngradeStreak?: number;`
- `export function resolveStaticVfxTier(probe: DeviceCapabilityProbe, preference?: VfxQualityPreference, reduceMotion?: boolean): VfxQualityTier`
  - `reduceMotion === true` ⇒ 恒返 `0`；
  - 显式偏好：`ultra → 3`、`standard → 1`、`low → 0`；
  - `auto` 模式 4 信号综合定档：
    1. iOS（`platform.toLowerCase() === 'ios'` 且 `benchmarkLevel < 0`）：按 `model` 解析代际（如 `iPhone15/16/17` 或 `iPhone 13 Pro` 及以上 ⇒ 基础 3；`iPhone12/13/14` 或 `iPhone 11–13` ⇒ 基础 2；`iPhone10/11` / `X/XR/XS` ⇒ 基础 1；其余未知或老机型 ⇒ 安全默认 1）；
    2. Android / 有效 `benchmarkLevel >= 0`：`>= 40 ⇒ 3`、`25..39 ⇒ 2`、`15..24 ⇒ 1`、`< 15 ⇒ 0`；
    3. WebGL 能力：`!webgl2` 直接封顶 `0`；`maxTextureSize > 0 && maxTextureSize < 4096` 扣 1 档；
    4. 物理像素填充率：`screenWidth * screenHeight * pixelRatio * pixelRatio > 3_200_000` 且当前档 `<= 2` 时扣 1 档；
    5. 历史降级记忆：`(historicalDowngradeStreak ?? 0) >= 2` 扣 1 档；所有扣分最终钳位在 `[0, 3]`。
- `export type VfxEmitDenyReason = 'ok' | 'reduce-motion' | 'dt-spike' | 'budget-preempted' | 'overdraw-mutex' | 'tier-disabled';`
- `export interface VfxEmitDecision`:
  `readonly allowed: boolean; readonly reason: VfxEmitDenyReason; readonly emitScale: number; readonly skipSecondaryRing: boolean; readonly useLiteRingShader: boolean;`
- `export interface VfxGovernorMetrics`:
  `readonly tier: VfxQualityTier; readonly baseTier: VfxQualityTier; readonly p90Ms: number; readonly consecutiveHighWindows: number; readonly downgradedThisLevel: boolean; readonly historicalDowngradeStreak: number; readonly rimFlowMuted: boolean;`
- `export class VfxQualityGovernor`:
  - `constructor(initialTier: VfxQualityTier, reduceMotion?: boolean, historicalDowngradeStreak?: number)`
  - `decideEmit(kind: VfxEventKind, nowMs: number, frameDtMs: number, activeParticles: number, requestedParticles: number): VfxEmitDecision`（复用内部预分配结果槽，热路径零分配）：
    - `reduceMotion`：拦截 `flight-start`/`flight-end`/`combo`/`color-wave`/`powerup-sweep`（`allowed: false, reason: 'reduce-motion'`）；`impact`/`iron-finale`/`victory-finale` 仅放行极简无散射提示（`emitScale: 0, skipSecondaryRing: true, useLiteRingShader: true`）。
    - 触控优先门：若 `frameDtMs > 33` 且 `priority >= 2` ⇒ `allowed: false, reason: 'dt-spike'`。
    - T0 全屏 Overdraw 禁用门：`tier === 0` 时拦截 `color-wave` 与 `powerup-sweep` 全屏叠层（或按 `allowFullscreenOverlay === false` 拦截 `color-wave` 并对 `impact` 强制 `skipSecondaryRing: true, useLiteRingShader: true`）；`combo` 仍允许但 `skipSecondaryRing: true` 且 `rimFlowMuted` 为真。
    - 全屏 Overdraw 互斥锁（`400ms`）：`color-wave` / `iron-finale` / `victory-finale` 获准发射时占用互斥锁至 `nowMs + 400`；互斥期内 `isRimFlowMuted(nowMs)` 返回 `true`，且二次大面积 `color-wave`/`powerup-sweep` 互斥让位或 `skipSecondaryRing: true`。
    - 80ms 狂点合并节流：对 `impact`，若 `lastImpactMs >= 0 && nowMs - lastImpactMs < 80`，`emitScale *= 0.5` 且 `skipSecondaryRing = true`；更新 `lastImpactMs = nowMs`。
    - O(1) 预算与优先级抢占：计算 `projected = activeParticles + Math.ceil(Math.max(0, requestedParticles) * emitScale)`；若 `projected > budget.maxActiveParticles`：
      - `priority >= 2`（P2/P3）直接 `allowed: false, reason: 'budget-preempted'`；
      - `priority <= 1`（P0/P1）允许放行并按剩余配额缩放 `emitScale`（保底 `>= 0.1` 供关键大招可见）。
  - `recordFrameMs(frameMs: number): boolean`：忽略非有限、`<= 0` 或 `> 250` ms 离群帧；写入预分配 `Float32Array(30)`，每满 30 帧用预分配 scratch 数组排序取 P90（索引 26，即 `ceil(30*0.9)-1`）；连续 2 窗口 `p90 > 22` ⇒ `tier = Math.max(0, tier - 1)`，置 `downgradedThisLevel = true`，清连续计数；**单局内只降不升**。
  - `onMemoryWarning(): boolean`：立即下调 1 档（若已在 0 返回 `false`），置 `downgradedThisLevel = true`。
  - `isRimFlowMuted(nowMs: number): boolean`：`!budget.allowRimFlow || reduceMotion || nowMs < overdrawMutexUntilMs`。
  - `resetForNewLevel(nextBaseTier?: VfxQualityTier): void`：根据 `downgradedThisLevel` 更新 `historicalDowngradeStreak`（若本局降过档则 `+1`，否则归 `0`），并仅在跨局时恢复至新基准档（若 streak ≥ 2 则自动封顶 `Math.max(0, base - 1)`）。
  - `setTierOverride(tier: VfxQualityTier | null): void` / `setReduceMotion(enabled: boolean): void` / `getMetrics(nowMs?: number): VfxGovernorMetrics`（零分配返回只读快照）。

### 3.3 4 个公共 Shader 契约（`games/beads/cocos/assets/bundles/vfx-common/effects/`）
- 所有 `.effect` 严格遵循 Cocos 3.8.8 `CCEffect %{ ... }%` + `CCProgram vs` + `CCProgram fs` 语法，**严禁出现 `cc_spriteTexture`**，统一显式声明 `uniform sampler2D mainTexture` / `noiseTexture`：
  1. `vfx-particle-add.effect`：Additive 发光粒子（`blendSrc: src_alpha`, `blendDst: one`, `cullMode: none`, `depthTest: false`, `depthWrite: false`；`uniform Constant { vec4 tintColor; vec4 glowParams; }` + `uniform sampler2D mainTexture`）。
  2. `vfx-ring-dissolve.effect`：双纹理噪点溶解扩散环（T3/T2 用；`uniform Constant { vec4 tintColor; vec4 ringParams; }` 含 `progress/ringWidth/softness/dissolveStrength` + `uniform sampler2D mainTexture` + `uniform sampler2D noiseTexture`）。
  3. `vfx-ring-lite.effect`：**0 纹理采样极速扩散环**（T1/T0 用；片段着色器**严禁调用 `texture(`**，纯数学 `length(v_uv - vec2(0.5))` + `smoothstep` 绘制柔边光环；`uniform Constant { vec4 tintColor; vec4 ringParams; }`）。
  4. `vfx-rim-flow.effect`：盘缘 UV 流光带（单 Quad 1 DrawCall；`uniform Constant { vec4 tintColor; vec4 secondaryColor; vec4 flowParams; }` + `uniform sampler2D noiseTexture`，边缘遮罩 + UV 滚动噪声流光）。

### 3.4 Cocos 壳层组件契约（`games/beads/cocos/assets/scripts/vfx/`）
- 导入规则：相对导入 `../game/...` **禁止带 `.js` 后缀**；访问微信 API 仅通过 `(globalThis as Record<string, any>).wx`（严禁裸 `wx.`/`tt.`）。
- `vfx-director.ts`（≤ 450L）：导出 `BeadsVfxDirector`（`@ccclass('BeadsVfxDirector')`）、`mapDesignToVfxLocal(x, y, designW, designH)`、`VfxDirectorHudStats`；实现 `prewarmTheme()`（屏外 `1×1 px` 节点渲染 1 帧后隐藏 + 预建定长对象池 `8/4/1`）、`switchTheme(themeId)`、`emit(ev)`、`setTierOverride(tier)`、`setTimeScale(scale)`、`getHudStats()`；无 `vfx-classic`/`vfx-sakura` 分包时自动使用内置轻量占位纹理/粒子回退以便 M1 即可在 `VfxLab.scene` 直观预览与压测。
- `vfx-lab-controller.ts`（≤ 380L）：导出 `VfxLabController`（`@ccclass('VfxLabController')`）；挂载后自动构建轻量调试控制台与 750×1334 棋盘参考舞台，覆盖双主题切换、8 事件一键触发、舞台点击落子、0.1x/0.25x/0.5x/1.0x 慢放+暂停单步、T3/T2/T1/T0+Auto 切换、12 次/秒雪崩压测与实时 HUD。

### 3.5 测试与切片契约（`WXG-T-1400` 固化）
- 新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤ 400L）」；
- `games/beads/src` 新增文件不引入 `config/tuning.js` barrel 导入；
- `games/beads/src/**` 变更后须执行 `pnpm run framework:sync` 同步至 `games/beads/cocos/assets/scripts/game/**` 并通过 `pnpm run framework:sync:check`。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/src/config/vfx-events.ts`
- `games/beads/src/systems/vfx-quality-governor.ts`
- `games/beads/cocos/assets/scripts/game/config/vfx-events.ts`（由 `pnpm run framework:sync` 生成）
- `games/beads/cocos/assets/scripts/game/systems/vfx-quality-governor.ts`（由 `pnpm run framework:sync` 生成）
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-particle-add.effect`
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-lite.effect`
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-rim-flow.effect`
- `games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png`
- `tools/scripts/gen-vfx-noise.mjs`
- `games/beads/tests/vfx-quality-governor.test.ts`
- `games/beads/tests/vfx-gpu-foundation-static.test.ts`

### 允许修改
- `games/beads/cocos/settings/v2/packages/engine.json`
- `production/specs/beads-vfx-gpu-foundation-and-lab/tasks.md`
- `production/specs/beads-vfx-gpu-foundation-and-lab/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1；`VfxLab.scene` 与新资产 `.meta` 留 `[R]` 由用户在 Cocos Creator 编辑器签发保存）
- ⛔ 工作树中现有并发未提交脏文件（`bead-styles/*`、`skins-geometry.ts`、`beads-blit-carrier.ts`、`placement.ts` 等，严守 `K-045` 零夹带）
- ⛔ `packages/framework/src/**`、现役玩法逻辑 `games/beads/src/game/**`、现役视图 `games/beads/src/view/**`（留待 M3 接线与旧代码退场）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量与 `games/breakout/`

## 5. Out of Scope（明确不做）

- ❌ M2 双主题美术资产（`vfx-classic` / `vfx-sakura` 的 256×256 合图、`.plist`、主题材质实例）
- ❌ M3 玩法层 `vfx:emit` 事件接线、移除旧程序化矢量特效路径、装扮馆「光效」页签收口为 2 张卡
- ❌ Spine 模块引入或 `LOAD_SPINE_MANUALLY` 配置
- ❌ 修改任何既有 UI 金样本或封箱夹具

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 多信号静态定档（含 iOS `-1`、WebGL1、高分屏与历史记忆）
- **WHEN** 调用 `resolveStaticVfxTier`：
  1. Android `benchmarkLevel=45`, `webgl2=true`, `pixelRatio=2`, `1080×2400` ⇒ 返回 `3`（T3）；
  2. iOS `benchmarkLevel=-1`, `model='iPhone15,3'` ⇒ 返回 `3`；`model='iPhone12,1'` ⇒ 返回 `2`；未知旧机型 `model='iPhone9,1'` ⇒ 返回 `1`；
  3. 任意设备 `webgl2=false` ⇒ 强制封顶 `0`（T0）；
  4. 中端机 `benchmarkLevel=26` 且物理像素 `> 3,200,000` ⇒ 触发高分屏填充率扣分降至 `1`（T1）；
  5. `historicalDowngradeStreak=2` ⇒ 基准档再扣 1 档；
  6. `reduceMotion=true` ⇒ 无论偏好或硬件恒返回 `0`。
- **THEN** 所有分支返回精确档位，无 `NaN`/越界/抛错。

### Scenario 2: 内环瞬时防卡顿（预算抢占、80ms 狂点节流、400ms Overdraw 互斥、dt>33ms 触控优先）
- **WHEN** 在 `VfxQualityGovernor`（T2，上限 100 粒）上调用 `decideEmit`：
  1. `activeParticles=95, requestedParticles=20` 时发射 `impact`（P2）⇒ `allowed=false, reason='budget-preempted'`；同状态下发射 `victory-finale`（P0）⇒ `allowed=true`（高优抢占放行）；
  2. 间隔 `40ms`（`< 80ms`）连续发射第 2 次 `impact` ⇒ `emitScale` 折半且 `skipSecondaryRing=true`；间隔 `90ms` 恢复原值；
  3. 发射 `color-wave` 后 `200ms` 内查询 `isRimFlowMuted(nowMs)` ⇒ `true`；`450ms` 后 ⇒ `false`；
  4. 单帧 `frameDtMs=40`（`> 33ms`）时发射 `impact`（P2）或 `flight-start`（P3）⇒ `allowed=false, reason='dt-spike'`，但 `victory-finale`（P0）仍放行；
  5. T1/T0 档位发射 `impact` ⇒ `useLiteRingShader=true`；T3/T2 档位 ⇒ `useLiteRingShader=false`。
- **THEN** 各项决策与预期逐字一致，且复用决策对象零热路径分配。

### Scenario 3: 外环 30 帧 P90 迟滞降级与单局只降不升锁定
- **WHEN** `VfxQualityGovernor` 初始 T3：
  1. 输入 30 帧 `[16ms × 26, 25ms × 4]`（P90=25ms > 22ms）仅 1 个窗口 ⇒ 不降档（仍 T3）；若混入 `500ms` 切后台毛刺帧 ⇒ 被 `>250ms` 过滤不污染统计；
  2. 连续第 2 个 30 帧窗口 P90 > 22ms ⇒ 自动降为 T2，`downgradedThisLevel=true`；
  3. 随后连续输入 120 帧 14ms 流畅帧 ⇒ **单局内严格锁定 T2 不升档**；
  4. 触发 `onMemoryWarning()` ⇒ 立即下调至 T1；
  5. 连续 2 局发生降档后调用 `resetForNewLevel(3)` ⇒ `historicalDowngradeStreak >= 2` 自动以 T2 起步。
- **THEN** 迟滞防抖、单局只降不升与跨局记忆全部成立。

### Scenario 4: 静态门禁（engine.json / 4 Shader / 128×128 噪点图 / 架构红线）
- **WHEN** 运行 `vfx-gpu-foundation-static.test.ts`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check`
- **THEN** `engine.json` 仅新增开启 `particle-2d`（`spine` 仍关闭）；4 个 `.effect` 零 `cc_spriteTexture` 且 `vfx-ring-lite.effect` 零 `texture(` 采样；`noise_perlin_128.png` 为合法 128×128 PNG 且 ≤ 16 KB；`src/` 零 `cc`/`wx`/`Math.random`；Cocos 壳层脚本零裸 `wx.` 与零 `.js` 导入后缀。

### Scenario 5: Cocos Editor `VfxLab.scene` 手动装配验收（`[R]` 人工门）
- **WHEN** 用户在 Cocos Creator 3.8.8 中完成 `checklist.md §4 [R]` 装配并打开 `VfxLab.scene` 预览
- **THEN** 可一键切换 `classic`/`window-sakura`、触发 8 类事件、以 `0.1x–1.0x` 慢放观察溶解环与粒子、切换 `T3/T2/T1/T0` 对比退化效果、运行 12 次/秒雪崩压测且 HUD 实时显示 `FPS/P90/DrawCall/Particles/Pool/Tier`。
