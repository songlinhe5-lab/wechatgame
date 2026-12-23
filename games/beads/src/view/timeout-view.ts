/**
 * `[WXG-T-614]` 倒计时结束弹窗 **View**（`ui-architecture-beads §5`）——Figma「倒计时结束弹窗」
 * 页 `225:126` · 抠图层 `231:281`（文件 `PBIK3RbfGlfzFsAnd97ZsP`）。规格正本 = `design/ux/timeout-panel-spec.md`。
 *
 * 纯函数 `(builder, viewModel, palette)`：⛔ 不 import 快照 / shell / 游戏对象，
 * ⛔ 不出现 `overlay ===` / `phase ===` 导航判断，⛔ 不持有状态。展示数据全来自
 * {@link TimeoutViewModel}（只读）；几何由 `failPanelLayout` / 模版 `computeDialogLayout`
 * 单源 ⇒ **绘制与命中同源**。
 *
 * `[WXG-T-1222]` 包 3：整版切 `drawDialogTemplate` —— 底板（medium 可续时 / short 仅重试，0 钮 +
 * 右上叉）与放弃确认（short 2 钮 + 右上叉）都归模版（零残留 DialogShell 四件套直调）；
 * 内容腿（特化大钮 / 副标 / 牌底提示）全部过 `frame*` 同轴换算（K-186）。
 * 遮罩由路由 `dialogPhaseRoute('fail')` 的平级前置 `fail:scrim` 容器注入（本容器零内联遮罩）。
 *
 * ⚠ 坐标口径：布局真源 y-up；钮内文字锚（`TIMEOUT_GEO` 牌内相对锚 y 向下）经 `frameLen`
 * 同比换算。逐机位移只动牌框，内容不撕裂。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { TIMEOUT_GEO, TIMEOUT_TEXTURES } from '../config/tuning/timeout-panel.js';

import { computeDialogLayout, drawDialogTemplate, type DialogBox, type MutableDialogButtonSpec } from './dialog-template.js';
import { STAR_GOLD, withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT, bodyFont } from './ui-theme.js';
import { menuBitmapReady } from './meta-widgets.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import type { TimeoutButtonViewModel, TimeoutViewModel } from './timeout-view-model.js';
// `T-Fix-01`：木面内容框（`contentFrame: true` 档）内文字统一奶油白 + 深投影（单源 wood-controls）。
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';

const GEO = TIMEOUT_GEO;
/**
 * 文字描边的四向垫底偏移（设计 px）。稿 `233:39/40/49` 均带 SOLID stroke，而 `TextCommand`
 * 只有 `shadow` 无 stroke ⇒ 用「四向深墨垫底 + 面字」复刻（术式同 `drawCloseInset` 的双 pass 嵌线）。
 * 这不只是像稿：绿钮面自带高光渐变，实测奶油墨压亮部只有 2.13:1，**垫底后字对深墨 10.63:1**
 * （字形矩形取样法与全表见规格 §4.3；⛔ 整条横带取样会混入木框高光，min 假掉到 1.16）。
 */
const STROKE_OFFSETS: readonly (readonly [number, number])[] = [[-2, 0], [2, 0], [0, -2], [0, 2]];
/** 稿钮内文字 DROP_SHADOW：`#3B1E05` α0.8 · offset(0,+3) · blur 0（y 向下 ⇒ 视图取负）。 */
const TEXT_SHADOW_ALPHA = 0.8;
const TEXT_SHADOW_DY = -3;

/** 描边字（四向垫底 + 面字带硬投影；偏移过 `frameLen` 同比换算，K-186）。`shadow` 传已含 α 的色串。
 * `T-Fix-03`：`geo` 必填（全部调用方已传），撤 undefined 分支；字影 `offsetY` 同比换算。 */
