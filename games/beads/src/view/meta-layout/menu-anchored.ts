/**
 * `[WXG-T-1402 · Wave F3a]` 主菜单锚定几何切片（自 `view/meta-layout.ts` 逐字迁出）：
 * `DEFAULT_MENU_ANCHORS` / `AnchoredMenuGeo` / `anchoredGeo` / `shopCatMenuHitBox` /
 * `anchoredGeoV2` / `menuLayoutAnchored`。
 *
 * 纪律：⛔ 反引宿主 `../meta-layout.js`、⛔ 同级互引、⛔ `config/tuning.js` barrel
 * （一律直连 `../../config/tuning/<subfile>.js`）；几何数值零改动（纯结构搬迁）。
 */

import { MENU_TOPBAR_ROW2_DY, MENU_TOPBAR_X } from '../../config/tuning/layout.js';
import { TOUCH_MIN } from '../../config/tuning/board-tray.js';
import { menuAnchors, type MenuAnchors } from '../../config/tuning/menu-wall.js';
import { MENU_MOUNT, menuBackdropTopPad, menuPlacementFromAnchors } from '../../config/tuning/menu-showcase.js';
import { MENU_V2 } from '../../config/tuning/menu-meta.js';
import { SHOP_CAT_SCENE_BOXES } from '../../config/tuning/menu-shop-cat.js';
import { ANNOUNCEMENTS_MENU_BTN } from '../../config/tuning/menu-textures.js';
import { GALLERY_MENU_BTN } from '../../config/tuning/gallery.js';
import { DAILY_MENU_BTN } from '../../config/tuning/daily-challenge.js';
import type { Box, MetaLayout } from '../meta-types.js';

/** 自含 1 行盒构造（⛔ 反引宿主 `box`，数值语义与宿主逐字一致）。 */
const mkBox = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

// ───────────────────────────────────────────────── [WXG-T-280] anchored menu

/**
 * 无 `anchors` 直调（旧调用方/单测）的**模块级兜底锚定档**：全 `null` 入参 ⇒ SAFE 常量进链。
 * 引用恒定 ⇒ {@link anchoredGeo}/{@link menuLayoutAnchored} 的 WeakMap 缓存单例命中（热路径零分配）。
 */
export const DEFAULT_MENU_ANCHORS: MenuAnchors = menuAnchors({
    safeTopDp: null,
    capsuleBottomDp: null,
    safeBottomDp: null,
    windowWidthDp: 0,
    designHeight: 0,
});

/**
 * 锚定几何（**绘制与热区同一对象** ⇒ 永不可漂）。WeakMap 按 anchors 引用缓存
 * ⇒ shell 逐机算定一次恒存 ⇒ 每帧只读引用，零分配（`buildMetaView` 热路径）。
 */
