/**
 * MetaView 版式与几何（WXG-T-420 T7 切出）：**绘制与 `hitTestMeta` 共读同一张缓存表** ⇒ 热区
 * 与画面恒同源（§20-4）。
 *
 * overlay 选择走 `LAYOUT_BUILDERS` **表查**（⛔ 不再串判导航态）⇒ 本文件不带 §20-3 违例；
 * 缓存分两档：默认行数 = 按 anchors 引用（WeakMap，逐机主菜单）；变参行数只服务 K-6 同帧差分腿。
 */

import { ANNOUNCEMENTS_MENU_BTN, DAILY_MENU_BTN, DESIGN_H, DESIGN_W, GALLERY_GEO, GALLERY_MENU_BTN, LEVEL_DETAIL_CONTENT_BAND, LEVEL_DETAIL_GEO, LEVEL_SELECT_GEO, MENU_MOUNT, MENU_TOPBAR_ROW2_DY, MENU_TOPBAR_X, MENU_V2, SHOP_CAT_SCENE_BOXES, TOUCH_MIN, WALL_COLS, WALL_ROWS, dialogShiftY, liveDesignHeight, menuAnchors, menuBackdropTopPad, menuPlacementFromAnchors, type MenuAnchors } from '../config/tuning.js';
// `[WXG-T-1220 §3.2-1]` 菜单弹窗底板 / 叉 / 钮行几何单源（纯几何件，tuning 层无 view 依赖 ⇒ L6 无环）。
import { computeDialogLayout, type DialogBox, type DialogButtonCount } from '../config/tuning/dialog.js';
import { settingsContentButtons, settingsContentHeight, settingsContentViewport, isSettingsAction, isToggleAction, settingsToggleHitBox } from './settings-content.js';
import { SIGNIN_CALENDAR_GEO, dailyPrepCardBoxes, dailyPrepChestBox, signinCellLayout } from './signin-content.js';
import { SKINS_PAGE_SIZE, skins3TabBoxes, skins4TabBoxes, skinsPagerBoxes, skinsTabBoxes, skinsTotalPages, skinCardBoxesFor } from './skins-geometry.js';
import { GALLERY_TAB_OFFSET, stampsPagerBoxes, stampsTotalPages } from './gallery-view.js';
import type { Box, GalleryModalTab, MetaAction, MetaButton, MetaLayout, MetaOverlay, SigninModalTab, SkinConfirmMode, SkinsTabKind } from './meta-types.js';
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
 * `[WXG-T-1220 §3.2-3]` 选关内容带（同引用单源）：头部行（大关名/星进度）置 content 顶
 * （中心 = 顶缘 − 32，带占 64）；九宫格背板 `506×597` 居中于下方余域
 * （`597 + 64 = 661 ≤ 794`），格墙沿用稿面相对背板内缩（顶 13 / 左右各 16）。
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
        const bandTop = c.y + c.h - 64; // 头部带高 64（spec §3.2-3：597 + 64 ≤ 794）
        const trayY = c.y + (bandTop - c.y - tr.h) / 2;
        _levelsBand = Object.freeze({
            cx,
            headerCy: c.y + c.h - 32,
            progressX: c.x + c.w - 40,
            trayX: cx - tr.w / 2,
            trayY,
            trayW: tr.w,
            trayH: tr.h,
            gridLeft: cx - (WALL_COLS * g.pitchX) / 2,
            gridTopUp: trayY + tr.h - 13,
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

function settingsLayout(includeDebug = true): MetaLayout {
    // `[WXG-T-1220 §3.2-1/4]` 底板 / 可视窗 / ✕ / 牌外四带全读 tall 模版单源（严格居中 581×1044）；
    // ✕ 热区 = `closeHit`（88²），绘制与命中同引用（§20-4）。
    const dlg = computeDialogLayout('tall', 0, true);
    const plate = dlg.plate;
    // UI-30 / `[WXG-T-935]`：内容块单源（`view/settings-content.ts`）= 12 行 cell 列表，从
    // 可视窗（`content` 顶留呼吸 / 底扣页脚）上缘往下排；滚动腿见 `settingsScrollLimit`。
    const buttons: MetaButton[] = settingsContentButtons(includeDebug);
    // 底部「返回」已删（Figma 设置页 2026-11-14）；关闭 = 右上 ✕ / 点木牌外。
    // 在线导入（WXG-T-179 调试入口）：仅宿主配了服务地址时绘制（钮始终可命中，shell 在未启用时空响）。
    buttons.push({
        id: 'studio-import',
        box: box(plate.x + plate.w - 40 - 130, plate.y + 50, 130, TOUCH_MIN),
    });
    // `[WXG-T-936]` 右上角 ✕：与模版 `closeHit` 同引用（88² 最小触控档）。
    buttons.push({ id: 'close-settings', box: dlg.closeHit as Box });
    // 点木牌外空白 = 关闭：四条贴边带（⛔ 不做全屏钮 —— 会把牌内空白点击也吞掉）。
    buttons.push(...dismissBand(plate, 'dismiss-settings'));
    return { buttons, signinCells: [] };
}

/**
 * `[WXG-T-363 · ux v1.57]` 装扮馆弹窗：复用关卡详情木牌 `levelDetailPlate()` + 卡区热区 +
 * 右上角凹槽 ✕（`close-skins`）+ 牌外四条贴边带关闭（`dismiss-skins`）。
 */
function skinsLayout(tab: SkinsTabKind = 'bead-style', page = 0, powerupUpgradeEnabled = false): MetaLayout {
    // `[WXG-T-1220 §3.2-1]` 卡区 / ✕ / 牌外四带全读 tall 模版单源；卡列锚定 `content`
    // （顶缘不再越出模版内容带 ⇒ `clipContent` 下零裁切）。
    const dlg = computeDialogLayout('tall', 0, true);
    const content = dlg.content;
    // `[WXG-T-1362]` 门关时强制回落旧 3 页签口径（保旧测试与金样零漂移）。
    const effectiveTab: SkinsTabKind = !powerupUpgradeEnabled && tab === 'powerup-upgrade' ? 'bead-style' : tab;
    const total = skinsTotalPages(effectiveTab);
    const p = Math.max(0, Math.min(total - 1, page | 0));
    const buttons: MetaButton[] = [];
    if (powerupUpgradeEnabled) {
        const tabBoxes = skins4TabBoxes(content);
        buttons.push(
            { id: 'skins-tab-bead', box: tabBoxes[0] },
            { id: 'skins-tab-mat', box: tabBoxes[1] },
            { id: 'skins-tab-vfx', box: tabBoxes[2] },
            { id: 'skins-tab-powerup', box: tabBoxes[3] },
        );
    } else {
        const tabBoxes = skins3TabBoxes(content);
        buttons.push(
            { id: 'skins-tab-bead', box: tabBoxes[0] },
            { id: 'skins-tab-mat', box: tabBoxes[1] },
            { id: 'skins-tab-vfx', box: tabBoxes[2] },
        );
    }
    const cards = skinCardBoxesFor(content, effectiveTab, p);
    for (let i = 0; i < cards.length; i++) {
        buttons.push({ id: 'skin-tap', slot: p * SKINS_PAGE_SIZE + i, box: cards[i]! });
    }
    if (total > 1) {
        const pager = skinsPagerBoxes(content);
        buttons.push(
            { id: 'skins-page-prev', box: pager.prev },
            { id: 'skins-page-next', box: pager.next },
        );
    }
    buttons.push(
        { id: 'close-skins', box: dlg.closeHit as Box },
        ...dismissBand(dlg.plate, 'dismiss-skins'),
    );
    return { buttons, signinCells: [] };
}

/**
 * 牌外四条贴边带（点牌外 = 关弹窗）：与模版 `plate` 同源，⛔ 不另算居中。
 * `[T-Fix-03]` 顶部带高 = `max(0, liveDesignHeight() - plate.y - plate.h)`——高屏机
 * （`liveDesignHeight() = 1625`）牌顶之上仍有可点域，⛔ 用静态 `DESIGN_H` 会算出负高。
 */
function dismissBand(plate: DialogBox, id: MetaAction): MetaButton[] {
    const topH = Math.max(0, liveDesignHeight() - plate.y - plate.h);
    return [
        { id, box: box(0, plate.y + plate.h, DESIGN_W, topH) },
        { id, box: box(0, 0, DESIGN_W, plate.y) },
        { id, box: box(0, plate.y, plate.x, plate.h) },
        { id, box: box(plate.x + plate.w, plate.y, DESIGN_W - plate.x - plate.w, plate.h) },
    ];
}

/**
 * `[WXG-T-1220 §3.2-1]` 中模版双钮确认壳（`stamina-empty`）：牌 / ✕ / 钮行热区全取
 * `computeDialogLayout('medium', 2, true)` **同一引用**（绘制与命中同源 §20-4）；钮行
 * `hit` = 视觉框同心外扩（`max(w, TOUCH_MIN) × max(76, TOUCH_MIN)`）。
 */
function twoButtonConfirmLayout(
    cancelId: MetaAction,
    okId: MetaAction,
    _closeId: MetaAction,
    _dismissId: MetaAction,
): MetaLayout {
    const dlg = computeDialogLayout('medium', 2, false);
    return {
        buttons: [
            { id: cancelId, box: dlg.buttons[0]!.hit },
            { id: okId, box: dlg.buttons[1]!.hit },
        ],
        signinCells: [],
    };
}

/**
 * `[WXG-T-1220 §3.2-6]` 装扮确认弹窗**档位→钮序**表（与 `drawSkinConfirmPage` 同读）：
 * `buy` = 取消 / 试用 / 确认（三钮槽 146×76，gap 14）；`equip` = 取消 / 确认（二钮槽
 * 216×76，gap 24）⇒ 换档时中槽**不保留热区**（⛔ 幽灵钮，§6 验证项）。
 */
const SKIN_CONFIRM_MODE: Record<SkinConfirmMode, { readonly count: DialogButtonCount; readonly ids: readonly MetaAction[] }> = {
    buy: { count: 3, ids: ['skin-confirm-cancel', 'skin-confirm-trial', 'skin-confirm-ok'] },
    equip: { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] },
    'buy-mat': { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] },
    'buy-vfx': { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] },
    'upgrade-powerup': { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] },
};
/** 档位→缓存键索引（变参行数腿的数值键成分，⛔ 字符串拼接）。 */
const SKIN_CONFIRM_MODE_INDEX: Record<SkinConfirmMode, 0 | 1 | 2 | 3 | 4> = { buy: 0, equip: 1, 'buy-mat': 2, 'buy-vfx': 3, 'upgrade-powerup': 4 };

