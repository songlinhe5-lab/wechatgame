# Checklist: Wave F1 · `config/tuning.ts` barrel 去耦与扇入棘轮

> 关联：`production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1410`

## 1. 契约与白名单
- [ ] 全部修改落在 `spec.md §4` 白名单内（140 个签发 importer + 守卫两件 + 本包 tasks/checklist + 镜像 `.ts`）
- [ ] `spec.md` 文首含「上下文读取预算声明」
- [ ] 官方 `tuningBarrelFanIn.count ≤ 40` 且 `runtimeCount ≤ 40`；`beads-game.ts` 已退出 barrel
- [ ] 未改任何测试；未删 `config/tuning.ts` barrel；未放宽 `fileRatchets`；未改 `BEADS_SLICE_*`
- [ ] 留在剩余名额的 importer 已逐条登记路径与理由
- [ ] 未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：无新增 `cc` / DOM / `wx` 依赖
- [ ] L4/L5：未使用 `Math.random()`；未改渲染状态所有权
- [ ] 只改 import，无逻辑/数值漂移；无新增替代 barrel

## 3. 测试覆盖与自动化门禁
- [ ] 零改测试；既有 vitest 全绿（无跳过/假绿）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:arch:selftest`：`FAIL = 0`，`7/10/42` 精确相等，且 `tuningBarrelMaxFanIn === 40`
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run framework:sync:check` 通过
- [ ] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**（`beads-game.ts` 仍留拆分候选属预期）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 已执行 `pnpm run framework:sync`，镜像仅为 `.ts`，无 `.meta`
- [ ] 未改 UI 几何/颜色；`ui-golden` 若被全量门禁覆盖则须零漂移

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1410` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1410` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
