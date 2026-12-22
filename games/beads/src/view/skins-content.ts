/**
 * SkinsContent — 装扮馆弹窗与二次确认弹窗（**WXG-T-363** · 正本 = `design/ux/ux-spec.md` v1.58 §3.8）。
 *
 * 对齐 Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `429:36`「装扮馆」定稿：
 * - 装扮馆主弹窗自 `[WXG-T-1220 §3.1-4]` 起整版走 `drawDialogTemplate`（tall / 0 钮 / 右上叉 /
 *   `clipContent`），底板与标题单源 = `computeDialogLayout('tall', 0, true)`；
 * - 二次确认弹窗（`skin-confirm` / `stamina-empty`）自 `[WXG-T-1220 §3.2-1/§3.2-6]` 起整版走
 *   `drawDialogTemplate`（medium / 2–3 钮 / 右上叉 / `contentFrame`），底板与钮行单源
 *   = `computeDialogLayout('medium', n, true)`；
 * - 装扮馆卡片背景与确认弹窗内容框共用 {@link drawSkinContentFrame}（选关暖木凹槽风 + 四周统一黄边）；
 * - 所有操作按钮共用 {@link drawSkinActionButton}（焦糖橡木 / 暖米浅木立体胶囊 + 程序化黄色 Highlight 态）。
 *
 * ⛔ 不持有状态：数据由调用方每帧传入；版式由传入的 plate 派生（L5 / 热路径零分配）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import {
    ALL_POWERUP_TILE_TEXTURES,
    ALL_POWERUP_TYPES,
    BEAD_STYLE_PRICES_COINS,
    HEART_AD_DAILY_LIMIT,
    HEART_AD_GAIN,
    MATERIAL_TRIAL_AD_DAILY_LIMIT,
    POWERUP_MAX_LEVEL,
    SKIN_PRICES_COINS,
    STAMINA_START_COST,
    UI_CONTAINER,
    VFX_THEME_PRICES_COINS,
    beadStyleLabel,
    discountedCosmeticPrice,
    type AllPowerupType,
} from '../config/tuning.js';
import { ALL_POWERUP_LABELS } from '../systems/powerups.js';
import { powerupUpgradeCost, type PowerupLevels } from '../systems/powerup-upgrade.js';
import { DEFAULT_BEAD_STYLE_ID, skinHallStyleIds } from '../config/bead-styles/registry.js';
import { registeredSkins, type BeadsSkin } from '../config/skins/registry.js';
import { DEFAULT_VFX_THEME_ID, registeredVfxThemes, type VfxTheme } from '../config/vfx-themes.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { drawFilledBead } from './bead-render.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { starPointsInto } from './shape-utils.js';
import type { MetaButton, MetaLayout, MetaViewData, SkinsTabKind } from './meta-types.js';
// `[WXG-T-1220 §3.1-4 / §3.2-1]` 装扮馆与二次确认弹窗整版切 `DialogTemplate` 单源（几何 + 绘制 + 动效 + 钮行同源）。
import {
    computeDialogLayout,
    drawDialogTemplate,
    type DialogBox,
    type MutableDialogButtonSpec,
} from './dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { type BeadsPalette, withAlpha } from './palette.js';
import type { SettingsBox } from './settings-content.js';
import {
    SKIN_CARD_GRID,
    SKIN_CONFIRM_GEO,
    skinCardBoxes,
    skinConfirmPlate,
    skinsTotalPages,
} from './skins-geometry.js';
import { UI_FONT, pressOffset } from './ui-theme.js';
// 木面控件单源（内容框 / 通用按钮 / 字色）：装扮馆与签到、好友榜共用同一套画法。
import {
    TEXT_SHADOW_DARK,
    WOOD_CONTENT_TEXT,
    drawWoodActionButton as drawSkinActionButton,
    drawWoodContentFrame as drawSkinContentFrame,
    drawWoodPager,
    drawWoodQuadTabs,
    drawWoodTripleTabs,
} from './wood-controls.js';

export { SKIN_CARD_GRID, SKIN_CONFIRM_GEO, skinCardBoxes, skinConfirmPlate };

/** 标题：`tokens.md §7` 无对应键 ⇒ 承 `SIGNIN_TITLE` 判例维持字面（⛔ 不为此新造令牌）。 */
export const SKINS_TITLE = '装扮馆';

/** `geo` 缺省的恒等几何帧（`scale === 1` ⇒ 各 `frame*` 走恒等腿，零漂移零分配）。 */
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

/** 卡内节奏（三段布局：名称 / 单行 4 颗放大珠子 / 底部共用操作按钮）。 */
const CARD_PAD = 14;
const CARD_TITLE_H = 34;
const CARD_BTN_H = 48;
const CARD_BEAD_SIZE = 40;
const CARD_BEAD_GAP = 6;
/** 台面垫卡托盘高度 / 托盘内默认彩豆尺寸（设计 px）。 */
const TABLE_MAT_CARD_TRAY_H = 96;
const TABLE_MAT_CARD_BEAD = 24;
/** 确认页放大台面垫托盘预览尺寸（设计 px）。 */
const CONFIRM_MAT_TRAY_W = 230;
const CONFIRM_MAT_TRAY_H = 116;
const CONFIRM_MAT_BEAD = 30;
/** 4 颗不同颜色的固定色槽索引（红 / 黄 / 蓝 / 绿，模块级零分配）。 */
const PREVIEW_COLOR_INDICES: readonly number[] = [0, 1, 2, 3];

