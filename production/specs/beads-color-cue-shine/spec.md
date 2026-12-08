# 拼豆单色齐备光带可感知性升级 Spec

- **Feature**: `beads-color-cue-shine`
- **Task ID**: `WXG-T-1211`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（表现层动效 + 双端镜像 + 规格回写，不跨职责域）
- **Base Commit**: `06c776f6`（`WXG-T-1207/1208/1209/1210` 对话框四包规划入库锚点；盲审端 diff 基准 = `06c776f6..HEAD`。该笔只动 `ctx/*` + `production/*`，`games/beads/src/**` 零改动 ⇒ 本单行号锚点相对 `8189d909` 无漂移）
- **Authoritative Sources**:
  - 用户 2026-12-08 拍板（三问三答）：**交付 = 交接包**、**方案 = D 全做**（重分配时序 + 换墨 + 换包络）、**通道总长保持 800ms 不变**
  - `games/beads/design/ux/ux-spec.md` §5「**单色齐备提示**」行（现文 = 二十批口径「横穿 600ms + 单珠闪 200ms」，本单回写为现行正本）
  - `games/beads/design/gdd/systems-index.md §3`：本单**零修改**（`COLOR_WAVE_*` 全组不在 §3，grep 命中数 = 0；判例 K-052「动效时长不进 §3」）
  - `games/beads/src/config/tuning/motion.ts` L378–416（`COLOR_WAVE_*` 现值真源）
  - `games/beads/src/view/palette.ts` L90–138 / L447 `mix` / L489 `relativeLuminance` / L653–678 `BeadEndpoints` / L723 `TRAY_DOT_INK`
  - `games/beads/src/view/scene-vfx.ts` L257–287 `waveEnvelope`（G4 / `jump` 共用本体，⛔ 不改）
  - 命中教训：`K-052`（时长常量决定事件帧 ⇒ 属玩法时序）、`K-053`（语义反转批须回写散落旧裁定）、`K-082`/`K-114`（封箱与金样只走官方脚本，禁手改）、`K-083`（感知判据走对比度，α/面积只是代理指标）、`K-110`（改渲染真源必须双端核对）、`K-144`（两条独立机制须各配一例）、`K-243`（存量/环境红只报不碰）、`K-051`（图元增量落码后差分复算）

## 1. Why

某色全部归位时触发的「单色齐备提示」（默认 `pulse` 档 = 暖白以外的**本色光带横扫**）在真机与 harness 上均读作「一闪而过、几乎看不出」。三条**可算**根因，非观感之争：

| # | 根因 | 代码事实 |
|---|---|---|
| **R1 不明显·对比** | 罩层与环的墨都是 `endpoints.lit = mix(base,#FFF,0.38)`，罩层峰值 α 仅 0.14 ⇒ 实际提亮 ≈ `0.14 × 0.38 ≈ 5%` 向白；浅色珠 `lit ≈ base` ⇒ 近乎零对比 | `play-page.ts` L1494–1500；`palette.ts` L660 |
| **R2 不明显·浅色真实存在** | 品牌色板去重后 **1710 枚 hex，其中 77 枚相对亮度 L ≥ 0.80**（`#FFFFFF` / `#FDFFF2` / `#FEFEEE` …）⇒ 浅色珠不是边界情形而是常态 | `design/art/specs/*.json`（`pnpm run palettes:check` 同源） |
| **R3 过快** | 单珠闪窗 200ms 且包络为对称 `sin(πp)` ⇒ 高于半峰仅 ≈**100ms**；横穿 600ms 把可见亮段进一步摊薄 | `motion.ts` L399–400；`scene-vfx.ts` L284 |

本单在**不动通道总长（800ms）**的前提下把这三条一次修掉：800ms 内重分配时序、单峰改快起慢落、墨改按亮度分流的「宣告墨」。通道不变 ⇒ 光带期间禁软预选的窗口、让位门、`iron-finale.test.ts` 常量守卫全部零波及（K-052）。

## 2. What Changes

