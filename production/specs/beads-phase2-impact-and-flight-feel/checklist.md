# Checklist: 阶段 2 感官升级包 A——核心打击与飞行手感

> 关联：`production/specs/beads-phase2-impact-and-flight-feel/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1285`（收编 `WXG-T-1274` / `1275` / `243` / `1280`）

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，未触碰 `ctx/savings-baseline.json` 与并发脏件）
- [ ] `motion.ts` 新常量、`BeadMaterialImpactProfile` / `resolveBeadMaterialImpact` / `hapticForBatchImpact`、`scene-vfx.ts` 5 个纯函数包络、`BeadsSnapshot` 11 个特效片字段、`FeedbackFx` 与 `FilledBeadOptions.scaleX/scaleY` 签名与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`systems-index.md`、`audio.ts`、`effects-dispatch.ts`、`combo-vfx.ts`、`view-model.ts` 与金样本/封箱夹具均零改动）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（微星屑角度走黄金角确定性派生）；`buildRenderModel()` 只读、视图层不持有游戏状态；新增 11 个字段全部登记进 `FX_SHARD_FIELDS`
- [ ] 热路径零分配：`_impacts` 16 槽、快照数组、`impactScratch`/`impactRingScratch` 与 `beadDraft` 全量预分配复用，逐格显式复位 `scaleX/scaleY`（K-245 防串漏）；源码零对象 spread（过 `check:es5spread`）；零裸 hex（全部复用 `BEAD_HIGHLIGHT_HEX` / `WOOD_CONTROL_INK.goldAccent` / `endpointOf(inks, c).lit`）
- [ ] §3.8 红线：`batchPulseScale` 与 `neighborRippleScale` 仅缩放零位移；所有包络单峰 0 往复（≤3Hz）；跨格错点降级 `armDenied` 不重启红框闪烁（≤2 次/秒）；`hapticForBatchImpact` 绝不输出 `heavy`；`reduceMotion` 全链路干净退化

## 3. 测试覆盖与自动化门禁
- [ ] `tests/impact-and-flight-feel.test.ts` 覆盖全部 Scenario 1–5，且既有 `fill-pop` / `flight-fx` / `feedback-vfx` / `bead-material-feedback` / `denied-press` / `ux03-render-baseline` 未削弱任何断言
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [ ] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [ ] 定向 `vitest`、`tests/ui-golden.test.ts`（13/13 零漂移）与封箱测试全绿
- [ ] `pnpm run verify` 全量门禁通过（如实披露 PASS/WARN/SKIP/FAIL，禁止把 SKIP 报 PASS）

## 4. 视觉基线与 Cocos 镜像
- [ ] 静态默认帧零新增图元，未改动任何金样本或封箱夹具（逐字节零漂移）
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1274/1275/243/1280`）与 `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8a`）已更新
- [ ] `pnpm run kb:sync -- --task=WXG-T-1285` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
