# Tasks: 快速缩放冲 60fps：帧指纹去反射、命令对象池复用与离屏滞后回收

> 关联 Spec：`production/specs/beads-zoom-60fps-polish/spec.md` ｜ Task ID：`WXG-T-1258`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-zoom-60fps-polish/`：
1. 完整阅读 `production/specs/beads-zoom-60fps-polish/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-100`/`K-102`/`K-186`/`K-230`/`K-243`/`K-256` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止改动 `contracts/**`、禁止在 `src/` 新增 `.ts` 文件、禁止改动 `play-page.ts`、禁止触碰并发工作树既有脏件 K-243）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync && pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run cocos:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: `RenderModelBuilder` 单态 `signature()`、字符串/冻结 `fx` 哈希缓存与 `blit` 命令池 + `endLive()`
  - [x] SubTask 1.1: 重构 `RenderModelBuilder.signature()` 为单态 `switch (cmd.kind)` + 缓存，新增 `reuseCommands` 与 `endLive()`
    - **目标文件**：`packages/framework/src/core/render/render-model.ts`
    - **具体改法**：
      1. 导出 `RenderModelBuilderOptions`（`{ readonly reuseCommands?: boolean }`），构造第 3 参可选，默认 `false`。
      2. 在模块内新增有界字符串哈希缓存（`Map<string, number>`，上限 `1024` 超限清空）与 `WeakMap<BlitFx, number>`（**仅当 `Object.isFrozen(fx)` 时查写**；非冻结对象逐值实时哈希，含数组载荷）。
      3. 将 `signature()` 中 `for (const key in rec)` 替换为覆盖全部 12 种 `DrawCommand` 的 `switch (cmd.kind)`，每个 `kind` 混入唯一类型 tag 及全部已知字段（含 `text.shadow`、`rect/line/polygon.back`、`polygon.overTiles`、`blit.alpha/fx`、`clip`、`container`、`segment`），保持 1/64 量化与 `backPan`/`transform`/`background`/顶点 arena 混合语义不变。
      4. 当 `reuseCommands === true` 时，`blit()` 从内部 `_blitPool` 按 `_blitCursor` 复用可变槽位并显式覆写全部字段（含 `alpha = out`、`fx = opts?.fx`），`begin()` 归零 `_blitCursor`；导出只读 `get blitPoolCapacity(): number`。
      5. 新增 `endLive(): RenderModel`：复用单一内部 `_liveModel` 外壳、`commands = this._commands`、`vertices = this._vCursor === 0 ? EMPTY_VERTS : this._verts.subarray(0, this._vCursor)`，并按条件维护 `background`/`transform`/`backPan`（无则 `undefined`）；保留原 `end()` 冻结独立快照契约逐字不变。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/render-model.test.ts`
  - [x] SubTask 1.2: 接入 `App._render()` 脏帧门控前移 + `reuseCommands: true` + `endLive()`
    - **目标文件**：`packages/framework/src/compose/app.ts`
    - **具体改法**：
      1. `App` 构造私有 `this._builder` 时传入 `{ reuseCommands: true }`。
      2. 在 `_render()` 中将 `this.dirtyGate` 的 `this._builder.signature()` 判定移至 `endLive()` 之前（净帧直接早退，零视图构造），通过门控后调用 `const model = this._builder.endLive();` 传给 `renderer.draw`、`onRender` 与 `afterRender`。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/compose/app.test.ts tests/compose/app-renderer.test.ts`

- [x] Task 2: `WorldKeyedSlotPool` 离屏滞后回收窗口与 `BeadsBlitCarrier` 接入
  - [x] SubTask 2.1: 为 `WorldKeyedSlotPool` 增加 `WORLD_DEACTIVATE_GRACE_FRAMES = 10` 与可选 `graceFrames` 构造参数
    - **目标文件**：`games/beads/src/view/bead-tint-mask.ts`
    - **具体改法**：
      1. 导出 `export const WORLD_DEACTIVATE_GRACE_FRAMES = 10;`。
      2. `WorldKeyedSlotPool` 构造签名扩为 `constructor(keyCap: number = WORLD_POOL_KEY_CAP, graceFrames: number = 0)`，对 `graceFrames` 做非有限/负数保护：`const g = Number.isFinite(graceFrames) && graceFrames > 0 ? Math.floor(graceFrames) : 0;`。
      3. `endFrame(onDeactivate)` 仅在 `this._slotLive[i] && (frame - this._slotFrame[i]) > this._graceFrames` 时清活并回调 `onDeactivate(i)`。
      4. `deactivateAll(onDeactivate)` 保持立即清活并停用全部活跃槽（无视 `_graceFrames`，守 `K-256`）。
    - **验证命令**：`pnpm --filter @wxgame/beads typecheck`
  - [x] SubTask 2.2: `BeadsBlitCarrier` 启用 `WORLD_DEACTIVATE_GRACE_FRAMES`
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：从 `../game/view/bead-tint-mask` 引入 `WORLD_DEACTIVATE_GRACE_FRAMES`，将 `_worldPool` 初始化改为 `new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES)`（其余逻辑不变）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts`

- [x] Task 3: 全场景单测补齐、镜像同步与门禁自验
  - [x] SubTask 3.1: 补齐 `render-model.test.ts`、`app.test.ts`、`board-world-gpu-zoom.test.ts`、`blit-carrier-reuse.test.ts` 覆盖 `spec.md §6` 全部 5 类场景
    - **目标文件**：`packages/framework/tests/core/render-model.test.ts`、`packages/framework/tests/compose/app.test.ts`、`games/beads/tests/board-world-gpu-zoom.test.ts`、`games/beads/tests/blit-carrier-reuse.test.ts`
    - **具体改法**：
      1. `render-model.test.ts`：覆盖全部 12 种命令的 `signature()` 敏感性（含 `text.shadow`、`container`/`segment`、`overTiles`、冻结与未冻结可变 `fx` 原地变更、>1024 字符串防增长）、`reuseCommands: true` + `endLive()` 稳态零扩容与跨帧 `alpha`/`fx` 零串味（同时确认默认 `end()` 仍冻结独立）。
      2. `app.test.ts`：覆盖 `dirtyGate` 命中时净帧不走渲染、脏帧 `endLive()` 正确交付 `commands`/`vertices`。
      3. `board-world-gpu-zoom.test.ts`：覆盖 `graceFrames = 10`（离屏 1..10 帧零停用、回屏复用原槽、第 11 帧精确停用、`deactivateAll` 无视 grace 立即全停、负数/`NaN` 钳位为 0）。
      4. `blit-carrier-reuse.test.ts`：更新静态门断言 `new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES)`。
    - **验证命令**：`pnpm --filter @wxgame/framework test && pnpm --filter @wxgame/beads exec vitest run tests/board-world-gpu-zoom.test.ts tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像（5 件）并跑通全量门禁
    - **目标文件**：`games/{beads,breakout}/cocos/assets/scripts/**`（由 `framework:sync` 自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 同步 5 处镜像文件，验证 `framework:sync:check`、`typecheck`、`check:es5spread`、`check:contracts`、`check:frozen-values`、`check:links`、`check:tasks`、`cocos:check` 与 `verify`（并发既有脏件引发的红项按 `K-243` 如实标注：verify 24 PASS / 0 SKIP / 2 FAIL —— `check:arch` 11 处违规全在未触碰的 `play-page.ts:567-578,731` 硬编码色值；`test` 腿 17 例失败经 stash 本单文件于 HEAD 基线复跑逐例复现，均为并发工作存量红，与本单无因果）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:es5spread && pnpm run check:contracts && pnpm run check:frozen-values && pnpm run check:links && pnpm run check:tasks && pnpm run cocos:check`

## Task Dependencies

- Task 2 可与 Task 1 并行
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P0]**：修复 `WorldKeyedSlotPool` 无条件 10 帧滞后停用导致**屏内移除珠残影 / `dirtyGate` 静帧永久鬼影**
  - **问题定位**：`games/beads/src/view/bead-tint-mask.ts:408-417`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts:464,819`
  - **根因**：`endFrame` 未区分「移出可视视口被剔除」与「屏内点走 / 飞行隐藏 / 道具消除」，导致屏内消失的珠子保留 `node.active = true` 滞留 10 帧；一旦游戏在 `<10` 个脏帧内进入静帧触发 `dirtyGate` 跳过重绘，`endFrame` 不再调用，已移除珠将**永久残留为屏内鬼影**。
  - **具体修改要求**：
    1. 在 `games/beads/src/view/bead-tint-mask.ts` 新增纯函数（热路径零分配）：
       `export function isWorldSlotOffscreen(localCx: number, localCy: number, localW: number, localH: number, panX: number, panY: number, scale: number, viewW: number, viewH: number): boolean`
       计算屏幕中心 `sx = panX + localCx * scale`、`sy = panY + localCy * scale` 与半尺寸 `halfW = localW * 0.5 * scale`、`halfH = localH * 0.5 * scale`，仅当 `sx + halfW < 0 || sx - halfW > viewW || sy + halfH < 0 || sy - halfH > viewH` 时返回 `true`（任一入参非有限或 `viewW <= 0 || viewH <= 0 || scale <= 0` 时返回 `false`，安全回退即帧停用）。
    2. 将 `WorldKeyedSlotPool.endFrame` 签名扩为 `endFrame(onDeactivate: (slot: number) => void, canDefer?: (slot: number) => boolean): void`：对 `this._slotLive[i] && this._slotFrame[i] !== frame` 的槽，若 `(frame - this._slotFrame[i]!) > grace || (canDefer !== undefined && !canDefer(i))` 则立即清活并回调 `onDeactivate(i)`（不传 `canDefer` 保持向后兼容）。
    3. 在 `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts` 中：
       - `setWorldTransform(ox, oy, panX, panY, scale, active)` 缓存当前视口设计宽高 `_worldViewW = Math.abs(ox) * 2`、`_worldViewH = Math.abs(oy) * 2`；
       - 新增复用实例回调 `_worldCanDefer = (slot: number): boolean => { ... }`（禁止帧内建闭包），从 `_worldNodes[slot]` 位置与 `_worldSizeW/H[slot]` 调用 `isWorldSlotOffscreen(...)`；
       - `endFrame()` 活跃腿改为 `this._worldPool.endFrame(this._worldDeactivate, this._worldCanDefer)`。
    4. 在 `games/beads/tests/board-world-gpu-zoom.test.ts` 补齐测试：① `isWorldSlotOffscreen` 屏内/压边/完全离屏/非法入参边界；② `graceFrames = 10` 下 `canDefer` 返回 `false`（屏内移除）时**当帧立即停用（0 滞后）**；③ 槽位先离屏保留、后镜头回移进入视口仍未发射（`canDefer` 转 `false`）时立即停用不闪现鬼影。更新 `games/beads/tests/blit-carrier-reuse.test.ts` 静态门校验 `_worldCanDefer` 与 `isWorldSlotOffscreen` 接线，并运行 `pnpm run framework:sync` 同步镜像。
  - **验证命令**：`pnpm run framework:sync && pnpm --filter @wxgame/beads exec vitest run tests/board-world-gpu-zoom.test.ts tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts && pnpm run cocos:check`

- [x] **T-Fix-02 [P0]**：修复 `RenderModelBuilder.signature()` 可选字段缺位图/字段 tag 导致的**100% 确定性哈希碰撞（脏帧门漏画，违背 K-102）**
  - **问题定位**：`packages/framework/src/core/render/render-model.ts:625-698`
  - **根因**：单态 `switch` 直接条件混入可选字段值而未混入字段存在位图/tag，导致同类型可选字段互换产生完全相同指纹，例如 `rect({ fill: '#fff' })` ≡ `rect({ stroke: '#fff' })`、`rect({ lineWidth: 1 })` ≡ `rect({ radius: 1 })` ≡ `rect({ alpha: 1 })` ≡ `rect({ back: true })`、`polygon({ back: true })` ≡ `polygon({ overTiles: true })`、`circle({ fill: '#fff' })` ≡ `circle({ stroke: '#fff' })`、`line(..., alpha=1)` ≡ `line(..., back=true)`，脏帧门会静默跳过真实视觉变更。
  - **具体修改要求**：
    1. 在 `render-model.ts` 的 `signature()` 中，为所有含可选字段的分支（`rect` / `circle` / `line` / `text`[含 `shadow` 与 `shadow.blur`] / `polygon` / `blit`）先按非 `undefined` 字段组合一个局部整型位图 `mask`（纯位运算，零分配），在混入可选字段值之前调用一次 `sigMixU32(mask)`；
    2. 在 `packages/framework/tests/core/render-model.test.ts` 新增反碰撞测试，显式断言上述 5 组同值不同字段组合指纹严格不等（`rect` `fill` vs `stroke`、`lineWidth` vs `radius` vs `alpha` vs `back`、`circle` `fill` vs `stroke`、`line` `alpha=1` vs `back=true`、`polygon` `back=true` vs `overTiles=true`、`text` `fill` vs `font`）；
    3. 运行 `pnpm run framework:sync` 同步 `beads` / `breakout` 两处镜像。
  - **验证命令**：`pnpm run framework:sync && pnpm --filter @wxgame/framework exec vitest run tests/core/render-model.test.ts && pnpm run framework:sync:check`

- [x] **T-Fix-03 [P1]**：补强 `packages/framework/tests/compose/app.test.ts:393-406` 的 `reuseCommands: true` 真复用断言
  - **问题定位**：`packages/framework/tests/compose/app.test.ts:393-406`
  - **根因**：当前用例仅运行 1 帧并断言 `alphas = [1, undefined]`，移除 `App` 构造中的 `{ reuseCommands: true }` 后用例仍能通过，未能真正验证跨帧 `BlitCommand` 槽位复用。
  - **具体修改要求**：在同一 `App` 实例上连续驱动两帧脏帧（帧 1 发带 `alpha: 0.5, fx: { base: '#fff' }` 的 `blit`，帧 2 改坐标且发不带 `alpha`/`fx` 的 `blit`），在 `onRender` 中同步捕获两帧 `BlitCommand` 引用 `ref1`/`ref2` 及当帧 `alpha`/`fx` 值，断言 `ref1 === ref2` 且帧 2 `alpha === undefined`、`fx === undefined`（去掉 `reuseCommands: true` 时必红）。
  - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/compose/app.test.ts && pnpm --filter @wxgame/framework test`
