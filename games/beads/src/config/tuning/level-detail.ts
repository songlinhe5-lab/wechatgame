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
  showcase: { x: 111, yDown: 343, w: 528, h: 669 },
  /** 橱窗内容框（`123:3`，295×285 @245,520）；运行时画关卡缩略，⛔ 不吃稿里的占位猫图。 */
  thumb: { x: 245, yDown: 520, w: 295, h: 285, area: 240 },
  /**
   * `[WXG-T-924]` 珠面展示框（用户令「图案占橱窗比例太小，按照视觉合适比例调整」）：
   * 珠面**最大占位** = 360×360（`[WXG-T-1287]` 用户令「详情页豆面缩略图偏小，参考主界面缩略图
   * 在橱窗里的比例」⇒ 高 300→360，对齐主菜单橱窗有效高 368；宽 360 不动，占比 85.3% 本就与主页同档），
   * 底缘仍取 {@link thumb} 下缘 805（圆台顶面）、水平取橱窗轴。
   * 稿面 `123:3` 295×285 是占位猫图框，只留档、不再当珠面上限。
   * 宽依据（资源 `ui_detail_showcase@2x` 实测）：玻璃内腔 ≈422 宽 ⇒ 左右各留 ≈31；
   * 圆台面 ≈289 宽 ⇒ 大图案可略悬出（展示柜常见）。
   *
    /**
     * 顶缘公式（`[WXG-T-1287]` 按现档重标：橱窗绘制高 669、`thumbRise` 223；改本值先回这里核）：
     * 珠面底锚托盘线（`thumbRise` 223）、橱窗绘制高 669 ↔ 资产 1276（缩放比 1276/669 ≈ 1.9073）
     * ⇒ 顶缘资产 y = `1276 − (223 + h) × 1.9073`。
     * h=360 ⇒ 顶 ≈ 164（亮椭圆 y≈76..124 整颗露出，下方留 ≈40 资产px ≈ 21 设计px 间隙）；
     * ⛔ 上限 h ≤ 380（再大顶进椭圆；spec §12 旧档「h ≤ 313」系 580/190 旧参口径，已随 T-1220 失效）。
     */
  thumbFit: { w: 296, h: 296 },
  /**
   * `[WXG-T-1179]` 橱窗说明行「N 色 · M 豆」中线（spec §3.3）：22px 字面 820..842，
   * 距珠面底缘 805 净空 15、距星行顶 858 净空 16。
   */
  caption: { yDown: 831 },
  /** 星级行（稿 `147:36` 3×58×60；`[WXG-T-1344]` 用户 2026-12-19 令「第一行三颗星放大突出」
   *  ⇒ 由 36×34/净距 10 放大到 **58×60/净距 12**（合宽 198）；水平中轴 = `band.cx` 绘制侧居中
   *  （x/yDown 留稿面档只作留痕）；两枚星贴图实测同尺寸 116×120@2x ⇒ 同 rect blit 即视觉等大）。 */
  stars: { x: 312, yDown: 876, size: 58, h: 60, gap: 12, count: 3 },
  /** `[WXG-T-1135]` 难度标签（双标签左段）：与星级 / 时限同一行，左锚 x=160、中线 yDown 889。
   *  文案 `难度：<label>`；shell 未投影 `detailTierLabel` 时不画（⛔ 视图自查关表）。 */
  difficulty: { x: 160, cyDown: 889 },
  /** 时限（`145:36`，80×17 @482,880 ⇒ 中心 888.5；稿 14px 低于可读地板，实现取 `UI_FONT.cell`）。
   *  左对齐锚 x=482：稿面字号只 14，22 档字宽会越过 80 槽，居中会压到第三枚星 ⇒ 用左缘锚。 */
  time: { x: 482, cyDown: 889 },
  /** 「开始」钮（`119:36`，326×154 @212,1027；整枚烘字，⛔ 不再另画文字）。 */
  start: { x: 225, yDown: 1020, w: 300, h: 142 },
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
 * - `[WXG-T-1344]` 信息四行（用户 2026-12-19 令）：① **第一行三颗星放大突出**（`starsRise` 158，
 *   顶缘 y_up=480，占 420..480）；② **第二行难度**（`infoRise` 74，中线 y_up=396，`bold 28` 主墨）；
 *   ③ **第三行其它信息**（`captionRise` 42，中线 y_up=364，紧凑 `N色·M豆·约X分钟` + 弱化墨）；
 *   ④ **最底行教学提示**（`tipRise` 16，中线 y_up=338，18px + 最弱墨，随机一行）；道具行已移除。
 *   四行均按**橱窗下缘上抬量**排布；「开始」底缘贴 `content.y`（顶 y_up=314，距提示行底 15）。
 * ⚠ 拍板值下大钮侧净距实取 7px（副标侧取足 12，⛔ 压字优先规避），登记见 tasks 批注。
 */