export interface AnchoredMenuGeo {
    readonly caseBox: Box;
    readonly bossBox: Box;
    readonly clipBox: Box;
    readonly badgeBox: Box;
    readonly plateBox: Box;
    /**
     * `[WXG-T-585]` 木牌两行文字的落位（v2 背板已烘牌体 ⇒ 本体不画，只按这两行画字）。
     * 现式读 `MENU_V2.plateTitle / plateSub` 两个绝对槽（`[WXG-T-586]` 起 v1 的
     * `plateBox + MENU_PLATE_TITLE` 推导腿与那两个常量都已删除）。
     */
    readonly plateCx: number;
    readonly plateLine1Cy: number;
    readonly plateLine2Cy: number;
    readonly plateSingleCy: number;
    /** `[WXG-T-585]` 通关章框（仅 v2；v1 腿为 `undefined` ⇒ 不画）。 */
    readonly sealBox: Box | undefined;
    readonly signBox: Box;
    readonly ctaBox: Box;
    readonly ctaHit: Box;
    /**
     * `[WXG-T-993]` 主菜单「看演示」纸钮（EP15 机器人演示入口）：与 CTA **同底缘**、左侧留边 24，
     * 140×88 ≥ `TOUCH_MIN` ⇒ 热区与视觉同框（{@link demoHit} 即本对象）。
     */
    readonly demoBox: Box;
    readonly demoHit: Box;
    /** [WXG-T-1186] CTA 右侧对称展厅纸钮。 */
    readonly galleryBox: Box;
    readonly galleryHit: Box;
    /**
     * `[WXG-T-1190 · TODO-MT-04]` 主菜单「每日」纸钮（Q2=A）：展厅正上方叠放，
     * `y = ctaBox.y + 96`（= 展厅顶缘 + `DAILY_MENU_BTN.gapY` 8），`140×88 ≥ TOUCH_MIN`
     * ⇒ 热区与视觉同对象（{@link dailyHit} 即本框）。
     */
    readonly dailyBox: Box;
    readonly dailyHit: Box;
    /**
     * `[WXG-T-1265]` 主菜单「公告」纸钮（与「每日」左右镜像：CTA 左侧、看演示正上方叠放，
     * `y = ctaBox.y + ANNOUNCEMENTS_MENU_BTN.h + gapY`，`140×88 ≥ TOUCH_MIN` ⇒ 热区 = 视觉同对象）。
     */
    readonly announcementsBox: Box;
    readonly announcementsHit: Box;
    /** `[WXG-T-432]` 主菜单「好友榜」纸钮（CTA 左侧；绘制/热区同对象）。 */
    readonly rankBox: Box;
    /** `[WXG-T-432]` 主菜单「好友榜」纸钮（CTA 左侧；绘制/热区同对象，`[WXG-T-453]` 收回 T-448 下探后恢复）。 */
    readonly rankHit: Box;
    readonly arrowL: Box;
    readonly arrowLHit: Box;
    readonly arrowR: Box;
    readonly arrowRHit: Box;
    readonly barBox: Box;
    /** `[WXG-T-522]` 单一作品框：每页只画一件大关图（以图心定位）。 */
    readonly showcaseArtBox: Box;
    /**
     * `[WXG-T-1033]` **debug框**（豆面 contain-fit 目标框）：底贴台面接触线、
     * 左右居中于玻璃裁切窗、上缘夹玻璃顶。`open-levels` 热区与豆面绘制（`drawShowcaseArt`）
     * **同源消费**本框 —— 画、点、判据一张表（⛔ 热区回落名义 `art` 框）。
     * `[WXG-T-1034]` M3 压边退场 ⇒ 本框为**纯几何**（不再描边；`outset` 8 沿用为几何外扩）。
     */
    readonly showcaseFrameBox: Box;
    readonly settingsHit: Box;
    /**
     * `[WXG-T-365]` 装扮馆入口热区（顶栏中档 x=560，提案 P4-甲：原公告预留位升格）。
     * 与 `settingsHit` / `mailHit` 同 pitch 88、同一行 y ⇒ 零新坐标推导。
     */
    readonly skinsHit: Box;
    /** 签到信封热区（2026-10-22 入口回归：点击 → 既有 `signin` 弹窗）。 */
    readonly mailHit: Box;
    /** 顶栏热区/视觉圆同心 y（= `settingsHit` 中心）。 */
    readonly topbarCy: number;
    /** 完成态 boss icon 圆心 y。 */
    readonly doneCy: number;
    /** `[WXG-T-1334]` 咪豆主界面场景框 / 气泡框（由 `SHOP_CAT_SCENE_BOXES.menu` 翻 y-up）。 */
    readonly catBox: Box;
    readonly catBubbleBox: Box;
}

const _anchoredGeo = new WeakMap<MenuAnchors, AnchoredMenuGeo>();

export function anchoredGeo(a: MenuAnchors): AnchoredMenuGeo {
    const hit = _anchoredGeo.get(a);
    if (hit !== undefined) return hit;
    const geo = anchoredGeoV2(a);
    _anchoredGeo.set(a, geo);
    return geo;
}

/**
 * `[WXG-T-1334 · P3-B2]` 主界面咪豆热区（与绘制同源 `anchoredGeo().catBox`）。
 * `[WXG-T-1335 P3-C4]` 已向 `menuLayoutAnchored.buttons` 注入 `cat-pet`（壳层总装接入）。本函数供绘制侧同源取框。
 */
export function shopCatMenuHitBox(a: MenuAnchors): Box {
    return anchoredGeo(a).catBox;
}

