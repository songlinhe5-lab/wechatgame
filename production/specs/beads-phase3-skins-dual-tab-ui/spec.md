# Beads Phase 3 Skins Dual-Tab & Pager UI Spec (`P3-B1`)

- **Feature**: `beads-phase3-skins-dual-tab-ui`
- **Task ID**: `WXG-T-1331`（收编 `WXG-T-1234` UI 段；阶段 3 交接包 `P3-B1`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（轨 B · UI 框架与交互，与 `P3-C2 / WXG-T-1332` 并行无冲突）
- **Base Commit**: `36b0b028cd72fde46e9c7e5e85647934bf3ea3fb`
- **Authoritative Sources**:
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`（Q1–Q4=甲拍板与三轨解耦）
  - Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `907:444`（`S3-01a` `907:445` 装扮馆珠面、`S3-01b` `910:357` 装扮馆台面垫、`S3 组件库` `908:83`）
  - `games/beads/src/config/skins/registry.ts`（`P3-C1` 已落地 7 款冻结台面垫与 `SKIN_PRICES_COINS`）
  - `games/beads/src/config/tuning/menu.ts`、`games/beads/src/view/{wood-controls,skins-geometry,skins-content,meta-types,meta-layout,meta-view}.ts`、`games/beads/src/game/beads-shell.ts`
  - `knowledge/lessons/` 命中条目：`K-035`、`K-045`、`K-051`、`K-186`、`K-253`

## 1. Why

`P3-C1`（`WXG-T-1330`）已落盘 `SkinsTabKind` 契约与 5 款新低饱和台面垫数据包，但装扮馆弹窗仍只展示 4 款珠面且无页签/翻页能力。本包落地可复用的暖木双页签与分页绘制原语，升级装扮馆「珠面 | 台面垫」2×2 分页 UI，并同步接通 `BeadsShell` 台面垫买断/穿戴交互。

## 2. What Changes

- `games/beads/src/view/wood-controls.ts`: 新增纯绘制零分配原语 `drawWoodDualTabs` 与 `drawWoodPager`（复用 `WOOD_CONTROL_INK`，守 K-186 `frame*` 缩放换算）。
- `games/beads/src/view/skins-geometry.ts`: 新增 `SKINS_PAGE_SIZE = 4`、`skinsTotalPages`、`skinsTabBoxes`、`skinCardBoxesFor`、`skinsPagerBoxes`，保留 `skinCardBoxes` 兼容出口。
- `games/beads/src/view/meta-types.ts`: `MetaViewData` 追加可选 `skinsTab?: SkinsTabKind` / `skinsPage?: number`；`SkinConfirmMode` 扩 `'buy-mat'`；`MetaAction` 扩 `'skins-tab-bead' | 'skins-tab-mat' | 'skins-page-prev' | 'skins-page-next'`。
- `games/beads/src/view/skins-content.ts`: 增 `setTableMatOwnedResolver`；`drawSkinsPage` 绘制双页签、2×2 卡（含台面垫低饱和色板托盘卡）与翻页器；`drawSkinConfirmPage` 兼容台面垫 `'buy-mat'` 2 钮 / `'equip'` 2 钮。
- `games/beads/src/view/meta-layout.ts` & `meta-view.ts`: `SKIN_CONFIRM_MODE` 扩 `'buy-mat'`（2 钮零试用热区）；`skinsLayout(tab, page)` 生成双页签/当页卡（全局 `slot`）/翻页热区；`metaLayout`/`hitTestMeta` 末参追加可选 `skinsTab`/`skinsPage` 兼容旧签名。
- `games/beads/src/game/beads-shell.ts`: 注入 `setTableMatOwnedResolver(ownsSkin)`，接通页签切换、页码钳位翻页、台面垫买断（`meta.buySkin` + `play.wearSkin`）与穿戴。
- `games/beads/tests/skins-dual-tab.test.ts`（新增）: 全链路验收 `§6` 正常、边界、异常及 `ui-golden` 零漂移。

## 3. 接口、数据与数值契约

### 3.1 通用双页签与分页绘制原语（`games/beads/src/view/wood-controls.ts`）

- 必须导出纯绘制、零状态、热路径零分配函数（全坐标/字号走 `frameX`/`frameY`/`frameLen`/`frameFont`，零裸 hex，色值仅取 `WOOD_CONTROL_INK`）：
  1. `drawWoodDualTabs(builder: RenderModelBuilder, leftBox: { x: number; y: number; w: number; h: number }, rightBox: { x: number; y: number; w: number; h: number }, leftLabel: string, rightLabel: string, activeSide: 'left' | 'right', pressedSide: 'left' | 'right' | null, reduceMotion: boolean, geo?: ModalFrameGeometry): void`
     - 选中侧按焦糖暖木激活态高亮，未选中侧按浅木未激活态绘制，按下态施加 `pressOffset`。
  2. `drawWoodPager(builder: RenderModelBuilder, prevBox: { x: number; y: number; w: number; h: number }, nextBox: { x: number; y: number; w: number; h: number }, labelCx: number, labelCy: number, pageIndex: number, totalPages: number, pressedSide: 'prev' | 'next' | null, reduceMotion: boolean, geo?: ModalFrameGeometry): void`
     - 中间显示 `◀` / `${pageIndex + 1}/${totalPages}` / `▶` 口径（`pageIndex <= 0` 时左翻禁态、`pageIndex >= totalPages - 1` 时右翻禁态）。

### 3.2 装扮馆双页签与 2×2 分页几何（`games/beads/src/view/skins-geometry.ts`）

`DIALOG_PRESETS.tall` 的 `content` 盒为 `509×794`（保留 `SKINS_CARD_H = 240` 不改，**不触碰** `config/tuning/menu.ts`）：

- `export const SKINS_PAGE_SIZE = 4;`
- `export function skinsTotalPages(tab: SkinsTabKind): number`：`bead-style` 按 `Math.max(1, Math.ceil(skinHallStyleIds().length / SKINS_PAGE_SIZE))`（现 4 款 = 1 页）；`table-mat` 按 `Math.max(1, Math.ceil(registeredSkins().length / SKINS_PAGE_SIZE))`（现 7 款 = 2 页）。
- `export function skinsTabBoxes(content: SettingsBox): readonly [SettingsBox, SettingsBox]`：位于 `content` 顶部，`topPad = 8`、`tabH = 56`、`gap = 12`，左右两栏等宽（`(content.w - 12) / 2 = 248.5`）。
- `export function skinCardBoxesFor(content: SettingsBox, tab: SkinsTabKind, page: number): SettingsBox[]`：自 `cardsTop = content.y + content.h - 88`（8 + 56 + 24）起 2×2 排布 `SKINS_CARD_H = 240`、`colGap = 20`；每页最多 4 张，按当页实际条目数返回（第 2 页 `table-mat` 为 3 张，不留空幽灵卡）。
- `export function skinCardBoxes(content: SettingsBox): SettingsBox[]`：保留既有签名，直接委托 `skinCardBoxesFor(content, 'bead-style', 0)`。
- `export function skinsPagerBoxes(content: SettingsBox): { readonly prev: SettingsBox; readonly next: SettingsBox; readonly labelCx: number; readonly labelCy: number }`：位于第 2 行卡下方 `36px`（`pagerY = content.y + 82`）；`prev`/`next` 热区 `88×88` 满足 `TOUCH_MIN`，居中分布，距底边留 `82px` 在 `clipContent` 下零裁切。

### 3.3 类型与动作扩展（`games/beads/src/view/meta-types.ts`）

- `MetaViewData` 追加 2 个**可选**字段（旧字面量免填，缺省等价 `'bead-style'` / `0`）：
  - `readonly skinsTab?: SkinsTabKind;`
  - `readonly skinsPage?: number;`
- `SkinConfirmMode` 扩展为：`'buy' | 'equip' | 'buy-mat'`（`'buy-mat'` = 台面垫买断 2 钮档：取消 / 确认购买，**无**试用钮、零幽灵热区）。
- `MetaAction` 追加 4 个动作：`'skins-tab-bead' | 'skins-tab-mat' | 'skins-page-prev' | 'skins-page-next'`。

### 3.4 装扮馆内容、布局与视图（`skins-content.ts` / `meta-layout.ts` / `meta-view.ts`）

- `skins-content.ts`：
  - 新增 `export function setTableMatOwnedResolver(fn?: (skinId: string) => boolean): void`（独立槽位，不影响 `setSkinOwnedResolver`）。
  - `drawSkinsPage`：依次绘制顶部双页签「珠面」「台面垫」、当页卡片（`'bead-style'` 保持 4 颗珠子预览；`'table-mat'` 绘制低饱和圆角托盘色板卡：底色取 `skin.tokens.background`、框线取 `skin.tokens.panelBorder`、内嵌 2×2 迷你槽格 `skin.tokens.slot` + `skin.tokens.slotBorder` 边框并点缀 1 颗默认彩豆，**零裸 hex**）、`skinsTotalPages(tab) > 1` 时绘制底部分页器。
  - `drawSkinConfirmPage`：按 `data.skinsTab === 'table-mat'` 分流读取 `registeredSkins()[data.skinConfirmIndex ?? -1]`；绘制放大台面垫色板预览、台面垫名称 `skin.label` 与 `SKIN_PRICES_COINS[skin.id]` 确认文案；`'buy-mat'` 走 `computeDialogLayout('medium', 2, false)`（取消 / 确认购买，零试用提示行、零试用钮）；`'bead-style'` 保持既有 `'buy'`（3 钮）/ `'equip'`（2 钮）逐字不变。
- `meta-layout.ts` & `meta-view.ts`：
  - `SKIN_CONFIRM_MODE` 新增 `'buy-mat': { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] }`，扩展 `SKIN_CONFIRM_MODE_INDEX` 新增 `'buy-mat': 2`（避免与 `'buy'` / `'equip'` 缓存键碰撞）。
  - `skinsLayout(tab, page)` 生成双页签热区（`'skins-tab-bead'`, `'skins-tab-mat'`）+ 当页 `skin-tap`（`slot = page * SKINS_PAGE_SIZE + i` 全局索引）+ `skinsTotalPages(tab) > 1` 时 `'skins-page-prev'` / `'skins-page-next'` + 关闭/遮罩热区。
  - `metaLayout` 与 `hitTestMeta` 末尾追加可选参数 `skinsTab?: SkinsTabKind, skinsPage?: number`（缺省 `'bead-style', 0`），`meta-view.ts` 向 `metaLayout` 透传 `data.skinsTab`、`data.skinsPage`。

### 3.5 `BeadsShell` 装扮馆交互接线（`games/beads/src/game/beads-shell.ts` + `ui/meta-binding.ts` 桥接）

- **L6 跨层守卫**：`beads-shell.ts` ⛔ 不得直引 `../view/*` 运行时符号（`check:arch` `L6-direction` 禁 `game → view` 运行时依赖）；统一在 `games/beads/src/ui/meta-binding.ts` 桥接导出并引入 `setTableMatOwnedResolver`（自 `../view/skins-content.js`）与 `skinsTotalPages`（自 `../view/skins-geometry.js`）。
- 构造期调用 `setTableMatOwnedResolver(ownsSkin)`。
- 维护纯 UI 瞬态 `_skinsTab: SkinsTabKind = 'bead-style'` 与 `_skinsPage = 0`，投影至 `_viewData.skinsTab` / `_viewData.skinsPage`。
- `open-skins` 时复位 `_skinsTab = 'bead-style'`、`_skinsPage = 0`。
- `skins-tab-bead` / `skins-tab-mat` 切页签并将 `_skinsPage` 归零；`skins-page-prev` / `skins-page-next` 按 `[0, skinsTotalPages(this._skinsTab) - 1]` 钳位翻页。
- `skin-tap` / `skin-confirm-ok` 按 `this._skinsTab` 分流：`'bead-style'` 保持原逻辑；`'table-mat'` 读 `registeredSkins()[slot]`，若 `skin.id === this.play.skinId` 零弹窗返 `true`，未拥有开 `'buy-mat'`（且不发试用曝光），已拥有开 `'equip'`；确认时调 `meta.buySkin(skin.id)`（不足返 `false` 保留弹窗零扣款）与 `this.play.wearSkin(skin.id)`。
- 所有 `hitTestMeta` 调用处透传 `this._skinsTab` 与 `this._skinsPage`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/skins-dual-tab.test.ts`

### 允许修改
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/wood-controls.ts`
- `games/beads/src/view/skins-geometry.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/meta-view.ts`
- `games/beads/src/ui/meta-binding.ts`（仅增补 `setTableMatOwnedResolver` 与 `skinsTotalPages` 两个桥接 re-export，守 `L6-direction`；对应 Cocos 镜像同步）
- `games/beads/src/game/beads-shell.ts`
- `games/beads/tests/beads-shell.test.ts`（仅允许随迁第 603–606 行装扮馆首卡几何断言 `y = 747 → 665`、顶缘 `987 → 905` 及对应注释，以匹配 §3.2 双页签下方 `cardsTop = content.y + content.h - 88`；⛔ 不得改动或削弱其余任何断言）
- `production/specs/beads-phase3-skins-dual-tab-ui/tasks.md`
- `production/specs/beads-phase3-skins-dual-tab-ui/checklist.md`
- 机械派生同步件（`pnpm run framework:sync` 自动生成的 Cocos 镜像 `.ts` 与 `ctx/index.json`，无 `.meta` 变动）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），且禁止在 `games/beads/src/` 下新建 `.ts` 文件
- ⛔ `games/beads/src/config/tuning/menu.ts`、`games/beads/src/game/meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`（归并发包 `P3-C2`）
- ⛔ `games/beads/src/view/signin-content.ts`、`gallery-content.ts`（归 `P3-B2`）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 及 `systems-index.md §3`

## 5. Out of Scope（明确不做）

- ❌ 工坊日历/每日备料单双页签与展厅/印章双页签（归 `P3-B2`）
- ❌ 镇店三花猫「咪豆」视图渲染与挂点（归 `P3-B2`）
- ❌ 4 款器物匠艺珠面注册（归 `P3-C4`）与重抓金样本

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（双页签切换、分页与台面垫买断穿戴）
- **WHEN** 玩家打开装扮馆 → 切换至「台面垫」页签 → 翻到第 2 页 → 点击未拥有台面垫（如 `gingham-linen`）并点击确认购买
- **THEN** 默认进珠面第 0 页（1 页，无多余翻页错位）；台面垫页第 1 页 4 张、第 2 页 3 张；点击 `gingham-linen` 弹 2 钮 `buy-mat` 确认框（无试用钮）；确认后精确扣 600 豆、写入 `meta.ownsSkin('gingham-linen')` 且 `play.skinId === 'gingham-linen'`

### Scenario: 边界 / 空状态 / 越界输入（钳位与零幽灵热区）
- **WHEN** 在首页点 `skins-page-prev`、末页点 `skins-page-next`、点击第 2 页不存在的第 4 卡槽坐标、在 `buy-mat` 弹窗点原试用钮中槽坐标，或重开装扮馆
- **THEN** 页码恒钳 `[0, totalPages - 1]`；第 2 页仅 3 个 `skin-tap` 热区（无第 4 槽幽灵）；`buy-mat` 仅 2 钮热区（中槽零幽灵）；重开装扮馆复位 `'bead-style'` 第 0 页

### Scenario: 异常 / 不兼容状态（余额不足、已穿戴零弹窗与既有回归零漂移）
- **WHEN** 余额差 1 豆点击买断确认、点击当前已穿戴台面垫卡片，以及跑既有 `dialog-content-menu` / `skin-system` / `beads-shell` / `ui-golden`
- **THEN** 余额不足返回 `false`、零扣款、确认框保持可点取消；已穿戴卡返回 `true` 且不弹确认框；全量既有套件及 `ui-golden` 13/13 全部绿灯零漂移
