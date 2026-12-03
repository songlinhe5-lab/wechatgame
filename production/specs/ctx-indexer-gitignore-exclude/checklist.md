# Checklist: ctx 索引器排除 .gitignore 目录修复

> 关联：`production/specs/ctx-indexer-gitignore-exclude/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1160` ｜ Base Commit：`ac09c18ff2fcddb98cff3957a68d26e6e5d99dbe`
> 执行端自验回填：Trae，2026-12-03（实际起手 `655e1bea` = spec Base + 并发单 WXG-T-1159 + 本单交接包文档，本地与 `origin/develop` 已同步；§4 收尾闭环留待盲审通过后）

## 1. 契约与白名单
- [x] `git diff --name-only` 改动仅含 `spec.md §4` 白名单路径——实测 = `tools/scripts/lib/context-index.mjs` + `package.json` + `tools/scripts/selftests.mjs` + `ctx/index.json` + `ctx/hot-files.md`（`ctx:build` 产出，`ctx/BUDGET.md` 重建后字节无变化）+ 新增 `tools/scripts/context-ignore-selftest.mjs` + 本目录 tasks/checklist；未夹带 `games/beads/package.json` 与两个未跟踪 `.meta`（零 add / 零修改 / 零删除）
- [x] `listMarkdown(root = ROOT)` 优先 `git ls-files --cached --others --exclude-standard -z -- '*.md'`，`maxBuffer = 128 MB`（≥ 64 MB，K-218）、`stdio` 静默 stderr；过滤点目录段 / `SKIP_DIRS` 段 / 磁盘软链（`lstatSync`，`ENOENT` 保留守 WXG-T-026），`toPosix` 去重 `.sort()`
- [x] git 失败自动回退以 `root` 为根的 `readdirSync` 走盘；`SKIP_DIRS` 已含 `'extensions'` 且保留 `'archive'`（`kb:check` ③ PASS 佐证）
- [x] `ctx:ignore:selftest` 已同时登记 `package.json` scripts 与 `tools/scripts/selftests.mjs::TIERS.fast`（K-181 / K-189；`--list` 命中，fast 档 18/18 含本件）
- [x] `ctx/index.json` 与 HEAD 路径集合对比：**移除 11 / 新增 0**，移除项全部为 `games/beads/cocos/extensions/cocos-mcp-server/README.*`，零其他意外增删。**读数注记**：spec「28 个 / 581」为规划端环境读数——`cocos/extensions` 跨环境可见性不同正是本单根因（判例 K-058），HEAD 索引实际只固化了 11 个；本环境新列表 584 项，判定不变式（仅 extensions README 移除、零其他增删、结果不含任何 extensions 文件路径）全部成立。文件由 `pnpm run ctx:build` 产出，未手改

## 2. 工程红线
- [x] L1：未编辑 `.scene` / `.prefab` / `.meta`
- [x] 未触碰 `games/**`、`packages/**`、`.gitignore`、`ctx/ROUTES.md`、`ctx/budget-exempt.json`、`check-context-budget.mjs`（`partitionEnvMissing` 保留）
- [x] 自测脚本全部临时目录在 `os.tmpdir()` 下 `mkdtempSync`，`finally` 中 `rmSync(..., { recursive: true, force: true })` 清理（S7 用子进程 + `GIT_CEILING_DIRECTORIES` 测非 git 回退），不污染工作树

## 3. 测试覆盖与自动化门禁
- [x] TDD 红证据：旧版 `context-index.mjs` 上 `结果: PASS=6 FAIL=8`（exit 1），S1、S2 均红（`❌ S1/S2 收录已跟踪 docs/ok.md —— 实得 601 项`：旧签名忽略 `root` 参数直扫真实仓，且旧列表含 12 个本环境可见的 `cocos/extensions` README = 根因可视化）；S3–S7 同红。摘要已记入回传报告（K-089）
- [x] S1–S7 全部通过：`pnpm run ctx:ignore:selftest` exit 0（`断言 14/14`）
- [x] `pnpm run ctx:check`、`pnpm run kb:check`、`pnpm run check:links`、`pnpm run check:tasks` 全部通过
- [x] `pnpm run selftest:fast`（18/18，含 `ctx:check` 不再报「17 个新文件」）与 `pnpm run selftest:heavy`（5/5，含 `ctx:selftest`、`ctx:usage:selftest`、`kb:selftest`）全部通过
- [x] `pnpm run verify` = **25 PASS / 0 FAIL / 1 SKIP**——**0 FAIL 达成**；SKIP 仅 `check:size`（存量环境项，非本单引入，未越界改动）

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1160` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1160` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 5. 盲审记录（wxgame-handoff-review，2026-12-03）

- **结论**：PASS（0 P0 / 0 P1 / 1 P2），审阅范围 `873a7b92..3ba23f32`（`8cae5282` + `3ba23f32`）+ 工作树。
- **白名单**：仅含 `tools/scripts/lib/context-index.mjs`、`tools/scripts/context-ignore-selftest.mjs`、`package.json`（+1 行）、`tools/scripts/selftests.mjs`（+3 行）、`ctx/{index.json,hot-files.md}` 与本包 tasks/checklist；`games/**`、`.meta`、工作区并发脏文件零触碰。
- **集合差与双环境一致**：`873a7b92:ctx/index.json`（612 项）→ `HEAD`（584 项），精确移除 **28** 篇 `games/{beads,breakout}/cocos/extensions/**` README，新增 0、非扩展移除 0、结果零 `extensions/`；沙盒与提权环境下 `listMarkdown()` 均恒为 **584** 且 `ctx:check` 均 PASS。
- **真实逻辑变异**：禁用 `git ls-files` 分支只跑 `readdirSync` ⇒ S1/S2/S5 变红（PASS=11 FAIL=3）；删软链过滤 ⇒ S3 变红（PASS=13 FAIL=1）。
- **门禁实测**：`ctx:ignore:selftest`（14/14）、`ctx:check`、`kb:check`、`selftest:fast`（18/18）、`selftest:heavy`（5/5）、`check:links`、`check:tasks` 全部 exit 0；**`pnpm run verify` = `PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0`**（全量 0 FAIL 达成！）。
- **P2-1**：`context-ignore-selftest.mjs:176-178` S7 注释写 `realpath` 但代码调 `resolve`（macOS 默认 `os.tmpdir()` 无 `/tmp` 软链，仅 `TMPDIR=/tmp` 时有差异，不阻断）。

