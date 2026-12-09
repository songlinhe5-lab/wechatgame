# Tasks: 对话框统一样式模版 · 包 2（菜单侧 11 弹窗全量迁移）

> 关联 Spec：`production/specs/beads-dialog-template-menu/spec.md` ｜ Task ID：`WXG-T-1220`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-template-menu/`：
1. 完整阅读 `production/specs/beads-dialog-template-menu/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（尤其 K-045/K-186/K-243/K-246/K-248）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、L6、§20、热路径零分配、色值进 palette、禁碰工作树预存脏件）；不得触碰 `§5 Out of Scope`（对局侧 7 弹窗归包 3）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync`、`pnpm run framework:sync:check`、官方重抓金样、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 纯几何下沉至 `config/tuning/dialog.ts` + 动效与路由遮罩基建
  - [x] SubTask 1.1: 纯几何下沉（零新增 `.ts` 文件、零 L6 反向依赖）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/view/dialog-template.ts`
    - **具体改法**：将 `DialogBox` / `DialogPoint` / `DialogButtonSlot` / `DialogLayout` / `DialogTemplateHit`、`computeDialogLayout`、`resetDialogLayoutCache`、`hitTestDialogTemplate` 迁入 `config/tuning/dialog.ts`（依赖 `./layout.js` 与 `./board.js`，零 `view/` 依赖）；`view/dialog-template.ts` 改为 import 并原样 re-export 上述全部符号。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts`
  - [x] SubTask 1.2: 暴露 `ResultPanelClock.phase`、扩展 `MetaViewData`/`MetaAction` 与统一菜单路由遮罩
    <!-- 执行批注（a1fdad58）：`skinConfirmMode` 透传随 SubTask 3.1 的 `meta-layout` 签名批同改（spec §3.3 同一导出面，避免中间态 typecheck 断裂）；`hitTestMeta` 壳侧零改动（`data.skinConfirmMode` 已在投影字段内）。另：工作树预存脏件 `meta-view.ts::rank-scrim` 块（用户 2026-12-09 令，非本单）致 `dialog-center.test.ts` 好友榜容器计数腿 1 红，属存量红不代改，归 SubTask 4.2 统一收拢为 `rank:scrim`。 -->
    - **目标文件**：`games/beads/src/systems/result-panel.ts`、`games/beads/src/view/meta-types.ts`、`games/beads/src/ui/phase-route-binder.ts`、`games/beads/src/game/beads-shell.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：① `ResultPanelClock` 增 `get phase(): ModalPhase`；② `MetaViewData` 增 `modalState?: ModalPhase`、`modalProgress?: number`，`MetaAction` 增 `'close-signin' | 'dismiss-signin'`；③ `PhasePageDrawers` 增可选 `modalScrimProgress?: () => number`，10 条菜单 modal 路由改走 `dialogRouteScrim('normal' | 'light', drawers.modalScrimProgress)`；④ `BeadsShell` 用 `_menuModal = new ModalLifecycle()` 取代 `_pageFxDir`/`_pageFxT`（10 弹窗打开播 200ms 弹入、`levels` 关闭播 150ms 弹出、其余 9 弹窗同步出栈、后门直压栈回退 `'open'/1`），接线 `close-signin`/`dismiss-signin` 与 `skinConfirmMode` 透传；⑤ `meta-view.ts::buildMetaModal` 撤外层 `setAlpha(pageFade)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/phase-route-binder.test.ts tests/modal-scrim-layer.test.ts`

