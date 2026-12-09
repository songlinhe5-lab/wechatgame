# Tasks: 对话框统一样式模版 · 包 2（菜单侧 11 弹窗全量迁移）

> 关联 Spec：`production/specs/beads-dialog-template-menu/spec.md` ｜ Task ID：`WXG-T-1220`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-template-menu/`：
1. 完整阅读 `production/specs/beads-dialog-template-menu/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（尤其 K-045/K-186/K-243/K-246/K-248）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、L6、§20、热路径零分配、色值进 palette、禁碰工作树预存脏件）；不得触碰 `§5 Out of Scope`（对局侧 7 弹窗归包 3）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync`、`pnpm run framework:sync:check`、官方重抓金样、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 纯几何下沉至 `config/tuning/dialog.ts` + 动效与路由遮罩基建
  - [x] SubTask 1.1: 纯几何下沉（零新增 `.ts` 文件、零 L6 反向依赖）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/view/dialog-template.ts`
    - **具体改法**：将 `DialogBox` / `DialogPoint` / `DialogButtonSlot` / `DialogLayout` / `DialogTemplateHit`、`computeDialogLayout`、`resetDialogLayoutCache`、`hitTestDialogTemplate` 迁入 `config/tuning/dialog.ts`（依赖 `./layout.js` 与 `./board.js`，零 `view/` 依赖）；`view/dialog-template.ts` 改为 import 并原样 re-export 上述全部符号。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts`
  - [x] SubTask 1.2: 暴露 `ResultPanelClock.phase`、扩展 `MetaViewData`/`MetaAction` 与统一菜单路由遮罩
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/systems/result-panel.ts`、`games/beads/src/view/meta-types.ts`、`games/beads/src/ui/phase-route-binder.ts`、`games/beads/src/game/beads-shell.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：① `ResultPanelClock` 增 `get phase(): ModalPhase`；② `MetaViewData` 增 `modalState?: ModalPhase`、`modalProgress?: number`，`MetaAction` 增 `'close-signin' | 'dismiss-signin'`；③ `PhasePageDrawers` 增可选 `modalScrimProgress?: () => number`，10 条菜单 modal 路由改走 `dialogRouteScrim('normal' | 'light', drawers.modalScrimProgress)`；④ `BeadsShell` 用 `_menuModal = new ModalLifecycle()` 取代 `_pageFxDir`/`_pageFxT`（10 弹窗打开播 200ms 弹入、`levels` 关闭播 150ms 弹出、其余 9 弹窗同步出栈、后门直压栈回退 `'open'/1`），接线 `close-signin`/`dismiss-signin` 与 `skinConfirmMode` 透传；⑤ `meta-view.ts::buildMetaModal` 撤外层 `setAlpha(pageFade)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/phase-route-binder.test.ts tests/modal-scrim-layer.test.ts`

- [x] Task 2: 菜单长模版 4 个核心弹窗迁移（`level-detail` / `levels` / `settings` / `skins`）
  <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
  - [x] SubTask 2.1: 统一 `meta-layout.ts` 基准底板单源并迁移 `skins` 与 `settings`
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/skins-content.ts`、`games/beads/src/view/skins-geometry.ts`、`games/beads/src/view/meta-settings-page.ts`、`games/beads/src/view/settings-content.ts`
    - **具体改法**：① `levelDetailPlate()` 直接返回 `computeDialogLayout('tall', 0, true).plate`；`skinsLayout`/`settingsLayout` 的叉与牌外关闭直接读 `computeDialogLayout('tall', 0, true)`；② `drawSkinsPage` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: true`），卡片经 `frameGeo` 换算；③ `drawSettingsPage` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: false`），`settingsContentViewport` 从 `content` 派生（扣页脚/调试钮），列表项保持 `drawSettingsWoodButton` 且随 `frameGeo` 换算。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/settings-content.test.ts tests/skin-system.test.ts`
  - [x] SubTask 2.2: 迁移 `level-detail` 与 `levels`（撤选关底部重复关闭钮）
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/config/tuning/level-detail.ts`、`games/beads/src/view/level-select-view.ts`、`games/beads/src/view/level-select-view-model.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：① `drawLevelDetailPage` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: true`），全部内容带（副标/橱窗/珠面/星/难度/时长/说明/道具/开始大钮）落入 `509×794` 并经 `frameGeo` 换算，`levelDetailLayout` 同步命中；② `drawLevelsView` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: false` 以兼容 `beginSegment('hud')`），**撤除**底部 301×105 烘焙「关闭」钮与对应热区，九宫格与 `hud` 段经 `frameGeo` 换算，`LevelSelectViewModel` 投影 `modalState`/`modalProgress`/`reduceMotion`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/level-detail-showcase.test.ts tests/arc-level-select-page.test.ts tests/level-select-view-model.test.ts`

