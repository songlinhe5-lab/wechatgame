# Wave F4c · `board-camera-controller.ts` 按状态袋、手势、补间与离屏导航切片 Spec

- **Feature**: `beads-refactor-wave-f4c-board-camera-split`
- **Task ID**: `WXG-T-1406`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零相机数值/手势判定/补间曲线/命中几何变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 3 · 与 `F4d`/`F5a`/`F5b` 并行，零白名单交集）
- **Base Commit**: `5ab6a85f9d0159aa00b7610db8bb155e575c2fcf`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：`games/beads/src/game/beads-game/board-camera-controller.ts`（1,187L / 13,405 tok）+ `tests/flow-hint-ui.test.ts` L365–374 ≈ **14k tok**（远低于 60k）。

## 1. Why

`board-camera-controller.ts`（1,187L / 13,405 tok，`check:split-candidates` 热点）把手势状态机、补间/聚焦、全景/离屏箭头搜索与相机门面揉在一个类里。本单按「状态袋 + 三类纯操作」拆为薄门面 + 4 子片，宿主降至 ≤490L 并退出 `check:split-candidates`（门：>1,000L）。

## 2. What Changes

- `board-camera-controller.ts`：保留 5 项既有导出（`BoardCameraHost` / `ZoomControlHit` / `CameraNavigationHit` / `BoardGestureState` / `BoardCameraController`）与全部公共 getter / 方法签名；类内持有一个 `BoardCameraState` 状态袋 + 一个构造期预分配的 `BoardCameraOps` 回调对象，公共方法改为 1–3 行转发；**`_armArrowAt` / `_hideOffscreenArrow` / `_changed` 与 `_offscreenArrow*` 字段留宿主**。瘦身至 **≤ 490L / ≤ 6,500 tok**。
- 新增 4 个子片于 `games/beads/src/game/beads-game/board-camera/`（各 ≤ 420L 且 ≤ 5,800 tok）。

## 3. 接口、数据与守卫契约

### 3.1 子片分工

| 子片 | 上限（行 / tok） | 迁出内容（原行区间供定位） |
|---|---|---|
| `board-camera/state.ts` | ≤ 200L / ≤ 2,800 tok | `BoardCameraState`（手势/甩动/补间/聚焦/滑杆/全景/`dbgPan` 全部可变字段，原 L113–197 中**除 `_offscreenArrow*` 外**）、`createBoardCameraState()`、`BoardCameraOps` 回调接口、`OffscreenArrowPick` 输出槽类型 |
| `board-camera/gesture-ops.ts` | ≤ 420L / ≤ 5,800 tok | `zoomDown`/`setZoom`/`sliderHeld`/`_applySlider`（L487–543、L993–1004）、`pressBoard`/`boardHeld`/`releaseTap`/`endGesture`/`_cancelGesture`（L544–756）、`_flickVelocity`/`_commitTap`/`_lowZoomGate`（L832–902） |
| `board-camera/tween-ops.ts` | ≤ 320L / ≤ 4,200 tok | `step`/`_clearGlide`（L757–831）、`_startFocus`/`_startTween`/`_advanceFocus`/`_snapFocus`/`_finishTween`（L903–992）、`activatePanorama`/`tweenToFit`/`snapFinale`/`focusCell` 主体（L362–486） |
| `board-camera/nav-search.ts` | ≤ 280L / ≤ 3,600 tok | `refreshNavigation` 判定主体（L312–361）、`_refreshOffscreenArrow` 的单遍目标搜索（L1005–1100）与 `_idleArrowPick`（L1101–1122），结果写入预分配 `OffscreenArrowPick` 槽；**宿主据槽调用本地 `_armArrowAt` / `_hideOffscreenArrow`** |

子片函数签名统一形如 `fn(st: BoardCameraState, ops: BoardCameraOps, ...args)`；子片间互调**一律经 `ops` 回调**，不得直接 import 兄弟子片。`resetForAssembly` / `zoomHit` / `navigationHit` / `centerOffscreenTarget` 可留宿主或经 `ops` 转发，公共签名不变。

