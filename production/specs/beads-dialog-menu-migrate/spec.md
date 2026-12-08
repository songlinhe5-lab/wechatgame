# 对话框外壳统一 · 包 B：菜单侧 11 弹窗迁移 Spec

- **Feature**: `beads-dialog-menu-migrate`
- **Task ID**: `WXG-T-1208`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 2/4：菜单侧迁移；**强前置依赖包 1 `WXG-T-1207` 合入**；包 3 = `WXG-T-1209` 对局侧、包 4 = `WXG-T-1210` 标题纹理字体资产）`
- **Base Commit**: `b67fa727`（2026-12-08 刷新至最新 `origin/develop`，替代已落后 `WXG-T-1211/1212` 的原锚 `ee3a9107`；包 A `WXG-T-1207` 已一轮盲审 PASS 合入 `7d95bdbc`，复核与本包零文件冲突）
- **Authoritative Sources**:
  - 用户 2026-12-08 拍板（Q1–Q4 全选推荐项）：尺寸保留三档只统一外壳语言 / 标题纹理字体另批 / 统一范围 = 全部 17 弹窗 / 叉与双钮「只统一已有的、不强加」
  - 前置依赖包：`production/specs/beads-dialog-shell-kit/spec.md`（`WXG-T-1207` 提供 `drawDialogPlate` / `drawDialogClose` / `drawDialogActionButton` / `drawDialogTitle` 与 `DIALOG_CLOSE` / `DialogTitleKey`）
  - `docs/architecture/control-manifest.md §20`（UI 架构守则五条）+ `§8⑦`（内容随面板伸缩 ⇒ 一律过 `frameX/frameY/frameLen/frameFont`）
  - `docs/architecture/ui-architecture-beads.md §12`（**视觉变更登记**；金样本失败处置指引要求）与 `§9`（迁移策略：有意视觉统一不夹带另开 UX 裁定）
  - `games/beads/src/ui/phase-route-binder.ts`（菜单侧 10 条 modal 路由：`levels` / `gallery` / `gallery-card` / `daily` / `signin` / `settings` / `skins` / `skin-confirm` / `level-detail` / `stamina-empty`；均已按 T-1029 声明 `scrimAlpha`）
  - `games/beads/src/view/meta-view.ts::buildMetaModal`（菜单弹窗统一绘制入口；`pageFade` 仅施加不透明度）
  - `games/beads/src/view/{meta-level-detail-page,meta-settings-page,level-select-view,skins-content,signin-content,gallery-view,daily-challenge-view,rank-view}.ts`（迁移目标）
  - `games/beads/src/{view/meta-layout.ts,view/skins-geometry.ts,systems/rank-panel.ts}`（几何单源；`§20-4` 绘制与命中同源，⛔ 不改热区）
  - `games/beads/tests/{ui-golden,ui-golden-scenes,ui-golden-capture}.ts` + `__fixtures__/wxg-t-298-ui-golden.json`（11 态金样本；菜单侧 5 态）
  - 命中教训：`K-046`、`K-052`、`K-053`（冻结语义/口径反转走反转批固定顺序，防漏回写）、`K-082`/`K-167`（金样本漂移归因与单变量回退实验）、`K-110`（改渲染真源字段前先 grep 两侧消费方）、`K-144`（双机制零响应须各写一例）、`K-186`（整体缩放连内容一起缩）、`K-243`（存量/环境红只报不修）

## 1. Why

包 A（`WXG-T-1207`）已把外壳五件套收敛为 `DialogShell` 唯一入口，但菜单侧 11 个弹窗仍各写各的：

- **底板**：**9 处** `drawModalPlate` 调用点（覆盖详情 / 选关 / 设置 / 装扮馆 / 装扮确认 / 体力不足 / 展厅 / 纪念卡 / 每日挑战 / 好友榜 10 个弹窗；长板 581×1044 位图，缺图腿 = 纯色圆角 rect、**无投影无描边**）；签到走 `SIGNIN_TEXTURES.plaque` 九宫格（`fx: PLAQUE_FX`，与 `TIMEOUT_TEXTURES.plaque` 同一件；缺图腿**已用** `drawPaperPanel`，圆角 `SIGNIN_GEO.plate.radius 28`）
- **关闭叉**：**8 处** `drawCloseInset` 调用点（覆盖 10 个弹窗；签到无叉），各页 `(w, h, arm)` **各不相同**（取自 `GEO.close` / `GALLERY_GEO.close` / `DAILY_GEO.close` / `SKIN_CONFIRM_GEO.closeSize·closeArm` 等）
- **标题**：字体**已统一**为 `UI_FONT.detailTitle`（64px）—— ⛔ 菜单侧**无** `panelTitle` 当标题（`panelTitle` 只出现在内容区：签到已领取勾号 `'✓'`、展厅翻页钮 `'‹'/'›'`）；投影 **2 形态**（`LEVEL_DETAIL_TITLE_SHADOW (9,−7,blur3) α0.8` ×7 处调用点 / `TEXT_SHADOW_DARK (2,−2,blur2)` ×2 处调用点）；填充色 **2 族**（`plateSubInk` ×7 / `woodText` ×2）
- **按钮**：装扮馆 / 装扮确认 / 体力不足 / 签到 / 展厅 / 纪念卡 / 每日挑战 / 好友榜均已走 `drawWoodActionButton`（木面族单源；`skins-content.ts` 内以别名 `drawSkinActionButton` 导入）；设置页走另一函数 `drawSettingsWoodButton`（⛔ 不属确认/取消族，不迁）

本包把菜单侧 11 个弹窗的**底板 / 关闭叉 / 标题 / 确认取消按钮**四件切到包 A 入口，几何仍由既有 layout 单源提供，**⛔ 不改任何热区**。

## 2. What Changes

- `games/beads/src/view/meta-level-detail-page.ts`（关卡详情）：底板（`:74`）→ `drawDialogPlate`；标题（`:91`）→ `drawDialogTitle('levelDetail', …)`；叉（`:256`）→ `drawDialogClose`
- `games/beads/src/view/meta-settings-page.ts`（设置）：底板（`:47`）/ 标题（`:50`）/ 叉（`:93`）→ 包 A 入口
- `games/beads/src/view/level-select-view.ts`（选关）：底板（`:38`，`textureId = LEVEL_DETAIL_TEXTURES.dialogBg`）/ 标题（`:61`）/ 叉（`:122`）→ 包 A 入口
- `games/beads/src/view/skins-content.ts`（装扮馆 / 装扮确认 / 体力不足）：
  - 装扮馆：底板（`:184`）/ 标题（`:186`）/ 叉（`:213`）→ 包 A 入口
  - **共用壳 `drawWoodConfirmShell`（`:225`，模块内私有）= 装扮确认 + 体力不足**：缺图腿（`:238` `drawModalPlate`）→ `drawDialogPlate`；标题（`:241`）→ `drawDialogTitle`；叉（`:254`）→ `drawDialogClose`。⛔ 位图腿（`:234` 九宫格 `{ fx: TIMEOUT_PLAQUE_FX }`）**不迁**（见 §5）。⛔ 该函数须新增 `titleKey: DialogTitleKey` 形参（装扮确认按 `isBuy` 传 `'skinConfirmBuy'` / `'skinConfirmEquip'`，体力不足传 `'staminaEmpty'`）
- `games/beads/src/view/signin-content.ts`（签到，**无叉**）：标题（`:108`）**仅此一处** → `drawDialogTitle('signin', …)`；底板（`:101-105`）**不迁**（见 §5）。⛔ `:120` 副标题 `signinSubtitle(...)` 与 `:203` 已领取勾号 `'✓'` 属内容区，**不迁**
- `games/beads/src/view/gallery-view.ts`（展厅 / 纪念卡）：底板（`:63`、`:118`）→ `drawDialogPlate`；**共用** `title()`（`:44`）→ `drawDialogTitle`（须新增 `titleKey` 形参：展厅 `'gallery'` / 纪念卡 `'memorialCard'`）；**共用** `closeButton()`（`:31`）→ `drawDialogClose`。⛔ 翻页钮（`:79` `'‹'/'›'`）属内容区控件，**不迁**
- `games/beads/src/view/daily-challenge-view.ts`（每日挑战）：底板（`:33`）/ 标题（`:36`）/ 叉（`:46`）/ 双钮（`:112`、`:115`）→ 包 A 入口
- `games/beads/src/view/rank-view.ts`（好友榜）：底板（`:53`）/ 标题（`:57`，**必须传 `geo`**）/ 叉（`:137`）/ 按钮（`:147`、`:149`、`:157`）→ 包 A 入口
- `docs/architecture/ui-architecture-beads.md §12`：**追加视觉变更登记行**（本包**有**预期漂移，见 §3.3）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`：**仅限**官方 `tests/ui-golden-capture.ts` 在干净锚重抓的产物（菜单侧 5 态），⛔ 禁手改
- `games/beads/cocos/assets/scripts/**`：**仅限** `pnpm run framework:sync` 镜像产物，⛔ 手改

