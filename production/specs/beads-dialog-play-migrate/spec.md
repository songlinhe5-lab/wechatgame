# 对话框外壳统一 · 包 C：对局侧 6 弹窗迁移 Spec

- **Feature**: `beads-dialog-play-migrate`
- **Task ID**: `WXG-T-1209`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 3/4：对局侧迁移；**强前置依赖包 1 `WXG-T-1207` 合入**；与包 2 `WXG-T-1208` 菜单侧**无文件重叠**可并行；包 4 = `WXG-T-1210` 标题纹理字体资产）`
- **Base Commit**: `02d49895`（包 B `WXG-T-1208` 金样本干净锚官采重抓提交，已一轮盲审 PASS；本包正式承接菜单侧迁移后的金样本基线，执行端拉取本收口提交后的最新 `develop` 即可直接施工）
- **Authoritative Sources**:
  - 用户 2026-12-08 拍板（Q1–Q4 全选推荐项）：尺寸保留三档只统一外壳语言 / 标题纹理字体另批 / 统一范围 = 全部 17 弹窗 / 叉与双钮「只统一已有的、不强加」
  - 前置依赖包：`production/specs/beads-dialog-shell-kit/spec.md`（`WXG-T-1207` 提供 `drawDialogPlate` / `drawDialogClose` / `drawDialogActionButton` / `drawDialogTitle` 与 `DIALOG_CLOSE` / `DialogTitleKey`）
  - `docs/architecture/control-manifest.md §20`（UI 架构守则五条）+ `§8⑦`（内容随面板伸缩 ⇒ 一律过 `frameX/frameY/frameLen/frameFont`）
  - `docs/architecture/ui-architecture-beads.md §12`（**视觉变更登记**；金样本失败处置指引要求）与 `§9`（有意视觉统一不夹带另开 UX 裁定）
  - `games/beads/src/ui/phase-route-binder.ts`（对局侧相位面板路由：`pause` / `clear` / `fail` 走 `bitmapPhaseRoute` 声明 `scrimAlpha` + `scrimRgb`；`sprint-settle` / `finish` 走 `phaseRoute` 全矢量不声明；**购买确认不是路由 modal**）
  - `games/beads/src/view/{view-model,timeout-view}.ts`（迁移目标）与 `games/beads/src/systems/{pause,fail,clear,finish,sprint-settle,buy-confirm}-panel.ts`（几何单源）
  - `games/beads/tests/{ui-golden,ui-golden-scenes,ui-golden-capture}.ts` + `__fixtures__/wxg-t-298-ui-golden.json`（11 态；对局侧 6 态）
  - 官方复取器命令（K-246 / K-248 口径）：`WXG298_SOURCE_REV=<锚短号> node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts --dump`；比较基线取**批首提交的父提交**里的夹具态，⛔ 不拿锚点自带 blob 当在册态
  - 命中教训：`K-046`、`K-052`、`K-053`、`K-082`/`K-167`（金样本漂移归因与单变量回退实验）、`K-110`、`K-144`（双机制零响应须各写一例）、`K-186`、`K-243`（存量/环境红只报不修）、`K-246`（隔离树内 `@wxgame/framework` 须建真目录 + 相对软链）、`K-248`（重抓批比较基线取批首父提交）

## 1. Why

包 A 已把外壳五件套收敛为 `DialogShell` 唯一入口，但对局侧 6 个弹窗仍是 4 套画法：

| 弹窗 | 底板 | 关闭叉 | 标题 | 按钮 | 进出场 |
|---|---|---|---|---|---|
| 暂停 | `MENU_TEXTURES.pauseBoard` 位图（长板 581×1044） | 无 | `frameFont(geo, UI_FONT.detailTitle)` + `LEVEL_DETAIL_TITLE_SHADOW` | 位图三钮 | `modalFrameLayout` + `ModalLifecycle` |
| 失败·倒计时 | `TIMEOUT_TEXTURES.plaque` 九宫格（短板 549×586，`PLAQUE_FX`） | `drawCloseInset`（视觉 44² / 热区 56² / 臂 11，T-1097） | `UI_FONT.detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW`（**与外壳缺图腿逐字一致**） | `drawTimeoutButton` 自绘 | 无（几何取自 `failPanelLayout()`） |
| 放弃确认（子框） | `drawPaperPanel`（圆角 `GEO.radius.plate`） | 无 | `UI_FONT.detailTitle`，**无投影** | 自绘双钮（`palette.success` / `hintBlue` + `GEO.radius.button` + `UI_FONT.timeoutAction`） | 无 |
| 过关 | `MENU_TEXTURES.clearPanelBoard` **恒 blit**（中板 545×585，⛔ 无 `menuBitmapReady` 判断） | 无 | `UI_FONT.detailTitle` + **硬编码** `shadow (9, −7, blur 3)` α0.75 `shadowInk` | 位图双钮 | **静态卡**（无进出场） |
| 全通关 | **无面板底板**（遮罩 + 顶部三条色带 + 内容区陈列条 `drawPaperPanel`） | 无 | `UI_FONT.panelTitle`（40px），**无投影** | 内联手绘 rect + `builder.text` | 有 |
| 冲刺结算 | **手绘单层 rect**（`palette.panel` + `slotBorder` 1px 描边，**无投影**） | 无 | `UI_FONT.panelTitle`（40px），**无投影** | 内联手绘 rect + `builder.text` | 有 |
| 购买确认 | `drawModalFrame` 纸面板 560×300（**内联蒙版**） | 无 | **`UI_FONT.label`（28px）**，无投影 | `drawButton` wood/paper | **静态出图**（`progress: 1` 恒定） |

本包把这 6 个弹窗（+ 放弃确认子框）的**底板 / 关闭叉 / 标题 / 确认取消按钮**切到包 A 入口；进出场**保持现状**（对局侧已有 `modalFrameLayout` + `ModalLifecycle`，静态卡例外显式登记）。

## 2. What Changes

- `games/beads/src/view/view-model.ts`：`drawPausePanel`（`:239`）/ `drawBuyConfirm`（`:349`）/ `drawSprintSettle`（`:406`）/ `drawClearPanel`（`:554`）/ `drawFinishPanel`（`:891`）四件切换
- `games/beads/src/view/timeout-view.ts`：`drawTimeoutView`（倒计时主弹窗，叉 `:244`、标题 `:215`）+ `drawConfirmDialog`（放弃确认子框，标题 `:150`）四件切换
- `docs/architecture/ui-architecture-beads.md §12`：**追加视觉变更登记行**（本包**有**预期漂移，见 §3.3）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`：**仅限**官方 `tests/ui-golden-capture.ts` 在干净锚重抓的产物（对局侧 6 态），⛔ 禁手改
- `games/beads/cocos/assets/scripts/**`：**仅限** `pnpm run framework:sync` 镜像产物，⛔ 手改

