/**
 * MetaView 版式与几何（WXG-T-420 T7 切出）：**绘制与 `hitTestMeta` 共读同一张缓存表** ⇒ 热区
 * 与画面恒同源（§20-4）。
 *
 * overlay 选择走 `LAYOUT_BUILDERS` **表查**（⛔ 不再串判导航态）⇒ 本文件不带 §20-3 违例；
 * 缓存分两档：默认行数 = 按 anchors 引用（WeakMap，逐机主菜单）；变参行数只服务 K-6 同帧差分腿。
 * `[WXG-T-1402 · Wave F3a]` 锚定菜单几何与二级弹窗版面已切出至 `./meta-layout/`（宿主只保留
 * 基础板框 / 内容带单源 / 签到与表查总装；全部导出符号经显式转发 100% 向后兼容）。
 */

import { DESIGN_H, DESIGN_W, dialogShiftY, liveDesignHeight } from '../config/tuning/layout.js';
import { LEVEL_DETAIL_CONTENT_BAND, LEVEL_DETAIL_GEO } from '../config/tuning/level-detail.js';
import { LEVEL_SELECT_GEO } from '../config/tuning/level-select.js';
import { WALL_COLS, WALL_ROWS, type MenuAnchors } from '../config/tuning/menu-wall.js';

// `[WXG-T-1220 §3.2-1]` 菜单弹窗底板 / 叉 / 钮行几何单源（纯几何件，tuning 层无 view 依赖 ⇒ L6 无环）。
import { computeDialogLayout } from '../config/tuning/dialog.js';
import { settingsContentHeight, settingsContentViewport, isSettingsAction, isToggleAction, settingsToggleHitBox } from './settings-content.js';
import { SIGNIN_CALENDAR_GEO, dailyPrepCardBoxes, dailyPrepChestBox, signinCellLayout } from './signin-content.js';
import { skinsTabBoxes } from './skins-geometry.js';
import type { Box, GalleryModalTab, MetaButton, MetaLayout, MetaOverlay, SigninModalTab, SkinConfirmMode, SkinsTabKind } from './meta-types.js';
// `[WXG-T-1402]` 两个正交子片（⛔ 反引宿主 / ⛔ 同级互引；宿主只聚合、不回注）。
import { DEFAULT_MENU_ANCHORS, menuLayoutAnchored } from './meta-layout/menu-anchored.js';
import { announcementsLayout, dailyLayout, dismissBand, galleryCardLayout, galleryLayout, galleryStyleViewport, LAYOUT_KEY_SPAN, layoutCacheKey, levelDetailLayout, noticeAlertLayout, posterPreviewLayout, resetConfirmLayout, resumeConfirmLayout, settingsLayout, skinConfirmLayout, staminaEmptyLayout } from './meta-layout/secondary-overlays.js';
import { skinsLayout } from './meta-layout/skins-layout.js';
// `[WXG-T-1402 §3.2]` 既有导出全集显式转发（调用方 / 测试 import 路径零改动）。
export { DEFAULT_MENU_ANCHORS, anchoredGeo, shopCatMenuHitBox } from './meta-layout/menu-anchored.js';
export type { AnchoredMenuGeo } from './meta-layout/menu-anchored.js';
export { galleryStyleScrollLimit, galleryStyleViewport, LAYOUT_KEY_SPAN, layoutCacheKey } from './meta-layout/secondary-overlays.js';

export function box(x: number, y: number, w: number, h: number): Box {
    return { x, y, w, h };
}

/**
 * 盒命中。`pad` = 外扩容差（`[WXG-T-443]` 抬起容差用；默认 0 = 旧口径逐字不变）。
 * ⚠ 只给「已登记的钮」做放松，⛔ 不要拿 `pad > 0` 去铺热区表（相邻钮会互相抢）。
 */
export function inBox(b: Box, x: number, y: number, pad = 0): boolean {
    return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
}

// ─────────────────────────────────────────────────────────── cached layouts

/**
 * 默认档版面缓存 = `WeakMap<anchors, Map<overlay, layout>>`（WXG-T-420 T7 收敛）：
 * 主菜单本就按 anchors 缓存，其余 overlay 版面与 anchors 无关 ⇒ 统一一张表，
 * ⛔ 不再按导航态分支选缓存（§20-3）。shell 恒存同一个 anchors ⇒ 每帧命中同一对象
 * （`pressed` 引用比对与热路径零分配依赖此身份）。
 */
