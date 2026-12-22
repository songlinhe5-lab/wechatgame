# Wave B1: 超长 `config/tuning` 四子文件分片拆分 Spec

- **Feature**: `beads-refactor-wave-b1-tuning-split`
- **Task ID**: `WXG-T-1372`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave B Batch 1 并行包 B1，与 B2a/B3/B5/B6 白名单完全不相交，可 5 会话并行施工）
- **Change Type**: `pure-refactor`（零数值变动、零导出面变动、零循环依赖）
- **Base Commit**: `2cc1591f8e4d9e1bd1728442250d686d432ad17b`
- **Authoritative Sources**:
  - `production/plans/beads-refactor-baseline.md` §1.2 / §3 / §8 B1 行
  - `games/beads/design/gdd/systems-index.md` §3（冻结常量唯一真源，本单零改动）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-255`（禁手造 `.meta`）、`K-265`（push 前 fetch）

## 1. Why

`config/tuning.ts` fan-in 高达 105，其下 4 个超长子文件合计 **75.6k tok**：`menu.ts`（1,290L / 23.2k tok）、`motion.ts`（1,087L / 19.8k tok）、`gameplay.ts`（1,060L / 18.1k tok）、`board.ts`（794L / 14.5k tok）。本单将这 4 个文件按高内聚语义拆为 150–400 行（**≤5,500 tok**）的同目录子片，**原 4 文件保留为薄重导出桶**，外部消费者与 `config/tuning.ts` 零改动。

## 2. What Changes

- 拆分 4 个超长子文件（具体切分名按真实语义块定稿，每片 150–400 行且 ≤5,500 tok）：
  - `games/beads/src/config/tuning/menu.ts` → 新增 `menu-*.ts`（如 `menu-layout.ts`、`menu-showcase.ts`、`menu-textures.ts` 等），`menu.ts` 仅保留 `export * from './menu-*.js'`
  - `games/beads/src/config/tuning/motion.ts` → 新增 `motion-*.ts`（如 `motion-board.ts`、`motion-vfx.ts`、`motion-combo.ts` 等），`motion.ts` 仅保留 `export * from './motion-*.js'`
  - `games/beads/src/config/tuning/gameplay.ts` → 新增 `gameplay-*.ts`（如 `gameplay-economy.ts`、`gameplay-powerups.ts`、`gameplay-flow.ts` 等）；**⚠️ 必守防坑**：`DIFFICULTY = Object.freeze(...)` **必须原样保留在 `gameplay.ts` 本体内**（`tests/difficulty.test.ts:140` 正则强断言该源码行）
  - `games/beads/src/config/tuning/board.ts` → 新增 `board-*.ts`（如 `board-geometry.ts`、`board-camera.ts`、`board-tray.ts` 等），`board.ts` 仅保留 `export * from './board-*.js'`
- 通过 `pnpm run framework:sync` 自动同步 Cocos 镜像（⛔ 禁手造任何新建子片的 `.meta`）。

## 3. 接口、数据与数值契约

- **公开导出全集不变**：原 4 文件（`menu.ts` / `motion.ts` / `gameplay.ts` / `board.ts`）以及 `config/tuning.ts` 导出的符号名、类型、数值与引用对象 100% 与 `Base Commit` 等价。
- **既有直引兼容性**：`view/dialog-shell.ts`、`tests/phase3-final-assembly.test.ts`、`tests/meta-menu-wall.test.ts:818`（直引 `tuning/menu.ts`），`systems/flow-modifiers.ts`、`view/menu-signage.ts`、`view/bead-outline.ts`、`tests/thumb-outline.test.ts`（直引 `tuning/board.ts`），`config/bead-material-feedback.ts`（直引 `tuning/motion.ts`）因薄桶保留而零改动兼容。
- **关键正则守卫防线**：`games/beads/tests/difficulty.test.ts:140` 断言 `readFileSync('config/tuning/gameplay.ts')` 匹配 `/DIFFICULTY = Object\.freeze\(/` ⇒ `DIFFICULTY` 声明必须留在 `gameplay.ts`，不得迁入子片，不得削弱测试。
- **拓扑约束**：子片之间严禁产生循环依赖（`cycles.length === 0`）；`check-frozen-values.mjs` 自动扫描 `tuning/**.ts`。
- **L1 边界**：所有新增 `games/beads/cocos/assets/scripts/game/config/tuning/*-*.ts.meta` 标 `[R]`，留待 Cocos Creator 3.8.8 GUI 生成（`K-255`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/config/tuning/menu-*.ts`
- `games/beads/src/config/tuning/motion-*.ts`
- `games/beads/src/config/tuning/gameplay-*.ts`
- `games/beads/src/config/tuning/board-*.ts`
- 上述新子片经 `pnpm run framework:sync` 自动生成的 `games/beads/cocos/assets/scripts/game/config/tuning/{menu,motion,gameplay,board}-*.ts`

### 允许修改
- `games/beads/src/config/tuning/menu.ts`
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/config/tuning/gameplay.ts`（保留 `DIFFICULTY = Object.freeze(...)` 本体 + 薄 `export *`）
- `games/beads/src/config/tuning/board.ts`
- 上述 4 文件经 `pnpm run framework:sync` 自动同步的对应 Cocos 镜像
- `production/specs/beads-refactor-wave-b1-tuning-split/tasks.md`
- `production/specs/beads-refactor-wave-b1-tuning-split/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/config/tuning.ts`（无需修改）
- ⛔ 任何 `games/beads/src/{game,view,systems,entities,ui}/**` 与 `games/beads/tests/**`
- ⛔ `games/beads/package.json`（并发脏件，`K-045` / `K-224`）
- ⛔ `packages/framework/**` 与任何 `.scene` / `.prefab` / `.meta` 文件（L1，`K-255`）

## 5. Out of Scope（明确不做）

- ❌ 不改任何数值、注释口径或导出名（不触碰 `systems-index.md §3`）
- ❌ 不改写任何外部消费者 import 路径
- ❌ 不拆分 `config/tuning.ts` 之外的其他 tuning 文件（仅 4 个超长子文件）
- ❌ 不削弱或修改 `difficulty.test.ts` 或 `meta-menu-wall.test.ts`
- ❌ 不手造新子片的 `.meta` 文件（留 `[R]`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（体量收口且零环）
- **WHEN** 运行 `node tools/scripts/analyze-beads-arch.mjs --json`
- **THEN** 所有新增 `{menu,motion,gameplay,board}-*.ts` 单片均 `estTokens <= 5500`；`cycles.length === 0`。

### Scenario: 静态守卫与正则测试零回退
- **WHEN** 运行 `pnpm run typecheck && pnpm run check:arch && pnpm run check:frozen-values && pnpm run framework:sync:check` 与 `pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts tests/meta-menu-wall.test.ts tests/thumb-outline.test.ts tests/phase3-final-assembly.test.ts tests/ui-golden.test.ts`
- **THEN** 全部通过，`difficulty.test.ts:140` 命中 `DIFFICULTY = Object.freeze(`，`ui-golden` 15/15 零漂移。

### Scenario: 边界 / 异常防线
- **WHEN** 检查 `git diff --name-only` 与 `pnpm run verify`
- **THEN** 无越界文件、无 `.meta` 变动、无数值漂移，`verify` 全量通过。
