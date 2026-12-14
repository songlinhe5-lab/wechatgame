# Tasks: 阶段 2 首单——道具价格梯度落码（150/80/60）与从容一局

> 关联 Spec：`production/specs/beads-phase2-powerup-price-and-calm-mode/spec.md` ｜ Task ID：`WXG-T-1270`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase2-powerup-price-and-calm-mode/`：
1. 完整阅读 `production/specs/beads-phase2-powerup-price-and-calm-mode/` 下的 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源（`systems-index.md §3.5–3.7`、`sec3-6-powerup-price-gradient-change.md`、`phase1-p0-bot-sim-20261210.md`、`K-038/K-053/K-174/K-186/K-190/K-243/K-245`）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L6、热路径零分配、色值进 palette、禁止 Math.random()、禁止新增 `games/beads/src/**/*.ts`、禁止改动 `packages/framework/**` 与 `wxg-t-298-ui-golden.json`）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 文档先行——同步 §3.5 / §3.6 / §3.7 冻结真源与变更单（v2.23）
  - [x] SubTask 1.1: 更新 `systems-index.md` 与 `systems-index-changelog.md`
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`
    - **具体改法**：版本号推进至 `v2.23`（任务号 `WXG-T-1270`）；§3.6 将 `POWERUP_BUY_PRICE` 按 K-053 划线留档，新增原子行 `POWERUP_BUY_PRICE_WINDOW = 150`、`POWERUP_BUY_PRICE_RANDOM = 80`、`POWERUP_BUY_PRICE_TRAY = 60`（标注派生表 `POWERUP_BUY_PRICES`）；§3.5/§3.7 新增从容一局三原子行 `CALM_MODE_FAIL_STREAK = 2`、`CALM_MODE_TIME_MULTIPLIER = 1.2`、`CALM_MODE_STAR_CAP = 1` 及运行期钳制 `LEVEL_TIME_MAX` 说明；changelog 补记 `v2.23` 行。
    - **验证命令**：`pnpm run check:frozen-values`（此时代码尚未改完，核对解析无格式错误）
  - [x] SubTask 1.2: 回写 `powerups-v2.md` §5.3-h 与 `sec3-6-powerup-price-gradient-change.md`
    - **目标文件**：`games/beads/design/gdd/powerups-v2.md`、`games/beads/design/proposals/sec3-6-powerup-price-gradient-change.md`
    - **具体改法**：`powerups-v2.md` §5.3 追加 §5.3-h 引用 `sec3-6-powerup-price-gradient-change.md` 与 207 关 Bot 核验结论（保留 §5.3-g 按 K-053）；变更单表头标注已随 `v2.23`（`WXG-T-1270`）采纳落码。
    - **验证命令**：`pnpm run check:links`

- [x] Task 2: Part A——道具价格梯度落码（150 / 80 / 60）与测试随迁
  - [x] SubTask 2.1: 修改 `tuning/gameplay.ts` 与 `copy-tokens.ts`
    - **目标文件**：`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/config/copy-tokens.ts`
    - **具体改法**：移除 `POWERUP_BUY_PRICE` 单值常量，新增 `POWERUP_BUY_PRICE_WINDOW = 150`、`POWERUP_BUY_PRICE_RANDOM = 80`、`POWERUP_BUY_PRICE_TRAY = 60` 与冻结表 `POWERUP_BUY_PRICES`；`powerupBuyPrice(type)` 改为返回 `POWERUP_BUY_PRICES[type]`；订正 `copy-tokens.ts:68` 注释中的旧价 `20/30/45` → `150/80/60`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:frozen-values`
  - [x] SubTask 2.2: 随迁既有道具单测断言
    - **目标文件**：`games/beads/tests/powerups.test.ts`、`games/beads/tests/powerup-buy-confirm.test.ts`
    - **具体改法**：将原依赖 `POWERUP_BUY_PRICE = 100` 的断言更新为三型 `150 / 80 / 60`（移除对已退役 `POWERUP_BUY_PRICE` 的引用），保持断言强度只增不减。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerups.test.ts tests/powerup-buy-confirm.test.ts tests/dialog-template-play.test.ts`

- [x] Task 3: Part B 核心逻辑——从容一局常量、连败状态机、1★ 封顶与崩溃快照兼容
  - [x] SubTask 3.1: 新增从容一局常量与纯函数
    - **目标文件**：`games/beads/src/config/tuning/gameplay.ts`
    - **具体改法**：导出 `CALM_MODE_FAIL_STREAK = 2`、`CALM_MODE_TIME_MULTIPLIER = 1.2`、`CALM_MODE_STAR_CAP = 1` 与 `calmSecondsFor(levelTime, starTierK?)`（`Math.min(Math.round(tierSecondsFor(levelTime, 1, starTierK) * CALM_MODE_TIME_MULTIPLIER), LEVEL_TIME_MAX)`）；`computeClearStars` 追加可选末尾参数 `calmMode = false`，为真时返回 `{ ratio, stars: CALM_MODE_STAR_CAP }`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:frozen-values`
  - [x] SubTask 3.2: 接入 `BeadsGame` 连败计数、可选从容重开与崩溃快照保真
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/game/crash-snapshot.ts`、`games/beads/src/game/beads-game/crash-snapshot-io.ts`
    - **具体改法**：按 `spec.md §3.2` 维护 `_failStreakLevelKey` / `_failStreakCount` / `_calmMode`、导出只读 `calmMode` / `calmOfferAvailable`、扩展 `retryLevel(calmMode = false)`（非资格态强制回退普通局）、过关 `computeClearStars` 透传 `this._calmMode`；崩溃快照追加可选 `calmMode?: boolean`（缺省 `false`，不升 `CRASH_VERSION`，恢复置于 `setupLevel` 之后）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/in-level-snapshot.test.ts tests/revive.test.ts`
  - [x] SubTask 3.3: 扩展扁平快照与分片投影（热路径零分配）
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`（及按需随迁 `tests/snapshot-shards.test.ts`、`tests/snapshot-projection.test.ts`）
    - **具体改法**：`BeadsSnapshot` 新增 `calmMode`（`PLAY_SHARD_FIELDS`）与 `calmOfferAvailable`（`PANEL_SHARD_FIELDS`），初值 `false`；`SnapshotSource` 补 getter 原地写入零分配。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts`

- [x] Task 4: Part B 失败面板与对局/结算视图（同源命中 + 默认态零漂移）
  - [x] SubTask 4.1: 扩展失败面板布局、命中路由与控件映射
    - **目标文件**：`games/beads/src/systems/fail-panel.ts`、`games/beads/src/game/beads-game/panel-router.ts`、`games/beads/src/game/beads-game/control-map.ts`
    - **具体改法**：按 `spec.md §3.3` 扩展 `FailPanelAction` 增 `'calm-retry'`、`failPanelLayout(reviveAvailable, calmOfferAvailable = false)` 四态缓存（`calmOfferAvailable=false` 逐像素不变）、`hitFailPanel` 透传；`PanelRouter` 与 `ControlMap` 透传 `calmOfferAvailable` 并路由 `'calm-retry'` → `retryLevelCalm()`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/revive.test.ts tests/fail-confirm.test.ts tests/dialog-center.test.ts tests/camera-phase-gate.test.ts tests/phase-input-realchain.test.ts`
  - [x] SubTask 4.2: 接入失败弹窗 ViewModel/View、顶栏关标与结算页提示
    - **目标文件**：`games/beads/src/view/timeout-view-model.ts`、`games/beads/src/view/timeout-view.ts`、`games/beads/src/view/play-page.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：`createTimeoutViewModel` 预分配 4 按钮槽、`drawTimeoutView` 在 `calmOfferAvailable` 为真时绘制「从容一局」钮（全部走色板令牌与 `frame*` 换算，⛔ 禁止裸 hex）；`play-page.ts` 仅 `snap.calmMode && snap.mode === 'normal'` 时关标后缀 ` · 从容一局`；`view-model.ts::drawClearContent` 在 `snap.calmMode` 时展示 `从容一局 · 封顶1★` 并抑制「再快 X 秒」提示。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/play-page.test.ts tests/clear-panel.test.ts tests/dialog-content-play.test.ts`

- [x] Task 5: 专项测试补齐、Cocos 镜像同步与全量门禁
  - [x] SubTask 5.1: 新增专项单测覆盖 `spec.md §6` 全部 6 个验收场景
    - **目标文件**：`games/beads/tests/powerup-price-and-calm-mode.test.ts`
    - **具体改法**：覆盖 ① 三道具 150/80/60 价格、文案、扣款与 149/80/59 边界；② 连败 1 次不触发、连败 2 次经真输入链（`tapDesign` 命中 `calm-retry` 矩形，K-038）开启从容一局、热区 ≥ 88 与零重叠断言；③ 极快通关硬封顶 1★、零额外豆与结算文案；④ `calmSecondsFor` 1200s 钳制、`L00206` 683s 不截断、跨关/过关清零、`daily`/`zen`/`sprint` 隔离、未达阈值强调 `retryLevel(true)` 拦截；⑤ 从容局崩溃恢复后仍 1★ 封顶 + 老 v1 快照无 `calmMode` 字段兼容；⑥ `ui-golden` 默认 11 态零漂移由 `ui-golden.test.ts` 守。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-price-and-calm-mode.test.ts`
  - [x] SubTask 5.2: 同步 Cocos 镜像并跑通全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（镜像自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 同步受改 `.ts` 文件至 Cocos 镜像，核对 `git status` 严守白名单且零 `.meta` 改动；跑全量门禁并更新 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1
- Task 4 depends on Task 3
- Task 5 depends on Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P1]** `games/beads/src/systems/fail-panel.ts:120-124` — 双大钮档（`reviveAvailable && calmOfferAvailable`）y-up 坐标系颠倒，导致「继续本关（revive）」落到内容区底部、「从容一局（calm-retry）」反落到顶部，与 `spec.md §3.3` 及同文件第 108 行注释相反
  - **目标文件**：`games/beads/src/systems/fail-panel.ts`（+ 同步 Cocos 镜像 `games/beads/cocos/assets/scripts/game/systems/fail-panel.ts`）、`games/beads/tests/powerup-price-and-calm-mode.test.ts`
  - **修改要求**：`buildCalmLayout(true)` 改按 y-up（`content.y` 为下缘、`content.y + content.h` 为上缘）计算：`const reviveY = content.y + content.h - CALM_BTN_TOP - g.continueBtn.h;`、`const calmY = reviveY - CALM_BTN_GAP - CALM_BTN_H;`；并在 `tests/powerup-price-and-calm-mode.test.ts` 场景 2 补强方位断言（`expect(revive.rect.yMin).toBeGreaterThan(calm.rect.yMax)` 且两钮均严格落于 `computeDialogLayout('medium', 2, false).content` 范围内）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-price-and-calm-mode.test.ts tests/revive.test.ts tests/dialog-center.test.ts tests/ui-golden.test.ts`
  - **完成记录**（2026-12-14 返工）：算式已按给定两行公式改 y-up（revive 在上 / calm 在下）；场景 2 补方位断言 `revive.rect.yMin > calm.rect.yMax` 与两钮 content 内嵌断言；变异自证（还原旧算式 ⇒ `expected 540 to be greater than 808` 红）后修复复绿；定向套件 4 文件 55 测全绿。

- [x] `T-Fix-02` **[P1]** `games/beads/src/view/timeout-view.ts:93-94, 137` — `calm-retry` 按钮文字锚 `anchorScale = h / GEO.continueBtn.h` 使用已缩放的 `h`，随后又传入 `frameLen(geo, ... * anchorScale)`，在 Q 弹入场动画（`geo.scale ≠ 1`）期间二次乘以 `geo.scale`（违反 `K-186`），导致主副文案偏离按钮中心
  - **目标文件**：`games/beads/src/view/timeout-view.ts`（+ 同步 Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/timeout-view.ts`）、`games/beads/tests/powerup-price-and-calm-mode.test.ts`
  - **修改要求**：改为用未缩放设计高计算比例 `const designH = r.yMax - r.yMin; const anchorScale = calm ? designH / GEO.continueBtn.h : 1;`；并在 `tests/powerup-price-and-calm-mode.test.ts` 新增一条在 `modalState = 'opening'`、`progress = 0.5`（`scale ≠ 1`）下渲染 `calm-retry` 按钮（含 `reviveAvailable=true` 96px 高档）的断言，验证主行与副行文字 y 坐标严格位于缩放后按钮矩形 `[y, y + h]` 内部且同比居中。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-price-and-calm-mode.test.ts tests/ui-golden.test.ts`
  - **完成记录**（2026-12-14 返工）：`anchorScale` 改用未缩放 `designH`（K-186）；新增 opening(progress=0.5, scale≠1) 缩放态测试——主/副行 dy 严格同比（×scale）、文字 y 严格落于缩放后钮框、水平居中；变异自证（还原旧算式 ⇒ dy 差 0.422 > 0.005 红）后修复复绿；金样零漂移。

- [x] `T-Fix-03` **[P1]** `games/beads/src/game/beads-game.ts:2784` & `games/beads/tests/powerup-price-and-calm-mode.test.ts:406-424` — 扣心单测声明了 `gateCalls` 却从未断言（虚假覆盖），且 0 心时点「从容一局」经 `_gateRunStart(() => this.retryLevel())` 补心回调丢失 `calmMode` 参数
  - **目标文件**：`games/beads/src/game/beads-game.ts`（+ 同步 Cocos 镜像 `games/beads/cocos/assets/scripts/game/game/beads-game.ts`）、`games/beads/tests/powerup-price-and-calm-mode.test.ts`
  - **修改要求**：① `beads-game.ts:2784` 改为 `this._gateRunStart(() => this.retryLevel(calmMode))`（同步更新紧邻注释；回调执行时仍经 `calmMode && this.calmOfferAvailable` 重验）；② 场景 2 补齐 `expect(gateCalls).toBe(2)`（1 次普通重开 + 1 次从容重开），并补测 `canStartRun` 返回 `false` 时阻断进局（停在 `game-over`、`calmMode === false`）与 0 心补心后回调仍正确进入从容一局。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-price-and-calm-mode.test.ts tests/revive.test.ts && pnpm run framework:sync:check`
  - **完成记录**（2026-12-14 返工）：① gate 回调改 `() => this.retryLevel(calmMode)` + 注释同步（回调执行仍经 `calmMode && calmOfferAvailable` 重验）；② 场景 2 补 `expect(gateCalls).toBe(2)`；③ 新增 0 心阻断 + 补心续体保留从容意图测试（gateAllow 可切换 + `ad.settle('complete')` 续体重放 ⇒ `calmMode===true`、时钟 = calmSecondsFor、gateCalls===3）；变异自证（还原 `retryLevel()` ⇒ `从容意图跨 gate/广告保留: expected false to be true` 红）后修复复绿；framework:sync 镜像同步 + sync:check 一致。
