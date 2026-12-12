# Tasks: 棋盘 GPU 节点级缩放与稳态槽位池优化（方案 A）

> 关联 Spec：`production/specs/beads-board-gpu-zoom/spec.md` ｜ Task ID：`WXG-T-1257`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-board-gpu-zoom/`：
1. 完整阅读 `production/specs/beads-board-gpu-zoom/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-077`/`K-109`/`K-110`/`K-116`/`K-230`/`K-243`/`K-256` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止改动 `contracts/render.ts`、禁止在 `src/` 新增 `.ts` 文件、禁止改动 `play-page.ts`、禁止触碰并发工作树既有脏件 K-243）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run framework:sync && pnpm run framework:sync:check`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 框架 Cocos 渲染器透传世界变换与 `overTiles` 隔离
  - [x] SubTask 1.1: 在 `CocosBlitCarrierLike` 与 `CocosRenderModelRenderer.draw` 中接线 `setWorldTransform` 及 `BlitShadow` 逆变换
    - **目标文件**：`packages/framework/src/adapters/cocos/cocos-renderer.ts`
    - **具体改法**：
      1. 在 `CocosBlitCarrierLike` 增加可选方法 `setWorldTransform?(ox: number, oy: number, panX: number, panY: number, scale: number, active: boolean): void;`。
      2. 在 `draw(model)` 中，于 `carrier.beginFrame?.()` 之后读取 `const pan = model.backPan;`，校验 `validScale = pan !== undefined && Number.isFinite(pan.scale ?? 1) && (pan.scale ?? 1) > 0`，向 `carrier?.setWorldTransform?.(ox, oy, pan ? pan.x : 0, pan ? pan.y : 0, validScale ? (pan?.scale ?? 1) : 1, validScale)` 下发当帧棋盘世界变换。
      3. 在 `polygon` 分支将 `useOverlay` 收紧为 `cmd.overTiles && scope === null && this._blitCarrier !== undefined && this._tileOverlay !== undefined`；当 `useOverlay && validScale` 时，对顶点做 `((verts[o] - panX) * inv, (verts[o + 1] - panY) * inv)` 逆变换（不加 `ox/oy`），否则保持原有 `verts[o] + ox, verts[o + 1] + oy`。
      > ⚠ `T-Fix-01` 修订：判据第 2 参改 `containerDepth === 0`（`scope === null` 在生产恒假，见 Review Fix Queue）。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/cocos-renderer.test.ts`
  - [x] SubTask 1.2: 补齐 `cocos-renderer.test.ts` 单测覆盖 `setWorldTransform`、非法 scale 降级与 `overTiles` 作用域隔离
    - **目标文件**：`packages/framework/tests/adapters/cocos-renderer.test.ts`
    - **具体改法**：新增用例验证：① `model.backPan` 存在时 `setWorldTransform` 收到正确 `(ox, oy, panX, panY, scale, true)` 且 `overTiles` 顶点逆变换还原精准；② `model.backPan` 缺失或 `scale <= 0 / NaN` 时 `active === false`、`scale === 1`；③ 容器内（`beginContainer('tray')`）的 `overTiles` 不进入 `tileOverlayGraphics` 而落入容器 `graphics`。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/cocos-renderer.test.ts`

- [x] Task 2: 引擎无关世界坐标逆变换与按键复用槽位池（零新增 `src/.ts`）
  - [x] SubTask 2.1: 在 `bead-tint-mask.ts` 导出 `mapWorldBlitToLocal`、`quantizeWorldSlotKey` 与 `WorldKeyedSlotPool`
    - **目标文件**：`games/beads/src/view/bead-tint-mask.ts`
    - **具体改法**：按 `spec.md §3` 精确实现并导出 `WORLD_COORD_EPS`、`WORLD_POOL_KEY_CAP`、`WORLD_TILE_LOCAL_SIZE`（由 `BEAD_PITCH + TILE_BLEED * 2` 派生）、`WorldLocalRect`、`mapWorldBlitToLocal`、`quantizeWorldSlotKey`、`WorldKeyedSlotPool`。确保热路径（`beginFrame`、`acquireSlot`、`endFrame`、`mapWorldBlitToLocal`）零临时对象/数组分配、无 ES5 spread、无 `import 'cc'`。
    - **验证命令**：`pnpm --filter @wxgame/beads typecheck`

