# Checklist: Wave F6 · 切片目录扩编与体量棘轮收紧

> 关联：`production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1411`

## 1. 契约与白名单
- [ ] 仅修改 `check-architecture.mjs`、`arch-baseline.json` 与本包 `tasks.md` / `checklist.md`
- [ ] `spec.md` 文首含「上下文读取预算声明」
- [ ] F1 / `WXG-T-1410` 已闭合后才开工
- [ ] `BEADS_SLICE_DIRS` 含原 9 项 + §3.1 新增 8 项，合计 17
- [ ] `BEADS_SLICE_HOSTS` 已追加 8 条，嵌套前缀位于短前缀之前
- [ ] 42 条棘轮已收到开工实测，键集未增删，`tuningBarrelMaxFanIn` 仍为 40
- [ ] 未宣称 beads 拆分候选清零；未归档规划；未移交 Track 5
- [ ] 未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] 零改 `games/**` 业务源码与测试
- [ ] 未放宽任何棘轮或 `newFileLimits`

## 3. 测试覆盖与自动化门禁
- [ ] `pnpm run check:arch` 通过（0 violation）
- [ ] `pnpm run check:arch:selftest`：`FAIL = 0`，快照计数为精确相等（禁止改成 `>`）
- [ ] 新目录隔离用例已补且全绿
- [ ] `pnpm run check:split-candidates` 仍列出 `games/beads/src/game/beads-game.ts`
- [ ] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [ ] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 不适用（本单零业务与零渲染改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1411` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1411` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
