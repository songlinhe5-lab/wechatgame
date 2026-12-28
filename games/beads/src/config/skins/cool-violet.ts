/**
 * EP12-S8 · 第二肤「冷紫灰」（`cool-violet`）—— `[WXG-T-1446]` 统一收编为 9 枚静底台面垫。
 *
 * 保留标志性冷紫灰 9 枚静底色（`#ECEAF3` 等，全过 `S_hsv <= 0.12 && V >= 0.78` 门禁）；
 * 其余 UI 控件令牌统一继承 {@link DEFAULT_PALETTE}，消除 150 豆改整套 UI 与其余 5 款
 * 台面垫作用域倒挂的历史债。桌面质感走 `'studio-grid'`（极淡画室点阵裁切垫）。
 */
import { DEFAULT_PALETTE, type BeadsPalette } from '../../view/palette.js';
import type { BeadsSkin, SkinUiTintTokens } from './registry.js';

const COOL_VIOLET_TOKENS: BeadsPalette = Object.freeze({
    ...DEFAULT_PALETTE,
    background: '#ECEAF3',
    panel: '#FFFFFF',
    panelBorder: '#E2DFF0',
    slot: '#F7F6FB',
    slotBorder: '#D8D5E6',
    slotDashed: '#C9C5DA',
    cardPressed: '#F7F6FB',
    cardDisabled: '#F7F6FB',
    cardDisabledBorder: '#D8D5E6',
});

const COOL_VIOLET_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#696187',
    woodWellTint: '#494362',
    btnConfirmTint: '#6B5FA0',
    btnCancelTint: '#F4F2FA',
    woodLinenTint: '#EAE7F5',
    tintLightText: '#FAF8FF',
    tintDarkText: '#2C2742',
});

export const COOL_VIOLET_SKIN: BeadsSkin = Object.freeze({
    id: 'cool-violet',
    label: '冷紫灰',
    pattern: 'studio-grid',
    tagline: '静谧灰紫网格，专注每一颗落点',
    posterStamp: '静心手作',
    tokens: COOL_VIOLET_TOKENS,
    uiTint: COOL_VIOLET_UI_TINT,
});
