# Checklist: 微信云开发省配额核心重构与熔断护栏（WCA-02 + WCA-04..07）

> 关联：`production/specs/beads-cloud-quota-optimization/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1267`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰 `games/beads/package.json` 既有脏件）
- [ ] 导出类、函数签名、常量与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项
- [ ] `packages/framework/src/**` 与 `packages/framework/contracts.lock.json` **零改动**
- [ ] 未在 `games/beads/src/` 下新增任何 `.ts` 文件（零 `.ts.meta` 债）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 与 `games/*/src` 零 `cc`/`wx`/DOM 泄漏
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读；核心玩法 `beads-game.ts` 零改动
- [ ] 热路径零分配：`BeadsCloudSyncController.tick(dtMs)` 在非脏/限流/熔断帧零对象分配、零云调用；超时竞速均在 `finally` 中 `clearTimeout` 防定时器泄漏
- [ ] ES5 展开禁令：`stableJsonHash` / `stableContentHash` 无非数组展开，`pnpm run check:es5spread` 通过

## 3. 测试覆盖与自动化门禁
- [ ] `packages/framework/tests/core/cloud-gateway-wechat.test.ts` 覆盖热缓存、`boot.sync`、`doc.batchSave` 与 64 KB 拒写
- [ ] `games/beads/tests/cloud-quota-budget.test.ts` 覆盖 `spec.md §6` 全部 5 个场景及一日配额预算机械断言（冷启 ≤ 1、空闲 0、全天 ≤ 8）
- [ ] `games/beads/tests/cloud-sync.test.ts`、`cloud-capabilities-wiring.test.ts`、`beads-shell.test.ts`、`ui-golden.test.ts`（13/13 零漂移）全绿
- [ ] `node tools/scripts/build-cloud-gateway.mjs --check` 通过（产物非空、≤ 30 KB、导出 `main`）
- [ ] `pnpm run typecheck`、`pnpm run check:contracts`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:secrets`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项核实原因，不当作 `PASS`）

## 4. 镜像同步
- [ ] 已执行 `pnpm run framework:sync` 同步 `games/beads/cocos/assets/scripts/game/game/{cloud-sync,beads-shell}.ts`，且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后由规划/盲审端执行）
- [ ] `production/plans/2026-12-13-wechat-cloud-architecture-plan.md` 对应 `WCA-02`、`WCA-04..07` 已按实证勾选
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1267` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1267` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
