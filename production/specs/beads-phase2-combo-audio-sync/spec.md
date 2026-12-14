# Spec: 阶段 2 感官升级包 B——动作拍连击重做与触底声画同拍

- **Feature**: `beads-phase2-combo-audio-sync`
- **Task ID**: `WXG-T-1286`（收编 `WXG-T-1276` `TODO-J2-1`、`WXG-T-1277` `TODO-J2-2`、`WXG-T-1278` `TODO-J3-1`；顺带收编包 A 非阻断 `[P2-1]` 与挂接 `WXG-T-1185`/`1188` 真机复听位）
- **Target**: `games/beads`（含对应 Cocos 镜像 + §3.12 v2.24 文档三件套；**零改动 `packages/framework`**）
- **Orchestration Mode**: `跨域编排子包`（隶属 `WXG-T-1273` 阶段 2 `2.8b` 感官升级四包之包 B；设计口径已在总规划与本单 Q1–Q4 拍板定案）
- **Base Commit**: `7413fed743f385ab05a5252425815ebb8338fb1c`
- **Authoritative Sources**:
  - 玩法感官规划正本：`production/plans/2026-12-14-beads-gameplay-juice-upgrade.md`（J-D2 / J-D3 / 支柱二 / 支柱三）
  - 数值与冻结常量真源：`games/beads/design/gdd/systems-index.md`（§3.8 零位移/≤3Hz、§3.10 连击、§3.12 音频、§3.16 飞行）
  - 音频规格正本：`games/beads/design/audio/audio-events.md`、`games/beads/design/audio/audio-spec.md`
  - 结算连击同文真源：`games/beads/src/systems/clear-panel.ts`（`CLEAR_COMBO_TIER2_PREFIX = '一气呵成'`、`CLEAR_COMBO_TIER3_PREFIX = '行云流水'`）
  - 世界观护栏：`games/beads/design/worldview-bible.md`（暖木手作工坊、暖琥珀顶灯光色源）
  - 知识库必读教训：`K-038`（真输入链校验）、`K-052`（动效触底时刻属玩法时序）、`K-174`（派生不二次登记）、`K-190`（冻结表改值须 §3+changelog+落码同批）、`K-241`（闭式不等式验可达性）、`K-243`（存量/环境红只报不修）、`K-245`（多帧快照对比防数组别名）、`K-249`（固定槽动效池边界）、`K-250`（真机小喇叭下限）、`K-251`（真机听检不以 harness 冒充）、`K-258`（热路径预分配槽须同形）

---

## 1. 背景与已拍板口径（2026-12-14 用户全量确认 Q1–Q4 = A）

现役连击与音频存在四处核心爽感断点：① `_flushPlaceCombo` 在点击第 0 帧即点火，比末珠触底（155–235ms）抢跑一个身位；② 普通模式按颗累加，1 批落 7 颗即直接灌满 Lv3，且升至 Lv3 后永久静默；③ `drawComboVfx` 仍为 4 个 3px 白点 / 12px 硬色条 / 浅灰横条，且普通关 `combo:up` 和弦被硬静音；④ 批量流珠一刀切 70ms 地板 / 3 拍上限，音域收窄至 1.498× 且高音反降 18%，`sfx_place` 基准偏弱（`×0.80`）。

用户已拍板四项边界（**执行端不得偏离**）：
- **Q1 = A**：普通模式**托盘批量落子**与**盘内直填批量落子**均按「1 批有效落子 = `+1` 动作拍」计连击（冲刺模式按颗计分零改动）；盘→托取回在活跃连击期内续期半窗（`+2.5s` 上限钳 `COMBO_WINDOW_S = 5.0s`，不增 streak）；连击特效、工艺飘字与 `combo:up` 严格在**末珠真实触底帧**同步点火。
- **Q2 = A**：同步走 **`systems-index.md §3.12` v2.24 变更单三件套**（`AUDIO_PLACE_BEAT_MIN_INTERVAL` `0.070 → 0.060 s`、`AUDIO_PLACE_BATCH_MAX_BEATS` `3 → 5`），落码 `2–5` 拍自适应流珠表、8 档音阶拓宽至 `1.682×`、`MATERIAL_PLACE_RATE_MAX = 1.85`、`placeVolumeForRate` 减益 `-18% → -6%`、`sfx_place` 基准 `×0.80 → ×0.92`、恢复普通关柔和连击和弦（`×0.65/0.72/0.78`，Lv3 `+3` 里程碑 `@1.06×`）。
- **Q3 = A**：**保持 `ux-spec.md §5` 现行三档时长不变**（`COMBO_VFX_LV1_MS=200` / `LV2=150` / `LV3=350`）与 `COMBO_PARTICLE_COUNT=4`、`comboPseudoShake` 签名兼容；升级三档绘制为暖金菱形星芒 / 双环 / 柔焦暖琥珀四边灯晕 / 45° 金辉斜扫，并新增独立零分配**短瞬工艺飘字池**（`500/650/750ms`）与**高档续连微脉冲槽**（`200ms`），守 D6（零实时分数/零倍率/零常驻 HUD）。
- **Q4 = A**：顺带收编包 A 非阻断项 **`[P2-1]`**（`play-page.ts` 邻珠涟漪 `30ms` 延迟窗防覆写 `deniedS` 守卫），并在 `checklist.md` 挂载 `WXG-T-1185`/`1188` 真机复听 `[R]` 勾选位。

