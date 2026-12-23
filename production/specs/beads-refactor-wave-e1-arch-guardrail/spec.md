# Wave E1 · 双维体量棘轮与切片/载荷隔离门禁固化 Spec

- **Feature**: `beads-refactor-wave-e1-arch-guardrail`
- **Task ID**: `WXG-T-1399`
- **Target**: `tools`（守卫覆盖 `games/beads/src/**`）
- **Task Type**: `guardrail`（纯 CI / 脚本守卫固化，零业务源码改动）
- **Orchestration Mode**: `跨域编排子包`（Wave E 收官波 · 全架构重构系列最终包）
- **Base Commit**: `e6ff53213fcb416624c6537de7ca9a2620b3f548`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v2.0 §0 P4、§2.4 R-1/R-7/R-8、§6.2）
  - `production/plans/beads-refactor-baseline.md`（§1.2、§3、§8 E1）
  - `tools/scripts/lib/context-tokens.mjs`（`estimateTokens` 统一口径）
  - 命中教训：`K-003`、`K-089`、`K-106`、`K-144`、`K-045`

## 1. Why

Wave A–D（Phase 0 + `A1–A3` + `B1–B7` + `C1–C6` + `C1-R2–C6-R2` + `D1–D3`）已全部闭合：`>1,000L` 文件 `17→10`（Token 占比 `53.7%→29.2%`），生成载荷直引已全部收口至 `config/data-facade.ts`（3 条），`cycles=0`。为从结构上永久防止巨石反弹、生成数据泄漏、子切片反引宿主或同级切片横向交叉污染，本单将 5 条核心架构不变式固化进 `tools/scripts/check-architecture.mjs` 为严格 `FAIL`（exit 1），并由 `tools/scripts/arch-baseline.json` 锁定只减不增棘轮。

## 2. What Changes

- `tools/scripts/arch-baseline.json`（新增）: 锁定当前 `HEAD e6ff53213` 下的新文件硬上限、生成载荷白名单、存量同级运行边（7 条）、存量跨层反向边（10 条）与全部 42 个超标文件的双维体量棘轮（行数 + 估算 tok）。
- `tools/scripts/check-architecture.mjs`（修改）: 复用 `./lib/context-tokens.mjs::estimateTokens`，新增 4 个纯函数实现 5 条严格规则码（`R-8-generated-payload`、`R-1-child-to-host`、`R-1-slice-isolation`、`R-1-backward`、`R-7-size-ratchet`），打印覆盖自证计数（`K-106`），并扩充 `--selftest` 正/负用例（≥16 条 + 基线结构自检）。

## 3. 接口、数据与守卫契约

### 3.1 `tools/scripts/arch-baseline.json`（单一棘轮真源，键序稳定）
```json
{
  "version": 1,
  "generatedFromCommit": "e6ff53213fcb416624c6537de7ca9a2620b3f548",
  "newFileLimits": { "maxLines": 500, "maxTokens": 7500 },
  "generatedPayloads": {
    "files": ["config/levels-data.ts", "config/palettes-data.ts", "config/audioAssets.ts"],
    "allowedImporters": ["config/data-facade.ts"]
  },
  "legacySiblingEdges": [
    "game/beads-game/control-map.ts -> game/beads-game/hit-test.ts",
    "game/beads-game/hud-router.ts -> game/beads-game/hit-test.ts",
    "game/beads-game/step-hint-coordinator.ts -> game/beads-game/hit-test.ts",
    "game/beads-game/powerup-coordinator.ts -> game/beads-game/solver-fx-queue.ts",
    "game/beads-game/run-flow-coordinator.ts -> game/beads-game/effects-dispatch.ts",
    "game/beads-game/snapshot-projection.ts -> game/beads-game/menu-projection.ts",
    "view/bead-styles/diagonal-facet.ts -> view/bead-styles/facet-4.ts"
  ],
  "legacyBackwardEdges": [
    "config/levels.ts -> game/misplaced-assembler.ts",
    "config/skins/cool-violet.ts -> view/palette.ts",
    "config/skins/registry.ts -> view/palette.ts",
    "config/skins/warm-paper.ts -> view/palette.ts",
    "config/tuning/daily-challenge.ts -> view/meta-types.ts",
    "systems/clear-panel.ts -> game/state.ts",
    "systems/daily-challenge.ts -> game/difficulty.ts",
    "systems/daily-challenge.ts -> view/meta-types.ts",
    "systems/flow-modifiers.ts -> game/state.ts",
    "systems/pause-panel.ts -> game/state.ts"
  ],
  "fileRatchets": {
    "<sorted relative path under games/beads/src/>": { "maxLines": 0, "maxTokens": 0 }
  }
}
```
- `fileRatchets` 必须恰好覆盖 `HEAD e6ff53213` 下全部 **42 个**非生成超标文件（满足 `lines > 500 || estTokens > 7500`，键按字典序排列），每项值为 `{ "maxLines": Math.ceil(lines * 1.03), "maxTokens": Math.ceil(estTokens * 1.03) }`。
- **严禁**将 `generatedPayloads.files`（3 个）或未超标文件（其余 197 个）写入 `fileRatchets`。
- 存量边计数：`legacySiblingEdges` 恰好 **7 条**，`legacyBackwardEdges` 恰好 **10 条**，只减不增。