/**
 * 布局缓存数值键（道具门 × 装扮档位 × 页签 × 页码 × 签页签 × 换任务 × 展厅页签 × 印章页/总数；⛔ 字符串拼接，热路径零分配）。
 * 混合基数展开：各维度互不碰撞且总和 < 2^53（维度积 = 2×5×4×64×3×9×3×256×256 = 13,589,544,960）。
 */
const SKINS_PAGE_KEY_STRIDE = 64;
const STAMPS_KEY_STRIDE = 256;
const POWERUP_UPGRADE_KEY_DIM = 2;
const SKIN_CONFIRM_MODE_KEY_DIM = 5;
const SKINS_TAB_KEY_DIM = 4;
const SIGNIN_TAB_KEY_DIM = 3;
const SIGNIN_SWAP_KEY_DIM = 9;
const GALLERY_TAB_KEY_DIM = 3;
export const LAYOUT_KEY_SPAN = POWERUP_UPGRADE_KEY_DIM * SKIN_CONFIRM_MODE_KEY_DIM * SKINS_TAB_KEY_DIM
    * SKINS_PAGE_KEY_STRIDE * SIGNIN_TAB_KEY_DIM * SIGNIN_SWAP_KEY_DIM * GALLERY_TAB_KEY_DIM
    * STAMPS_KEY_STRIDE * STAMPS_KEY_STRIDE;

