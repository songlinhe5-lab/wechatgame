# Wave F0 · 超长函数 WARN 门禁、壳层模块地图与规划模板固化 Spec

- **Feature**: `beads-refactor-wave-f0-governance-and-long-fn-warn`
- **Task ID**: `WXG-T-1400`
- **Target**: `tools`（另含 `beads-shell.ts` 纯文件头注释、`wxgame-handoff-plan` 与 `_template` 规范模板）
- **Task Type**: `guardrail`（零业务逻辑改动）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 1 · 与 `F2`/`F3a` 并行，零白名单交集）
- **Base Commit**: `1e0cdf6794a639616604bd87be2bdcdb3b927cc8`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §2.2 支柱 D、§5.5 Wave F、§6.2 第 5 条）
  - `tools/scripts/check-architecture.mjs`（Wave E1 + `1e0cdf679` 精确快照维护义务）
  - 命中教训：`K-045`、`K-089`、`K-106`、`K-144`
- **上下文读取预算声明**：`check-architecture.mjs`（按锚点读头部 + selftest 尾 + main 扫描段 ≈ 4k tok）+ `beads-shell.ts`（L1–L15 ≈ 0.3k tok）+ `wxgame-handoff-plan/SKILL.md`（≈ 1.5k tok）+ `_template/{spec,checklist}.md`（≈ 1.5k tok）≈ **7.3k tok**（远低于 60k）。

## 1. Why

Wave F 二期启动前，先把一期 v2.0 留下的 3 项低风险治理缺口一次性收口：① `§6.2` 第 5 条「>120L 超长函数汇总 `WARN`」接入 `check-architecture.mjs`（不阻断 CI）；② 补齐 `beads-shell.ts` 文件头「模块地图」注释（`R-6`）；③ 将工作集估算 tok 预算、新增单测 ≤400L 聚焦切片、新文件直连 `config/tuning/<subfile>.js` 固化进 `wxgame-handoff-plan/SKILL.md` 与 `production/specs/_template/`，从制度上防二期/新功能回退。

## 2. What Changes

- `tools/scripts/check-architecture.mjs`: 新增纯函数 `longFunctionViolations(files, baseline, maxLines = 120)`（基于 `typescript` AST），生产扫描汇总输出 1 条 `R-7-long-function` WARN，并扩充 `--selftest` ≥3 条用例。
- `games/beads/src/game/beads-shell.ts`: 仅在 L1–L13 文件头注释区补齐 7 个 `beads-shell/` 协作器模块地图（零代码改动）。
- `my-skills/wxgame-handoff-plan/SKILL.md`、`production/specs/_template/spec.md`、`production/specs/_template/checklist.md`: 固化工作集 tok 预算声明、新增单测 ≤400L 聚焦切片、beads 新切片禁新增 `config/tuning.js` barrel 导入。

## 3. 接口、数据与守卫契约

### 3.1 `tools/scripts/check-architecture.mjs`
- 引入 `import ts from 'typescript';`（全量 242 文件实测约 228ms，不拖慢 `verify`）。
- 新增纯函数（供生产扫描与 `--selftest` 共用，`K-089` / `K-144`）：
  ```js
  function longFunctionViolations(files, baseline, maxLines = 120)
  ```
  - 跳过 `baseline.generatedPayloads.files` 中列明的文件；
  - 用 `ts.createSourceFile(entry.file, entry.src, ts.ScriptTarget.Latest, false)` 遍历 AST，统计带 `node.body` 的 `FunctionDeclaration`、`MethodDeclaration`、`ConstructorDeclaration`，以 `endLine - startLine + 1 > maxLines` 判定命中；
  - 每条返回 `{ rule: 'R-7-long-function', file: entry.file, line: startLine, name, lines }`（函数名：构造函数为 `'constructor'`，其余取 `node.name?.getText(sf) ?? '(anon)'`）。
