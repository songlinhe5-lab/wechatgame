# Block Blast M2（果冻 Duangduang 弹簧物理、粒子飘字与 7+1 组离线 PCM 音效）Spec

- **Feature**: `block-blast-m2-jelly-juice-audio`
- **Task ID**: `WXG-T-1512`
- **Target**: `block-blast`
- **Orchestration Mode**: `跨域编排子包`（上游 `mvp-prd.md` v1.1、`systems-index.md` v1.2 §3.7、`art-bible.md` v1.3 已冻结，无需改动 §3 冻结常量）
- **Base Commit**: `20a9835acc6f58d2b6f38342414daec8822655b4`
- **Authoritative Sources**:
  - `games/block-blast/design/gdd/mvp-prd.md`（v1.1 §4 物理、性能约束与 7 阶段视听震动表）
  - `games/block-blast/design/gdd/systems-index.md`（v1.2 §3.7 冻结常量与两级数值管理边界）
  - `games/block-blast/art/art-bible.md`（v1.3 §3.2 材质四维档案与 §7 动效气质）
  - `packages/framework/src/contracts/audio.ts`、`packages/framework/src/core/audio/audio.ts`、`packages/framework/src/platform/audio-synth.ts`（BD-51 离线 PCM 存活配方与 `AudioScheduler.flush()` 同 `clipId` 去重契约）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、色值集中）
  - `knowledge/lessons/`：`K-012`（冻结常量 SSOT）、`K-052`（时序常量分级）、`K-102`（脏帧门控保护）、`K-110`（渲染字段消费端核对）
- **上下文读取预算声明**：`mvp-prd.md`（≈2.3k tok）+ `systems-index.md`（≈2.2k tok）+ `art-bible.md`（≈2.3k tok）+ `src/config/tuning.ts`（≈0.9k tok）+ `src/config/skins/{board-mats,block-styles,registry}.ts`（≈2.6k tok）+ `src/view/SkinPainter.ts`（≈1.5k tok）+ `src/game/block-blast-game.ts`（≈10.5k tok）+ `packages/framework/src/contracts/audio.ts`（≈0.8k tok）+ `packages/framework/src/core/audio/audio.ts`（≈1.1k tok）≈ **总 24.2k tok**（远低于 60k，无需分段）

## 1. Why

实现 `mvp-prd.md` v1.1 的 **M2（果冻 Duangduang 弹簧物理、粒子飘字与 7+1 组离线 PCM 音效）**（Timebox 2 天），以定长预分配对象池与 BD-51 离线 PCM 配方打磨「抓起 → 磁吸微颤 → 落块挤压传导 → 顿帧震屏粒子飘字 → 清盘/破纪录高潮」7 阶段爽感链，同时严守 60fps 零 GC、主包音频文件 0 KB、减弱动效与脏帧门控纪律，并顺带收口 M1 留下的 P2 魔数 `0.72 → MAGNET_SNAP_RADIUS_CELLS`。

## 2. What Changes

- **表现层参数与 BD-51 离线 PCM 音频**：
  - 新增 `games/block-blast/src/config/juice-tuning.ts`：集中管理纯表现层弹簧/粒子/飘字/音阶/节流曲线参数（不进 §3 冻结表，禁决定玩法逻辑时序）。
  - 新增 `games/block-blast/src/config/audio-voices.ts`：7+1 组 BD-51 离线 PCM 合成配方（0 KB 外部音频资产）。
  - 新增 `games/block-blast/src/juice/AudioController.ts`：音阶变调、同帧双播泛音、节流及纯 `update(dt)` 驱动的定长 2 槽延迟补震器（禁 `setTimeout`）。
- **全对象池果冻动效引擎与渲染扩展**：
  - 新增 `games/block-blast/src/juice/JuiceSystem.ts`：全定长预分配对象池（64 格弹簧/消除闪光、3 槽错峰入场、48 粒子、8 飘字、24 彩屑、取消弹回、顿帧/震屏/波纹/扫光/桌垫脉冲），支持减弱动效与脏帧停帧。
  - 修改 `games/block-blast/src/view/SkinPainter.ts`：新增 `drawStyledBlockCellRect` 支持独立 `(w, h)` 面积守恒形变；`drawMatCorners` 支持可选 `pulseEnergy` 光晕脉冲。
