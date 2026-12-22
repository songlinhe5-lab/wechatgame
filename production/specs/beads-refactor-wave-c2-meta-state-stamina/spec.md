# 交接规格：Wave C2 · `meta-state.ts` 剥离体力与结算发豆经济域

- **关联任务单**：`WXG-T-1381`
- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`（`develop` == `origin/develop`，Wave B 全 8/8 包已闭环）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `C1`（`WXG-T-1380`）及 `C3`（`WXG-T-1382`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/game/meta-state.ts`（现 1,944L / ~36.7k tok）共居 10+ 局外业务域。本包剥离最高频的经济核心域——**体力恢复 / 购心 / 广告加心 / 学徒茶歇 / 结算发豆（首通累计 + 复刷日上限）**——抽出为独立单向协作模块 `games/beads/src/game/meta-state/stamina-economy.ts`（目标 `<= 350` 行 / ~6k tok），`MetaState` 公开属性/方法/导出类型 100% 保持原样薄转发，将高频经济域编辑工作集从 ~36.7k tok 压降至 ~6k tok（-83%）。

**Out of Scope**：本包**不拆** `ShopCatController`、印章/备料单、道具库存/升级、装扮买断（一单仅剥 1 域）。

## 2. 精确契约设计

### 2.1 新增 `games/beads/src/game/meta-state/stamina-economy.ts`（目标 `<= 350` 行）

依赖红线：**严禁 `import` `../meta-state.js`**，严禁直接传入 `SaveManager` 或 `MetaState` 实例（确保 `cycles = 0`、`R-1 = 0`）。

- 导出类型与工具：
  - `export interface ClearCoinGrant`（从 `meta-state.ts` 迁入，并由 `meta-state.ts` `export type { ClearCoinGrant }` 兼容原路径）。
  - `export function dateKey(ms: number): string`（由 `meta-state.ts` re-export 保持原路径兼容）。
  - `export interface StaminaEconomyHost`（最小单向宿主接口）：
    ```ts
    export interface StaminaEconomyHost {
      clock(): number;
      readonly coins: number;
      setCoins(next: number): void; // 或 addCoinsLocal(delta: number): number
      patchSave(patch: Partial<BeadsMeta>): void;
      saveAndNotify(): void;
      emit(type: string, payload: unknown): void;
    }
    ```
- 导出 `export class StaminaEconomyController`：
  - 持有并封装 9 个私有字段：`_cur`、`_anchor`、`_heartBuys`、`_heartDate`、`_heartAds`、`_heartAdDate`、`_teaBreakGranted`、`_replayCoins`、`_replayDate`。
  - `syncFromMeta(d: BeadsMeta, initAnchorIfZero?: boolean): void`（供 `MetaState` 构造期与 `reloadFromStorage()` 一次水合，保留 `_anchor === 0 ? clock() : d.staminaAnchorMs` 规则）。
  - 完整等价迁入全部读/写方法（签名与副作用逐行等价，零数值或文案变动）：
    - 读：`stamina`、`staminaMax`、`heartPrice`、`canBuyHeart`、`heartAdsLeft`、`canWatchHeartAd`、`nextHeartMs`
    - 写/判：`refresh()`、`spendStamina(cost)`、`addStamina(amount)`、`grantAdHearts()`、`refillStamina()`、`shouldChargeStartStamina(levelIndex)`、`tryGrantApprenticeTeaBreak(inArc0)`、`buyHeart()`、`grantClearCoins(stars, isBoss, prevStars, arcIndex?)`

### 2.2 修改 `games/beads/src/game/meta-state.ts`

- 保留全部公开导出（`export type { ClearCoinGrant }`、`export { dateKey }`、`export class MetaState`、`ShopCatController` 等）及所有公开方法签名 100% 不变。
- 构造期一次性装配 `private readonly _stamina: StaminaEconomyController;`；`reloadFromStorage()` 调 `this._stamina.syncFromMeta(d)` 并继续发 `stamina:changed`。
- 原对应 getter / method 全部改为 1 行委派 `this._stamina.*`；删除主类内已迁出的 9 个私有字段与 `_persistStamina` / `_persistClearCoins` 冗余方法。
- **注意**：`grantAdHearts`（可突破 `STAMINA_MAX`）、`addStamina`（不砍回已溢出体力）、`buyHeart` 原子写档与发事件顺序须 100% 保持原语义。

### 2.3 扩展 `games/beads/tests/meta-state.test.ts`

- **严禁**删改/削弱既有断言。
- 新增 `StaminaEconomyController` 独立单测覆盖：离线自然恢复与满心锚点重置、广告加心突破上限与日限拒用、学徒茶歇一次性与 `refresh()` 先行结算、首通累计发放与复刷日上限封顶安慰奖、购心阶梯价与扣豆原子性。

## 3. 文件白名单

### 允许新增
- `games/beads/src/game/meta-state/stamina-economy.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/stamina-economy.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/meta-state.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state.ts`（`pnpm run framework:sync` 自动同步）
- `games/beads/tests/meta-state.test.ts`
- `production/specs/beads-refactor-wave-c2-meta-state-stamina/tasks.md`
- `production/specs/beads-refactor-wave-c2-meta-state-stamina/checklist.md`

### 明确禁止修改
- `games/beads/package.json` 及工作区既有未跟踪 `.meta` 文件（`K-045` / `K-224`）
- `games/beads/src/view/play-page.ts`（归 `C1`）、`games/beads/src/view/view-model.ts`（归 `C3`）
- `games/beads/src/game/meta-save-schema.ts`（零存档字段变更）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）

## 4. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/meta-state.meta`、`meta-state/stamina-economy.ts.meta` 须待 Cocos Creator 3.8.8 GUI 打开项目自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 5. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/beads-shell.test.ts tests/apprentice-track.test.ts tests/vfx-theme-and-tray-skins.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、`stamina-economy.ts <= 350` 行、定向 4 套件全绿、`pnpm run verify` 27/27 PASS。
