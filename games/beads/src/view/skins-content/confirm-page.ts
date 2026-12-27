/**
 * `skins-content` 切片 3/4（[WXG-T-1403 · Wave F3b] spec §3.1）：装扮馆二次确认弹窗
 * （原宿主 L862–907 / L933–1243 搬入，仅排版压缩与预览函数改经 `ConfirmPageDeps` 注入，
 * 零行为/几何/色值变化）。
 *
 * 依赖红线（spec §3.2）：预览绘制函数（`drawPowerupIcon` / `powerupEffectShort` /
 * `drawTableMatTrayRaw` / `drawVfxThemeTrayRaw` / `drawFourPreviewBeads`）由宿主经只读
 * `ConfirmPageDeps` 注入（⛔ 零同级 runtime 互引、⛔ 严禁反引 `../skins-content.js`）；
 * 标题键字面量同经 `deps.titleKeys` 注入（`menu-plate-title` 静态门要求 titleKey 在册于宿主）。
 * 注：确认页内容腿的 `content` 已随 `geo` 换算 ⇒ 注入 Raw 腿而非设计 px 包装腿（K-186 零漂移）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { ALL_POWERUP_TYPES, POWERUP_INV_CAP_PER_TYPE, POWERUP_INV_CAP_TOTAL, POWERUP_MAX_LEVEL, powerupBuyPrice, type AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { MATERIAL_TRIAL_AD_DAILY_LIMIT } from '../../config/tuning/gameplay-timer.js';
import { BEAD_STYLE_PRICES_COINS, beadStyleLabel } from '../../config/tuning/bead-style.js';
import { SKIN_PRICES_COINS } from '../../config/tuning/menu-meta.js';
import { discountedCosmeticPrice, VFX_THEME_PRICES_COINS } from '../../config/tuning/menu-shop-cat.js';
import { DIALOG_CONTENT_TEXTURES, type DialogTitleKey } from '../../config/tuning/dialog.js';
import { DEFAULT_BEAD_STYLE_ID, skinHallStyleIds } from '../../config/bead-styles/registry.js';
import { registeredSkins, type BeadsSkin } from '../../config/skins/registry.js';
import { registeredVfxThemes, type VfxTheme } from '../../config/vfx-themes.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { totalInventoryCount } from '../../systems/powerup-inventory.js';
import { ALL_POWERUP_LABELS } from '../../systems/powerups.js';
import { powerupUpgradeCost } from '../../systems/powerup-upgrade.js';
import { menuBitmapReady } from '../bitmap-ready.js';
import {
    computeDialogLayout,
    drawDialogTemplate,
    type DialogBox,
    type MutableDialogButtonSpec,
} from '../dialog-template.js';
import { frameFont, frameLen, type ModalFrameGeometry } from '../modal-frame.js';
import type { MetaButton, MetaLayout, MetaViewData } from '../meta-types.js';
import { type BeadsPalette, withAlpha } from '../palette.js';
import { SKIN_CONFIRM_GEO } from '../skins-geometry.js';
import { UI_FONT } from '../ui-theme.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from '../wood-controls.js';

/**
 * 宿主注入的只读预览绘制依赖（同帧消费、⛔ 不持状态，L5）。Raw 腿入参 = 已按 `geo`
 * 换算后的屏幕坐标与尺寸（同 `theme-cards` 导出签名）。
 */
export interface ConfirmPageDeps {
    readonly powerupIcon: (builder: RenderModelBuilder, type: AllPowerupType, cx: number, cy: number, size: number, geo: ModalFrameGeometry) => void;
    readonly effectShort: (type: AllPowerupType, level: number) => string;
    readonly tableMatTrayRaw: (builder: RenderModelBuilder, x: number, y: number, sw: number, sh: number, skin: BeadsSkin, beadStyleId: string, beadSizePx: number, geo: ModalFrameGeometry) => void;
    readonly vfxThemeTrayRaw: (builder: RenderModelBuilder, x: number, y: number, sw: number, sh: number, theme: VfxTheme, beadStyleId: string, beadSizePx: number, geo: ModalFrameGeometry) => void;
    readonly fourPreviewBeads: (builder: RenderModelBuilder, cx: number, cy: number, beadSize: number, beadGap: number, styleId: string) => void;
    readonly titleKeys: { readonly buy: DialogTitleKey; readonly equip: DialogTitleKey };
}