- **游戏壳接线与导出**：
  - 修改 `games/block-blast/src/game/block-blast-game.ts`：暴露 `readonly audioVoices = BLOCK_BLAST_AUDIO_VOICES`，接入 `JuiceSystem` 与 `AudioController`，消除旧 `Math.min(drawW, drawH)`，收口 `MAGNET_SNAP_RADIUS_CELLS`，新增 `setReducedMotion()`。
  - 修改 `games/block-blast/src/index.ts`：导出新增配置、模块与绘制器。
- **测试与镜像同步**：
  - 新增 2 份聚焦单测（各 ≤ 400L）：`tests/m2-juice-physics-pool.test.ts` 与 `tests/m2-audio-voices-dispatch.test.ts`。
  - 通过 `pnpm run framework:sync` 同步 `cocos/assets/scripts/game/**`。

## 3. 接口、数据与数值契约

1. **`games/block-blast/src/config/juice-tuning.ts`（新增，纯表现层曲线常量，不进 §3 冻结表）**
   - 弹簧曲线：`JELLY_SPRING_DAMPING = 7.5`、`JELLY_SPRING_OMEGA = 30`、`JELLY_NEIGHBOR_MS = 240`
   - 抓起与悬停：`PICKUP_WOBBLE_AMP = 0.14`、`PICKUP_WOBBLE_MS = 220`、`HOVER_SCALE = 1.04`、`HOVER_SCALE_MS = 90`、`DRAG_SHADOW_OFFSET_Y = 10`、`DRAG_SHADOW_ALPHA = 0.22`
   - 新牌入场：`TRAY_DEAL_STAGGER_MS = 45`、`TRAY_DEAL_START_SCALE = 0.72`、`TRAY_DEAL_MS = 280`
   - 满行微颤与消除前鼓胀：`PREVIEW_TREMBLE_AMP = 0.035`、`PREVIEW_TREMBLE_OMEGA = 18`、`CLEAR_SWELL_MS = 55`、`CLEAR_SWELL_SCALE = 1.16`
   - 微震/粒子/飘字/波纹/彩屑/脉冲：`SHAKE_DURATION_MS = 110`、`SHAKE_AMP_PX = 5`、`PARTICLE_GRAVITY = 460`、`PARTICLE_LIFE_MS = 320`、`POPUP_POOL_SIZE = 8`、`POPUP_LIFE_MS = 620`、`POPUP_RISE_PX = 56`、`CONFETTI_POOL_SIZE = 24`、`ALL_CLEAR_WAVE_MS = 360`、`RECORD_SWEEP_MS = 450`、`MAT_PULSE_IMPULSE = 0.45`、`MAT_PULSE_STOP_EPS = 0.005`
   - 音阶与节流/补震：`COMBO_PENTATONIC_RATES: readonly number[] = Object.freeze([1.0, 1.122, 1.26, 1.498, 1.682, 2.0])`、`SNAP_SFX_MIN_INTERVAL_S = 0.055`、`MULTI_CLEAR_ECHO_HAPTIC_S = 0.07`、`ALL_CLEAR_ECHO_HAPTIC_S = 0.09`

2. **`games/block-blast/src/config/audio-voices.ts`（新增，7+1 组 BD-51 离线 PCM 配方）**
   - 导出 8 个 clip ID：`SFX_PICK = 'sfx_pick'`、`SFX_SNAP = 'sfx_snap'`、`SFX_CANCEL = 'sfx_cancel'`、`SFX_PLACE = 'sfx_place'`、`SFX_CLEAR = 'sfx_clear'`、`SFX_CLEAR_OVERTONE = 'sfx_clear_overtone'`、`SFX_ALL_CLEAR = 'sfx_all_clear'`、`SFX_NEW_RECORD = 'sfx_new_record'`
   - 导出 `export const BLOCK_BLAST_AUDIO_VOICES: AudioVoices`（严禁 `asset` / `assetFile`，仅用离线合成字段）：
     - `sfx_pick`：`triangle`, `320 → 440Hz`, `45ms`
     - `sfx_snap`：`sine`, `520Hz`, `22ms`
     - `sfx_cancel`：`triangle`, `260 → 180Hz`, `60ms`
     - `sfx_place`：`notes` 双音（`150 → 95Hz` + `480Hz`, `85ms`）
     - `sfx_clear`：`sine`/`triangle`, 基音 `523.25Hz (C5)`, `160ms`
     - `sfx_clear_overtone`：`sine`, 八度泛音 `1046.5Hz (C6)`, `170ms`（≥2 行同帧双播，规避 `AudioScheduler.flush()` 同 `clipId` 去重）
     - `sfx_all_clear`：`notes` 琶音 `C5(523.25) - E5(659.25) - G5(783.99) - C6(1046.5)`, `420ms`
     - `sfx_new_record`：`notes` 钟声 `G5(783.99) - B5(987.77) - D6(1174.66)`, `380ms`