function drawStrokedText(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    text: string,
    fill: string,
    stroke: string,
    font: string,
    shadow: string,
    geo: ModalFrameGeometry,
): void {
    for (let i = 0; i < STROKE_OFFSETS.length; i += 1) {
        const o = STROKE_OFFSETS[i]!;
        builder.text(x + frameLen(geo, o[0]), y + frameLen(geo, o[1]), text, { fill: stroke, font, align: 'center', baseline: 'middle' });
    }
    builder.text(x, y, text, {
        fill,
        font,
        align: 'center',
        baseline: 'middle',
        shadow: { color: shadow, offsetX: 0, offsetY: frameLen(geo, TEXT_SHADOW_DY), blur: 0 },
    });
}

/**
 * 单枚钮（内容腿）：面（位图 / 回退纯色 / 禁用灰）+ 主行 + 副行。
 * 文字横锚：**位图腿**用稿面 `textCx`（让开左侧烘入的 ▶ / 循环箭头图标，实测图标占 0–153.5 / 0–136.5）；
 * 回退与禁用腿无图标 ⇒ 回到钮心（⛔ 不留一段莫名左偏）。全部过 `frame*`（K-186）。
 */
function drawTimeoutButton(
    builder: RenderModelBuilder,
    b: TimeoutButtonViewModel,
    palette: BeadsPalette,
    geo: ModalFrameGeometry,
): void {
    const r = b.rect;
    const x = frameX(geo, r.xMin);
    const w = frameLen(geo, r.xMax - r.xMin);
    const h = frameLen(geo, r.yMax - r.yMin);
    const y = frameY(geo, r.yMin) + b.pressDy;
    const primary = b.id === 'revive';
    // `[WXG-T-1270]` calm 大钮：无稿位图 ⇒ `hintBlue` 纯色面；文字锚随 h/continueBtn.h 同比缩放
    //（双大钮档钮高 96 < 稿 154，`continueBtn` 锚 yDown 系按 154 档标定）。
    const calm = b.id === 'calm-retry';
    const big = primary || calm;
    const anchor = big ? GEO.continueBtn : GEO.retryBtn;
    const font = frameFont(geo, big ? UI_FONT.timeoutAction : UI_FONT.timeoutRetry);
    // K-186：锚比例用设计高（未乘 geo.scale），缩放统一由 frameLen 施加，防 opening 期二次缩放。
    const designH = r.yMax - r.yMin;
    const anchorScale = calm ? designH / GEO.continueBtn.h : 1;
    const titleY = y + h - frameLen(geo, anchor.titleCyDown * anchorScale);

    // EP12-S4 禁用态（广告在播）：面 `woodFaceDisabled` + 字 `woodText`@60%，无描边无投影
    //（screens.md §4 矩阵 T3「禁用」列 = 可点性消失双通道；对比属 R-8 登记豁免）。
    if (b.disabled) {
        builder.rect(x, y, w, h, { fill: palette.woodFaceDisabled, radius: frameLen(geo, GEO.radius.button) });
        builder.text(x + w / 2, titleY, b.label, {
            fill: withAlpha(palette.woodText, 0.6),
            font,
            align: 'center',
            baseline: 'middle',
        });
        return;
    }

    let bitmap = false;
    if (calm) {
        // 从容一局腿：引导蓝纯色面（亮面 ⇒ 墨换深藏青，口径同 retry 回退腿）。
        builder.rect(x, y, w, h, { fill: palette.hintBlue, radius: frameLen(geo, GEO.radius.button) });
    } else {
        const tex = primary ? TIMEOUT_TEXTURES.continueBtn : TIMEOUT_TEXTURES.retryBtn;
        bitmap = menuBitmapReady(tex);
        if (bitmap) {
            builder.blit(tex, x, y, w, h);
        } else {
            // 回退面取既有令牌（成功绿 / 引导蓝）；亮面 ⇒ 墨换深藏青（实测 5.65 / 3.41:1 ✓）。
            builder.rect(x, y, w, h, {
                fill: primary ? palette.success : palette.hintBlue,
                radius: frameLen(geo, GEO.radius.button),
            });
        }
    }
    const textX = bitmap ? x + frameLen(geo, anchor.textCx) : x + w / 2;
    const shadow = withAlpha(palette.shadowInk, TEXT_SHADOW_ALPHA);
    drawStrokedText(
        builder, textX, titleY, b.label,
        bitmap ? palette.woodText : palette.text,
        palette.plateTitleInk, font, shadow, geo,
    );
    // 副行（续时钮稿 `233:40` / calm 钮「时长+20% · 封顶1★」）：金墨压深绿 min 4.37 / mean 4.77 ✓
    //（22 bold 属大字号档 ⇒ 门 3:1）；描边墨取 `shadowInk`（≈稿 #3B2A05）。
    if (b.hint) {
        drawStrokedText(
            builder, textX, y + h - frameLen(geo, GEO.continueBtn.hintCyDown * anchorScale), b.hint,
            bitmap ? STAR_GOLD : palette.text,
            palette.shadowInk, frameFont(geo, UI_FONT.plateSub), shadow, geo,
        );
    }
}