/**
 * `[WXG-T-585]` 主界面几何：**绝对坐标**（`MENU_V2`，坐标图读数）。
 * ⚠ 2026-11-07 切生产后 v1 的链式推导腿已删除（`anchoredGeoV1`）—— 版面不再由
 * `menuAnchors()` 的 gap/sign/case/cta 链推，`MenuAnchors` 现只提供 `H` / `st` / `sb` / `btTopY`
 * 给垂直落位与胶囊避让用。
 * 背板 750×1334 不拉伸，垂直落位由 {@link menuBackdropTopPad} 给（居中优先 + 顶栏避让胶囊下限），
 * 全部件由 `H − topPad − y − h` 翻 y-up ⇒ 与背板逐像素对齐，高屏多出的高度上下同时补。
 * 顶栏四钮**跟随背板**（图内 y=134），⛔ 不独立贴屏顶（那样高屏档钮浮在补墙上、与招牌错开）。
 */
function anchoredGeoV2(a: MenuAnchors): AnchoredMenuGeo {
    const r = Math.round;
    const V = MENU_V2;
    // `[WXG-T-587]` 生产档：招牌 / CTA **脱离背板**独立贴安全区与屏高比例（用户 2026-11-06 三条裁），
    // 其余件仍跟随背板（柜体场景）。
    const place = menuPlacementFromAnchors(a.H, a.st, a.btTopY, a.sb);
    const topPad = menuBackdropTopPad(a.H, a.st, a.btTopY, a.sb);
    /** 背板内量（自屏顶 = `topPad + 图内 y`）→ 设计 y-up（框底）。 */
    const up = (yDown: number, h: number): number => r(a.H - topPad - yDown - h);
    /**
     * `[WXG-T-585]` 视零件热区 = **max(视觉, `TOUCH_MIN`) 同心包裹**。
     * ⛔ 不可「一律缩成 88 见方」：v2 件普遍比 `TOUCH_MIN` 大（CTA 378×179、翻页钮 110×116），
     * 缩成 88 会出现「按钮看得见、边上一圈点不上」，与 `[WXG-T-453]` 收回 T-448 时的
     * 「热区与视觉重合」判定同源（当年踩的就是这类触摸死区）。
     */
    const hitAt = (b: Box): Box => {
        const w = Math.max(b.w, TOUCH_MIN);
        const h = Math.max(b.h, TOUCH_MIN);
        return mkBox(r(b.x + b.w / 2 - w / 2), r(b.y + b.h / 2 - h / 2), w, h);
    };
    const signBox = mkBox(V.sign.x, r(a.H - place.signTop - V.sign.h), V.sign.w, V.sign.h);
    const ctaBox = mkBox(V.cta.x, r(a.H - place.ctaBottom), V.cta.w, V.cta.h);
    const arrowL = mkBox(V.prev.x, up(V.prev.y, V.prev.h), V.prev.w, V.prev.h);
    const arrowR = mkBox(V.next.x, up(V.next.y, V.next.h), V.next.w, V.next.h);
    // 热区与视觉同框（v2 三件均 ≥ `TOUCH_MIN`；v3 档 CTA 只挪位、不改尺寸 ⇒ 同一口径）。
    const ctaHit = hitAt(ctaBox);
    // `[WXG-T-993]` 演示入口：CTA 左侧同底纸钮（140×88 均 ≥ `TOUCH_MIN` ⇒ 热区 = 视觉同对象）。
    const demoBox = mkBox(24, ctaBox.y, 140, 88);
    const galleryBox = mkBox(GALLERY_MENU_BTN.x, ctaBox.y, GALLERY_MENU_BTN.w, GALLERY_MENU_BTN.h);
    // `[WXG-T-1190]` 每日入口（Q2=A）：展厅正上方 `gapY 8` 叠放 ⇒ `y = ctaBox.y + 96`；
    // 两钮同为 `140×88 ≥ TOUCH_MIN` ⇒ 热区 = 视觉同对象（与 galleryHit 同口径）。
    const dailyBox = mkBox(DAILY_MENU_BTN.x, ctaBox.y + GALLERY_MENU_BTN.h + DAILY_MENU_BTN.gapY,
        DAILY_MENU_BTN.w, DAILY_MENU_BTN.h);
    // `[WXG-T-1265]` 公告入口（与「每日」左右镜像）：CTA 左侧、看演示 `demoBox` 正上方 `gapY 8` 叠放
    // ⇒ `y = ctaBox.y + ANNOUNCEMENTS_MENU_BTN.h + gapY`；`140×88 ≥ TOUCH_MIN` ⇒ 热区 = 视觉同对象。
    const announcementsBox = mkBox(ANNOUNCEMENTS_MENU_BTN.x,
        ctaBox.y + ANNOUNCEMENTS_MENU_BTN.h + ANNOUNCEMENTS_MENU_BTN.gapY,
        ANNOUNCEMENTS_MENU_BTN.w, ANNOUNCEMENTS_MENU_BTN.h);
    const arrowLHit = hitAt(arrowL);
    const arrowRHit = hitAt(arrowR);
    const clipBox = mkBox(V.clip.x, up(V.clip.y, V.clip.h), V.clip.w, V.clip.h);
    const showcaseArtBox = mkBox(V.art.x, up(V.art.y, V.art.h), V.art.w, V.art.h);
    const sealBox = mkBox(V.seal.x, up(V.seal.y, V.seal.h), V.seal.w, V.seal.h);
    const plateBox = mkBox(V.plateTitle.x, up(V.plateTitle.y, V.plateTitle.h + V.plateSub.h + 7),
        V.plateTitle.w, V.plateTitle.h + V.plateSub.h + 7);
    // 顶栏：常规跟招牌（图内顶缘 y=134），必须避开胶囊底 + `safeGap`；第二行 = `MENU_TOPBAR_ROW2_DY` 下移。
    const btTop = r(a.H - place.topbarTop);
    const settingsHit = mkBox(MENU_TOPBAR_X.settings, btTop - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN);
    const mailHit = mkBox(MENU_TOPBAR_X.mail, btTop - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN);
    const rankBox = mkBox(MENU_TOPBAR_X.rank,
        btTop - TOUCH_MIN - MENU_TOPBAR_ROW2_DY, TOUCH_MIN, TOUCH_MIN);
    const skinsHit = mkBox(MENU_TOPBAR_X.skins,
        btTop - TOUCH_MIN - MENU_TOPBAR_ROW2_DY, TOUCH_MIN, TOUCH_MIN);
    // `[WXG-T-1334]` 咪豆主界面场景框 / 气泡框（图内 y-down → 设计 y-up）。
    const catSpec = SHOP_CAT_SCENE_BOXES.menu;
    const catBox = mkBox(catSpec.x, up(catSpec.yDown, catSpec.h), catSpec.w, catSpec.h);
    const catBubbleSpec = SHOP_CAT_SCENE_BOXES.menuBubble;
    const catBubbleBox = mkBox(catBubbleSpec.x, up(catBubbleSpec.yDown, catBubbleSpec.h), catBubbleSpec.w, catBubbleSpec.h);
    return {
        // v2 腿不画柜体/窗框：`caseBox` / `bossBox` / `badgeBox` 只服务 v1 消费点与 `open-levels` 热区。
        caseBox: mkBox(V.clip.x, clipBox.y, V.clip.w, V.clip.h),
        bossBox: showcaseArtBox,
        clipBox,
        badgeBox: mkBox(V.art.x, up(V.art.y, V.art.h), 0, 0),
        plateBox,
        plateCx: V.plateTitle.x + V.plateTitle.w / 2,
        plateLine1Cy: r(a.H - topPad - (V.plateTitle.y + V.plateTitle.h / 2)),
        plateLine2Cy: r(a.H - topPad - (V.plateSub.y + V.plateSub.h / 2)),
        plateSingleCy: r(a.H - topPad - (V.plateTitle.y + V.plateTitle.h / 2)),
        sealBox,
        // `[WXG-T-1033]` debug框（= `showcaseFrameBox` 同式单源）：底 = 台面接触线（原名义框
        // 中心 374.5 与豆面/托盘 378.5 差 4px，且 325×314 远小于豆面 390×374 ⇒ 点豆面边缘
        // 落空、debug 页热区框与豆面 visibly 错位）。
        showcaseFrameBox: mkBox(
            clipBox.x + clipBox.w / 2 - (clipBox.y + clipBox.h - showcaseArtBox.y) / 2 - MENU_MOUNT.press.outset,
            showcaseArtBox.y,
            clipBox.y + clipBox.h - showcaseArtBox.y + MENU_MOUNT.press.outset * 2,
            Math.min(
                clipBox.y + clipBox.h - showcaseArtBox.y + MENU_MOUNT.press.outset * 2,
                clipBox.y + clipBox.h - showcaseArtBox.y,
            ),
        ),
        signBox, ctaBox, ctaHit,
        demoBox, demoHit: demoBox,
        galleryBox, galleryHit: galleryBox,
        dailyBox, dailyHit: dailyBox,
        announcementsBox, announcementsHit: announcementsBox,
        rankBox, rankHit: rankBox,
        arrowL, arrowLHit, arrowR, arrowRHit,
        barBox: mkBox(V.bar.x, up(V.bar.y, V.bar.h), V.bar.w, V.bar.h),
        settingsHit, skinsHit, mailHit,
        showcaseArtBox,
        topbarCy: settingsHit.y + TOUCH_MIN / 2,
        doneCy: showcaseArtBox.y + showcaseArtBox.h / 2,
        catBox,
        catBubbleBox,
    };
}