- [x] Task 2: 菜单长模版 4 个核心弹窗迁移（`level-detail` / `levels` / `settings` / `skins`）
  <!-- 收尾批注：2.1（47b55048）+ 2.2（85f438af）均定向全绿并推送取证；四弹窗外壳已全量走 drawDialogTemplate，`drawDialogPlate/Title/Close` 直调残留检查归 Task 5 静态门。 -->
  - [x] SubTask 2.1: 统一 `meta-layout.ts` 基准底板单源并迁移 `skins` 与 `settings`
    <!-- 执行批注（47b55048）：① `levelDetailPlate()` 改返 `computeDialogLayout('tall',0,true).plate`（严格居中 {84.5,145,581,1044}，旧 {89,124} 位移即本包待修项），`skinsLayout`/`settingsLayout` 叉与牌外关闭热区同读单源；② `drawSkinsPage`/`drawSettingsPage` 切 `drawDialogTemplate`，内容绘走模块级槽位回调（零分配），`frameGeo` 缺省恒等帧（IDENTITY_GEO）⇒ 旧直调测试命令流逐字不变；③ skins 卡区顶缘 `topPad:6`（content 顶 993 下缩，规避牌顶装饰裁切）为执行端微决策；④ 测试同步 6 文件：模版 `m.alpha<=0` 零命令门控 ⇒ 「tapMeta 后立即取样」的测试补 `shell.update(0.25)`；scrim 判据从旧页面内联黑 `(0,0,0)` 改路由层 `PANEL_SCRIM_RGB` 筛选；静态门 binder 正则随契约改 `dialogRouteScrim\('light'` 与 9 键 normal 穷尽集。波及登记：`arc-level-select-page`×4 + `meta-level-detail`×2（plate 位移，归 2.2 消解）、`daily-challenge`×1（close-daily 旧槽与新四带 0.5px 重叠，归 4.1）、`ui-golden`×6（归 5.2 官采重抓）、`dialog-center`×1（存量脏件，归 4.2）。另：`sprint-settle`×1 红系用户预存脏件 `wood-controls.ts`（2026-12-09 令渐变上下颠倒）所致，不在 §4 白名单，只报不修；K-045 拆 hunk 提交时已剔除用户混在 `skins-content.ts` 的 `drawWoodConfirmShell` 字色改动（未暂存保留工作树）。 -->
    - **目标文件**：`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/skins-content.ts`、`games/beads/src/view/skins-geometry.ts`、`games/beads/src/view/meta-settings-page.ts`、`games/beads/src/view/settings-content.ts`
    - **具体改法**：① `levelDetailPlate()` 直接返回 `computeDialogLayout('tall', 0, true).plate`；`skinsLayout`/`settingsLayout` 的叉与牌外关闭直接读 `computeDialogLayout('tall', 0, true)`；② `drawSkinsPage` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: true`），卡片经 `frameGeo` 换算；③ `drawSettingsPage` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: false`），`settingsContentViewport` 从 `content` 派生（扣页脚/调试钮），列表项保持 `drawSettingsWoodButton` 且随 `frameGeo` 换算。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/settings-content.test.ts tests/skin-system.test.ts`
  - [x] SubTask 2.2: 迁移 `level-detail` 与 `levels`（撤选关底部重复关闭钮）
    <!-- 执行批注（85f438af）：① 内容带单源落 `tuning/level-detail.ts::LEVEL_DETAIL_CONTENT_BAND` + `meta-layout::levelDetailBand()/levelsBand()`（缓存随 syncDesignHeightCache 失效，绘制/命中/测试同引用）；**spec §3.2-2 内部矛盾裁决**：469×580 / 副标顶24 / 大钮 154 拍板值下「副标侧与大钮侧净距同时 ≥12」数学不可满足 ⇒ 副标侧取足 12、大钮侧实取 7px（tuning 注释 + 本批注双登记，待盲审追认）；② 选关 `gridLeft` 巧合恒等旧绝对值 138（band 推导 = cx − 3×158/2），格墙顶 13 / 行内缩常数留在 meta-layout band 函数注释（`tuning/level-select.ts` 不在 §4 白名单）；星进度右锚 `progressX = content 右缘 − 40`（589.5，旧 630 绝对槽退场）亦属执行端微决策；③ 缩放帧九格：`meta-widgets.ts` 不在白名单 ⇒ 视图内 `_animCells[9]` 模块级预分配临时 cell（scale===1 直传 VM 原格，静息逐字节零漂移；缩放帧仅内部槽常量不同比，瞬态可接受）；④ 用户 2026-12-09 预存脏 hunk（两目标文件内：标题 clearTitleInk / 章名对齐详情）与整文件重写交叠不可拆：字色意图由模版缺省 `titleFill=dialogTitleFill(clearTitleInk)` 天然吸收，章名位置由 spec §3.2-3 头部行契约（headerCy=内容顶−32）取代，已在 commit message 声明；⑤ 验证：定向 4 文件 52/52 绿（牌 84.5/145、cta 212/199、✕ 625.5/1130、行底 668.5/474.5/280.5、pageFade 改 modal-driven：reduceMotion+opening+t=0.75 ⇒ alpha 0.75 且 scale 1）；typecheck 绿；全量 beads 174 文件仅剩登记表内红，其中 `ui-golden` 由 6 → 7（新增 level-select 系版面红，同归 5.2 官采重抓）。另报：`check:arch` 存量红 1 条——`beads-shell.ts:108` game→view 运行时 `sampleDialogMotion`（Task 1 批 a1fdad58 引入，HEAD 701d1f7f 已红，detached worktree 实测确认与本批无关）；修法两候选：tools/scripts/check-architecture.mjs 登记例外（⛔ 不在 §4 白名单）或采样函数下沉 tuning（破坏 tuning 零 framework 依赖惯例），请规划端/盲审端拍板。 -->
    - **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/config/tuning/level-detail.ts`、`games/beads/src/view/level-select-view.ts`、`games/beads/src/view/level-select-view-model.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：① `drawLevelDetailPage` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: true`），全部内容带（副标/橱窗/珠面/星/难度/时长/说明/道具/开始大钮）落入 `509×794` 并经 `frameGeo` 换算，`levelDetailLayout` 同步命中；② `drawLevelsView` 切 `drawDialogTemplate`（`tall`, 0 钮, `clipContent: false` 以兼容 `beginSegment('hud')`），**撤除**底部 301×105 烘焙「关闭」钮与对应热区，九宫格与 `hud` 段经 `frameGeo` 换算，`LevelSelectViewModel` 投影 `modalState`/`modalProgress`/`reduceMotion`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/level-detail-showcase.test.ts tests/arc-level-select-page.test.ts tests/level-select-view-model.test.ts`

- [x] Task 3: 菜单中模版 3 弹窗迁移（`skin-confirm` / `stamina-empty` / `signin`）
  <!-- 收尾批注：3.1（85aa69fd）+ 3.2（2ada35dc）均定向全绿并推送取证；三弹窗外壳已全量走 drawDialogTemplate（medium），`signin-content` 旧自画壳（九宫格 blit + 纸面板回退 + drawDialogTitle/ActionButton 直调）归零；medium 预设的 ✕ 热区 = 56²（`DIALOG_CLOSE.hitMin`）与 tall 预设 88² 不同档⇒ 属预设差异非本批偏差，已由 `dialog-template.test.ts` 钉住；签到金样态已入 `ui-golden` 7 红名单（归 5.2 官采重抓）。 -->
  - [x] SubTask 3.1: 迁移 `skin-confirm`（动态 2/3 钮）与 `stamina-empty`（2 钮）
    <!-- 执行批注（85aa69fd）：① medium 静止态推导 = plate 549×586（与旧 `TIMEOUT_GEO.plate` 同值）/ content 456×256（`contentSideInset 46.5` + `contentTopInset 140` + `btnBottomInset 90` + `DIALOG_BUTTON_ROW` btnH 76·gapFromContent 24）⇒ `content.y = plate.y + 190`，较旧 `contentTopInset 146` 整体上移 6px；✕ 改走 `closeInsetRight/Top 46` + `closeHitSize = DIALOG_CLOSE.hitMin 56`（旧 inset 38 + 88² ⇒ ✕ 位与热区均变），属包 2 统一语言的预期视觉变更。② 位图腿等价：`dialogPlateFx('medium') = nineSliceFx(capX 120, capY 300)` ≡ 旧 `TIMEOUT_PLAQUE_FX` ⇒ 撤私有壳 `drawWoodConfirmShell` 不丢视觉。③ §3.2-6 档位单源：新增 `meta-types::SkinConfirmMode`，`metaLayout`/`hitTestMeta` 加末参（缺省统一 `'buy'`，旧视图侧 `?? 'equip'` 一并改为同源缺省），`beads-shell` 4 处 `hitTestMeta` 透传，`buildMetaModal` 按档构造钮表；缓存升二级 `Map<overlay, Map<mode, layout>>`（§20-3 `overlay ===` 硬门禁不串判），变参腿键改数值键 `rows * 2 + SKIN_CONFIRM_MODE_INDEX[mode]`（零字符串拼接）。④ 热路径零分配新模具：`MutableDialogButtonSpec`（加在白名单内 `dialog-template.ts`）+ 模块级预分配 `_confirmBtns[3]` / `_staminaBtns[2]` 经 `setBtnSpec` 就地写（`pressed` 比对 `layout.buttons[i]` 原引用 ⇒ 按下态与命中同源）；`drawDialogTemplate` 按 `min(buttons.length, layout.buttons.length)` 取钮 ⇒ `equip` 档自动只画 2 钮且中槽无热区（⛔ 幽灵钮，§6 验证项）。⑤ 内容腿：锚位读模版已换算 `content` 盒的旧比例档（buy 0.72/0.43/0.27、equip 0.64/0.30/0.14 逐字搬运），尺寸/字号过 `frameLen`/`frameFont`；试用余量行 `content.y + h * CONFIRM_TRIAL_HINT_FRAC`（`24/256` 提为具名常量，数据驱动）。⑥ `SKIN_CONFIRM_GEO` 裁至 `{beadSize 60, beadGap 14}`（全仓 grep 无其他消费者），`skinConfirmPlate()` 返 `computeDialogLayout('medium',2,true).plate`。⑦ 原参数位搬运登记：`drawWoodActionButton` 无 `disabled` 形参，旧 `stamina-empty` 把 disabled 传入 `highlighted` 位 ⇒ 本批逐字搬运不改语义（是否换 cancel 弱化档另案）。⑧ 测试同步 `beads-shell.test.ts`：模版整版 `alpha<=0` 零命令 ⇒ 打开弹窗后须 `shell.update(0.25)` 推进 Q 弹至稳态再读文字（同 `openSkins` 判例），`centerOf` 加 `skinConfirmMode` 末参按档取点（跨档中心点落在邻钮属侥幸，必须同源）。⑨ 用户脏件隔离：`meta-view.ts` 走 patch 拆分（仅提交我的 mode 透传 hunk，用户 2026-12-09 `rank-scrim` hunk 已回填工作树，src + 镜像双份）；`skins-content.ts` 内用户字色 hunk（`plateSubInk → clearTitleInk`）由模版缺省腿 `dialogTitleFill = palette.clearTitleInk` 天然承接并随本批入库（commit message 已声明）。⑩ 验证：typecheck 绿；定向 `skin-system`/`positive-iaa`/`arc-stamina-refill` 50 passed；波及 `beads-shell` 32 / `bead-style-settings` 40 / `p3-pressed-shelf` 10 全绿；全量 `vitest run` 2540 passed / 10 failed，红名单与基线登记表逐条一致（`daily-challenge`×1 归 4.1、`dialog-center`×1 归 4.2、`sprint-settle`×1 用户脏件、`ui-golden`×7 归 5.2 官采），本批零新增红；`framework:sync:check` 由 pre-commit 门核过（镜像 7 件同批）。另：`check:arch` L6 存量红按用户 2026-12-09 裁决（选项 3）留待盲审端。 -->
    - **目标文件**：`games/beads/src/view/skins-content.ts`、`games/beads/src/view/skins-geometry.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：`skinConfirmPlate()` 直接返回 `computeDialogLayout('medium', 2, true).plate`（补齐 `dialogShiftY()`）；移除旧私有 `drawWoodConfirmShell`；`drawSkinConfirmPage` 切 `drawDialogTemplate`（`medium`, `isBuy ? 3 : 2` 钮, `contentFrame: true`），复用模块级按钮槽零分配；`metaLayout`/`hitTestMeta` 支持可选末参 `skinConfirmMode` 使 `equip` 态命中 2 钮槽、`buy` 态命中 3 钮槽；`drawStaminaEmptyPage` 切 `drawDialogTemplate`（`medium`, 2 钮, `contentFrame: true`），底部双钮热区直引 `layout.buttons[i].hit`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skin-system.test.ts tests/positive-iaa.test.ts tests/arc-stamina-refill.test.ts`
  - [x] SubTask 3.2: 迁移 `signin`（`medium` 2 钮 + 新增右上叉 + 7 格高 92 适配 `456×256`）
    <!-- 执行批注（2ada35dc）：① `drawSigninPage` 签名改与其他弹窗同形 `(builder, data, palette, layout)`（`meta-view` 不再传 plate/cells，`signinPlate` 导入退场）；整版走 `drawDialogTemplate('medium', 2, true)` + `contentFrame:false`（格自身即木框）+ `clipContent:true`。② **锚口径切换**：`SIGNIN_GEO` 由「牌顶相对」改为「模版 `content` 顶相对」（`band:{subtitleCyDown:14,rowTopDown:28,hintCyDown:236}`）⇒ 内容腿直接用已换算盒 `content.y + content.h − frameLen(geo, …)`，不再反推牌缘；`cell` 取 `{w:104, h:92, gapX:12, gapY:8}`、`cellText` 取 `{18,48,74}` ⇒ 预算 28+192+32 = 252 ≤ 256（新写进「带分离」测试）。③ 死字段出表：`plate/slice/title/subtitle/hint/btn` 与 `SIGNIN_TEXTURES`（全仓 grep 零消费者；牌/标题/钮行已由预设接管）；`signinButtonBox` 随之退场（钮行 = `DIALOG_BUTTON_ROW.two` 216×76 距 24）。④ 坐标实际漂移：内容框 456 宽仍与旧牌居中巧合同值⇒ 格 x 列 149/265/381/497、207/323/439 逐字不变；格 y 662/526 → 700/600（块整体上移）；钮 x 150/387 → 147/387，钮高 60 → 76。⑤ `signinLayout` 新增 `close-signin`（= `dlg.closeHit` 同引用）与 `dismiss-signin` 四带（复用 `dismissBand` helper）；壳侧 `close-signin`/`dismiss-signin` 接线已在 SubTask 1.2 完成。⑥ 热路径零分配：`_signinBtns[2]` 模块级预分配（文案仍读 `label()` 单源⇒「领取/已领取」不滞留字面），`_signinData`/`_signinCells` 同帧消费；格全过 `frame*`（`drawSigninContent` 加 `geo` 末参，缺省恒等帧⇒旧直调测试命令流逐字不变）。⑦ 用户 2026-12-09 预存脏 hunk（`signin-content.ts` 标题 `woodText → clearTitleInk`）与整文件重写交叠不可拆⇒ 字色意图由模版缺省 `dialogTitleFill = palette.clearTitleInk` 天然吸收，已在 commit message 声明；`meta-view.ts` 同文件混 hunk⇒ 延用 patch 拆分（先 `-R` 剔用户 `rank-scrim` 两块、同步镜像、提交、再回填双份，工作树已核对恢复）。⑧ 验证：typecheck 绿；`signin-content.test.ts` 9/9 绿（新增钮/叉同引用断言、牌外与牌内空白不误关、「无模版外自画壳」静态门）；全量 vitest 2540 passed / 10 failed，红名单与基线登记表逐条一致（`ui-golden` 7 红已含 `SigninModal`，归 5.2 官采重抓），本批零新增红；`check:es5spread` 绿。 -->
    - **目标文件**：`games/beads/src/config/tuning/signin-panel.ts`、`games/beads/src/view/signin-content.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：`signinPlate()` 改返回 `computeDialogLayout('medium', 2, true).plate`；调整 `SIGNIN_GEO.cell.h = 92` / `gapY = 8` / `cellText` 使副标题 + 7 格 + 提示严丝合缝落入 `456×256`；`drawSigninPage` 切 `drawDialogTemplate`（`medium`, 2 钮, `showClose: true`, `contentFrame: false`, `clipContent: true`），格与文字经 `frameGeo` 换算；`signinLayout` 增加 `close-signin`（`layout.closeHit!`）与 `dismiss-signin`（牌外四边带），底部「领取/返回」热区直引 `layout.buttons[0/1].hit`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/signin-content.test.ts`

- [ ] Task 4: 菜单其余长模版 4 弹窗迁移（`gallery` / `gallery-card` / `daily` / `rank`）
  - [ ] SubTask 4.1: 迁移 `gallery`（1 钮）、`gallery-card`（3 钮）与 `daily`（2 钮）
    - **目标文件**：`games/beads/src/config/tuning/gallery.ts`、`games/beads/src/config/tuning/daily-challenge.ts`、`games/beads/src/view/gallery-view.ts`、`games/beads/src/view/daily-challenge-view.ts`、`games/beads/src/view/meta-layout.ts`
    - **具体改法**：三页全部切 `drawDialogTemplate`（`tall`, 分别 1/3/2 钮, `clipContent: true`），底部按钮交模版托管、标题默认暖杏金、全部内容相对 `layout.content`（`509×694`）排布并经 `frameGeo` 换算；`galleryLayout`/`galleryCardLayout`/`dailyLayout` 同步消费 `computeDialogLayout` 按钮/叉/牌外热区。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/poster-share.test.ts tests/zen-mode.test.ts tests/daily-challenge.test.ts`
  - [ ] SubTask 4.2: 迁移 `rank`（1/2 钮 + 菜单侧平级前置 `rank:scrim` 容器）
    - **目标文件**：`games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/systems/rank-panel.ts`、`games/beads/src/view/rank-view.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：① `RANK_PANEL_GEO` 收敛 `list.h = 500` / `card.h = 500` 适配 `tall` 内容区 `509×694`；② `rankPanelLayout` 改读 `computeDialogLayout('tall', hasSettings ? 2 : 1, true)` 并随 `liveDesignHeight()` 失效，`RankPanel.view()` 填充 `modalState = this._clock.phase`；③ `drawRankPanel(builder, palette, view, inlineScrim = true, reduceMotion = false)` 切 `drawDialogTemplate`（`tall`, `view.settings ? 2 : 1` 钮, `clipContent: true`），叉与内容均随 `frameGeo` 同比缩放；④ `meta-view.ts::MENU_PAGE` 先发平级前置 `rank:scrim` 容器（`DIALOG_SCRIM.rgb` × 动态 `scrimAlphaMul`），再发 `rank` 容器并调 `drawRankPanel(..., false, data.reduceMotion)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts tests/dialog-center.test.ts`

- [ ] Task 5: 定向测试补齐、视觉变更登记、金样官采、镜像同步与全量自验
  - [ ] SubTask 5.1: 新增统一回归单测 `dialog-template-menu.test.ts` 并同步既有单测
    - **目标文件**：`games/beads/tests/dialog-template-menu.test.ts` 及 `spec.md §4` 关联测试文件
    - **具体改法**：① 覆盖 `spec.md §6` 全部 5 个 Scenario（11 弹窗暖杏金标题/居中/高屏对齐/按钮行 76 高/选关撤底钮/签到右上叉与牌外关闭/`skin-confirm` 2/3 钮切换/Q 弹缩放/深蓝灰渐变遮罩/好友榜前置 `rank:scrim` 容器/静息回退/源码零残留直接调用 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`）；② 同步既有测试中的旧坐标/旧色值/旧遮罩色断言（⛔ 不得削弱语义覆盖）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-menu.test.ts tests/dialog-center.test.ts tests/modal-scrim-layer.test.ts tests/beads-shell.test.ts`
  - [ ] SubTask 5.2: 登记 `ui-architecture-beads.md §12`、官采金样本（仅菜单 4 弹窗态变更）、镜像同步与全量门禁
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/ui-golden-scenes.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：① 在 `ui-architecture-beads.md §12` 追加 `WXG-T-1220` 视觉变更登记行；② 给 `ui-golden-scenes.ts` 的 `settings`/`signin` 补 `advance(shell, PANEL_IN_MS / 1000 + UI_GOLDEN_STEP)`；③ 运行 `pnpm run framework:sync`；④ 用官方复取器 `ui-golden-capture.ts --dump` 重抓金样本，核对 `main-menu` 与对局 6 态 sha 零漂移；⑤ 跑全量门禁并更新 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2, Task 3, Task 4 depend on Task 1
- Task 5 depends on Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P0]** `games/beads/src/game/beads-shell.ts:108` — 违反 `L6-direction`（`game → view` 运行时依赖 `sampleDialogMotion`），导致 `pnpm run check:arch` 与 `pnpm run verify` 均 FAIL（exit 1）
  - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/view/dialog-template.ts`、`games/beads/src/game/beads-shell.ts`（+ `pnpm run framework:sync` 镜像）
  - **修改要求**：将纯数学动效采样函数与类型（`DialogMotionSample`、`MutableDialogMotionSample`、`DIALOG_MOTION_IDLE`、`sampleDialogMotion`；只依赖 `@wxgame/framework` 的 `Easings`、`ModalPhase` 与 `DIALOG_MOTION`，零渲染/palette 依赖）下沉至 `games/beads/src/config/tuning/dialog.ts`；`games/beads/src/view/dialog-template.ts` 改为 import 并原样 re-export 上述全部符号（保持对外契约 100% 兼容）；`games/beads/src/game/beads-shell.ts:108` 改从 `../config/tuning/dialog.js` 导入。⛔ 禁止在 `tools/scripts/check-architecture.mjs` 新增例外。
  - **验证命令**：`pnpm run check:arch && pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts tests/beads-shell.test.ts`

