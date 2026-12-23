# Wave D2 · 选珠剥皮序与批量落子热点去分配/降阶 Spec

- **Feature**: `beads-refactor-wave-d2-ops-hotspot-perf`
- **Task ID**: `WXG-T-1397`
- **Target**: `beads`
- **Task Type**: `perf`（单变量性能优化，零规则 / 消费序 / 落子序改动）
- **Orchestration Mode**: `跨域编排子包`（Wave D · 并行 3 包之 D2）
- **Base Commit**: `4f4f909470d85495510142a4917c829d1b8b5c26`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v2.0 §0 P5/P6、§2.4 R-1~R-5、§3）
  - `production/plans/beads-refactor-baseline.md`（§6、§8 D2）
  - 命中教训：`K-055`、`K-067`、`K-258`、`K-045`

## 1. Why

在 `HEAD 4f4f90947` 实测 `[N] Node 端` 基线（`bench-beads-phase0.mjs --json`）与细分剖析结果：

- `L00016`（32×32）：`highFreqOps.frame p95 = 2.519 ms / maxOpMs = 7.148 ms`（`attempts`: 229/22/44/26/2/33，`ok`: 229/22/44/21/2/1）。
- `L00029`（48×48）：`highFreqOps.frame p95 = 1.423 ms / maxOpMs = 4.195 ms`（`attempts`: 234/28/55/33/2/33，`ok`: 234/28/55/29/2/1）。
- **热点剖析**（Wave C-R2b 后 `selectBoardBead` 已迁至 `board-interaction-coordinator.ts:247`）：
  - `planConsumeOrder`（`systems/consume-order.ts`）占选珠总耗时 **95%–97%**：`L00016` 35 次 `17.362 ms`（`collectMisplacedGroup` 仅 `0.529 ms`）；`L00029` 77 次 `12.681 ms`（`collectMisplacedGroup` 仅 `0.611 ms`）。
  - 病灶：① `planConsumeOrder` 每次新建 11 个 `TypedArray(rows×cols)` + 1 个 `Map`，并在 `while (remaining > 0)` 每步清零整个 `size`（2,304×2）的 `disc`/`cut`（`O(n × size)`），同时迭代 `byIdx.keys()`、`DELTAS` 解构与整除取模；② `systems/placement.ts::planGroupFill` 每次新建 `Set`、`DELTAS` 嵌套数组与分层 `frontier`/`next` 对象数组；③ `board-interaction-coordinator.ts:276` `cells.some(...)` 每次选珠创建闭包。

本单通过「模块级按需扩容 scratch + 紧凑邻接表 + stamp 访问标记 + 去闭包」消除重复分配与 `O(n×size)` 清零，保持输出序列逐颗 100% 等价。

## 2. What Changes

