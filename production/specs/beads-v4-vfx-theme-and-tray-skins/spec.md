# WXG-T-1357 交接规格书：Wave 4 · 程序化 `VfxTheme` 光效主题与托盘皮肤 + S12 良工 9 折券

- **Task ID**：`WXG-T-1357`
- **Feature Dir**：`production/specs/beads-v4-vfx-theme-and-tray-skins/`
- **Wave**：Wave 4（3 期纯工程代码）
- **Base Commit**：`a25796d87a3e09314a59351dffde8105c2fe27a7`（`HEAD` = `origin/develop`，`WXG-T-1361` 已闭合 Wave 3）
- **前置依赖**：
  - `WXG-T-1361`（✅ 二次盲审 PASS，闭合 Wave 3，解锁 `1357`）
  - `WXG-T-1354`（✅ 一轮盲审 PASS，4 套主题参考色板 `games/beads/design/art/proposals/v4-hourglass-icon-20261220/generation-record.txt`）
- **资产口径**：**严格 0 PNG / 0 新音效 / 0 Figma / 不改 `packages/framework/**` / 不改 `games/beads/src/view/palette.ts` / 不改 `systems-index.md §3` 冻结常量**
- **用户拍板（2026-12-22）**：
  - **C1 = A**：保留现役默认档 `classic`（「经典原木」，0 豆出厂默认，100% 沿用现网托盘与暖金特效保 `ui-golden` 15/15 与 `bead-style-seal` 12/12 严格零漂移）+ 新增 **4 套可购程序化主题**（`350 / 500 / 700 / 900` 豆，总池 **2,450 豆**）；装扮馆新增第 3 页签「光效托盘」（共 5 卡 / 2 页：第 0 页 4 卡、第 1 页 1 卡）；保留现有双页签 `skinsTabBoxes` 一字不动。
  - **C2 = A**：采用 `WXG-T-1354` 四套「外框出彩，内槽哑光素底」低饱和浅哑光内槽（`S_hsv ≤ 0.12`）+ 非默认主题托盘每个槽位加绘主题 `ink` 细槽环（`alpha = 0.28`）兜住纯白/浅色珠边界；单测双锁 `well S_hsv ≤ 0.12`、`vfxAccent S_hsv ≤ 0.60`、`WCAG CR(ink, trayInnerWell) ≥ 4.5:1`。
  - **C3 = A**：本单闭环 S12 良工「装扮 9 折券」——累计解锁 `≥ 8` 枚手艺印章自动幂等发放 1 张 9 折券（含老档补发）；`skin-confirm` 购买确认弹窗覆盖 **珠面 / 台面垫 / 光效托盘** 全三类装扮买断核销（`Math.floor(price * 0.90)`，余额 `0` 完全隐藏与现网逐字一致，扣豆与扣券原子同一次 `patch` 落盘）。

---

## §1 目标与边界

### 1.1 纳入范围
1. 新建程序化光效与托盘主题注册表 `games/beads/src/config/vfx-themes.ts`（`classic` + 4 套新主题）。
2. 在 `games/beads/src/config/tuning/menu.ts`（经 `tuning.ts` barrel 导出）新增 4 套定价（`350 / 500 / 700 / 900` 豆）与 S12 良工 9 折券常量及纯函数 `discountedCosmeticPrice`。
3. 零升版存档与 CRDT 合并（`SAVE_VERSION` 维持 `7`，`META_SAVE_VERSION` 维持 `3`）：
   - `BeadsSettings` 新增 `vfxThemeId`（默认 `'classic'`）；
   - `BeadsMeta` 扁平追加可选字段 `ownedVfxThemeIds?`、`stampDiscountTickets?`、`stampCraftsmanTierGranted?`；
   - `cloud-sync.ts` 同步合入 CRDT。
4. `MetaState` / `GameSettings` / `BeadsGame` / `BeadsSnapshot` 闭环：`ownsVfxTheme`、`buyVfxTheme`、`ensureVfxThemeOwnership`、`wearVfxTheme`、`ensureCraftsmanDiscountTicket`、以及 `buySkin` / `buyBeadStyle` / `buyVfxTheme` 可选 `useDiscountTicket = false` 参数（默认不消费保既有单测 100% 兼容）。
5. 装扮馆 3 页签（`skins3TabBoxes` + `drawWoodTripleTabs`）与 2 页 5 卡分页、「光效托盘」买断/穿戴卡片与放大确认页，以及全三类装扮在 `skin-confirm` 的 S12 9 折券展示与核销。
6. 对局侧 `play-page.ts`：`theme.isClassic === true` 时 100% 走现网分支（零漂移）；非默认 4 套走程序化外框/哑光内槽/深墨槽环、`VfxTheme` 冲击环/连击星芒/盘缘晕染色（绝不覆盖 `M2 青瓷 > U1 告急红` 优先级），以及 `gold-stardust` 专属 `≤300ms` 金箔星尘闪耀。
7. 新建专项验收单测 `games/beads/tests/vfx-theme-and-tray-skins.test.ts` 覆盖 §4 全部 8 组场景，并通过 `pnpm run framework:sync` 同步 Cocos 镜像。

