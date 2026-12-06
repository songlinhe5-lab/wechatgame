# Tasks: TODO-MT-01 我的拼豆展厅（Gallery）主菜单子页

> 关联 Spec：`production/specs/beads-mt-01-gallery/spec.md` ｜ Task ID：`WXG-T-1186`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-mt-01-gallery/`：
1. 完整阅读 `production/specs/beads-mt-01-gallery/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045/K-046/K-051/K-089/K-167/K-175/K-243/K-245` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、零裸 hex/rgba、禁止 Math.random()、view 零 `overlay ===` 分支）；不得触碰 `§5 Out of Scope` 与工作树并发未提交文件 `games/beads/package.json`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，在干净提交锚用 `ui-golden-capture.ts` 重抓金样本（按 2026-12-06 用户裁定确认 5 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）官采漂移，其余 6 态 sha 逐字节不变）并登记 `docs/architecture/ui-architecture-beads.md §12`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 存档 v6→v7 首通纪念账与云同步 CRDT 合并（`Q2 = A`）
  - [x] SubTask 1.1: `save-schema.ts` 新增 `FirstClearRecord`、`firstClearByUid`、`SAVE_VERSION = 7` 与 `migrateV6ToV7`
    - **目标文件**：`games/beads/src/game/save-schema.ts`
    - **具体改法**：导出 `FirstClearRecord { elapsedMs, stars, clearedAtMs }`；`BeadsSave` 升 `version: 7` 并增 `firstClearByUid: Record<string, FirstClearRecord>`（`defaultBeadsSave()` 为 `{}`）；新增 `migrateV6ToV7` 并注册 `BEADS_MIGRATIONS[6]`；实现 `normalizeFirstClearLedger(raw, levelKeys)`（孤儿剔除、非对象/`stars < 1` 丢弃、`elapsedMs` 钳 `[0, LEVEL_TIME_MAX * 1000]`、`stars` 钳 `[1, STAR_MAX]`、`clearedAtMs` 非负取整），接入 `normalizeBeadsSave` 与 `changed` 判据。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts`
  - [x] SubTask 1.2: `cloud-sync.ts` 支持 v7 与 `firstClearByUid` 确定性合并
    - **目标文件**：`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：`mergeBeadsSave` 输出 `version: 7` 并合并 `firstClearByUid`（单边保留；双边并存时：均 `clearedAtMs > 0` 取更小时间戳、仅一方 `> 0` 取该方、平票取更小 `elapsedMs`、再平票取更大 `stars`，确保可交换与幂等）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cloud-sync.test.ts`
  - [x] SubTask 1.3: `BeadsGame` 接入墙钟注入、首通记录一次性写入与只读 getter
    - **目标文件**：`games/beads/src/game/beads-game-types.ts`, `games/beads/src/game/beads-game.ts`
    - **具体改法**：`BeadsGameOptions` 新增 `readonly clock?: () => number`（默认 `() => Date.now()`）；`BeadsGame` 增 `_firstClearByUid` 镜像，在 BOOT / `applyMergedSave` 装载；在 `level-clear` `onEnter` 仅当 `prevStars === 0 && settleKey !== '' && _firstClearByUid[settleKey] === undefined && !_replaySandbox` 时记录 `{ elapsedMs: Math.max(0, Math.round(game.elapsedPlayingMs)), stars, clearedAtMs: Math.max(0, Math.floor(game._clock())) }`（复刷永不覆写）；并入 `_persistProgress` 单次 `save.patch`；导出只读 `firstClearByUid`、`firstClearForLevel(index)`、`settleBestForLevel(index)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts tests/save-pointer-identity.test.ts tests/save-identity-boot.test.ts`
  - [x] SubTask 1.4: 同步既有 `SAVE_VERSION` 钉值测试锁并补齐 v6→v7 与云合并用例
    - **目标文件**：`games/beads/tests/save-schema.test.ts`, `games/beads/tests/cloud-sync.test.ts`, `games/beads/tests/save-pointer-identity.test.ts`, `games/beads/tests/smart-cadence.test.ts`, `games/beads/tests/bead-style-settings.test.ts`, `games/beads/tests/skin-system.test.ts`
    - **具体改法**：更新 5 处 `SAVE_VERSION` 钉值至 `7` 并附 `WXG-T-1186` 差分注记（不削弱原语义）；在 `save-schema.test.ts` 补 v6→v7 迁移链 + 脏 `firstClearByUid` 降级例；在 `cloud-sync.test.ts` 补 `firstClearByUid` 可交换/幂等合并例。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts tests/cloud-sync.test.ts tests/save-pointer-identity.test.ts tests/smart-cadence.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts`

- [x] Task 2: 几何单源、文案令牌与 `drawBeadFace` 烫熨成品渲染扩展
  - [x] SubTask 2.1: 新建 `config/tuning/gallery.ts` 并从 `config/tuning.ts` 导出；补 `COPY_TOKENS.btn_gallery_label`
    - **目标文件**：`games/beads/src/config/tuning/gallery.ts`, `games/beads/src/config/tuning.ts`, `games/beads/src/config/copy-tokens.ts`, `games/beads/src/view/meta-widgets.ts`
    - **具体改法**：定义 `GALLERY_IRONED_EDGE_RATIO = 1.04`、`GALLERY_MENU_BTN = { x: 586, w: 140, h: 88 }` 与 `GALLERY_GEO`（零裸 hex；所有热区 ≥ `TOUCH_MIN=88` 且零重叠）；`copy-tokens.ts` 增 `btn_gallery_label: '展厅'`；`meta-widgets.ts::label` 补 `case 'open-gallery'`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`
  - [x] SubTask 2.2: `menu-signage.ts::drawBeadFace` 增加可选尾部参数 `ironed = false`
    - **目标文件**：`games/beads/src/view/menu-signage.ts`
    - **具体改法**：`ironed === false`（默认）保持原分支零变动；`ironed === true` 时强制 `faceOpts.hideHole = true`、使用 `beadEdge = pitch * GALLERY_IRONED_EDGE_RATIO`（回退方块档 `block = pitch` 零缝铺满），透传 `styleId ?? DEFAULT_BEAD_STYLE_ID`，末笔保持 `drawThumbOutline`。零额外热路径分配。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/thumb-outline.test.ts tests/arc-wall-locked.test.ts`

- [x] Task 3: 展厅双层弹窗视图、布局热区、路由与壳层接线（`Q1/Q3/Q4 = A`）
  - [x] SubTask 3.1: 扩展 `meta-types.ts`、`meta-layout.ts`、`meta-menu.ts` 主菜单右侧入口与双弹窗布局
    - **目标文件**：`games/beads/src/view/meta-types.ts`, `games/beads/src/view/meta-layout.ts`, `games/beads/src/view/meta-menu.ts`
    - **具体改法**：扩展 `MetaOverlay`、9 个 `MetaAction` 与 `MetaViewData` 只读展厅字段；`AnchoredMenuGeo` 增 `galleryBox`/`galleryHit`（`GALLERY_MENU_BTN.x`, `ctaBox.y`, `140`, `88`，与 `demoBox` 对称）并在 `menuLayoutAnchored` 注册 `open-gallery`、`drawMenuAnchored` 绘制「展厅」纸钮；新增 `galleryLayout()`（章节 ◀/▶ + 3×3 `gallery-pick` + 底部/右上关闭 + 牌外 4 条 `dismiss-gallery`）与 `galleryCardLayout()`（4 枚 `gallery-select-style` + 底部/右上关闭 + 牌外 4 条 `dismiss-gallery-card`）并挂入 `LAYOUT_BUILDERS` 表。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`
  - [x] SubTask 3.2: 新建纯视图模块 `view/gallery-view.ts` 并接入 `view/meta-view.ts` 表查
    - **目标文件**：`games/beads/src/view/gallery-view.ts`, `games/beads/src/view/meta-view.ts`
    - **具体改法**：实现 `formatDurationMmSs`、`formatDateYmd`、`drawGalleryPage`（复用 `drawModalPlate` + 标题「拼豆展厅」+ 总收藏进度 + 章节翻页条 + 3×3 作品墙：已通画 `drawBeadFace(..., ironed=true)` + 星级，未通画暗影凹槽/未收集标 + 关闭钮与右上 ✕）与 `drawGalleryCardPage`（复用 `drawModalPlate` + 标题「完成纪念卡」+ 副标题/馆藏号 + 玻璃橱窗 `drawBeadFace(..., ironed=true, styleId=galleryPreviewStyle)` + 4 款材质预览切换条含已拥有/选中高亮/未拥有锁态 + 纪念卡信息区含首通用时/首通日期或「早期版本通关」降级文案、最高星、品质分、色数·豆数·难度 + 未拥有点击提示 + 底部「返回」钮与右上 ✕）。在 `meta-view.ts` 的 `META_PAGES` 与 `BASE_PAGE` 登记 `'gallery'` 与 `'gallery-card'`（零 `overlay ===` 串判、零裸 hex/rgba、仅 `import type` 依赖 `save-schema`）。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread`
  - [x] SubTask 3.3: `phase-route-binder.ts` 与 `beads-shell.ts` 完成路由注册与壳层投影/交互编排
    - **目标文件**：`games/beads/src/ui/phase-route-binder.ts`, `games/beads/src/game/beads-shell.ts`
    - **具体改法**：`PhaseRouteBinder` 注册 `gallery` 与 `gallery-card` 模态路由（`scrimAlpha: UI_SCRIM.alpha`）；`BeadsShell` 构造 `BeadsGame` 时透传 `clock: this._clock`；预分配 `_gallerySlots` / `_galleryLevels` / `_galleryOwnedStyles` 缓冲；实现 `_openGallery` / `_stepGalleryArc` / `_openGalleryCard` / `_selectGalleryStyle` / `_closeGalleryCard` / `_closeGallery`：打开展厅默认落当前走马灯大关与当前 `play.beadStyle`，汇总全库 `totalCleared/totalLevels/totalStars/maxStars` 与章内进度；未通关格点击拦截；点已拥有材质仅改局部 `_galleryPreviewStyle`（**不动 `play.beadStyle`**），点未拥有材质写 `galleryLockedHint` 不报错；`close-gallery-card` / `dismiss-gallery-card` 仅弹出纪念卡回展厅并清瞬态；`close-gallery` / `dismiss-gallery` 回主菜单。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/meta-menu-wall.test.ts`

