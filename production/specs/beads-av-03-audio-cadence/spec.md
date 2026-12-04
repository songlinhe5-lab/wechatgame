# Beads AV-03 普通关卡音频调参表与红线守卫 Spec

- **Feature**: `beads-av-03-audio-cadence`
- **Task ID**: `WXG-T-1166`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（音频规格 `audio-events.md` + 调参表 `tuning/audio.ts` + 表现节拍状态机 `feedback-fx.ts` + 派发层 `effects-dispatch.ts`/`beads-game.ts`/`board-tap-router.ts` + QA 红线机验）
- **Base Commit**: `a1fd7c8d8d0caf13dd34d6183b74f971517bdc57`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（§3.4、Track C `TODO-AV-03`）
  - `games/beads/design/gdd/systems-index.md`（§3.12 音频冻结常量：`AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.035 s`、`AUDIO_HEARABLE_FLASH_HZ ≤ 3 Hz`、`AUDIO_MAX_PER_FRAME = 6`、`AUDIO_CLIP_TOTAL = 22` — 本单均零改动）
  - `games/beads/design/audio/audio-events.md`（§3.2 限流分档、§4 `A05-01`/`A05-10`/`A05-13`）
  - `games/beads/design/audio/audio-spec.md`（§2.4 防糊纪律、§2.5 听觉闪烁红线 `≤ 3 Hz`）
  - `games/beads/design/gdd/review-2026-10-27.md`（L70/L113：`AUDIO_HEARABLE_FLASH_HZ` 此前未机验）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/` 同域教训：`K-046`、`K-052`、`K-053`、`K-174`、`K-241`、`K-243`

## 1. Why & 用户拍板（Q1–Q4 = A）

`WXG-T-1147`（FLOW-02）与 `WXG-T-1154` 已落地基础 6 档五声音阶、`2.5s` 顺延窗与 `0.035s` 抽稀地板，但只读侦察暴露出四处真实缺口：
1. **音域偏窄且无基准封顶**：现网 `AUDIO_PLACE_PENTATONIC_RATES` 仅 6 档 `[1.0..2.0]` 且 `_placeScaleBase` 上限直接等于表尾 `5`（`2.0`），长连操作后起音直接贴顶 `2.0`，后续整批 4–6 颗平直无爬升弧线；参数散落为标量，尚未收口成可扩展调参表。
2. **快速连批（`< 200ms`）漏计顺延 & 断窗硬归零**：`_placeScaleBase` 仅在 `pushGroupLand` 的 `if (!this._groupLandFx)` 内更新，而 `_groupLandFx` 存活 `200ms`；玩家在非阻塞飞行池下 `< 200ms` 连续落子时既不推进基准音也不续期 `2.5s` 窗，并发两批还会共用单一 `_flightBeatOrdinal` 串游标；此外断窗 `> 2.5s` 为一刀切归零，而非柔和回落。
3. **普通模式停顿超时仍播负向 `combo_break`**：计划 §3.4 要求普通模式停顿超时静默回落、不播负向 `combo_break`，但现网 `beads-game.ts` 停顿 `COMBO_WINDOW_S (5s)` 仍触发 `sfx_combo_break` 与 `heavy` 震动。
4. **`AUDIO_HEARABLE_FLASH_HZ` 红线缺常量与全周期机验**：`systems-index.md §3.12` 已冻结 `AUDIO_HEARABLE_FLASH_HZ ≤ 3 Hz`，但 `tuning/audio.ts` 未导出常量，亦缺覆盖告急心跳、BGM 峰值密度、错误拒绝与 35ms 抽稀的统一守卫测试。

用户已拍板 Q1–Q4 全选推荐案 **A**：
1. **Q1 调参表与音域**：收口为只读结构化调参表 `NORMAL_AUDIO_CADENCE`（保留既有 `AUDIO_PLACE_*` 导出同源兼容），倍频表扩至 **8 档**（最高 `≤ 2.245`，防 ABS 塑料采样高频发尖）并设基准封顶 `AUDIO_PLACE_SCALE_BASE_MAX = 4`（保留顶部 3 档给批内爬升）。
2. **Q2 独立批次状态机与阶梯回落**：解耦 `_groupLandFx` 200ms 生命周期，修复 `< 200ms` 并发连批漏计与游标互串；断窗 `> 2500ms` 改为**静默阶梯回落**（每完整超过 1 个 `2500ms` 窗口降 1 档，向下钳至 0）。
3. **Q3 普通模式 `combo:break(timeout)` 静默**：保持 `combo:break` 总线事件与 `place-combo.test.ts` 零改动，仅在派发层对**普通模式 `reason === 'timeout'`** 静默（零 `sfx_combo_break`、零 `heavy` 震动）；错色 `wrong` 与冲刺模式（`sprint`）维持原声震。
4. **Q4 红线常量、机验与 AV-04 预留**：不动 `§3.12` 既有冻结数值，在 `tuning/audio.ts` 补导出 `AUDIO_HEARABLE_FLASH_HZ = 3`，新增 `games/beads/tests/audio-cadence.test.ts` 全量机验周期源 `≤ 3 Hz` + `35ms` 抽稀 + `maxPerFrame = 6`，并预留 AV-04 纯函数调制类型签名（不实现材质表）。

## 2. What Changes

- **调参表与纯函数计算器**：扩展 `games/beads/src/config/tuning/audio.ts`（8 档五声音阶、`AUDIO_PLACE_SCALE_BASE_MAX`、`AUDIO_PLACE_SCALE_FALLBACK_STEP`、`AUDIO_HEARABLE_FLASH_HZ`、`NORMAL_AUDIO_CADENCE`、`advancePlaceScaleBase`、`samplePentatonicRate` 及 AV-04 预留 `AudioPlaceModulation` / `AudioPlaceModulator`）。
- **独立批次音阶状态机**：重构 `games/beads/src/game/beads-game/feedback-fx.ts`（新增 `beginPlaceBatch()`、热路径零分配 `FlightSlot.batchId`/`batchBase` 与双槽并发游标，复用 `advancePlaceScaleBase` / `samplePentatonicRate`）；在 `beads-game.ts`（`_placeSelected` / `trayRestore`）与 `board-tap-router.ts`（`directFill`）批前调用 `beginPlaceBatch()`。
- **普通模式超时静默派发**：`effects-dispatch.ts::attachAudioCues` 增加可选第四参 `isNormalMode: () => boolean = () => false` 拦截普通模式 `combo:break(timeout)` 音效；`beads-game.ts` 传 `() => this._mode === 'normal'` 并在 `_emit` 对普通模式 `combo:break(timeout)` 跳过 `heavy` 震动；同步更新 `audio-events.md` `§3.2` 与 `§4 A05-10`。
- **自动化守卫与回归测试**：新增 `games/beads/tests/audio-cadence.test.ts`，同步更新 `audio-dispatch.test.ts`、`effects-dispatch.test.ts`（及必要注释同步 `flow-audit-regressions.test.ts`）。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/config/tuning/audio.ts`（经 `tuning.ts` 同引用再导出）
- **保留零改动的既有冻结镜像**：
  - `AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.035`
  - `AUDIO_PLACE_SCALE_WINDOW_MS = 2500`
  - `AUDIO_PLACE_SCALE_LEAN = 0.5`
  - `AUDIO_MAX_PER_FRAME = 6`、`AUDIO_CLIP_TOTAL = 22`、`AUDIO_REJECT_MIN_INTERVAL = 0.5`、`AUDIO_URGENT_BEAT_PERIOD = TIMER_TICK`、`AUDIO_URGENT_MIN_INTERVAL = 0.9`、`AUDIO_TRAYFULL_MIN_INTERVAL = 1.0`
