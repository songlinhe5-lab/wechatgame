# Wave F5c · `game/beads-game.ts` 状态容器化收到千行内 Spec

- **Feature**: `beads-refactor-wave-f5c-beads-game-container-thin`
- **Task ID**: `WXG-T-1413`（收编挂账 `WXG-T-1412`）
- **Target**: `beads`
- **Task Type**: `non-pure-refactor`（玩法语义不变；允许静态门测试改路径/锚点；公共签名保留为宿主转发）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 5 · 与 `WXG-T-1414` 并行，白名单零交集）
- **Base Commit**: `3db2434330fc86528e7b0078d82c0bbc8d3a883d`（签发锚。开工时 `git fetch` 后按最新树复测宿主行数/tok 与静态门，见 `K-051` / `K-183`）
- **用户拍板（2026-12-24）**：
  1. 状态容器化 + 剩余方法体迁入协调器；宿主保留公共签名作转发。
  2. 允许静态门测试改路径/锚点；玩法不变。
  3. 顺做 `WXG-T-1412`：把 `__f5aWiringAnchor` 收到仍会触发 TS6133 的 private 未用成员。
  4. 本波不归档规划、不移交 Track 5；这两项等宿主真正掉到 `<1,000L` 且拆分候选清零后再开。
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §5.5.1 第 3 条、§5.5.3）
  - `games/beads/design/gdd/systems-index.md` §3（冻结常量唯一真源；本单不改数值）
  - `tools/scripts/arch-baseline.json`（`game/beads-game.ts` 棘轮 2125L / 33017 tok；`newFileLimits` 500L / 7500 tok）
  - `tools/scripts/check-split-candidates.mjs`（门：`>1000L`）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：`beads-game.ts` 按 `#region` 分段读，单次不超过约 8k tok，禁止一次整读 2,125L / 33,017 tok。分段：L1–147 头/导入 ≈ 2.8k；L148–244 模块类型 ≈ 1.3k；L246–688 字段袋 ≈ 8.7k（须再切半）；L690–774 构造 ≈ 1.2k；L776–1152 公共 API ≈ 3.7k；L1290–1562 局内流程 ≈ 3.7k；L1691–1814 落盘/命中 ≈ 2k；L1973–2122 快照/锚/工厂 ≈ 2.5k；其余 region 各 <2k。静态门测试按 §3.4 行号定点读 ≈ 3k。协调器只读各自 `*Host` 接口头 ≈ 4k。合计分段后工作集约 **30k tok**（低于一次 60k 整读禁令）。

## 1. Why

`games/beads/src/game/beads-game.ts` 签发实测官方口径 `split('\n').length` = **2,125L / 33,017 tok**，是 `check:split-candidates` 里 beads 仅剩的千行候选。F5a 已把构造装配迁出，纯搬迁到此为止：字段袋 **443L / 8,682 tok**（已超新文件 7,500 tok 上限，必须拆袋）；公共 API **377L**；局内流程 **273L**。把 309 个成员都改成 3 行转发，宿主仍约 1,272L。只有状态容器化 + 公共签名留 1 行转发，才能诚实收到 `<1,000L`。

## 2. What Changes

- 把宿主字段袋迁入 `game/beads-game/` 下至少两份状态容器（因 8,682 tok > 7,500）。
- 把仍留在宿主的方法体迁入既有协调器，或迁入同目录新操作文件；宿主公共签名保持原名、原参数、原返回类型，改为转发。
- 宿主官方行数 **`< 1,000`**，退出 `check:split-candidates`；收紧 `fileRatchets["game/beads-game.ts"]` 到完工实测，禁止放宽。
- 收编 `WXG-T-1412`：重算 `__f5aWiringAnchor`，只保留仍会触发 TS6133 的 private 未用成员；若已无此类成员则整锚删除。

## 3. 接口、数据与数值契约

### 3.1 宿主公共面（硬锁）
- `BeadsGame` 对外 getter / 方法的**名字、参数表、返回类型、可选参数默认值**零改动。签发复测：约 80 个 getter + 109 个方法。
- `BeadsGameOptions`、`createBeadsGame`、`export class BeadsGame` 路径与导出零改动。测试与壳层继续 `new BeadsGame` / `createBeadsGame`。
- 玩法、存档、事件、热路径分配语义不变。禁止改 `systems-index.md` §3。

