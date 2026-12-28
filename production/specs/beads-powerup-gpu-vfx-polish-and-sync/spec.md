# 《千面拼豆》四道具 GPU 真机锚定、零偏色、粒型爆发与体验抛光 Spec

- **Feature**: `beads-powerup-gpu-vfx-polish-and-sync`
- **Task ID**: `WXG-T-1458`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（GPU 光效 M2-3 道具真机锚定、色彩还原、双主题粒型爆发与体验抛光）`
- **Prerequisite**: 强依赖 `WXG-T-1456`（M2-0 导演三模块拆分 + `ParticleSystem2D` 池 + 2×2 切片）与 `WXG-T-1457`（M2-1/M2-2 `vfx-classic` + `vfx-sakura` `atlas_256.png` & 12 `.plist`）完成后施工
- **Base Commit**: `36d8b90c1c062b85f682f783c01a165640220db0`
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`
  - `production/specs/beads-powerup-gpu-vfx-burst/spec.md`（`WXG-T-1455`）
  - `production/specs/beads-vfx-gpu-m2-framework-split-and-particles/spec.md`（`WXG-T-1456`）
  - `production/specs/beads-vfx-gpu-m2-dual-themes/spec.md`（`WXG-T-1457`）
  - `games/beads/design/gdd/systems-index.md §3.6`（零改动）
  - `knowledge/lessons/`：`K-045`、`K-046`、`K-243`、`K-258`
- **上下文读取预算声明**：
  - `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（初始化 / 插件转发片段 ≈ 3.0k tok）
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（≈ 2.8k tok）
  - `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`（≈ 3.4k tok）
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（≈ 3.8k tok）
  - `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（≈ 3.2k tok）
  - `games/beads/src/view/play-page/powerup/vfx-burst.ts`（≈ 3.5k tok）
  - `games/beads/src/view/play-page/draw-powerup-band.ts`（≈ 5.5k tok）
  - 合计 ≈ **25.2k tok**（远低于 60k 上限）。

> **并发隔离声明**：`WXG-T-1456` 正在并发施工、`WXG-T-1457` 交接包已就绪；施工本单时严禁混入并发会话脏文件（`K-045`），且不得修改 `beads-vfx-gpu-m2-framework-split-and-particles/` 与 `beads-vfx-gpu-m2-dual-themes/` 目录。

## 1. Why

在 `WXG-T-1455` 骨架闭环与 `VfxLab` 实拍审视中，定位到 **4 处真机体验断层** 与 **M2 粒型爆发接入缺口**：
1. **坐标脱锚 + Y 轴翻转**：玩法层 `x/y/toX/toY` 全填 `0`（格坐标存放在 `anchorRow/anchorCol/rectX..rectH`），但 `BeadsBootstrap` 与 `powerup-gpu-fx.ts` 未做格坐标→设计像素转换及 **Y-up → Y-down** 翻转，导致瞄准角落却总在屏幕正中炸裂。
2. **Shader 默认 `tintColor` 二次滤色偏色**：`matDissolve` / `matLite` / `matRimFlow` 初始化写入暖金或樱粉 `tintColor`，与逐槽 `sprite.color` 相乘后导致定格沙漏青瓷 `#6CC6B5` 偏黄绿、樱花粉蓝通道受损。
3. **宿主运行时状态断链 + T0 双轨静默**：生产链未同步 `snap.vfxThemeId` / `snap.reduceMotion` / `liveDesignHeight()` 至 `BeadsVfxDirector`，且 T0 下 `gpuPowerupVfxActive === true` 会关闭 2D 爆发而导演同时返回 `tier-disabled`，造成两边都不出爆发波。
4. **2D 因果弧线误关**：`gpuPowerupVfxActive === true` 时 `draw-powerup-band.ts` 连带跳过了核心语义层 `drawSwapArcs`（豆子从哪拉过来归位），高配真机反而丢失心智因果线。

本单一次性清零以上 4 处断层，并把 4 件道具全面升级接入 M2 的 `atlas_256` 象限切图、`ParticleSystem2D` 池、真实矩形尺寸、二次贝塞尔弯弧与沙漏抵顶延迟起爆。

## 2. What Changes

