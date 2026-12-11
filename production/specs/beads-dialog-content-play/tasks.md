# Tasks: 对话框中间内容区重设计 · 包 2（对局侧 4 弹窗内容样式升级与真机验证）

> 关联 Spec：`production/specs/beads-dialog-content-play/spec.md` ｜ Task ID：`WXG-T-1247` ｜ 强前置依赖：`WXG-T-1246`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-content-play/`（须先确认 `WXG-T-1246` 已合入）：
1. 完整阅读 `production/specs/beads-dialog-content-play/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（尤其 K-045/K-186/K-243/K-246/K-248/K-253/K-255）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与硬约束：只改中间内容区，严禁触碰木牌底板/标题/右上叉/底部按钮、`palette.ts`、任何 `.meta`（L1）及工作树预存脏件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，金样本重抓必须在干净隔离 worktree 中运行官方 `ui-golden-capture.ts --dump`（K-246/K-248）并自证其余 8 态 sha 零漂移；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:assets`、`pnpm run check:es5spread`、`pnpm run framework:sync`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 追加 3 枚对局装饰切图投放与宿主注册
  - [ ] SubTask 1.1: 扩展 `DIALOG_CONTENT_TEXTURES`（3 对局键）并投放 3 枚 pal-256 PNG
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/cocos/assets/textures/detail/ui_{clear_bead_coin,sprint_new_best,finish_laurel}.png`、`dev/harness/main.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：① 在 `DIALOG_CONTENT_TEXTURES` 追加 `clearBeadCoin` / `sprintNewBest` / `finishLaurel`；② 从 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/` 拷贝对应 3 枚 PNG 至 `games/beads/cocos/assets/textures/detail/`（⛔ 不建 `.meta`）；③ 在 `dev/harness/main.ts`（`MENU_FILE`）与 `beads-blit-carrier.ts`（`BITMAP_ASSETS`）注册该 3 键。
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 2: P05 过关结算与 P06 冲刺结算内容区升级
  - [ ] SubTask 2.1: 升级 `P05` 过关结算（9s 聚光内容框 + 拱形三星 + 金豆币奖励行 + `2× 领豆` 统一广告标）与对局页 `ad_badge` 统一
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/systems/clear-panel.ts`、`games/beads/src/view/view-model.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：按 `spec.md §3.2-1/5` 将 `drawClearPanel` 的 `contentFrame` 设为 `true`（`clipContent: false`）；`drawClearContent` 改中间星上抬 `+10px` 且尺寸 `×1.08`；发豆行左侧接入 `DIALOG_CONTENT_TEXTURES.clearBeadCoin`（`menuBitmapReady` 门控 + 程序化豆币降级腿），`extraButtons[1]`（`2× 领豆`）传入 `leadingIcon: DIALOG_CONTENT_TEXTURES.adIcon`；`play-page.ts` 的 `btn_expand` 与道具卡右上 `28×28` `ad_badge` 在 `menuBitmapReady(adIcon)` 为真时 `blit(adIcon)`，缺图保留原矢量（`play` 金样零漂移）；底部三钮与 `replay`/`double-coins` 热区零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/confetti.test.ts tests/positive-iaa.test.ts`
  - [ ] SubTask 2.2: 升级 `P06` 冲刺结算（`NEW BEST` 金彩带 + 大号主分 + 双列凹槽子卡）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/systems/sprint-settle.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：按 `spec.md §3.2-2` 重绘 `drawSprintSettleContent`：破纪录带接入 `DIALOG_CONTENT_TEXTURES.sprintNewBest`（`menuBitmapReady` 门控 + 程序化暖金彩带胶囊含 `SPRINT_SETTLE_NEW_BEST` 固定 28px 降级腿）；中上部突出暖金大号主分；下半改双列暗胡桃木凹槽卡（左 `最高梯位` / 右 `最高连击`，单源消费 `sprintSettleRows`）；底部双钮热区零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/sprint-settle.test.ts`

- [ ] Task 3: P07 通关画面与 P08a 回放结束内容区升级
  - [ ] SubTask 3.1: 升级 `P07` 通关画面（金月桂荣誉环 + 交替暖胡桃木 9 行 + 木质作品架）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/systems/finish-panel.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：按 `spec.md §3.2-3` 移除顶部三色横杠；接入 `DIALOG_CONTENT_TEXTURES.finishLaurel`（`menuBitmapReady` 门控 + 程序化金环降级）衬托 `共 X/Y ★`；9 行关星条由白纸改为 `walnutInset`/`walnutRowAlt` 深浅交替暖木行 + 高对比奶油字与金星；底部陈列架由 `drawPaperPanel` 改 `drawWoodContentFrame`；保留 `finishRowsShown` / `finishRowPopScale` 入场与 `reduceMotion` 退化；底部双钮与右上叉热区零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/finish-panel.test.ts tests/p3-pressed-shelf.test.ts`
  - [ ] SubTask 3.2: 补齐 `P08a` 回放结束暗胡桃木凹槽内容框与提示文案
    - **目标文件**：`games/beads/src/view/replay-page.ts`
    - **具体改法**：按 `spec.md §3.2-4` 将 `drawReplayEndBar` 中 `own-last` 与 `bot-demo` 均设为 `contentFrame: true, clipContent: true`，并由模块级内容腿为 `own-last` 绘制居中 `'本局回放已播完'`（`WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` + `frameFont`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bot-replay.test.ts tests/dialog-template-play.test.ts`

- [ ] Task 4: 定向回归测试、§12 登记、干净树金样官采、镜像同步与全量门禁
  - [ ] SubTask 4.1: 新增 `dialog-content-play.test.ts` 并同步既有单测
    - **目标文件**：`games/beads/tests/dialog-content-play.test.ts`（及必要时同步 `spec.md §4` 既有测试）
    - **具体改法**：覆盖 `spec.md §6` Scenario 1–2（3 枚切图真/假双腿、P05 拱形三星中星抬升、P06 双列子卡、P07 零白纸行与零三色横杠、P08a 提示文案与框、K-186 缩放帧不越界、外壳零改动）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-play.test.ts tests/dialog-template-play.test.ts`
  - [ ] SubTask 4.2: 登记 `ui-architecture-beads.md §12`、干净树官采金样（仅 3 态变）、镜像同步与全量门禁
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：① 在 `ui-architecture-beads.md §12` 追加 `WXG-T-1247` 视觉变更登记；② 运行 `pnpm run framework:sync`；③ 在干净隔离 worktree 按 `K-246/K-248` 用官方 `ui-golden-capture.ts --dump` 重抓金样（两遍确定性一致；自证仅 `clear`/`sprint-settle`/`finish` 变更，其余 **8 态** sha 零漂移）；④ 运行全量门禁并更新 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:assets && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2, Task 3 depend on Task 1
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

（当前为空）
