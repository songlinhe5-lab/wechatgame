# Checklist: ctx 索引器排除 .gitignore 目录修复

> 关联：`production/specs/ctx-indexer-gitignore-exclude/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1160` ｜ Base Commit：`ac09c18ff2fcddb98cff3957a68d26e6e5d99dbe`

## 1. 契约与白名单
- [ ] `git diff --name-only ac09c18f..HEAD` 与工作树改动仅含 `spec.md §4` 白名单路径（未夹带 `games/beads/package.json` 及两个未跟踪 `.meta`）
- [ ] `listMarkdown(root = ROOT)` 优先使用 `git ls-files --cached --others --exclude-standard -z -- '*.md'`，带显式 `maxBuffer`（≥ 64 MB，K-218），并过滤点目录、`SKIP_DIRS` 及磁盘软链（`ENOENT` 保留）
- [ ] 非 git 环境自动回退 `readdirSync` 走盘；`SKIP_DIRS` 已含 `'extensions'` 且保留 `'archive'`
- [ ] `ctx:ignore:selftest` 已同时登记 `package.json` 与 `tools/scripts/selftests.mjs::TIERS.fast`（K-181 / K-189）
- [ ] `ctx/index.json` 与 `HEAD` 路径集合对比：精确减少 28 个 `games/{beads,breakout}/cocos/extensions/**` README，零其他意外增删；文件由 `pnpm run ctx:build` 产出

## 2. 工程红线
- [ ] L1：未编辑 `.scene` / `.prefab` / `.meta`
- [ ] 未触碰 `games/**`、`packages/**`、`.gitignore`、`ctx/ROUTES.md`、`ctx/budget-exempt.json`
- [ ] 自测脚本全部清理临时目录（`rmSync` in `finally`），不污染工作树

## 3. 测试覆盖与自动化门禁
- [ ] TDD 红证据：S1、S2 在 Base Commit 源码上为红，失败摘要已记入回传报告（K-089）
- [ ] S1–S7 全部通过（`pnpm run ctx:ignore:selftest` exit 0）
- [ ] `pnpm run ctx:check`、`pnpm run kb:check`、`pnpm run check:links`、`pnpm run check:tasks` 全部通过
- [ ] `pnpm run selftest:fast` 与 `pnpm run selftest:heavy`（含 `ctx:selftest`、`ctx:usage:selftest`、`kb:selftest`）全部通过
- [ ] `pnpm run verify` 全量通过（**0 FAIL**）

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1160` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1160` 已执行并记录沉淀统计（如确认更新/补充 `K-058` 进展则同步刷新）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