- 新增纯函数模块 `games/beads/src/view/powerup-vfx-coords.ts`（≤ 140L，直连 `config/tuning/*.js`，禁 barrel），经 `framework:sync` 镜像至 `games/beads/cocos/assets/scripts/game/view/powerup-vfx-coords.ts`。
- 修改 `games/beads/src/view/play-page/draw-powerup-band.ts`（严守 ≤ 490L）与 `games/beads/src/view/play-page/powerup/vfx-burst.ts`（≤ 310L）：GPU 退让仅关重叠面片，保留 `drawSwapArcs`。
- 修改 `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`（≤ 280L）：材质 `tintColor` / `secondaryColor` 置纯白，彻底消除二次乘算偏色。
- 修改 `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（≤ 340L）：`QuadSlot` 支持 `delayMs`、`widthPx`/`heightPx` 矩形贴合、`quadrant` 切图、`curveLiftPx` 二次贝塞尔弯弧。
- 修改 `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（≤ 360L）：四道具升级接入 M2 象限粒型、`ParticleSystem2D` 预设爆发、真实矩形尺寸、弯弧轨迹与沙漏 `delayMs: 240` 抵顶起爆。
- 修改 `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（≤ 260L）：新增 `setDesignSize(w, h)`，转发 `spawnParticlePreset`。
- 修改 `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`：转发前增量同步 `themeId` / `reduceMotion` / `liveDesignHeight()` + 原地坐标锚定；`gpuPowerupVfxActive` 增加 `tier > 0` 守卫。
- 新增聚焦单测 `games/beads/tests/powerup-gpu-vfx-polish.test.ts`（≤ 360L）。

## 3. 接口、数据与数值契约

### 3.1 坐标锚定纯函数（`games/beads/src/view/powerup-vfx-coords.ts`，≤ 140L）
- 直连 `config/tuning/layout.js`、`config/tuning/powerup-layout.js` 等子模块，⛔ 禁止导入 `config/tuning.js` barrel。
- `export function resolvePowerupVfxDesignCoords(ev: VfxEmitEvent, snap: Readonly<BeadsSnapshot>, designH: number): VfxEmitEvent`
  - 原地覆写 `ev` 并返回（热路径零分配）；所有输出坐标均为 **Y-down** 设计像素：`yDown = designH - yUp`：
    - `windowRestore`：用 `rectX/rectY/rectW/rectH` + `boardCenterX/boardCenterY` 计算窗口中心 `(x, y)`，并将 `rectW/rectH` 换算为设计像素宽高（`rectW * snap.gridCell`、`rectH * snap.gridCell`）；若 `rectW <= 0` 回落 `(anchorCol, anchorRow)`；
    - `randomRestore`：用 `(anchorCol, anchorRow)` 算筛心 `(x, y)`；若 `0 < radiusPx <= 20`，换算为设计像素半径 `radiusPx * snap.gridCell`；
    - `trayRestore`：起点 `(x, y)` 取托盘几何中心（`flightTrayLayoutFor`），终点 `(toX, toY)` 用 `(anchorCol, anchorRow)` 算盘面目标簇中心；
    - `hourglass`：起点 `(x, y)` 取第 4 张道具卡中心（`powerupCardRects(snap.hourglassSlotEnabled)[3]`），终点 `(toX, toY)` 取顶栏时钟中心（`DESIGN_W * 0.5, hudTimerCy(snap)`）。

### 3.2 材质零偏色契约（`games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`）
- `_rebuildMaterials` 中将支持逐槽 `sprite.color` 染色的 `matDissolve`、`matLite` 的 `tintColor` 统一置纯白 `Color.WHITE`（`255, 255, 255, 255`）；`matRimFlow` 的 `tintColor` 与 `secondaryColor` 同样置纯白（不滤青瓷/樱粉通道）。
- 默认主题色改由 `vfx-pool-runner.ts` 喂入 `slot.sprite.color`（取自 `manifest.ringProfile.tintHex` / `manifest.rimProfile.tintHex`），确保 `hourglass` 青瓷 `#6CC6B5` 与 `window-sakura` 樱花粉零二次乘算偏色。