/** `[WXG-T-1362]` 四型道具 Lv1–Lv3 效果短句（单源：卡片与确认页共用；⛔ 视图外另写）。 */
const POWERUP_EFFECT_SHORT: Readonly<Record<AllPowerupType, readonly [string, string, string]>> = {
    windowRestore: ['6×6 密集窗', '6×6 选色加权', '7×7 选色加权'],
    randomRestore: ['随机归 12 颗', '随机归 15 颗', '随机归 18 颗'],
    trayRestore: ['清托盘+避选色', '双避让+直归1珠', '双避让+直归2珠'],
    hourglass: ['冻结 12–24 秒', '冻结 14–26 秒', '冻结 16–28 秒'],
};

/** `[WXG-T-1362]` 取某型道具某等级的短句（越界等级按 1 / 满阶钳制）。 */
function powerupEffectShort(type: AllPowerupType, level: number): string {
    const row = POWERUP_EFFECT_SHORT[type];
    if (!row) return '';
    return level >= POWERUP_MAX_LEVEL ? row[2] : level >= 2 ? row[1] : row[0];
}

/** `[WXG-T-1362]` 道具图标绘制（位图就绪 blit / 缺图暖木矢量兜底，0 PNG 新增）。 */
function drawPowerupIcon(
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
): void {
    const type = ALL_POWERUP_TYPES[powerupIndex];
    if (!type) return;
    const level = levels?.[type] ?? 1;
    const full = level >= POWERUP_MAX_LEVEL;
    const cost = powerupUpgradeCost(level);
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
        full ? '已满阶' : `升级 ${cost ?? 0} 豆`,
        frameFont(geo, UI_FONT.label),
        'confirm',
        false,
        pressed,
        reduceMotion,
        full,
    );
}

/**
 * 拥有态查询（宿主注入：`BeadsShell` → `MetaState.ownsSkin`）。
 * 缺省全 `false` ⇒ 未买断态显示解锁价、⛔ 视图不自言「已拥有」（同位图腿的保守口径）。
 */
let _skinOwned: (skinId: string) => boolean = () => false;
export function setSkinOwnedResolver(fn?: (skinId: string) => boolean): void {
    _skinOwned = fn ?? (() => false);
}

/** `[WXG-T-1331]` 台面垫拥有态查询（独立槽位，不影响 `setSkinOwnedResolver`）。 */
let _tableMatOwned: (skinId: string) => boolean = () => false;
export function setTableMatOwnedResolver(fn?: (skinId: string) => boolean): void {
    _tableMatOwned = fn ?? (() => false);
}

/** `[WXG-T-1357]` 光效托盘拥有态查询（独立槽位，不影响另两槽）。 */
let _vfxThemeOwned: (vfxThemeId: string) => boolean = () => false;
export function setVfxThemeOwnedResolver(fn?: (vfxThemeId: string) => boolean): void {
    _vfxThemeOwned = fn ?? (() => false);
}

/** `[WXG-T-1357]` 光效托盘卡按钮文案四态（同珠面/台面垫口径，价目读 `VFX_THEME_PRICES_COINS`）。 */
function vfxThemeStatusText(theme: VfxTheme, currentVfxThemeId: string): string {
    if (theme.id === currentVfxThemeId) return '穿戴中';
    if (_vfxThemeOwned(theme.id)) return '穿戴';
    const price = VFX_THEME_PRICES_COINS[theme.id];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/** 台面垫卡按钮文案四态（同珠面卡口径，价目读 `SKIN_PRICES_COINS`）。 */
function tableMatStatusText(skin: BeadsSkin, currentSkinId: string): string {
    if (skin.id === currentSkinId) return '穿戴中';
    if (_tableMatOwned(skin.id)) return '穿戴';
    const price = SKIN_PRICES_COINS[skin.id];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/** 台面垫托盘色板预览（低饱和底 + 框线 + 2×2 迷你槽格 + 1 颗默认彩豆；零裸 hex）。
 * 入参为已按 `geo` 换算后的屏幕坐标与尺寸（规避动画帧重复换算）。 */
function drawTableMatTrayRaw(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    sw: number,
    sh: number,
    skin: BeadsSkin,
    beadStyleId: string,
    beadSizePx: number,
    geo: ModalFrameGeometry,
): void {
    const pad = frameLen(geo, 10);
    const gap = frameLen(geo, 6);
    const cellW = (sw - pad * 2 - gap) / 2;
    const cellH = (sh - pad * 2 - gap) / 2;
    const tokens = skin.tokens;
    builder.rect(x, y, sw, sh, {
        fill: tokens.background,
        stroke: tokens.panelBorder,
        lineWidth: frameLen(geo, 3),
        radius: frameLen(geo, UI_CONTAINER.radiusCard),
    });
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
            builder.rect(
                x + pad + c * (cellW + gap),
                y + pad + (1 - r) * (cellH + gap),
                cellW,
                cellH,
                {
                    fill: tokens.slot,
                    stroke: tokens.slotBorder,
                    lineWidth: frameLen(geo, 2),
                    radius: frameLen(geo, UI_CONTAINER.radiusChip),
                },
            );
        }
    }
    drawFilledBead(builder, x + sw / 2, y + sh / 2, 0, { size: beadSizePx, styleId: beadStyleId });
}

function drawTableMatTray(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    w: number,
    h: number,
    skin: BeadsSkin,
    beadStyleId: string,
    beadSize: number,
    geo: ModalFrameGeometry,
): void {
    const sw = frameLen(geo, w);
    const sh = frameLen(geo, h);
    drawTableMatTrayRaw(
        builder,
        frameX(geo, cx) - sw / 2,
        frameY(geo, cy) - sh / 2,
        sw,
        sh,
        skin,
        beadStyleId,
        frameLen(geo, beadSize),
        geo,
    );
}

