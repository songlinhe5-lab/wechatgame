# Tasks: Beads Phase 3 Craft Stamps & Daily Prep (`P3-C3`)

> 关联 Spec：`production/specs/beads-phase3-stamps-and-daily-prep/spec.md` ｜ Task ID：`WXG-T-1333`（收编 `WXG-T-1236` / `1237` / `1243`）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase3-stamps-and-daily-prep/`：
1. 完整阅读 `production/specs/beads-phase3-stamps-and-daily-prep/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-035` / `K-045` / `K-060` / `K-064` / `K-177` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、禁用 `Math.random`、热路径零分配、禁止在 `games/beads/src/` 新建 `.ts`、严禁触碰 `src/view/**` / `src/ui/**` / `beads-shell.ts`、不得升 `META_SAVE_VERSION`）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest（含 `stamps-and-daily-prep`、`meta-state`、`cloud-sync`、`beads-shell`、`ui-golden`）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 注册广告位、16 枚印章表、备料任务池与确定性内核
  - [x] SubTask 1.1: 更新 `ad-placements.ts` 与 `tuning/daily-challenge.ts`
    - **目标文件**：`games/beads/src/config/ad-placements.ts`、`games/beads/src/config/tuning/daily-challenge.ts`
    - **具体改法**：按 `spec.md §3.1/§3.2` 追加 `BEADS_AD_PLACEMENTS.dailyPrepSwap = 'daily-prep-swap'`，落盘 `CRAFT_STAMPS`（16 枚 / 515 豆）、`DAILY_PREP_TASK_POOL`（8 条顺手任务，零消费道具/广告任务）与非冻结奖励常量
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 在 `systems/daily-challenge.ts` 落地印章判定、备料抽选与只读投影
    - **目标文件**：`games/beads/src/systems/daily-challenge.ts`
    - **具体改法**：按 `spec.md §3.3` 导出 `evaluateStampUnlockIds`、`pickDailyPrepTasks`（复用 `fnv1a32` + `normalizeDateKey`，支持 `swappedSlot` 互异确定性替换）、`buildStampsViewData`、`buildDailyPrepViewData`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts`

- [x] Task 2: 扩展 `BeadsMeta` 9 个扁平字段与 CRDT 云合并
  - [x] SubTask 2.1: 更新 `meta-save-schema.ts` 与 `cloud-sync.ts`
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：按 `spec.md §3.4` 追加 9 个扁平字段（**保持 `META_SAVE_VERSION = 3`**）与 `normalizeBeadsMeta` 降级清洗；在 `mergeBeadsMeta` 落地并集/LWW 过滤、`weeklyChestClaims` 防周步进回退守卫与同日/跨日备料合并
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts tests/meta-state.test.ts`

- [x] Task 3: 落地 `MetaState` 印章/备料接口与 `AnalyticsFeature` 运营埋点
  - [x] SubTask 3.1: 更新 `meta-state.ts` 印章与备料单接口
    - **目标文件**：`games/beads/src/game/meta-state.ts`
    - **具体改法**：按 `spec.md §3.5` 在 `MetaState` 落地 `unlockStamps`（自动累加发豆 + 红点 + 事件）、`markStampsRead`、`getStampsViewData`、`recordDailyPrepEvent`、`claimDailyPrepTask`、`claimDailyPrepWeeklyChest`、`swapDailyPrepTask`、`getDailyPrepViewData` 并同步 `applyMergedMeta`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts`
  - [x] SubTask 3.2: 在 `analytics-feature.ts` 接入 8 条留存事件转发
    - **目标文件**：`games/beads/src/features/analytics-feature.ts`
    - **具体改法**：按 `spec.md §3.6` 复用 `iaaParams` 订阅转发 `cat:petted`、`cat:style-changed`、`stamp:unlocked`、`daily_prep:claimed`、`daily_prep:weekly_chest`、`daily_prep:swapped`、`signin:claimed`、`wallet:changed`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 4: 新增单测、同步 Cocos 镜像与全仓门禁自验
  - [x] SubTask 4.1: 新建 `tests/stamps-and-daily-prep.test.ts` 覆盖 `spec.md §6` 全部场景
    - **目标文件**：`games/beads/tests/stamps-and-daily-prep.test.ts`
    - **具体改法**：覆盖 16 枚印章校验与自动发豆/红点、确定性备料 3 任务 + 换任务（含 `isPlacementAdUsable` 门）+ 7 天周宝箱（断签不清零 & 领箱后 CRDT 防回退）、`AnalyticsFeature` 8 事件转发、老档/脏档清洗与错误边界
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/stamps-and-daily-prep.test.ts tests/meta-state.test.ts tests/cloud-sync.test.ts tests/beads-shell.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 4.2: 镜像同步与全仓门禁校验
    - **目标文件**：`production/specs/beads-phase3-stamps-and-daily-prep/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync`、`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`，确认 `ui-golden` 13/13 零漂移并勾选 `checklist.md`
    - **验证命令**：`pnpm run verify`
    - **实测结果（2026-12-18，规划端扩单 `67e42f5ac` 后）**：`pnpm run test` 全绿（framework 798/798、beads 3014 passed / 7 skipped、根工具 45/45）；`pnpm run verify` 为 26 PASS / 1 FAIL，仅 `check:assets` 报 8 项孤儿珠面掩码（P3-A3 四款珠面待 P3-C4 注册，非本包触碰，其余 26 项全绿含 test / ui-golden 13/13）。

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