## 3. 接口、数据与数值契约

### 3.1 迁移映射（逐点锁定；⛔ 不得改签名、⛔ 不得改几何、⛔ 不得改热区）

| 弹窗 | 目标文件（标题行） | 底板入口 | 关闭叉入口 | 标题入口（`titleKey` / `fill` 保持原值） | 按钮 |
|---|---|---|---|---|---|
| 关卡详情 | `meta-level-detail-page.ts:91` | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose(…, pressed)` | `drawDialogTitle(…, 'levelDetail', '关卡详情', palette.plateSubInk)` | 不涉及 |
| 设置 | `meta-settings-page.ts:50` | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose` | `drawDialogTitle(…, 'settings', COPY_TOKENS.btn_settings_label, palette.plateSubInk)` | 不涉及（`drawSettingsWoodButton` 不属确认/取消族，⛔ 不迁） |
| 选关 | `level-select-view.ts:61` | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.dialogBg)` | `drawDialogClose` | `drawDialogTitle(…, 'levelSelect', vm.title, palette.plateSubInk)` | 不涉及 |
| 装扮馆 | `skins-content.ts:186` | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose` | `drawDialogTitle(…, 'skins', SKINS_TITLE, palette.plateSubInk)` | 卡片操作钮属内容区 ⇒ ⛔ 不迁（见 §5） |
| 装扮确认 | `skins-content.ts:241`（共用壳） | 位图腿九宫格**不迁**；缺图腿 `:238` ⇒ `drawDialogPlate`（无 `textureId`） | `drawDialogClose` | `drawDialogTitle(…, isBuy ? 'skinConfirmBuy' : 'skinConfirmEquip', title, palette.plateSubInk)` | 三钮（取消 / 试用1局 / 确认购买）⇒ `drawDialogActionButton` |
| 体力不足 | `skins-content.ts:241`（共用壳） | 同上 | `drawDialogClose` | `drawDialogTitle(…, 'staminaEmpty', '体力不足', palette.plateSubInk)` | 双钮 ⇒ `drawDialogActionButton` |
| 签到 | `signin-content.ts:108` | `SIGNIN_TEXTURES.plaque` 九宫格 + `drawPaperPanel` 缺图腿（**本包不迁**，见 §5） | **无叉**（⛔ 不加） | `drawDialogTitle(…, 'signin', SIGNIN_TITLE, palette.woodText)` | `drawDialogActionButton`（领取 / 返回） |
| 展厅 | `gallery-view.ts:46`（共用 `title()`） | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose`（共用 `closeButton()`） | `drawDialogTitle(…, 'gallery', GALLERY_TITLE, palette.plateSubInk)` | 单钮「返回」⇒ `drawDialogActionButton`；翻页钮 `'‹'/'›'` ⛔ 不迁 |
| 纪念卡 | `gallery-view.ts:46`（共用 `title()`） | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose`（共用 `closeButton()`） | `drawDialogTitle(…, 'memorialCard', GALLERY_CARD_TITLE, palette.plateSubInk)` | 三钮（返回 / 禅意重拼 / 分享海报）⇒ `drawDialogActionButton` |
| 每日挑战 | `daily-challenge-view.ts:36` | `drawDialogPlate(…, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose` | `drawDialogTitle(…, 'dailyChallenge', DAILY_PAGE_TITLE, palette.plateSubInk)` | 双钮（今日好友榜 / 开始）⇒ `drawDialogActionButton` |
| 好友榜 | `rank-view.ts:57` | `drawDialogPlate(…, geo.x, geo.y, geo.w, geo.h, LEVEL_DETAIL_TEXTURES.plaque)` | `drawDialogClose` | `drawDialogTitle(…, 'rank', RANK_PANEL_TITLE, palette.woodText, geo)` | 返回 / 去设置 / 双 Tab ⇒ `drawDialogActionButton` |

