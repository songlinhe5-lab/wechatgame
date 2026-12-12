# 主菜单「单主题橱窗」切图资产规格（v1 提案 · 已被 v2 生产档取代）

> **状态**：**v1 提案 · 已被 v2 生产档取代（`WXG-T-955` 退场对账 · 2026-11-16）**。⛔ 本文 §3 的尺寸 / 命名 / 状态变体**不得再作为出图依据**；现役真源 = [`menu-layout-implementation-spec.md`](menu-layout-implementation-spec.md) §12 + `tuning/menu.ts::MENU_V2 / MENU_TEXTURES`。本文保留为 v1 设计史证与「为什么退场」的判据（逐条判定见 §3.0）。
> **从属**：母体 = [`assets-spec.md`](assets-spec.md)（§3 图集策略 / §4 命名规范 / §5 包体预算为正本，冲突以母体为准）。
> **关联**：
> - 位图腿 = [`ADR-0031`](../../../../../docs/architecture/adr/ADR-0031-framework-blit-static-bitmap-leg.md)。菜单 UI 进 `textures`（主包）；Boss 原图 `bitmap__boss_l9` 进 `themes`（`assets/themes`，微信分包）。
> - **本方案是对 [`menu-wall-signage-spec.md`](menu-wall-signage-spec.md) 卡 B/卡 C「作品墙 grid」模型的界面重设计**（墙→单主题橱窗 + ◀▶ 切换 + 三态）。招牌字形卡 A 仍有效（见 §8 抉择）。⛔ 本单**不覆写**旧卡既有内容，交主理人对账后再决定合并/取代。
> - 版面/交互上位 = `design/ux/ux-spec.md` §4（BOOT 主菜单屏）；本文只补**视觉与切图**面。
> **真源纪律**：色值仍走 `palette.ts`（`view/` 唯一 hex 持有处，L5）；本单**零新增 hex**。

---

## 0. 前置约定

| 项 | 口径 |
|---|---|
| 设计基准 | **750 × 1334 设计 px**（y 向上，同 ux-spec §3）；参考图为 1536×2752（≈9:16），换算系数 ≈ 0.488，**切图按 2× 出、落库按设计 px 标注** |
| 冲突序 | ux-spec §4（交互）> 本单（视觉/切图）> 参考图（氛围 mood，**非规格**）；数值以 ux/工程实测回填为准 |
| 位图 vs 程序化 | 本方案主体走**位图切图**（与旧「全程序化 0 位图」的 S0 立场不同，改走 ADR-0031 C′ 位图腿）；**哪些必须切图、哪些仍可程序化**见 §3 逐行标注 |
| 参考图**不是**规格 | `games/beads/design/art/shots/menu-showcase-20261010/` 是 AI 生成的**版面/氛围 mood**，中文小字可能错字、比例非像素精确；**切图以本单文字规格为准，图仅供构图参照** |

---

## 1. 版面分区与层序

自上而下四带（关系不变式优先于具体 y 值，y 值 `[待实测]`）：

```
┌───────────────────────────────────────────┐
│  [招牌 logo 拼豆小铺]        [钮][钮][钮]   │  Z1 顶栏：logo 左 · 三 utility 钮右
├───────────────────────────────────────────┤
│        ┌───────────────────────┐           │
│   ◀    │   单主题橱窗 (Z2)      │    ▶      │  Z2 橱窗带：左/右切换钮贴橱窗两侧外缘
│        │  ┌─────────────────┐  │           │
│        │  │ 射灯光晕         │  │           │
│        │  │  [正在挑战绶带]   │  │           │  ← 仅「进行中」态出现
│        │  │  名牌 / boss成品  │  │           │  ← 内容随三态变（见 §2）
│        │  └─────────────────┘  │           │
│        └───────────────────────┘           │
├───────────────────────────────────────────┤
│            [ 开 始 游 戏 ]                  │  Z3 主 CTA：与当前主题绑定，通栏下方
└───────────────────────────────────────────┘
```

**层序 z（自底向上）**：`L0 纸底背景` → `L1 橱窗框+玻璃+射灯` → `L2 橱窗内容（名牌/boss成品/绶带/金章）` → `L3 ◀▶ 切换钮` → `L4 顶栏（logo + 三钮）` → `L5 主 CTA 开始游戏` → `L6 overlay`。

**关系不变式（判据，非 y 值）**：
- 橱窗**垂直填满** Z1 与 Z3 之间，无大片留白（本轮定稿要点：去进度链后放大橱窗补版面，见参考图 `00-hero-inprogress`）。
- ◀▶ 两钮**外切于橱窗左右缘**，热区 ≥ `TOUCH_MIN` 88；不压橱窗框。
- 主 CTA 与橱窗**同属"当前主题"语义组**（视觉上紧邻、间距 ≤ 一个 `space_band_pad`），表达"开始 = 开始这个主题"。
- logo 与顶栏三钮**共带不重叠**；三钮右对齐、等距。

---

## 2. 三态规格（核心交互语义）

橱窗一次只呈现**一个主题**，`◀ / ▶` 切换上/下一个主题；被呈现主题的状态决定橱窗内容与主 CTA 态：

| 态 | 触发 | 橱窗内容 | 当前标识 | 主 CTA「开始游戏」 | 参考图 |
|---|---|---|---|---|---|
| **未开始 / 锁定** | 尚未解锁（前一主题未推完） | **仅主题名牌**，整体**置灰/压暗**（灰字、暗柜） | 无 | **禁用**（灰态、不可点） | `03-state-locked.png` |
| **进行中（当前在推）** | 玩家正在推、未通关 | **仅主题名牌**（正常墨，**不显示 boss 成品图**——推完才揭晓） | **「正在挑战」绶带**（橱窗顶） | **可用**（正常态） | `01-state-inprogress.png` / `00-hero-inprogress.png` |
| **已通关** | 该主题全部关推完 | **boss 珠拼缩略成品（画框内）＋主题名牌** | **「已通关」金章**（橱窗角） | **可用**（可重玩该主题） | `02-state-cleared.png` |

**关键规则（用户口述，逐字对齐）**：
1. **没推完的主题 → 只显示名称**（进行中态橱窗内**不放** boss 图，保持悬念）。
2. **推完的主题 → 显示 boss 缩略图 + 名称**（成品是通关奖励的展示）。
3. **还没开始的主题 → 显示名称 + 置灰**。
4. 需一个**「当前正在推」的标识** → 采用橱窗顶「正在挑战」绶带（进行中态专属）。

> ⚠ **状态可辨不靠颜色**（见 §7）：三态用**形/文字/位**三重区分——锁定=灰化+暗柜、进行中=纯名牌+绶带、已通关=成品图+金章。

