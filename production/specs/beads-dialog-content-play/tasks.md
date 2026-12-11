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

- [x] Task 1: 追加 3 枚对局装饰切图投放与宿主注册
  - [x] SubTask 1.1: 扩展 `DIALOG_CONTENT_TEXTURES`（3 对局键）并投放 3 枚 pal-256 PNG
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/cocos/assets/textures/detail/ui_{clear_bead_coin,sprint_new_best,finish_laurel}.png`、`dev/harness/main.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：① 在 `DIALOG_CONTENT_TEXTURES` 追加 `clearBeadCoin` / `sprintNewBest` / `finishLaurel`；② 从 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/` 拷贝对应 3 枚 PNG 至 `games/beads/cocos/assets/textures/detail/`（⛔ 不建 `.meta`）；③ 在 `dev/harness/main.ts`（`MENU_FILE`）与 `beads-blit-carrier.ts`（`BITMAP_ASSETS`）注册该 3 键。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: P05 过关结算与 P06 冲刺结算内容区升级
  - [x] SubTask 2.1: 升级 `P05` 过关结算（9s 聚光内容框 + 拱形三星 + 金豆币奖励行 + `2× 领豆` 统一广告标）与对局页 `ad_badge` 统一
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/systems/clear-panel.ts`、`games/beads/src/view/view-model.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：按 `spec.md §3.2-1/5` 将 `drawClearPanel` 的 `contentFrame` 设为 `true`（`clipContent: false`）；`drawClearContent` 改中间星上抬 `+10px` 且尺寸 `×1.08`；发豆行左侧接入 `DIALOG_CONTENT_TEXTURES.clearBeadCoin`（`menuBitmapReady` 门控 + 程序化豆币降级腿），`extraButtons[1]`（`2× 领豆`）传入 `leadingIcon: DIALOG_CONTENT_TEXTURES.adIcon`；`play-page.ts` 的 `btn_expand` 与道具卡右上 `28×28` `ad_badge` 在 `menuBitmapReady(adIcon)` 为真时 `blit(adIcon)`，缺图保留原矢量（`play` 金样零漂移）；底部三钮与 `replay`/`double-coins` 热区零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/confetti.test.ts tests/positive-iaa.test.ts`
  - [x] SubTask 2.2: 升级 `P06` 冲刺结算（`NEW BEST` 金彩带 + 大号主分 + 双列凹槽子卡）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/systems/sprint-settle.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：按 `spec.md §3.2-2` 重绘 `drawSprintSettleContent`：破纪录带接入 `DIALOG_CONTENT_TEXTURES.sprintNewBest`（`menuBitmapReady` 门控 + 程序化暖金彩带胶囊含 `SPRINT_SETTLE_NEW_BEST` 固定 28px 降级腿）；中上部突出暖金大号主分；下半改双列暗胡桃木凹槽卡（左 `最高梯位` / 右 `最高连击`，单源消费 `sprintSettleRows`）；底部双钮热区零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/sprint-settle.test.ts`

- [x] Task 3: P07 通关画面与 P08a 回放结束内容区升级
  - [x] SubTask 3.1: 升级 `P07` 通关画面（金月桂荣誉环 + 交替暖胡桃木 9 行 + 木质作品架）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/systems/finish-panel.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：按 `spec.md §3.2-3` 移除顶部三色横杠；接入 `DIALOG_CONTENT_TEXTURES.finishLaurel`（`menuBitmapReady` 门控 + 程序化金环降级）衬托 `共 X/Y ★`；9 行关星条由白纸改为 `walnutInset`/`walnutRowAlt` 深浅交替暖木行 + 高对比奶油字与金星；底部陈列架由 `drawPaperPanel` 改 `drawWoodContentFrame`；保留 `finishRowsShown` / `finishRowPopScale` 入场与 `reduceMotion` 退化；底部双钮与右上叉热区零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/finish-panel.test.ts tests/p3-pressed-shelf.test.ts`
  - [x] SubTask 3.2: 补齐 `P08a` 回放结束暗胡桃木凹槽内容框与提示文案
    - **目标文件**：`games/beads/src/view/replay-page.ts`
    - **具体改法**：按 `spec.md §3.2-4` 将 `drawReplayEndBar` 中 `own-last` 与 `bot-demo` 均设为 `contentFrame: true, clipContent: true`，并由模块级内容腿为 `own-last` 绘制居中 `'本局回放已播完'`（`WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` + `frameFont`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bot-replay.test.ts tests/dialog-template-play.test.ts`

- [x] Task 4: 定向回归测试、§12 登记、干净树金样官采、镜像同步与全量门禁
  - [x] SubTask 4.1: 新增 `dialog-content-play.test.ts` 并同步既有单测
    - **目标文件**：`games/beads/tests/dialog-content-play.test.ts`（及必要时同步 `spec.md §4` 既有测试）
    - **具体改法**：覆盖 `spec.md §6` Scenario 1–2（3 枚切图真/假双腿、P05 拱形三星中星抬升、P06 双列子卡、P07 零白纸行与零三色横杠、P08a 提示文案与框、K-186 缩放帧不越界、外壳零改动）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-play.test.ts tests/dialog-template-play.test.ts`
  - [x] SubTask 4.2: 登记 `ui-architecture-beads.md §12`、干净树官采金样（仅 3 态变）、镜像同步与全量门禁
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：① 在 `ui-architecture-beads.md §12` 追加 `WXG-T-1247` 视觉变更登记；② 运行 `pnpm run framework:sync`；③ 在干净隔离 worktree 按 `K-246/K-248` 用官方 `ui-golden-capture.ts --dump` 重抓金样（两遍确定性一致；自证仅 `clear`/`sprint-settle`/`finish` 变更，其余 **8 态** sha 零漂移）；④ 运行全量门禁并更新 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:assets && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2, Task 3 depend on Task 1
- Task 4 depends on Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P0] 修复 P07 通关画面顶部金月桂环上缘越出 `content` 顶 28px 被 `clipContent: true` 硬裁切**
  - **目标文件**：`games/beads/src/config/tuning/menu.ts`（并经 `pnpm run framework:sync` 同步至 `games/beads/cocos/assets/scripts/game/config/tuning/menu.ts`）
  - **具体修改要求**：`FINISH_CONTENT_BAND` 中 `laurelH = 146`（半高 `73`）、`laurelFallbackR = 73`，而 `laurelCenterFromTop = 45 < 73`，在 Y 向上空间中导致月桂图与缺图圆环顶缘落在 `top + 28`（越出 `content` 顶缘 28px，被 `drawFinishPanel` 的 `clipContent: true` 一刀切平）。请调整月桂顶带锚距（利用首行顶 `top − 180` 上方充裕空间），例如收敛至 `laurelH: 136`（`laurelW: 224` 或保持 `240×136`）、`laurelFallbackR: 64`、`laurelFallbackInnerR: 46`、`laurelCenterFromTop: 72`、`totalFromTop: 72`、`laurelSubFromTop: 156`，确保：
    1. 位图与缺图圆环顶缘均满足 `laurelCenterFromTop >= laurelH / 2` 且 `>= laurelFallbackR`（严格落于 `content` 内，零顶缘裁切）；
    2. `laurelSubFromTop` 落在月桂下缘（`72 + 68 = 140`）与 9 行首行顶缘（`180`）之间，三层互不碰撞；
    3. `totalFromTop` 与 `laurelCenterFromTop` 保持一致使 `finishPanelLayout().totalY` 与实绘总星行同源。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/finish-panel.test.ts tests/dialog-content-play.test.ts`

- [x] **T-Fix-02 [P1] 修复 P06 冲刺结算右列子卡文案重复「最高连击」且超出 `202px` 卡宽溢出（含主分与轻标纵距微调）**
  - **目标文件**：`games/beads/src/view/view-model.ts`、`games/beads/src/config/tuning/menu.ts`（并经 `pnpm run framework:sync` 同步）
  - **具体修改要求**：
    1. 保持 `sprintSettleRows(...)` 纯函数签名与返回值不变（不破坏 `tests/sprint-settle.test.ts`）；
    2. 在 `drawSprintSettleContent` 绘右列子卡（`i === 1`，卡标题已为 `'最高连击'`）时，不再直绘 `values[2]` 整串（`'▸×5 最高连击 14'` 在 28px 宽约 `235px > 202px`、大字号 35px 下达 `293px` 且重复印刷「最高连击」），改为去除冗余 `'最高连击 '`（如 `snap.sprintRunBestStreak > 0 ? '▸×' + mult + ' · ' + streak : '—'` 或由 `values[2].replace(' 最高连击 ', ' · ')` 派生），使文案在常规与大字号下均严格落于 `202px` 卡宽内、零穿框；
    3. 微调 `SPRINT_SETTLE_BAND` 中 `scoreFromTop` 与 `scoreLabelFromTop`（如 `104` / `148`），消除 64px 主分与 22px 轻标 `108 → 142` 的紧贴感，同时保持双列子卡严格落在 `medium` `content` 盒（高 `292`）内。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/sprint-settle.test.ts tests/dialog-content-play.test.ts`