/** 画一张台面垫卡（与珠面卡同卡槽几何：名称 + 低饱和色板托盘 + 底部状态钮）。 */
export function drawTableMatCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    skinIndex: number,
    currentSkinId: string,
    beadStyleId: string,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const skin = registeredSkins()[skinIndex];
    if (!skin) return;
    const equipped = skin.id === currentSkinId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    drawSkinContentFrame(
        builder,
        frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h),
        equipped,
    );

    builder.text(
        frameX(geo, card.x + card.w / 2),
        frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy),
        skin.label,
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
    const trayW = card.w - CARD_PAD * 2;
    const trayH = Math.min(TABLE_MAT_CARD_TRAY_H, midTop - midBottom - 8);
    drawTableMatTray(
        builder,
        card.x + card.w / 2,
        (midTop + midBottom) / 2 + dy,
        trayW,
        trayH,
        skin,
        beadStyleId,
        TABLE_MAT_CARD_BEAD,
        geo,
    );

    drawSkinActionButton(
        builder,
        frameX(geo, card.x + CARD_PAD),
        frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2),
        frameLen(geo, CARD_BTN_H),
        tableMatStatusText(skin, currentSkinId),
        frameFont(geo, UI_FONT.label),
        'confirm',
        equipped,
        pressed,
        reduceMotion,
    );
}

/** `[WXG-T-1357]` 菱形微星写槽（4 角星 = 8 顶点 = 16 浮点，模块级复用零分配）。 */
const VFX_SPARK_POINTS: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

/**
 * `[WXG-T-1357]` 程序化双层迷你光效托盘预览（0 PNG）：出彩外框 + 哑光素底内槽 +
 * 2×2 深墨细槽环（`alpha 0.28`）+ 2 颗默认预览彩豆 + 右上角 1 枚菱形微星。
 * 入参为已按 `geo` 换算后的屏幕坐标与尺寸（热路径零分配，零裸 hex）。
 */
function drawVfxThemeTrayRaw(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    sw: number,
    sh: number,
    theme: VfxTheme,
    beadStyleId: string,
    beadSizePx: number,
    geo: ModalFrameGeometry,
): void {
    const pad = frameLen(geo, 10);
    const gap = frameLen(geo, 6);
    const innerX = x + pad;
    const innerY = y + pad;
    const innerW = sw - pad * 2;
    const innerH = sh - pad * 2;
    builder.rect(x, y, sw, sh, {
        fill: theme.trayOuterFrame,
        stroke: theme.trayOuterBorder,
        lineWidth: frameLen(geo, 3),
        radius: frameLen(geo, UI_CONTAINER.radiusCard),
    });
    builder.rect(innerX, innerY, innerW, innerH, {
        fill: theme.trayInnerWell,
        stroke: theme.trayOuterBorder,
        lineWidth: frameLen(geo, 2),
        radius: frameLen(geo, 12),
    });
    const cellW = (innerW - gap) / 2;
    const cellH = (innerH - gap) / 2;
    const ringR = Math.min(cellW, cellH) * 0.34;
    const ringStroke = withAlpha(theme.traySlotRing, 0.28);
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
            const cellX = innerX + c * (cellW + gap);
            const cellY = innerY + (1 - r) * (cellH + gap);
            builder.circle(cellX + cellW / 2, cellY + cellH / 2, ringR, {
                stroke: ringStroke,
                lineWidth: frameLen(geo, 1.5),
            });
            if ((r === 0 && c === 0) || (r === 1 && c === 1)) {
                drawFilledBead(
                    builder,
                    cellX + cellW / 2,
                    cellY + cellH / 2,
                    r === 0 ? PREVIEW_COLOR_INDICES[0]! : PREVIEW_COLOR_INDICES[1]!,
                    { size: beadSizePx, styleId: beadStyleId },
                );
            }
        }
    }
    const sparkR = Math.max(frameLen(geo, 5), Math.min(sw, sh) * 0.09);
    const sx = x + sw - pad - sparkR;
    const sy = y + sh - pad - sparkR;
    starPointsInto(VFX_SPARK_POINTS, sx, sy, sparkR, 4, 45);
    builder.polygon(VFX_SPARK_POINTS, { fill: theme.vfxAccent }, 16);
}

function drawVfxThemeTray(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    w: number,
    h: number,
    theme: VfxTheme,
    beadStyleId: string,
    beadSize: number,
    geo: ModalFrameGeometry,
): void {
    const sw = frameLen(geo, w);
    const sh = frameLen(geo, h);
    drawVfxThemeTrayRaw(
        builder,
        frameX(geo, cx) - sw / 2,
        frameY(geo, cy) - sh / 2,
        sw,
        sh,
        theme,
        beadStyleId,
        frameLen(geo, beadSize),
        geo,
    );
}

/** `[WXG-T-1357]` 画一张光效托盘卡（与台面垫卡同卡槽几何：名称 + 程序化迷你托盘 + 底部状态钮）。 */
export function drawVfxThemeCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    themeIndex: number,
    currentVfxThemeId: string,
    beadStyleId: string,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const theme = registeredVfxThemes()[themeIndex];
    if (!theme) return;
    const equipped = theme.id === currentVfxThemeId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    drawSkinContentFrame(
        builder,
        frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h),
        equipped,
    );

    builder.text(
        frameX(geo, card.x + card.w / 2),
        frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy),
        theme.label,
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
    const trayW = card.w - CARD_PAD * 2;
    const trayH = Math.min(TABLE_MAT_CARD_TRAY_H, midTop - midBottom - 8);
    drawVfxThemeTray(
        builder,
        card.x + card.w / 2,
        (midTop + midBottom) / 2 + dy,
        trayW,
        trayH,
        theme,
        beadStyleId,
        TABLE_MAT_CARD_BEAD,
        geo,
    );

    drawSkinActionButton(
        builder,
        frameX(geo, card.x + CARD_PAD),
        frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2),
        frameLen(geo, CARD_BTN_H),
        vfxThemeStatusText(theme, currentVfxThemeId),
        frameFont(geo, UI_FONT.label),
        'confirm',
        equipped,
        pressed,
        reduceMotion,
    );
}

