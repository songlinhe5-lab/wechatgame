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
