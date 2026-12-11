/**
 * `[WXG-T-1186]` 展厅几何单源；复用选关 3×3 墙，零新资产。
 *
 * `[WXG-T-1220 包 2 · Task 4.1]`（spec `beads-dialog-template-menu §3.3-7`）：锚口径由「设计帧
 * y 向下 + 关卡详情牌缘」改为 **tall 模版 `computeDialogLayout('tall', N, true).content`
 * （`509×694`）顶缘相对、y 向下**——牌 / 标题 / ✕ / 底部钮行全部由 `drawDialogTemplate` 单源
 * 给出，故旧 `plate` / `title` / `close` / `back` / `cardBack` / `cardZen` / `cardShare` 出表
 * （全仓 grep 零其他消费者）。溢出预算（内容带自顶而下）：
 * - 总览页：读数两行 + 翻页 `‹›`（`88²`）+ 墙 `474×569` ⇒ `104 + 569 = 673 ≤ 694`；
 * - 纪念卡：副标题 + `270²` 珠面 + 提示 + 4 材质 pill + `cardInfo` 高 `168`
 *   ⇒ `474 + 168 = 642 ≤ 694`。
 */
import { LEVEL_SELECT_GEO } from './level-select.js';

export const GALLERY_IRONED_EDGE_RATIO = 1.04;
export const GALLERY_MENU_BTN = { x: 586, w: 140, h: 88 } as const;

export const GALLERY_GEO = {
  /** 3×3 收藏墙 = 选关格墙同尺寸单源（`474×569`，水平居中于 `content`）。 */
  wall: LEVEL_SELECT_GEO.grid,
  /** 总览页内容带锚（`content` 顶缘相对，y 向下）。`[WXG-T-1246]` 读数两行收进顶栏凹槽条（spec `beads-dialog-content-menu §3.3-1`）。 */
  band: {
    /** 顶栏凹槽条：宽 317 居中夹在 `‹ ›`（88² 热区）之间、高 84（条 8..92，距墙顶净空 12）。 */
    topBar: { w: 317, h: 84, topDown: 8, radius: 12, lineWidth: 1.5, statCyDown: 34, arcCyDown: 66 },
    /** `‹ ›` 热区顶缘（边长恒取 `TOUCH_MIN 88` ⇒ `6..94`；凹槽条几何居中夹其间）。 */
    arcBtnTopDown: 6,
    /** 墙顶缘（`104 + 569 = 673 ≤ 694`；距条底缘净空 12）。 */
    wallTopDown: 104,
  },
  /** 纪念卡内容带锚（`content` 顶缘相对，y 向下）。 */
  cardBand: {
    /** 副标题「大关 · 作品名 #编号」中线。 */
    subtitleCyDown: 20,
    /** 装裱木框顶缘（= 珠面顶缘上让 `frameInset` ⇒ `38 + 286 = 324`）。 */
    frameTopDown: 38,
    /** 装裱木框边长（珠面 `270²` + 两侧各 8 ⇒ `286²`）。 */
    frameSize: 286,
    /** 暖亚麻画芯内缩（木框内缘到画芯）。 */
    frameInset: 8,
    /** 画芯圆角。 */
    frameRadius: 8,
    /** 珠面顶缘（边长 = `beadSize`）⇒ 底缘 `46 + 270 = 316`。 */
    beadTopDown: 46,
    /** 珠面边长（沿用旧稿 `270²`）。 */
    beadSize: 270,
    /** 提示行中线（锁提示 / 分享状态互斥占同一槽）⇒ 落在珠面底缘 316 与 pill 视觉顶缘 388 之间。 */
    hintCyDown: 344,
    /** 4 枚材质 pill 热区顶缘（高 = `cardStyles.h 88`，视觉条 `388..444`）。 */
    stylesTopDown: 372,
    /** 信息框顶缘（`474 + cardInfo.h 168 = 642 ≤ 694`）。 */
    infoTopDown: 474,
  },
  /** 材质 pill（`4×115 + 3×12 = 496 ≤ 509`，水平居中；热区 88、视觉条高 56 垂直居中）。 */
  cardStyles: { w: 115, h: 88, pitchX: 127, visualH: 56, visualRadius: 12 },
  /**
   * 作品信息框（`496×168`，水平居中）：三行文字基线 = 框顶下 `firstClearDrop` / `qualityDrop`、
   * 框底上 `summaryRise`（左内缩 `padX`）；`[WXG-T-1246]` 右下角火漆纪念章 `62×80`
   * （右缘内缩 14、底缘上让 10；`menuBitmapReady` 门控 + 程序化双环圆章降级腿，spec §3.3-2）。
   */
  cardInfo: { w: 496, h: 168, padX: 24, firstClearDrop: 38, qualityDrop: 82, summaryRise: 34 },
  /** 火漆纪念章（spec §3.2 投放件 `ui_memorial_seal` @1x `62×80`）。 */
  cardSeal: { w: 62, h: 80, insetRight: 14, insetBottom: 10, fallbackRadius: 30 },
  /** 墙格内缩（`[WXG-T-1246]`：已藏格 = 暖亚麻展陈内衬 `padX 8 / padTop 8 / padBottom 42`；未藏格 = 暗胡桃木凹槽）。 */
  cell: {
    padX: 8,
    padBottom: 42,
    padTop: 8,
    /** 展陈内衬圆角。 */
    matRadius: 8,
    /** 星级行中线（自格底缘上让）。 */
    starRise: 27,
    /** 未藏凹槽圆角 / 内缩柔描边槽内缩 / 描边宽。 */
    emptyRadius: 10,
    emptyInset: 10,
    emptyStroke: 1,
  },
} as const;
