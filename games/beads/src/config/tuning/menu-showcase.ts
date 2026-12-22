// [WXG-T-1372] Wave B1 拆分片：橱窗展示、装裱与落位解算（原 `config/tuning/menu.ts`，由 barrel 重导出）。

import { DESIGN_H, MENU_TOPBAR_VISUAL_D, SAFE_EDGE_MARGIN } from './layout.js';

/**
 * `[WXG-T-601]` 橱窗大图 256² 的**实际内容包围盒**（源 px，alpha 逐行实测 2026-11-07）：
 * `l9-boss-mandala-256` = (37,31,219,211)、`photo32-smoke-boss-256` = (41,32,215,210)。
 * 取**较宽**的 mandala 做统一口径（smoke 放大后略窄 7px/侧，⛔ 不会溢出台面）。
 * 原图四周留白（尤其底部 45px）若连透明边一起铺框 ⇒ 图案视觉底缘悬空约 61px，
 * 落在不了背板烘好的圆台上（台面椭圆后缘 835 / 高光 848-850 / 前缘 852，接触线 = 展品框底 844）。
 */
export const MENU_ARC_ART_CONTENT = { x: 37, y: 31, w: 182, h: 180 } as const;
/** 橱窗大图源边长（OPEN_ARCS 两枚均 256²）。 */
export const MENU_ARC_ART_SRC = 256;
// ⚠ 以上两枚 **退役（2026-11-20）**：主菜单橱窗改固定样式展示腿（`drawShowcaseFace`：基色填充
// + 进度置灰，用户令「取消纹理展示 / 用基色填充代替」）⇒ 大关位图腿退场，本组**当前无生产消费方**（K-053 留档；
// 大关纹理仍保留给过关结算陈列条等其它消费面）。

/**
 * `[WXG-T-953]` **橱窗装裱层**（M1 背衬暗角 / M3 压边内框 / M4 上缘受光线）。
 * `[WXG-T-1006 四改 · 2026-11-20]` M2 底缘接触影退场（用户：「滑动时托盘上有个暗色纹理条」）：
 * 三条半透明暗带随页平移会扫过圆台 ⇒ 整件删除，`contact` 常量同步移除（留档值见规格 §3.2）。
 * 正本：`design/art/specs/menu-showcase-mount-spec.md`。
 * 沿用「展品本体 = 豆面」口径：本组只补「陈列感」，⛔ 不改图案画法、不新增位图。
 * 全部为**派生版面值**（⛔ 不进 §3 冻结）；真机目检后只回填 α / 圆角，⛔ 动边宽顺序。
 *
 * ⚠ 锚点 = **实际绘制包围盒**（玻璃顶 ↔ 台面、以 art 中心居中，两条腿都 ≈ `avail` 见方），
 * ⛔ 不是名义 `MENU_V2.art` 325×314：位图腿按内容 bbox 182/180 × avail ≈ 378 宽、
 * 程序化腿 `area = avail` = 374，都会越出名义框 26–60px ⇒ 按名义框画会把暗角/压边
 * 画进珠面（规格 §1/§3 已按实测改正）。
 */
export const MENU_MOUNT = {
  /**
   * M1 背衬暗角：四边各三档内缩带（外→内），α 逐档叠加（峰值 12%）；
   * 左右带上下各让出外带宽 ⇒ 四角不叠 α。边宽上限 10（不得 ≥ 实际珠径 11.7）。
   */
  vignette: {
    bands: [
      { w: 10, alpha: 0.03 },
      { w: 6, alpha: 0.04 },
      { w: 2, alpha: 0.05 },
    ],
    radius: 8,
  },
  /**
   * `[WXG-T-1034]` M3 压边 / M4 受光线**退场**（用户 2026-11-23：「可能不需要这个框」；
   * 空槽边界职责归 `drawDashedSocket`）。`outset` 保留为纯几何参数：
   * `showcaseFrameBox`（豆面 contain-fit 目标框 + `open-levels` 热区）沿用 8px 外扩。
   */
  press: { outset: 8 },
} as const;

