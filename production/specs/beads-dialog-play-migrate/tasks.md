# Tasks: 对话框外壳统一 · 包 C（对局侧 6 弹窗迁移）

> 关联 Spec：`production/specs/beads-dialog-play-migrate/spec.md` ｜ Task ID：`WXG-T-1209`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-play-migrate/`：
1. ⚠ 开工前置：先同步最新 `develop`（包 B `WXG-T-1208` 已一轮盲审 PASS 并完成金样本官采 `02d49895`，本单 `Base Commit = 02d49895`，可直接以最新 `HEAD` 开工）；`git log --grep="WXG-T-1207" --oneline -3` 必须能看到包 A 施工 `ee3a9107` / 盲审收口 `7d95bdbc`，且 `games/beads/src/view/dialog-shell.ts` 与 `games/beads/src/config/tuning/dialog.ts` 已存在、导出与包 A `spec.md §3.2` 一致。⛔ 包 A 未合入时立即停下回报，不得自行创建入口。
2. 完整阅读 `production/specs/beads-dialog-play-migrate/spec.md`、`tasks.md`、`checklist.md` 与包 A 的 `production/specs/beads-dialog-shell-kit/spec.md`，及 Spec 列出的权威来源与 `K-0NN` 教训（K-046 / K-052 / K-053 / K-082 / K-110 / K-144 / K-167 / K-186 / K-243 / K-246 / K-248）。
3. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
4. 严守 `spec.md §4` 白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
5. ⛔ 四条硬红线：① **不改任何 `hit*` 函数与 layout 几何 / 热区数值**（`§20-4`）；② **不改** `dialog-shell.ts` / `tuning/dialog.ts`（只消费，发现契约缺口停下回报）；③ **不改** `games/beads/package.json` 及工作树存量 `.meta` 脏项（`themes.meta`、`dialog.ts.meta`、`dialog-shell.ts.meta`，只报不碰，K-243 + L1；建议用隔离工作树施工以保金样本重抓干净锚）；④ **过关底板不迁**（保留恒 `builder.blit`，理由见 `spec.md §5`）、**全通关无面板底板可迁**、**倒计时九宫格底板不换**。金样本**只能**由官方 `tests/ui-golden-capture.ts` 在干净锚重抓，⛔ 禁手改夹具。
6. ⚠ 版式风险闸：**E4**（购买确认标题 28px ⇒ 64px，面板仅 560×300）与 **E2 / E3**（冲刺结算 / 全通关 40px ⇒ 64px）**必须先做 harness 截图对拍**（`?hud=off`）；**若标题压住正文 / 按钮 / 溢出面板 ⇒ 立即停下回报**，⛔ 不得静默缩字号、⛔ 不得改面板尺寸、⛔ 不得改 `§3` 常量。
7. 每一处视觉差异都必须在 `docs/architecture/ui-architecture-beads.md §12` 找到登记行（⛔ 不允许无登记差异）；⛔ 不得改任何 `##` / `###` 标题行。
8. 按依赖顺序逐项完成 `## Tasks`，每项跑通验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:golden-reg`、`check:links`、`check:tasks`、`framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 迁移「暂停 / 过关」（位图腿面；暂停零漂移，过关底板不迁）
  - [ ] SubTask 1.1: `view-model.ts::drawPausePanel`（`:239`）
    - **目标文件**：`games/beads/src/view/view-model.ts`
    - **具体改法**：底板 —— 现状两腿（`menuBitmapReady` ? `builder.blit(..., frameX/frameY/frameLen)` : `drawPaperPanel(geo.x, geo.y, geo.w, geo.h, palette, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel)`）⇒ `drawDialogPlate(builder, palette, geo.x, geo.y, geo.w, geo.h, MENU_TEXTURES.pauseBoard)`。**执行端须先自证** `geo.x / geo.y / geo.w / geo.h` ≡ `frameX(geo, plate.xMin) / frameY(geo, plate.yMin) / frameLen(geo, plate.xMax - plate.xMin) / frameLen(geo, plate.yMax - plate.yMin)`（这是零漂移前提；若不等价 ⇒ 立即停下回报）。标题（`:265`）⇒ `drawDialogTitle(builder, palette, geo.cx, frameY(geo, layout.titleY), 'pause', '暂停', board ? palette.clearTitleInk : palette.text, geo)`，**保留 `const board = menuBitmapReady(MENU_TEXTURES.pauseBoard)`**（供 `fill` 分支用）。⚠ 现状 `shadow` 按 `board` 条件分支，外壳缺图腿**恒发投影** ⇒ **缺图宿主下新增投影，登记为 E14**（位图就绪时零漂移）。⛔ 位图三钮（`resume` / `toggle-assist` / 小钮）**一行不动**；⛔ 不改 `pausePanelLayout` / `hitPausePanel` / 任何 `pressDy`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/pause-modal.test.ts tests/pause-settings.test.ts tests/ui-input-timing.test.ts`
  - [ ] SubTask 1.2: `view-model.ts::drawClearPanel`（`:554`）
    - **目标文件**：`games/beads/src/view/view-model.ts`
    - **具体改法**：**底板 `builder.blit(MENU_TEXTURES.clearPanelBoard, plate.xMin, plate.yMin, pw, ph)` 保留不动**（⛔ 不迁 `drawDialogPlate`；理由见 `spec.md §5`：现状恒 blit、缺图由宿主 `_bail`，K-108）。标题（`:574`）⇒ `drawDialogTitle(builder, palette, DESIGN_W / 2, layout.titleY, snap.mode === 'zen' ? 'clearZen' : snap.mode === 'daily' ? 'clearDaily' : 'clear', snap.mode === 'zen' ? ZEN_CLEAR_PANEL_TITLE : snap.mode === 'daily' ? DAILY_CLEAR_PANEL_TITLE : CLEAR_PANEL_TITLE, palette.clearTitleInk)`（**`titleKey` 与文案必须同源三元式**，⛔ 不得两套条件；**无 `geo`**；静态卡）。**投影色由 `withAlpha(palette.shadowInk, 0.75)` 变为 `withAlpha(palette.plateTitleInk, 0.8)` ⇒ 登记为 E1**（几何 `9 / −7 / blur 3` 不变）。⛔ 不改星级位图 / 双钮 / `clearPanelLayout` / `hitClearPanel` / `dailyClearReasonText`；⛔ 不改 `CLEAR_STAR_POINTS` / `CLEAR_OPTS_*` 模块级常量。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/arc-chapter-finish.test.ts tests/result-panel.test.ts`

