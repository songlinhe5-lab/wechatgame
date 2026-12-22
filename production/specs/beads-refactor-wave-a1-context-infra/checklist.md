# Checklist: Wave A1 — 上下文检索隔离与本地 Code Map 工具化

> 关联：`production/specs/beads-refactor-wave-a1-context-infra/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1369`

## 1. 契约与白名单
- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（7 个目标文件 + `tasks.md`/`checklist.md`）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 `games/beads/src/**`、`games/beads/tests/**`、`packages/framework/**`、`ctx/ROUTES.md`、`AGENTS.md`
- [x] 未新建 `tools/scripts/gen-code-map.mjs`；未把 `ctx/code-map.local.md` 或 3 个生成载荷入库/`.gitignore` 错误配置

## 2. 工程红线与工具契约
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] `analyze-beads-arch.mjs` 未新增 `--selftest`（`K-181` / `K-189`）
- [x] `--out=` 空值退出码非零且 stderr 含 `--out` 错误说明；不传 `--out` 维持纯 stdout
- [x] `.vscode/settings.json` 仅修改 `search.exclude`，未触碰 `files.exclude` 与 `genie.editCode.defaultDiffViewMode`
- [x] `.ignore` / `.cursorignore` 均已标注 `rg -u --no-ignore` 逃生舱说明

## 3. 测试覆盖与自动化门禁
- [x] `node --test tools/scripts/analyze-beads-arch.test.mjs` 全绿（含 `--out=<tmpFile>` 与 `--out=` 空值新断言）
- [x] `pnpm run ctx:codemap` 退出码 0、`ctx/code-map.local.md` 非空且 `git status --short ctx/code-map.local.md` 为空
- [x] `rg -l "LEVELS_DATA" games/beads/src/config/` 不含 `levels-data.ts`
- [x] `rg -u --no-ignore -l "LEVELS_DATA" games/beads/src/config/levels-data.ts` 命中目标文件
- [x] `pnpm run ctx:ignore:selftest` 通过
- [x] `pnpm run verify` 全量门禁通过（若因沙箱 `spawn EPERM` 需非沙箱跑，保留真实输出）

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1369` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1369` 已执行并记录沉淀统计（活跃 267 / 归档 0 / 新补号 0 / nextId 271）
- [x] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