### 1.2 明确不做
- ⛔ **0 PNG / 0 新音频 / 0 Figma**：不新增、不修改任何贴图或音频资产及 `provenance.json`。
- ⛔ 不改 `packages/framework/**`。
- ⛔ 不改 `games/beads/src/view/palette.ts`（色板 hex 数量与指纹冻结，见 `bead-render.test.ts` ④）。
- ⛔ 不改 `games/beads/design/gdd/systems-index.md §3` 冻结常量。
- ⛔ 不改 `skinsTabBoxes`（保持 2-tuple，签到与展厅双页签及 `skins-dual-tab.test.ts` 零回归）。
- ⛔ 不重抓 `ui-golden`（15/15）与 `bead-style-seal`（12/12）基准夹具。
- ⛔ 不改任何 `.scene` / `.prefab` / `.meta`，不触碰或暂存工作树并发脏件（见 §3.3）。

---

## §2 核心数据与接口契约

### §2.1 `games/beads/src/config/vfx-themes.ts`（新建）

```ts
export type VfxThemeId =
    | 'classic'
    | 'warm-wood-origin'
    | 'window-sakura'
    | 'celadon-ripple'
    | 'gold-stardust';

export interface VfxTheme {
    readonly id: VfxThemeId;
    readonly label: string;
    /** true = 经典原木现役档，渲染层走 100% 既有分支（零漂移）。 */
    readonly isClassic: boolean;
    readonly trayOuterFrame: string;
    readonly trayOuterBorder: string;
    readonly trayOuterHighlight: string;
    readonly trayInnerWell: string;
    readonly traySlotRing: string;
    readonly vfxAccent: string;
    readonly vfxGlow: string;
    readonly vfxSecondary: string;
    readonly ink: string;
    readonly stardustFlashOnly: boolean;
    readonly stardustFlashMaxMs: number;
}
```

**锁定常量与 5 档精确色值表**（全部 `Object.freeze`）：
- `DEFAULT_VFX_THEME_ID: VfxThemeId = 'classic'`
- `VFX_THEME_MAX_WELL_SATURATION = 0.12`
- `VFX_THEME_MAX_ACCENT_SATURATION = 0.60`
- `VFX_THEME_MIN_INK_CONTRAST = 4.5`
- `GOLD_STARDUST_FLASH_MAX_MS = 300`

| id | label | 价格 | `isClassic` | `trayOuterFrame` | `trayOuterBorder` | `trayOuterHighlight` | `trayInnerWell` (S_hsv) | `ink` / `traySlotRing` (`CR(ink,well)`) | `vfxAccent` (S_hsv) | `vfxGlow` | `vfxSecondary` | `stardustFlashOnly` / `MaxMs` |
|---|---|---:|:---:|---|---|---|---|---|---|---|---|:---:|
| `classic` | 经典原木 | 0 | `true` | `#9C612B` | `#6B3E17` | `#C88A4B` | `#F1E8D8` (0.104) | `#452408` (11.45) | `#E6C06A` (0.539) | `#F0D58C` | `#D9A75A` | `false` / `0` |
| `warm-wood-origin` | 暖木原韵 | 350 | `false` | `#9C612B` | `#6B3E17` | `#C88A4B` | `#F1E8D8` (0.104) | `#452408` (11.45) | `#E6C06A` (0.539) | `#F0D58C` | `#D9A75A` | `false` / `0` |
| `window-sakura` | 晴窗樱落 | 500 | `false` | `#B97A73` | `#7D4B45` | `#D9A39C` | `#F6ECEA` (0.049) | `#4A2B26` (10.88) | `#F2A0A8` (0.339) | `#F6C2C7` | `#E598A0` | `false` / `0` |
| `celadon-ripple` | 青瓷水韵 | 700 | `false` | `#5E8B82` | `#395C55` | `#89B5AC` | `#EBF2EE` (0.029) | `#243D38` (10.26) | `#78C2B4` (0.381) | `#A5D9CF` | `#68B2A4` | `false` / `0` |
| `gold-stardust` | 金箔星尘 | 900 | `false` | `#8E6B32` | `#5C4118` | `#C49E5A` | `#F5EFE1` (0.082) | `#3D280C` (12.15) | `#EBC66C` (0.543) | `#F4DC9A` | `#D9B254` | `true` / `300` |