- [x] Task 3: 菜单中模版 3 弹窗迁移（`skin-confirm` / `stamina-empty` / `signin`）
  <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
  - [x] SubTask 3.1: 迁移 `skin-confirm`（动态 2/3 钮）与 `stamina-empty`（2 钮）
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/view/skins-content.ts`、`games/beads/src/view/skins-geometry.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：`skinConfirmPlate()` 直接返回 `computeDialogLayout('medium', 2, true).plate`（补齐 `dialogShiftY()`）；移除旧私有 `drawWoodConfirmShell`；`drawSkinConfirmPage` 切 `drawDialogTemplate`（`medium`, `isBuy ? 3 : 2` 钮, `contentFrame: true`），复用模块级按钮槽零分配；`metaLayout`/`hitTestMeta` 支持可选末参 `skinConfirmMode` 使 `equip` 态命中 2 钮槽、`buy` 态命中 3 钮槽；`drawStaminaEmptyPage` 切 `drawDialogTemplate`（`medium`, 2 钮, `contentFrame: true`），底部双钮热区直引 `layout.buttons[i].hit`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skin-system.test.ts tests/positive-iaa.test.ts tests/arc-stamina-refill.test.ts`
  - [x] SubTask 3.2: 迁移 `signin`（`medium` 2 钮 + 新增右上叉 + 7 格高 92 适配 `456×256`）
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/config/tuning/signin-panel.ts`、`games/beads/src/view/signin-content.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：`signinPlate()` 改返回 `computeDialogLayout('medium', 2, true).plate`；调整 `SIGNIN_GEO.cell.h = 92` / `gapY = 8` / `cellText` 使副标题 + 7 格 + 提示严丝合缝落入 `456×256`；`drawSigninPage` 切 `drawDialogTemplate`（`medium`, 2 钮, `showClose: true`, `contentFrame: false`, `clipContent: true`），格与文字经 `frameGeo` 换算；`signinLayout` 增加 `close-signin`（`layout.closeHit!`）与 `dismiss-signin`（牌外四边带），底部「领取/返回」热区直引 `layout.buttons[0/1].hit`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/signin-content.test.ts`

