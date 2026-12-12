/**
 * `[WXG-T-604]` 关卡详情弹窗（Figma「关卡详情弹窗 v25b」· 文件 `PBIK3RbfGlfzFsAnd97ZsP` ·
 * 节点 `92:36`）的**几何与位图单源**。规格正本 = `design/ux/level-detail-spec.md`。
 *
 * 坐标口径：设计帧 750×1334，本表用 Figma 原生 **y 向下**锚点；视图侧统一换算
 * `yUpBottom = DESIGN_H − yDown − h`（本仓口径 y 向上、`box.y` = 下缘）。
 * ⛔ 绘制与热区不得各写一套数字：两侧都从这里取（`meta-layout.ts` / `meta-level-detail-page.ts`）。
 *
 * 稿面实读（2026-11-08 `node 92:36` 全量 JSON，帧原点 −63,+22 已扣除）：
 * - 木牌 581×1044 @ (89,166)：底缘距屏底 124 ⇒ **不是垂直居中**（居中为 145），按稿保留 21 px 上偏；
 * - 所有内容都落在牌内；「返回」是产品补钮（稿上只有「开始」），见 {@link LEVEL_DETAIL_GEO.back}。
 */
export const LEVEL_DETAIL_GEO = {
  /**
   * 木牌面板（Figma `95:116`，整张烘图）。
   * `[WXG-T-608]` 2026-11-10 稿面更新：纯木纹 + 顶部标题槽 + 四角铆钉；
   * 旧版烘在中间的「空橱窗 + 底座」已移除（K-053 旧描述留档），
   * 运行时缩略 / 星级 / 道具行直接画在木纹面上。几何 `581×1044` 零改动。
   */
  plate: { x: 89, yDown: 166, w: 581, h: 1044 },
  /** 板标题「关卡详情」（`95:59`，380×96 @190,230 ⇒ 中心）。 */
  title: { cx: 380, cyDown: 278 },
  /** 副标题「大关名·第 N 关」（`95:104`，167×34 @300,350 ⇒ 中心）。 */
  subtitle: { cx: 383, cyDown: 367 },
  /**
   * `[WXG-T-609]` 橱窗面板（Figma `192:42`）：玻璃展示柜 + 射灯 + 圆台，469×638 @(143,376)。
   * 新版 `95:116` 木牌已把它**拆成独立节点**（旧版烘在牌内）⇒ 必须单独导出并叠在木牌之上。
   * ⚠ 画布读数 (80,398) 扣帧原点 (−63,+22) = 帧内 (143,376)；扣减口径同本表其余条目。
   */
  showcase: { x: 143, yDown: 376, w: 469, h: 638 },
  /** 橱窗内容框（`123:3`，295×285 @245,520）；运行时画关卡缩略，⛔ 不吃稿里的占位猫图。 */
  thumb: { x: 245, yDown: 520, w: 295, h: 285, area: 240 },
  /**
   * `[WXG-T-924]` 珠面展示框（用户令「图案占橱窗比例太小，按照视觉合适比例调整」）：
   * 珠面**最大占位** = 360×309，底缘仍取 {@link thumb} 下缘 805（圆台顶面）、水平取橱窗轴。
   * 稿面 `123:3` 295×285 是占位猫图框，只留档、不再当珠面上限。
   * 依据（资源 `ui_detail_showcase@2x` 实测）：玻璃内腔 ≈422 宽、穹顶→台面净空 ≈401
   * ⇒ 左右各留 ≈31、射灯下留 ≈61 呼吸位；圆台面 ≈289 宽 ⇒ 大图案可略悬出（展示柜常见）。
   *
   * `[2026-12-12]` 用户报「珠面太大，把上面灯光图案盖住了」⇒ **高 340 → 309**（= 340×580/638）：
   * T-1220 把橱窗位图从 638 压到 580，`thumbRise` 已随托盘实位重标（209→190），但**珠面高没跟着
   * 同比缩** ⇒ 珠面顶从资产 y≈178 上窜到 y≈110，**压住射灯亮椭圆**（`ui_detail_showcase@2x`
   * 逐行实测：亮椭圆占资产 y≈76..124）。309 让珠面顶回到资产 y≈178（射灯下缘下方 ≈54 资产px），
   * 与 T-924 拍板时观感一致。⛔ 橱窗高再改须同步重标本值。
   */
  thumbFit: { w: 360, h: 309 },
  /**
   * `[WXG-T-1179]` 橱窗说明行「N 色 · M 豆」中线（spec §3.3）：22px 字面 820..842，
   * 距珠面底缘 805 净空 15、距星行顶 858 净空 16。
   */
  caption: { yDown: 831 },
  /** 星级行（稿 `147:36` 3×58×60；`[WXG-T-1248]` 用户拍板等大档 3×48×45、净距 10，
   *  水平中轴 = `band.cx` 绘制侧居中（x/yDown 留稿面档只作留痕）；两枚星贴图实测
   *  同尺寸 116×120@2x ⇒ 同 rect blit 即视觉等大，无需内边距补偿）。 */
  stars: { x: 279, yDown: 858, size: 48, h: 45, gap: 10, count: 3 },
  /** `[WXG-T-1135]` 难度标签（双标签左段）：与星级 / 时限同一行，左锚 x=160、中线 yDown 889。
   *  文案 `难度：<label>`；shell 未投影 `detailTierLabel` 时不画（⛔ 视图自查关表）。 */
  difficulty: { x: 160, cyDown: 889 },
  /** 时限（`145:36`，80×17 @482,880 ⇒ 中心 888.5；稿 14px 低于可读地板，实现取 `UI_FONT.cell`）。
   *  左对齐锚 x=482：稿面字号只 14，22 档字宽会越过 80 槽，居中会压到第三枚星 ⇒ 用左缘锚。 */
  time: { x: 482, cyDown: 889 },
  /** 道具行（`148:36`，3×84 @240,912，净距 9；中轴 = 375）。 */
  items: { cx: 375, yDown: 912, size: 84, gap: 9 },
  /** 可用数角标（`137:37`，24×24 r8；贴每枚道具右上角，⛔ 不留内缩）。 */
  badge: { size: 24, radius: 8 },
  /** 「开始」钮（`119:36`，326×154 @212,1027；整枚烘字，⛔ 不再另画文字）。 */
  start: { x: 212, yDown: 1027, w: 326, h: 154 },
  /** 产品补钮「关闭」：木牌右上角框内 **38² 实底凹槽**（中心 622,213）——刚好盖住角铆钉（Ø28）。
   *  底 = `woodEdge`（按下 `shadowInk`）、框槽 3px、无内壁阴影；视觉 38²、热区 `TOUCH_MIN 88`。
   *  零位图；点木牌外空白同效（布局四条遮罩带）。 */
  close: { cx: 622, cyDown: 213, w: 38, h: 38, arm: 8 },
  /** 遮罩浓度沿用弹窗通用档（`UI_SCRIM.alpha`）——稿面背景是整屏场景图，无独立遮罩层。 */
} as const;