> 说明：`classic` 的色值字段仅为装扮馆预览卡提供统一只读结构（且全字段满足饱和度与对比度门禁）；对局渲染层命中 `theme.isClassic === true` 时 **100% 走现网原分支**，绝不读取本表染色。

**导出辅助函数**：
- `DEFAULT_VFX_THEME: VfxTheme`（直引 `classic` 对象）
- `registeredVfxThemes(): readonly VfxTheme[]`（返回冻结数组，序即 `[classic, warm-wood-origin, window-sakura, celadon-ripple, gold-stardust]`）
- `registeredVfxThemeIds(): readonly VfxThemeId[]`（预计算冻结数组，零分配）
- `vfxThemeById(id: string): VfxTheme | undefined`（`Map` 查表）
- `vfxThemeLabel(id: string): string`（未命中回落 `id` 本身，同 `skinLabel` 判例）
- `isRegisteredVfxThemeId(id: string): id is VfxThemeId`

### §2.2 定价与 S12 良工 9 折券常量（`games/beads/src/config/tuning/menu.ts` + `tuning.ts`）

```ts
/**
 * Wave 4 程序化光效主题与托盘皮肤买断价（[非冻结·playtest 可调参位]，同 `SKIN_PRICES_COINS` 先例）。
 * 总池 = 350 + 500 + 700 + 900 = 2450 豆；默认档 `classic` 走存档初值免费拥有。
 */
export const VFX_THEME_PRICES_COINS: Readonly<Record<string, number>> = Object.freeze({
    'warm-wood-origin': 350,
    'window-sakura': 500,
    'celadon-ripple': 700,
    'gold-stardust': 900,
});

/** S12 良工阶门槛：累计解锁手艺印章数 ≥ 8 自动幂等发放 1 张装扮 9 折券。 */
export const STAMP_CRAFTSMAN_THRESHOLD = 8;
/** S12 良工装扮 9 折券折率（实付 = Math.floor(price * 0.90)）。 */
export const STAMP_DISCOUNT_RATE = 0.90;
/** S12 装扮 9 折券持有上限（防异常存档溢出）。 */
export const STAMP_DISCOUNT_TICKET_MAX = 99;

/** 纯函数：计算装扮买断实付豆数（不适用/非正数时安全回落）。 */
export function discountedCosmeticPrice(price: number, useTicket: boolean): number {
    if (!Number.isFinite(price) || price <= 0) return 0;
    const base = Math.floor(price);
    return useTicket ? Math.floor(base * STAMP_DISCOUNT_RATE) : base;
}
```

### §2.3 存档与 CRDT（零升版）

1. **`games/beads/src/game/save-schema.ts`**（`SAVE_VERSION` 维持 `7`）：
   - `BeadsSettings` 新增 `readonly vfxThemeId: string`；
   - `defaultBeadsSave().settings` 增 `vfxThemeId: DEFAULT_VFX_THEME_ID`；
   - `normalizeSettings` 校验 `typeof raw['vfxThemeId'] === 'string' && isRegisteredVfxThemeId(raw['vfxThemeId']) ? raw['vfxThemeId'] : DEFAULT_VFX_THEME_ID`；
   - `settingsEqual` 纳入 `a.vfxThemeId === b.vfxThemeId`。
2. **`games/beads/src/game/meta-save-schema.ts`**（`META_SAVE_VERSION` 维持 `3`）：
   - `BeadsMeta` 扁平追加三个可选字段：
     - `ownedVfxThemeIds?: string[];`（清洗仅留 `isRegisteredVfxThemeId` 的 id、去重保序，且强制 `DEFAULT_VFX_THEME_ID` 恒在首位/必在集合中）
     - `stampDiscountTickets?: number;`（非有限/负数回落 `0`，取整并钳 `[0, STAMP_DISCOUNT_TICKET_MAX]`）
     - `stampCraftsmanTierGranted?: boolean;`（非布尔回落 `false`）
   - `defaultBeadsMeta()` 初始化：`ownedVfxThemeIds: [DEFAULT_VFX_THEME_ID]`、`stampDiscountTickets: 0`、`stampCraftsmanTierGranted: false`。