- [x] Task 3: Cocos Blit 载体接入 GPU 节点缩放、稳态世界池与 `sp.type` 脏门
  - [x] SubTask 3.1: 在 `beads-blit-carrier.ts` 实现 `setWorldTransform`、`_acceptWorld` 与 `sp.type` 等值短路
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：
      1. 引入 `WORLD_COORD_EPS`、`WorldKeyedSlotPool`、`mapWorldBlitToLocal`、`quantizeWorldSlotKey`（从 `../game/view/bead-tint-mask`）。
      2. 实现 `setWorldTransform(ox, oy, panX, panY, scale, active)`：校验 `Number.isFinite(scale) && scale > 0`；按等值门控更新 `this._layer` 的 `setPosition(ox + panX, oy + panY, 0)` 与 `setScale(scale, scale, 1)`，非激活时复位 `(0, 0, 0)` 与 `(1, 1, 1)`。
      3. 在 `accept()` 现有路径中为 `sp.type` 增加等值短路（`const wantType = ...; if (sp.type !== wantType) { sp.type = wantType; _setterHits.setType += 1; }`）。
      4. 当 `this._worldActive && !this._clipOn && base !== undefined && unscooped` 时，走独立 `_acceptWorld(...)`（注意放置于 `registerDynamicTexture` 之后以保持 `blit-carrier-reuse.test.ts` 对 `accept` 切片的兼容）：经 `mapWorldBlitToLocal` 写入复用 scratch `WorldLocalRect`，经 `quantizeWorldSlotKey` + `this._worldPool.acquireSlot(key)` 取稳态池位，挂载到 `tileBlit ? this._tileNode() : this._atlasNode()`（零 `setSiblingIndex`），对 `contentSize` 和 `position` 使用 `WORLD_COORD_EPS` 容差短路，同步 `spriteFrame` / `color`（Focus Dim）/ `opacity` / `active`。
      5. 在 `endFrame()` 中对世界池收口：`this._worldActive ? this._worldPool.endFrame(...) : this._worldPool.deactivateAll(...)`，并将未命中的世界节点 `active = false`（零跨页残留，守 `K-256`）。
      6. 严守 `blit-carrier-reuse.test.ts` 对 `beginFrame(): void`、`endFrame(): void`、`_pool`、`_pinSweep`、`uploadData` 的全部既有静态门契约。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts`

- [x] Task 4: 单测补齐、镜像同步与全量门禁验收
  - [x] SubTask 4.1: 新建 `board-world-gpu-zoom.test.ts` 覆盖 `spec.md §6` 全部 5 类场景，并在 `blit-carrier-reuse.test.ts` 增补静态门
    - **目标文件**：`games/beads/tests/board-world-gpu-zoom.test.ts`、`games/beads/tests/blit-carrier-reuse.test.ts`
    - **具体改法**：
      1. 在 `board-world-gpu-zoom.test.ts` 编写纯逻辑断言：多倍率 `[0.4..2.5]` 往返坐标精确等价、tile bleed 恒定 `33` 吸附、视口顶部行剔除/恢复时剩余格槽位 100% 不变、同帧撞键溢出不覆写、超 `WORLD_POOL_KEY_CAP` 重置回收、切页 `deactivateAll` 清零、非法 `scale=0/NaN/Infinity/-1` 安全降级。
      2. 在 `blit-carrier-reuse.test.ts` 增补静态门断言：`setWorldTransform` 存在且含 `setScale`、`sp.type !==` 等值短路存在、`WorldKeyedSlotPool` 与 `WORLD_COORD_EPS` 已接入且 `endFrame` 含世界池收口。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-world-gpu-zoom.test.ts tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts`
  - [x] SubTask 4.2: 同步 Cocos 镜像并跑通仓内门禁
    - **目标文件**：`games/{beads,breakout}/cocos/assets/scripts/**`（由脚本自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 生成 3 处镜像更新；验证 `framework:sync:check`、`typecheck`、`check:arch`、`check:es5spread`、`check:contracts`、`cocos:check`、`verify`（若遇并发工作树既有脏件导致的存量红，按 `K-243` 如实记录归因、不得越界修改）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:contracts && pnpm run cocos:check`

## Task Dependencies

- Task 2 可与 Task 1 并行
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P0]** `packages/framework/src/adapters/cocos/cocos-renderer.ts:756` — `overTiles` 判据 `scope === null` 在生产环境恒假，导致棋盘抬起影（`BlitShadow`）永久失效并画到珠子上方
  - **目标文件**：`packages/framework/src/adapters/cocos/cocos-renderer.ts`、`packages/framework/tests/adapters/cocos-renderer.test.ts`（及 `pnpm run framework:sync` 镜像）
  - **修改要求**：生产宿主 `bindings.ts` 恒注入 `scopeHost: UiScopeTree`，容器外（根作用域）时 `scopeHost.current` 返回 `defaultScope` 而非 `null`，导致 `scope === null` 恒假、所有棋盘抬起影落入主 `Graphics` 压住珠子（破坏 WXG-T-1122）。改为在 `draw()` 内维护 `let containerDepth = 0;`（`container` 自增、`containerEnd` 取 `Math.max(0, containerDepth - 1)`），`useOverlay` 判据改为 `cmd.overTiles && containerDepth === 0 && this._blitCarrier !== undefined && this._tileOverlay !== undefined`。同步升级 `cocos-renderer.test.ts` 测试 ③：使用带容器栈语义的 `scopeHost` 同时断言「注入 `scopeHost` 时容器外 `overTiles` 必进 `tileOverlay` 且顶点逆变换正确」与「进入 `tray` 容器后 `overTiles` 必落容器 `graphics` 且保持屏幕坐标」。
  - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/cocos-renderer.test.ts && pnpm run framework:sync && pnpm run framework:sync:check`