function clampKeyIndex(value: number, max: number): number {
    if (!(value > 0)) return 0;
    const n = Math.floor(value);
    return n > max ? max : n;
}

/** 换任务槽位位掩码（bit i = 槽 i 允许换；规范化到 0..7）。 */
function clampSwapMask(mask: number): number {
    if (!(mask > 0)) return 0;
    return Math.floor(mask) & 7;
}

function signinTabKeyIndex(tab: SigninModalTab | undefined): number {
    return tab === 'calendar' ? 1 : tab === 'daily-prep' ? 2 : 0;
}

function galleryTabKeyIndex(tab: GalleryModalTab | undefined): number {
    return tab === 'wall' ? 1 : tab === 'stamps' ? 2 : 0;
}

export function layoutCacheKey(
    mode: SkinConfirmMode,
    tab: SkinsTabKind,
    page: number,
    signinTab: SigninModalTab | undefined,
    dailyPrepCanSwap: boolean,
    dailyPrepSwapMask: number,
    galleryTab: GalleryModalTab | undefined,
    stampsPage: number,
    stampsTotalCount: number,
    powerupUpgradeEnabled = false,
): number {
    const modeIdx = SKIN_CONFIRM_MODE_INDEX[mode];
    const tabIdx = tab === 'powerup-upgrade' ? 3 : tab === 'vfx-tray' ? 2 : tab === 'table-mat' ? 1 : 0;
    const p = clampKeyIndex(page, SKINS_PAGE_KEY_STRIDE - 1);
    const powerupIdx = powerupUpgradeEnabled ? 1 : 0;
    const skinsPart = (((powerupIdx * SKIN_CONFIRM_MODE_KEY_DIM + modeIdx) * SKINS_TAB_KEY_DIM + tabIdx)
        * SKINS_PAGE_KEY_STRIDE + p);
    const swapIdx = dailyPrepCanSwap ? clampSwapMask(dailyPrepSwapMask) + 1 : 0;
    const sPage = clampKeyIndex(stampsPage, STAMPS_KEY_STRIDE - 1);
    const sTotal = clampKeyIndex(stampsTotalCount, STAMPS_KEY_STRIDE - 1);
    return (
        (((skinsPart * SIGNIN_TAB_KEY_DIM + signinTabKeyIndex(signinTab)) * SIGNIN_SWAP_KEY_DIM + swapIdx)
            * GALLERY_TAB_KEY_DIM + galleryTabKeyIndex(galleryTab))
        * STAMPS_KEY_STRIDE + sPage)
    * STAMPS_KEY_STRIDE + sTotal;
}