- **扩展 8 档倍频表（前 6 档逐字保留兼容既有单测，尾值硬上限 `≤ 2.245`）**：
  ```ts
  export const AUDIO_PLACE_PENTATONIC_RATES: readonly number[] = Object.freeze([
    1.0, 1.122, 1.26, 1.498, 1.682, 2.0, 2.119, 2.245,
  ]);
  ```
- **新增常量**：
  - `export const AUDIO_PLACE_SCALE_BASE_MAX = 4;`（8 档末索引 7，留顶部 3 档 `4→5→6→7` 给批内爬升）
  - `export const AUDIO_PLACE_SCALE_FALLBACK_STEP = 1;`（每完整越过 1 个 `2500ms` 窗静默降 1 档，向下钳至 0）
  - `export const AUDIO_HEARABLE_FLASH_HZ = 3;`（镜像 `systems-index.md §3.12` 红线，不改 `§3.12`）
- **新增结构化调参表与 AV-04 预留类型**：
  ```ts
  export interface NormalAudioCadenceTuning {
    readonly pentatonicRates: readonly number[];
    readonly scaleWindowMs: number;
    readonly scaleLeanStep: number;
    readonly scaleBaseMax: number;
    readonly scaleFallbackStep: number;
    readonly beatMinIntervalSec: number;
    readonly hearableFlashMaxHz: number;
    readonly silentTimeoutBreak: boolean;
  }

  export const NORMAL_AUDIO_CADENCE: NormalAudioCadenceTuning = Object.freeze({
    pentatonicRates: AUDIO_PLACE_PENTATONIC_RATES,
    scaleWindowMs: AUDIO_PLACE_SCALE_WINDOW_MS,
    scaleLeanStep: AUDIO_PLACE_SCALE_LEAN,
    scaleBaseMax: AUDIO_PLACE_SCALE_BASE_MAX,
    scaleFallbackStep: AUDIO_PLACE_SCALE_FALLBACK_STEP,
    beatMinIntervalSec: AUDIO_PLACE_BEAT_MIN_INTERVAL,
    hearableFlashMaxHz: AUDIO_HEARABLE_FLASH_HZ,
    silentTimeoutBreak: true,
  });

  export interface AudioPlaceModulation {
    readonly rateMul?: number;
    readonly volumeMul?: number;
  }
  export type AudioPlaceModulator = (baseRate: number, materialId?: string) => AudioPlaceModulation;
  ```
