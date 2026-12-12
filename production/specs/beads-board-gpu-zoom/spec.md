# 棋盘 GPU 节点级缩放与稳态槽位池优化 Spec（方案 A）

- **Feature**: `beads-board-gpu-zoom`
- **Task ID**: `WXG-T-1257`
- **Target**: `framework` + `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `5f4e87d9cdffec48e37bfd2c3bb0443d860b48c4`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（`BEAD_CELL = 30`、`BEAD_PITCH = 32`、`TILE_BLEED = 0.5`）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、§15 ES5 spread 禁令）
  - `docs/architecture/adr/ADR-0030-beads-render-carrier.md`（Blit 载体总责语义与层序）
  - `docs/architecture/adr/ADR-0033-ui-container-layer-ordering.md`（容器与全局层边界）
  - `docs/architecture/adr/ADR-0040-layered-architecture-and-frozen-contracts.md` & `ADR-0042`（L0 契约冻结门禁，`model.backPan` 正本）
  - `knowledge/lessons/engine-cocos.md`（命中：`K-077`、`K-109`、`K-110`、`K-116`、`K-230`、`K-256`）
  - `knowledge/lessons/criteria-render.md`（命中：`K-102`、`K-186`）
  - `knowledge/lessons/cross-ide.md`（命中：`K-243`）

## 1. Why

对局页缩放（捏合/滑杆）时帧率跌破 20fps。根因有三：① `drawGrid` 每帧按 `zoom` 在屏幕空间重算全盘 900–4,600 个 tile/bead 的坐标与尺寸，`beads-blit-carrier.ts` 对每个 `Sprite` 触发 `UITransform.setContentSize` 与 `Node.setPosition`；② 视口边缘格进出触发顺序池位整体左移/右移，导致全盘缓存雪崩（`spriteFrame`/`color`/`contentSize`/`position` 集体失配）；③ `sp.type` 每帧无条件赋值。

本单采用 **方案 A（零 L0 契约改动的宿主 GPU 容器缩放）**：复用 `drawBoardOutline` 已在每帧发出的 `model.backPan = (panX, panY, zoom)`，将 Cocos 端 `BlitLayer`（含 `BlitTiles`、`BlitShadow`、`BlitAtlas`）作为整体缩放/平移的棋盘世界容器，子节点全部还原到 `1×` 恒等局部坐标并按格位键稳定复用池位——缩放与平移期全盘静止 `Sprite` 引擎 setter 写入归零，仅更新 `BlitLayer` 单个节点（与 `BoardOutline` 的 WXG-T-1115 协议完全同构），且保持 `play-page.ts` 命令流、Canvas2D harness、UI 金样与所有既有单测零漂移。

## 2. What Changes

- `packages/framework/src/adapters/cocos/cocos-renderer.ts`:
  - `CocosBlitCarrierLike` 新增可选钩子 `setWorldTransform?(ox, oy, panX, panY, scale, active): void`。
  - `CocosRenderModelRenderer.draw()` 读取 `model.backPan` 下发给 `carrier.setWorldTransform`；将 `overTiles`（`BlitShadow`）收敛到 `scope === null`（避免托盘抬起影卷入棋盘缩放），并在 `worldActive` 时把顶点逆变换到 `BlitLayer` 的 `1×` 局部空间（不加 `ox/oy`，与 `BoardOutline` 同口径防 WXG-T-1116 双重偏移）。
- `games/beads/src/view/bead-tint-mask.ts`（复用已有镜像文件，⛔ 零新增 `src/.ts` 免新建 `.meta`）:
  - 新增引擎无关、热路径零分配的世界坐标逆变换与按键复用槽位池模块（`WORLD_COORD_EPS`、`WORLD_POOL_KEY_CAP`、`WorldLocalRect`、`mapWorldBlitToLocal`、`quantizeWorldSlotKey`、`WorldKeyedSlotPool`），供 `beads-blit-carrier.ts` 与 Node 单测共源消费。
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`:
  - 实现 `setWorldTransform`（含非法 scale 降级守卫与 `this._layer` 等值短路）。
  - 为 `accept()` 中 `sp.type` 补充等值短路。
  - 将棋盘世界腿（`this._worldActive && !this._clipOn && base !== undefined && unscooped`）分流至独立的 `_acceptWorld` + `WorldKeyedSlotPool`（不破坏 `_pool` / `beginFrame` / `endFrame` 既有静态门），用 `WORLD_COORD_EPS` 吸收浮点逆变换 ULP 抖动，并在 `endFrame()` 差分停用离屏/离场节点（`K-256` 切菜单零残留）。
- `packages/framework/tests/adapters/cocos-renderer.test.ts`、`games/beads/tests/board-world-gpu-zoom.test.ts`、`games/beads/tests/blit-carrier-reuse.test.ts`:
  - 补齐框架层 `setWorldTransform` / `overTiles` 逆变换与作用域隔离测试、纯逻辑世界池全场景测试及载体静态门测试。

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名与常量锁定如下；数值一律引用 `systems-index.md §3` / `tuning`，禁止新增魔法数字。

