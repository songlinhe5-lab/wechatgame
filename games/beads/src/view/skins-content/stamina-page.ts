/**
 * `skins-content` 切片 4/4（[WXG-T-1403 · Wave F3b] spec §3.1）：体力不足提示弹窗
 * （原宿主 L909–931 / L1245–1371 搬入，仅排版压缩与两处注入，零行为/几何/色值变化）。
 *
 * 依赖红线（spec §3.2）：内置局部 `setBtnSpec`（零跨片依赖）；⛔ 零同级 runtime 互引、
 * ⛔ 严禁反引 `../skins-content.js`；tuning 直连 `../../config/tuning/<subfile>.js`（禁 barrel）。
 * 标题键 `staminaEmpty` 与大号心数字体（`UI_FONT.detailTitle` 在册例外）经宿主只读
 * `StaminaPageDeps` 注入（`menu-plate-title` 静态门要求两处字面量在册于宿主）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { HEART_AD_DAILY_LIMIT, HEART_AD_GAIN, STAMINA_START_COST } from '../../config/tuning/menu-meta.js';
import { DIALOG_CONTENT_TEXTURES, type DialogTitleKey } from '../../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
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
import { UI_FONT } from '../ui-theme.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from '../wood-controls.js';

/** 宿主注入的只读依赖（同帧消费、⛔ 不持状态，L5）。 */
export interface StaminaPageDeps {
    readonly titleKey: DialogTitleKey;
    readonly countFont: string;
}

// ── [WXG-T-1246] M06 体力不足内容区版式常量（spec `beads-dialog-content-menu §3.3-4`；
// 零裸 hex —— 色单源 = `config/wood-palette.ts`）。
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
/** M06「领 N 体力」前置广告图标边长（spec §3.3-4）。 */
const AD_ICON_SIZE_STAMINA = 30;

/** [WXG-T-1246] 暖木内容区色（模块级预派生 ⇒ 热路径零分配）。 */
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const DANGER_TEXT = WOOD_CONTROL_INK.dangerText;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const WALNUT_DIVIDER_STRONG = withAlpha(WOOD_CONTROL_INK.walnutDivider, 0.5);

/** 热路径零分配：内容腿为模块级函数 ⇒ 入参经模块级槽位同帧同步消费（⛔ 不持状态，L5）。 */
let _staminaData: MetaViewData | null = null;
let _staminaDeps: StaminaPageDeps | null = null;
const _staminaBtns: MutableDialogButtonSpec[] = [
    { label: '知道了', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button, disabled: false },
    { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.button, disabled: false },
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

/** 内容腿（[WXG-T-1246] spec §3.3-4）：上半英雄带（心徽 + 大号心数 + 消耗说明）→ 分隔线 → 下半说明带。 */
function drawStaminaContentLeg(
    builder: RenderModelBuilder,
    content: DialogBox,
    geo: ModalFrameGeometry,
): void {
    const data = _staminaData as MetaViewData;
    const deps = _staminaDeps as StaminaPageDeps;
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
        fill: DANGER_TEXT, font: frameFont(geo, deps.countFont), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(textCx, content.y + h * 0.57, `每局需消耗 ${STAMINA_START_COST} 点体力`, {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.body), align: 'center', baseline: 'middle',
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
            font: frameFont(geo, UI_FONT.label), align: 'center', baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
    }
    const regenSec = Math.max(0, data.staminaNextRegenSec ?? 0);
    const mm = String(Math.floor(regenSec / 60)).padStart(2, '0');
    const ss = String(regenSec % 60).padStart(2, '0');
    const regenText = regenSec > 0 ? `距离下次恢复还剩 ${mm}:${ss}（每 8 分钟 +1）` : '每 8 分钟自然恢复 1 点体力';
    builder.text(cx, content.y + h * 0.14, regenText, {
        fill: WARM_CREAM_SUB, font: frameFont(geo, UI_FONT.settingsHint), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/**
 * 画体力不足提示弹窗（`stamina-empty`：方案 A，广告补心 + 恢复倒计时）。
 * `[WXG-T-1220 §3.2-1]` 整版走 medium 模版双钮（牌 / ✕ / 钮行与 `staminaEmptyLayout` 同源）。
 * `deps` = 宿主模块级静态注入表（零每帧分配）。
 */
export function drawStaminaEmptyPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
    deps: StaminaPageDeps,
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
        'confirm', false, layout.buttons[1], data, adsLeft <= 0,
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
    _staminaDeps = deps;
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', 2, false), {
        titleKey: deps.titleKey,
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