## 3. 接口、数据与数值契约

### 3.1 迁移映射（逐点锁定；⛔ 不得改签名、⛔ 不得改几何、⛔ 不得改热区）

| 弹窗 | 目标函数 | 底板入口 | 关闭叉 | 标题入口（`titleKey` / `fill` 原值） | 按钮 |
|---|---|---|---|---|---|
| 暂停 | `drawPausePanel` | `drawDialogPlate(builder, palette, geo.x, geo.y, geo.w, geo.h, MENU_TEXTURES.pauseBoard)`（**零漂移**：现状两腿与外壳完全同参） | 无（⛔ 不加） | `drawDialogTitle(builder, palette, geo.cx, frameY(geo, layout.titleY), 'pause', '暂停', board ? palette.clearTitleInk : palette.text, geo)` | 位图三钮**不动**（非确认/取消对） |
| 失败·倒计时 | `drawTimeoutView` | 九宫格 `PLAQUE_FX` **本包不换**（见 §5） | `drawDialogClose(builder, palette, cx, cy, vm.dismissPressed)`（**零漂移**：`dismissRect` = 视觉 44² / 臂 11） | `drawDialogTitle(builder, palette, cx, y + h - GEO.title.cyDown, 'failTimeout', vm.title, palette.woodText)`（**无 `geo`**，该函数不走 `modalFrameLayout`） | `drawTimeoutButton` **不动**（非确认/取消对） |
| 放弃确认 | `drawConfirmDialog` | `drawDialogPlate(builder, palette, cp.xMin, cp.yMin, cw, ch)`（不传 `textureId` ⇒ 纸面板腿） | 无（⛔ 不加） | `drawDialogTitle(builder, palette, ccx, vm.confirmTitleY, 'giveUpConfirm', vm.confirmTitle, palette.plateTitleInk)` | 自绘双钮 ⇒ `drawDialogActionButton`（`confirm` / `cancel`）；⚠ 现状**无按下态**且函数签名拿不到 `snap` ⇒ 须在 `timeout-view-model.ts` 新增按下态 / `reduceMotion` 字段（见 §4） |
| 过关 | `drawClearPanel` | **底板不迁**（保留恒 `builder.blit`，见 §5） | 无（⛔ 不加） | `drawDialogTitle(builder, palette, DESIGN_W / 2, layout.titleY, snap.mode === 'zen' ? 'clearZen' : snap.mode === 'daily' ? 'clearDaily' : 'clear', <对应文案>, palette.clearTitleInk)`（**`titleKey` 与文案必须同源三元式**，⛔ 不得两套条件） | 位图双钮**不动** |
| 全通关 | `drawFinishPanel` | **无面板底板可迁**（仅内容区陈列条 `drawPaperPanel`，⛔ 不动） | 无（⛔ 不加） | `drawDialogTitle(builder, palette, DESIGN_W / 2, layout.titleY, snap.finishAllClear ? 'finishAll' : 'finishChapter', <对应文案>, palette.text)`（**`titleKey` 与文案必须同源**，⛔ 不得两套条件；**无 `geo`**） | 内联手绘双钮 ⇒ `drawDialogActionButton` |
| 冲刺结算 | `drawSprintSettle` | 手绘 rect ⇒ `drawDialogPlate(builder, palette, plate.xMin, plate.yMin, plate.xMax - plate.xMin, plate.yMax - plate.yMin)` | 无（⛔ 不加） | `drawDialogTitle(builder, palette, DESIGN_W / 2, layout.titleY, 'sprintSettle', SPRINT_SETTLE_TITLE, palette.text)`（**无 `geo`**） | 内联手绘双钮 ⇒ `drawDialogActionButton` |
| 购买确认 | `drawBuyConfirm` | `drawModalFrame` ⇒ `drawDialogPlate(builder, palette, layout.panel.xMin, layout.panel.yMin, <宽>, <高>)` + **保留** `drawModalScrim`（见 §5） | 无（⛔ 不加） | `drawDialogTitle(builder, palette, geo.cx, layout.titleY, 'buyConfirm', <文案>, palette.text, geo)`（`progress: 1` ⇒ `scale === 1` 恒等） | `drawButton` wood/paper ⇒ `drawDialogActionButton` |