---

## 2. 架构与工程红线

1. **零新增 `games/beads/src/**/*.ts`**、**零改 `packages/framework/**`**、**零触碰 `.scene`/`.prefab`/`.meta`**（L1–L3）。
2. **零改 `beads-game-types.ts` 与 `§4` 事件结构**：`combo:up` 保持 `{ streak, multiplier, tier }` 原形，普通关 `multiplier` 恒 `1`；Lv3 里程碑音由 `isNormalMode() && tier === 3 && streak > COMBO_STREAK_TIERS[2]` 派生判定。
3. **热路径零分配 & ES5 兼容**：所有待点火队列（4 槽）、工艺飘字池（4 槽）、星芒/飘字/斜扫 scratch 数组与对象均预分配复用；源码零对象展开（过 `check:es5spread`）、零 `Math.random()`（L4）、零裸 hex（复用 `BEAD_HIGHLIGHT_HEX` / `WOOD_CONTROL_INK.goldAccent` / `WOOD_CONTROL_INK.textPrimary`）。
4. **D6 与 §3.8 硬约束**：飘字只显示 `×N` / `一气呵成 ×N` / `行云流水 ×N`，绝不出现分数/倍率/常驻连击条；静态帧与空闲帧 0 新增命令（`ui-golden` 13/13 与 `bead-style-seal` 12/12 零漂移）；所有包络单峰 0 往复（≤3Hz）、无位移屏震、`reduceMotion` 全链路优雅退化。

---

## 3. 接口、数据与数值契约

### 3.1 `systems-index.md` v2.24 与同批文档三件套（K-190）

同批更新 4 份规范文档（保证 `check:frozen-values` A/B 面全绿）：
1. **`games/beads/design/gdd/systems-index.md`**（头注升 **v2.24 · WXG-T-1286**）：
   - **§3.12**：`AUDIO_PLACE_BEAT_MIN_INTERVAL` = **`0.060 s`**（小批默认抽稀地板；中/大批走 `placeCadenceForBatch` 48ms/42ms）；`AUDIO_PLACE_BATCH_MAX_BEATS` = **`5`**（自适应总上限：小批 3 / 中批 4 / 大批 5）；总线行备注 `sfx_place` 系数更新 `0.80 → 0.92`（`0.386`，仍 `< L4 0.420`）。其余 §3.12 冻结值（`AUDIO_CLIP_TOTAL=25`、三总线、3Hz、6/帧）**零改动**。
   - **§3.10**：`COMBO_WINDOW_S = 5.0 s` 与 `COMBO_STREAK_TIERS = [2, 4, 7]` 数值不动；补充说明普通关归位连击按「有效落子动作拍（含托盘落子与盘内直填，每批 `+1`）」计、取回活跃期续半窗 `+2.5s`（封顶 `5.0s`）、末珠触底点火；冲刺按颗计分零改动。
2. **`games/beads/design/gdd/systems-index-changelog.md`**：末尾追加 **v2.24** 变更行。
3. **`games/beads/design/audio/audio-events.md`**：§1 `combo:up` 行与 §3.2 `sfx_place` 行补记 v2.24（含等式更新，避免 B 面抓旧等式 `AUDIO_PLACE_BEAT_MIN_INTERVAL=0.070` / `AUDIO_PLACE_BATCH_MAX_BEATS=3` / `MATERIAL_PLACE_RATE_MAX=1.75`；旧史证保留按 K-053 加「旧值/历史」标注）。
4. **`games/beads/design/audio/audio-spec.md`**：§2.2 L2 `sfx_place` 改为 `SFX×0.92（0.386）` 并注明 L1 < L2 ≤ L3 ≤ L4（`0.260 < 0.386 ≤ 0.399 ≤ 0.420`）。

### 3.2 音频调参、材质上限与派发契约（J3-1）