/**
 * `[ux v1.57]` 装扮馆二次确认弹窗（`skin-confirm`）：右上角 ✕ + 牌外四条贴边带 关闭。
 * `[WXG-T-1220 §3.2-1/§3.2-6]` 牌 / ✕ / 钮行热区全走 `medium` 模版单源（与绘制同引用）；
 * `stamina-empty` 仍走 {@link twoButtonConfirmLayout}（同模版不同实例）。
 */
function skinConfirmLayout(mode: SkinConfirmMode): MetaLayout {
    const spec = SKIN_CONFIRM_MODE[mode];
    const dlg = computeDialogLayout('medium', spec.count, false);
    const buttons: MetaButton[] = [];
    for (let i = 0; i < spec.ids.length; i += 1) {
        buttons.push({ id: spec.ids[i]!, box: dlg.buttons[i]!.hit });
    }
    return { buttons, signinCells: [] };
}

/** 体力不足弹窗（`stamina-empty`）：复用同款居中木牌与双按钮布局。 */
function staminaEmptyLayout(): MetaLayout {
    return twoButtonConfirmLayout('stamina-refill-cancel', 'stamina-refill-ok', 'close-stamina-empty', 'dismiss-stamina-empty');
}

/** 残局续玩确认弹窗（`resume-confirm`）：B 类双钮确认，无 ✕ 无遮罩关闭。 */
function resumeConfirmLayout(): MetaLayout {
    return twoButtonConfirmLayout('resume-cancel', 'resume-ok', 'resume-cancel', 'resume-cancel');
}

/**
 * `[WXG-T-602 / T-604]` 关卡详情钮位：按 Figma `92:36` 原值 —— 「开始」326×154 @ x212 / y下1027；
 * 「关闭」是产品补钮（稿上无出口），落木牌右上角**刻入木板的浅槽 ✕**（中心 626 / y_up 1130）；另加「点牌外空白 = 关闭」四条遮罩带。
 * 热区一律 `max(视觉, TOUCH_MIN)` / 刻槽恒取 88 同心包裹（与菜单视零件同判例）。
 * 内容带几何单源 = `config/tuning/level-detail.ts`，⛔ 本文件不另写数字。
 */
function levelDetailLayout(): MetaLayout {
    // `[WXG-T-1220 §3.2-2]` 开始大钮 / ✕ 锚定 tall 模版内容带单源（`levelDetailBand()`）；
    // ✕ 热区 = `closeHit`（88²）与模版绘制同引用（§20-4）。
    const start = LEVEL_DETAIL_GEO.start;
    const band = levelDetailBand();
    const dlg = computeDialogLayout('tall', 0, true);
    const plate = dlg.plate;
    const startHitH = Math.max(start.h, TOUCH_MIN);
    return {
        buttons: [
            {
                id: 'start-detail',
                box: box(band.startX, band.startY - (startHitH - start.h) / 2, start.w, startHitH),
            },
            { id: 'close-detail', box: dlg.closeHit as Box }, // 刻槽恒取 88 同心包裹
            // 点木牌外空白 = 关闭：四条贴边带（⛔ 不做全屏钮 —— 会把牌内空白点击也吞掉）。
            ...dismissBand(plate, 'dismiss-detail'),
        ],
        signinCells: [],
    };
}