---

## 3. 切图资产清单（v1 原案 · 逐行判定见 §3.0）

### 3.0 退场对账（WXG-T-955 · 2026-11-16）

> **结论**：本单 23 行中 —— **在役 4 行**（B8 / B9 / B10 / E2）、**存档 1 行**（B2，零消费者）、**退场或已被取代 18 行**。
> 判据真源 = [`menu-layout-implementation-spec.md`](menu-layout-implementation-spec.md) §12（v2 烘焙背板档 / §12.5 退役清单）+ `tuning/menu.ts::MENU_V2`（坐标）/ `MENU_TEXTURES`（现存纹理键）。

| # | v1 原命名 | 判定 | 现役真源 / 说明 |
|---|---|---|---|
| A1 | `ui_menu_bg` 750×1334 | **已被取代** | `MENU_TEXTURES.backdrop`（`ui_menu_backdrop.jpg` 750×1334）/ `backdropFull`（`ui_menu_backdrop_expanded.jpg` 750×1750，高屏整图一次 blit，§12.1） |
| A2 | `ui_menu_logo` ≈480×160 | **已被取代** | `MENU_TEXTURES.signboard`（`ui_menu_signboard.png` @2x = 549×361 设计 px，绳 118 已烘）；v1 `logo` 键 `[WXG-T-587]` 删键出包；缺图回退程序化 beadText（两腿互斥） |
| B1 | `ui_btn_settings` 88×88 | **已被取代** | 底圆 `btnCircle`（`ui_btn_circle_normal/pressed`，视觉 Ø80）+ 图标 `iconSettings`（`ui_icon_settings` 160² @2x）；`_disabled` 不烘 |
| B2 | `ui_btn_notice` 88×88 | **存档（零消费者）** | 实际件 = `ui_icon_sound`（`MENU_TEXTURES.iconSound`）在册、无画法引用；公告改信封（消息中心）内条目（`WXG-T-494` / `-497`），⛔ 不占顶栏 |
| B3 | `ui_btn_mail` 88×88 | **退场** | `iconMail` 键 `[WXG-T-581]` 删键出包（签到改挂 B10 日历）；文件只存 `final/v1` |
| B4 | `ui_menu_plaque` 450×38 | **退场（已烘）** | 条体 / 上沿受光线 / 两端铆钉 / 两枚图标全部烘进 `ui_menu_backdrop`；`MENU_PLAQUE_*` 已在 `[WXG-T-586]` 退役（§12.5） |
| B5 | `ui_icon_stamina` 40×40 | **退场（已烘）** | 红心 x219..239 烘进背板；`iconStamina` 键 `[WXG-T-587]` 删键出包 |
| B6 | `ui_icon_coin` 40×40 | **退场（已烘）** | 拼豆白环 x517..538 烘进背板；`iconCoin` 键同批删键出包 |
| B7 | `ui_icon_bean` 40×40 | **退场（未实装）** | 豆子位从未出图；现役由烘焙白环 + 数值文本承接，无需独立图标 |
| B8 | `ui_icon_rank` 160² | **在役** | `MENU_TEXTURES.iconRank`；顶栏左上第二枚，Ø80 绘制 |
| B9 | `ui_icon_skin` 160² | **在役** | `MENU_TEXTURES.iconSkins`；顶栏右下第二枚 |
| B10 | `ui_icon_calendar` 160² | **在役** | `MENU_TEXTURES.iconCalendar`；顶栏右上第一枚（签到） |
| C1 | `ui_showcase_frame` ≈620×760 | **退场（已烘）** | 木框 / 玻璃烘进背板；`MENU_CASE_FRAME` 退役（§12.5）；v1 文件只存 `final/v1` |
| C2 | `ui_showcase_spot` ≈300×520 | **退场（已烘）** | 射灯 / 光晕烘进背板；`MENU_LIGHT` 退役（§12.5）。⚠ `ui_menu_beam` 是左上斜射光束的另一件（背板缺图降级腿），⛔ 非本行替代 |
| C3 | `ui_showcase_pedestal` ≈300×120 | **退场（已烘）** | 圆台烘进背板 |
| D1 | `ui_menu_nameplate` ≈360×120 | **退场（被烘牌体取代）** | 空木牌烘进背板；两行文字 = `MENU_V2.plateTitle` 124×42 / `plateSub` 90×17；`ui_showcase_plate` 只存 `final/v1` |
| D2 | `ui_menu_ribbon_current` ≈260×72 | **退场（未实装）** | 进行中标识改由走马灯揭彩（`grayWipe`）+ 木牌文字表达；无绶带资产、无纹理键 |
| D3 | `ui_menu_seal_cleared` ≈130×150 | **已被取代** | `MENU_TEXTURES.seal`（`ui_menu_seal.png`）90×90 @ `MENU_V2.seal` 545,405；只在已通关 / 满星两态盖 |
| E1 | `ui_menu_boss_frame` ≈420×420 | **退场（已烘）** | 画框 / 玻璃属背板；作品绘制框 = `MENU_V2.art` 325×314 @212,530（实际绘制包围盒见 [`menu-showcase-mount-spec.md`](menu-showcase-mount-spec.md) §1） |
| E2 | `bitmap__boss_l{N}` 256×256 | **主菜单退场（2026-11-20）· 资源在役** | `l9-boss-mandala-256` / `photo32-smoke-boss-256` 在 `themes` 分包；`[WXG-T-954]` 已补 1px `shadowInk` 剪影描边。⚠ 2026-11-20 用户令「主界面 boss 关图案取消纹理展示」⇒ 主菜单橱窗不再消费本行（`drawShowcaseFace`，`[2026-12-12 · WXG-T-1256]` 乙案后 = `drawBeadFace` 适配层：详情页同款纯色腿 + 每珠目标色底块，主页只留按进度自下而上置灰），纹理保留给过关结算陈列条等其它消费面。⛔ 原「9 关 = 9 张」是上限预估，未全量出图 |
| F1 | `ui_btn_prev` 88×88 | **已被取代** | 现役 = 共享底板 `MENU_TEXTURES.arrowBg`（`ui_menu_arrow_bg`）+ 左箭头 `arrowIconLeft`（`ui_menu_icon_arrow_left`），按下态用 alpha 0.86 表达。~~`prevBtn/prevBtnPressed`（`ui_menu_arrow_left[_highlight]`）110×116 @18,605 整枚位图~~ 已退场，纹理文件已于 WXG-T-1158 删除 |
| F2 | `ui_btn_next` 88×88 | **已被取代** | 同 F1，右箭头 `arrowIconRight`（`ui_menu_icon_arrow_right`）。~~`nextBtn/nextBtnPressed`（`ui_menu_arrow_right[_highlight]`）109×116 @625,605~~ 已退场，纹理文件已于 WXG-T-1158 删除 |
| G1 | `ui_btn_start` ≈480×120 | **已被取代** | `MENU_TEXTURES.ctaV2/ctaPressedV2`（`ui_menu_cta[_highlight]`）378×179 @186,1051；「开始」已烘、⛔ 九宫拉伸、无 `_disabled` 变体 |

