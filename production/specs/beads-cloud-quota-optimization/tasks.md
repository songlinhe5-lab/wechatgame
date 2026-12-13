# Tasks: 微信云开发省配额核心重构与熔断护栏（WCA-02 + WCA-04..07）

> 关联 Spec：`production/specs/beads-cloud-quota-optimization/spec.md` ｜ Task ID：`WXG-T-1267`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-cloud-quota-optimization/`：
1. 完整阅读 `production/specs/beads-cloud-quota-optimization/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-035`/`K-045`/`K-046`/`K-174`/`K-243` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、ES5 展开禁令、禁止 Math.random()）；⛔ 严禁修改 `packages/framework/src/**`、`games/beads/src/game/beads-game.ts`、`games/beads/package.json` 或在 `games/beads/src/` 下新增 `.ts` 文件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`node tools/scripts/build-cloud-gateway.mjs --check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 云网关热缓存、内容指纹与 64 KB 包体守卫（`WCA-06` 服务端 + 护栏）
  - [x] SubTask 1.1: 实现 `GatewayWarmCache` 与确定性 `stableJsonHash`
    - **目标文件**：`cloud/gateway/src/warm-cache.ts`
    - **具体改法**：实现 `DEFAULT_WARM_CACHE_TTL_MS = 120_000`、`DEFAULT_WARM_CACHE_MAX_ENTRIES = 64`、`stableJsonHash(value)`（递归键排序 FNV-1a，零外部依赖、ES5 安全无非数组展开）与 `GatewayWarmCache`（TTL 命中/过期刷新、并发同 key Promise 去重、超限驱逐最旧项、`invalidate`、`stats`）。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/cloud-gateway-wechat.test.ts`
  - [x] SubTask 1.2: 扩展网关契约类型并接入 `boot.sync`、`doc.batchSave`、`warmCache` 与 64 KB 拦截
    - **目标文件**：`cloud/gateway/src/types.ts`、`cloud/gateway/src/router.ts`、`cloud/gateway/src/adapters/wechat-cloudfunction.ts`、`cloud/gateway/src/wechat-entry.ts`、`cloud/gateway/README.md`
    - **具体改法**：按 `spec.md §3.1` 新增 `BootSync*` / `BatchSave*` 类型与 `GATEWAY_MAX_DOC_BYTES = 65_536` / `GATEWAY_MAX_BATCH_ITEMS = 8`；在 `router.ts` 实现 `boot.sync`（并行读文档 + 热缓存取 `config`/`announcements` + 指纹 `notModified` 裁剪）、`doc.batchSave`（整批预检 64 KB + 逐项 `store.saveDoc`）、`doc.save` 64 KB 守卫、`config.get`/`announcements.list` 复用 `warmCache`；在 `wechat-cloudfunction.ts` / `wechat-entry.ts` 透传并在 `buildRuntimeMain()` 创建容器级 `GatewayWarmCache` 单例；同步更新 `README.md`。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/cloud-gateway-wechat.test.ts && node tools/scripts/build-cloud-gateway.mjs --check`

- [x] Task 2: 客户端远端熔断开关、本地缓存、冷启聚合与打包写回（`WCA-02` + `WCA-04` + `WCA-05` + `WCA-06`）
  - [x] SubTask 2.1: 实现 `stableContentHash`、`parseCloudSyncPolicy` 与本地公共数据缓存
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：按 `spec.md §3.2` 导出 `DEFAULT_CLOUD_DEBOUNCE_MS = 30_000`、`DEFAULT_CLOUD_MIN_INTERVAL_MS = 15_000`、`DEFAULT_CLOUD_MAX_CALLS_PER_SESSION = 30`、`DEFAULT_CLOUD_FLUSH_TIMEOUT_MS = 2_500`、`CLOUD_LIVEOPS_CACHE_KEY`、`stableContentHash`、`parseCloudSyncPolicy`；构造期从 `storage` 容错恢复缓存 `config`/`announcements` 与哈希并更新生效 `policy`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts`
  - [x] SubTask 2.2: 改造 `BeadsCloudSyncController` 聚合冷启、打包写回、差异跳过、超时与配额护栏
    - ✅ 缺口处置（用户 2026-12-13 裁定例外放行）：`cloud-capabilities-wiring.test.ts` L456 已按最小修法改为按 `action === 'wechat.msgSecCheck'` 过滤断言，55/55 绿。
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`、`games/beads/src/game/beads-shell.ts`
    - **具体改法**：通过内部作用域 `CloudPort` 装饰器零改动复用 `SessionService` / `SyncedSaveStore`：`syncOnBoot()` 优先单次 `boot.sync`（`UNKNOWN_ACTION` 自动回退旧 5 次接口）；`flushNow()` 实现 `policy.mode` 门控、单会话 `maxCallsPerSession` 护栏（单次回调 `onQuotaGuardTriggered`）、写前 `stableContentHash` 跳过、单次 `doc.batchSave`（2.5s 超时 + `finally` `clearTimeout`、单侧 CAS 冲突局部合并重传、`UNKNOWN_ACTION` 回退）；`tick(dtMs)` 仅在脏且可写时驱动防抖（热路径零分配）；在 `beads-shell.ts` 接入 `onQuotaGuardTriggered` 埋点上报 `cloud_quota_guard_hit`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/cloud-capabilities-wiring.test.ts tests/beads-shell.test.ts`

- [x] Task 3: 网关单测、配额预算机械回归门禁与全量自验（`WCA-07`）
  - [x] SubTask 3.1: 补齐云网关新动作与热缓存单测
    - **目标文件**：`packages/framework/tests/core/cloud-gateway-wechat.test.ts`
    - **具体改法**：覆盖 `GatewayWarmCache` 命中/过期/并发去重/驱逐、`boot.sync` 五合一与 `notModified` 裁剪、`doc.batchSave` 混合成功/CAS 冲突/整批 64 KB 拒写、`doc.save` 64 KB 拒写、未登录 `UNAUTHORIZED` 与非法参数 `BAD_REQUEST`（不削弱既有断言）。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/cloud-gateway-wechat.test.ts`
  - [x] SubTask 3.2: 新增客户端配额预算机械回归与降级全覆盖单测
    - **目标文件**：`games/beads/tests/cloud-quota-budget.test.ts`、`games/beads/tests/cloud-sync.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 5 个 Scenario（冷启 ≤ 1 次云函数、热缓存免重复读 DB、双文档 `doc.batchSave`、无实质变更跳过 0 调用、单侧 CAS 冲突局部重传、老网关 `UNKNOWN_ACTION` 回退、`readonly`/`disabled` 熔断、单会话上限单次埋点、`flushTimeoutMs` 超时不残留定时器、典型一日玩家流程 ≤ 8 次云函数断言）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-quota-budget.test.ts tests/cloud-sync.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 3.3: 同步 Cocos 镜像并执行全量门禁与网关打包自检
    - ✅ `pnpm run verify` **26/26 全绿**（缺口修复后复跑，无 SKIP/WARN）。
    - **目标文件**：`games/beads/cocos/assets/scripts/game/game/{cloud-sync,beads-shell}.ts`（由脚本自动同步）
    - **具体改法**：运行 `pnpm run framework:sync`，核验 `git status` 严守白名单（零触碰 `games/beads/package.json`），执行全套门禁并填写 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && node tools/scripts/build-cloud-gateway.mjs --check && pnpm run typecheck && pnpm run check:contracts && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P1]** `games/beads/src/game/cloud-sync.ts:965,996` — `flushNow()` 未等待在途 `syncOnBoot()`（`_bootInFlight`），且 `tick()` 达配额上限时漏发 `onQuotaGuardTriggered` 埋点
  - **目标文件**：`games/beads/src/game/cloud-sync.ts`、`games/beads/cocos/assets/scripts/game/game/cloud-sync.ts`（经 `framework:sync` 同步）
  - **修改要求**：
    1. 在 `_doFlush()` 入口（判定 `this._policy.mode` 与 `isDirty` 之前）先等待在途冷启：`if (this._bootInFlight !== null) { try { await this._bootInFlight; } catch { /* 静默 */ } }`，确保切后台抢跑写档不会绕过本次冷启下发的 `readonly`/`disabled` 熔断开关，且能拿到最新 `revision` 避免无谓 CAS 冲突；
    2. 在 `tick(dtMs)` 第 965 行命中 `this._sessionCallCount >= this._policy.maxCallsPerSession` 时，先调用 `this._fireQuotaGuard()` 再 `return`（`_quotaGuardFired` 布尔短路，首触发报 1 次埋点、后续帧零分配），避免仅靠防抖写档的用户永远不触发配额护栏埋点。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-quota-budget.test.ts tests/cloud-sync.test.ts`

