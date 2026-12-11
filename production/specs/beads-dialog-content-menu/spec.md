# 对话框中间内容区重设计 · 包 1：菜单侧 6 弹窗内容样式升级 Spec

- **Feature**: `beads-dialog-content-menu`
- **Task ID**: `WXG-T-1246`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 1/2：菜单侧 6 弹窗内容区重设计 + 4 枚轻量装饰切图接线 + 木面内容色表扩展；强硬约束 = 仅改中间内容区，木牌底板/暖杏金标题/右上叉/底部通用按钮 100% 零改动；包 2 = WXG-T-1247 对局侧 4 弹窗内容区升级，强依赖本包合入后执行）`
- **Base Commit**: `610ce38f`（规划批在 `610ce38f` 之上已归档 7 枚透明切图正本 `games/beads/design/art/final/assets/detail/ui_*@2x.png` 与 pal-256 待投件 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/*.png`；执行端从含本 spec 与归档资源的规划提交起步；⚠ 工作树预存未提交脏件：`games/beads/cocos/assets/scripts/game/config/{arcs,levels-data,tuning/level-detail}.ts`、`games/beads/package.json`，⛔ 严禁触碰或暂存，K-045/K-137/K-243）
- **Authoritative Sources**:
  - Figma 终稿正本：`PBIK3RbfGlfzFsAnd97ZsP` 页 `672:93`（`对话框统一模版`）已定稿内容区节点：`M08 拼豆展厅` (`704:264` / `739:372`)、`M09 完成纪念卡` (`704:283` / `739:456`)、`M10 每日挑战` (`704:304` / `739:485`)、`M06 体力不足` (`704:221`)、`M11a 好友榜列表` (`704:321`)、`M11b 好友榜空态` (`722:438`)、`M05a 装扮确认` (`704:188`)；切图入库 `716:338` Section 4 (`738:373, 374, 376, 379`)
  - 用户 2026-12-11 三项拍板：① **范围** = P0+P1 全量重设计 + P2 补齐；② **资产策略** = 轻量混编（复用现有 9s 暗胡桃木内容框与金星，7 枚小装饰合计 112.7 KB ≤ 150 KB 预算，本包 4 枚 65.0 KB）；③ **外壳硬不变式** = **「只改中间内容区，背板、标题、右上叉、底部通用按钮等通用设计元素一律不改」**
  - 资产来源与规格：`production/qa/asset-provenance.md §0.7`、`games/beads/design/art/specs/assets-spec.md §4.2`、`games/beads/design/art/proposals/dialog-content-20261211/generation-record.txt`
  - 架构与红线：`docs/architecture/control-manifest.md §0/§2/§3/§8/§20`、`docs/architecture/ui-architecture-beads.md §12`、`AGENTS.md §3`
  - 命中教训：`K-045`/`K-046`/`K-052`/`K-137`/`K-186`/`K-208`/`K-243`/`K-253`/`K-255`

## 1. Why

菜单侧 11 个弹窗在 `WXG-T-1220` 已统一外壳模版（`DialogTemplate`），但部分弹窗的**中间内容区**仍停留在早期低层级排布或与暖木工坊风格冲突的样式：
1. **对比度与层级问题（M08 / M09 / M10）**：副标题/章名/状态行直接用深色 `palette.text` 落在深暖木底上阅读吃力；珠面与信息区缺乏清晰装裱层级；每日 7 日连胜第 3/7 天缺里程碑视觉锚点。
2. **纯字堆叠与空白失衡（M06 体力不足）**：4 行居中文字单调堆叠，缺乏视觉主锚。
3. **跨风格割裂（M11a/b 好友榜）**：双 Tab 与空态卡仍为刺眼纯白纸板 `palette.panel`，与暗胡桃木工坊氛围严重脱节，且空态缺乏镇店三花猫情感引导。

本包严格在不触碰任何通用外壳元素的前提下，将上述菜单侧弹窗的中间内容区升级至 Figma `672:93` 终稿水准，并建立 `DIALOG_CONTENT_TEXTURES` 轻量装饰纹理接入底座。

## 2. What Changes