- [x] Task 4: 全场景单测补齐、既有用例适配、Cocos 镜像与 `main-menu` 金样本重抓
  - [x] SubTask 4.1: 更新主菜单动作白名单测试断言（9→10，含 `open-gallery`）并新建 `tests/gallery.test.ts`
    - **目标文件**：`games/beads/tests/meta-menu-wall.test.ts`, `games/beads/tests/beads-shell.test.ts`, `games/beads/tests/gallery.test.ts`
    - **具体改法**：`meta-menu-wall.test.ts` 与 `beads-shell.test.ts` 的主菜单动作白名单补入 `'open-gallery'`；新建 `gallery.test.ts` 完整覆盖 `spec.md §6` Scenario 1–6（主菜单入口打开/进度统计、章节切换与首尾越界钳制、未通关格点击零事件、首通记录不可变性与重玩不覆写、已拥有/未拥有材质局部预览不污染 `settings.beadStyle`、双层栈逐层关闭、v6→v7 升级与老档「早期版本通关」降级、`drawBeadFace` `ironed=true` 无孔闭缝对比、热区 ≥ 88 且两两零重叠、全链路零玩法事件与零扣心）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/meta-menu-wall.test.ts tests/beads-shell.test.ts`
  - [x] SubTask 4.2: 同步 Cocos 镜像、按官采流程重抓金样本并登记 §12（2026-12-06 用户裁定改口径为 5 态）
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`, `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`, `docs/architecture/ui-architecture-beads.md`
    - **具体改法**：先跑 `pnpm run framework:sync` 同步全部源码镜像；待功能代码提交成干净锚 `58c14c05` 后，用官方 `ui-golden-capture.ts`（`WXG298_SOURCE_REV=$(git rev-parse --short HEAD) node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts`）重抓金样本。官采两遍自证 PASS；实测 5 态漂移（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`，各 +1 rect +1 text = 遮罩下底页新增「展厅」纸钮），其余 6 态 sha 逐字节不变。2026-12-06 用户裁定「改口径为 5 态」：破例外修订 `spec.md §4/§6`，并在 `docs/architecture/ui-architecture-beads.md §12` 登记 5 态归因；最后全量自验并勾完 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/gallery.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（`gallery-view.ts` 仅 `import type { FirstClearRecord }`）
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] T-Fix-01（P1）展厅页缺章内收藏比渲染：
  - **级别**：P1（违背 `spec.md §6` Scenario 1「当前大关名及章内收藏比」；`galleryArcCleared` / `galleryArcTotal` 已在 `beads-shell.ts:1483-1484` 投影，但 `view/gallery-view.ts:70-72` 只画 `galleryArcTitle`，用户可见信息缺失；`tests/gallery.test.ts:89-94` 未断言该比值）。
  - **目标文件**：`games/beads/src/view/gallery-view.ts`、`games/beads/tests/gallery.test.ts`、对应 Cocos 镜像（仅由 `pnpm run framework:sync` 生成）。
  - **具体修改要求**：在 `drawGalleryPage()` 当前大关标题行同时渲染 `data.galleryArcCleared ?? 0` / `data.galleryArcTotal ?? 0`（与全库进度同风格、零新增裸 hex/rgba、零导航判断、热路径零额外数组/对象分配）；在 `Scenario 1` 断言渲染文本包含该章已通关数与总数，并保持既有 `meta:overlay` / 零玩法事件断言不削弱。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/ui-golden.test.ts && pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`。

