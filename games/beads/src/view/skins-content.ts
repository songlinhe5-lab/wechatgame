/**
 * SkinsContent — 装扮馆弹窗与二次确认弹窗（**WXG-T-363** · 正本 = `design/ux/ux-spec.md` v1.58 §3.8）。
 *
 * 对齐 Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `429:36`「装扮馆」定稿：
 * - 装扮馆主弹窗自 `[WXG-T-1220 §3.1-4]` 起整版走 `drawDialogTemplate`（tall / 0 钮 / 右上叉 /
 *   `clipContent`），底板与标题单源 = `computeDialogLayout('tall', 0, true)`；
 * - 二次确认弹窗底板与标题样式复用倒计时结束弹窗木牌（`TIMEOUT_TEXTURES.plate` 549×586 + `TIMEOUT_GEO.title`）；
 * - 装扮馆卡片背景与确认弹窗内容框共用 {@link drawSkinContentFrame}（选关暖木凹槽风 + 四周统一黄边）；
 * - 所有操作按钮共用 {@link drawSkinActionButton}（焦糖橡木 / 暖米浅木立体胶囊 + 程序化黄色 Highlight 态）。
 *
 * ⛔ 不持有状态：数据由调用方每帧传入；版式由传入的 plate 派生（L5 / 热路径零分配）。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import {
    BEAD_STYLE_PRICES_COINS,
    HEART_AD_DAILY_LIMIT,
    HEART_AD_GAIN,
    MATERIAL_TRIAL_AD_DAILY_LIMIT,
    STAMINA_START_COST,
    TIMEOUT_GEO,
    TIMEOUT_TEXTURES,
    beadStyleLabel,
} from '../config/tuning.js';
import type { DialogTitleKey } from '../config/tuning/dialog.js';
import { DEFAULT_BEAD_STYLE_ID, skinHallStyleIds } from '../config/bead-styles/registry.js';
import { drawFilledBead } from './bead-render.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { menuBitmapReady } from './meta-widgets.js';
// `[WXG-T-1208]` 包 B：二次确认壳的底板缺图腿 / 标题 / 叉 / 确认取消钮仍走 `DialogShell` 入口（⛔ 不改热区）。
import { drawDialogActionButton, drawDialogClose, drawDialogPlate, drawDialogTitle } from './dialog-shell.js';
// `[WXG-T-1220 §3.1-4]` 装扮馆主弹窗整版切 `DialogTemplate` 单源（几何 + 绘制 + 动效同源）。
import { computeDialogLayout, drawDialogTemplate, type DialogBox } from './dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { type BeadsPalette, withAlpha } from './palette.js';
import type { SettingsBox } from './settings-content.js';
import {
    SKIN_CARD_GRID,
    SKIN_CONFIRM_GEO,
    skinCardBoxes,
    skinConfirmPlate,
} from './skins-geometry.js';
import { UI_FONT, pressOffset } from './ui-theme.js';
// 木面控件单源（内容框 / 通用按钮 / 字色）：装扮馆与签到、好友榜共用同一套画法。
import {
    TEXT_SHADOW_DARK,
    WOOD_CONTENT_TEXT,
    drawWoodActionButton as drawSkinActionButton,
    drawWoodContentFrame as drawSkinContentFrame,
} from './wood-controls.js';

export { SKIN_CARD_GRID, SKIN_CONFIRM_GEO, skinCardBoxes, skinConfirmPlate };

/** 标题：`tokens.md §7` 无对应键 ⇒ 承 `SIGNIN_TITLE` 判例维持字面（⛔ 不为此新造令牌）。 */
export const SKINS_TITLE = '装扮馆';

const TIMEOUT_PLAQUE_FX = nineSliceFx(TIMEOUT_GEO.slice.capX, TIMEOUT_GEO.slice.capY);

/** `geo` 缺省的恒等几何帧（`scale === 1` ⇒ 各 `frame*` 走恒等腿，零漂移零分配）。 */
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

/** 卡内节奏（三段布局：名称 / 单行 4 颗放大珠子 / 底部共用操作按钮）。 */
const CARD_PAD = 14;
const CARD_TITLE_H = 34;
const CARD_BTN_H = 48;
const CARD_BEAD_SIZE = 40;
const CARD_BEAD_GAP = 6;
/** 4 颗不同颜色的固定色槽索引（红 / 黄 / 蓝 / 绿，模块级零分配）。 */
const PREVIEW_COLOR_INDICES: readonly number[] = [0, 1, 2, 3];

/**
 * 拥有态查询（宿主注入：`BeadsShell` → `MetaState.ownsSkin`）。
 * 缺省全 `false` ⇒ 未买断态显示解锁价、⛔ 视图不自言「已拥有」（同位图腿的保守口径）。
 */