let _layoutsByAnchors = new WeakMap<MenuAnchors, Map<MetaOverlay, Map<number, MetaLayout>>>();
let _layoutsByAnchorsNoDebug = new WeakMap<MenuAnchors, Map<MetaOverlay, Map<number, MetaLayout>>>();
/**
 * **变参布局缓存**（仅供 {@link MetaViewVariant} 的 K-6 差分腿使用）。二级 `Map<overlay, Map<rows, layout>>`
 * ⇒ 非默认档也**只算一次**；键为枚举串与 `number` ⇒ 查表**零字符串拼接分配**（每帧路径走默认档一级缓存）。
 * ⛔ 生产链路不传 variant ⇒ 本缓存恒空。
 */
const _layoutsByRows = new Map<MetaOverlay, Map<number, MetaLayout>>();
let _cachedDesignH = -1;

function syncDesignHeightCache(): void {
    const h = liveDesignHeight();
    if (_cachedDesignH === h) return;
    _cachedDesignH = h;
    _overlayPlate = null;
    _settingsViewportBox = null;
    _detailBand = null;
    _levelsBand = null;
    _settingsScrollLimit = -1;
    _settingsScrollLimitNoDebug = -1;
    _layoutsByAnchors = new WeakMap<MenuAnchors, Map<MetaOverlay, Map<number, MetaLayout>>>();
    _layoutsByAnchorsNoDebug = new WeakMap<MenuAnchors, Map<MetaOverlay, Map<number, MetaLayout>>>();
    _layoutsByRows.clear();
}

/**
 * 弹窗纸面板宽高（`skins` 与 `skin-confirm` 共用；`settings` 自 v1.9 起改用
 * {@link levelDetailPlate} 木牌；`levels` 自 ADR-0032 D5 起是**整页**，不走纸面板）。
 */
const OVERLAY_W = 600;
const OVERLAY_H = 720;

/**
 * 弹窗纸面板底板（`signin` / `settings` 同一块）。按当前 `liveDesignHeight()` 缓用（A4）：
 * `setLiveDesignHeight` 变化时自动失效重建，避免横竖切换或测试切换高度后沿用旧坐标。
 */
let _overlayPlate: Box | null = null;
export function overlayPlate(): Box {
    syncDesignHeightCache();
    if (_overlayPlate === null) {
        _overlayPlate = box(
            (DESIGN_W - OVERLAY_W) / 2,
            (DESIGN_H - OVERLAY_H) / 2 + dialogShiftY(),
            OVERLAY_W,
            OVERLAY_H,
        );
    }
    return _overlayPlate;
}

/**
 * 七日签到**木牌**（短背景框 549×586，逐机垂直居中 + `dialogShiftY()`）：
 * `[WXG-T-1220 §3.2-1/5]` 改返 `computeDialogLayout('medium', 2, true).plate`（同参同引用，
 * 缓存由 dialog 布局层按 `liveDesignHeight()` 托管）；内容带锚仍单源 {@link SIGNIN_GEO}。
 * 与 {@link overlayPlate} 分开：签到不用 600×720 纸面板。
 */
export function signinPlate(): Box {
    return computeDialogLayout('medium', 2, true).plate as Box;
}

/**
 * `[WXG-T-602]` 关卡详情基准木牌（581×1044）——`[WXG-T-1220 §3.2-1]` 起为**严格居中**单源：
 * `computeDialogLayout('tall', 0, true).plate`（同参同引用，缓存由 dialog 布局层按
 * `liveDesignHeight()` 托管）；设置 / 装扮馆 / 选关仍共用同一块底板。
 */
export function levelDetailPlate(): Box {
    return computeDialogLayout('tall', 0, true).plate;
}

/**
 * `[WXG-T-1220 §3.2-2]` 关卡详情内容带（绘制 / 命中 / 测试同引用的缓存单源，锚定 tall 模版
 * `content`）：数值推导全部在 `LEVEL_DETAIL_CONTENT_BAND`（tuning）；逐机 `dialogShiftY`
 * 随 `content` 自带 ⇒ 消费侧不再叠 shift。
 */