/** 锚定主菜单热区版面（与绘制共读 {@link anchoredGeo} ⇒ 「画 A 位、按 B 位」结构性不可能）。
 * 记忆化在宿主的默认档缓存（{@link _layoutsByAnchors} 语义）⇒ 本函数是纯构造。 */
export function menuLayoutAnchored(a: MenuAnchors): MetaLayout {
    const g = anchoredGeo(a);
    const built: MetaLayout = {
        buttons: [
            // `[WXG-T-281]` 白卡退役：点 Boss 图进选关 ⇒ 图位 = `open-levels` 热区（与绘制同一对象）。
            // `[WXG-T-1033]` 热区改 **debug框**（`showcaseFrameBox`）= 豆面实际绘制区同源
            // （⛔ 名义 `bossBox` 325×314@374.5 —— 与豆面 390×374@378.5 错位 4px、四边不盖）。
            { id: 'open-levels', box: g.showcaseFrameBox },
            { id: 'open-rank', box: g.rankHit },
            { id: 'start', box: g.ctaHit },
            // `[WXG-T-993]` EP15 演示入口（CTA 左侧同底纸钮；无可用演示时点按零事件归 shell）。
            { id: 'bot-demo', box: g.demoHit },
            { id: 'open-gallery', box: g.galleryHit },
            // `[WXG-T-1190]` 每日入口（展厅正上方叠放；点按归 shell 开 `daily` 弹窗）。
            { id: 'open-daily', box: g.dailyHit },
            // `[WXG-T-1265]` 公告入口（看演示正上方叠放；可见性闸门 = `announcementsVisible`，隐藏态零事件归 shell）。
            { id: 'open-announcements', box: g.announcementsHit },
            { id: 'open-settings', box: g.settingsHit },
            // `[WXG-T-365]` 装扮馆入口上提顶栏中档（提案 P4-甲）；设置弹窗行5 左格同时回到既有换肤循环动作。
            { id: 'open-skins', box: g.skinsHit },
            // 2026-10-22 用户裁：签到入口回归（信封实装，点开既有 `signin` 弹窗）。
            // 用户同批拍板：**已领当日仍可打开**看进度 ⇒ 热区常驻、不做 canClaim 门控。
            { id: 'open-signin', box: g.mailHit },
            { id: 'carousel-prev', box: g.arrowLHit },
            { id: 'carousel-next', box: g.arrowRHit },
            // `[WXG-T-1335 P3-C4]` 主菜单咪豆热区（与 12 钮零重叠；点按归 shell `cat-pet` 摸猫）。
            { id: 'cat-pet', box: g.catBox },
        ],
        signinCells: [],
    };
    return built;
}