**通用改法**：

1. 底板：位图 `builder.blit` / `drawPaperPanel` / 手绘 rect ⇒ `drawDialogPlate(builder, palette, x, y, w, h, textureId?)`。**几何展平为数参**（`PanelRect` 传 `r.xMin / r.yMin / r.xMax - r.xMin / r.yMax - r.yMin`；已有 `geo` 的传 `geo.x / geo.y / geo.w / geo.h`）⇒ 热路径零分配、⛔ 不得为凑 `Box` 构造临时对象；入口内部**不再**做 `frame*` 换算。位图腿**保留烘焙阴影**（⛔ 不叠第二层投影）；缺图腿统一 `drawPaperPanel` 参数。
2. 关闭叉：`drawCloseInset(...)` ⇒ `drawDialogClose(builder, palette, cx, cy, pressed)`；w/h/arm 由 `DIALOG_CLOSE` 统一（44 / 44 / 11）。**⛔ 不改热区**（`hitTimeoutDismiss` / `hitFailPanel` 等命中函数不动）。
3. 标题：`builder.text(...)` ⇒ `drawDialogTitle(builder, palette, cx, cy, titleKey, text, fill, geo?)`；`fill` 原值透传，字体与投影由外壳统一；**已有 `geo` 的必须继续传**（`scale === 1` 逐字不变，K-186）。**多档文案的弹窗（过关三档 / 全通关两档）`titleKey` 必须与文案同源取自同一条件式**（过关：`snap.mode` 三元；全通关：`snap.finishAllClear` 二元）—— ⛔ 不得为图省事写死单一 key，否则纹理腿会发错图。
4. 按钮：仅**确认 / 取消对**改走 `drawDialogActionButton`（木面族）。`font` **沿用各弹窗原值**（⛔ 不改字号）；`highlighted = false`；`reduceMotion` 取 `snap.reduceMotion`（快照无该字段时传 `false`，执行端须核实）。⚠ **`drawWoodActionButton` 内部自带按下位移（`pressOffset`）** ⇒ 现状在外层加 `pressDy(snap, button.id)` 的弹窗（冲刺结算 / 全通关）**必须删掉外层 `pressDy`**（⛔ 不得双重叠加）。⛔ 暂停三钮 / 倒计时 `drawTimeoutButton` / 过关位图双钮**不动**（非确认取消对）；⛔ `ui-widgets.ts::drawButton` 不删不改（留给内容区自定义钮）。