1. **`games/beads/src/config/tuning/audio.ts`**（引入 `IMPACT_TIER_MED_MIN, IMPACT_TIER_BIG_MIN` 自 `./motion.js`，单向无环）：
   - 更新冻结镜像：
     - `AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.060`
     - `AUDIO_PLACE_BATCH_MAX_BEATS = 5`
   - 新增自适应流珠常量与纯函数（**返回预分配深冻结对象，零分配**）：
     - `export interface BatchAudioCadence { readonly maxBeats: number; readonly minIntervalSec: number; }`
     - `AUDIO_PLACE_CADENCE_SMALL_MAX_BEATS = 3`、`AUDIO_PLACE_CADENCE_SMALL_MIN_INTERVAL = AUDIO_PLACE_BEAT_MIN_INTERVAL`（`0.060`）
     - `AUDIO_PLACE_CADENCE_MED_MAX_BEATS = 4`、`AUDIO_PLACE_CADENCE_MED_MIN_INTERVAL = 0.048`
     - `AUDIO_PLACE_CADENCE_BIG_MAX_BEATS = AUDIO_PLACE_BATCH_MAX_BEATS`（`5`）、`AUDIO_PLACE_CADENCE_BIG_MIN_INTERVAL = 0.042`
     - `AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL = 1.12`（大批 `batchSize >= IMPACT_TIER_BIG_MIN` 末拍重音叠乘，经 `applyMaterialVolume` 钳至 `[0.5, 1.0]` 防爆音）
     - `export function placeCadenceForBatch(batchSize: number): BatchAudioCadence`：
       - `!Number.isFinite(batchSize) || batchSize < IMPACT_TIER_MED_MIN`（`< 4`）⇒ 小批 `{ maxBeats: 3, minIntervalSec: 0.060 }`；
       - `batchSize < IMPACT_TIER_BIG_MIN`（`4..8`）⇒ 中批 `{ maxBeats: 4, minIntervalSec: 0.048 }`；
       - `batchSize >= IMPACT_TIER_BIG_MIN`（`≥ 9`）⇒ 大批 `{ maxBeats: 5, minIntervalSec: 0.042 }`。
   - 五声音阶与高音等响度：
     - `AUDIO_PLACE_PENTATONIC_RATES = Object.freeze([1.0, 1.059, 1.122, 1.26, 1.335, 1.498, 1.587, 1.682])`（8 档严格单调，尾档 `1.682`；`AUDIO_PLACE_SCALE_BASE_MAX = 4` 不变）。
     - `placeVolumeForRate(rate: number)`：非有限或 `≤ 1` ⇒ `1`；`rate ∈ (1, 1.682]` ⇒ `1 - 0.06 * Math.min(1, (rate - 1) / 0.682)`；`> 1.682` ⇒ `0.94`（单调不增）。
   - 普通关柔和连击和弦常量：
     - `AUDIO_NORMAL_COMBO_VOL_T1 = 0.65`、`AUDIO_NORMAL_COMBO_VOL_T2 = 0.72`、`AUDIO_NORMAL_COMBO_VOL_T3 = 0.78`、`AUDIO_NORMAL_COMBO_MILESTONE_RATE = 1.06`。
2. **`games/beads/src/config/bead-material-feedback.ts`**：
   - `MATERIAL_PLACE_RATE_MAX = 1.85`（K-241 闭式验算：`jelly` 顶档 `1.682 × 1.06 = 1.78292 ≤ 1.85`）。
3. **`games/beads/src/config/audio-voices.ts`**：
   - `VOICE_TABLE[AUDIO_CLIP_PLACE].gain = AUDIO_BUS_GAIN_SFX * 0.92`（`0.3864`）。
4. **`games/beads/src/game/beads-game/effects-dispatch.ts`**：
   - `bus.on('combo:up', (payload) => ...)`：
     - 冲刺模式（`!isNormalMode()`）：保持 `sfx(AUDIO_CLIP_COMBO_T1/T2/T3)` 零改动；
     - 普通模式（`isNormalMode()`）：解除静音，改为柔和增益派发：
       - `tier === 1` ⇒ `sfx(AUDIO_CLIP_COMBO_T1, { volume: AUDIO_NORMAL_COMBO_VOL_T1 })`
       - `tier === 2` ⇒ `sfx(AUDIO_CLIP_COMBO_T2, { volume: AUDIO_NORMAL_COMBO_VOL_T2 })`
       - `tier === 3` ⇒ 若 `streak > COMBO_STREAK_TIERS[2]`（`> 7`，即 `+3` 里程碑），传 `{ volume: AUDIO_NORMAL_COMBO_VOL_T3, rate: AUDIO_NORMAL_COMBO_MILESTONE_RATE }`，否则 `{ volume: AUDIO_NORMAL_COMBO_VOL_T3 }`；
       - `tier <= 0` 或非 1/2/3 ⇒ 零发声。