3. **`games/beads/src/game/cloud-sync.ts`**：
   - `ownedVfxThemeIds`：走 `unionStringLists(local.ownedVfxThemeIds ?? [], remote.ownedVfxThemeIds ?? [])`；
   - `stampCraftsmanTierGranted`：走 `(local.stampCraftsmanTierGranted ?? false) || (remote.stampCraftsmanTierGranted ?? false)`；
   - `stampDiscountTickets`：与 `coins` 同口径，`remoteFresher ? (remote.stampDiscountTickets ?? 0) : (local.stampDiscountTickets ?? 0)`；
   - 收尾经 `normalizeBeadsMeta(candidate).meta` 再洗一遍。

### §2.4 `MetaState` / `GameSettings` / `BeadsGame` / `BeadsSnapshot` 契约

1. **`games/beads/src/game/meta-state.ts`**：
   - 实例私有镜像：`_ownedVfxThemes: Set<string>`、`_stampDiscountTickets: number`、`_stampCraftsmanTierGranted: boolean`；在构造与 `reload`/`syncFromSave` 路径同步刷新。
   - 新增只读方法/属性：
     - `ownsVfxTheme(id: string): boolean`
     - `vfxThemePrice(id: string): number | null`（查 `VFX_THEME_PRICES_COINS[id]`，未在册返 `null`）
     - `get stampDiscountTickets(): number`
     - `get stampCraftsmanTierGranted(): boolean`
   - 新增 `ensureCraftsmanDiscountTicket(): boolean`：
     - 条件：`this._unlockedStamps.size >= STAMP_CRAFTSMAN_THRESHOLD && !this._stampCraftsmanTierGranted`；
     - 满足时原子 `_stampCraftsmanTierGranted = true`、`_stampDiscountTickets = Math.min(STAMP_DISCOUNT_TICKET_MAX, this._stampDiscountTickets + 1)`、`_save.patch({ stampCraftsmanTierGranted: true, stampDiscountTickets: this._stampDiscountTickets })`、`_saveAndNotify()` 并返 `true`；
     - 否则零写盘返 `false`；
     - 在 `unlockStamps` 成功分支末尾自动调用一次（保证达 8 枚当场发券且幂等）。
   - 新增 `ensureVfxThemeOwnership(id: string): void`：同 `ensureSkinOwnership`，空串/已拥有零写盘。
   - 买断三件套（**默认 `useDiscountTicket = false` 保既有单测 100% 兼容**）：
     - `buySkin(id: string, useDiscountTicket = false): boolean`
     - `buyBeadStyle(id: string, useDiscountTicket = false): boolean`
     - `buyVfxTheme(id: string, useDiscountTicket = false): boolean`
     - 共同语义：
       1. 已拥有 ⇒ 返 `true`（零扣豆、零扣券、零写盘）；
       2. 价目未在册（`price === null`）⇒ 返 `false`（零扣豆、零扣券、零写盘）；
       3. `const consumeTicket = useDiscountTicket && this._stampDiscountTickets > 0;`
       4. `const netPrice = discountedCosmeticPrice(price, consumeTicket);`
       5. `if (this._coins < netPrice) return false;`（零扣豆、零扣券、零写盘）；
       6. 扣豆 +（若 `consumeTicket`）扣券 1 张 + 入拥有集 **同一次 `this._save.patch(...)` 原子落盘** → `_saveAndNotify()` → `_emit('wallet:changed', { coins: this._coins })` → 返 `true`。
2. **`games/beads/src/game/beads-game-types.ts`**：
   - `BeadsGameOptions` 新增可选 `readonly ownsVfxTheme?: (vfxThemeId: string) => boolean;`。
3. **`games/beads/src/game/beads-game/game-settings.ts`**：
   - `GameSettingsHost` 新增可选 `ownsVfxTheme?(id: string): boolean;`；
   - 默认值 `_v.vfxThemeId = DEFAULT_VFX_THEME_ID`；
   - 新增 `applyVfxTheme(id: string): void`（非法回落 `DEFAULT_VFX_THEME_ID`）与 `wearVfxTheme(id: string): void`（已穿戴或未注册或 `!ownsVfxTheme(id)` 时零写盘；否则写入并 `persist()` 恰 1 次）。