let _skinOwned: (skinId: string) => boolean = () => false;
export function setSkinOwnedResolver(fn?: (skinId: string) => boolean): void {
    _skinOwned = fn ?? (() => false);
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
    const currentStyleId = data.beadStyle ?? DEFAULT_BEAD_STYLE_ID;
    for (const b of layout.buttons) {
        if (b.id !== 'skin-tap') continue;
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

function drawWoodConfirmShell(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    titleKey: DialogTitleKey,
    title: string,
    closeId: MetaViewData['pressed'] extends infer P ? (P extends { id: infer I } ? I : never) : never,
): { plate: ReturnType<typeof skinConfirmPlate>; innerX: number; innerY: number } {
    const plate = skinConfirmPlate();
    if (menuBitmapReady(TIMEOUT_TEXTURES.plaque)) {
        // 九宫格位图腿保留原样（`spec.md §5`：`drawDialogPlate` 位图腿不带 `fx` ⇒ 本腿不迁）。
        builder.blit(TIMEOUT_TEXTURES.plaque, plate.x, plate.y, plate.w, plate.h, {
            fx: TIMEOUT_PLAQUE_FX,
        });
    } else {
        // `[WXG-T-1208 · D4]` 缺图腿 ⇒ 纸面板（柔投影 + 1px 描边，`[R]` 仅位图未注册宿主出现）。
        drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h);
    }

    drawDialogTitle(
        builder,
        palette,
        plate.x + plate.w / 2,
        plate.y + plate.h - TIMEOUT_GEO.title.cyDown,
        titleKey,
        title,
        palette.plateSubInk,
    );

    drawDialogClose(
        builder,
        palette,
        plate.x + plate.w - SKIN_CONFIRM_GEO.closeInsetX,
        plate.y + plate.h - SKIN_CONFIRM_GEO.closeInsetY,
        data.pressed?.id === closeId,
    );

    const innerX = plate.x + (plate.w - SKIN_CONFIRM_GEO.contentW) / 2;
    const innerY = plate.y + plate.h - SKIN_CONFIRM_GEO.contentTopInset - SKIN_CONFIRM_GEO.contentH;
    drawSkinContentFrame(builder, innerX, innerY, SKIN_CONFIRM_GEO.contentW, SKIN_CONFIRM_GEO.contentH);
    return { plate, innerX, innerY };
}

/**
 * 画装扮馆二次确认弹窗（`skin-confirm`：复用倒计时结束弹窗木牌与标题样式 + 共用内容框 + 共用按钮）。
 */
export function drawSkinConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const styleId = skinHallStyleIds()[data.skinConfirmIndex ?? -1];
    if (!styleId) return;
    const mode = data.skinConfirmMode ?? 'equip';
    const isBuy = mode === 'buy';
    const title = isBuy ? '确认解锁' : '确认穿戴';
    const price = BEAD_STYLE_PRICES_COINS[styleId];
    const prompt = isBuy && price !== undefined
        ? `确定消耗 ${price} 豆子解锁该豆面吗？`
        : '确定切换穿戴该豆面吗？';

    const { plate, innerY } = drawWoodConfirmShell(
        builder, data, palette, isBuy ? 'skinConfirmBuy' : 'skinConfirmEquip', title, 'close-skin-confirm');

    // `[WXG-T-1191 · T-Fix-03]` buy 态底部多一行试用余量提示 ⇒ 三件内容锚位整体上移避让
    // （equip 态保持原坐标，⛔ 不动金样帧）。试用提示改用 `UI_FONT.cell` 小字档（22px，
    // 宽 ~380 < contentW 456 不穿框；底缘与 prompt 顶缘保持 ~20px 净空，消除 10.16px 纵向叠字）。
    const beadsY = innerY + SKIN_CONFIRM_GEO.contentH * (isBuy ? 0.72 : 0.64);
    const nameY = innerY + SKIN_CONFIRM_GEO.contentH * (isBuy ? 0.43 : 0.30);
    const promptY = innerY + SKIN_CONFIRM_GEO.contentH * (isBuy ? 0.27 : 0.14);

    // 4 颗并排放大珠子（按当前目标珠面 styleId 绘制）
    drawFourPreviewBeads(
        builder,
        plate.x + plate.w / 2,
        beadsY,
        SKIN_CONFIRM_GEO.beadSize,
        SKIN_CONFIRM_GEO.beadGap,
        styleId,
    );

    // 豆面名称 + 确认提示文案
    builder.text(plate.x + plate.w / 2, nameY, beadStyleLabel(styleId), {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.body,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(plate.x + plate.w / 2, promptY, prompt, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.label,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // 底部按钮（下移至 btnBottom，复用共用按钮绘制 + 程序化黄色 Highlight）。
    // `[WXG-T-1191 · TODO-MT-05]` buy 态三钮「取消 / 试用1局 / 确认购买」（spec §3.4.2）：
    // 余量 0 ⇒ 禁用态文案「今日已试」；已选同款 ⇒ 「已选试用」；禁用走弱化 cancel 档（零新色）。
    // equip 态跳过试用钮（布局热区由壳层 `_applyMetaAction` 的 mode 校验拒绝）。
    const trialLeft = data.materialTrialAdsLeft ?? 0;
    for (const b of layout.buttons) {
        if (b.id !== 'skin-confirm-cancel' && b.id !== 'skin-confirm-trial' && b.id !== 'skin-confirm-ok') continue;
        const isOk = b.id === 'skin-confirm-ok';
        const isTrial = b.id === 'skin-confirm-trial';
        if (isTrial && !isBuy) continue;
        const trialDisabled = isTrial && (trialLeft <= 0 || data.trialBeadStyle === styleId);
        const label = isOk
            ? isBuy ? '确认购买' : '确认穿戴'
            : isTrial
              ? trialDisabled ? (trialLeft <= 0 ? '今日已试' : '已选试用') : '试用1局'
              : '取消';
        drawDialogActionButton(
            builder,
            b.box.x,
            b.box.y,
            b.box.w,
            b.box.h,
            label,
            UI_FONT.label,
            isOk || (isTrial && !trialDisabled) ? 'confirm' : 'cancel',
            false,
            data.pressed === b,
            data.reduceMotion,
        );
    }
    // 内容框底行轻字：试用余量提示（仅 buy 态；零裸 hex，复用 `WOOD_CONTENT_TEXT`）。
    // `[WXG-T-1191 · T-Fix-03]` 改 `UI_FONT.cell`（22px，宽 ~380 < 456 不穿框）置 `innerY + 24`
    // （占 13..35，与 buy 态 prompt 底缘 ≈55 保持 ~20px 净空）。
    if (isBuy) {
        builder.text(plate.x + plate.w / 2, innerY + 24, `看视频免费试用 1 局（今日余 ${trialLeft}/${MATERIAL_TRIAL_AD_DAILY_LIMIT}）`, {
            fill: withAlpha(WOOD_CONTENT_TEXT, 0.85),
            font: UI_FONT.cell,
            align: 'center',
            baseline: 'middle',
        });
    }
}

/**
 * 画体力不足提示弹窗（`stamina-empty`：方案 A，木质二次确认弹窗 · 广告补心 + 恢复倒计时）。
 */
export function drawStaminaEmptyPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const { plate, innerY } = drawWoodConfirmShell(builder, data, palette, 'staminaEmpty', '体力不足', 'close-stamina-empty');
    const cx = plate.x + plate.w / 2;
    const h = SKIN_CONFIRM_GEO.contentH;

    builder.text(cx, innerY + h * 0.72, `♥ ${data.stamina} / ${data.staminaMax}`, {
        fill: palette.danger,
        font: UI_FONT.detailTitle,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    builder.text(cx, innerY + h * 0.45, `每局需消耗 ${STAMINA_START_COST} 点体力`, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.body,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    const adsLeft = data.heartAdsLeft ?? HEART_AD_DAILY_LIMIT;
    const adText = adsLeft > 0
        ? `看视频立即恢复 +${HEART_AD_GAIN} 体力（今日剩余 ${adsLeft}/${HEART_AD_DAILY_LIMIT} 次）`
        : '今日视频领体力次数已用完';
    builder.text(cx, innerY + h * 0.27, adText, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.label,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    const regenSec = Math.max(0, data.staminaNextRegenSec ?? 0);
    const mm = String(Math.floor(regenSec / 60)).padStart(2, '0');
    const ss = String(regenSec % 60).padStart(2, '0');
    const regenText = regenSec > 0 ? `距离下次恢复还剩 ${mm}:${ss}（每 8 分钟 +1）` : '每 8 分钟自然恢复 1 点体力';
    builder.text(cx, innerY + h * 0.13, regenText, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.settingsHint,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    for (const b of layout.buttons) {
        if (b.id !== 'stamina-refill-cancel' && b.id !== 'stamina-refill-ok') continue;
        const isOk = b.id === 'stamina-refill-ok';
        const disabled = isOk && adsLeft <= 0;
        drawDialogActionButton(
            builder,
            b.box.x,
            b.box.y,
            b.box.w,
            b.box.h,
            isOk ? (adsLeft > 0 ? `▶ 领 ${HEART_AD_GAIN} 体力` : '今日已领完') : '知道了',
            UI_FONT.button,
            isOk ? 'confirm' : 'cancel',
            disabled,
            data.pressed === b,
            data.reduceMotion,
        );
    }
}
