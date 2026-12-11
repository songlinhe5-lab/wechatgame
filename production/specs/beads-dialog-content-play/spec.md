# 对话框中间内容区重设计 · 包 2：对局侧 4 弹窗内容样式升级与真机验证 Spec

- **Feature**: `beads-dialog-content-play`
- **Task ID**: `WXG-T-1247`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 2/2：对局侧 4 弹窗 P05/P06/P07/P08a 中间内容区重设计 + 3 枚轻量装饰切图接线 + 干净隔离树金样官采 + 真机验证清单；强前置依赖包 1 WXG-T-1246 已合入以复用 WOOD_CONTROL_INK 与 DIALOG_CONTENT_TEXTURES 底座；强硬约束 = 仅改中间内容区，木牌底板/暖杏金标题/右上叉/底部通用按钮 100% 零改动）`
- **Base Commit**: `610ce38f`（⚠ 强前置依赖 `WXG-T-1246` 合入，执行端从 `WXG-T-1246` 合入后的最新 `HEAD` 起步；规划批已归档 7 枚透明切图正本 `games/beads/design/art/final/assets/detail/ui_*@2x.png` 与 pal-256 待投件 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/*.png`；⚠ 工作树预存未提交脏件：`games/beads/cocos/assets/scripts/game/config/{arcs,levels-data,tuning/level-detail}.ts`、`games/beads/package.json`，⛔ 严禁触碰或暂存，K-045/K-137/K-243）
- **Authoritative Sources**:
  - Figma 终稿正本：`PBIK3RbfGlfzFsAnd97ZsP` 页 `672:93`（`对话框统一模版`）已定稿内容区节点：`P05 过关结算` (`704:404`)、`P06 冲刺结算` (`704:423`)、`P07 通关画面` (`704:438` / `739:529`)、`P08a 回放结束` (`704:457`)；切图入库 `716:338` Section 4 (`738:375, 377, 378`)
  - 用户 2026-12-11 三项拍板：① **范围** = P0+P1 全量重设计 + P2 补齐；② **资产策略** = 轻量混编（复用现有 9s 暗胡桃木内容框与金星，7 枚小装饰合计 112.7 KB ≤ 150 KB 预算，本包 3 枚 47.9 KB）；③ **外壳硬不变式** = **「只改中间内容区，背板、标题、右上叉、底部通用按钮等通用设计元素一律不改」**
  - 前置契约：`production/specs/beads-dialog-content-menu/spec.md`（`WXG-T-1246`）、`production/qa/asset-provenance.md §0.7`、`games/beads/design/art/specs/assets-spec.md §4.2`
  - 架构与红线：`docs/architecture/control-manifest.md §0/§2/§3/§8/§20`、`docs/architecture/ui-architecture-beads.md §12`、`AGENTS.md §3`
  - 命中教训：`K-045`/`K-046`/`K-052`/`K-137`/`K-186`/`K-208`/`K-243`/`K-246`/`K-248`/`K-253`/`K-255`

## 1. Why

对局侧 7 弹窗与回放结束卡在 `WXG-T-1222` 统一至 `DialogTemplate` 外壳后，以下 4 处**中间内容区**仍存在明显视觉层级与风格失配：
1. **P05 过关结算**：星级/用时/发豆直接浮在浅木牌上缺少暗木聚光收束，三星齐平缺少高光聚焦，奖励行缺金豆币视觉锚点。
2. **P06 冲刺结算**：三行同字号平铺统计列表无主次焦点，`NEW BEST` 为生硬矩形块，缺乏结算冲击感。
3. **P07 通关画面**：顶部为生硬三色横杠，9 行关星列表与底部作品架仍为刺眼纯白纸板 `palette.panel`，与暖木工坊风格强烈割裂。
4. **P08a 回放结束**：`own-last` 态中间内容区完全留空，与 `P08b 演示结束` 暗木框不对称。

本包在不触碰任何通用外壳元素的前提下完成上述 4 弹窗中间内容区升级，并通过干净隔离树官采仅更新 `clear` / `sprint-settle` / `finish` 三帧金样，最后完成 Cocos `.meta` 导入与微信小游戏真机验证收口。

## 2. What Changes

