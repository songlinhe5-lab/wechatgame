/**
 * `skins-content` 切片 1/4（[WXG-T-1403 · Wave F3b] spec §3.1）：道具升级卡
 * （原宿主 L96–236 搬入）：四型道具 Lv1–Lv3 效果短句单源、道具图标绘制、2×2 升级卡。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引、⛔ 严禁反引 `../skins-content.js`；
 * tuning 直连 `../../config/tuning/<subfile>.js`（禁 barrel）。`drawPowerupIcon` /
 * `powerupEffectShort` 升格为导出，由宿主注入确认页 `ConfirmPageDeps`（零跨片互引）。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { ALL_POWERUP_TYPES, DEFAULT_POWERUP_LOADOUT, POWERUP_INV_CAP_PER_TYPE, POWERUP_INV_CAP_TOTAL, POWERUP_MAX_LEVEL, powerupBuyPrice, type AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { ALL_POWERUP_TILE_TEXTURES } from '../../config/tuning/powerup-layout.js';
import { MENU_TEXTURES } from '../../config/tuning/menu-textures.js';
import { UI_CONTAINER } from '../../config/tuning/menu-shop-cat.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { totalInventoryCount, type PowerupInventory } from '../../systems/powerup-inventory.js';
import { ALL_POWERUP_LABELS } from '../../systems/powerups.js';
import { powerupUpgradeCost, type PowerupLevels } from '../../systems/powerup-upgrade.js';
import { menuBitmapReady } from '../bitmap-ready.js';
import type { MetaButton, MetaLayout, MetaViewData } from '../meta-types.js';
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
/** 与局内 `draw-powerup-band.ts` 100% 同源的九宫格切边（方案 甲 · 0 新 PNG）。 */
const POWERUP_CARD_SLICE = nineSliceFx(56, 56);
/** 模块级预分配热区槽（热路径零分配）。 */
const _buyBtns: (MetaButton | undefined)[] = [undefined, undefined, undefined, undefined];
const _upBtns: (MetaButton | undefined)[] = [undefined, undefined, undefined, undefined];
const _equipBtns: (MetaButton | undefined)[] = [undefined, undefined, undefined, undefined];
const _slotBtns: (MetaButton | undefined)[] = [undefined, undefined, undefined];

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

