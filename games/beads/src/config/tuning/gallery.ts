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
  /** 总览页内容带锚（`content` 顶缘相对，y 向下）。 */
  band: {
    /** 收藏 / 星 读数行中线。 */
    statCyDown: 22,
    /** 当前大关名 + 章内进度 中线。 */
    arcCyDown: 64,
    /** `‹ ›` 热区顶缘（边长恒取 `TOUCH_MIN 88` ⇒ `6..94`，居中夹两行读数）。 */
    arcBtnTopDown: 6,
    /** 墙顶缘（`104 + 569 = 673 ≤ 694`；距 `‹ ›` 底缘净空 10）。 */
    wallTopDown: 104,
  },
  /** 纪念卡内容带锚（`content` 顶缘相对，y 向下）。 */
  cardBand: {
    /** 副标题「大关 · 作品名 #编号」中线。 */
    subtitleCyDown: 20,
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
  cardStyles: { w: 115, h: 88, pitchX: 127, visualH: 56 },
  /**
   * 作品信息框（`496×168`，水平居中）：三行文字基线 = 框顶下 `firstClearDrop` / `qualityDrop`、
   * 框底上 `summaryRise`（左内缩 `padX`）。
   */
  cardInfo: { w: 496, h: 168, padX: 24, firstClearDrop: 38, qualityDrop: 82, summaryRise: 34 },
  /** 墙格内缩（珠面contain-fit 留位 + 星级行），口径与旧实现逐字一致。 */
  cell: { padX: 8, padBottom: 45, padTop: 37, starRise: 27 },
} as const;