### 3.2 状态容器
1. 新文件只允许落在已受保护的 `games/beads/src/game/beads-game/`（平铺）。禁止新建嵌套目录，禁止改 `BEADS_SLICE_DIRS` / `BEADS_SLICE_HOSTS`。
2. 每个新文件 ≤ **500L / 7,500 tok**。字段袋 8,682 tok，**至少拆成两份**，建议：
   - `run-state-play.ts`：盘面 / 托盘 / 时钟 / 选中 / 智能选珠
   - `run-state-progress.ts`：星账 / 解锁 / 身份镜像 / 存档句柄
   - 若仍超限，再增 `run-state-session.ts`（面板 / 调试 / 提示 / 特效旗标）
3. 同目录新文件之间 **零 runtime 互引**（`import type` 允许）。禁止反引 `../beads-game.ts`。直连 `../../config/tuning/<subfile>.js`，禁止新增 `config/tuning.js` barrel。
4. 容器字段可对宿主公开；外部调用方仍只走 `BeadsGame` 公共 API。禁止把容器类型从 `games/beads/src/index.ts` 新导出。

### 3.3 方法体迁出与转发
1. 优先把剩余方法体并入**已有**协调器；并入后不得突破该文件当前 `fileRatchets`。会超棘轮时，改落到同目录新操作文件（如 `progress-api-ops.ts`、`run-flow-ops.ts`），禁止放宽任何既有棘轮。
2. 宿主公共方法体改为单行或少量转发，例如 `expandTray(animate = true): boolean { return … }`。禁止为瘦身改公共签名。
3. 协调器 / wiring 继续通过既有窄 `*Host` 接口访问状态。若字段迁走后接口读点失效，允许改对应协调器或 wiring 的宿主面，但不得让切片反引宿主。
4. 构造函数保留 F5a 唯一一处 `const w = this as unknown as BeadsGameWiring;`。禁止新增第二处 `as unknown as` / `any`。

### 3.4 静态门（优先留宿主；留不住才改测试）
优先把下列字符串留在 `beads-game.ts`。只有留不住时，才改对应测试的路径/锚点，且**不得削弱断言**：

| 守卫 | 现行硬句 |
|---|---|
| `save-schema.test.ts` ① | `starsByUid` 只许出现在 `game/beads-game.ts`、`game/cloud-sync/crdt-merge.ts`、`game/save-schema.ts` |
| `save-schema.test.ts` ② | 宿主内 `levelIdentityKeys(` 恰 2 处；全 `src/game` 仅宿主有 |
| `save-identity-boot.test.ts` | `lastPlayedKey:` 行首恰 2 处；`unlockAcrossArc(index: number): void {`；`this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));`；`private _persistProgress()` 切到 `hit testing` 标记，切片内含 `collapseStars(this._starsByLevel, this._levelKeys)` 且不含 `levelIdentityKeys(` |
| `bead-style-settings.test.ts` | `cycle-bead-style` 串值白名单含 `game/beads-game.ts` |
| `skin-system.test.ts` | `cycle-skin` 白名单含 `game/beads-game.ts` |
| `game-view-decoupling.test.ts` | 宿主保留逐字 `import type { BeadsPalette } from '../view/palette.js';`；运行时 view 边仍为空；闭包 view 模块仍恰为 `view/palette.ts` |
| `vfx-theme-and-tray-skins.test.ts` | 宿主去注释后零裸 hex、零 `cc`、零 `Math.random` |

若 `starsByUid` / `levelIdentityKeys(` / `cycle-bead-style` / `cycle-skin` 迁出宿主，必须把新文件补进对应白名单，并保持「不得扩散到 view / shell」的原意。

### 3.5 `WXG-T-1412` 引用锚
- 瘦身后重算：只保留**声明为 private**、且类内已无读点、会触发 TS6133 的成员。
- 禁止按名字前缀判断可见性（`locateSelectedTrayTarget` 无下划线但仍是 private）。
- 公共成员不得留在锚内。
- 若重算后集合为空：删除 `__f5aWiringAnchor` 与前置 `// @ts-ignore TS6133`。
- 验收：`pnpm run typecheck` 0 错；TS6133 不回升。

