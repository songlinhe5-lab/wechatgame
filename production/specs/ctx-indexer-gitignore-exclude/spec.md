# ctx 索引器排除 .gitignore 目录修复 Spec

- **Feature**: `ctx-indexer-gitignore-exclude`
- **Task ID**: `WXG-T-1160`
- **Target**: `tools`（`ctx` 上下文索引装置）
- **Orchestration Mode**: `轻量单域（工具链缺陷修复 + 装置自测）`
- **Base Commit**: `ac09c18ff2fcddb98cff3957a68d26e6e5d99dbe`
- **Authoritative Sources**:
  - `tools/scripts/lib/context-index.mjs`（第 70 行升级路径注、`SKIP_DIRS`、`listMarkdown`、`dirtySet`、`resolveContent`、`buildIndex`、`freshnessIssues`）
  - `tools/scripts/check-context-budget.mjs`（`checkFreshness`、`checkStagedFreshness`）
  - `tools/scripts/selftests.mjs`（`TIERS.fast` 与 `guardCoverage` 完整性守卫）
  - `.gitignore`（第 85/95 行 `games/*/cocos/extensions/` 等被忽略目录）
  - `knowledge/lessons/` 命中条目：`K-058`（`.gitignore` 不等于排除出走盘索引产物）、`K-218`（`execFileSync`/`spawnSync` 捕获 stdout 必设 `maxBuffer`）、`K-181` / `K-189`（新增自测必入 `package.json` 与 `selftests.mjs::TIERS`）、`K-030`（索引新鲜度契约）、`K-089`（先证反例能红）、`K-036`（门禁全绿不替代实证）、`K-046`（领号查工作树全局最大号）

## 1. Why

当前 `pnpm run verify` 仅剩 1 项环境红：`selftest:fast` → `ctx:check` 在不同运行环境之间反复报「索引已过期：17 个新文件」，且 `ctx/index.json` 在每次跨环境提交时来回 `+9045` / `-9045` 行剧烈抖动。

**根因链（侦察实测已钉死）**：
1. `tools/scripts/lib/context-index.mjs::listMarkdown()` 用 `readdirSync` 递归走磁盘，只跳过点目录与硬编码 `SKIP_DIRS`（不含 `extensions`），不咨询 git / `.gitignore`（`K-058`）。
2. `games/*/cocos/extensions/` 在 `.gitignore` 中 ⇒ `git status --porcelain=v1` **不汇报**其中的 28 个扩展 README（`beads` 17 个 + `breakout` 11 个）⇒ `dirtySet()` 的 `dirty` 与 `untracked` 均不含它们 ⇒ `resolveContent()` 误把被 `.gitignore` 忽略的未跟踪文件当成「已跟踪且干净文件」，从工作树写进 `ctx/index.json`！
3. 在能读到 `cocos/extensions/` 的环境（本机 / 提权钩子）下这 28 个文件进入 `ctx/index.json`；在隔离 worktree / CI / 沙盒中读不到其中 17 个文件 ⇒ 重建时消失、校验时报「17 个新文件」，每次提交反复拉锯。

## 2. What Changes

- `tools/scripts/lib/context-index.mjs`：
  1. `SKIP_DIRS` 补充 `'extensions'`（作为非 git 回退走盘与 `checkStagedFreshness` 的双保险，并更新 `SKIP_DIRS` 顶部注释）。
  2. `listMarkdown(root = ROOT)` 升级为 **git 权威源优先 + 非 git 回退 `readdirSync`**：
     - 优先调用 `git ls-files --cached --others --exclude-standard -z -- '*.md'`（固定 `cwd: root`、`maxBuffer: 128 * 1024 * 1024` 守 K-218），天然排除所有 `.gitignore` 覆盖的未跟踪文件；
     - 叠加两层既有语义过滤：① 任意路径段以 `.` 开头或命中 `SKIP_DIRS` 一律排除（保留 `archive` 等设计排除，守 `kb:check ③`）；② 磁盘存在的符号链接（`lstatSync(full).isSymbolicLink()`）一律排除（与原 `entry.isFile()` 严格同口径，避免把 `my-skills/*/references/*.md` 的 14 个受跟踪软链误收进索引；磁盘缺失但已跟踪的 `ENOENT` 不排除，保留 WXG-T-026 HEAD 契约）；
     - 若 `git ls-files` 失败（非 git 目录或无 git），自动回退到既有 `readdirSync` 递归走盘（同样以 `root` 为根，跳过点目录与 `SKIP_DIRS`）。