### 3.2 几何与命中（⛔ 硬约束）

- 几何继续由 `systems/{pause,fail,clear,finish,sprint-settle,buy-confirm}-panel.ts` 单源提供；**⛔ 不改任何 layout 函数、⛔ 不改任何 `hit*`（`hitBuyConfirm` / `hitTimeoutDismiss` / `hitPausePanel` / …）、⛔ 不改任何热区数值**（`§20-4`）。
- 内容一律过 `frameX` / `frameY` / `frameLen` / `frameFont`（`§8⑦`）：**仅对已有 `geo` 的弹窗**；⛔ 本包不新增 `geo`、不改进出场时长。
- **静态卡例外（显式登记，⛔ 不静默保留）**：过关（`drawClearPanel`）与购买确认（`drawBuyConfirm`，`progress: 1` 恒定）**无进出场**；本包**保留该现状**并在本 spec 登记，不强行加动效。

### 3.3 预期视觉漂移清单（**必须逐条登记进 `ui-architecture-beads.md §12`**，⛔ 不允许无登记差异）

| # | 位置 | 变更 | 归因 / 风险 |
|---|---|---|---|
| E1 | `view-model.ts:576` 过关标题 | 投影色 `withAlpha(palette.shadowInk, 0.75)` ⇒ `withAlpha(palette.plateTitleInk, 0.8)`（几何 `9 / −7 / blur 3` 不变） | 投影色与 α 统一 |
| E2 | `view-model.ts:426` 冲刺结算标题 | 字体 `UI_FONT.panelTitle`（40px）⇒ `UI_FONT.detailTitle`（64px）+ **新增投影** | 标题档统一；**须对拍版式是否压内容** |
| E3 | `view-model.ts:912` 全通关标题 | 同 E2（`finishAllClear` 两档文案都要对拍） | 同 E2 |
| E4 | `view-model.ts:363` 购买确认标题 | 字体 **`UI_FONT.label`（28px）⇒ `UI_FONT.detailTitle`（64px）** + **新增投影** | **版式级风险**（面板仅 560×300）⇒ **若标题压住正文/按钮，立即停下回报，⛔ 不得静默缩字号或改面板尺寸** |
| E5 | `drawBuyConfirm` 双钮 | `drawButton` wood/paper（`UI_FONT.panelButton`）⇒ `drawDialogActionButton` 木面族 | 确认/取消按钮族统一 |
| E6 | `drawSprintSettle` 底板 | 手绘 rect（`palette.panel` + `slotBorder` 1px 描边、**无投影**）⇒ 纸面板（`panel` + `panelBorder` 描边 + **柔投影**） | 底板统一（既有注释「无投影/无描边」与代码不符，**以代码为准**；本包以纸面板为准） |
| E7 | `timeout-view.ts:150` 放弃确认标题 | **新增投影**（原无 `shadow`） | 投影统一 |
| E8 | `timeout-view.ts:213-224` 倒计时主标题 | **预期零漂移**（已核：`fill = palette.woodText` / `font = UI_FONT.detailTitle` / `shadow` ≡ `LEVEL_DETAIL_TITLE_SHADOW` + `withAlpha(palette.plateTitleInk, α0.8)` / `offsetY = -dyDown`，与外壳缺图腿**逐字一致**）⇒ 执行端仍须实测自证 |
| E9 | `timeout-view.ts:244` 关闭叉 | **预期零漂移**（已核：`vm.dismissRect` = `failPanelLayout().dismissRect` = **视觉框** `visualR 22` ⇒ 44²；臂 11；热区 `dismissHitRect` 56² 不动）⇒ 执行端仍须实测自证 |
| E10 | 过关 / 购买确认 | **静态卡例外登记**（无进出场，本包保留） | 显式登记，⛔ 不静默 |
| E11 | `timeout-view.ts:147` 放弃确认底板 | `drawPaperPanel(…, GEO.radius.plate, UI_CONTAINER.shadowAlphaPanel)` ⇒ `drawDialogPlate` 缺图腿（`UI_CONTAINER.radiusPanel 24` + `shadowAlphaPanel 0.1`） | 底板参数统一（若 `GEO.radius.plate ≠ 24` ⇒ 圆角漂移，须逐条登记） |
| E12 | `timeout-view.ts:158-176` 放弃确认双钮 | 自绘 rect（`palette.success` / `palette.hintBlue` + `GEO.radius.button` + 字 `UI_FONT.timeoutAction` / `palette.woodText`）⇒ `drawDialogActionButton` 木面族 | 确认/取消按钮族统一（**色族与圆角均变**，须逐条登记） |
| E13 | `drawSprintSettle` / `drawFinishPanel` 双钮 | 内联手绘 rect（主钮 `accentPrimary` / 按下 `woodFacePressed` + `accentPrimary` 描边；副钮 `panel` / 按下 `cardPressed` + `slotBorder` 1px 描边；`radius 20`；字 `UI_FONT.panelButton`）⇒ `drawDialogActionButton` 木面族 | 确认/取消按钮族统一（**色族 / 圆角 / 按下态均变**，须逐条登记） |
| E14 | `view-model.ts:265-280` 暂停标题（**仅缺图腿**） | 现状 `shadow` 与 `fill` 按 `board` 条件分支（位图未就绪 ⇒ **无投影** + `palette.text`）；外壳缺图腿**恒发投影** ⇒ 位图未注册宿主下**新增投影** | 投影统一（位图就绪时**零漂移**；真机项记 `[R]`） |