/**
 * 状态按钮文案四态（ux v1.58 §3.8）：`穿戴中` / `穿戴` / `解锁 {价}` / `不可购买`。
 */
function statusText(styleId: string, currentStyleId: string): string {
    if (styleId === currentStyleId) return '穿戴中';
    if (_skinOwned(styleId)) return '穿戴';
    const price = BEAD_STYLE_PRICES_COINS[styleId];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/**
 * 在 `(cx, cy)` 水平居中绘制单行并排 4 颗不同颜色、同豆面风格的放大珠子。
 */
function drawFourPreviewBeads(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    beadSize: number,
    beadGap: number,
    styleId: string,
): void {
    const totalW = PREVIEW_COLOR_INDICES.length * beadSize + (PREVIEW_COLOR_INDICES.length - 1) * beadGap;
    const startX = cx - totalW / 2 + beadSize / 2;
    for (let i = 0; i < PREVIEW_COLOR_INDICES.length; i++) {
        drawFilledBead(
            builder,
            startX + i * (beadSize + beadGap),
            cy,
            PREVIEW_COLOR_INDICES[i]!,
            { size: beadSize, styleId },
        );
    }
}

/**
 * 画一张珠面卡（`card` 来自 {@link skinCardBoxes}，与热区同一盒子）。
 * `[WXG-T-1220]` `card` 为**静止态设计坐标**；传入动效帧 `geo` ⇒ 落笔前全点经 `frame*`
 * 同比换算（K-186）；缺省恒等帧 ⇒ 命令流与旧实现逐字一致。
 */
export function drawSkinCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    styleIndex: number,
    currentStyleId: string,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const styleId = skinHallStyleIds()[styleIndex];
    if (!styleId) return;
    const equipped = styleId === currentStyleId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    // 共用带黄色边框内容背景框
    drawSkinContentFrame(
        builder,
        frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h),
        equipped,
    );

    // 1. 顶部居中：珠面名称
    builder.text(
        frameX(geo, card.x + card.w / 2),
        frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy),
        beadStyleLabel(styleId),
        {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.body),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        },
    );

    // 2. 中间居中：单行并排 4 颗不同颜色的对应珠面放大珠子
    const midTop = top - CARD_PAD - CARD_TITLE_H;
    const midBottom = card.y + CARD_PAD + CARD_BTN_H;
    drawFourPreviewBeads(
        builder,
        frameX(geo, card.x + card.w / 2),
        frameY(geo, (midTop + midBottom) / 2 + dy),
        frameLen(geo, CARD_BEAD_SIZE),
        frameLen(geo, CARD_BEAD_GAP),
        styleId,
    );

    // 3. 底部共用操作按钮（穿戴中 = Normal + 程序化黄色 Highlight 态）
    drawSkinActionButton(
        builder,
        frameX(geo, card.x + CARD_PAD),
        frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2),
        frameLen(geo, CARD_BTN_H),
        statusText(styleId, currentStyleId),
        frameFont(geo, UI_FONT.label),
        'confirm',
        equipped,
        pressed,
        reduceMotion,
    );
}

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
 * 热路径零分配（`[WXG-T-1220 §3.2-6]`）：二次确认两页的内容腿为模块级函数 ⇒ 入参经
 * 模块级槽位同帧同步消费（⛔ 不持状态，L5：只读一帧后即被覆写）；底钮行写槽**预分配**
 * （槽序 = `meta-layout::SKIN_CONFIRM_MODE`，与命中热区同序同引用 §20-4）。
 */
let _confirmData: MetaViewData | null = null;
let _confirmStyleId = '';
/** 台面垫确认态（`'table-mat'` 页签专用；非空 = 当前确认页走台面垫分流）。 */
let _confirmMatSkin: BeadsSkin | null = null;
/** `[WXG-T-1357]` 光效托盘确认态（`'vfx-tray'` 页签专用；非空 = 走光效托盘分流）。 */
let _confirmVfxTheme: VfxTheme | null = null;
/** `[WXG-T-1362]` 道具升级确认态（`'upgrade-powerup'` 档位专用；非空 = 走道具升级分流）。 */
let _confirmPowerupType: AllPowerupType | null = null;
let _staminaData: MetaViewData | null = null;
const _confirmBtns: MutableDialogButtonSpec[] = [
    { label: '取消', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.label, disabled: false },
    { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.label, disabled: false },
    { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.label, disabled: false },
];
const _staminaBtns: MutableDialogButtonSpec[] = [
    { label: '知道了', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button, disabled: false },
    { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.button, disabled: false },
];

/**
 * 就地写一颗底钮槽（`hit` = 与热区同一 {@link MetaButton} 引用 ⇒ 按下态与命中同源）。
 * `disabled`（`[WXG-T-1222 后续]`）= 不可用态，弱化档由 `wood-controls` 单点兜住（⛔ 不再靠改 `variant` 表达）。
 */
function setBtnSpec(
    slot: MutableDialogButtonSpec,
    label: string,
    variant: 'confirm' | 'cancel',
    highlighted: boolean,
    hit: MetaButton | undefined,
    data: MetaViewData,
    disabled = false,
): void {
    slot.label = label;
    slot.variant = variant;
    slot.highlighted = highlighted;
    slot.pressed = hit !== undefined && data.pressed === hit;
    slot.disabled = disabled;
}

/** buy 态试用余量行锚位（旧 `innerY + 24` / 内容框高 256 ⇒ 换算为框高比例，随缩放同比）。 */
const CONFIRM_TRIAL_HINT_FRAC = 24 / 256;

