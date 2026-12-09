/**
 * RankView — 好友榜面板**视图**（ADR-0035 §5.2 S-3；2026-11-30 Figma `501:40` 定稿重绘）。
 *
 * `[WXG-T-1220 包 2 · Task 4.2]`（spec `beads-dialog-template-menu §3.1` 行 11、`§3.2-8`）：
 * 整版切 `drawDialogTemplate`（`tall` / `settings ? 2 : 1` 钮 / 右上叉 / `contentFrame: false` /
 * `clipContent: true`）——木牌底板、标题（暖杏金缺省字色）、✕、底部返回·去设置钮行与 Q 弹动效
 * 全部由模版单源给出，旧 `drawDialogPlate` / `drawDialogTitle` / `drawDialogClose` /
 * `drawDialogActionButton` 直调退场（Scenario 1 零残留）。
 * 本件只剩**内容带**：副标题（单 Tab 态）或「总榜 / 今日挑战」双 Tab（纸 chip，用户 2026-12-09 令）
 * → 规则三行 → 好友列表（画布宿主贴子域纹理）→ 空态卡 + 状态文案。锚一律相对模版 `content`
 * （`509×694`）顶缘（单源 {@link RANK_PANEL_GEO}），落笔前经 `frameX/frameY/frameLen/frameFont`
 * 同比换算（K-186）；Tab 热区直读 `rankPanelLayout`（与 `hitRankPanel` 同引用，§20-4）。
 *
 * 遮罩两腿（spec §3.2-8）：`inlineScrim = true`（缺省，对局侧 `view-model.ts` 零改动）⇒ 本层
 * 先发 `UI_SCRIM.canvas × alpha × progress` 内联遮罩，逐字节沿用旧行为；`false`（菜单侧）⇒
 * 遮罩由 `meta-view.ts::MENU_PAGE` 的平级前置容器 `rank:scrim` 发（T-1028 通道翻转后容器内
 * Graphics 会盖住 blit 木牌 ⇒ 内联遮罩不得留在本容器），本层不画。
 *
 * 布局与命中同源在 `systems/rank-panel.ts`（`rankPanelLayout` / `hitRankPanel`），本层不另算几何。
 * 颜色一律取自 `palette` / `UI_SCRIM`（零 hex 字面量）。好友行由子域画布渲染（ADR-0035 §3.1
 * 最小隐私面：主域拿不到明细），主域只留出列表区 `layout.list`。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import {
    RANK_PANEL_GEO,
    RANK_RULE_LINES,
    UI_CONTAINER,
} from '../config/tuning.js';
import type { RankButton, RankPanelLayout, RankPanelView } from '../systems/rank-panel.js';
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
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import { drawModalScrim, frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { type BeadsPalette } from './palette.js';
import { UI_FONT, UI_SCRIM, bodyFont } from './ui-theme.js';
import { TEXT_SHADOW_DARK } from './wood-controls.js';

const BODY_SHADOW = { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 } as const;

/**
 * 热路径零分配（同 `gallery-view.ts` 模具）：内容腿为模块级函数 ⇒ 视图 / 版面 / 色板经模块级槽位
 * **同帧**消费（⛔ 不持状态，L5）；底钮行 = 模块级预分配槽（返回 / 去设置文案常量 ⇒ 仅就地写 `pressed`）。
 */