### 3.2 静态守卫（零改测试的前提，⛔ 违反即 FAIL）
- `tests/flow-hint-ui.test.ts:370-372` 读宿主源码并断言含 **`const lr = LOCATE_HINT_RECT;`** 与 **`this._offscreenArrowY += lr.h + 12;`** ⇒ `_armArrowAt` 整体（含这两行逐字原文，现 L1123–1169）必须留在 `board-camera-controller.ts`，`_offscreenArrowY` 仍为宿主 `this._` 字段。
- `tests/board-camera.test.ts` 自宿主导入 `BoardCameraController` 与 `type BoardCameraHost` ⇒ 两者定义/导出位置不变。

### 3.3 硬约束
- **导出与语义 100% 向后兼容**：5 项导出与全部公共成员签名零改动；手势阈值、甩动衰减、补间时长与曲线、离屏箭头选点与单遍缓存语义逐位等价。
- **切片隔离**：4 子片之间**仅允许 `import type` 自 `./state.js`**（`createBoardCameraState` 只由宿主 runtime 导入）；严禁反引 `../board-camera-controller.js` 与 `../../beads-game.js`（`R-1-child-to-host`）；直连 `../../../config/tuning/<subfile>.js`，**严禁**新增 `config/tuning.js` barrel。宿主既有 L21–48 barrel 行仅允许删除迁出后不再使用的名字。
- **热路径零分配**：`step()` / `boardHeld()` 逐帧路径不得新建对象/数组/闭包；`BoardCameraOps` 与 `OffscreenArrowPick` 均在构造期一次性分配。
- 零裸 hex、L3（无 `import 'cc'`）、L4（无 `Math.random`）；L1 禁手造或暂存 `.meta`。
- **存量/环境红只报不修**（`K-243`）：白名单外失败只登记，禁改测试、禁删资产/`.meta`。
- **抽取前对远端**（`K-183`）：动手前 `git fetch`；若远端已改本文件，先同步再按最新原件重抽。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/board-camera/state.ts`
- `games/beads/src/game/beads-game/board-camera/gesture-ops.ts`
- `games/beads/src/game/beads-game/board-camera/tween-ops.ts`
- `games/beads/src/game/beads-game/board-camera/nav-search.ts`
- 上述 4 件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（⛔ 不含 `.meta`）

### 允许修改
- `games/beads/src/game/beads-game/board-camera-controller.ts`（及其 Cocos 镜像 `.ts`）
- `production/specs/beads-refactor-wave-f4c-board-camera-split/tasks.md`
- `production/specs/beads-refactor-wave-f4c-board-camera-split/checklist.md`

### 明确禁止触碰
- ⛔ 所有 `games/beads/tests/**`（零改测试）
- ⛔ `game/beads-game.ts`、`game/beads-game/*` 其他既有文件、`view/**`、`packages/**`（并行单 `F4d`/`F5a`/`F5b` 领地）
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审端闭合）

## 5. Out of Scope

- ❌ 不调相机手感参数、不改捏合/甩动算法、不动 `board-camera.ts` 纯函数库
- ❌ 不改 `BeadsGame` 对控制器的构造/调用方式
- ❌ 不扩编 `BEADS_SLICE_DIRS`（交 Batch 4 `F6`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试）
- **WHEN** 运行 `pnpm run check:arch` 与定向 10 套件（`board-camera`、`camera-feel`、`camera-glide-panorama-fixes`、`flow-hint-ui`、`flow-hint-core`、`e4-e6-locate-and-guide-ui`、`flow-audit-regressions`、`v4-urgent-hint-vfx-ui`、`play-page`、`ui-golden`）
- **THEN** 宿主 ≤ 490L / ≤ 6,500 tok，4 子片均在 §3.1 上限内且零 barrel / 零同级 runtime 互引 / 零反引宿主；10 套件全绿，`ui-golden` 15/15 零漂移。

### Scenario: 边界 / 静态门仍指向宿主
- **WHEN** 离屏箭头落点与寻珠胶囊重叠，或静态门读取 `board-camera-controller.ts`
- **THEN** `_armArrowAt` 仍在宿主执行 `const lr = LOCATE_HINT_RECT;` 与 `this._offscreenArrowY += lr.h + 12;`；`flow-hint-ui` 静态门零改通过。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `board-camera-controller.ts` 不再出现在拆分候选列表；白名单外红项只报不修。