### 3.3 动作拍连击、半窗续期与触底同步点火（J2-1）

1. **`games/beads/src/config/tuning/gameplay.ts`**：
   - 保持 `COMBO_WINDOW_S = 5.0`、`COMBO_STREAK_TIERS = [2, 4, 7]` 不变；
   - 新增派生工程常量：`COMBO_RETRIEVE_EXTEND_S = COMBO_WINDOW_S / 2`（`2.5`）、`COMBO_MILESTONE_STEP = 3`。
2. **`games/beads/src/game/beads-game/board-tap-router.ts`**：
   - `BoardTapRouterHost.onDirectFillCompleted(placedCount: number, lastRow?: number, lastCol?: number, pushedFlight?: boolean): void`（新增 3 个可选参，兼容零破坏）。
   - `tryDirectFill` 内记录 `let pushedAnyFlight = false` 与最后成功落格 `(lastRow, lastCol)`；每颗 `pushBoardToBoard` 返回 `true` 则置 `pushedAnyFlight = true`；落盘守恒核验后调用 `this._host.onDirectFillCompleted(used, lastRow, lastCol, pushedAnyFlight)`。
3. **`games/beads/src/game/beads-game/feedback-fx.ts`**：
   - `FeedbackFxHost` 新增可选回调：`onPlaceBatchLanded?(batchId: number, row: number, col: number): void`。
   - 新增只读属性：`get activeBatchId(): number { return this._activeBatchId; }`。
   - `_stepFlights`：当落子飞行（`f.kind !== FLIGHT_KIND_BOARD_TO_TRAY`）触底且 `f.lastInBatch` 时，在 `_fireFlightBeat(f)` 与 `_registerFlightImpact(...)` **之后同帧**触发 `this._host.onPlaceBatchLanded?.(f.batchId, f.toRow, f.toCol)`。
   - `_fireFlightBeatAt` 与 `stepLandings`：抽稀条件统一读 `const cadence = placeCadenceForBatch(batchSize)`：
     - `!lastInBatch && (now - this._flightBeatAtMs < cadence.minIntervalSec * 1000 || fired >= cadence.maxBeats - 1)` ⇒ 跳过；末拍 `lastInBatch` 仍强制放行（`minInterval = 0`）。
   - 新增零分配计时态与公开方法（`resetForLevel()` 全部归零，`stepPresentation()` 步进自清）：
     - 定长 4 槽工艺飘字池 `_comboToasts`（构造期预分配）：`armComboToast(streak: number, tier: number, row: number, col: number): void`（时长：`tier <= 1 ? COMBO_TOAST_LV1_MS : tier === 2 ? COMBO_TOAST_LV2_MS : COMBO_TOAST_LV3_MS`；满槽逐出 `elapsedMs` 最大者）。
     - 高档续连微脉冲单槽：`_comboPulseElapsedMs = -1` / `_comboPulseTier = 0` / `_comboPulseRow = -1` / `_comboPulseCol = -1`；`armComboPulse(tier: number, row: number, col: number): void`（时长 `COMBO_PULSE_MS`）。
