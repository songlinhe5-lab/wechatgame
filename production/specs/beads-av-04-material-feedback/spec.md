# Beads AV-04 珠面材质差异化微振动与音色微调可扩展表 Spec

- **Feature**: `beads-av-04-material-feedback`
- **Task ID**: `WXG-T-1167`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（音频规格 `audio-events.md` + 材质反馈可扩展纯数据表 `bead-material-feedback.ts` + 音频/触觉运行时接线 `game-settings.ts` / `effects-dispatch.ts` / `feedback-fx.ts` / `beads-game.ts` + QA 机验）
- **Base Commit**: `d52acfb6380ec6f5e88a9c2b3f84e4033fd3cbaa`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（Track C `TODO-AV-04`）
  - `games/beads/src/config/bead-styles/registry.ts`（现役 4 款正式珠面：`facet-4` / `matte` / `jelly` / `pearl`）
  - `games/beads/src/config/tuning/bead-style.ts`（`FACET4_STYLE_ID` / `MATTE_STYLE_ID` / `JELLY_STYLE_ID` / `PEARL_STYLE_ID`）
  - `games/beads/src/config/tuning/audio.ts`（`AUDIO_PLACE_PENTATONIC_RATES`、`AudioPlaceModulation`、`AudioPlaceModulator`、`samplePentatonicRate`）
  - `games/beads/design/audio/audio-events.md`（`§3.2` `sfx_place / sfx_select` 限流与材质调制注）
  - `packages/framework/src/platform/minigame/drivers/wechat.ts`（L642–660：`wx.vibrateShort` 仅接受 `'light' | 'medium' | 'heavy'`，其余 `HapticKind` 退化 `wx.vibrateLong`）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/` 同域教训：`K-046`、`K-052`、`K-053`、`K-106`、`K-174`、`K-241`、`K-243`

## 1. Why & 用户拍板（Q1–Q4 = A）

`WXG-T-1166`（AV-03）已在 `tuning/audio.ts` 预留 `AudioPlaceModulation` / `AudioPlaceModulator` 签名与 `samplePentatonicRate` 的 `rateMul` 透传口，但只读侦察暴露出四处待闭环缺口：
1. **现役珠面池与计划泛例对齐**：可选珠面已收敛为 `facet-4`（经典四棱）/ `matte`（磨砂哑光）/ `jelly`（水晶果冻）/ `pearl`（珍珠贝母）四款（当前无 `wood` 珠面），需以现役 `beadStyle` 为键建纯数据可扩展表，未来新增 `wood` 等珠面只需增表项，池外/未知 id 安全回落 `facet-4` 基准。
2. **`volume` 透传缺口**：`AudioScheduler`（`packages/framework/src/core/audio/audio.ts`）及微信/抖音/Web/Synth 后端已原生支持 `opts.volume`，但 `GameSettings.sfx` 与 `effects-dispatch.ts::SfxOpts` 尚未声明并透传 `volume?: number`。
3. **微信短震安全边界**：`packages/framework/src/platform/minigame/drivers/wechat.ts` 仅将 `'light' | 'medium' | 'heavy'` 路由至 `wx.vibrateShort`，传入 `'selection'` 等会退化为 400ms `wx.vibrateLong()`；批量落子节拍目前写死 `i % 2 === 0 || lastInBatch` 与 `'light'`，无法表达材质触感差异。
4. **运行期实时读取**：`BeadsGame` 已有 `this._settings.values.beadStyle`，但音画/触觉派发层均未读取它，切珠面风格后听感与震感无变化。

用户已拍板 Q1–Q4 全选推荐案 **A**：
1. **Q1 材质键与映射**：直接绑定现役 4 款正式 `beadStyle`，纯数据表零代码扩展，未知/池外旧 id 安全回落 `facet-4` 基准（不伪造未注册风格进可选池）。
2. **Q2 音色微调作用面**：物理接触双音（`sfx_place` 批拍+单发 & `sfx_select` 含盘选 `1.12×` 叠乘），打通 `volume` + `rate` 透传，倍频硬钳 `[0.75, 2.40]`、音量钳 `[0.5, 1.0]`，不动错误/告急/UI/过关音。
3. **Q3 WeChat 安全双维微震**：严格限定 `MaterialShortHapticKind = Extract<HapticKind, 'light' | 'medium'>` 与 `null` 子集，双维区分 `placeHaptic` + `lastBeatHaptic` + `hapticBeatStride`：`facet-4`（`stride=2, light/light`）逐字等价现网、`matte`（`stride=3, light/light`）、`jelly`（`stride=1` 受 35ms 抽稀, `light/light`）、`pearl`（`stride=2, light/medium`）。
4. **Q4 冻结边界与改动范围**：零新音频资产、零改 `packages/framework/**`、零改 `systems-index.md §3.12`、零改 UI 视图与金样；新增 `games/beads/src/config/bead-material-feedback.ts`，接入实时 `beadStyle`（下一拍即生效），同步 `audio-events.md §3.2` 注记，新增 `games/beads/tests/bead-material-feedback.test.ts` 全量机验。

## 2. What Changes

- **材质反馈纯数据可扩展表**：新增 `games/beads/src/config/bead-material-feedback.ts`，定义 4 款现役珠面 `BEAD_MATERIAL_FEEDBACK_TABLE`、`DEFAULT_BEAD_MATERIAL_FEEDBACK` 及零分配纯函数 `resolveBeadMaterialFeedback`、`modulatePlaceByMaterial`、`applyMaterialAudioRate`、`applyMaterialVolume`、`shouldVibrateOnPlaceBeat`。
- **`volume` 透传与 `effects-dispatch` 接入**：`GameSettings.sfx` 与 `SfxOpts` 增加可选 `volume?: number`；`effects-dispatch.ts` 新增 `hapticKindForMaterial` 并给 `attachAudioCues` 增加可选第五参 `getMaterialId?: () => string`（仅调制 `sfx_place`/`sfx_select`）。
- **`FeedbackFx` 与 `BeadsGame` 实时接线**：`FeedbackFxHost.placeBeat` 补充第 4 参 `order?: number`（并收敛 `_placeBeatRate` 复用 `samplePentatonicRate`）；`BeadsGame` 实时读取 `this._settings.values.beadStyle`，驱动批拍/单发/选珠音效与安全双维微震。
- **规格同步与自动化守卫**：更新 `games/beads/design/audio/audio-events.md §3.2` 注记；新增 `games/beads/tests/bead-material-feedback.test.ts`，同步扩展 `games/beads/tests/effects-dispatch.test.ts`。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/config/bead-material-feedback.ts`（新增纯数据模块，DAG 零循环）
- **唯一允许导入**：`type HapticKind`（`@wxgame/framework`）、`FACET4_STYLE_ID`/`MATTE_STYLE_ID`/`JELLY_STYLE_ID`/`PEARL_STYLE_ID`（`./tuning/bead-style.js`）、`type AudioPlaceModulation`/`type AudioPlaceModulator`（`./tuning/audio.js`）。
- **导出常量与类型**：
  ```ts
  export type MaterialShortHapticKind = Extract<HapticKind, 'light' | 'medium'>;

  export const MATERIAL_PLACE_RATE_MAX = 2.4;
  export const MATERIAL_RATE_MIN = 0.75;
  export const MATERIAL_VOLUME_MIN = 0.5;
  export const MATERIAL_VOLUME_MAX = 1.0;

  export interface BeadMaterialFeedbackProfile {
    readonly id: string;
    readonly place: Readonly<Required<AudioPlaceModulation>>;
    readonly select: Readonly<Required<AudioPlaceModulation>>;
    readonly placeHaptic: MaterialShortHapticKind | null;
    readonly lastBeatHaptic: MaterialShortHapticKind | null;
    readonly hapticBeatStride: number;
  }
  ```
- **冻结数据表 `BEAD_MATERIAL_FEEDBACK_TABLE: Readonly<Record<string, BeadMaterialFeedbackProfile>>`（表体、每条 profile、每条内嵌 `place`/`select` 全部 `Object.freeze`）**：

| `id` | `place.rateMul` | `place.volumeMul` | `select.rateMul` | `select.volumeMul` | `placeHaptic` | `lastBeatHaptic` | `hapticBeatStride` | 说明 |
|---|---:|---:|---:|---:|---|---|---:|---|
| `FACET4_STYLE_ID` (`'facet-4'`) | `1.0` | `1.0` | `1.0` | `1.0` | `'light'` | `'light'` | `2` | 基准恒等（逐字等价现网） |
| `MATTE_STYLE_ID` (`'matte'`) | `0.94` | `0.92` | `0.95` | `0.92` | `'light'` | `'light'` | `3` | 磨砂哑光柔和低沉（更稀疏震动） |
| `JELLY_STYLE_ID` (`'jelly'`) | `1.06` | `0.96` | `1.08` | `0.96` | `'light'` | `'light'` | `1` | 水晶果冻清脆（最高档 `2.245×1.06=2.3797 ≤ 2.40`） |
| `PEARL_STYLE_ID` (`'pearl'`) | `1.02` | `0.98` | `1.03` | `0.98` | `'light'` | `'medium'` | `2` | 珍珠贝母温润，末拍轻稳收尾 |

- `export const DEFAULT_BEAD_MATERIAL_FEEDBACK: BeadMaterialFeedbackProfile` = `BEAD_MATERIAL_FEEDBACK_TABLE[FACET4_STYLE_ID]!`（恒等基准）。
- **零分配纯函数**：
  - `export function resolveBeadMaterialFeedback(materialId?: string, table: Readonly<Record<string, BeadMaterialFeedbackProfile>> = BEAD_MATERIAL_FEEDBACK_TABLE): BeadMaterialFeedbackProfile`
    - 若 `typeof materialId === 'string' && materialId.length > 0 && Object.prototype.hasOwnProperty.call(table, materialId)` → 返回 `table[materialId]!`（⛔ 不用 `in` / `table[key]` 直查，防 `toString`/`__proto__`/`constructor` 原型键误命中）；否则返回 `DEFAULT_BEAD_MATERIAL_FEEDBACK`。
  - `export const modulatePlaceByMaterial: AudioPlaceModulator = (_baseRate, materialId) => resolveBeadMaterialFeedback(materialId).place;`
  - `export function applyMaterialAudioRate(baseRate: number, rateMul: number, maxRate: number = MATERIAL_PLACE_RATE_MAX): number`
    - 若 `!Number.isFinite(baseRate) || baseRate <= 0` → 返回 `1`；
    - 取 `safeMax = Number.isFinite(maxRate) && maxRate >= MATERIAL_RATE_MIN ? maxRate : MATERIAL_PLACE_RATE_MAX`；
    - 若 `!Number.isFinite(rateMul) || rateMul <= 0` → 将 `baseRate` 钳至 `[MATERIAL_RATE_MIN, safeMax]`；否则将 `baseRate * rateMul` 钳至 `[MATERIAL_RATE_MIN, safeMax]`。
  - `export function applyMaterialVolume(volumeMul: number): number`
    - 若 `!Number.isFinite(volumeMul) || volumeMul <= 0` → 返回 `1`；否则钳至 `[MATERIAL_VOLUME_MIN, MATERIAL_VOLUME_MAX]`。
  - `export function shouldVibrateOnPlaceBeat(order: number, lastInBatch: boolean, profile: BeadMaterialFeedbackProfile): MaterialShortHapticKind | null`
    - 若 `lastInBatch` → 返回 `profile.lastBeatHaptic`；
    - 否则若 `profile.placeHaptic === null` → 返回 `null`；
    - 否则 `const stride = Number.isFinite(profile.hapticBeatStride) && profile.hapticBeatStride >= 1 ? Math.floor(profile.hapticBeatStride) : 2;`；当 `order <= 0 || order % stride === 0` 返回 `profile.placeHaptic`，否则返回 `null`。

### 3.2 `game-settings.ts` & `effects-dispatch.ts`
- `games/beads/src/game/beads-game/game-settings.ts`：
  - `sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void` 将 `volume: opts?.volume` 透传给 `this._host.services?.audio.play(clipId, { ... })`。
- `games/beads/src/game/beads-game/effects-dispatch.ts`：
  - `SfxOpts` 新增 `readonly volume?: number;`；
  - 新增 `export function hapticKindForMaterial(type: string, materialId?: string): HapticKind | undefined`：
    - 当 `type === 'bead:placed'` 时返回 `resolveBeadMaterialFeedback(materialId).placeHaptic ?? undefined`；
    - 其余事件委托 `hapticKindFor(type)`（保留原 `hapticKindFor(type)` 签名与行为零改动）；
  - `attachAudioCues(bus, sfx, isBatchLanding = () => false, isNormalMode = () => false, getMaterialId?: () => string)`：
    - 未传 `getMaterialId` 时行为与现网 100% 恒等；
    - 传入 `getMaterialId` 时：
      - `bead:placed`（`!isBatchLanding()`）：解析 `profile = resolveBeadMaterialFeedback(getMaterialId())`，若 `profile.place.rateMul === 1 && profile.place.volumeMul === 1` 则 `sfx(AUDIO_CLIP_PLACE)`，否则传入 `{ rate: applyMaterialAudioRate(1, profile.place.rateMul), volume: applyMaterialVolume(profile.place.volumeMul) }`；
      - `tray:selected`：若 `profile.select.rateMul === 1 && profile.select.volumeMul === 1` 则 `sfx(AUDIO_CLIP_SELECT)`，否则传入 `{ rate: applyMaterialAudioRate(1, profile.select.rateMul), volume: applyMaterialVolume(profile.select.volumeMul) }`；
      - `board:selected`：`rate = applyMaterialAudioRate(AUDIO_BOARD_SELECT_RATE, profile.select.rateMul)`，`vol = applyMaterialVolume(profile.select.volumeMul)`，若 `vol === 1` 传 `{ rate }` 否则传 `{ rate, volume: vol }`；
      - 其余 9 个 clip（`reject`/`powerup`/`dissolve`/`combo_*`/`urgent_beat`/`tray_full`/`stage`）保持零调制。

### 3.3 `feedback-fx.ts`、`beads-game.ts` & `audio-events.md`
- `games/beads/src/game/beads-game/feedback-fx.ts`：
  - `FeedbackFxHost.placeBeat` 签名更新为 `placeBeat?(rate: number, vibrate: boolean, lastInBatch?: boolean, order?: number): void`；
  - `_fireFlightBeatAt`（L1132）传第 4 参 `order`；`stepLandings` 兼容通道（L870）传第 3/4 参 `i === maxOrder, i`；
  - `_placeBeatRate(i)` 收敛复用 `return samplePentatonicRate(this._placeScaleBase + i);`（关闭 AV-03 P2 观察项）。
- `games/beads/src/game/beads-game.ts`：
  - `_sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void` 透传至 `this._settings.sfx(clipId, opts)`；
  - `FeedbackFx` 宿主 `placeBeat(rate, vibrate, lastInBatch, order)`：
    - `const profile = resolveBeadMaterialFeedback(self._settings.values.beadStyle);`
    - `const modulatedRate = applyMaterialAudioRate(rate, profile.place.rateMul);`
    - `const modulatedVol = applyMaterialVolume(profile.place.volumeMul);`
    - `const minInterval = lastInBatch ? 0 : AUDIO_PLACE_BEAT_MIN_INTERVAL;`
    - 按 `modulatedVol === 1` 二分支调用 `self._sfx(AUDIO_CLIP_PLACE, ...)`（⛔ 禁用对象 spread，守 `check:es5spread`）；
    - 触觉判定：`const hapticKind = order !== undefined ? shouldVibrateOnPlaceBeat(order, !!lastInBatch, profile) : (vibrate ? (lastInBatch ? profile.lastBeatHaptic : profile.placeHaptic) : null);`，非 `null` 时发 `self._emit('haptic:trigger', { kind: hapticKind })`；
  - `_subscribe()` 调用 `attachAudioCues(..., () => this._settings.values.beadStyle)`；
  - `_emit()` 触觉派生改为 `hapticKindForMaterial(type as string, this._settings.values.beadStyle)`。
- `games/beads/design/audio/audio-events.md`：
  - 仅在 `§3.2` `sfx_place / sfx_select` 行末尾追加 `[WXG-T-1167 · TODO-AV-04] 注`（记录 4 款现役珠面材质表、物理接触双音调制、倍频上限 `2.40` 与 WeChat `vibrateShort` 安全双维微震子集）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/src/config/bead-material-feedback.ts`
- `games/beads/tests/bead-material-feedback.test.ts`

### 允许修改
- `games/beads/design/audio/audio-events.md`（仅 `§3.2` `sfx_place / sfx_select` 行）
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/tests/effects-dispatch.test.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅经 `pnpm run framework:sync` 生成，含新镜像 `games/beads/cocos/assets/scripts/game/config/bead-material-feedback.ts`）
- `ctx/{index.json,BUDGET.md,hot-files.md}`、`memory/INDEX.md`（仅经 `pnpm run ctx:build` 生成）
- `production/specs/beads-av-04-material-feedback/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（含**严禁**为新镜像 `bead-material-feedback.ts` 手工建 `.meta`，L1）
- ⛔ `packages/framework/**` 与 `games/breakout/**`
- ⛔ `games/beads/design/gdd/systems-index.md`（本单零改动 `§3.12` 冻结常量）
- ⛔ `games/beads/src/config/audioAssets.ts`、`games/beads/src/config/audio-voices.ts`、`games/beads/audio/bgm_porch.mp3`
- ⛔ `games/beads/src/config/bead-styles/registry.ts` 与 `games/beads/src/config/skins/**`
- ⛔ `games/beads/src/view/**` 与 `games/beads/tests/__fixtures__/**`
- ⛔ `games/beads/tests/audio-cadence.test.ts` 与 `games/beads/tests/place-combo.test.ts`（须零改动全绿）
- ⛔ 工作区既有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）

## 5. Out of Scope（明确不做）

- ❌ 新增 `wood` / 夜光等新视觉珠面渲染器或修改 `bead-styles/registry.ts` 可选风格池
- ❌ 新增音频资源、修改 `gen-sfx.mjs` 或改动 `AUDIO_CLIP_TOTAL = 22`
- ❌ 修改 `packages/framework/**` 或 `systems-index.md §3.12` 冻结常量
- ❌ 展厅材质试听 UI 或高阶材质单局免费试用 IAA 钩子（归 `TODO-MT-01/05`）
- ❌ 修改 `src/view/**` 或重抓 UI 金样 / 封箱夹具

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 材质表完整性、深冻结、安全防线与纯数据可扩展性
- **WHEN** 校验 `BEAD_MATERIAL_FEEDBACK_TABLE`、`resolveBeadMaterialFeedback`、`applyMaterialAudioRate`、`applyMaterialVolume`、`shouldVibrateOnPlaceBeat` 与 `modulatePlaceByMaterial`
- **THEN** ① `registeredStyleIds()` 全部 4 款正式珠面均入表，表体与嵌套配置全 `Object.isFrozen`；② `facet-4` 逐字段等于现网恒等基准；③ 全表 `place.rateMul × max(AUDIO_PLACE_PENTATONIC_RATES) ∈ [0.75, 2.40]`、`volumeMul ∈ [0.5, 1.0]`、`placeHaptic`/`lastBeatHaptic ∈ {'light', 'medium', null}`（零越界值）、`hapticBeatStride ≥ 1` 整数；④ 未知 id、空串、池外旧 id（`'lineart-18'`）、原型链键（`'toString'`/`'__proto__'`/`'constructor'`）全回落 `DEFAULT_BEAD_MATERIAL_FEEDBACK`；⑤ 传入自定义扩展表（含 `'wood'`）调用 `resolveBeadMaterialFeedback('wood', customTable)` 零改代码即命中；⑥ `applyMaterialAudioRate` / `applyMaterialVolume` / `shouldVibrateOnPlaceBeat` 妥善防御 `NaN`/`0`/负值/`Infinity`/超上限/`null` 震动。

### Scenario S2: `effects-dispatch` 物理接触双音调制与非目标音效隔离
- **WHEN** 调用 `attachAudioCues(..., getMaterialId)` 并分别触发 `bead:placed`、`tray:selected`、`board:selected` 与其余 9 个 clip
- **THEN** ① 4 款材质下 `bead:placed`（非批量）、`tray:selected`、`board:selected`（`1.12×` 叠乘）分别透传准确的 `rate` 与 `volume`；② `sfx_reject`、`sfx_combo_t1/t2/t3`、`sfx_combo_break`、`sfx_urgent_beat`、`sfx_tray_full`、`sfx_powerup`、`sfx_dissolve`、`sfx_stage` 零调制；③ `hapticKindForMaterial('bead:placed', id)` 随材质解析，其余事件委托 `hapticKindFor`；④ 未传 `getMaterialId` 时向后兼容 100% 恒等。

### Scenario S3: 端到端真实 `BeadsGame` 运行时切换材质即时生效
- **WHEN** 在真实 `BeadsGame` 实例上切换 `beadStyle`（`facet-4` → `matte` → `jelly` → `pearl`）并执行托盘选珠、盘面选珠与 4–6 颗批量落子
- **THEN** ① 同局内切换 `beadStyle` 后下一拍立即生效（零需重开关卡）；② 批量落子首拍 `rate` 严格满足 `matte < facet-4 < pearl < jelly`，且 `volume` 正确传抵 `AudioScheduler` 与 `AudioBackend`；③ `pearl` 批量末拍发射 `haptic:trigger { kind: 'medium' }`、过程拍发 `'light'`；`matte` 过程拍按 `stride=3` 稀疏触发；`jelly` 过程拍按 `stride=1` 仍受 35ms 抽稀与 `AUDIO_MAX_PER_FRAME=6` 约束；④ `vibrateOn = false` / `sfxMuted = true` 开关下所有材质仍严格零震/零声。

### Scenario S4: 默认档零回归、框架镜像与视觉封箱
- **WHEN** 运行全量回归与仓内静态门禁
- **THEN** ① 默认 `facet-4` 下 `audio-cadence.test.ts`（15 例）、`place-combo.test.ts`（5 例）、`audio-dispatch.test.ts`（41 例）、`flow-audit-regressions.test.ts`（24 例）、`flight-fx.test.ts`（21 例）、`ui-golden.test.ts`（13 态）、`bead-style-seal.test.ts`（12 例）零改夹具全绿；② `check:es5spread`、`check:arch`、`check:frozen-values`、`framework:sync:check` 与 `pnpm run verify` 26/26 全绿。
