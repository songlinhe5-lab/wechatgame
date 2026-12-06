# Tasks: TODO-MT-03 禅意无倒计时重拼模式（Zen Mode）

> 关联 Spec：`production/specs/beads-mt-03-zen-mode/spec.md` ｜ Task ID：`WXG-T-1189`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-mt-03-zen-mode/`：
1. 完整阅读 `production/specs/beads-mt-03-zen-mode/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045/046/089/175/243/245` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()、零改 `packages/framework/**` / `SAVE_VERSION` / `§3` / UI 金样）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；完成后运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 内核一等 `zen` 模式与全链路隔离
  - [x] SubTask 1.1: 扩展 `GameMode` 并落地 `BeadsGame.startZenLevel`、倒计时/道具/扩槽/过关零污染与主线游标保护
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：
      - `state.ts`：`GameMode = 'normal' | 'sprint' | 'zen'`（不改 `BeadsSnapshot` 结构与 `snapshot-shards.ts`）；
      - `beads-game.ts`：新增 `startZenLevel(index)` 与 `_zenSavedLevelIndex`（进禅意保存、退回 `exitToMenu` 还原 `mode='normal'` 与原 `_levelIndex`，`goToLevel/startNormal/startSprintRun/restartRun` 清空）；
      - `_stepPlaying`：`this._mode !== 'zen' && this._clockArmed` 才推进 `_timer.tick`；
      - `usePowerup` / `confirmPowerupBuy` / `requestTrayExpand` / `expandTray`：`this._mode === 'zen'` 直接 `return false`；
      - `attachAudioCues` 第四参、`_armPlaceCombo` 与 `_emit` 的 `combo:break(timeout)` 去震门改为 `this._mode !== 'sprint'`；`_isOnboardingActive` 与 Boss 加时保持 `this._mode === 'normal'`；
      - `level-clear` `onEnter` 增加 `game._mode === 'zen'` 隔离分支：不写星/首通/品质分/解锁/档、不发豆、不发 `level:cleared`、不清崩溃快照，正常启动 1400ms 烫熨演出并置 `_clearPanelPending = true`；
      - `retryLevel` 与 `_resetLevelForArtifact` 在 `zen` 态免体力重开且不清除崩溃快照；`debugState` 标识 `'禅L' + (levelIndex + 1)`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 补齐快照投影、HUD/控件路由、崩溃快照与回放录制隔离
    - **目标文件**：`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game/hud-router.ts`、`games/beads/src/game/beads-game/control-map.ts`、`games/beads/src/game/beads-game/crash-snapshot-io.ts`、`games/beads/src/replay/recorder.ts`
    - **具体改法**：
      - `snapshot-projection.ts`：`zen` 下 `remaining = 0`、`timeTotal = 0`、`urgent = false`、`trayCanExpand = false`、`clearReplayAvailable = false`（保持 `projectPlayShard` 写出面单行定义头与 `snapshot-shards.test.ts` 兼容）；
      - `hud-router.ts` & `control-map.ts`：`HudRouterHost` 增 `readonly mode: GameMode`，`zen` 下跳过道具卡与扩槽钮命中；`ControlMap` 增冻结单例 `CLEAR_OPTS_ZEN`；
      - `crash-snapshot-io.ts`：`write()` 在 `zen` 下早退；`capture()` 显式收窄 `CrashMode`；
      - `replay/recorder.ts`：`tick(game)` 首行 `if (game.mode === 'zen') return;`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/in-level-snapshot.test.ts tests/replay-page.test.ts`

- [ ] Task 2: 结算/暂停路由与对局 HUD / 禅意完工视图
  - [x] SubTask 2.1: 扩展 `ClearPanel` 文案与 `PanelRouter` 禅意三钮动作路由
    - **目标文件**：`games/beads/src/systems/clear-panel.ts`、`games/beads/src/game/beads-game/panel-router.ts`
    - **具体改法**：
      - `clear-panel.ts`：导出 `ZEN_CLEAR_PANEL_TITLE = '禅意完工'`，`ClearPanelOptions` 增 `readonly mode?: GameMode`，`clearPanelLabel(id, lastLevel, mode = 'normal')` 在 `zen` 下返回 `'再拼一次' / '分享' / '回展厅'`；
      - `panel-router.ts`：`level-clear` 在 `h.mode === 'zen'` 下将 `'next' → h.retryLevel()`、`'retry' → h.share()`、`'menu' → h.openMenu()`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts`
  - [x] SubTask 2.2: 落地禅意对局 HUD、隐藏道具带与「禅意完工」/ 暂停面板视图
    - **目标文件**：`games/beads/src/view/play-page.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：
      - `play-page.ts`：`snap.mode !== 'zen'` 才调用 `drawPowerupBand`；`drawHud` 在 `snap.mode === 'zen'` 时保留纸胶囊与投影，去除时钟图标与数字、居中绘制柔和 `'禅意模式'`（`palette.textDim`, `UI_FONT.hud`），隐藏左上 `★总星`，保留右上 `LV n/N` 纸 chip；普通/冲刺命令流逐字节不变；
      - `view-model.ts`：`drawClearPanel` 在 `snap.mode === 'zen'` 时绘 `ZEN_CLEAR_PANEL_TITLE`、作品名（`starsY`）与 `'无压烫熨完工'`（`timeY`），隐藏星/豆/差距提示，三钮读 `clearPanelLabel(button.id, snap.clearLastLevel, snap.mode)`；`panelLabel` 暂停面板 `'restart' → '重新开始'`、`'go-menu' → '回展厅'`（零裸 hex）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

- [x] Task 3: 展厅纪念卡三钮入口与壳层闭环
  - [x] SubTask 3.1: 纪念卡底部几何、动作类型、布局与纯视图更新为对称三钮
    - **目标文件**：`games/beads/src/config/tuning/gallery.ts`、`games/beads/src/view/meta-types.ts`、`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/gallery-view.ts`
    - **具体改法**：
      - `gallery.ts`：`cardBack` `{ x: 132, yDown: 1038, w: 156, h: 88 }`、`cardZen` `{ x: 302, yDown: 1038, w: 156, h: 88 }`、`cardShare` `{ x: 472, yDown: 1038, w: 156, h: 88 }`（总览页 `back` 不变）；
      - `meta-types.ts`：`MetaAction` 新增 `'gallery-start-zen'`；
      - `meta-layout.ts`：`galleryCardLayout()` 底部注册 `close-gallery-card` / `gallery-start-zen` / `gallery-share-poster`；
      - `gallery-view.ts`：`drawGalleryCardPage()` 底部绘制「返回 / 禅意重拼 / 分享海报」三钮（`UI_FONT.panelButton`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts`
  - [x] SubTask 3.2: 壳层接线免体力进禅意与退出无缝回展厅保章
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：
      - 新增 `_zenReturnToGallery = false` 与 `_startGalleryZen()`（校验已通关关、零体力闸门、切 `'play'` 并调用 `play.startZenLevel(index)`）；
      - `_applyMetaAction` 分派 `'gallery-start-zen'`；`onCommandApplied` 在 `this.play.mode === 'zen'` 早退；
      - `_openGallery(preserveArc = false)` 支持保留当前 `_galleryArc`；`showMenu()` 若由展厅进入的禅意局退出则自动调 `_openGallery(true)` 回到原章节展厅；`_startLevel` 重置 `_zenReturnToGallery = false`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/beads-shell.test.ts`

- [x] Task 4: 自动化单测补齐、Cocos 镜像同步与全仓总门禁
  - [x] SubTask 4.1: 新增禅意模式全场景单测并同步更新纪念卡底部几何断言
    - **目标文件**：`games/beads/tests/zen-mode.test.ts`（新增）、`games/beads/tests/poster-share.test.ts`
    - **具体改法**：
      - 新增 `zen-mode.test.ts` 完整覆盖 `spec.md §6` Scenarios 1–6（K-089 反假绿 + K-245 多帧不复用快照引用）；
      - 更新 `poster-share.test.ts` Scenario 1 纪念卡底部几何断言以对齐对称三钮（`132 / 302 / 472`, `w=156, h=88`, 间距 `14`），不削弱其余断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/zen-mode.test.ts tests/poster-share.test.ts tests/gallery.test.ts tests/clear-panel.test.ts tests/audio-cadence.test.ts tests/effects-dispatch.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`
  - [x] SubTask 4.2: 同步 16 份 Cocos 镜像并跑通全仓门禁、回填 `checklist.md`
    - **目标文件**：16 份 `games/beads/cocos/assets/scripts/game/**` 镜像件、`production/specs/beads-mt-03-zen-mode/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync`，复跑 `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` / `verify`，逐项回填 `checklist.md` §1–§4 并记录原始输出摘要。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
