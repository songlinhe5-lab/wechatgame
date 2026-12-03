# TODO-UX-04 · 真机大倍率触控采样率与 ShellPerfProbe 惯性/飞行/短震叠加压测仪表与取证规程 Spec

- **Feature**: `beads-ux-04-device-stress-probe`
- **Task ID**: `WXG-T-1163`
- **Target**: `beads`（含 `packages/framework` 1 处零分配输入只读计数器）
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `cfaf7758cf29a17c4705d370de124c5ab685ef36`
- **Plan Source**: `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track B `TODO-UX-04`（第 243 行）
- **Authoritative Sources**:
  - `packages/framework/src/core/input/input-manager.ts`（原生 `touch-move` 汇聚口，⛔ 不触碰 `contracts/` L0 冻结契约）
  - `packages/framework/src/core/performance/performance.ts`（`MotionRecorder`、`judgeMotionJudder` 唯一判定真源）
  - `games/beads/src/diagnostics/shell-perf-probe.ts`（`ShellPerfProbe`、`motionLine`、`DRAG_LINE_LINGER_FRAMES`）
  - `games/beads/src/game/beads-game.ts` & `games/beads/src/game/beads-shell.ts`（`dragging`、`_board.glideSpeed`、`haptic:trigger`、性能覆层接线）
  - `games/beads/tests/drag-window-probe.test.ts` & `games/beads/tests/beads-diagnostics-plugins.test.ts`（既有探针与 `debugAllowed` 纪律）
  - `production/qa/beads/render-perf-device-baseline.md`（真机测量规程先例、§14 读数口径与预算线）
  - 知识库命中条目：**K-036**（未执行≠通过）、**K-051**（纸面推论须实测复算）、**K-089 / K-144**（假绿守卫）、**K-183**（镜像同步）、**K-193 / K-225**（真机取证先拿读数再优化）、**K-243**（白名单外存量/环境红只报不修）

## 1. Why

`TODO-UX-04` 要求在真机（iOS / Android 微信小游戏）大倍率（`zoom ≥ 1.5`~`2.0`）下完成触控采样率与 `ShellPerfProbe` 帧间隔压测取证，验证惯性滑行、32 槽飞行池叠加与高频短震不掉帧。

前置只读侦察发现现役诊断链存在 **3 处硬盲区**，导致直接拿现包上真机无法取得所需证据：
1. **窗口盲区**：`BeadsGame.dragging` 仅在单指按住平移（`_state === 'panning'`）为 `true`，抬手进入 `Gliding` 惯性滑行或触发 `FLIGHT_POOL_MAX = 32` 飞行与短震时立即为 `false`，现役 `ShellPerfProbe` 拖动窗根本采不到叠加期帧间隔；
2. **触控采样率盲区**：`InputManager.push` 收到 `move` 事件时只覆写坐标，未累计原生事件次数，真机 60/120/240Hz 触控采样率不可读；
3. **短震观测盲区**：`ShellPerfProbe` 未记录窗口内实际触发的 `haptic:trigger` 次数与峰值频率，真机出现掉帧时无法归因是否由高频 `wx.vibrateShort` 引起。

同时，自动化环境无物理 iOS / Android 真机与微信上传私钥。按用户拍板，本单完成 **压测仪表补齐（`InputManager.moveEventCount` + `ShellPerfProbe` 正交压测会话 + 免日志 `__ux04` 抄录柄）+ 全覆盖确定性单测 + 真机压测执行规程与 `[待真机回填]` 空白台账**；真机实测回填本身明确标 `BLOCKED（待用户真机预览回填）`。

## 2. What Changes

- `packages/framework/src/core/input/input-manager.ts`（及 `framework:sync` 同步至 beads/breakout Cocos 镜像）：新增零分配单调整型只读属性 `moveEventCount`（每收到 `phase === 'move'` 递增 1，`reset()` 归零；**不修改 `InputSnapshot` 与 `contracts/` L0 契约**）。
- `games/beads/src/game/beads-game.ts`（及 Cocos 镜像）：新增 1 行零分配只读 getter `get gliding(): boolean`（`return this._board.glideSpeed > 0;`）。
- `games/beads/src/diagnostics/shell-perf-probe.ts`（及 Cocos 镜像）：保留既有拖动窗 `sampleFrame()` / `motionLine()` 语义 100% 不变；新增正交压测会话接口（`startStress` / `stopStress` / `sampleStressFrame` / `recordHaptic` / `stressSummary` / `formatStressLine`），覆盖大倍率平移 + 惯性滑行 + 飞行池并发 + 高频短震 + 原生触控采样率 Hz。
- `games/beads/src/game/beads-shell.ts`（及 Cocos 镜像）：
  - 在 `buildRenderModel`（`this.play.debugInfo && frameMs > 0`）中仅读一次 `const snap = this.play.snapshot`，在压测会话激活时喂入 `sampleStressFrame`；
  - 在既有 `haptic:trigger` 监听里（仅 `vibrateOn && this.play.debugInfo && this._perfProbe?.stressActive`）调用 `recordHaptic(this._clock())`（⛔ 不改 `vibrateShort` 节流逻辑）；
  - 仅在 `this._debugAllowed === true` 时于 `globalThis` 挂载 `__ux04` 控制柄（`start(tag?)` / `stop()` / `report()` / `line()`），`dispose()` 时清除；`debugAllowed === false` 时零挂载。
- `packages/framework/tests/core/input-manager.test.ts`：追加 `moveEventCount` 递增与 `reset()` 归零单测。
- `games/beads/tests/ux04-stress-probe.test.ts`（新增）：确定性模拟测试，覆盖大倍率 120Hz/240Hz 多重 `touch-move` 采样率计算、惯性滑行 + 32 槽飞行 + 高频短震叠加窗口统计、`__ux04` 门控与 `dispose()` 清理、`debugInfo === false` 零开销、以及既有拖动窗零回归。
- `production/qa/beads/ux04-device-stress-protocol.md`（新增）：iOS / Android 真机压测执行规程、三组大倍率压测场景（S-GLIDE 惯性急停、S-FLIGHT 32 槽飞行+惯性叠加、S-HAPTIC 高频短震+飞行叠加）、通过/失败阈值与 `[待真机回填]` 空白读数表（严禁预填假数据）。

## 3. 接口、数据与数值契约

### 3.1 `packages/framework/src/core/input/input-manager.ts`

```ts
export class InputManager implements InputManagerLike {
  // 既有字段与方法全部不变；新增：
  private _moveEventCount = 0;