- **对局侧 3 枚轻量装饰切图接线（延续 `WXG-T-1246` 底座）**：
  - `games/beads/src/config/tuning/dialog.ts`：在 `DIALOG_CONTENT_TEXTURES` 追加 3 键：`clearBeadCoin` / `sprintNewBest` / `finishLaurel`；按需微调 `CLEAR_CONTENT_BAND` / `SPRINT_SETTLE_BAND` / `FINISH_CONTENT_BAND` 内容区内部锚距（⛔ 不改 `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / 任何底部按钮热区）。
  - 将 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/` 下对应 **3 枚** pal-256 PNG 拷入 `games/beads/cocos/assets/textures/detail/`（⛔ 严禁手写 `.meta`，L1）；在 `dev/harness/main.ts` 与 `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts` 注册该 3 键。
- **对局侧 4 弹窗中间内容区重绘（热区与模版参数零破坏）**：
  - `P05 过关结算`（`view-model.ts::drawClearPanel` / `drawClearContent`、`systems/clear-panel.ts`）
  - `P06 冲刺结算`（`view-model.ts::drawSprintSettle` / `drawSprintSettleContent`、`systems/sprint-settle.ts`）
  - `P07 通关画面`（`view-model.ts::drawFinishPanel` / `drawFinishContent`、`systems/finish-panel.ts`）
  - `P08a 回放结束`（`replay-page.ts::drawReplayEndBar`）
- **视觉登记、金样官采、回归测试与镜像同步**：
  - `docs/architecture/ui-architecture-beads.md §12` 追加 `WXG-T-1247` 视觉变更登记。
  - 在**干净隔离 worktree**（`K-246`/`K-248`）用官方 `tests/ui-golden-capture.ts --dump` 重抓 `wxg-t-298-ui-golden.json`：仅 `clear` / `sprint-settle` / `finish` 3 态更新，其余 **8 态**（`main-menu`/`level-select`/`level-select-mid`/`settings`/`signin`/`play`/`pause`/`fail`）`sha` 逐字节零漂移！
  - 新增 `games/beads/tests/dialog-content-play.test.ts` 并运行 `pnpm run framework:sync`。

## 3. 接口、数据与数值契约

> ⛔ 新常量属表现层不进 `systems-index.md §3`（K-052）；⛔ 禁止改动 `view/palette.ts`；`view/` 严禁裸 hex/`rgba()`（`§20-2`）；热路径零分配；全部坐标/圆角/线宽/字号经 `frameX/frameY/frameLen/frameFont`（K-186）；3 枚切图均经 `menuBitmapReady(...)` 门控并带程序化降级腿（K-253），确保单测与无位图 `ui-golden` 仍稳定表达完整视觉与文案语义。

### 3.1 `DIALOG_CONTENT_TEXTURES` 追加 3 键（`games/beads/src/config/tuning/dialog.ts`）

```ts
export const DIALOG_CONTENT_TEXTURES = Object.freeze({
  // 包 1（WXG-T-1246）菜单 4 键
  memorialSeal: 'bitmap__ui_memorial_seal',
  dailyPouch: 'bitmap__ui_daily_pouch',
  staminaHeartEmpty: 'bitmap__ui_stamina_heart_empty',
  rankEmptyCat: 'bitmap__ui_rank_empty_cat',
  // 包 2（WXG-T-1247）对局 3 键
  clearBeadCoin: 'bitmap__ui_clear_bead_coin',
  sprintNewBest: 'bitmap__ui_sprint_new_best',
  finishLaurel: 'bitmap__ui_finish_laurel',
} as const);
```

- 投放映射（`cocos-ready/*.png` → `games/beads/cocos/assets/textures/detail/*.png`，3 枚合计 **47.9 KB**；与包 1 合计 7 枚 **112.7 KB ≤ 150 KB**）：
  - `clearBeadCoin` → `detail/ui_clear_bead_coin`（harness `/detail-assets/ui_clear_bead_coin@2x.png`，@1x `56×56`）
  - `sprintNewBest` → `detail/ui_sprint_new_best`（harness `/detail-assets/ui_sprint_new_best@2x.png`，@1x `220×78`）
  - `finishLaurel` → `detail/ui_finish_laurel`（harness `/detail-assets/ui_finish_laurel@2x.png`，@1x `194×150`）

### 3.2 对局侧 4 弹窗中间内容区版式契约（全锚 `layout.content`，外壳 0 改动）

