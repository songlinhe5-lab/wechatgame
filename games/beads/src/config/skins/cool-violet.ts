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
    background: '#DFEFFA',
    panel: '#F4FAFE',
    panelBorder: '#D2E2ED',
    slot: '#ECF6FC',
    slotBorder: '#CCDCE6',
    slotDashed: '#C0CFD9',
    cardPressed: '#ECF6FC',
    cardDisabled: '#ECF6FC',
    cardDisabledBorder: '#D2E2ED',
});

const COOL_VIOLET_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#487696',
    woodWellTint: '#2E526B',
    btnConfirmTint: '#3D7299',
    btnCancelTint: '#F2F9FD',
    woodLinenTint: '#E3F2FA',
    tintLightText: '#F5FBFF',
    tintDarkText: '#1A364A',
    progressFillTint: '#8DD0F8',
});

export const COOL_VIOLET_SKIN: BeadsSkin = Object.freeze({
    id: 'cool-violet',
    label: '晴空泡泡',
    pattern: 'studio-grid',
    tagline: '海盐晴空微云，轻盈泡泡慢浮桌',
    posterStamp: '晴空泡泡',
    tokens: COOL_VIOLET_TOKENS,
    uiTint: COOL_VIOLET_UI_TINT,
});