> **共用函数需加 `titleKey` 形参（模块内私有函数，允许改签名）**：`skins-content.ts::drawWoodConfirmShell`（装扮确认 + 体力不足）、`gallery-view.ts::title`（展厅 + 纪念卡）。⛔ 不得改任何 **exported** 函数签名。

**通用改法**：

1. `drawModalPlate(builder, palette, plate, textureId?)` ⇒ `drawDialogPlate(builder, palette, x, y, w, h, textureId)`：**几何展平为数参**（`Box` 传 `plate.x / plate.y / plate.w / plate.h`；`ModalFrameGeometry` 传 `geo.x / geo.y / geo.w / geo.h`；`PanelRect` 传 `r.xMin / r.yMin / r.xMax - r.xMin / r.yMax - r.yMin`）⇒ 热路径零分配、⛔ 不得为凑 `Box` 构造临时对象。入口内部**不做** `frame*` 换算（调用方传最终绘制框）。⚠ 已知差异（登记）：缺图腿由「纯色圆角 rect」变为「纸面板（柔投影 + 1px 描边）」，仅位图未注册时出现；harness / 真机位图已注册 ⇒ 金样本不受影响。
2. `drawCloseInset(builder, palette, cx, cy, w, h, arm, pressed)` ⇒ `drawDialogClose(builder, palette, cx, cy, pressed)`：**w/h/arm 由 `DIALOG_CLOSE` 统一**（44 / 44 / 11）。⛔ 不得为「保持原视觉」而传自定义尺寸 —— 统一叉样式正是本包目标；由此产生的尺寸差异属**预期漂移**，逐条登记。
3. 标题：`builder.text(cx, cy, title, { fill, font, align, baseline, shadow })` ⇒ `drawDialogTitle(builder, palette, cx, cy, titleKey, title, fill, geo?)`。`fill` **原值透传**（⛔ 不改色、⛔ 不新造 palette 键）；`font` 与 `shadow` 由外壳统一。**已有 `geo` 的（好友榜）必须继续传 `geo`**（`scale === 1` 时逐字不变，K-186）。
4. 按钮：`drawWoodActionButton(...)` ⇒ `drawDialogActionButton(...)`：**同参同序**（零行为差）。⛔ `ui-widgets.ts::drawButton` 保留给内容区自定义钮，不删不改。