> **盘面残留（已于 `WXG-T-956` 清理）**：孤儿 meta `cocos/assets/textures/ui_showcase_bg.png.meta`（无同名 png）与根镜像 `games/beads/assets/menu/ui_menu_logo.png`（与 `final/v1` 同 md5）均已删除；`menu-proto-coords.py` / `b15-preview.py` 的输入改指 `final/v1` 存档件。⚠ `ui_btn_settings_9s.png` 是**设置弹窗**按钮 9-slice（`[WXG-T-938]`），与 B1 顶栏设置钮无关。

### 3.1 v1 原案（史证，⛔ 不据此出图）

命名遵 `assets-spec §4`：全小写下划线、`{域}_{实体}_{变体}_{状态}`、**禁中文/大写/版本号/final/空格**；域取 `ui`（菜单界面）。尺寸 = **设计 px**（`[待实测]`，切图按 2× 出）。`9-slice` = 需九宫拉伸（四角固定、边可拉、中心可拉/平铺）。

| # | 元素 | 建议命名 | 尺寸(设计px) | 切图类型 | 状态/变体 | 文字 | 绘制方式 | bundle |
|---|---|---|---|---|---|---|---|---|
| A1 | 纸底背景 | `ui_menu_bg` | 750×1334 | 整图 / 或纯色 | — | — | **可纯色程序化**（暖奶白 `palette.bg_base` #F1E8D8）；若要纸纹才切图 | 主包 |
| A2 | 招牌 logo「拼豆小铺」 | `ui_menu_logo` | ≈ 480×160 | 整图(透明底) | — | **烘焙**（品牌字固定） | **位图切图**（蝴蝶结吊木牌·珠拼字）；⚠ 与卡 A 程序化 beadText 二选一，见 §8 | textures |
| B1 | 顶栏钮·设置 | `ui_btn_settings` | 88×88 | 整图 | `_normal` `_pressed` `_disabled` | 图标 | 位图切图 | textures |
| B2 | 顶栏钮·**公告** | `ui_btn_notice` | 88×88 | 整图 | 同上 | 图标 | 位图切图（手持扩音筒 橙 `#FBBA5D`）；~~顶栏钮·音效 `ui_btn_sound`~~ **2026-10-13 裁定：喇叭 = 公告**（音效/音乐开关不在此，实在设置 overlay：`meta-view.ts:351+` 含 `toggle-bgm`/`toggle-sfx`）。**功能预留** ⚠ **[WXG-T-492 现状订正]**：该枚图标自 **WXG-T-365**（2026-10-24 用户裁「先用原入口图标代替」）被**装扮馆入口借走**（代码 = `MENU_TEXTURES.iconSound` 挂在 `open-skins` 上）⇒ 在册语义「公告」与在码语义「装扮馆」**当前不一致**，属已登记代价：装扮馆真图标 = `[待 UI 设计]`（`ui_icon_skin`）、公告位去向 = `[待产品]`（正本 `design/ux/ux-spec.md §3.8` + `menu-architecture §5.1b` 第十三批回写）。**[WXG-T-493]（2026-10-29）借腿已撤**：装扮馆改挂真图标 `ui_icon_skin`（见 **B9**）⇒ 本枚自本批起**零消费者**（`MENU_TEXTURES.iconSound` 仍在册、⛔ 无任何画法引用）。是否让喇叭回岗做公告 = `[待产品]` 未决 ⇒ 资产与 id **保留**（删它连动两宿主资产表，收益仅省 2.9 KB）**[WXG-T-494]（2026-10-29）去向已裁**（用户四案拍板「甲」）：~~回岗顶栏~~ ⇒ **⛔ 不占顶栏位**，公告改作**信封（消息中心）弹窗内的一类内容** ⇒ 本枚身份由「顶栏待回岗图标」改登为**「公告条目」图标候选**（资产与 id 继续保留，将来实装时直接可用，⛔ 重出图）。丙案（顶栏第五枚）实测否决：2×2 已满 ⇒ 右列第三行热区与橱窗右上约 3×116px 相交且与选关入口热区相邻，还要重出五档坐标账。正本 = `design/ux/ux-spec.md` **v1.34** §2 路由表 + §3.8 债目 + **§8 U19**（内容源 / 实装节点 / 提示位口径三事未定）。**[WXG-T-497]（2026-10-29）本枚也转零消费者**：顶栏签到钮改挂 **B10** `ui_icon_calendar` ⇒ 信封保留 = 消息中心（公告 / 奖励邮件）候选件，公告入口暂缓（无运营后台）| textures |
| B3 | 顶栏钮·邮件（信封） | `ui_btn_mail` | 88×88 | 整图 | 同上 | 图标 | 位图切图；~~顶栏钮·帮助 `ui_btn_help`~~ **2026-10-13 改政**：定稿图第三颗实测为**信封**（蓝 `#B2D9FA`）非问号，且裁定「签到为信封内功能」⇒ 帮助语义作废、**功能预留**；裁定正本 `menu-architecture §5.1b` | textures |
| B4 | **L4 资源条·价目牌底板**（第九批新增 / **第十一批已落码**） | `ui_menu_plaque` | **450×38**（圆角 r12・描边 3） | **9-slice**（四角固定、中段可拉） | — | — | **程序化绘制（已落码）**：`meta-view.ts::drawResourceBar` = 圆角矩形 + 上沿 bevel 亮线 + 两端铆钉 r3.5；牌面 `#8C5C2A` / 描边 `#603C1A` / bevel·铆钉 `#F7CD9D` 均取**定稿图门楣实测值** ⇒ ~~「须加令牌或归入 `wood_*`」~~ **已裁（2026-10-13 用户）= 加令牌** ⇒ `tokens.md §1` 新增 `plaque_face`/`plaque_edge`/`plaque_bevel`（色表锁 46→49），数值墨复用在册 `wood_text`（对牌面 **5.33:1** ✓）⇒ 零第四枚。⚠ 首版登的 450×52 与 `#E7BD8F`/`#A1764B` 系**图像像素当设计坐标 + 采样采到梁顶亮部**，已订正。⚠ **落位坐标本批改定**：第九批的 y-up [1041,1079] 与现役招牌珠拼带 [980,1100] **交集 38 px** ⇒ 作废；现役 = **x 150–600 × y-up 872–910**（走马灯卡顶 + Δ12）。裁定与坐标正本：`menu-architecture §5.1b-2 第十一批` | textures |
| B5 | L4 资源条·体力图标 | `ui_icon_stamina` | **40×40**（透明底，运行时按高 **30** 等比缩放） | 整图（透明底） | — | — | **位图切图（未入库・待接腿）**：**本地 ComfyUI qwen-image-2.1 t2i**（能力③，seed 42，纯白底）→ 本地 floodfill 抠图；⛔ 不走 AI 重绘边界。⚠ 上一批（ImageGen 工具）那颗心出成**彩色拼豆珠阵列**，缩到 30 px 不可辨识 ⇒ 已换本地件（A/B：`references/menu-showcase-20261013/l4-resource-bar/l4-ab-prev-vs-local.webp`）。平涂性 **2/2 seed 稳定**（s42 / s123）。**落码态（第十一批）= `❤` emoji 占位**，与数值**合一条 text**（左对齐起点 x **192**，心线 y **891**）⇒ 位图腿受「WebP 能否作 Cocos ImageAsset 源」未验证前提约束，**接腿 = 独立一单**（⛔ 视图侧不自造程序化心画法，形状权归本卡） | textures |
| B6 | L4 资源条·金币图标 | `ui_icon_coin` | **40×40**（同上） | 整图（透明底） | — | — | 同 B5（**seed 7 固定**；位图腿同样**未入库**）。⚠ **币对 seed 敏感**：s2024 构图铺满（环 std 47.6/74.9/100.2、bbox 占比 99.9%）⇒ 背景不纯、floodfill 不可切 ⇒ 换 seed 必须重跑环 std + bbox（复测表：`menu-architecture §5.1b-2 第九批` / 证据 `references/menu-showcase-20261013/l4-resource-bar/l4-seed-recheck.webp`）。**落码态（第十一批）= `🪙` emoji 占位**，右对齐终点 x **558**，心线 y **891**。⚠ **数值（`5/5` / `120`）不入切图**，运行时程序化绘制 ⇒ ~~**26 px**~~ **作废：低于 `accessibility.md` E1 地板 ⇒ 现役 = `font_label` 28 px**（左右内缩 42 ⇒ 与图标同条）；矩阵裁定：整屏多标签不烧进图）| textures |
| B7 | L4 资源条·**豆子**图标 | `ui_icon_bean` | **40×40**（同 B5/B6） | 整图（透明底） | — | — | **§3.14 / §3.6 v1.80 货币对外名 = 「豆子」**（用户 2026-10-22 拍板）⇒ 金币位长期需换成豆子位。**落码现役 = 复用 B6 `ui_icon_coin` 占位**（`MENU_TEXTURES.iconCoin`，位图腿本就未入库 ⇒ 玩家当前看到的是 `🪙` emoji）；换图**零代码**（只换 `tuning.ts::MENU_TEXTURES.iconCoin` 的 id）⇒ ⛔ 不阻塞任何逻辑。形状权归本卡，⛔ 工程侧不自造豆子画法 | textures |
| B8 | 顶栏钮·**好友榜**（顶栏第四枚，与 B1–B3 同族；因 B4–B7 已被 L4 资源条占用 ⇒ **顺延编号**）| `ui_icon_rank` | **160² @2x ⇒ 运行时按 Ø80 绘制**（`MENU_TOPBAR_VISUAL_D`，同心于 88² 热区）| 整图（透明底）| 底圆分件 `ui_btn_circle_normal/pressed`；⛔ 不烘 `_disabled`（按下 = 运行时位移，art-bible §5.1 口径）| 图标 | **位图切图（已入库）** = 奖杯（排行榜通用符号）紫 `#8070C0` / 描边 `#5040A0`。**沿革**：WXG-T-488 首件在 80px 下读作「三个人并排站」⇒ 用户 2026-10-29 裁 **A 改奖杯**（WXG-T-491）；80px 真渲染目检读数 = 占宽 40% / 占高 50% / 不透明 2678（全族最窄，奖杯天然窄高）。**切图管线**：云 `qwen-image-3.0` seed 101 → 四角 floodfill 品红哨兵取外部背景 ∪ 近白补封闭孔 → alpha `MinFilter(3)` 内退 1px 去白边 → bbox 裁 → 长边归一 50% → 160² 透明画布 → `LANCZOS`。**已接受差异**：本枚纯平涂，另三枚带轻微体积感 —— 抠白底要求「无渐变 / 无高光」，两者互斥（按 T-488 同档接受）| textures |
| B9 | 顶栏钮·**装扮馆**（顶栏第五枚族员 = 右列第二枚；编号顺延 B8）| `ui_icon_skin` | **160² @2x ⇒ 运行时按 Ø80 绘制**（`MENU_TOPBAR_VISUAL_D`，同心于 88² 热区，与 B1–B3/B8 同一 `MENU_TOPBAR_ICON_D`）| 整图（透明底）| 底圆分件 `ui_btn_circle_normal/pressed`；⛔ 不烘 `_disabled` | 图标 | **位图切图（已入库 · WXG-T-493）** = **衣架 + 圆领短袖小衫**（草绿填充众数 `#97CF9A` + 深绿描边，提示请求值 `#3E8F55`；缩到 160² 后描边像素分散 ⇒ 无稳定众数）。**结清 WXG-T-365 起的 `[待 UI 设计]`**：该位此前借 B2 喇叭顶替（语义错位）。**造型裁定链**：用户 2026-10-29 四案（甲 衣架+小衫 / 乙 魔法棒+星闪 / 丙 双门衣柜 / 丁 一颗大珠子+色点）选 **甲** ⇒ 与入口名「装扮馆」同隐喻；⚠ 馆内实际卖的是**珠子材质外观（金币买断，GDD v1.83）**，丁案语义更准但会被读成货币/关卡 ⇒ 未采。**80px 真渲染目检**（浏览器 harness `?game=beads&meta=menu&hud=off` · headless Chrome CDP · DPR2）：小衫主体清晰、衣架钩在领口上方可辨、与齿轮灰/奖杯紫/信封蓝/喇叭橙四色不混；读数 = 占宽 49% / 占高 50% / 不透明 3618（全族第二高，与 mail 3810 同档）。**切图管线同 B8**（云 `qwen-image-3.0` seed 202 · 0.18 元/张 → 四角 floodfill 品红哨兵 ∪ 近白补孔 → alpha `MinFilter(3)` 内退 1px → bbox → 长边归一 50% → 160² → `LANCZOS`；本地 ComfyUI `192.168.1.16:8188` 探活 000 ⇒ 走云）。⚠ 平涂 vs 体积感差异同 B8 口径按 T-488 同档接受。`.meta` = 命令行构建导入生成（`uuid 03dd1236-e5de-4a0b-811d-29e44e0cbb10`）⇒ L1 合规 |
| B10 | 顶栏钮·**签到 / 每日奖励**（顶栏右上第一枚 = 原信封位，与 B1–B3/B8/B9 同族） | `ui_icon_calendar` | **160² @2x ⇒ 运行时按 Ø80 绘制**（`MENU_TOPBAR_VISUAL_D`，同心于 88² 热区，与全族同一 `MENU_TOPBAR_ICON_D`） | 整图（透明底） | 底圆分件 `ui_btn_circle_normal/pressed`；⛔ 不烘 `_disabled` | 图标 | **位图切图（已入库 · WXG-T-497）** = **日历 + 对勾**：米白历页 `#FFF7E9`（填充众数）+ 深棕描边 + 珊瑚红装订条 + 草绿对勾。**语义裁定**：用户 2026-10-29 裁「信封替换成专门做日历 / 礼盒」（四案：甲 日历+对勾 / 乙 礼盒 / 丙 日历+礼盒角标 / 丁 签到卡 ⇒ 选 **甲**）。用户同批裁「现在没有运营后台，暂时不需要（消息中心）这个入口」⇒ 顶栏该位 = **签到专用**，B2 信封转零消费者。**80px 读数** = 占宽 45% / 占高 50% / 不透明 5382（全族最高，历页面积大）。**切图管线同 B8/B9**（云 `qwen-image-3.0` seed 301 · 0.18 元/张 → 四角 floodfill 品红哨兵 ∪ 近白补孔 → alpha `MinFilter(3)` 内退 1px → bbox → 长边归一 50% → 160² → `LANCZOS`）。`.meta` = `pnpm run build:cocos` 资产导入生成（L1 合规） |
| C1 | 橱窗框（木框+玻璃） | `ui_showcase_frame` | ≈ 620×760 | **9-slice** | — | — | 位图切图（四角木纹+玻璃边可拉） | textures |
| C2 | 橱窗射灯光晕 | `ui_showcase_spot` | ≈ 300×520 | 整图(带 α) | — | — | 位图切图（软光锥，透明底）；⚠ 光晕含渐变，属**氛围层**可后置 | textures |
| C3 | 展示座（名牌立座） | `ui_showcase_pedestal` | ≈ 300×120 | 整图 | — | — | 位图切图（可选，并入 C1 亦可） | textures |
| D1 | 主题名牌 | `ui_menu_nameplate` | ≈ 360×120 | **9-slice** | `_normal` `_locked`(灰化) | **动态**（主题名随关卡） | 位图切图底板 + 上叠文字 | textures |
| D2 | 「正在挑战」绶带 | `ui_menu_ribbon_current` | ≈ 260×72 | 整图 | — | **动态或半固定** | 位图切图（绶带底）+ 上叠「正在挑战」 | textures |
| D3 | 「已通关」金章 | `ui_menu_seal_cleared` | ≈ 130×150 | 整图 | — | **烘焙**（四字固定） | 位图切图 | textures |
| E1 | boss 成品画框 | `ui_menu_boss_frame` | ≈ 420×420 | 9-slice / 整图 | — | — | 位图切图（框）；**成品图本体见 E2** | textures |
| E2 | **boss 缩略成品图** | `bitmap__boss_l{N}` | 256×256 | 逐关位图 | 每主题一张 | — | **非固定切图**：由关卡 pattern 生成的 boss 珠拼缩略，走位图腿。`l9-boss-mandala-256.png` 在 `assets/themes`（Bundle `themes`，微信分包）。⚠ 2026-11-20 起主菜单橱窗改 `drawShowcaseFace` 展示腿（`[WXG-T-1256]` 乙案后与 boss 详情页同一条 `drawBeadFace`），本行走其它消费面（结算陈列条） | themes |
| F1 | 切换钮·上一个 | `ui_btn_prev` | 88×88 | 整图 | `_normal` `_pressed` `_disabled` | 箭头 | 位图切图（◀）；禁用态=已到首 | textures |
| F2 | 切换钮·下一个 | `ui_btn_next` | 88×88 | 整图 | 同上 | 箭头 | 位图切图（▶）；禁用态=已到尾 | textures |
| G1 | 主 CTA「开始游戏」 | `ui_btn_start` | ≈ 480×120 | **9-slice** | `_normal` `_pressed` `_disabled`(锁定态灰) | **动态**（文案可换） | 位图切图胶囊底 + 上叠「开始游戏」 | textures |

