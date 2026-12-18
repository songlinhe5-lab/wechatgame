# Beads Phase 3 Craft Stamps & Daily Prep Spec (`P3-C3`)

- **Feature**: `beads-phase3-stamps-and-daily-prep`
- **Task ID**: `WXG-T-1333`（收编 `WXG-T-1236` / `WXG-T-1237` / `WXG-T-1243`；阶段 3 交接包 `P3-C3`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（轨 C · 留存逻辑与运营埋点，与在制 `P3-B1` 零文件冲突）
- **Base Commit**: `3c822e9e801777db174ec492cc7e672ea487a7f7`
- **Authoritative Sources**:
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`
  - `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（D-8 16 枚印章精简版 / D-9 备料单看广告换任务位级守卫）
  - `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md §3 M2/M3`
  - `games/beads/src/view/meta-types.ts`（`P3-C1` 已冻结 `StampCategory` / `StampItemView` / `StampsViewData` / `DailyPrepTaskView` / `DailyPrepViewData`）
  - `games/beads/src/config/{ad-placements,tuning/daily-challenge}.ts`、`games/beads/src/systems/daily-challenge.ts`
  - `games/beads/src/game/{meta-save-schema,meta-state,cloud-sync}.ts`、`games/beads/src/features/analytics-feature.ts`
  - `knowledge/lessons/` 命中条目：`K-035`、`K-045`、`K-060`、`K-064`、`K-177`

## 1. Why

阶段 3 需补全中期留存骨架：**16 枚工坊手艺印章册**（把隐藏玩法策略与收集目标化、解锁即自动发豆 20–50 豆并亮克制红点）、**每日备料单**（确定性抽 3 条总计 ≤15 分钟任务、20 豆/条 + 7 格断签不清零 100 豆周宝箱 + 位级广告换任务）、以及 **运营留存埋点转发**。本包在**零新增 `src/*.ts`** 且**不升 `META_SAVE_VERSION`**（恒为 `3`）前提下交付全部纯逻辑、存档与 CRDT。

## 2. What Changes

- `games/beads/src/config/ad-placements.ts`: `BEADS_AD_PLACEMENTS` 追加 `dailyPrepSwap: 'daily-prep-swap'`。
- `games/beads/src/config/tuning/daily-challenge.ts`: 导出 16 枚手艺印章静态表 `CRAFT_STAMPS`、8 选 3 备料任务池 `DAILY_PREP_TASK_POOL` 及非冻结奖励常量。
- `games/beads/src/systems/daily-challenge.ts`: 新增印章批量判定 `evaluateStampUnlockIds`、确定性备料抽选 `pickDailyPrepTasks`（支持 `swappedSlot`），以及只读 ViewModel 投影 `buildStampsViewData` / `buildDailyPrepViewData`。
- `games/beads/src/game/meta-save-schema.ts` & `cloud-sync.ts`: `BeadsMeta` 扁平追加 9 字段（不升版）及 CRDT 云合并（含周宝箱领满归零防旧设备回退守卫）。
- `games/beads/src/game/meta-state.ts`: 落地 `unlockStamps` / `markStampsRead` / `getStampsViewData` 与 `recordDailyPrepEvent` / `claimDailyPrepTask` / `claimDailyPrepWeeklyChest` / `swapDailyPrepTask` / `getDailyPrepViewData`。
- `games/beads/src/features/analytics-feature.ts`: 接入 8 条留存事件转发至 `AnalyticsPort`。
- `games/beads/tests/stamps-and-daily-prep.test.ts`（新增）: 全链路验收 `§6` 正常、边界、异常与 CRDT 云合并。

## 3. 接口、数据与数值契约

### 3.1 广告位注册（`games/beads/src/config/ad-placements.ts`）

- 在 `BEADS_AD_PLACEMENTS` 追加 `dailyPrepSwap: 'daily-prep-swap'`（遵守 D-9：无广告期经 `isPlacementAdUsable` 自动隐藏换任务入口）。

### 3.2 16 枚手艺印章与每日备料单常量（`games/beads/src/config/tuning/daily-challenge.ts`）

