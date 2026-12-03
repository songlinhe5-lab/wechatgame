# Checklist: TODO-UX-02 相机惯性 / 刹停 / 低倍放行 / 全景记忆边界单测

> 关联：`production/specs/beads-ux-02-camera-feel-tests/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1157` ｜ Base Commit：`a754f6a44e0da973f306fe39e9f8c051b81a62dc`

## 1. 契约与白名单
- [ ] 本单提交只含 `games/beads/tests/camera-feel.test.ts` 与本目录 `tasks.md` / `checklist.md`（钩子生成的 ctx 文件除外；无夹带 `games/beads/package.json` 等并发未提交改动）
- [ ] `games/beads/src/**`、`packages/framework/src/**`、既有测试文件、GDD 零改动
- [ ] 按 `spec.md §7` 裁定：未为 Q1 / Q2 现行为写断言；B 组每条有贴边约束前置断言；M 组未在聚焦补间中点胶囊；M6 钉住 Q3
- [ ] 未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：本单不改 `src/`，状态与 Base Commit 一致
- [ ] L4：新测试零 `Math.random()`
- [ ] L5：测试只读控制器状态；私有读取沿用 `(game as unknown as { _board })` 判例，未为测试扩公开 API
- [ ] 数据驱动：`spec.md §3` 所列常量全部 import，无冻结值字面量

## 3. 测试覆盖与自动化门禁
- [ ] spec §6 G1–G5、B1–B5、Z1–Z6、M1–M6 逐条有对应 `it`，标题含场景编号；无 `skip` / `only` / `todo`
- [ ] 几何一律从 `gridLayoutFor` 取数（K-085）；集成腿全部经 `gframe` 真输入链（K-038）
- [ ] 能红自证（tasks 5.1）四处变红已记录且已还原（K-089）
- [ ] `pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts` 全绿
- [ ] `pnpm --filter @wxgame/beads exec vitest run` 失败集与 Base Commit 逐条一致（零新增）
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 已跑：`SKIP` 已核实原因、不当作 `PASS`；存量失败照实记录

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 不适用：未改生产代码，无需 `framework:sync`、无需重抓金样本

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1157` 完成状态与实测摘要（新增用例数、全量通过数）
- [ ] 计划文档 `TODO-UX-02` 勾选与落地记录由收口方回填
- [ ] `pnpm run kb:sync -- --task=WXG-T-1157` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