1. **`P05 过关结算`（`medium`, 3 钮, `content 456×292`, `clipContent: false`）**：
   - 暗胡桃木 9s 聚光内容框：将 `drawClearPanel` 传给 `drawDialogTemplate` 的 `contentFrame` 由 `false` 改为 **`true`**（自动复用 9s 暗胡桃木内容框；保持 `clipContent: false` 以不裁切牌框右上 `replay` 钮与星级弹跳）。
   - 拱形三星排列：3 颗星沿水平 `layout.starX[0..2]` 排布，中间星（`i === 1`）中心上抬 **`+10px`** 且尺寸微放大 `×1.08`，左右两星保持基准高度；继续保留 `clearStarsShown` / `clearStarPopScale` 逐颗弹出与 `menuBitmapReady(MENU_TEXTURES.clearStar)` 位图/五角星双腿。
   - 奖励发豆行（`snap.clearCoins > 0`）：在 `+${snap.clearCoins} 豆` 文本左侧并排绘 `36×36` `DIALOG_CONTENT_TEXTURES.clearBeadCoin`（`menuBitmapReady` 门控；缺图腿绘程序化暖金双环小圆豆币），图文组在 `rewardCx` 水平居中；当 `snap.clearDoubleAvailable` 为真时仍左移避让右侧 `2× 领豆` 胶囊——同时 `extraButtons[1]`（`2× 领豆`）传入 `leadingIcon: DIALOG_CONTENT_TEXTURES.adIcon`（`28px`，位图就绪时去掉文字前裸 `▶ ` 改绘统一暖木胶片广告标，缺图腿保留 `'▶ 2× 领豆'` 兼容既有单测；胶囊与 `replay` 钮热区 100% 保持原位零改动）。
   - 保持 `zen`（作品名 + 无压烫熨完工）、`daily`（用时 + 品质分）与 `normal`（用时 + 差距提示）三档文案与颜色对比度（暗胡桃木底上统一高对比奶油白 `WOOD_CONTENT_TEXT` / `goldAccent` + 深投影）。
   - 禁飞带 `CONFETTI_NOFLY_YMIN/MAX` 保持不动（`confetti.test.ts` 零破坏）。
2. **`P06 冲刺结算`（`medium`, 2 钮, `content 456×292`, `contentFrame: true`, `clipContent: true`）**：
   - `NEW BEST` 荣誉彩带（`snap.isNewBest === true`）：顶部居中 `200×64` 槽位优先 `blit(DIALOG_CONTENT_TEXTURES.sprintNewBest)`（`menuBitmapReady` 门控）；缺图腿绘暖金双层彩带胶囊（`goldAccent` 描边 + `amberTabTop` 底）并叠 `SPRINT_SETTLE_NEW_BEST`（`28px` 固定字号不走 `bodyFont`，守 BD-45 契约；注：即使走位图腿也可保留极低侵入或由单测按双腿断言，若 `sprint-settle.test.ts` 断言了 `SPRINT_SETTLE_NEW_BEST` 文本命令则缺图腿必发该文本，位图腿图内已烘 `NEW BEST` 艺术字不重绘重叠字）。
   - 主分视觉焦块：内容区上中段居中突出展示 `values[0]`（单局主分，`goldAccent` + `detailTitle` 大号粗体 + 深投影）与轻标 `本局得分`（`warmCreamSub`）。
   - 下半双列凹槽子卡（`2 × 202×92`，间距 `16`，总宽 `420 ≤ 456`，`walnutInset` 底 + `walnutInsetBorder` 1.5px 描边，radius `12`）：左卡展示 `最高梯位` 标签 + `values[1]`，右卡展示 `最高连击` 标签 + `values[2]`（文案与格式化仍 100% 单源来自 `sprintSettleRows(...)`）。