- `tools/scripts/context-ignore-selftest.mjs`（新增）：在临时 `/tmp` 目录下验证 7 项核心不变式（见 §6），并在 `package.json` 注册 `ctx:ignore:selftest`、在 `tools/scripts/selftests.mjs::TIERS.fast` 入档（守 K-181 / K-189）。
- 重新运行 `pnpm run ctx:build` 刷新 `ctx/index.json`、`ctx/BUDGET.md`、`ctx/hot-files.md`（从 `ctx/index.json` 彻底清掉 28 个 `games/*/cocos/extensions/**` README；与 Base 对比应净减少 28 个文件、无其他文件意外增删）。

## 3. 接口、数据与数值契约

- **公开签名向后兼容**：`export function listMarkdown(root = ROOT): string[]` —— 无参调用完全兼容全部既有调用方（`buildIndex`、`freshnessIssues` 等）；可选参数 `root` 供自测传入隔离临时目录。
- **git 枚举口径**：
  ```js
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.md'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  ```
  - 实测（Base Commit）：无论在默认沙盒还是提权环境，经 `SKIP_DIRS` + 点目录 + 非软链过滤后，结果精确恒为 **581 个 `.md`**（较旧 `readdirSync` 的 609 个精确少了 28 个 `games/*/cocos/extensions/**` README，零误增、零误删）。
  - `-z` 禁用八进制转义，原生支持中文路径；结果统一经 `toPosix` 并 `.sort()` 保证字节稳定。
- **软链过滤精确规则**：
  ```js
  try {
    if (lstatSync(join(root, rel)).isSymbolicLink()) continue;
  } catch {
    // ENOENT：已跟踪但本地暂删的文件，交由 resolveContent 按 HEAD blob 兜底（WXG-T-026）
  }
  ```
- **非 git 环境防误判**：若 `root` 位于某父 git 仓内（如自测测非 git 回退路径），测试应传 `GIT_CEILING_DIRECTORIES` 或确保无 `.git`，函数内只认 `execFileSync` 成功与否（失败即回退 `readdirSync`）。
- **不改**：`check-context-budget.mjs` 的 `partitionEnvMissing` 保留不动；`kb:check ③` 依赖 `SKIP_DIRS.has('archive')` 不动；`LIMITS` / `FILE_CAPS` / `ctx/budget-exempt.json` 全部不动。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `tools/scripts/context-ignore-selftest.mjs`

### 允许修改
- `tools/scripts/lib/context-index.mjs`（仅 `SKIP_DIRS` 增 `'extensions'` 与注释、`listMarkdown` 改造及所需 `lstatSync` 导入）
- `package.json`（仅在 `scripts` 新增 `"ctx:ignore:selftest": "node tools/scripts/context-ignore-selftest.mjs"` 一行）
- `tools/scripts/selftests.mjs`（仅在 `TIERS.fast` 注册 `ctx:ignore:selftest` 一项）
- `ctx/index.json`、`ctx/BUDGET.md`、`ctx/hot-files.md`（**只能**由 `pnpm run ctx:build` / pre-commit 自动产出，⛔ 手改）
- `production/specs/ctx-indexer-gitignore-exclude/tasks.md`
- `production/specs/ctx-indexer-gitignore-exclude/checklist.md`

### 明确禁止触碰
- ⛔ `games/**`、`packages/**`、`docs/**`、`my-skills/**`、`memory/**`、`knowledge/**`（WXG-T-1159 执行端可能正在 `games/beads/` 施工，绝对零交集）
- ⛔ `tools/scripts/check-context-budget.mjs`、`tools/scripts/build-context-index.mjs`、`tools/scripts/kb-check.mjs` 及其他工具脚本
- ⛔ `.gitignore`、`ctx/ROUTES.md`、`ctx/budget-exempt.json`、`ctx/savings-baseline.json`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ 工作区并发未提交项：`games/beads/package.json` 与两份未跟踪 `.meta`（`audio.ts.meta`、`weapp-open-data.ts.meta`）不属于本单，⛔ add / 修改 / 删除

## 5. Out of Scope（明确不做）

- ❌ 移除 `check-context-budget.mjs` 中的 `partitionEnvMissing`（历史防误报兜底，零成本留存）
- ❌ 清理 `.gitignore` 中重复写的 `games/*/cocos/*` 区块
- ❌ 改动 `ctx/ROUTES.md` 或任何 B 门豁免条目
- ❌ 改动 `games/beads/` 任何业务代码或测试