/**
 * **橱窗木牌第二行的胶囊底**（设计稿
 * `art/final/prototypes/menu-design-baseline-cat-topbar-final-slotbar-20261102.png`）。
 *
 * 稿实测：胶囊 `x311..440 / y951..976`（`130×26`，深棕 `#89491C`）。拆册件
 * `art/specs/menu-plate-text-control-spec.md §2` 在册值也是 `130×26 · r13 · cx 374`。
 *
 * **宽 130 照旧**（与 `plateCx` 居中完全吻合）；**高 33 → 27**（`[WXG-T-599]`）。
 *
 * 演进：`26`（`WXG-T-596` 首次程序化补底）→ `33`（`WXG-T-597` A 档：次行被锁在 28，只能加厚胶囊把
 * 「字身 ÷ 胶囊高」拉回稿的 0.72，得 0.76）→ **`27`**（用户 2026-11-07 判「字号有点大」⇒ 次行
 * 40→34 / 28→22 同批缩，胶囊按同一比值回落到 `22×0.88 / 0.72 = 26.9 ≈ 27`，实得 **0.72** ✓ 与稿一致）。
 * 牌高预算因此从「关名 30 + 胶囊 33 = 63 / 85」回到 **关名 30 + 胶囊 27 = 57 / 85（67%）**，留白更接近稿。
 * ⛔ 别再为贴 §2 的 26 去把 27 再削 —— 27 已经是 0.72 定义式的解；也 ⛔ 别回头加厚。
 *
 * ⚠ **来源腿改判（B 甲 → 乙）**：拆册件裁定「随新牌位图**烘焙**」，但**现役 v2 背板里并没有
 * 这层胶囊**（`ui_menu_backdrop@2x.png` 牌面是空的），而本批不重出图 ⇒ 只能先**程序化补底**
 * （`builder.rect` + `radius`，同文件先例 = `drawResourceBar` 的圆角条）。⛔ 背板一旦补烘
 * 这层底，这里必须同批删掉，否则会叠出双层深木。
 */
export const MENU_PLATE_PILL = { w: 130, h: 27 } as const;
/**
 * `[WXG-T-585]` 高屏档（H > 1334）屏底补带色 = 背板**最底 40 行桌面实测均值** `(194,128,66)`。
 * ⛔ 不进 palette（那是 UI token 表，`ui-warm-paper-tokens` 守「零新 hex」）；本值是背板取色，
 * 与图同源，换背板必须同批重取。
 */
export const MENU_V2_DESK_FILL = '#C28042';
/**
 * `[WXG-T-585]` **整张扩图档**（用户 2026-11-06 裁「甲」）：Figma `2:98 背景` 已扩成
 * `750×1750 @0,-208`，即上下各 `MENU_V2_BG_EXPAND = 208` 设计 px。
 * 整图一次 blit 覆盖全部机型（框底 = `H − topPad − (E + 1334)`），图内元素屏位恒为
 * `topPad + 原 y` ⇒ `MENU_V2.*` 全部 y 读数零改动。
 * ⚠ 中间 1334 设计 px 必须硬拷回现役原背板（贴回三步，区外 maxdiff=0），只取上下扩展区。
 */
export const MENU_V2_BG_EXPAND = 208;
export const MENU_V2_BG_H = DESIGN_H + 2 * MENU_V2_BG_EXPAND;
/** `[WXG-T-585]` v2 背板内顶栏钮**顶缘** y（坐标图读数 `29:9 14:134`，自背板顶量）。 */
export const MENU_V2_TOPBAR_Y = 134;