- **色表与纹理契约底座（零新增生产 `.ts` 文件、零改动 `palette.ts` 色表锁）**：
  - `games/beads/src/config/wood-palette.ts`：在 `WOOD_CONTROL_INK` 增补暗胡桃木凹槽、亚麻底衬、暖琥珀激活 Tab 与暖金/柔奶油文本色 token（共 10 个键值，供包 1 与包 2 共用）。
  - `games/beads/src/config/tuning/dialog.ts`：导出 `DIALOG_CONTENT_TEXTURES`（本包登记菜单 4 键 + 全游统一看广告图标 `adIcon` 共 5 键：`memorialSeal` / `dailyPouch` / `staminaHeartEmpty` / `rankEmptyCat` / `adIcon`；经 `src/index.ts` 自动透出）。
  - 资产投放与宿主接线：将 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/` 下对应 **5 枚** pal-256 PNG（含 `ui_icon_ad.png` 4.0 KB，合计 69.0 KB）拷入 `games/beads/cocos/assets/textures/detail/`（⛔ 严禁手写 `.meta`，L1）；在 `dev/harness/main.ts`（`/detail-assets/<name>@2x.png`）与 `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（`{ path: 'detail/<name>' }`）完成 5 键注册。
  - **可选前置图标槽（零外壳样式变化）**：在 `DialogButtonSpec` / `MutableDialogButtonSpec`（`dialog-template.ts`）与 `drawDialogActionButton` / `drawWoodActionButton` 仅增可选 `leadingIcon?: string` 与 `leadingIconSize?: number`（缺省 `undefined` 时逐字节零影响；仅当传入且 `menuBitmapReady(leadingIcon)` 为真时在文字左侧居中并排绘制该图标），供 M06「领 N 体力」、M05a「试用1局」及后续 P05「2× 领豆」统一渲染 `DIALOG_CONTENT_TEXTURES.adIcon`（缺图宿主回退既有文字腿，零金样漂移）。
- **菜单侧 6 弹窗中间内容区重绘（热区与模版参数零破坏）**：
  - `M08 拼豆展厅` & `M09 完成纪念卡`（`games/beads/src/view/gallery-view.ts`、`games/beads/src/config/tuning/gallery.ts`）
  - `M10 每日挑战`（`games/beads/src/view/daily-challenge-view.ts`、`games/beads/src/config/tuning/daily-challenge.ts`）
  - `M06 体力不足` & `M05a` 校验（`games/beads/src/view/skins-content.ts`）
  - `M11a/b 好友榜`（`games/beads/src/view/rank-view.ts`、`games/beads/src/config/tuning/rank-panel.ts`）
- **视觉登记、回归单测与镜像同步**：
  - `docs/architecture/ui-architecture-beads.md §12` 追加 `WXG-T-1246` 视觉变更登记（确认 11 态金样本零漂移）。
  - 新增 `games/beads/tests/dialog-content-menu.test.ts` 并执行 `pnpm run framework:sync`。

## 3. 接口、数据与数值契约

> ⛔ 新常量属表现层不进 `systems-index.md §3`（K-052）；⛔ 禁止改动 `view/palette.ts`（锁死 hex 条数与指纹）；`view/` 下严禁裸 hex/`rgba()`（`§20-2`）；热路径零分配（⛔ 帧内 `new`/`.map`/`.filter`/闭包）；全部坐标/圆角/线宽/字号经 `frameX/frameY/frameLen/frameFont` 换算（K-186）；所有 4 枚装饰图均经 `menuBitmapReady(...)` 门控并带同几何程序化降级腿（K-253）。

### 3.1 `WOOD_CONTROL_INK` 新增色 token（`games/beads/src/config/wood-palette.ts`）

