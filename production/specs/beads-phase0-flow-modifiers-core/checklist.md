# Checklist: Beads Phase 0A — Flow Modifiers Core

> 关联：`production/specs/beads-phase0-flow-modifiers-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1346`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界触碰 `view/**`、`tuning/motion.ts`、`dev/harness/**`、`systems-index.md`、`timer.ts` 或预存未提交件 `package.json`/`detail-tips.ts.meta`）
- [ ] 导出类型、函数签名、常量与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`flow-modifiers.ts` 与 `games/beads/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [ ] L4/L5：未使用 `Math.random()`；`BeadsGame` 不持有 `MetaState`；`projectPlayShard` 单行签名行末 `{` 未破坏
- [ ] 性能：`setFlowModifiers` 与 `resolveRunFlowModifiers` 仅在配置切换/开局调用，局内 `update`/`step` 零堆分配

## 3. 测试覆盖与自动化门禁
- [ ] `flow-modifiers.test.ts` 与回归用例完整断言了 `spec.md §6` 场景 1–6（未削弱既有断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `ui-golden.test.ts` **13/13 零漂移**
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过（含新建 `flow-modifiers.ts` 镜像）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1346` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1346` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
