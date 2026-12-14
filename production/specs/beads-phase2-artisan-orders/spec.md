# 阶段 2 第三单：「匠人订单」满星后再玩约束与 207 关 Bot 可达性闭环 Spec

- **Feature**: `beads-phase2-artisan-orders`
- **Task ID**: `WXG-T-1231`（`TODO-P1-S4` · 阶段 2 路线图 `2.7`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（订单纯逻辑 + 207 关 Bot 可达性门 + `BeadsMeta` 徽记持久化与 CRDT 云合并 + 详情木牌/结算木牌只读展示 + 印章册事件钩子）
- **Base Commit**: `99a67173ed156be481722c8eb56ea2830e68d66f`（⚠ **并发施工顺序提醒**：本单与 `WXG-T-1285` 包 A 共同轻触 `beads-game.ts` / `state.ts` / `snapshot-shards.ts`，**建议等 `WXG-T-1285` 合入 `develop` 后 `git pull --rebase` 再开工**，可彻底规避合并冲突）
- **Authoritative Sources**:
  - `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md` §4 S4 & §8 D-5（D-5 已拍板：**只给印章与徽记，不发豆**）
  - `production/plans/2026-12-14-beads-phase1-launch-roadmap.md` §2 2.7
  - `production/qa/beads/phase1-p0-bot-sim-20261210.md`（WXG-T-1242 207 关 Bot 仿真口径）
  - `games/beads/design/gdd/systems-index.md §3.7 / §3.10`（`STAR_TIER_K` / `COMBO_STREAK_TIERS = [2, 4, 7]` — **本单零改动 §3 冻结常量**）
  - `docs/architecture/control-manifest.md`（L1–L6、热路径零分配、§20 UI 架构守则）
  - `knowledge/lessons/`: `K-038`（真输入链单测）、`K-186`（`frame*` 整体缩放换算）、`K-243`（存量/环境红只报不修）、`K-245`（复用快照多帧隔离）

---

## 1. Why

满星（3★）通关一关后，玩家目前缺少再次挑战同一关的高阶玩法目标。按 2026-12-14 用户拍板（D-5 + 本单 3 项契约锁定）：
1. 对**已 3★** 的普通关开放 1 条按关卡 `uid` 确定性派生的**「匠人订单」**（空手成画 / 小盘巧手 / 慢工细活 / 行云流水）；
2. **被动自动生效（零摩擦）**：已 3★ 关重玩普通局（非从容、非续时）满足约束即自动解锁该关烫金**匠人徽记**，详情木牌与结算木牌只读展示，零新增点击热区、11 态 UI 金样本零漂移；
3. **只给印章与徽记、绝不发豆（D-5）**：徽记扁平持久化至 `BeadsMeta.artisanOrderUids` 并走 CRDT 并集云同步，同时在 `level:cleared` 上报 `artisanOrderKind` / `artisanOrderFirstComplete` 供阶段 3 印章册（`WXG-T-1236`）订阅；
4. **0 条不可达订单上线**：通过独立 207 关生产 Bot 仿真脚本实证全池每关订单可达（`慢工细活` 不可达关自动筛入 `ARTISAN_SPEED_EXEMPT_UIDS` 确定性回落）。

---

## 2. What Changes

- **纯逻辑订单池与判定引擎（落位 `games/beads/src/systems/clear-panel.ts`，零新增 `src/*.ts`）**：
  - 定义 4 类订单 `ArtisanOrderKind`、确定性派单函数 `artisanOrderForLevel`（复用 `daily-challenge.ts::fnv1a32`）、判定函数 `evaluateArtisanOrder`（复用 `sprint.ts::tierForStreak` 与 `tuning::tierSecondsFor`）、结算提示格式化 `clearArtisanOrderLabel` 及 Bot 实证维护的 `ARTISAN_SPEED_EXEMPT_UIDS`。
- **207 关全池 Bot 可达性核验脚本（`tools/scripts/verify-artisan-orders.mjs`）**：
  - 走生产引擎 `BeadsGame` + `createBotPolicy('greedy-acb')`（0 道具、12 槽不扩容）全扫 207 关，验证每关分配的匠人订单 100% 可达；若有 `speed-master` 关在 Bot/人类节拍下无法达成 `≤ 0.80 × T₃`，列出清单并回填 `ARTISAN_SPEED_EXEMPT_UIDS` 直至输出 `207/207 PASS (0 unreachable)`。