| 键名 | 色值 | 用途（包 1 + 包 2 共用） |
|---|---|---|
| `linenBg` | `'#EFE2C9'` | 展厅/纪念卡/每日挑战拼豆装裱暖亚麻内衬 |
| `linenBorder` | `'#C7AE85'` | 暖亚麻内衬细描边 |
| `linenText` | `'#5A3416'` | 浅底/标签深胡桃墨色 |
| `walnutInset` | `'#4B2810'` | 暗胡桃木凹槽子卡 / 规则条 / 未选 Tab / 通关奇数行底 |
| `walnutInsetBorder` | `'#8D5B2B'` | 暗胡桃木凹槽柔描边 / 未点亮星 / 分隔线 |
| `walnutRowAlt` | `'#5C3315'` | 通关画面偶数行暖胡桃木交替底（包 2 复用） |
| `walnutDivider` | `'#8D5B2B'` | 内容框内水平细分隔线 |
| `amberTabTop` | `'#D98E34'` | 激活态木质 Tab / 选中材质胶囊高亮底 |
| `amberTabBot` | `'#B4691E'` | 激活态木质 Tab 底段（或按下暗档） |
| `amberTabBorder` | `'#F5C759'` | 激活态暖金描边 |
| `warmCreamSub` | `'#E6CFA8'` | 暗木面次级奶油说明字（高对比度，替代 `pal.text`） |
| `goldAccent` | `'#FFD65A'` | 暖金重点数值 / 里程碑奖励 / 章名强调色 |
| `dangerText` | `'#FF7C6B'` | 暗木面高对比柔珊瑚红（体力 0/5 读数） |

### 3.2 `DIALOG_CONTENT_TEXTURES`（`games/beads/src/config/tuning/dialog.ts`）

```ts
/** 对话框中间内容区轻量装饰纹理 id 表（宿主注册键；包 1 登记菜单 4 键 + 全游统一看广告标 `adIcon`，包 2/3 追加对局与暂停键）。 */
export const DIALOG_CONTENT_TEXTURES = Object.freeze({
  memorialSeal: 'bitmap__ui_memorial_seal',
  dailyPouch: 'bitmap__ui_daily_pouch',
  staminaHeartEmpty: 'bitmap__ui_stamina_heart_empty',
  rankEmptyCat: 'bitmap__ui_rank_empty_cat',
  /** 全游统一「看广告」图标（方案 1 暖木胶片放映标，128² @2x / 4.0 KB pal-256；覆盖全游 6 处）。 */
  adIcon: 'bitmap__ui_icon_ad',
} as const);
```

- 投放映射（`cocos-ready/*.png` → `games/beads/cocos/assets/textures/detail/*.png`，5 枚合计 **69.0 KB**）：
  - `memorialSeal` → `detail/ui_memorial_seal`（harness `/detail-assets/ui_memorial_seal@2x.png`，@1x `62×80`）
  - `dailyPouch` → `detail/ui_daily_pouch`（harness `/detail-assets/ui_daily_pouch@2x.png`，@1x `50×60`）
  - `staminaHeartEmpty` → `detail/ui_stamina_heart_empty`（harness `/detail-assets/ui_stamina_heart_empty@2x.png`，@1x `96×92`）
  - `rankEmptyCat` → `detail/ui_rank_empty_cat`（harness `/detail-assets/ui_rank_empty_cat@2x.png`，@1x `260×228`）
  - `adIcon` → `detail/ui_icon_ad`（harness `/detail-assets/ui_icon_ad@2x.png`，@1x `64×64`）

### 3.3 菜单侧 6 弹窗中间内容区版式契约（全锚 `layout.content`，外壳 0 改动）

1. **`M08 拼豆展厅`（`tall`, 1 钮, `content 509×694`, `clipContent: true`）**：
   - 顶栏凹槽条：居中夹在 `‹`/`›` 翻页钮之间（宽 `317`、高 `84`，`walnutInset` 底 + `walnutInsetBorder` 1.5px 描边，radius `12`），双行居中：上行 `收藏 X/Y  ★ A/B`（`WOOD_CONTENT_TEXT` + `TEXT_SHADOW_DARK`），下行 `章名 C/D`（`goldAccent` + `TEXT_SHADOW_DARK`，彻底替代暗木上低对比 `pal.text`）；`‹`/`›` 视觉与 `88×88` 热区维持 `layout.buttons` 同引用零改动。
   - 3×3 收藏墙（每格坐标仍直读 `layout.buttons` 零热区漂移）：
     - 已收藏格：外框 `drawWoodContentFrame(builder, x, y, w, h, false)` + 上部暖亚麻展陈内衬（`linenBg` + `linenBorder` 1px，radius `8`，内缩 `padX 8 / padTop 8 / padBottom 42`）+ 珠面居内衬居中 + 底部暖金星 `STAR_LABELS`（`goldAccent` + `TEXT_SHADOW_DARK`）。
     - 未收藏格：暗胡桃木凹槽底（`walnutInset` + `walnutInsetBorder` 1px，radius `10`）+ 内缩虚线框（或柔描边槽）+ 居中 `'未收藏'`（`warmCreamSub` @ α0.65）。