- `games/beads/src/config/tuning/motion.ts`：`COLOR_WAVE_TRAVEL_MS` 由 `×3/4` 改 `×1/2`（闪窗随之 200→400，派生式不改）；`COLOR_WAVE_GLAZE_ALPHA` 0.14→0.42；新增 `COLOR_WAVE_RING_LINEWIDTH = 3`；`jump` 档三值（`COLOR_WAVE_MS` / `_COL_DELAY_MS` / `_LIFT_PX`）**不连坐**。
- `games/beads/src/view/palette.ts`：`BeadInks` 增 `cueInks`（逐色「宣告墨」，烘焙期派生，热路径只查表）——浅珠走既有暗墨 `endpoints.shadeMid`，中暗珠走既有暖白 `TRAY_DOT_INK`；⛔ 不新增任何 hex。
- `games/beads/src/view/scene-vfx.ts`：新增纯函数 `colorWavePulse(p)`（快起慢落单峰）；`waveEnvelope` 本体逐字不变。
- `games/beads/src/view/play-page.ts`：`pulse` 档 `cwFlash` 改走 `colorWavePulse` 直算（不再借用 `waveEnvelope` 的帧内粘槽），罩层/环/`lock` 常驻环三处墨改 `cueInks`，环线宽走新常量。
- `games/beads/cocos/assets/scripts/game/**`：**同批镜像**（与 `src` 唯一差异 = `import` 去 `.js` 后缀；判例 K-110 / WXG-T-1206 同批双端）。
- `games/beads/design/ux/ux-spec.md` §5「单色齐备提示」行 + `games/beads/design/ux/CHANGELOG-ux-spec.md` 变更记录一条（K-053：旧「横穿 600 + 闪 200」「⛔ 不新建曲线」「与 `jump` 逐字同源」三处口径须划线留档，⛔ 不改 `##`/`###` 标题行）。
- `games/beads/tests/`：新增 `color-cue-perceptibility.test.ts`（全色板逐色感知门 + 时序派生 + 墨表五构造点 + 包络形状 + 渲染零串色腿）；`iron-finale.test.ts` 常量守卫补 T2/F2 腿；`scene-vfx.test.ts` 既有 `pulse` 断言复核并加扫色守卫。（勘误 2026-12-08：原计划所列 `ui-render-model.test.ts` 仓内不存在，对应「同色非主角色零增量」断言并入 `color-cue-perceptibility.test.ts` ⑥ 渲染腿。）
- `production/TASKS.md` / `production/TASKS-DETAIL.md`：主表行 + 详情节配对（守 `check:tasks`）。

## 3. 接口、数据与数值契约

> 数值真源 = `motion.ts` 既有派生链，本单只改**比例与 α**，零新造时长（800 / 400 都已是既有值）。

### 3.1 时序重分配（治 R3，通道总长不变）

`games/beads/src/config/tuning/motion.ts`：

```ts
export const COLOR_WAVE_SWEEP_MS = WAVE_MS;              // 800  ⛔ 不改（= 通道全长 = 禁软选窗）
export const COLOR_WAVE_TRAVEL_MS = COLOR_WAVE_SWEEP_MS / 2;              // 现 600 → 400
export const COLOR_WAVE_FLASH_MS = COLOR_WAVE_SWEEP_MS - COLOR_WAVE_TRAVEL_MS; // 派生式不改 → 400
export function colorWaveColDelayMs(cols: number): number {               // 式不改
  return cols < 2 ? 0 : COLOR_WAVE_TRAVEL_MS / (cols - 1);
}
```

- **硬不变式（必须仍成立）**：`TRAVEL + FLASH === COLOR_WAVE_SWEEP_MS` ⇒ 末列恰在通道关闭那帧收尾，无截尾、无空转。
- **派生事实**：cols=6 ⇒ 错峰 120→**80ms**；cols=14 ⇒ 46→**31ms**；单珠闪窗 200→**400ms**。
- ⛔ `COLOR_WAVE_MS`（400，`jump` 档）、`COLOR_WAVE_COL_DELAY_MS`（10）、`COLOR_WAVE_LIFT_PX`、`WAVE_MS`、`IRON_*` 一律不改 ⇒ `audio-events.md §1` / `audio-spec.md` 的「`sfx_color_complete` 400ms = `COLOR_WAVE_MS` 同窗」口径继续成立。
- ⛔ `FeedbackFx._colorWaveTotalMs()` 与 `beads-game/feedback-fx.ts` **零改动**（`pulse` 仍返回 `COLOR_WAVE_SWEEP_MS`）⇒ game 侧与 view 侧乘数这对耦合不破。