- **徽记持久化与云同步（`meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`）**：
  - `BeadsMeta` 扁平追加 `artisanOrderUids: string[]`（不升 `META_SAVE_VERSION = 3`，老档自动回落 `[]`），`MetaState` 新增 `hasArtisanOrder` / `artisanOrderUids` / `recordArtisanOrder`（零发豆！），`mergeBeadsMeta` 走 `unionStringLists` 单调并集 CRDT 合并。
- **对局判定、事件钩子与快照投影（`beads-game-types.ts`、`beads-game.ts`、`state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`、`beads-shell.ts`）**：
  - `BeadsGameOptions` 增 `onArtisanOrderComplete` 回调；普通关通关且 `!replaySandbox && prevStars >= 3` 时自动判定当关订单并落账，`level:cleared` 增量追加可选 `artisanOrderKind?: ArtisanOrderKind` 与 `artisanOrderFirstComplete?: boolean`。
  - `BeadsSnapshot`（`PANEL_SHARD_FIELDS`）增 `clearArtisanOrderTitle: string` 与 `clearArtisanOrderFirst: boolean`（初值 `''` / `false`，局内 HUD 不可见）。
  - `BeadsShell` 注入 `onArtisanOrderComplete`（接 `meta.recordArtisanOrder`），并在打开 `level-detail` 且该关 `stars >= 3` 时投影只读 `detailArtisanOrder`（未满 3★ 恒为 `undefined`）。
- **只读 UI 呈现（`meta-types.ts`、`meta-level-detail-page.ts`、`view-model.ts`）**：
  - 详情木牌（仅 `stars >= 3`）：在橱窗珠面底缘（`trayY`）与三列信息行（`infoCy`）之间的 60px 净空带（`orderCy = band.showcaseY + 193`）绘制只读暖木/烫金胶囊，零热区、零遮挡、全量 `frame*` 换算（K-186）。
  - 结算木牌（仅当本局达成匠人订单）：在普通关 `layout.hintY` 排他显示 `✦ 匠人订单达成 · <标题>`（首通）或 `✦ 匠人徽记 · <标题>`（复达），优先级位于 `从容一局` 之后、`差距提示` / `连击小字` 之前；11 态 UI 金样本**逐字节零漂移**。
- **Cocos 镜像与测试**：
  - `pnpm run framework:sync` 自动同步受影响 `games/beads/cocos/assets/scripts/game/**` 镜像；新增 `games/beads/tests/artisan-orders.test.ts`。

---

## 3. 接口、数据与数值契约

### 3.1 订单类型、派单与判定（`games/beads/src/systems/clear-panel.ts`）

```ts
export type ArtisanOrderKind = 'no-powerup' | 'no-expand' | 'speed-master' | 'combo-flow';

export const ARTISAN_ORDER_KINDS: readonly ArtisanOrderKind[] = Object.freeze([
  'no-powerup',
  'no-expand',
  'speed-master',
  'combo-flow',
]);

/** `[WXG-T-1231]` 慢工细活：目标用时 = max(10, round(T₃ × 0.80))。 */
export const ARTISAN_SPEED_RATIO = 0.8;
export const ARTISAN_SPEED_MIN_SEC = 10;

/**
 * `[WXG-T-1231]` 经 `tools/scripts/verify-artisan-orders.mjs` 全池 207 关 Bot 实测
 * 无法在 `0.80 × T₃` 内达成的关卡 uid 集合（豁免集合由实测数据填充；命中则排除
 * `'speed-master'`，从其余可达项确定性派生，保证 0 条不可达订单上线）。
 */
export const ARTISAN_SPEED_EXEMPT_UIDS: ReadonlySet<string> = new Set<string>([
  // Task 2 运行 verify-artisan-orders.mjs 后按实测结果填入（若全可达则留空）
]);

export interface ArtisanOrderSpec {
  readonly kind: ArtisanOrderKind;
  readonly title: string;
  readonly desc: string;
  /** 仅 `kind === 'speed-master'` 时存在（单位：秒）。 */
  readonly speedTargetSec?: number;
}

export interface ArtisanOrderRunContext {
  readonly mode: GameMode;
  readonly prevStars: number;
  readonly calmMode: boolean;
  readonly revived: boolean;
  readonly powerupsUsed: number;
  readonly trayExpanded: boolean;
  readonly clearElapsed: number;
  readonly maxPlaceCombo: number;
}

export function artisanSpeedTargetSec(levelTime: number, starTierK?: readonly number[]): number;

export function artisanOrderForLevel(
  levelId: string,
  levelTime: number,
  starTierK?: readonly number[],
  fillableTotal?: number,
): ArtisanOrderSpec;

export function evaluateArtisanOrder(
  order: ArtisanOrderSpec,
  ctx: ArtisanOrderRunContext,
): boolean;

export function clearArtisanOrderLabel(title: string, firstComplete: boolean): string;
```

