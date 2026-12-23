/**
 * SkinsContent — 装扮馆弹窗 Thin Orchestrator（**WXG-T-363** · 正本 = `design/ux/ux-spec.md` v1.58 §3.8；
 * **WXG-T-1403 · Wave F3b** 切片后仅保留主弹窗页与注入表）。
 *
 * 切片布局（`view/skins-content/`，零同级 runtime 互引、零反引本件）：
 * - `powerup-cards.ts`：道具升级卡（`drawPowerupIcon` / `powerupEffectShort` 供本件注入确认页）；
 * - `theme-cards.ts`：珠面 / 台面垫 / 光效三类卡 + 三个拥有态 resolver；
 * - `confirm-page.ts`：二次确认弹窗（预览函数经只读 `ConfirmPageDeps` 注入）；
 * - `stamina-page.ts`：体力不足弹窗（经只读 `StaminaPageDeps` 注入标题键与 `detailTitle` 档）。
 *
 * 对齐 Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `429:36`「装扮馆」定稿：
 * - 装扮馆主弹窗自 `[WXG-T-1220 §3.1-4]` 起整版走 `drawDialogTemplate`（tall / 0 钮 / 右上叉 /
 *   `clipContent`），底板与标题单源 = `computeDialogLayout('tall', 0, true)`；
 * - 二次确认弹窗（`skin-confirm` / `stamina-empty`）自 `[WXG-T-1220 §3.2-1/§3.2-6]` 起整版走
 *   `drawDialogTemplate`（medium / 2–3 钮 / 右上叉 / `contentFrame`）。
 *
 * ⛔ 不持有状态：数据由调用方每帧传入；版式由传入的 plate 派生（L5 / 热路径零分配）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { DEFAULT_BEAD_STYLE_ID } from '../config/bead-styles/registry.js';
import { DEFAULT_VFX_THEME_ID } from '../config/vfx-themes.js';
import {
    computeDialogLayout,
    drawDialogTemplate,
    type DialogBox,
} from './dialog-template.js';
import type { MetaButton, MetaLayout, MetaViewData, SkinsTabKind } from './meta-types.js';
import { type BeadsPalette } from './palette.js';
import {
    SKIN_CARD_GRID,
    SKIN_CONFIRM_GEO,
    skinCardBoxes,
    skinConfirmPlate,
    skinsTotalPages,
} from './skins-geometry.js';
import { drawPowerupIcon, drawPowerupUpgradeCard, powerupEffectShort } from './skins-content/powerup-cards.js';
import {
    drawFourPreviewBeads,
    drawSkinCard,
    drawTableMatCard,
    drawTableMatTrayRaw,
    drawVfxThemeCard,
    drawVfxThemeTrayRaw,
} from './skins-content/theme-cards.js';
import { drawSkinConfirmPage as drawSkinConfirmPageImpl, type ConfirmPageDeps } from './skins-content/confirm-page.js';
import { drawStaminaEmptyPage as drawStaminaEmptyPageImpl, type StaminaPageDeps } from './skins-content/stamina-page.js';
import { type ModalFrameGeometry } from './modal-frame.js';
import { UI_FONT } from './ui-theme.js';
import { drawWoodPager, drawWoodQuadTabs, drawWoodTripleTabs } from './wood-controls.js';

export { SKIN_CARD_GRID, SKIN_CONFIRM_GEO, skinCardBoxes, skinConfirmPlate };
export { drawPowerupUpgradeCard } from './skins-content/powerup-cards.js';
export {
    drawSkinCard,
    drawTableMatCard,
    drawVfxThemeCard,
    setSkinOwnedResolver,
    setTableMatOwnedResolver,
    setVfxThemeOwnedResolver,
} from './skins-content/theme-cards.js';

/** 标题：`tokens.md §7` 无对应键 ⇒ 承 `SIGNIN_TITLE` 判例维持字面（⛔ 不为此新造令牌）。 */
export const SKINS_TITLE = '装扮馆';