> **切图数量小结（v1 原估）**：固定切图 ≈ 15 组（含状态变体则 ×2~3 帧）；**E2 逐关位图另计**（上限 9 张 256²，走 ADR-0031 的 `bitmap__boss_l*` 通道）。A1/C2 可先程序化占位，非首版必需。
> **现役实数（2026-11-16 对账）**：**在役 4 行**（B8 / B9 / B10 / E2）+ **存档 1 行**（B2）；其余 **18 行退场或已被 v2 替代件取代**。v2 新增件（背板 / 招牌 / CTA / 翻页 / 金章 / 圆钮）不占本单编号，真源 `MENU_TEXTURES`。

---

## 4. 文字与动态内容（切图设计的关键约束）

**能动态渲染的文字一律不烘焙进 PNG**，只切"底板"，文字叠在上层：

| 文字 | 处理 | 理由 |
|---|---|---|
| 主题名（D1 名牌内） | **动态**（系统字体/位图字体，叠 `_normal`/`_locked` 底板） | 9 主题各异、可改文案，烘焙=9 张死图 |
| 「开始游戏」（G1） | **动态**叠胶囊底板 | 文案可能 A/B 或本地化 |
| 「正在挑战」（D2） | 半固定；建议**动态**叠绶带底 | 状态词可能调整 |
| 「已通关」（D3） | 可**烘焙**（金章整体一枚） | 固定奖励章、无变量 |
| 「拼豆小铺」logo（A2） | **烘焙**（品牌字标） | 固定、含珠拼造型，程序化难复刻美术 |