3. **`games/block-blast/src/juice/AudioController.ts`（新增，≤120 行）**
   - 使用定长 2 槽延迟短震计时器（`update(dt: number)` 驱动，⛔ 禁 `setTimeout`）。
   - 导出方法：`playPick(style)`、`playSnap(style)`（带 `minInterval: SNAP_SFX_MIN_INTERVAL_S`）、`playCancel(style)`、`playPlace(style)`、`playClear(style, combo, linesCleared)`（按 `COMBO_PENTATONIC_RATES[Math.min(Math.max(0, combo - 1), 5)] * style.audioRateMul` 静态 `rate` 变调；`linesCleared >= 2` 同帧叠加 `SFX_CLEAR_OVERTONE` 并预约 `MULTI_CLEAR_ECHO_HAPTIC_S` 补 `light` 短震）、`playAllClear(style)`（预约 `ALL_CLEAR_ECHO_HAPTIC_S` 补 `light` 短震）、`playNewRecord(style)`、`update(dt)`、`reset()`。

4. **`games/block-blast/src/juice/JuiceSystem.ts`（新增，≤420 行，全定长预分配对象池）**
   - 构造期预分配定长结构体数组：64 格 `cellWobbles`、64 格 `clearFlash`、3 槽 `trayEntry`、`MAX_ACTIVE_PARTICLES`（48）槽 `particles`、8 槽 `popups`、24 槽 `confetti`、单槽 `cancelReturn` + 标量计时器/脉冲能量；热路径零 `new` / `push` / `splice` / `Math.random()`（使用传入的 `Rng`）。
   - 面积守恒弹簧：`w = A * Math.exp(-d * t) * Math.sin(ω * t)`，`scaleX = 1 + w`，`scaleY = 1 / (1 + w)`；越界 `getCellScaleX/Y` 安全返回 `1`。
   - 触发器接口：`setReducedMotion(enabled)`、`reset()`、`onPick()`、`onCancelReturn(...)`、`onPlace(placedCells, isOccupied)`（落块 + 四邻格 `JELLY_NEIGHBOR_DELAY_MS` 延迟衰减传导）、`onClear(clearedCells, color, linesCleared, scoreDelta, combo, boardRect, cellSize, rng)`、`onTrayDeal()`、`onAllClear(boardRect)`、`onNewRecord(designW, hudY, palette, rng)`、`update(dt)`、`isAnimating(): boolean`、以及只读状态/绘制方法。
   - **脏帧门控保护（K-102）**：`matPulseEnergy *= Math.pow(0.5, dt / MAT_PULSE_HALF_LIFE_S)`，`< MAT_PULSE_STOP_EPS (0.005)` 立即归零为 `0`；静息态 `isAnimating() === false`。
   - **减弱动效**：`reducedMotion === true` 时关闭果冻余震、邻格传导、顿帧、微震、粒子、彩屑与桌垫脉冲，仅保留消除淡出与飘字。

5. **`games/block-blast/src/view/SkinPainter.ts`（修改）**
   - `drawMatCorners(builder, mat, designW, designH, pulseEnergy = 0)`
   - 新增 `export function drawStyledBlockCellRect(builder, x, yUp, w, h, colorId, theme, alpha = 1, showHighlight = true): void`（圆角/底影/顶光/微几何按 `Math.min(w, h)` 安全限幅）；`drawStyledBlockCell` 薄转发至 `drawStyledBlockCellRect(..., size, size, ...)`。