- [x] Task 4: 菜单其余长模版 4 弹窗迁移（`gallery` / `gallery-card` / `daily` / `rank`）
  - [x] SubTask 4.1: 迁移 `gallery`（1 钮）、`gallery-card`（3 钮）与 `daily`（2 钮）
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/config/tuning/gallery.ts`、`games/beads/src/config/tuning/daily-challenge.ts`、`games/beads/src/view/gallery-view.ts`、`games/beads/src/view/daily-challenge-view.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：三页全部切 `drawDialogTemplate`（`tall`, 分别 1/3/2 钮, `clipContent: true`），底部按钮交模版托管、标题默认暖杏金、全部内容相对 `layout.content`（`509×694`）排布并经 `frameGeo` 换算；`galleryLayout`/`galleryCardLayout`/`dailyLayout` 同步消费 `computeDialogLayout` 按钮/叉/牌外热区。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/poster-share.test.ts tests/zen-mode.test.ts tests/daily-challenge.test.ts`
  - [x] SubTask 4.2: 迁移 `rank`（1/2 钮 + 菜单侧平级前置 `rank:scrim` 容器）
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/systems/rank-panel.ts`、`games/beads/src/view/rank-view.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：① `RANK_PANEL_GEO` 收敛 `list.h = 500` / `card.h = 500` 适配 `tall` 内容区 `509×694`；② `rankPanelLayout` 改读 `computeDialogLayout('tall', hasSettings ? 2 : 1, true)` 并随 `liveDesignHeight()` 失效，`RankPanel.view()` 填充 `modalState = this._clock.phase`；③ `drawRankPanel(builder, palette, view, inlineScrim = true, reduceMotion = false)` 切 `drawDialogTemplate`（`tall`, `view.settings ? 2 : 1` 钮, `clipContent: true`），叉与内容均随 `frameGeo` 同比缩放；④ `meta-view.ts::MENU_PAGE` 先发平级前置 `rank:scrim` 容器（`DIALOG_SCRIM.rgb` × 动态 `scrimAlphaMul`），再发 `rank` 容器并调 `drawRankPanel(..., false, data.reduceMotion)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts tests/dialog-center.test.ts`

- [x] Task 5: 定向测试补齐、视觉变更登记、金样官采、镜像同步与全量自验
  - [x] SubTask 5.1: 新增统一回归单测 `dialog-template-menu.test.ts` 并同步既有单测
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`games/beads/tests/dialog-template-menu.test.ts` 及 `spec.md §4` 关联测试文件
    - **具体改法**：① 覆盖 `spec.md §6` 全部 5 个 Scenario（11 弹窗暖杏金标题/居中/高屏对齐/按钮行 76 高/选关撤底钮/签到右上叉与牌外关闭/`skin-confirm` 2/3 钮切换/Q 弹缩放/深蓝灰渐变遮罩/好友榜前置 `rank:scrim` 容器/静息回退/源码零残留直接调用 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`）；② 同步既有测试中的旧坐标/旧色值/旧遮罩色断言（⛔ 不得削弱语义覆盖）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-menu.test.ts tests/dialog-center.test.ts tests/modal-scrim-layer.test.ts tests/beads-shell.test.ts`
  - [x] SubTask 5.2: 登记 `ui-architecture-beads.md §12`、官采金样本（仅菜单 4 弹窗态变更）、镜像同步与全量门禁
    <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/ui-golden-scenes.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：① 在 `ui-architecture-beads.md §12` 追加 `WXG-T-1220` 视觉变更登记行；② 给 `ui-golden-scenes.ts` 的 `settings`/`signin` 补 `advance(shell, PANEL_IN_MS / 1000 + UI_GOLDEN_STEP)`；③ 运行 `pnpm run framework:sync`；④ 用官方复取器 `ui-golden-capture.ts --dump` 重抓金样本，核对 `main-menu` 与对局 6 态 sha 零漂移；⑤ 跑全量门禁并更新 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2, Task 3, Task 4 depend on Task 1
- Task 5 depends on Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P0]** `games/beads/src/game/beads-shell.ts:108` — 违反 `L6-direction`（`game → view` 运行时依赖 `sampleDialogMotion`），导致 `pnpm run check:arch` 与 `pnpm run verify` 均 FAIL（exit 1）
  - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/view/dialog-template.ts`、`games/beads/src/game/beads-shell.ts`（+ `pnpm run framework:sync` 镜像）
  - **修改要求**：将纯数学动效采样函数与类型（`DialogMotionSample`、`MutableDialogMotionSample`、`DIALOG_MOTION_IDLE`、`sampleDialogMotion`；只依赖 `@wxgame/framework` 的 `Easings`、`ModalPhase` 与 `DIALOG_MOTION`，零渲染/palette 依赖）下沉至 `games/beads/src/config/tuning/dialog.ts`；`games/beads/src/view/dialog-template.ts` 改为 import 并原样 re-export 上述全部符号（保持对外契约 100% 兼容）；`games/beads/src/game/beads-shell.ts:108` 改从 `../config/tuning/dialog.js` 导入。⛔ 禁止在 `tools/scripts/check-architecture.mjs` 新增例外。
  - **验证命令**：`pnpm run check:arch && pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts tests/beads-shell.test.ts`
  - **执行批注（6679f5f3）**：① 下沉范围含私有腿 `MOTION_ZERO` / `clampUnit`（全仓仅 `sampleDialogMotion` 消费，随函数同迁 ⇒ 零重复实现）；② `view/dialog-template.ts` 顶部 `export { sampleDialogMotion } from` + `export { DIALOG_MOTION_IDLE } from` + `export type { DialogMotionSample, MutableDialogMotionSample } from`，对外契约 100% 兼容（`tests/dialog-template.test.ts` 仍从 view 导入并通过）；③ `MOTION_ZERO` 在 view 侧降为模块级 `const = sampleDialogMotion('closed', 0, false)` ⇒ 取同一冻结对象引用，`motion === 'none'` 腿仍零分配短路；④ `beads-shell.ts` 两行导入并为 tuning 单行；⑤ 连带处置：`tests/dialog-template.test.ts` 「布局/命中产物恒冻结」静态门原断言 `SRC()`（view）含 `Object.freeze`，冻结腿下移后合法转红 ⇒ 新增 `TUNING_SRC()` 改读单源 + 追加「view 仍从 tuning re-export」断言（⛔ 非削弱，反而多一条守约）；⑥ `check:arch` 现 OK（0 violation，仅 L1 编辑器产物 WARN），未碰 `check-architecture.mjs`；⑦ 验证：64/64 绿。

