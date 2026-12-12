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

- [ ] Task 1: `RenderModelBuilder` 单态 `signature()`、字符串/冻结 `fx` 哈希缓存与 `blit` 命令池 + `endLive()`
  - [ ] SubTask 1.1: 重构 `RenderModelBuilder.signature()` 为单态 `switch (cmd.kind)` + 缓存，新增 `reuseCommands` 与 `endLive()`
    - **目标文件**：`packages/framework/src/core/render/render-model.ts`
    - **具体改法**：
      1. 导出 `RenderModelBuilderOptions`（`{ readonly reuseCommands?: boolean }`），构造第 3 参可选，默认 `false`。
      2. 在模块内新增有界字符串哈希缓存（`Map<string, number>`，上限 `1024` 超限清空）与 `WeakMap<BlitFx, number>`（**仅当 `Object.isFrozen(fx)` 时查写**；非冻结对象逐值实时哈希，含数组载荷）。
      3. 将 `signature()` 中 `for (const key in rec)` 替换为覆盖全部 12 种 `DrawCommand` 的 `switch (cmd.kind)`，每个 `kind` 混入唯一类型 tag 及全部已知字段（含 `text.shadow`、`rect/line/polygon.back`、`polygon.overTiles`、`blit.alpha/fx`、`clip`、`container`、`segment`），保持 1/64 量化与 `backPan`/`transform`/`background`/顶点 arena 混合语义不变。
      4. 当 `reuseCommands === true` 时，`blit()` 从内部 `_blitPool` 按 `_blitCursor` 复用可变槽位并显式覆写全部字段（含 `alpha = out`、`fx = opts?.fx`），`begin()` 归零 `_blitCursor`；导出只读 `get blitPoolCapacity(): number`。
      5. 新增 `endLive(): RenderModel`：复用单一内部 `_liveModel` 外壳、`commands = this._commands`、`vertices = this._vCursor === 0 ? EMPTY_VERTS : this._verts.subarray(0, this._vCursor)`，并按条件维护 `background`/`transform`/`backPan`（无则 `undefined`）；保留原 `end()` 冻结独立快照契约逐字不变。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/render-model.test.ts`
  - [ ] SubTask 1.2: 接入 `App._render()` 脏帧门控前移 + `reuseCommands: true` + `endLive()`
    - **目标文件**：`packages/framework/src/compose/app.ts`
    - **具体改法**：
      1. `App` 构造私有 `this._builder` 时传入 `{ reuseCommands: true }`。
      2. 在 `_render()` 中将 `this.dirtyGate` 的 `this._builder.signature()` 判定移至 `endLive()` 之前（净帧直接早退，零视图构造），通过门控后调用 `const model = this._builder.endLive();` 传给 `renderer.draw`、`onRender` 与 `afterRender`。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/compose/app.test.ts tests/compose/app-renderer.test.ts`

- [ ] Task 2: `WorldKeyedSlotPool` 离屏滞后回收窗口与 `BeadsBlitCarrier` 接入
  - [ ] SubTask 2.1: 为 `WorldKeyedSlotPool` 增加 `WORLD_DEACTIVATE_GRACE_FRAMES = 10` 与可选 `graceFrames` 构造参数
    - **目标文件**：`games/beads/src/view/bead-tint-mask.ts`
    - **具体改法**：
      1. 导出 `export const WORLD_DEACTIVATE_GRACE_FRAMES = 10;`。
      2. `WorldKeyedSlotPool` 构造签名扩为 `constructor(keyCap: number = WORLD_POOL_KEY_CAP, graceFrames: number = 0)`，对 `graceFrames` 做非有限/负数保护：`const g = Number.isFinite(graceFrames) && graceFrames > 0 ? Math.floor(graceFrames) : 0;`。
      3. `endFrame(onDeactivate)` 仅在 `this._slotLive[i] && (frame - this._slotFrame[i]) > this._graceFrames` 时清活并回调 `onDeactivate(i)`。
      4. `deactivateAll(onDeactivate)` 保持立即清活并停用全部活跃槽（无视 `_graceFrames`，守 `K-256`）。
    - **验证命令**：`pnpm --filter @wxgame/beads typecheck`
  - [ ] SubTask 2.2: `BeadsBlitCarrier` 启用 `WORLD_DEACTIVATE_GRACE_FRAMES`
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：从 `../game/view/bead-tint-mask` 引入 `WORLD_DEACTIVATE_GRACE_FRAMES`，将 `_worldPool` 初始化改为 `new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES)`（其余逻辑不变）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts`

- [ ] Task 3: 全场景单测补齐、镜像同步与门禁自验
  - [ ] SubTask 3.1: 补齐 `render-model.test.ts`、`app.test.ts`、`board-world-gpu-zoom.test.ts`、`blit-carrier-reuse.test.ts` 覆盖 `spec.md §6` 全部 5 类场景
    - **目标文件**：`packages/framework/tests/core/render-model.test.ts`、`packages/framework/tests/compose/app.test.ts`、`games/beads/tests/board-world-gpu-zoom.test.ts`、`games/beads/tests/blit-carrier-reuse.test.ts`
    - **具体改法**：
      1. `render-model.test.ts`：覆盖全部 12 种命令的 `signature()` 敏感性（含 `text.shadow`、`container`/`segment`、`overTiles`、冻结与未冻结可变 `fx` 原地变更、>1024 字符串防增长）、`reuseCommands: true` + `endLive()` 稳态零扩容与跨帧 `alpha`/`fx` 零串味（同时确认默认 `end()` 仍冻结独立）。
      2. `app.test.ts`：覆盖 `dirtyGate` 命中时净帧不走渲染、脏帧 `endLive()` 正确交付 `commands`/`vertices`。
      3. `board-world-gpu-zoom.test.ts`：覆盖 `graceFrames = 10`（离屏 1..10 帧零停用、回屏复用原槽、第 11 帧精确停用、`deactivateAll` 无视 grace 立即全停、负数/`NaN` 钳位为 0）。
      4. `blit-carrier-reuse.test.ts`：更新静态门断言 `new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES)`。
    - **验证命令**：`pnpm --filter @wxgame/framework test && pnpm --filter @wxgame/beads exec vitest run tests/board-world-gpu-zoom.test.ts tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts`
  - [ ] SubTask 3.2: 同步 Cocos 镜像（5 件）并跑通全量门禁
    - **目标文件**：`games/{beads,breakout}/cocos/assets/scripts/**`（由 `framework:sync` 自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 同步 5 处镜像文件，验证 `framework:sync:check`、`typecheck`、`check:es5spread`、`check:contracts`、`check:frozen-values`、`check:links`、`check:tasks`、`cocos:check` 与 `verify`（并发既有脏件引发的红项按 `K-243` 如实标注）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:es5spread && pnpm run check:contracts && pnpm run check:frozen-values && pnpm run check:links && pnpm run check:tasks && pnpm run cocos:check`

## Task Dependencies

- Task 2 可与 Task 1 并行
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
