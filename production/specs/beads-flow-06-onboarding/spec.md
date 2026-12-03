# TODO-FLOW-06 首关 15 秒零文字 3 步软引导 Spec

- **Feature**: `beads-flow-06-onboarding`
- **Task ID**: `WXG-T-1153`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域（玩法 + 视图只读投影 + UX 文档回写）`
- **Base Commit**: `aefd0dcd66a46ed9ec6c7224a3f6e00153acfac6`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §3.5 / §3.8 / §5（TODO-FLOW-06）`
  - `games/beads/design/ux/ux-spec.md §1（原则 3：0 文字教学）/ §6.1 / §6.3`
  - `games/beads/design/gdd/systems-index.md §3`（`HINT_PULSE_MS = 600`、`TRAY_BASE_SLOTS = 12`、`TRAY_SLOT`）
  - `games/beads/src/view/palette.ts`（`palette.hintBlue`，禁止新增裸 hex）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/lessons/` 命中条目：`K-051` / `K-053`（文档旧口径划线留档、不反向改金样本夹具）/ `K-144` / `K-152`

## 1. Why

v1.22 停用定时供料后，托盘开局为空，而旧首屏引导从托盘最前一颗珠派生目标格（`snapshot-projection.ts`），导致 `guideSlot = -1`、`hintRow = -1`、`hintCol = -1` 的循环依赖，随后在 `WXG-T-239` 通过 `ONBOARDING_ENABLED = false` 整体屏蔽，且旧退场门仅依赖「首次单颗落子」即置 `onboarded: true`。

本单依据蓝图 `§3.5 TODO-FLOW-06` 及用户三项拍板重做首关 15 秒零文字 3 步软引导：
1. 算法动态选定闭环起点（不改动 `L00001.json` 及任何关卡资产），按「建洞（选错位珠）→ 取回露洞（点空槽 / 2C 收纳）→ 体验盘内整片直填（选 B 色错位珠 → 点 B 色空洞）」三步引导，全程非锁死、零文字气泡。
2. 修订 `onboarded` 退场门：完成首次盘内直填，或玩家自主完成 `≥ 3` 组且 `≥ 6` 颗归位（以及普通模式过关时同步兜底），才写盘 `onboarded: true`。
3. 恢复 `BeadsGame.ONBOARDING_ENABLED = true`，并暴露引擎 API `resetOnboarding(): void`（本单暂不向设置弹窗加行）；严格保持 `save = null` 单测路径零拦断与 UI 金样本 13/13 零漂移。

## 2. What Changes

- `games/beads/src/systems/onboarding.ts`（**新增**）：纯函数式 3 步引导解析器 `resolveOnboardingGuide` 与自主退场判据 `isAutonomousOnboardingComplete`（引擎无关、热路径零堆分配）。
- `games/beads/src/game/state.ts`：`BeadsSnapshot` 新增 `onboardingStep: OnboardingStep`；`createPlayShard()` 初值设为 `-1`。
- `games/beads/src/game/snapshot-shards.ts`：`PLAY_SHARD_FIELDS` 紧邻 `'onboarding'` 补入 `'onboardingStep'`。
- `games/beads/src/game/beads-game/snapshot-projection.ts`：`SnapshotSource` 新增 `onboardingLevelEligible`；`projectPlayShard` 校验首关/普通模式/`PLAYING`/`!onboardDone` 门禁，调用 `resolveOnboardingGuide` 并直接在函数体写出 `s.onboardingStep` / `s.hintRow` / `s.hintCol` / `s.guideSlot`；保留载体④与 `TODO-FLOW-05` `directFillHint` 既有优先级。
- `games/beads/src/game/beads-game/board-tap-router.ts`：`BoardTapRouterHost` 新增 `onDirectFillCompleted(placedCount: number): void`，在 `tryDirectFill` 确认落盘与守恒核验后回调宿主。
- `games/beads/src/game/beads-game.ts`：恢复 `ONBOARDING_ENABLED = true`；接入首关触发门（`levelIndex === 0 && levels[0]?.id === 1`）；接入直填退场与自主落子计数退场门（移除逐珠首次落子写 `onboarded` 旧腿）；过关 `_persistProgress` 兜底归位 `onboarded: true`；新增公开方法 `resetOnboarding(): void`；保持 `save = null` 时 `_onboardDone = true`。
- `games/beads/src/view/play-page.ts`：新增局部纯函数 `drawOnboardingTapRipple`（零文字、复用 `palette.hintBlue` 与 `HINT_PULSE_MS`、`reduceMotion` 退化为静态环）；覆盖盘面有珠格（Step 0 / 2a）、盘面空格（Step 2b）、托盘空槽（Step 1）及既有用例兜底；`!snap.onboarding` 时零新增图元。
- `games/beads/design/ux/ux-spec.md`：按 K-053 回写 `§1` / `§6.1` / `§6.3`（旧口径划线留档，**严禁改任何 `##` / `###` 标题行**以免破坏 `ctx/ROUTES.md` 锚点）。
- `games/beads/tests/onboarding.test.ts`（**新增**）：全面覆盖 `spec.md §6` 8 条验收场景。
- `games/beads/tests/onboarded.test.ts`、`games/beads/tests/feedback-vfx.test.ts`、`games/beads/tests/in-level-snapshot.test.ts`、`games/beads/tests/save-identity-boot.test.ts`：迁移因 `ONBOARDING_ENABLED` 恢复及退场门修订导致的既有过时断言（保留原始边界守护语义，禁止削弱有效断言）。

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名、枚举值与常量须在此锁定；数值一律引用 `systems-index.md §3` 或配置真源，禁止引入未登记魔法数字。