- **框架接口（`packages/framework/src/adapters/cocos/cocos-renderer.ts`）**：
  - `CocosBlitCarrierLike` 新增可选成员：
    ```ts
    setWorldTransform?(
      ox: number,
      oy: number,
      panX: number,
      panY: number,
      scale: number,
      active: boolean,
    ): void;
    ```
  - `overTiles` 路由契约：`const useOverlay = cmd.overTiles && scope === null && this._blitCarrier !== undefined && this._tileOverlay !== undefined;`
  - 坐标不变式（`worldActive === true` 且 `panScale > 0 && Number.isFinite(panScale)`）：
    - `BlitLayer` 节点位 = `(ox + panX, oy + panY, 0)`，缩放 = `(panScale, panScale, 1)`；
    - 任一设计空间点 `(x, y)` 逆变换至局部 `(lx, ly) = ((x - panX) / panScale, (y - panY) / panScale)`；
    - 引擎合成后世界坐标 `(ox + panX) + lx * panScale === ox + x`（零偏差）。
- **纯逻辑世界池模块（`games/beads/src/view/bead-tint-mask.ts`）**：
  - `export const WORLD_COORD_EPS = 0.02;`（吸收浮点逆变换 ULP 抖动，避免无意义引擎 setter 写入）
  - `export const WORLD_POOL_KEY_CAP = 6144;`（键表上限，跨关累积超限时自动清空重建，防止内存无限增长）
  - `export const WORLD_TILE_LOCAL_SIZE = BEAD_PITCH + TILE_BLEED * 2;`（`33`，来源于 `tuning` 的 `BEAD_PITCH` 与 `TILE_BLEED`）
  - `export interface WorldLocalRect { x: number; y: number; w: number; h: number; }`（调用方传复用 scratch 对象，热路径零分配）
  - `export function mapWorldBlitToLocal(cmdX: number, cmdY: number, cmdW: number, cmdH: number, panX: number, panY: number, scale: number, isTile: boolean, out: WorldLocalRect): boolean`
    - 校验 `Number.isFinite(scale) && scale > 0 && Number.isFinite(panX) && Number.isFinite(panY)`；非法返回 `false`。
    - 计算局部中心 `out.x = (cmdX + cmdW * 0.5 - panX) / scale`、`out.y = (cmdY + cmdH * 0.5 - panY) / scale`；
    - 局部宽高：`localW = cmdW / scale`、`localH = cmdH / scale`；当 `isTile === true` 且 `Math.abs(localW - WORLD_TILE_LOCAL_SIZE) <= 2 && Math.abs(localH - WORLD_TILE_LOCAL_SIZE) <= 2` 时，吸附为 `out.w = WORLD_TILE_LOCAL_SIZE`、`out.h = WORLD_TILE_LOCAL_SIZE`（消除 `TILE_BLEED / zoom` 导致的 tile 缩放期尺寸漂移）。
  - `export function quantizeWorldSlotKey(localCx: number, localCy: number, isTile: boolean): number`
    - `isTile === true`：按 `Math.round(localCx)`、`Math.round(localCy)` 编码确定性整数键（含偏移防负坐标碰撞，`bit0 = 1`）。
    - `isTile === false`（珠）：按 `Math.round(localCx / BEAD_PITCH)`、`Math.round(localCy / BEAD_PITCH)` 量化至格心网格编码整数键（`bit0 = 0`），使小幅抬起（`< BEAD_PITCH / 2`）仍命中原槽位。
  - `export class WorldKeyedSlotPool`：
    - `constructor(keyCap?: number)`（默认 `WORLD_POOL_KEY_CAP`）
    - `readonly size: number`（已分配总槽位数）
    - `beginFrame(): void`（递增帧戳，复位本帧溢出槽游标；当键数 `>= keyCap` 时清空键映射并标脏重置）
    - `acquireSlot(key: number): number`（优先命中 `key` 且本帧未占用槽；同帧撞键时回退到溢出槽不覆写已有槽；首次分配递增 `size`；标活并写入当前帧戳，返回整数槽位号，热路径零对象分配）
    - `endFrame(onDeactivate: (slot: number) => void): void`（仅对「上帧活跃且本帧未命中」的槽位调用 `onDeactivate(slot)` 并清活标志）
    - `deactivateAll(onDeactivate: (slot: number) => void): void`（切离对局/失活时停用全部活跃槽位并清活标志）

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/tests/board-world-gpu-zoom.test.ts`

### 允许修改
- `packages/framework/src/adapters/cocos/cocos-renderer.ts`
- `packages/framework/tests/adapters/cocos-renderer.test.ts`
- `games/beads/src/view/bead-tint-mask.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `games/beads/tests/blit-carrier-reuse.test.ts`
- `games/beads/cocos/assets/scripts/framework/adapters/cocos/cocos-renderer.ts`（仅通过 `pnpm run framework:sync` 生成）
- `games/breakout/cocos/assets/scripts/framework/adapters/cocos/cocos-renderer.ts`（仅通过 `pnpm run framework:sync` 生成）
- `games/beads/cocos/assets/scripts/game/view/bead-tint-mask.ts`（仅通过 `pnpm run framework:sync` 生成）
- `production/specs/beads-board-gpu-zoom/tasks.md`
- `production/specs/beads-board-gpu-zoom/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），禁止在 `src/` 下新增 `.ts` 文件（避免触发缺失 `.ts.meta`）
- ⛔ `packages/framework/src/contracts/**`（ADR-0040 L0 冻结契约，严禁修改）
- ⛔ `games/beads/src/view/play-page.ts`（保持视图命令流坐标与金样/S3 零漂移）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量
- ⛔ `games/breakout/src/**`
- ⛔ 工作树中与本单无关的并发未提交脏件（K-243：只报不修、严禁夹带修改或提交）

## 5. Out of Scope（明确不做）

- ❌ 修改 `drawGrid()` 使其改发 `1×` 恒等坐标或重写 ~10 套既有盘面坐标测试与金样
- ❌ 为 `drawLockedBead`（锁珠矢量）另建独立 GPU 缩放 `Graphics` 层（若真机复测后锁珠关 `矢` 段仍超预算，另立子单）
- ❌ 修改 `Canvas2DRenderer` 或 `dev/harness`（屏幕空间命令流未变，浏览器端天然逐像素一致）
- ❌ 修改缩放手势/惯性/相机控制器数值（`board-camera-controller.ts` 与 `tuning/board.ts`）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 正常主路径（缩放与平移期间稳态零写入）
- **WHEN** `model.backPan = { x: panX, y: panY, scale: zoom }` 在 `zoom ∈ [0.4, 2.5]` 区间连续变化，全盘可见 tile 与 bead 经 `CocosRenderModelRenderer` → `BeadsBlitCarrier` 提交
- **THEN** `setWorldTransform` 每帧仅更新 `BlitLayer` 单个节点的 `position` 与 `scale`；`mapWorldBlitToLocal` 将所有静止 tile 稳定映射至 `WORLD_TILE_LOCAL_SIZE`（`33`）、静止珠稳定映射至 `BEAD_CELL`（`30`），合成世界坐标与原屏幕坐标误差 `< 1e-6`；`WorldKeyedSlotPool` 令所有持续可见格复用同一槽位，`setContentSize` / `setPosition` / `setSpriteFrame` / `setType` 触发次数均为 `0`。

### Scenario 2: 视口裁剪边界（缩放导致顶部/边缘行进出屏幕）
- **WHEN** 放大导致第 0..2 行被 `play-page.ts` 离屏剔除，第 3..N 行仍可见，随后再缩小使第 0..2 行重新进入视口
- **THEN** 第 3..N 行在前后两帧中 `acquireSlot` 返回的槽位号严格不变（零池位错位雪崩）；第 0..2 行仅在离屏帧末通过 `endFrame(onDeactivate)` 失活一次、回屏时原槽复用。

### Scenario 3: 同帧撞键与高水位键表重置
- **WHEN** 飞行珠经过已有盘面珠上空导致同帧 `quantizeWorldSlotKey` 撞键，或跨多关累计唯一键达到 `WORLD_POOL_KEY_CAP`
- **THEN** 撞键飞行珠落入独立溢出槽、不覆盖盘面珠槽位；达 `WORLD_POOL_KEY_CAP` 时键表安全清零并按帧戳回收未用槽，无越界写入、无抛错、无内存无限增长。

### Scenario 4: 作用域隔离（托盘抬起影与菜单切换零残留）
- **WHEN** ① 在 `beginContainer('tray')` 内发出带 `overTiles: true` 的托盘抬起影；② 对局切回主菜单（`model.backPan === undefined`）
- **THEN** ① 托盘抬起影落入 `tray` 容器 `Graphics` 而非被缩放的 `BlitShadow`；② `setWorldTransform(..., active = false)` 将 `BlitLayer` 复位到 `(0, 0, 0)` / `(1, 1, 1)`，并在帧末 `deactivateAll` 停用全部世界池节点（零残珠，守 `K-256`）。

### Scenario 5: 异常 / 非法变换入参降级
- **WHEN** `model.backPan` 传入 `scale = 0`、负数、`NaN` 或 `Infinity`
- **THEN** `mapWorldBlitToLocal` 返回 `false`，`setWorldTransform` 安全退回非激活恒等态 `(0, 0, 1)`，无 `NaN` 写入引擎节点、无异常抛出。