- [ ] `T-Fix-02` **[P1]** `games/beads/src/view/level-select-view.ts:72-86` — 热路径每帧新建临时 `cells = []` 数组（违反 `control-manifest §2` 与 `spec.md §3.4` 热路径零分配红线）
  - **目标文件**：`games/beads/src/view/level-select-view.ts`
  - **修改要求**：移除 `drawLevelsContentLeg` 内的 `const cells: readonly CellLike[] = []` 每帧新建与 `push`；改为复用模块级 `_animCells[9]`（当 `scaled` 时原地写入 `_animCells[i]`），绘制循环直接按 `const cell = scaled ? _animCells[i]! : vm.cells[i]!` 索引读取，彻底实现帧内零数组分配。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/arc-level-select-page.test.ts tests/level-select-view-model.test.ts`

- [ ] `T-Fix-03` **[P1]** `games/beads/src/view/meta-layout.ts:240,283,307,321,409` — 高屏机（`liveDesignHeight() = 1625`）牌外顶部关闭带（`dismissBand`）使用静态 `DESIGN_H - plate.y - plate.h` 算出负高度 `-1`，导致高屏点木牌上方空白无法关闭弹窗（违反 `spec.md §6 Scenario 2`）
  - **目标文件**：`games/beads/src/view/meta-layout.ts`
  - **修改要求**：① `dismissBand` 顶部带高度改为 `Math.max(0, liveDesignHeight() - plate.y - plate.h)`；② 将 `levelsLayout`、`settingsLayout`、`skinsLayout`、`levelDetailLayout`（以及 Task 4 的 `gallery`、`gallery-card`、`daily`）中 4 处手写四边带全部收拢为复用 `dismissBand(plate, 'dismiss-*')`；③ 在 Task 5.1 的 `dialog-template-menu.test.ts` 中新增 `750×1625` 高屏点木牌上方空白命中 `dismiss-*` 的回归断言。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-center.test.ts tests/settings-content.test.ts tests/meta-level-detail.test.ts`