/** `[WXG-T-1362 / WXG-T-1451]` 道具图标绘制（统一套用局内暖木铆钉画框，缺图暖木+亚麻矢量兜底，0 新 PNG）。 */
export function drawPowerupIcon(
    builder: RenderModelBuilder,
    type: AllPowerupType,
    cx: number,
    cy: number,
    size: number,
    geo: ModalFrameGeometry,
): void {
    const x = cx - size / 2;
    const y = cy - size / 2;
    if (menuBitmapReady(MENU_TEXTURES.powerupCard9s)) {
        builder.blit(MENU_TEXTURES.powerupCard9s, x, y, size, size, { fx: POWERUP_CARD_SLICE });
    } else {
        builder.rect(x, y, size, size, {
            fill: WOOD_CONTROL_INK.contentBg,
            stroke: WOOD_CONTROL_INK.contentBorder,
            lineWidth: frameLen(geo, 3),
            radius: frameLen(geo, UI_CONTAINER.radiusCard),
        });
        const pad = size * 0.08;
        builder.rect(x + pad, y + pad, size - pad * 2, size - pad * 2, {
            fill: WOOD_CONTROL_INK.linenBg,
            stroke: WOOD_CONTROL_INK.linenBorder,
            lineWidth: frameLen(geo, 2),
            radius: frameLen(geo, Math.max(4, UI_CONTAINER.radiusCard - 4)),
        });
    }
    const inner = size * 0.7;
    const iconTex = ALL_POWERUP_TILE_TEXTURES[type];
    if (menuBitmapReady(iconTex)) {
        builder.blit(iconTex, cx - inner / 2, cy - inner / 2, inner, inner);
        return;
    }
    builder.text(cx, cy, ALL_POWERUP_LABELS[type].slice(0, 1), {
        fill: WALNUT_INSET,
        font: frameFont(geo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
    });
}

/**
 * `[WXG-T-1451 / 2026-12-30 用户拍板 A]` 顶部「上阵 3/3」携带替换条 + 下方 4 行紧凑工坊卡
 * （行高 146 / 步距 156；左图标+上阵胶囊 / 中名称+LvN+库存+功效 / 右买+升双钮）。
 * 按钮坐标直接复用 `layout.buttons` 同源热区，模块级 scratch 槽保证热路径零分配。
 */
export function drawPowerupRowCards(
    builder: RenderModelBuilder,
    layout: MetaLayout,
    data: MetaViewData,
    geo: ModalFrameGeometry,
    rowX: number,
    rowW: number,
): void {
    for (let i = 0; i < 4; i += 1) {
        _buyBtns[i] = undefined;
        _upBtns[i] = undefined;
        _equipBtns[i] = undefined;
    }
    for (let s = 0; s < 3; s += 1) _slotBtns[s] = undefined;
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const b = layout.buttons[i]!;
        const s = b.slot ?? -1;
        if (b.id === 'skin-powerup-slot' && s >= 0 && s < 3) _slotBtns[s] = b;
        else if (s < 0 || s >= 4) continue;
        else if (b.id === 'skin-powerup-buy') _buyBtns[s] = b;
        else if (b.id === 'skin-powerup-upgrade') _upBtns[s] = b;
        else if (b.id === 'skin-powerup-equip') _equipBtns[s] = b;
    }
    const activeSlots = data.activePowerupSlots ?? DEFAULT_POWERUP_LOADOUT;
    const pendingSlot = data.powerupSwapPendingSlot ?? null;
    const pendingType = data.powerupSwapPendingType ?? null;
    const selectingTarget = pendingSlot !== null || pendingType !== null;

    // 顶部「上阵 3/3」替换条
    const s0 = _slotBtns[0];
    if (s0) {
        const stripY = s0.box.y - 5;
        const stripH = 78;
        drawSkinContentFrame(builder, frameX(geo, rowX), frameY(geo, stripY), frameLen(geo, rowW), frameLen(geo, stripH), selectingTarget);
        builder.text(frameX(geo, rowX + 18), frameY(geo, stripY + stripH * 0.62), selectingTarget ? '点槽替换' : '上阵 3/3', {
            fill: selectingTarget ? GOLD_ACCENT : WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.plateSub),
            align: 'left',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        builder.text(frameX(geo, rowX + 18), frameY(geo, stripY + stripH * 0.28), pendingType !== null ? '选目标槽' : pendingSlot !== null ? '再点卡/槽' : '点卡换阵', {
            fill: WARM_CREAM_SUB,
            font: frameFont(geo, UI_FONT.badge),
            align: 'left',
            baseline: 'middle',
        });
        for (let s = 0; s < 3; s += 1) {
            const btn = _slotBtns[s];
            const slotType = activeSlots[s];
            if (!btn || !slotType) continue;
            const isHi = pendingSlot === s || pendingType !== null;
            const bx = frameX(geo, btn.box.x);
            const by = frameY(geo, btn.box.y);
            const bw = frameLen(geo, btn.box.w);
            const bh = frameLen(geo, btn.box.h);
            builder.rect(bx, by, bw, bh, {
                fill: isHi ? WOOD_CONTROL_INK.contentBg : WALNUT_INSET,
                stroke: isHi ? GOLD_ACCENT : WOOD_CONTROL_INK.contentBorder,
                lineWidth: frameLen(geo, isHi ? 3 : 2),
                radius: frameLen(geo, 12),
            });
            drawPowerupIcon(builder, slotType, bx + bw / 2, by + bh * 0.62, frameLen(geo, 42), geo);
            builder.text(bx + bw / 2, by + frameLen(geo, 12), ALL_POWERUP_LABELS[slotType].slice(0, 3), {
                fill: isHi ? GOLD_ACCENT : WOOD_CONTENT_TEXT,
                font: frameFont(geo, UI_FONT.badge),
                align: 'center',
                baseline: 'middle',
            });
        }
    }

    const inv = data.powerupInventory;
    const total = inv ? totalInventoryCount(inv) : 0;
    const infoX = rowX + 132;
    for (let slot = 0; slot < ALL_POWERUP_TYPES.length; slot += 1) {
        const type = ALL_POWERUP_TYPES[slot];
        const buyBtn = _buyBtns[slot];
        const upBtn = _upBtns[slot];
        const equipBtn = _equipBtns[slot];
        if (!type || !buyBtn || !upBtn) continue;
        const rowY = upBtn.box.y - 14;
        const rowH = 146;
        const level = data.powerupLevels?.[type] ?? 1;
        const full = level >= POWERUP_MAX_LEVEL;
        const cost = powerupUpgradeCost(level, type);
        const buyPrice = powerupBuyPrice(type);
        const stock = inv?.[type] ?? 0;
        const bagFull = stock >= POWERUP_INV_CAP_PER_TYPE || total >= POWERUP_INV_CAP_TOTAL;
        const equippedIdx = activeSlots.indexOf(type);
        const equipped = equippedIdx >= 0;
        const isPendingCard = pendingType === type || (equipped && pendingSlot === equippedIdx);

        drawSkinContentFrame(builder, frameX(geo, rowX), frameY(geo, rowY), frameLen(geo, rowW), frameLen(geo, rowH), full || isPendingCard);
        const iconCx = frameX(geo, rowX + 14 + 52);
        drawPowerupIcon(builder, type, iconCx, frameY(geo, rowY + rowH - 56), frameLen(geo, 88), geo);

        // 图标下方内联「已上阵 / 替换上阵」状态胶囊（同热区 `skin-powerup-equip`）
        const eqPressed = equipBtn !== undefined && data.pressed === equipBtn;
        const eqW = frameLen(geo, 96);
        const eqH = frameLen(geo, 28);
        const eqX = iconCx - eqW / 2;
        const eqY = frameY(geo, rowY + 14 + (eqPressed ? -1 : 0));
        builder.rect(eqX, eqY, eqW, eqH, {
            fill: equipped ? GOLD_ACCENT : isPendingCard ? WOOD_CONTROL_INK.confirmBg : WALNUT_INSET,
            stroke: equipped || isPendingCard ? WOOD_CONTROL_INK.confirmHiStroke : WOOD_CONTROL_INK.contentBorder,
            lineWidth: frameLen(geo, 2),
            radius: frameLen(geo, 14),
        });
        builder.text(eqX + eqW / 2, eqY + eqH / 2, equipped ? '已上阵' : pendingType === type ? '待替换' : '替换上阵', {
            fill: equipped ? WALNUT_INSET : WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.badge),
            align: 'center',
            baseline: 'middle',
        });

        // 顶行：道具名 bold 28px + 暖金等级胶囊 bold 20px
        const topY = rowY + rowH - 34;
        builder.text(frameX(geo, infoX), frameY(geo, topY), ALL_POWERUP_LABELS[type], {
            fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.labelBold), align: 'left', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        const pillW = frameLen(geo, 52);
        const pillH = frameLen(geo, 26);
        const pillX = frameX(geo, infoX + 120);
        const pillY = frameY(geo, topY - 13);
        builder.rect(pillX, pillY, pillW, pillH, {
            fill: GOLD_ACCENT, stroke: WOOD_CONTROL_INK.contentBorder, lineWidth: frameLen(geo, 2), radius: frameLen(geo, 13),
        });
        builder.text(pillX + pillW / 2, pillY + pillH / 2, `Lv${level}`, {
            fill: WALNUT_INSET, font: frameFont(geo, UI_FONT.finishRing), align: 'center', baseline: 'middle',
        });

        // 中行：库存 bold 22px
        builder.text(frameX(geo, infoX), frameY(geo, rowY + rowH / 2 - 4), `库存 ${stock}/${POWERUP_INV_CAP_PER_TYPE}`, {
            fill: stock >= POWERUP_INV_CAP_PER_TYPE ? GOLD_ACCENT : stock > 0 ? WOOD_CONTENT_TEXT : WARM_CREAM_SUB,
            font: frameFont(geo, UI_FONT.plateSub), align: 'left', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });

        // 底行：功效短句 22px
        builder.text(frameX(geo, infoX), frameY(geo, rowY + 30), powerupEffectShort(type, level), {
            fill: WARM_CREAM_SUB, font: frameFont(geo, UI_FONT.cell), align: 'left', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });

        // 右区：双独立按钮（上直购囤货 / 下永久升阶）
        drawSkinActionButton(
            builder, frameX(geo, buyBtn.box.x), frameY(geo, buyBtn.box.y), frameLen(geo, buyBtn.box.w), frameLen(geo, buyBtn.box.h),
            bagFull ? '已满仓' : `买1件 ${buyPrice}豆`, frameFont(geo, UI_FONT.plateSub), 'confirm', false,
            data.pressed === buyBtn, data.reduceMotion, bagFull,
        );
        drawSkinActionButton(
            builder, frameX(geo, upBtn.box.x), frameY(geo, upBtn.box.y), frameLen(geo, upBtn.box.w), frameLen(geo, upBtn.box.h),
            full ? '已满阶' : `升Lv${level + 1} ${cost ?? 0}豆`, frameFont(geo, UI_FONT.plateSub), 'confirm', false,
            data.pressed === upBtn, data.reduceMotion, full,
        );
    }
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
