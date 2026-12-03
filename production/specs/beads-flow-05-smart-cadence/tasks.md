# Tasks: TODO-FLOW-05 · 取回减税 DEC-1 (2A+2C) 与智能续选 DEC-2

> 关联 Spec：`production/specs/beads-flow-05-smart-cadence/spec.md` ｜ Task ID：`WXG-T-1151`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-flow-05-smart-cadence/`：
1. 完整阅读 `production/specs/beads-flow-05-smart-cadence/spec.md`、`tasks.md`、`checklist.md`，以及 `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（§3.2 / §3.8）、`games/beads/design/gdd/systems-index.md §3`、`games/beads/design/gdd/input-control.md`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止改动 `palette.ts` 与 `SAVE_VERSION`、禁止 `Math.random()`）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾跑 `pnpm run framework:sync && pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、beads 定向及全量 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 冻结常量与 GDD 规格先行落盘
  - [x] SubTask 1.1: 在 `motion.ts` 新增并导出 `SMART_AUTO_SELECT_DELAY_MS = 180`、`TRAY_FULL_ALERT_MS = 500`、`DIRECT_FILL_FLASH_MS = 900`、`SMART_AUTO_SELECT_DEFAULT = true`
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：按 §3.1 常量名与数值新增导出，并加注释锚定 `WXG-T-1151`
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck`
  - [x] SubTask 1.2: 同步登记 `systems-index.md §3`、`systems-index-changelog.md` 与 `input-control.md`（v2.17：§2.1 4b/5a 与 §8-6 2C 裁定）
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/design/gdd/input-control.md`
    - **具体改法**：按 `check:frozen-values` 三方对账格式登记 4 个常量（`NAME=值`），在 `input-control.md` 说明触摸路由 2C 与 API `selectBoardBead` 幂等边界
    - **验证命令**：`pnpm run check:frozen-values`

- [x] Task 2: `BeadsSettings.smartAutoSelect` 持久化与设置 UI 开关接线
  - [x] SubTask 2.1: 在 `save-schema.ts` 新增 `BeadsSettings.smartAutoSelect`（默认 `SMART_AUTO_SELECT_DEFAULT`，读档缺省回落 `true`，⛔ 不改 `SAVE_VERSION`）并在 `game-settings.ts` 支持 `'toggle-smart-auto-select'`
    - **目标文件**：`games/beads/src/game/save-schema.ts`、`games/beads/src/game/beads-game/game-settings.ts`
    - **具体改法**：对齐 `ghostSymbol` 先例，在 `settingsEqual`、`defaultSettings`、`normalizeSettings` 同步接线
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts`
  - [x] SubTask 2.2: 接线 `BeadsGame`、`BeadsShell`、`PausePanelAction`、`MetaViewData` 与 `settings-content.ts` 菜单开关行
    - **目标文件**：`games/beads/src/systems/pause-panel.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-shell.ts`、`games/beads/src/view/meta-types.ts`、`games/beads/src/view/settings-content.ts`
    - **具体改法**：参考 `ghostSymbol` 全链路，`settings-content.ts` 在 `'toggle-ghost-symbol'` 后增加 `'智能续选'` 行
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/settings-content.test.ts`

- [x] Task 3: `DEC-1 (2A + 2C)` 命中、路由与满槽/直填反馈
  - [x] SubTask 3.1: 在 `hit-test.ts` 新增 `hitTrayPanel(x, y, rows, width)`，并在 `BeadsGame._routeTap` 接入 `2A`（`holding`/`free` 槽仍最优先，panel 空白在 `boardSelected` 时触发取回或满槽告警）
    - **目标文件**：`games/beads/src/game/beads-game/hit-test.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：`hitTrayPanel` 复用 `trayLayout(rows, width)`，`_routeTap` 仅在 `playing` 相位且 `slot < 0 && boardSelected !== null` 时命中判断
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/retrieve-landing.test.ts`
  - [x] SubTask 3.2: 在 `board-tap-router.ts` 与 `feedback-fx.ts` 接入 `2C` 路由与满槽/直填视觉反馈，`play-page.ts` 仅在 `trayFullAlertProgress > 0` 时绘制告警描边
    - **目标文件**：`games/beads/src/game/beads-game/board-tap-router.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：复用 `palette` 现有告警色（禁改 `palette.ts`）与 `AUDIO_CLIP_TRAY_FULL`；`trayFullAlertProgress === 0` 时零额外图元
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/misplaced-group.test.ts tests/play-page.test.ts`

- [x] Task 4: `DEC-2` 纯函数决策器与延迟软切入接线
  - [x] SubTask 4.1: 新建 `systems/smart-select.ts`，实现 `decideSmartAutoSelectAfterPlace`（Path A 四级决策树）与 `decideSmartAutoSelectAfterRetrieve`（Path B 黄金连招），零不必要集合分配
    - **目标文件**：`games/beads/src/systems/smart-select.ts`
    - **具体改法**：严格按 `spec.md §3.2` 四级顺序与最近格距离规则实现
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck`
  - [x] SubTask 4.2: 在 `FeedbackFx` 暴露 `hasActiveFlights` / `isColorWaveActive`，在 `BeadsGame` 接线标量挂起槽、`update(dt)` 延迟软切入与所有竞争取消护栏
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：落子清空锚挂起 Path A；`retrieveSelectedGroup` 清空 `boardSelected` 传入暴露格底色位掩码挂起 Path B；软选不增 `tapsPlaying`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts`

- [x] Task 5: 新增全覆盖单测并同步既有受影响测试
  - [x] SubTask 5.1: 新增 `games/beads/tests/smart-cadence.test.ts`，覆盖 `spec.md §6` 全部 8 个场景（含空白边界、满槽部分收纳、取消竞争与存档兼容）
    - **目标文件**：`games/beads/tests/smart-cadence.test.ts`
    - **具体改法**：每个场景至少包含正向与负向/边界断言，禁止削弱既有测试
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts`
  - [x] SubTask 5.2: 若有构造字面量或 `§8-6` 断言受新增设置项或 `2C` 影响，按白名单同步更新并在备注说明
    - **目标文件**：`games/beads/tests/helpers.ts`、`games/beads/tests/save-schema.test.ts`、`games/beads/tests/settings-content.test.ts`（按需）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts tests/save-schema.test.ts tests/settings-content.test.ts tests/retrieve-landing.test.ts tests/misplaced-group.test.ts tests/flight-fx.test.ts`

- [x] Task 6: 镜像同步与全仓门禁自验
  - [x] SubTask 6.1: 同步 Cocos 镜像并复核镜像一致性
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：运行 `pnpm run framework:sync`
    - **验证命令**：`pnpm run framework:sync:check && pnpm run cocos:check`
  - [x] SubTask 6.2: 运行静态检查、定向与全量测试、非短路 `verify`
    - **目标文件**：`production/specs/beads-flow-05-smart-cadence/checklist.md`
    - **具体改法**：逐项跑通并勾选 `checklist.md` 第 1–4 节
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1
- Task 4 depends on Task 1, Task 2, Task 3
- Task 5 depends on Task 2, Task 3, Task 4
- Task 6 depends on Task 5

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P1]** `games/beads/src/game/beads-game.ts` — `_runSmartSelect` 未传 `visibleBounds` 导致树③无视口约束，且 `_applyPanelAction` 遗漏 `'toggle-smart-auto-select'`
  - **目标文件**：`games/beads/src/game/beads-game.ts`
  - **修改要求**：
    1. 在 `_runSmartSelect()` 调用 `decideSmartAutoSelectAfterPlace(...)` 时，基于 `this._layout`、`PUZZLE_BAND`（`yMin..yMax`）与 `0..this.tuning.width` 计算当前可视格范围 `visibleBounds`（使用纯标量计算并复用实例 scratch 对象，保持热路径零分配），作为第 5 参传入 `decideSmartAutoSelectAfterPlace`，确保 Path A 决策树③仅在唯一残余错位组**至少 1 颗落在可视窗内**时才软预选（满足 `spec.md §3.2` / `§6-5` 与蓝本 `§3.2-1`）。
    2. 在 `_applyPanelAction` 的设置转发 `switch` 补入 `case 'toggle-smart-auto-select':`，与 `toggle-ghost-symbol` 保持一致。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts`
  - **执行端备注**：新增 `_computeSmartBounds()` 私有方法（`beads-game.ts` L1744 附近），按 `hitGridCell` 同款无缝网格口径把可视设计矩形（x: `0..tuning.width`；y: `PUZZLE_BAND.yMin..yMax`）换算成格范围，写入构造期一次性建好的 `_smartBounds` scratch（⛔ 零分配）；`_layout` 已折叠相机（丁-3「布局即相机」），无需再读 zoom/offset。`_applyPanelAction` switch 在 `toggle-ghost-symbol` 后补 `case 'toggle-smart-auto-select':`，落 `this._settings.apply(action)`。实测：sc5-a3-offscreen 负例绿（残组屏外 ⇒ 不软选）。

