# Tasks: 对话框外壳统一 · 包 B（菜单侧 11 弹窗迁移）

> 关联 Spec：`production/specs/beads-dialog-menu-migrate/spec.md` ｜ Task ID：`WXG-T-1208`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-menu-migrate/`：
1. ⚠ 开工前置：先同步最新 `develop`（本单刷新基线 `Base Commit = b67fa727`，开工请确认 `HEAD` 已含本规划刷新提交）；`git log --grep="WXG-T-1207" --oneline -3` 必须能看到包 A 施工 `ee3a9107` / 盲审收口 `7d95bdbc`，且 `games/beads/src/view/dialog-shell.ts` 与 `games/beads/src/config/tuning/dialog.ts` 已存在。⛔ 包 A 未合入时立即停下回报，不得自行创建入口。
2. 完整阅读 `production/specs/beads-dialog-menu-migrate/spec.md`、`tasks.md`、`checklist.md` 与包 A 的 `production/specs/beads-dialog-shell-kit/spec.md`，及 Spec 列出的权威来源与 `K-0NN` 教训（K-046 / K-052 / K-053 / K-082 / K-110 / K-144 / K-167 / K-186 / K-243）。
3. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
4. 严守 `spec.md §4` 白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
5. ⛔ 三条硬红线：① **不改任何 `hit*` 函数与 layout 几何 / 热区数值**（`§20-4`）；② **不改** `dialog-shell.ts` / `tuning/dialog.ts`（只消费，发现契约缺口停下回报）；③ **不改** `games/beads/package.json` 及工作树存量 `.meta` 脏项（`themes.meta`、`dialog.ts.meta`、`dialog-shell.ts.meta`，只报不碰，K-243 + L1；建议用隔离工作树施工以保金样本重抓干净锚）。金样本**只能**由官方 `tests/ui-golden-capture.ts` 在干净锚重抓，⛔ 禁手改夹具。
6. 每一处视觉差异都必须在 `docs/architecture/ui-architecture-beads.md §12` 找到登记行（⛔ 不允许无登记差异）；⛔ 不得改任何 `##` / `###` 标题行。
7. 按依赖顺序逐项完成 `## Tasks`，每项跑通验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:golden-reg`、`check:links`、`check:tasks`、`framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 迁移「关卡详情 / 设置 / 选关」三弹窗（零漂移面）
  - [x] SubTask 1.1: `meta-level-detail-page.ts`
    - **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`
    - **具体改法**：底板（`:74`）`drawModalPlate` ⇒ `drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h, LEVEL_DETAIL_TEXTURES.plaque)`（**几何展平为数参**）；标题（`:91`）`builder.text(titleX, titleY, '关卡详情', {...})` ⇒ `drawDialogTitle(builder, palette, titleX, titleY, 'levelDetail', '关卡详情', palette.plateSubInk)`，⛔ 删除该处局部 `TITLE_SHADOW_DX/DY` 与 `shadow` 字面量（改由入口单源）；叉（`:256`）`drawCloseInset(...)` ⇒ `drawDialogClose(builder, palette, cx, cy, pressed)`（**不再传 w/h/arm**）。⛔ 不改 `TITLE_DY` / `CLOSE_DY` / `GEO` 任何几何；⛔ 不改 `hit*`；⛔ `:104` 副标题属内容区，不迁。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/level-detail-showcase.test.ts`
  - [x] SubTask 1.2: `meta-settings-page.ts`
    - **目标文件**：`games/beads/src/view/meta-settings-page.ts`
    - **具体改法**：底板（`:47`）/ 标题（`:50`，`titleKey = 'settings'`，文案 = `COPY_TOKENS.btn_settings_label`，`fill = palette.plateSubInk`）/ 叉（`:93`）⇒ 包 A 入口；删除局部 `shadow` 字面量。⛔ 不改设置页滚动 / cell / 开关几何；⛔ `drawSettingsWoodButton`（`settings-content.ts`）不属确认/取消族，不迁。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/settings-content.test.ts tests/menu-plate-title.test.ts`
  - [x] SubTask 1.3: `level-select-view.ts`
    - **目标文件**：`games/beads/src/view/level-select-view.ts`
    - **具体改法**：底板（`:38`）⇒ `drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h, LEVEL_DETAIL_TEXTURES.dialogBg)`（**保留 `dialogBg` 键**，层序分流依赖它；几何展平为数参）；标题（`:61`，`titleKey = 'levelSelect'`，文案 = `vm.title`，`fill = palette.plateSubInk`）/ 叉（`:122`）⇒ 包 A 入口。⛔ 不改九宫格 / 锁格 / 缩略几何；⛔ `:79` 关卡名字控件与 `:85` 星进度属内容区，不迁。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/arc-level-select-page.test.ts tests/level-select-view-model.test.ts`

