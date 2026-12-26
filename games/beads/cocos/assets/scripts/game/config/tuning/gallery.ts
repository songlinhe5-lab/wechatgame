/**
 * `[WXG-T-1186 / WXG-T-1446]` 展厅几何单源；独立于选关方案 Y 放大网格，避免双页签下沉后底缘压到木牌底铆钉。
 *
 * 锚口径 = **tall 模版 `computeDialogLayout('tall', N, true).content`（无钮 `509×794` / 双钮 `509×694`）
 * 顶缘相对、y 向下**——溢出预算：
 * - 双页签作品墙（`tabOffset 68`）：`172 + (200×2 + 182) = 754`，托盘底缘 `762 ≤ 794`（净空 32，完全避开底铆钉）；
 * - 纪念卡：`496 + cardInfo.h 168 = 664 ≤ 694`。
 */

export const GALLERY_IRONED_EDGE_RATIO = 1.04;
export const GALLERY_MENU_BTN = { x: 586, w: 140, h: 88 } as const;

export const GALLERY_GEO = {
  /** 3×3 收藏墙独立尺寸（`478×554` 居中于 `509` 内容带，托盘四边留白均衡且与顶栏齐平、避开底铆钉）。 */
  wall: { left: 123, topUp: 906, cellW: 154, cellH: 178, pitchX: 162, pitchY: 188 },
  /** 总览页内容带锚（`content` 顶缘相对，y 向下）。`[WXG-T-1246]` 读数两行收进顶栏凹槽条（spec `beads-dialog-content-menu §3.3-1`）。 */
  band: {
    /** 顶栏凹槽条：宽 317 居中夹在 `‹ ›`（88² 热区）之间、高 84（条 8..92，距墙顶净空 12）。 */
    topBar: { w: 317, h: 84, topDown: 8, radius: 12, lineWidth: 1.5, statCyDown: 34, arcCyDown: 66 },
    /** `‹ ›` 热区顶缘（边长恒取 `TOUCH_MIN 88` ⇒ `6..94`；凹槽条几何居中夹其间）。 */
    arcBtnTopDown: 6,
    /** 墙顶缘（双页签态 `126 + 68 = 194`，底缘 `194 + 554 = 748`，托盘 `176..766 ≤ 794`）。 */
    wallTopDown: 126,
  },
  /** 纪念卡内容带锚（`content` 顶缘相对，y 向下）。`[WXG-T-1446 · 版式 D 终稿]` 副标题胶囊与画框净空 10px（零裁切零压光晕）。 */
  cardBand: {
    /** 副标题深棕胶囊铭牌中线（高 34 ⇒ `3..37`，顶缘零裁切）。 */
    subtitleCyDown: 20,
    /** 装裱木框顶缘（`56 - 9 = 47`，距胶囊底 37 留 10px 净空；`56 + 236 = 292`）。 */
    frameTopDown: 56,
    /** 装裱木框边长。 */
    frameSize: 236,
    /** 暖亚麻画芯内缩（木框内缘到画芯）。 */
    frameInset: 10,
    /** 画芯圆角。 */
    frameRadius: 8,
    /** 珠面顶缘（边长 = `beadSize`）⇒ 底缘 `80 + 188 = 268`。 */
    beadTopDown: 80,
    /** 珠面边长。 */
    beadSize: 188,
    /** 提示行中线（锁提示 / 分享状态互斥占同一槽）⇒ 落在珠面底缘 268 与首行视觉顶缘 331 之间（T-Fix-05）。 */
    hintCyDown: 306,
    /** 2×2 材质按钮热区顶缘（两行热区 `312..400` / `402..490`，零重叠，视觉条高 50 居中）。 */
    stylesTopDown: 312,
    /** 信息框顶缘（`496 + cardInfo.h 168 = 664 ≤ 694`）。 */
    infoTopDown: 496,
  },
  /** `[WXG-T-1446]` 2×2 全圆角宽材质胶囊（热区 `244×88` 达标 `TOUCH_MIN`，视觉条 `50px` 全圆角居中）。 */
  cardStyles: { w: 244, h: 88, pitchX: 260, pitchY: 90, visualH: 50, visualRadius: 25 },
  /**
   * 作品信息框（`496×168`，水平居中）：三行文字基线 = 框顶下 `firstClearDrop` / `qualityDrop`、
   * 框底上 `summaryRise`（左内缩 `padX`）；右下角火漆纪念章 `72×92`
   * （右缘内缩 12、底缘上让 10；`menuBitmapReady` 门控 + 程序化双环圆章降级腿）。
   */
  cardInfo: { w: 496, h: 168, padX: 24, firstClearDrop: 38, qualityDrop: 82, summaryRise: 34 },
  /** 火漆纪念章（投放件 `ui_memorial_seal`）。 */
  cardSeal: { w: 72, h: 92, insetRight: 12, insetBottom: 10, fallbackRadius: 32 },
  /** 墙格内缩（`[WXG-T-1446]`：星级排画框外底沿 `starRise = 18`；未藏格内缩凹槽）。 */
  cell: {
    padX: 8,
    padBottom: 42,
    padTop: 8,
    /** 展陈内衬圆角。 */
    matRadius: 8,
    /** 星级行中线（自格底缘上让，落在木框外部下方）。 */
    starRise: 18,
    /** 未藏凹槽圆角 / 内缩柔描边槽内缩 / 描边宽。 */
    emptyRadius: 10,
    emptyInset: 10,
    emptyStroke: 1,
  },
} as const;
