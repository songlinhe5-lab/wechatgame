# 快速缩放冲 60fps：帧指纹去反射、命令对象池复用与离屏滞后回收 Spec

- **Feature**: `beads-zoom-60fps-polish`
- **Task ID**: `WXG-T-1258`
- **Target**: `framework` + `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `9a059d85d310ccd588b76145654d01357d4439e7`
- **Authoritative Sources**:
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、§15 ES5 spread 禁令）
  - `docs/architecture/adr/ADR-0024-render-model-value-semantics.md`（`end()` 独立快照语义与 `J-1..J-4` 判据）
  - `docs/architecture/adr/ADR-0040-layered-architecture-and-frozen-contracts.md`（L0 契约冻结门禁）
  - `production/specs/beads-board-gpu-zoom/spec.md`（前序 `WXG-T-1257` 方案 A 契约）
  - `knowledge/lessons/engine-cocos.md`（命中：`K-100`、`K-230`、`K-256`）
  - `knowledge/lessons/criteria-render.md`（命中：`K-102`、`K-186`）
  - `knowledge/lessons/cross-ide.md`（命中：`K-243`）

## 1. Why

`WXG-T-1257`（方案 A）落地后，真机/模拟器快速缩放已从 `< 20fps` 提升至 `40+ fps`，实测读数为 `矢 1.0 / 位 1.0 / 文 1.0 / 余 1.0 ms`（`绘 = 4.0 ms`）、`tick 7.2 ms`、`引 3.1 ms`、`空 6.5 ms`、`忙 50%`。数据证明渲染 `位` 段已压至 `1.0 ms`，卡在 40+ fps 的真正原因是 `tick − 绘 = 3.2 ms` 与快速缩放尖峰把单帧工作量（`10.3 ms`）不时推过 60Hz 的 `16.67 ms` VSync 悬崖（掉至 30fps 拉低均值）：

1. **`RenderModelBuilder.signature()` 双层 `for..in` 反射 + 重复逐字符哈希**：每帧对 1,000–3,000 条异构命令对象与 `cmd.fx` 跑双层 `for..in`（多态退化），并重复逐字符哈希相同的 30 字符 `textureId` 字符串数万次。
2. **`RenderModelBuilder` + `App._render()` 热路径每帧新建上千临时对象与数组拷贝**：`builder.blit()` 每帧新建 1,000–2,000 个 `{ kind: 'blit', ... }`，`App._render()` 每帧在 `dirtyGate` 判定之前就调用 `end()` 触发 `[...this._commands]` + `Object.freeze` + `Float64Array.slice()`，引发高频年轻代 GC 停顿。
3. **快速缩放边缘格高频跨越屏界 → `node.active = true/false` 翻转尖峰**：`WorldKeyedSlotPool.endFrame()` 离屏当帧即停用，快速捏合/滑杆往复触发批量 `onEnable`/`onDisable` 与渲染批重建。

本单三管齐下，零改动 L0 冻结契约与 `play-page.ts`、零破坏 `end()` 快照独立性（`ADR-0024 J-2`），将 `tick − 绘` 与 GC/翻转尖峰压至极低水平，目标使快速缩放稳跑接近 60fps。

## 2. What Changes

- `packages/framework/src/core/render/render-model.ts`:
  - `RenderModelBuilder.signature()` 改为按 `cmd.kind` 单态 `switch` 直读已知字段（消除全部顶层 `for..in`），引入有界字符串哈希缓存（上限 `1024`）及冻结 `BlitFx` 的 `WeakMap` 哈希缓存（未冻结 `fx` 仍逐值实时哈希，零误缓存风险）。
  - `RenderModelBuilder` 构造新增可选配置 `options?: RenderModelBuilderOptions`（`{ readonly reuseCommands?: boolean }`，默认 `false` 保持既有调用方与 `J-2` 判据逐字节不变）；启用 `reuseCommands: true` 时，`blit()` 从内部 `_blitPool` 复用命令槽位，热路径零临时对象分配。
  - 新增 `endLive(): RenderModel`：面向单帧同步消费方（`App._render`）的零拷贝视图出口（复用单一帧外壳对象、`commands` 直指内部数组、`vertices` 用零拷贝 `subarray`），不改变原有 `end()` 的深度冻结独立快照契约。
- `packages/framework/src/compose/app.ts`:
  - `App` 私有 `_builder` 以 `{ reuseCommands: true }` 构造。
  - `_render()` 将 `this._builder.signature()` 脏帧门控前移至 `endLive()` 之前（净帧零拷贝、零封装），脏帧改用 `this._builder.endLive()` 交由 `renderer.draw` / `onRender` 同步消费。
- `games/beads/src/view/bead-tint-mask.ts` & `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`:
  - 导出 `WORLD_DEACTIVATE_GRACE_FRAMES = 10`；`WorldKeyedSlotPool` 构造新增可选第二参数 `graceFrames: number = 0`（默认 `0` 保持全部既有单测逐字不变）。
  - `endFrame(onDeactivate)` 仅停用连续未命中超过 `graceFrames` 帧的槽位（`frame - this._slotFrame[i] > this._graceFrames`）；`deactivateAll(onDeactivate)` 仍无条件立即停用全部活跃槽（切菜单零残珠，守 `K-256`）。
  - `BeadsBlitCarrier` 实例化 `new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES)`。
- `packages/framework/tests/core/render-model.test.ts`、`packages/framework/tests/compose/app.test.ts`、`games/beads/tests/board-world-gpu-zoom.test.ts`、`games/beads/tests/blit-carrier-reuse.test.ts`:
  - 补齐单态 `signature()` 全 12 种 `DrawCommand`（含 `text.shadow`、`fx` 冻结与可变态、数组载荷、缓存上限）与 `reuseCommands`/`endLive` 测试、`App._render` 脏帧前移测试、以及 `WorldKeyedSlotPool` 滞后窗口与 `deactivateAll` 立即清零测试与静态门。

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名与常量锁定如下；`packages/framework/src/contracts/**`（ADR-0040 L0 冻结契约）严禁修改。

- **`packages/framework/src/core/render/render-model.ts`**：
  - `export interface RenderModelBuilderOptions { readonly reuseCommands?: boolean; }`
  - `constructor(designWidth: number, designHeight: number, options?: RenderModelBuilderOptions)`（缺省 `reuseCommands = false`）
  - `signature(): number`：
    - 保持原有 32 位 FNV-1a 语义与 1/64 设计 px 量化不变；
    - 全 12 种 `DrawCommand` 走 `switch (cmd.kind)` 显式字段混合（`rect` / `circle` / `line` / `text`[含 `shadow.color/offsetX/offsetY/blur`] / `polygon` / `blit`[含 `alpha`/`fx`] / `clip` / `unclip` / `container` / `containerEnd` / `segment` / `segmentEnd`）；
    - 字符串哈希缓存上限 `1024`（超限清空防无限增长）；`WeakMap<BlitFx, number>` **仅在 `Object.isFrozen(fx)` 为真时**查写缓存，未冻结 `fx` 对象恒实时遍历其字段防原地修改误命中。
  - `endLive(): RenderModel`：
    - 返回复用的单帧 `RenderModel` 视图：`designWidth` / `designHeight` / `background` / `transform` / `backPan` / `commands`（直指 `this._commands`）/ `vertices`（`this._vCursor === 0 ? EMPTY_VERTS : this._verts.subarray(0, this._vCursor)`）；
    - 当 `this._tScale === 1` 时 `transform` 缺省（`undefined`），当 `!this._backPanSet` 时 `backPan` 缺省（`undefined`），当 `this._background === undefined` 时 `background` 缺省；
    - ⛔ 原有 `end(): RenderModel` 的冻结独立快照语义（`Object.isFrozen(model)`、`Object.isFrozen(model.commands)`、`this._verts.slice`）逐字节保留。
  - `reuseCommands: true` 下 `blit(...)` 槽池契约：
    - 从 `_blitPool` 按 `_blitCursor` 复用可变 `BlitCommand` 对象，显式覆写全部字段（`textureId`, `x`, `y`, `w`, `h`, `alpha`, `fx`——缺省写 `undefined` 杜绝跨帧残留串味）；
    - `begin()` 将 `_blitCursor = 0`；
    - 暴露只读诊断计数 `get blitPoolCapacity(): number`（供单测验证稳态零扩容，类似 `arenaCapacity`）。
- **`packages/framework/src/compose/app.ts`**：
  - `this._builder = new RenderModelBuilder(designWidth, designHeight, { reuseCommands: true })`。
  - `_render()` 中 `if (this.dirtyGate)` 先算 `const sig = this._builder.signature(); if (sig === this._lastSig) return;`，通过门控后再调用 `const model = this._builder.endLive();`。
- **`games/beads/src/view/bead-tint-mask.ts`**：
  - `export const WORLD_DEACTIVATE_GRACE_FRAMES = 10;`
  - `WorldKeyedSlotPool.constructor(keyCap: number = WORLD_POOL_KEY_CAP, graceFrames: number = 0)`
    - 非法/负 `graceFrames`（`< 0` 或非有限）按 `0` 钳位（`Math.max(0, Math.floor(graceFrames))`）。
    - `endFrame(onDeactivate)`: 判定 `this._slotLive[i] && (frame - this._slotFrame[i]) > this._graceFrames` 才清活并回调 `onDeactivate(i)`。
    - `deactivateAll(onDeactivate)`: 无视 `_graceFrames`，立即清活并回调全部活跃槽。
    - `_firstDeadSlot(frame)`: 仍先扫 `!this._slotLive[i]`，无则扫 `this._slotFrame[i] !== frame`（优先可安全覆盖最旧未用槽）。
- **`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`**：
  - `private readonly _worldPool = new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES);`

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- （无；复用既有测试文件，禁止在 `src/` 下新增 `.ts` 文件以守 L1）

### 允许修改
- `packages/framework/src/core/render/render-model.ts`
- `packages/framework/src/compose/app.ts`
- `packages/framework/tests/core/render-model.test.ts`
- `packages/framework/tests/compose/app.test.ts`
- `games/beads/src/view/bead-tint-mask.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `games/beads/tests/board-world-gpu-zoom.test.ts`
- `games/beads/tests/blit-carrier-reuse.test.ts`
- `games/beads/cocos/assets/scripts/framework/core/render/render-model.ts`（仅 `pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/framework/compose/app.ts`（仅 `pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/view/bead-tint-mask.ts`（仅 `pnpm run framework:sync` 自动生成）
- `games/breakout/cocos/assets/scripts/framework/core/render/render-model.ts`（仅 `pnpm run framework:sync` 自动生成）
- `games/breakout/cocos/assets/scripts/framework/compose/app.ts`（仅 `pnpm run framework:sync` 自动生成）
- `production/specs/beads-zoom-60fps-polish/tasks.md`
- `production/specs/beads-zoom-60fps-polish/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/contracts/**`（ADR-0040 L0 冻结契约）
- ⛔ `games/beads/src/view/play-page.ts`（不改命令流与金样）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量
- ⛔ `games/breakout/src/**`
- ⛔ 工作树中与本单无关的并发未提交脏件（K-045 / K-243：只报不修、不得夹带提交）

## 5. Out of Scope（明确不做）

- ❌ 为 `UiScopeTree` 引入容器级 `Graphics` 签名冻结（当前 `矢 1.0 ms` 已非瓶颈）
- ❌ 池化 `rect`/`circle`/`line`/`text`/`polygon` 命令（对局页 90%+ 命令为 `blit`，先收最大头的 `blit` 池与 `endLive`）
- ❌ 修改 `drawGrid()` 离屏剔除公式或改写 `play-page.ts`

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 单态 `signature()` 全命令覆盖与可变/冻结 `fx` 语义
- **WHEN** 连续两帧构建包含全部 12 种 `DrawCommand`（含 `text.shadow`、冻结 `BlitFx`、可变 `BlitFx` 原地修改、数组 `fx` 载荷）的 `RenderModel`
- **THEN** 同内容两帧 `signature()` 严格相等；任一字段（包括 `text.shadow.offsetY`、`line.back`、`polygon.overTiles`、`container.id`、`segment.segment`、或原地修改的未冻结 `fx.base`）变更时 `signature()` 必变；字符串哈希缓存超上限（> 1024 个唯一字符串）不抛错、不无限增长。

### Scenario 2: `reuseCommands: true` + `endLive()` 稳态零扩容与跨帧零串味
- **WHEN** 以 `{ reuseCommands: true }` 连续构建两帧：第 1 帧含 500 条带 `alpha`/`fx` 的 `blit`，第 2 帧含 500 条不带 `alpha`/`fx` 的 `blit` 并调用 `endLive()`
- **THEN** 第 2 帧 `blitPoolCapacity` 等于第 1 帧（零新对象分配），第 2 帧所有 `blit` 的 `alpha` 与 `fx` 均为 `undefined`（零跨帧串味），且默认 `new RenderModelBuilder(w, h).end()` 仍严格满足 `Object.isFrozen` 与 `ADR-0024 J-2` 独立快照契约。

### Scenario 3: `App._render()` 脏帧门控前移
- **WHEN** `App` 开启 `dirtyGate = true` 连续跑两帧同内容 `tick`
- **THEN** 第 2 帧命中 `signature() === _lastSig` 早退，不触发 `onRender` / `renderer.draw`，且不产生 `end()`/`endLive()` 数组拷贝；内容变化时第 3 帧正常渲染且 `model.commands` / `model.vertices` 完整可读。

### Scenario 4: `WorldKeyedSlotPool` 离屏滞后窗口与切页立即清零
- **WHEN** `new WorldKeyedSlotPool(cap, 10)` 中一组槽位连续离屏 1..10 帧，于第 10 帧重新回到视口；另一组槽位连续离屏 11 帧；最后切回主菜单触发 `deactivateAll`
- **THEN** 离屏 ≤ 10 帧期间 `endFrame` 零停用回调（消除快速缩放边缘 `active` 翻转尖峰），回屏直接命中原槽；连续离屏第 11 帧（`frame - slotFrame > 10`）恰好触发一次 `onDeactivate`；`deactivateAll` 无视 `graceFrames` 当帧立即停用全部活跃槽（零跨页残珠，守 `K-256`）。

### Scenario 5: 非法 `graceFrames` 参数降级
- **WHEN** 构造 `new WorldKeyedSlotPool(cap, -5)` 或 `new WorldKeyedSlotPool(cap, Number.NaN)`
- **THEN** 安全钳位为 `0`（退回即帧停用行为），无 `NaN` 比较永假导致的槽位永不停用泄漏。
