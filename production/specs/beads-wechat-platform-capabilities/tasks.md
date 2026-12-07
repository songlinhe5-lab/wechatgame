# Tasks: 微信小游戏平台能力总收口（云网关生产包 + 宿主配置注入 + 广告护栏补强）

> 关联 Spec：`production/specs/beads-wechat-platform-capabilities/spec.md` ｜ Task ID：`WXG-T-1202`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-wechat-platform-capabilities/`：
1. 完整阅读 `production/specs/beads-wechat-platform-capabilities/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的 ADR 与 `K-045`/`K-046`/`K-243` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、零改动 L0 `contracts/**`、零新增 `games/beads/src/*.ts` 与 `packages/framework/src/*.ts`、零敏感明文入仓、不触碰工作树无关存量改动）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`node tools/scripts/build-cloud-gateway.mjs --check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run check:secrets`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

---

## Tasks

- [x] Task 1: `cloud/gateway` 微信云函数生产包与集合规则模板（`TODO-CLD-01` + `CLD-02` 模板）
  - [x] SubTask 1.1: 实现 `WechatCloudDbStore`（`wx-server-sdk` 最小结构抽象 + CAS 乐观锁 + 幂等账本）与 `wechat-entry.ts`
    - **目标文件**：`cloud/gateway/src/stores/wechat-clouddb-store.ts`、`cloud/gateway/src/wechat-entry.ts`、`cloud/gateway/wechat/collections-schema.json`、`cloud/gateway/README.md`
    - **具体改法**：
      1. `wechat-clouddb-store.ts`：定义 `WechatCloudDatabaseLike` 结构接口，实现 `WechatCloudDbStore implements GatewayStore`（`player_progress→saves` / `player_meta→meta` / `config` / `announcements` / `ledger`；文档键 `${uid}::${key}`；`saveDoc` 实现与 `MemoryGatewayStore` 同口径 CAS 冲突返回 `serverDoc`；`commitLedger` 幂等防重 + 防负余额）。
      2. `wechat-entry.ts`：导出 `createWechatMain(deps)` 与微信云函数入口 `main(event, context)`（运行期惰性加载 `wx-server-sdk` 并提取 `cloud.getWXContext().OPENID` 委派 `handleWechatCloudFunction`）。
      3. `collections-schema.json`：沉淀 5 个集合的名称、主键/索引说明与微信云开发「仅服务端/创建者可读写」权限规则模板 JSON；更新 `cloud/gateway/README.md` 打包部署命令。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 编写微信云函数打包脚本 `build-cloud-gateway.mjs` 与全动作单测
    - **目标文件**：`tools/scripts/build-cloud-gateway.mjs`、`packages/framework/tests/core/cloud-gateway-wechat.test.ts`
    - **具体改法**：
      1. `build-cloud-gateway.mjs`：调用根部已有 `esbuild` 将 `cloud/gateway/src/wechat-entry.ts` 打为 CJS 单文件 `dist/cloud-gateway/game-gateway/index.js`（`external: ['wx-server-sdk']`）并生成最小 `package.json`；支持 `--check` 验证打包退出码 0、文件非空且导出 `main`（不入仓 `dist/`）。
      2. `cloud-gateway-wechat.test.ts`：用假 `WechatCloudDatabaseLike` 覆盖 `spec.md §6 S1` 全路径（`time` / `session` / 未登录 `UNAUTHORIZED` / `doc.save` 首次与 CAS 冲突 / `doc.load` / `config.get` / `announcements.list` / `ledger.commit` 首次+幂等重放+余额不足拒绝）。
    - **验证命令**：`node tools/scripts/build-cloud-gateway.mjs --check && pnpm --filter @wxgame/framework exec vitest run tests/core/cloud-gateway-wechat.test.ts`