4. **`games/beads/src/game/beads-game.ts`**：
   - 透传 `ownsVfxTheme` 至 `GameSettings`；新增 `get vfxThemeId(): string` 与 `wearVfxTheme(id: string): void`。
5. **`games/beads/src/game/state.ts` & `games/beads/src/game/beads-game/snapshot-projection.ts`**：
   - `BeadsSnapshot` 新增 `vfxThemeId: string`（默认初值 `DEFAULT_VFX_THEME_ID`），投影时 `s.vfxThemeId = src.settings.values.vfxThemeId;`（零分配）。

### §2.5 装扮馆 3 页签、9 折确认弹窗与壳层接线

1. **`games/beads/src/view/meta-types.ts`**：
   - `SkinsTabKind = 'bead-style' | 'table-mat' | 'vfx-tray'`；
   - `SkinConfirmMode = 'buy' | 'equip' | 'buy-mat' | 'buy-vfx'`；
   - `MetaAction` 新增 `'skins-tab-vfx'`；
   - `MetaViewData` 新增可选只读 `readonly vfxThemeId?: string;`、`readonly stampDiscountTickets?: number;`。
2. **`games/beads/src/view/skins-geometry.ts`**：
   - ⛔ **`skinsTabBoxes(content)` 保持 2-tuple 一字不动**（签到 / 展厅 / `skins-dual-tab.test.ts` 共用）；
   - 新增 `skins3TabBoxes(content: SettingsBox): readonly [SettingsBox, SettingsBox, SettingsBox]`：
     - `gap = 10`，`w = (content.w - gap * 2) / 3`，`h = 56`，`y = content.y + content.h - 8 - 56`；
     - 返回 `[box(content.x, y, w, h), box(content.x + w + gap, y, w, h), box(content.x + (w + gap) * 2, y, w, h)]`；
   - `skinsTotalPages(tab)` 增加 `'vfx-tray'` 分支：`Math.max(1, Math.ceil(registeredVfxThemes().length / SKINS_PAGE_SIZE))`（5 项 / 4 每页 = **2 页**）；
   - `skinCardBoxesFor(content, tab, page)` 支持 `'vfx-tray'`（第 0 页 4 卡、第 1 页 1 卡，零幽灵槽）。
3. **`games/beads/src/view/wood-controls.ts`**：
   - 新增 `drawWoodTripleTabs(builder, b0, b1, b2, l0, l1, l2, activeIdx: 0 | 1 | 2, pressedIdx: 0 | 1 | 2 | null, reduceMotion: boolean, geo?: ModalFrameGeometry): void`；
   - 直接复用模块内 `drawWoodTabSide`（零裸 hex、全坐标字号走 `frame*` K-186、热路径零分配）。
4. **`games/beads/src/view/meta-layout.ts`**：
   - `skinsLayout` 改调 `skins3TabBoxes(content)` 注册 3 个页签热区：`skins-tab-bead`、`skins-tab-mat`、`skins-tab-vfx`；
   - `SKIN_CONFIRM_MODE` 新增 `'buy-vfx': { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] }`（零试用钮幽灵热区）；
   - `SKIN_CONFIRM_MODE_INDEX` 扩为 `Record<SkinConfirmMode, 0 | 1 | 2 | 3>`（`{ buy: 0, equip: 1, 'buy-mat': 2, 'buy-vfx': 3 }`）；
   - `layoutCacheKey` 扩维：`tabIdx = tab === 'vfx-tray' ? 2 : tab === 'table-mat' ? 1 : 0`，`skinsPart = (modeIdx * 3 + tabIdx) * SKINS_PAGE_KEY_STRIDE + p`，`LAYOUT_KEY_SPAN` 顶部系数 `3 * 2` → `4 * 3`（实算 `4 × 3 × 4096 × 3 × 9 × 3 × 4096 × 4096 ≈ 6.69e13 << Number.MAX_SAFE_INTEGER 9.007e15`，纯整数运算零碰撞零字符串分配）。