### 3.2 几何与命中（⛔ 硬约束）

- 所有几何继续由 `view/meta-layout.ts` / `view/skins-geometry.ts` / `systems/rank-panel.ts` 单源提供，**⛔ 本包不改任何 layout 函数、⛔ 不改任何 `hit*` 函数、⛔ 不改任何热区数值**（`§20-4` 绘制与命中共用同一布局函数）。
- **好友榜命中框保持静态**：`meta-view.ts` 调试层与 `hitRankPanel` 判定用的是静态布局框，**⛔ 不得改为随 `frame*` 换算**（既有有意选择，注释已写明「进出场缩到 0.9 时框会比可见面板大一圈 —— 这正是要看见的事实」）。
- 内容一律过 `frameX` / `frameY` / `frameLen` / `frameFont`（`§8⑦`）：**仅对已有 `geo` 的弹窗**（好友榜）；⛔ 本包**不新增** `geo`（进出场统一见 §5）。

### 3.3 预期视觉漂移清单（**必须逐条登记进 `ui-architecture-beads.md §12`**，⛔ 不允许无登记差异）

| # | 位置 | 变更 | 归因 |
|---|---|---|---|
| D1 | `gallery-view.ts:46`（共用 `title()` ⇒ **展厅 + 纪念卡**） | 投影 `TEXT_SHADOW_DARK (2, −2, blur 2)` ⇒ `palette.plateTitleInk α0.8 (9, −7, blur 3)` | 投影统一 |
| D2 | `daily-challenge-view.ts:36` 每日挑战标题 | 同 D1 | 投影统一 |
| D3 | 8 处 `drawCloseInset` 调用点（覆盖 10 个弹窗） | 叉的 `(w, h, arm)` 由各页自定义值 ⇒ 统一 `44 / 44 / 11` | 关闭叉统一 |
| D4 | 9 处 `drawModalPlate` 缺图腿（仅位图未注册宿主） | 纯色圆角 rect（无投影无描边）⇒ 纸面板（柔投影 + 1px 描边） | 底板缺图腿统一（真机项记 `[R]`） |