- [x] T-Fix-02（P1）交接启动指令残留旧金样本口径：
  - **级别**：P1（`production/specs/beads-mt-01-gallery/tasks.md:12` 仍写「确认仅 `main-menu` 1 态变化」，与 `spec.md §4/§6`、SubTask 4.2、`checklist.md §4` 的 2026-12-06 用户裁定「5 态」冲突；后续执行端按此指令会误判已官采金样本并试图回退）。
  - **目标文件**：`production/specs/beads-mt-01-gallery/tasks.md`。
  - **具体修改要求**：将第 12 行改为「按 2026-12-06 用户裁定确认 5 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）官采漂移，其余 6 态 sha 逐字节不变」，不得改回 1 态口径。
  - **验证命令**：`pnpm run check:tasks && pnpm run check:links`。

- [x] T-Fix-03 **[P0]** `games/beads/src/game/beads-shell.ts:1469-1478` — `_refreshGallery()` 误把区间数组 `arc.levelRefs` 当单关数组按 `slot` 下标直取，导致全库 23 章每章仅槽 0（第 1 关）有数据、槽 1–8 全空（184/207 关在展厅永远消失且无法打开，`galleryArcTotal` 恒为 1 而非 9）
  - **目标文件**：`games/beads/src/game/beads-shell.ts`、`games/beads/tests/gallery.test.ts`、对应 Cocos 镜像（仅由 `pnpm run framework:sync` 生成）。
  - **修改要求**：
    1. 参照同文件 `_arcState`（L1880-1881）与 `_prepareArcPrev`（L2065-2068）的区间展开口径，先将预分配缓冲 `_gallerySlots` 置 `-1`、`_galleryLevels` 置 `undefined`，再双层遍历 `arc.levelRefs` 的每个 `[start, end]` 区间（1-based 闭区间），逐关展开填入槽位 `0..8`（守 `index < this._wallBaseLevels.length` 与 `slot < this._gallerySlots.length`），并按全部展开关卡累计 `total` 与 `cleared`（热路径零分配）。
    2. 同步补强 `tests/gallery.test.ts`：Scenario 1 必须断言 `galleryArcCleared === 3`、`galleryArcTotal === 9`、`gallerySlots` 全 9 槽等于 `[0, 1, 2, 3, 4, 5, 6, 7, 8]`；Scenario 2 翻到第 2 章（`A01`）须断言 `gallerySlots` 等于 `[9..17]`、`galleryArcTotal === 9`；Scenario 3 必须点击第 2 格（`slot = 1`，已通关）成功打开纪念卡并验证 `galleryCardLevelIndex === 1`，且点击第 3 格（`slot = 2`，有效关但未通关，非 `-1`）返回 `false`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/beads-shell.test.ts && pnpm run framework:sync && pnpm run framework:sync:check`。

- [x] T-Fix-04 **[P1]** `games/beads/src/game/beads-shell.ts:1429-1505` — 展厅壳层三处契约与交互偏离：① `_openGalleryCard` L1504 `galleryCardSeq = slot + 1` 错用章内槽号而非 1-based 全局馆藏号 `index + 1`（违背 `spec.md §3.3` & `§6 Scenario 4`）；② `_openGallery`/`_stepGalleryArc`/`_refreshGallery` 读 `ARCS` 而非 `OPEN_ARCS`（违背 `spec.md §3.3` / `§6 Scenario 2` 与 `arcs.ts` 开放章约束）；③ `_openGallery` 漏调 `this._cancelPageFx()`（与 `open-signin`/`open-settings`/`open-skins` 不一致，选关页淡出中途点展厅会泄漏 `pageFade`）。
  - **目标文件**：`games/beads/src/game/beads-shell.ts`、`games/beads/tests/gallery.test.ts`、对应 Cocos 镜像（仅由 `pnpm run framework:sync` 生成）。
  - **修改要求**：
    1. `_openGalleryCard` 改为 `v.galleryCardSeq = index + 1`；
    2. 展厅章节边界、标题与计数改以 `OPEN_ARCS` 为真源（从 `../config/arcs.js` 导入 `OPEN_ARCS`）；
    3. `_openGallery()` 开头补 `this._cancelPageFx()`；
    4. 在 `tests/gallery.test.ts` 补充第 2 章（`A01`）首关纪念卡 `galleryCardSeq === 10` 断言，确保不再回归为章内槽号 `1`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/beads-shell.test.ts && pnpm run framework:sync && pnpm run framework:sync:check`。