export interface DetailBand {
    readonly cx: number; readonly top: number; readonly bottom: number;
    readonly subtitleCy: number;
    readonly showcaseX: number; readonly showcaseY: number; readonly showcaseW: number; readonly showcaseH: number;
    readonly trayY: number; readonly captionCy: number; readonly starsTop: number;
    readonly infoCy: number; readonly tipCy: number;
    readonly startX: number; readonly startY: number;
}
let _detailBand: DetailBand | null = null;
export function levelDetailBand(): DetailBand {
    syncDesignHeightCache();
    if (_detailBand === null) {
        const c = computeDialogLayout('tall', 0, true).content;
        const b = LEVEL_DETAIL_CONTENT_BAND;
        const cx = c.x + c.w / 2;
        const top = c.y + c.h;
        const subtitleCy = top - b.subtitleTop;
        const showcaseY = subtitleCy - b.subtitleHalf - b.showcaseGapTop - b.showcaseH;
        _detailBand = Object.freeze({
            cx, top, bottom: c.y,
            subtitleCy,
            showcaseX: cx - LEVEL_DETAIL_GEO.showcase.w / 2,
            showcaseY,
            showcaseW: LEVEL_DETAIL_GEO.showcase.w,
            showcaseH: b.showcaseH,
            trayY: showcaseY + b.thumbRise,
            captionCy: showcaseY + b.captionRise,
            starsTop: showcaseY + b.starsRise,
            infoCy: showcaseY + b.infoRise,
            tipCy: showcaseY + b.tipRise,
            startX: cx - LEVEL_DETAIL_GEO.start.w / 2,
            startY: c.y + b.startShiftY,
        });
    }
    return _detailBand;
}

/**
 * `[2026-12-26 · 位置方案 A + 方案 Y]` 选关内容带（同引用单源）：
 * 头部行与关卡详情副标题严格同高（`headerCy = c.y + c.h - 22 = 971`，胶囊底缘 950）；
 * 九宫格背板 `536×656` 紧贴胶囊下方 `24px`（`trayTop = 926`, `trayY = 270`），
 * 格墙相对背板内缩（上下各 20 / 左右各 16）。
 */
export interface LevelsBand {
    readonly cx: number; readonly headerCy: number; readonly progressX: number;
    readonly trayX: number; readonly trayY: number; readonly trayW: number; readonly trayH: number;
    readonly gridLeft: number; readonly gridTopUp: number;
}
let _levelsBand: LevelsBand | null = null;
export function levelsBand(): LevelsBand {
    syncDesignHeightCache();
    if (_levelsBand === null) {
        const c = computeDialogLayout('tall', 0, true).content;
        const tr = LEVEL_SELECT_GEO.tray;
        const g = LEVEL_SELECT_GEO.grid;
        const cx = c.x + c.w / 2;
        const headerCy = c.y + c.h - 22;
        const trayTop = headerCy - 21 - 24;
        const trayY = trayTop - tr.h;
        _levelsBand = Object.freeze({
            cx,
            headerCy,
            progressX: c.x + c.w - 8,
            trayX: cx - tr.w / 2,
            trayY,
            trayW: tr.w,
            trayH: tr.h,
            gridLeft: cx - (WALL_COLS * g.pitchX) / 2,
            gridTopUp: trayTop - 20,
        });
    }
    return _levelsBand;
}

/** `[WXG-T-935]` 设置可视窗（缓存）—— 绘制 / 命中 / 拖拽同读一个 Box 身份，热路径零分配。 */
let _settingsViewportBox: Box | null = null;
export function settingsViewport(): Box {
    syncDesignHeightCache();
    if (_settingsViewportBox === null) _settingsViewportBox = settingsContentViewport();
    return _settingsViewportBox;
}

/** `[WXG-T-935]` 设置最大滚动量（缓存；内容不超窗 ⇒ 0）。 */
let _settingsScrollLimit = -1;
let _settingsScrollLimitNoDebug = -1;
export function settingsScrollLimit(includeDebug = true): number {
    syncDesignHeightCache();
    if (includeDebug) {
        if (_settingsScrollLimit < 0) {
            _settingsScrollLimit = Math.max(0, settingsContentHeight(true) - settingsViewport().h);
        }
        return _settingsScrollLimit;
    }
    if (_settingsScrollLimitNoDebug < 0) {
        _settingsScrollLimitNoDebug = Math.max(0, settingsContentHeight(false) - settingsViewport().h);
    }
    return _settingsScrollLimitNoDebug;
}

