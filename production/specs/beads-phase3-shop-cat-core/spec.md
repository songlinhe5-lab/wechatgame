# Beads Phase 3 Shop Cat Core Spec (`P3-C2`)

- **Feature**: `beads-phase3-shop-cat-core`
- **Task ID**: `WXG-T-1332`（收编 `WXG-T-1225` / `WXG-T-1226` 逻辑段；阶段 3 交接包 `P3-C2`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（轨 C · 咪豆核心逻辑与存档，与 `P3-B1 / WXG-T-1331` 并行无冲突）
- **Base Commit**: `36b0b028cd72fde46e9c7e5e85647934bf3ea3fb`
- **Authoritative Sources**:
  - `games/beads/design/art/specs/shop-cat-spec.md`（首期 3 姿态 + `style2`/`style5` 双套定稿规格）
  - `games/beads/design/worldview-bible.md §2.2`（镇店三花猫轻陪伴 norm：对局零节点、会话气泡 ≤ 1 次 ≤ 12 字）
  - `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md §3 M1`（6 态 FSM / 每日首摸 5 豆）
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`
  - `games/beads/src/view/meta-types.ts`（`P3-C1` 已冻结 `ShopCatPose` / `ShopCatViewData`）
  - `games/beads/src/game/{meta-save-schema,meta-state,cloud-sync}.ts`
  - `knowledge/lessons/` 命中条目：`K-035`、`K-045`、`K-060`、`K-064`

## 1. Why

镇店三花猫「咪豆」的图片资产（`style2` / `style5` 双套 3 姿态）已在 `P3-A2` 落库，`ShopCatViewData` 只读契约已在 `P3-C1` 冻结。本包在**零新增 `src/*.ts`**（严守 L1 无 `.ts.meta` 债）且**不升 `META_SAVE_VERSION`**（保持 `3`）的前提下，落盘咪豆非冻结配置常量、`BeadsMeta` 4 个扁平存档字段 + CRDT 云合并、`MetaState` 每日首摸 5 豆持久化，以及确定性、可挂起的纯逻辑 FSM 控制器 `ShopCatController`。

## 2. What Changes

- `games/beads/src/config/tuning/menu.ts`: 导出 `ShopCatStyleSet`、双套列表与默认档、首期 3 核心姿态、首摸 **5 豆**、气泡字数/会话频控、闲置/事件时长及短句表（非冻结参数）。
- `games/beads/src/game/meta-save-schema.ts`: `BeadsMeta` 扁平追加 `catPetRewardDate`、`catPetTotalDays`、`catStyleSet`、`catAccessoryId`（**不升 `META_SAVE_VERSION = 3`**），补齐默认值与 `normalizeBeadsMeta` 清洗。
- `games/beads/src/game/cloud-sync.ts`: `mergeBeadsMeta` 补齐上述 4 字段 CRDT 合并。
- `games/beads/src/game/meta-state.ts`: 扩展 `MetaState` 首摸领豆 / 外观双套 / 配饰读写接口，并在同文件导出纯逻辑 FSM 类 `ShopCatController`（引擎无关、禁用 `Math.random()`、热路径零分配、`project()` 返回 `ShopCatViewData`）。
- `games/beads/tests/shop-cat-core.test.ts`（新增）: 覆盖 `§6` 正常、边界、异常与 CRDT 云合并全链路。

## 3. 接口、数据与数值契约

### 3.1 咪豆非冻结配置常量（落 `games/beads/src/config/tuning/menu.ts`）

- `export type ShopCatStyleSet = 'style2' | 'style5';`
- `export const SHOP_CAT_STYLE_SETS = Object.freeze(['style2', 'style5'] as const);`
- `export const SHOP_CAT_DEFAULT_STYLE_SET: ShopCatStyleSet = 'style2';`
- `export const SHOP_CAT_PRIMARY_POSES = Object.freeze(['sunbathe', 'nap', 'pounce_bead'] as const);`
- `export const SHOP_CAT_PET_REWARD_COINS = 5;`
- `export const SHOP_CAT_BUBBLE_MAX_CHARS = 12;`
- `export const SHOP_CAT_MAX_BUBBLES_PER_SESSION = 1;`
- `export const SHOP_CAT_IDLE_MIN_SEC = 5;`
- `export const SHOP_CAT_IDLE_MAX_SEC = 10;`
- `export const SHOP_CAT_EVENT_HOLD_SEC = 2.5;`
- `export const SHOP_CAT_WAIT_DOOR_HOURS = 24;`
- `export const SHOP_CAT_BUBBLES = Object.freeze({ petReward: '叼来一颗小豆 +5', petGreeting: '喵~ 暖呼呼的', waitDoor: '等你回来拼豆啦', newWork: '新作品好漂亮', celebrate: '这幅画真好看！', nap: '暖洋洋的…' } as const);`（全条满足 `Array.from(text).length <= SHOP_CAT_BUBBLE_MAX_CHARS`）。

### 3.2 `BeadsMeta` 扁平扩展（落 `games/beads/src/game/meta-save-schema.ts`，**`META_SAVE_VERSION` 恒为 3**）

- `catPetRewardDate: string;`（最近一次每日首摸领 5 豆的本地日期键 `YYYY-M-D`，默认 `''`）
- `catPetTotalDays: number;`（累计首摸天数 ≥0 整数，默认 `0`，独立校验不因跨日清空）
- `catStyleSet: ShopCatStyleSet;`（默认 `'style2'`；非法值降级回 `'style2'`）
- `catAccessoryId: string | null;`（默认 `null`；非字符串或空串降级 `null`，合法值裁剪至 ≤32 字符）
- `defaultBeadsMeta()` 与 `normalizeBeadsMeta(raw)` 补齐清洗与 `changed` 对账判定（老档缺失 4 字段安全回落默认值，不丢任何既有存档字段）。

### 3.3 `MetaState` 接口与 `ShopCatController` FSM（落 `games/beads/src/game/meta-state.ts`）

- **`MetaState` 新增接口**：
  - `get canPetCatRewardToday(): boolean`（`this._catPetRewardDate !== dateKey(this._clock())`）
  - `get catPetTotalDays(): number`、`get catStyleSet(): ShopCatStyleSet`、`get catAccessoryId(): string | null`
  - `claimCatPetReward(): number`：今日未领 ⇒ 设 `catPetRewardDate = today`、`catPetTotalDays += 1`、增加 `SHOP_CAT_PET_REWARD_COINS`（+5 豆，写入 `coins` 并由 `addCoins` / 落档发 `wallet:changed`）及派发 `'cat:petted'` `{ rewardedCoins: 5, totalDays }`，返回 `5`；同日二摸 ⇒ **零改档、零加豆、零新事件**，返回 `0`。
  - `setCatStyleSet(style: ShopCatStyleSet): boolean`：合法枚举校验（非法返 `false`），相同幂等返 `true`，变更写档发 `'cat:style-changed'`。
  - `setCatAccessoryId(id: string | null): void`：清洗后幂等写档。
- **纯逻辑 FSM 类 `ShopCatController`**（禁用 `Math.random()`，全部随机依赖注入 `rng: () => number`；对局 zero-node 挂起；热路径零分配）：
  - `export type ShopCatScenePhase = 'menu' | 'play' | 'pause';`
  - `export interface ShopCatControllerOptions { readonly rng: () => number; readonly initialPose?: ShopCatPose; readonly offlineHours?: number; }`
    - 冷启动时若 `(offlineHours ?? 0) >= SHOP_CAT_WAIT_DOOR_HOURS`，首态置 `'wait_door'`（仅冷启动判一次），否则取 `initialPose ?? 'sunbathe'`。
  - `get scenePhase(): ShopCatScenePhase`、`get pose(): ShopCatPose`、`get bubblesShownThisSession(): number`
  - `setScenePhase(phase: ShopCatScenePhase): void`：切至 `'play'` / `'pause'` 时暂停推进，`project()` 恒返回 `visible: false`。
  - `tick(dtSec: number): void`：仅 `scenePhase === 'menu'` 且 `dtSec > 0` 时推进；临时事件态（`tilt_inspect`/`celebrate`/`pounce_bead`）到期自动回落 `'sunbathe'`；气泡倒计时到期置 `null`；闲置计时到期从 `SHOP_CAT_PRIMARY_POSES` 按确定性 `rng` 切至不同姿态（`idleSec ∈ [5, 10]`）。
  - `onPet(rewardedCoins: number): void`：`'wait_door'` 被摸醒转 `'sunbathe'`，其余转 `'pounce_bead'`（维持 `SHOP_CAT_EVENT_HOLD_SEC`）；若 `bubblesShownThisSession < SHOP_CAT_MAX_BUBBLES_PER_SESSION`，触发 1 次气泡（`rewardedCoins > 0` 取 `SHOP_CAT_BUBBLES.petReward`，否则若从 `'wait_door'` 醒来取 `waitDoor` 或 `petGreeting`）并递增会话气泡计数，**本会话此后不再冒任何气泡**。
  - `notifyEvent(kind: 'new-work' | 'celebrate'): void`：分别设 `'tilt_inspect'` / `'celebrate'`（维持 `SHOP_CAT_EVENT_HOLD_SEC`）。
  - `project(meta: { readonly canPetRewardToday: boolean; readonly accessoryId: string | null }): ShopCatViewData`：就地覆写实例内预分配缓冲槽并直接返回该只读视图引用（多次调用零新对象创建，字段严格对齐 `ShopCatViewData`：`visible`、`pose`、`frameIndex`、`accessoryId`、`bubbleText`、`canPetRewardToday`）。

### 3.4 CRDT 云合并（落 `games/beads/src/game/cloud-sync.ts`）

- 在 `mergeBeadsMeta(local, remote, meta)` 中合并 4 字段：
  - `catPetRewardDate`：跨日期取较新本地日期键（与 `signinLastDate` 同口径 `compareDateKeys` / 新日期优先）；
  - `catPetTotalDays`：`Math.max(local.catPetTotalDays, remote.catPetTotalDays)`（单调不减）；
  - `catStyleSet` & `catAccessoryId`：LWW 语义（`remoteFresher ? remote : local`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/shop-cat-core.test.ts`

### 允许修改
- `games/beads/src/config/tuning/menu.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/cloud-sync.ts`
- `production/specs/beads-phase3-shop-cat-core/tasks.md`
- `production/specs/beads-phase3-shop-cat-core/checklist.md`
- 机械派生同步件（`pnpm run framework:sync` 自动生成的 Cocos 镜像 `.ts` 与 `ctx/index.json`，无 `.meta` 变动）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），且禁止在 `games/beads/src/` 下新建 `.ts` 文件
- ⛔ `games/beads/src/view/**`、`games/beads/src/game/beads-shell.ts`（归并发包 `P3-B1` 或后续 `P3-B2`）
- ⛔ `META_SAVE_VERSION`（不得由 `3` 升 `4`）、`systems-index.md §3`、`ui-golden` 夹具

## 5. Out of Scope（明确不做）

- ❌ 咪豆 4 场景图片渲染与点击热区视图（归 `P3-B2`）
- ❌ `BeadsShell` 触控事件与轻「喵」音效接线（归 `P3-B2` / `P3-C4`）
- ❌ 16 枚手艺印章册与每日备料单逻辑（归 `P3-C3`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（确定性 3 姿态 FSM、首摸 +5 豆与双套切换）
- **WHEN** 用同一 `seed` 构造两个 `ShopCatController` 并推进 `tick`，调 `MetaState.claimCatPetReward()`，并切换 `setCatStyleSet('style5')`
- **THEN** 两控制器姿态切换序列逐拍全等且覆盖 `SHOP_CAT_PRIMARY_POSES`（3 姿态）；首摸得 `+5` 豆、`catPetTotalDays` 增至 `1`、`canPetCatRewardToday` 变 `false` 且重实例化回显；`setCatStyleSet('style5')` 落盘保留

### Scenario: 边界 / 空状态 / 越界输入（24h 归来、对局挂起、会话气泡 ≤1 与零分配）
- **WHEN** `offlineHours === 24`（对比 `23.9`）、切入 `'play'`/`'pause'` 推进 `tick`、连续摸猫 3 次并检查气泡次数与长度、以及连续 20 帧调用 `project()`
- **THEN** `24h` 首态为 `'wait_door'`（`23.9h` 为 `'sunbathe'`）；对局/暂停态 `visible === false` 且 `tick` 不推进计时；会话气泡最多出现 1 次且所有短句长度 ≤ 12 字；`project()` 连续返回同一对象引用（热路径零分配）

### Scenario: 异常 / 不兼容状态（同日二摸、老档/脏档清洗与 CRDT 云合并）
- **WHEN** 同日第二次调用 `claimCatPetReward()`、用缺失 4 字段的老档及含非法 `catStyleSet`/`catPetTotalDays: -5` 的脏档运行 `normalizeBeadsMeta`、以及两方向执行 `mergeBeadsMeta`
- **THEN** 同日二摸返回 `0`、零加豆、零 `wallet:changed`/`cat:petted` 事件；老档补齐默认值不丢其他字段，脏档降级 `'style2'`/`0`/`null`；CRDT 保留较新日期、`max(catPetTotalDays)` 及较新方 `catStyleSet`/`catAccessoryId`
