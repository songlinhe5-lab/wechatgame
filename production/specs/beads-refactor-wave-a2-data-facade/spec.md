# Wave A2: 生成数据载荷单点 Facade 收口 Spec

- **Feature**: `beads-refactor-wave-a2-data-facade`
- **Task ID**: `WXG-T-1370`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave A 并行包 A2，与 A1 `WXG-T-1369` / A3 `WXG-T-1371` 白名单完全不相交，可 3 会话并行施工）
- **Change Type**: `pure-refactor`（运行时行为零变化、零新逻辑、零字面量变更）
- **Base Commit**: `22979eee6427ab2f6c01f68ae00990c09b62c751`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md` v2.0
  - `production/plans/beads-refactor-baseline.md` §3 / §8 A2 行（`WXG-T-1368` 基线）
  - `docs/architecture/control-manifest.md`（L1–L5、ADR-0036 镜像同步）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-255`（禁止手造 Cocos `.meta`）、`K-265`（push 前 fetch）

## 1. Why

`WXG-T-1368` 实证显示：3 个巨型生成载荷（`levels-data.ts` 171,374 tok、`audioAssets.ts` 26,961 tok、`palettes-data.ts` 10,213 tok）当前存在 **9 条 runtime 直引边**（分散在 5 个业务文件）与 **12 条 type-only 直引边**。本单建立极薄（≤35 行）的同层聚合门面 `games/beads/src/config/data-facade.ts`，将 **9 条 runtime 直引边收口为 3 条（全部仅存在于 `data-facade.ts` 内部）**，保持导出语义、类型与运行时值 100% 等价（12 条 type-only 边不在本单，留待 Wave B `B7` 迁移薄契约）。

## 2. What Changes

- 新增 `games/beads/src/config/data-facade.ts`（≤35 行纯转发，零业务逻辑、零 `import` 副作用、零新常量）：集中转发 3 个生成载荷的全部现有公开导出（见 §3）。
- 修改 5 个业务文件的 import/export 源路径（不改任何逻辑或符号消费）：
  - `games/beads/src/config/audio-voices.ts:20`：`./audioAssets.js` → `./data-facade.js`（`AUDIO_ASSETS`）
  - `games/beads/src/config/levels.ts:37-38`：`./levels-data.js`、`./palettes-data.js` → 合并为 `./data-facade.js`（`LEVELS_DATA`, `type BeadsLevelRaw`, `PALETTES`）
  - `games/beads/src/game/difficulty.ts:26-27`：`../config/levels-data.js`、`../config/palettes-data.js` → 合并为 `../config/data-facade.js`（`LEVELS_DATA`, `PALETTES`）
  - `games/beads/src/view/palette.ts:10-11,76-77`：`../config/levels-data.js`、`../config/palettes-data.js` → 合并为 `../config/data-facade.js`（导入 `LEVELS_DATA`, `type BeadsLevelRaw`, `PALETTES`, `type BeadsPaletteEntry`；重导出 `BRANDS`, `getBeadBrand`, `type BeadBrand`）
  - `games/beads/src/index.ts:12`：**严禁写 `export * from './config/data-facade.js'`**（否则与 L44 `export * from './view/palette.js'` 中的 `PALETTES` / `BRANDS` / `getBeadBrand` 冲突！），必须改为显式重导出：`export { LEVELS_DATA, type BeadsLevelRaw, type LevelsData } from './config/data-facade.js';`
- 通过 `pnpm run framework:sync` 自动同步 Cocos 镜像 `games/beads/cocos/assets/scripts/game/**`（⛔ 不手改、不手造 `data-facade.ts.meta`）。

## 3. 接口、数据与数值契约

- **新增文件完整转发面** `games/beads/src/config/data-facade.ts`（≤35 行）：
  ```ts
  export {
    LEVELS_DATA,
    type BeadsLevelRaw,
    type LevelsData,
  } from './levels-data.js';
  export {
    PALETTES,
    BRANDS,
    getBeadBrand,
    type BeadsPaletteEntry,
    type BeadBrand,
  } from './palettes-data.js';
  export {
    AUDIO_ASSETS,
    AUDIO_ASSET_SIZES,
    AUDIO_ASSET_DURATIONS_MS,
  } from './audioAssets.js';
  ```
- **重导出冲突防线（必读）**：
  - `games/beads/src/index.ts:12` 只能显式导出 `LEVELS_DATA`、`type BeadsLevelRaw`、`type LevelsData`；不得 `export *`，避免与 `index.ts:44`（`./view/palette.js`）重复导出 `PALETTES`、`BRANDS`、`getBeadBrand`、`type BeadBrand`。