**预期零漂移点**（执行端须自证命令流逐字节相同）：暂停底板两腿 + 位图就绪时的暂停标题；倒计时九宫格底板（不改）+ 倒计时标题（E8）+ 倒计时叉（E9）；过关底板（不迁）+ 过关标题几何；全部位图按钮（暂停三钮 / 过关双钮）。

### 3.4 数值与色板真源

- 关闭叉：`DIALOG_CLOSE`（包 A）= `visual 44 / arm 11`；热区下限 `hitMin 56`（**本包不改热区**）。
- 标题字体 / 投影：`UI_FONT.detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW`（`dx 9 / dyDown 7 / blur 3 / alpha 0.8`）+ `palette.plateTitleInk`（包 A 单源，⛔ 视图内不得再写字面量）。
- 底板：`UI_CONTAINER.radiusPanel 24` / `shadowAlphaPanel 0.1`；位图 id：`MENU_TEXTURES.pauseBoard` / `MENU_TEXTURES.clearPanelBoard` / `TIMEOUT_TEXTURES.plaque`。
- 蒙版：**⛔ 本包不新增任何蒙版**。`pause` / `clear` / `fail` 已由 `phase-route-binder.ts` 的 `bitmapPhaseRoute` 声明 `scrimAlpha` + `scrimRgb`（T-1097 / T-1170）；`sprint-settle` / `finish` 为全矢量面板按绘制序自洽（不声明）。**购买确认**保留其 `drawModalFrame` 既有蒙版语义（`UI_SCRIM.canvas` + `UI_SCRIM.alpha`）⇒ 迁移后改由 `drawModalScrim` 显式发出（见 §5）。
- ⛔ 不新增裸 hex、⛔ 不新增未登记魔法数字、⛔ 不改 `systems-index.md §3` 任何冻结常量。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- （本包**无新增源文件**；如需新增定向测试文件，须先停下回报）