- [ ] Task 2: 迁移「失败·倒计时 + 放弃确认」（E7 / E8 / E9 / E11 / E12）
  - [ ] SubTask 2.1: `timeout-view.ts::drawTimeoutView`（`:179`）
    - **目标文件**：`games/beads/src/view/timeout-view.ts`
    - **具体改法**：**九宫格底板（`:204-208`，`builder.blit(TIMEOUT_TEXTURES.plaque, x, y, w, h, { fx: PLAQUE_FX })` / `drawPaperPanel` 回退）保留不动**（⛔ 本包不换底板，见 `spec.md §5`）。标题（`:213`）⇒ `drawDialogTitle(builder, palette, cx, y + h - GEO.title.cyDown, 'failTimeout', vm.title, palette.woodText)`（**无 `geo`**；已核与外壳缺图腿逐字一致 ⇒ **预期零漂移 E8，须实测自证**）。关闭叉（`:244`）⇒ `drawDialogClose(builder, palette, dr.xMin + (dr.xMax - dr.xMin) / 2, dr.yMin + (dr.yMax - dr.yMin) / 2, vm.dismissPressed)`（**零漂移 E9**：`vm.dismissRect` = 视觉 44²、臂 11；热区 `dismissHitRect` 56² ⛔ 不动）。⛔ `drawTimeoutButton` / `drawStrokedText` 副标题 / hint 行 / `hitFailPanel` **一行不动**；⛔ 不改 `TIMEOUT_VM` 生命周期。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/timeout-view.test.ts tests/fail-confirm.test.ts tests/revive.test.ts`
  - [ ] SubTask 2.2: `timeout-view.ts::drawConfirmDialog`（`:138`）+ `timeout-view-model.ts` 按下态补齐
    - **目标文件**：`games/beads/src/view/timeout-view.ts`、`games/beads/src/view/timeout-view-model.ts`
    - **具体改法**：① 底板（`:147`）`drawPaperPanel(builder, cp.xMin, cp.yMin, cw, ch, palette, GEO.radius.plate, UI_CONTAINER.shadowAlphaPanel)` ⇒ `drawDialogPlate(builder, palette, cp.xMin, cp.yMin, cw, ch)`（不传 `textureId` ⇒ 纸面板腿；圆角由 `GEO.radius.plate` 变 `UI_CONTAINER.radiusPanel 24` ⇒ **登记为 E11**）。② 标题（`:148`）⇒ `drawDialogTitle(builder, palette, ccx, vm.confirmTitleY, 'giveUpConfirm', vm.confirmTitle, palette.plateTitleInk)`（**新增投影 ⇒ 登记为 E7**）。③ 双钮（`:158-176`）自绘 rect + text ⇒ `drawDialogActionButton(builder, bx, by, bw, bh, cb.label, UI_FONT.timeoutAction, primary ? 'confirm' : 'cancel', false, <按下态>, <reduceMotion>)`，**删除**外层 `builder.rect` / `builder.text`（⛔ `GEO.radius.button` 与 `palette.success` / `hintBlue` / `palette.woodText` 随之退役 ⇒ **登记为 E12**）。④ 因 `drawConfirmDialog(builder, vm, palette)` 拿不到 `snap`，须在 `timeout-view-model.ts` **新增**「放弃确认双钮按下态」与 `reduceMotion` 字段（形态按既有 `dismissPressed` 同族写法；`createTimeoutViewModel` 补初值、`updateTimeoutViewModel` 内赋值）；⛔ **不得改既有字段语义 / 几何 / 热区 / 文案**；**若 `snap` 无对应按下信息 ⇒ 立即停下回报**。⛔ 不改 `confirmPlate` / `confirmTitleY` / `confirmMsgY` / `confirmButtons` 几何与 `hitFailPanel`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/fail-confirm.test.ts tests/timeout-view.test.ts && pnpm run typecheck`