4. **`games/beads/src/game/beads-game.ts`**：
   - **定长 4 槽待点火连击队列 `_pendingCombos`**（构造期预分配 `{ active, batchId, streak, tier, kind: 0|1|2|3|4, row, col }`，`1=tierUp, 2=milestone, 3=pulse, 4=toastOnly`）。
   - **动作拍计数 `_armPlaceActionBeat(row: number, col: number, batchId: number, pushedFlight: boolean)`**（仅 `this._mode === 'normal'`）：
     - 同步更新 `_placeWindow = COMBO_WINDOW_S`、`_placeStreak += 1`、`_maxPlaceCombo = Math.max(_maxPlaceCombo, _placeStreak)`（保证 `level:cleared` / `clearMaxCombo` / 崩溃快照第 0 帧即得真实峰值）；
     - 判定动作拍类型：`tier = tierForStreak(_placeStreak)`；
       - `tier > _placeTier` ⇒ `_placeTier = tier`，`kind = 1`（`tierUp`）；
       - 否则若 `tier >= 3 && _placeStreak > COMBO_STREAK_TIERS[2] && (_placeStreak - COMBO_STREAK_TIERS[2]) % COMBO_MILESTONE_STEP === 0` ⇒ `kind = 2`（`milestone`：`×10/13/16...`）；
       - 否则若 `tier >= 2` ⇒ `kind = 3`（`pulse`：Lv2/Lv3 续连微光 + 飘字，不重发 `combo:up`）；
       - 否则若 `tier === 1` ⇒ `kind = 4`（`toastOnly`：如 `×3` 仅弹飘字）；
       - 否则（`streak === 1`）⇒ 不入队。
     - 若 `kind > 0` 且当前仍在 `'playing'`：若 `pushedFlight` 为真则写入 `_pendingCombos`（待 `onPlaceBatchLanded(batchId, row, col)` 触底帧引爆）；否则（池满退化无飞行）当帧立即执行 `_fireComboBeat(...)`。
   - **调用点收口**：
     - `_placeSelected`：**删除逐颗循环里的 `_armPlaceCombo`**；循环中记录 `pushedAnyFlight` 与 `(lastRow, lastCol)`，循环结束后若 `placedCount > 0 && this._mode === 'normal'` 调用一次 `_armPlaceActionBeat(lastRow, lastCol, this._fx.activeBatchId, pushedAnyFlight)`（替代旧 `_flushPlaceCombo`）；
     - `onDirectFillCompleted` 回调（`beads-game.ts`）：除既有引导退场门外，若 `placedCount > 0 && this._mode === 'normal'` 同样调用一次 `_armPlaceActionBeat(lastRow, lastCol, this._fx.activeBatchId, pushedFlight)`；
     - `retrieveBead` 成功入槽且 `flightOrder === 0`（覆盖单颗取回与整组取回首颗、整组只续一次）：若 `this._mode === 'normal' && this._placeStreak > 0 && this._placeWindow > 0`，执行 `this._placeWindow = Math.min(COMBO_WINDOW_S, this._placeWindow + COMBO_RETRIEVE_EXTEND_S)`（零增 streak、零发事件）。
   - **触底引爆与失效清理**：
     - `FeedbackFxHost.onPlaceBatchLanded(batchId, row, col)`：查找 `_pendingCombos` 中 `active && slot.batchId === batchId` 的槽位，立即 `slot.active = false`；若 `this._machine.current !== 'playing'` 直接丢弃（防过关/失败态泄漏）；否则执行 `_fireComboBeat`：
       - 必调 `this._fx.armComboToast(streak, tier, row, col)`；
       - `tierUp` / `milestone`：调 `this._fx.armCombo(comboVfxSpec(tier), row, col)` + 同帧防重（`_placeUpFrame !== _frameSeq`）后 `_emit('combo:up', { streak, multiplier: 1, tier })`；
       - `pulse`：调 `this._fx.armComboPulse(tier, row, col)`（不发 `combo:up`）。
     - `_breakPlaceCombo` 与 `_resetPlaceCombo`：清空 `_pendingCombos` 全部槽位（`active = false`），断连或换关后绝不迟发过时连击。
   - **`placeBeat` 回调音量**：
     - `const lastAccent = lastInBatch && (batchSize ?? 1) >= IMPACT_TIER_BIG_MIN ? AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL : 1;`
     - `volume: applyMaterialVolume(profile.place.volumeMul * placeVolumeForRate(finalRate) * lastAccent)`
     - `minInterval: lastInBatch ? 0 : placeCadenceForBatch(batchSize ?? 1).minIntervalSec`

### 3.4 三级连击视觉、短瞬工艺飘字与 `[P2-1]`（J2-2）

1. **`games/beads/src/config/tuning/motion.ts`**：
   - 保持 `COMBO_VFX_LV1_MS = 200` / `LV2 = 150` / `LV3 = 350` / `COMBO_SHAKE_SCALE_MAX = 1.015` / `COMBO_PARTICLE_COUNT = 4` **零改动**；
   - 新增：`COMBO_STAR_COUNT_LV1 = 6`、`COMBO_STAR_COUNT_LV2 = 8`、`COMBO_STAR_COUNT_LV3 = 8`、`COMBO_TOAST_POOL_MAX = 4`、`COMBO_TOAST_LV1_MS = 500`、`COMBO_TOAST_LV2_MS = 650`、`COMBO_TOAST_LV3_MS = 750`、`COMBO_TOAST_OFFSET_Y = 36`、`COMBO_TOAST_FLOAT_Y = 24`、`COMBO_PULSE_MS = 200`、`COMBO_SWEEP_ALPHA_MAX = 0.24`。
