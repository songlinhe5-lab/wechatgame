# Wave D1 · 快照网格脏标与相机单遍导航缓存 Spec

- **Feature**: `beads-refactor-wave-d1-snapshot-nav-perf`
- **Task ID**: `WXG-T-1396`
- **Target**: `beads`
- **Task Type**: `perf`（单变量性能优化，零玩法 / 数值 / UI 改动，`ui-golden` 零漂移）
- **Orchestration Mode**: `跨域编排子包`（Wave D · 并行 3 包之 D1）
- **Base Commit**: `4f4f909470d85495510142a4917c829d1b8b5c26`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v2.0 §0 P5/P6、§2.4 R-1~R-5、§3）
  - `production/plans/beads-refactor-baseline.md`（§6、§8 D1）
  - 命中教训：`K-100`、`K-101`、`K-245`、`K-258`、`K-045`

## 1. Why

Wave C 全量闭合后，在 `HEAD 4f4f90947` 实测 `[N] Node 端` 基线（`bench-beads-phase0.mjs --json`，不含 Canvas 绘制；`[R]` 真机留白未采集）：

| 关卡 | 指标 | 实测基线 | 诊断归因 |
|---|---|---:|---|
| `L00016`（32×32） | `idle.snapshot p50` / 整帧 | `0.040 ms` / `0.045 ms`（占 89%） | `projectPlayShard` 每帧无条件扫 1,024 格并重算 `emptyColorMask` |
| `L00029`（48×48） | `idle.snapshot p50` / 整帧 | `0.076 ms` / `0.081 ms`（占 94%） | `projectPlayShard` 每帧无条件扫 2,304 格并重算 `emptyColorMask` |
| `L00016` / `L00029` | `cameraNav.snapshot p50` / 整帧 | `0.040/0.087 ms` · `0.064/0.134 ms` | `refreshNavigation()` 无输入脏判，每帧重复扫描 |
| 放大 + 选中 0 空格 | `refreshNavigation p50 / max` | `0.0077/0.0979 ms` · `0.0155/0.0459 ms` | `_refreshOffscreenArrow` Pass 1（空格）与 Pass 2（挡路豆）全盘双遍扫描 |

本单仅做「棋盘版本脏标复用 + 离屏箭头单遍扫描 + 导航输入标量脏键缓存」，以最小侵入消除稳态帧与导航帧的冗余全盘遍历。

## 2. What Changes