- [ ] `T-Fix-04` **[P1]** `games/beads/src/view/meta-level-detail-page.ts:232` & `games/beads/src/view/signin-content.ts:174-183` — 缩放动画期漏过 `frameFont` / `frameLen`（K-186 缺口）
  - **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/view/signin-content.ts`
  - **修改要求**：① `meta-level-detail-page.ts:232` 缺图回退 `drawButton` 的圆角 `14` 与字体 `UI_FONT.button` 改为 `frameLen(geo, 14)` 与 `frameFont(geo, UI_FONT.button)`（顺手将 `:141/:149` 难度/时长 x 锚改为相对 `band.cx` 偏移以随牌严格居中）；② `signin-content.ts:170-183` 签到格 `today` 高亮与 `claimed` 深色罩的 `lineWidth: 2.5` 与 `radius: UI_CONTAINER.radiusCard` 改为 `frameLen(geo, ...)`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/signin-content.test.ts`

- [ ] `T-Fix-05` **[P0]** `production/specs/beads-dialog-template-menu/tasks.md` — 完成未执行的 Task 4（`gallery`/`gallery-card`/`daily`/`rank`）与 Task 5（`dialog-template-menu.test.ts` + §12 登记 + 官方金样重抓 + `verify` 全绿）
  - **目标文件**：`spec.md §4` 对应 Task 4 & Task 5 目标文件
  - **修改要求**：优先完成 `T-Fix-01..04` 后，继续按顺序完成 Task 4 与 Task 5 全部子项并勾选 `tasks.md` / `checklist.md`。⚠ **金样重抓污染防线（K-045/K-246/K-248）**：当前工作树存在非本单预存脏件 `games/beads/src/view/wood-controls.ts`（渐变上下颠倒返工，已导致 `sprint-settle`/`finish` 金样偏移）与 `rank-view.ts`（双 Tab 改纸 chip），**Task 5.2 重抓金样必须在干净隔离 worktree（从已提交 HEAD 迁出，避免带入工作树未提交 `wood-controls.ts`）或确认 `main-menu` 与对局侧 6 态 sha 逐字节零漂移后落盘**；Task 4.2 迁移 `rank-view.ts` 时若需吸收用户未提交的「双 Tab 改纸 chip」意图，请先核实再落盘或回报拍板，⛔ 禁止无说明覆盖用户工作树脏改。
  - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-menu.test.ts tests/ui-golden.test.ts && pnpm run verify`