/**
 * `[WXG-T-605]` 选关弹窗：**沿用关卡详情木牌**（581×1044、标题槽、右上 38² 凹槽 ✕），
 * 只把中间橱窗换成 3×3 格墙。`[WXG-T-1220 §3.2-3]` 起格墙 / 头部行锚定 tall 模版
 * `content`（`levelsBand()` 单源）；关闭 = 模版 `closeHit` ✕ / 点木牌外四带，
 * **撤除**稿面底部 301×105 烘焙「关闭」钮及其热区。
 */
function levelsLayout(rows: number): MetaLayout {
    const g = LEVEL_SELECT_GEO.grid;
    const band = levelsBand();
    const dlg = computeDialogLayout('tall', 0, true);
    const plate = dlg.plate;
    const capacity = WALL_COLS * Math.min(rows, 3);
    const buttons: MetaButton[] = [];
    for (let slot = 0; slot < capacity; slot++) {
        const row = (slot / WALL_COLS) | 0;
        const col = slot % WALL_COLS;
        buttons.push({
            id: 'pick-level',
            slot,
            // `[WXG-T-607]` 格 158×181 / 列 pitch 158 / 行 pitch 194；锚 = 背板内缩（band）。
            box: box(
                band.gridLeft + col * g.pitchX,
                band.gridTopUp - g.cellH - row * g.pitchY,
                g.cellW,
                g.cellH,
            ),
        });
    }
    // 右上 ✕：与模版 `closeHit` 同引用（88²，绘制与命中同源 §20-4）；底部烘焙关闭钮已撤
    // ⇒ `close-levels` 唯一出口。
    buttons.push({ id: 'close-levels', box: dlg.closeHit as Box });
    // 点木牌外空白 = 关闭：四条贴边带（⛔ 全屏钮会吞掉牌内空白点击）。
    buttons.push(...dismissBand(plate, 'dismiss-levels'));
    return { buttons, signinCells: [] };
}

function signinLayout(tab?: SigninModalTab, canSwap = false, swapMask = 7): MetaLayout {
    // `[WXG-T-1334 §3.5]` 向后兼容门：未传页签投影 ⇒ 逐字既有 medium 单页（ui-golden / 既有测试零变动）。
    if (tab === undefined) {
        const dlg = computeDialogLayout('medium', 1, true);
        return {
            buttons: [
                { id: 'claim', box: dlg.buttons[0]!.hit as Box },
                { id: 'close-signin', box: dlg.closeHit as Box },
                ...dismissBand(dlg.plate, 'dismiss-signin'),
            ],
            signinCells: signinCellLayout(dlg.content as Box),
        };
    }
    // 双页签态均用 tall 模版（顶缘同为 993 ⇒ 页签零跳动）；页签盒复用 `skinsTabBoxes(content)`。
    if (tab === 'daily-prep') {
        const dlg = computeDialogLayout('tall', 0, true);
        const content = dlg.content as Box;
        const tabBoxes = skinsTabBoxes(content);
        const cards = dailyPrepCardBoxes(content);
        const chest = dailyPrepChestBox(content);
        const buttons: MetaButton[] = [
            { id: 'signin-tab-calendar', box: tabBoxes[0] },
            { id: 'signin-tab-prep', box: tabBoxes[1] },
        ];
        for (let i = 0; i < cards.length; i += 1) {
            buttons.push({ id: 'daily-prep-claim', slot: i, box: cards[i]!.claimHit });
        }
        // `canSwapTaskAd === false` ⇒ 零注册 `daily-prep-swap` （⛔ 幽灵热区）；绘制侧同口径。
        // `swapMask` 位 i = 槽 i 可换（`meta-view` 按「未领且未完成」逐任务派生；缺省 7 = 旧调用三槽全开）。
        if (canSwap) {
            const mask = clampSwapMask(swapMask);
            for (let i = 0; i < cards.length; i += 1) {
                if ((mask & (1 << i)) === 0) continue;
                buttons.push({ id: 'daily-prep-swap', slot: i, box: cards[i]!.swapHit });
            }
        }
        buttons.push(
            { id: 'daily-prep-chest', box: chest.chestHit },
            { id: 'close-signin', box: dlg.closeHit as Box },
            ...dismissBand(dlg.plate, 'dismiss-signin'),
        );
        return { buttons, signinCells: [] };
    }
    const dlg = computeDialogLayout('tall', 1, true);
    const content = dlg.content as Box;
    const tabBoxes = skinsTabBoxes(content);
    return {
        buttons: [
            { id: 'signin-tab-calendar', box: tabBoxes[0] },
            { id: 'signin-tab-prep', box: tabBoxes[1] },
            { id: 'claim', box: dlg.buttons[0]!.hit as Box },
            { id: 'close-signin', box: dlg.closeHit as Box },
            ...dismissBand(dlg.plate, 'dismiss-signin'),
        ],
        signinCells: signinCellLayout(content, SIGNIN_CALENDAR_GEO.rowTopDown),
    };
}

