# Checklist: Wave F3a · `view/meta-layout.ts` 按锚定菜单与二级弹窗切片

> 关联：`production/specs/beads-refactor-wave-f3a-meta-layout-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1402`

## 1. 契约与白名单
- [ ] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（2 个新子片 + `meta-layout.ts` + `tasks/checklist.md`）
- [ ] **零修改 `games/beads/tests/**`**，19 项既有导出符号 100% 兼容
- [ ] `meta-layout.ts` ≤500L / ≤7,000 tok，2 个新子片均 ≤450L / ≤6,500 tok
- [ ] 新子片零同级互引、零反引 `../meta-layout.js`、零新增 `config/tuning.js` barrel 导入
- [ ] `signinLayout`（含 `signinCellLayout(`）仍留在 `meta-layout.ts`

## 2. 工程红线（L1–L5）
- [ ] L1：未手工编辑或伪造 `.scene` / `.prefab` / `.meta`
- [ ] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值

## 3. 测试覆盖与全仓门禁
- [ ] 定向 10 套件全绿且 `ui-golden` 15/15 零漂移
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 通过
- [ ] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `meta-layout.ts` 退出 `check:split-candidates`

## 4. 提交纪律
- [ ] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [ ] 提交前核对 `git diff --cached --stat`，仅含白名单文件（`K-045`）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1402` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1402` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