精确语义规则：
1. `artisanSpeedTargetSec(levelTime, starTierK)`：`Math.max(ARTISAN_SPEED_MIN_SEC, Math.round(tierSecondsFor(levelTime, 3, starTierK) * ARTISAN_SPEED_RATIO))`。
2. `artisanOrderForLevel(levelId, levelTime, starTierK, fillableTotal)`：
   - 构造候选数组：遍历 `ARTISAN_ORDER_KINDS`，若 `k === 'speed-master' && ARTISAN_SPEED_EXEMPT_UIDS.has(levelId)` 跳过；若 `k === 'combo-flow' && fillableTotal !== undefined && fillableTotal < COMBO_STREAK_TIERS[2]` 跳过（保证候选非空，至少含 `no-powerup` 与 `no-expand`）。
   - 索引 = `fnv1a32('artisan:' + levelId) % candidates.length`（L4 零 `Math.random()`，同关恒定）。
   - 文案映射：
     - `'no-powerup'` → `{ kind, title: '空手成画', desc: '不用道具通关' }`
     - `'no-expand'` → `{ kind, title: '小盘巧手', desc: '托盘不扩容通关' }`
     - `'speed-master'` → `{ kind, title: '慢工细活', desc: `${t}秒内通关`, speedTargetSec: t }`
     - `'combo-flow'` → `{ kind, title: '行云流水', desc: '单局连击达7次' }`
3. `evaluateArtisanOrder(order, ctx)`：
   - 准入门：`if (ctx.mode !== 'normal' || ctx.prevStars < 3 || ctx.calmMode || ctx.revived) return false;`
   - `'no-powerup'`：`ctx.powerupsUsed === 0`
   - `'no-expand'`：`!ctx.trayExpanded`
   - `'speed-master'`：`order.speedTargetSec !== undefined && Number.isFinite(ctx.clearElapsed) && ctx.clearElapsed <= order.speedTargetSec`
   - `'combo-flow'`：`tierForStreak(ctx.maxPlaceCombo) >= 3`
4. `clearArtisanOrderLabel(title, firstComplete)`：
   - `title === ''` → `''`
   - `firstComplete === true` → `` `✦ 匠人订单达成 · ${title}` ``
   - `firstComplete === false` → `` `✦ 匠人徽记 · ${title}` ``

### 3.2 持久化与 CRDT 云合并（`meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`）

- `BeadsMeta`（`META_SAVE_VERSION` **保持 `3` 不升版**）：
  - 新增扁平字段 `artisanOrderUids: string[];`（`defaultBeadsMeta()` 初值 `[]`）。
  - `normalizeBeadsMeta`：清洗为去重后的非空字符串数组（忽略非字符串/空白项，按出现序保序），同步进 `changed` 脏判；老档缺失时回落 `[]` 且不丢其他字段。
- `MetaState`：
  - `hasArtisanOrder(uid: string): boolean`
  - `get artisanOrderUids(): readonly string[]`
  - `recordArtisanOrder(uid: string): boolean`：
    - `uid.trim() === ''` 返回 `false`；
    - 已存在返回 `false`（幂等，不重复写盘）；
    - 新增时加入集合、持久化 `this._save.patch({ artisanOrderUids: Array.from(this._artisanOrderUids) })`、触发 `_onMetaWritten?.()`、返回 `true`；
    - **⛔ 严禁增加 `coins` 或道具额度（D-5 铁律）**。
- `cloud-sync.ts::mergeBeadsMeta`：
  - `artisanOrderUids: unionStringLists(local.artisanOrderUids, remote.artisanOrderUids)`（单调增长并集，跨设备永不丢失徽记）。

### 3.3 `BeadsGame`、事件钩子、快照与 `BeadsShell`

