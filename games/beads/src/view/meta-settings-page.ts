/**
 * `[WXG-T-935]` 设置弹窗**装配门面**（`ui-architecture-beads §5` Presenter→View 边界）。
 *
 * 用户令：设置对话框底板与关卡详情页 / 选关页**共用同一块木牌**；内容按钮单列 cell 列表，
 * 超过中间可视窗高度 ⇒ 作为滚动控件上下滚动。
 *
 * `[WXG-T-1220 §3.1-3]` 整版切 `drawDialogTemplate`（tall / 0 钮 / 右上叉 / `clipContent: false`）：
 * 几何单源 = `computeDialogLayout('tall', 0, true)`；可视窗由 `settings-content.ts` 从
 * `content` 派生（顶留呼吸 / 底扣页脚）；滚动列表仍自 `builder.clip` 单次裁切（ADR-0037）；
 * 遮罩归路由层 `dialogRouteScrim('light')`（浓度 0.3 档不变）。
 *
 * `[ADR-0037]` 滚动列表用 `builder.clip` 逐容器裁切（容器内的裁切子树 + 后置层）：
 * 拖动时半行 cell 照样画、只按窗矩形裁像素 ⇒ 不再需要「整行完整才画」。
 * ⛔ 容器外仍禁止 `builder.clip`（全局 clipHost 会把位图挂到容器外，ADR-0033）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { type BeadsPalette } from './palette.js';
import { UI_FONT, pressOffset } from './ui-theme.js';
import { label } from './meta-widgets.js';
// `[WXG-T-1220 §3.1-3]` 整版单源：底板 / 标题 / 叉 / 动效全走 `DialogTemplate`（⛔ 不再直调外壳三件）。
import { computeDialogLayout, drawDialogTemplate, type DialogBox } from './dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { settingsViewport } from './meta-layout.js';
import {
    drawSettingsAbout,
    drawSettingsContent,
    drawSettingsWoodButton,
    isSettingsAction,
} from './settings-content.js';
import { COPY_TOKENS } from '../config/copy-tokens.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';

/**
 * 热路径零分配：`drawDialogTemplate` 内容回调为模块级函数 ⇒ 页面入参经模块级槽位
 * 同帧同步消费（⛔ 不持状态，L5：只读一帧后即被覆写）。
 */
let _pageData: MetaViewData | null = null;
let _pagePalette: BeadsPalette | null = null;
let _pageLayout: MetaLayout | null = null;

function drawSettingsContentLeg(builder: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _pageData as MetaViewData;
    const palette = _pagePalette as BeadsPalette;
    const layout = _pageLayout as MetaLayout;

    // 中间可视窗：内容块（滚动 + 逐容器裁切）；右侧滚动条已按用户 2026-11-17 指令删除。
    const scroll = data.settingsScroll ?? 0;
    const viewport = settingsViewport();
    builder.clip(
        frameX(geo, viewport.x), frameY(geo, viewport.y),
        frameLen(geo, viewport.w), frameLen(geo, viewport.h),
    );
    try {
        drawSettingsContent(builder, data, palette, layout.buttons, scroll, viewport, geo);
    } finally {
        builder.unclip();
    }

    // 固定 chrome：仅在线导入（调试入口，宿主配了服务地址才画；不随内容滚动）。
    // `[WXG-T-935]` 底部「返回」已删（Figma 设置页 2026-11-14）：关闭 = 右上 ✕ / 点木牌外。
    for (const b of layout.buttons) {
        if (isSettingsAction(b.id)) continue;
        if (b.id === 'close-settings' || b.id === 'dismiss-settings') continue;
        if (b.id === 'studio-import' && !data.studioEnabled) continue;
        const pressed = data.pressed === b;
        const by = b.box.y + pressOffset(pressed, data.reduceMotion);
        drawSettingsWoodButton(
            builder,
            palette,
            frameX(geo, b.box.x),
            frameY(geo, by),
            frameLen(geo, b.box.w),
            frameLen(geo, b.box.h),
            label(b.id, data),
            frameFont(geo, UI_FONT.button),
            pressed,
        );
    }

    // 页脚「关于 · 版本」= 版本号唯一落点（只读、无热区）；随整版同比。
    drawSettingsAbout(builder, palette, computeDialogLayout('tall', 0, true).plate, geo);
}

export function drawSettingsPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    _pageData = data;
    _pagePalette = palette;
    _pageLayout = layout;
    // `clipContent: false`：滚动列表在回调内自带单次 `clip`（ADR-0037 禁叠套）；
    // 标题缺省暖杏金（`dialogTitleFill` = `clearTitleInk`，与旧直绘腿同色）。
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 0, true), {
        titleKey: 'settings',
        title: COPY_TOKENS.btn_settings_label,
        closePressed: data.pressed?.id === 'close-settings',
        clipContent: false,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawSettingsContentLeg);
}