## 6. 验收场景（WHEN / THEN）

> 全部写在 `tools/scripts/context-ignore-selftest.mjs`（使用 `mkdtempSync` 在 `os.tmpdir()` 建独立测试目录并在 `finally` 用 `rmSync(..., { recursive: true, force: true })` 清理，不污染工作树），严格 TDD：S1/S2 在 Base Commit 代码上**先红**，改完 `listMarkdown` 后全绿（K-089）。

### Scenario S1：`.gitignore` 忽略目录中的未跟踪 `.md` 被排除（含自定义目录名）
- **WHEN** 在临时 git 仓中写 `.gitignore` 忽略 `games/beads/cocos/extensions/` 与 `custom-ignored/`，创建未跟踪的 `games/beads/cocos/extensions/plug/README.md` 与 `custom-ignored/note.md`，以及已提交的 `docs/ok.md`
- **THEN** `listMarkdown(tmpRepo)` 仅含 `docs/ok.md`，不含两条被忽略路径（Base Commit 源码会扫出两条 ⇒ **TDD 必红**）

### Scenario S2：`.gitignore` 忽略的单个文件模式（如 `*.local.md`）同样被排除
- **WHEN** `.gitignore` 写 `*.local.md`，工作树放未跟踪的 `docs/scratch.local.md`
- **THEN** `listMarkdown(tmpRepo)` 不含 `docs/scratch.local.md`（Base Commit 源码会扫出 ⇒ **TDD 必红**）

### Scenario S3：受跟踪的 `.md` 符号链接不入索引（同原 `entry.isFile()` 口径）
- **WHEN** 临时 git 仓内创建真实文件 `docs/real.md` 与受跟踪符号链接 `my-skills/demo/ref.md -> ../../docs/real.md` 并提交
- **THEN** `listMarkdown(tmpRepo)` 含 `docs/real.md`，**不含** `my-skills/demo/ref.md`

### Scenario S4：`SKIP_DIRS`（`archive`）与点目录（`.cursor`）即使已跟踪仍被排除
- **WHEN** 临时 git 仓内提交 `knowledge/archive/old.md` 与 `.cursor/rules/r.md`
- **THEN** `listMarkdown(tmpRepo)` 二者均不包含

### Scenario S5：已跟踪但磁盘暂删的 `.md` 仍留在列表中（守 WXG-T-026 HEAD 契约）
- **WHEN** 临时 git 仓内提交 `docs/deleted-local.md` 后在磁盘 `unlinkSync` 删除（不 `git rm`）
- **THEN** `listMarkdown(tmpRepo)` 仍包含 `docs/deleted-local.md`

### Scenario S6：中文文件名与未忽略的未跟踪 `.md` 正常列出
- **WHEN** 临时 git 仓内提交 `docs/中文设计.md`，并新建未忽略的未跟踪文件 `docs/draft.md`
- **THEN** `listMarkdown(tmpRepo)` 同时包含精确的 `'docs/中文设计.md'`（无八进制转义）与 `'docs/draft.md'`

### Scenario S7：非 git 目录自动回退 `readdirSync`（含 `SKIP_DIRS` 保底 `'extensions'`）
- **WHEN** 在非 git 临时目录（运行子进程并设 `GIT_CEILING_DIRECTORIES` 阻止向上发现父 git 仓）放入 `docs/a.md`、`games/x/cocos/extensions/README.md`、`knowledge/archive/old.md`、`.hidden/h.md`
- **THEN** `listMarkdown(nonGitDir)` 仅返回 `['docs/a.md']`

### Scenario S8：本仓真实产物校验 + 双环境一致性 + 全量门禁
- **WHEN** 运行 `pnpm run ctx:build` 后分别检验 `ctx/index.json`、`pnpm run selftest:fast`、`pnpm run selftest:heavy` 与 `pnpm run verify`
- **THEN**
  1. `ctx/index.json` 中不含任何 `cocos/extensions/` 路径，较 Base Commit 精确减少 28 个扩展 README，零其他路径意外增删；
  2. `pnpm run ctx:ignore:selftest`、`pnpm run ctx:check`、`pnpm run selftest:fast`、`pnpm run selftest:heavy`、`pnpm run kb:check`、`pnpm run check:links`、`pnpm run check:tasks` 全部 exit 0；
  3. **`pnpm run verify` 达到 0 FAIL**（全绿）！