export const LEVEL_DETAIL_CONTENT_BAND = Object.freeze({
    subtitleTop: 22,       // 副标题中心 y_up=971（两页同源位置方案 A，胶囊占 950..992 落在 content 内）
    subtitleHalf: 16,      // 32px 行半高（Figma 718:356 h=32）
    showcaseGapTop: 13,    // 橱窗顶缘 y_up=942（距胶囊底缘 950 正净空 +8px）
    showcaseW: 492,        // 橱窗宽 492（x=129..621，左右各比信息面板内缩 8px）
    showcaseH: 508,        // 橱窗高 508（y=434..942，底部裙边被信息面板 cleanly 压住）
    thumbRise: 183,        // 珠面底缘（托盘接触线）= 橱窗底缘 + 183（y_up=617；183/508=0.3602 对齐圆台）
    starsRise: 126,        // 三颗星顶缘（58×60）= 橱窗底缘 + 126（y_up=560，占 500..560，高于面板顶 492）
    panelW: 508,           // 深胡桃木信息面板宽（对齐装扮馆卡 509）
    panelH: 172,           // 深胡桃木信息面板高（y=320..492）
    panelBottomOffset: 121,// 面板底缘 = content.y + 121（y_up=320；距开始顶 314 净空 +6px）
    panelPadX: 18,         // 面板左右安全内边距（innerLeft=139, innerRight=611, innerW=472）
    infoOffsetY: 134,      // 主视觉行（难度胶囊 + 色豆）中线 = panel.y + 134（y_up=454）
    metaOffsetY: 90,       // 次要用时行中线 = panel.y + 90（y_up=410）
    dividerOffsetY: 66,    // 水平分隔线 y = panel.y + 66（y_up=386）
    tipOffsetY: 36,        // 底栏提示/订单胶囊中线 = panel.y + 36（y_up=356）
    captionRise: 20,       // 兼容旧字段：约等于 panel.y + 134 − showcaseY
    infoRise: 20,          // 兼容旧字段
    tipRise: -78,          // 兼容旧字段
    powerupBtnW: 148,      // 面板内「配置道具」钮宽
    powerupBtnH: 66,       // 面板内「配置道具」钮视觉高
    powerupBtnYOffset: 84, // 面板内「配置道具」钮底缘 = panel.y + 84（y_up=404..470）
    startShiftY: -27,      // 「开始」主钮（300×142 @y_up=172，顶 314）独享底部居中
} as const);

export interface DetailBandBox {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

export interface DetailBand {
    readonly cx: number;
    readonly top: number;
    readonly bottom: number;
    readonly subtitleCy: number;
    readonly showcaseX: number;
    readonly showcaseY: number;
    readonly showcaseW: number;
    readonly showcaseH: number;
    readonly trayY: number;
    readonly captionCy: number;
    readonly starsTop: number;
    readonly panel: DetailBandBox;
    readonly powerupBtn: DetailBandBox;
    readonly infoCy: number;
    readonly metaCy: number;
    readonly dividerY: number;
    readonly tipCy: number;
    readonly startX: number;
    readonly startY: number;
}

/**
 * 关卡详情内容带纯计算（绘制 / 命中 / 测试唯一几何真源，锚定 tall 模版 `content`）。
 */
export function computeDetailBand(content: DetailBandBox): DetailBand {
    const b = LEVEL_DETAIL_CONTENT_BAND;
    const cx = content.x + content.w / 2;
    const top = content.y + content.h;
    const subtitleCy = top - b.subtitleTop;
    const showcaseY = subtitleCy - b.subtitleHalf - b.showcaseGapTop - b.showcaseH;
    const panelX = cx - b.panelW / 2;
    const panelY = content.y + b.panelBottomOffset;
    const infoCy = panelY + b.infoOffsetY;
    return Object.freeze({
        cx,
        top,
        bottom: content.y,
        subtitleCy,
        showcaseX: cx - b.showcaseW / 2,
        showcaseY,
        showcaseW: b.showcaseW,
        showcaseH: b.showcaseH,
        trayY: showcaseY + b.thumbRise,
        captionCy: infoCy,
        starsTop: showcaseY + b.starsRise,
        panel: Object.freeze({ x: panelX, y: panelY, w: b.panelW, h: b.panelH }),
        powerupBtn: Object.freeze({
            x: panelX + b.panelW - b.panelPadX - b.powerupBtnW,
            y: panelY + b.powerupBtnYOffset,
            w: b.powerupBtnW,
            h: b.powerupBtnH,
        }),
        infoCy,
        metaCy: panelY + b.metaOffsetY,
        dividerY: panelY + b.dividerOffsetY,
        tipCy: panelY + b.tipOffsetY,
        startX: cx - LEVEL_DETAIL_GEO.start.w / 2,
        startY: content.y + b.startShiftY,
    });
}

/**
 * `[WXG-T-1344]` 详情信息带弱化墨透明度（主墨 = `palette.plateTitleInk`）：难度行 1.0（全墨）→
 * 其它信息 `caption` 0.68 → 教学提示 `tip`。
 * `[WXG-T-1428 T-Fix-06]` `tip` 0.5 → **0.85**：`spec.md §3.3` 要求正文对比度 `≥4.5:1`，旧值在浅米纸面板
 * （`palette.background #F1E8D8` / `palette.woodText #FFF6E8`）上实测仅 `2.61–2.71:1`（reviewer 报 `2.55–2.77`）不达标。
 * 本仓「亮底文本 alpha 需 ≥0.85」既有约定（判例 memory `亮底文本alpha需0.85`）；⚠️ 无障碍地板优先于旧的
 * 「tip 最弱墨」层次——18px 正文需 `≥4.5:1` 迫使 `tip 0.85 > caption 0.68`（caption 为 22px 大字号，走 `3:1` 档仍合规）；
 * tip 靠更小字号 + 最底行位仍可辨为次要信息。对比度判据见 `meta-level-detail.test.ts`（按面板实际浅暖色算 WCAG）。
 */
export const LEVEL_DETAIL_TEXT_ALPHA = Object.freeze({ caption: 0.68, tip: 0.85 } as const);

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