/**
 * 热路径零分配：`drawDialogTemplate` 内容回调为模块级函数 ⇒ 页面入参经模块级槽位
 * 同帧同步消费（⛔ 不持状态，L5：只读一帧后即被覆写）。
 */
let _skinsData: MetaViewData | null = null;
let _skinsLayout: MetaLayout | null = null;

function drawSkinsContentLeg(builder: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _skinsData as MetaViewData;
    const layout = _skinsLayout as MetaLayout;
    const gateOn = data.powerupUpgradeEnabled === true;
    const tab: SkinsTabKind = gateOn && data.skinsTab === 'powerup-upgrade'
        ? 'powerup-upgrade'
        : data.skinsTab === 'vfx-tray'
            ? 'vfx-tray'
            : data.skinsTab === 'table-mat' ? 'table-mat' : 'bead-style';
    const page = data.skinsPage ?? 0;
    const currentStyleId = data.beadStyle ?? DEFAULT_BEAD_STYLE_ID;
    const currentVfxThemeId = data.vfxThemeId ?? DEFAULT_VFX_THEME_ID;
    let tabBead: MetaButton | undefined;
    let tabMat: MetaButton | undefined;
    let tabVfx: MetaButton | undefined;
    let tabPowerup: MetaButton | undefined;
    let pagerPrev: MetaButton | undefined;
    let pagerNext: MetaButton | undefined;
    let pressedTab: 0 | 1 | 2 | null = null;
    let pressedTabQuad: 0 | 1 | 2 | 3 | null = null;
    let pressedPager: 'prev' | 'next' | null = null;
    // `[WXG-T-1331 优化]` 直接复用布局缓存钮的 box（严格零分配：⛔ 再调 `skinsTabBoxes` /
    // `skinsPagerBoxes` 生成短命临时盒对象）。
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const b = layout.buttons[i]!;
        if (b.id === 'skins-tab-bead') {
            tabBead = b;
            if (data.pressed === b) {
                pressedTab = 0;
                pressedTabQuad = 0;
            }
        } else if (b.id === 'skins-tab-mat') {
            tabMat = b;
            if (data.pressed === b) {
                pressedTab = 1;
                pressedTabQuad = 1;
            }
        } else if (b.id === 'skins-tab-vfx') {
            tabVfx = b;
            if (data.pressed === b) {
                pressedTab = 2;
                pressedTabQuad = 2;
            }
        } else if (b.id === 'skins-tab-powerup') {
            tabPowerup = b;
            if (data.pressed === b) pressedTabQuad = 3;
        } else if (b.id === 'skins-page-prev') {
            pagerPrev = b;
            if (data.pressed === b) pressedPager = 'prev';
        } else if (b.id === 'skins-page-next') {
            pagerNext = b;
            if (data.pressed === b) pressedPager = 'next';
        }
    }
    if (gateOn && tabPowerup !== undefined && tabBead !== undefined && tabMat !== undefined && tabVfx !== undefined) {
        const activeIdx: 0 | 1 | 2 | 3 = tab === 'powerup-upgrade'
            ? 3
            : tab === 'vfx-tray' ? 2 : tab === 'table-mat' ? 1 : 0;
        drawWoodQuadTabs(
            builder,
            tabBead.box,
            tabMat.box,
            tabVfx.box,
            tabPowerup.box,
            '珠面',
            '台面垫',
            '光效',
            '道具',
            activeIdx,
            pressedTabQuad,
            data.reduceMotion,
            geo,
        );
    } else if (tabBead !== undefined && tabMat !== undefined && tabVfx !== undefined) {
        drawWoodTripleTabs(
            builder,
            tabBead.box,
            tabMat.box,
            tabVfx.box,
            '珠面',
            '台面垫',
            '光效托盘',
            tab === 'vfx-tray' ? 2 : tab === 'table-mat' ? 1 : 0,
            pressedTab,
            data.reduceMotion,
            geo,
        );
    }
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const b = layout.buttons[i]!;
        if (b.id !== 'skin-tap') continue;
        if (tab === 'powerup-upgrade') {
            drawPowerupUpgradeCard(
                builder,
                b.box,
                b.slot ?? -1,
                data.powerupLevels,
                data.pressed === b,
                data.reduceMotion,
                geo,
            );
        } else if (tab === 'vfx-tray') {
            drawVfxThemeCard(
                builder,
                b.box,
                b.slot ?? 0,
                currentVfxThemeId,
                currentStyleId,
                data.pressed === b,
                data.reduceMotion,
                geo,
            );
        } else if (tab === 'table-mat') {
            drawTableMatCard(
                builder,
                b.box,
                b.slot ?? -1,
                data.skinId,
                currentStyleId,
                data.pressed === b,
                data.reduceMotion,
                geo,
            );
        } else {
            drawSkinCard(
                builder,
                b.box,
                b.slot ?? 0,
                currentStyleId,
                data.pressed === b,
                data.reduceMotion,
                geo,
            );
        }
    }
    const totalPages = skinsTotalPages(tab);
    if (totalPages > 1 && pagerPrev !== undefined && pagerNext !== undefined) {
        // 分页器标签锚位与 `skinsPagerBoxes` 同式：水平居中于两钮之间、垂直居中于钮高。
        const labelCx = (pagerPrev.box.x + pagerPrev.box.w + pagerNext.box.x) / 2;
        const labelCy = pagerPrev.box.y + pagerPrev.box.h / 2;
        drawWoodPager(
            builder,
            pagerPrev.box,
            pagerNext.box,
            labelCx,
            labelCy,
            page,
            totalPages,
            pressedPager,
            data.reduceMotion,
            geo,
        );
    }
}