- **新增纯函数计算器（零分配，供 `FeedbackFx` 与单测共调）**：
  - `export function advancePlaceScaleBase(prevBase: number, elapsedSinceLastBatchMs: number, cadence: NormalAudioCadenceTuning = NORMAL_AUDIO_CADENCE): number`
    - 规则：① 若 `!Number.isFinite(elapsedSinceLastBatchMs) || elapsedSinceLastBatchMs < 0`（首批/异常时差）→ 返回 `0`；
    - ② 若 `elapsedSinceLastBatchMs <= cadence.scaleWindowMs`（含精确边界 `2500ms`）→ 返回 `Math.min(Math.max(0, prevBase) + cadence.scaleLeanStep, cadence.scaleBaseMax)`；
    - ③ 若 `elapsedSinceLastBatchMs > cadence.scaleWindowMs` → `const missedWindows = Math.floor(elapsedSinceLastBatchMs / cadence.scaleWindowMs);`，返回 `Math.max(0, Math.min(prevBase, cadence.scaleBaseMax) - missedWindows * cadence.scaleFallbackStep)`。
    - 闭式验证：`prevBase = 0.5` 停顿 `3000ms` ⇒ `missedWindows = 1` ⇒ `max(0, 0.5 - 1) = 0`（无缝兼容既有单测）；`prevBase = 2.5` 停顿 `3000ms` ⇒ `1.5`；停顿 `8000ms` ⇒ `0`。
  - `export function samplePentatonicRate(scaleIndex: number, rates: readonly number[] = AUDIO_PLACE_PENTATONIC_RATES, mod?: AudioPlaceModulation): number`
    - 规则：空表兜底返回 `1`；否则将 `scaleIndex` 钳至 `[0, rates.length - 1]`（NaN 视作 0），在 `lo = Math.floor(idx)` 与 `hi = Math.ceil(idx)` 间线性插值得到 `baseRate`；若 `mod?.rateMul` 为有限正数则乘以 `mod.rateMul`，否则恒等返回 `baseRate`。