- **导出符号与签名（`games/beads/src/systems/onboarding.ts`）**：
  - `export type OnboardingStep = -1 | 0 | 1 | 2;`
  - `export const ONBOARDING_AUTONOMOUS_GROUPS = 3;`
  - `export const ONBOARDING_AUTONOMOUS_BEADS = 6;`
  - `export interface OnboardingGuideResult { step: OnboardingStep; hintRow: number; hintCol: number; guideSlot: number; }`
  - `export interface OnboardingGuideInput { readonly gridRows: number; readonly gridCols: number; readonly cells: readonly { readonly void: boolean; readonly state: 'empty' | 'filled' | 'locked'; readonly colorIdx: number; readonly beadColorIdx: number }[]; readonly traySlots: readonly { readonly state: 'free' | 'holding' | 'selected'; readonly colorIdx: number }[]; readonly boardSelectedRow: number; readonly boardSelectedCol: number; readonly activeColorIdx: number; readonly emptyColorMask: number; }`
  - `export function resolveOnboardingGuide(input: OnboardingGuideInput, out: OnboardingGuideResult): void`
    - **零堆分配硬要求**：结果直接复写传入 `out`；内部颜色统计固定复用模块级静态 `Int16Array(32)`（严禁每次调用 `new Array` / `Set` / `Map` / 字面量数组或对象）。
    - **判定优先级（无循环依赖、无死锁）**：
      1. **Step 2b（已选中与盘面空洞同色的错位珠）**：`boardSelectedRow >= 0 && activeColorIdx > 0 && (emptyColorMask & (1 << activeColorIdx)) !== 0` ⇒ `out.step = 2`、`out.guideSlot = -1`，`out.hintRow/hintCol` 取距 `(boardSelectedRow, boardSelectedCol)` 切比雪夫距离 `max(|r - boardSelectedRow|, |c - boardSelectedCol|)` 最近（并列按行主序）且 `!void && state === 'empty' && colorIdx === activeColorIdx` 的空格。
      2. **Step 2a（盘面已有空洞，且存在与任一空洞底色同色的盘面错位珠）**：行主序扫描首个 `!void && state === 'filled' && beadColorIdx !== colorIdx && beadColorIdx > 0 && (emptyColorMask & (1 << beadColorIdx)) !== 0` 的错位格 ⇒ `out.step = 2`、`out.guideSlot = -1`、`out.hintRow/hintCol` 指向该错位格。
      3. **Step 1（已选中盘面错位珠，盘面尚无直填洞，且托盘有空槽）**：`boardSelectedRow >= 0` 且存在 `traySlots[i].state === 'free'` ⇒ `out.step = 1`、`out.guideSlot` 取最前一个 `free` 槽索引、`out.hintRow = -1`、`out.hintCol = -1`。
      4. **Step 0（开局态 / 未选中错位珠且无直填洞）**：
         - Pass 1：清零静态 `Int16Array(32)`，单遍统计托盘 `free` 槽数 `freeSlots`、全盘错位珠色位图 `misplacedBeadColorMask` 及各 `beadColorIdx`（合法范围 `1..31`）的错位珠总数。
         - Pass 2：行主序扫描所有错位格（`!void && state === 'filled' && beadColorIdx > 0 && beadColorIdx !== colorIdx`），优先挑选满足 `(misplacedBeadColorMask & (1 << cell.colorIdx)) !== 0`（取回即露出可被其他错位珠直填的空洞）的格；同类闭环候选中，优先选 `fitsInTray = count(beadColorIdx) <= freeSlots` 为真、其次 `count(beadColorIdx)` 更小、再并列取行主序首格。若全盘不存在可闭环错位格，降级取行主序首个错位格。
         - 若找到：`out.step = 0`、`out.hintRow/hintCol` 为目标错位格、`out.guideSlot = -1`。
      5. **兜底（盘面已无错位珠，但托盘有可落空格的珠）**：找首个 `slot.state !== 'free' && slot.colorIdx > 0 && (emptyColorMask & (1 << slot.colorIdx)) !== 0` 的槽与行主序首个同色空格 ⇒ `out.step = 2`、`out.guideSlot = slot`、`out.hintRow/hintCol` 指向该空格；仍无则 `out.step = -1, out.hintRow = -1, out.hintCol = -1, out.guideSlot = -1`（安全退化，绝不抛错）。
  - `export function isAutonomousOnboardingComplete(placedGroups: number, placedBeads: number): boolean`：返回 `placedGroups >= ONBOARDING_AUTONOMOUS_GROUPS && placedBeads >= ONBOARDING_AUTONOMOUS_BEADS`。