/** 换任务槽位位掩码（bit i = 槽 i 允许换；规范化到 0..7）。 */
function clampSwapMask(mask: number): number {
    if (!(mask > 0)) return 0;
    return Math.floor(mask) & 7;
}

/**
 * overlay → 版面构造器（**表查**，⛔ 不串判导航态）。签名统一吃 `(rows, a)`：
 * 只有 `none`（逐机主菜单）读 `a`、只有 `levels` 读 `rows`，其余页面 = 常量版面 ⇒ 忽略入参
 * （行为与表化前的 `buildLayout` 逐字一致）。
 */
const LAYOUT_BUILDERS: Record<MetaOverlay, (
    rows: number,
    a: MenuAnchors,
    includeDebug: boolean,
    skinConfirmMode: SkinConfirmMode,
    skinsTab: SkinsTabKind,
    skinsPage: number,
    signinTab: SigninModalTab | undefined,
    dailyPrepCanSwap: boolean,
    galleryTab: GalleryModalTab | undefined,
    stampsPage: number,
    stampsTotalCount: number,
    dailyPrepSwapMask: number,
    powerupUpgradeEnabled: boolean,
    detailLoadoutEnabled: boolean,
) => MetaLayout> = {
    none: (_rows, a) => menuLayoutAnchored(a),
    signin: (_rows, _a, _dbg, _mode, _tab, _page, signinTab, dailyPrepCanSwap, _galleryTab, _stampsPage, _stampsTotal, dailyPrepSwapMask) => signinLayout(signinTab, dailyPrepCanSwap, dailyPrepSwapMask),
    settings: (_rows, _a, includeDebug) => settingsLayout(includeDebug),
    levels: (rows) => levelsLayout(rows),
    skins: (_rows, _a, _dbg, _mode, tab, page, _sTab, _swap, _gTab, _sPage, _sTotal, _swapMask, powerupUpgradeEnabled) => skinsLayout(tab, page, powerupUpgradeEnabled),
    'skin-confirm': (_rows, _a, _includeDebug, skinConfirmMode) => skinConfirmLayout(skinConfirmMode),
    'level-detail': (_rows, _a, _dbg, _mode, _tab, _page, _sTab, _swap, _gTab, _sPage, _sTotal, _swapMask, _pu, detailLoadoutEnabled) => levelDetailLayout(levelDetailBand(), detailLoadoutEnabled),
    'stamina-empty': () => staminaEmptyLayout(),
    gallery: (_rows, _a, _dbg, _mode, _tab, _page, _sTab, _swap, galleryTab, stampsPage, stampsTotalCount) => galleryLayout(galleryTab, stampsPage, stampsTotalCount),
    'gallery-card': () => galleryCardLayout(),
    'poster-preview': () => posterPreviewLayout(),
    daily: () => dailyLayout(),
    // `[WXG-T-1265]` 公告 / 通用提示弹窗（tall / short 单钮 + ✕ + 牌外）。
    announcements: () => announcementsLayout(),
    'notice-alert': () => noticeAlertLayout(),
    'resume-confirm': () => resumeConfirmLayout(), 'reset-confirm': () => resetConfirmLayout(),
};

