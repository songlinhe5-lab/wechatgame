# Wave A1: 上下文检索隔离与本地 Code Map 工具化 Spec

- **Feature**: `beads-refactor-wave-a1-context-infra`
- **Task ID**: `WXG-T-1369`
- **Target**: `tools`（仓库根配置 + `tools/scripts`）
- **Orchestration Mode**: `跨域编排子包`（Wave A 并行包 A1，与 A2 `WXG-T-1370` / A3 `WXG-T-1371` 白名单完全不相交，可 3 会话并行施工）
- **Change Type**: `context-infra`（纯工具与检索配置，零业务代码改动）
- **Base Commit**: `22979eee6427ab2f6c01f68ae00990c09b62c751`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md` v2.0（Context-First Isolation）
  - `production/plans/beads-refactor-baseline.md` §1.3 / §7 / §8 A1 行（`WXG-T-1368` 基线）
  - `docs/architecture/control-manifest.md`（L1–L5、§15 镜像排除先例 `WXG-T-420 T10`）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-181` / `K-189`（禁给分析脚本加 `--selftest`）、`K-265`（push 前 fetch）、`K-266`（大索引不入库）

## 1. Why

`WXG-T-1368` 实证显示：3 个自动生成数据载荷合计 **208,548 估算 tok**（`levels-data.ts` 171,374、`audioAssets.ts` 26,961、`palettes-data.ts` 10,213），且 `analyze-beads-arch.mjs --code-map` 输出 **2,904 行 / 28,393 估算 tok**（超 `ledger` 档 16,000 tok 上限约 77%）。本单在不改任何业务代码的前提下完成两件事：

1. 为 `analyze-beads-arch.mjs` 增加可选 `--out=<path>` 落盘开关，并在根 `package.json` 注册 `arch:analyze` 与 `ctx:codemap`（输出到已 gitignore 的 `ctx/code-map.local.md`，守 `K-266`）。
2. 在 `.ignore`、`.cursorignore`、`.vscode/settings.json`（仅 `search.exclude`）屏蔽 3 个生成载荷的默认检索面，提供 `rg -u --no-ignore` 逃生舱，不影响 Git、TypeScript 编译、Vitest 或 Cocos 构建。

## 2. What Changes

- `tools/scripts/analyze-beads-arch.mjs`:
  - 解析 `--out=<path>` 可选参数（缺省不传时保持纯 stdout 行为完全不变）。
  - 传入空值（如 `--out=` 或 `--out=   `）时向 stderr 打印明确错误并以非零退出码退出（不得静默回落 stdout 或写空文件名）。
  - 传合法路径时：`mkdirSync(dirname(absPath), { recursive: true })` 后 `writeFileSync(absPath, output, 'utf8')`；仅向 stderr 打印 1 行摘要（路径、行数、估算 tok）。
  - ⛔ 禁止新增 `--selftest`（守 `K-181` / `K-189`）；不改变既有 `--json` / `--code-map` / `--commits=` / `--src-dir=` 语义。
- `tools/scripts/analyze-beads-arch.test.mjs`:
  - 新增 2 组断言：① `--code-map --out=<tmpFile>` 写入非空文件、stdout 为空、stderr 含 1 行摘要；② `--out=` 空值退出码非零且不生成垃圾文件。
- `package.json`（仓库根）:
  - 在 `scripts` 增加两项（不改动任何既有脚本）：
    - `"arch:analyze": "node tools/scripts/analyze-beads-arch.mjs"`
    - `"ctx:codemap": "node tools/scripts/analyze-beads-arch.mjs --code-map --out=ctx/code-map.local.md"`
- `.ignore`:
  - 追加 3 个生成载荷路径与 `WXG-T-1369` 注释及 `rg -u --no-ignore` 逃生舱说明：
    - `games/beads/src/config/levels-data.ts`
    - `games/beads/src/config/audioAssets.ts`
    - `games/beads/src/config/palettes-data.ts`
- `.cursorignore`:
  - 追加同 3 条生成载荷路径与简短注释（说明仅排除生成载荷检索/索引，逃生舱同 `.ignore`）。
- `.vscode/settings.json`:
  - 仅在 `search.exclude` 追加同 3 条路径（value = `true`）；保留既有 `cocos/assets/scripts/{framework,game}/**` 与 `"genie.editCode.defaultDiffViewMode": "inline-review"`，⛔ 禁止改动 `files.exclude`。
- `.gitignore`:
  - 末尾追加 `ctx/code-map.local.md` 及 `WXG-T-1369` 单行注释（⛔ 禁止把 3 个生成载荷加进 `.gitignore`）。

## 3. 接口、数据与数值契约

