# 阶段 2 感官升级包 A：核心打击与飞行手感 Spec

- **Feature**: `beads-phase2-impact-and-flight-feel`
- **Task ID**: `WXG-T-1285`（收编 `WXG-T-1274` `TODO-J1-1` + `WXG-T-1275` `TODO-J1-2` + `WXG-T-243` `TODO-J1-3` + `WXG-T-1280` `TODO-J4-1`）
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（阶段 2 感官升级垂直子包 A；纯表现与交互手感闭环，零改动 `packages/framework/**`、零改动 `systems-index.md §3` 冻结常量、零新增美术贴图与音频剪辑）
- **Base Commit**: `cc59597eb72492c38a9dad6c5b3acafec40393fc`
- **Authoritative Sources**:
  - `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md`（§0 拍板 J-D1 暖木「弹脆」档、§2 支柱一 J1-1..J1-3 & 支柱四 J4-1、§3/§4 包 A 拆包）
  - `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（阶段 2 `2.8a`）
  - `games/beads/design/gdd/systems-index.md` v2.23（§3.8 零位移震屏与 ≤3Hz / 错误反馈 ≤2 次/秒红线、§3.16 飞行常量——**本单零改动 §3 冻结常量**）
  - `games/beads/design/worldview-bible.md` v1.0（暖木手作工坊「脆而不炸」调性、千面珠质物性差异）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、§20 UI 守则）
  - `knowledge/lessons/`: `K-038`（真输入链单测）、`K-052`（不改玩法时序常量）、`K-144`（多机制零响应阳性对照）、`K-243`（存量/环境红只报不修）、`K-245`（复用快照多帧隔离）

---

## 1. Why

现役 `games/beads/src/` 在生产 tint 位图臂下存在 4 个核心手感断点：
1. `drawFilledBead` 的 tint 臂忽略了 `options.scale`（仅矢量臂吃 `fillPopEnvelope`），导致真机/harness 珠子落座几乎无形变反馈，且无落座冲击环、高光闪与 4 款珠面物理弹性差异；
2. 1 颗与 12 颗批量落座没有冲击层次，缺少末珠收拍时的邻珠 1 圈微涟漪、整盘零位移轻缩脉冲与大批 `medium` 阶梯短震；
3. `FeedbackFx.armWrong` 为全局单槽 500ms 门（`WXG-T-243`），连点两个不同错色格时第二格静默无反应；
4. `drawFlights` 飞行珠全程 `scale = 1`、无抛物线高度透视缩放与中长距柔和光尾残影。

本单在**严格守住 `§3.8` 零位移震屏、静态默认帧 13 态金样与封箱 S3 零漂移、热路径零 GC 分配与零新增 `src/*.ts` 文件**的前提下，一次打通「起抛透视 → 拖尾弧飞 → 非均匀挤压入坑 → 冲击环/邻珠涟漪/轻缩脉冲 → 阶梯短震 + 跨格错点防吞」完整手感链。

---

## 2. What Changes

- **表现层动效常量（`games/beads/src/config/tuning/motion.ts`）**：新增 `IMPACT_*`、`BATCH_PULSE_*`、`NEIGHBOR_RIPPLE_*`、`FLIGHT_ARC_SCALE_PEAK`、`FLIGHT_TRAIL_*` 表现常量（不进 `§3`，零改现有 `FILL_POP_MS` / `WRONG_FX_*` / `FLIGHT_*`）。
- **材质弹性档案与大批短震（`games/beads/src/config/bead-material-feedback.ts`）**：扩展 `BeadMaterialFeedbackProfile` 可选 `impact?: Readonly<BeadMaterialImpactProfile>`（向后兼容旧自定义表），为 `facet-4` / `matte` / `jelly` / `pearl` 写入差异化挤压与回弹参数，并导出 `resolveBeadMaterialImpact` 与 `hapticForBatchImpact`。
- **纯函数包络（`games/beads/src/view/scene-vfx.ts`）**：新增 `impactSquashEnvelope`、`impactRingEnvelope`、`batchPulseScale`、`neighborRippleScale`、`flightArcScale`（全单峰 0 往复、零分配写 `out` 槽、全带 `reduceMotion` 退化；`fillPopEnvelope` 原函数逐字节不动）。
- **特效时钟与快照投影（`games/beads/src/game/state.ts`、`snapshot-shards.ts`、`beads-game/feedback-fx.ts`、`beads-game.ts`）**：
  - `BeadsSnapshot` / `FX_SHARD_FIELDS` 增预分配冲击环池（`16` 槽）、整盘轻缩脉冲与邻珠涟漪标量（静态帧全为 `0 / -1`）；
  - `FeedbackFx` 在落子触底帧自动登记冲击池、按批量规模触发整盘脉冲（`≥4` 颗）与 1 圈邻珠涟漪（`≥9` 颗），透传 `batchSize` 给 `placeBeat` 驱动阶梯短震；
  - `FeedbackFx.armWrong(row, col)` 升级为「同格 500ms 防抖静默、跨格 500ms 窗内降级调用 `armDenied(row, col)` 无闪烁弹性轻压」（`WXG-T-243`）。
- **双臂渲染接线（`games/beads/src/view/bead-render.ts`、`games/beads/src/view/play-page.ts`）**：
  - `FilledBeadOptions` 增可选 `scaleX?` / `scaleY?`，`drawFilledBead` tint 臂直接按 `w = tintOuter * scaleX, h = tintOuter * scaleY` 居中 blit（缺省为 1，静态帧逐字节不变）；
  - `drawPlayPage` 合并 `comboPseudoShake` 与 `batchPulseScale`（零 `dx/dy`）；
  - `drawGrid` 接线非均匀挤压回弹 + 单峰暖白高光闪 + 邻珠 1 圈轻弹 + 生产 tint 臂 G7 轻压可见化；末尾增 `drawImpactEffects` 绘制冲击环与黄金角微星屑；
  - `drawFlights` 接线高度透视缩放 `flightArcScale` 与中长距 3 节零分配微光尾迹。
- **Cocos 镜像与专项测试**：同步受影响镜像 `games/beads/cocos/assets/scripts/game/**`；新增 `games/beads/tests/impact-and-flight-feel.test.ts`。

---

## 3. 接口、数据与数值契约

### 3.1 表现层常量（`games/beads/src/config/tuning/motion.ts`，经 `tuning.ts` 自动 `export *`）

```ts
// J1-1 挤压回弹与冲击环池（不改 FILL_POP_MS = 120）
export const IMPACT_POOL_MAX = 16;
export const IMPACT_RING_MS = 180;
export const IMPACT_FLASH_ALPHA_MAX = 0.32;
export const IMPACT_RING_ALPHA_MAX = 0.55;
export const IMPACT_RING_RADIUS_START = 0.55;
export const IMPACT_RING_RADIUS_END = 0.98;
export const IMPACT_SQUASH_PRESS_RATIO = 0.32;
export const IMPACT_SQUASH_REBOUND_RATIO = 0.72;

// J1-2 分级批量冲击、零位移轻缩脉冲与 1 圈邻珠涟漪
export const IMPACT_TIER_MED_MIN = 4;
export const IMPACT_TIER_BIG_MIN = 9;
export const IMPACT_SPARK_MED_COUNT = 4;
export const IMPACT_SPARK_BIG_COUNT = 6;
export const BATCH_PULSE_MED_SCALE = 1.008;
export const BATCH_PULSE_MED_MS = 110;
export const BATCH_PULSE_BIG_SCALE = 1.016;
export const BATCH_PULSE_BIG_MS = 140;
export const NEIGHBOR_RIPPLE_DELAY_MS = 30;
export const NEIGHBOR_RIPPLE_MS = 160;
export const NEIGHBOR_RIPPLE_SCALE_PEAK = 1.05;

// J4-1 飞行透视缩放与定长光尾
export const FLIGHT_ARC_SCALE_PEAK = 0.12;
export const FLIGHT_TRAIL_STEPS = 3;
export const FLIGHT_TRAIL_LAG_STEP = 0.06;
export const FLIGHT_TRAIL_MIN_DIST_CELLS = 2.5;
export const FLIGHT_TRAIL_RADIUS_RATIOS: readonly number[] = Object.freeze([0.32, 0.22, 0.14]);
export const FLIGHT_TRAIL_ALPHAS: readonly number[] = Object.freeze([0.28, 0.16, 0.08]);
```

- **色板真源（零新增裸 hex）**：
  - 暖白高光：`BEAD_HIGHLIGHT_HEX`（`view/palette.ts`）
  - 贝母冲击环暖金：`WOOD_CONTROL_INK.goldAccent`（`config/wood-palette.ts`，已在 `play-page.ts` 引入）
  - 同色冲击环 / 星屑 / 飞行尾迹：`endpointOf(inks, colorIdx).lit`（`view/bead-render.ts`）

### 3.2 材质弹性档案与阶梯短震（`games/beads/src/config/bead-material-feedback.ts`）

```ts
export interface BeadMaterialImpactProfile {
  readonly squashX: number;
  readonly squashY: number;
  readonly reboundX: number;
  readonly reboundY: number;
  readonly flashMul: number;
  readonly ringGoldTint: boolean;
}
```
- `BeadMaterialFeedbackProfile` 追加可选字段 `readonly impact?: Readonly<BeadMaterialImpactProfile>;`（确保既有测试自建 profile 不报编译错）。
- 4 款现役珠面内置 `Object.freeze` 弹性档：
  - `facet-4`：`{ squashX: 1.14, squashY: 0.86, reboundX: 0.96, reboundY: 1.05, flashMul: 1.0, ringGoldTint: false }`
  - `matte`：`{ squashX: 1.08, squashY: 0.92, reboundX: 0.98, reboundY: 1.02, flashMul: 0.72, ringGoldTint: false }`
  - `jelly`：`{ squashX: 1.18, squashY: 0.82, reboundX: 0.94, reboundY: 1.07, flashMul: 1.05, ringGoldTint: false }`
  - `pearl`：`{ squashX: 1.12, squashY: 0.88, reboundX: 0.97, reboundY: 1.04, flashMul: 1.0, ringGoldTint: true }`
- 新增导出纯函数：
  - `export function resolveBeadMaterialImpact(materialId?: string, table?: Readonly<Record<string, BeadMaterialFeedbackProfile>>): Readonly<BeadMaterialImpactProfile>`（未知 / 缺 `impact` / 原型链键一律回落 `FACET4.impact`）。
  - `export function hapticForBatchImpact(order: number, lastInBatch: boolean, batchSize: number, profile: BeadMaterialFeedbackProfile): MaterialShortHapticKind | null`：
    - 当 `lastInBatch && Number.isFinite(batchSize) && batchSize >= IMPACT_TIER_BIG_MIN && profile.lastBeatHaptic !== null` 时返回 `'medium'`（严守 `MaterialShortHapticKind`，绝不返回 `heavy`）；
    - 其余委托 `shouldVibrateOnPlaceBeat(order, lastInBatch, profile)`（小/中批与现网 100% 恒等）。

### 3.3 纯函数包络（`games/beads/src/view/scene-vfx.ts`）

```ts
export interface ImpactSquashState {
  scaleX: number;
  scaleY: number;
  flashAlpha: number;
}
export interface ImpactRingState {
  radiusRatio: number;
  alpha: number;
}

export function impactSquashEnvelope(
  popProgress: number,
  materialId: string | undefined,
  reduceMotion: boolean,
  out: ImpactSquashState,
): ImpactSquashState;

export function impactRingEnvelope(
  progress: number,
  reduceMotion: boolean,
  out: ImpactRingState,
): ImpactRingState;

export function batchPulseScale(
  progress: number,
  tier: number,
  reduceMotion: boolean,
): number;

export function neighborRippleScale(
  elapsedMs: number,
  reduceMotion: boolean,
): number;

export function flightArcScale(
  progress: number,
  reduceMotion: boolean,
): number;
```
- 关键不变量：
  - `impactSquashEnvelope`：`!Number.isFinite(p) || p <= 0 || p >= 1` ⇒ `scaleX=1, scaleY=1, flashAlpha=0`；`reduceMotion=true` ⇒ `scaleX=1, scaleY=1`（零形变）且 `flashAlpha` 仅留单峰微高光（峰值 `≤ IMPACT_FLASH_ALPHA_MAX * 0.65 * flashMul`）；正常态 `[0, 0.32]` 压实至 `(squashX, squashY)`、`(0.32, 0.72]` 回弹至 `(reboundX, reboundY)`、`(0.72, 1]` 收定 `(1, 1)`，`flashAlpha` 在 `[0, 0.75]` 单峰 `sin`，`> 0.75` 恒 `0`。
  - `impactRingEnvelope`：`reduceMotion=true` 或越界 ⇒ `radiusRatio=0, alpha=0`；正常态 `radiusRatio` 单调从 `0.55 → 0.98`、`alpha` 单调从 `0.55 → 0`（零往复）。
  - `batchPulseScale`：只有 `scale` 返回值、**无 dx/dy**（结构性落实 §3.8 零位移）；三角单峰 `1 → peak → 1`（`tier=1` 峰值 `1.008`、`tier>=2` 峰值 `1.016`）；两端及 `reduceMotion` 恒 `1`。
  - `neighborRippleScale`：`elapsedMs <= 30 || elapsedMs >= 190 || reduceMotion` 恒 `1`；`(30, 190)` 内单峰 `1 + 0.05 * sin(π * p)`。
  - `flightArcScale`：`!Number.isFinite(p) || p <= 0 || p >= 1 || reduceMotion` 恒 `1`；`(0, 1)` 内 `1 + 0.12 * sin(π * p)`。

### 3.4 `BeadsSnapshot` 特效片、`FeedbackFx` 与 `BeadsGame` 契约

- `games/beads/src/game/state.ts` & `snapshot-shards.ts`（全部进 **`FX_SHARD_FIELDS`**，`createFxShard()` 构造期预分配）：
  - `impactCount: number`（初值 `0`）
  - `impactRows: number[]`（长度 `IMPACT_POOL_MAX`，填 `-1`）
  - `impactCols: number[]`（长度 `IMPACT_POOL_MAX`，填 `-1`）
  - `impactColors: number[]`（长度 `IMPACT_POOL_MAX`，填 `0`）
  - `impactProgress: number[]`（长度 `IMPACT_POOL_MAX`，填 `0`）
  - `impactTiers: number[]`（长度 `IMPACT_POOL_MAX`，填 `0`）
  - `batchPulseProgress: number`（初值 `0`）
  - `batchPulseTier: number`（初值 `0`）
  - `rippleCenterRow: number`（初值 `-1`）
  - `rippleCenterCol: number`（初值 `-1`）
  - `rippleElapsedMs: number`（初值 `-1`）
- `games/beads/src/game/beads-game/feedback-fx.ts`：
  - `FeedbackFxHost.placeBeat?(rate: number, vibrate: boolean, lastInBatch?: boolean, order?: number, batchSize?: number): void;`（第 5 参可选，向后兼容）。
  - `FlightSlot` 增 `batchSize: number`（`_pushFlight` 写入 `n`）。
  - 落子飞行（`kind !== FLIGHT_KIND_BOARD_TO_TRAY`）在触底帧（含池满即时落座退化路径）写入 `_impacts` 定长池并驱动：
    - `tier = lastInBatch ? (batchSize >= IMPACT_TIER_BIG_MIN ? 2 : batchSize >= IMPACT_TIER_MED_MIN ? 1 : 0) : 0`；
    - `lastInBatch && batchSize >= IMPACT_TIER_MED_MIN` ⇒ 触发整盘轻缩脉冲（高档覆盖低档，不降档）；
    - `lastInBatch && batchSize >= IMPACT_TIER_BIG_MIN` ⇒ 触发邻珠涟漪（中心 `(toRow, toCol)`，`elapsedMs = 0`）；
    - 透传 `batchSize` 给 `_fireFlightBeatAt` → `_host.placeBeat`。
  - `armPlace(row, col, colorIdx = 0)`（第 3 参可选向后兼容）：若通过 120ms 门且 `colorIdx > 0` 同步写 1 条 `tier=0` 冲击环。
  - `armWrong(row, col)`（**`WXG-T-243 / TODO-J1-3`**）：
    - 门内（`_pulseClock - _wrongFxArmedAtMs < WRONG_FX_RESTART_GATE_MS`）：若 `row === _lastWrongRow && col === _lastWrongCol` 直接 `return`；否则**不重启 `_wrongFx`**，改为调用 `this.armDenied(row, col)` 给跨格目标一次无闪烁弹性轻压反馈。
    - 门外：起播 `_wrongFx` 并记录 `_lastWrongRow = row; _lastWrongCol = col; _wrongFxArmedAtMs = _pulseClock;`。
  - `resetForLevel()` / `reset()`：同步清零 `_impacts`、`_batchPulse*`、`_ripple*`、`_lastWrongRow/Col = -1`。
- `games/beads/src/game/beads-game.ts`：
  - `FeedbackFx` 宿主 `placeBeat(rate, _vibrate, lastInBatch, order, batchSize)` 中将 `shouldVibrateOnPlaceBeat(...)` 替换为 `hapticForBatchImpact(order ?? 0, lastInBatch === true, batchSize ?? 1, profile)`。

### 3.5 双臂渲染契约（`bead-render.ts` & `play-page.ts`）

- `games/beads/src/view/bead-render.ts`：
  - `FilledBeadOptions` 增 `readonly scaleX?: number; readonly scaleY?: number;`。
  - `drawFilledBead` tint 臂：`const sx = options.scaleX ?? 1; const sy = options.scaleY ?? 1; const tintW = tintOuter * sx; const tintH = tintOuter * sy;`；blit 坐标 `(x - tintW / 2, y - tintH / 2, tintW, tintH)`（`melt` 双 blit 同步用 `tintW/tintH`）。`sx === 1 && sy === 1` 时与旧码逐字节一致。
- `games/beads/src/view/play-page.ts`：
  - `drawPlayPage` 头部全局变换：`const comboS = ...; const batchS = batchPulseScale(snap.batchPulseProgress, snap.batchPulseTier, snap.reduceMotion); const s = Math.max(comboS, batchS); if (s !== 1) builder.setTransform(s, DESIGN_W / 2, builder.height / 2);`。
  - `drawGrid`：`beadDraft.scaleX = undefined; beadDraft.scaleY = undefined;` 逐格复位；
    - `popProgress > 0`：调 `impactSquashEnvelope(popProgress, snap.beadStyle, snap.reduceMotion, impactScratch)` 写入 `draft.scaleX/scaleY`；在 `drawFilledBead` 后若 `impactScratch.flashAlpha > 0.005` 叠绘 1 枚暖白高光圆角矩形（`withAlpha(BEAD_HIGHLIGHT_HEX, impactScratch.flashAlpha)`）；
    - `deniedP > 0 && !snap.reduceMotion`：同步 `draft.scaleX = deniedS; draft.scaleY = deniedS;`；
    - 已就位邻珠（`snap.rippleElapsedMs >= 0 && !snap.reduceMotion && popProgress <= 0 && !isWave && cell.state === 'filled' && cell.beadColorIdx === cell.colorIdx`）且 `Math.max(Math.abs(i - snap.rippleCenterRow), Math.abs(j - snap.rippleCenterCol)) === 1`：`const rs = neighborRippleScale(snap.rippleElapsedMs, false); draft.scaleX = rs; draft.scaleY = rs;`。
  - `drawImpactEffects(builder, snap, inks)`（在 `drawGrid` 末尾，仅 `snap.impactCount > 0 && !snap.reduceMotion` 才绘制）：
    - 每条活跃槽画 1 枚扩散圆环（`ringGoldTint` 用 `WOOD_CONTROL_INK.goldAccent`，其余用 `endpointOf(inks, colorIdx).lit`）；
    - `tier >= 1` 按黄金角 `idx * CONFETTI_GOLDEN_ANGLE * Math.PI / 180 + p * 0.4` 确定性绘制 `IMPACT_SPARK_MED_COUNT (4)` 或 `IMPACT_SPARK_BIG_COUNT (6)` 枚外散淡出小圆点（零 RNG、零数组分配）。
  - `drawFlights`：
    - `const arcS = flightArcScale(progress, snap.reduceMotion); flightDraft.size = size * arcS;`（中心点 `(x, y + arcSign * Math.sin(Math.PI * progress) * arc)` 逐像素不变，兼容既有飞行几何断言）；
    - 当 `!snap.reduceMotion && Math.hypot(dx, dy) >= FLIGHT_TRAIL_MIN_DIST_CELLS * snap.gridCell` 时，在 `drawFilledBead` 之前画 3 节 `t = progress - (step + 1) * FLIGHT_TRAIL_LAG_STEP`（`t > 0`）的同色 `builder.circle` 柔和尾迹（热路径零分配）。

---

## 4. 文件变更白名单（Hard Whitelist）

> 严格执行**零新增 `games/beads/src/**/*.ts` 文件**，规避无编辑器 `.ts.meta` 债。

### 允许新增
- `games/beads/tests/impact-and-flight-feel.test.ts`

### 允许修改
- **beads 源码（8 件）**：
  - `games/beads/src/config/tuning/motion.ts`
  - `games/beads/src/config/bead-material-feedback.ts`
  - `games/beads/src/view/scene-vfx.ts`
  - `games/beads/src/view/bead-render.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/view/play-page.ts`（注：共 9 份源码）
- **既有测试随迁（仅在确实需要适配新字段时，禁止削弱任何既有断言）**：
  - `games/beads/tests/snapshot-shards.test.ts`
  - `games/beads/tests/ux03-render-baseline.test.ts`（如需把新预分配数组加入零分配引用稳定断言）
  - `games/beads/tests/seal-fixture.ts`（**[WXG-T-1285 执行期补记 · 用户 2026-12-14 授权扩单]** 仅限 `sealHalfBoardHarness` 的表现池排空预算随迁：落座冲击环寿命 = 触底 155ms + `IMPACT_RING_MS` 180ms = 335ms > 原 `advance(0.3)` 预算 ⇒ `advance(0.3)` → `advance(0.55)` 让全部表现池自然过期。⛔ 不改期望 sha/kinds/total/复评台账，非重抓非手改金样本）
- **Cocos 镜像**（仅限 `pnpm run framework:sync` 自动同步与上述 9 份源码对应的 `.ts` 镜像）：
  - `games/beads/cocos/assets/scripts/game/**`
- **交接跟踪件**：
  - `production/specs/beads-phase2-impact-and-flight-feel/tasks.md`
  - `production/specs/beads-phase2-impact-and-flight-feel/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**`（零框架改动）
- ⛔ `games/beads/design/gdd/systems-index.md`（本单不改任何 §3 冻结常量）
- ⛔ `games/beads/src/config/tuning/audio.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`（音频留包 B/C）
- ⛔ `games/beads/src/systems/combo-vfx.ts`、`games/beads/src/view/view-model.ts`（连击重做留包 B，结算展示归 `WXG-T-1230`）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 与封箱夹具（本单静态帧零漂移，**禁止重抓或手改金样本**）
- ⛔ `ctx/savings-baseline.json`、其他游戏目录 `games/breakout/`

---

## 5. Out of Scope（明确不做）

- ❌ 连击计数重构、触底连击点火、三级星芒/暖晕/工艺飘字（留 **包 B** `WXG-T-1276/1277`）
- ❌ 音频节拍放宽、音阶拓宽、普通关连击和弦、4 条新真采样（留 **包 B/C** `WXG-T-1278/1279`）
- ❌ 三件道具专属手作演出（熨贴片/抖豆筛/扫豆刷，留 **包 C** `WXG-T-1281`）
- ❌ S2 清色奖秒 `+Xs` 飞钟、取消选中缓落、托盘抽屉展开、结算星豆动画（留 **包 D** `WXG-T-1282`）
- ❌ 任何棋盘/整屏 `dx/dy` 位移震屏（违 `§3.8` 与 J-D1 拍板）
- ❌ 修改 `fillPopEnvelope` 的既有 `scale` 数值与单调语义（守 `tests/fill-pop.test.ts`）

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 非均匀挤压回弹、材质差异与 tint 臂接线（J1-1）
- **WHEN** 珠子在 `facet-4` / `matte` / `jelly` / `pearl` 四种材质下以 `popProgress ∈ (0, 1)` 触底落座
- **THEN** `impactSquashEnvelope` 产出非均匀 `(scaleX, scaleY)` 且 `jelly` 挤压幅 > `facet-4` > `matte`、`pearl.ringGoldTint === true`；`drawFilledBead` 的 tint 臂发出 `w ≠ h` 的居中 `blit`（`w = tintOuter * scaleX, h = tintOuter * scaleY`）并叠绘单峰暖白高光；`popProgress = 0` 或 `1` 时回归 `scaleX = scaleY = 1, flashAlpha = 0`；`reduceMotion = true` 时 `scaleX ≡ scaleY ≡ 1` 且仅留单峰微高光。

### Scenario 2: 分级批量冲击、1 圈邻珠涟漪、零位移轻缩脉冲与阶梯短震（J1-2）
- **WHEN** 通过真实落子飞行链（K-038）分别落座 `2` 颗（小批）、`5` 颗（中批）、`10` 颗（大批）
- **THEN**
  - 小批末珠触底：`impactCount >= 1`（`tier = 0`）、`batchPulseTier = 0`、`rippleElapsedMs = -1`、短震与原材质表一致；
  - 中批末珠触底：`impactTiers` 含 `1`（画 4 枚确定性微星屑）、`batchPulseTier = 1`（`batchPulseScale` 峰值 `1.008`，**零 dx/dy**）、`rippleElapsedMs = -1`；
  - 大批末珠触底：`impactTiers` 含 `2`（画 6 枚微星屑）、`batchPulseTier = 2`（峰值 `1.016`，零位移）、`rippleCenterRow/Col` 指向末珠并使周围 1 圈已就位邻珠走 `neighborRippleScale` 轻弹（错位珠/空格不触发）、末拍触觉升格 `'medium'`（且永不触发 `'heavy'`）；
  - 取回飞行（`BOARD_TO_TRAY`）不写入 `_impacts`、不触发 `batchPulse` 与 `ripple`。

### Scenario 3: 放错跨格防吞与同格 500ms 门守卫（J1-3 / `WXG-T-243`）
- **WHEN** 玩家先点错格 A `(r1, c1)` 触发 `wrongFx`，在 `WRONG_FX_RESTART_GATE_MS (500ms)` 门内分别：① 再点同一错格 A；② 点不同错格 B `(r2, c2)`
- **THEN**
  - ① 同格 A 保持静默不重启（既有 `feedback-vfx.test.ts` 行为逐字节不变）；
  - ② 跨格 B **不重启 `wrongFx` 红框闪烁**（守 §3.8 ≤2 次/秒），同时 `deniedCount >= 1` 且 `deniedRows/Cols` 命中 B，渲染层对 B（含 `empty` 空格与 `filled` 格）呈现无闪烁弹性轻压反馈。

### Scenario 4: 飞行弧线透视缩放与 3 节零分配尾迹（J4-1）
- **WHEN** 飞行珠以 `progress = 0.5` 飞越长距离（`dist >= 2.5 * gridCell`）与短距离（`dist < 2.5 * gridCell`），以及 `reduceMotion = true`
- **THEN**
  - 长距正常态：主珠 `blit` 尺寸放大约 `1.12×`（中心坐标逐像素不变，兼容 `flight-fx.test.ts`），且主珠之前发出 3 枚递减同色 `circle` 尾迹；
  - 短距态：主珠仍有透视缩放，但**零尾迹圆点**；
  - `reduceMotion = true` 或 `progress = 0 / 1`：`flightArcScale === 1` 且零尾迹。

### Scenario 5: 边界、越界、热路径零分配与静态金样零漂移
- **WHEN** 传入 `NaN / -1 / 99` 进度、未知/原型链 `materialId`（`'toString'` / `'__proto__'`）、16 槽冲击池溢出（单帧 24 颗触底）、连续推进多帧并渲染静态默认帧
- **THEN** 全部纯函数安全钳位无 `NaN`/无抛错；冲击池覆盖最老槽不越界；`snap` 所有新增定长数组引用跨帧恒等（零分配）；静态默认帧（`impactCount=0, flightCount=0, batchPulseProgress=0, rippleElapsedMs=-1`）`ui-golden` 13/13 与 `bead-style-seal` S3 逐字节零漂移；禁止使用对象 spread 过 `check:es5spread`。