2. **`games/beads/src/systems/combo-vfx.ts`**（保留全部既有导出签名不变，新增 5 个零分配纯函数）：
   - `export interface ComboStarSample { x: number; y: number; radius: number; alpha: number; rot: number; }`
   - `export interface ComboToastSample { dy: number; scale: number; alpha: number; }`
   - `comboStarCount(tier: number): number`（1→6，2→8，3→8，其余 0）
   - `comboStarInto(index: number, count: number, progress: number, out: ComboStarSample): void`（单峰 0 往复，由内向外放射、半径由大缩微、α 1→0）
   - `comboToastText(streak: number, tier: number): string`（引用 `CLEAR_COMBO_TIER2_PREFIX` / `CLEAR_COMBO_TIER3_PREFIX`：`< 2` ⇒ `''`；`tier <= 1` ⇒ `×${streak}`；`tier === 2` ⇒ `一气呵成 ×${streak}`；`tier >= 3` ⇒ `行云流水 ×${streak}`；严守 D6 零分数/零倍率）
   - `comboToastEnvelopeInto(progress: number, tier: number, reduceMotion: boolean, out: ComboToastSample): void`（`reduceMotion`：`dy=0, scale=1`，仅淡入淡出；正常态：前 20% `easeOutBack` 弹入、全程平滑上浮 `COMBO_TOAST_FLOAT_Y`、后 35% 柔和淡出）
   - `comboPulseEnvelope(progress: number, reduceMotion: boolean): number`（0→peak→0 单峰，D1 减半不形变）
3. **`games/beads/src/game/state.ts` & `games/beads/src/game/snapshot-shards.ts`**：
   - `BeadsSnapshot` 新增 10 个特效片字段（同步登记进 `FX_SHARD_FIELDS`，`createInitialSnapshot` 初始化为 `0 / -1 / 定长 4 槽数组`）：
     `comboToastCount`, `comboToastStreaks`, `comboToastTiers`, `comboToastRows`, `comboToastCols`, `comboToastProgress`, `comboPulseProgress`, `comboPulseTier`, `comboPulseRow`, `comboPulseCol`。
4. **`games/beads/src/view/play-page.ts`**：
   - **`drawComboVfx` 重做**（全部复用模块级预分配 scratch 数组/对象，零裸 hex）：
     - `particles`（Lv1）：在 `(comboVfxRow, comboVfxCol)` 绘制 6 枚暖金菱形星芒（暖白芯 + `WOOD_CONTROL_INK.goldAccent` 金边，`reduceMotion` 减半静止淡出）。
     - `pseudoShake`（Lv2）：头部 `setTransform` 零改动；**仅当 `comboVfxRow >= 0 && comboVfxCol >= 0 && !snap.reduceMotion`** 时，在落点叠绘 8 枚暖金星芒 + 双层暖金细环（当 `row/col < 0` 如 `combo-shake.test.ts::shake-h` 时 0 命令，保持护栏测试 100% 兼容！）。
     - `burst`（Lv3）：淘汰旧 12px 硬条与 `palette.panel` 灰横条；改为① 落点 8 枚暖金星芒（`row/col >= 0 && !reduceMotion`）+ ② 盘面四边 **3 层柔焦暖琥珀灯晕**（`WOOD_CONTROL_INK.goldAccent` 由外向内递减 α，D1 柔和半透）+ ③ **45° 暖金珠面斜扫**（`!reduceMotion`，单峰 `α ≤ COMBO_SWEEP_ALPHA_MAX = 0.24`，复用 8-float scratch 平行四边形）。
     - **高档续连微脉冲**（`comboPulseProgress > 0`）：在 `(comboPulseRow, comboPulseCol)` 绘轻量暖金单峰光环 + 4 枚微星（`tier >= 3` 加轻柔四边暖金微晕 `α ≤ 0.14`；D1 仅保留落点轻圆）。
     - **短瞬工艺飘字**（`comboToastCount > 0`）：遍历 `0..comboToastCount-1`，计算钳制在 `[90, DESIGN_W-90] × [TRAY_BAND.yMax+36, HUD_BAND.yMin-36]` 内的坐标，绘暖焦糖浅影 + 暖白（Lv1）/ 暖金（Lv2/3）工艺文案（Lv3 伴 2 枚菱形小星），播完即归零，静态帧 0 命令。
   - **`[P2-1]` 收编**（`play-page.ts:1605-1616`）：邻珠涟漪判定补充 `deniedP <= 0` 且仅当 `rs !== 1` 时写入 `draft.scaleX / scaleY`，根治 30ms 延迟窗内与 `deniedS` 同格叠加时短暂覆写问题。

---

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增（1 件）
- `games/beads/tests/combo-audio-sync.test.ts`（包 B 专项单测，覆盖 §6 Scenario 1–6）