- [ ] Task 3: 迁移「全通关 / 冲刺结算」（E2 / E3 / E6 / E13）
  - [ ] SubTask 3.1: `view-model.ts::drawFinishPanel`（`:891`）
    - **目标文件**：`games/beads/src/view/view-model.ts`
    - **具体改法**：**无面板底板可迁**（`drawModalScrim` + 顶部三条色带 + 内容区陈列条 `drawPaperPanel` **全部保留不动**，陈列条属内容区）。标题（`:910`）⇒ `drawDialogTitle(builder, palette, DESIGN_W / 2, layout.titleY, snap.finishAllClear ? 'finishAll' : 'finishChapter', snap.finishAllClear ? FINISH_PANEL_TITLE : FINISH_PANEL_TITLE_CHAPTER, palette.text)`（**`titleKey` 与文案必须同源**，⛔ 不得两套条件；**无 `geo`**；字体 40px ⇒ 64px + 新增投影 ⇒ **登记为 E3，两档文案都要对拍**）。双钮（`:973-998`）内联手绘 rect + text ⇒ `drawDialogActionButton(builder, button.rect.xMin, button.rect.yMin, bw, bh, finishPanelLabel(button.id), UI_FONT.panelButton, primary ? 'confirm' : 'cancel', false, pressed, snap.reduceMotion)`，**必须删除外层 `pressDy(snap, button.id)`**（`drawWoodActionButton` 内部自带 `pressOffset`，⛔ 不得双重叠加）⇒ **登记为 E13**（色族 / 圆角 / 按下态均变）。⛔ 不改星级总览 / 陈列条 / `finishPanelLayout` / `hitFinishPanel` / `STAR_GOLD`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/finish-panel.test.ts tests/arc-chapter-finish.test.ts`
  - [ ] SubTask 3.2: `view-model.ts::drawSprintSettle`（`:406`）
    - **目标文件**：`games/beads/src/view/view-model.ts`
    - **具体改法**：底板（`:417-422`）手绘 rect（`palette.panel` + `slotBorder` 1px 描边 + `radius: 24`、**无投影**）⇒ `drawDialogPlate(builder, palette, plate.xMin, plate.yMin, plate.xMax - plate.xMin, plate.yMax - plate.yMin)`（纸面板：柔投影 + `panelBorder` 描边 ⇒ **登记为 E6**；既有注释「无投影/无描边」与代码不符，**以代码为准**）。**保留** `drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha)`（⛔ 不得删）。标题（`:424`）⇒ `drawDialogTitle(builder, palette, DESIGN_W / 2, layout.titleY, 'sprintSettle', SPRINT_SETTLE_TITLE, palette.text)`（**无 `geo`**；40px ⇒ 64px + 新增投影 ⇒ **登记为 E2，须对拍是否压内容**）。双钮（`:470-495`）内联手绘 ⇒ `drawDialogActionButton(..., sprintSettleLabel(button.id), UI_FONT.panelButton, primary ? 'confirm' : 'cancel', false, pressed, snap.reduceMotion)`，**删除外层 `pressDy`** ⇒ **登记为 E13**。⛔ 不改 NEW BEST 角标（固定 28px `UI_FONT.hudSmall`，BD-45）/ 三行数据 / `sprintSettleLayout` / `hitSprintSettle` / `sprintSettleRows`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/sprint.test.ts tests/sprint-settle.test.ts`