- `BeadsGameOptions`（`beads-game-types.ts`）：
  - 新增可选 `readonly onArtisanOrderComplete?: (levelId: string, kind: ArtisanOrderKind) => boolean;`（返回 `true` 表示首次达成）。
- `BeadsEvents['level:cleared']`（`beads-game-types.ts`）：
  - 增量追加可选字段：`artisanOrderKind?: ArtisanOrderKind; artisanOrderFirstComplete?: boolean;`（仅当本次普通关通关达成了匠人订单时携带；未达成或首通时不写或为 `undefined`，零破坏现有监听）。
- `BeadsGame`（`beads-game.ts`）：
  - 私有态 `_clearArtisanOrderTitle = ''`、`_clearArtisanOrderFirst = false`（在 `_setupLevel` 与 `_setupSprintRun` 复位）。
  - 在 `level-clear` 普通关结算分支（`!replaySandbox`、`prevStars` 仍为写星前历史星）：
    - 当 `prevStars >= 3` 时计算当关 `order = artisanOrderForLevel(levelId, level.time, level.starTierK, game._grid.fillableTotal)` 与 `used = game._powerups.usedThisLevel`，求 `powerupsUsed = used.windowRestore + used.randomRestore + used.trayRestore`；
    - 若 `evaluateArtisanOrder(order, ...)` 为 `true`：
      - `const first = game._onArtisanOrderComplete?.(levelId, order.kind) ?? false;`
      - `game._clearArtisanOrderTitle = order.title;`
      - `game._clearArtisanOrderFirst = first;`
      - 在 `game._emit('level:cleared', ...)` 附带 `artisanOrderKind: order.kind, artisanOrderFirstComplete: first`。
  - 只读 getter：`get clearArtisanOrderTitle(): string`、`get clearArtisanOrderFirst(): boolean`。
- `BeadsSnapshot`（`state.ts` + `snapshot-shards.ts` + `snapshot-projection.ts`）：
  - `PANEL_SHARD_FIELDS` 紧接 `'clearMaxCombo'` 新增 `'clearArtisanOrderTitle'`、`'clearArtisanOrderFirst'`（初值 `''` / `false`，⛔ 不进 `PLAY_SHARD_FIELDS`）。
  - `SnapshotSource` 增 `readonly clearArtisanOrderTitle: string; readonly clearArtisanOrderFirst: boolean;`；`projectPanelShard` 写入 `s.clearArtisanOrderTitle = src.mode === 'normal' ? src.clearArtisanOrderTitle : ''; s.clearArtisanOrderFirst = src.mode === 'normal' ? src.clearArtisanOrderFirst : false;`。
- `BeadsShell`（`beads-shell.ts`）：
  - 构造 `BeadsGame` 时注入 `onArtisanOrderComplete: (levelId) => this.meta?.recordArtisanOrder(levelId) ?? false`。
  - 打开 `level-detail` 时，若 `(this.play.starsByLevel[levelIdx] ?? 0) >= 3 && detailLevel`：
    - 计算 `uid = levelIdOf(detailLevel)` 与 `order = artisanOrderForLevel(uid, detailLevel.time, detailLevel.starTierK, diff?.beads)`；
    - 写入 `this._viewData.detailArtisanOrder = { title: order.title, desc: order.desc, completed: this.meta?.hasArtisanOrder(uid) ?? false }`；
    - 否则设为 `undefined`；关闭详情页同步清为 `undefined`。

### 3.4 只读 UI 契约（零金样漂移 + K-186 缩放）

- `games/beads/src/view/meta-types.ts`：
  - 新增接口 `export interface DetailArtisanOrderView { readonly title: string; readonly desc: string; readonly completed: boolean; }`；
  - `MetaViewData` 追加可选只读字段 `readonly detailArtisanOrder?: DetailArtisanOrderView;`。