5. **`games/beads/src/view/skins-content.ts`**：
   - 新增 `setVfxThemeOwnedResolver(fn?: (id: string) => boolean): void`（默认全 `false` 保守口径，与 `setSkinOwnedResolver` 同构）；
   - 3 页签文案：`珠面` / `台面垫` / `光效托盘`（使用 `drawWoodTripleTabs`）；
   - `drawVfxThemeCard`：与 `drawTableMatCard` 同卡槽几何，展示：① 标题 `theme.label`；② 程序化双层迷你托盘（`theme.trayOuterFrame` 出彩外框 + `theme.trayInnerWell` 哑光素底 + 2×2 深墨 `withAlpha(theme.traySlotRing, 0.28)` 细槽环 + 2 颗默认预览彩豆 + 右上角 1 枚 `theme.vfxAccent` 菱形微星）；③ 底部 4 态操作钮（`穿戴中` / `穿戴` / `解锁 ${price}` / `不可购买`）；
   - `drawSkinConfirmPage` / `drawSkinConfirmContentLeg`：支持 `'vfx-tray'` + `'buy-vfx'`（2 钮「取消 / 确认购买」或 `'equip'` 2 钮「取消 / 确认穿戴」，放大程序化双层托盘预览，零试用行/零试用钮）；
   - **全三类装扮 S12 9 折券统一展示**（仅 `isBuy && price !== undefined && (data.stampDiscountTickets ?? 0) > 0`）：
     - 计算 `const net = discountedCosmeticPrice(price, true);`；
     - 确认提示文案改为 `原价 ${price} → 9折实付 ${net} 豆`（或清晰标示 `消耗 ${net} 豆解锁该…（原价 ${price}）`），并在副行（或提示行下方）渲染 `已启用良工 9 折券（余 ${tickets} 张）`；
     - **当 `(data.stampDiscountTickets ?? 0) <= 0` 时完全不渲染任何 9 折券文案或节点**，与现网逐字一致。
   - 热路径严格零分配：沿用模块级槽位（`_confirmVfxTheme`）与既有 `_confirmBtns` 预分配写槽，零裸 hex，全坐标走 `frame*`（K-186）。
6. **`games/beads/src/game/beads-shell.ts`**：
   - `createBeadsShell` 初始化向 `BeadsGame` 注入 `ownsVfxTheme: (id) => this.meta?.ownsVfxTheme(id) ?? true`，并调用 `setVfxThemeOwnedResolver((id) => this.meta?.ownsVfxTheme(id) ?? false)`；
   - 启动期（`ensureSkinOwnership` 旁）调用 `this.meta.ensureVfxThemeOwnership(this.play.vfxThemeId)` 与 `this.meta.ensureCraftsmanDiscountTicket()`（老档 ≥8 章自动补发 1 张）；
   - `cloudSync.onMetaApplied` 后重调 `this.meta.ensureCraftsmanDiscountTicket()`；
   - 处理 `'skins-tab-vfx'`（切 `'vfx-tray'`，复位 `_skinsPage = 0`）；
   - 处理 `'skin-tap'` 的 `'vfx-tray'` 分支：已穿戴返 `true` 零弹窗；未拥有且无价目返 `false`；已拥有弹 `'equip'`、未拥有弹 `'buy-vfx'`（零试用曝光）；
   - 处理 `'skin-confirm-ok'`：
     - 计算 `const useTicket = m ? m.stampDiscountTickets > 0 : false;`；
     - `'vfx-tray'` 分支：`buy-vfx` 调 `m.buyVfxTheme(theme.id, useTicket)`，失败留弹窗返 `false`；成功调 `this.play.wearVfxTheme(theme.id)`、收弹窗、刷新进度；
     - `'table-mat'` 分支：`buy-mat` 改调 `m.buySkin(skin.id, useTicket)`；
     - `'bead-style'` 分支：`buy` 改调 `m.buyBeadStyle(styleId, useTicket)`；
   - `_viewData` 投影每帧同步 `v.vfxThemeId = this.play.vfxThemeId` 与 `v.stampDiscountTickets = this.meta?.stampDiscountTickets ?? 0`。

### §2.6 对局程序化托盘皮肤与 `VfxTheme` 渲染契约（`games/beads/src/view/play-page.ts`）

- 在 `drawPlayPage`（及子函数传入只读 `theme: VfxTheme` 形参，热路径零分配）取：
  ```ts
  const theme = vfxThemeById(snap.vfxThemeId) ?? DEFAULT_VFX_THEME;
  ```