/** 热路径零分配（`[WXG-T-1220 §3.2-6]`）：内容腿为模块级函数 ⇒ 入参经模块级槽位
 * 同帧同步消费（⛔ 不持状态，L5：只读一帧后即被覆写）；底钮行写槽**预分配**
 * （槽序 = `meta-layout::SKIN_CONFIRM_MODE`，与命中热区同序同引用 §20-4）。 */
let _confirmData: MetaViewData | null = null;
let _confirmStyleId = '';
/** 台面垫确认态（`'table-mat'` 页签专用；非空 = 当前确认页走台面垫分流）。 */
let _confirmMatSkin: BeadsSkin | null = null;
/** `[WXG-T-1357]` 光效托盘确认态（`'vfx-tray'` 页签专用；非空 = 走光效托盘分流）。 */
let _confirmVfxTheme: VfxTheme | null = null;
/** `[WXG-T-1362]` 道具升级确认态（`'upgrade-powerup'` 档位专用；非空 = 走道具升级分流）。 */
let _confirmPowerupType: AllPowerupType | null = null;
let _confirmDeps: ConfirmPageDeps | null = null;
const _confirmBtns: MutableDialogButtonSpec[] = [
    { label: '取消', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.label, disabled: false },
    { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.label, disabled: false },
    { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.label, disabled: false },
];

/**
 * 就地写一颗底钮槽（`hit` = 与热区同一 `MetaButton` 引用 ⇒ 按下态与命中同源）。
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
/** M05a「试用1局」前置广告图标边长（spec `beads-dialog-content-menu §3.3-4`）。 */
const AD_ICON_SIZE_TRIAL = 24;

/** 暖木内容区色（模块级预派生 ⇒ 热路径零分配，单源 = `WOOD_CONTROL_INK`）。 */
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const DANGER_TEXT = WOOD_CONTROL_INK.dangerText;

/** 确认页放大台面垫/光效托盘预览尺寸（设计 px）。 */
const CONFIRM_MAT_TRAY_W = 230;
const CONFIRM_MAT_TRAY_H = 116;
const CONFIRM_MAT_BEAD = 30;

/**
 * `[WXG-T-1362 / WXG-T-1450]` 道具工坊双通道弹窗内容：图标 → 名称与等级 → 效果对比 →
 * 库存 `N/3（总 M/8）` → 实时余额（不足标 `dangerText`）；零 9 折券、零试用行。
 */