2. **`M09 完成纪念卡`（`tall`, 3 钮, `content 509×694`, `clipContent: true`）**：
   - 副标题行（`subtitleCyDown`）：改用 `goldAccent` + `TEXT_SHADOW_DARK`（替代低对比 `pal.text`）。
   - 珠面装裱画框：在 `270×270` 珠面外围绘制 `286×286` `drawWoodContentFrame` + 内缩 `8px` `linenBg` 暖亚麻画芯底板，使拼豆成品如挂画装裱居中呈现。
   - 4 枚材质胶囊（热区直读 `layout.buttons`，视觉 `115×56`）：选中态用 `amberTabTop` 底 + `amberTabBorder` 2.5px 描边 + `WOOD_CONTENT_TEXT`；未选已拥有用 `walnutInset` 底 + `walnutInsetBorder` 1.5px + `WOOD_CONTENT_TEXT`；未解锁用 `walnutInset` @ α0.65 + `warmCreamSub` @ α0.6。
   - 底部作品档案卡（`496×168` `drawWoodContentFrame`）：左侧三行文字保持既有文案（首次完成 / 通关品质 / 作品规格）并统一高对比色（首行 `goldAccent`，后两行 `WOOD_CONTENT_TEXT` / `warmCreamSub`）；右下角内缩 `(right - 14, bottom + 10)` 绘 `62×80` `DIALOG_CONTENT_TEXTURES.memorialSeal`（`menuBitmapReady` 为真走 `blit`，缺图腿画程序化暖金/深红双环火漆章圆标，零文本重叠）。
3. **`M10 每日挑战`（`tall`, 2 钮, `content 509×694`, `clipContent: true`）**：
   - 顶部日期与难度条（高 `68` 暗木凹槽条 `walnutInset` + `walnutInsetBorder`，radius `12`）：日期行 `WOOD_CONTENT_TEXT`，难度行 `goldAccent`（替代暗木上的 `pal.text`）。
   - 今日作品预览台：在 `224×224` 珠面外包 `240×240` `drawWoodContentFrame` + 内缩 `8px` `linenBg` 暖亚麻衬底。
   - 7 日连胜槽（`7×64`, `gapX 8`）：已达天 `drawWoodContentFrame(..., true)`，未达天 `walnutInset` + `walnutInsetBorder`；第 3 / 7 天里程碑格在日号与 `+30`/`+80` 之间叠绘 `26×30` `DIALOG_CONTENT_TEXTURES.dailyPouch`（`menuBitmapReady` 门控；缺图腿绘程序化暖金小圆点/徽标），文案字色统一 `WOOD_CONTENT_TEXT` / `goldAccent` / `warmCreamSub`。
   - 底部状态与规则暗木卡（宽 `496`、高 `106`，`drawWoodContentFrame`，顶缘落在连胜槽下 `18px` 内，总高 `≤660 ≤ 694`）：上行状态文案（`WOOD_CONTENT_TEXT` 粗体 + 投影）、中线 `walnutDivider` @ α0.45、下行加赠/最高分提示（`warmCreamSub`）。