- **经典原木零漂移硬门**：`theme.isClassic === true` 时，`drawTray`、`drawImpactEffects`、`drawGoldStar`、`drawBoardHalo`、`drawComboVfx` 全部走**100% 现网原路径与原颜色**，零新增指令。
- **非默认 4 套程序化托盘皮肤（`drawTray`，0 PNG）**：
  1. 外框（外框出彩）：`builder.rect(lay.panelX, panelBottom, lay.panelW, panelH, { fill: theme.trayOuterFrame, stroke: theme.trayOuterBorder, lineWidth: 2.5, radius: UI_CONTAINER.radiusPanel })`，并叠加顶部细高光条（`fill: withAlpha(theme.trayOuterHighlight, 0.45)`，高度 `3px`，不遮内容）；
  2. 内槽（内槽哑光素底）：`builder.rect(lay.panelX + innerPadX, panelBottom + innerPadBot, lay.panelW - innerPadX * 2, innerH, { fill: theme.trayInnerWell, stroke: theme.trayOuterBorder, lineWidth: 2, radius: 14 })`；
  3. 槽位深墨细环：对解锁行每个槽位（`0..snap.traySlots.length - 1` 且 `row < unlockedRows` 且 `rowAlpha >= 0.02`），以 `stroke: withAlpha(theme.traySlotRing, 0.28)`、`lineWidth: 1.5` 绘制半径 `TRAY_SLOT * 0.46` 的空心圆环，兜住纯白/浅色珠在浅哑光内槽上的轮廓辨识度（尊重 `expandOn` 的 `rowAlpha` 渐显）；
  4. 不改 `trayLayout()`、不改槽底 `socketTintArm` / 虚线预览行 / 扩容动画曲线。
- **非默认 4 套 `VfxTheme` 光效染色**：
  1. `drawImpactEffects`：非默认主题下冲击扩散环取 `ringGoldTint ? theme.vfxGlow : theme.vfxAccent`（`gold-stardust` 时 alpha 上限压至 `0.45` 保持克制；其余 `<= 0.65`），微星屑取 `theme.vfxSecondary`（`gold-stardust` 不额外喷射星屑）；
  2. `drawGoldStar` / `drawBoardHalo` / `drawComboVfx`：增加可选颜色参数（默认 `WOOD_CONTROL_INK.goldAccent` 保证经典态零漂移）；非默认主题传入 `theme.vfxAccent` / `theme.vfxGlow`；
  3. **严守盘缘唯一优先级栈**：`M2 青瓷冻结 > U1 告急珊瑚红 > Lv4 Fever > Lv3 Burst`——任何主题均不得覆盖 `M2` 或 `U1` 的边框色；
  4. **`gold-stardust` 专属 `≤300ms` 金箔星尘闪耀**：仅当 `theme.stardustFlashOnly && !snap.reduceMotion` 时，于两个瞬时窗口渲染 6 枚确定性黄金角菱形星芒（零 `Math.random()`、单峰 `Math.sin(Math.PI * u)` 零往复）：
     - 窗口 ①：过关烫熨拍 4（`ironState.active && ironState.stage === 4 && ironState.sparkleProgress > 0`，`IRON_FINALE_MS - IRON_STAGE4_START_MS = 270ms ≤ 300ms`），改用 `theme.vfxAccent` / `theme.vfxGlow` 染色拍 4 星屑；
     - 窗口 ②：单色齐备光带前 `GOLD_STARDUST_FLASH_MAX_MS`（`300ms`）内（`cwElapsedMs > 0 && cwElapsedMs <= GOLD_STARDUST_FLASH_MAX_MS`），绕盘面中心（`comboBoardRectInto` 中心）按黄金角散出 6 枚微星；`cwElapsedMs > 300` 时立即 **0 命令**。

---

## §3 铁律与文件白名单（硬约束）

### 3.1 允许新建 / 修改的白名单
**新建（2 件）**：
- `games/beads/src/config/vfx-themes.ts`
- `games/beads/tests/vfx-theme-and-tray-skins.test.ts`

