# Beads Phase 3 Midou 4-Scene, Craft Stamps & Daily Prep UI Spec (`P3-B2`)

- **Feature**: `beads-phase3-cat-stamps-prep-ui`
- **Task ID**: `WXG-T-1334`（收编 `WXG-T-1226` / `1236` / `1237` UI 段；阶段 3 交接包 `P3-B2`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（轨 B · 只读视图与资产接线，与在制 `P3-C3 / WXG-T-1333` 白名单零交集）
- **Base Commit**: `b197fd90b81170e50bcc8c42dd22951c732956e3`
- **Authoritative Sources**:
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`（Q1/Q2=甲拍板与三轨解耦）
  - `games/beads/design/art/specs/shop-cat-spec.md`（§2 双套 3 姿态、§3 四场景坐标与守则、§5 分包）
  - Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `907:444`（`S3-02` `907:521` 工坊日历/备料、`S3-03` `907:597` 展厅/印章、`S3-04` `910:679` 咪豆 4 场景、`S3 组件库` `908:83`）
  - `games/beads/src/config/tuning/{menu,dialog,signin-panel,gallery,poster}.ts`
  - `games/beads/src/view/{meta-types,wood-controls,meta-menu,poster-view,signin-content,gallery-view,meta-layout,meta-view}.ts`
  - `knowledge/lessons/` 命中条目：`K-045`、`K-051`、`K-186`、`K-208`、`K-253`

## 1. Why

阶段 3 已完成咪豆 `style2`/`style5` 双套资产（`P3-A2`）、咪豆逻辑 FSM（`P3-C2`）与通用双页签/分页控件（`P3-B1`）。本包在**零新增 `src/*.ts`** 与 **`ui-golden` 13/13 零漂移**前提下，完成：
1. 咪豆 6 键纹理注册（消 `check:assets` 6 项孤儿）及 4 场景纯只读绘制（程序化呼吸/挤压微动效、对局 0 节点）；
2. 「七日签到」弹窗升级「工坊日历｜每日备料单」双页签只读视图；
3. 「拼豆展厅」弹窗升级「作品墙｜手艺印章」双页签只读视图（16 枚 2×4 分页）。
全部新入口由可选只读投影驱动，未传投影时既有路径零变化，`P3-C4` 完成全壳层总装接线。

## 2. What Changes

- `games/beads/src/config/tuning/menu.ts` & 宿主/Harness 注册：追加 `SHOP_CAT_TEXTURES`（6 键）与 `SHOP_CAT_SCENE_BOXES`，并在 `beads-blit-carrier.ts`、`dev/harness/main.ts`、`tools/scripts/serve-harness.mjs` 登记（不进 `MENU_TEXTURES`，零影响 `check:cocos-mask`）。
- `games/beads/src/view/meta-types.ts`: `ShopCatViewData` 追加可选 `styleSet?`；`MetaViewData` 追加 7 个可选只读投影；`MetaAction` 追加 10 个只读布局动作。
- `games/beads/src/view/wood-controls.ts`: 导出 `shopCatTextureId` 与纯绘制零分配 `drawShopCat`。
- `games/beads/src/view/{meta-menu,poster-view}.ts`: 接入咪豆场景 1（主界面）与场景 4（成品明信片）。
- `games/beads/src/view/{signin-content,gallery-view}.ts`: 接入双页签只读视图 + 咪豆场景 2（日历/备料）与场景 3（展厅空态）。
- `games/beads/src/view/{meta-layout,meta-view}.ts`: 扩展 `AnchoredMenuGeo`（`catBox` / `catBubbleBox`）及 `shopCatMenuHitBox`；扩展双页签热区与非碰撞数值缓存键，旧参数缺省零变动。
- `games/beads/tests/cat-stamps-prep-ui.test.ts`（新增）: 全链路验收 `§6`。

## 3. 接口、数据与数值契约

### 3.1 咪豆 6 键纹理与 4 场景几何（`tuning/menu.ts` + 宿主/Harness）

- `games/beads/src/config/tuning/menu.ts` 导出：
  ```ts
  export const SHOP_CAT_TEXTURES = Object.freeze({
    style2Sunbathe: 'bitmap__cat_style2_sunbathe',
    style2Nap: 'bitmap__cat_style2_nap',
    style2Pounce: 'bitmap__cat_style2_pounce',
    style5Sunbathe: 'bitmap__cat_style5_sunbathe',
    style5Nap: 'bitmap__cat_style5_nap',
    style5Pounce: 'bitmap__cat_style5_pounce',
  } as const);

  export const SHOP_CAT_SCENE_BOXES = Object.freeze({
    menu: { x: 18, yDown: 866, w: 128, h: 128 },
    menuBubble: { x: 18, yDown: 812, w: 196, h: 44 },
    signin: { w: 160, h: 88, insetRight: 0, insetBottom: 24 },
    galleryEmpty: { w: 144, h: 144, insetRight: 8, insetBottom: 12 },
    poster: { x: 486, y: 24, w: 120, h: 120 }, // 640×512 y-up: 512 - 368 - 120 = 24
  } as const);
  ```
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`：`BITMAP_ASSETS` 追加 6 条 `[SHOP_CAT_TEXTURES.*]: { path: 'cat/style{2,5}/cat_midou_{sunbathe,nap,pounce}' }`（清零 `check:assets` 的 6 项咪豆孤儿）。
- `tools/scripts/serve-harness.mjs`：`ASSET_MAPS` 追加 `{ prefix: '/cat-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'cat') }`。
- `dev/harness/main.ts`：映射 6 条 `[SHOP_CAT_TEXTURES.*]: '/cat-assets/style{2,5}/cat_midou_{sunbathe,nap,pounce}.png'`。

### 3.2 类型与动作扩展（`games/beads/src/view/meta-types.ts`）

- `ShopCatViewData` 追加可选 `readonly styleSet?: ShopCatStyleSet;`（自 `../config/tuning.js` `import type`，缺省 `'style2'`）。
- `MetaViewData` 追加 7 个**可选**只读字段（旧字面量/金样本免填）：
  - `readonly shopCat?: ShopCatViewData;`
  - `readonly shopCatTimeSec?: number;`
  - `readonly signinTab?: SigninModalTab;`
  - `readonly dailyPrep?: DailyPrepViewData;`
  - `readonly galleryTab?: GalleryModalTab;`
  - `readonly stamps?: StampsViewData;`
  - `readonly stampsPage?: number;`
- `MetaAction` 追加 10 个动作：`'cat-pet'`、`'signin-tab-calendar' | 'signin-tab-prep'`、`'daily-prep-claim' | 'daily-prep-swap' | 'daily-prep-chest'`、`'gallery-tab-wall' | 'gallery-tab-stamps' | 'stamps-page-prev' | 'stamps-page-next'`。

### 3.3 咪豆纯绘制与程序化微动效原语（`games/beads/src/view/wood-controls.ts`）

- `export function shopCatTextureId(styleSet: ShopCatStyleSet | undefined, pose: ShopCatPose): string`：
  - `style2` / `style5` 各将 6 姿态映射至对应 3 张定稿图：`sunbathe`/`wait_door` → `*Sunbathe`、`nap`/`tilt_inspect` → `*Nap`、`pounce_bead`/`celebrate` → `*Pounce`（消费全部 6 键，`check:assets` 零死登记）。
- `export function drawShopCat(builder: RenderModelBuilder, box: { x: number; y: number; w: number; h: number }, cat: ShopCatViewData | undefined, timeSec: number, reduceMotion: boolean, geo?: ModalFrameGeometry, bubbleBox?: { x: number; y: number; w: number; h: number }): boolean`：
  - `!cat || !cat.visible` 或 `!menuBitmapReady(texId)` ⇒ **立即返 `false`，零绘制命令、零空框**；
  - 取 `side = Math.min(box.w, box.h)` 底居中绘制（1:1 保真不横拉）；
  - 程序化微动效：`reduceMotion` 为真时 `(sx=1, sy=1)`；否则按 `pose` 与 `timeSec` 做底对齐确定性呼吸/挤压（`sunbathe`/`wait_door` 1.2s 周期 ±2.5%，`nap`/`tilt_inspect` 1.6s 周期 ±2%，`pounce_bead`/`celebrate` 0.7s 周期 Q 弹 ±5%）；
  - `cat.bubbleText` 非空（且非 `' '` 空白）并传 `bubbleBox` 时，使用 `WOOD_CONTROL_INK.warmCream` 底 + `WOOD_CONTROL_INK.amberTabBorder` 描边 + `WOOD_CONTENT_TEXT`/`palette` 暗字（取 `WOOD_CONTROL_INK.walnutInset` 高对比或浅木深字，零裸 hex）居中绘制；全坐标/宽高/字号走 `frame*`（K-186），零动态对象分配。

### 3.4 咪豆 4 场景渲染接线（`meta-menu.ts` / `poster-view.ts` / `signin-content.ts` / `gallery-view.ts`）

- **场景 1（`meta-menu.ts`）**：`drawMenuAnchored` 末段在 `data.shopCat?.visible === true` 时调用 `drawShopCat(builder, g.catBox, data.shopCat, data.shopCatTimeSec ?? 0, data.reduceMotion, undefined, g.catBubbleBox)`；`shopCat` 缺省或 `visible === false` ⇒ 0 指令。
- **场景 2（`signin-content.ts`）**：双页签 `tall` 模式下在 `content` 右下角（`SHOP_CAT_SCENE_BOXES.signin`）调用 `drawShopCat`（传入 `geo`）。
- **场景 3（`gallery-view.ts`）**：展厅 `'wall'` 页签且 `(data.galleryTotalCleared ?? 0) === 0` 时在 `content` 右下角（`SHOP_CAT_SCENE_BOXES.galleryEmpty`）调用 `drawShopCat`；`galleryTotalCleared > 0` 时不绘制。
- **场景 4（`poster-view.ts`）**：`PosterCardModel` 追加可选 `readonly shopCat?: ShopCatViewData;`；`buildPosterRenderModel` 当 `model.shopCat?.visible === true` 时在 `SHOP_CAT_SCENE_BOXES.poster` 静态绘制（`timeSec = 0, reduceMotion = true`）；缺省 ⇒ 0 新增指令。

### 3.5 工坊日历 / 每日备料单双页签（`signin-content.ts` + `meta-layout.ts` + `meta-view.ts`）

- **向后兼容门**：当 `signinTab === undefined && data.dailyPrep === undefined` 时，`signinLayout` 与 `drawSigninPage` 逐字走既有 `medium`（1 钮）七日签到，**`ui-golden` `'signin'` 与 `signin-content.test.ts` 零变动**。
- **双页签态（`signinTab: 'calendar' | 'daily-prep'`，均用 `tall` 模版保持页签零跳动）**：
  - `'calendar'` 使用 `computeDialogLayout('tall', 1, true)`（底钮 `claim`），`'daily-prep'` 使用 `computeDialogLayout('tall', 0, true)`（`content.y + content.h` 同为 `993`）；
  - 顶部复用 `skinsTabBoxes(content)` + `drawWoodDualTabs`（「工坊日历」｜「每日备料单」）；
  - `'calendar'`：页签下方 `subtitleCyDown = 92`、`rowTopDown = 114`（复用 `drawSigninContent` 7 格）、`hintCyDown = 338` + 右下角场景 2 咪豆；
  - `'daily-prep'`：导出几何单源 `dailyPrepCardBoxes(content)`（3 卡 `topDown = 80, h = 124, gap = 14`，含 `card` / `claimHit` / `swapHit`）与 `dailyPrepChestBox(content)`（`topDown = 500, h = 160`，含 `chestCard` / `chestHit`）：
    - 3 张任务卡：标题、进度条、`progress/target`、`+${rewardCoins}豆`、右侧 `112×88` 领奖钮（`daily-prep-claim` `slot: i`，文案「领取|已领|进行中」）；**仅当 `dailyPrep.canSwapTaskAd === true` 且未领未完成时**在左 `8px` 显/注册 `88×88` 换任务钮（`daily-prep-swap` `slot: i`，「换」），`canSwapTaskAd === false` 时零绘制零热区；
    - 周宝箱卡：7 点进度步进、`weeklyChestStep/weeklyChestTarget`、右侧 `168×88` 钮（`daily-prep-chest`，文案「领取100豆」或「差N天」）+ 右下角场景 2 咪豆；全部 `frame*`（K-186）、零裸 hex。

### 3.6 拼豆展厅 / 16 枚手艺印章册双页签（`gallery-view.ts` + `meta-layout.ts` + `meta-view.ts`）

- **向后兼容门**：当 `galleryTab === undefined && data.stamps === undefined` 时，`galleryLayout` 与 `drawGalleryPage` 逐字保持既有展厅墙版面（`gallery.test.ts` 与 `dialog-content-menu.test.ts` 零变动）。
- **双页签态（`galleryTab: 'wall' | 'stamps'`，`tall` 模版 0 钮 `509×794`）**：
  - 顶部复用 `skinsTabBoxes(content)` + `drawWoodDualTabs`（「作品墙」｜「手艺印章」）；当 `data.stamps?.hasUnread === true` 时在右页签右上角绘制未读红点（`palette.danger`，半径 `MENU_SIGNIN_DOT_R`）；
  - `'wall'`：既有 `topBar` / `‹ ›` / 3×3 墙整体下移 `GALLERY_TAB_OFFSET = 68`（`wallTopDown = 172`、底缘 `741 ≤ 794` 零裁切）+ 空态场景 3 咪豆；
  - `'stamps'`：导出 `STAMPS_PAGE_SIZE = 8`、`stampsTotalPages(totalCount)`、`stampsCardBoxes(content, page, totalCount)`、`stampsPagerBoxes(content)`；汇总条 `topDown = 76, h = 44`（「手艺印章  已收集 X/Y」）；2×4 印章卡（`gridTopDown = 132, colGap = 14, rowGap = 12, cardW = 247.5, cardH = 122`，含火漆圆章/未解锁暗槽 + 标题/描述/`+${reward}豆` + `isNew` 红点）；底部复用 `drawWoodPager`（`y = content.y + 28`，`totalPages > 1` 时注册 `stamps-page-prev` / `stamps-page-next`）。

### 3.7 布局缓存与菜单锚点（`meta-layout.ts` + `meta-view.ts`）

- `AnchoredMenuGeo` 新增 `readonly catBox: Box;` 与 `readonly catBubbleBox: Box;`，导出 `export function shopCatMenuHitBox(a: MenuAnchors): Box { return anchoredGeo(a).catBox; }`（**本包不向 `menuLayoutAnchored.buttons` 注入 `'cat-pet'`**，由 `P3-C4` 壳层总装统一接入）。
- `metaLayout` 与 `hitTestMeta` 末参追加可选原语参 `signinTab?: SigninModalTab, dailyPrepCanSwap = false, galleryTab?: GalleryModalTab, stampsPage = 0, stampsTotalCount = 16`（零对象分配，兼容旧调用）；`layoutCacheKey` 隔离全维度避免缓存碰撞；`meta-view.ts` 按只读投影透传（未传投影时对应参数为 `undefined`，走兼容性门）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/cat-stamps-prep-ui.test.ts`

### 允许修改
- `games/beads/src/config/tuning/menu.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/wood-controls.ts`
- `games/beads/src/view/meta-menu.ts`
- `games/beads/src/view/poster-view.ts`
- `games/beads/src/view/signin-content.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/meta-view.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `dev/harness/main.ts`
- `tools/scripts/serve-harness.mjs`
- `production/specs/beads-phase3-cat-stamps-prep-ui/{tasks,checklist}.md`
- 机械派生同步件（`pnpm run framework:sync` 自动生成的 Cocos 镜像 `.ts` 与 `ctx/index.json`，无 `.meta` 变动）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），且禁止在 `games/beads/src/` 下新建 `.ts` 文件
- ⛔ `games/beads/src/game/beads-shell.ts`、`meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`、`config/ad-placements.ts`、`config/tuning/daily-challenge.ts`、`systems/daily-challenge.ts`、`features/analytics-feature.ts`（归并发 `P3-C3` 与终装 `P3-C4`）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`systems-index.md §3` 及任何既有测试文件

## 5. Out of Scope（明确不做）

- ❌ `BeadsShell` 壳层总装接线、`cat-pet` 点击触发与 `open-signin` / `open-gallery` 页签瞬态接入（归 `P3-C4`）
- ❌ 4 款器物匠艺珠面注册（归 `P3-C4`）与重抓金样本
- ❌ 16 枚印章判定与每日备料单业务逻辑（归并发包 `P3-C3`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（咪豆 4 场景 + 双页签只读视图）
- **WHEN** 传入 `shopCat.visible=true`（`style2` 与 `style5` 双套、`menuBitmapReady=true`）渲染主菜单/签到/空展厅/海报；传入 `signinTab='calendar' | 'daily-prep'`（`dailyPrep` 含 3 任务 + 周宝箱）渲染签到弹窗；传入 `galleryTab='wall' | 'stamps'`（`stamps` 含 16 枚）渲染展厅与翻页
- **THEN** 咪豆 4 场景均输出目标 `SHOP_CAT_TEXTURES` blit 且 `signin`/`galleryEmpty`/`poster` 保持 1:1 比例不拉伸、`menuBubble` 气泡不超 12 字；工坊日历/每日备料单页签零跳动且正确绘制 3 任务卡与周宝箱；展厅/印章册显示 `1/2` / `2/2` 每页 8 枚并支持页签/翻页热区命中；`check:assets` 咪豆 6 件从孤儿清零且零死登记

### Scenario: 边界 / 空状态 / 越界输入（零指令降级与零幽灵热区）
- **WHEN** `shopCat` 缺省或 `visible=false` 或 `menuBitmapReady=false`、`reduceMotion=true`、展厅 `galleryTotalCleared > 0`、`dailyPrep.canSwapTaskAd=false`、`stampsPage` 传 `-1` 或 `99`
- **THEN** 咪豆不可见或未就绪时 4 场景均 0 条咪豆绘制指令且不留空框；`reduceMotion=true` 缩放比例恒为 `1`；主菜单 12 既有按钮与 `shopCatMenuHitBox` 零重叠；展厅非空态不画咪豆；`canSwapTaskAd=false` 无 `daily-prep-swap` 绘制与热区；`stampsPage` 恒钳 `[0, 1]`

### Scenario: 异常 / 兼容性（K-186 缩放、零裸 hex 与既有全回归零漂移）
- **WHEN** 以 `sampleDialogMotion('opening', 0.5, false)` 测试 `drawShopCat` / 备料单卡 / 印章卡 K-186 缩放、扫描视图源码去注释后裸 hex、验证 `SHOP_CAT_TEXTURES` 6 键对应文件存在、以及跑既有 `signin-content` / `gallery` / `poster-share` / `dialog-content-menu` / `meta-menu-wall` / `beads-shell` / `ui-golden`
- **THEN** 缩放命令误差满足 K-186 等式，源码零裸 hex，6 张咪豆 PNG 投放件与 `BITMAP_ASSETS` 逐条匹配，既有测试与 `ui-golden` 13/13 全部绿灯零漂移