// ── [WXG-T-1246] M06 体力不足内容区版式常量（spec `beads-dialog-content-menu §3.3-4`；
// 本文件在白名单内且承 `CARD_PAD` 先例，零裸 hex —— 色单源 = `config/wood-palette.ts`）。
/** 上半英雄带：左列空心心徽**左缘** x（`content` 左缘相对，设计 px；spec §3.3-4 占 `[28, 120]`；
 * T-Fix-03 修正 —— 旧 `STAMINA_ICON_CX = 28` 误作中心 ⇒ 左越 `content` 18px 被 `clipContent` 裁切）。 */
const STAMINA_ICON_LEFT = 28;
/** 空心心徽尺寸（投放件 `ui_stamina_heart_empty` @1x）。 */
const STAMINA_ICON_W = 92;
const STAMINA_ICON_H = 88;
/** 右列（大号心数 + 消耗说明）中心 x（`content` 左缘相对）。 */
const STAMINA_TEXT_CX = 286;
/** 分隔线两侧内缩与高宽（`walnutDivider` @ α0.5，y = `h * 0.44`）。 */
const STAMINA_DIVIDER_INSET = 24;
/** M06「领 N 体力」前置广告图标边长 / M05a「试用1局」边长（spec §3.3-4）。 */
const AD_ICON_SIZE_STAMINA = 30;
const AD_ICON_SIZE_TRIAL = 24;

/** [WXG-T-1246] 暖木内容区色（模块级预派生 ⇒ 热路径零分配）。 */
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const DANGER_TEXT = WOOD_CONTROL_INK.dangerText;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const WALNUT_DIVIDER_STRONG = withAlpha(WOOD_CONTROL_INK.walnutDivider, 0.5);

/**
 * `[WXG-T-1362]` 道具升级确认页内容：纵向非重叠五分带（图标 → 名称与 `LvX → LvY` →
 * 当前/下阶效果对比两行 → `消耗 400/800 豆（余额 N 豆）`）；⛔ 零 S12 9 折券行、零试用行。
 */
