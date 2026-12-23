# Tasks: Wave F0 · 超长函数 WARN 门禁、壳层模块地图与规划模板固化

> 关联 Spec：`production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/spec.md` ｜ Task ID：`WXG-T-1400`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/{spec,tasks,checklist}.md` 及 `K-045`、`K-089`、`K-106`、`K-144`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：零业务代码改动、`beads-shell.ts` 仅改头注、`arch-baseline.json` 与 `7/10/42` 精确断言禁动、禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通对应验证命令后再勾选 `[x]`；收尾跑 `pnpm run check:arch && pnpm run check:arch:selftest && pnpm run check:links && pnpm run ctx:check && pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [x] Task 1: `check-architecture.mjs` 接入 `R-7-long-function` 汇总 WARN 与 selftest
  - [x] SubTask 1.1: 新增 `import ts from 'typescript';` 与纯函数 `longFunctionViolations(files, baseline, maxLines = 120)`，生产扫描命中时输出 1 条汇总 `WARN`（列总数与 Top 5 函数名/行数，不进 `violations`）
    - **目标文件**：`tools/scripts/check-architecture.mjs`
    - **具体改法**：按 `spec.md §3.1` 跳过 `baseline.generatedPayloads.files`，统计带 `body` 的 `FunctionDeclaration`/`MethodDeclaration`/`ConstructorDeclaration` 行跨度 `> 120`；保持 `--json` 与 `process.exitCode` 兼容。
    - **验证命令**：`pnpm run check:arch && pnpm run check:arch -- --json | node --input-type=module -e "import fs from 'node:fs'; const j=JSON.parse(fs.readFileSync(0,'utf8')); console.log({v:j.violations.length,w:j.warnings.length}); if(j.violations.length!==0) process.exit(1);"`
  - [x] SubTask 1.2: 在 `--selftest` 新增 ≥3 条正/负/豁免用例（≤120L 放行、>120L 命中、生成载荷跳过），保持既有 `7/10/42` 精确断言不动
    - **目标文件**：`tools/scripts/check-architecture.mjs`
    - **具体改法**：沿用 `runSelftest()` 合成基线风格，`PASS ≥ 84, FAIL = 0`。
    - **验证命令**：`pnpm run check:arch:selftest`

- [x] Task 2: `beads-shell.ts` 补齐模块地图注释与模板规范固化
  - [x] SubTask 2.1: 仅在 `beads-shell.ts` 文件头注释区补齐 7 个 `beads-shell/` 协作器模块地图
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：对照 `spec.md §3.2` 精确列全 7 个文件名与一句话职责，严禁改动任何可执行代码或 import。
    - **验证命令**：`node --input-type=module -e "import {execSync} from 'node:child_process'; const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:])\/\/[^\n]*/g,'$1'); const a=strip(execSync('git show HEAD:games/beads/src/game/beads-shell.ts',{encoding:'utf8'})); const b=strip(execSync('cat games/beads/src/game/beads-shell.ts',{encoding:'utf8'})); if(a!==b) process.exit(1); console.log('beads-shell comments-only OK');"`
  - [x] SubTask 2.2: 在 `wxgame-handoff-plan/SKILL.md`、`production/specs/_template/spec.md`、`production/specs/_template/checklist.md` 固化工作集 tok 预算声明、新增单测 ≤400L 聚焦切片、beads 新切片直连 `config/tuning/<subfile>.js`
    - **目标文件**：`my-skills/wxgame-handoff-plan/SKILL.md`、`production/specs/_template/spec.md`、`production/specs/_template/checklist.md`
    - **具体改法**：简洁补齐，不突破 `ctx:check` 预算、不破坏 `check:links`。
    - **验证命令**：`pnpm run check:links && pnpm run ctx:check`

- [x] Task 3: 全量门禁自验与提交前检查
  - [x] SubTask 3.1: 运行 `pnpm run verify` 确认 **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，更新 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/checklist.md`
    - **具体改法**：核对 `git diff --cached --stat` 仅含白名单文件（`K-045`）。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 1 与 Task 2 相互独立；Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