### 允许修改

- `games/beads/src/view/view-model.ts`
- `games/beads/src/view/timeout-view.ts`
- `games/beads/src/view/timeout-view-model.ts`（**仅限**为放弃确认双钮新增「按下态」与 `reduceMotion` 字段并在 `updateTimeoutViewModel` 内赋值；⛔ 不得改既有字段语义、⛔ 不得改任何几何 / 热区 / 文案、⛔ 不得改 `createTimeoutViewModel` 既有初值以外的行为；若发现 `snap` 无对应按下信息 ⇒ **立即停下回报**）
- `docs/architecture/ui-architecture-beads.md`（**仅** `§12` 追加视觉变更登记行；⛔ 不得改任何 `##` / `###` 标题行）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方 `tests/ui-golden-capture.ts` 重抓产物，⛔ 禁手改）
- `games/beads/cocos/assets/scripts/**`（**仅限** `pnpm run framework:sync` 镜像产物，⛔ 手改）
- 守卫测试（**仅当**断言需随迁移同步；⛔ 不得削弱既有断言）：
  - `games/beads/tests/pause-modal.test.ts`
  - `games/beads/tests/pause-settings.test.ts`
  - `games/beads/tests/clear-panel.test.ts`
  - `games/beads/tests/finish-panel.test.ts`
  - `games/beads/tests/fail-confirm.test.ts`
  - `games/beads/tests/revive.test.ts`
  - `games/beads/tests/timeout-view.test.ts`
  - `games/beads/tests/powerup-buy-confirm.test.ts`
  - `games/beads/tests/sprint.test.ts`
  - `games/beads/tests/sprint-settle.test.ts`
  - `games/beads/tests/confetti.test.ts`
  - `games/beads/tests/arc-chapter-finish.test.ts`
  - `games/beads/tests/result-panel.test.ts`
  - `games/beads/tests/ui-input-timing.test.ts`
  - `games/beads/tests/dialog-center.test.ts`
  - `games/beads/tests/modal-scrim-layer.test.ts`
  - `games/beads/tests/ui-warm-paper-tokens.test.ts`
  - `games/beads/tests/ui-golden.test.ts` / `ui-golden-scenes.ts`（**仅当**场景参数需同步；⛔ 不得改 11 态清单与 `TEN_UNITS`）
  - `games/beads/tests/bead-style-settings.test.ts`（**扩单 · 用户 2026-12-08 拍板**：scrim 消费点静态台账门随购买确认拆腿同步 `drawModalFrame` 1→0 / 纯遮罩 2→3 / frame 常 α 1→0，**消费点总数不变穷尽性保持**；⛔ 不得削弱其余断言）
  - `games/beads/src/config/copy-tokens.ts`（**扩单 · 用户 2026-12-08 拍板**：E4 版式风险闸实证原文案 64px 溢出 560 面板 ⇒ 定稿改短「花 {n} 豆再用？」；⛔ 仅该 token）
- `production/specs/beads-dialog-play-migrate/tasks.md`
- `production/specs/beads-dialog-play-migrate/checklist.md`

### 明确禁止触碰

- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/package.json` 及工作树存量 `.meta` 脏项（`D games/beads/cocos/assets/themes.meta`、`?? games/beads/cocos/assets/scripts/game/{config/tuning/dialog,view/dialog-shell}.ts.meta`——**均属存量只报不碰**，K-243 + L1）
- ⛔ `games/beads/src/config/tuning/dialog.ts` 与 `games/beads/src/view/dialog-shell.ts`（包 A 产物；**只消费**，发现契约缺口 ⇒ 停下回报）
- ⛔ `games/beads/src/view/{modal-frame,ui-theme,ui-widgets,meta-widgets,wood-controls,palette}.ts`
- ⛔ `games/beads/src/systems/{pause,fail,clear,finish,sprint-settle,buy-confirm}-panel.ts` 与**任何 `hit*` 函数**（⛔ 不改几何、不改热区）
- ⛔ `games/beads/src/ui/{phase-route-binder,ui-root,play-binding}.ts`（⛔ 不改路由、不改进出场接线）
- ⛔ `games/beads/src/view/{meta-level-detail-page,meta-settings-page,level-select-view,skins-content,signin-content,gallery-view,daily-challenge-view,rank-view}.ts`（菜单侧，归包 B `WXG-T-1208`）
- ⛔ `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`
- ⛔ `packages/framework/**`、`games/breakout/**`

## 5. Out of Scope（明确不做）

- ❌ **给静态卡加进出场**（过关 / 购买确认）—— 用户口径「只统一已有的」；本包**保留现状并在 §3.3 E10 显式登记**（⛔ 不静默保留）。
- ❌ **购买确认「内联蒙版」判例偏离收口**（`drawBuyConfirm` 不是路由 modal ⇒ 无法由路由声明 `scrimAlpha`/`scrimRgb`，违反 T-1029 / T-1097 口径）—— 根因是它由 `_pendingBuy` 状态驱动而非 Navigator 路由；收口需架构变更 ⇒ **只登记不改**（K-243）。迁移后**保留** `drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha)` 以维持视觉（⛔ 不得删，删了会失去蒙版）。
- ❌ **过关底板迁 `drawDialogPlate`** —— `drawClearPanel` 现状是**恒 `builder.blit`**（⛔ 无 `menuBitmapReady` 判断；缺图由宿主 `_bail` 嚷，K-108）；外壳位图腿要求 `menuBitmapReady` 才 blit、否则落纸面板 ⇒ 切换会**改变缺图宿主行为**（由「宿主报错」变为「静默纸面板」）。⛔ 本包**不迁过关底板**，只迁标题。
- ❌ **全通关面板底板** —— `drawFinishPanel` 本就**无面板底板**（只有遮罩 + 顶部三条色带 + 内容区陈列条 `drawPaperPanel`）；陈列条属**内容区**，⛔ 不迁。
- ❌ **倒计时 / 失败弹窗底板换件**（`TIMEOUT_TEXTURES.plaque` 九宫格 ⇒ `drawDialogPlate`）—— 九宫格切片（`PLAQUE_FX`）与整图 blit 不是同一渲染路径，切换属底板材质统一，归包 D；本包倒计时**只迁叉与标题**。
- ❌ 暂停三钮 / 倒计时 `drawTimeoutButton` / 过关位图双钮的按钮族统一 —— 它们**不是确认/取消对**，用户口径「只统一已有的、不强加」。
- ❌ 统一底板材质（纸面板 vs 木牌）、统一标题**填充色** —— 需美术裁定，归包 D
- ❌ 新增标题纹理字体资产（归包 D `WXG-T-1210`）
- ❌ 修改任何 `§3` 冻结常量、任何热区数值、任何 `hit*` 函数、任何进出场时长（`PANEL_IN_MS` / `PANEL_OUT_MS` / `PANEL_SCALE_FROM`）
- ❌ 新增金样本态（11 态与 `TEN_UNITS` 保持不变；**购买确认不在金样本覆盖内** ⇒ 靠 `powerup-buy-confirm.test.ts` 定向守）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 四件入口全量切换（正常主路径）
- **WHEN** 逐一触发对局侧 6 个弹窗（暂停 / 失败·倒计时 / 放弃确认 / 过关 / 全通关 / 冲刺结算 / 购买确认）
- **THEN** 底板 / 叉 / 标题 / 确认取消按钮按 §3.1 映射全部经包 A 入口；`view-model.ts` 与 `timeout-view.ts` 内 `drawCloseInset` / `drawModalPlate` / **弹窗底板用途**的 `drawPaperPanel` / 弹窗标题 `builder.text` **零残留**；⛔ 过关 `builder.blit(MENU_TEXTURES.clearPanelBoard, …)` **保留**（不迁，见 §5）、全通关陈列条 `drawPaperPanel` **保留**（属内容区）；⛔ 任何 `hit*` / layout 函数零改动（`git diff` 可证）；暂停三钮 / 倒计时按钮 / 过关位图双钮**未被改动**。

### Scenario 2: 零漂移点逐字节自证
- **WHEN** 对 §3.3 列出的预期零漂移点（暂停底板 + 标题、过关底板、倒计时底板、全部位图按钮、E9 关闭叉）比对迁移前后命令流
- **THEN** 逐字节相同；`scale === 1` 时 `frameFont` 返原引用（K-186）；E9 若实测有差异 ⇒ 补登记行。

### Scenario 3: 预期漂移逐条登记 + 版式风险闸（⛔ 不允许无登记差异）
- **WHEN** 对 E1–E14 逐条比对；**特别地**对 E4（购买确认 28px ⇒ 64px）、E2 / E3（40px ⇒ 64px）做 harness 截图对拍（`?hud=off`），并对 E12 / E13（双钮族换木面族）逐钮对拍
- **THEN** 每条差异均能在 `docs/architecture/ui-architecture-beads.md §12` 找到登记行；**若 64px 标题压住正文 / 按钮 / 溢出面板 ⇒ 立即停下回报**（⛔ 不得静默缩字号、⛔ 不得改面板尺寸、⛔ 不得改 `§3` 常量）；E8 / E9 实测若确有差异 ⇒ 补登记行。

### Scenario 4: 金样本 6 态官采重抓（K-246 / K-248 口径）
- **WHEN** 在**干净锚**（`git status` 无未提交改动；若与包 B 并行则**串行**）执行官方复取器：`WXG298_SOURCE_REV=<锚短号> node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts --dump`，再跑 `ui-golden.test.ts`；比较基线取**批首提交的父提交**里的夹具态
- **THEN** `play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish` 六态更新且**逐态差异已登记**；菜单侧 5 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）**sha 逐字节未漂移**（若包 B 已先行重抓，则以包 B 合入后的夹具为基线）；11 态与 `TEN_UNITS` 数量不变；⛔ 夹具非手改。

### Scenario 5: 命中与热区零改动（`§20-4`）
- **WHEN** 比对迁移前后 `pausePanelLayout` / `failPanelLayout` / `clearPanelLayout` / `finishPanelLayout` / `sprintSettleLayout` / `buyConfirmLayout` 与 `hitBuyConfirm` / `hitTimeoutDismiss` / `hitPausePanel` 等全部 `hit*` 输出
- **THEN** 全部**逐字节相同**；关闭叉热区仍 ≥ 56²；购买确认命中与绘制同源。

### Scenario 6: 边界 / 空状态 / 越界
- **WHEN** ① `snap.buyConfirmPrice <= 0`；② `sprintSettleVisible === false`；③ 过关 `snap.mode` 为 `zen` / `daily` / 普通 / 冲刺（标题文案四档）；④ 全通关 `snap.finishAllClear` 两档；⑤ 位图 resolver 全部报未就绪；⑥ 放弃确认子框叠在倒计时弹窗之上
- **THEN** ① 早退零命令；② 整屏不画；③④ 四档 / 两档文案均正确且标题投影一致；⑤ 全部走缺图腿（纸面板）且不抛错；⑥ 子框与主弹窗层序不变（容器内通道序 `blit < graphics < labels`）。

### Scenario 7: 异常 / 不兼容 + 变异自证（K-144）
- **WHEN** ① `drawDialogTitle` 收到联合类型外的 `titleKey`；② 依次施加变异 M1（把购买确认标题改回 `UI_FONT.label` 直绘）、M2（把放弃确认标题的 `shadow` 删掉）、M3（把冲刺结算底板改回手绘 rect）、M4（把倒计时叉改回 `drawCloseInset` 且传自定义 `arm`）
- **THEN** ① 落缺图腿不抛错；② M1–M4 **各自**至少让 1 条定向用例转红（含「零残留」静态门与金样本），还原后全绿。