> ⚠ **中文小字**：参考图里格内小名有错字（模型生成缺陷），**切图/字体侧的中文必须人工校对**，不得直接取参考图文字。

---

## 5. 图集 / 命名 / 分包

- **分包归属**：菜单 UI 位图（A2–G1）进 `textures` Bundle（合并进主包）。Boss 原图（E2）进 `themes` Bundle（`assets/themes`，微信分包）。
- **图集策略**：首版可**逐图入库**（同 demo 现状，未压图集）；量上来后并入 `atlas_ui_01`（1024²，padding 2px，`assets-spec §3`）。切图**导出留 2px 透明外边**防图集渗色。
- **命名**：严格 §4 规范（`ui_` 前缀 + 状态后缀）；`bitmap__boss_l{N}` 沿用 ADR-0031 既有 textureId 约定（双下划线前缀标位图族）。
- **`.meta` 纪律**：位图入 `cocos/assets` 由 **Cocos 编辑器/MCP 生成 `.meta`**，⛔ 禁手写（L1）；投放与构建受 §19 红线与 ADR-0031 时序约束（先规格→变更单→import→重建）。

### 5.1 工具与工作流（切图 → 入库）

环境事实：引擎 **Cocos Creator 3.8.8**，构建配置 `packAutoAtlas: true` 已开。