- **16 枚手艺印章**（`export interface CraftStampDef { readonly id: string; readonly category: StampCategory; readonly title: string; readonly desc: string; readonly rewardCoins: number; }`，`CRAFT_STAMPS` 长度严格 `16`，以逐条明细为准合计 `525` 豆 = 140+130+130+125）：
  - `progress`（推图册 · 4）：`first_clear`（初试拼豆 / 累计通关 1 关 / 20）、`arc_master_1`（花间画师 / 累计通关 10 关 / 30）、`star_collector_30`（星火微光 / 累计获得 30★ / 40）、`star_collector_100`（匠心璀璨 / 累计获得 100★ / 50）
  - `collection`（收藏册 · 4）：`first_mat`（初换桌垫 / 拥有 ≥2 款台面垫 / 20）、`mat_collector_3`（换垫三回 / 拥有 ≥3 款台面垫 / 30）、`bead_collector_2`（珠玉初藏 / 拥有 ≥2 款珠面 / 30）、`bead_collector_4`（珍藏满柜 / 拥有 ≥4 款珠面 / 50）
  - `craft`（手艺册 · 4）：`combo_lv3`（一气呵成 / 单局连击达到 Lv3 / 25）、`artisan_first`（匠人首印 / 达成 1 次匠人订单 / 30）、`artisan_5`（工坊名匠 / 达成 5 次匠人订单 / 50）、`daily_first`（今日有约 / 完成 1 次每日挑战 / 25）
  - `companion`（陪伴册 · 4）：`cat_first_pet`（初识咪豆 / 摸一摸咪豆 1 天 / 20）、`cat_friend_7`（咪豆熟客 / 累计摸咪豆 7 天 / 35）、`signin_week`（七日之约 / 累计签到满 7 次 / 30）、`prep_chest_1`（备料满箱 / 领取 1 次备料周宝箱 / 40）
- **每日备料单常量（非冻结可调参）**：
  - `export type DailyPrepTaskKind = 'clear_level' | 'clear_3star' | 'combo_lv2' | 'place_beads' | 'pet_cat' | 'daily_clear' | 'zen_clear' | 'artisan_order';`
  - `export interface DailyPrepTaskDef { readonly id: string; readonly kind: DailyPrepTaskKind; readonly title: string; readonly target: number; readonly rewardCoins: number; }`
  - `export const DAILY_PREP_TASK_COUNT = 3;`、`DAILY_PREP_TASK_REWARD_COINS = 20;`、`DAILY_PREP_WEEKLY_TARGET = 7;`、`DAILY_PREP_WEEKLY_CHEST_COINS = 100;`、`DAILY_PREP_SWAP_AD_DAILY_LIMIT = 1;`
  - `export const DAILY_PREP_TASK_POOL: readonly DailyPrepTaskDef[]`（8 条，**禁止任何消费道具/看广告任务**，每条 `rewardCoins: 20`）：
    `prep_clear_2`（`clear_level`, 完成 2 关, 2）、`prep_3star_1`（`clear_3star`, 获得 1 次 3★ 通关, 1）、`prep_combo_lv2`（`combo_lv2`, 单局连击达到 Lv2, 1）、`prep_place_80`（`place_beads`, 累计拼放 80 颗彩豆, 80）、`prep_pet_cat`（`pet_cat`, 摸一摸镇店猫咪豆, 1）、`prep_daily_1`（`daily_clear`, 完成今日特供画, 1）、`prep_zen_1`（`zen_clear`, 禅意重拼完成 1 幅画, 1）、`prep_artisan_1`（`artisan_order`, 达成 1 次匠人订单, 1）。

### 3.3 确定性判定与投影内核（`games/beads/src/systems/daily-challenge.ts`）

- `export interface StampEvalFacts { readonly clearedLevels: number; readonly totalStars: number; readonly ownedMatCount: number; readonly ownedBeadStyleCount: number; readonly maxComboTierReached: number; readonly artisanOrderCount: number; readonly hasDailyClear: boolean; readonly catPetTotalDays: number; readonly signinClaims: number; readonly weeklyChestClaims: number; }`
- `export function evaluateStampUnlockIds(facts: StampEvalFacts, alreadyUnlocked: ReadonlySet<string>): string[]`：逐条比对 16 枚阈值，返回尚未解锁的新达成 id（按 `CRAFT_STAMPS` 顺序）。
- `export function pickDailyPrepTasks(dateKey: string, swappedSlot = -1): readonly [DailyPrepTaskDef, DailyPrepTaskDef, DailyPrepTaskDef]`：基于 `fnv1a32('beads-daily-prep-v1:' + (normalizeDateKey(dateKey) ?? dateKey))` 确定性洗牌取前 3 条；若 `swappedSlot ∈ {0, 1, 2}` 则将该槽替换为洗牌后第 4 条（保证替换后 3 条互异且确定）。
- `export function buildStampsViewData(unlocked: ReadonlySet<string>, unread: ReadonlySet<string>): StampsViewData`（返回 `items`、`unlockedCount`、`totalCount: CRAFT_STAMPS.length`、`hasUnread`）。
- `export function buildDailyPrepViewData(dateKey: string, progress: readonly [number, number, number], claimed: readonly [boolean, boolean, boolean], swappedSlot: number, weeklyStep: number, canSwapAdUsable: boolean): DailyPrepViewData`（`canSwapTaskAd = canSwapAdUsable && swappedSlot < 0 && 存在未完成且未领槽位`、`weeklyChestClaimable = weeklyStep >= DAILY_PREP_WEEKLY_TARGET`）。