**修改（14 件，业务源码）**：
- `games/beads/src/config/tuning/menu.ts`
- `games/beads/src/config/tuning.ts`（仅若需显式 re-export；若已 `export * from './tuning/menu.js'` 则无需改动）
- `games/beads/src/game/save-schema.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/beads-game-types.ts`
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/skins-geometry.ts`
- `games/beads/src/view/wood-controls.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/view/play-page.ts`

**自动同步产物**：
- 由 `pnpm run framework:sync` 自动镜像至 `games/beads/cocos/assets/scripts/game/**`（含新建 `vfx-themes.ts`），**禁止手工改镜像**。

### 3.2 工程铁律（L1–L5 + 性能/冻结红线）
- **L1**：禁止手工编辑 `.scene` / `.prefab` / `.meta`。
- **L2 / L3**：`packages/framework/src/core/**` 禁引擎/宿主；`games/beads/src/**` 禁 `import 'cc'`。
- **L4**：严禁 `Math.random()`；星尘角度与半径全走黄金角确定性纯函数。
- **L5**：视图层不持有游戏状态，只读 `snap` / `MetaViewData` 与已注册冻结表。
- **热路径零分配**：`play-page.ts`、`skins-content.ts`、`meta-layout.ts` 绘制与布局缓存路径禁每帧 `new`、`map`、`filter`、字符串模板拼 key（复用模块级 scratch 与纯数值 `layoutCacheKey`）。
- **K-186**：`drawWoodTripleTabs`、`drawVfxThemeCard` 及确认页文案全部通过 `frameX` / `frameY` / `frameLen` / `frameFont` 缩放。
- **零裸 hex**：除 `games/beads/src/config/vfx-themes.ts` 数据表外，`view/` 与 `game/` 禁止出现裸 hex 色值。
- **色板冻结**：严禁修改 `games/beads/src/view/palette.ts`。

### 3.3 并发工作树隔离（K-045）
执行端提交时 **严禁触碰、暂存或还原** 主仓既有脏件与未跟踪 `.meta`：
- `games/beads/package.json`
- `production/plans/2026-12-21-beads-architecture-refactor-plan.md`
- `games/beads/cocos/assets/scripts/game/systems/{apprentice-track,powerup-inventory,progressive-unlock}.ts.meta`
- `games/beads/cocos/assets/scripts/game/view/{locate-vfx,progressive-ui}.ts.meta`
- `games/beads/cocos/assets/textures/ui_powerup_hourglass.png.meta`

---

## §4 验收场景（8 组）与门禁

| # | 场景 | 核心断言 |
|---|---|---|
| **S1** | 色板 / 饱和度 / WCAG 对比度机械门 | 5 档齐全；`classic.isClassic === true`；4 套新主题 `well S_hsv ≤ 0.12`、`vfxAccent S_hsv ≤ 0.60`、`CR(ink, trayInnerWell) ≥ 4.5:1`；定价为 `350/500/700/900`（总池 `2450`） |
| **S2** | 默认经典态零漂移 | `ui-golden` **15/15**、`bead-style-seal` **12/12**；`vfxThemeId = 'classic'` 时对局命令流零多余图元 |
| **S3** | 非默认 4 套托盘皮肤程序化渲染 | 逐套验证出现 `trayOuterFrame` / `trayInnerWell` / `traySlotRing`（`alpha 0.28`），0 PNG blit，扩容 `panelH` 与 `rowAlpha` 兼容 |
| **S4** | `VfxTheme` 染色 + 盘缘优先级 + 金箔 `≤300ms` 限帧 | 非默认主题冲击环/星芒/灯晕随 `vfxAccent` 染色；`M2` / `U1` 命中时绝不被主题色覆盖；`gold-stardust` 在烫熨拍 4（`270ms`）与清色光带 `≤300ms` 产生 6 枚金箔星尘，`>300ms` 与 `reduceMotion=true` 均 0 星尘 |
| **S5** | 装扮馆 3 页签与 2 页 5 卡分页 | `skinsTabBoxes` 2-tab 零回归（`skins-dual-tab.test.ts` 全绿）；`skins3TabBoxes` 等宽无重叠；第 0 页 4 卡、第 1 页仅 1 卡无幽灵槽；`buy-vfx` 仅 2 钮无试用幽灵槽；买断精确扣豆穿戴并写档 |
| **S6** | S12 良工 9 折券发放与全装扮核销 | 第 7 枚印章不发券；第 8 枚原子发 1 张且幂等不重复；老档 ≥8 章启动补发；券余额 `>0` 时珠面/台面垫/光效托盘三类确认页均显示 9 折实付价并按 `Math.floor(price * 0.90)` 原子扣豆扣券；券余额 `0` 完全隐藏且按原价购买；余额不足零扣豆零扣券 |
| **S7** | 存档降级与 CRDT 云合并 | 非法 `vfxThemeId` 回落 `'classic'`；`ownedVfxThemeIds` 并集去重且保底 `'classic'`；`stampCraftsmanTierGranted` 单调 `||`；`stampDiscountTickets` 钳 `[0, 99]` 且按较新端 LWW；`META_SAVE_VERSION === 3`、`SAVE_VERSION === 7` |
| **S8** | 静态红线与全仓门禁 | `framework:sync:check`、`check:frozen-values --game=beads`、`check:assets`、定向 Vitest 10 套件全绿；`pnpm run verify`（既有陈旧 `build/wechatgame` 导致的 `check:cocos-mask` 按 K-243 如实披露，其余全绿） |