/**
 * Cached layout for one overlay. `rows` 只服务同帧差分腿（生产不传 ⇒ 走默认档一张表）。
 * `[WXG-T-280]` 主菜单 = **锚定档唯一**：第十四批静态档版面与 `topbarTop` 逐机缓存已整体退场；
 * WXG-T-420 T7 起默认档全 overlay 同走 {@link _layoutsByAnchors}（其余版面不吃逐机参 ⇒ 恒命中同一 Map）。
 * `[WXG-T-1220 §3.2-6]` `skinConfirmMode` = 装扮确认弹窗档位（仅 `skin-confirm` 版面读，其余
 * 版面不吃本参）⇒ 入缓存键（⛔ 串判 overlay，§20-3）；默认 `'buy'` 保旧调用零破坏。
 */
export function metaLayout(
    overlay: MetaOverlay,
    rows: number = WALL_ROWS,
    anchors?: MenuAnchors,
    includeDebug = true,
    skinConfirmMode: SkinConfirmMode = 'buy',
    skinsTab: SkinsTabKind = 'bead-style',
    skinsPage = 0,
    signinTab?: SigninModalTab,
    dailyPrepCanSwap = false,
    galleryTab?: GalleryModalTab,
    stampsPage = 0,
    stampsTotalCount = 16,
    dailyPrepSwapMask = 7,
    powerupUpgradeEnabled = false,
    detailLoadoutEnabled = false,
): MetaLayout {
    syncDesignHeightCache();
    // 锚定档（shell 实链路传逐机 anchors；直调缺省 ⇒ 模块级兜底档，⛔ 不存在第二套菜单几何）。
    const a = anchors ?? DEFAULT_MENU_ANCHORS;
    const cacheKey = layoutCacheKey(
        skinConfirmMode, skinsTab, skinsPage,
        signinTab, dailyPrepCanSwap, dailyPrepSwapMask, galleryTab, stampsPage, stampsTotalCount,
        powerupUpgradeEnabled, detailLoadoutEnabled,
    );
    if (rows === WALL_ROWS) {
        const cache = includeDebug ? _layoutsByAnchors : _layoutsByAnchorsNoDebug;
        let byOverlay = cache.get(a);
        if (byOverlay === undefined) {
            byOverlay = new Map<MetaOverlay, Map<number, MetaLayout>>();
            cache.set(a, byOverlay);
        }
        let byMode = byOverlay.get(overlay);
        if (byMode === undefined) {
            byMode = new Map<number, MetaLayout>();
            byOverlay.set(overlay, byMode);
        }
        let layout = byMode.get(cacheKey);
        if (layout === undefined) {
            layout = LAYOUT_BUILDERS[overlay](
                rows, a, includeDebug, skinConfirmMode, skinsTab, skinsPage,
                signinTab, dailyPrepCanSwap, galleryTab, stampsPage, stampsTotalCount, dailyPrepSwapMask,
                powerupUpgradeEnabled, detailLoadoutEnabled,
            );
            byMode.set(cacheKey, layout);
        }
        return layout;
    }
    // 变参行数腿：与表化前同口径——不读逐机 anchors（恒 `DEFAULT_MENU_ANCHORS`）、按 overlay 二级缓存。
    // 键 = 复合数值键（rows × 全维度 cacheKey；⛔ 字符串拼接）。
    const rowKey = rows * LAYOUT_KEY_SPAN + cacheKey;
    let byRows = _layoutsByRows.get(overlay);
    if (byRows === undefined) {
        byRows = new Map<number, MetaLayout>();
        _layoutsByRows.set(overlay, byRows);
    }
    const cached = includeDebug ? byRows.get(rowKey) : undefined;
    if (cached !== undefined) return cached;
    const layout = LAYOUT_BUILDERS[overlay](
        rows, DEFAULT_MENU_ANCHORS, includeDebug, skinConfirmMode, skinsTab, skinsPage,
        signinTab, dailyPrepCanSwap, galleryTab, stampsPage, stampsTotalCount, dailyPrepSwapMask,
        powerupUpgradeEnabled, detailLoadoutEnabled,
    );
    if (includeDebug) byRows.set(rowKey, layout);
    return layout;
}