| 环节 | 用什么 | 要点 |
|---|---|---|
| 画元素 / 切图 / 导状态 | **Figma**（首选，免费）；备选 Photopea / Sketch | 矢量重画，**不从 AI 参考图硬裁**（非矢量、有错字）；组件 + 状态变体对应 §3 `_normal/_pressed/_disabled` |
| 导出 | Figma Export **PNG @2x**（750→1500），**透明底**，留 2px 外边 | 9-slice 元素（框/名牌/CTA）**导整块**，四角画清、边留平直可拉伸段 |
| 原型 / 评审**整屏位图** | 一律 **750×1334 @2x = 1500×2668**（用户 2026-10-13 明令）| 合规件：`games/beads/design/art/shots/menu-showcase-20261013/menu-750x1334-at2x.webp`、`proto-v2-topbar-split/`（`sx=sy=2.000`，换算零舍入）。⛔ `menu-showcase-20261010/v1-mainmenu-final.png` 是 **1520×2736**（`sx 2.027 / sy 2.051`）⇒ 只当**构图参照**，不当事实数字来源（第十批已因此把两套实测并列登记，见 `menu-architecture §5.1b-2` 第十批）|
| 9-slice 设定 | **Cocos 编辑器** Sprite Type = **SLICED** + 四边 border | ⛔ 不在切图工具里切九宫，在引擎侧设；**border 值不得凭目测**，须从 QA 实测来（已实测的一枚见下行）|
| 柜内木牌（B19 → **B25 定稿**，含二维实测影） | 资产 `production/qa/menu-b19/asset/plate-shadow@2x.png`（**422×172 @2x**，牌体 161×381，四周留 2px 透明边） | **九宫 border（@2x px）= L 64 / R 73 / T 4 / B 168**（T+B=资产高 ⇒ 纵向中段高度 0，**牌高永不重采样**；横向拉伸带 285 @2x = 142.5 设计px）。端帽宽 E = 24 设计px，与牌体**共用同一条切片线**（端帽须整块带走悬在牌体外的影：牌左 349 / 牌右裙边 744 稿px）。⛔ **不走整图 `setContentSize`**：实测三段式裙边伸出恒 21 设备px，整图横拉随倍率摊平（×1.47 → 32 px）⇒ 影角变形。备选（blit 腿）= 预切三张 `b25-shadow-slice/plate-{left,mid,right}.png`。判据与读数正本：`production/qa/menu-b19/README.md` 的 **B25** 章 |
| 图集打包 | **Cocos 内置 Auto Atlas**（`assets/textures/menu/` 右键 Create → Auto Atlas，生成 `.pac`） | 别用 TexturePacker；`.pac` 设 Padding 2px / Max Size 2048；`.meta` 由编辑器出（合 L1） |
| 压缩 | pngquant / Squoosh（入库前） | 主包余量仅 ~1.1 MB（见 §6），氛围层（射灯 C2）能省则省 |
| boss 缩略 E2 | **不走切图工具** | 关卡 pattern 生成的逐关位图，直落 `assets/themes`（Bundle `themes`） |
| 拆件 mood（**初步自动切图规则·第一步**） | `design/ai-workflows/cut-sprites-local.py`（numpy+PIL，零外依） | 平背景洪水填充去底 → 连通域拆件 → 透明底单图；逐像素不重绘。`KEEP_SHADOW=1` 只键平背景保留投影（留档这套）/ `=0` 连投影一起吃。仅产**构图参照底稿**，非工程落库资产；换图调 `C`/阈值。产出见 §9 `sprites-v1-shadow/` |
| 四周独立纹理修正（**初步切图规则·第二步**） | `design/ai-workflows/cleanup-sprites-edge.py` | 第一步按 PAD=8 裁图会把相邻元素蹭在裁剪框边缘的碎块（箭头盘残弧、邻居图标边角）带进精灵四周。本步对每张透明底图做「只保留最大不透明连通域」清除这些独立碎块（幂等，已干净则 no-op）。⚠ 假设每张=单一主导元素；多部件元素改 `--min-area N` 只删小碎块 |
| 顶栏圆钮元件（**分层底板+图标**） | 产出于 `games/beads/design/art/shots/menu-showcase-20261010/btn-circle/`（脚本化派生自 sprite-01/02/03） | 三个顶栏钮共用一枚白盘：`ui_btn_circle_normal`（盘+宽柔投影）/ `ui_btn_circle_pressed`（盘不位移、投影紧贴盘底变深窄）+ 3 张纯图标叠层 `ui_icon_sound/mail/settings`（色度>55 或暗灰核心抠、剔除盘底暖 bevel）。**边缘 4× 超采样+解析 AA 圆抗锯齿**。`_disabled` 不烘→运行时对按钮容器 tint（盘+图标一起灰/淡）；按下位移也走运行时节点 y 下沉。仅构图/装配参照，真资产 §5 走 Figma 矢量（天然无锯齿、可任意 @2x）|
| 主 CTA 胶囊按钮（**9-slice 源·normal→pressed**） | 产出于 `games/beads/design/art/shots/menu-showcase-20261010/btn-cta/`（`ui_btn_start_9s.png` / `ui_btn_start_9s_pressed.png`，200×240 RGBA，cap=96/mid=8、高 240 固定） | **确定性像素派生**（非 AI、逐像素不改色）：按下态 = 浅红台面连同整圈深红描边作刚体**逐列下移 D=16**（顶部空 16 行不填、底部 16 行原厚度带留透明、着地影原位）→ 币底坐影上、按钮变矮 16px；再对**轮廓内侧 2px 全圈**重描深红、色取 normal 顶弧中位 **(217,140,140)**、**高斯 σ≈1.1 虚化**、并**洪泛填洞**去帽部小缺口。⚠ 逐列下移对**对角圆角**会错切出毛刺，故底缘描边靠「重描」而非平移得到；厚度带实测 ~20px，D<20 底部会留 `20−D` px 深红缝，靠重描覆盖。仅构图/装配参照，真资产 §5 走 Figma 矢量 |
| 箭头圆钮（**normal→pressed**） | 产出于 `games/beads/design/art/shots/menu-showcase-20261010/btn-arrow/`（`ui_btn_arrow_bg_normal.png` / `ui_btn_arrow_bg_pressed.png`，150×151 RGBA；脚本 `temp/btn-arrow-cut.py`，v14c） | **确定性像素派生（环槽裁法）**：盘面连同 2px 轮廓环逐列沿「轮廓环槽」裁出下移 D=10 贴回（下半区窗口首个暗点＋回升测试区分环影与接触影；侧弧纯尾列取窗口 argmin 定槽；9px 光顺切线钳制不得越过槽行防环被埋）；切片外残留带不留行（地线附近例外），圈外旧剪影用顶弧拟圆（圆心≈(74.5,74.3) r≈70.7）下移后裁掉，缘行 [1,2,1]/4 可分离模糊 AA。两态同尺寸同底缘（内容 y 14→146）、不改任何像素颜色、底弧接触影留地。⚠ 用户已回退不得重试：阴影压平/重描边改色（v8/v9）、顶隙填影（v12）、逐轮盲缩 1px（v13c–f 观感无变，缘带宽带本体是环外缓变暖边，迭代缩边先做逐列亮度剖面诊断）。仅构图/装配参照，真资产 §5 走 Figma 矢量 |