4. **`M06 体力不足`（`medium`, 2 钮, `content 456×292`, `contentFrame: true` 不动）**：
   - 上半英雄带（`y ∈ [content.y + h * 0.50, content.y + h * 0.94]`）：左右双栏——左侧 `x = content.x + 28` 居中绘 `92×88` `DIALOG_CONTENT_TEXTURES.staminaHeartEmpty`（`menuBitmapReady` 门控；缺图腿绘程序化空心心形圆徽）；右侧 `x = content.x + 144` 左对齐（或右区居中 `cx = content.x + 286`）绘大号 `♥ ${data.stamina} / ${data.staminaMax}`（`dangerText` + `TEXT_SHADOW_DARK`，`detailTitle`）与副文 `每局需消耗 ${STAMINA_START_COST} 点体力`（`WOOD_CONTENT_TEXT`）。
   - 分隔线（`y = content.y + h * 0.44`，宽 `content.w - 48`，`walnutDivider` @ α0.5）。
   - 下半说明带：广告恢复行（`content.y + h * 0.30`，`adsLeft > 0 ? goldAccent : warmCreamSub`）+ 恢复倒计时行（`content.y + h * 0.14`，`warmCreamSub`），全部文案与数值真源不变。
   - **`M05a/b 装扮确认` & `M06` 统一广告标（`skins-content.ts`）**：核验 `CONFIRM_TRIAL_HINT_FRAC` 在 `content.h = 292` 下与上方文案间距充裕、零裁切；`M06`「领 N 体力」（`adsLeft > 0` 时）与 `M05a`「试用1局」（`!trialDisabled` 时）通过按钮可选 `leadingIcon: DIALOG_CONTENT_TEXTURES.adIcon`（`30px` / `24px`）统一渲染暖木胶片广告标（位图就绪时去掉 `领 N 体力` 文本前裸 `▶ `，缺图腿保留兼容文案；底钮尺寸/底纹/热区 100% 不动）。
