# Checklist: 阶段 2 第三单——「匠人订单」满星后再玩约束与 207 关 Bot 可达性闭环

> 关联：`production/specs/beads-phase2-artisan-orders/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1231`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，未触碰 `ctx/savings-baseline.json` 与并发脏件）
- [ ] `ArtisanOrderKind`、`artisanOrderForLevel`、`evaluateArtisanOrder`、`clearArtisanOrderLabel`、`BeadsMeta.artisanOrderUids`、`MetaState.recordArtisanOrder`、`mergeBeadsMeta`、`BeadsEvents['level:cleared']` 与 `DetailArtisanOrderView` 签名与 `spec.md §3` 完全一致
- [ ] 严守 D-5：匠人订单全程零发豆、零免费道具，仅写 `artisanOrderUids` 与事件钩子
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`systems-index.md`、`save-schema.ts`、`play-page.ts`、金样夹具均零改动，`META_SAVE_VERSION` 未升版）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [ ] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（派单严格走 `fnv1a32`）；`buildRenderModel()` 只读、视图层不持有游戏状态；`clearArtisanOrder*` 仅进 `PANEL_SHARD_FIELDS`
- [ ] 热路径零分配 & ES5 合规：源码零对象 spread（`check:es5spread` 全绿）、渲染全量 `frame*` 换算（K-186）、零裸 hex 与无闸门 `console.log`

## 3. 207 关 Bot 可达性、测试覆盖与自动化门禁
- [ ] `tools/scripts/verify-artisan-orders.mjs` 已实跑全库 207 关并输出 `207/207 PASS (0 unreachable)`（豁免数与四类分布已记录于下方）
- [ ] `tests/artisan-orders.test.ts` 覆盖全部 Scenario 1–5，未削弱既有断言
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [ ] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [ ] 定向 `vitest` 与 `tests/ui-golden.test.ts` 全绿（13/13 零漂移，夹具零改动）
- [ ] `pnpm run verify` 全量门禁通过（如实披露 PASS/WARN/SKIP/FAIL，禁止把 SKIP 报 PASS）

## 4. Cocos 镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 2.7）与 `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md`（回填 `WXG-T-1231`）已更新
- [ ] `pnpm run kb:sync -- --task=WXG-T-1231` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
