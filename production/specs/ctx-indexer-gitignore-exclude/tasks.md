# Tasks: ctx 索引器排除 .gitignore 目录修复

> 关联 Spec：`production/specs/ctx-indexer-gitignore-exclude/spec.md` ｜ Task ID：`WXG-T-1160` ｜ Base Commit：`ac09c18ff2fcddb98cff3957a68d26e6e5d99dbe`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/ctx-indexer-gitignore-exclude/`（WXG-T-1160，ctx 索引器排除 .gitignore 目录）：
1. 完整阅读 `production/specs/ctx-indexer-gitignore-exclude/spec.md`、`tasks.md`、`checklist.md`，以及 `tools/scripts/lib/context-index.mjs`（`SKIP_DIRS` / `listMarkdown`）、`tools/scripts/selftests.mjs` 与 `K-058` / `K-218` / `K-181` / `K-189` / `K-089` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：只改 `tools/scripts/lib/context-index.mjs`（`SKIP_DIRS` + `listMarkdown`）、新增 `tools/scripts/context-ignore-selftest.mjs`、在 `package.json` 与 `tools/scripts/selftests.mjs` 注册 `ctx:ignore:selftest`，并经 `pnpm run ctx:build` 刷新 `ctx/{index.json,BUDGET.md,hot-files.md}`，最后勾选本目录 tasks/checklist。⛔ 触碰 `games/**`、`packages/**`、`docs/**`、`.gitignore`、`ctx/ROUTES.md`、`check-context-budget.mjs`、`.scene/.prefab/.meta`；工作区里 `games/beads/package.json` 及两个未跟踪 `.meta` 不属于本单，⛔ add / 修改 / 删除。
4. 若你开始施工前发现 `origin/develop` 已有新的提交（如并发单 WXG-T-1159 已合入），请先 `git pull --ff-only` 再基于最新提交施工，并在回传报告注明实际起手 commit。
5. 严格 TDD：先写 `context-ignore-selftest.mjs` 并确认在旧版 `context-index.mjs` 上 S1/S2 必红，把红色失败输出记入回传报告，再改 `listMarkdown` 转绿。
6. 按依赖顺序完成 Task 1 → 4，每项跑通验证命令再勾选 `[x]`；收尾运行 `pnpm run ctx:ignore:selftest`、`pnpm run ctx:build`、`pnpm run ctx:check`、`pnpm run kb:check`、`pnpm run selftest:fast`、`pnpm run selftest:heavy`、`pnpm run check:links`、`pnpm run check:tasks` 与 `pnpm run verify`（验证 **0 FAIL**），更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 先写装置自测（TDD 红）
  - [ ] SubTask 1.1: 新建 `tools/scripts/context-ignore-selftest.mjs`
    - **目标文件**：`tools/scripts/context-ignore-selftest.mjs`
    - **具体改法**：纯 Node ESM，零外部依赖；按 `spec.md §6` 实现 S1–S7 七个用例，临时目录建在 `os.tmpdir()` 下，用 `try ... finally` 确保 `rmSync(..., { recursive: true, force: true })` 清理干净（⛔ 使用 shell `rm -rf`）。S7 测非 git 回退时使用子进程并设置 `GIT_CEILING_DIRECTORIES: dirname(nonGitDir)` 避免向上发现宿主 git 仓。每个用例输出清晰 pass/fail 行，汇总打印 `断言 N/N`，有失败时 `process.exit(1)`。
    - **验证命令**：`node tools/scripts/context-ignore-selftest.mjs`（期望：在 Base Commit 源码上 S1、S2 变红；把红色失败摘要记入回传报告）

- [ ] Task 2: 改造 `listMarkdown` 并注册自测（转绿）
  - [ ] SubTask 2.1: 修改 `tools/scripts/lib/context-index.mjs`
    - **目标文件**：`tools/scripts/lib/context-index.mjs`
    - **具体改法**：按 `spec.md §3`：① `SKIP_DIRS` 加入 `'extensions'` 并更新顶部注释（标明 WXG-T-1160 已升级为 `git ls-files` 权威源、`SKIP_DIRS` 留作设计排除与非 git 回退保底）；② `listMarkdown(root = ROOT)` 优先跑 `execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })`，依次过滤点目录 / `SKIP_DIRS`、过滤磁盘存在的符号链接（`lstatSync`；`ENOENT` 保留以守 WXG-T-026）、`toPosix` 去重并 `.sort()`；git 失败时回退到以 `root` 为根的 `readdirSync` 走盘。
    - **验证命令**：`node tools/scripts/context-ignore-selftest.mjs`（期望：S1–S7 全绿）
  - [ ] SubTask 2.2: 注册 `ctx:ignore:selftest` 到 `package.json` 与 `selftests.mjs`
    - **目标文件**：`package.json`、`tools/scripts/selftests.mjs`
    - **具体改法**：`package.json` `scripts` 增加 `"ctx:ignore:selftest": "node tools/scripts/context-ignore-selftest.mjs"`；`tools/scripts/selftests.mjs` 的 `TIERS.fast` 增加 `{ script: 'ctx:ignore:selftest', argv: ['node', `${S}/context-ignore-selftest.mjs`] }`（守 K-181 / K-189）。
    - **验证命令**：`pnpm run ctx:ignore:selftest && node tools/scripts/selftests.mjs --list | grep ctx:ignore:selftest`

- [ ] Task 3: 重建 `ctx` 索引并核对集合差
  - [ ] SubTask 3.1: 运行 `pnpm run ctx:build` 并核对 `ctx/index.json` 净差
    - **目标文件**：`ctx/index.json`、`ctx/BUDGET.md`、`ctx/hot-files.md`（由脚本产出）
    - **具体改法**：执行 `pnpm run ctx:build`，并用只读 node 单行命令比对 `HEAD:ctx/index.json` 与工作树 `ctx/index.json` 的 `files.map(f => f.path)` 集合差：确认仅移除 28 个 `games/{beads,breakout}/cocos/extensions/**` README，零其他文件增删，且结果不含任何 `extensions/` 路径。
    - **验证命令**：`pnpm run ctx:build && pnpm run ctx:check && pnpm run kb:check`

- [ ] Task 4: 全量自验与门禁（目标 `verify` 0 FAIL）
  - [ ] SubTask 4.1: 跑通 fast + heavy 自测档位与全量 `verify`
    - **目标文件**：不适用
    - **具体改法**：跑齐 `selftest:fast`、`selftest:heavy`（确认 `ctx:selftest` / `ctx:usage:selftest` / `kb:selftest` 全绿）、`check:links`、`check:tasks` 与 `pnpm run verify`。确认 `pnpm run verify` 达到 **0 FAIL**。
    - **验证命令**：`pnpm run selftest:fast && pnpm run selftest:heavy && pnpm run check:links && pnpm run check:tasks && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（必须先见红）
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

<!-- 盲审端（wxgame-handoff-review）在此追加 T-Fix-01..N -->