/**
 * 板标题「关卡详情」的文字投影（Figma `95:59.effects` 的 `DROP_SHADOW`，2026-11-09 回读）：
 * `#5A2F0D` α0.80 · offset(+9,+7) · blur 3 · y 向下（与 {@link LEVEL_DETAIL_GEO} 同口径）。
 * 落地 = `TextCommand.shadow` 最小契约（Canvas 原生阴影含 blur / Cocos 双 Label（blur 忽略）/
 * SVG 双 text）。⚠ 同节点另有两枚 `INNER_SHADOW`（高光 `#FFF4D6` α0.90 offset(0,+3) blur2 /
 * 暗边 `#8A4B1A` α0.70 offset(0,−2) blur2）仍未实现（文字命令只有单色填充）。
 * 完整效果表见 `design/ux/level-detail-spec.md §4.1`。
 * ⚠ 本档取值≠稿值（真机/开发者工具复核逐轮调）：`8c68b5e4` 缩至 3/3/2/0.55，
 * 用户 2026-12-10 令「阴影距离加大」⇒ 6/5（blur/α 不变）；登记见 `ui-architecture-beads.md §12`。
 */
export const LEVEL_DETAIL_TITLE_SHADOW = { dx: 6, dyDown: 5, blur: 2, alpha: 0.55 } as const;

