# 对话框统一样式模版 · 包 2：菜单侧 11 弹窗全量迁移 Spec

- **Feature**: `beads-dialog-template-menu`
- **Task ID**: `WXG-T-1220`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 2/3：菜单侧 11 弹窗全量迁移至 DialogTemplate + 公共纯几何下沉 + 菜单 Q 弹动效与统一深蓝灰动态遮罩；强前置依赖包 1A WXG-T-1217 与包 1B WXG-T-1218 已合入；包 3 = 对局侧 7 弹窗 + 回放结束卡迁移 + check:arch §20-1 收紧，待本包合入后单独立项）`
- **Base Commit**: `26c21ee5`（`26c21ee53fadf7e9e5794ddeb2b38563ecc26cf6`；⚠ 工作树预存多处未提交脏件：`games/breakout/cocos/**/*.meta`、`games/beads/package.json`、`games/beads/cocos/package.json`、`profiles/**`、`settings/**`、`games/beads/cocos/assets/scripts/game/view/dialog-template.ts.meta`，⛔ 严禁触碰或暂存，K-045/K-137/K-243）
- **Authoritative Sources**:
  - 模版契约正本：`production/specs/beads-dialog-template-kit/spec.md`（`WXG-T-1217`）、`production/specs/beads-dialog-template-preview/spec.md`（`WXG-T-1218`，短模版定稿 `549×404`、木面通用按钮对齐 Figma `434:45`）
  - 用户 2026-12-09 四项拍板（全选推荐项）：
    1. **按钮与尺寸**：核心特化大 CTA 留内容区（关卡详情「开始」326×154 留内容区，选关撤除底部重复 301×105 烘焙「关闭」钮），其余菜单弹窗底部操作钮全换模版通用木面钮行 `DIALOG_BUTTON_ROW`（高 76、热区 ≥88、1 钮 280 / 2 钮 216 距 24 / 3 钮 146 距 14）；
    2. **右上叉**：菜单侧全部 11 弹窗全开右上叉 44²（含**七日签到新增右上叉 + 牌外关闭**）；
    3. **动效与遮罩**：菜单侧全量接入 `DialogTemplate` 三档模版 + 暖杏金 `#F9D8A7` 标题 + Q 弹 `pop` 动效（补齐 `ModalLifecycle`）+ 路由统一深蓝灰遮罩 `rgb(42,46,67)` 0.5/0.3 动态渐变（好友榜菜单侧拆平级前置 `rank:scrim` 容器撤内联遮罩）；
    4. **拆包策略**：本包只做菜单侧 11 弹窗（与对局侧零重叠），合入后再开包 3。
  - `docs/architecture/control-manifest.md §0/§2/§3/§8/§20`、`docs/architecture/ui-architecture-beads.md §4/§12`（视觉变更登记）、`ADR-0033`（容器层序）、`ADR-0037`（逐容器单次 `clip` 禁叠套）
  - 命中教训：`K-045`/`K-046`/`K-052`/`K-082`/`K-110`/`K-137`/`K-144`/`K-167`/`K-186`/`K-241`/`K-243`/`K-246`/`K-248`/`K-253`/`K-256`

## 1. Why

包 1A/1B（`WXG-T-1217`/`1218`）已落地并定稿 `DialogTemplate` 三档统一样式模版，但菜单侧 11 个弹窗目前仍停留在旧 `DialogShell` 散装调用，存在四大不一致：
1. **标题色混乱**：9 个弹窗传 `palette.plateSubInk`（`#E8D098`），签到与好友榜传 `palette.woodText`（`#FFF6E8`），均未统一到模版暖杏金 `#F9D8A7`（`dialogTitleFill(palette)`）；
2. **高度与居中错位**：8 个长弹窗 `levelDetailPlate` 偏上 21px（非严格居中），`skinConfirmPlate` 漏叠 `dialogShiftY()`，签到标题顶距 74/底钮离底 28 与 `medium` 预设冲突；
3. **底部通用按钮不统一**：签到 213×60、展厅 280×88、纪念卡 156×88、每日 236×88、好友榜 240×88 距 29、装扮确认离底 42 且 `equip` 态留中间空槽、选关底部多出重复 301×105 烘焙「关闭」钮；
4. **遮罩与动效割裂**：菜单 10 路由遮罩仍用纯黑 `(0,0,0)` 且缺渐变，好友榜在菜单页内联 `drawModalScrim` 压暗木牌位图；仅选关有淡入淡出、其余 9 个菜单弹窗零 Q 弹进场动效。

本包把菜单侧全部 11 个弹窗一次性切换至 `drawDialogTemplate` + `computeDialogLayout` 唯一模版真源，彻底解决标题色、高度居中、通用按钮行、右上叉、路由遮罩与 Q 弹动效六大统一问题。

## 2. What Changes

- **纯几何下沉（零新增 `.ts` 文件、零新 `.meta`、零 L6 循环依赖）**：
  - `games/beads/src/config/tuning/dialog.ts`：迁入 `computeDialogLayout` / `resetDialogLayoutCache` / `hitTestDialogTemplate` 及只读几何类型（`DialogBox`/`DialogPoint`/`DialogButtonSlot`/`DialogLayout`/`DialogTemplateHit`），使 `systems/` 与 `view/` 共用同一份布局缓存单源；
  - `games/beads/src/view/dialog-template.ts`：改为从 `../config/tuning/dialog.js` 导入并原样 re-export 上述符号（对外签名 100% 兼容）。
- **动效与遮罩基建**：
  - `games/beads/src/systems/result-panel.ts`：`ResultPanelClock` 新增 `get phase(): ModalPhase`；
  - `games/beads/src/systems/rank-panel.ts`：`RankPanelView` 新增 `modalState: ModalPhase`；`rankPanelLayout` 切 `computeDialogLayout('tall', hasSettings ? 2 : 1, true)` 并随 `liveDesignHeight()` 失效；同步 `config/tuning/rank-panel.ts` 列表/空态卡高度适配 `tall` 内容区 `509×694`；
  - `games/beads/src/view/meta-types.ts`：`MetaViewData` 增可选 `modalState?: ModalPhase`、`modalProgress?: number`；`MetaAction` 增 `'close-signin'`、`'dismiss-signin'`；
  - `games/beads/src/ui/phase-route-binder.ts`：`PhasePageDrawers` 增可选 `modalScrimProgress?: () => number`；10 条菜单 modal 路由全部切 `dialogRouteScrim('normal' | 'light', drawers.modalScrimProgress)`；
  - `games/beads/src/game/beads-shell.ts`：以单一 `_menuModal = new ModalLifecycle()` 取代旧 `_pageFxDir`/`_pageFxT`，驱动全部 10 个菜单弹窗 200ms Q 弹弹入 + `levels` 150ms Q 弹弹出 + 遮罩同步渐变；接入 `close-signin`/`dismiss-signin`；`hitTestMeta` 透传 `skinConfirmMode`；
  - `games/beads/src/view/meta-view.ts`：`buildMetaModal` 撤外层 `setAlpha(pageFade)`（归 `drawDialogTemplate` 单源）；`MENU_PAGE` 为菜单侧好友榜发平级前置 `rank:scrim` 容器 + `rank` 容器（传 `inlineScrim = false`）。
- **菜单侧 11 弹窗全量迁移**：
  - `meta-layout.ts`、`skins-geometry.ts`、`config/tuning/{signin-panel,gallery,daily-challenge,rank-panel}.ts`、`meta-level-detail-page.ts`、`meta-settings-page.ts`、`settings-content.ts`、`level-select-view.ts`、`level-select-view-model.ts`、`skins-content.ts`、`signin-content.ts`、`gallery-view.ts`、`daily-challenge-view.ts`、`rank-view.ts` 全部切入 `drawDialogTemplate` 与 `computeDialogLayout`。
- **视觉登记、金样与镜像**：
  - `docs/architecture/ui-architecture-beads.md §12` 登记本包全部预期视觉统一项；
  - `games/beads/tests/ui-golden-scenes.ts`（`settings`/`signin` 推进至稳态）与官方脚本重抓 `wxg-t-298-ui-golden.json`（仅菜单侧 5 态更新，对局侧 6 态 sha 零漂移）；
  - `pnpm run framework:sync` 自动镜像至 `games/beads/cocos/assets/scripts/game/**`。

## 3. 接口、数据与数值契约

> ⛔ 新常量属表现层不进 `systems-index.md §3`（K-052）；色值仅引 `palette`/`wood-controls`/`tuning` 禁裸 hex/rgba（`§20-2`）；`view/` 下严禁 `phase`/`screen`/`overlay` 与 `===`/`!==` 组合（`§20-3`，`ModalPhase` 变量恒名 `modalState`）；热路径零分配、内容缩放一律经 `frameX/frameY/frameLen/frameFont`（K-186）。

### 3.1 菜单侧 11 弹窗模版映射表（逐项锁定）

| # | 弹窗 | `size` | 底部钮数 | `showClose` | 遮罩 | `contentFrame` | `clipContent` | 底部按钮规范（左 → 右） | 标题（缺省 `titleFill` = 暖杏金 `#F9D8A7`） |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 关卡详情 | `tall` | `0` | `true` | `normal` (0.5) | `false` | `true` | 内容区留专属「开始」326×154 贴 `content.y`（模版 0 钮） | `'levelDetail'` / `'关卡详情'` |
| 2 | 选关 | `tall` | `0` | `true` | `normal` (0.5) | `false` | `false`（含 `beginSegment('hud')`） | **撤除**底部重复 301×105 烘焙「关闭」钮 | `'levelSelect'` / `vm.title` |
| 3 | 设置 | `tall` | `0` | `true` | `light` (0.3) | `false` | `false`（滚动列表自 `clip`） | 列表内项保留 `drawSettingsWoodButton` | `'settings'` / `COPY_TOKENS.btn_settings_label` |
| 4 | 装扮馆 | `tall` | `0` | `true` | `normal` (0.5) | `false` | `true` | 2×2 卡片内钮属内容区 | `'skins'` / `SKINS_TITLE` |
| 5 | 装扮确认 | `medium` | `buy: 3` / `equip: 2` | `true` | `normal` (0.5) | `true` | `true` | `buy`: 取消(cancel)/试用1局/确认购买(confirm) (`146×76` 距 14)；`equip`: 取消(cancel)/确认穿戴(confirm) (`216×76` 距 24) | `isBuy ? 'skinConfirmBuy' : 'skinConfirmEquip'` |
| 6 | 体力不足 | `medium` | `2` | `true` | `normal` (0.5) | `true` | `true` | 知道了(cancel) / 领 N 体力·今日已领完(confirm) (`216×76` 距 24) | `'staminaEmpty'` / `'体力不足'` |
| 7 | 七日签到 | `medium` | `2` | **`true`（新增）** | `normal` (0.5) | `false` | `true` | 领取·今日已领(confirm) / 返回(cancel) (`216×76` 距 24) | `'signin'` / `SIGNIN_TITLE` |
| 8 | 拼豆展厅 | `tall` | `1` | `true` | `normal` (0.5) | `false` | `true` | 返回(cancel) (`280×76`)；`‹`/`›` 属内容区 | `'gallery'` / `GALLERY_TITLE` |
| 9 | 完成纪念卡 | `tall` | `3` | `true` | `normal` (0.5) | `false` | `true` | 返回(cancel) / 禅意重拼(confirm) / 分享海报(confirm) (`146×76` 距 14) | `'memorialCard'` / `GALLERY_CARD_TITLE` |
| 10 | 每日挑战 | `tall` | `2` | `true` | `normal` (0.5) | `false` | `true` | 今日好友榜(cancel) / 开始挑战·再刷高分(confirm) (`216×76` 距 24) | `'dailyChallenge'` / `DAILY_PAGE_TITLE` |
| 11 | 好友榜 | `tall` | `settings ? 2 : 1` | `true` | `normal` (0.5) | `false` | `true` | 1 钮：返回(cancel) (`280×76`)；2 钮：返回(cancel)/去设置开启(confirm) (`216×76` 距 24)；双 Tab 属内容区 | `'rank'` / `RANK_PANEL_TITLE` |

### 3.2 内容区精准防溢契约（全部锚定于 `layout.content`，零裁切溢出）

1. **底板单源居中**：`meta-layout.ts` 的 `levelDetailPlate()` 返回 `computeDialogLayout('tall', 0, true).plate`（`x=84.5, y=145+dialogShiftY(), 581×1044`）；`signinPlate()` 与 `skins-geometry.ts::skinConfirmPlate()` 返回 `computeDialogLayout('medium', 2, true).plate`（`x=100.5, y=374+dialogShiftY(), 549×586`）。
2. **关卡详情（`509×794`）**：内容带自顶而下落入 `content`——副标题中心 `content.y + content.h - 24`；「开始」大钮 `326×154` 底缘贴 `content.y`；橱窗 `469×580`（原 638 等比收窄留足顶副标与底大钮净距 ≥12px，珠面/星/难度/时长/说明行/道具行按橱窗相对偏移排布，零压字零越界），全部经 `frameX/frameY/frameLen/frameFont` 换算。
3. **选关（`509×794`）**：大关名/星进度置 `content` 顶部（`y = content.y + content.h - 32`），九宫格背板 `506×597` 与 3×3 格居中落于下方余域（`597 + 64 = 661 ≤ 794`）；撤除 `closeBtn` 绘制与热区；`LevelSelectViewModel` 增 `modalState`/`modalProgress`/`reduceMotion`，九格与 `hud` 段均经 `frameGeo` 换算。
4. **设置（`509×794`）**：`settingsContentViewport(plate)` 直接以 `computeDialogLayout('tall', 0, true).content` 为基准，顶部留 8px 呼吸、底部扣页脚「关于·版本」44px（启用 `studioEnabled` 时预留在线导入位）；`drawDialogTemplate` 传 `clipContent: false`（由滚动视窗单次 `builder.clip` 裁切，遵守 ADR-0037 禁叠套）。
5. **七日签到（`456×256`）**：`SIGNIN_GEO.cell.h` 由 `124` 调整为 `92`、`gapY` 为 `8`、`cellText` 为 `{ dayCyDown: 18, coinCyDown: 48, heartCyDown: 74 }`；自顶而下布局为：副标题行（高 28）+ 2 行 7 格（`92×2 + 8 = 192`）+ 提示行（高 32）= `252 ≤ 256`，零溢出零压字；格宽 `104`（4 格 452 ≤ 456）不变；新增 `close-signin`（`layout.closeHit!`）与 `dismiss-signin`（牌外四边带）。
6. **装扮确认（`456×256`）**：`metaLayout` / `hitTestMeta` 新增可选末参 `skinConfirmMode: 'buy' | 'equip' = 'buy'`（`beads-shell.ts` 透传 `this._viewData.skinConfirmMode`），`buy` 走 3 钮布局、`equip` 走 2 钮布局（零空槽、绘制与命中同源 §20-4）。
7. **拼豆展厅 / 纪念卡 / 每日挑战（`509×694`）**：所有内容元素相对 `computeDialogLayout('tall', N, true).content` 锚定（展厅 3×3 墙 + 头部读数/翻页 `≤677 ≤ 694`；纪念卡副标题+270²珠面+提示+4 材质 pill+`cardInfo` 高 `168` 总 `≤600 ≤ 694`；每日挑战日期+难度+224²珠面+7 日连胜+状态+提示 `≤560 ≤ 694`），底部按钮全部由 `drawDialogTemplate` 托管、热区直引 `layout.buttons[i].hit`。
8. **好友榜（`509×694`）**：`RANK_PANEL_GEO` 的 `list.h` / `card.h` 调整为 `500`（双 Tab 高 88 + 规则 3 行 78 + 列表/空态卡 500 + 间距 24 = `690 ≤ 694`）；`drawRankPanel(builder, palette, view, inlineScrim = true, reduceMotion = false)`——菜单侧 `meta-view.ts::MENU_PAGE` 先发平级前置 `rank:scrim` 容器（`DIALOG_SCRIM.rgb` × `DIALOG_SCRIM.alpha.normal * scrimAlphaMul`）再发 `rank` 容器并传 `inlineScrim = false`；对局侧 `view-model.ts` 保持零改动（沿用默认 `inlineScrim = true`，留包 3 统一迁路由）。

### 3.3 导出签名扩展（向后兼容）

- `games/beads/src/config/tuning/dialog.ts`：新增并导出 `DialogBox`、`DialogPoint`、`DialogButtonSlot`、`DialogLayout`、`DialogTemplateHit`、`computeDialogLayout`、`resetDialogLayoutCache`、`hitTestDialogTemplate`（`view/dialog-template.ts` 原样 re-export）。
- `games/beads/src/systems/result-panel.ts`：`ResultPanelClock` 新增 `get phase(): ModalPhase`。
- `games/beads/src/systems/rank-panel.ts`：`RankPanelView` 新增 `readonly modalState: ModalPhase`（`CLOSED_RANK_VIEW.modalState = 'closed'`）。
- `games/beads/src/view/meta-types.ts`：`MetaViewData` 新增 `readonly modalState?: ModalPhase`、`readonly modalProgress?: number`；`MetaAction` 新增 `'close-signin' | 'dismiss-signin'`。
- `games/beads/src/view/meta-layout.ts`：`metaLayout(overlay, rows?, anchors?, includeDebug?, skinConfirmMode?)` 与 `hitTestMeta(overlay, x, y, anchors?, settingsScroll?, includeDebug?, skinConfirmMode?)`（新增末参均有默认值，旧调用零破坏）。
- `games/beads/src/ui/phase-route-binder.ts`：`PhasePageDrawers` 新增可选 `modalScrimProgress?: () => number`。
- `games/beads/src/view/rank-view.ts`：`drawRankPanel(builder, palette, view, inlineScrim = true, reduceMotion = false)`。

### 3.4 动效与热路径零分配契约

- `BeadsShell` 持单个 `private readonly _menuModal = new ModalLifecycle()` + 复用写槽 `_menuMotionBuf: MutableDialogMotionSample`：
  - 打开任一菜单弹窗：`_menuModal.reset(); _menuModal.open(this.play.reduceMotion ? 0 : DIALOG_MOTION.enterMs);`
  - 关闭 `levels`：`_closingLevels = true; _menuModal.close(this.play.reduceMotion ? 0 : DIALOG_MOTION.exitMs);`（`reduceMotion` 同帧离页，非 `reduceMotion` 在 `_menuModal.phase === 'closed'` 帧调 `_phase.close()` + `_emitOverlay(false)`）；
  - 关闭其余 9 个菜单弹窗：同步 `_phase.close()` + `_emitOverlay(false)` + `_menuModal.reset()`（保持既有 20+ 业务单测同步关闭契约零回归）；
  - 测试后门绕过开窗（`overlay !== 'none' && _menuModal.phase === 'closed'`）：自动投影 `modalState = 'open', modalProgress = 1`、遮罩乘子恒 `1`。
- 所有弹窗视图绘制热路径复用模块级按钮数组缓冲（`Mutable<DialogButtonSpec>[]`，每帧就地覆写字段、零 `new`/`.map`/`.filter`）与预缓存布局对象。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- （本包**无新增生产源文件**，零新增 `.ts.meta` 风险；允许新增 1 份定向回归测试文件：`games/beads/tests/dialog-template-menu.test.ts`）

### 允许修改
- `games/beads/src/config/tuning/dialog.ts`
- `games/beads/src/config/tuning/signin-panel.ts`
- `games/beads/src/config/tuning/gallery.ts`
- `games/beads/src/config/tuning/daily-challenge.ts`
- `games/beads/src/config/tuning/rank-panel.ts`
- `games/beads/src/config/tuning/level-detail.ts`（仅当需补橱窗适配常量；⛔ 不删既有导出字段）
- `games/beads/src/systems/result-panel.ts`
- `games/beads/src/systems/rank-panel.ts`
- `games/beads/src/ui/phase-route-binder.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/view/dialog-template.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-view.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/meta-level-detail-page.ts`
- `games/beads/src/view/meta-settings-page.ts`
- `games/beads/src/view/settings-content.ts`
- `games/beads/src/view/level-select-view.ts`
- `games/beads/src/view/level-select-view-model.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/view/skins-geometry.ts`
- `games/beads/src/view/signin-content.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/daily-challenge-view.ts`
- `games/beads/src/view/rank-view.ts`
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 追加视觉变更登记行；⛔ 不得改任何 `##`/`###` 标题行）
- `games/beads/cocos/assets/scripts/game/**`（仅 `pnpm run framework:sync` 自动镜像产物，⛔ 手改）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅官方 `ui-golden-capture.ts` 重抓产物，⛔ 手改）
- `games/beads/tests/ui-golden-scenes.ts`（仅给 `settings`/`signin` 场景补 `advance` 推进至稳态；⛔ 不改 11 态清单与 `TEN_UNITS`）
- 关联测试同步（仅同步已变更的坐标/色值/按钮尺寸/遮罩色/动效曲线断言，⛔ 削弱语义覆盖）：
  - `games/beads/tests/{dialog-center,modal-scrim-layer,dialog-template,dialog-shell,beads-shell,phase-route-binder,ui-input-timing,ui-warm-paper-tokens,ui-golden,architecture-features}.test.ts`
  - `games/beads/tests/{meta-level-detail,level-detail-showcase,arc-level-select-page,arc-level-select,level-select-view-model,settings-content,skin-system,signin-content,gallery,poster-share,zen-mode,daily-challenge,rank-panel,meta-menu-wall,menu-plate-title,positive-iaa,bead-style-settings,bead-style-pool,arc-stamina-refill,p3-pressed-shelf}.test.ts`
- `production/specs/beads-dialog-template-menu/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）及工作树全部预存脏件（`games/breakout/**`、`games/beads/package.json`、`games/beads/cocos/package.json`、`profiles/**`、`settings/**`、`dialog-template.ts.meta`，K-045/K-137/K-243）
- ⛔ 对局侧与回放侧任何弹窗文件：`games/beads/src/view/{view-model,timeout-view,timeout-view-model,replay-page}.ts`、`games/beads/src/systems/{pause,fail,clear,finish,sprint-settle,buy-confirm}-panel.ts`（归包 3）
- ⛔ `tools/scripts/check-architecture.mjs`（§20-1 收紧归包 3 全部迁移完成后）
- ⛔ `packages/framework/**`、`games/beads/design/gdd/systems-index.md`、任何新图片/字体资产

## 5. Out of Scope（明确不做）

- ❌ 对局侧 7 弹窗（暂停 / 过关 / 时间到 / 放弃确认 / 购买确认 / 冲刺结算 / 全通关）与回放结束卡迁移（归包 3）
- ❌ 对局侧 `view-model.ts:184` 的好友榜独立路由化与移除 `drawRankPanel` `inlineScrim` 兼容参数（归包 3）
- ❌ 收紧 `check-architecture.mjs §20-1` 强制 `drawDialogTemplate`（归包 3 收口）
- ❌ 新增或修改任何纹理图片资产、改动 `systems-index.md §3` 冻结常量

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 菜单侧 11 弹窗全量切入 `DialogTemplate`（正常主路径）
- **WHEN** 逐一打开菜单侧全部 11 个弹窗（关卡详情 / 选关 / 设置 / 装扮馆 / 装扮确认 buy & equip / 体力不足 / 七日签到 / 拼豆展厅 / 完成纪念卡 / 每日挑战 / 好友榜单钮 & 双钮）
- **THEN** 全部 11 弹窗均经 `drawDialogTemplate` 渲染；标题字色全部为暖杏金 `#F9D8A7`（`palette.clearTitleInk`）且 64px 带投影；底板严格居中（`tall` `581×1044` / `medium` `549×586`）并随高屏 `dialogShiftY()` 对齐 `liveDesignHeight()/2`；底部按钮行严格满足 `DIALOG_BUTTON_ROW`（高 76、热区高 88、1/2/3 钮宽 280/216/146）；选关底部重复「关闭」钮彻底移除；七日签到具备右上叉 44² 与牌外关闭；11 个视图文件中零残留直接调用 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`。

### Scenario 2: 绘制与命中同源（§20-4）与高屏自适应
- **WHEN** 在 `750×1334` 基准屏与 `750×1625` 高屏（畅享 90 Pro Max 档）分别点击每个菜单弹窗的右上叉、底部 1/2/3 按钮与牌外遮罩区
- **THEN** 所有命中坐标 100% 与 `computeDialogLayout` 缓存产出重合；七日签到点右上叉（`close-signin`）或牌外（`dismiss-signin`）正确关闭弹窗；`skin-confirm` 在 `equip` 态点击 2 钮槽正确响应且原 3 钮中槽无幽灵热区，在 `buy` 态 3 钮互不重叠。

### Scenario 3: Q 弹动效、K-186 整体缩放与统一深蓝灰渐变遮罩
- **WHEN** 打开任意菜单弹窗并在 `t = 0.5`（100ms）采样帧、在 `t = 1`（200ms+）采样稳态帧，以及在 `reduceMotion = true` 下打开
- **THEN** 10 条菜单路由遮罩色统一为深蓝灰 `rgb(42,46,67)`（`settings` 0.3 / 其余 0.5），在入场中途按 `scrimAlphaMul` 动态渐变且归属平级前置 `{name}:scrim` 容器；好友榜菜单侧遮罩归属平级前置 `rank:scrim` 容器（零内联遮罩）；入场中途 `scale` 过冲且全内容经 `frame*` 同比缩放（K-186）；`reduceMotion = true` 时 `scale === 1` 零缩放；`checkUiContainerOrder` 零报错（含 `levels` `beginSegment` 与 `settings` 滚动 `clip`）。

### Scenario 4: 边界 / 空状态 / 叠层与异常态
- **WHEN** ① `level-detail` `detailLevel === undefined`；② `daily` `data.daily === null`；③ `rank` `view.visible === false`；④ 叠层 `levels → level-detail → stamina-empty`、`skins → skin-confirm`、`gallery → gallery-card`；⑤ 测试后门绕过 `tapMeta` 直接 `_phase.openModal('signin')`；⑥ `settings` 滚动与拖拽
- **THEN** ①② 正常早退或安全渲染壳层不抛错；③ 零命令零 `rank:scrim` 容器；④ 仅栈顶弹窗渲染且关闭上层正确回到下层；⑤ 未触发 `_menuModal.open` 时自动按 `'open' / 1` 稳态渲染（不画空）；⑥ 设置滚动裁切零叠套、`hitTestMeta` 准确扣除 `settingsScroll`。

### Scenario 5: 金样本官采重抓与对局侧零回归
- **WHEN** 在干净状态用官方脚本 `ui-golden-capture.ts --dump` 重抓金样本，再运行 `ui-golden.test.ts` 与 `framework:sync:check`、`pnpm run verify`
- **THEN** 仅菜单侧 4 弹窗态（`level-select` / `level-select-mid` / `settings` / `signin`）更新且全部视觉变更登记进 `ui-architecture-beads.md §12`；`main-menu` 与对局侧 6 态（`play`/`pause`/`clear`/`fail`/`sprint-settle`/`finish`）**sha 逐字节零漂移**；`framework:sync:check` 与 `verify` 全绿。