**端到端流**：Figma 重画元素 → 导 PNG@2x 透明底 → 丢 `cocos/assets/textures/menu/` → 建 Auto Atlas `.pac` → Cocos 设 SLICED / 状态帧 → 压缩 → `check:size` 复核 → （工程侧）按 ADR-0031 腿接线与装载。

---

## 6. 包体与红线（诚实登记，别当已达标）

- 本方案把主菜单从"0 位图程序化"改为"位图切图"，**主包位图从 0 KB 变正**：
  - 固定切图 ≈ 15 组（含状态帧）+ 9 张 boss 缩略 256²（单张实测 ~38 KB，见 ADR-0031）。
  - **红线**：主包 ≤ **4096 KB**（微信）；**内部目标** = ~~2000 KB~~ → **4096 KB**（systems-index §3.9 **v1.51** 起与红线合流；2000 KB 自 2026-10-18 起仅作美术侧自警线，不再是门禁值）。
  - **现状（2026-10-18 复核）**：`check:size` 本机腿有牙且**内部目标按游戏分列**（beads 4096 / 其余 2000，`targetKbOf()`）⇒ beads 实测主包 **3188.2 KB / 108 文件**（2026-10-18 二次复核；旧记 3422.2 KB 已因 BGM 降码率下降，再旧记 2979.0 KB / 46 文件亦漂，划线留档：~~2979.0~~、~~3422.2~~；2979.0 → 3422.2 的差 **+443.2 KB** ≈ `cocos/assets/textures/` 24 件投放件 419.1 KB = 10-15/16 菜单位图集入库），**距红线余量 907.8 KB**，按 §3.9 现口径已判达标。⚠ **口径注意**：报「无分包信息 → 全部计入主包（最严）」⇒ 此数含 `textures`/`themes` 进包件；另 **`audio/bgm_porch.mp3` 469.2 KB**（2026-10-18 由 703.8 KB 降码率而来）仍可再挑进分包（腿已就位、默认关，见 §3.9）。**余量≈ 3 批菜单切图**——菜单切图 + 9 张 boss 缩略（≈ 274 KB）仍要**精打细算**（压缩、图集、必要时 boss 缩略走分包）。
  - **总包**：用户已裁「暂不开通体积扩展资质」⇒ 有效总包红线 **20 MB**（非 30 MB）。✅ **已核销（2026-10-18 · WXG-T-292）**：`systems-index` 真源已落——beads **§3.9 新增总包红线行 = 20480 KB**（v1.79）、breakout **§3.8 同值改冻**（v1.6），门禁 `check-bundle-size.mjs` 的 `totalRedlineKb` 与自检 **A7** 同批改钉 20480（变更单正文见 `gdd/systems-index-changelog.md` v1.79）。✅ **引用面已收敛（同日续批，不另领号）**：15 个写 30720 / 「30 MB」的文件全部改口径（含本单下行 `assets-spec` 预算表、两份 `cocos/README.md`、`docs/agent/*`、3 份发布文书、`architecture.md`、release skill；四份 ADR 只加口径注；史证位不回改）⇒ 清单见 `production/TASKS-DETAIL.md` §WXG-T-292。**现行门禁以 §3.9 的 20480 为准**。
- **交付格式（2026-10-17 用户裁定，推翻下方 2026-10-13「认 WebP」）：统一 `.png`（保留 α）**——小程序不支持 WebP，之后设计图到资源图一律 PNG。以下 2026-10-13 原文保留作史证：本清单以 `.webp` 为准（保留 α；实测招牌 960×622：PNG 558.3 KB → WebP q80 **55.5 KB**）。⚠ **未验证前提**：Cocos Creator 能否吃 `.webp` 作 ImageAsset 源**无先例**（`cocos/assets` 现 5 张全 PNG、0 webp）⇒ 落码前实测取证（本环境无编辑器 = 取证阻塞）；若不支持则回退「源 PNG + 构建侧转码」，收益改记构建侧。射灯/光晕等氛围层仍可后置或程序化。

---

## 7. 可访问性（三态不得只靠颜色）

| 通道 | 三态区分 | 判据 |
|---|---|---|
| **形/位** | 锁定=暗柜+灰化；进行中=纯名牌+顶部绶带；已通关=画框内成品图+角上金章 | 三态**结构不同**，非仅换色 ✓ |
| **文字** | 主题名恒在；状态词「正在挑战/已通关」明文 | 读字即知态 ✓ |
| **色** | 仅作辅助（金章/绶带暖色强调） | ⛔ 不得作为**唯一**区分（色觉障碍） |
| 触控 | ◀▶ / 顶栏三钮 / 主 CTA 热区 ≥ **88×88**（`TOUCH_MIN`） | 达标 |
| 文字最小 | 名牌/按钮 ≥ **28 设计 px**（ux/a11y E1） | `[待实测]` 落码核 |
| 对比 | 名牌字（深墨）对木底、CTA 白字对胶囊底 ≥ **4.5:1** | `[待实测]` |