  /** 自上次 reset() 起累计收到的原生 pointer/touch `move` 事件数（单调递增，零分配）。 */
  get moveEventCount(): number {
    return this._moveEventCount;
  }
}
```
- `push(sample)`：`case 'move'` 命中活跃槽（`sample.id === this._ownerId || sample.id === this._id2`）或有效 move 样本时，执行 `this._moveEventCount += 1`（按实记录到主/副指真实移动事件：只要进入 `case 'move'` 且命中 `_ownerId` 或 `_id2` 即 `+1`，避免伪造无主游离事件）。
- `reset()`：`this._moveEventCount = 0`。
- ⛔ 不改 `InputSnapshot` 字段、不改 `packages/framework/src/contracts/**`（保证 `check:contracts` 100% 绿）。

### 3.2 `games/beads/src/game/beads-game.ts`

```ts
/** `[WXG-T-1163]` 是否处于抬手惯性滑行态（零分配只读）。 */
get gliding(): boolean {
  return this._board.glideSpeed > 0;
}
```

### 3.3 `games/beads/src/diagnostics/shell-perf-probe.ts`

- **向后兼容硬契约**：既有 `DRAG_LINE_LINGER_FRAMES`、`motionLine(j)`、`stepHeapSample(...)`、`sampleFrame(...)`、`applyToDebugState(...)`、`reset()` 签名与行为 **100% 不变**（保证 `drag-window-probe.test.ts` 与 `beads-diagnostics-plugins.test.ts` 零修改直接绿）。
- **新增导出类型与只读汇总**：
```ts
export interface StressSampleInput {
  readonly frameMs: number;
  readonly stepsSinceDraw: number;
  readonly gridLeft: number;
  readonly camZoom: number;
  readonly dragging: boolean;
  readonly gliding: boolean;
  readonly flightCount: number;
  readonly moveEventCount: number;
  readonly drawCost: DrawCostReading | null;
}

