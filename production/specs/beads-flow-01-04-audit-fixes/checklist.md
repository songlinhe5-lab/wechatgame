# Checklist: Track A（FLOW-01~04）独立回溯盲审统一修复

> 关联：`production/specs/beads-flow-01-04-audit-fixes/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1154`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未改写 `contracts/*.ts` 正文、`palette.ts`、`systems-index.md`、`ui-golden-scenes.ts`、`wxg-t-298-ui-golden.json`、`games/beads/package.json`、未追踪 `.meta` 及 `production/specs/beads-flow-06-onboarding/`）
- [ ] `ADR-0042` 已落盘且 `packages/framework/contracts.lock.json` 已通过 `--freeze --approve-rfc=ADR-0042` 重锁
- [ ] `spec.md §3` 全部 6×P0 + 11×P1 修法均已按契约落码

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` / `play-page.ts` / `bead-render.ts` 只读快照、不持有状态
- [ ] Focus Dim 不进 `tintFx(base)` 键空间（图集唯一键数 ≤ `色数 × 2`）且删除热路径 `mixWith` 分配；`tintBlitOpts.alpha` 严格复位无跨格串味

## 3. 测试覆盖与自动化门禁
- [ ] `spec.md §6` Scenario 1–10 全部覆盖且通过（含真实 `AudioScheduler` 五声音阶瀑布、取回零误音/零第 0 帧双震、槽位 `-1`/邻槽错藏、`UiScopeTree` 双臂层序、Sprint 清飞行池、相机退单指/屏外视口/弹窗优先级/点击格居中）
- [ ] `node tools/scripts/check-core-contracts.mjs` 退出码 `0`（0 违例）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm --filter @wxgame/framework exec vitest run` 与 `pnpm --filter @wxgame/beads exec vitest run` 全绿（`ui-golden.test.ts` 13/13 逐字节零漂移）
- [ ] `pnpm run verify` 全量核验通过（如存在既有无关 FAIL 须明列并确认非本单引入）

## 4. 框架镜像同步
- [ ] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 与 `pnpm run cocos:check` 全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1154`（及 `WXG-T-1146~1149` 盲审收口状态）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1154` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