### 3.6 体量与棘轮
- 官方行数只认 `split('\n').length`。验收：宿主 **`< 1000`**。
- tok 用 `tools/scripts/lib/context-tokens.mjs` 同口径。
- 完工后把 `fileRatchets["game/beads-game.ts"]` 收到实测值；键集默认仍 42。新文件走 `newFileLimits`，默认不新增棘轮键。若增删棘轮键，必须同步 `--selftest` 精确计数。
- 禁止放宽任何既有棘轮。

### 3.7 硬约束
- 与 `WXG-T-1414` 并行：本单禁止改 `flow-modifiers.ts` / `bead-outline.ts` / `dialog-shell.ts`。
- 两单都会跑 `framework:sync`。后闭合的一方必须在对方源文件落盘后重跑 `framework:sync:check`。
- 存量/环境红只报不修（`K-243`）。开工前 `git fetch`（`K-183`）。
- L1 禁手造或暂存 `.meta`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/run-state-play.ts`
- `games/beads/src/game/beads-game/run-state-progress.ts`
- `games/beads/src/game/beads-game/run-state-session.ts`（仅当两袋仍超 7,500 tok）
- `games/beads/src/game/beads-game/progress-api-ops.ts`
- `games/beads/src/game/beads-game/run-flow-ops.ts`
- `games/beads/src/game/beads-game/persist-ops.ts`
- 同目录追加件须在 `checklist.md` 登记理由与实测行数/tok
- 上述文件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（不含 `.meta`）

### 允许修改
- `games/beads/src/game/beads-game.ts` 及其 Cocos 镜像 `.ts`
- `games/beads/src/game/beads-game/*.ts` 既有协调器与宿主接口（不含 `board-camera/`、`feedback-fx/` 子目录，除非某协调器 Host 接口必须随字段搬家）
- `games/beads/src/game/beads-game/wiring/*.ts`
- 下列静态门测试（仅当 §3.4 字符串无法留在宿主时）：
  - `games/beads/tests/save-schema.test.ts`
  - `games/beads/tests/save-identity-boot.test.ts`
  - `games/beads/tests/bead-style-settings.test.ts`
  - `games/beads/tests/skin-system.test.ts`
  - `games/beads/tests/game-view-decoupling.test.ts`
  - `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- `tools/scripts/arch-baseline.json`（**只收紧** `game/beads-game.ts` 棘轮到完工实测；禁止改其他键的放宽；禁止改 `tuningBarrelMaxFanIn`）
- `production/specs/beads-refactor-wave-f5c-beads-game-container-thin/tasks.md`
- `production/specs/beads-refactor-wave-f5c-beads-game-container-thin/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/systems/flow-modifiers.ts`、`view/bead-outline.ts`、`view/dialog-shell.ts`（属 `WXG-T-1414`）
- ⛔ `BEADS_SLICE_DIRS` / `BEADS_SLICE_HOSTS`、`check-architecture.mjs`（除非 selftest 因棘轮键集变化必须改计数；默认不改）
- ⛔ `packages/**`、`games/breakout/**`、`systems-index.md` §3
- ⛔ 任何 `.scene` / `.prefab` / `.meta`
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审闭合后由盲审端回填）
- ⛔ 规划归档、`production/archive/`、Track 5 移交

## 5. Out of Scope（明确不做）

- ❌ 不改玩法数值、不改公共签名、不把容器类型对外导出
- ❌ 不清理 `WXG-T-1414` 的三处薄桶错位
- ❌ 不把 `beads-shell.ts` 再拆
- ❌ 不归档 Wave F 规划，不移交 Track 5
- ❌ 不借本单放宽棘轮或扩切片目录

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（宿主退出千行候选）
- **WHEN** 完工后测量 `games/beads/src/game/beads-game.ts` 的 `split('\n').length`，并跑 `pnpm run check:split-candidates` 与定向静态门测试
- **THEN** 宿主 `< 1000L`；beads 不再出现该文件为拆分候选；公共签名仍可被既有测试调用；静态门全绿。

### Scenario: 边界 / 新文件超限或协调器将破棘轮
- **WHEN** 某一状态袋或操作文件将超过 500L / 7,500 tok，或并入既有协调器会超过其 `fileRatchets`
- **THEN** 继续拆同目录新文件并在 checklist 登记；禁止放宽棘轮；禁止新建嵌套目录。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run check:arch && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误；`verify` 无本单引入的 FAIL；白名单外红项只报不修。`WXG-T-1412` 锚已按 §3.5 收口。
