/**
 * `[WXG-T-1402 · Wave F3a]` 二级弹窗版面切片（自 `view/meta-layout.ts` 逐字迁出）：
 * 缓存键计算（`LAYOUT_KEY_SPAN` / `layoutCacheKey`）、牌外关闭带 `dismissBand`、
 * 确认壳（`twoButtonConfirmLayout` / `skinConfirmLayout` / `staminaEmptyLayout` /
 * `resumeConfirmLayout`）、详情 / 设置 / 装扮 / 展厅 / 每日 / 公告 / 提示各版面。
 *
 * 纪律：⛔ 反引宿主 `../meta-layout.js`、⛔ 同级互引（`menu-anchored.ts`）、
 * ⛔ `config/tuning.js` barrel（一律直连 `../../config/tuning/<subfile>.js`）；
 * `levelDetailLayout` 所需内容带由宿主**传参注入**（宿主 `levelDetailBand()` 单源仍在
 * `meta-layout.ts`）；几何与缓存键数值零改动（纯结构搬迁）。
 */

import { DESIGN_W, liveDesignHeight } from '../../config/tuning/layout.js';
import { TOUCH_MIN } from '../../config/tuning/board-tray.js';
import { WALL_COLS, WALL_ROWS } from '../../config/tuning/menu-wall.js';
import { LEVEL_DETAIL_GEO } from '../../config/tuning/level-detail.js';
import { ALL_POWERUP_TYPES } from '../../config/tuning/gameplay-powerups.js';
import { skinHallStyleIds } from '../../config/bead-styles/registry.js';
import { GALLERY_GEO } from '../../config/tuning/gallery.js';
import { computeDialogLayout, type DialogBox, type DialogButtonCount } from '../../config/tuning/dialog.js';
import { SKINS_PAGE_SIZE, skinCardBoxesFor, skins3TabBoxes, skins4TabBoxes, skinsPagerBoxes, skinsTabBoxes, skinsTotalPages } from '../skins-geometry.js';
import { GALLERY_TAB_OFFSET, stampsPagerBoxes, stampsTotalPages } from '../gallery-view.js';
import { settingsContentButtons } from '../settings-content.js';
import type { Box, GalleryModalTab, MetaAction, MetaButton, MetaLayout, SigninModalTab, SkinConfirmMode, SkinsTabKind } from '../meta-types.js';

/** 自含 1 行盒构造（⛔ 反引宿主 `box`，数值语义与宿主逐字一致）。 */
const mkBox = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

/**
 * 牌外四条贴边带（点牌外 = 关弹窗）：与模版 `plate` 同源，⛔ 不另算居中。
 * `[T-Fix-03]` 顶部带高 = `max(0, liveDesignHeight() - plate.y - plate.h)`——高屏机
 * （`liveDesignHeight() = 1625`）牌顶之上仍有可点域，⛔ 用静态 `DESIGN_H` 会算出负高。
 */