### 允许修改
1. **§3.12 v2.24 规范文档三件套（4 件）**：
   - `games/beads/design/gdd/systems-index.md`
   - `games/beads/design/gdd/systems-index-changelog.md`
   - `games/beads/design/audio/audio-events.md`
   - `games/beads/design/audio/audio-spec.md`
2. **源码（13 件，零新增 `.ts`）**：
   - `games/beads/src/config/tuning/audio.ts`
   - `games/beads/src/config/tuning/gameplay.ts`
   - `games/beads/src/config/tuning/motion.ts`
   - `games/beads/src/config/bead-material-feedback.ts`
   - `games/beads/src/config/audio-voices.ts`
   - `games/beads/src/systems/combo-vfx.ts`
   - `games/beads/src/game/state.ts`
   - `games/beads/src/game/snapshot-shards.ts`
   - `games/beads/src/game/beads-game/board-tap-router.ts`
   - `games/beads/src/game/beads-game/effects-dispatch.ts`
   - `games/beads/src/game/beads-game/feedback-fx.ts`
   - `games/beads/src/game/beads-game.ts`
   - `games/beads/src/view/play-page.ts`
3. **Cocos 镜像（由 `pnpm run framework:sync` 自动同步上述 13 件）**：
   - `games/beads/cocos/assets/scripts/game/**` 对应 13 个 `.ts` 文件（⛔ 不得手工新增或编辑 `.meta`）
4. **既有单测同步（6 件，仅随迁本单已拍板的新口径断言，⛔ 禁削弱覆盖）**：
   - `games/beads/tests/place-combo.test.ts`（适配动作拍 + 触底同步点火时序）
   - `games/beads/tests/audio-cadence.test.ts`（适配 §3.12 v2.24 地板 0.060s / 上限 5 拍 / 音阶 1.682× / 减益 -6% / 8 颗批自适应拍数）
   - `games/beads/tests/audio-dispatch.test.ts`（适配 `sfx_place ×0.92` 与普通关柔和连击和弦）
   - `games/beads/tests/effects-dispatch.test.ts`（适配普通关柔和连击和弦与 Lv3 里程碑 `@1.06×`）
   - `games/beads/tests/bead-material-feedback.test.ts`（适配 `MATERIAL_PLACE_RATE_MAX = 1.85`）
   - `games/beads/tests/flow-audit-regressions.test.ts`（适配 4/6/8 颗批量自适应流珠拍数与音阶表）
5. **交接包回填与索引（执行端仅勾选）**：
   - `production/specs/beads-phase2-combo-audio-sync/tasks.md`
   - `production/specs/beads-phase2-combo-audio-sync/checklist.md`
   - `ctx/index.json`（仅 pre-commit 自动重建时随动）

### 严格禁止触碰
- ⛔ `packages/framework/**`、`games/breakout/**`、`games/beads/src/game/beads-game-types.ts`、`games/beads/src/systems/sprint.ts`
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件
- ⛔ `games/beads/design/ux/ux-spec.md`、`games/beads/assets/audio/**`（包 C 才动素材与 `AUDIO_CLIP_TOTAL`）
- ⛔ 任何金样本 / 封箱夹具期望值（`tests/fixtures/**`、`tests/seal-fixture.ts`）与 `ctx/savings-baseline.json`
- ⛔ 存量红或环境红（如遇到本地环境差）一律**只报不修**（K-243）

---

## 5. Out of Scope（本单明确不做）

- 4 条新增真采样（`sfx_tray_land` + 三道具专属音，`AUDIO_CLIP_TOTAL 25→29`）与三道具专属演出（属**包 C** `WXG-T-1279/1281`）。
- 清色奖秒 `+Xs` 飞钟、取消选中缓落、托盘扩容展开与结算星屑/豆数滚动（属**包 D** `WXG-T-1282`）。
- 修改冲刺模式（Sprint）按颗计分、倍率 HUD 或 `COMBO_WINDOW_S` / `COMBO_STREAK_TIERS` 冻结数值。
- 修改 `ux-spec.md §5` 三档时长（200/150/350ms）或 `COMBO_PARTICLE_COUNT = 4`。

---

## 6. 验收场景（WHEN / THEN）

