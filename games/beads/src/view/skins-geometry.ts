/**
 * 装扮馆几何（WXG-T-1133 拆出）：卡区列几何与二次确认弹窗外框。
 *
 * 为什么独立成件：`skins-content.ts` 画页面时要 `levelDetailPlate()`，而 `meta-layout.ts`
 * 做热区时又要这里的 `SKIN_CONFIRM_GEO` / `skinCardBoxes()` ⇒ 两边互引会触发 L6 循环。
 * 本件只依赖 tuning / skin registry / 类型，不引任何 view 页面 ⇒ 两条依赖都指向本件、无环。
 */

import { TOUCH_MIN } from '../config/tuning/board-tray.js';
import { ALL_POWERUP_TYPES } from '../config/tuning/gameplay-powerups.js';
import { SKINS_CARD_H } from '../config/tuning/menu-meta.js';

import { computeDialogLayout } from '../config/tuning/dialog.js';
import { skinHallStyleIds } from '../config/bead-styles/registry.js';
import { registeredSkins } from '../config/skins/registry.js';
import { registeredVfxThemes } from '../config/vfx-themes.js';
import type { SkinsTabKind } from './meta-types.js';
import type { SettingsBox } from './settings-content.js';

/** 装扮馆卡区列几何（在 tall 模版 `content`（509 宽）内左右 2 列陈列）。 */
export const SKIN_CARD_GRID = Object.freeze({ sideInset: 36, colGap: 20, cols: 2, topPad: 6 });

/** 装扮馆分页每页卡数（2×2）。 */
export const SKINS_PAGE_SIZE = 4;

const SKINS_TAB_TOP_PAD = 8;
const SKINS_TAB_H = 56;
const SKINS_TAB_GAP = 12;
const SKINS_CARDS_TOP_INSET = 8 + SKINS_TAB_H + 24;
const SKINS_PAGER_BOTTOM_INSET = 82;
const SKINS_PAGER_LABEL_GAP = 56;

/**
 * 二次确认弹窗内容档几何（`[WXG-T-1220 §3.1-4/§3.2-1]` 后仅剩预览珠）：
 * 牌 / 内容框 / ✕ / 钮行全部改读 `computeDialogLayout('medium', n, true)` 单源。
 */
export const SKIN_CONFIRM_GEO = Object.freeze({
    beadSize: 60,
    beadGap: 14,
});

/**
 * 二次确认弹窗居中木牌外框（设计空间 y-up）：`[WXG-T-1220 §3.2-1]` 直接返回
 * {@link computeDialogLayout} 的 `medium` 牌（549×586，已补 `dialogShiftY()`）；
 * `plate` 没有 `buttonCount` ⇒ `buy`（3 钮）/ `equip`（2 钮）/ `buy-mat`（2 钮）同牌同引用。
 */
export function skinConfirmPlate(): SettingsBox {
    return computeDialogLayout('medium', 2, true).plate;
}

/** 当前页签的条目总数。 */
function skinsItemCount(tab: SkinsTabKind): number {
    if (tab === 'powerup-upgrade') return ALL_POWERUP_TYPES.length;
    if (tab === 'vfx-tray') return registeredVfxThemes().length;
    return tab === 'table-mat' ? registeredSkins().length : skinHallStyleIds().length;
}

/** 当前页签总页数（至少 1 页）。 */
export function skinsTotalPages(tab: SkinsTabKind): number {
    return Math.max(1, Math.ceil(skinsItemCount(tab) / SKINS_PAGE_SIZE));
}

/** 内容区顶部双页签盒（左右等宽，topPad 8 / tabH 56 / gap 12）。 */
export function skinsTabBoxes(content: SettingsBox): readonly [SettingsBox, SettingsBox] {
    const w = (content.w - SKINS_TAB_GAP) / 2;
    const y = content.y + content.h - SKINS_TAB_TOP_PAD - SKINS_TAB_H;
    return [
        { x: content.x, y, w, h: SKINS_TAB_H },
        { x: content.x + w + SKINS_TAB_GAP, y, w, h: SKINS_TAB_H },
    ];
}