/**
 * `[WXG-T-1004 → T-1051]` 放弃确认对话框（独立成层：确认态**只画它**）。
 *
 * ⛔ 不可再叠画「时间到」木牌与按钮：同一容器内通道序恒为 `blit < graphics < labels`
 * （`UI_SCOPE_CHANNEL_ORDER`）⇒ 文字腿永远压在矩形腿之上，白纸面板（graphics）盖不住下层
 * 按钮文字（labels），实帧表现为「继续本关 / 看广告能增加180秒时间 / 重试本关」穿透面板。
 * 确认层本身是完整问答 ⇒ 底牌无需保留（也省掉一层视觉噪声）。
 *
 * `[WXG-T-1222]` 包 3：整版切 `drawDialogTemplate('short', 2 钮, showClose:true)` ——
 * 底板 / 标题（暖杏金）/ 右上叉（按下态 `confirmClosePressed`）/ 底双钮（216×76 木面）全归模版；
 * 内容腿 = 副文居中于内容区（全部过 `frame*`）；Q 弹动效与宿主共用 `vm.modalState/modalProgress`。
 */
/** 放弃确认底双钮复用写槽（`[0]` 取消 / `[1]` 确定放弃，与命中同源 `dlg.buttons[0..1]`）。 */
const CONFIRM_BTN_BUF = [
    { label: '', variant: 'cancel' as const, highlighted: false, pressed: false, font: UI_FONT.panelButton },
    { label: '', variant: 'confirm' as const, highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _confirmVm: TimeoutViewModel | null = null;

/** 放弃确认内容腿：副文居中于内容区（`T-Fix-01`：木面内容框内奶油白 + 深投影）。 */
function drawConfirmContentLeg(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const vm = _confirmVm as TimeoutViewModel;
    b.text(content.x + content.w / 2, content.y + content.h / 2, vm.confirmMsg, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, bodyFont(vm.largeText, 'sub')),
        align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

function drawConfirmDialog(
    builder: RenderModelBuilder,
    vm: TimeoutViewModel,
    palette: BeadsPalette,
): void {
    CONFIRM_BTN_BUF[0]!.label = vm.confirmNoLabel;
    CONFIRM_BTN_BUF[0]!.pressed = vm.confirmButtons[0]!.pressed;
    CONFIRM_BTN_BUF[1]!.label = vm.confirmYesLabel;
    CONFIRM_BTN_BUF[1]!.pressed = vm.confirmButtons[1]!.pressed;
    _confirmVm = vm;
    drawDialogTemplate(
        builder,
        palette,
        computeDialogLayout('short', 2, false),
        {
            titleKey: 'giveUpConfirm',
            title: vm.confirmTitle,
            closePressed: false,
            buttons: CONFIRM_BTN_BUF,
            contentFrame: true,
            clipContent: true,
            modalState: vm.modalState,
            progress: vm.modalProgress,
            reduceMotion: vm.reduceMotion,
        },
        drawConfirmContentLeg,
    );
}

/** 倒计时牌底双钮（模版钮行）复用写槽：左「重试本关」/ 右「回主菜单」，均弱化为 `cancel` 浅面（参考暂停对话框）。 */
const TIMEOUT_ROW_BTNS: MutableDialogButtonSpec[] = [
    { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
    { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];

/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 调色经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _timeoutVm: TimeoutViewModel | null = null;
let _timeoutPalette: BeadsPalette | null = null;

/** 倒计时牌内容腿：续时特化大钮 / 说明行 / 一次性提示（经槽位转发，全 `frame*` 换算）。 */
function drawTimeoutContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const vm = _timeoutVm as TimeoutViewModel;
    const palette = _timeoutPalette as BeadsPalette;
    // 内容腿 ①：特化大钮（revive / calm-retry，按布局单源取前 `buttonCount − 2` 枚；
    // 「重试本关 / 回主菜单」已弱化为模版底双钮，见 `drawTimeoutView` 的 rowOffset 腿）。
    const contentCount = vm.buttonCount >= 2 ? vm.buttonCount - 2 : 0;
    for (let i = 0; i < contentCount; i += 1) {
        drawTimeoutButton(b, vm.buttons[i]!, palette, geo);
    }
    // 内容腿 ②：说明行「本关已续时」（仅重试档，content 顶下 18；亮木面上单墨够不到
    // 3:1 ⇒ 与钮内字同术式描边垫底。字号随 `largeText`（属说明类，非按钮族）。
    if (vm.subtitle) {
        drawStrokedText(
            b, frameX(geo, (vm.plate.xMin + vm.plate.xMax) / 2), frameY(geo, vm.subtitleY), vm.subtitle,
            palette.woodText, palette.plateTitleInk, frameFont(geo, bodyFont(vm.largeText, 'sub')),
            withAlpha(palette.shadowInk, TEXT_SHADOW_ALPHA), geo,
        );
    }
    // 内容腿 ③：一次性提示（如 Noop 广告「即将开放」）：牌底留白带中线（布局单源
    // `hintY` = plate.y + 45），实测奶油墨 min 3.26（22）/ 3.04（28）✓ 大字号档。
    if (vm.hint) {
        b.text(frameX(geo, (vm.plate.xMin + vm.plate.xMax) / 2), frameY(geo, vm.hintY), vm.hint, {
            fill: palette.woodText,
            font: frameFont(geo, bodyFont(vm.largeText, 'sub')),
            align: 'center',
            baseline: 'middle',
        });
    }
}

export function drawTimeoutView(
    builder: RenderModelBuilder,
    vm: TimeoutViewModel,
    palette: BeadsPalette,
): void {
    // `[WXG-T-1051]` 确认态只画确认对话框（⛔ 不叠画底牌，理由见 `drawConfirmDialog`）。
    if (vm.confirming) {
        drawConfirmDialog(builder, vm, palette);
        return;
    }

    // `[WXG-T-1222]` 包 3 + 底双钮弱化：整版切 `drawDialogTemplate`（medium 可续时或含从容钮 /
    // short 仅重试，底部左右 2 钮「重试本关 / 回主菜单」参考暂停对话框）；`contentFrame: false`、`clipContent: false`。
    const rowOffset = vm.buttonCount >= 2 ? vm.buttonCount - 2 : 0;
    for (let i = 0; i < 2; i += 1) {
        const slot = vm.buttons[rowOffset + i];
        const btn = TIMEOUT_ROW_BTNS[i]!;
        btn.label = slot ? slot.label : '';
        btn.pressed = slot ? slot.pressed : false;
    }
    _timeoutVm = vm;
    _timeoutPalette = palette;
    drawDialogTemplate(
        builder,
        palette,
        computeDialogLayout(vm.reviveAvailable || vm.calmOfferAvailable ? 'medium' : 'short', 2, false),
        {
            titleKey: 'failTimeout',
            title: vm.title,
            closePressed: false,
            buttons: TIMEOUT_ROW_BTNS,
            contentFrame: false,
            clipContent: false,
            modalState: vm.modalState,
            progress: vm.modalProgress,
            reduceMotion: vm.reduceMotion,
        },
        drawTimeoutContentLeg,
    );
}