- [x] `T-Fix-02` **[P1]** `games/beads/src/view/level-select-view.ts:72-86` — 热路径每帧新建临时 `cells = []` 数组（违反 `control-manifest §2` 与 `spec.md §3.4` 热路径零分配红线）
  - **目标文件**：`games/beads/src/view/level-select-view.ts`
  - **修改要求**：移除 `drawLevelsContentLeg` 内的 `const cells: readonly CellLike[] = []` 每帧新建与 `push`；改为复用模块级 `_animCells[9]`（当 `scaled` 时原地写入 `_animCells[i]`），绘制循环直接按 `const cell = scaled ? _animCells[i]! : vm.cells[i]!` 索引读取，彻底实现帧内零数组分配。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/arc-level-select-page.test.ts tests/level-select-view-model.test.ts`
  - **执行批注（6679f5f3）**：写入循环改为 `if (scaled) { … }` 整段跳过（静息帧连循环都不进）；三处读取（背板 blit / 图案腿 / 'hud' 饰层腿）统一 `const cell = scaled ? _animCells[i]! : vm.cells[i]!`，循环上界由 `cells.length` 改 `vm.cellCount`（⛔ 不把预分配的 9 格陈旧项画出来，口径同 `level-select-view-model.ts:44`）。验证：36/36 绿。

- [x] `T-Fix-03` **[P1]** `games/beads/src/view/meta-layout.ts:240,283,307,321,409` — 高屏机（`liveDesignHeight() = 1625`）牌外顶部关闭带（`dismissBand`）使用静态 `DESIGN_H - plate.y - plate.h` 算出负高度 `-1`，导致高屏点木牌上方空白无法关闭弹窗（违反 `spec.md §6 Scenario 2`）
  - **目标文件**：`games/beads/src/view/meta-layout.ts`
  - **修改要求**：① `dismissBand` 顶部带高度改为 `Math.max(0, liveDesignHeight() - plate.y - plate.h)`；② 将 `levelsLayout`、`settingsLayout`、`skinsLayout`、`levelDetailLayout`（以及 Task 4 的 `gallery`、`gallery-card`、`daily`）中 4 处手写四边带全部收拢为复用 `dismissBand(plate, 'dismiss-*')`；③ 在 Task 5.1 的 `dialog-template-menu.test.ts` 中新增 `750×1625` 高屏点木牌上方空白命中 `dismiss-*` 的回归断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-center.test.ts tests/settings-content.test.ts tests/meta-level-detail.test.ts`
  - **执行批注（6679f5f3）**：① 顶部带高 = `Math.max(0, liveDesignHeight() - plate.y - plate.h)`，余三带不变；② 实际收拢 **7 处** 手写副本（`levelsLayout` / `settingsLayout` / `skinsLayout` / `levelDetailLayout` + 队列点名归 Task 4 的 `galleryLayout` / `galleryCardLayout` / `dailyLayout`，同文件同风险顺手收拢，未扩白名单）；③ 缓存安全：带高在 layout 构造期求值，而 layout 缓存键含按 `liveDesignHeight()` 派生的 `MenuAnchors`，且入口先调 `syncDesignHeightCache()` ⇒ 无陈旧高屏带；④ 验证：30 passed / 1 failed —— 唯一红为 `dialog-center` 的 `rank:scrim` 容器计数（既存基线红，归 SubTask 4.2，非本批引入）；⑤ 高屏 `750×1625` 点牌上方命中 `dismiss-*` 的回归断言按队列 ③ 落 SubTask 5.1（届时一并做变异自证）。

