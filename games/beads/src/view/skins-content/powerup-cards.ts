/**
 * `skins-content` 切片 1/4（[WXG-T-1403 · Wave F3b] spec §3.1）：道具升级卡
 * （原宿主 L96–236 搬入）：四型道具 Lv1–Lv3 效果短句单源、道具图标绘制、2×2 升级卡。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引、⛔ 严禁反引 `../skins-content.js`；
 * tuning 直连 `../../config/tuning/<subfile>.js`（禁 barrel）。`drawPowerupIcon` /
 * `powerupEffectShort` 升格为导出，由宿主注入确认页 `ConfirmPageDeps`（零跨片互引）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { ALL_POWERUP_TYPES, POWERUP_INV_CAP_PER_TYPE, POWERUP_MAX_LEVEL, powerupBuyPrice, type AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { ALL_POWERUP_TILE_TEXTURES } from '../../config/tuning/powerup-layout.js';
import { UI_CONTAINER } from '../../config/tuning/menu-shop-cat.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import type { PowerupInventory } from '../../systems/powerup-inventory.js';
import { ALL_POWERUP_LABELS } from '../../systems/powerups.js';
import { powerupUpgradeCost, type PowerupLevels } from '../../systems/powerup-upgrade.js';
import { menuBitmapReady } from '../bitmap-ready.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../modal-frame.js';
import type { SettingsBox } from '../settings-content.js';
import { UI_FONT, pressOffset } from '../ui-theme.js';
import {
    TEXT_SHADOW_DARK,
    WOOD_CONTENT_TEXT,
    drawWoodActionButton as drawSkinActionButton,
    drawWoodContentFrame as drawSkinContentFrame,
} from '../wood-controls.js';

/** `geo` 缺省的恒等几何帧（同宿主 `IDENTITY_GEO`，`scale === 1` ⇒ 恒等腿零漂移零分配）。 */
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

/** 卡内节奏（与宿主其余卡片切片同值，纯常量重复 ⇒ 零跨片依赖）。 */
const CARD_PAD = 14;
const CARD_TITLE_H = 34;
const CARD_BTN_H = 48;

/** 暖木内容区色（模块级预派生 ⇒ 热路径零分配，单源 = `WOOD_CONTROL_INK`）。 */
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;

/** `[WXG-T-1362 / WXG-T-1450]` 四型道具 Lv1–Lv3 效果短句（单源：卡片与确认页共用；v2.38 对齐）。 */
const POWERUP_EFFECT_SHORT: Readonly<Record<AllPowerupType, readonly [string, string, string]>> = {
    windowRestore: ['6×6 密集窗', '6×7 加权窗', '7×7 加权窗'],
    randomRestore: ['随机归 16 颗', '随机归 20 颗', '随机归 25 颗'],
    trayRestore: ['清托盘+避选色', '双避让+直归4珠', '双避让+直归8珠'],
    hourglass: ['冻结 15–30 秒', '冻结 20–38 秒', '冻结 25–45 秒'],
};

/** `[WXG-T-1362]` 取某型道具某等级的短句（越界等级按 1 / 满阶钳制）。 */
export function powerupEffectShort(type: AllPowerupType, level: number): string {
    const row = POWERUP_EFFECT_SHORT[type];
    if (!row) return '';
    return level >= POWERUP_MAX_LEVEL ? row[2] : level >= 2 ? row[1] : row[0];
}

/** `[WXG-T-1362]` 道具图标绘制（位图就绪 blit / 缺图暖木矢量兜底，0 PNG 新增）。 */
export function drawPowerupIcon(
    builder: RenderModelBuilder,
    type: AllPowerupType,
    cx: number,
    cy: number,
    size: number,
    geo: ModalFrameGeometry,
): void {
    const iconTex = ALL_POWERUP_TILE_TEXTURES[type];
    if (menuBitmapReady(iconTex)) {
        builder.blit(iconTex, cx - size / 2, cy - size / 2, size, size);
        return;
    }
    builder.rect(cx - size / 2, cy - size / 2, size, size, {
        fill: WOOD_CONTROL_INK.walnutInset,
        stroke: WOOD_CONTROL_INK.contentBorder,
        lineWidth: frameLen(geo, 3),
        radius: frameLen(geo, UI_CONTAINER.radiusCard),
    });
    builder.text(cx, cy, ALL_POWERUP_LABELS[type].slice(0, 1), {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
    });
}