### 3.2 `tools/scripts/check-architecture.mjs` 新增 4 个纯函数与 5 条规则码

统一复用 `import { estimateTokens } from './lib/context-tokens.mjs';`（`K-003` 同口径）与既有 `beadImports(rel, source)` 解析器；4 个纯函数均须供生产扫描与 `--selftest` 共用（`K-089`、`K-144`）。

1. **`R-8-generated-payload`（FAIL）** — `generatedPayloadViolations(files, baseline)`：
   - `games/beads/src/**` 中除 `baseline.generatedPayloads.allowedImporters`（`config/data-facade.ts`）外，任何文件直接导入 `baseline.generatedPayloads.files`（**含 runtime 与 `import type` / `export ... from`**）即报 `FAIL`。
2. **`R-1-child-to-host`（FAIL）** — 并入 `sliceBoundaryViolations(files, baseline)`：
   - 6 个实现切片目录禁止**任何**（含 runtime 与 `typeOnly`）指向对应宿主主文件的导入：
     - `game/beads-game/` → `game/beads-game.ts`
     - `game/beads-game/feedback-fx/` → `game/beads-game/feedback-fx.ts`
     - `game/beads-shell/` → `game/beads-shell.ts`
     - `game/meta-state/` → `game/meta-state.ts`
     - `view/play-page/` → `view/play-page.ts`
     - `view/view-model/` → `view/view-model.ts`
   - 纯契约切片目录 `game/state/` 禁止 **runtime**（`!edge.typeOnly`）导入 `game/state.ts`（放行既有 `game/state/{fx,play}.ts` 的 `import type` 契约回引）。
3. **`R-1-slice-isolation`（FAIL）** — 并入 `sliceBoundaryViolations(files, baseline)`：
   - 受保护 9 个业务切片目录：`game/beads-game`、`game/beads-game/feedback-fx`、`game/beads-shell`、`game/meta-state`、`game/state`、`view/play-page`、`view/view-model`、`view/bead-styles`、`config/skins`（显式排除 `config/tuning`）。
   - 目录内禁止同目录 `!edge.typeOnly` 横向互引；仅放行：
     - ① 聚合入口：`basename(entry.file)` 为 `registry.ts` 或 `index.ts`；
     - ② 共享叶模块：`basename(edge.target)` 为 `types.ts` 或 `edge.target === 'view/play-page/shared.ts'`；
     - ③ `baseline.legacySiblingEdges` 登记的 7 条存量边。
   - **陈旧边提示**：实仓扫描时若 `legacySiblingEdges` 某条目已不存在，仅输出 `WARN`（不 `FAIL`）提示后续清理。
4. **`R-1-backward`（FAIL）** — `backwardLayerViolations(files, baseline)`：
   - 分层编号：`config`=0、`entities`=1、`systems`=2、`game`=3、`ui`=4、`view`=5。
   - `config/`、`entities/`、`systems/` 禁止导入（含 runtime 与 `typeOnly`）`game/`、`ui/`、`view/`，除非登记在 `baseline.legacyBackwardEdges`（10 条存量边只减不增；陈旧已消失边实仓输出 `WARN`）。
5. **`R-7-size-ratchet`（FAIL）** — `sizeRatchetViolations(files, baseline)`：
   - 跳过 `baseline.generatedPayloads.files`；
   - 计算 `lines = src === '' ? 0 : src.replace(/\r\n/g, '\n').split('\n').length` 与 `tokens = estimateTokens(src)`；
   - 上限取 `baseline.fileRatchets[rel] ?? baseline.newFileLimits`，任一维度超限即报 `FAIL`（message 须打印实际值与上限）。

