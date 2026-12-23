# Wave F4a · `game/cloud-sync.ts` 按公告策略、CRDT 合并与同步会话切片 Spec

- **Feature**: `beads-refactor-wave-f4a-cloud-sync-split`
- **Task ID**: `WXG-T-1404`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零协议/CRDT/配额熔断逻辑变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 2 · 与 `F3b`/`F4b` 并行，零白名单交集）
- **Base Commit**: `db469e3ef598792c3217a4d5504a1d512b8fc283`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §2.2 支柱 B、§5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-051`
- **上下文读取预算声明**：`games/beads/src/game/cloud-sync.ts`（1,560L / 16.2k tok）≈ **16.2k tok**（远低于 60k）。

## 1. Why

`game/cloud-sync.ts`（1,560L / 16,198 tok，`check:split-candidates` ×21 次改动）混居公告裁剪与策略解析、无状态 CRDT 合并函数以及 `BeadsCloudSyncController` 的网络/会话操作。本单将其拆为薄宿主控制器 + 3 个正交子模块，使宿主降破 500L 退出 `check:split-candidates`，且守住零改测试。

## 2. What Changes

- `games/beads/src/game/cloud-sync.ts`: 保留 `BeadsCloudSyncController` 壳体（状态字段、构造、调度 `tick`/脏标、窄 `CloudSyncOpsHost` 接线）与全部 18 项既有导出显式重导出，瘦身至 **≤ 500L / ≤ 6,200 tok**（退出 `check:split-candidates`）。
- 新增 3 个正交子模块（各 ≤ 480L 且 ≤ 6,200 tok）：
  - `games/beads/src/game/cloud-sync/announcements-and-policy.ts`
  - `games/beads/src/game/cloud-sync/crdt-merge.ts`
  - `games/beads/src/game/cloud-sync/sync-ops.ts`

## 3. 接口、数据与守卫契约

### 3.1 3 个正交子模块分工（严格满足 `R-7`、`R-1` 与去 barrel 纪律）

| 子模块 | 上限（行 / tok） | 迁出内容 |
|---|---|---|
| `cloud-sync/announcements-and-policy.ts` | ≤ 280L / ≤ 3,500 tok | 公告裁剪与开关（`normalizeRemoteAnnouncements` / `resolveEffectiveAnnouncements` / `ANNOUNCEMENTS_MAX_ITEMS` / `isRemoteAnnouncementsEnabled` / `visibleAnnouncements`）、策略常量与解析（`DEFAULT_CLOUD_*` / `CLOUD_LIVEOPS_CACHE_KEY` / `PROGRESS_*` / `META_*` / `CloudSyncMode` / `CloudSyncPolicy` / `stableContentHash` / `parseCloudSyncPolicy`）及 wire/cache 纯类型定义 |
| `cloud-sync/crdt-merge.ts` | ≤ 470L / ≤ 5,800 tok | 纯无状态 CRDT 合并（`parseDateKeyMs`、`pickLatestDateKey`、`mergeDailyCounter`、`unionStringLists`、`earlierFirstClear`、`mergeBeadsSave`、`mergeBeadsMeta`、`mergePowerupInventory`、`mergeWeeklyGrants`） |
| `cloud-sync/sync-ops.ts` | ≤ 480L / ≤ 6,000 tok | 自 `BeadsCloudSyncController` 迁出的会话/网络操作实现（`createScopedCloud`、`doSyncOnBoot`、`applyBootSync`、`tryEraseDoc`、`debugResetCloudSaves`、`doFlush`），仅依赖窄接口 `CloudSyncOpsHost`（由宿主注入状态访问与 `mergeBeadsSave`/`mergeBeadsMeta`/`stableContentHash`/`normalizeRemoteAnnouncements` 函数引用，零同级 runtime 互引） |

### 3.2 硬约束
- **导出 100% 向后兼容**：保留 `cloud-sync.ts` 全部 18 项既有导出（`normalizeRemoteAnnouncements`、`resolveEffectiveAnnouncements`、`ANNOUNCEMENTS_MAX_ITEMS`、`isRemoteAnnouncementsEnabled`、`visibleAnnouncements`、`mergeBeadsSave`、`mergeBeadsMeta`、`DEFAULT_CLOUD_DEBOUNCE_MS`、`DEFAULT_CLOUD_MIN_INTERVAL_MS`、`DEFAULT_CLOUD_MAX_CALLS_PER_SESSION`、`DEFAULT_CLOUD_FLUSH_TIMEOUT_MS`、`CLOUD_LIVEOPS_CACHE_KEY`、`CloudSyncMode`、`CloudSyncPolicy`、`stableContentHash`、`parseCloudSyncPolicy`、`BeadsCloudSyncOptions`、`BeadsCloudSyncController`）。
- **零同级 runtime 互引 & 零 barrel**：3 个子片之间**彼此零同级 runtime 互引**（仅允许 `import type`）、**严禁反引 `../cloud-sync.js`**；若需导入 tuning 一律直连 `../../config/tuning/<subfile>.js`（禁新增 barrel）。
- **静态与协议红线**：零裸 hex / L3 / L4（覆盖 `vfx-theme-and-tray-skins.test.ts` 静态门）；保持配额熔断、去抖、并发锁、失败回退与云合并语义逐位等价。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/cloud-sync/announcements-and-policy.ts`
- `games/beads/src/game/cloud-sync/crdt-merge.ts`
- `games/beads/src/game/cloud-sync/sync-ops.ts`

### 允许修改
- `games/beads/src/game/cloud-sync.ts`
- `production/specs/beads-refactor-wave-f4a-cloud-sync-split/tasks.md`
- `production/specs/beads-refactor-wave-f4a-cloud-sync-split/checklist.md`

### 明确禁止触碰
- ⛔ **所有 `games/beads/tests/**`（零改测试）**
- ⛔ 其他 `games/beads/src/**`、`packages/**`、`cloud/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1，禁止手造或暂存工作树既有 `.meta`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合，执行端留空 `checklist §5`）

## 5. Out of Scope（明确不做）

- ❌ 不改任何云协议字段、CRDT 合并优先级或配额上限常量
- ❌ 不改 `cloud-gateway` 或 `shell-init-coordinator.ts`

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试 + 退出拆分候选）
- **WHEN** 运行 `pnpm run check:arch` 与定向 10 套件（`cloud-sync`、`cloud-quota-budget`、`cloud-capabilities-wiring`、`vfx-theme-and-tray-skins`、`table-mats`、`stamps-and-daily-prep`、`shop-cat-core`、`progressive-unlock`、`powerup-inventory-and-hourglass`、`powerup-upgrade-and-flow-aura`）
- **THEN** `cloud-sync.ts` ≤ 500L / ≤ 6,200 tok，3 子片均 ≤ 480L / ≤ 6,200 tok 且零 barrel/零同级 runtime 互引/零反引宿主；10 套件全绿。

### Scenario: 全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `cloud-sync.ts` 不再出现在 `check:split-candidates` 列表中。