5. **`M11a/b 好友榜`（`tall`, `1|2` 钮, `content 509×694`, `clipContent: true`）**：
   - 双 Tab（`layout.buttons` 中 `tab-total` / `tab-daily`，视觉 `240×56` 居中于 `88` 热区，零热区变动）：彻底替换原白底 `pal.panel` 纸 chip —— 选中态绘暖琥珀木质 Tab（`amberTabTop` 底 + 下半 `amberTabBot` 微阶 + `amberTabBorder` 2.5px 描边 + `WOOD_CONTENT_TEXT` 粗体投影）；未选态绘暗胡桃木凹槽 Tab（`walnutInset` 底 + `walnutInsetBorder` 1.5px 描边 + `warmCreamSub`）。
   - 规则说明条：在 `layout.rulesY` 对应纵向区间外包一整条暗胡桃木凹槽底衬（`509×82`，`walnutInset` @ α0.82 + `walnutInsetBorder` 1px，radius `12`），三行规则文案改用 `warmCreamSub` + `BODY_SHADOW`，清晰易读。
   - 空态卡（`view.state !== 'ready' && !view.canvas`，`layout.card 509×500`）：彻底替换原刺眼纯白 `pal.panel` 矩形，改用 `drawWoodContentFrame(builder, cx_left, cy_bot, cw, ch, false)` 暗胡桃木凹槽框 + 上半居中 `240×210` `DIALOG_CONTENT_TEXTURES.rankEmptyCat`（`menuBitmapReady` 门控；缺图腿绘程序化暖木双环爪印/拼豆盘占位徽标）+ 下半高对比奶油色状态文案 `rankStatusText(view.state, view.count)`（`WOOD_CONTENT_TEXT` + `BODY_SHADOW`）。
   - 画布宿主列表态（`view.canvas === true`）：保持 `builder.blit(RANK_OPEN_DATA_TEXTURE, ...)` 在 `layout.list` 同坐标零改动。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/cocos/assets/textures/detail/ui_memorial_seal.png`（从 `proposals/dialog-content-20261211/cocos-ready/` 拷贝）
- `games/beads/cocos/assets/textures/detail/ui_daily_pouch.png`（同上）
- `games/beads/cocos/assets/textures/detail/ui_stamina_heart_empty.png`（同上）
- `games/beads/cocos/assets/textures/detail/ui_rank_empty_cat.png`（同上）
- `games/beads/cocos/assets/textures/detail/ui_icon_ad.png`（同上，4.0 KB 全游统一看广告标）
- `games/beads/tests/dialog-content-menu.test.ts`（定向回归测试）

### 允许修改
- `games/beads/src/config/wood-palette.ts`
- `games/beads/src/config/tuning/dialog.ts`
- `games/beads/src/config/tuning/gallery.ts`
- `games/beads/src/config/tuning/daily-challenge.ts`
- `games/beads/src/config/tuning/rank-panel.ts`
- `games/beads/src/view/dialog-template.ts`（仅增可选 `leadingIcon`/`leadingIconSize` 透传，⛔ 禁改底板/标题/叉/底钮尺寸样式）
- `games/beads/src/view/dialog-shell.ts`（同上，仅透传可选前置图标）
- `games/beads/src/view/wood-controls.ts`（同上，仅支持可选前置图标与文字并排居中绘制，缺省 `undefined` 时逐字节等价）
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/daily-challenge-view.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/view/rank-view.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（仅增 `DIALOG_CONTENT_TEXTURES` 4 条 `BITMAP_ASSETS` 登记与 import）
- `dev/harness/main.ts`（仅增 `DIALOG_CONTENT_TEXTURES` 4 条 `MENU_FILE` 登记与 import）
- `games/beads/cocos/assets/scripts/game/**`（仅由 `pnpm run framework:sync` 自动镜像同步，禁止手改）
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 视觉变更登记）
- 关联既有测试文件（仅当旧颜色/旧白底断言与新暖木设计互斥时同步，⛔ 不得削弱语义）：`games/beads/tests/{gallery,daily-challenge,rank-panel,arc-stamina-refill,skin-system}.test.ts`

### 严禁触碰
- ⛔ `DIALOG_PRESETS`、`DIALOG_BUTTON_ROW` 及弹窗木牌底板/标题/右上叉/通用按钮底纹与热区尺寸（通用外壳样式 100% 不动；`dialog-template`/`dialog-shell`/`wood-controls` 仅限可选 `leadingIcon` 纯增量透传）
- ⛔ `games/beads/src/view/meta-layout.ts`、`games/beads/src/systems/rank-panel.ts`（零热区改动！）
- ⛔ `games/beads/src/view/palette.ts`（色表锁零触碰！）
- ⛔ `games/beads/src/view/{view-model,replay-page,timeout-view,signin-content,settings-content,meta-level-detail-page,level-select-view}.ts`（对局侧归包 2；其余菜单弹窗非本包对象）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/design/gdd/systems-index.md`（零 §3 冻结值改动）
- ⛔ 工作树预存脏件：`games/beads/cocos/assets/scripts/game/config/{arcs,levels-data,tuning/level-detail}.ts`、`games/beads/package.json`

## 5. Out of Scope

- 不改任何弹窗木牌背板、标题样式/字号/位置、右上叉、底部 0–3 通用按钮与遮罩动效。
- 不改对局侧 4 弹窗（P05/P06/P07/P08a，归 `WXG-T-1247`）及 3 枚对局侧装饰图。
- 不改 `ui-golden` 11 态夹具（本包 6 弹窗均不在 11 态内，金样必须保持 13/13 零漂移）。
- 不手工签发 `.meta` 或在无编辑器环境伪造 Cocos 构建。

## 6. Verification Plan

- **Scenario 1（纹理与资产门禁一致性）**：`DIALOG_CONTENT_TEXTURES` 4 键与 `cocos/assets/textures/detail/` 4 PNG、`beads-blit-carrier.ts`、`dev/harness/main.ts` 一一对应；`pnpm run check:assets` 报 `孤儿 0 | 断链 0 | 死登记 0`。
- **Scenario 2（双腿渲染 + K-186 缩放）**：在 `dialog-content-menu.test.ts` 中分别测试 `menuBitmapReady = false`（程序化降级腿）与 `menuBitmapReady = true`（位图 `blit` 腿）下 M08/M09/M10/M06/M11a/M11b 的命令流，断言：4 枚装饰图各自在对应弹窗发射预期 `blit`；M11a/b 零残留白纸 `palette.panel` 填充；补间缩放帧（`progress = 0.5`）下所有内容坐标/圆角/字号均随 `frame*` 缩放且不越 `content` 盒。
- **Scenario 3（外壳零改动 & 金样零漂移）**：`DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / `palette.ts` 零 diff；`tests/ui-golden.test.ts` 13/13 零漂移 PASS；`tests/bead-render.test.ts` 色表锁 PASS；`tests/dialog-template-menu.test.ts` 全绿。
- **Scenario 4（工程与架构红线）**：`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:assets`、`pnpm run framework:sync:check`、`pnpm run verify` 全绿。