### 3.3 覆盖自证（`K-106`）
- 非 `--json` 输出在 `check-architecture: OK` 行前/附注打印受守卫 `beads` 文件数、棘轮数与生成豁免数，例如：
  `beads guardrails: 242 files (42 ratcheted, 3 generated-exempt)`
- `--json` 输出保持既有 `{ violations, warnings, sceneFiles }` 顶级字段兼容（可仅在非 JSON 模式打印覆盖行，或附可选元数据，禁止破坏现有 JSON 结构）。

### 3.4 `--selftest` 扩展（自动接入 `selftest:fast` 与 `verify`）
- 新增 **≥ 16 条**正/负用例，覆盖全部 5 条规则码：
  - `R-8-generated-payload`：非门面 runtime/type 导入被拦、`config/data-facade.ts` 放行；
  - `R-1-child-to-host`：实现切片反引宿主（runtime/type）被拦、`game/state/` runtime 反引被拦、`game/state/` type-only 回引放行；
  - `R-1-slice-isolation`：新增同级互引被拦、`registry.ts`/`types.ts`/`shared.ts`/存量 legacy 边放行、`config/tuning` 排除；
  - `R-1-backward`：`systems/` 引 `game/`（含 type-only）被拦、登记 legacy 边放行；
  - `R-7-size-ratchet`：新文件超 500L 或超 7,500 tok（如单行高密度载荷）被拦、棘轮内文件放行、超棘轮上限被拦、生成载荷跳过；
  - `arch-baseline.json` 结构自检：`newFileLimits` 为 `500/7500`、与 `generatedPayloads.files` 零交集、全部 42 个棘轮键在磁盘真实存在、无重复/未排序异常。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `tools/scripts/arch-baseline.json`

### 允许修改
- `tools/scripts/check-architecture.mjs`
- `production/specs/beads-refactor-wave-e1-arch-guardrail/tasks.md`
- `production/specs/beads-refactor-wave-e1-arch-guardrail/checklist.md`

### 明确禁止触碰
- ⛔ `games/**`、`packages/**`（零业务源码改动、零测试改动、零 `.scene`/`.prefab`/`.meta`）
- ⛔ `tools/scripts/analyze-beads-arch.mjs`、`tools/scripts/check-split-candidates.mjs`、`tools/scripts/lib/context-tokens.mjs`
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（**盲审 PASS 后由盲审端统一闭合，执行端严禁提前改动或跑 `checklist §5`！**）

## 5. Out of Scope（明确不做）

- ❌ 不修改任何游戏源码或单元测试
- ❌ 不消除既有 7 条 `legacySiblingEdges` 或 10 条 `legacyBackwardEdges`（仅锁定只减不增）
- ❌ 不将 `check:split-candidates` WARN 观察档改为 error
- ❌ 不将 `>100L` 超长函数升级为 error

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（实仓全绿 + 覆盖自证）
- **WHEN** 运行 `pnpm run check:arch` 与 `pnpm run check:arch -- --json`
- **THEN** 均返回 EXIT 0、0 违例，非 JSON 输出打印 `beads guardrails: 242 files (42 ratcheted, 3 generated-exempt)`，JSON 输出保持 `{ violations, warnings, sceneFiles }` 合法可解析。

### Scenario: 5 条新规负样本必红 & 正样本/豁免放行
- **WHEN** 运行 `pnpm run check:arch:selftest`
- **THEN** 原有 56 条 + 新增 ≥16 条正/负用例与基线结构自检全部 PASS（`FAIL=0`）。

### Scenario: 陈旧 legacy 边降级提示
- **WHEN** `legacySiblingEdges` 或 `legacyBackwardEdges` 中某条边在实仓已消除
- **THEN** 输出 `WARN` 提示清理陈旧豁免，不报 `FAIL`（不阻断先减债后删表的合法流程）。

### Scenario: 全仓门禁与零业务改动
- **WHEN** 运行 `pnpm run selftest:fast` 与 `pnpm run verify`
- **THEN** `verify` 为 **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `git diff --name-only e6ff53213..HEAD` 仅含白名单内 4 个文件。