### 3.3 宿主全量联动契约（`BeadsBootstrap.ts` + `vfx-director.ts`）
- `BeadsVfxDirector` 新增 `setDesignSize(w: number, h: number): void`（仅数值变化时更新 `_designW` / `_designH`）。
- `BeadsBootstrap.ts` 缓存 `_lastVfxTheme: VfxThemeId` 与 `_lastReduceMotion: boolean`：
  - 在转发 `VFX_EVENT_BUS_TOPIC` 前读取 `shell.play.snapshot`（若可得）：
    - 主题 `resolveActiveVfxThemeId(snap.vfxThemeId)` 变化时才调 `d.switchTheme(nextTheme)`；
    - `snap.reduceMotion` 变化时才调 `d.setReduceMotion(snap.reduceMotion)`；
    - 调用 `d.setDesignSize(DESIGN_W, liveDesignHeight())`；
    - 调用 `resolvePowerupVfxDesignCoords(ev, snap, liveDesignHeight())` 完成原地坐标锚定与 Y 轴翻转。
  - `get gpuPowerupVfxActive(): boolean` 升级为 `this._vfxDirector?.isReady === true && this._vfxDirector.getHudStats().tier > 0`（T0 低端机自动退回轻量 2D 爆发，防双轨静默）。

### 3.4 2D 因果弧线保留契约（`draw-powerup-band.ts` ≤ 490L + `vfx-burst.ts` ≤ 310L）
- `drawIronBurstAccent(builder, snap, p, accentHex, theme = DEFAULT_VFX_THEME, gpuPowerupVfxActive = false)` 与 `drawSieveBurstAccent(builder, snap, p, accentHex, theme = DEFAULT_VFX_THEME, gpuPowerupVfxActive = false)`：当 `gpuPowerupVfxActive === true` 时跳过 2D 白闪 / 扩框 / 筛圈扩散波与星屑，**始终执行 `drawSwapArcs`**。
- `drawBrushPowerupFx` 始终调用 `drawSwapArcs`，严守 `draw-powerup-band.ts` ≤ 490L（零增行压线 500L 硬红线）。

### 3.5 四道具 M2 粒型与节奏抛光契约（`powerup-gpu-fx.ts` ≤ 360L + `vfx-pool-runner.ts` ≤ 340L）
- `PowerupGpuSpawnSpec` 新增可选字段：`widthPx?: number; heightPx?: number; quadrant?: VfxAtlasQuadrant; delayMs?: number; curveLiftPx?: number;`。
- `PowerupGpuFxHost` 新增 `spawnParticlePreset(presetKey: VfxParticlePresetKey, x: number, y: number, colorHex: string, emitScale: number): boolean`。
- `vfx-pool-runner.ts` 的 `QuadSlot` 支持：
  - `delayMs` 倒计时（延迟期保持 `node.active = false`，归零后才显示与推进 `elapsedMs`）；
  - `widthPx` / `heightPx` 矩形贴合（`slot.ui.setContentSize(w, h)`，未传复位 `64×64`）；
  - `quadrant` 切图（`loader.ensureAssets().quadrants[q]`）；
  - `curveLiftPx` 二次贝塞尔弯弧插值（垂直法向抬升控制点）。
- 四道具升级表现：
  - `windowRestore`：按真实 `rectW × rectH` 尺寸画 `vfx-rim-flow` 窗口热浪框 + `iron-steam` `ParticleSystem2D` 蒸汽/樱瓣迸发 + `sparkle` 四角光闪；
  - `randomRestore`：局部 `ring` 扩散波 + `combo-burst` `ParticleSystem2D` + `sparkle` / `primarySprite` 6–8 枚星爆；
  - `trayRestore`：3 束带 `curveLiftPx` 二次贝塞尔弯弧拖尾 + 落点 `impact` `ParticleSystem2D` 爆发；
  - `hourglass`：跨屏带弯弧青瓷彗星（`0..350ms`）+ **`delayMs: 240`** 抵顶后爆开的全屏青瓷径向冰霜波（`#6CC6B5` 零偏色）+ `color-wave` 粒子爆发。

