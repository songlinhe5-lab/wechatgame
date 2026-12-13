# Checklist: 微信云开发省配额核心重构与熔断护栏（WCA-02 + WCA-04..07）

> 关联：`production/specs/beads-cloud-quota-optimization/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1267`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰 `games/beads/package.json` 既有脏件）
- [x] 导出类、函数签名、常量与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项
- [x] `packages/framework/src/**` 与 `packages/framework/contracts.lock.json` **零改动**（仅扩充 `packages/framework/tests/core/cloud-gateway-wechat.test.ts`）
- [x] 未在 `games/beads/src/` 下新增任何 `.ts` 文件（零 `.ts.meta` 债）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 与 `games/*/src` 零 `cc`/`wx`/DOM 泄漏
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读；核心玩法 `beads-game.ts` 零改动
- [x] 热路径零分配：`BeadsCloudSyncController.tick(dtMs)` 在非脏/限流/熔断帧零对象分配、零云调用；超时竞速均在 `finally` 中 `clearTimeout` 防定时器泄漏（`vi.getTimerCount() === 0` 实证）
- [x] ES5 展开禁令：`stableJsonHash` / `stableContentHash` 无非数组展开，`pnpm run check:es5spread` 通过

## 3. 测试覆盖与自动化门禁
- [x] `packages/framework/tests/core/cloud-gateway-wechat.test.ts` 覆盖热缓存、`boot.sync`、`doc.batchSave` 与 64 KB 拒写（29/29 绿，既有 18 例断言未削弱）
- [x] `games/beads/tests/cloud-quota-budget.test.ts` 覆盖 `spec.md §6` 全部 5 个场景及一日配额预算机械断言（冷启 ≤ 1、空闲 0、全天 ≤ 8），另含 `T-Fix-01..03` 四条回归用例（16 例全绿）
- [x] 既有回归全绿：`cloud-sync.test.ts`（13 例）、`cloud-capabilities-wiring.test.ts`（23 例）、`beads-shell.test.ts`（32 例）、`ui-golden.test.ts`（13/13 零漂移）、`cloud-quota-budget.test.ts`（16 例）。其中 `cloud-capabilities-wiring.test.ts` L456 原断言 `expect(invoke).not.toHaveBeenCalled()` 与 §3.2「冷启必发 1 次 `boot.sync`」冲突，经**用户 2026-12-13 裁定例外放行**，按最小修法改为按 `action === 'wechat.msgSecCheck'` 过滤断言（原意「取消不触发内容安全/写档」不削弱，未动其余断言）；该文件已补登记入 §4 白名单例外。
- [x] `node tools/scripts/build-cloud-gateway.mjs --check` 通过（产物 24.9 KB ≤ 30 KB、非空、导出 `main`）
- [x] `pnpm run typecheck`、`pnpm run check:contracts`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:secrets`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run verify` 全量门禁 **26/26 全绿**（无 SKIP、无 WARN）

## 4. 镜像同步
- [x] 已执行 `pnpm run framework:sync` 同步 `games/beads/cocos/assets/scripts/game/game/{cloud-sync,beads-shell}.ts`，且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后由规划/盲审端执行）
- [x] `production/plans/2026-12-13-wechat-cloud-architecture-plan.md` 对应 `WCA-02`、`WCA-04..07` 已按实证勾选
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1267` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1267` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