- **生产扫描行为**：若检出 `hits.length > 0`，按 `lines` 降序取 Top 5，仅输出 **1 条汇总 `WARN`**（仿 `L1` 风格，不刷屏 `verify`）：
  - `warn('R-7-long-function', beadsSrc, 0, \`检测到 ${hits.length} 个 >120 行函数（仅观察不阻断）；Top 5: ${top5}\`)`
  - **严禁**报 `FAIL`、**严禁**增加 `violations`、`--json` 顶级字段仍保持 `{ violations, warnings, sceneFiles }`，`process.exitCode` 语义不变。
- **`--selftest` 扩展（≥3 条）**：
  1. `≤120L` 函数放行（0 命中）；
  2. `>120L` 函数或方法触发 `R-7-long-function`；
  3. 生成载荷（`config/levels-data.ts` 等）即使含 `>120L` 函数亦跳过。
  - **硬纪律（`1e0cdf679`）**：保持既有 `arch-baseline.json` 结构自检 `7 / 10 / 42` 精确相等断言不动（**禁止**改为 `>`），总计 **`PASS ≥ 84, FAIL = 0`**。

### 3.2 `games/beads/src/game/beads-shell.ts` 模块地图（纯注释）
仅在文件头注释内补齐以下 7 个现有 `beads-shell/` 协作器（零改任何 import 或逻辑）：
- `replay-coordinator.ts`
- `meta-action-coordinator.ts`
- `gallery-daily-coordinator.ts`
- `menu-input-view-coordinator.ts`
- `menu-start-coordinator.ts`
- `progressive-transition-coordinator.ts`
- `shell-init-coordinator.ts`

### 3.3 规划模板与 Skill 固化
在 `my-skills/wxgame-handoff-plan/SKILL.md`、`production/specs/_template/spec.md`、`production/specs/_template/checklist.md` 中补齐三条精炼规则（严守 `ctx:check` 与 `check:links`）：
1. 交接包 `spec.md` 必含「上下文读取预算声明（必读文件估算 tok，>60k 须标 `#region` / 行区间）」；
2. 新增单测优先遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」，不向千行大测继续堆砌；
3. `games/beads/src` 新增/迁出切片文件一律直连 `config/tuning/<subfile>.js`，禁止新增 `config/tuning.js` barrel 导入。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无

### 允许修改
- `tools/scripts/check-architecture.mjs`
- `games/beads/src/game/beads-shell.ts`（**仅文件头注释区**）
- `my-skills/wxgame-handoff-plan/SKILL.md`
- `production/specs/_template/spec.md`
- `production/specs/_template/checklist.md`
- `production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/tasks.md`
- `production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/checklist.md`

### 明确禁止触碰
- ⛔ `tools/scripts/arch-baseline.json`（本单不改任何基线数值）
- ⛔ 除 `beads-shell.ts` 注释外任何 `games/**`、`packages/**` 源码与测试
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合，执行端留空 `checklist §5`）

## 5. Out of Scope（明确不做）

- ❌ 不拆分任何 `>120L` 函数（由 `F2`–`F5` 负责）
- ❌ 不将 `R-7-long-function` 升为 `FAIL`
- ❌ 不修改 `config/tuning.ts` 或任何现有 `tuning.js` import（由 `F1` 负责）
- ❌ 不放宽 `arch-baseline.json` 结构自检中的 `7/10/42` 精确断言

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（实仓汇总 WARN 不阻断）
- **WHEN** 运行 `pnpm run check:arch` 与 `pnpm run check:arch -- --json`
- **THEN** 均 EXIT 0、`violations = 0`，输出仅含 1 条 `R-7-long-function` 汇总 WARN（列总数与 Top 5），`--json` 结构保持 `{ violations, warnings, sceneFiles }` 合法可解析。

### Scenario: `--selftest` 正/负/豁免全绿
- **WHEN** 运行 `pnpm run check:arch:selftest`
- **THEN** 新增 ≥3 条 `R-7-long-function` 用例与原有 81 条全过，总计 `PASS ≥ 84, FAIL = 0`。

### Scenario: 零逻辑变更与门禁全绿
- **WHEN** 对比 `beads-shell.ts` 去注释前后文本，并运行 `pnpm run check:links && pnpm run ctx:check && pnpm run verify`
- **THEN** 去注释后逐字节一致，`check:links`/`ctx:check` 全绿，`verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**。