/**
 * `[WXG-T-1220 §3.2-2]` 详情内容带常数（锚定 tall 模版 `content` 509×794，spec 拍板值；
 * 运行时消费 = `meta-layout.ts::levelDetailBand()` 按当前 `content` 派生绝对坐标）：
 * - 副标题中心 = content 顶缘 − `subtitleTop`；橱窗顶缘 = 副标题带下缘 − `showcaseGapTop`；
 * - 橱窗 `469×580`（稿 638 收窄入框，宽度沿用 {@link LEVEL_DETAIL_GEO}.showcase.w）；
 * - 珠面 / 说明 / 星行 / 双标签 / 道具行按**橱窗下缘上抬量**排布（= 稿面各带相对原橱窗底缘
 *   y_up 偏移逐字保留 ⇒ 托盘接触关系不随收窄漂移）；「开始」底缘贴 `content.y`。
 * ⚠ 拍板值下大钮侧净距实取 7px（副标侧取足 12，⛔ 压字优先规避），登记见 tasks 批注。
 */
export const LEVEL_DETAIL_CONTENT_BAND = Object.freeze({
    subtitleTop: 24,       // 副标题中心距 content 顶缘（spec 拍板）
    subtitleHalf: 17,      // 34px 行半高（橱窗顶缘推导用）
    showcaseGapTop: 12,    // 橱窗顶缘与副标题带下缘净距（spec ≥12）
    showcaseH: 580,        // 稿 638 → 收窄入 content 框（spec 拍板）
    // `[2026-12-11]` 用户报「增加色/豆说明后豆面被挤上去，未落在托盘上」：209 按稿面橱窗高 638
    // 标定，T-1220 橱窗收窄 580 后位图纵向等比压扁（×580/638），托盘面上移 ≈190 ⇒ 珠面悬空
    // 19px。托盘接触线改随位图实位 = 209×580/638 ≈ 190（⛔ 橱窗高再改须同步重标此值）。
    thumbRise: 190,        // 珠面底缘（托盘接触线）= 橱窗底缘 + 190（位图压扁后的托盘实位）
    captionRise: 174,      // 橱窗说明行中线 = 橱窗底缘 + 174（珠面底 190 下留 16、星行顶 146 上留 28）
    // `[WXG-T-1248]` 用户报「星行贴近玻璃底缘且与道具行轻叠 6px」拍板修复档：星行占 101..146
    // （距道具顶 92 净空 9），道具行 92、双标签 123；⛔ 星/道具带改动须同步重抓详情金样。
    starsRise: 146,        // 星行顶缘 = 橱窗底缘 + 146（稿 858 拍板下移）
    infoRise: 123,         // 难度/时长双标签中线 = 橱窗底缘 + 123（稿 889）
    itemsRise: 92,         // 道具行顶缘 = 橱窗底缘 + 92（稿 912）
} as const);

/**
 * 关卡详情位图 `textureId`（宿主注册表键；正本 = `design/art/final/assets/detail/`，均 @2x）。
 * 与 `MENU_TEXTURES` 同口径：本表只存 id，⛔ 不存资产路径（bundle/path 属宿主）。
 * 任一枚未注册 ⇒ 该元素走**同几何**的程序化回退（木牌 → 纸面板、开始 → 通用钮、星 → 文字档）。
 */
export const LEVEL_DETAIL_TEXTURES = {
  /** 木牌长背景（@2x 1162×2088）→ `ui_dialog_bg_tall`。`[WXG-T-1046]` **已移出**
   *  `BELOW_GRAPHICS` 白名单：详情 / 设置页容器木牌走容器 `BlitLayerUI`（Graphics 之下、
   *  `backdropFull` 之上），真机可见；层序通道序仍保缩略 / 星级压其上。 */
  plaque: 'bitmap__detail_plaque',
  /** `[WXG-T-1027]` 通用对话框长背景 = 木牌图（与 `plaque` 同一件），专供选关容器。
   *  ⛔ 不在 `BELOW_GRAPHICS` 白名单 ⇒ 走容器 `BlitLayerUI`，真机可见（白名单那层会被
   *  底页整屏不透明 `backdropFull` 盖住，T-1025 遗留缺陷）。textureId 独立仅用于层序分流。 */
  dialogBg: 'bitmap__dialog_bg_tall',
  /** `[WXG-T-609]` Figma `192:42` 橱窗面板（玻璃 + 射灯 + 圆台，@2x 938×1276）→ `ui_detail_showcase`。
   *  `[WXG-T-1027]` 用户订正：T-1025 误把本件改名 `ui_dialog_bg_tall`，已还原；长背景是木牌件。 */
  showcase: 'bitmap__detail_showcase',
  start: 'bitmap__detail_start',
  starFilled: 'bitmap__detail_star_filled',
  starEmpty: 'bitmap__detail_star_empty',
} as const;
