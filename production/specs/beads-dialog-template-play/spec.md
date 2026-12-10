# 对话框统一样式模版 · 包 3：对局侧 7 弹窗 + 回放结束卡迁移与 §20-1 收紧 Spec

- **Feature**: `beads-dialog-template-play`
- **Task ID**: `WXG-T-1222`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 3/3：对局侧 7 弹窗 + 回放结束卡全量迁移至 DialogTemplate + 对局侧好友榜独立路由化 + check:arch §20-1 机械收紧；强前置依赖包 1A WXG-T-1217、包 1B WXG-T-1218 与包 2 WXG-T-1220 全部合入）`
- **Base Commit**: `2dea49f0`（`2dea49f0b2bf629d7c30204385d0230a698f263a`；⚠ 工作树预存多处未提交脏件：`games/beads/src/view/wood-controls.ts` 及 Cocos 镜像、`games/breakout/cocos/**/*.meta`、`games/beads/package.json`、`games/beads/cocos/package.json`、`profiles/**`、`settings/**`、`games/beads/cocos/assets/scripts/game/view/dialog-template.ts.meta`，⛔ 严禁触碰、暂存或带入官采重抓，K-045/K-137/K-243/K-246）
- **Authoritative Sources**:
  - 模版正本：`production/specs/beads-dialog-template-kit/spec.md`（`WXG-T-1217`）、`production/specs/beads-dialog-template-preview/spec.md`（`WXG-T-1218`，短模版定稿 `549×404`）、`production/specs/beads-dialog-template-menu/spec.md`（`WXG-T-1220` 包 2，菜单侧 11 弹窗已闭环）
  - 用户 2026-12-09 A1–A4 与 2026-12-10 包 3 专项 Q1–Q3 拍板（全选推荐项）：
    1. **Q1（`finish`）**：切入 `tall` 模版（`581×1044`，`showClose: false`，底三钮 `146×76` 距 14，内容区 `509×694` 紧凑排布总星 + 9 行总览 + 作品陈列条），`§20-1` 零豁免彻底收口；
    2. **Q2（`clear`）**：切入 `medium` 模版（`549×586`，`showClose: false`，底三钮全换通用木面 `146×76` 距 14，内容区 `456×256` 排 3 星 / 用时 / `+N 豆` + `▶ 2× 领豆` 胶囊 / 差距提示；临时「回放」入口保留相对位并过 `frame*` 缩放）；
    3. **Q3（`pause` + `replay-end`）**：`pause` 用 `tall` 通用木牌（`LEVEL_DETAIL_TEXTURES.dialogBg`；上方「继续」400×128 +「托管」400×112 留内容区，底双钮换通用 `216×76` 木面钮 + 新增右上叉 `44²` 点即继续；旧 `pauseBoard`/`clearPanelBoard` 纹理资产暂不动留后续清理单）；`replay-end` 用 `short` 模版（`549×404`，底双钮 `216×76`，`showClose: false`）；
    4. **A2/A3 收口**：`timeout` / `giveUpConfirm` / `buyConfirm` / `pause` 全开右上叉 `44²`；`clear` / `sprint-settle` / `finish` / `replay-end` 隐叉（`showClose: false`）；全部升级 Q 弹 `pop` 动效 + 统一深蓝灰 `rgb(42,46,67)` 0.5 动态渐变路由遮罩；对局侧好友榜升为独立 modal 路由撤 `inlineScrim`；收紧 `check-architecture.mjs §20-1`。
  - `docs/architecture/control-manifest.md §0/§2/§3/§8/§20`、`docs/architecture/ui-architecture-beads.md §4/§12`、`ADR-0033`、`ADR-0037`
  - 命中教训：`K-045`/`K-046`/`K-052`/`K-137`/`K-144`/`K-186`/`K-243`/`K-246`/`K-248`/`K-253`/`K-256`

## 1. Why

包 2（`WXG-T-1220`）已完成菜单侧全部 11 弹窗的 `DialogTemplate` 迁移，但对局侧 7 个弹窗（暂停 / 时间到 / 放弃确认 / 购买确认 / 过关 / 冲刺结算 / 通关）与回放结束卡仍停留在 `DialogShell` 散装调用或手绘 `rect`，存在五大收口缺口：
1. **标题与底板分裂**：`buyConfirm`/`sprint-settle`/`finish` 标题为暗墨、`failTimeout` 为 `woodText`、`giveUpConfirm` 为 `plateTitleInk`，且 `buyConfirm`/`giveUpConfirm`/`sprint-settle`/`replay-end` 仍用非标准白纸框、`finish` 无木牌；
2. **高度与居中不统一**：`clear` 偏上、`buyConfirm`/`giveUpConfirm`/`replay-end` 漏叠 `dialogShiftY()`（高屏失中）；
3. **底部按钮规格不统一**：`pause` 192×96、`buyConfirm`/`giveUpConfirm`/`sprint-settle` 240×88、`clear` 279×106 + 192×101、`replay-end` 220×92，均未落到 `DIALOG_BUTTON_ROW` 76 高木面钮行；
4. **遮罩与通道冲突**：`buyConfirm`/`sprint-settle`/`finish`/`replay-end` 与对局侧 `rank` 仍在同容器内联 `drawModalScrim`（切位图木牌后 `Graphics` 会压暗 `BlitLayerUI` 木牌，T-1028）；
5. **架构门禁未封口**：`check-architecture.mjs §20-1` 尚未禁直调 `DialogShell` 四件套，存在回退风险。

本包将最后 8 个弹窗全部切入 `drawDialogTemplate` + `computeDialogLayout` 唯一真源、对局侧好友榜独立路由化、并机械锁死 `§20-1`，完成全游戏 19 个对话框样式与动效的大一统。

## 2. What Changes

- **模版键扩展与好友榜 P2 收口**：
  - `games/beads/src/config/tuning/dialog.ts`：`DialogTitleKey` 新增 `'replayEnd' | 'demoEnd'`（配套 `DIALOG_TITLE_TEXTURES`/`DIALOG_TITLE_BOX` 空位）；
  - `games/beads/src/view/rank-view.ts`：撤除遗留 `inlineScrim` 参数与 `drawModalScrim` 导入（签名收敛为 `drawRankPanel(builder, palette, view, reduceMotion = false)`），并顺手修复包 2 P2（空态卡 `radiusCard` 与双 Tab 纸 chip `lineWidth`/`radiusChip` 过 `frameLen`）。
- **对局侧 6 系统布局与动效相位统一**：
  - `games/beads/src/systems/{pause-panel,fail-panel,buy-confirm-panel,clear-panel,sprint-settle,finish-panel,replay-transport}.ts`：全部布局切 `computeDialogLayout(...)` 并按 `liveDesignHeight()` 缓存失效（高屏自动居中）；`PausePanel` / `ClearPanel` / `SprintSettlePanel` / `FinishPanel` 均暴露 `get phase(): ModalPhase`；`pause`/`buyConfirm`/`giveUpConfirm` 接入模版右上叉 `closeRect` 命中。
- **游戏状态、快照投影与路由遮罩统一**：
  - `games/beads/src/game/{state,beads-game}.ts`、`games/beads/src/game/beads-game/{snapshot-projection,control-map,panel-router}.ts`：为 `fail`（含 `giveUpConfirm`）与 `buyConfirm` 补 `ModalLifecycle`；快照投影 6 组 `ModalPhase` + `progress`；`ControlMap` 接入 `pause`/`buyConfirm`/`giveUpConfirm` 右上叉按压态。
  - `games/beads/src/ui/phase-route-binder.ts` & `games/beads/src/game/beads-shell.ts`：`PhaseModal` 增 `'rank'` 独立路由（`syncPhase` 增可选 `rankVisible = false`，榜单开时压顶发 `rank:scrim` + `rank`）；`PhasePageDrawers` 增可选 `phaseScrimProgress?: (name: PhaseModal) => number`；6 条对局 modal 路由全切 `dialogRouteScrim('normal', ...)`。
- **对局侧 7 弹窗 + 回放结束卡视图全量迁移**：
  - `games/beads/src/view/{view-model,timeout-view,timeout-view-model,replay-page}.ts`：8 个弹窗全部改调 `drawDialogTemplate`（零残留 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`/`drawDialogActionButton`）；`buildBeadsView` 对 `buyConfirm` 发平级前置 `'buy:scrim'` + `'buy'`；`replay-page.ts` 对 `replay-end` 发平级前置 `'replay-end:scrim'` + `'replay-end'`；`buildPhasePanel` 移除内联 `drawRankPanel` 改为 `case 'rank'` 路由分派；全部内容过 `frameX/frameY/frameLen/frameFont`（K-186）、复用模块级缓冲（热路径零分配）。
- **架构门禁 §20-1 收紧、视觉登记与金样官采**：
  - `tools/scripts/check-architecture.mjs`：`UI_KIT_FILES` 纳入 `view/dialog-template.ts` 与 `view/dialog-shell.ts`；`§20-1` 机械禁直调 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`/`drawDialogActionButton`，并在 `runSelftest()` 补正反用例；
  - `docs/architecture/ui-architecture-beads.md §12` 登记包 3 全部预期视觉变更；干净隔离 worktree 重抓 `wxg-t-298-ui-golden.json`（仅 5 个对局弹窗态更新，`main-menu`/`play` 与 4 个菜单弹窗态 sha 逐字节零漂移）；新增 `games/beads/tests/dialog-template-play.test.ts`；执行 `pnpm run framework:sync`。

## 3. 接口、数据与数值契约

> ⛔ 新常量属表现层不进 `systems-index.md §3`（K-052）；零裸 hex/rgba（`§20-2`）；`view/` 下 `ModalPhase` 变量恒名 `modalState`（`§20-3`）；热路径零分配、内容一律过 `frameX/frameY/frameLen/frameFont`（K-186）；`clip`/`unclip` 零叠套（ADR-0037）。

### 3.1 包 3 全部 8 弹窗模版映射表（逐项锁定）

| # | 弹窗 | `size` | 底部钮数 | `showClose` | `contentFrame` | `clipContent` | 底部按钮规范（左 → 右） | 标题（缺省 `titleFill` = 暖杏金 `#F9D8A7`） |
|---|---|---|---|---|---|---|---|---|
| 1 | 暂停 | `tall` | `2` | `true`（点=`resume`） | `false` | `true` | 重玩本关/今日/冲刺/重新开始(`cancel`) / 回主菜单·回展厅(`cancel`) (`216×76` 距 24)；上方「继续」400×128 +「托管」400×112 留内容区 | `'pause'` / `'暂停'` |
| 2 | 时间到 | `revive ? medium : short` | `0` | `true`（点=`dismiss`） | `false` | `false`（底提示居中留白带） | 内容区留特化大钮「继续本关」426×154 +「重试本关」417×137（模版 0 钮） | `'failTimeout'` / `'时间到'` |
| 3 | 放弃确认 | `short` | `2` | `true`（点=`confirm-no`） | `true` | `true` | 取消(`cancel`) / 确定放弃(`confirm`) (`216×76` 距 24) | `'giveUpConfirm'` / `'确定放弃本关？'` |
| 4 | 购买确认 | `short` | `2` | `true`（点=`buy-cancel`） | `true` | `true` | 取消(`cancel`) / 确定(`confirm`) (`216×76` 距 24) | `'buyConfirm'` / `COPY_TOKENS.powerup_buy_confirm_title` |
| 5 | 过关结算 | `medium` | `3` | `false` | `false` | `false`（保留右上临时「回放」入口） | 下一关·查看结果·再拼一次·好友榜(`confirm`) / 重玩·分享·冲高分(`cancel`) / 回主界面·回展厅(`cancel`) (`146×76` 距 14) | `'clear'`/`'clearZen'`/`'clearDaily'` |
| 6 | 冲刺结算 | `medium` | `2` | `false` | `true` | `true` | 再来一局(`confirm`) / 返回关卡(`cancel`) (`216×76` 距 24) | `'sprintSettle'` / `'冲刺结束'` |
| 7 | 通关画面 | `tall` | `3` | `false` | `false` | `true` | 重玩第 1 关(`confirm`) / 炫耀一下(`confirm`) / 回主菜单(`cancel`) (`146×76` 距 14) | `'finishAll'`/`'finishChapter'` |
| 8 | 回放结束 | `short` | `2` | `false` | `bot-demo: true / own: false` | `true` | 重播·再看一遍(`confirm`) / 退出(`cancel`) (`216×76` 距 24) | `'replayEnd'`/`'demoEnd'` |

### 3.2 内容区防溢与精准布局契约（全部锚定 `layout.content`，零裁切溢出）

1. **暂停（`509×694`）**：`resume`（400×128）与 `toggle-assist`（400×112）间距 24、总高 264 垂直居中于 `content`（`264 ≤ 694`）；底双钮 `restart`/`go-menu` 直取 `dlg.buttons[0..1].hit`；右上叉 `closeRect` 直取 `dlg.closeHit!`（点击与 `resume` 同语义，`pressedButton` 独立报 `'pause-close'` 防按下 ✕ 时误亮「继续」钮）。
2. **时间到（`medium` `456×382` / `short` `456×208`）**：
   - `medium` 档：`continueBtn` 426×154（顶距 `content` 顶 24）+ 间距 28 + `retryBtn` 417×137 = `343 ≤ 382`；`failHint` 落牌底留白带中线（`plate.y + 45`）；
   - `short` 档：副标「本关已续时」中心 `content` 顶下 18 + `retryBtn` 417×137（顶距 `content` 顶 42）= `179 ≤ 208`；`failHint` 落牌底留白带中线（`plate.y + 45`）；
   - `dismissHitRect` / `dismissRect` 分别对齐 `dlg.closeHit!`（56²）与 `dlg.closeCenter!`（44²）。
3. **放弃确认 & 购买确认（`short` `456×74`）**：单行正文（「本局进度将丢失」/「花 {n} 豆」，字号 28–35px）居中于 `content`（`y = content.y + content.h / 2`，上下留白 ≥19.5px）；`closeRect = dlg.closeHit!`（命中返 `'confirm-no'` / `'buy-cancel'`）。
4. **过关结算（`medium` `456×256`）**：自 `top = content.y + content.h` 下推：
   - 3 颗金星（直径 76，间距 16，总宽 `260 ≤ 456`）：中心 `top - 44`（占 `6..82`）；禅意态作品名居中同位；
   - 用时行（38px）：中心 `top - 114`（占 `95..133`）；
   - 奖励行（`+N 豆` + 可选 `▶ 2× 领豆` 胶囊 `176×56`、热区 `176×88` 右齐 `content` 右缘）：中心 `top - 176`（胶囊视觉占 `148..204`；2× 可见时 `+N 豆` 中心左移至 `content.x + (content.w - 176) / 2`）；
   - 差距提示 / 每日品质分行（28/35px）：中心 `top - 232`（占 `214..250 ≤ 256`）；
   - 临时「回放」钮：`160×96` 相对牌框锚位 `x = plate.x + plate.w - 170, y = plate.y + plate.h - 108`（或保留 `REPLAY_ENTRY_X`/`BOTTOM + dialogShiftY()`），经 `frameX/frameY/frameLen/frameFont` 换算，无录像隐藏零热区。
5. **冲刺结算（`medium` `456×256`）**：`top = content.y + content.h`：`NEW BEST` 角标（168×32）水平居中于 `top - 22`（仅 `isNewBest` 绘，彻底消除 64px 标题碰撞）；3 行统计（`pitch = 52`，`scoreY = top - 78`，末行 `top - 182`，占 `~202 ≤ 256`）；`labelX = content.x + 88`，`valueX = content.x + content.w - 104`。
6. **通关画面（`tall` `509×694`）**：`top = content.y + content.h`：
   - 顶部 3 段庆祝色带（高 10，宽 `content.w`，落 `top - 10`）；总星行 `totalY = top - 34`；
   - 星级总览行（宽 `476 ≤ 509`，单行高 `42` 距 `6`、基准 `pitch = 48`；9 行占 `426px`，底缘 `top - 486`；`levelCount > 9` 时仍产全部 `rows` 但按 `clipContent: true` 裁切于内容区不溢板，且 `rows` 几何仍在按钮之上）；
   - 作品陈列条（`shelf`）：夹在 `min(rowsBottom, content.y + 188)` 与 `content.y + 8` 之间（9 关时余域 ≥190px，格边上限 `FINISH_SHELF.cellMax`，零溢出）。
7. **回放结束卡（`short` `456×74`）**：`own-last` 标题 `'回放结束'`（无副文、`contentFrame: false`）；`bot-demo` 标题 `'演示结束'` + 副文「机器人完成了第 N 关」居中于 `content`（`contentFrame: true`）；`hitReplayPage(x, y, true)` 按钮热区直取 `computeDialogLayout('short', 2, false).buttons[0..1].hit`。

### 3.3 导出签名扩展与变更（精确锁定）

- `games/beads/src/config/tuning/dialog.ts`：`DialogTitleKey` 增 `'replayEnd' | 'demoEnd'`。
- `games/beads/src/systems/pause-panel.ts`：`PausePanelLayout` 增 `readonly closeRect: PanelRect`；`PausePanel` 增 `get phase(): ModalPhase`。
- `games/beads/src/systems/fail-panel.ts`：`FailConfirmLayout` 增 `readonly closeRect: PanelRect`；`hitFailConfirm` 命中 `closeRect` 返 `'confirm-no'`。
- `games/beads/src/systems/buy-confirm-panel.ts`：`BuyConfirmLayout` 增 `readonly closeRect: PanelRect`；`hitBuyConfirm` 命中 `closeRect` 返 `'buy-cancel'`。
- `games/beads/src/systems/{clear-panel,sprint-settle,finish-panel}.ts`：均增 `get phase(): ModalPhase`；`FinishPanelLayout` 增 `readonly panel: PanelRect`。
- `games/beads/src/game/state.ts`：`BeadsSnapshot` 增 `panelModalState` / `clearPanelModalState` / `clearPanelProgress` / `finishPanelModalState` / `sprintSettleModalState` / `failModalState` / `failProgress` / `buyConfirmModalState` / `buyConfirmProgress`（均带安全默认值 `'closed'` / `0`，旧单测构造快照零破坏）。
- `games/beads/src/view/view-model.ts`：`PlayPanelName` 增 `'rank'`（`'pause' | 'clear' | 'fail' | 'sprint-settle' | 'finish' | 'rank'`）。
- `games/beads/src/ui/phase-route-binder.ts`：`PhasePageDrawers` 增可选 `phaseScrimProgress?: (name: PhaseModal) => number`；`syncPhase(phase, mode, clearPanelVisible = true, rankVisible = false)`。
- `games/beads/src/view/rank-view.ts`：`drawRankPanel(builder, palette, view, reduceMotion = false)`（撤除 `inlineScrim` 遗留参数；同步更新唯一菜单调用方 `view/meta-view.ts`）。

### 3.4 架构门禁 `§20-1` 收紧契约

- `tools/scripts/check-architecture.mjs`：
  - `UI_KIT_FILES` = `new Set(['view/ui-theme.ts', 'view/palette.ts', 'view/modal-frame.ts', 'view/dialog-shell.ts', 'view/dialog-template.ts'])`；
  - `beadsUiViolations` 中 `§20-1` 新增拦截：非 `UI_KIT_FILES` 出现 `\bdrawDialog(?:Plate|Title|Close|ActionButton)\s*\(` 直接报 `§20-1` 违规（`"禁止绕过 drawDialogTemplate 直接调用 DialogShell 四件套"`）；原 `scrimFill + drawPaperPanel` 规则保留（允许 `drawModalFrame` 或 `drawDialogTemplate`）；
  - `runSelftest()` 新增正反用例（负例：`view/bad-dialog.ts` 调 `drawDialogPlate(` 必报 `§20-1`；正例：`view/dialog-template.ts` 放行 + `view/good-dialog.ts` 调 `drawDialogTemplate(` 放行）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- （本包**无新增生产源文件**，零新增 `.ts.meta` 风险；允许新增 1 份定向回归测试文件：`games/beads/tests/dialog-template-play.test.ts`）

### 允许修改
- `games/beads/src/config/tuning/dialog.ts`
- `games/beads/src/config/tuning/menu.ts` / `games/beads/src/config/tuning/timeout-panel.ts` / `games/beads/src/config/tuning/replay-ui.ts` / `games/beads/src/config/tuning/motion.ts`（仅当需补内容带几何常量或随 `clear` 模版联动 `CONFETTI_NOFLY_YMIN/YMAX`〔一轮盲审追认〕；⛔ 不删既有导出字段、⛔ 不动 `systems-index.md §3` 冻结值）
- `games/beads/src/systems/pause-panel.ts`
- `games/beads/src/systems/fail-panel.ts`
- `games/beads/src/systems/buy-confirm-panel.ts`
- `games/beads/src/systems/clear-panel.ts`
- `games/beads/src/systems/sprint-settle.ts`
- `games/beads/src/systems/finish-panel.ts`
- `games/beads/src/systems/replay-transport.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`（〔执行批 2026-12-10 用户拍板扩白，一轮盲审修正路径笔误〕仅 `PANEL_SHARD_FIELDS` 登记 §3.3 新增 9 快照字段，机械门禁 `snapshot-shards.test.ts` 覆盖体检必需）
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/control-map.ts`
- `games/beads/src/game/beads-game/panel-router.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/ui/phase-route-binder.ts`
- `games/beads/src/view/view-model.ts`
- `games/beads/src/view/timeout-view.ts`
- `games/beads/src/view/timeout-view-model.ts`
- `games/beads/src/view/replay-page.ts`
- `games/beads/src/view/rank-view.ts`
- `games/beads/src/view/meta-view.ts`（仅同步 `drawRankPanel` 去掉 `inlineScrim` 实参的一行）
- `tools/scripts/check-architecture.mjs`（仅 `UI_KIT_FILES`、`§20-1` 收紧与 `runSelftest` 正反用例）
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 追加包 3 视觉变更登记行；⛔ 不改任何 `##`/`###` 标题）
- `games/beads/cocos/assets/scripts/game/**`（仅 `pnpm run framework:sync` 自动镜像产物，⛔ 手改）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅干净隔离树官方 `ui-golden-capture.ts --dump` 重抓产物，⛔ 手改）
- `games/beads/tests/ui-golden-scenes.ts`（仅必要时调稳态推进；⛔ 不改 11 态清单与 `TEN_UNITS`）
- 关联测试同步（仅同步已变更的坐标/色值/按钮尺寸/遮罩色/容器计数断言，⛔ 削弱语义覆盖）：
  - `games/beads/tests/{pause-modal,pause-settings,fail-confirm,timeout-view,powerup-buy-confirm,clear-panel,clear-coins,sprint-settle,finish-panel,replay-page,replay-facility,result-panel,rank-panel,phase-route-binder,beads-shell,dialog-center,dialog-template,dialog-shell,modal-scrim-layer,ui-input-timing,ui-golden,architecture-features,positive-iaa,zen-mode,daily-challenge,poster-share,p3-pressed-shelf,view-model,snapshot-projection,snapshot-shards,bead-style-settings,confetti,iron-finale}.test.ts`（后 4 项及 `dialog-shell` 经一轮盲审追认，属合法连锁适配）
- `production/specs/beads-dialog-template-play/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）及工作树全部预存脏件（`games/beads/src/view/wood-controls.ts` 及镜像、`games/breakout/**`、`games/beads/package.json`、`games/beads/cocos/package.json`、`profiles/**`、`settings/**`、`dialog-template.ts.meta`，K-045/K-137/K-243）
- ⛔ 任何已闭环的菜单侧 10 弹窗视图与 `meta-layout.ts`（`meta-view.ts` 仅允许同步 `drawRankPanel` 去掉 `inlineScrim` 的 1 行）
- ⛔ `packages/framework/**`、`games/beads/design/gdd/systems-index.md`、任何纹理图片删除或修改（旧 `pauseBoard`/`clearPanelBoard` 纹理留后续资产清理单）

## 5. Out of Scope（明确不做）

- ❌ 删除旧纹理文件（`ui_pause_board` / `ui_clear_panel_board` / `ui_btn_clear_*` 等及其 `.meta`）与 `beads-blit-carrier.ts` 清理（留独立资产瘦身单）
- ❌ 修改菜单侧 11 弹窗视觉或布局（已在包 2 闭环，金样菜单 4 态与 `main-menu`/`play` 须逐字节零漂移）
- ❌ 改动 `systems-index.md §3` 冻结数值、新增或修改任何贴图/音效资产
- ❌ 处理工作树预存脏件 `wood-controls.ts`（由用户单独处置）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 对局侧 7 弹窗 + 回放结束卡全量切入 `DialogTemplate`
- **WHEN** 逐一打开暂停 / 时间到（可续时 & 仅重试）/ 放弃确认 / 购买确认 / 过关（普通 & 禅意 & 每日）/ 冲刺结算 / 通关（本章 & 全通）/ 回放结束（回放 & 演示）
- **THEN** 全部 8 弹窗经 `drawDialogTemplate` 渲染；标题恒暖杏金 `#F9D8A7` 64px 带投影；底板严格居中于三档预设（`tall`/`medium`/`short`）并随 `750×1625` 高屏 `dialogShiftY()` 对齐 `liveDesignHeight()/2`；底钮行严格符合 `DIALOG_BUTTON_ROW`（高 76、热区 ≥88、2 钮 216 距 24 / 3 钮 146 距 14）；`pause`/`timeout`/`giveUpConfirm`/`buyConfirm` 具备 44² 右上叉，`clear`/`sprint-settle`/`finish`/`replay-end` 隐叉；全仓非 `UI_KIT_FILES` 零残留 `DialogShell` 四件套直调。

### Scenario 2: 绘制与命中同源（§20-4）与右上叉/高屏回归
- **WHEN** 在 `750×1334` 与 `750×1625` 高屏分别点击各弹窗右上叉、底钮行与内容区特化钮（暂停继续/托管、时间到续时/重试、过关 2× 领豆/回放）
- **THEN** 全部热区坐标与 `computeDialogLayout` 产出重合；暂停点右上叉恢复对局（`'resume'`）；购买确认点右上叉取消购买（`'buy-cancel'`）；放弃确认点右上叉取消放弃（`'confirm-no'`）；结算类强决策弹窗牌外点击零响应（守 `input-control §2.3`）；`checkUiContainerOrder` 零报错。

### Scenario 3: Q 弹动效、K-186 缩放与全路由深蓝灰平级遮罩
- **WHEN** 在入场中途帧（`t = 1/60s..100ms`）、稳态帧（`≥250ms`）与 `reduceMotion = true` 分别采样 6 条对局 modal 路由、`buyConfirm`、`replay-end` 与对局侧 `rank`
- **THEN** 所有遮罩色统一为深蓝灰 `rgb(42,46,67)` 0.5 且全部位于平级前置 `{name}:scrim` 容器（`pause:scrim`/`clear:scrim`/`fail:scrim`/`sprint-settle:scrim`/`finish:scrim`/`rank:scrim`/`buy:scrim`/`replay-end:scrim`），容器内零内联遮罩；入场中途 `scale` 同比过冲且全子件经 `frame*` 缩放（含 `rank-view.ts` 纸 chip 与空态卡）；`reduceMotion = true` 时 `scale === 1`。

### Scenario 4: 边界态、叠层与异常防线
- **WHEN** ① 对局过关/每日通关打开好友榜再关闭；② 倒计时归零 → 点 ✕ 进放弃确认 → 点 ✕ 或「取消」返回时间到 → 点「确定放弃」回主菜单；③ `buyConfirmPrice === 0`；④ `finish` 在 `levelCount = 1 / 8 / 9 / 12` 下渲染；⑤ `clear` 无录像与 `clearDoubleAvailable = false`；⑥ `replay` `ended = false` 与 `bot-demo` `ended = true`
- **THEN** ① 对局 `rank` 独立压顶（`rank:scrim` + `rank`）、关闭后完整回到下层 `clear`；② 放弃确认独立渲染不叠穿时间到文字、取消后回到时间到；③ 零 `buy:scrim`/`buy` 容器；④ `finish` 零溢出零抛错；⑤ 无录像隐藏回放钮且零热区、2× 不可用时 `+N 豆` 回归居中；⑥ 回放未结束零 `replay-end*` 容器，结束正确渲染对应文案与热区。

### Scenario 5: `§20-1` 机械守卫、金样本官采与零回归
- **WHEN** 在干净隔离 worktree（从已提交 HEAD 迁出，绝不带入主树脏件 `wood-controls.ts`，K-246/K-248）跑官方 `ui-golden-capture.ts --dump` 重抓金样，再运行 `check:arch`、`selftest:fast`、`framework:sync:check` 与全量 `vitest`
- **THEN** `check:arch` 与 `check:arch:selftest` 含 `§20-1` 新正反用例全绿；金样仅 5 个对局弹窗态（`pause`/`clear`/`fail`/`sprint-settle`/`finish`）更新且全部登记 `ui-architecture-beads.md §12`，**`main-menu`、`play` 与菜单 4 弹窗态（`level-select`/`level-select-mid`/`settings`/`signin`）`sha` 逐字节零漂移**；干净隔离树 `beads` 全量单测与 `verify` 全绿。