/**
 * `[WXG-T-1362]` 画一张道具升级卡（2×2 陈列；与台面垫/光效卡同卡槽几何）：
 * 名称 + 图标 + 当前等级徽章 + 当前效果短句 + 底部状态钮（`升级 400 豆` / `升级 800 豆` / `已满阶`）。
 */
export function drawPowerupUpgradeCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    powerupIndex: number,
    levels: PowerupLevels | undefined,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
    inventory?: PowerupInventory,
): void {
    const type = ALL_POWERUP_TYPES[powerupIndex];
    if (!type) return;
    const level = levels?.[type] ?? 1;
    const full = level >= POWERUP_MAX_LEVEL;
    const cost = powerupUpgradeCost(level, type);
    const buyPrice = powerupBuyPrice(type);
    const stock = inventory?.[type] ?? 0;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;
    const cx = card.x + card.w / 2;

    drawSkinContentFrame(
        builder,
        frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h),
        full,
    );

    builder.text(
        frameX(geo, cx),
        frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy),
        ALL_POWERUP_LABELS[type],
        {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.body),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        },
    );

    const midTop = top - CARD_PAD - CARD_TITLE_H;
    const midBottom = card.y + CARD_PAD + CARD_BTN_H;
    const midH = midTop - midBottom;
    const iconSize = frameLen(geo, 64);
    const iconCx = frameX(geo, cx);
    const iconCy = frameY(geo, midBottom + midH * 0.66 + dy);
    drawPowerupIcon(builder, type, iconCx, iconCy, iconSize, geo);

    // 当前等级徽章（暖金胶囊）：`[T-Fix-01]` 必须落在图标**右缘外侧净空**——图标走
    // `builder.blit` 进 `BlitLayerUI`、胶囊走 `Graphics`，真机同容器 `BlitLayerUI > Graphics`
    // （同 `play-page.ts:3014/4414` 口径）⇒ 压在图标内部会被位图吞掉底框只剩文字。
    const badgeW = frameLen(geo, 44);
    const badgeH = frameLen(geo, 24);
    const badgeX = iconCx + iconSize / 2 + frameLen(geo, 8);
    const badgeY = iconCy - badgeH / 2;
    builder.rect(badgeX, badgeY, badgeW, badgeH, {
        fill: GOLD_ACCENT,
        stroke: WOOD_CONTROL_INK.contentBorder,
        lineWidth: frameLen(geo, 2),
        radius: badgeH / 2,
    });
    builder.text(badgeX + badgeW / 2, badgeY + badgeH / 2, `Lv${level}`, {
        fill: WALNUT_INSET,
        font: frameFont(geo, UI_FONT.badge),
        align: 'center',
        baseline: 'middle',
    });

    // 库存轻标（图标左缘外侧净空，避免压入位图区）
    builder.text(
        iconCx - iconSize / 2 - frameLen(geo, 8),
        iconCy,
        `库 ${stock}/${POWERUP_INV_CAP_PER_TYPE}`,
        {
            fill: stock >= POWERUP_INV_CAP_PER_TYPE ? GOLD_ACCENT : WARM_CREAM_SUB,
            font: frameFont(geo, UI_FONT.badge),
            align: 'right',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        },
    );

    builder.text(
        frameX(geo, cx),
        frameY(geo, midBottom + midH * 0.17 + dy),
        powerupEffectShort(type, level),
        {
            fill: WARM_CREAM_SUB,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        },
    );

    drawSkinActionButton(
        builder,
        frameX(geo, card.x + CARD_PAD),
        frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2),
        frameLen(geo, CARD_BTN_H),
        full ? `买1件 ${buyPrice}豆` : `买${buyPrice} · 升${cost ?? 0}`,
        frameFont(geo, UI_FONT.cell),
        'confirm',
        false,
        pressed,
        reduceMotion,
        false,
    );
}