### 3.4 `BeadsMeta` 扩展与 CRDT 云合并（`meta-save-schema.ts` + `cloud-sync.ts`，**`META_SAVE_VERSION` 恒为 3**）

- 扁平追加 9 字段：
  - `unlockedStampIds: string[]`（默认 `[]`，仅收在册 16 枚 id 去重保序）
  - `unreadStampIds: string[]`（默认 `[]`，仅收 `unlockedStampIds` 子集）
  - `weeklyChestClaims: number`（默认 `0`，≥0 整数）
  - `dailyPrepDate: string`（默认 `''`）
  - `dailyPrepProgress: [number, number, number]`（默认 `[0, 0, 0]`，每槽 ≥0 整数）
  - `dailyPrepClaimed: [boolean, boolean, boolean]`（默认 `[false, false, false]`）
  - `dailyPrepSwappedSlot: number`（默认 `-1`，仅认 `-1 | 0 | 1 | 2`）
  - `dailyPrepWeeklyStep: number`（默认 `0`，钳 `[0, DAILY_PREP_WEEKLY_TARGET]`，**断签不清零**）
  - `dailyPrepWeeklyStampedDate: string`（默认 `''`）
- `mergeBeadsMeta` CRDT：
  - `unlockedStampIds` 走 `unionStringLists` 单调并集；`unreadStampIds` 走 LWW（`remoteFresher ? remote.unreadStampIds : local.unreadStampIds`）并过滤进合并后 `unlockedStampIds` 集合；`weeklyChestClaims` 取 `Math.max`；
  - `dailyPrepDate`/`Progress`/`Claimed`/`SwappedSlot` 跨日取较新日期侧，同日则 `progress` 逐槽 `max`、`claimed` 逐槽 `||`、`swappedSlot` 有非 `-1` 取非 `-1`（均非 `-1` 取较新侧）；
  - `dailyPrepWeeklyStampedDate` 取较新日期键；`dailyPrepWeeklyStep` 若某侧 `weeklyChestClaims` 严格更大则直接取该侧（防止刚领完归零被旧设备 `7` 覆盖回退），相等时取 `Math.max`。

### 3.5 `MetaState` 接口（`games/beads/src/game/meta-state.ts`）

- 构造器与 `applyMergedMeta` 同步上述 9 字段。
- 印章接口：
  - `get unlockedStampIds(): readonly string[]`、`get hasUnreadStamps(): boolean`
  - `unlockStamps(ids: readonly string[]): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number }`：过滤非法/已拥有 id，原子累加对应 `rewardCoins` 加豆入账、写入 `unlockedStampIds`/`unreadStampIds`、发 `wallet:changed` 与逐枚 `stamp:unlocked` `{ stampId, category, rewardCoins }`。
  - `markStampsRead(): void`（非空才清空 `unreadStampIds` 写档）
  - `getStampsViewData(): StampsViewData`
- 备料单接口：
  - `recordDailyPrepEvent(kind: DailyPrepTaskKind, delta = 1): boolean`：跨日自动重置 `dailyPrepProgress`/`Claimed`/`SwappedSlot` 并写入 `dailyPrepDate = today`（保留 `dailyPrepWeeklyStep` 断签不清零）；命中今日匹配槽推进并钳至 `target`；若 3 槽均 `progress >= target` 且 `dailyPrepWeeklyStampedDate !== today` 则 `dailyPrepWeeklyStep = Math.min(7, step + 1)` 且记 `dailyPrepWeeklyStampedDate = today`。
  - `claimDailyPrepTask(slot: number): number`：`slot ∈ [0..2]`、已达标且未领 ⇒ 发 20 豆、置 `claimed[slot]=true`、发 `wallet:changed` 与 `daily_prep:claimed` `{ dateKey, taskId, slot, rewardCoins }`，返回 20；否则返回 `0` 零副作用。
  - `claimDailyPrepWeeklyChest(): number`：`weeklyStep >= 7` ⇒ 发 100 豆、置 `weeklyStep = 0`、`weeklyChestClaims += 1`、发 `wallet:changed` 与 `daily_prep:weekly_chest` `{ rewardCoins, totalClaims }`，返回 100；否则返回 `0`。
  - `swapDailyPrepTask(slot: number): boolean`：当日未换（`swappedSlot === -1`）且该槽未完成未领 ⇒ 置 `swappedSlot = slot`、`progress[slot] = 0`、`claimed[slot] = false`、发 `daily_prep:swapped` `{ dateKey, slot, newTaskId }`，返回 `true`；否则 `false`。
  - `getDailyPrepViewData(canSwapAdUsable: boolean): DailyPrepViewData`