// ─────────── 主界面落位（用户 2026-11-06 三条裁）：背景居中 / 招牌贴安全区 / CTA 贴安全区
// `[WXG-T-587]` 2026-11-07 **切生产**：原 `?v3=1` dev 档（`MENU_V3_BAKED` + `MENU_V3_TOPPAD_SCALE`）
// 转正 ⇒ 开关与两个测具 setter 删除，代码只剩这一条落位。旧名 `MENU_V3` 已改 `MENU_PLACEMENT`
// （「v3」是开发期的档位编号，留在生产码里只会让人以为还有别的档）。
export const MENU_PLACEMENT = {
    /**
     * **统一避让距离 = 12**（用户 2026-11-06 裁：「左右上四个按钮离开胶囊底线一定距离，
     * 招牌面板顶部也离安全区 top 这么多距离」）⇒ 两处共读这一枚常量，⛔ 不许各自钉值后漂移。
     * 消费点：① 招牌板体顶 = `st + safeGap`；② 顶栏四钮顶 = `cap + safeGap`。
     * 取值沿用上一轮已调大的 12（原顶栏 8、板体 4 均作废；基准分别是 `st` / `cap`，⛔ 不混用）。
     */
    safeGap: 12,
    /**
     * **图内绳高**（图顶 → 板体上沿）= 118，招牌整图 549×361 的 `y=118..361` 是板体。
     * 2026-11-07 加长 24 设计 px（原 94，正本 674→722 图 px，见 `signboard-rope-extend.py`）：
     * 原绳高只够 SE/Android/21:9 三档贴顶，X-14 / 灵动岛 / 16 Pro Max 各留 12 / 21 / 10 px 悬空。
     * 口径沿用 2026-11-06 逐行重扫（`y≤85` 每行 ~80 图 px 宽 = 两绳；其下棕色宽 >400 图 px = 板体）。
     * `signTop = boardTop − boardOff` = 整图顶（绳顶）；**允许为负** = 绳顶出屏被裁
     * （加长段的用途就是让深档够长、浅档多余部分裁掉，⛔ 不再拿绳高当板体顶下限）。
     * ⛔ 换招牌图必须同批重扫本值，⛔ 不要按「图高 − 板体高」反推。
     */
    boardOff: 118,
    /**
     * **板体顶距屏顶的下限 = 94**（与绳高解耦，2026-11-07 拆分）。
     * 版面语义：浅安全区档（SE st=40 / Android 60 / 21:9 60）`st + safeGap` 只有 52~72，
     * 若照此落位招牌会离柜体太远；94 是 2026-11-06 起调好的版面读数，⛔ 不随绳长变。
     * ⇒ 浅档 `signTop` 为负（绳顶出屏 24），深档（st≥82）由 `st + safeGap` 接管。
     */
    minBoardTop: 94,
    /**
     * CTA 底距**底安全区上缘** = **104**（用户 2026-11-06 裁：拿 SE 档的距离作为全档统一值）。
     * 反推 = SE `H=1334, sb=0, CTA 底 1230` ⇒ `1334 − 0 − 1230 = 104`；
     * 该 1230 是坐标图读数，CTA 顶 1051 盖进柜底 1058 共 7 px（概念图口径）。
     * 全档统一后 SE 结果不变（仍是 1230），其余档 CTA 上移 72 px。
     */
    ctaGap: 104,
    /** 橱窗（柜体）在背板内 353..1058。 */
    caseH: 705,
    /** 招牌整图高（含绳）：2026-11-07 绳加长 24 ⇒ 337 → 361，与 `MENU_V2.sign.h` 同源。 */
    signH: 361,
    ctaH: 179,
} as const;
/**
 * **主界面落位（生产档 · 用户 2026-11-06 三条裁 · `[WXG-T-587]` 2026-11-07 转正）**：
 * 1. **背景图居中展示** ⇒ `topPad = max(0, (H−1334)/2)`，上下补带等量（原 `?pad=` 观感测具已删）；
 * 2. **CTA 独立贴底** ⇒ `ctaBottom = H − sb − 104`（104 = SE 档实测距底安全区，
 *    用户 2026-11-06 裁「其他都保持这个距离」）；SE 自然回到 1230 ⇒ CTA 顶 1051
 *    盖进柜底 1058 共 7 px（概念图口径），⛔ 不再有档位特例；
 * 3. **招牌独立贴顶** ⇒ `boardTop = max(st + safeGap, minBoardTop=94)`：板体顶避开 safe top 线
 *    safeGap px，浅档由 94 兜底；`signTop = boardTop − 绳高118` **可为负**（绳顶出屏被裁，
 *    2026-11-07 加长后浅档 −24 / 深档 −3~−14，全档绳顶都够到屏顶、零悬空）；
 *    ⚠ 加长的收益正体现在深档：原 94 时 X-14 / 灵动岛 / 16 Pro Max 各留 12/21/10 px 悬空；
 *    ⚠ 「绳子完整不跑到屏幕外」这条旧约束已作废（它会把浅档板体推低 24 ⇒ 压橱窗顶）；
 * 4. **顶栏四钮** ⇒ `topbarTop = max(signTop + 134, cap + safeGap)`：常规跟招牌，
 *    胶囊深的档由 `cap` 接管 ⇒ 右上两枚不压进原生胶囊区。
 *
 * 招牌与 CTA 都是独立件（背板只含墙/柜/桌面场景）⇒ 它们与背板**不锁相对位置**，
 * 这正是「背景居中」与「两端贴安全区」能同时成立的前提。
 * `bandTop/bandBottom/gap` 只作**诊断读数**（招牌底 ↔ CTA 顶这条带扣掉柜体高的余量），⛔ 不驱动落位。
 */
