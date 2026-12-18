# Beads Phase 3 Contracts & Table Mats Spec

- **Feature**: `beads-phase3-contracts-and-table-mats`
- **Task ID**: `WXG-T-1330`（收编 `WXG-T-1234` 逻辑与数据段；阶段 3 交接包 `P3-C1`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（轨 C · 执行端 IDE 并行首包）
- **Base Commit**: `40816a601cc06bfa222007a97949b96d0cfb930b`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源，本单不改 §3）
  - `games/beads/design/worldview-bible.md §4.2`（轴二 · 对局台面垫低饱和静底红线 ≤ 12%）
  - `games/beads/design/proposals/star-economy-and-retention.md §17.2`（第 2–3 周台面垫 5 款定价：250 / 350 / 450 / 500 / 600）
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`（Q1–Q4=甲拍板与三轨解耦口径）
  - `games/beads/src/config/skins/registry.ts`、`games/beads/src/config/tuning/menu.ts`、`games/beads/src/game/meta-state.ts`
  - `games/beads/tests/skin-system.test.ts`、`games/beads/tests/meta-state.test.ts`
  - `knowledge/lessons/testing-guard.md` / `process-ledger.md`（命中条目：`K-035`、`K-060`、`K-064`、`K-174`）

## 1. Why

当前装扮馆外观总出口仅 1050 豆，主流玩家第 5–6 天即买穿。本包在零改动 UI 渲染与零新增 `src/*.ts` 文件的前提下，冻结阶段 3 四组只读 ViewModel 契约接口（解锁下游轨 B 与轨 C 并行开发），并落盘 5 款低饱和新台面垫数据包、售价表与饱和度机械门禁。

## 2. What Changes

- `games/beads/src/view/meta-types.ts`: 追加阶段 3 四组只读 ViewModel 类型契约（`SkinsTabKind` / `SigninModalTab` / `GalleryModalTab` / `ShopCatViewData` / `StampsViewData` / `DailyPrepViewData`），**不改动** `MetaViewData` 必填字段。
- `games/beads/src/config/skins/registry.ts`: 导出 `SKIN_SURFACE_TOKEN_KEYS`、`TABLE_MAT_MAX_HSV_SATURATION`、`TABLE_MAT_MIN_HSV_VALUE`；在保留索引 `0 = warm-paper`、`1 = cool-violet` 不动的基础上，新增并冻结 5 款台面垫（`sakura-linen` / `celadon-cloth` / `walnut-light` / `winter-fleece` / `gingham-linen`）。
- `games/beads/src/config/tuning/menu.ts`: 扩展 `SKIN_PRICES_COINS` 加入 5 款新台面垫的豆币买断价（250 / 350 / 450 / 500 / 600）。
- `games/beads/tests/table-mats.test.ts`（新增）: 覆盖 HSV 饱和度/明度机械门禁（含阳性负样本，K-060）、注册表与价表双向一致性、5 款新台垫买断/穿戴/边界/异常/CRDT 云合并全链路。

## 3. 接口、数据与数值契约

### 3.1 阶段 3 四组只读 ViewModel 契约（追加至 `games/beads/src/view/meta-types.ts`）

```ts
export type SkinsTabKind = 'bead-style' | 'table-mat';
export type SigninModalTab = 'calendar' | 'daily-prep';
export type GalleryModalTab = 'wall' | 'stamps';

export type ShopCatPose =
    | 'sunbathe'
    | 'nap'
    | 'tilt_inspect'
    | 'pounce_bead'
    | 'celebrate'
    | 'wait_door';

export interface ShopCatViewData {
    readonly visible: boolean;
    readonly pose: ShopCatPose;
    readonly frameIndex: number;
    readonly accessoryId: string | null;
    readonly bubbleText: string | null;
    readonly canPetRewardToday: boolean;
}

export type StampCategory = 'progress' | 'collection' | 'craft' | 'companion';

export interface StampItemView {
    readonly id: string;
    readonly category: StampCategory;
    readonly title: string;
    readonly desc: string;
    readonly unlocked: boolean;
    readonly isNew: boolean;
    readonly rewardCoins: number;
}

export interface StampsViewData {
    readonly items: readonly StampItemView[];
    readonly unlockedCount: number;
    readonly totalCount: number;
    readonly hasUnread: boolean;
}

export interface DailyPrepTaskView {
    readonly id: string;
    readonly title: string;
    readonly progress: number;
    readonly target: number;
    readonly rewardCoins: number;
    readonly claimed: boolean;
    readonly completed: boolean;
}

export interface DailyPrepViewData {
    readonly dateKey: string;
    readonly tasks: readonly DailyPrepTaskView[];
    readonly weeklyChestStep: number;
    readonly weeklyChestTarget: number;
    readonly weeklyChestClaimable: boolean;
    readonly canSwapTaskAd: boolean;
}
```

### 3.2 5 款低饱和台面垫数据包（写入 `games/beads/src/config/skins/registry.ts`）

> ⛔ **L1 工程纪律**：不得在 `games/beads/src/` 下新建 `.ts` 文件（避免无编辑器环境下产生 `.ts.meta` 债）；直接在同一文件中基于 `DEFAULT_PALETTE` 展开并覆写 9 枚静底台面键（ES5 spread 守卫对普通对象展开安全，或使用 `Object.freeze({ ...DEFAULT_PALETTE, ... })` 并验证 `check:es5spread`），最后对每个 `BeadsSkin` 及 `tokens` 均调用 `Object.freeze`。
> **索引保护**：`REGISTRY[0]` 必须保持 `WARM_PAPER_SKIN`、`REGISTRY[1]` 必须保持 `COOL_VIOLET_SKIN`，5 款新台垫按单价升序依次追加于 `[2..6]`。

- **静底台面键白名单**（与 `registry.ts` 同文件导出）：
  - `export const SKIN_SURFACE_TOKEN_KEYS = Object.freeze(['background', 'panel', 'panelBorder', 'slot', 'slotBorder', 'slotDashed', 'cardPressed', 'cardDisabled', 'cardDisabledBorder'] as const);`
  - `export const TABLE_MAT_MAX_HSV_SATURATION = 0.12;`
  - `export const TABLE_MAT_MIN_HSV_VALUE = 0.78;`（用户 2026-12-18 拍板：§3.2 锁定 hex 中三枚 `slotDashed` 的 V 为 `0.7882–0.7961`——`#B8CBC2` 0.7961、`#BABDC9` 0.7882、`#CBC3B4` 0.7961——与原 `0.80` 冲突，保持 hex 与饱和度红线 `S_hsv <= 0.12` 不变，放宽明度下限至 `0.78`）
- **5 款新台垫精确色值与定价**（定价归 `games/beads/src/config/tuning/menu.ts::SKIN_PRICES_COINS`，属 `[非冻结·playtest 可调参位]`）：

| 顺序 | `id` | `label` | 定价 | 9 枚静底台面键精确 hex（其余字段继承 `DEFAULT_PALETTE`） |
|---|---|---|---|---|
| 2 | `sakura-linen` | `浅樱亚麻` | `250` | `background: '#F4EAEC'`, `panel: '#FCF7F8'`, `panelBorder: '#E6D8DB'`, `slot: '#F8F1F3'`, `slotBorder: '#DFD0D4'`, `slotDashed: '#D2C1C6'`, `cardPressed: '#F8F1F3'`, `cardDisabled: '#F8F1F3'`, `cardDisabledBorder: '#E6D8DB'` |
| 3 | `celadon-cloth` | `青瓷素布` | `350` | `background: '#E6EFEA'`, `panel: '#F5FAF7'`, `panelBorder: '#D2E0D9'`, `slot: '#EFF6F2'`, `slotBorder: '#C7D8D0'`, `slotDashed: '#B8CBC2'`, `cardPressed: '#EFF6F2'`, `cardDisabled: '#EFF6F2'`, `cardDisabledBorder: '#D2E0D9'` |
| 4 | `walnut-light` | `胡桃浅木垫` | `450` | `background: '#EDE4D7'`, `panel: '#F9F4EC'`, `panelBorder: '#DED6CA'`, `slot: '#F4ECE2'`, `slotBorder: '#D6CDC0'`, `slotDashed: '#CCC2B5'`, `cardPressed: '#F4ECE2'`, `cardDisabled: '#F4ECE2'`, `cardDisabledBorder: '#DED6CA'` |
| 5 | `winter-fleece` | `冬夜暖绒灰` | `500` | `background: '#E6E7EC'`, `panel: '#F5F6F9'`, `panelBorder: '#D4D6DF'`, `slot: '#EFEFF4'`, `slotBorder: '#C9CBD6'`, `slotDashed: '#BABDC9'`, `cardPressed: '#EFEFF4'`, `cardDisabled: '#EFEFF4'`, `cardDisabledBorder: '#D4D6DF'` |
| 6 | `gingham-linen` | `格纹棉麻浅垫` | `600` | `background: '#F2EEE5'`, `panel: '#FAF8F2'`, `panelBorder: '#E3DDD0'`, `slot: '#F6F3EC'`, `slotBorder: '#D9D2C4'`, `slotDashed: '#CBC3B4'`, `cardPressed: '#F6F3EC'`, `cardDisabled: '#F6F3EC'`, `cardDisabledBorder: '#E3DDD0'` |

### 3.3 饱和度机械门禁口径

- 采用 **HSV 饱和度与明度公式**：`S_hsv = max === 0 ? 0 : (max - min) / max`、`V = max`（`r,g,b ∈ [0, 1]`）。
- **门禁断言**：
  1. 全池 7 款皮肤的 `background` 必须满足 `S_hsv <= 0.12` 且 `V >= 0.78`；
  2. 新增 5 款台面垫与 `cool-violet` 的全部 9 枚 `SKIN_SURFACE_TOKEN_KEYS` 必须满足 `S_hsv <= 0.12` 且 `V >= 0.78`（用户 2026-12-18 拍板由原 `0.80` 放宽至 `0.78` 以匹配 §3.2 三枚 `slotDashed` 实测 V `0.7882–0.7961`；既有默认 `warm-paper` 的历史 `panelBorder #E6DAC3` 为 `15.22%` 维持原值不改，以免破坏默认引用身份与既有金样本）；
  3. 必须附带阳性负样本校验（例如 `#FF88AA` 必须被门禁判 FAIL，守 `K-060`）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/tests/table-mats.test.ts`

### 允许修改
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/config/skins/registry.ts`
- `games/beads/src/config/tuning/menu.ts`
- `production/specs/beads-phase3-contracts-and-table-mats/tasks.md`
- `production/specs/beads-phase3-contracts-and-table-mats/checklist.md`
- 机械派生同步件（随 `pnpm run framework:sync` 与索引刷新自动生成，不手改、无 `.meta` 变动）：
  - `games/beads/cocos/assets/scripts/game/view/meta-types.ts`
  - `games/beads/cocos/assets/scripts/game/config/skins/registry.ts`
  - `games/beads/cocos/assets/scripts/game/config/tuning/menu.ts`
  - `ctx/index.json`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），且禁止在 `games/beads/src/` 下新建 `.ts` 文件
- ⛔ `games/beads/src/view/skins-content.ts`、`skins-geometry.ts`、`meta-layout.ts`、`dialog-template.ts`（归轨 B `P3-B1`）
- ⛔ `games/beads/src/game/beads-shell.ts`、`meta-state.ts`（本包仅扩配置表，不改状态机实现）
- ⛔ 未列入本节的 `packages/framework/**`、`games/breakout/**`、`games/beads/design/gdd/systems-index.md §3`

## 5. Out of Scope（明确不做）

- ❌ 装扮馆「珠面 | 台面垫」双页签与翻页器 UI（归 `P3-B1`）
- ❌ 咪豆 FSM、16 枚手艺印章册、每日备料单逻辑实现（归 `P3-C2` / `P3-C3`）
- ❌ 修改任何视觉渲染与重抓 `ui-golden` 金样本（本包要求 `ui-golden` 13/13 零漂移）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（注册表、买断、切肤与留存）
- **WHEN** 玩家依次使用充足豆子调用 `MetaState.buySkin(id)` 买断 5 款新台面垫并切换 `settings.skinId`
- **THEN** 7 款台面垫均不可变冻结、`REGISTRY[0]`/`REGISTRY[1]` 保持不变、买断后精准扣款并写入 `ownedSkinIds`、`normalizeSettings` 原样保留新 `skinId`、重实例化后拥有态与穿戴态完整回显

### Scenario: 边界 / 空状态 / 越界输入（饱和度门禁与价格对齐）
- **WHEN** 执行 HSV 饱和度机械门禁（含 `#FF88AA` 负样本）、核对 `SKIN_PRICES_COINS` 与非默认注册表、并用恰好等于售价（如 250 / 600 豆）的余额买断
- **THEN** 5 款新台垫全部 9 枚静底键 `S_hsv <= 0.12` 且 `V >= 0.78`、负样本被拦截、`SKIN_PRICES_COINS` 与非默认注册表 1:1 双向覆盖、恰好够买时余额归零且买断成功

### Scenario: 异常 / 不兼容状态（余额不足、重复买断、云合并与零视觉漂移）
- **WHEN** 余额差 1 豆尝试购买、重复买断已拥有台垫、尝试买默认肤或未注册 id、以及 `mergeCloudMeta` 合并含新台垫 id 的远端档案
- **THEN** 余额不足/未注册 id 返回 `false` 且零扣款；重复买断已拥有台垫与默认肤遵循既有 `MetaState.buySkin` 幂等早退（返回 `true`、零扣款、零新事件，且默认肤 `skinPrice === null`）、`mergeCloudMeta` 保留双方 `ownedSkinIds` 并集、全量既有 `skin-system` / `meta-state` / `beads-shell` / `ui-golden`（13/13）全部绿灯零漂移