### 3.2 包络换形（治 R3 的「被看见的一下」）

`games/beads/src/view/scene-vfx.ts` 新增导出：

```ts
/** `pulse` 档单峰：快起慢落（峰在 p=0.25），端点 0、窗口内极值点恰 1（零往复）。 */
export function colorWavePulse(p: number): number {
  return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(p));
}
```

- 高于半峰的时长占比：旧 `sin(πp)` = 50% 窗宽（100ms）→ 新 = **50% 窗宽 × 窗宽翻倍 = ≈200ms**，且尾段（p 0.5→1.0）为可读余晖。
- ⛔ 不改 `waveEnvelope` 本体与 `waveWindowMs`（G4 / `jump` 共用）；⛔ 不新建包络文件。
- 往复性红线：本函数在 `(0,1)` 内单峰、极值点 = 1 ⇒ 满足 §3.8 `≤3Hz` 与既有「α 极值点 ≤1、不往复」判例（`production/qa/beads/g4-probe-v1.1.mjs` 修订 38③ 同族）。
- `reduceMotion` 档行为不变：窗口内静态亮（α 恒 1，0 往复），关停逻辑仍只属于 `jump`。

### 3.3 宣告墨分流（治 R1 / R2，零新色相）

`games/beads/src/view/palette.ts`：

```ts
/**
 * 浅/中色珠判定阈值（WCAG 相对亮度）：≥ 此值 ⇒ 亮色宣告对比不足 3:1，宣告墨走既有暗墨 `shadeMid`。
 * [2026-12-08 中断点裁决 ① 重锁：~~0.45~~ → 0.27] `TRAY_DOT_INK`（Y≈0.930）对珠色 3:1 的解析上界为 Y ≤ 0.2767；
 * 取 0.27 留安全余量 ⇒ 品牌色板 1,710 枚全过 Cr≥3:1（最差 3.06）且 ΔL*≥12（最差 12.04），0 失败。
 */
export const CUE_INK_LIGHT_THRESHOLD = 0.27;
/** 越界色号兜底宣告墨（与 `BEAD_FALLBACK_HEX` 炭黑同族 ⇒ 暖白；须声明于 `TRAY_DOT_INK` 之后以守色表锁）。 */
export const FALLBACK_CUE_INK = TRAY_DOT_INK;

export interface BeadInks {
  readonly hexes: readonly string[];
  readonly endpoints: readonly BeadEndpoints[];
  /** 逐色「齐备宣告墨」：`relativeLuminance(hex) >= CUE_INK_LIGHT_THRESHOLD ? endpoints[i].shadeMid : TRAY_DOT_INK`。 */
  readonly cueInks: readonly string[];
}
function bakeCueInks(hexes: readonly string[], endpoints: readonly BeadEndpoints[]): readonly string[];
```

- `bakeCueInks` 在 `beadInksFor` / `beadGrayInksFor` / `beadFadedInksFor` / `beadDimInksFor` / `DEMO_BEAD_INKS` **五处构造点**（勘误 2026-12-08：原写四处，实测 `beadDimInksFor` 亦产 `BeadInks`）与 `bakeEndpoints` 同批调用（WeakMap 缓存 ⇒ 烘焙一次，逐帧只按下标查表 ⇒ 热路径零分配）。
- **色表锁硬守卫（`bead-render.test.ts:1165`）**：`palette.ts` 代码内 59 枚 `#RRGGBB` 字面量的**出现顺序与数量**受 sha1 指纹 `3ced7c3efd04` 锁定 ⇒ ⛔ **不得移动 `TRAY_DOT_INK`（`#FFF6E8`）的声明位置**；为避 `DEMO_BEAD_INKS` IIFE TDZ，应把不含 hex 字面量的 `FALLBACK_CUE_INK` 与 `DEMO_BEAD_INKS` 置于 `TRAY_DOT_INK` 原位之后。
- 两枚墨都已在 palette 内：`TRAY_DOT_INK = '#FFF6E8'`（暖白，WXG-T-1146 托盘微光点既有语义，覆盖 Y < 0.27 共 793/1710 枚暗珠）、`endpoints.shadeMid = mix(base,#000,0.68)`（受光族暗端，覆盖 Y ≥ 0.27 共 917/1710 枚浅/中调珠，含 Demo 活力橙 `#F59B23` / 翠绿 `#3FBF6B`）⇒ ⛔ 新增裸 hex、⛔ 新增色相。
- ⚠ 浅/中珠档刻意选 `shadeMid` 而**非** `edge`/`pit`，且**只在参与格自身**、**只在窗口内**生效 ⇒ 与已退役的 Focus Dim（对附近珠子大面积 `multiply` 压暗）语义无关；用户「不要变暗」裁定（2026-12 方案 A）针对的是抬起聚焦压暗，不适用于本一次性宣告腿。若真机目检仍判中调/浅珠「像变暗」→ 按 §7 回退档处置，⛔ 不得自行改成第三枚色。