/**
 * 画装扮馆主弹窗（`[WXG-T-1220 §3.1-4]`：tall 模版 0 钮 + 右上叉，标题缺省暖杏金；
 * 卡列锚定 `content`，`clipContent` 下零裁切；动效由 `modalState`/`modalProgress` 驱动）。
 */
export function drawSkinsPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    _skinsData = data;
    _skinsLayout = layout;
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 0, true), {
        titleKey: 'skins',
        title: SKINS_TITLE,
        closePressed: data.pressed?.id === 'close-skins',
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawSkinsContentLeg);
}

/**
 * `[WXG-T-1403]` 模块级静态注入表（零每帧分配）：确认页预览绘制函数由 `powerup-cards` /
 * `theme-cards` 提供、经本件单点注入（零同级 runtime 互引）；`titleKeys` 字面量在册本件
 * （`menu-plate-title` 静态门）。Raw 腿入参 = 已换算屏幕坐标（K-186，同切片头注）。
 */
const CONFIRM_DEPS: ConfirmPageDeps = Object.freeze({
    powerupIcon: drawPowerupIcon,
    effectShort: powerupEffectShort,
    tableMatTrayRaw: drawTableMatTrayRaw,
    vfxThemeTrayRaw: drawVfxThemeTrayRaw,
    fourPreviewBeads: drawFourPreviewBeads,
    titleKeys: Object.freeze({ buy: 'skinConfirmBuy', equip: 'skinConfirmEquip' }),
});

/** 体力不足页注入表：标题键 + 大号心数字体（`detailTitle` 直绘在册例外唯一一处，静态门在册本件）。 */
const STAMINA_DEPS: StaminaPageDeps = Object.freeze({
    titleKey: 'staminaEmpty',
    countFont: UI_FONT.detailTitle,
});

/** 画装扮馆二次确认弹窗（签名与切片前逐字一致；预览依赖经 `CONFIRM_DEPS` 静态注入）。 */
export function drawSkinConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    drawSkinConfirmPageImpl(builder, data, palette, layout, CONFIRM_DEPS);
}

/** 画体力不足提示弹窗（签名与切片前逐字一致；标题键与心数字体经 `STAMINA_DEPS` 注入）。 */
export function drawStaminaEmptyPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    drawStaminaEmptyPageImpl(builder, data, palette, layout, STAMINA_DEPS);
}
