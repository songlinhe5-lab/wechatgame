# Tasks: Wave A1 — 上下文检索隔离与本地 Code Map 工具化

> 关联 Spec：`production/specs/beads-refactor-wave-a1-context-infra/spec.md` ｜ Task ID：`WXG-T-1369` ｜ Base Commit：`22979eee6427ab2f6c01f68ae00990c09b62c751`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-a1-context-infra/`（WXG-T-1369）：
1. 完整阅读 `production/specs/beads-refactor-wave-a1-context-infra/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §7/§8 A1 行，以及命中的 `K-045` / `K-181` / `K-189` / `K-224` / `K-266` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5）；⛔ 严禁触碰 `games/beads/package.json`（并发脏件，K-045）、`games/beads/src/**`、`.vscode/settings.json` 中的 `files.exclude` 或 `genie.editCode.defaultDiffViewMode`；不得给 `analyze-beads-arch.mjs` 加 `--selftest`（K-181/K-189）；若必须改白名单外文件，立即停下回报。
4. 按依赖顺序完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾跑 `pnpm run verify`，更新 `checklist.md` 并回传工具调用报告表。不要 commit/push 未确认的并发脏件。
```

## Tasks

- [x] Task 1: `analyze-beads-arch.mjs` 支持 `--out=<path>` 与对应单测
  - [x] SubTask 1.1: 解析 `--out=<path>` 并实现落盘与空值报错
    - **目标文件**：`tools/scripts/analyze-beads-arch.mjs`
    - **具体改法**：在 CLI 参数解析中识别 `--out=` 前缀；空值或纯空白时向 stderr 打印报错并以非零码退出；有效值使用 `resolve(process.cwd(), val)` → `mkdirSync(dirname(abs), { recursive: true })` → `writeFileSync(abs, output, 'utf8')`，stderr 输出 1 行摘要（路径、行数、估算 tok），stdout 为空；不传 `--out` 时维持纯 stdout；更新顶部用法注释。⛔ 不加 `--selftest`。
    - **验证命令**：`node tools/scripts/analyze-beads-arch.mjs --code-map --out= && echo "SHOULD_FAIL" || echo "OK_NONZERO"`
  - [x] SubTask 1.2: 补 `--out=` 正常落盘与空值拒收单测
    - **目标文件**：`tools/scripts/analyze-beads-arch.test.mjs`
    - **具体改法**：使用 `os.tmpdir()` 临时目录 + 子进程调用：① `--code-map --out=<tmpFile>` 断言退出码 0、文件存在非空、stdout 为空、stderr 有 1 行摘要；② `--out=` 断言退出码非零且 stderr 含 `--out`。
    - **验证命令**：`node --test tools/scripts/analyze-beads-arch.test.mjs`

- [x] Task 2: 根 `package.json` 脚本与四端检索排除配置
  - [x] SubTask 2.1: 注册 `arch:analyze` 与 `ctx:codemap`
    - **目标文件**：`package.json`
    - **具体改法**：在 `scripts` 添加 `"arch:analyze": "node tools/scripts/analyze-beads-arch.mjs"` 与 `"ctx:codemap": "node tools/scripts/analyze-beads-arch.mjs --code-map --out=ctx/code-map.local.md"`，不改其他脚本与依赖。
    - **验证命令**：`pnpm run ctx:codemap && test -s ctx/code-map.local.md`
  - [x] SubTask 2.2: 更新 `.ignore`、`.cursorignore`、`.vscode/settings.json` 与 `.gitignore`
    - **目标文件**：`.ignore`、`.cursorignore`、`.vscode/settings.json`、`.gitignore`
    - **具体改法**：前三者在现有 `cocos/assets/scripts/...` 规则下追加 3 条生成载荷路径（`games/beads/src/config/levels-data.ts`、`games/beads/src/config/audioAssets.ts`、`games/beads/src/config/palettes-data.ts`），`.ignore` 与 `.cursorignore` 标注 `WXG-T-1369` 及 `rg -u --no-ignore` 逃生舱；`.vscode/settings.json` **仅**追加进 `search.exclude`（不动 `files.exclude` 和 `genie.editCode.defaultDiffViewMode`）；`.gitignore` 末尾追加 `ctx/code-map.local.md`（不忽略 3 个生成载荷）。
    - **验证命令**：`git status --short ctx/code-map.local.md && rg -l "LEVELS_DATA" games/beads/src/config/ ; rg -u --no-ignore -l "LEVELS_DATA" games/beads/src/config/levels-data.ts`

- [x] Task 3: 全量自验与收尾回传
  - [x] SubTask 3.1: 跑通 ignore 自测、工具单测与全量门禁
    - **目标文件**：`production/specs/beads-refactor-wave-a1-context-infra/checklist.md`
    - **具体改法**：逐项核验并勾选 `checklist.md` 中已验证项；确认 `git diff --name-only` 严格落在 `spec.md §4` 白名单内（除并发脏件 `games/beads/package.json` 不触碰不暂存）。
    - **验证命令**：`pnpm run ctx:ignore:selftest && node --test tools/scripts/analyze-beads-arch.test.mjs && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