- [x] Task 2: 迁移「装扮馆 / 装扮确认 / 体力不足」（零漂移面 + 缺图腿 D4）
  - [x] SubTask 2.1: `skins-content.ts` 四件切换
    - **目标文件**：`games/beads/src/view/skins-content.ts`
    - **具体改法**：
      1. 装扮馆：底板（`:184`）`drawModalPlate` ⇒ `drawDialogPlate`（数参几何）；标题（`:186`）⇒ `drawDialogTitle(…, 'skins', SKINS_TITLE, palette.plateSubInk)`；叉（`:213`）⇒ `drawDialogClose`。
      2. **共用壳 `drawWoodConfirmShell`（`:225`，模块内私有函数 ⇒ 允许改签名）= 装扮确认 + 体力不足**：
         - **新增形参** `titleKey: DialogTitleKey`（从 `../config/tuning/dialog.js` 导入类型）；调用点 `drawSkinConfirmPage`（`:290`）传 `isBuy ? 'skinConfirmBuy' : 'skinConfirmEquip'`，`drawStaminaEmptyPage`（`:377`）传 `'staminaEmpty'`。
         - 位图腿（`:234` `builder.blit(TIMEOUT_TEXTURES.plaque, …, { fx: TIMEOUT_PLAQUE_FX })`）**⛔ 不迁**（九宫格，见 `spec.md §5`）；**缺图腿**（`:238`）`drawModalPlate(builder, palette, plate)` ⇒ `drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h)`（**不传 `textureId`** ⇒ 恒走纸面板腿）⇒ **登记为 D4**（仅位图未注册宿主出现，记 `[R]`）。
         - 标题（`:241`）⇒ `drawDialogTitle(builder, palette, plate.x + plate.w / 2, plate.y + plate.h - TIMEOUT_GEO.title.cyDown, titleKey, title, palette.plateSubInk)`（**零漂移**）；叉（`:254`）⇒ `drawDialogClose`。
      3. 按钮：`drawSkinActionButton`（即 `drawWoodActionButton` 的别名导入）⇒ `drawDialogActionButton`（同参同序）：装扮确认三钮（`:341`）、体力不足双钮（`:425`）。⛔ 装扮馆卡片底部操作钮（`:159`）属内容区，**不迁**。
      4. ⛔ `:381` 体力读数 `♥ ${data.stamina} / ${data.staminaMax}`（`fill: palette.danger` + `TEXT_SHADOW_DARK`）是**内容区动态读数**，**不迁** `drawDialogTitle`；`:310` 豆面名称 / `:317` 提示 / `:359` 试用提示同理。
      5. ⛔ 不改 `skins-geometry.ts` 与任何热区。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skin-system.test.ts tests/positive-iaa.test.ts`

- [x] Task 3: 迁移「签到 / 展厅 / 纪念卡 / 每日挑战」（含漂移 D1 / D2）
  - [x] SubTask 3.1: `signin-content.ts`（**无叉**，底板不迁）
    - **目标文件**：`games/beads/src/view/signin-content.ts`
    - **具体改法**：标题（`:108`，`titleKey = 'signin'`，文案 = `SIGNIN_TITLE`，`fill = palette.woodText`）⇒ `drawDialogTitle`（**零漂移**，已是 `detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW`）；按钮（`:142`）`drawWoodActionButton` ⇒ `drawDialogActionButton`（同参同序）。⛔ **不加关闭叉**（签到本就无叉）；⛔ **底板不迁**（`:101-105` 保留九宫格 `{ fx: PLAQUE_FX }` + `drawPaperPanel` 缺图腿，见 `spec.md §5`）；⛔ **`:120` 副标题 `signinSubtitle(...)` / `:130` 提示 `SIGNIN_HINT` / `:203` 已领取勾号 `'✓'`（`UI_FONT.panelTitle`）均属内容区，不迁**；⛔ 不改 7 格版式与三态绘制。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/signin-content.test.ts`
  - [x] SubTask 3.2: `gallery-view.ts`（展厅 + 纪念卡）
    - **目标文件**：`games/beads/src/view/gallery-view.ts`
    - **具体改法**：底板（`:63`、`:118`）⇒ `drawDialogPlate`；**共用** `closeButton()`（`:31`）⇒ `drawDialogClose`；**共用** `title()`（`:44`，模块内私有 ⇒ 允许改签名）**新增 `titleKey: DialogTitleKey` 形参**（展厅传 `'gallery'` / 纪念卡传 `'memorialCard'`）⇒ `drawDialogTitle(builder, palette, t.cx, <原 y>, titleKey, text, palette.plateSubInk)`。**投影由 `TEXT_SHADOW_DARK (2,−2,blur2)` 变为外壳统一投影 ⇒ 登记为 D1**。按钮：纪念卡三钮（`:185` 返回 / `:188` 禅意重拼 / `:191` 分享海报）+ 展厅单钮「返回」（`:40`）⇒ `drawDialogActionButton`（零漂移）。⛔ 翻页钮（`:79` `'‹'/'›'`，`UI_FONT.panelTitle` + `highlighted = !disabled`）属内容区控件，**不迁**；⛔ `:65/71/97/101/127/146/158/162/166/172/178` 内容区文字不迁；⛔ 不改 `galleryLayout` / `galleryCardLayout` 与热区。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts`
  - [x] SubTask 3.3: `daily-challenge-view.ts`
    - **目标文件**：`games/beads/src/view/daily-challenge-view.ts`
    - **具体改法**：底板（`:33`）⇒ `drawDialogPlate`；标题（`:36`，`titleKey = 'dailyChallenge'`，文案 = `DAILY_PAGE_TITLE`，`fill = palette.plateSubInk`）⇒ `drawDialogTitle`；叉（`:46`）⇒ `drawDialogClose`；双钮（`:112` 今日好友榜 `cancel` / `:115` 开始 `confirm`）⇒ `drawDialogActionButton`。**投影由 `TEXT_SHADOW_DARK (2,−2,blur2)` 变为外壳统一投影 ⇒ 登记为 D2**。⛔ `:51` 日期行 / `:55` 难度行属内容区，不迁；⛔ 不改 `dailyLayout` 与热区。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts`