- **快照与分片契约**：
  - `games/beads/src/game/state.ts`：`BeadsSnapshot` 新增 `onboardingStep: OnboardingStep`；`createPlayShard()` 初始值 `-1`。
  - `games/beads/src/game/snapshot-shards.ts`：`PLAY_SHARD_FIELDS` 紧邻 `'onboarding'` 增加 `'onboardingStep'`。
  - `games/beads/src/game/beads-game/snapshot-projection.ts`：
    - `SnapshotSource` 新增 `readonly onboardingLevelEligible: boolean;`
    - ⚠ **契约守卫注意**：`projectPlayShard` 签名必须保持**单行且行末 `{`**，并在函数体内部使用模块级复用 scratch `_onboardingOut: OnboardingGuideResult` 调用 `resolveOnboardingGuide(...)` 后，直接在函数体内赋值 `s.onboardingStep = ...`、`s.hintRow = ...`、`s.hintCol = ...`、`s.guideSlot = ...`（否则 `tests/snapshot-shards.test.ts` 的 `fnBody` / `writtenFields` 静态检测会判字段漏写）。
    - 激活公式：`s.onboarding = src.onboardingEnabled && src.onboardingLevelEligible && src.mode === 'normal' && src.machine.current === 'playing' && !src.onboardDone;`
    - 当 `s.onboarding === false` 时固定归位：`s.onboardingStep = -1; s.hintRow = -1; s.hintCol = -1; s.guideSlot = -1;`
    - 保留载体④（`s.hintRow < 0 && src.trayFullRejected && src.tray.freeCount === 0 && src.machine.current === 'playing'`）与 `TODO-FLOW-05` 2C 直填闪烁（`src.fx.directFillHintRow >= 0`）既有覆写顺序与优先级不变。