let _rankView: RankPanelView | null = null;
let _rankLayout: RankPanelLayout | null = null;
let _rankPalette: BeadsPalette | null = null;
const _rankBtns: MutableDialogButtonSpec[] = [
    { label: RANK_BUTTON_BACK, variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
    { label: RANK_BUTTON_SETTINGS, variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];

/** 内容带：副标题或双 Tab → 规则三行 → 列表纹理 / 空态卡（`content` 已换算，锚走 `frameLen`）。 */
function drawRankContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const view = _rankView as RankPanelView;
    const layout = _rankLayout as RankPanelLayout;
    const pal = _rankPalette as BeadsPalette;
    const g = RANK_PANEL_GEO;
    const cx = content.x + content.w / 2;
    const top = content.y + content.h;

    // 副标题：ready 态合并计数（`总榜 · 共 N 位好友上榜`）；画布宿主拿不到计数，只露榜名。
    // `[WXG-T-1190]` 双 Tab 态副标行让位给 Tab 行（同带 ⇒ ⛔ 叠字）。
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
        builder.text(cx, top - frameLen(geo, g.band.tabCyDown), subText, {
            fill: pal.woodText,
            font: frameFont(geo, UI_FONT.plateSub),
            align: 'center',
            baseline: 'middle',
            shadow: BODY_SHADOW,
        });
    }

    // 规则三行：`daily` 走今日挑战文案（行数一致 ⇒ 几何零漂）。
    const ruleLines = view.board === 'daily' ? RANK_DAILY_RULE_LINES : RANK_RULE_LINES;
    for (let i = 0; i < layout.rulesY.length; i += 1) {
        builder.text(cx, frameY(geo, layout.rulesY[i]!), ruleLines[i]!, {
            fill: pal.woodText,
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
            fill: pal.panel,
            radius: UI_CONTAINER.radiusCard,
        });
        builder.text(cx, frameY(geo, layout.statusY), rankStatusText(view.state, view.count), {
            fill: pal.textDim,
            font: frameFont(geo, bodyFont(false, 'sub')),
            align: 'center',
            baseline: 'middle',
        });
    }

    // 双 Tab（内容区，非模版钮）：热区 88 内居中绘视觉 56。用户 2026-12-09 令「总榜/今日挑战
    // 不要用通用（木钮）样式」⇒ 纸 chip（选关纸面板语言：`panel` 底 + `panelBorder` 描边 +
    // `radiusChip`；active 加粗 3px + 主墨，inactive 1px + 次墨，零新 hex）。
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const button: RankButton = layout.buttons[i]!;
        if (button.id !== 'tab-total' && button.id !== 'tab-daily') continue;
        const r = button.rect;
        const bx = frameX(geo, r.xMin);
        const bw = frameLen(geo, r.xMax - r.xMin);
        const vh = frameLen(geo, g.tab.visualH);
        const vy = frameY(geo, (r.yMin + r.yMax) / 2) - vh / 2;
        const active =
            (button.id === 'tab-total' && view.board === 'settle-total') ||
            (button.id === 'tab-daily' && view.board === 'daily');
        builder.rect(bx, vy, bw, vh, {
            fill: pal.panel,
            stroke: pal.panelBorder,
            lineWidth: active ? 3 : 1,
            radius: UI_CONTAINER.radiusChip,
        });
        builder.text(bx + bw / 2, vy + vh / 2,
            button.id === 'tab-total' ? RANK_PANEL_SUBTITLE_TOTAL : RANK_PANEL_SUBTITLE_DAILY, {
                fill: active ? pal.text : pal.textDim,
                font: frameFont(geo, UI_FONT.button),
                align: 'center',
                baseline: 'middle',
            });
    }
}

/** 画好友榜面板（`view.visible === false` ⇒ 整屏不画）。 */
export function drawRankPanel(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    view: RankPanelView,
    inlineScrim = true,
    reduceMotion = false,
): void {
    if (!view.visible) return;
    const layout = rankPanelLayout(view.settings, view.tabs);
    // 对局侧缺省腿：内联遮罩浓度仍 = `UI_SCRIM.alpha × progress`（逐字节沿用旧行为）。
    if (inlineScrim) {
        drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha * Math.max(0, Math.min(1, view.progress)));
    }
    _rankView = view;
    _rankLayout = layout;
    _rankPalette = palette;
    // 底钮行不接 `pressed`（旧实现亦恒 false：好友榜无 meta 按压态通道）。
    _rankBtns[0]!.pressed = false;
    _rankBtns[1]!.pressed = false;
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', view.settings ? 2 : 1, true), {
        titleKey: 'rank',
        title: RANK_PANEL_TITLE,
        buttons: _rankBtns,
        // 内容自带奶油卡 / 纸 chip ⇒ 不叠整块内容框（spec §3.1 行 11 `contentFrame: false`）。
        contentFrame: false,
        clipContent: true,
        modalState: view.modalState,
        progress: view.progress,
        reduceMotion,
    }, drawRankContentLeg);
}