- [x] Task 4: 迁移「好友榜」（已有 `geo`，零漂移面）
  - [x] SubTask 4.1: `rank-view.ts` 四件切换
    - **目标文件**：`games/beads/src/view/rank-view.ts`
    - **具体改法**：底板（`:53`）`drawModalPlate(builder, palette, geo, LEVEL_DETAIL_TEXTURES.plaque)` ⇒ `drawDialogPlate(builder, palette, geo.x, geo.y, geo.w, geo.h, LEVEL_DETAIL_TEXTURES.plaque)`（**几何展平为数参**，`geo` 已是最终绘制框 ⇒ 入口内不再换算）；标题（`:57`）⇒ `drawDialogTitle(builder, palette, geo.cx, frameY(geo, layout.titleY), 'rank', RANK_PANEL_TITLE, palette.woodText, geo)`（**必须继续传 `geo`**；`frameY` 保留在外层，入口内部再过 `frameFont`/`frameLen`）；叉（`:137`）⇒ `drawDialogClose(builder, palette, cx, cy, pressed)`；按钮（`:147` 返回 `cancel` / `:149` 去设置 `confirm` / `:157` 双 Tab）`drawWoodActionButton` ⇒ `drawDialogActionButton`（同参同序，零漂移）。⛔ **保留** `drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha * t)`（删了会失去蒙版；判例偏离见 `spec.md §5`）；⛔ 副标题 / 榜单行属内容区，不迁；⛔ 不改 `rankPanelLayout` / `hitRankPanel`；⛔ 命中框**保持静态**（不得改为随 `frame*` 换算）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts tests/meta-menu-wall.test.ts tests/dialog-center.test.ts`

- [x] Task 5: 视觉变更登记（`ui-architecture-beads.md §12`）
  - [x] SubTask 5.1: 追加 D1–D4 登记行
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：在 `## 12. TODO 拆分` 表格内**追加一行**（格式参照既有 `UI-02 补登` / `UI-30` 视觉变更登记行），逐条写明 D1（展厅 + 纪念卡共用 `title()` 投影）/ D2（每日挑战投影）/ D3（8 处叉统一 `44/44/11`）/ D4（9 处 `drawModalPlate` 缺图腿 ⇒ 纸面板，`[R]`）的位置 / 变更 / 归因 + 本包 Task ID `WXG-T-1208` + 日期。⛔ **不得改任何 `##` / `###` 标题行**；⛔ 不得改其他行内容。
    - **验证命令**：`pnpm run check:links && pnpm run ctx:check`