3. **`P07 通关画面`（`tall`, 2 钮, `showClose: true`, `content 509×694`, `clipContent: true`）**：
   - **撤除**顶部 3 段彩色横杠（原 `accentPrimary / adBadge / accentPrimary` 三条 `rect`）。
   - 顶部荣誉金月桂环带（`top` 下 `118px` 内居中）：绘 `240×146` `DIALOG_CONTENT_TEXTURES.finishLaurel`（`menuBitmapReady` 门控；缺图腿绘程序化暖金荣誉椭圆环标），环心居中 `共 ${total} / ${max} ★`（`goldAccent` 粗体 + 深投影）与下方轻字 `本章荣耀总览`（`warmCreamSub`）。
   - 9 行星级总览列表（彻底消除原刺眼白纸 `palette.panel` 行底！）：改用深浅交替暖胡桃木圆角条（奇数行 `walnutInset` / 偶数行 `walnutRowAlt`，`walnutInsetBorder` 1px 描边，radius `10`），行高紧凑适配使 9 行 + 荣誉顶带 + 底部作品架严丝合缝落入 `694` 内容区（同步 `FINISH_CONTENT_BAND` 常量，`finishRowsShown` / `finishRowPopScale` 逐行弹入与 `reduceMotion` 退化 100% 保留）；关名文字改 `WOOD_CONTENT_TEXT` + 深投影，得星 `STAR_GOLD` / 未得星 `walnutInsetBorder` @ α0.45。
   - 底部作品陈列架（彻底消除原白纸 `drawPaperPanel`！）：改用 `drawWoodContentFrame(b, ...)` 暗胡桃木展示托盘承载 `shelf.cells` 缩略图与暖胡桃虚线空槽（`walnutInsetBorder`）。
4. **`P08a 回放结束`（`replay-page.ts::drawReplayEndBar`, `short`, 2 钮, `content 456×110`）**：
   - 将 `own-last` 与 `bot-demo` 统一设为 `contentFrame: true, clipContent: true`。
   - `drawReplayEndContent` 模块级内容腿：`demo` 态保持 `'机器人完成了第 N 关'`，非 `demo`（`own-last`）态绘制居中 `'本局回放已播完'`（`WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK` + `frameFont(geo, UI_FONT.hudSmall)`），实现 `P08a` 与 `P08b` 对称统一的暖木凹槽体验。