### 3.6 运营留存埋点转发（`games/beads/src/features/analytics-feature.ts`）

- 复用 `iaaParams` 扁平基元过滤器订阅并转发 8 条留存事件：`cat:petted`、`cat:style-changed`、`stamp:unlocked`、`daily_prep:claimed`、`daily_prep:weekly_chest`、`daily_prep:swapped`、`signin:claimed`、`wallet:changed`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/stamps-and-daily-prep.test.ts`

### 允许修改
- `games/beads/src/config/ad-placements.ts`
- `games/beads/src/config/tuning/daily-challenge.ts`
- `games/beads/src/systems/daily-challenge.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/features/analytics-feature.ts`
- `packages/framework/tests/core/wechat-launch-preflight.test.ts`（规划端追认扩单：仅允许随迁 `BEADS_AD_PLACEMENTS` 新增 `daily-prep-swap` 后的 3 处 9→10 位断言——L43–44 `rewardedJson` 键列表、L62–63 注释与 `'10 个逻辑位'` 断言、L176–179 `parsed.rewarded` 期望列表；⛔ 不得改动或削弱其余任何断言）
- `production/specs/beads-phase3-stamps-and-daily-prep/tasks.md`
- `production/specs/beads-phase3-stamps-and-daily-prep/checklist.md`
- 机械派生同步件（`pnpm run framework:sync` 自动生成的 Cocos 镜像 `.ts` 与 `ctx/index.json`，无 `.meta` 变动）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），且禁止在 `games/beads/src/` 下新建 `.ts` 文件
- ⛔ `games/beads/src/view/**`、`games/beads/src/ui/**`、`games/beads/src/game/beads-shell.ts`（不碰并行/已完成的 `P3-B1` 与下游 `P3-B2`/`P3-C4`）
- ⛔ `META_SAVE_VERSION`（不得由 `3` 升 `4`）、`systems-index.md §3`、`ui-golden` 夹具

## 5. Out of Scope（明确不做）

- ❌ 印章册/备料单/咪豆弹窗渲染视图（归 `P3-B2`）
- ❌ `BeadsShell` 游戏事件到印章与备料单的总装触发接线（归 `P3-C4`）
- ❌ 4 款器物匠艺珠面注册（归 `P3-C4`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（16 枚印章自动发豆、备料 3 任务→周宝箱与埋点转发）
- **WHEN** 依次达成 16 枚印章条件并调 `unlockStamps`，按当日 `dateKey` 推进并领取 3 条备料任务连续 7 天后领取周宝箱，并启用 `AnalyticsFeature`
- **THEN** `CRAFT_STAMPS` 16 枚合计 525 豆（以逐条明细为准）、解锁即发豆 + 亮红点 + `markStampsRead` 清零；每日确定性抽 3 条互异任务（各领 20 豆）；7 天集满领周宝箱 +100 豆并重置步进为 0；8 条留存事件均被 `AnalyticsFeature` 透传
-
### Scenario: 边界 / 空状态 / 越界输入（跨日断签不清零、日换 1 次、周宝箱防 CRDT 回退）
- **WHEN** 跨日后（包含隔天断签 3 天）检查周宝箱进度、同日第二次调用 `swapDailyPrepTask`、传 `canSwapAdUsable = false`，以及一方领完周宝箱归 0 后与未领旧端（`step=7`）合并
- **THEN** 跨日仅重置当日进度/领取/换槽，周宝箱步进断签保留；换任务日限 1 次且换后 3 条仍互异；无广告位时 `canSwapTaskAd === false`；领箱后 CRDT 保持 `weeklyChestClaims` 更大侧的归 0 值不被旧设备 `7` 覆写

### Scenario: 异常 / 不兼容状态（重复解锁、未达标领奖、老档/脏档降级）
- **WHEN** 重复解锁已获印章或非法 id、未完成或重复领取备料任务/周宝箱、对已完成槽调用换任务，以及缺失 9 字段老档与含负进度/越界槽号脏档走 `normalizeBeadsMeta`
- **THEN** 重复/非法/未达标操作均返回 `0`/`false` 且零加豆零写档零事件；老档补齐默认值不丢既有字段，脏档逐字段降级修复
