# Tasks: 对话框统一样式模版 · 包 3（对局侧 7 弹窗 + 回放结束卡 + §20-1 收紧）

> 关联契约：`production/specs/beads-dialog-template-play/spec.md` ｜ 验收核对：`checklist.md` ｜ Task ID：`WXG-T-1222`

## 执行端启动指令（可直接复制给 Trae / Qoder / Cursor / CodeBuddy）

```text
请以 wxgame-handoff-exec 角色执行交接包 `production/specs/beads-dialog-template-play/`（Task ID: WXG-T-1222，Base Commit: 2dea49f0）。
开工前先只读 `spec.md`、`tasks.md`、`checklist.md` 与 `knowledge/INDEX.md` 中 K-045/K-052/K-186/K-243/K-246/K-248/K-253/K-256。
严格遵守：
1. 仅改动 `spec.md §4` 白名单内文件；严禁新增生产 `.ts` 文件（零新增 `.ts.meta`）；严禁触碰 L1 `.scene/.prefab/.meta` 与工作树预存脏件（`wood-controls.ts` 及镜像、`breakout` `.meta`、`package.json`、`profiles/**`、`settings/**`）。
2. 热路径零分配（复用模块级按钮缓冲与布局缓存），全部子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186），`view/` 下 `ModalPhase` 变量恒名 `modalState`（§20-3）。
3. 严禁修改菜单侧已闭环弹窗（`meta-view.ts` 仅允许同步 `drawRankPanel` 去 `inlineScrim` 实参的一行）。
4. 官方金样重抓（Task 5.2）必须在从已提交 HEAD 迁出的干净隔离 worktree 中执行（K-246），严禁带入主工作树未提交脏件 `wood-controls.ts`，确保 `main-menu` / `play` 与菜单 4 态 `sha` 逐字节零漂移。
5. 按 Task 1 → Task 5 顺序逐项执行并运行每项验证命令，全部完成后执行 `pnpm run framework:sync`、勾选 `tasks.md` 与 `checklist.md`、commit + push 并回传 `Base..HEAD` 与工具调用清单以供盲审。
```

## Task List

- [x] **Task 1: 基建扩展 — `DialogTitleKey`、动效生命周期投影、对局侧 `rank` 路由与深蓝灰动态遮罩**
  - [x] **SubTask 1.1**: `DialogTitleKey` 扩键 + `rank-view.ts` 收口（去 `inlineScrim` + 补包 2 P2 `frameLen`）
    - **目标文件**: `games/beads/src/config/tuning/dialog.ts`, `games/beads/src/view/rank-view.ts`, `games/beads/src/view/meta-view.ts`
    - **具体改法**:
      1. `config/tuning/dialog.ts`：`DialogTitleKey` 增 `'replayEnd' | 'demoEnd'`，`DIALOG_TITLE_TEXTURES` 与 `DIALOG_TITLE_BOX` 补空项；
      2. `view/rank-view.ts`：删除 `inlineScrim` 参数与 `drawModalScrim` import（签名改为 `drawRankPanel(builder, palette, view, reduceMotion = false)`）；将 `:123` 空态卡 `radiusCard` 与 `:150-151` 双 Tab 纸 chip `lineWidth`/`radiusChip` 包裹 `frameLen(geo, ...)`；
      3. `view/meta-view.ts`：同步 `drawRankPanel(builder, palette, data.rank, data.reduceMotion)`。
    - **验证命令**: `pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts tests/rank-panel.test.ts tests/dialog-template-menu.test.ts`
  - [x] **SubTask 1.2**: 对局弹窗动效相位（`ModalLifecycle`/`ResultPanelClock`）+ 快照投影 + `PhaseRouteBinder` 6 路由统一深蓝灰遮罩（含独立 `'rank'` 路由）
    - **目标文件**: `games/beads/src/systems/{pause-panel,clear-panel,sprint-settle,finish-panel}.ts`, `games/beads/src/game/{state,beads-game,beads-shell}.ts`, `games/beads/src/game/beads-game/snapshot-projection.ts`, `games/beads/src/ui/phase-route-binder.ts`, `games/beads/src/view/view-model.ts`（`PlayPanelName` 类型与 `case 'rank'`）
    - **具体改法**:
      1. `PausePanel` / `ClearPanel` / `SprintSettlePanel` / `FinishPanel` 均新增 `get phase(): ModalPhase`；
      2. `BeadsGame` 新增 `_failModal = new ModalLifecycle()` 与 `_buyConfirmModal = new ModalLifecycle()`（进非冲刺 `game-over` 或切 `failConfirming` 时 open、离相位 reset；开 `_pendingBuy` 时 open、确认/取消 reset；`update(dt*1000)` 推进；`reduceMotion` 时时长 `0`）；
      3. `state.ts` + `snapshot-projection.ts` 投影 `panelModalState`、`clearPanelModalState`、`clearPanelProgress`、`finishPanelModalState`、`sprintSettleModalState`、`failModalState`、`failProgress`、`buyConfirmModalState`、`buyConfirmProgress`；
      4. `view-model.ts` `PlayPanelName` 增 `'rank'`，`buildPhasePanel` 删 `:184` 内联 `drawRankPanel`，增 `case 'rank': if (snap.rankPanel) drawRankPanel(builder, palette, snap.rankPanel, snap.reduceMotion); break;`；
      5. `phase-route-binder.ts`：`PhasePageDrawers` 增可选 `phaseScrimProgress?: (name: PhaseModal) => number`；`PHASE_MODAL_NAMES` 与 `_phaseModals` 增 `'rank'`；6 条对局 modal 路由全改 `dialogRouteScrim('normal', ...)`；`syncPhase(phase, mode, clearPanelVisible = true, rankVisible = false)` 在 `rankVisible` 为真时压顶 `'rank'`，关闭时弹回原相位面板；
      6. `beads-shell.ts`：注入 `phaseScrimProgress`（经 `sampleDialogMotion` 从 `../config/tuning/dialog.js` 取 `scrimAlphaMul`，复用模块级写槽，守 L6 零反向依赖），`syncPhase` 透传 `this.play.rankPanel.visible`。
    - **验证命令**: `pnpm run typecheck && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/phase-route-binder.test.ts tests/beads-shell.test.ts tests/result-panel.test.ts tests/snapshot-projection.test.ts`

- [x] **Task 2: 暂停（`pause`）+ 购买确认（`buyConfirm`）迁移至 `DialogTemplate`**
  - [x] **SubTask 2.1**: `pause` 切 `tall` 模版（2 钮 + 右上叉点即继续 + 上两特化大钮留内容区）
    - **目标文件**: `games/beads/src/systems/pause-panel.ts`, `games/beads/src/game/beads-game/control-map.ts`, `games/beads/src/view/view-model.ts`, `games/beads/tests/{pause-modal,pause-settings,dialog-center,p3-pressed-shelf}.test.ts`
    - **具体改法**:
      1. `pause-panel.ts`：`pausePanelLayout` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout('tall', 2, true)`；`resume`(400×128) 与 `toggle-assist`(400×112) 间距 24 垂直居中于 `dlg.content`；`restart`/`go-menu` 取 `dlg.buttons[0..1].hit`；增 `closeRect = boxToRect(dlg.closeHit!)`；`PausePanel.hitTest` 命中 `closeRect` 返 `'resume'`；
      2. `control-map.ts`：`pressedButton()` 命中 `pause` `closeRect` 返 `'pause-close'`（`hitUi` 命中 `closeRect` 走 `panel.hitTest` 返 `'resume'`）；
      3. `view-model.ts::drawPausePanel`：改调 `drawDialogTemplate`（`tall`, 2 钮, `showClose: true`, `contentFrame: false`, `clipContent: true`, `modalState: snap.panelModalState`, `progress: snap.panelProgress`, `closePressed: snap.pressedButton === 'pause-close'`），内容腿仅绘「继续」与「托管」且全部过 `frame*`（含圆角/字号）；
      4. 同步受影响的暂停测试断言（未削弱语义）。
    - **验证命令**: `pnpm --filter @wxgame/beads exec vitest run tests/pause-modal.test.ts tests/pause-settings.test.ts tests/p3-pressed-shelf.test.ts`
  - [x] **SubTask 2.2**: `buyConfirm` 切 `short` 模版（2 钮 + 右上叉点即取消 + 平级前置 `buy:scrim` 容器）
    - **目标文件**: `games/beads/src/systems/buy-confirm-panel.ts`, `games/beads/src/game/beads-game/control-map.ts`, `games/beads/src/view/view-model.ts`, `games/beads/tests/powerup-buy-confirm.test.ts`
    - **具体改法**:
      1. `buy-confirm-panel.ts`：`buyConfirmLayout` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout('short', 2, true)`；`priceY = c.y + c.h / 2`；`buttons` 取 `dlg.buttons[0..1].hit`；增 `closeRect = boxToRect(dlg.closeHit!)`；`hitBuyConfirm` 命中 `closeRect` 返 `'buy-cancel'`；
      2. `control-map.ts`：`pressedButton()` 在 `buyConfirmOpen` 时识别 `buy-cancel`/`buy-confirm` 与 `closeRect`（`'buy-close'`）；
      3. `view-model.ts`：`buildBeadsView` 对 `buyConfirmPrice > 0` 拆平级前置 `'buy:scrim'` 容器（`DIALOG_SCRIM.rgb` × `alpha * scrimAlphaMul`）+ `'buy'` 容器；`drawBuyConfirm` 撤内联 `drawModalScrim`，改调 `drawDialogTemplate`（`short`, 2 钮, `showClose: true`, `contentFrame: true`, `clipContent: true`），内容腿居中绘价格行并过 `frame*`；
      4. 同步 `powerup-buy-confirm.test.ts` 几何与标题色断言。
    - **验证命令**: `pnpm --filter @wxgame/beads exec vitest run tests/powerup-buy-confirm.test.ts tests/modal-scrim-layer.test.ts`

- [x] **Task 3: 时间到（`timeout`）+ 放弃确认（`giveUpConfirm`）迁移至 `DialogTemplate`**
  - [x] **SubTask 3.1**: `fail-panel.ts` 布局与命中同源模版化 + `timeout-view(-model).ts` 全量切 `drawDialogTemplate`
    - **目标文件**: `games/beads/src/systems/fail-panel.ts`, `games/beads/src/game/beads-game/control-map.ts`, `games/beads/src/view/timeout-view-model.ts`, `games/beads/src/view/timeout-view.ts`, `games/beads/tests/{timeout-view,fail-confirm}.test.ts`
    - **具体改法**:
      1. `fail-panel.ts`：`failPanelLayout(reviveAvailable)` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout(reviveAvailable ? 'medium' : 'short', 0, true)`；`continueBtn`/`retryBtn` 锚定 `dlg.content` 零溢出；`dismissHitRect`/`dismissRect` 对齐 `dlg.closeHit!`/`dlg.closeCenter!`；`failConfirmLayout()` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout('short', 2, true)`，增 `closeRect = boxToRect(dlg.closeHit!)`，`hitFailConfirm` 命中 `closeRect` 返 `'confirm-no'`；
      2. `control-map.ts`：`hitUi`/`pressedButton` 在 `failConfirming` 时走 `hitFailConfirm`（含 `closeRect` 区分 `'confirm-close'`）；
      3. `timeout-view-model.ts`：增 `reviveAvailable`、`modalState`、`modalProgress`、`confirmClosePressed` 只读字段；
      4. `timeout-view.ts`：`drawTimeoutView`（`medium`/`short`, 0 钮, `showClose: true`, `contentFrame: false`, `clipContent: false`）与 `drawConfirmDialog`（`short`, 2 钮, `showClose: true`, `contentFrame: true`, `clipContent: true`）全部改调 `drawDialogTemplate`；删 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`/`drawDialogActionButton` 导入；所有描边字、按钮与提示经 `frame*` 同比换算；
      5. 同步 `timeout-view.test.ts` 与 `fail-confirm.test.ts`。
    - **验证命令**: `pnpm --filter @wxgame/beads exec vitest run tests/timeout-view.test.ts tests/fail-confirm.test.ts`

- [x] **Task 4: 结算三强（`clear` / `sprint-settle` / `finish`）+ 回放结束卡（`replay-end`）迁移至 `DialogTemplate`**
  - [x] **SubTask 4.1**: `clear`（`medium` 3 钮隐叉）+ `sprint-settle`（`medium` 2 钮隐叉）迁移
    - **目标文件**: `games/beads/src/systems/{clear-panel,sprint-settle}.ts`, `games/beads/src/view/view-model.ts`, `games/beads/tests/{clear-panel,clear-coins,sprint-settle,positive-iaa,zen-mode,daily-challenge}.test.ts`
    - **具体改法**:
      1. `clear-panel.ts`：`clearPanelLayout` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout('medium', 3, false)`；底三钮 `next`/`retry`/`menu` 直取 `dlg.buttons[0..2].hit`；星/用时/豆+`2×`胶囊/差距提示严格落于 `456×256`（见 `spec §3.2-4`）；临时 `replay` 钮随 `dialogShiftY()` 偏移；
      2. `sprint-settle.ts`：`sprintSettleLayout` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout('medium', 2, false)`；`badge` 居中于 `content` 顶、`3` 行统计落于余域、`again`/`back` 取 `dlg.buttons[0..1].hit`；
      3. `view-model.ts`：`drawClearPanel` 与 `drawSprintSettle` 全部切 `drawDialogTemplate`（撤 `clearPanelBoard` 直 blit 与 `sprint-settle` 内联 `drawModalScrim`；全部内容过 `frame*`，复用模块级按钮缓冲）；
      4. 同步受影响的 6 份测试文件。
    - **验证命令**: `pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/clear-coins.test.ts tests/sprint-settle.test.ts tests/positive-iaa.test.ts tests/zen-mode.test.ts tests/daily-challenge.test.ts`
  - [x] **SubTask 4.2**: `finish`（`tall` 3 钮隐叉）+ `replay-end`（`short` 2 钮隐叉 + 平级 `replay-end:scrim`）迁移
    - **目标文件**: `games/beads/src/systems/{finish-panel,replay-transport}.ts`, `games/beads/src/view/{view-model,replay-page}.ts`, `games/beads/tests/{finish-panel,poster-share,replay-page,replay-facility}.test.ts`
    - **具体改法**:
      1. `finish-panel.ts`：`finishPanelLayout` 按 `liveDesignHeight()` 失效，读 `computeDialogLayout('tall', 3, false)`；增 `panel = boxToRect(dlg.plate)`；三钮直取 `dlg.buttons[0..2].hit`；`totalY`/行列表/`shelf` 紧凑锚定 `509×694` 内容区（见 `spec §3.2-6`）；
      2. `view-model.ts::drawFinishPanel`：撤内联 `drawModalScrim` 与 `drawDialogTitle`/`drawDialogActionButton`，切 `drawDialogTemplate('tall', 3, false)`（`clipContent: true`），顶部 3 段庆祝色带落内容区顶缘，全部元素过 `frame*`；删除 `view-model.ts` 对 `dialog-shell.js` 的全部 import；
      3. `replay-transport.ts`：`hitReplayPage(x, y, true)` 按钮热区直取 `computeDialogLayout('short', 2, false).buttons[0..1].hit`；
      4. `replay-page.ts::drawReplayEndBar`：拆平级前置 `'replay-end:scrim'` 容器（`DIALOG_SCRIM.rgb` × `alpha`）+ `'replay-end'` 容器，内调 `drawDialogTemplate`（`short`, 2 钮, `showClose: false`, `titleKey: bot-demo ? 'demoEnd' : 'replayEnd'`, 复用模块级按钮缓冲）；
      5. 同步 `finish-panel`/`poster-share`/`replay-page`/`replay-facility` 测试。
    - **验证命令**: `pnpm --filter @wxgame/beads exec vitest run tests/finish-panel.test.ts tests/poster-share.test.ts tests/replay-page.test.ts tests/replay-facility.test.ts`

- [x] **Task 5: 收紧 `check:arch §20-1`、新增包 3 回归门、§12 登记、干净树官采重抓与全量验证**
  - [x] **SubTask 5.1**: 收紧 `tools/scripts/check-architecture.mjs §20-1` + 新增 `games/beads/tests/dialog-template-play.test.ts`
    - **目标文件**: `tools/scripts/check-architecture.mjs`, `games/beads/tests/dialog-template-play.test.ts`, `games/beads/tests/dialog-center.test.ts`
    - **具体改法**:
      1. `check-architecture.mjs`：`UI_KIT_FILES` 加入 `view/dialog-shell.ts` 与 `view/dialog-template.ts`；`§20-1` 禁直调 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`/`drawDialogActionButton`；`runSelftest()` 补正反用例；
      2. 新增 `dialog-template-play.test.ts`：表驱动覆盖 `spec §6 Scenario 1–4`——静态零残留扫描、8 弹窗模版渲染（暖杏金 64px 标题 / 居中底板 / 76 高底钮 / 显隐叉规则）、高屏 `750×1625` 居中与命中、3 处新增右上叉行为（`pause`/`buyConfirm`/`giveUpConfirm`）、8 组平级前置 `{name}:scrim` 容器（含对局 `rank:scrim`/`buy:scrim`/`replay-end:scrim`）、入场中途 Q 弹与 K-186 缩放、`reduceMotion`、`checkUiContainerOrder` 零报错。
    - **验证命令**: `pnpm run check:arch && pnpm run selftest:fast && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-play.test.ts tests/dialog-center.test.ts`
  - [x] **SubTask 5.2**: `§12` 视觉变更登记 + 干净隔离树官采金样重抓 + `framework:sync` + 全门禁验证
    - **目标文件**: `docs/architecture/ui-architecture-beads.md`, `games/beads/tests/ui-golden-scenes.ts`（如需）, `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`, `games/beads/cocos/assets/scripts/game/**`
    - **具体改法**:
      1. `ui-architecture-beads.md §12` 追加「UI-30 补登（包 3）」行与官采锚号段（⛔ 不改任何标题行），逐条登记 `pause`/`clear`/`fail`/`sprint-settle`/`finish` 5 态预期漂移；
      2. 运行 `pnpm run framework:sync` 镜像全部变更至 `games/beads/cocos/assets/scripts/game/**`；
      3. 在从已提交 HEAD 迁出的**干净隔离 worktree**（绝不带入主树未提交 `wood-controls.ts` 脏件，K-246/K-248）跑官方 `tests/ui-golden-capture.ts --dump` 重抓金样，两遍确定性自证并核对 **`main-menu`/`play`/`level-select`/`level-select-mid`/`settings`/`signin` 6 态 sha 逐字节零漂移**，仅回写 `wxg-t-298-ui-golden.json`；
      4. 跑满 `typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `framework:sync:check` / `cocos:check` / 干净隔离树全量 `vitest` / `verify`，勾选 `tasks.md` 与 `checklist.md` 后 commit + push。
    - **验证命令**: `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run cocos:check && pnpm run selftest:fast && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-play.test.ts tests/ui-golden.test.ts`

## Task Dependencies

- Task 2, Task 3, Task 4 depend on Task 1
- Task 5 depends on Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P0]** …（已完成 `fda917ac`：① buyConfirm 价格行 / giveUpConfirm 副文 / replay-end bot-demo 副文 → `WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK`（offsetY −2 blur 2，skins-content 模具），撤 `alpha: 0.85`；② `drawSprintSettle` `contentFrame/clipContent` 置真 + 统计行/标签奶油白 + 深投影；③ `FINISH_BTN_BUF[1]` variant `'confirm'`。相关单测同步：fail-confirm 断言随口径更新（textDim → 奶油白+深投影），受影响 8 个测试文件全绿）
  - **目标文件**：`games/beads/src/view/view-model.ts`、`games/beads/src/view/timeout-view.ts`、`games/beads/src/view/replay-page.ts`（+ 对应单测与 `framework:sync` 镜像）
  - **具体修改要求**：
    1. `drawWoodContentFrame` 底色为 `#6B3D1B` 深棕木，其内正文必须统一走奶油白 `WOOD_CONTENT_TEXT (#FDF6E2)`（配 `TEXT_SHADOW_DARK` 投影，对比度 8.3:1，与 `skins-content.ts`/`gallery-view.ts`/`daily-challenge-view.ts` 同源）：
       - `view-model.ts:394-399`（`drawBuyConfirm` `contentFrame: true`）：价格行字色改 `WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` 投影；
       - `timeout-view.ts:173-177`（`drawConfirmDialog` `contentFrame: true`）：说明行字色改 `WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` 投影；
       - `replay-page.ts:177-183`（`drawReplayEndBar` `bot-demo` `contentFrame: true`）：副文字色改 `WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` 投影（撤 `alpha: 0.85` 压暗）；
    2. `view-model.ts:446-447,479-491`（`drawSprintSettle`）：按 `spec.md §3.1` 行 6 改为 `contentFrame: true, clipContent: true`，3 行统计值改 `WOOD_CONTENT_TEXT`（标签改 `palette.plateSubInk` 或 `WOOD_CONTENT_TEXT`，均配 `TEXT_SHADOW_DARK`），消除深木面上深墨字不可读；
    3. `view-model.ts:891`（`FINISH_BTN_BUF[1]`「炫耀一下」）：按 `spec.md §3.1` 行 7 将 `variant` 从 `'cancel'` 改为 `'confirm'`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-buy-confirm.test.ts tests/fail-confirm.test.ts tests/sprint-settle.test.ts tests/finish-panel.test.ts tests/replay-page.test.ts`

- [x] `T-Fix-02` **[P1]** …（已完成 `fda917ac`：`PAUSE_ROW_IDS` 提至模块级；finish 庆祝色带三段直绘撤逐帧数组；8 处内容回调全部改模块级具名函数 + 同帧槽位（view-model 5 / timeout-view 2 / replay-page 1，gallery-view 模具 `_xxxData/_xxxPalette/_xxxLayout`），渲染热路径零闭包零分配）
  - **目标文件**：`games/beads/src/view/view-model.ts`、`games/beads/src/view/timeout-view.ts`、`games/beads/src/view/replay-page.ts`
  - **具体修改要求**：
    1. `view-model.ts:279`：将 `const rowIds = ['restart', 'go-menu']` 提至模块级只读常量 `PAUSE_ROW_IDS`；
    2. `view-model.ts:960`：将 `drawFinishContent` 内 `const bands = [...]` 改为复用模块级 3 槽数组或 3 次直绘，消除帧内数组分配；
    3. 全部 8 处 `drawDialogTemplate` 内容回调（`view-model.ts` 5 处、`timeout-view.ts` 2 处、`replay-page.ts` 1 处）改为**模块级具名函数 + 模块级同帧参数槽**（同包 2 `rank-view.ts`/`gallery-view.ts`/`daily-challenge-view.ts` 模具），实现渲染热路径零闭包分配。
  - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/pause-settings.test.ts tests/clear-panel.test.ts tests/sprint-settle.test.ts tests/finish-panel.test.ts tests/timeout-view.test.ts tests/replay-page.test.ts`

- [x] `T-Fix-03` **[P1]** …（已完成 `fda917ac`：replay-page demo 副文撤双重 `frameX/frameY` 换算（`_contentGeoBuf` 已换算）+ import 清理只留 `frameFont`；pause 回退 `drawButton` 圆角 `frameLen(geo, radiusWood/radiusCard)`；`drawStrokedText` `geo` 必填、撤 undefined 分支、`offsetY: frameLen(geo, TEXT_SHADOW_DY)`）
  - **目标文件**：`games/beads/src/view/replay-page.ts`、`games/beads/src/view/view-model.ts`、`games/beads/src/view/timeout-view.ts`
  - **具体修改要求**：
    1. `replay-page.ts:177`：`drawDialogTemplate` 传入内容回调的 `content` **已是 `frameX/frameY/frameLen` 换算后坐标**，移除多余的 `frameX(geo, ...)` / `frameY(geo, ...)`，直接传 `content.x + content.w / 2, content.y + content.h / 2`（消除缩放帧双重换算 Bug，并清理未用 `frameX`/`frameY` import）；
    2. `view-model.ts:322,344`（`drawPausePanel` 缺图回退 `drawButton`）：圆角 `UI_CONTAINER.radiusWood` / `UI_CONTAINER.radiusCard` 改为 `frameLen(geo, ...)`；
    3. `timeout-view.ts:52,56,63`（`drawStrokedText`）：`geo` 改为必填形参 `geo: ModalFrameGeometry`（消除 `undefined` 分支丢描边偏移隐患），并将 `:63` `offsetY: TEXT_SHADOW_DY` 改为 `frameLen(geo, TEXT_SHADOW_DY)`。
  - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/replay-page.test.ts tests/pause-modal.test.ts tests/timeout-view.test.ts`

- [x] `T-Fix-04` **[P1]** …（已完成：① `dialog-template-play.test.ts` 补 4 条真帧断言 = buyConfirm（`buy:scrim`+`buy` 平级前置 + 价格行奶油白深投影）/ replay-end bot-demo（`replay-end:scrim`+`replay-end` + 副文奶油白深投影）/ 过关态好友榜（`rank:scrim`+`rank` 压顶、关榜回 `clear:scrim`+`clear`）/ pause 入场 1/60s（scale < 0.999、标题字号同比缩放、遮罩 0 < α < 0.5），21/21 绿；② `.worktrees/t1222-fix` @`fda917ac` 官采重抓（K-246，两遍确定性 PASS）：`sprint-settle 39a2accf→9c6a0c1d`（965→968）/ `finish 02602b51→8472a546`（660 不变），6 帧零漂移自证通过；③ §12 已登记；全门禁 = framework:sync(+check)/typecheck/check:arch/check:es5spread/check:frozen-values/cocos:check/selftest:fast + 干净树 beads 全量 vitest 2605 绿 + ui-golden 13/13。⛔ §5 与 production/TASKS.md / TASKS-DETAIL.md 未动）
  - **目标文件**：`games/beads/tests/dialog-template-play.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`（仅 `§12`）、`games/beads/cocos/assets/scripts/game/**`
  - **具体修改要求**：
    1. `dialog-template-play.test.ts` 补齐 4 条真帧断言（不能只做 `includes` 源码字符串扫描）：① `buyConfirm` 真帧平级前置 `buy:scrim` + `buy` 且价格行用 `WOOD_CONTENT_TEXT`；② `replay-end`（`bot-demo`）真帧平级前置 `replay-end:scrim` + `replay-end` 且副文用 `WOOD_CONTENT_TEXT`；③ 对局过关态开好友榜真帧为 `rank:scrim` + `rank` 压顶，关榜后回到 `clear:scrim` + `clear`；④ 入场中途帧（如 `pause` `1/60s`）实测 `scale < 0.999`、标题字号同比缩放且遮罩 `0 < alpha < 0.5`；
    2. 完成 `T-Fix-01..03` 后执行 `pnpm run framework:sync`，在从已提交 HEAD 迁出的**干净隔离 worktree**（严禁带入主树脏件 `wood-controls.ts`，K-246）重抓受 `T-Fix-01` 影响的 `sprint-settle` / `finish` 金样（核对 `main-menu`/`play`/菜单 4 态 6 帧 `sha` 仍逐字节零漂移），并同步更新 `ui-architecture-beads.md §12` 官采锚号与摘要；
    3. ⛔ **流程红线**：本次返工只勾选 `T-Fix-01..04` 与 `checklist.md §1–§4`，**严禁**提前勾选 `checklist.md §5` 或把 `production/TASKS.md` / `TASKS-DETAIL.md` 标为 `✅ 完成`（留待二轮盲审 PASS 后由盲审端闭环）。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run cocos:check && pnpm run selftest:fast && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-play.test.ts tests/ui-golden.test.ts`