6. **`games/block-blast/src/game/block-blast-game.ts` & `src/index.ts`（修改）**
   - 暴露 `readonly audioVoices = BLOCK_BLAST_AUDIO_VOICES;`；移除旧 `popAnim` / `clearFlash`；接入 `JuiceSystem` 与 `AudioController`；使用 `drawStyledBlockCellRect` 消除旧 `Math.min(drawW, drawH)`；拖拽投影 `offsetY +10px / alpha 0.22` + 悬停 `1.04×` / 拎起弹动；预判满行微颤（受 `reducedMotion` 门控）；`findNearestMagneticPreview` 改引 `MAGNET_SNAP_RADIUS_CELLS`；新增 `setReducedMotion(enabled: boolean): void` 同步 `profile.reducedMotion` 与 `JuiceSystem`。
   - **测试契约**：新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/block-blast/src/config/juice-tuning.ts`
- `games/block-blast/src/config/audio-voices.ts`
- `games/block-blast/src/juice/AudioController.ts`
- `games/block-blast/src/juice/JuiceSystem.ts`
- `games/block-blast/tests/m2-juice-physics-pool.test.ts`
- `games/block-blast/tests/m2-audio-voices-dispatch.test.ts`

### 允许修改
- `games/block-blast/src/view/SkinPainter.ts`
- `games/block-blast/src/game/block-blast-game.ts`
- `games/block-blast/src/index.ts`
- `games/block-blast/cocos/assets/scripts/game/**`（仅由 `pnpm run framework:sync` 自动生成，禁手改）
- `production/specs/block-blast-m2-jelly-juice-audio/tasks.md`
- `production/specs/block-blast-m2-jelly-juice-audio/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/**`、`games/beads/**`、`games/breakout/**`、`games/block-blast/platform/**`
- ⛔ `games/block-blast/src/core/**`（M1 核心规则已封板，零侵入）
- ⛔ `games/block-blast/design/gdd/systems-index.md`（§3 冻结常量无需改动）
- ⛔ `pnpm-lock.yaml`

## 5. Out of Scope（明确不做）

- ❌ 拖拽指针速度 `±8%` 斜切惯性拉扯（PRD v1.1 §1 已明确砍掉）
- ❌ 桌垫静息常驻呼吸动画（仅连消脉冲且 `< 0.005` 归零停帧）
- ❌ 任何外部 MP3/WAV/OGG 音频文件（主包音频资产必须恒为 0 KB）
- ❌ M3 删除冗余 `games/block-blast/platform/`、框架 `BannerAdPort`、真实微信广告 `adUnitId` 与真机冒烟
- ❌ 修改 M1 核心玩法/发牌/引导逻辑（`src/core/**`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 面积守恒弹簧与邻格传导
- **WHEN** 落块触发 `onPlace`，并在 `t < 28ms`、`t = 40ms` 与 `t > JELLY_PLACE_WOBBLE_MS` 采样
- **THEN** 落块形变满足 `scaleX * scaleY === 1`；紧邻已落格 `t < 28ms` 保持 `1.0`、`t = 40ms` 开始衰减抖动；超过 `JELLY_PLACE_WOBBLE_MS` 后全部归位 `1.0`。

### Scenario: 粒子硬上限、顿帧与脏帧停帧
- **WHEN** 连续触发多次 ≥2 行大消除，并推进 `update(dt)` 足够长时间至静息
- **THEN** 活跃粒子数恒 `≤ MAX_ACTIVE_PARTICLES (48)`；触发 `HIT_STOP_MS` 顿帧与 `110ms` 棋盘微震；桌垫脉冲衰减至 `< 0.005` 后立即归零为 `0`，且静息态 `isAnimating() === false`。

### Scenario: 取消弹回与新牌错峰入场
- **WHEN** 非法落点松手或补发新 3 块托盘
- **THEN** 非法松手启动 `CANCEL_RETURN_MS` 滑回原槽并播 `sfx_cancel`；新 3 块每块错峰 `45ms` 从 `0.72×` 弹入。

### Scenario: 7+1 组 BD-51 离线 PCM 与同帧双播
- **WHEN** 检查 `game.audioVoices` 并通过 `AudioScheduler` 派发 Combo 1..6、多消与连续 `playSnap`
- **THEN** 包含全部 8 个 clip 且零 `assetFile`；Combo 映射五声音阶 `rate × style.audioRateMul`；≥2 行同帧双播 `sfx_clear` 与 `sfx_clear_overtone` 不互吞；`sfx_snap` 在 `55ms` 窗口内节流。

### Scenario: 延迟补震与静音拦截
- **WHEN** ≥2 行消除推进 `70ms`、清盘推进 `90ms`，以及静音态下触发交互
- **THEN** 纯靠 `update(dt)` 在对应时刻触发 `light` 补震（零 `setTimeout`）；静音态下零音频派发。

### Scenario: 减弱动效与越界输入安全
- **WHEN** `reducedMotion = true` 触发消除，以及调用 `getCellScaleX(-1, 9)`
- **THEN** `scaleX === scaleY === 1`、粒子数 `0`、微震 `0`、桌垫脉冲 `0`，仅保留消除淡出与飘字；越界安全返回 `1`。