- **CLI 参数契约**（`tools/scripts/analyze-beads-arch.mjs`）：
  - `--out=<path>`：可选；相对于当前工作目录 `resolve(process.cwd(), rawPath)` 或绝对路径。
  - 空值判定：`rawPath.trim().length === 0` ⇒ `stderr` 输出含 `--out` 用法提示，`process.exitCode = 1`（或抛错退出非零）。
  - 写入成功：`stdout` 保持空串；`stderr` 输出 1 行摘要，格式含目标路径、行数、`estimateTokens` 数值。
  - 未传 `--out`：与 Base Commit `22979eee6` 完全等价，纯 stdout 输出，零磁盘写入。
- **根 `package.json` 新增脚本名与命令**：
  - `"arch:analyze"`: `"node tools/scripts/analyze-beads-arch.mjs"`
  - `"ctx:codemap"`: `"node tools/scripts/analyze-beads-arch.mjs --code-map --out=ctx/code-map.local.md"`
- **检索排除路径精确集合（三处完全一致）**：
  - `games/beads/src/config/levels-data.ts`
  - `games/beads/src/config/audioAssets.ts`
  - `games/beads/src/config/palettes-data.ts`
- **本地产物忽略路径（仅 `.gitignore`）**：
  - `ctx/code-map.local.md`
- **数值与色板真源**：不涉及（零玩法数值、零 UI 颜色）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- 无（运行时本地生成的 `ctx/code-map.local.md` 被 `.gitignore` 忽略，不得入库）

### 允许修改
- `tools/scripts/analyze-beads-arch.mjs`
- `tools/scripts/analyze-beads-arch.test.mjs`
- `package.json`
- `.ignore`
- `.cursorignore`
- `.vscode/settings.json`
- `.gitignore`
- `production/specs/beads-refactor-wave-a1-context-infra/tasks.md`
- `production/specs/beads-refactor-wave-a1-context-infra/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/**`、`games/beads/tests/**`、`packages/framework/**`（含 A2/A3 所有文件）
- ⛔ `games/beads/package.json`（并发 Cocos 构建脏件，`K-045` / `K-224`）
- ⛔ `ctx/ROUTES.md`、`ctx/index.json`、`AGENTS.md`（不碰常驻预算文件）
- ⛔ `tools/scripts/check-architecture.mjs`、`tools/scripts/build-context-index.mjs`、`tools/scripts/context-ignore-selftest.mjs`
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ 禁止新建独立脚本 `tools/scripts/gen-code-map.mjs`（直接复用 `analyze-beads-arch.mjs --code-map --out=...`）

## 5. Out of Scope（明确不做）

- ❌ 不改任何业务代码或 `data-facade.ts`（归 A2 `WXG-T-1370`）
- ❌ 不加 `// #region` 注释锚点（归 A3 `WXG-T-1371`）
- ❌ 不把 `code-map` 提交进 git 或写入 `ctx/code-map.md`（守 `K-266`）
- ❌ 不把 3 个生成载荷加入 `.gitignore` 或 VS Code `files.exclude`（避免破坏文件树与 `listMarkdown`/构建行为）
- ❌ 不修改 `check-architecture.mjs` 或新增棘轮门禁（归 Wave E `E1`）
- ❌ 不新增 `--selftest` 开关到 `analyze-beads-arch.mjs`（守 `K-181` / `K-189`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（按需生成本地 code-map）
- **WHEN** 执行 `pnpm run ctx:codemap`
- **THEN** 退出码 0；`ctx/code-map.local.md` 非空（>2,500 行）；stderr 打印 1 行含路径/行数/tok 的摘要；`git status --short ctx/code-map.local.md` 输出为空（已被 `.gitignore` 忽略）。

### Scenario: 正常主路径（检索默认排除生成载荷 + 逃生舱可达）
- **WHEN** 执行 `rg -l "LEVELS_DATA" games/beads/src/config/` 与 `rg -u --no-ignore -l "LEVELS_DATA" games/beads/src/config/levels-data.ts`
- **THEN** 前者输出**不含** `levels-data.ts`；后者**命中** `games/beads/src/config/levels-data.ts`。

### Scenario: 边界 / 空值参数
- **WHEN** 执行 `node tools/scripts/analyze-beads-arch.mjs --code-map --out=`
- **THEN** 退出码非零，stderr 含 `--out` 报错信息，当前目录不产生异常文件。

### Scenario: 无 `--out` 向后兼容
- **WHEN** 执行 `node tools/scripts/analyze-beads-arch.mjs --json` 或 `--code-map`
- **THEN** 输出仍直接走 stdout，行为与 `22979eee6` 完全等价，零磁盘写入。

### Scenario: 现有 ignore 自测与全量门禁
- **WHEN** 执行 `node --test tools/scripts/analyze-beads-arch.test.mjs`、`pnpm run ctx:ignore:selftest`、`pnpm run verify`
- **THEN** 全部退出码 0（注意 `.vscode/settings.json` 合法 JSONC 且 `genie.editCode.defaultDiffViewMode` 原样保留）。