- `games/beads/src/entities/grid.ts`: 新增单调写版本计数器 `version` 与扁平索引只读访问 `cellAt(flatIndex)`。
- `games/beads/src/game/beads-game/snapshot-projection.ts`: `projectPlayShard` 按 `WeakMap` 缓存 `{ grid, version, emptyColorMask }`，未脏时跳过全格拷贝循环；脏时改走 `cellAt(i)`。
- `games/beads/src/game/beads-game/board-camera-controller.ts`: 合并 `_refreshOffscreenArrow` 空格/挡路豆双遍扫描为单遍，并在 `refreshNavigation()` 增加标量脏键早退缓存（保留 mock 与 `idleHintCount > 0` 兼容分支）。
- `games/beads/tests/board-camera.test.ts` & `games/beads/tests/snapshot-shards.test.ts`: 补齐版本递增、缓存命中/失效、单遍箭头优先级与 mock 兼容性回归用例。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/entities/grid.ts`
- 新增私有字段与只读访问器：
  - `private _version = 1;`
  - `get version(): number { return this._version; }`
  - `cellAt(flatIndex: number): GridCell | undefined { return this._cells[flatIndex]; }`
- 仅在 4 处写口**实际改盘**时自增 `this._version++`：
  1. `fill()`：返回 `true` 前；
  2. `retrieve()`：返回 `> 0` 前；
  3. `setBead()`：仅当 `cell.beadColorIdx !== beadColorIdx` 且确实改写时；
  4. `clearCell()`：返回 `true` 前。
- ⛔ 禁止改动 `collectMisplacedGroup` 与既有公开行为；`fill`/`retrieve`/`setBead`/`clearCell` 失败或无变化分支不得自增 `_version`。

### 3.2 `games/beads/src/game/beads-game/snapshot-projection.ts`
- 新增模块级缓存（多实例 / 多测试隔离、GC 安全；脏时原地覆写，热路径零分配）：
  ```ts
  interface GridCacheEntry {
    grid: BeadGrid;
    version: number;
    emptyColorMask: number;
  }
  const _gridCache = new WeakMap<SnapshotPlay, GridCacheEntry>();
  ```
- **正则脆性硬红线**：`projectPlayShard(s: SnapshotPlay, src: SnapshotSource, debugLog = false): void {` **必须保持单行函数签名且行末 `{`**（`tests/snapshot-shards.test.ts::fnBody` 硬依赖）。
- 脏判规则：
  - `const dimChanged = s.gridCols !== src.grid.cols || s.gridRows !== src.grid.rows;`
  - `const prev = _gridCache.get(s);`
  - 仅当 `!dimChanged && prev !== undefined && prev.grid === src.grid && prev.version === src.grid.version` 时，跳过 `cellsNeeded` 全格拷贝循环并直接取 `emptyColorMask = prev.emptyColorMask`；
  - 否则重建（若 `dimChanged`）并遍历 `0..cellsNeeded-1`，使用 `src.grid.cellAt(i)!` 原地覆写 `s.cells[i]`，保留 `appeared`/`disappeared` 与 `debugLog` `[slotdbg]` 告警；若 `prev` 存在则原地更新三字段，否则 `_gridCache.set(s, { grid: src.grid, version: src.grid.version, emptyColorMask })`。
- **写出面守卫**：`s.cells = ...` / `s.cells[i]` 仍须留在 `projectPlayShard` 函数体内；`s.emptyColorMask = emptyColorMask;` 放在 `if/else` 分支外无条件写出，确保 `snapshot-shards.test.ts` 纯度与完备性 100% 通过。
- **跨帧不变式（`K-245`）**：仍复用同一 `s.cells` 实例与元素，不返回新快照对象。

### 3.3 `games/beads/src/game/beads-game/board-camera-controller.ts`
- **`_refreshOffscreenArrow(fit)` 单遍合并**：
  - 将原 Pass 1（`empty` 同色空格 / 终局错位珠）与 Pass 2（`blocker` 挡路豆）合并为一次 `for (row) for (col)` 全盘遍历。
  - **优先级防坑红线**：
    - `selected >= 0` 时，遇到带内 `empty` 目标（`state === 'empty' && colorIdx === selected`）⇒ **立即 `return`**（箭头不亮）；
    - 遇到带内 `blocker`（`state === 'filled' && colorIdx === selected && beadColorIdx !== selected`）⇒ 仅置 `blockerInBand = true`，**严禁提前 `return`**（后续若仍发现屏外 `empty` 空格，空格优先级高于挡路豆，须照常指向空格！）；
    - 单遍结束后：若 `foundEmpty`（或 `selected < 0` 终局模式）且 `nearestRow >= 0` ⇒ `_armArrowAt(layout, nearestRow, nearestCol, nearestColor)`；否则仅当 `selected >= 0 && !foundEmpty && !blockerInBand && nearestBlockerRow >= 0` ⇒ `_armArrowAt(layout, nearestBlockerRow, nearestBlockerCol, selected)`。
    - 保持距离平局规则与 `PUZZLE_BAND` 判据、`PANORAMA_RECT`/`LOCATE_HINT_RECT` 避让完全不变。
- **`refreshNavigation()` 标量脏键缓存**：
  - 新增私有标量槽（热路径零分配）：`_navValid = false`、`_navGrid: BeadGrid | null = null`、`_navGridVer = -1`、`_navZoom = NaN`、`_navOx = NaN`、`_navOy = NaN`、`_navSel = -999`、`_navTrayHold = -1`、`_navMemory = false`、`_navLayoutLeft = NaN`、`_navLayoutTop = NaN`、`_navLayoutPitch = NaN`。
  - **Mock 兼容防坑**：若 `!this._host.playing`，清 `_navValid = false` 并调 `_hideOffscreenArrow()`；读取 `ver = grid.version`、`idleCount = this._host.idleHintCount()`，当 `ver !== undefined && idleCount === 0 && _navValid` 且全部 11 项标量严格相等时 O(1) 早退；否则执行完整逻辑并在末尾回填 `_nav*` 与 `_navValid = (ver !== undefined && idleCount === 0)`。
  - `resetForLevel()` 须复位 `this._navValid = false; this._navGrid = null;`。

### 3.4 数值与色板真源
- 零新增魔法数字、零新增颜色、零改动 `systems-index.md §3` 冻结常量。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无（零新增 `.ts`、零新增 `.meta`）

### 允许修改
- `games/beads/src/entities/grid.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/tests/board-camera.test.ts`
- `games/beads/tests/snapshot-shards.test.ts`
- `pnpm run framework:sync` 自动同步的 3 份 Cocos 镜像：
  - `games/beads/cocos/assets/scripts/game/entities/grid.ts`
  - `games/beads/cocos/assets/scripts/game/game/beads-game/snapshot-projection.ts`
  - `games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`
- `production/specs/beads-refactor-wave-d1-snapshot-nav-perf/tasks.md`
- `production/specs/beads-refactor-wave-d1-snapshot-nav-perf/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `systems/consume-order.ts`、`systems/placement.ts`、`board-interaction-coordinator.ts`（Wave D2 专属）
- ⛔ `game/beads-game/solver-fx-queue.ts`（Wave D3 专属）
- ⛔ `game/beads-game.ts`、`tests/__fixtures__/**`（`ui-golden` 夹具）、`tools/scripts/bench-beads-phase0.mjs`、`packages/framework/**`

## 5. Out of Scope（明确不做）

- ❌ 不改 `beads-game.ts` 或 `collectMisplacedGroup`
- ❌ 不改 `bench-beads-phase0.mjs` 或 `ui-golden` 基线夹具
- ❌ 不改渲染层跳帧策略（`K-102`）
- ❌ 不采集 `[R]` 真机/微信开发者工具数据（本单标注 `[R]` 留白待后续补测）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（缓存命中与收益）
- **WHEN** 棋盘未发生写操作时连续调用 `game.snapshot`（`L00016` / `L00029`）
- **THEN** `projectPlayShard` 跳过全盘循环，且同场景基准下 `idle.snapshot p50` 较基线（`0.040 ms` / `0.076 ms`）下降 **≥ 50%**，`cameraNav.snapshot p50` 较基线（`0.040 ms` / `0.064 ms`）下降 **≥ 40%**；`ui-golden` 15/15 零漂移。

### Scenario: 单遍箭头优先级等价
- **WHEN** 相机放大且 `selected >= 0` 时，分别处于：① 带内有同色 `empty`；② 0 空格有屏外挡路豆；③ 带内有挡路豆但屏外仍有同色 `empty` 空格
- **THEN** ① 不亮箭头；② 指向最近挡路豆；③ **仍指向屏外最近 `empty` 空格**（不被带内挡路豆误短路）。

### Scenario: 边界 / 失效 / Mock 兼容
- **WHEN** 执行 `fill` / `retrieve` / `setBead`（换色）/ `clearCell`、切换棋盘实例或尺寸、`resetForLevel()`、`idleHintCount() > 0`、或 test mock 未提供 `grid.version`
- **THEN** 对应操作必须穿透缓存立即刷新；`fill`/`retrieve`/`setBead`（同色）/`clearCell` 失败或无变化分支不增加 `grid.version`。

### Scenario: 契约与异常回归
- **WHEN** 运行 `snapshot-shards.test.ts`、`board-camera.test.ts`、`ui-golden.test.ts`、`pnpm run verify`
- **THEN** 全部通过（`snapshot-shards` 写出面纯度与完备性无报错、`verify` 零 FAIL）。