- `games/beads/src/view/meta-level-detail-page.ts`（`drawDetailContentLeg`）：
  - 仅当 `data.detailArtisanOrder !== undefined` 时渲染（未满 3★ 零图元、零变化）：
  - 几何锚点：`orderCy = band.showcaseY + 193`（处于 `infoCy(152)+11=163` 与 `trayY(223)` 正中，净空上下各 ≥13px）、胶囊高 `34`、宽 `396`（半宽 `198 ≤ 211` 严格落在玻璃橱窗内腔内、零越框）；
  - 视觉令牌（零裸 hex）：
    - 已达成（`completed === true`）：底 `withAlpha(WOOD_CONTROL_INK.goldAccent, 0.22)`、边 `WOOD_CONTROL_INK.goldAccent`（`lineWidth: frameLen(geo, 1.5)`）、圆角 `frameLen(geo, 17)`、字 `palette.plateTitleInk`，文案 `✦ 匠人徽记 · ${o.title}`；
    - 未达成（`completed === false`）：底 `withAlpha(palette.woodEdge, 0.16)`、边 `withAlpha(palette.woodEdge, 0.55)`（`lineWidth: frameLen(geo, 1.5)`）、圆角 `frameLen(geo, 17)`、字 `palette.plateTitleInk`，文案 `匠人订单 · ${o.title}（${o.desc}）`；
  - 字号 `frameFont(geo, UI_FONT.badge)`（或 `UI_FONT.cell`，确保最宽文案在 396 胶囊内横向不越界），全部走 `frameX/frameY/frameLen/frameFont`（K-186）。
- `games/beads/src/view/view-model.ts::drawClearContent`：
  - 普通关分支（`else if (critLevel)`）第 4 行 `layout.hintY` 四级排他优先级：
    1. `snap.calmMode` → `CALM_SETTLE_HINT`
    2. `snap.clearArtisanOrderTitle !== ''` → `clearArtisanOrderLabel(snap.clearArtisanOrderTitle, snap.clearArtisanOrderFirst)`（同 `layout.hintY` 锚、`GOLD_ACCENT`、`bodyFont(snap.largeText, 'sub')`、`TEXT_SHADOW_DARK`，全量 `frame*` 换算 K-186）
    3. `!snap.revived && snap.clearStars < 3 && gap > 0` → `再快…可得N★`
    4. `clearComboLabel(snap.clearMaxCombo)`

---

## 4. 文件变更白名单（Hard Whitelist）

> 严格执行零新增 `games/beads/src/**/*.ts` 文件，规避无编辑器 `.ts.meta` 债。

### 允许新增
- `tools/scripts/verify-artisan-orders.mjs`（207 关全池 Bot 可达性核验脚本）
- `games/beads/tests/artisan-orders.test.ts`（专项单测）

### 允许修改
- **beads 源码**：
  - `games/beads/src/systems/clear-panel.ts`
  - `games/beads/src/game/meta-save-schema.ts`
  - `games/beads/src/game/meta-state.ts`
  - `games/beads/src/game/cloud-sync.ts`
  - `games/beads/src/game/beads-game-types.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game/snapshot-projection.ts`
  - `games/beads/src/game/beads-shell.ts`
  - `games/beads/src/view/meta-types.ts`
  - `games/beads/src/view/meta-level-detail-page.ts`
  - `games/beads/src/view/view-model.ts`
- **Cocos 镜像**（仅限 `pnpm run framework:sync` 自动同步与上述修改源码一一对应的 `.ts` 镜像件）：
  - `games/beads/cocos/assets/scripts/game/**`
- **既有测试随迁**（仅在新增字段导致既有构造/枚举断言需适配时，禁止削弱原断言）：
  - `games/beads/tests/meta-state.test.ts`
  - `games/beads/tests/cloud-sync.test.ts`
  - `games/beads/tests/snapshot-shards.test.ts`
  - `games/beads/tests/snapshot-projection.test.ts`
  - `games/beads/tests/meta-level-detail.test.ts`
- **交接跟踪**：
  - `production/specs/beads-phase2-artisan-orders/tasks.md`
  - `production/specs/beads-phase2-artisan-orders/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**`（L0 契约与框架零改动）
- ⛔ `games/beads/design/gdd/systems-index.md`（零新增/修改 §3 冻结常量）
- ⛔ `games/beads/src/game/save-schema.ts`（不升长期主进度存档版本；`META_SAVE_VERSION` 亦不升版）
- ⛔ `games/beads/src/view/play-page.ts`（零局内 HUD 扰动）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（本单 11 态零漂移，**禁止重抓或手改金样本**）
- ⛔ `ctx/savings-baseline.json`、`games/breakout/**` 与任何白名单外业务文件

---

## 5. Out of Scope（明确不做）