- [ ] Task 4: 迁移「购买确认」（E4 / E5，⛔ 版式风险闸）
  - [ ] SubTask 4.1: `view-model.ts::drawBuyConfirm`（`:349`）
    - **目标文件**：`games/beads/src/view/view-model.ts`
    - **具体改法**：底板 —— `drawModalFrame({ panel, progress: 1, scrimRgb, scrimAlpha, palette, radius, shadowAlpha })` 拆为 **保留** `drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha)`（⛔ 不得删，删了会失去蒙版；内联蒙版判例偏离见 `spec.md §5`）+ `drawDialogPlate(builder, palette, layout.panel.xMin, layout.panel.yMin, <宽>, <高>)`；`geo` 仍取 `modalFrameLayout(layout.panel, 1)`（或保留 `drawModalFrame` 返回值仅取 `geo`，⛔ 不得因此发出第二层底板）。标题（`:363`）⇒ `drawDialogTitle(builder, palette, geo.cx, layout.titleY, 'buyConfirm', COPY_TOKENS.powerup_buy_confirm_title.replace('{n}', \`${price}\`), palette.text, geo)`（`progress: 1` ⇒ `scale === 1` 恒等）。⚠ **字体由 `UI_FONT.label`（28px）变为 `UI_FONT.detailTitle`（64px）+ 新增投影 ⇒ 登记为 E4**；**必须先做 harness 截图对拍**，若标题压住正文 / 按钮 / 溢出 560×300 面板 ⇒ **立即停下回报**（⛔ 不得静默缩字号、⛔ 不得改面板尺寸、⛔ 不得改 `§3` 常量）。双钮（`:370-389`）`drawButton(..., primary ? 'wood' : 'paper', ...)` ⇒ `drawDialogActionButton(builder, bx, by, bw, bh, primary ? COPY_TOKENS.btn_confirm_label : COPY_TOKENS.btn_cancel_label, UI_FONT.panelButton, primary ? 'confirm' : 'cancel', false, snap.pressedButton === button.id, snap.reduceMotion)` ⇒ **登记为 E5**（执行端须核实 `drawButton` 是否自带按下位移；若原无 ⇒ 木面族会新增按下位移，一并登记）。⛔ 不改 `buyConfirmLayout` / `hitBuyConfirm` / `price <= 0` 早退 / 任何文案 token。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-buy-confirm.test.ts && pnpm run typecheck`

- [ ] Task 5: 视觉变更登记（`ui-architecture-beads.md §12`）
  - [ ] SubTask 5.1: 追加 E1–E14 登记行
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：在 `## 12. TODO 拆分` 表格内**追加行**（格式参照既有 `UI-02 补登` / `UI-30` 视觉变更登记行），逐条写明 E1–E14 的位置 / 变更 / 归因 + 本包 Task ID `WXG-T-1209` + 日期；**E14 标 `[R]`**（仅位图未注册宿主可见）；E8 / E9 若实测零漂移则登记为「已自证零漂移」。⛔ **不得改任何 `##` / `###` 标题行**；⛔ 不得改其他行内容；⛔ **不允许无登记差异**。
    - **验证命令**：`pnpm run check:links && pnpm run ctx:check`