function drawPowerupConfirmBody(
    builder: RenderModelBuilder,
    content: DialogBox,
    geo: ModalFrameGeometry,
    data: MetaViewData,
    type: AllPowerupType,
    deps: ConfirmPageDeps,
): void {
    const cx = content.x + content.w / 2;
    const h = content.h;
    const level = data.powerupLevels?.[type] ?? 1;
    const full = level >= POWERUP_MAX_LEVEL;
    const nextLevel = full ? POWERUP_MAX_LEVEL : level + 1;
    const upCost = powerupUpgradeCost(level, type) ?? 0;
    const buyPrice = powerupBuyPrice(type);
    const inv = data.powerupInventory;
    const stock = inv?.[type] ?? 0;
    const total = inv ? totalInventoryCount(inv) : 0;
    const minActionCost = full ? buyPrice : Math.min(buyPrice, upCost);

    const iconSize = frameLen(geo, 64);
    deps.powerupIcon(builder, type, cx, content.y + h * 0.84, iconSize, geo);

    const titleText = full ? `${ALL_POWERUP_LABELS[type]} Lv${level}（已满阶）` : `${ALL_POWERUP_LABELS[type]} Lv${level} → Lv${nextLevel}`;
    builder.text(cx, content.y + h * 0.63, titleText, {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.body), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    if (full) {
        builder.text(cx, content.y + h * 0.47, `当前：${deps.effectShort(type, level)}`, {
            fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        builder.text(cx, content.y + h * 0.36, '已满阶，可继续囤货', {
            fill: WARM_CREAM_SUB, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    } else {
        builder.text(cx, content.y + h * 0.47, `当前：${deps.effectShort(type, level)}`, {
            fill: WARM_CREAM_SUB, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        builder.text(cx, content.y + h * 0.36, `下阶：${deps.effectShort(type, nextLevel)}`, {
            fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    }

    builder.text(cx, content.y + h * 0.22, `库存 ${stock}/${POWERUP_INV_CAP_PER_TYPE}（总 ${total}/${POWERUP_INV_CAP_TOTAL}）`, {
        fill: stock >= POWERUP_INV_CAP_PER_TYPE || total >= POWERUP_INV_CAP_TOTAL ? GOLD_ACCENT : WARM_CREAM_SUB,
        font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    const bal = data.coins ?? 0;
    builder.text(cx, content.y + h * 0.10, `当前余额 ${bal} 豆`, {
        fill: bal >= minActionCost ? WOOD_CONTENT_TEXT : DANGER_TEXT,
        font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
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
    const deps = _confirmDeps as ConfirmPageDeps;
    const styleId = _confirmStyleId;
    const matSkin = _confirmMatSkin;
    const vfxTheme = _confirmVfxTheme;
    const isMat = matSkin !== null;
    const isVfx = vfxTheme !== null;
    const mode = data.skinConfirmMode ?? 'buy';
    if (mode === 'upgrade-powerup') {
        const powerupType = _confirmPowerupType;
        if (powerupType !== null) {
            drawPowerupConfirmBody(builder, content, geo, data, powerupType, deps);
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
        deps.vfxThemeTrayRaw(builder, cx - tw / 2, beadsY - th / 2, tw, th, vfxTheme, styleId,
            frameLen(geo, CONFIRM_MAT_BEAD), geo);
    } else if (matSkin !== null) {
        // 放大台面垫色板预览（`content` 已随 `geo` 换算 ⇒ 以已换算坐标直绘）
        const tw = frameLen(geo, CONFIRM_MAT_TRAY_W);
        const th = frameLen(geo, CONFIRM_MAT_TRAY_H);
        deps.tableMatTrayRaw(builder, cx - tw / 2, beadsY - th / 2, tw, th, matSkin, styleId,
            frameLen(geo, CONFIRM_MAT_BEAD), geo);
    } else {
        // 4 颗并排放大珠子（按当前目标珠面 styleId 绘制）
        deps.fourPreviewBeads(builder, cx, beadsY,
            frameLen(geo, SKIN_CONFIRM_GEO.beadSize), frameLen(geo, SKIN_CONFIRM_GEO.beadGap), styleId);
    }

    // 豆面 / 台面垫 / 光效名称 + 确认提示文案
    const unlockWord = vfxTheme !== null ? '该光效' : matSkin !== null ? '该台面垫' : '该豆面';
    const prompt = isBuy && price !== undefined
        ? (discountEligible
            ? `原价 ${price} → 9折实付 ${net} 豆`
            : `确定消耗 ${price} 豆子解锁${unlockWord}吗？`)
        : vfxTheme !== null
            ? '确定切换穿戴该光效吗？'
            : matSkin !== null
                ? '确定切换穿戴该台面垫吗？'
                : '确定切换穿戴该豆面吗？';
    builder.text(cx, nameY, vfxTheme !== null ? vfxTheme.label : matSkin !== null ? matSkin.label : beadStyleLabel(styleId), {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.body), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    if (vfxTheme !== null) {
        builder.text(cx, content.y + h * 0.30, vfxTheme.tagline, {
            fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    }
    builder.text(cx, promptY, prompt, {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.label), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // `[WXG-T-1357]` 9 折券副行 / `[WXG-T-1446]` 余额实时提示（不足时标红提示差额）。
    if (discountEligible) {
        builder.text(cx, content.y + h * (isMat || isVfx ? 0.10 : 0.21), `已启用良工 9 折券（余 ${tickets} 张）`, {
            fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    } else if (isBuy && net !== undefined) {
        const balance = data.coins ?? 0;
        const short = net - balance;
        const balText = short > 0
            ? `余额不足（当前 ${balance} 豆，还差 ${short} 豆）`
            : `当前余额 ${balance} 豆`;
        const balY = isMat || isVfx ? 0.09 : 0.175;
        builder.text(cx, content.y + h * balY, balText, {
            fill: short > 0 ? DANGER_TEXT : WARM_CREAM_SUB,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    } else if (isMat && !isBuy) {
        builder.text(cx, content.y + h * 0.09, '对局桌面与成品海报画芯同步生效', {
            fill: WARM_CREAM_SUB, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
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
 * `deps` = 宿主模块级静态注入表（零每帧分配）。
 */
export function drawSkinConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
    deps: ConfirmPageDeps,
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
    _confirmBtns[1]!.font = UI_FONT.label;
    _confirmBtns[2]!.font = UI_FONT.label;
    if (isUpgrade && powerupType !== null) {
        // `[WXG-T-1450]` 道具工坊 3 钮双通道：取消 / 买1件 X豆(或背包已满) / 升LvY Z豆(或已满阶)。
        const lv = data.powerupLevels?.[powerupType] ?? 1;
        const full = lv >= POWERUP_MAX_LEVEL;
        const upCost = powerupUpgradeCost(lv, powerupType) ?? 0;
        const buyPrice = powerupBuyPrice(powerupType);
        const inv = data.powerupInventory;
        const bagFull = (inv?.[powerupType] ?? 0) >= POWERUP_INV_CAP_PER_TYPE
            || (inv ? totalInventoryCount(inv) : 0) >= POWERUP_INV_CAP_TOTAL;
        setBtnSpec(_confirmBtns[1]!, bagFull ? '背包已满' : `买1件 ${buyPrice}豆`, 'confirm', false, layout.buttons[1], data, bagFull);
        _confirmBtns[1]!.font = UI_FONT.cell;
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
        setBtnSpec(_confirmBtns[2]!, full ? '已满阶' : `升Lv${lv + 1} ${upCost}豆`, 'confirm', false, layout.buttons[2], data, full);
        _confirmBtns[2]!.font = UI_FONT.cell;
        _confirmBtns[2]!.leadingIcon = undefined;
        _confirmBtns[2]!.leadingIconSize = undefined;
    } else if (isVfx) {
        // `[WXG-T-1357]` 光效托盘：`'buy-vfx'` = 取消 / 确认购买，`'equip'` = 取消 / 确认穿戴（均二钮，零试用钮）。
        setBtnSpec(_confirmBtns[1]!, mode === 'buy-vfx' ? '确认购买' : '确认穿戴', 'confirm', false, layout.buttons[1], data);
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
    } else if (isMat) {
        // 台面垫：`'buy-mat'` = 取消 / 确认购买，`'equip'` = 取消 / 确认穿戴（均二钮，零试用钮）。
        setBtnSpec(_confirmBtns[1]!, mode === 'buy-mat' ? '确认购买' : '确认穿戴', 'confirm', false, layout.buttons[1], data);
        _confirmBtns[1]!.leadingIcon = undefined;
        _confirmBtns[1]!.leadingIconSize = undefined;
    } else if (isBuy) {
        const trialLeft = data.materialTrialAdsLeft ?? 0;
        const trialDisabled = trialLeft <= 0 || data.trialBeadStyle === styleId;
        setBtnSpec(
            _confirmBtns[1]!,
            trialDisabled ? (trialLeft <= 0 ? '今日已试' : '已选试用') : '试用1局',
            'confirm', false, layout.buttons[1], data, trialDisabled,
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
    _confirmDeps = deps;
    const buttonCount = isMat || isVfx ? 2 : (isUpgrade || isBuy ? 3 : 2);
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', buttonCount, false), {
        titleKey: isUpgrade || isBuy ? deps.titleKeys.buy : deps.titleKeys.equip,
        title: isUpgrade ? '工坊道具' : isBuy ? '确认解锁' : '确认穿戴',
        closePressed: false,
        buttons: _confirmBtns,
        contentFrame: true,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawSkinConfirmContentLeg);
}