- **主控与直填回调契约**：
  - `games/beads/src/game/beads-game/board-tap-router.ts`：`BoardTapRouterHost` 新增 `onDirectFillCompleted(placedCount: number): void;`；`tryDirectFill` 在 `if (!placedAny) return false;` 与 `this._host.checkConservation(...)` 之后调用 `this._host.onDirectFillCompleted(used);`。
  - `games/beads/src/game/beads-game.ts`：
    - `private static readonly ONBOARDING_ENABLED = true;`
    - `SnapshotSource` 接线 `get onboardingLevelEligible() { return self._levelIndex === 0 && (self._levels[0]?.id === 1); }`（严格限定第 1 关 `levelIndex === 0 && id === 1`，使 `simpleTestLevel()` 等测试关默认 `id: 90/91` 零受扰）。
    - `BoardTapRouterHost` 接线 `onDirectFillCompleted(placedCount) { self._onOnboardingDirectFill(placedCount); }`：`placedCount > 0 && !this._onboardDone && this._mode === 'normal'` ⇒ 立即调用 `this._completeOnboarding()`（置 `_onboardDone = true`，`this._save?.patch({ onboarded: true })`，若 `this._save?.save()` 返回真则 `this._onSaveWritten?.()`）。
    - `_setupLevel` 每次开/切关将 `_onboardPlacedGroups = 0`、`_onboardPlacedBeads = 0` 复位。
    - `_placeSelected` 移除循环内原「首次落子即写 `onboarded: true`」旧腿；改为本组落子循环结束后（当 `placedCount > 0 && !this._onboardDone && this._mode === 'normal'`，按实际落格数累计）`this._onboardPlacedGroups += 1`、`this._onboardPlacedBeads += placedCount`，当 `isAutonomousOnboardingComplete(this._onboardPlacedGroups, this._onboardPlacedBeads)` 为真时调用 `this._completeOnboarding()`。
    - `_persistProgress`：过关结算写盘时若 `this._mode === 'normal' && !this._onboardDone`，同步把 `onboarded: true` 并入本次 `save.patch`（零额外 `save()` 调用）并置 `this._onboardDone = true`。
    - 新增公开方法 `resetOnboarding(): void`：置 `this._onboardDone = false`、`_onboardPlacedGroups = 0`、`_onboardPlacedBeads = 0`，若 `this._save` 存在则 `this._save.patch({ onboarded: false })` 并 `if (this._save.save()) this._onSaveWritten?.()`，最后调用 `this._syncSnapshot()`（`save = null` 时只清内存不抛错）。
    - 保持 `_onboardDone` 构造与 `boot` 初始化：`this._onboardDone = save ? save.data.onboarded : true`（`save = null` 默认不开启引导）。