- [x] Task 2: `DefaultAdService` 插屏音频互斥补强与激励重试单测（`TODO-AD-01`）
  - [x] SubTask 2.1: 补齐 `showInterstitial()` `_busy` 互斥锁与音频钩子、`preload()` 埋点
    - **目标文件**：`packages/framework/src/core/ads/ad-service.ts`
    - **具体改法**：
      1. `preload()` 在实际触发 `_loadEntry` 时上报 `analytics?.track('ad_preload', { placement, adUnitId })`。
      2. `showInterstitial()` 加 `_busy = true` + `onBeforeShow?.()`；若 `ad.onClose` 存在且 `show()` 成功，则绑定一次性幂等 `finish()` 于 `onClose` / `onError` / `destroy()` 任一先到时恢复 `_busy = false` + `onAfterShow?.()`；若无 `onClose` 或抛错则立即执行 `finish()`（兼容无 `onClose` 的测试假件）。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/ad-service.test.ts`
  - [x] SubTask 2.2: 补齐 `ad-service.test.ts` 缺失分支单测
    - **目标文件**：`packages/framework/tests/core/ad-service.test.ts`
    - **具体改法**：保留全部既有断言，补充覆盖：`show()` 首次 reject → `load()` → 重试 `show()` 成功与二次失败；`onError` 回调收敛为 `error` 并释放 `_busy`；`showInterstitial` 的 `onBeforeShow`/`onAfterShow` 与 `_busy` 互斥（含带 `onClose` 与不带 `onClose` 两种假件、`destroy()` 兜底释放）；`preload()` 埋点 `ad_preload`。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/core/ad-service.test.ts && pnpm run check:contracts`