- [ ] `T-Fix-02` **[P1]** `games/beads/src/game/cloud-sync.ts:1163-1171` — `_invokeWithTimeout` 超时丢弃的原 Promise 若后续 reject 会触发 `UnhandledPromiseRejection`
  - **目标文件**：`games/beads/src/game/cloud-sync.ts`、`games/beads/cocos/assets/scripts/game/game/cloud-sync.ts`（经 `framework:sync` 同步）
  - **修改要求**：在 `_invokeWithTimeout` 中对原请求 Promise 挂载兜底异常捕获（例如 `const req = Promise.resolve().then(fn).catch(() => null);` 再参与 `Promise.race([req, timeout])`，且 `finally` 保持 `clearTimeout`），确保弱网超时后底层 `callFunction` 迟到 reject 时绝不抛出未处理拒绝。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-quota-budget.test.ts`

- [ ] `T-Fix-03` **[P1]** `games/beads/src/game/cloud-sync.ts:685-688,1064-1093,1150-1160` — `doc.batchSave` 部分失败误清零退避、缺槽位结果假绿，以及无 `saveDocWithResult` 的 `CloudPort` 穿透发网并泄漏 `_pushResults`
  - **目标文件**：`games/beads/src/game/cloud-sync.ts`、`games/beads/cocos/assets/scripts/game/game/cloud-sync.ts`（经 `framework:sync` 同步）
  - **修改要求**：
    1. `doc.batchSave` 响应处理中：先统计已覆盖的本次上传槽位集合，若任一本次上传的槽位未出现在 `results` 中（含 `results: []` 畸形响应）或任一项 `store.flush(true)` 返回 `false`，置 `allOk = false`；仅当 `allOk === true` 时清零 `_failureCount`/`_backoffRemainingMs`，`allOk === false` 时必须调用 `this._recordFlushFailure()` 启动指数退避，防止下帧无退避刷爆配额；
    2. 在 `_createScopedCloud()` 的 `scoped.saveDoc` 中同样检查并消费 `self._pushResults[dk]`（命中则 `delete` 并返回 `buffered.ok === true`，不计 `_sessionCallCount`、不打底层 `inner.saveDoc`），并在调用 `store.flush(true)` 的外层用 `try / finally { delete this._pushResults[dk]; }` 兜底防残留脏键。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-quota-budget.test.ts tests/cloud-sync.test.ts`

