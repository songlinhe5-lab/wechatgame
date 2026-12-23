# Checklist: Wave F3b · `view/skins-content.ts` 按装扮馆卡片与确认弹窗切片

> 关联：`production/specs/beads-refactor-wave-f3b-skins-content-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1403`

## 1. 契约与白名单
- [ ] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 个新子片 + `skins-content.ts` + `tasks/checklist.md`）
- [ ] **上下文读取预算声明**已列明（`skins-content.ts` ≈ 14.7k tok）
- [ ] **零修改 `games/beads/tests/**`**，全部 11 项既有导出与已有 re-export 100% 向后兼容
- [ ] `skins-content.ts` ≤320L / ≤4,000 tok，4 个新子片均 ≤450L 且 ≤6,000 tok
- [ ] 4 个新子片零同级 runtime 互引、零反引宿主、直连 `../../config/tuning/<subfile>.js`（零新增 barrel 导入）

## 2. 工程红线（L1–L5）
- [ ] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [ ] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值

## 3. 测试覆盖与全仓门禁
- [ ] 定向 6 套件全绿且 `ui-golden` 15/15 零漂移
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
- [ ] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `skins-content.ts` 退出 `check:split-candidates`

## 4. 提交纪律
- [ ] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [ ] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1403` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1403` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