---

## 8. 未决项收口（WXG-T-955 · 2026-11-16）

> 原七项**全部结清**；下表为结论与真源。后续新开放项另立新单，⛔ 不回流本文。

| # | 原未决 | 结论 |
|---|---|---|
| 1 | 招牌 logo：切图(A2) vs 程序化 beadText(卡 A) | **结清**：v2 走位图 `ui_menu_signboard`（549×361 设计 px，绳 118 已烘）；缺图回退程序化 beadText，两腿互斥。A2 的 v1 件随 `[WXG-T-587]` 删键出包 |
| 2 | 与 `menu-wall-signage-spec` 卡 B/C 的关系 | **结清（以 v2 为准）**：主菜单 = 单主题橱窗（烘焙背板 + 走马灯），作品墙 grid 模型不用于主菜单；卡 B 与 §3.9 整页退场、卡 C 缩略算法仍在役（走马灯 / 详情 / 选关弹窗），卡 A 招牌腿由 `signboard` 位图承接。旧卡已于 `[WXG-T-958]` 加对账横幅（见其 §0.0），⛔ 不回改旧卡 |
| 3 | 主题命名与真实 9 关对齐 | **不再阻塞切图**：牌体是烘死空牌，主题名走运行时两行文字（`MENU_V2.plateTitle` 124×42 / `plateSub` 90×17），数据源 = 关卡表 |
| 4 | `[待实测]` 全清单 | **本文范围结清**：几何改由 `MENU_V2` 实测值 + `menu-layout-implementation-spec §12.2 / §12.6` 给出；本单的 9-slice 元素全部退场 ⇒ 九宫锚点不再是本单未决 |
| 5 | 本单不代改正本（`assets-spec` / `systems-index` / `menu-wall-signage-spec`） | **按「不代改」执行**：v2 资产真源 = `menu-layout-implementation-spec §12`；本文 §3 尺寸不向正本回流。`menu-layout-assets-requirement.md` 的 v1 台账已于 `[WXG-T-957]` 对账（逐行判定见其 §5.0） |
| 6 | 9-slice 消费端路线未二选一 | **对本单失效**：v2 现役件（背板 / 招牌 / CTA / 翻页 / 金章 / 圆钮）全为非九宫整图。柜内木牌 B25 的路线仍挂在 `menu-layout-assets-requirement.md` C5，与本单无关 |
| 7 | 柜内木牌 190×80 与 §3 行未对账 | **结清**：D1 名牌 / C3 展示座均已退场；柜内木牌是**选关 / 关卡详情**的独立件（`menu-layout-assets-requirement.md` C5），不是主菜单名牌 ⇒ 本文不并卡 |

---

## 9. 参考图（`games/beads/design/art/shots/menu-showcase-20261010/`）

| 文件 | 内容 |
|---|---|
| `v1-mainmenu-final.png` | **主界面 v1 定稿留档**（已通关态：logo 招牌 + 右上三图标 + 放大橱窗含 boss 曼陀罗 + 金章 + ◀▶ + 名牌 + 开始游戏 CTA）；云端 qwen-image-3.0-pro i2i 风格稳定版，作后续迭代基线 |
| `00-hero-inprogress.png` | **定稿版面**：橱窗放大填满中部（进行中态） |
| `01-state-inprogress.png` | 进行中态（纯名牌 + 正在挑战绶带） |
| `02-state-cleared.png` | 已通关态（boss 曼陀罗成品 + 金章） |
| `03-state-locked.png` | 未开始态（灰化名牌 + 暗柜 + 禁用 CTA） |
| `90-early-with-rail.png` | 早期带底部进度链版（**已废**，仅存证：进度条不需要） |
| `sprites-v1-shadow/` | **v1 主界面拆件精灵（保留阴影版）**：本地洪水填充去平背景 → 连通域切 8 张 RGBA 透明底单图（`sprite-00` logo招牌 707×459 / `01` 喇叭 136×139 / `02` 信封 137×139 / `03` 齿轮 135×138 / `04` 橱窗 1188×1892 / `05` ▶右箭 159×162 / `06` ◀左箭 158×159 / `07` 按钮CTA 683×256），元素外投影原样保留、逐像素未重绘；`_contact.png` 棋盘总览。脚本 `design/ai-workflows/cut-sprites-local.py`（`KEEP_SHADOW=1`）+ 第二步 `cleanup-sprites-edge.py`（四周碎块已清，8 张均单连通域）。**构图/切图参照 mood，非工程落库资产**（真资产 §5 走 Figma 矢量重画）|
| `btn-circle/` | **顶栏圆钮元件（分层底板+图标）**：三钮共用一枚白盘。`ui_btn_circle_normal`（盘+宽柔投影）/ `ui_btn_circle_pressed`（盘不位移、投影紧贴盘底变深窄）+ 纯图标叠层 `ui_icon_sound`/`ui_icon_mail`/`ui_icon_settings`（从 `sprite-01/02/03` 脚本化派生、剔除盘底暖 bevel）；边缘 4× 超采样+解析 AA 圆抗锯齿；`_disabled` 不烘→运行时容器 tint。`_preview.png` 棋盘总览。**装配/构图参照，非工程落库资产**（真资产 §5 走 Figma 矢量）|
| `btn-cta/` | **主 CTA 胶囊按钮 9-slice 源（normal / pressed）**：`ui_btn_start_9s.png`（normal）/ `ui_btn_start_9s_pressed.png`（按下态：浅红+描边刚体逐列下移 D=16、币底坐影、变矮 16px；轮廓内侧 2px 全圈重描深红 (217,140,140)、σ≈1.1 虚化、洪泛填洞），200×240 RGBA、cap=96/mid=8、高 240 固定；`_preview.png` 棋盘总览。派生法与坑见 §5.1。**装配/构图参照，非工程落库资产**（真资产 §5 走 Figma 矢量）|
| `btn-arrow/` | **箭头圆钮（normal / pressed）**：`ui_btn_arrow_bg_normal.png` / `ui_btn_arrow_bg_pressed.png`（150×151 RGBA，v14c 环槽裁法：盘面+轮廓环沿环槽逐列裁出下移 10px、顶隙不填、底弧接触影留地、缘行 AA）；`_preview.png` 棋盘总览、`_zoom-leftedge-ab.png`/`_zoom-rightedge-ab.png` 左右缘 10× A/B。派生法与禁止重试项见 §5.1。**装配/构图参照，非工程落库资产**（真资产 §5 走 Figma 矢量）|

> 图 = AI 生成 mood，**构图参照用**；文字错字/比例非规格，一切以本单 §1–§7 文字为准。