function drawPowerupConfirmBody(
    builder: RenderModelBuilder,
    content: DialogBox,
    geo: ModalFrameGeometry,
    data: MetaViewData,
    type: AllPowerupType,
): void {
    const cx = content.x + content.w / 2;
    const h = content.h;
    const level = data.powerupLevels?.[type] ?? 1;
    const nextLevel = level >= POWERUP_MAX_LEVEL ? POWERUP_MAX_LEVEL : level + 1;
    const cost = powerupUpgradeCost(level) ?? 0;

    // 1. 道具图标（顶带 0.82）
    const iconSize = frameLen(geo, 72);
    const iconCy = content.y + h * 0.82;
    drawPowerupIcon(builder, type, cx, iconCy, iconSize, geo);

    // 2. 道具名与等级迁移 `LvX → LvY`（0.62）
    builder.text(cx, content.y + h * 0.62, `${ALL_POWERUP_LABELS[type]} Lv${level} → Lv${nextLevel}`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // 3. 当前 / 下阶效果对比两行（0.46 / 0.34）
    builder.text(cx, content.y + h * 0.46, `当前：${powerupEffectShort(type, level)}`, {
        fill: WARM_CREAM_SUB,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(cx, content.y + h * 0.34, `下阶：${powerupEffectShort(type, nextLevel)}`, {
        fill: GOLD_ACCENT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // 4. 消耗与余额（0.14；余额不足用 `dangerText` 提示，但不关窗）
    builder.text(cx, content.y + h * 0.14, `消耗 ${cost} 豆（余额 ${data.coins} 豆）`, {
        fill: data.coins >= cost ? WOOD_CONTENT_TEXT : DANGER_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/** 内容腿（模版 `content` 盒内，已随缩放换算）：4 颗预览珠 + 豆面名 + 提示 +（buy 态）试用余量行。 */
function drawSkinConfirmContentLeg(
    builder: RenderModelBuilder,
    content: DialogBox,
    geo: ModalFrameGeometry,
): void {
    const data = _confirmData as MetaViewData;
    const styleId = _confirmStyleId;
    const matSkin = _confirmMatSkin;
    const vfxTheme = _confirmVfxTheme;
    const isMat = matSkin !== null;
    const isVfx = vfxTheme !== null;
    const mode = data.skinConfirmMode ?? 'buy';
    if (mode === 'upgrade-powerup') {
        const powerupType = _confirmPowerupType;
        if (powerupType !== null) {
            drawPowerupConfirmBody(builder, content, geo, data, powerupType);
            return;
        }
    }
    const isBuy = mode !== 'equip' && mode !== 'upgrade-powerup';
    const cx = content.x + content.w / 2;
    const h = content.h;

    // 豆面 / 台面垫 / 光效托盘名称 + 确认提示文案
    const price = matSkin !== null
        ? SKIN_PRICES_COINS[matSkin.id]
        : vfxTheme !== null ? VFX_THEME_PRICES_COINS[vfxTheme.id] : BEAD_STYLE_PRICES_COINS[styleId];
    // `[WXG-T-1357]` S12 良工 9 折券：仅 buy 态且券余额 > 0 时展示实付价；余额 0 与现网逐字一致。
    const tickets = data.stampDiscountTickets ?? 0;
    const discountEligible = isBuy && price !== undefined && tickets > 0;
    const net = discountEligible ? discountedCosmeticPrice(price, true) : price;

    // `[WXG-T-1191 · T-Fix-03]` buy 态底部多一行试用余量提示 ⇒ 三件内容锚位整体上移避让
    // （比例档 = 旧值逐字，⛔ 不动金样语义）；台面垫 / 光效托盘确认页无试用行 ⇒ 另取居中节奏。
    // `[WXG-T-1357 · T-Fix-02]` 仅珠面买断且 9 折券生效（`discountEligible`）分支重排五件锚位，
    // ⛔ 不动 `discountEligible === false` 的任何坐标（0 券态逐字节零漂移）。
    const beadDiscount = !isMat && !isVfx && discountEligible;
    const beadsY = content.y + h * (isMat || isVfx ? 0.70 : (beadDiscount ? 0.77 : (isBuy ? 0.72 : 0.64)));
    const nameY = content.y + h * (isMat || isVfx ? 0.39 : (beadDiscount ? 0.51 : (isBuy ? 0.43 : 0.30)));
    const promptY = content.y + h * (isMat || isVfx ? 0.21 : (beadDiscount ? 0.35 : (isBuy ? 0.27 : 0.14)));

    if (vfxTheme !== null) {
        // `[WXG-T-1357]` 放大程序化双层光效托盘预览（`content` 已随 `geo` 换算 ⇒ 以已换算坐标直绘）
        const tw = frameLen(geo, CONFIRM_MAT_TRAY_W);
        const th = frameLen(geo, CONFIRM_MAT_TRAY_H);
        drawVfxThemeTrayRaw(
            builder,
            cx - tw / 2,
            beadsY - th / 2,
            tw,
            th,
            vfxTheme,
            styleId,
            frameLen(geo, CONFIRM_MAT_BEAD),
            geo,
        );
    } else if (matSkin !== null) {
        // 放大台面垫色板预览（`content` 已随 `geo` 换算 ⇒ 以已换算坐标直绘）
        const tw = frameLen(geo, CONFIRM_MAT_TRAY_W);
        const th = frameLen(geo, CONFIRM_MAT_TRAY_H);
        drawTableMatTrayRaw(
            builder,
            cx - tw / 2,
            beadsY - th / 2,
            tw,
            th,
            matSkin,
            styleId,
            frameLen(geo, CONFIRM_MAT_BEAD),
            geo,
        );
    } else {
        // 4 颗并排放大珠子（按当前目标珠面 styleId 绘制）
        drawFourPreviewBeads(
            builder,
            cx,
            beadsY,
            frameLen(geo, SKIN_CONFIRM_GEO.beadSize),
            frameLen(geo, SKIN_CONFIRM_GEO.beadGap),
            styleId,
        );
    }

    // 豆面 / 台面垫 / 光效托盘名称 + 确认提示文案
    const unlockWord = vfxTheme !== null ? '该光效托盘' : matSkin !== null ? '该台面垫' : '该豆面';
    const prompt = isBuy && price !== undefined
        ? (discountEligible
            ? `原价 ${price} → 9折实付 ${net} 豆`
            : `确定消耗 ${price} 豆子解锁${unlockWord}吗？`)
        : vfxTheme !== null
            ? '确定切换穿戴该光效托盘吗？'
            : matSkin !== null
                ? '确定切换穿戴该台面垫吗？'
                : '确定切换穿戴该豆面吗？';
    builder.text(cx, nameY, vfxTheme !== null ? vfxTheme.label : matSkin !== null ? matSkin.label : beadStyleLabel(styleId), {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(cx, promptY, prompt, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // `[WXG-T-1357]` 9 折券副行（仅券余额 > 0 的购买态；余额 0 不渲染任何节点）。
    if (discountEligible) {
        builder.text(cx, content.y + h * (isMat || isVfx ? 0.10 : 0.21), `已启用良工 9 折券（余 ${tickets} 张）`, {
            fill: GOLD_ACCENT,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    }

    // 内容框底行轻字：试用余量提示（仅珠面 buy 态；台面垫 / 光效托盘 buy 态零试用行；
    // 零裸 hex，复用 `WOOD_CONTENT_TEXT`；`UI_FONT.cell` 22px 档宽 ~380 < content 456 不穿框 ⇒ `clipContent` 下零裁切）。
    if (isBuy && matSkin === null && vfxTheme === null) {
        const trialLeft = data.materialTrialAdsLeft ?? 0;
        builder.text(cx, content.y + h * CONFIRM_TRIAL_HINT_FRAC, `看视频免费试用 1 局（今日余 ${trialLeft}/${MATERIAL_TRIAL_AD_DAILY_LIMIT}）`, {
            fill: withAlpha(WOOD_CONTENT_TEXT, 0.85),
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
        });
    }
}

/**
 * 画装扮馆二次确认弹窗（`[WXG-T-1220 §3.2-6]`：medium 模版整版，`buy` 三钮 / `equip` 二钮
 * 同读 `skinConfirmMode` ⇒ 牌 / ✕ / 钮行与 `metaLayout('skin-confirm', …, mode)` 同源；
 * 台面垫页签走 `registeredSkins()` 与 `'buy-mat'` 二钮（零试用行 / 零试用钮）；
 * 标题字色取模版缺省 `palette.clearTitleInk`（用户 2026-12-09 令已被缺省腿吸收）。
 */
export function drawSkinConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const mode = data.skinConfirmMode ?? 'buy';
    const isUpgrade = mode === 'upgrade-powerup';
    const isMat = !isUpgrade && data.skinsTab === 'table-mat';
    const isVfx = !isUpgrade && data.skinsTab === 'vfx-tray';
    let styleId: string;
    let matSkin: BeadsSkin | null = null;
    let vfxTheme: VfxTheme | null = null;
    let powerupType: AllPowerupType | null = null;
    if (isUpgrade) {
        const t = data.powerupConfirmType;
        if (t === null || t === undefined || !(ALL_POWERUP_TYPES as readonly string[]).includes(t)) return;
        powerupType = t;
        styleId = data.beadStyle ?? DEFAULT_BEAD_STYLE_ID;
    } else if (isVfx) {
        vfxTheme = registeredVfxThemes()[data.skinConfirmIndex ?? -1] ?? null;
        if (vfxTheme === null) return;
        styleId = data.beadStyle ?? DEFAULT_BEAD_STYLE_ID;
    } else if (isMat) {
        matSkin = registeredSkins()[data.skinConfirmIndex ?? -1] ?? null;
        if (matSkin === null) return;
        styleId = data.beadStyle ?? DEFAULT_BEAD_STYLE_ID;
    } else {
        const resolved = skinHallStyleIds()[data.skinConfirmIndex ?? -1];
        if (!resolved) return;
        styleId = resolved;
    }
    // 缺省档与 `metaLayout` 末参同值（⛔ 两腿各写一套 ⇒ 画/撞错档）。
    const isBuy = mode !== 'equip' && !isUpgrade;

    // `[WXG-T-1191 · TODO-MT-05]` buy 态三钮「取消 / 试用1局 / 确认购买」（spec §3.4.2）：
    // 余量 0 ⇒ 禁用态文案「今日已试」；已选同款 ⇒ 「已选试用」；禁用走 `disabled` 腿（弱化浅面、零新色）。
    // equip 态只写前二槽（模版按 `layout.buttons.length` 取钮 ⇒ 中槽零绘制零热区）。
    setBtnSpec(_confirmBtns[0]!, '取消', 'cancel', false, layout.buttons[0], data);
    if (isUpgrade) {
        // `[WXG-T-1362]` 道具升级：二钮「取消 / 升级」（零试用钮）。
        setBtnSpec(_confirmBtns[1]!, '升级', 'confirm', false, layout.buttons[1], data);
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
    } else if (isVfx) {
        // `[WXG-T-1357]` 光效托盘：`'buy-vfx'` = 取消 / 确认购买，`'equip'` = 取消 / 确认穿戴（均二钮，零试用钮）。
        setBtnSpec(
            _confirmBtns[1]!,
            mode === 'buy-vfx' ? '确认购买' : '确认穿戴',
            'confirm',
            false,
            layout.buttons[1],
            data,
        );
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
    } else if (isMat) {
        // 台面垫：`'buy-mat'` = 取消 / 确认购买，`'equip'` = 取消 / 确认穿戴（均二钮，零试用钮）。
        setBtnSpec(
            _confirmBtns[1]!,
            mode === 'buy-mat' ? '确认购买' : '确认穿戴',
            'confirm',
            false,
            layout.buttons[1],
            data,
        );
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
    } else if (isBuy) {
        const trialLeft = data.materialTrialAdsLeft ?? 0;
        const trialDisabled = trialLeft <= 0 || data.trialBeadStyle === styleId;
        setBtnSpec(
            _confirmBtns[1]!,
            trialDisabled ? (trialLeft <= 0 ? '今日已试' : '已选试用') : '试用1局',
            'confirm',
            false,
            layout.buttons[1],
            data,
            trialDisabled,
        );
        // `[WXG-T-1246]` M05a「试用1局」统一广告标（spec §3.3-4）：可用态且位图就绪 ⇒ 前置 `adIcon`
        //（24px）；缺图腿 / 禁用态零图标（零漂移）。写槽每帧复位防跨帧残留。
        if (!trialDisabled && menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon)) {
            _confirmBtns[1]!.leadingIcon = DIALOG_CONTENT_TEXTURES.adIcon;
            _confirmBtns[1]!.leadingIconSize = AD_ICON_SIZE_TRIAL;
        } else {
            _confirmBtns[1]!.leadingIcon = undefined;
            _confirmBtns[1]!.leadingIconSize = undefined;
        }
        setBtnSpec(_confirmBtns[2]!, '确认购买', 'confirm', false, layout.buttons[2], data);
    } else {
        setBtnSpec(_confirmBtns[1]!, '确认穿戴', 'confirm', false, layout.buttons[1], data);
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
    }

    _confirmData = data;
    _confirmStyleId = styleId;
    _confirmMatSkin = matSkin;
    _confirmVfxTheme = vfxTheme;
    _confirmPowerupType = powerupType;
    const buttonCount = isMat || isVfx || isUpgrade ? 2 : (isBuy ? 3 : 2);
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', buttonCount, false), {
        titleKey: isUpgrade || isBuy ? 'skinConfirmBuy' : 'skinConfirmEquip',
        title: isUpgrade ? '确认升级' : isBuy ? '确认解锁' : '确认穿戴',
        closePressed: false,
        buttons: _confirmBtns,
        contentFrame: true,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawSkinConfirmContentLeg);
}

/** 内容腿（[WXG-T-1246] spec §3.3-4）：上半英雄带（心徽 + 大号心数 + 消耗说明）→ 分隔线 → 下半说明带。 */
function drawStaminaContentLeg(
    builder: RenderModelBuilder,
    content: DialogBox,
    geo: ModalFrameGeometry,
): void {
    const data = _staminaData as MetaViewData;
    const cx = content.x + content.w / 2;
    const h = content.h;
    // 上半英雄带（y ∈ [0.50, 0.94]）：左 = `staminaHeartEmpty`（位图腿 blit / 缺图腿程序化空心心形圆徽，K-253）。
    const iconCx = content.x + frameLen(geo, STAMINA_ICON_LEFT + STAMINA_ICON_W / 2);
    const iconCy = content.y + h * 0.72;
    const iconW = frameLen(geo, STAMINA_ICON_W);
    const iconH = frameLen(geo, STAMINA_ICON_H);
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.staminaHeartEmpty)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.staminaHeartEmpty, iconCx - iconW / 2, iconCy - iconH / 2, iconW, iconH);
    } else {
        const r = iconW / 2;
        builder.circle(iconCx, iconCy, r, { fill: WALNUT_INSET, stroke: WALNUT_INSET_BORDER, lineWidth: frameLen(geo, 2) });
        // ⛔ 缺图腿心徽字用 `panelButton` 档：`detailTitle` 直绘全八文件仅存大号心数读数一处（menu-plate-title 静态门）。
        builder.text(iconCx, iconCy, '♥', {
            fill: DANGER_TEXT,
            font: frameFont(geo, UI_FONT.panelButton),
            align: 'center',
            baseline: 'middle',
        });
    }
    // 右列：大号心数（柔珊瑚红 `dangerText` 高对比）+ 副文消耗说明。
    const textCx = content.x + frameLen(geo, STAMINA_TEXT_CX);
    builder.text(textCx, content.y + h * 0.76, `♥ ${data.stamina} / ${data.staminaMax}`, {
        fill: DANGER_TEXT,
        font: frameFont(geo, UI_FONT.detailTitle),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(textCx, content.y + h * 0.57, `每局需消耗 ${STAMINA_START_COST} 点体力`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    // 分隔线（`walnutDivider` @ α0.5）。
    builder.line(content.x + frameLen(geo, STAMINA_DIVIDER_INSET), content.y + h * 0.44,
        content.x + content.w - frameLen(geo, STAMINA_DIVIDER_INSET), content.y + h * 0.44,
        WALNUT_DIVIDER_STRONG, frameLen(geo, 1));
    // 下半说明带：广告恢复行（有余量 = `goldAccent`，用尽 = 奶油字；能力未开启 ⇒ 整行屏蔽）+ 恢复倒计时行（奶油字）。
    const adReady = data.heartAdUsable !== false;
    const adsLeft = data.heartAdsLeft ?? HEART_AD_DAILY_LIMIT;
    if (adReady) {
        const adText = adsLeft > 0
            ? `看视频立即恢复 +${HEART_AD_GAIN} 体力（今日剩余 ${adsLeft}/${HEART_AD_DAILY_LIMIT} 次）`
            : '今日视频领体力次数已用完';
        builder.text(cx, content.y + h * 0.30, adText, {
            fill: adsLeft > 0 ? GOLD_ACCENT : WARM_CREAM_SUB,
            font: frameFont(geo, UI_FONT.label),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    }
    const regenSec = Math.max(0, data.staminaNextRegenSec ?? 0);
    const mm = String(Math.floor(regenSec / 60)).padStart(2, '0');
    const ss = String(regenSec % 60).padStart(2, '0');
    const regenText = regenSec > 0 ? `距离下次恢复还剩 ${mm}:${ss}（每 8 分钟 +1）` : '每 8 分钟自然恢复 1 点体力';
    builder.text(cx, content.y + h * 0.14, regenText, {
        fill: WARM_CREAM_SUB,
        font: frameFont(geo, UI_FONT.settingsHint),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/**
 * 画体力不足提示弹窗（`stamina-empty`：方案 A，广告补心 + 恢复倒计时）。
 * `[WXG-T-1220 §3.2-1]` 整版走 medium 模版双钮（牌 / ✕ / 钮行与 `staminaEmptyLayout` 同源）。
 */
export function drawStaminaEmptyPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const adReady = data.heartAdUsable !== false;
    const adsLeft = adReady ? (data.heartAdsLeft ?? HEART_AD_DAILY_LIMIT) : 0;
    setBtnSpec(_staminaBtns[0]!, '知道了', 'cancel', false, layout.buttons[0], data);
    // `[WXG-T-1220]` 旧实现把「今日已领完」的禁用标记直接传进 `highlighted` 位（`drawDialogActionButton`
    // 无 disabled 形参）⇒ 那批按原参数位逐字搬运，另案登记「是否换 cancel 弱化档」。
    // `[WXG-T-1222 后续 · §8-⑧]` 收口：不可用态弱化不再由调用方写 `variant` 三元，而上收到入口的
    // `disabled` 腿（`wood-controls.ts` 单点顶掉金面）⇒ 本钮档位恒 `confirm`（推进语义），可用性只由
    // `disabled = adsLeft <= 0` 表达；零新色、与上一批（恒浅面 + `highlighted: false`）**零像素差**。
    // 金样十一态不含 `stamina-empty` ⇒ 零漂移（真帧腿见 `tests/dialog-btn-variant.test.ts` D 腿）。
    setBtnSpec(
        _staminaBtns[1]!,
        adsLeft > 0 ? `▶ 领 ${HEART_AD_GAIN} 体力` : (adReady ? '今日已领完' : '体力恢复中'),
        'confirm',
        false,
        layout.buttons[1],
        data,
        adsLeft <= 0,
    );
    // `[WXG-T-1246]` M06「领 N 体力」统一广告标（spec §3.3-4）：位图就绪 ⇒ 去 `▶ ` 兼容文案 + 前置
    // `adIcon`（30px）；缺图腿保留兼容文案、零图标（金样/既有断言零漂移）。写槽每帧复位防跨帧残留。
    const adIconReady = menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon);
    if (adsLeft > 0 && adIconReady) {
        _staminaBtns[1]!.leadingIcon = DIALOG_CONTENT_TEXTURES.adIcon;
        _staminaBtns[1]!.leadingIconSize = AD_ICON_SIZE_STAMINA;
        _staminaBtns[1]!.label = `领 ${HEART_AD_GAIN} 体力`;
    } else {
        _staminaBtns[1]!.leadingIcon = undefined;
        _staminaBtns[1]!.leadingIconSize = undefined;
    }
    _staminaData = data;
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', 2, false), {
        titleKey: 'staminaEmpty',
        title: '体力不足',
        closePressed: false,
        buttons: _staminaBtns,
        contentFrame: true,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawStaminaContentLeg);
}