### 3.4 绘制（零图元条数增量）

`games/beads/src/view/play-page.ts`：

- **L979–987 时序**：`cwTotalMs` 三目式不动；`cwFlashDelay` 仍取 `colorWaveColDelayMs(snap.gridCols)`；`cwWindow` 仍只为 `jump` 档存在。
- **L1264–1275 `cwFlash` 改直算**（不再调用 `waveEnvelope` ⇒ 结构性消除帧内粘槽串色，正是原注「实测白跳 +3dp」那类缺口）：

  ```ts
  } else if (cwHere && cue === 'pulse') {
      const tau = cwT - cwFlashDelay * j;
      cwFlash = tau > 0 && tau < COLOR_WAVE_FLASH_MS
          ? (snap.reduceMotion ? 1 : colorWavePulse(tau / COLOR_WAVE_FLASH_MS))
          : 0;
  }
  ```

- **L1494–1501 罩层 + 环**：

  ```ts
  if (cwFlash > 0) {
      const cueInk = cueInkOf(inks, cell.colorIdx);          // 本格**目标色** ⇒ 齐备时恒 == 珠色
      builder.rect(bx - snap.gridPitch / 2, cy - snap.gridPitch / 2, snap.gridPitch, snap.gridPitch, {
          fill: withAlpha(cueInk, cwFlash * COLOR_WAVE_GLAZE_ALPHA),   // α 峰值 0.14 → 0.42
          radius: 0,
      });
      drawStateRing(builder, bx, cy, snap.gridCell, cueInk, cwFlash * COLOR_WAVE_RING_ALPHA, COLOR_WAVE_RING_LINEWIDTH);
  }
  ```

  - `COLOR_WAVE_RING_ALPHA` 0.9 不改；新增 `COLOR_WAVE_RING_LINEWIDTH = 3`（`drawStateRing` 形参默认 2；同族既有显式档 `FOCUS_RING_LINEWIDTH = 2` / `DENIED_RING_LINEWIDTH = 1`）。
  - **条数不变**（1 rect + 1 ring，与旧口径逐格同条数）⇒ 命令预算零变，但**图元数值参数已改 ⇒ 帧 sha 必变**，落码后按 K-051 差分复算并跑 §4 金样门。
  - L1503–1505 `lock` 常驻环：墨同批改 `cueInkOf(inks, cell.colorIdx)`，`COLOR_WAVE_LOCK_RING_ALPHA` 0.5 与线宽默认 2 **不改**（常驻不能抢读感）。
  - 建议导出 `export function cueInkOf(inks: BeadInks, colorIdx: number): string`（越界走 `FALLBACK_CUE_INK` + 既有 `warnIndexOutOfRange` 门），避免 view 侧手写 `inks.cueInks[colorIdx - 1]` 重复越界逻辑。

### 3.5 数值一览（旧 → 新）