- [ ] Task 6: 零残留静态门 + 金样本 6 态官采重抓 + 全量门禁
  - [ ] SubTask 6.1: 零残留与零改动自证
    - **目标文件**：`games/beads/tests/`（守卫测试，**仅当**断言需同步）
    - **具体改法**：确认 `view-model.ts` / `timeout-view.ts` 内 `drawCloseInset` / `drawModalPlate` / **弹窗底板用途**的 `drawPaperPanel` / 弹窗标题 `builder.text(... UI_FONT.detailTitle|panelTitle|label ...)` **零残留**（`grep` 可证）；**同时确认过关 `builder.blit(MENU_TEXTURES.clearPanelBoard, …)` 与全通关陈列条 `drawPaperPanel` 仍在**（⛔ 不属残留）。`git diff` 证明 `systems/{pause,fail,clear,finish,sprint-settle,buy-confirm}-panel.ts` / 任何 `hit*` / `phase-route-binder.ts` / `dialog-shell.ts` / `tuning/dialog.ts` / `palette.ts` **零改动**。若某守卫测试断言需同步，**只允许扩展**（⛔ 不得削弱既有断言）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-center.test.ts tests/modal-scrim-layer.test.ts tests/ui-warm-paper-tokens.test.ts tests/ui-input-timing.test.ts`
  - [ ] SubTask 6.2: 变异自证（防假绿，K-144）
    - **目标文件**：`games/beads/src/view/{view-model,timeout-view}.ts`（临时变异，逐条还原）
    - **具体改法**：依次施加 `spec.md §6 Scenario 7` 的 M1–M4：M1 把购买确认标题改回 `builder.text(..., UI_FONT.label, ...)` 直绘；M2 删掉放弃确认标题的 `shadow`（即改回 `builder.text` 无投影）；M3 把冲刺结算底板改回手绘 `builder.rect`；M4 把倒计时叉改回 `drawCloseInset(..., <自定义 arm>)`。**每条变异必须至少让 1 条定向用例（含零残留静态门 / 金样本）转红**并记录用例名；全部还原后全绿。⛔ 若某变异只拆掉一条机制而用例仍绿 ⇒ 该结论由两条机制达成却只写一例，须补例（K-144）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-buy-confirm.test.ts tests/fail-confirm.test.ts tests/sprint-settle.test.ts tests/timeout-view.test.ts`（逐条变异后跑、还原后再跑）
  - [ ] SubTask 6.3: 金样本 6 态官采重抓（K-246 / K-248）
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方脚本产物）
    - **具体改法**：先 `git status` 确认**干净锚**（本包代码已提交且无本包未提交改动；若主仓仍有存量 `package.json`/`.meta` 脏项，优先在隔离工作树执行并按 K-246 配好软链；**若与包 B 并行施工 ⇒ 必须串行**，两边都写同一夹具 ⛔ 不得并发重抓），再执行官方复取器 `WXG298_SOURCE_REV=<锚短号> node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts --dump`；**比较基线取批首提交的父提交里的夹具态**（⛔ 不拿锚点自带 blob 当在册态）。逐态比对：`play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish` 六态允许变更且**每条差异已登记**；菜单侧 5 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）**sha 逐字节未漂移**（若包 B 已先行重抓，则以包 B 合入后的夹具为基线）。⛔ 11 态与 `TEN_UNITS` 数量不变；⛔ 禁手改夹具。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && git status --short games/beads/tests/`
  - [ ] SubTask 6.4: 镜像同步与全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/**`（**仅限**镜像产物）
    - **具体改法**：`pnpm run framework:sync` ⇒ `framework:sync:check`；同步后检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红；再跑 `typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `check:golden-reg` / `check:links` / `check:tasks` / `ctx:check` 与 `pnpm run verify`（⛔ `--no-verify`）。回填 `tasks.md` 勾选与 `checklist.md`，输出工具调用清单。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 1 / Task 2 / Task 3 / Task 4 可并行（`view-model.ts` 内四处函数与 `timeout-view.ts` 互不重叠），但**均依赖包 A（`WXG-T-1207`）已合入**
- Task 2.2 的 `timeout-view-model.ts` 字段新增**必须先于**其双钮迁移完成（同 SubTask 内顺序执行）
- Task 5 depends on Task 1, Task 2, Task 3, Task 4（登记须基于实测差异）
- Task 6 depends on Task 1, Task 2, Task 3, Task 4, Task 5
- ⚠ 与包 B（`WXG-T-1208`）**无文件重叠**可并行施工，但 **金样本重抓必须串行**（两边写同一夹具）

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