- [x] **T-Fix-03 [P1] 消除 `drawFinishContent` 热路径逐帧 `withAlpha(...)` 分配**
  - **目标文件**：`games/beads/src/view/view-model.ts`（并经 `pnpm run framework:sync` 同步）
  - **具体修改要求**：将 `drawFinishContent` 中 `withAlpha(AMBER_TAB_TOP, 0.35)`（环内盘）与 9×3 星级循环内的 `withAlpha(WALNUT_INSET_BORDER, 0.45)`（每帧 27 次字符串分配）提取为模块级预派生常量（如 `LAUREL_INNER_FILL`、`UNEARNED_STAR_FILL`），严守 `AGENTS.md §3` 热路径零分配。
  - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-play.test.ts`

- [x] **T-Fix-04 [P1] 补强回归测试（P07 内容盒边界 + `play-page.ts` `adIcon` 双腿 + P06 右卡不溢宽）、勾齐 `tasks.md` 并在干净隔离树重抓金样**
  - **目标文件**：`games/beads/tests/dialog-content-play.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`、`production/specs/beads-dialog-content-play/tasks.md`
  - **具体修改要求**：
    1. 在 `tests/dialog-content-play.test.ts` 补齐三组断言：① P07 `finishLaurel` 位图与缺图圆环（含 `cy ± r`）及 9 行全部严格落回 `content` 盒（`>= content.y` 且 `<= content.y + content.h`，且 `w > 0 && h > 0`）；② `play-page.ts`（`spec.md §3.2-5`）：`menuBitmapReady(adIcon) === true` 时 `btn_expand` 与免费道具卡右上 `28×28` 发射 `blit(adIcon)`，豆价档（非免费视频位）与 `false` 腿保留原矢量不发 `adIcon`；③ P06 右卡连击展示文案不含重复 `'最高连击'` 且 `estimateLabelWidth(...) < cardW`；
    2. 勾选 `tasks.md` 中已完成的 Task 1–4 及本队列 `T-Fix-01..04`；
    3. 同步 `pnpm run framework:sync` 后，在**干净隔离 worktree**（`K-246`/`K-248`，⛔ 不在含预存脏件的主树直接抓）用官方 `tests/ui-golden-capture.ts --dump` 重抓 `wxg-t-298-ui-golden.json`（两遍确定性一致；仅 `clear`/`sprint-settle`/`finish` 3 态变、其余 8 态 sha 零漂移），并更新 `docs/architecture/ui-architecture-beads.md §12` 登记锚号。
  - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:assets && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-play.test.ts tests/dialog-content-menu.test.ts tests/clear-panel.test.ts tests/finish-panel.test.ts tests/replay-page.test.ts tests/dialog-template-play.test.ts tests/ui-golden.test.ts`