- [x] Task 3: 宿主构建期配置注入、客户端远端公告/配置消费口与广告友好提示（`TODO-CLD-03/04` + `TODO-AD-01/04`）
  - [x] SubTask 3.1: 落地 `resolveBeadsPlatformConfig`、Bootstrap 接线与 `build-cocos.mjs` 可选注入
    - **目标文件**：`games/beads/src/config/ad-placements.ts`、`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`、`tools/scripts/build-cocos.mjs`
    - **具体改法**：
      1. `ad-placements.ts`：导出 `RawPlatformRuntimeConfig` 与 `resolveBeadsPlatformConfig(raw, defaultShare)`（白名单过滤 8 激励 + 1 插屏位，空值/非法键安全忽略，守 `check:es5spread` 禁 spread 越界）。
      2. `BeadsBootstrap.ts`：`createPlatformConfig()` 读取 `globalThis.__WXGAME_PLATFORM_CONFIG__` 并委派 `resolveBeadsPlatformConfig`。
      3. `build-cocos.mjs`：新增 `stagePlatformConfig({ productDir })`，读取 `.env.local` + `process.env`（`WECHAT_CLOUD_ENV_ID` / `WECHAT_CLOUD_GATEWAY_FN` / `WECHAT_AD_UNIT_IDS_JSON` / `WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON`），有值时在产物目录生成 `platform-config.js` 并在 `<productDir>/game.js` 首部幂等插入 `require('./platform-config.js');`；全空时零改动跳过。
    - **验证命令**：`pnpm run typecheck && pnpm run check:secrets`
  - [x] SubTask 3.2: 接入远端公告/远端开关消费口与局内激励失败轻提示
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`、`games/beads/src/game/beads-shell.ts`、`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：
      1. `cloud-sync.ts`：导出 `normalizeRemoteAnnouncements`、`resolveEffectiveAnnouncements`；`BeadsCloudSyncController` 增加 `remoteAnnouncements` / `remoteConfig` 与可选回调，在 `syncOnBoot()` 独立 `try/catch` 安全拉取 `fetchAnnouncements?.()` 与 `fetchRemoteConfig?.()`，失败零阻断。
      2. `beads-shell.ts`：接通上述回调，暴露只读 getter `announcements` 与 `remoteConfig`。
      3. `tuning/gameplay.ts` & `beads-game.ts`：新增 `AD_UNAVAILABLE_HINT = '广告暂不可用，请稍后再试'` / `AD_UNAVAILABLE_HINT_MS = 2200`，激励广告 `onError` 路径统一弹 `_showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS)`；`skipped` 不弹错误提示。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/positive-iaa.test.ts`

- [x] Task 4: 测试补齐、计划文档全表对账刷新与全量门禁收口（Q4-A）
  - [x] SubTask 4.1: 扩充 beads 侧配置解析、远端公告/开关回退与激励提示单测
    - **目标文件**：`games/beads/tests/cloud-sync.test.ts`、`games/beads/tests/positive-iaa.test.ts`
    - **具体改法**：覆盖 `spec.md §6 S2 / S3 / S4` 全部正常、边界、脏数据与异常回退断言（含 `resolveBeadsPlatformConfig` 白名单/空值/原型键防御、`syncOnBoot` 远端公告优先与抛错回退、激励 `onError` 弹 `AD_UNAVAILABLE_HINT` 而 `skipped` 静默）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/positive-iaa.test.ts`
  - [x] SubTask 4.2: 同步刷新计划文档、执行框架镜像同步并跑通全量门禁
    - **目标文件**：`production/plans/2026-12-01-minigame-platform-capabilities-plan.md`、`games/{beads,breakout}/cocos/assets/scripts/**`（仅 `framework:sync` 同步）
    - **具体改法**：
      1. 按 `spec.md §6 S5` 全量对账更新 `2026-12-01-minigame-platform-capabilities-plan.md`（勾选已落码项并注任务号，纠偏 Track 2 `opendata` + `blit-carrier` 方案与 Track 3 8+1 广告位，将 `TODO-AD-03` 标入二期，所有真机项标「待正式账号/真机复验」，追加 §4 变更记录行）。
      2. 运行 `pnpm run framework:sync` 并全量跑通仓内所有校验与门禁，回填 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && node tools/scripts/build-cloud-gateway.mjs --check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:contracts && pnpm run check:secrets && pnpm run verify`

---

## Task Dependencies

- Task 1、Task 2 可并行推进；
- Task 3 depends on Task 2；
- Task 4 depends on Task 1, Task 2, Task 3。

---

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P0]**：修复 `WechatCloudDbStore` 与真实 `wx-server-sdk` 协议不兼容（`set({ data })` 缺外壳 + `doc().get()` 返回单对象且缺文档抛错）并纠偏单测假件。**〔回改 commit `7bd18eb9`，要求 1–4 全落实，verify 26/26 全绿，2026-12-07〕**
  - **级别**：`P0`（阻断；真云开发部署必崩/丢失 `revision` 与 `updatedAt`）
  - **目标文件**：`cloud/gateway/src/stores/wechat-clouddb-store.ts`、`packages/framework/tests/core/cloud-gateway-wechat.test.ts`（可选顺手清 2 条 P2：`games/beads/src/game/cloud-sync.ts` 补 `!Array.isArray(cfg)` 并 `framework:sync`、`tools/scripts/build-cocos.mjs` 仅微信平台注入 `stagePlatformConfig`）
  - **具体修改要求**：
    1. 对齐真实 `wx-server-sdk` 结构接口：`WechatCloudDocHandleLike.set(options: { readonly data: Record<string, unknown> })`、`update(options: { readonly data: Record<string, unknown> })`、`get(): Promise<{ readonly data?: Record<string, unknown> }>`；`WechatCloudQueryHandleLike.add(options: { readonly data: Record<string, unknown> })`。
    2. 单文档写入全部包裹 `{ data: ... }`：`saveDoc` 改为 `ref.set({ data: stored as unknown as Record<string, unknown> })`；`commitLedger` 的 `balRef.set({ data: { ... } })` 与 `idemRef.set({ data: { ... } })` 同样包 `{ data }` 外壳。
    3. 单文档查询（`loadDoc` / `saveDoc` / `getConfig` / `commitLedger`）统一改走 `collection.where({ _id: docId }).get()`（在真实 `wx-server-sdk` 中走 `_id` 主键索引、缺文档返回 `{ data: [] }` 零抛错、命中返回 `{ data: [row] }`）；读取 `StoredDoc<T>` 时规范提取 `{ data: row['data'] as T, updatedAt: asNumber(row['updatedAt'], 0), revision: asString(row['revision']) }`，不泄漏云库 `_id`/`_openid`。
    4. 重写 `packages/framework/tests/core/cloud-gateway-wechat.test.ts` 中 `FakeCollection` 严格模拟真 `wx-server-sdk` 语义：`doc(id).set(opts)` 校验必含 `opts.data` 对象（缺失即抛 `INVALID_PARAM`）并存 `{ _id: id, ...opts.data }`、`doc(id).get()` 返回单对象并在文档不存在时 reject `document.get:fail document with _id ... does not exist`、`where(cond).get()` 按 `_id`/字段匹配返回 `{ data: [...] }`；新增断言验证 `saves` 物理文档同时含 `data`/`updatedAt`/`revision`、`ledger` 余额与幂等文档字段完整。
  - **验证命令**：`node tools/scripts/build-cloud-gateway.mjs --check && pnpm --filter @wxgame/framework exec vitest run tests/core/cloud-gateway-wechat.test.ts && pnpm run typecheck && pnpm run verify`
