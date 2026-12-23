# Checklist: Wave F0 · 超长函数 WARN 门禁、壳层模块地图与规划模板固化

> 关联：`production/specs/beads-refactor-wave-f0-governance-and-long-fn-warn/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1400`

## 1. 契约与白名单
- [x] 全部修改严格落在 `spec.md §4` 硬白名单内（无新增文件）
- [x] 未触碰 `arch-baseline.json`、其他业务源码/测试、`.scene/.prefab/.meta`
- [x] `beads-shell.ts` 去注释前后逐字节一致（零逻辑改动）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项
- ⚠️ 缺口登记（执行端 2026-12-23）：spec 指定验证命令 `harness:build` 自带镜像 sync，已将本单 `beads-shell.ts` 头注机械镜像到 `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`（白名单外）；**用户已拍板（选项 A）该镜像件随本单一并提交**（pre-commit 镜像门要求，仓内惯例）。

## 2. 守卫与规范红线（`K-089` / `K-106` / `K-144`）
- [x] `longFunctionViolations` 纯函数供生产与 `--selftest` 共用，跳过生成载荷
- [x] 生产扫描仅输出 1 条 `R-7-long-function` 汇总 `WARN`（0 新增 FAIL），`--json` 结构兼容
- [x] `--selftest` 既有 `7/10/42` 精确断言未放宽，新增 ≥3 条用例全绿（`PASS ≥ 84, FAIL = 0`）
- [x] `wxgame-handoff-plan/SKILL.md` 与 `_template/{spec,checklist}.md` 已固化工作集预算、测试切片、直连 `config/tuning/<subfile>.js`

## 3. 自测与全仓门禁
- [x] `pnpm run check:arch` EXIT 0（0 违例）
- [x] `pnpm run check:arch:selftest` EXIT 0（`PASS ≥ 84, FAIL = 0`）
- [x] `pnpm run check:links` 与 `pnpm run ctx:check` 全绿
- [x] `pnpm run verify` 通过（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）—— 首轮实测 24/1/0/3，三红逐条复跑归因 = 并发 F3a 会话 meta-layout 拆分在制品（暂存他人 WIP 后 `skin-system.test.ts` 20/20 通过；harness:build 报错仅其 meta-layout 件）；F3a（`afd693dd6`）/F2（`7c9c8d012`）收口后重跑全绿（`temp/f0-verify-rerun.log`）。

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 裁定的镜像件（`K-045`）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1400` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1400` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