- [x] `T-Fix-04` **[P1]** `games/beads/src/view/meta-level-detail-page.ts:232` & `games/beads/src/view/signin-content.ts:174-183` — 缩放动画期漏过 `frameFont` / `frameLen`（K-186 缺口）
  - **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/view/signin-content.ts`
  - **修改要求**：① `meta-level-detail-page.ts:232` 缺图回退 `drawButton` 的圆角 `14` 与字体 `UI_FONT.button` 改为 `frameLen(geo, 14)` 与 `frameFont(geo, UI_FONT.button)`（顺手将 `:141/:149` 难度/时长 x 锚改为相对 `band.cx` 偏移以随牌严格居中）；② `signin-content.ts:170-183` 签到格 `today` 高亮与 `claimed` 深色罩的 `lineWidth: 2.5` 与 `radius: UI_CONTAINER.radiusCard` 改为 `frameLen(geo, ...)`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/signin-content.test.ts`
  - **执行批注（6679f5f3）**：① 缺图腿 `drawButton` 圆角 `14` → `frameLen(geo, 14)`、`UI_FONT.button` → `frameFont(geo, UI_FONT.button)`；② 难度 / 时长 x 锚改为模块级 `DIFFICULTY_DX = GEO.difficulty.x - DESIGN_W / 2`、`TIME_DX = GEO.time.x - DESIGN_W / 2`，落位 = `frameX(geo, band.cx + *_DX)`（⛔ 用帧内箭头函数 `infoX` —— 那会在内容腿里每帧造闭包，与本包热路径零分配红线相冲）；③ 签到 `today` 高亮的 `lineWidth 2.5` 与两处 `radius: UI_CONTAINER.radiusCard` 全过 `frameLen`。验证：18/18 绿。

- [x] `T-Fix-05` **[P0]** `production/specs/beads-dialog-template-menu/tasks.md` — 完成未执行的 Task 4（`gallery`/`gallery-card`/`daily`/`rank`）与 Task 5（`dialog-template-menu.test.ts` + §12 登记 + 官方金样重抓 + `verify` 全绿）
  <!-- 执行批注已外移至 `production/TASKS-DETAIL.md §WXG-T-1220`「执行批注集」 -->
  - **目标文件**：`spec.md §4` 对应 Task 4 & Task 5 目标文件
  - **修改要求**：优先完成 `T-Fix-01..04` 后，继续按顺序完成 Task 4 与 Task 5 全部子项并勾选 `tasks.md` / `checklist.md`。⚠ **金样重抓污染防线（K-045/K-246/K-248）**：当前工作树存在非本单预存脏件 `games/beads/src/view/wood-controls.ts`（渐变上下颠倒返工，已导致 `sprint-settle`/`finish` 金样偏移）与 `rank-view.ts`（双 Tab 改纸 chip），**Task 5.2 重抓金样必须在干净隔离 worktree（从已提交 HEAD 迁出，避免带入工作树未提交 `wood-controls.ts`）或确认 `main-menu` 与对局侧 6 态 sha 逐字节零漂移后落盘**；Task 4.2 迁移 `rank-view.ts` 时若需吸收用户未提交的「双 Tab 改纸 chip」意图，请先核实再落盘或回报拍板，⛔ 禁止无说明覆盖用户工作树脏改。
  - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-menu.test.ts tests/ui-golden.test.ts && pnpm run verify`