- **类型安全提示**：
  - `view/palette.ts:77` 原为 `export type { BeadBrand } from '../config/palettes-data.js'`；合并改指向 `./data-facade.js` 后仍保持 `type-only` 语义，不会引入额外 runtime 边。
- **数值与色板真源**：不涉及（零修改字面量与色板值）。
- **Cocos `.meta` 边界**：`games/beads/cocos/assets/scripts/game/config/data-facade.ts.meta` 属于 L1（`K-255`），由 Cocos Creator 3.8.8 GUI 打开工程时自动生成；本单 `checklist.md` 标 `[R]`，严禁手造。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/src/config/data-facade.ts`
- `games/beads/cocos/assets/scripts/game/config/data-facade.ts`（**仅允许**由 `pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/config/audio-voices.ts`（仅 L20 import 行）
- `games/beads/src/config/levels.ts`（仅 L37–38 import 行）
- `games/beads/src/game/difficulty.ts`（仅 L26–27 import 行）
- `games/beads/src/view/palette.ts`（仅 L10–11、L76–77 import/export 行）
- `games/beads/src/index.ts`（仅 L12 export 行）
- `games/beads/cocos/assets/scripts/game/**`（**仅允许**上述 5 个文件经 `pnpm run framework:sync` 自动同步的对应镜像拷贝）
- `production/specs/beads-refactor-wave-a2-data-facade/tasks.md`
- `production/specs/beads-refactor-wave-a2-data-facade/checklist.md`

### 明确禁止触碰
- ⛔ 3 个生成载荷本体：`config/levels-data.ts`、`config/palettes-data.ts`、`config/audioAssets.ts`
- ⛔ 12 个 `type-only` 引用方（归 Wave B `B7`：`menu-projection.ts`、`beads-shell.ts`、`level-import.ts`、`state.ts`、`step-bounds.ts`、`ui/play-binding.ts`、`view/bead-outline.ts`、`level-select-view-model.ts`、`menu-signage.ts`、`meta-menu.ts`、`meta-types.ts` 等）
- ⛔ A1 文件（`.ignore`/`.cursorignore`/`.vscode/settings.json`/`.gitignore`/`package.json`/`analyze-beads-arch.*`）
- ⛔ A3 的 9 个巨石文件（除上面列出的 5 个文件，零重叠）
- ⛔ `games/beads/tests/**`、`packages/framework/**`、`games/beads/package.json`（并发脏件，`K-045`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，`K-255`）

## 5. Out of Scope（明确不做）

- ❌ 不迁移 12 条 `type-only` 生成载荷引用（归 Wave B `B7`）
- ❌ 不修改 `config/levels.ts:36 → game/misplaced-assembler.ts` 等 10 条既有分层反向违例（归 Wave E）
- ❌ 不拆分 `levels-data.ts` / `palettes-data.ts` / `audioAssets.ts` 或修改生成脚本
- ❌ 不修改 `check-architecture.mjs`（归 Wave E `E1`）
- ❌ 不手工伪造 `data-facade.ts.meta`（留 `[R]`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（runtime 直引边 9 → 3 且 0 环）
- **WHEN** 运行 `node tools/scripts/analyze-beads-arch.mjs --json`
- **THEN** `generatedPayloadDirectImports.filter(e => !e.typeOnly)` 长度为 **3**，且 3 条的 `file` 均为 `'config/data-facade.ts'`；`cycles.length === 0`。

### Scenario: 正常主路径（导出面零碰撞 & 类型检查通过）
- **WHEN** 运行 `pnpm run typecheck && pnpm run levels:check && pnpm run palettes:check && pnpm run check:arch && pnpm run framework:sync:check`
- **THEN** 全部退出码 0；`games/beads/src/index.ts` 无 TS2308 重复导出错误。

### Scenario: 边界 / 运行时与金样零漂移
- **WHEN** 运行 `pnpm --filter @wxgame/beads exec vitest run tests/levels.test.ts tests/palettes.test.ts tests/difficulty.test.ts tests/audio-asmr-assets.test.ts tests/ui-golden.test.ts`
- **THEN** 全部通过，`ui-golden` 15/15 零漂移。

### Scenario: 异常 / 回归防范
- **WHEN** 检查 `git diff --name-only`
- **THEN** 无任何 `.meta` 文件变更；3 个生成载荷本体零修改；`config/data-facade.ts` 行数 ≤35 行；`pnpm run verify` 全量通过。