5. **对局页看广告角标统一（`play-page.ts`：`btn_expand` + 3 张道具卡 `ad_badge`，范围 A 第 6 处）**：
   - 在 `play-page.ts` 绘制 `btn_expand` 与道具卡右上 `28×28` 视频角标时：若 `menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon)` 为真，直接 `builder.blit(DIALOG_CONTENT_TEXTURES.adIcon, bx, by, 28, 28)`；若为假（无位图单测 / `ui-golden` 宿主），完整保留既有深棕圆角方块 + 白色 `▶` 程序化角标 ⇒ **`play` 态金样本 100% 零漂移**！

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/cocos/assets/textures/detail/ui_clear_bead_coin.png`（从 `proposals/dialog-content-20261211/cocos-ready/` 拷贝）
- `games/beads/cocos/assets/textures/detail/ui_sprint_new_best.png`（同上）
- `games/beads/cocos/assets/textures/detail/ui_finish_laurel.png`（同上）
- `games/beads/tests/dialog-content-play.test.ts`（定向回归测试）

### 允许修改
- `games/beads/src/config/tuning/dialog.ts`（仅追加 3 键至 `DIALOG_CONTENT_TEXTURES` 与微调 `CLEAR_CONTENT_BAND` / `SPRINT_SETTLE_BAND` / `FINISH_CONTENT_BAND` 内容带内部参数；⛔ 禁改 `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW`）
- `games/beads/src/config/tuning/menu.ts`（仅 `CLEAR_CONTENT_BAND` / `SPRINT_SETTLE_BAND` / `FINISH_CONTENT_BAND` 三个 BAND 常量——2026-12-11 用户裁定「扩白名单」：spec §2 原将这三个常量误记在 `dialog.ts`，实际定义落在 `menu.ts`；⛔ 禁改菜单侧其他常量）
- `games/beads/src/systems/clear-panel.ts`（仅若需随 `CLEAR_CONTENT_BAND` 同步行锚，⛔ 禁改底部按钮与 `replay`/`double-coins` 热区）
- `games/beads/src/systems/sprint-settle.ts`（仅同步主分/双卡布局几何，⛔ 禁改底部双钮热区与 `sprintSettleRows` 格式）
- `games/beads/src/systems/finish-panel.ts`（仅同步荣誉顶带/9 行/陈列架纵向坐标，⛔ 禁改底部双钮与右上叉热区）
- `games/beads/src/view/view-model.ts`（仅修改 `drawClearPanel`/`drawClearContent`、`drawSprintSettle`/`drawSprintSettleContent`、`drawFinishPanel`/`drawFinishContent`）
- `games/beads/src/view/play-page.ts`（仅 `btn_expand` 与道具卡 `ad_badge` 增 `menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon)` 位图分支，缺图腿逐字不动）
- `games/beads/src/view/replay-page.ts`（仅修改 `drawReplayEndBar` 与内容腿补齐 P08a 文案与内容框）
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（仅增 `DIALOG_CONTENT_TEXTURES` 3 条 `BITMAP_ASSETS` 登记）
- `dev/harness/main.ts`（仅增 `DIALOG_CONTENT_TEXTURES` 3 条 `MENU_FILE` 登记）
- `games/beads/cocos/assets/scripts/game/**`（仅由 `pnpm run framework:sync` 自动镜像同步，禁止手改）
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 视觉变更登记）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅由官方 `ui-golden-capture.ts --dump` 在干净隔离树重抓，⛔ 禁手改）
- 关联既有测试文件（仅当旧白纸底/旧三色杠/旧行 y 断言与新设计互斥时同步，⛔ 不得削弱语义）：`games/beads/tests/{clear-panel,sprint-settle,finish-panel,p3-pressed-shelf,bot-replay,dialog-template-play}.test.ts`

### 严禁触碰
- ⛔ `games/beads/src/view/dialog-template.ts`、`games/beads/src/view/dialog-shell.ts`、`games/beads/src/view/wood-controls.ts`、`DIALOG_PRESETS`、`DIALOG_BUTTON_ROW`（外壳 100% 不动！）
- ⛔ `games/beads/src/view/palette.ts`（色表锁零触碰！）
- ⛔ 所有菜单侧视图文件（`gallery-view`/`daily-challenge-view`/`rank-view`/`skins-content`/`signin-content`/`settings-content`/`meta-level-detail-page`/`level-select-view`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/design/gdd/systems-index.md`（零 §3 冻结值改动）
- ⛔ 工作树预存脏件：`games/beads/cocos/assets/scripts/game/config/{arcs,levels-data,tuning/level-detail}.ts`、`games/beads/package.json`

## 5. Out of Scope

- 不改任何弹窗木牌背板、标题样式/字号/位置、右上叉、底部 0–3 通用按钮与遮罩动效。
- 不改暂停面板（P01）、倒计时结束（P02）、放弃确认（P03）、道具购买确认（P04）的已有内容区。
- 不在无编辑器环境伪造 `.meta`；真机验证项 `[R]` 在盲审 PASS 后按 `checklist.md §5` 执行（开 Cocos Creator 导入 `.meta` + 核 `type: "sprite-frame"` K-255 + `pnpm run build:cocos` + 微信扫码真机实测）。

## 6. Verification Plan

- **Scenario 1（7 枚资产全闭环）**：`DIALOG_CONTENT_TEXTURES` 全部 7 键与 `cocos/assets/textures/detail/` 7 PNG、`beads-blit-carrier.ts`、`dev/harness/main.ts` 全匹配；`pnpm run check:assets` 报 `孤儿 0 | 断链 0 | 死登记 0`。
- **Scenario 2（双腿渲染 + K-186 + 无白纸板）**：在 `dialog-content-play.test.ts` 中验证 `menuBitmapReady = false` 与 `true` 双腿下 P05（9s 内容框 + 拱形三星中星高于侧星 + 金豆币 blit/fallback + `2×` 避让）、P06（`NEW BEST` 彩带 blit/fallback + 主分 + 双列凹槽卡）、P07（无三色横杠 + 月桂环 blit/fallback + 交替暗胡桃木 9 行零白纸 + 暗木陈列架）、P08a（暗木框 + `本局回放已播完`），且补间缩放帧下全部子件经 `frame*` 换算不越界。
- **Scenario 3（干净隔离树金样官采 K-246/K-248）**：使用官方 `ui-golden-capture.ts --dump` 在干净隔离 worktree 重抓，两遍确定性一致；仅 `clear` / `sprint-settle` / `finish` 三态更新，其余 **8 态**（`main-menu`/`level-select`/`level-select-mid`/`settings`/`signin`/`play`/`pause`/`fail`）`sha` 逐字节全等。
- **Scenario 4（全量门禁 + 真机门 `[R]`）**：`pnpm run typecheck`、`check:arch`、`check:assets`、`check:es5spread`、`framework:sync:check`、`verify` 全绿；盲审 PASS 后按 `[R]` 项走 Cocos Creator `.meta` 导入 + `build:cocos` + `check:size`（≤4096 KB）+ 微信真机扫码全弹窗逐一核验。