/**
 * Resolve a tap on the current screen; `null` when nothing is hit. 返回按钮（携 levelIndex）。
 * ⚠ 恒按**默认陈列行数**查表（`WALL_ROWS`）⇒ 与 `buildMetaView` 的默认腿同源；若未来真要启用
 * 变参行数，必须同批改本函数的 rows 入参口径（否则「画 2 行、按 3 行命中」= 热区漂移）。
 * ⚠ `anchors` 必须与 `buildMetaView` 画的**同一对象**（同读 `MetaViewData.anchors`）⇒
 * 否则菜单钮逐机错位；两者均缺省时同落 {@link DEFAULT_MENU_ANCHORS} ⇒ 仍同源。
 * `[WXG-T-935]` `settingsScroll` = 设置可视窗的已滚量（缺省 0 ⇒ 旧调用方逐字不变）。
 * `[WXG-T-1220 §3.2-6]` `skinConfirmMode` = 装扮确认档位（与 `buildMetaView` 传同一值 ⇒ 画与撞同源）。
 */
/**
 * `[WXG-T-935]` `overlay → 内容可视窗` 表（⛔ `overlay ===` 串判；control-manifest §20-3）。
 * 只有 `settings` 有可滚内容窗，其余 overlay 查不到 ⇒ `null`。
 */
const CONTENT_VIEWPORT: Partial<Record<MetaOverlay, () => Box>> = {
    settings: settingsViewport,
};

const STYLE_VIEWPORT: Partial<Record<MetaOverlay, () => Box>> = {
    'gallery-card': galleryStyleViewport,
};

export function hitTestMeta(
    overlay: MetaOverlay,
    x: number,
    y: number,
    anchors?: MenuAnchors,
    settingsScroll = 0,
    includeDebug = true,
    skinConfirmMode: SkinConfirmMode = 'buy',
    skinsTab: SkinsTabKind = 'bead-style',
    skinsPage = 0,
    signinTab?: SigninModalTab,
    dailyPrepCanSwap = false,
    galleryTab?: GalleryModalTab,
    stampsPage = 0,
    stampsTotalCount = 16,
    dailyPrepSwapMask = 7,
    powerupUpgradeEnabled = false,
    galleryStyleScrollX = 0,
    detailLoadoutEnabled = false,
): MetaButton | null {
    const buttons = metaLayout(
        overlay, WALL_ROWS, anchors, includeDebug, skinConfirmMode, skinsTab, skinsPage,
        signinTab, dailyPrepCanSwap, galleryTab, stampsPage, stampsTotalCount, dailyPrepSwapMask,
        powerupUpgradeEnabled, detailLoadoutEnabled,
    ).buttons;
    // `[WXG-T-935]` 设置内容 = 中间可视窗内的滚动列表：命中点先换算回内容坐标（−scroll，与绘制 +scroll 互逆），
    // 且必须落在窗内；返回 / 在线导入固定不滚（窗外的点照旧按原位判）。
    const viewportOf = CONTENT_VIEWPORT[overlay];
    const viewport = viewportOf ? viewportOf() : null;
    const inViewport = viewport !== null && y >= viewport.y && y <= viewport.y + viewport.h;
    const styleVpOf = STYLE_VIEWPORT[overlay];
    const styleVp = styleVpOf ? styleVpOf() : null;
    const inStyleVp = styleVp !== null && inBox(styleVp, x, y);
    for (const b of buttons) {
        if (b.id === 'gallery-select-style' && styleVp !== null) {
            if (!inStyleVp) continue;
            if (inBox(b.box, x + galleryStyleScrollX, y)) return b;
            continue;
        }
        if (viewport !== null && isSettingsAction(b.id)) {
            if (!inViewport) continue;
            // `[WXG-T-943]` 有开关的行整行不可点 ⇒ 只有开关热区命中；循环行仍整行命中。
            if (isToggleAction(b.id)) {
                if (inBox(settingsToggleHitBox(b.box), x, y - settingsScroll)) return b;
                continue;
            }
            if (inBox(b.box, x, y - settingsScroll)) return b;
            continue;
        }
        if (inBox(b.box, x, y)) return b;
    }
    return null;
}

// ─────────────────────────────────────────────────────────────── rendering