/** `[WXG-T-1357]` 内容区顶部三页签盒（等宽 gap=10，topPad 8 / tabH 56；`skinsTabBoxes` 保持 2-tuple 不动）。 */
export function skins3TabBoxes(content: SettingsBox): readonly [SettingsBox, SettingsBox, SettingsBox] {
    const gap = 10;
    const w = (content.w - gap * 2) / 3;
    const y = content.y + content.h - SKINS_TAB_TOP_PAD - SKINS_TAB_H;
    return [
        { x: content.x, y, w, h: SKINS_TAB_H },
        { x: content.x + w + gap, y, w, h: SKINS_TAB_H },
        { x: content.x + (w + gap) * 2, y, w, h: SKINS_TAB_H },
    ];
}

/** `[WXG-T-1362]` 内容区顶部四页签盒（等宽 gap=8，topPad 8 / tabH 56；旧 2/3 页签盒逐字不动）。 */
export function skins4TabBoxes(content: SettingsBox): readonly [SettingsBox, SettingsBox, SettingsBox, SettingsBox] {
    const gap = 8;
    const w = (content.w - gap * 3) / 4;
    const y = content.y + content.h - SKINS_TAB_TOP_PAD - SKINS_TAB_H;
    return [
        { x: content.x, y, w, h: SKINS_TAB_H },
        { x: content.x + w + gap, y, w, h: SKINS_TAB_H },
        { x: content.x + (w + gap) * 2, y, w, h: SKINS_TAB_H },
        { x: content.x + (w + gap) * 3, y, w, h: SKINS_TAB_H },
    ];
}

/**
 * 卡区版式：**列几何单源 = `SKIN_CARD_GRID`**，卡高住 `tuning.ts`；
 * `[WXG-T-1220 §3.2]` 锚点由木牌改为模版 `content` 盒（调用方传
 * `computeDialogLayout('tall', 0, true).content`）；页签下方 `cardsTop = content.y + content.h - 88`
 * 起 2×2 排布，按当页实际条目数返回（无空幽灵卡）。槽序 = 注册序（⛔ 页面另排序）。
 */
export function skinCardBoxesFor(content: SettingsBox, tab: SkinsTabKind, page: number): SettingsBox[] {
    const pages = skinsTotalPages(tab);
    const p = Math.max(0, Math.min(pages - 1, page | 0));
    const total = skinsItemCount(tab);
    const start = p * SKINS_PAGE_SIZE;
    const count = Math.max(0, Math.min(SKINS_PAGE_SIZE, total - start));
    const cols = SKIN_CARD_GRID.cols;
    const rowW = content.w;
    const colW = (rowW - SKIN_CARD_GRID.colGap * (cols - 1)) / cols;
    const top = content.y + content.h - SKINS_CARDS_TOP_INSET;
    const cards: SettingsBox[] = [];
    for (let i = 0; i < count; i++) {
        const row = (i / cols) | 0;
        const col = i % cols;
        cards.push({
            x: content.x + col * (colW + SKIN_CARD_GRID.colGap),
            y: top - SKINS_CARD_H - row * (SKINS_CARD_H + SKIN_CARD_GRID.colGap),
            w: colW,
            h: SKINS_CARD_H,
        });
    }
    return cards;
}

/** 兼容出口：珠面第 0 页（`skinCardBoxesFor(content, 'bead-style', 0)`）。 */
export function skinCardBoxes(content: SettingsBox): SettingsBox[] {
    return skinCardBoxesFor(content, 'bead-style', 0);
}

/** 底部分页器盒（第 2 行卡下方 36px，88×88 热区，居中分布，距底边 82px）。 */
export function skinsPagerBoxes(content: SettingsBox): {
    readonly prev: SettingsBox;
    readonly next: SettingsBox;
    readonly labelCx: number;
    readonly labelCy: number;
} {
    const cx = content.x + content.w / 2;
    const y = content.y + SKINS_PAGER_BOTTOM_INSET;
    const size = TOUCH_MIN;
    return {
        prev: { x: cx - SKINS_PAGER_LABEL_GAP - size, y, w: size, h: size },
        next: { x: cx + SKINS_PAGER_LABEL_GAP, y, w: size, h: size },
        labelCx: cx,
        labelCy: y + size / 2,
    };
}
