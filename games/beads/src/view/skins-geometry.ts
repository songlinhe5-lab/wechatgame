/**
 * 装扮馆几何（WXG-T-1133 拆出）：卡区列几何与二次确认弹窗外框。
 *
 * 为什么独立成件：`skins-content.ts` 画页面时要 `levelDetailPlate()`，而 `meta-layout.ts`
 * 做热区时又要这里的 `SKIN_CONFIRM_GEO` / `skinCardBoxes()` ⇒ 两边互引会触发 L6 循环。
 * 本件只依赖 tuning / skin registry / 类型，不引任何 view 页面 ⇒ 两条依赖都指向本件、无环。
 */

import { DESIGN_H, DESIGN_W, SKINS_CARD_H, TIMEOUT_GEO } from '../config/tuning.js';
import { skinHallStyleIds } from '../config/bead-styles/registry.js';
import type { SettingsBox } from './settings-content.js';

/** 装扮馆卡区列几何（在 tall 模版 `content`（509 宽）内左右 2 列陈列）。 */
export const SKIN_CARD_GRID = Object.freeze({ sideInset: 36, colGap: 20, cols: 2, topPad: 6 });

/** 二次确认弹窗几何（复用 `TIMEOUT_GEO.plate` 549×586 木牌，底部按钮下移给内容区留足空间）。 */
export const SKIN_CONFIRM_GEO = Object.freeze({
    w: TIMEOUT_GEO.plate.w,
    h: TIMEOUT_GEO.plate.h,
    contentW: 456,
    contentH: 256,
    contentTopInset: 146,
    closeSize: 38,
    closeArm: 10,
    closeInsetX: 38,
    closeInsetY: 38,
    btnW: 216,
    btnH: 76,
    btnGap: 24,
    /** `[WXG-T-1191]` 三钮档（`skin-confirm` buy 态）：146×3 + 14×2 = 466 ≤ plate.w(549)，左右边距各 41.5。 */
    triBtnW: 146,
    triBtnGap: 14,
    btnBottom: 42,
    beadSize: 60,
    beadGap: 14,
});

/** 二次确认弹窗居中木牌外框（设计空间 y-up）。 */
export function skinConfirmPlate(): SettingsBox {
    return {
        x: (DESIGN_W - SKIN_CONFIRM_GEO.w) / 2,
        y: (DESIGN_H - SKIN_CONFIRM_GEO.h) / 2,
        w: SKIN_CONFIRM_GEO.w,
        h: SKIN_CONFIRM_GEO.h,
    };
}

/**
 * 卡区版式：**列几何单源 = `SKIN_CARD_GRID`**，卡高住 `tuning.ts`；
 * `[WXG-T-1220 §3.2]` 锚点由木牌改为模版 `content` 盒（调用方传
 * `computeDialogLayout('tall', 0, true).content`）⇒ 卡顶缘不再探进标题槽，
 * `clipContent` 下零裁切；列宽 / 列间不变（content 已含牌缘 36 内缩）。
 * 槽序 = `registeredSkins()` **注册序**（⛔ 页面另排序，判例 = S9 §8-15）。
 */
export function skinCardBoxes(content: SettingsBox): SettingsBox[] {
    const cols = SKIN_CARD_GRID.cols;
    const rowW = content.w;
    const colW = (rowW - SKIN_CARD_GRID.colGap * (cols - 1)) / cols;
    const top = content.y + content.h - SKIN_CARD_GRID.topPad;
    const n = skinHallStyleIds().length;
    const cards: SettingsBox[] = [];
    for (let i = 0; i < n; i++) {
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