- ❌ 不实现 `WXG-T-1236` 印章册存档与 UI（本单通过 `level:cleared` 的 `artisanOrderKind/artisanOrderFirstComplete` 预留事件钩子）
- ❌ 不给匠人订单发豆或道具（严格遵守 D-5：只给印章与徽记）
- ❌ 不做选关九宫格缩略图上的小型徽记角标（一期仅在详情木牌与结算木牌展示，避免挤占选关格）
- ❌ 不做手动开关接单按钮或对局顶栏常驻订单条（按拍板走被动零摩擦判定）
- ❌ 存量/环境红只如实上报，不越界修复（K-243）

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 确定性派单与 4 类判定边界
- **WHEN** 同一 `levelId` 多次调用 `artisanOrderForLevel`
- **THEN** 每次返回完全一致的订单（零 `Math.random`）；207 关全池覆盖全部 4 类订单（无退化单类）；`ARTISAN_SPEED_EXEMPT_UIDS` 内的关卡绝不分配 `'speed-master'`；`fillableTotal < 7` 绝不分配 `'combo-flow'`。
- **WHEN** 对 4 类订单分别传入满足/不满足边界值，以及 `prevStars < 3` / `calmMode = true` / `revived = true` / `mode !== 'normal'`
- **THEN** 仅普通模式且 `prevStars >= 3 && !calmMode && !revived` 且满足当类约束时返回 `true`，其余一律返回 `false`。

### Scenario 2: 207 关全池 Bot 可达性硬门（0 不可达上线）
- **WHEN** 运行 `node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/verify-artisan-orders.mjs`
- **THEN** 全库 **207/207** 关分配的匠人订单均经生产 `BeadsGame` + `createBotPolicy('greedy-acb')` 实证可达（**0 条不可达**）；所有未能满足 `≤ 0.80 × T₃` 的关卡已登记进 `ARTISAN_SPEED_EXEMPT_UIDS` 并回落至可达订单。

### Scenario 3: 被动通关触发、D-5 零发豆与事件钩子
- **WHEN** 玩家首次通关某关（`prevStars = 0`，即使达成 3★ 且 0 道具）
- **THEN** 不触发匠人订单（`clearArtisanOrderTitle === ''`、`meta.artisanOrderUids` 不新增、`level:cleared` 不带 `artisanOrderKind`）。
- **WHEN** 玩家重玩已 3★ 关卡（`prevStars = 3`）并满足该关订单约束通关（非从容/非续时）
- **THEN** `meta.hasArtisanOrder(uid) === true`、**钱包豆数相对普通复刷零额外增量（D-5）**、`level:cleared` 携带 `{ artisanOrderKind, artisanOrderFirstComplete: true }`、结算木牌第 4 行印 `✦ 匠人订单达成 · <标题>`；再次满足复刷时 `artisanOrderFirstComplete === false`、印 `✦ 匠人徽记 · <标题>` 且 `artisanOrderUids` 不重复。

### Scenario 4: `BeadsMeta` 兼容降级与 CRDT 云并集
- **WHEN** 载入不含 `artisanOrderUids` 的旧版 v3 meta 档，或含非法项 `[123, '', '  ', 'L00001', 'L00001']` 的脏档
- **THEN** `normalizeBeadsMeta` 不抛错、不丢老字段，安全规范化为 `[]` / `['L00001']`。
- **WHEN** `mergeBeadsMeta(local, remote)` 合并两台设备（`['L00001']` vs `['L00002']`）
- **THEN** 无论哪侧时间戳更新，合并结果均包含 `['L00001', 'L00002']`（并集只增不丢）。

### Scenario 5: 详情木牌与结算木牌只读展示、几何防重叠与 K-186 缩放
- **WHEN** 打开未满 3★ 关卡详情（`stars = 0/1/2`）
- **THEN** `detailArtisanOrder === undefined`，详情页零订单图元（与改动前逐字节一致）。
- **WHEN** 打开已 3★ 关卡详情（未达成 vs 已达成）及 `opening`（`scale ≠ 1`）缩放态
- **THEN** 胶囊严格位于 `infoCy + 11` 与 `trayY` 之间且横向落在玻璃橱窗内腔内（无越框、无遮挡），文字随 `frame*` 同比缩放（K-186）。
- **WHEN** 结算木牌处于 `calmMode = true` 且满足订单时
- **THEN** 从容一局优先级高于订单（且从容局本身不达成订单），排他逻辑完整；11 态 `ui-golden` **13/13 零漂移**。