export function menuPlacement(H: number, st: number, cap: number, sb: number): {
    readonly signTop: number; readonly boardTop: number; readonly ctaBottom: number;
    readonly topbarTop: number; readonly topPad: number;
    readonly bandTop: number; readonly bandBottom: number; readonly gap: number;
} {
    const C = MENU_PLACEMENT;
    // 板体顶 = max(safe top + safeGap, minBoardTop)；`signTop` 可为负 = 绳顶出屏被裁。
    // 拆两枚常量的原因：绳高（118）只服务「绳顶够不够到屏顶」，下限（94）只服务版面；
    // 合成一枚会把浅档板体推低 24 ⇒ SE 招牌底 361 压住橱窗顶 353（实测 gap −7.5）。
    const boardTop = Math.max(st + C.safeGap, C.minBoardTop);
    const signTop = boardTop - C.boardOff;
    const ctaBottom = H - sb - C.ctaGap;
    // 顶栏四钮：常规跟招牌（图内 y=134），但必须**避开胶囊底 + safeGap**（与板体同一枚距离）。
    // 高胶囊档由 `cap` 接管 ⇒ 右上两枚（日历 / 装扮）不会压进原生胶囊区。
    const topbarTop = Math.max(signTop + MENU_V2_TOPBAR_Y, cap + C.safeGap);
    const bandTop = signTop + C.signH;
    const bandBottom = ctaBottom - C.ctaH;
    const topPad = Math.max(0, Math.round((H - DESIGN_H) / 2));
    return { signTop, boardTop, ctaBottom, topbarTop, topPad, bandTop, bandBottom,
        gap: (bandBottom - bandTop - C.caseH) / 2 };
}
/** 从 `MenuAnchors` 直取落位（胶囊底 = `H − btTopY − SAFE_EDGE_MARGIN`）。 */
export function menuPlacementFromAnchors(H: number, st: number, btTopY: number, sb: number): ReturnType<typeof menuPlacement> {
    return menuPlacement(H, st, H - btTopY - SAFE_EDGE_MARGIN, sb);
}
/** 背板垂直落位的**单一真源**：geo 与 `drawMenuBackdrop` 共读，⛔ 两边各算一次。 */
export function menuBackdropTopPad(H: number, st: number, btTopY: number, sb: number): number {
    return menuPlacementFromAnchors(H, st, btTopY, sb).topPad;
}
/** 位图腿的目标绘制尺寸（源图 @2x/高清 ⇒ 按屏上框重缩，落地单 §5「接线时按目标尺寸重缩」）。 */
/** 顶栏图标：`ui_icon_*` 画布与圆底同为 160² ⇒ 与圆同尺寸 80 绘制（字形自带留白，旧 40 会把字形缩到 ≈24）。 */
export const MENU_TOPBAR_ICON_D = MENU_TOPBAR_VISUAL_D;
/**
 * `[WXG-T-585]` baked 腿资源条**文本内缩距条体端缘 = 28**。
 * = 背板已烘图标宽 20（红心 x219..239 / 拼豆白环 x517..538，实测自 `ui_menu_backdrop@2x.png`）
 * + 图标与数值的间隙 8。⛔ 换背板必须同批重扫这两段。
 */
export const MENU_BAR_BAKED_LABEL_INSET = 28;
/** 顶栏钮视觉直径复用在册 `MENU_TOPBAR_VISUAL_D`；热区左缘复用 `MENU_TOPBAR_X`。 */