export interface StressSummary {
  readonly tag: string;
  readonly frames: number;
  readonly durationMs: number;
  readonly verdict: MotionVerdict;
  readonly dtMedianMs: number;
  readonly dtP95Ms: number;
  readonly dtMaxMs: number;
  readonly zeroStepShare: number;
  readonly zoomMin: number;
  readonly zoomMax: number;
  readonly touchMoveEvents: number;
  readonly touchMoveHz: number;
  readonly dragFrames: number;
  readonly glidingFrames: number;
  readonly flightFrames: number;
  readonly flightPeak: number;
  readonly hapticCount: number;
  readonly hapticPeakHz: number;
  readonly avgTickMs: number;
  readonly avgDrawMs: number;
  readonly avgBlitMs: number;
  readonly avgVectorMs: number;
  readonly avgIdleMs: number;
  readonly heapPeakBytes: number;
}

export function formatStressLine(s: StressSummary): string;
```
- **`ShellPerfProbe` 新增方法**：
  - `get stressActive(): boolean`
  - `startStress(tag = 'default', initialMoveEventCount = 0): void`（使用预分配/固定上限 `MotionRecorder(600)`，重置压测累计标量，零 `Math.random()`）
  - `sampleStressFrame(input: StressSampleInput): void`（仅 `stressActive` 且 `frameMs > 0` 时写入；若 `frames >= 600` 保持环形记录最新 600 帧且继续累加总时长/事件计数或以有效窗口计算，保证定长有界内存）
  - `recordHaptic(nowMs: number): void`（仅 `stressActive` 时累加 `hapticCount`，并用定长 16 槽环形时间戳缓存计算 250ms 滑窗内峰值短震频率 `hapticPeakHz`，零数组分配）
  - `stopStress(): StressSummary | null`（结束会话、生成只读 `StressSummary`、冻结 `lastStressSummary` 供 `report()` / `line()` 重复查询；`applyToDebugState` 在压测进行中若无拖动窗优先态则可显示 `压测采集中 N 帧`，结束后可通过 `line()` 抄录，不增面板行数）
  - `lastStressSummary(): StressSummary | null`
- **无压测零开销约束**：未调用 `startStress()` 时，`stressActive === false`，`sampleStressFrame` / `recordHaptic` 直接早退；`debugInfo === false` 时 `ShellPerfProbe` 本身仍不实例化。
- **`formatStressLine(s)` 输出格式**（单行可抄录、字段完备、禁止含换行）：
  `[UX04][<tag>] n=<frames> zoom=<min>..<max> touch=<hz>Hz(<ev>ev) fps=<fps>(p95=<p95> max=<max> <verdict>) glide=<gf>f flt=<peak>(<ff>f) hap=<hc>(<hhz>Hz) tick=<t> draw=<d>(b=<b>/v=<v>) idle=<i> heap=<hm>M`

### 3.4 `BeadsShell` 调试柄契约（`globalThis.__ux04`）

```ts
export interface Ux04Handle {
  start(tag?: string): void;
  stop(): StressSummary | null;
  report(): StressSummary | null;
  line(): string;
}
```
- 挂载门控：仅当 `this._debugAllowed === true` 时在 `init()` 挂载到 `globalThis.__ux04`；`dispose()` 时若 `globalThis.__ux04` 仍指向本实例则 `delete`。
- 启动行为：`__ux04.start(tag)` 自动开启 `this.play.setDebugInfo(true)`（确保采样路径与 `readCostForDrag` 生效）并调用 `probe.startStress(tag, currentMoveEventCount)`；`__ux04.stop()` 停止采样并返回 `StressSummary`（不强关 `debugInfo`，方便用户在面板同时对照）；`__ux04.line()` 返回 `formatStressLine(summary)`（无样本时返回 `''`）。
- ⛔ `debugAllowed === false` 时绝不挂载 `__ux04`，不影响线上包。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。
> **存量/环境红纪律（K-243）**：执行全仓门禁若遇白名单外的存量/环境 FAIL，一律只记录回报，⛔ 顺手修改白名单外源码或删除资产。

### 允许新增
- `games/beads/tests/ux04-stress-probe.test.ts`
- `production/qa/beads/ux04-device-stress-protocol.md`

### 允许修改
- `packages/framework/src/core/input/input-manager.ts`
- `packages/framework/tests/core/input-manager.test.ts`
- `games/beads/src/diagnostics/shell-perf-probe.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-shell.ts`
- 以下 5 份镜像文件**仅允许由 `pnpm run framework:sync` 自动同步生成，严禁手工编辑**：
  - `games/beads/cocos/assets/scripts/framework/core/input/input-manager.ts`
  - `games/breakout/cocos/assets/scripts/framework/core/input/input-manager.ts`
  - `games/beads/cocos/assets/scripts/game/diagnostics/shell-perf-probe.ts`
  - `games/beads/cocos/assets/scripts/game/game/beads-game.ts`
  - `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`
- `ctx/index.json`、`ctx/BUDGET.md`、`ctx/hot-files.md`（仅由 `pnpm run ctx:build` 生成，因新增 QA 规程文档触发索引更新）
- `production/specs/beads-ux-04-device-stress-probe/tasks.md`
- `production/specs/beads-ux-04-device-stress-probe/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/contracts/**`（L0 冻结契约，不改 `InputSnapshot` / `InputManagerLike`）
- ⛔ `packages/framework/src/platform/minigame/drivers/wechat.ts`（用户拍板短震仅观测计数，不改节流行为）
- ⛔ 工作区并发脏文件：`games/beads/package.json` 及两枚未跟踪 `.ts.meta` 文件
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`、`games/beads/design/gdd/systems-index.md`
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（留待盲审 PASS 后由盲审端统一回填）

## 5. Out of Scope（明确不做）

- ❌ 修改 `wx.vibrateShort` 节流或平台短震行为（待真机实测若坐实短震掉帧再立单，守 K-225）
- ❌ 修改 `drawPerfOverlay` 面板几何、新增面板行或重抓 UI 金样（面板 316px 已满，金样必须零漂移）
- ❌ 伪造或预填真机实测读数（真机测试表必须保持 `[待真机回填]`，实测由用户在物理 iOS / Android 真机完成）
- ❌ 与 `WXG-T-1162`（`TODO-UX-03`）并发冲突的 `play-page.ts` 修改（本单完全不碰 `play-page.ts`）

## 6. 验收场景（WHEN / THEN）

### Scenario S1: `InputManager.moveEventCount` 多重原生触控计数与复位（framework 单测）
- **WHEN** 在单个固定步周期内向 `InputManager` 连续推入 1 次 `down` + 4 次同 id `move`（模拟 240Hz 触控屏在 60Hz 帧内 4 次采样）+ 1 次无主陌生 id `move` + 1 次 `up`，随后调用 `reset()`
- **THEN** `moveEventCount` 精确为 `4`（无主 `move` 不计、`down`/`up` 不计），双指捏合中主/副两指 `move` 均计入；`reset()` 后严格归 `0`；`InputSnapshot` 所有字段值与既有行为逐字不变。

### Scenario S2: `ShellPerfProbe` 大倍率平移 + 惯性滑行 + 32 槽飞行 + 高频短震叠加窗口采集
- **WHEN** 开启 `__ux04.start('zoom2-combo')`，在 `zoom = 2.0` 下连续模拟 60 帧（每帧 16.7ms）：
  - 前 20 帧单指平移且每渲染帧投递 2 次 `touch-move`（等效 ~120Hz）；
  - 第 21–45 帧抬手进入惯性滑行（`gliding === true`）并叠满 `flightCount = 32` 的飞行槽，同时在 250ms 内触发 8 次 `haptic:trigger`（`vibrateOn = true`）；
  - 第 46–60 帧模拟 2 帧 48ms 尖刺后调用 `__ux04.stop()`
- **THEN**
  1. `summary.frames === 60`、`summary.zoomMax >= 1.99`；
  2. `summary.touchMoveEvents === 40`、`summary.touchMoveHz` 与 `40 / (summary.durationMs / 1000)` 吻合（精度 `1e-3`）；
  3. `summary.dragFrames > 0`、`summary.glidingFrames > 0`、`summary.flightPeak === 32`、`summary.flightFrames > 0`；
  4. `summary.hapticCount === 8`、`summary.hapticPeakHz >= 24`（`vibrateOn = false` 时 `hapticCount === 0`）；
  5. `summary.dtMaxMs >= 48`、`summary.verdict === 'stall'`（复用 `judgeMotionJudder` 唯一真源）；
  6. `__ux04.line()` 返回单行非空 `[UX04][zoom2-combo] ...` 字符串且不含换行。

### Scenario S3: 边界 / 空状态 / 异常态守卫
- **WHEN** ① 未调用 `startStress` 时直接 `stopStress()` / `line()`；② `startStress` 后 0 帧立即 `stopStress()`；③ 连续采样 700 帧（超 600 帧上限）；④ `frameMs <= 0` 或 `NaN` 帧注入；⑤ `moveEventCount` 因 `input.reset()` 发生回退（`curr < prev`）
- **THEN**
  1. 未启动时 `stopStress()` 返回 `null`、`line()` 返回 `''`；0 帧 `stopStress()` 返回安全汇总（`verdict: 'insufficient'`、`touchMoveHz: 0`、`dtMedianMs: 0`，无 `NaN`/`Infinity`）；
  2. 700 帧有界不崩溃（`MotionRecorder` 保持定长 600）；
  3. 非法 `frameMs` 被静默跳过不污染统计；
  4. `moveEventCount` 回退时差分按 `Math.max(0, curr - prev)` 处理，不出现负采样率。

### Scenario S4: `debugAllowed` / `debugInfo` 门控与既有回归零破坏
- **WHEN** ① 以 `env: { debugAllowed: false }` 初始化 `BeadsShell`；② 以 `debugAllowed: true` 初始化并 `dispose()`；③ `debugInfo === false` 运行正常对局；④ 跑既有 `drag-window-probe.test.ts`、`beads-diagnostics-plugins.test.ts`、`ui-golden.test.ts`、`bead-style-seal.test.ts`
- **THEN**
  1. `debugAllowed: false` 时 `globalThis.__ux04 === undefined`；
  2. `dispose()` 后 `globalThis.__ux04 === undefined`；
  3. `debugInfo === false` 时 `ShellPerfProbe` 未实例化且无任何调试输出；
  4. 既有拖动窗测试、诊断插件测试、UI 金样 13 态与 S3 封箱四腿全部零修改直接通过。

### Scenario S5: 真机压测执行规程完备且零伪造数据
- **WHEN** 核查 `production/qa/beads/ux04-device-stress-protocol.md`
- **THEN**
  1. 完整定义 iOS + Android 真机前置、大倍率（`zoom ≥ 1.5` / `2.0`）三组压测场景（惯性急停、32 槽飞行+惯性叠加、高频短震+飞行叠加）、`__ux04` 操控步骤与无需日志通道的抄录方法；
  2. 明确给出基于 `judgeMotionJudder` + `render-perf-device-baseline.md §14` 的通过/预警/失败判据；
  3. 实测回填表全部保持 `[待真机回填]`，并在状态栏明示真机实测 `BLOCKED` 原因与解除条件（绝不预填任何虚构读数）；文件体积远低于 8,000 tokens（B 门零豁免）。