- [x] `T-Fix-02` **[P1]** `games/beads/src/view/play-page.ts` — 满槽告警时未强化 `trayActionableMask` 可直清色块微光点
  - **目标文件**：`games/beads/src/view/play-page.ts`
  - **修改要求**：在 `drawTray` 绘制 `trayActionableMask` 组首槽微光点处，当 `snap.trayFullAlertProgress > 0` 时对命中 `trayActionableMask` 的可直清色块微光点做视觉强化（例如在 `pulse = snap.reduceMotion ? 1 : Math.sin(alert * Math.PI)` 驱动下放大微光点半径 / 拉满 α 并叠绘同源 `TRAY_DOT_INK` 细外环；⛔ 不改 `palette.ts`、不新增裸 hex；`trayFullAlertProgress === 0` 时必须逐字节保持旧图元零变化，守金样零漂移）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/smart-cadence.test.ts tests/ui-golden.test.ts`
  - **执行端备注**：`alert` 声明上提到 `dotA` 之后（微光点块与面板描边共用）。强化形态：`boost = alert>0 ? (reduceMotion?1:Math.sin(alert*π)) : 0`；半径 `TRAY_DOT_RADIUS_PX + 2·boost`（峰值 6px）、α 拉满 `TRAY_DOT_ALPHA_MAX=0.95`、叠绘同源 `TRAY_DOT_INK` 细外环（r+4+2·boost、lineWidth 1、α=boost）。`alert===0` 时 `boost=0`，半径/α/外环分支全数回到旧版逐字节序列，金样 13 例零漂移（`ui-golden.test.ts` 绿）。

- [x] `T-Fix-03` **[P1]** `games/beads/tests/smart-cadence.test.ts`、`games/beads/tests/play-page.test.ts` — 补齐 5 条边界/负向/渲染断言
  - **目标文件**：`games/beads/tests/smart-cadence.test.ts`、`games/beads/tests/play-page.test.ts`
  - **修改要求**：补齐以下 5 条缺失的边界/负向真断言：
    1. `2C` 满槽**部分收纳后再点告警**（3 颗错位组 + 1 空槽 ⇒ 首击 `2C` 收 1 颗、余 2 颗留 `boardSelected` ⇒ 二击 `2C` 触发 `tray:full` + `trayFullAlertProgress > 0`、零 `tray:stored`）；
    2. `DEC-2` **`colorWave` 在播让位门**（单色齐备光带激活期推进 `180ms` 不触发软选，光带结束后放行）；
    3. `DEC-2` Path A 树③ **屏外不可见残组负例**（放大平移使唯一残组完全在视口外 ⇒ 不软选 `boardSelected === null`）；
    4. `2C` 多同色空格时 `hintRow/hintCol` 指向**切比雪夫最近**空格；
    5. `play-page` 渲染断言验证 `trayFullAlertProgress > 0` 时 `trayActionableMask` 微光点确实出现强化图元/放大，且 `trayFullAlertProgress === 0` 时零新增图元。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts tests/play-page.test.ts && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run verify`
  - **执行端备注**：新增 5 条真断言（sc3-2c-nearest / sc4-partial / sc5-a3-offscreen / sc5-wave-gate / play-page T-Fix-02 渲染），⛔ 未削弱既有断言。sc4-partial 实测首击 `tray:stored=1`、二击 `tray:full=1`/`tray:stored=0`/`progress>0`/锚保留；sc5-wave-gate 在 `advance(0.4)` 时 `colorWaveProgress>0` 且 `selectedSlot=-1`，`advance(1.2)` 后放行到 `wantSlot`；sc5-a3-offscreen 通过 `cam.offsetY=300` 把行 0 推出视口，断言 `boardSelected===null`；play-page 渲染断言用 `circle.kind='circle'` 区分 fill 微光点与 stroke 外环，progress=0 零外环、progress=0.5 外环 r=TRAY_DOT_RADIUS_PX+6 且 stroke=TRAY_DOT_INK α=1。全量 vitest 2006 passed / 0 failed（基线 2001 + 新增 5）。