### 3.6 聚焦单测契约
- 新增 `games/beads/tests/powerup-gpu-vfx-polish.test.ts`（≤ 360L），覆盖 `spec.md §6` 全部 5 场景；不得改动既有断言凑绿。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/powerup-vfx-coords.ts`
- `games/beads/cocos/assets/scripts/game/view/powerup-vfx-coords.ts`（仅 `pnpm run framework:sync` 生成）
- `games/beads/tests/powerup-gpu-vfx-polish.test.ts`

### 允许修改
- `games/beads/src/view/play-page/draw-powerup-band.ts`（严格 ≤ 490L）
- `games/beads/src/view/play-page/powerup/vfx-burst.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
- `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅 `pnpm run framework:sync` 对应镜像）
- `production/specs/beads-powerup-gpu-vfx-polish-and-sync/tasks.md`
- `production/specs/beads-powerup-gpu-vfx-polish-and-sync/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1；`powerup-vfx-coords.ts.meta` 留 `[R]` 由 Cocos 编辑器签发）
- ⛔ `games/beads/cocos/assets/bundles/vfx-common/effects/*.effect`
- ⛔ `games/beads/cocos/assets/bundles/vfx-classic/**` 与 `vfx-sakura/**`（归属 `WXG-T-1457`）
- ⛔ `packages/framework/**`、`games/breakout/**`、`games/beads/design/gdd/systems-index.md §3`
- ⛔ `production/specs/beads-vfx-gpu-m2-framework-split-and-particles/**`、`beads-vfx-gpu-m2-dual-themes/**` 及工作树并发脏文件（`K-045`）

## 5. Out of Scope（明确不做）

- ❌ 不新增 `.effect` Shader 文件
- ❌ 不修改 `vfx-classic` / `vfx-sakura` 美术生成脚本或 `.plist`（属 `WXG-T-1457`）
- ❌ 不下线旧程序化特效或缩减装扮馆光效页签（留待后续 M3）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 四道具坐标精准锚定与 Y 轴翻转
- **WHEN** 分别对 `windowRestore`、`randomRestore`、`trayRestore`、`hourglass` 调用 `resolvePowerupVfxDesignCoords(ev, snap, designH)`
- **THEN** 返回同一 `ev` 引用（零分配），`y` 与 `toY` 正确完成 `designH - yUp` 翻转，熨贴片 `rectW/rectH` 换算为设计像素宽高，筛圈 `radiusPx` 换算为像素半径，沙漏起点落在第 4 卡中心且终点落在顶栏时钟中心。

### Scenario 2: GPU 退让门保留 2D `drawSwapArcs` 因果弧线
- **WHEN** 以 `gpuPowerupVfxActive = true` 渲染包含换珠弧线的 `windowRestore` / `randomRestore` / `trayRestore` 帧
- **THEN** 2D 白闪 / 扩框 / 筛圈扩散波与星屑被抑制，但 `drawSwapArcs` 弧线图元仍完整绘制。

### Scenario 3: 材质 `tintColor` 纯白零偏色
- **WHEN** 检查 `vfx-theme-loader.ts` `_rebuildMaterials`
- **THEN** `matDissolve`、`matLite` 的 `tintColor` 与 `matRimFlow` 的 `tintColor` / `secondaryColor` 均为纯白，默认主题色改由 `vfx-pool-runner.ts` 经 `sprite.color` 注入。

### Scenario 4: `BeadsBootstrap` 主题 / `reduceMotion` / T0 与 `setDesignSize` 联动
- **WHEN** 检查 `BeadsBootstrap.ts` 与 `vfx-director.ts` 源码及单测
- **THEN** `BeadsBootstrap` 在转发前增量同步 `vfxThemeId`、`reduceMotion`、`liveDesignHeight()` 并调用 `resolvePowerupVfxDesignCoords`；`gpuPowerupVfxActive` 包含 `tier > 0` 守卫（T0 退回轻量 2D 爆发）。

### Scenario 5: M2 粒型爆发、沙漏延迟起爆与壳层红线
- **WHEN** 运行 `powerup-gpu-vfx-polish.test.ts` 并检查 Cocos 壳层静态规范
- **THEN** `powerup-gpu-fx.ts` 触发 `spawnParticlePreset`（`iron-steam`/`combo-burst`/`impact`/`color-wave`），熨贴片传真实 `widthPx/heightPx`，扫豆刷与沙漏彗星传 `curveLiftPx`，沙漏全屏波传 `delayMs: 240`；全部 `scripts/vfx/*.ts` 零 `.js` 后缀、零裸 `wx.`/`tt.`、零 `Math.random()`、零 `cc_spriteTexture`、零局内 `instantiate`。