- `games/beads/src/systems/consume-order.ts`: 改为模块级 scratch 缓冲 + 紧凑成员索引 `0..n-1` + 预建邻接表，消除 `Map` / 11 个 `TypedArray(size)` 与每步全盘清零。
- `games/beads/src/systems/placement.ts`: `planGroupFill` 改为模块级扁平 `DR`/`DC`、`visitStamp` + `bfsQueue` FIFO 队列，消除 `Set` 与分层对象数组。
- `games/beads/src/game/beads-game/board-interaction-coordinator.ts`: `selectBoardBead` L276 的 `cells.some(...)` 改为零分配 `for` 循环。
- `games/beads/tests/consume-order.test.ts` & `games/beads/tests/place-combo.test.ts`: 补充大块、大小组交替、重复坐标、`anchor` 缺失、断联残块及 `planGroupFill` 零串扰测试。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/systems/consume-order.ts`
- **导出签名不变**：`export interface GroupCell`、`export function planConsumeOrder(grid: BeadGrid, anchorRow: number, anchorCol: number, cells: readonly GroupCell[]): GroupCell[]`。
- **紧凑 scratch 方案**：
  - 扁平常量：`const DR = new Int8Array([-1, -1, -1, 0, 0, 1, 1, 1]); const DC = new Int8Array([-1, 0, 1, -1, 1, -1, 0, 1]);`（固定行主序，与原 `DELTAS` 严格一致）。
  - 格→局部索引表 `cellToLocal: Int32Array`（新建或扩容时 `.fill(-1)`；**函数返回前必须在 `try ... finally` 中仅将 `memberCellIdx[0..n-1]` 对应位置恢复 `-1`**，同时清空 `memberCells[0..n-1] = undefined` 防引用滞留）。
  - 紧凑成员缓冲（按需扩容，容量 ≥ `n`）：`memberCellIdx: Int32Array`、`memberCells: (GroupCell | undefined)[]`、`alive: Uint8Array`、`layer: Int32Array`、`bfsQ: Int32Array`、`front: Int32Array`、`inFront: Uint8Array`、`disc: Int32Array`、`low: Int32Array`、`par: Int32Array`、`cursor: Int32Array`、`stack: Int32Array`、`cut: Uint8Array`、`adjDeg: Uint8Array`、`adjList: Int32Array`（长度 ≥ `n * 8`）。
  - 登记顺序与边界：遍历 `cells`，跳过已在 `cellToLocal` 登记的重复坐标，登记为 `0..n-1`；若 `anchor` 未登记，末尾追加 `{ row: anchorRow, col: anchorCol }`。
  - **严格等价规则**：
    - 预建邻接表 `adjDeg[u]` 与 `adjList[u*8 + k]` 按 `DR`/`DC` 固定行主序扫描；
    - BFS 层号、`take`、`feedsDeeper`、`cutAll`（迭代式 Tarjan）全在 `0..n-1` 与邻接表上运行；每步 Tarjan 只清 `disc[0..n-1] = 0; cut[0..n-1] = 0;`（不再清 `0..size-1`）；
    - `cutAll` 外层遍历顺序保持成员登记序（连通分量数与割点集合均与遍历序无关）；
    - `precedes(a, b)` 按 `layer[a] !== layer[b] ? layer[a] < layer[b] : memberCellIdx[a] < memberCellIdx[b]` 比较（等价原版按格索引升序裁决平局）；
    - `fl === 0` 防御兜底分支取「存活且 `memberCellIdx` 最小」的局部索引（等价原版行主序首个存活格）；
    - `cells` 与 `grid` 尺寸为 0 时安全返回 `[]`（`anchor` 越界仍按既有行为保护）。

### 3.2 `games/beads/src/systems/placement.ts`
- **导出签名不变**：`judgePlacement`、`planGroupFill`、`countEmptyColorRun` 签名与返回序逐颗等价。
- **`planGroupFill` 改造**：
  - 模块级扁平 `DR` / `DC` `Int8Array`（与原 8 邻域序完全一致）；
  - 模块级 `visitStamp: Int32Array` + `stampCounter = 0` + `bfsQueue: Int32Array`（按需扩容至 ≥ `rows * cols`）；每次调用 `stampCounter++`，若 `stampCounter >= 0x7fffffff` 则 `.fill(0)` 并归 1；
  - 用 `bfsQueue` 单数组 `head`/`tail` 做 FIFO BFS，严格保持「层距离近优先 + 同层行主序邻域序」，零 `Set`、零 `DELTAS` 嵌套数组、零 `frontier`/`next` 对象分配；
  - 边界守卫：`beadCount <= 0`、`rows <= 0`、`cols <= 0` 或源坐标越界时安全返回 `[]`。

### 3.3 `games/beads/src/game/beads-game/board-interaction-coordinator.ts`
- 仅在 `selectBoardBead`（约 L276）：将 `cells.some((c) => c.row === prev.row && c.col === prev.col)` 替换为零分配 `for` 循环。
- ⛔ 严禁改动任何事件、命令计数、抬起斜坡或 Host 接口。

### 3.4 数值与色板真源
- 零新增冻结常量、零新增颜色、零规则变动。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无（零新增 `.ts`、零新增 `.meta`）

### 允许修改
- `games/beads/src/systems/consume-order.ts`
- `games/beads/src/systems/placement.ts`
- `games/beads/src/game/beads-game/board-interaction-coordinator.ts`
- `games/beads/tests/consume-order.test.ts`
- `games/beads/tests/place-combo.test.ts`
- `pnpm run framework:sync` 自动同步的 3 份 Cocos 镜像：
  - `games/beads/cocos/assets/scripts/game/systems/consume-order.ts`
  - `games/beads/cocos/assets/scripts/game/systems/placement.ts`
  - `games/beads/cocos/assets/scripts/game/game/beads-game/board-interaction-coordinator.ts`
- `production/specs/beads-refactor-wave-d2-ops-hotspot-perf/tasks.md`
- `production/specs/beads-refactor-wave-d2-ops-hotspot-perf/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `entities/grid.ts`、`snapshot-projection.ts`、`board-camera-controller.ts`（Wave D1 专属）
- ⛔ `game/beads-game/solver-fx-queue.ts`（Wave D3 专属）
- ⛔ `game/beads-game.ts`、`tests/__fixtures__/**`（`ui-golden` 夹具）、`tools/scripts/bench-beads-phase0.mjs`、`packages/framework/**`

## 5. Out of Scope（明确不做）

- ❌ 不改 `entities/grid.ts` 或 `collectMisplacedGroup`（避免与 D1 冲突，且剖析仅占 3%–5%）
- ❌ 不改 `beads-game.ts` 或 `bench-beads-phase0.mjs`
- ❌ 不改剥皮序四条优先级规则或 `planGroupFill` 邻域序
- ❌ 不采集 `[R]` 真机数据（标注留白）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（量化提速与零行为变化）
- **WHEN** 在 `L00016` / `L00029` 重跑 `bench-beads-phase0.mjs --json`
- **THEN** 两关的 `highFreqOps.frame.p95` 与 `maxOpMs` 均较基线（`2.519/7.148 ms`、`1.423/4.195 ms`）下降 **≥ 30%**，且 `attempts` 与 `ok` 六项计数与基线**逐项完全一致**。

### Scenario: 边界 / scratch 复用零串扰
- **WHEN** `planConsumeOrder` 连续交替调用 80+ 格不规则大块、单格、双格、含重复坐标列表、`anchor` 不在 `cells`、断联残块；`planGroupFill` 与 `countEmptyColorRun` 连续交替调用不同尺寸棋盘
- **THEN** 输出序列与参考实现**逐颗一致**，无旧轮 `cellToLocal` / `visitStamp` / `memberCells` 残留串扰，无抛错。

### Scenario: 回归
- **WHEN** 运行 `consume-order`、`place-combo`、`flight-fx`、`board-tap-router`、`ui-golden` 与 `pnpm run verify`
- **THEN** 全部通过（`ui-golden` 15/15 零漂移，`verify` 零 FAIL）。