export function dismissBand(plate: DialogBox, id: MetaAction): MetaButton[] {
    const topH = Math.max(0, liveDesignHeight() - plate.y - plate.h);
    return [
        { id, box: mkBox(0, plate.y + plate.h, DESIGN_W, topH) },
        { id, box: mkBox(0, 0, DESIGN_W, plate.y) },
        { id, box: mkBox(0, plate.y, plate.x, plate.h) },
        { id, box: mkBox(plate.x + plate.w, plate.y, DESIGN_W - plate.x - plate.w, plate.h) },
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
 * `[WXG-T-1220 §3.2-1]` 装扮馆二次确认弹窗（`skin-confirm`）：右上角 ✕ + 牌外四条贴边带 关闭。
 * `[WXG-T-1220 §3.2-1/§3.2-6]` 牌 / ✕ / 钮行热区全走 `medium` 模版单源（与绘制同引用）；
 * `stamina-empty` 仍走 {@link twoButtonConfirmLayout}（同模版不同实例）。
 */
export function skinConfirmLayout(mode: SkinConfirmMode): MetaLayout {
    const spec = SKIN_CONFIRM_MODE[mode];
    const dlg = computeDialogLayout('medium', spec.count, false);
    const buttons: MetaButton[] = [];
    for (let i = 0; i < spec.ids.length; i += 1) {
        buttons.push({ id: spec.ids[i]!, box: dlg.buttons[i]!.hit });
    }
    return { buttons, signinCells: [] };
}

/** 体力不足弹窗（`stamina-empty`）：复用同款居中木牌与双按钮布局。 */
export function staminaEmptyLayout(): MetaLayout {
    return twoButtonConfirmLayout('stamina-refill-cancel', 'stamina-refill-ok', 'close-stamina-empty', 'dismiss-stamina-empty');
}

/** 残局续玩确认弹窗（`resume-confirm`）：B 类双钮确认，无 ✕ 无遮罩关闭。 */
export function resumeConfirmLayout(): MetaLayout {
    return twoButtonConfirmLayout('resume-cancel', 'resume-ok', 'resume-cancel', 'resume-cancel');
}

/** 重置游戏确认弹窗（`reset-confirm`）：B 类双钮确认（取消 / 确认重置），无 ✕ 无遮罩关闭。 */
export function resetConfirmLayout(): MetaLayout {
    return twoButtonConfirmLayout('reset-cancel', 'reset-ok', 'reset-cancel', 'reset-cancel');
}

/** 关卡详情钮位所需的内容带落位字段（宿主 `levelDetailBand()` 传参注入 ⇒ 零反引宿主）。 */
interface DetailBandInput {
    readonly startX: number;
    readonly startY: number;
}

/**
 * `[WXG-T-602 / T-604]` 关卡详情钮位：按 Figma `92:36` 原值 —— 「开始」326×154 @ x212 / y下1027；
 * 「关闭」是产品补钮（稿上无出口），落木牌右上角**刻入木板的浅槽 ✕**（中心 626 / y_up 1130）；另加「点牌外空白 = 关闭」四条遮罩带。
 * 热区一律 `max(视觉, TOUCH_MIN)` / 刻槽恒取 88 同心包裹（与菜单视零件同判例）。
 * 内容带几何单源 = `config/tuning/level-detail.ts`，⛔ 本文件不另写数字。
 * `[WXG-T-1402]` `band` 由宿主 `levelDetailBand()` 传参注入（缓存单源仍住宿主）。
 */
export function levelDetailLayout(band: DetailBandInput): MetaLayout {
    // `[WXG-T-1220 §3.2-2]` 开始大钮 / ✕ 锚定 tall 模版内容带单源（`levelDetailBand()`）；
    // ✕ 热区 = `closeHit`（88²）与模版绘制同引用（§20-4）。
    const start = LEVEL_DETAIL_GEO.start;
    const dlg = computeDialogLayout('tall', 0, true);
    const plate = dlg.plate;
    const startHitH = Math.max(start.h, TOUCH_MIN);
    return {
        buttons: [
            {
                id: 'start-detail',
                box: mkBox(band.startX, band.startY - (startHitH - start.h) / 2, start.w, startHitH),
            },
            // `[主界面边侧重排 v2]` 关卡详情页「看演示」辅助钮（主钮右侧，96×startHitH，严格落在内容框内且与 start-detail 零重叠）。
            {
                id: 'demo-detail',
                box: mkBox(band.startX + start.w + 6, band.startY + (start.h - startHitH) / 2, 96, startHitH),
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
export function galleryLayout(tab?: GalleryModalTab, _page = 0, totalCount = 16): MetaLayout {
    const dlg = computeDialogLayout('tall', 0, true);
    const c = dlg.content;
    const g = GALLERY_GEO;
    const top = c.y + c.h;
    const wall = g.wall;
    if (tab === undefined) {
        const buttons: MetaButton[] = [
            { id: 'gallery-prev-arc', box: mkBox(c.x, top - g.band.arcBtnTopDown - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
            { id: 'gallery-next-arc', box: mkBox(c.x + c.w - TOUCH_MIN, top - g.band.arcBtnTopDown - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
        ];
        const wallX = c.x + (c.w - (wall.pitchX * (WALL_COLS - 1) + wall.cellW)) / 2;
        const wallTop = top - g.band.wallTopDown;
        for (let slot = 0; slot < WALL_COLS * WALL_ROWS; slot += 1) {
            const row = (slot / WALL_COLS) | 0;
            const col = slot % WALL_COLS;
            buttons.push({
                id: 'gallery-pick',
                slot,
                box: mkBox(wallX + col * wall.pitchX, wallTop - wall.cellH - row * wall.pitchY, wall.cellW, wall.cellH),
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
        { id: 'gallery-prev-arc', box: mkBox(c.x, top - g.band.arcBtnTopDown - offset - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
        { id: 'gallery-next-arc', box: mkBox(c.x + c.w - TOUCH_MIN, top - g.band.arcBtnTopDown - offset - TOUCH_MIN, TOUCH_MIN, TOUCH_MIN) },
    );
    const wallX = c.x + (c.w - (wall.pitchX * (WALL_COLS - 1) + wall.cellW)) / 2;
    const wallTop = top - (g.band.wallTopDown + offset);
    for (let slot = 0; slot < WALL_COLS * WALL_ROWS; slot += 1) {
        const row = (slot / WALL_COLS) | 0;
        const col = slot % WALL_COLS;
        buttons.push({
            id: 'gallery-pick',
            slot,
            box: mkBox(wallX + col * wall.pitchX, wallTop - wall.cellH - row * wall.pitchY, wall.cellW, wall.cellH),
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

/** `[WXG-T-1445]` 全屏海报预览确认弹层布局：底部双钮（返回 / 确认分享），热区 ≥ `TOUCH_MIN`。 */
export function posterPreviewLayout(): MetaLayout {
    const btnW = 240;
    const btnH = 88;
    const gap = 36;
    const y = 144;
    const startX = (DESIGN_W - (btnW * 2 + gap)) / 2;
    return {
        buttons: [
            { id: 'gallery-poster-cancel', box: mkBox(startX, y, btnW, btnH) },
            { id: 'gallery-poster-confirm', box: mkBox(startX + btnW + gap, y, btnW, btnH) },
        ],
        signinCells: [],
    };
}

/** `[WXG-T-1446]` 纪念卡单行材质胶囊可视窗（用于横滑手势判定与渲染裁切，单源）。 */
export function galleryStyleViewport(): Box {
    const dlg = computeDialogLayout('tall', 2, true);
    const c = dlg.content;
    const g = GALLERY_GEO;
    const top = c.y + c.h;
    const s = g.cardStyles;
    return mkBox(c.x, top - g.cardBand.stylesTopDown - s.h, c.w, s.h);
}

/** `[WXG-T-1446]` 纪念卡单行材质胶囊最大横滑距离（设计 px）。 */
export function galleryStyleScrollLimit(): number {
    const dlg = computeDialogLayout('tall', 2, true);
    const s = GALLERY_GEO.cardStyles;
    const count = skinHallStyleIds().length;
    if (count <= 0) return 0;
    const totalW = (count - 1) * s.pitchX + s.w;
    return Math.max(0, totalW - dlg.content.w);
}

/** [WXG-T-1186 / WXG-T-1446] 纪念卡：单行 2.5 颗横滑材质胶囊（全量 8 款）+ 禅意重拼 / 分享海报 + 右上 ✕ / 牌外关闭。 */
export function galleryCardLayout(): MetaLayout {
    const dlg = computeDialogLayout('tall', 2, true);
    const c = dlg.content;
    const g = GALLERY_GEO;
    const top = c.y + c.h;
    const s = g.cardStyles;
    const stylesTop = top - g.cardBand.stylesTopDown;
    const buttons: MetaButton[] = [];
    const count = skinHallStyleIds().length;
    for (let slot = 0; slot < count; slot += 1) {
        buttons.push({
            id: 'gallery-select-style',
            slot,
            box: mkBox(c.x + slot * s.pitchX, stylesTop - s.h, s.w, s.h),
        });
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
export function dailyLayout(): MetaLayout {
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
export function announcementsLayout(): MetaLayout {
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
export function noticeAlertLayout(): MetaLayout {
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
 * `[WXG-T-935]` 设置弹窗版面：内容块单源 `view/settings-content.ts` + tall 模版 ✕ / 牌外四带。
 * `[WXG-T-1402]` 自宿主逐字迁出（`settingsViewport` / `settingsScrollLimit` 缓存单源仍住宿主）。
 */
export function settingsLayout(includeDebug = true): MetaLayout {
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
        box: mkBox(plate.x + plate.w - 40 - 130, plate.y + 50, 130, TOUCH_MIN),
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
export function skinsLayout(tab: SkinsTabKind = 'bead-style', page = 0, powerupUpgradeEnabled = false): MetaLayout {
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
    if (effectiveTab === 'powerup-upgrade') {
        const btnX = content.x + content.w - 14 - 158;
        for (let i = 0; i < ALL_POWERUP_TYPES.length; i++) {
            const rowY = content.y + content.h - 80 - 166 - i * 180;
            buttons.push(
                { id: 'skin-powerup-buy', slot: i, box: mkBox(btnX, rowY + 89, 158, 58) },
                { id: 'skin-powerup-upgrade', slot: i, box: mkBox(btnX, rowY + 19, 158, 58) },
            );
        }
    } else {
        const cards = skinCardBoxesFor(content, effectiveTab, p);
        for (let i = 0; i < cards.length; i++) {
            buttons.push({ id: 'skin-tap', slot: p * SKINS_PAGE_SIZE + i, box: cards[i]! });
        }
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
