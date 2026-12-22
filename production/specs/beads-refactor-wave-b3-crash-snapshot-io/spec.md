# Wave B3: `crash-snapshot-io.ts` 消除临时 `new BeadGrid` 与 Tray 直写 Spec

- **Feature**: `beads-refactor-wave-b3-crash-snapshot-io`
- **Task ID**: `WXG-T-1374`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave B Batch 1 并行包 B3，与 B1/B2a/B5/B6 白名单完全不相交，可 5 会话并行施工）
- **Change Type**: `bugfix`（消除 Tray 绕口字段直写、短快照尾槽残留隐患与临时 `new BeadGrid` 分配）
- **Base Commit**: `2cc1591f8e4d9e1bd1728442250d686d432ad17b`
- **Authoritative Sources**:
  - `production/plans/beads-refactor-baseline.md` §4 / §8 B3 行
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-265`（push 前 fetch）

## 1. Why

`WXG-T-1368` 基线实证：`games/beads/src/game/beads-game/crash-snapshot-io.ts` 在恢复/校验路径存在两处缺陷：
1. `L137` 与 `L146` 仅为求可填格数而临时 `new BeadGrid(pattern)`（分配整张格表对象）；
2. `L296-303` 绕过 `Tray` 封装直接写 `slot.state` / `slot.colorIdx`，且当 `snapshot.traySlots.length < tray.capacity` 时未清零尾部残留槽。

本单下沉零分配纯函数 `countFillableCells` 与 `Tray.restoreSlots` 唯一写口，快照格式 `version: 1` 100% 向后兼容。

## 2. What Changes

- `games/beads/src/entities/grid.ts`：
  - 新增导出纯函数 `export function countFillableCells(pattern: readonly string[]): number`（遍历每行每字符计数 `ch !== 'x' && ch !== '.'`，与 `BeadGrid` 构造器 L65–91 精确同口径；空数组/空行安全返 `0`）。
- `games/beads/src/entities/tray.ts`：
  - 新增方法 `restoreSlots(slots: readonly { readonly colorIdx: number }[]): void`：
    - 先按 `while (this.capacity < slots.length && this.expand()) {}` 扩容至所需档位（12 → 24 → 48）；
    - 再遍历 `0..this._slots.length - 1`：`i < slots.length && slots[i]!.colorIdx > 0` ⇒ `{ state: 'holding', colorIdx: slots[i]!.colorIdx }`；否则（含 `colorIdx <= 0` 或尾部残留槽）一律复位 `{ state: 'free', colorIdx: 0 }`。
- `games/beads/src/game/beads-game/crash-snapshot-io.ts`：
  - `L137` 改调 `countFillableCells(level.pattern)`；
  - `L146` 改调 `countFillableCells(buildStagePattern(stageIndex).pattern)`；
  - 若 `BeadGrid` 不再有其他引用，移除未用 import（替换/并入 `countFillableCells`）；
  - `L296-303` 替换为单行 `h.tray.restoreSlots(snapshot.traySlots);`。
- `games/beads/tests/in-level-snapshot.test.ts`：
  - 补充断言：① `countFillableCells` 与 `new BeadGrid(p).fillableTotal` 在正常/含 `x`/含 `.`/空盘一致；② `Tray.restoreSlots` 覆盖 12/24/48 槽扩容、短快照清零尾部陈旧槽与原 `selected` 态、非法 `colorIdx <= 0` 降级 `'free'`；③ 源码门禁断言 `crash-snapshot-io.ts` 无 `new BeadGrid(` 且无 `slot.state =` / `slot.colorIdx =`。
- 通过 `pnpm run framework:sync` 自动同步 3 份 Cocos 镜像（零新 `.meta`）。

## 3. 接口、数据与数值契约

- **新增导出签名**：
  - `entities/grid.ts`: `export function countFillableCells(pattern: readonly string[]): number`
  - `entities/tray.ts`: `restoreSlots(slots: readonly { readonly colorIdx: number }[]): void`
- **兼容性**：`CrashSnapshot` `version: 1` 序列化/反序列化格式零变更。
- **边界语义**：`countFillableCells([]) === 0`；`restoreSlots([])` 将全部槽位复位为 `'free' / 0`（并清选中态）；`slots.length > 48` 时停在顶档 48 槽不越界抛错。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无

### 允许修改
- `games/beads/src/entities/grid.ts`
- `games/beads/src/entities/tray.ts`
- `games/beads/src/game/beads-game/crash-snapshot-io.ts`
- 上述 3 文件经 `pnpm run framework:sync` 自动同步的对应 Cocos 镜像
- `games/beads/tests/in-level-snapshot.test.ts`
- `production/specs/beads-refactor-wave-b3-crash-snapshot-io/tasks.md`
- `production/specs/beads-refactor-wave-b3-crash-snapshot-io/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/game/beads-game.ts`、`games/beads/src/game/save-schema.ts`、`games/beads/tests/save-schema.test.ts`
- ⛔ 快照 `version: 1` 格式字段与既有 `decodeFilledBits` / `encodeFilledBits`
- ⛔ `games/beads/package.json`（并发脏件，`K-045` / `K-224`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）

## 5. Out of Scope（明确不做）

- ❌ 不改动 `save-schema.ts` 或存档版本
- ❌ 不重构 `capture()` 中其他临时数组或 `apply()` 的 `grid` 盖回逻辑
- ❌ 不触碰 `BeadGrid` 构造器或 `Tray` 其他方法语义

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（计数与托盘恢复等价）
- **WHEN** 校验正常/含 `x`/含 `.` 关卡可填格数并执行 `restoreSlots` 恢复 12/24/48 槽快照
- **THEN** `countFillableCells(pattern) === new BeadGrid(pattern).fillableTotal`；托盘自动扩容至对应档位并按序置 `'holding'` 与 `colorIdx`。

### Scenario: 边界 / 短快照与非法输入
- **WHEN** 传入空盘 `[]`、`restoreSlots` 传入短数组（如长度 2 覆盖已有 12 槽含 `selected` 与尾槽旧珠）、含 `colorIdx <= 0` 或超 48 槽
- **THEN** 空盘返 `0`；尾槽与 `selected` 全部清为 `'free' / 0`；非法色号降级 `'free' / 0`；超 48 槽停在顶档不抛错。

### Scenario: 源码门禁与回归测试
- **WHEN** 运行 `pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/in-level-snapshot.test.ts tests/save-schema.test.ts tests/ui-golden.test.ts && pnpm run verify`
- **THEN** 全部通过，`crash-snapshot-io.ts` 不含 `new BeadGrid(` / `slot.state =` / `slot.colorIdx =`，`ui-golden` 15/15 零漂移。
