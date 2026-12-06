/**
 * RankView — 好友榜面板**视图**（ADR-0035 §5.2 S-3；2026-11-30 Figma `501:40` 定稿重绘）。
 *
 * 画：遮罩 → 关卡详情同款木牌（{@link drawModalPlate}，缺图回退纸面板）→ 标题 / 副标题 / 规则三行
 * → 空态卡（非 ready）→ ✕ → 返回 / 去设置开启（装扮馆通用按钮）。好友行由子域画布渲染（ADR-0035 §3.1
 * 最小隐私面：主域拿不到明细），主域只留出列表区 `layout.list`。
 *
 * 布局与命中同源在 `systems/rank-panel.ts`（`rankPanelLayout` / `hitRankPanel`），本层不另算几何。
 * 进出场几何走 `modalFrameLayout`（与暂停面板同一算式）；进度只读 `view.progress`，本层不自持计时。
 * 颜色一律取自 `palette` / `UI_SCRIM`（零 hex 字面量）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import {
    LEVEL_DETAIL_TEXTURES,
    LEVEL_DETAIL_TITLE_SHADOW,
    RANK_PANEL_GEO,
    RANK_RULE_LINES,
    UI_CONTAINER,
} from '../config/tuning.js';
import type { RankPanelView } from '../systems/rank-panel.js';
import {
    RANK_BUTTON_BACK,
    RANK_BUTTON_SETTINGS,
    RANK_DAILY_RULE_LINES,
    RANK_OPEN_DATA_TEXTURE,
    RANK_PANEL_SUBTITLE_DAILY,
    RANK_PANEL_SUBTITLE_LEVEL,
    RANK_PANEL_SUBTITLE_TOTAL,
    RANK_PANEL_TITLE,
    RANK_SUBTITLE_SEP,
    rankPanelLayout,
    rankStatusText,
} from '../systems/rank-panel.js';
import { drawModalScrim, frameFont, frameLen, frameX, frameY, modalFrameLayout } from './modal-frame.js';
import { drawCloseInset, drawModalPlate } from './meta-widgets.js';
import { withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT, UI_SCRIM, bodyFont } from './ui-theme.js';
import { TEXT_SHADOW_DARK, drawWoodActionButton } from './wood-controls.js';

const BODY_SHADOW = { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 } as const;

/** 画好友榜面板（`view.visible === false` ⇒ 整屏不画）。 */
export function drawRankPanel(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    view: RankPanelView,
): void {
    if (!view.visible) return;
    const layout = rankPanelLayout(view.settings, view.tabs);
    const t = Math.max(0, Math.min(1, view.progress));
    const geo = modalFrameLayout(layout.panel, t);
    drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha * t);
    drawModalPlate(builder, palette, geo, LEVEL_DETAIL_TEXTURES.plaque);

    // 板标题：与关卡详情 / 时间到同一木牌标题参数（ExtraBold 64 + 投影）。
    // `[WXG-T-443]` 内容与面板同比伸缩：位置/字号一律过 `frame*`（`scale === 1` 时逐字不变）。
    builder.text(geo.cx, frameY(geo, layout.titleY), RANK_PANEL_TITLE, {
        fill: palette.woodText,
        font: frameFont(geo, UI_FONT.detailTitle),
        align: 'center',
        baseline: 'middle',
        shadow: {
            color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha),
            offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx,
            offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown,
            blur: LEVEL_DETAIL_TITLE_SHADOW.blur,
        },
    });

    // 副标题：ready 态合并计数（`总榜 · 共 N 位好友上榜`）；画布宿主拿不到计数，只露榜名。
    // `[WXG-T-1190]` 双 Tab 态副标行让位给 Tab 行（`cyDown 192` 同带 ⇒ ⛔ 叠字）。
    if (!view.tabs) {
        const boardLabel =
            view.board === 'settle-total'
                ? RANK_PANEL_SUBTITLE_TOTAL
                : view.board === 'daily'
                    ? RANK_PANEL_SUBTITLE_DAILY
                    : RANK_PANEL_SUBTITLE_LEVEL;
        const subText = view.state === 'ready' && !view.canvas
            ? `${boardLabel}${RANK_SUBTITLE_SEP}${rankStatusText(view.state, view.count)}`
            : boardLabel;
        builder.text(geo.cx, frameY(geo, layout.subtitleY), subText, {
            fill: palette.woodText,
            font: frameFont(geo, UI_FONT.plateSub),
            align: 'center',
            baseline: 'middle',
            shadow: BODY_SHADOW,
        });
    }

    // 规则三行：`daily` 走今日挑战文案（行数一致 ⇒ `rulesY` 几何零漂）。
    const ruleLines = view.board === 'daily' ? RANK_DAILY_RULE_LINES : RANK_RULE_LINES;
    for (let i = 0; i < layout.rulesY.length; i += 1) {
        builder.text(geo.cx, frameY(geo, layout.rulesY[i]!), ruleLines[i]!, {
            fill: palette.woodText,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
            shadow: BODY_SHADOW,
        });
    }

    // 好友行：画布宿主由子域绘制（状态/空态也在画布里），主域只贴纹理。
    if (view.canvas) {
        const l = layout.list;
        builder.blit(
            RANK_OPEN_DATA_TEXTURE,
            frameX(geo, l.xMin),
            frameY(geo, l.yMin),
            frameLen(geo, l.xMax - l.xMin),
            frameLen(geo, l.yMax - l.yMin),
        );
    }

    // 空态卡：非 ready 且非画布宿主时画奶油卡 + 状态文案（`loading` 只换文案、不画进度条）。
    if (view.state !== 'ready' && !view.canvas) {
        const c = layout.card;
        builder.rect(frameX(geo, c.xMin), frameY(geo, c.yMin), frameLen(geo, c.xMax - c.xMin), frameLen(geo, c.yMax - c.yMin), {
            fill: palette.panel,
            radius: UI_CONTAINER.radiusCard,
        });
        builder.text(geo.cx, frameY(geo, layout.statusY), rankStatusText(view.state, view.count), {
            fill: palette.textDim,
            font: frameFont(geo, bodyFont(false, 'sub')),
            align: 'center',
            baseline: 'middle',
        });
    }

    for (const button of layout.buttons) {
        const r = button.rect;
        if (button.id === 'close') {
            // ✕：视觉 38² 居中于热区中心（热区 `TOUCH_MIN` 不缩）。
            const cx = frameX(geo, (r.xMin + r.xMax) / 2);
            const cy = frameY(geo, (r.yMin + r.yMax) / 2);
            const v = frameLen(geo, RANK_PANEL_GEO.close.visual);
            drawCloseInset(builder, palette, cx, cy, v, v, frameLen(geo, RANK_PANEL_GEO.close.arm), false);
            continue;
        }
        const bx = frameX(geo, r.xMin);
        const by = frameY(geo, r.yMin);
        const bw = frameLen(geo, r.xMax - r.xMin);
        const bh = frameLen(geo, r.yMax - r.yMin);
        const font = frameFont(geo, UI_FONT.button);
        // 装扮馆通用按钮：返回 = 暖米浅木（cancel）；去设置开启 = 焦糖橡木（confirm）。
        if (button.id === 'back') {
            drawWoodActionButton(builder, bx, by, bw, bh, RANK_BUTTON_BACK, font, 'cancel', false, false, false);
        } else if (button.id === 'settings') {
            drawWoodActionButton(builder, bx, by, bw, bh, RANK_BUTTON_SETTINGS, font, 'confirm', false, false, false);
        } else if (button.id === 'tab-total' || button.id === 'tab-daily') {
            // `[WXG-T-1190]` 双 Tab：热区 88 内居中绘视觉 56；当前榜 = confirm 高亮，另一 Tab = cancel。
            const vh = frameLen(geo, RANK_PANEL_GEO.tab.visualH);
            const vy = frameY(geo, (r.yMin + r.yMax) / 2) - vh / 2;
            const active =
                (button.id === 'tab-total' && view.board === 'settle-total') ||
                (button.id === 'tab-daily' && view.board === 'daily');
            drawWoodActionButton(
                builder,
                bx,
                vy,
                bw,
                vh,
                button.id === 'tab-total' ? RANK_PANEL_SUBTITLE_TOTAL : RANK_PANEL_SUBTITLE_DAILY,
                font,
                active ? 'confirm' : 'cancel',
                false,
                false,
                false,
            );
        }
    }
}