### 3.2 `games/beads/src/game/beads-game/feedback-fx.ts` & 批前调用点
- **新增公开方法 `beginPlaceBatch(): number`**（返回本批定档后的 `_placeScaleBase`）：
  - 调用 `advancePlaceScaleBase(this._placeScaleBase, this._pulseClock - this._placeBatchAtMs, NORMAL_AUDIO_CADENCE)` 更新 `_placeScaleBase`，更新 `_placeBatchAtMs = this._pulseClock`，递增 `_activeBatchId`，置位 `_batchOpenForGroup = true`、`_batchOpenForFlight = true`（确保同一批内随后的 `pushGroupLand` 与 `pushTrayToBoard`/`pushBoardToBoard` 共享同一批基准，**绝不双计顺延**）。
- **兼容直调 `FeedbackFx` 的既有单测（无 `beginPlaceBatch()` 调用时）**：
  - `pushGroupLand` 在 `!this._groupLandFx` 且 `!this._batchOpenForGroup` 时自动调用内部 `_advancePlaceBatchScale()` 并标记 `_batchOpenForGroup = true`、`_batchOpenForFlight = false`；消费完毕/新批开启时复位。
  - `_pushFlight` 在 `kind !== FLIGHT_KIND_BOARD_TO_TRAY && order === 0` 时：若 `_batchOpenForFlight` 为 `true` 则直接沿用当前批并清 `_batchOpenForFlight = false`；若当前批已被上一批 `order === 0` 领用（并发 `< 200ms` 连批），自动调用 `_advancePlaceBatchScale()` 开启新批！
- **并发飞行零分配游标隔离**：
  - `FlightSlot` 新增预分配原始字段 `batchId: number`、`batchBase: number`（在 `_flights` 构造期初始化，热路径零 `new` / 零 `Map`）。
  - 用 2 槽静态字段（`_beatCursorId0/_beatCursorOrd0` 与 `_beatCursorId1/_beatCursorOrd1`）追踪最近 2 批并发落子游标：批 `f.batchId` 命中对应槽则沿该槽步进 `+1`，未命中则覆盖较旧槽并以 `f.batchBase` 起步；调用 `samplePentatonicRate(idx)` 算 `rate`；`!lastInBatch` 仍受 `AUDIO_PLACE_BEAT_MIN_INTERVAL * 1000`（35ms）地板抽稀且被抽稀拍不推进游标；`lastInBatch === true` 强制放行。
  - `resetForLevel()` 重置 `_placeScaleBase = 0`、`_placeBatchAtMs = -Infinity`、`_activeBatchId = 0`、`_batchOpenForGroup = false`、`_batchOpenForFlight = false` 与双槽游标。
- **三处生产落子批前调用 `beginPlaceBatch()`**：
  - `games/beads/src/game/beads-game.ts`：`_placeSelected()` 放置循环前（仅确认本次会落子或首颗落子前调一次，避免被拒/空循环误推进音阶！）与 `trayRestore` 归位循环前（`plan.length > 0` 时调一次）；
  - `games/beads/src/game/beads-game/board-tap-router.ts`：`directFill()` 确认至少有 1 颗成功落格的首颗处调一次 `this._host.fx.beginPlaceBatch()`（⛔ 失败/未落子时不得误推音阶）。

### 3.3 `effects-dispatch.ts` & `beads-game.ts`（普通模式超时静默）
- `games/beads/src/game/beads-game/effects-dispatch.ts`：
  - `attachAudioCues(bus, sfx, isBatchLanding = () => false, isNormalMode = () => false)`：
    - `combo:break` 回调改为读取 `payload.reason`；当 `reason === 'timeout' && isNormalMode()` 时直接 `return`（不调用 `sfx(AUDIO_CLIP_COMBO_BREAK)`）；`reason === 'wrong'` 或 `isNormalMode() === false` 照常派发 `AUDIO_CLIP_COMBO_BREAK`。