| 符号 | 旧 | 新 | 备注 |
|---|---:|---:|---|
| `COLOR_WAVE_SWEEP_MS` | 800 | **800** | ⛔ 不改（= 通道 = 禁软选窗） |
| `COLOR_WAVE_TRAVEL_MS` | 600 | **400** | 式改 `SWEEP / 2` |
| `COLOR_WAVE_FLASH_MS` | 200 | **400** | 派生式不变 |
| `colorWaveColDelayMs(6)` | 120 | **80** | 式不变 |
| 单珠包络 | `sin(πp)` | **`sin(π√p)`** | 快起慢落 |
| `COLOR_WAVE_GLAZE_ALPHA` | 0.14 | **0.42** | |
| 罩层/环墨 | `endpoints.lit` | **`cueInks[i]`** | 亮度分流 |
| `CUE_INK_LIGHT_THRESHOLD` | — | **`0.27`** | 2026-12-08 裁决 ①（~~0.45~~ 破 3:1 解析界 0.2767） |
| `COLOR_WAVE_RING_ALPHA` | 0.9 | **0.9** | ⛔ 不改 |
| 环线宽 | 2（默认） | **3** | 新常量 |
| `COLOR_WAVE_LOCK_RING_ALPHA` | 0.5 | **0.5** | ⛔ 不改 |
| `COLOR_WAVE_MS` / `WAVE_MS` | 400 / 800 | **400 / 800** | ⛔ 不改（守卫仍绿） |

## 4. 文件变更白名单（Hard Whitelist）

