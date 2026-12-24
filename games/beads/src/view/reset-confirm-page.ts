/**
 * 重置游戏确认弹窗整页（`reset-confirm`）：`medium` 模版 / B 类双钮（取消 / 确认重置），
 * 无 ✕、禁遮罩关闭；叠在设置弹窗之上（`drawDialogTemplate` 单源）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import { frameFont, frameLen, type ModalFrameGeometry } from './modal-frame.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import type { BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';

const ANN_BODY_INK = WOOD_CONTROL_INK.warmCreamSub;

const _resetBtns: MutableDialogButtonSpec[] = [
    { label: '取消', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button },
    { label: '确认重置', variant: 'confirm', highlighted: true, pressed: false, font: UI_FONT.button },
];

function drawResetContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const cx = content.x + content.w / 2;
    const cy = content.y + content.h / 2;
    builder.text(cx, cy + frameLen(geo, 30), '将清空全部进度与设置', {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(cx, cy - frameLen(geo, 16), '此操作不可恢复，确定重置吗？', {
        fill: ANN_BODY_INK,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
    });
}

export function drawResetConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const cancelBtn = layout.buttons[0];
    const okBtn = layout.buttons[1];
    _resetBtns[0]!.pressed = cancelBtn !== undefined && data.pressed === cancelBtn;
    _resetBtns[1]!.pressed = okBtn !== undefined && data.pressed === okBtn;
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', 2, false), {
        titleKey: 'resetConfirm',
        title: '重置游戏',
        buttons: _resetBtns,
        contentFrame: true,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawResetContentLeg);
}