- `games/beads/src/game/beads-game.ts`：
  - `_subscribe()` 调用 `attachAudioCues(bus, (clipId, opts) => this._sfx(clipId, opts), () => this._fx.groupLanding, () => this._mode === 'normal')`；
  - `_emit()` 在衍生 `haptic:trigger` 前：若 `type === 'combo:break' && this._mode === 'normal' && (payload as { reason?: string }).reason === 'timeout'` 直接 `return`（总线上 `combo:break` 事件仍照常 emit，仅跳过 `heavy` 震动）。
- `games/beads/design/audio/audio-events.md`：
  - `§3.2` `sfx_place` 行补充 8 档 `NORMAL_AUDIO_CADENCE`、`scaleBaseMax = 4` 与 `AUDIO_HEARABLE_FLASH_HZ = 3` 机验注；
  - `§4` `A05-10` 行同步写明：`[WXG-T-1166 · TODO-AV-03]` 普通模式 `reason='timeout'` 在派发层静默（零 `sfx_combo_break`、零 `heavy` 震动，总线事件不变）；普通模式 `reason='wrong'` 与冲刺模式两种 `reason` 保持原声震。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/tests/audio-cadence.test.ts`

### 允许修改
- `games/beads/design/audio/audio-events.md`（仅 `§3.2` `sfx_place` 注与 `§4` `A05-10` 行）
- `games/beads/src/config/tuning/audio.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/tests/audio-dispatch.test.ts`
- `games/beads/tests/effects-dispatch.test.ts`
- `games/beads/tests/flow-audit-regressions.test.ts`（仅必要注释/边界兼容，禁削弱核心断言）
- `games/beads/cocos/assets/scripts/game/**`（仅经 `pnpm run framework:sync` 生成）
- `ctx/{index.json,BUDGET.md,hot-files.md}`、`memory/INDEX.md`（仅经 `pnpm run ctx:build` 生成）
- `production/specs/beads-av-03-audio-cadence/tasks.md`
- `production/specs/beads-av-03-audio-cadence/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**` 与 `games/breakout/**`
- ⛔ `games/beads/design/gdd/systems-index.md`（本单零改动 `§3.12` 冻结值）
- ⛔ `games/beads/src/config/audioAssets.ts` 与 `games/beads/audio/bgm_porch.mp3`
- ⛔ `games/beads/src/view/**` 与 `games/beads/tests/__fixtures__/**`（UI 金样与封箱夹具零改动）
- ⛔ `games/beads/tests/place-combo.test.ts`（须原样全绿，证总线契约零破坏）
- ⛔ 工作区既有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）

## 5. Out of Scope（明确不做）

- ❌ `TODO-AV-04`（按珠面材质木质/水晶/磨砂差异化微振动强度与具体音色微调表及运行时读取皮肤材质接线）
- ❌ 修改 `systems-index.md §3.12` 既有冻结常量或新增/删除任何 clip id（`AUDIO_CLIP_TOTAL` 维持 `22`）
- ❌ 修改 `gen-sfx.mjs` 或重产 `audioAssets.ts`
- ❌ 修改 `packages/framework/src/core/audio/audio.ts` 或 `audio-synth.ts`
- ❌ 新增 UI 音阶设置项或修改 `src/view/**`

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 调参表结构、8 档音域与 AV-04 预留调制纯函数
- **WHEN** 校验 `NORMAL_AUDIO_CADENCE`、`AUDIO_PLACE_PENTATONIC_RATES`、`samplePentatonicRate` 与 `advancePlaceScaleBase`
- **THEN** ① `NORMAL_AUDIO_CADENCE` 各字段与 `AUDIO_PLACE_*` / `AUDIO_HEARABLE_FLASH_HZ` 一致且被 `Object.freeze`；② `AUDIO_PLACE_PENTATONIC_RATES` 长度 `8`、首项 `1.0`、严格单调递增、末项 `2.245 <= 2.245`、前 6 项 `[1.0, 1.122, 1.26, 1.498, 1.682, 2.0]` 兼容既有单测；③ `AUDIO_PLACE_SCALE_BASE_MAX === 4`（保留顶部 3 档给批内爬升）；④ `samplePentatonicRate` 覆盖负索引/超尾索引/NaN/空表/半档插值/AV-04 `rateMul` 正常与非法值安全防御。

### Scenario S2: `2.5s` 连续窗抬升封顶、`< 200ms` 并发连批与阶梯静默回落
- **WHEN** 在 `FeedbackFx` 与真实 `BeadsGame` 上执行连续多批、`< 200ms` 并发两批、精确边界 `2500ms` 与超窗 `2501ms` / `5100ms` 停顿
- **THEN** ① 窗内连推 10 批后起音基准封顶于 `4`（`1.682`），且该批 4 颗珠仍严格爬升至 `2.245`（不贴顶变平）；② Batch 1 发出后 `80ms`（`< 200ms`，`_groupLandFx` 仍存活）立即触发 Batch 2，Batch 2 基准音正确顺延 `+0.5` 并续期 `2.5s` 窗，两批在途触底互不污染游标；③ 从 `base = 2.5` 停顿精确 `2500ms` 仍算窗内推进至 `3.0`；停顿 `2501ms`（越 1 窗）静默回落至 `1.5`；再停顿 `5100ms`（越 2 窗）静默归零 `0`；④ 被拒绝/未落子操作不误推进音阶基准，`resetForLevel()` 彻底清零。

### Scenario S3: 普通模式 `combo:break(timeout)` 静默 vs 错色与冲刺模式照旧
- **WHEN** 分别在普通模式（`normal`）和冲刺模式（`sprint`）触发 `combo:break(timeout)` 与 `combo:break(wrong)`
- **THEN** ① 普通模式连放后停顿 `> COMBO_WINDOW_S (5s)` ⇒ 总线仍广播 `combo:break { reason: 'timeout' }`（`place-combo.test.ts` 原样全绿），但 `AUDIO_CLIP_COMBO_BREAK` 计数为 `0` 且 `haptic('heavy')` 计数为 `0`；② 普通模式错色落子 ⇒ 仍派发 `AUDIO_CLIP_COMBO_BREAK` + `AUDIO_CLIP_REJECT` 与 `haptic('heavy')`；③ 冲刺模式 `timeout` 与 `wrong` ⇒ 均照常派发 `AUDIO_CLIP_COMBO_BREAK` 与 `haptic('heavy')`。

### Scenario S4: `AUDIO_HEARABLE_FLASH_HZ ≤ 3 Hz` 全周期红线、`~35ms` 抽稀与零视觉回归
- **WHEN** 运行 `audio-cadence.test.ts` 及全量回归套件
- **THEN** ① `AUDIO_HEARABLE_FLASH_HZ === 3`；② 告急心跳（`1 / AUDIO_URGENT_BEAT_PERIOD = 1 Hz` 且 `1 / AUDIO_URGENT_MIN_INTERVAL <= 3 Hz`）、错误拒绝（`1 / AUDIO_REJECT_MIN_INTERVAL = 2 Hz`）、满槽防御（`1 / AUDIO_TRAYFULL_MIN_INTERVAL = 1 Hz`）以及 BGM 合成回退轨任意半开 `[t, t + 1000)` 毫秒窗口内去重起音数 `<= 3` 全部严格满足 `<= AUDIO_HEARABLE_FLASH_HZ`；③ 真实 `BeadsGame` 8 颗批量落子受 `AUDIO_PLACE_BEAT_MIN_INTERVAL (0.035s)` 抽稀，相邻非末拍间隔 `>= 33ms`（2 帧）、总拍数落 `[3, 6]`、窗长 `<= 250ms`、单帧发声数 `<= AUDIO_MAX_PER_FRAME (6)`；④ `ui-golden.test.ts`（13 态）、`bead-style-seal.test.ts`（S3 四腿）、`place-combo.test.ts`、`sprint.test.ts` 零修改夹具全绿。