**零漂移点**（迁移后命令流应逐字节不变，执行端须自证）：**7 处标题** `meta-level-detail-page.ts:91` / `meta-settings-page.ts:50` / `level-select-view.ts:61` / `skins-content.ts:186`（装扮馆）/ `skins-content.ts:241`（装扮确认 + 体力不足，共用壳）/ `signin-content.ts:108` / `rank-view.ts:57`（传 `geo`）；全部 `drawWoodActionButton` → `drawDialogActionButton` 的按钮（零行为差转发）；`skins-content.ts:234` / `signin-content.ts:102` 的九宫格位图腿（未迁）。

### 3.4 数值与色板真源

- 关闭叉：`DIALOG_CLOSE`（包 A）= `visual 44 / arm 11`；热区下限 `hitMin 56`（**本包不改热区**）。
- 标题字体 / 投影：`UI_FONT.detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW`（`dx 9 / dyDown 7 / blur 3 / alpha 0.8`）+ `palette.plateTitleInk`（全部由包 A 入口单源提供，⛔ 本包不得在视图里再写字面量）。
- 底板：`UI_CONTAINER.radiusPanel 24` / `shadowAlphaPanel 0.1`（由包 A 入口使用）。
- 蒙版：**⛔ 本包不发任何蒙版**；菜单侧 10 条 modal 路由已在 `phase-route-binder.ts` 声明 `scrimAlpha`（T-1029）。好友榜**保留**其既有 `drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha * t)` 内联调用（⛔ 不得删，否则会失去蒙版），其「有位图腿却内联蒙版」的判例偏离见 §5。
- ⛔ 不新增裸 hex、⛔ 不新增未登记魔法数字、⛔ 不改 `systems-index.md §3` 任何冻结常量。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- （本包**无新增源文件**；如需新增定向测试文件，须先停下回报）

### 允许修改