- [x] Task 6: 零残留静态门 + 金样本官采重抓 + 全量门禁
  - [x] SubTask 6.1: 零残留与零改动自证
    - **目标文件**：`games/beads/tests/`（守卫测试，**仅当**断言需同步）
    - **具体改法**：确认 8 个迁移文件内 `drawCloseInset` / `drawModalPlate` / **弹窗级** `drawWoodActionButton` 与**弹窗标题** `builder.text(... UI_FONT.detailTitle ...)` **零残留**（`grep` 可证；**内容区** `builder.text` 与内容区按钮（翻页钮 / 装扮馆卡片钮 / `drawSettingsWoodButton`）**不算残留**）；`git diff` 证明 `meta-layout.ts` / `skins-geometry.ts` / `systems/rank-panel.ts` / 任何 `hit*` / `phase-route-binder.ts` / `meta-view.ts` / `dialog-shell.ts` / `tuning/dialog.ts` **零改动**。若某守卫测试断言需同步，**只允许扩展**（⛔ 不得削弱既有断言）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-center.test.ts tests/modal-scrim-layer.test.ts tests/ui-warm-paper-tokens.test.ts`
  - [x] SubTask 6.2: 金样本 5 态官采重抓
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方脚本产物）
    - **具体改法**：先 `git status` 确认**干净锚**（本包代码已提交且无本包未提交改动；若主仓仍有存量 `package.json`/`.meta` 脏项，优先在隔离工作树执行并按 K-246 配好软链），再执行官方 `tests/ui-golden-capture.ts` 重抓；逐态比对：`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` 五态允许变更且**每条差异已登记**；`play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish` 六态 **sha 逐字节未漂移**（若漂移 ⇒ 立即停下回报，说明误触对局侧）。⛔ 11 态与 `TEN_UNITS` 数量不变；⛔ 禁手改夹具。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && git status --short games/beads/tests/`
  - [x] SubTask 6.3: 镜像同步与全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/**`（**仅限**镜像产物）
    - **具体改法**：`pnpm run framework:sync` ⇒ `framework:sync:check`；同步后检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红；再跑 `typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `check:golden-reg` / `check:links` / `check:tasks` / `ctx:check` 与 `pnpm run verify`（⛔ `--no-verify`）。回填 `tasks.md` 勾选与 `checklist.md`，输出工具调用清单。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 1 / Task 2 / Task 3 / Task 4 可并行（各自独立文件），但**均依赖包 A（`WXG-T-1207`）已合入**
- Task 5 depends on Task 1, Task 2, Task 3, Task 4（登记须基于实测差异）
- Task 6 depends on Task 1, Task 2, Task 3, Task 4, Task 5

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`

---

## 施工记录（执行端 Trae，2026-12-08）

- **Task 1–4**：八文件外壳四件全切 `DialogShell` 入口；`drawWoodConfirmShell` 加 `titleKey` 形参（买/装备分键）；`gallery-view.ts::title()` 加 `titleKey` 形参。守卫同步两处：`meta-level-detail.test.ts` ✕ 断言 38²/臂 8 ⇒ 44²/臂 11（D3 换值）；`dialog-center.test.ts` 底板谓词加 `stroke`（纸面板双 rect 判据收紧）。
- **零漂移自证（Scenario 2）**：`temp/wxg1208/flow-dump.mts` 对 10 个非金样页 + 金样 `--dump` 11 态，迁移前后命令流 diff ⇒ 7 处标题 text 命令与全部按钮命令**逐字节不在 diff 中**；差异仅 D1（gallery/gallery-card 标题 shadow 行）、D2（daily 标题 shadow 行）、D3（叉 rect/line 几何）、D4（底板 rect 1→2：投影+面板）。
- **Task 5**：§12 表内追加「UI-30 补登（包 B）」一行（D1–D4 + 金样实测 + 守卫同步），未改任何 `##`/`###` 标题行。
- **Task 6.1**：`menu-plate-title.test.ts` 追加零残留静态门 4 例（drawCloseInset/drawModalPlate 零调用、detailTitle 仅剩体力读数 1 处、12 titleKey 全路由、drawWoodActionButton( 仅剩翻页钮 1 处）；红线文件 `git diff --stat` 全空。
- **变异自证（K-144）**：M1 标题回退直绘 ⇒ 红；M2 叉回退 drawCloseInset+自定义 arm ⇒ 红（静态门+几何断言 3 FAIL）；M3 底板回退 drawModalPlate ⇒ 红；M4 删 drawDialogTitle 调用 ⇒ 红；还原后全绿。
- **门禁**：typecheck / check:arch / es5spread / frozen-values / golden-reg / links / tasks / ctx:check 全 PASS；beads 全量 2513 passed / 7 skipped；`pnpm run verify` PASS 26 / FAIL 0。
- **金样本**：`main-menu`/`signin` 与对局六态逐字节未漂移（优于 spec 五态预估——signin 底板未迁且标题/按钮零漂移）；仅 `level-select`/`level-select-mid`/`settings` 三态 total +1（D4 投影腿）sha 变；干净锚官采重抓见 6.2。