/**
 * `[WXG-T-1186]` 展厅总览：章节翻页 `‹ ›` + 3×3 收藏墙 + 底部返回 / 右上 ✕ / 牌外关闭。
 * `[WXG-T-1220 §3.2-7]` 整版切 tall 模版（1 钮）：底钮 / ✕ / 牌外带全取
 * `computeDialogLayout`（与 `drawDialogTemplate` 同引用），内容带锚相对 `content` 顶缘
 * （单源 `GALLERY_GEO.band`）⇒ 绘制与命中同源 §20-4。
 * `[WXG-T-1334 §3.6]` 双页签态（`wall` / `stamps`，tall 0 钮 `509×794`）：顶部复用
 * `skinsTabBoxes(content)` 注册「作品墙｜手艺印章」；`wall` 整体下移 `GALLERY_TAB_OFFSET`；
 * `stamps` 在 `totalPages > 1` 时注册 `stamps-page-prev/next`（盒单源 `stampsPagerBoxes`）。
 * 缺省 `tab === undefined` ⇒ 逐字既有兼容版面（金样与既有测试零漂移）。
 */
function galleryLayout(tab?: GalleryModalTab, _page = 0, totalCount = 16): MetaLayout {
    const dlg = computeDialogLayout('tall', 0, true);
    const c = dlg.content;
    const g = GALLERY_GEO;
    const top = c.y + c.h;
    const wall = g.wall;
    if (tab === undefined) {
        const buttons: MetaButton[] = [
            { id: 'gallery-prev-arc', box: box(c.x, top - g.band.arcBtnTopDown - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
            { id: 'gallery-next-arc', box: box(c.x + c.w - TOUCH_MIN, top - g.band.arcBtnTopDown - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
        ];
        const wallX = c.x + (c.w - (wall.pitchX * (WALL_COLS - 1) + wall.cellW)) / 2;
        const wallTop = top - g.band.wallTopDown;
        for (let slot = 0; slot < WALL_COLS * WALL_ROWS; slot += 1) {
            const row = (slot / WALL_COLS) | 0;
            const col = slot % WALL_COLS;
            buttons.push({
                id: 'gallery-pick',
                slot,
                box: box(wallX + col * wall.pitchX, wallTop - wall.cellH - row * wall.pitchY, wall.cellW, wall.cellH),
            });
        }
        buttons.push(
            { id: 'close-gallery', box: dlg.closeHit as Box }, // 刻槽 ✕ = 模版 closeHit（88²）
            ...dismissBand(dlg.plate, 'dismiss-gallery'),
        );
        return { buttons, signinCells: [] };
    }
    const content = c as Box;
    const tabBoxes = skinsTabBoxes(content);
    const buttons: MetaButton[] = [
        { id: 'gallery-tab-wall', box: tabBoxes[0] },
        { id: 'gallery-tab-stamps', box: tabBoxes[1] },
    ];
    if (tab === 'stamps') {
        const totalPages = stampsTotalPages(totalCount);
        if (totalPages > 1) {
            const pager = stampsPagerBoxes(content);
            buttons.push(
                { id: 'stamps-page-prev', box: pager.prev },
                { id: 'stamps-page-next', box: pager.next },
            );
        }
        buttons.push(
            { id: 'close-gallery', box: dlg.closeHit as Box },
            ...dismissBand(dlg.plate, 'dismiss-gallery'),
        );
        return { buttons, signinCells: [] };
    }
    const offset = GALLERY_TAB_OFFSET;
    buttons.push(
        { id: 'gallery-prev-arc', box: box(c.x, top - g.band.arcBtnTopDown - offset - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
        { id: 'gallery-next-arc', box: box(c.x + c.w - TOUCH_MIN, top - g.band.arcBtnTopDown - offset - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
    );
    const wallX = c.x + (c.w - (wall.pitchX * (WALL_COLS - 1) + wall.cellW)) / 2;
    const wallTop = top - (g.band.wallTopDown + offset);
    for (let slot = 0; slot < WALL_COLS * WALL_ROWS; slot += 1) {
        const row = (slot / WALL_COLS) | 0;
        const col = slot % WALL_COLS;
        buttons.push({
            id: 'gallery-pick',
            slot,
            box: box(wallX + col * wall.pitchX, wallTop - wall.cellH - row * wall.pitchY, wall.cellW, wall.cellH),
        });
    }
    buttons.push(
        { id: 'close-gallery', box: dlg.closeHit as Box },
        ...dismissBand(dlg.plate, 'dismiss-gallery'),
    );
    return { buttons, signinCells: [] };
}

/** 纪念卡底钮行 id（禅意重拼 / 分享海报）。 */
const GALLERY_CARD_BTN_IDS: readonly MetaAction[] = ['gallery-start-zen', 'gallery-share-poster'];

/** [WXG-T-1186] 纪念卡：4 枚材质 pill + 禅意重拼 / 分享海报 + 右上 ✕ / 牌外关闭。 */
function galleryCardLayout(): MetaLayout {
    const dlg = computeDialogLayout('tall', 2, true);
    const c = dlg.content;
    const g = GALLERY_GEO;
    const top = c.y + c.h;
    const s = g.cardStyles;
    const stylesX = c.x + (c.w - (s.pitchX * 3 + s.w)) / 2;
    const stylesTop = top - g.cardBand.stylesTopDown;
    const buttons: MetaButton[] = [];
    for (let slot = 0; slot < 4; slot += 1) {
        buttons.push({ id: 'gallery-select-style', slot,
            box: box(stylesX + slot * s.pitchX, stylesTop - s.h, s.w, s.h) });
    }
    for (let i = 0; i < GALLERY_CARD_BTN_IDS.length; i += 1) {
        buttons.push({ id: GALLERY_CARD_BTN_IDS[i]!, box: dlg.buttons[i]!.hit as Box });
    }
    buttons.push(
        { id: 'close-gallery-card', box: dlg.closeHit as Box },
        ...dismissBand(dlg.plate, 'dismiss-gallery-card'),
    );
    return { buttons, signinCells: [] };
}

/**
 * `[WXG-T-1190]` 每日挑战弹窗：底双钮（今日好友榜 / 开始挑战）+ 右上 ✕ + 牌外关闭。
 * `[WXG-T-1220 §3.2-7]` 钮行 / ✕ / 牌外带全取 `computeDialogLayout('tall', 2, true)`（模版托管绘制）；
 * 内容带锚单源 `DAILY_GEO`（`config/tuning/daily-challenge.ts` 的 `band`），本件不再重复写数字。
 */
function dailyLayout(): MetaLayout {
    const dlg = computeDialogLayout('tall', 2, true);
    return {
        buttons: [
            { id: 'daily-open-rank', box: dlg.buttons[0]!.hit as Box },
            { id: 'daily-start', box: dlg.buttons[1]!.hit as Box },
            { id: 'close-daily', box: dlg.closeHit as Box },
            ...dismissBand(dlg.plate, 'dismiss-daily'),
        ],
        signinCells: [],
    };
}

/**
 * `[WXG-T-1265]` 公告弹窗（`announcements`）：tall 模版 / 底 1 钮「知道了」/ 右上 ✕ / 牌外四带关闭。
 * 钮行 / ✕ / 牌外带全取 `computeDialogLayout('tall', 1, true)`（与 `drawAnnouncementsPage` 同引用，§20-4）。
 * 「知道了」钮与 ✕ **同动作** `close-announcements`（两钮按下态按 `box` 引用区分，⛔ 不留幽灵热区）。
 */
function announcementsLayout(): MetaLayout {
    const dlg = computeDialogLayout('tall', 1, true);
    return {
        buttons: [
            { id: 'close-announcements', box: dlg.buttons[0]!.hit as Box },
            { id: 'close-announcements', box: dlg.closeHit as Box },
            ...dismissBand(dlg.plate, 'dismiss-announcements'),
        ],
        signinCells: [],
    };
}

/**
 * `[WXG-T-1265]` 通用提示弹窗（`notice-alert`）：short 模版 / 底 1 钮「知道了」/ 右上 ✕ / 牌外关闭。
 * 钮行 / ✕ / 牌外带全取 `computeDialogLayout('short', 1, true)`（与 `drawNoticeAlertPage` 同引用，§20-4）。
 */
function noticeAlertLayout(): MetaLayout {
    const dlg = computeDialogLayout('short', 1, true);
    return {
        buttons: [
            { id: 'close-notice-alert', box: dlg.buttons[0]!.hit as Box },
            { id: 'close-notice-alert', box: dlg.closeHit as Box },
            ...dismissBand(dlg.plate, 'dismiss-notice-alert'),
        ],
        signinCells: [],
    };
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
) => MetaLayout> = {
    none: (_rows, a) => menuLayoutAnchored(a),
    signin: (_rows, _a, _dbg, _mode, _tab, _page, signinTab, dailyPrepCanSwap, _galleryTab, _stampsPage, _stampsTotal, dailyPrepSwapMask) => signinLayout(signinTab, dailyPrepCanSwap, dailyPrepSwapMask),
    settings: (_rows, _a, includeDebug) => settingsLayout(includeDebug),
    levels: (rows) => levelsLayout(rows),
    skins: (_rows, _a, _dbg, _mode, tab, page, _sTab, _swap, _gTab, _sPage, _sTotal, _swapMask, powerupUpgradeEnabled) => skinsLayout(tab, page, powerupUpgradeEnabled),
    'skin-confirm': (_rows, _a, _includeDebug, skinConfirmMode) => skinConfirmLayout(skinConfirmMode),
    // `[WXG-T-601]` 关卡详情弹窗（选关卡卡 → 详情 → 开始）。
    'level-detail': () => levelDetailLayout(),
    'stamina-empty': () => staminaEmptyLayout(),
    gallery: (_rows, _a, _dbg, _mode, _tab, _page, _sTab, _swap, galleryTab, stampsPage, stampsTotalCount) => galleryLayout(galleryTab, stampsPage, stampsTotalCount),
    'gallery-card': () => galleryCardLayout(),
    daily: () => dailyLayout(),
    // `[WXG-T-1265]` 公告 / 通用提示弹窗（tall / short 单钮 + ✕ + 牌外）。
    announcements: () => announcementsLayout(),
    'notice-alert': () => noticeAlertLayout(),
    'resume-confirm': () => resumeConfirmLayout(),
};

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
        return box(r(b.x + b.w / 2 - w / 2), r(b.y + b.h / 2 - h / 2), w, h);
    };
    const signBox = box(V.sign.x, r(a.H - place.signTop - V.sign.h), V.sign.w, V.sign.h);
    const ctaBox = box(V.cta.x, r(a.H - place.ctaBottom), V.cta.w, V.cta.h);
    const arrowL = box(V.prev.x, up(V.prev.y, V.prev.h), V.prev.w, V.prev.h);
    const arrowR = box(V.next.x, up(V.next.y, V.next.h), V.next.w, V.next.h);
    // 热区与视觉同框（v2 三件均 ≥ `TOUCH_MIN`；v3 档 CTA 只挪位、不改尺寸 ⇒ 同一口径）。
    const ctaHit = hitAt(ctaBox);
    // `[WXG-T-993]` 演示入口：CTA 左侧同底纸钮（140×88 均 ≥ `TOUCH_MIN` ⇒ 热区 = 视觉同对象）。
    const demoBox = box(24, ctaBox.y, 140, 88);
    const galleryBox = box(GALLERY_MENU_BTN.x, ctaBox.y, GALLERY_MENU_BTN.w, GALLERY_MENU_BTN.h);
    // `[WXG-T-1190]` 每日入口（Q2=A）：展厅正上方 `gapY 8` 叠放 ⇒ `y = ctaBox.y + 96`；
    // 两钮同为 `140×88 ≥ TOUCH_MIN` ⇒ 热区 = 视觉同对象（与 galleryHit 同口径）。
    const dailyBox = box(DAILY_MENU_BTN.x, ctaBox.y + GALLERY_MENU_BTN.h + DAILY_MENU_BTN.gapY,
        DAILY_MENU_BTN.w, DAILY_MENU_BTN.h);
    // `[WXG-T-1265]` 公告入口（与「每日」左右镜像）：CTA 左侧、看演示 `demoBox` 正上方 `gapY 8` 叠放
    // ⇒ `y = ctaBox.y + ANNOUNCEMENTS_MENU_BTN.h + gapY`；`140×88 ≥ TOUCH_MIN` ⇒ 热区 = 视觉同对象。
    const announcementsBox = box(ANNOUNCEMENTS_MENU_BTN.x,
        ctaBox.y + ANNOUNCEMENTS_MENU_BTN.h + ANNOUNCEMENTS_MENU_BTN.gapY,
        ANNOUNCEMENTS_MENU_BTN.w, ANNOUNCEMENTS_MENU_BTN.h);
    const arrowLHit = hitAt(arrowL);
    const arrowRHit = hitAt(arrowR);
    const clipBox = box(V.clip.x, up(V.clip.y, V.clip.h), V.clip.w, V.clip.h);
    const showcaseArtBox = box(V.art.x, up(V.art.y, V.art.h), V.art.w, V.art.h);
    const sealBox = box(V.seal.x, up(V.seal.y, V.seal.h), V.seal.w, V.seal.h);
    const plateBox = box(V.plateTitle.x, up(V.plateTitle.y, V.plateTitle.h + V.plateSub.h + 7),
        V.plateTitle.w, V.plateTitle.h + V.plateSub.h + 7);
    // 顶栏：常规跟招牌（图内顶缘 y=134），必须避开胶囊底 + `safeGap`；第二行 = `MENU_TOPBAR_ROW2_DY` 下移。
    const btTop = r(a.H - place.topbarTop);
    const settingsHit = box(MENU_TOPBAR_X.settings, btTop - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN);
    const mailHit = box(MENU_TOPBAR_X.mail, btTop - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN);
    const rankBox = box(MENU_TOPBAR_X.rank,
        btTop - TOUCH_MIN - MENU_TOPBAR_ROW2_DY, TOUCH_MIN, TOUCH_MIN);
    const skinsHit = box(MENU_TOPBAR_X.skins,
        btTop - TOUCH_MIN - MENU_TOPBAR_ROW2_DY, TOUCH_MIN, TOUCH_MIN);
    // `[WXG-T-1334]` 咪豆主界面场景框 / 气泡框（图内 y-down → 设计 y-up）。
    const catSpec = SHOP_CAT_SCENE_BOXES.menu;
    const catBox = box(catSpec.x, up(catSpec.yDown, catSpec.h), catSpec.w, catSpec.h);
    const catBubbleSpec = SHOP_CAT_SCENE_BOXES.menuBubble;
    const catBubbleBox = box(catBubbleSpec.x, up(catBubbleSpec.yDown, catBubbleSpec.h), catBubbleSpec.w, catBubbleSpec.h);
    return {
        // v2 腿不画柜体/窗框：`caseBox` / `bossBox` / `badgeBox` 只服务 v1 消费点与 `open-levels` 热区。
        caseBox: box(V.clip.x, clipBox.y, V.clip.w, V.clip.h),
        bossBox: showcaseArtBox,
        clipBox,
        badgeBox: box(V.art.x, up(V.art.y, V.art.h), 0, 0),
        plateBox,
        plateCx: V.plateTitle.x + V.plateTitle.w / 2,
        plateLine1Cy: r(a.H - topPad - (V.plateTitle.y + V.plateTitle.h / 2)),
        plateLine2Cy: r(a.H - topPad - (V.plateSub.y + V.plateSub.h / 2)),
        plateSingleCy: r(a.H - topPad - (V.plateTitle.y + V.plateTitle.h / 2)),
        sealBox,
        // `[WXG-T-1033]` debug框（= `showcaseFrameBox` 同式单源）：底 = 台面接触线（原名义框
        // 中心 374.5 与豆面/托盘 378.5 差 4px，且 325×314 远小于豆面 390×374 ⇒ 点豆面边缘
        // 落空、debug 页热区框与豆面 visibly 错位）。
        showcaseFrameBox: box(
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
        barBox: box(V.bar.x, up(V.bar.y, V.bar.h), V.bar.w, V.bar.h),
        settingsHit, skinsHit, mailHit,
        showcaseArtBox,
        topbarCy: settingsHit.y + TOUCH_MIN / 2,
        doneCy: showcaseArtBox.y + showcaseArtBox.h / 2,
        catBox,
        catBubbleBox,
    };
}

/** 锚定主菜单热区版面（与绘制共读 {@link anchoredGeo} ⇒ 「画 A 位、按 B 位」结构性不可能）。
 * 记忆化在 {@link _layoutsByAnchors}（默认档一张表）⇒ 本函数是纯构造。 */
function menuLayoutAnchored(a: MenuAnchors): MetaLayout {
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
            // `[WXG-T-365]` 装扮馆入口上提顶栏中档（提案 P4-甲）；设置弹窗行5 左格同时回到 `cycle-skin`。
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
): MetaLayout {
    syncDesignHeightCache();
    // 锚定档（shell 实链路传逐机 anchors；直调缺省 ⇒ 模块级兜底档，⛔ 不存在第二套菜单几何）。
    const a = anchors ?? DEFAULT_MENU_ANCHORS;
    const cacheKey = layoutCacheKey(
        skinConfirmMode, skinsTab, skinsPage,
        signinTab, dailyPrepCanSwap, dailyPrepSwapMask, galleryTab, stampsPage, stampsTotalCount,
        powerupUpgradeEnabled,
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
                powerupUpgradeEnabled,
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
        powerupUpgradeEnabled,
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
): MetaButton | null {
    const buttons = metaLayout(
        overlay, WALL_ROWS, anchors, includeDebug, skinConfirmMode, skinsTab, skinsPage,
        signinTab, dailyPrepCanSwap, galleryTab, stampsPage, stampsTotalCount, dailyPrepSwapMask,
        powerupUpgradeEnabled,
    ).buttons;
    // `[WXG-T-935]` 设置内容 = 中间可视窗内的滚动列表：命中点先换算回内容坐标（−scroll，与绘制 +scroll 互逆），
    // 且必须落在窗内；返回 / 在线导入固定不滚（窗外的点照旧按原位判）。
    const viewportOf = CONTENT_VIEWPORT[overlay];
    const viewport = viewportOf ? viewportOf() : null;
    const inViewport = viewport !== null && y >= viewport.y && y <= viewport.y + viewport.h;
    for (const b of buttons) {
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

