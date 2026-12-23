# Checklist: Wave F0 · 超长函数 WARN 门禁、壳层模块地图与规划模板固化

> 关联：`production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1400`

## 1. 契约与白名单
- [ ] 全部修改严格落在 `spec.md §4` 硬白名单内（无新增文件）
- [ ] 未触碰 `arch-baseline.json`、其他业务源码/测试、`.scene/.prefab/.meta`
- [ ] `beads-shell.ts` 去注释前后逐字节一致（零逻辑改动）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 守卫与规范红线（`K-089` / `K-106` / `K-144`）
- [ ] `longFunctionViolations` 纯函数供生产与 `--selftest` 共用，跳过生成载荷
- [ ] 生产扫描仅输出 1 条 `R-7-long-function` 汇总 `WARN`（0 新增 FAIL），`--json` 结构兼容
- [ ] `--selftest` 既有 `7/10/42` 精确断言未放宽，新增 ≥3 条用例全绿（`PASS ≥ 84, FAIL = 0`）
- [ ] `wxgame-handoff-plan/SKILL.md` 与 `_template/{spec,checklist}.md` 已固化工作集预算、测试切片、直连 `config/tuning/<subfile>.js`

## 3. 自测与全仓门禁
- [ ] `pnpm run check:arch` EXIT 0（0 违例）
- [ ] `pnpm run check:arch:selftest` EXIT 0（`PASS ≥ 84, FAIL = 0`）
- [ ] `pnpm run check:links` 与 `pnpm run ctx:check` 全绿
- [ ] `pnpm run verify` 通过（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）

## 4. 提交纪律
- [ ] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [ ] 提交前核对 `git diff --cached --stat`，仅含白名单文件（`K-045`）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1400` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1400` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