- **视图渲染与数值/色板真源（`games/beads/src/view/play-page.ts`）**：
  - 数值真源：`HINT_PULSE_MS`（`600ms`，1.67Hz ≤ 3Hz 全局红线，来源 `systems-index.md §3` / `config/tuning/motion.ts`）、`TRAY_SLOT`（来源 `config/tuning/board.ts`）。
  - 色板真源：`palette.hintBlue`（来源 `view/palette.ts`，⛔ 禁止新增裸 hex）。
  - 新增文件内辅助函数 `drawOnboardingTapRipple(builder, cx, cy, size, color, pulseClock, reduceMotion)`：
    - `pulseClock` 按 `HINT_PULSE_MS` 归一相位 `p = ((pulseClock % HINT_PULSE_MS) + HINT_PULSE_MS) % HINT_PULSE_MS / HINT_PULSE_MS`；
    - `!reduceMotion` 时绘制 1 圈半径从 `0.42 * size` 扩至 `0.68 * size`、透明度 `0.85 * (1 - p)` 的脉冲描边圆（`builder.circle(cx, cy, r, { stroke: withAlpha(color, a), lineWidth: 2 })`）；
    - `reduceMotion === true` 时退化为固定静态外圈 `r = 0.52 * size`、透明度 `0.85`（零往复、不依赖时钟变化）。
    - ⛔ 严禁在 `drawOnboardingTapRipple` 及所有引导分支内调用 `builder.text(...)`。
  - 绘制挂点（仅当 `snap.onboarding === true` 时触发；`snap.onboarding === false` 时零新增绘制指令）：
    - 盘面空格（`cell.state === 'empty'`）：保留既有 `if (i === snap.hintRow && j === snap.hintCol) drawStateRing(...)`，仅当 `snap.onboarding && snap.onboardingStep === 2` 时再叠加 `drawOnboardingTapRipple(builder, bx, cy, snap.gridCell, palette.hintBlue, snap.pulseClock, snap.reduceMotion)`。
    - 盘面有珠（`cell.state === 'filled'`）：在 `deniedP` 静态环之后新增 `if (snap.onboarding && i === snap.hintRow && j === snap.hintCol)`，绘制 `drawStateRing(builder, bx, cy, snap.gridCell, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion))` 与 `drawOnboardingTapRipple(builder, bx, cy, snap.gridCell, palette.hintBlue, snap.pulseClock, snap.reduceMotion)`（覆盖 Step 0 与 Step 2a）。
    - 托盘空槽（`drawTray` `if (slot.state === 'free')` 内、`continue` 之前）：新增 `if (!dashed && snap.onboarding && idx === snap.guideSlot)`，绘制 `drawStateRing(builder, cx, cy, TRAY_SLOT, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion))` 与 `drawOnboardingTapRipple(builder, cx, cy, TRAY_SLOT, palette.hintBlue, snap.pulseClock, snap.reduceMotion)`（覆盖 Step 1）；保留原第 1624 行有珠槽引导兜底分支。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/src/systems/onboarding.ts`
- `games/beads/tests/onboarding.test.ts`

### 允许修改
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/design/ux/ux-spec.md`
- `games/beads/tests/onboarded.test.ts`
- `games/beads/tests/feedback-vfx.test.ts`
- `games/beads/tests/in-level-snapshot.test.ts`
- `games/beads/tests/save-identity-boot.test.ts`
- `production/specs/beads-flow-06-onboarding/tasks.md`
- `production/specs/beads-flow-06-onboarding/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，含工作树既有的 2 个未追踪 `.meta`）
- ⛔ `games/beads/package.json`（保留用户已定 `1.0.163`）
- ⛔ `games/beads/design/levels/**`、`games/beads/src/config/levels-data.ts`
- ⛔ `games/beads/src/view/settings-content.ts`、`games/beads/tests/settings-content.test.ts`
- ⛔ `games/beads/src/view/palette.ts`（色表锁不动）
- ⛔ `games/beads/tests/ui-golden-scenes.ts` 及 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
- ⛔ `games/beads/src/game/save-schema.ts`（不 bump `SAVE_VERSION`）
- ⛔ `packages/framework/**`、`games/breakout/**`、`games/beads/design/gdd/systems-index.md`

## 5. Out of Scope（明确不做）

- ❌ 修改 `L00001.json` 关卡结构、生成脚本或关卡定价
- ❌ 在设置弹窗新增「重看演示」UI 按钮行（本单仅留引擎 `resetOnboarding()` API）
- ❌ 新增任何教学文字气泡、强制引导黑幕或锁定其他合法操作
- ❌ 新增任何音频事件、裸 hex 色值、冻结常量或升级 `SAVE_VERSION`
- ❌ 修改或重抓 UI 金样本夹具

## 6. 验收场景（WHEN / THEN）

> 必须同时覆盖正常路径与边界/空状态/异常场景。

### Scenario 1: 真实首关 `L00001` 完整 3 步闭环直填退场
- **WHEN** 全新 `Storage` 启动到生产首关 `LEVELS[0]`（`id === 1`，`mode === 'normal'`，`phase === 'playing'`），依次执行：
  1. 选按 `snap.hintRow/hintCol`（Step 0 目标错位珠）；
  2. 点击 `snap.guideSlot`（Step 1 托盘空槽取回，或通过 2C 路径收纳入槽）露洞；
  3. 选按新 Step 2a 指向的 `B` 色错位珠（`snap.hintRow/hintCol`）；
  4. 点击 Step 2b 指向的 `B` 色空洞完成盘内瀑布直填。
- **THEN**
  - 第 1 步前：`onboarding === true`、`onboardingStep === 0`、`hintRow/hintCol` 指向有效可闭环错位珠、`guideSlot === -1`；
  - 选珠后：`onboardingStep === 1`、`guideSlot >= 0`（对应最前空槽）、`hintRow === -1`；
  - 取回露 `B` 洞后：`onboardingStep === 2`、`hintRow/hintCol` 指向 `B` 色错位珠、`guideSlot === -1`；
  - 选中 `B` 色错位珠后：`onboardingStep === 2`、`hintRow/hintCol` 指向最近 `B` 色空洞；
  - 直填落地后：`onboarded` 立即置 `true` 并落盘，`onboarding === false`、`onboardingStep === -1`、`hintRow/hintCol/guideSlot === -1`。

### Scenario 2: 算法起点优选（小块优先 vs 大块回落）
- **WHEN** 构造自定义首关 `id: 1` 棋盘同时包含「2 颗可闭环错位块」与「15 颗错位块」；对照纯大块首关 `LEVELS[0]`（`L00001` 22–24 颗块）
- **THEN**
  - 混合盘中 Step 0 优先指向 2 颗小块；
  - `L00001` 纯大块盘按行主序选中首个可闭环块，点空槽部分取回 12 颗填满基础托盘后即露出 12 颗可直填异色洞，稳定推进到 Step 2。

### Scenario 3: 非锁死自由度与自主退场阈值
- **WHEN** 新玩家在 `onboarding === true` 期间忽略引导提示，自由点击其余错位珠、点选托盘珠落子
- **THEN**
  - 所有合法棋盘/托盘操作均正常执行，不被拦截；
  - 仅通过托盘归位完成 `2 组共 5 颗`、`3 组共 5 颗` 或 `2 组共 6 颗` 时，`onboarded` 仍为 `false`、`onboarding` 保持 `true`；
  - 累计达到 `3 组且 ≥ 6 颗` 归位的瞬间：`onboarded: true` 立即落盘、`onboarding` 转 `false`，且此后继续落子不再触发额外 `Storage.set`。

### Scenario 4: BD-32 杀进程与回访防重放
- **WHEN** 首玩未操作或仅放 1 颗未达退场门即重启进程（共享同一 `Storage`）；对照达退场门或已过关后再重启
- **THEN**
  - 未达退场门前重启：`save.onboarded === false`，`LEVELS[0]` 仍恢复激活 Step 0 软引导；
  - 达退场门或首关通关后再重启：`save.onboarded === true`，从第 1 帧起不再触发引导。

### Scenario 5: `save = null`、非首关与金样本零拦断 / 零漂移
- **WHEN** 不传 `storage`（`save = null`）启动 `LEVELS[0]`、携带 `storage` 启动 `simpleTestLevel()`（`id: 90`）、切换至第 2 关（`levelIndex = 1`）、切入冲刺模式、以及运行全量 `ui-golden.test.ts`
- **THEN**
  - 上述所有场景下 `snapshot.onboarding === false`、`snapshot.onboardingStep === -1`、`hintRow/hintCol/guideSlot === -1`；
  - `ui-golden.test.ts` 13 个状态逐字节通过，零漂移。

### Scenario 6: `resetOnboarding()` 引擎 API
- **WHEN** 已完成引导（`onboarded === true`）后在 `LEVELS[0]` PLAYING 下调用 `game.resetOnboarding()`；以及在 `save = null` 下调用
- **THEN**
  - 有存档时：内存与存档 `onboarded` 均复为 `false`、自主计数清零，同帧/下帧在首关 PLAYING 可观测 `onboarding === true` 与 `onboardingStep === 0`；
  - 无存档（`save = null`）时：安全返回、零抛错且不开启拦断。

### Scenario 7: 0 文字气泡与 `reduceMotion` 静态退化渲染断言
- **WHEN** 分别在 `onboardingStep = 0 / 1 / 2`（含 `reduceMotion = false` 与 `true`）下调用 `renderPlayPage` 对比关闭引导同构快照
- **THEN**
  - `text` 类绘制命令数与关闭引导时严格相等（0 新增文字）；
  - Step 0/1/2 均产出 `palette.hintBlue` 状态环与 `drawOnboardingTapRipple` 圆形图元；
  - `reduceMotion = true` 时，修改 `pulseClock`（如 `0` vs `0.25` vs `0.45`）产出的引导环半径与透明度完全一致（无闪烁往复）。

### Scenario 8: 边界 / 空状态 / 退化棋盘安全降级
- **WHEN** 向 `resolveOnboardingGuide` 传入：0×0 空盘、全 `void` 盘、全就位无错位珠且无空槽、全 `locked` 盘、托盘已满且无空格、`boardSelectedRow` 越界但已重置场景
- **THEN** 全部分支零抛错、无越界索引、无 `NaN`，且无可导目标时稳定输出 `{ step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 }`。