- `games/beads/src/view/meta-level-detail-page.ts`
- `games/beads/src/view/meta-settings-page.ts`
- `games/beads/src/view/level-select-view.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/view/signin-content.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/daily-challenge-view.ts`
- `games/beads/src/view/rank-view.ts`
- `docs/architecture/ui-architecture-beads.md`（**仅** `§12` 追加视觉变更登记行；⛔ 不得改任何 `##` / `###` 标题行）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方 `tests/ui-golden-capture.ts` 重抓产物，⛔ 禁手改）
- `games/beads/cocos/assets/scripts/**`（**仅限** `pnpm run framework:sync` 镜像产物，⛔ 手改）
- 守卫测试（**仅当**断言需随迁移同步；⛔ 不得削弱既有断言）：
  - `games/beads/tests/meta-level-detail.test.ts`
  - `games/beads/tests/level-detail-showcase.test.ts`
  - `games/beads/tests/arc-level-select-page.test.ts`
  - `games/beads/tests/level-select-view-model.test.ts`
  - `games/beads/tests/settings-content.test.ts`
  - `games/beads/tests/skin-system.test.ts`
  - `games/beads/tests/signin-content.test.ts`
  - `games/beads/tests/gallery.test.ts`
  - `games/beads/tests/daily-challenge.test.ts`
  - `games/beads/tests/rank-panel.test.ts`
  - `games/beads/tests/meta-menu-wall.test.ts`
  - `games/beads/tests/menu-plate-title.test.ts`
  - `games/beads/tests/positive-iaa.test.ts`
  - `games/beads/tests/dialog-center.test.ts`
  - `games/beads/tests/modal-scrim-layer.test.ts`
  - `games/beads/tests/ui-warm-paper-tokens.test.ts`
  - `games/beads/tests/ui-golden.test.ts` / `ui-golden-scenes.ts`（**仅当**场景参数需同步；⛔ 不得改 11 态清单与 `TEN_UNITS`）
- `production/specs/beads-dialog-menu-migrate/tasks.md`
- `production/specs/beads-dialog-menu-migrate/checklist.md`

### 明确禁止触碰

- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/package.json` 及工作树存量 `.meta` 脏项（`D games/beads/cocos/assets/themes.meta`、`?? games/beads/cocos/assets/scripts/game/{config/tuning/dialog,view/dialog-shell}.ts.meta`——**均属存量只报不碰**，K-243 + L1）
- ⛔ `games/beads/src/config/tuning/dialog.ts` 与 `games/beads/src/view/dialog-shell.ts`（包 A 产物；本包**只消费**，发现契约缺口 ⇒ 停下回报，⛔ 不自行修改）
- ⛔ `games/beads/src/view/{modal-frame,ui-theme,ui-widgets,meta-widgets,wood-controls,palette}.ts`（⛔ 零新增裸 hex；⛔ 不改既有外壳实现）
- ⛔ `games/beads/src/view/meta-layout.ts` / `skins-geometry.ts` / `systems/rank-panel.ts` 与**任何 `hit*` 函数**（⛔ 不改几何、不改热区）
- ⛔ `games/beads/src/ui/{phase-route-binder,ui-root,meta-binding}.ts` 与 `view/meta-view.ts`（进出场统一不在本包，见 §5）
- ⛔ `games/beads/src/view/{view-model,timeout-view}.ts`（对局侧，归包 C `WXG-T-1209`）
- ⛔ `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`
- ⛔ `packages/framework/**`、`games/breakout/**`

## 5. Out of Scope（明确不做）

- ❌ **菜单侧进出场统一**（`pageFade` 仅不透明度 ⇒ `modalFrameLayout` + `ModalLifecycle` scale 0.9→1）—— **本批不做**。理由：① 需改 `META_PAGES` 全部 11 个页面函数签名 + `phase-route-binder.ts` / `meta-view.ts` / `ui-root.ts` 接线 + 命中时序判据（`ui-input-timing`），属架构级；② `ui-architecture-beads.md §9` 明令「有意视觉统一不夹带另开 UX 裁定」；③ 菜单侧 `pageFade`（100ms/200ms）与对局侧 `PANEL_IN_MS 200` / `PANEL_OUT_MS 150` 时长不同源，统一需用户拍板。**登记为待拍板项，另开单**。
- ❌ **好友榜蒙版判例偏离**（`rank-view.ts` 有位图腿却内联 `drawModalScrim`，违反 T-1029 / T-1097「有位图腿的 modal 必须由路由声明 scrim」）—— 根因是好友榜**不是独立 modal 路由**（`phase-route-binder._modals` 无 `rank`），是底页叠层；收口需架构变更 ⇒ **只登记不改**（K-243）。
- ❌ **签到底板迁 `drawDialogPlate`**（`signin-content.ts:101-105`）—— ① 位图腿是九宫格（`builder.blit(…, { fx: PLAQUE_FX })`），`drawDialogPlate` 位图腿不带 `fx` ⇒ 迁会破坏九宫格横向拉伸；② 缺图腿**已用** `drawPaperPanel`（外壳已统一），仅圆角 `SIGNIN_GEO.plate.radius 28` ≠ `UI_CONTAINER.radiusPanel 24` ⇒ 迁移只产生参数漂移而无统一收益。底板材质 / 尺寸统一归包 D。
- ❌ **装扮确认 / 体力不足底板位图腿迁 `drawDialogPlate`**（`skins-content.ts:234`）—— 同上（九宫格 `fx: TIMEOUT_PLAQUE_FX`）；本包**只迁其缺图腿**（`:238` `drawModalPlate` ⇒ `drawDialogPlate`，见 §3.1）。
- ❌ **内容区元素迁 `drawDialogTitle`**（用户口径「唯一不统一的就是内容区域单独的内容编排」）：
  - `skins-content.ts:381` 体力读数 `♥ ${data.stamina} / ${data.staminaMax}`（动态内容，`fill: palette.danger`）
  - `signin-content.ts:120` 副标题 `signinSubtitle(...)` / `:130` 提示 `SIGNIN_HINT` / `:203` 已领取勾号 `'✓'`（`UI_FONT.panelTitle`）
  - `gallery-view.ts:65/71` 收藏读数 / `:127` 纪念卡副标题 / `:97/:101/:146/:158/:162/:166/:172/:178` 内容区文字
  - `daily-challenge-view.ts:51/55` 日期 / 难度行
  - `rank-view.ts` 副标题 / 榜单行
  - `meta-level-detail-page.ts:104` 副标题 / `meta-settings-page.ts` 内容区
  - ⛔ 一律**不迁**；仅各弹窗的**标题**（§3.1 表列出的 11 行）迁 `drawDialogTitle`。
- ❌ **内容区按钮迁 `drawDialogActionButton`**：`gallery-view.ts:79` 翻页钮 `'‹'/'›'`（`UI_FONT.panelTitle` + `highlighted = !disabled`）、`skins-content.ts:159` 装扮馆卡片底部操作钮、`settings-content.ts::drawSettingsWoodButton`（另一函数族）—— 均非弹窗级确认/取消对，⛔ 不迁（已是木面族的保持原样）。
- ❌ 统一底板材质（纸面板 vs 木牌）、统一标题**填充色**（现状 2 族）—— 需美术裁定，归包 D
- ❌ 新增标题纹理字体资产（归包 D `WXG-T-1210`）
- ❌ 给无叉弹窗加叉（签到**无叉** ⇒ ⛔ 不加）、给无双钮弹窗加双钮
- ❌ 修改任何 `§3` 冻结常量、任何热区数值、任何 `hit*` 函数
- ❌ 新增金样本态（11 态与 `TEN_UNITS` 保持不变）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 四件入口全量切换（正常主路径）
- **WHEN** 逐一打开菜单侧 11 个弹窗（关卡详情 / 选关 / 设置 / 装扮馆 / 装扮确认 / 体力不足 / 签到 / 展厅 / 纪念卡 / 每日挑战 / 好友榜）
- **THEN** 底板全部经 `drawDialogPlate`（签到与装扮确认/体力不足的**九宫格位图腿**除外）、叉全部经 `drawDialogClose`（签到除外）、标题全部经 `drawDialogTitle`、弹窗级确认/取消按钮全部经 `drawDialogActionButton`；源码内 `drawCloseInset` / `drawModalPlate` / **弹窗标题** `builder.text` / **弹窗级** `drawWoodActionButton` 在这 8 个文件内**零残留**（`grep` 可证；内容区 `builder.text` 与内容区按钮**不算残留**）；⛔ 任何 `hit*` / layout 函数零改动（`git diff` 可证）。

### Scenario 2: 零漂移点逐字节自证
- **WHEN** 对 §3.3 列出的 7 处标题与全部弹窗级按钮，迁移前后各取一次命令流
- **THEN** 命令流**逐字节相同**；`scale === 1` 时 `frameFont` 返原引用（K-186）。

### Scenario 3: 预期漂移逐条登记（⛔ 不允许无登记差异）
- **WHEN** 对 §3.3 的 D1–D4 逐条比对迁移前后命令流
- **THEN** 每条差异均能在 `docs/architecture/ui-architecture-beads.md §12` 找到对应登记行（编号 + 位置 + 变更 + 归因）；D4（缺图腿）仅在位图未注册时出现，记 `[R]`。

### Scenario 4: 金样本 5 态官采重抓
- **WHEN** 在**干净锚**（`git status` 无未提交改动）执行官方 `tests/ui-golden-capture.ts` 重抓，再跑 `ui-golden.test.ts`
- **THEN** `main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` 五态更新且**逐态差异已登记**；其余 6 态（`play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）**sha 逐字节未漂移**；11 态与 `TEN_UNITS` 数量不变；⛔ 夹具非手改（`_readme` 与 `capturedFrom` 由脚本写）。

### Scenario 5: 命中与热区零改动（`§20-4`）
- **WHEN** 比对迁移前后 `metaLayout` / `skinsLayout` / `skinConfirmLayout` / `staminaEmptyLayout` / `levelDetailLayout` / `galleryLayout` / `galleryCardLayout` / `dailyLayout` / `signinLayout` / `rankPanelLayout` 与对应 `hit*` 的输出
- **THEN** 全部**逐字节相同**；好友榜命中框仍为静态（未随 `frame*` 换算）；关闭叉热区仍 ≥ 56² 且与绘制同源。

### Scenario 6: 边界 / 空状态 / 越界
- **WHEN** ① 好友榜 `view.visible === false`；② 签到弹窗（无叉）打开；③ 装扮确认叠在装扮馆之上（`skins → skin-confirm`）；④ 关卡详情叠在选关之上（`levels → level-detail`）；⑤ 体力不足叠在关卡详情之上；⑥ 位图 resolver 全部报未就绪
- **THEN** ① 整屏不画（零命令）；② 不产出任何关闭叉图元；③④⑤ 只画栈顶一张（`UiRoot.draw` 语义不变），蒙版仍由路由平级前置容器发（⛔ 容器内无内联蒙版）；⑥ 全部走缺图腿（纸面板）且不抛错。

### Scenario 7: 异常 / 不兼容 + 变异自证（K-144）
- **WHEN** ① `drawDialogTitle` 收到联合类型外的 `titleKey`；② 依次施加变异 M1（把某弹窗标题改回 `builder.text` 直绘）、M2（把某叉改回 `drawCloseInset` 且传自定义 `arm`）、M3（把某底板改回 `drawModalPlate`）、M4（删掉某弹窗的 `drawDialogTitle` 调用）
- **THEN** ① 落缺图腿不抛错；② M1–M4 **各自**至少让 1 条定向用例转红（含「零残留」静态门与金样本），还原后全绿。