- [ ] `T-Fix-04` **[P2]** `games/beads/tests/cloud-quota-budget.test.ts` & `production/specs/beads-cloud-quota-optimization/checklist.md` — 补齐 `T-Fix-01..03` 回归单测并订正 checklist 用例计数笔误
  - **目标文件**：`games/beads/tests/cloud-quota-budget.test.ts`、`production/specs/beads-cloud-quota-optimization/checklist.md`
  - **修改要求**：
    1. 新增 4 条回归用例：① `syncOnBoot` 在途（远端返回 `readonly`）时并发调用 `flushNow()` 等待冷启结束并被熔断拦截（0 写调用）+ `tick()` 达上限触发 `onQuotaGuardTriggered` 恰 1 次；② `doc.batchSave` 超时后延迟 reject 无未处理拒绝；③ `doc.batchSave` 返回空 `results: []` 或部分失败返回 `false` 并触发退避（退避期内 `tick` 不立即重打）；④ 仅含必选 `saveDoc`（无 `saveDocWithResult`）的 `CloudPort` 走差异跳过 0 云调用；
    2. 订正 `checklist.md` L22 笔误：`cloud-sync.test.ts` 为 **13 例**、`cloud-capabilities-wiring.test.ts` 为 **23 例**、`beads-shell.test.ts` 为 **32 例**；
    3. 跑通 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`node tools/scripts/build-cloud-gateway.mjs --check`、定向单测与 `pnpm run verify`。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/cloud-quota-budget.test.ts tests/cloud-sync.test.ts tests/cloud-capabilities-wiring.test.ts tests/beads-shell.test.ts tests/ui-golden.test.ts && pnpm run verify`