- [x] `T-Fix-02` **[P0]** `games/beads/src/view/bead-tint-mask.ts:415-446` — `WorldKeyedSlotPool` 键表满清零首帧全盘坍缩至尾槽 + 死槽复用漏清旧键映射
  - **目标文件**：`games/beads/src/view/bead-tint-mask.ts`、`games/beads/tests/board-world-gpu-zoom.test.ts`（及 `pnpm run framework:sync` 镜像）
  - **修改要求**：
    1. `_firstDeadSlot(frame: number)` 先扫描 `!this._slotLive[i]` 死槽，若无（例如 `_keyToSlot.clear()` 刚执行、上帧槽仍标 `_slotLive=true`）则二次扫描 `this._slotFrame[i] !== frame`（本帧未占用的槽位），避免所有新键坍缩到 `this._size - 1`。
    2. 复用任意既有槽位 `slot` 前，检查旧键 `prevKey = this._slotKey[slot]`：若 `prevKey !== undefined && this._keyToSlot.get(prevKey) === slot`，先执行 `this._keyToSlot.delete(prevKey)`，杜绝两个键别名指向同一槽位。
    3. 在 `board-world-gpu-zoom.test.ts` 场景 3 强化断言：键表满清零后的首帧申请 500 个不同键时 `new Set(slots).size === 500`；复用死槽后旧键再访不会抢占新键已占槽位。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-world-gpu-zoom.test.ts && pnpm run framework:sync && pnpm run framework:sync:check`

- [x] `T-Fix-03` **[P1]** `packages/framework/src/adapters/cocos/cocos-renderer.ts:563` & `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts:80` — 漏检 `panX`/`panY` 非有限值，允许 `NaN`/`Infinity` 写入引擎 `BlitLayer` 节点与 `BlitShadow`
  - **目标文件**：`packages/framework/src/adapters/cocos/cocos-renderer.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`packages/framework/tests/adapters/cocos-renderer.test.ts`、`games/beads/tests/blit-carrier-reuse.test.ts`（及 `pnpm run framework:sync` 镜像）
  - **修改要求**：在 `cocos-renderer.ts` 的 `worldValid` 与 `beads-blit-carrier.ts::setWorldTransform` 的 `valid` 中均补齐 `Number.isFinite(panX) && Number.isFinite(panY)`；`!worldValid` 时 `setWorldTransform` 传参 `panX/panY` 亦压成 `0, 0`。同步补充 `pan.x = NaN / Infinity` 的降级单测与静态门断言，并顺手收口 P2（`_acceptWorld` 补 `_setterHits.setParent += 1` 与 `_blitDbg` 采样记录；勾选 `tasks.md` 遗漏的 `SubTask 1.2` / `4.2`）。
  - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/cocos-renderer.test.ts && pnpm --filter @wxgame/beads exec vitest run tests/board-world-gpu-zoom.test.ts tests/blit-carrier-reuse.test.ts tests/blitdbg-switch.test.ts && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run cocos:check`