1. **Scenario 1（动作拍连击 + 盘内直填 + 取回半窗续期）**：
   - **WHEN** 普通模式一次性托盘批量落 7 颗珠（1 批），随后通过盘内直填再落 1 批（2 颗）；
   - **THEN** 第 1 批只计 `streak = 1`（`maxPlaceCombo = 1`、不升 Lv3、不触发 `combo:up`）；第 2 批（直填）计 `streak = 2` 升 Lv1；随后在 `t = 4.0s` 时执行盘→托整组取回（5 颗），`_placeWindow` 仅续期一次至 `min(5.0, 1.0 + 2.5) = 3.5s` 且 `streak` 维持 `2` 不递增；等待 `2.0s` 后再落 1 批仍不断连（总跨度 `6.0s > 5.0s` 不断连），而无活跃连击（`streak = 0`）时取回零动作。
2. **Scenario 2（末珠触底同步点火 + 断连/换关作废）**：
   - **WHEN** 普通模式连续落第 1 批、第 2 批（跨入 Lv1）；
   - **THEN** 第 2 批点击第 0 帧（飞行在途 `t < 155ms`）时 `comboVfx` 为空、`comboToastCount === 0`、零 `combo:up`；推进至本批末珠触底帧时，`comboVfx`（Lv1）、`comboToast`（`×2`）、`combo:up` 与 `sfx_combo_t1` 在**同一帧**同步触发；若在飞行在途期间发生错色断连或重开/换关，待点火队列被清空，末珠触底不再补发过时连击。
3. **Scenario 3（高档续连微脉冲 + Lv3 `+3` 里程碑）**：
   - **WHEN** 普通模式连续落子达 `streak = 4`（Lv2）、`5`、`6`、`7`（Lv3）、`8`、`9`、`10`（首个 `+3` 里程碑）；
   - **THEN** `4` 与 `7` 触发完整升档 VFX + `combo:up`；`5/6/8/9` 触发轻量 `comboPulseProgress > 0` + 工艺飘字（`一气呵成 ×5` / `行云流水 ×8`），**不重复发 `combo:up`**；`10` 触发满血 Lv3 `burst` + 飘字 `行云流水 ×10` + `combo:up(tier=3, streak=10)` 并以 `rate = 1.06` 播柔和 `sfx_combo_t3`。
4. **Scenario 4（§3.12 v2.24 自适应 2–5 拍流珠、1.682× 音阶与普通关柔和和弦）**：
   - **WHEN** 验证 `placeCadenceForBatch(1/4/9)`、`AUDIO_PLACE_PENTATONIC_RATES`、`placeVolumeForRate`、`MATERIAL_PLACE_RATE_MAX` 与普通关/大批端到端落珠；
   - **THEN** 小/中/大批返回预分配冻结对象（3拍/60ms、4拍/48ms、5拍/42ms）；音阶 8 档尾值 `1.682`，`jelly` 顶档 `1.682×1.06=1.78292 ≤ 1.85`；`placeVolumeForRate` 线性减益至 `0.94`；`VOICE_TABLE[sfx_place].gain === AUDIO_BUS_GAIN_SFX * 0.92`；大批末拍叠乘 `1.12` 且经 `applyMaterialVolume` 钳 ≤ `1.0`；普通关 `combo:up` 播放柔和音量 `0.65/0.72/0.78`，且 `AUDIO_HEARABLE_FLASH_HZ ≤ 3` 与单帧 `≤ 6` 全绿；`check:frozen-values` A/B 面零漂移。
5. **Scenario 5（三级视觉重做 + 短瞬工艺飘字守 D6 + `reduceMotion`）**：
   - **WHEN** 渲染 Lv1/Lv2/Lv3/续拍脉冲与工艺飘字，并分别测试 `reduceMotion = false / true` 与默认静态帧；
   - **THEN** Lv1 绘 6 枚暖金星芒、Lv2（`row/col >= 0`）绘 8 星芒+双环+整屏轻缩（`row/col < 0` 仍 0 命令守 `combo-shake.test.ts`）、Lv3 绘星芒+柔焦四边暖琥珀灯晕+45° 暖金斜扫（零 `palette.panel` 灰条）；飘字坐标钳在可视棋盘带内不压 HUD/托盘、文案无分数/倍率字样、播完自清；`reduceMotion` 下无形变无斜扫、飘字仅原地淡出；静态默认帧 `ui-golden` 13/13 与 `bead-style-seal` 12/12 逐字节零漂移。
6. **Scenario 6（`[P2-1]` 邻珠/denied 防覆写 + 冲刺模式零回归）**：
   - **WHEN** 某邻格在 `rippleElapsedMs = 15ms`（30ms 延迟窗内）或已有 `deniedP > 0` 时渲染盘面；同时运行冲刺模式全套单测；
   - **THEN** `draft.scaleX/scaleY` 保留 `deniedS` 不被 `neighborRippleScale` 覆写；冲刺模式按颗计分、倍率与 `combo-vfx`/`combo-shake`/`sprint` 零回归。
