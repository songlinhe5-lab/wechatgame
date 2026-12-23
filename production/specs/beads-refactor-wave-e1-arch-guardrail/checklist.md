# Checklist: Wave E1 · 双维体量棘轮与切片/载荷隔离门禁固化

> 关联：`production/specs/beads-refactor-wave-e1-arch-guardrail/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1399`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（仅 `arch-baseline.json` + `check-architecture.mjs` + `tasks/checklist.md`）
- [x] 零改动 `games/**`、`packages/**`、`analyze-beads-arch.mjs`、`check-split-candidates.mjs`、`context-tokens.mjs`
- [x] `arch-baseline.json` 结构与计数精确：3 生成载荷 / 1 允许门面、7 条 `legacySiblingEdges`、10 条 `legacyBackwardEdges`、42 个超标文件棘轮（零生成载荷、字典序排列）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 守卫实现与红线（`K-003` / `K-089` / `K-106` / `K-144`）
- [x] 复用 `./lib/context-tokens.mjs::estimateTokens`（未另写第二套估算公式）
- [x] 4 个新纯函数供生产与 `--selftest` 共用，覆盖 `R-8-generated-payload`、`R-1-child-to-host`、`R-1-slice-isolation`、`R-1-backward`、`R-7-size-ratchet`
- [x] 非 JSON 输出明确打印 `beads guardrails: <N> files (<M> ratcheted, <K> generated-exempt)` 覆盖计数
- [x] 陈旧已消失的 legacy 边仅输出 `WARN` 提示清理，不阻断 `FAIL`
- [x] `--json` 仍返回合法 `{ violations, warnings, sceneFiles }`

## 3. 自测与全仓门禁
- [x] `pnpm run check:arch` EXIT 0（0 违例）
- [x] `pnpm run check:arch:selftest` EXIT 0（原有 56 + 新增 ≥16 条正/负用例与基线自检全绿，`FAIL=0`）
- [x] `pnpm run selftest:fast` 全绿
- [x] `pnpm run verify` 全量门禁通过（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）
- [x] `pnpm run check:links` 与 `pnpm run check:tasks` 通过

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件（无并发 WIP 混入，`K-045`）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1399` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1399` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