### 允许修改
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/view/palette.ts`
- `games/beads/src/view/scene-vfx.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/cocos/assets/scripts/game/config/tuning/motion.ts`
- `games/beads/cocos/assets/scripts/game/view/palette.ts`
- `games/beads/cocos/assets/scripts/game/view/scene-vfx.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`
- `games/beads/design/ux/ux-spec.md`（仅 §5「单色齐备提示」行与头注版本号）
- `games/beads/design/ux/CHANGELOG-ux-spec.md`（追加一条变更记录）
- `games/beads/tests/iron-finale.test.ts`（**常量守卫补腿**，⛔ 不得放宽既有 800/400 断言）
- `games/beads/tests/scene-vfx.test.ts`
- `docs/architecture/ui-architecture-beads.md` §12（**仅当**金样官方脚本重抓落地才登记）
- `production/specs/beads-color-cue-shine/{spec,tasks,checklist}.md`
- `production/TASKS.md` / `production/TASKS-DETAIL.md`（回填本单状态）

### 允许新增
- `games/beads/tests/color-cue-perceptibility.test.ts`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；本单不新增任何需编辑器签发产物
- ⛔ `games/beads/src/game/**`（含 `beads-game/feedback-fx.ts`、`state.ts`、`snapshot-shards.ts`）——快照字段与时序零变更，改了即越界
- ⛔ `games/beads/src/config/tuning/audio.ts`、`games/beads/design/audio/**`、`games/beads/audio/**`（音频零连坐）
- ⛔ `games/beads/tests/__fixtures__/**`（金样/封箱只能走官方脚本重抓，K-082/K-114）
- ⛔ `games/beads/design/gdd/systems-index.md`（§3 零修改）
- ⛔ `packages/framework/**`、`games/breakout/**`、`apps/beads-studio/**`、`dev/harness/**`
- ⛔ 工作树既有的 ` M games/beads/package.json`（非本单产物，只报不碰，K-243）

## 5. Out of Scope

- ❌ 通道总长与禁软选窗（保持 800ms；禁软预选窗同步不变）
- ❌ `jump` / `off` 档任何数值；`lock` 档的 α 与线宽
- ❌ 单色齐备的**触发判据**（`_maybeColorCue` 挂 `bead:placed`）、让位门、参与集语义
- ❌ 音频侧任何 clip / 时长 / 响度（`sfx_color_complete` 与 400ms 同窗口径不动）
- ❌ Focus Dim 复活或任何形式的全盘/邻格压暗
- ❌ 过关烫熨演出（`IRON_*`）、道具扫光（`SWEEP_*`）、G4 全场波浪本体
- ❌ 新增贴图 / Shader / 生图；`beads-studio` 侧同效
- ❌ 真机取证（扫码复验另批挂 `[R]`，本单只交付 harness + 机验门）

## 6. 验收场景（WHEN / THEN）

### Scenario: 主路径·可感知（治「不明显」）
- **WHEN** 某色最后一颗归位、让位门释放，逐帧采集参与格绘制命令
- **THEN** 每格仍恰 1 rect + 1 ring（条数 == 旧口径）；峰值帧罩层 α == `COLOR_WAVE_GLAZE_ALPHA`（0.42）±1e-6、环 α == 0.9、环 `lineWidth` == 3
- **AND** 对 `design/art/specs/*.json` 去重全色板（1,710 枚）按 `palette.ts` 同源口径（WCAG `relativeLuminance` / `contrastRatio` + `mixWith(base, ink, COLOR_WAVE_GLAZE_ALPHA)` sRGB 混合 + CIE `L*`）逐色计算：`|L*(峰值混合色) − L*(静息珠色)| ≥ 12` 且环墨对珠色对比度 `≥ 3:1`（`CUE_INK_LIGHT_THRESHOLD = 0.27` 下 **0 失败**，实测最差 `Cr = 3.06` / `ΔL* = 12.04`）
- **AND** 最亮色 `#FFFFFF`（L=1.00）、Demo 中调色（`#F59B23` / `#3FBF6B`）命中 `shadeMid`，暗色命中 `TRAY_DOT_INK`，全表永不出现 `lit`

### Scenario: 主路径·时序（治「过快」）
- **WHEN** 快照 `colorWaveProgress` 由 0 推到 1
- **THEN** `cwT = progress × 800`；第 0 列在 `tau ∈ (0,400)` 内亮、末列首亮时刻 = `400 − 400/(cols−1) × (cols−1) = 400ms` 之后且 `lastLit × 20 > COLOR_WAVE_MS(400)`
- **AND** 单格 α 序列在窗口内**极值点 ≤ 1**（零往复），高于 0.5×峰值 的时长 ≥ **180ms**（旧 ≈100ms）
- **AND** 通道到点自清：`colorWaveProgress` 归 0 且参与格零绘制命令

### Scenario: 边界 / 空状态 / 越界
- **WHEN** `gridCols = 1`（`colorWaveColDelayMs` 除零门）
- **THEN** 错峰 = 0、单列闪窗仍 400ms、无 NaN、无抛错
- **WHEN** `colorIdx = 0`（空格 / 锁格）、`colorIdx >` 色板长度
- **THEN** `cueInkOf` 走 `FALLBACK_CUE_INK` + 一次性越界告警门，不抛错；非参与色格 `cwFlash` 恒 0
- **WHEN** `reduceMotion === true`
- **THEN** `pulse` 档**不关停**，窗口内 α 恒 1 静态亮、0 往复；`jump` 档整条关停口径不变

### Scenario: 异常 / 不兼容 / 连带回归
- **WHEN** 默认帧（`colorWaveProgress === 0`）跑 `ui-golden` 与 S3 封箱对照
- **THEN** 绘制命令逐字节零漂移（`cwFlash > 0` 门保证常态零图元）
- **AND** 若任一帧 sha 变化 ⇒ 视为**实现越界**（在默认帧画了东西），停下回报，⛔ 不得手改夹具
- **WHEN** 光带在播期间触发智能续选
- **THEN** `isColorWaveActive` 仍禁用软预选、窗长 800ms 与基线逐字相同（`smart-cadence.test.ts` 不改动即绿）
- **WHEN** Cocos 腿（blit carrier）与 Canvas2D 腿同帧对比
- **THEN** 双端同式（判例 K-110）：`cocos/assets/scripts/game/view/*` 与 `src` 唯一差异为 `import` 无 `.js` 后缀，`pnpm run cocos:check` 通过

## 7. 回退档（真机/听检若判不满意时的预设路径）

| 症状 | 回退旋钮 | 不连带 |
|---|---|---|
| 仍嫌太快 | `COLOR_WAVE_SWEEP_MS` 800→1200（须同批改 `iron-finale.test.ts` 守卫 + 禁软选窗登记，属玩法时序变更，另单） | 比例与包络不动 |
| 嫌罩层糊 | `COLOR_WAVE_GLAZE_ALPHA` 0.42→0.32（仅这一项） | 墨分流不动 |
| 浅/中珠「影」读作变暗 | 浅/中珠档墨由 `shadeMid` 退为 `edge`，并把浅/中珠 α 上限降至 0.30 | ⛔ 不引入新色相 |
| 光带与落位动画打架 | 已结构性正交（`pulse` 不占 lift/scale），若复现 ⇒ 记 `T-Fix-*` 而非改时序 | — |