- [x] T-Fix-05 **[P1]** `games/beads/src/view/gallery-view.ts:125,150,162` — 纪念卡视效重叠与无时间戳孤立分隔符：① L125 珠面底缘在 `yDown = 714`（`[444, 714]`）而 L162 未拥有材质红字提示 `galleryLockedHint` 画在 `yDown = 704`，直接压在作品底部像素上；② L150 当 `first.clearedAtMs === 0`（`formatDateYmd(0) === ''`）时渲染出末尾孤立分隔符 `首通 01:24 · `。
  - **目标文件**：`games/beads/src/view/gallery-view.ts`、`games/beads/tests/gallery.test.ts`、对应 Cocos 镜像（仅由 `pnpm run framework:sync` 生成）。
  - **修改要求**：
    1. 将 `drawGalleryCardPage` 中 `drawBeadFace` 的 yBottom 上移至 `DESIGN_H - 690 + shift`（作品落 `yDown ∈ [420, 690]`），并将 `galleryLockedHint` 下移至 `DESIGN_H - 720 + shift`（居中于作品底 690 与材质条视觉顶 752 之间，零重叠）；
    2. L150 仅在 `formatDateYmd(first.clearedAtMs)` 非空时拼接 ` · ${date}`，为 `''` 时只显示 `首通 ${formatDurationMmSs(first.elapsedMs)}`；顺手在 L120 副标题含作品名（`level?.name` 存在时渲染 `${chapter} · ${level.name} #${seq}`）；
    3. 在 `tests/gallery.test.ts` 补 `clearedAtMs === 0` 纪念卡渲染不含尾随 `' · '` 断言与 `galleryLockedHint` 不压作品框几何断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/ui-golden.test.ts && pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`。
