/**
 * `[2026-12-30]` 装扮馆弹窗版面切片（自 `view/meta-layout/secondary-overlays.ts` 迁出，
 * 保持 `secondary-overlays.ts` 低于 R-7 500 行上限）。
 *
 * 纪律：⛔ 反引宿主 `../meta-layout.js`、⛔ 同级互引 `./secondary-overlays.js`；
 * tuning 一律直连 `../../config/tuning/*.js`（零 barrel）。
 */
import { DESIGN_W, liveDesignHeight } from '../../config/tuning/layout.js';
import { ALL_POWERUP_TYPES } from '../../config/tuning/gameplay-powerups.js';
import { computeDialogLayout, type DialogBox } from '../../config/tuning/dialog.js';
import { SKINS_PAGE_SIZE, skinCardBoxesFor, skins3TabBoxes, skins4TabBoxes, skinsPagerBoxes, skinsTotalPages } from '../skins-geometry.js';
import type { Box, MetaAction, MetaButton, MetaLayout, SkinsTabKind } from '../meta-types.js';

const mkBox = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

function dismissBand(plate: DialogBox, id: MetaAction): MetaButton[] {
    const topH = Math.max(0, liveDesignHeight() - plate.y - plate.h);
    return [
        { id, box: mkBox(0, plate.y + plate.h, DESIGN_W, topH) },
        { id, box: mkBox(0, 0, DESIGN_W, plate.y) },
        { id, box: mkBox(0, plate.y, plate.x, plate.h) },
        { id, box: mkBox(plate.x + plate.w, plate.y, DESIGN_W - plate.x - plate.w, plate.h) },
    ];
}

/**
 * `[WXG-T-363 · ux v1.57]` 装扮馆弹窗：复用 tall 模版底板 + 页签 / 卡片 / 4 选 3 替换条热区 +
 * 右上角凹槽 ✕（`close-skins`）+ 牌外四条贴边带关闭（`dismiss-skins`）。
 */
export function skinsLayout(tab: SkinsTabKind = 'bead-style', page = 0, powerupUpgradeEnabled = false): MetaLayout {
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
        // `[2026-12-30 用户拍板 A]` 顶部「当前携带 3/3」预览替换条 + 下方 4 行工坊卡（每行高 146，步距 156）。
        const slotW = 96;
        const slotH = 68;
        const slotGap = 12;
        const stripTop = content.y + content.h - 74;
        const stripY = stripTop - 78;
        const slotsRight = content.x + content.w - 14;
        const slotsStartX = slotsRight - (slotW * 3 + slotGap * 2);
        for (let s = 0; s < 3; s += 1) {
            buttons.push({
                id: 'skin-powerup-slot',
                slot: s,
                box: mkBox(slotsStartX + s * (slotW + slotGap), stripY + 5, slotW, slotH),
            });
        }
        const btnX = content.x + content.w - 14 - 152;
        const rowsTop = stripY - 10;
        for (let i = 0; i < ALL_POWERUP_TYPES.length; i++) {
            const rowY = rowsTop - 146 - i * 156;
            buttons.push(
                { id: 'skin-powerup-equip', slot: i, box: mkBox(content.x + 12, rowY + 14, 108, 118) },
                { id: 'skin-powerup-buy', slot: i, box: mkBox(btnX, rowY + 78, 152, 54) },
                { id: 'skin-powerup-upgrade', slot: i, box: mkBox(btnX, rowY + 14, 152, 54) },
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
