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
 * 遮罩单腿（`[WXG-T-1222]` 包 3 `spec §3.3` 收口包 2 P2）：旧 `inlineScrim` 形参已退场 ⇒
 * 本层**零内联遮罩**，菜单侧与对局侧均由平级前置容器 `rank:scrim` 发（T-1028 通道翻转后
 * 容器内 Graphics 会盖住 blit 木牌 ⇒ 内联遮罩不得留在本容器，ADR-0033 DEC-8 禁嵌套）。
 *
 * 布局与命中同源在 `systems/rank-panel.ts`（`rankPanelLayout` / `hitRankPanel`），本层不另算几何。
 * 颜色一律取自 `palette`（零 hex 字面量）。好友行由子域画布渲染（ADR-0035 §3.1
 * 最小隐私面：主域拿不到明细），主域只留出列表区 `layout.list`。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';
import { RANK_PANEL_GEO, RANK_RULE_LINES } from '../config/tuning/rank-panel.js';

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
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { type BeadsPalette, withAlpha } from './palette.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { UI_FONT, bodyFont } from './ui-theme.js';
import { drawWoodContentFrame, TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';

const BODY_SHADOW = { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 } as const;

// ── [WXG-T-1246] 暖木内容区色（单源 = `config/wood-palette.ts`；模块级预派生 ⇒ 热路径零分配）。
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;
const AMBER_TAB_BOT = WOOD_CONTROL_INK.amberTabBot;
const AMBER_TAB_BORDER = WOOD_CONTROL_INK.amberTabBorder;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const RULES_BAR_FILL = withAlpha(WOOD_CONTROL_INK.walnutInset, 0.82);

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

    // [WXG-T-1246] 规则三行暗胡桃木凹槽底衬（spec §3.3-5；T-Fix-01 修正 Y 向上反算）：
    // `layout.rulesY` 为设计空间 **Y 向上**（首行 y 最大）⇒ 上让 `padTop` / 下探 `padBottom`
    // 分别为 **加/减**（旧 `-padTop/+padBottom` 反得负高度 `h = -22`）。`barYMax - barYMin = +82`
    //（下缘与空态卡顶缘 `contentTopDown 190` 齐平），同源免再写数字。
    const bar = g.rulesBar;
    const barYMax = layout.rulesY[0]! + bar.padTop;
    const barYMin = layout.rulesY[layout.rulesY.length - 1]! - bar.padBottom;
    const barH = frameLen(geo, barYMax - barYMin);
    // `content` 已由模版换算（K-186）⇒ 横向直用；纵向锚 = 设计空间下缘 `barYMin` ⇒ 过 `frameY`。
    builder.rect(content.x, frameY(geo, barYMin), content.w, barH, {
        fill: RULES_BAR_FILL,
        stroke: WALNUT_INSET_BORDER,
        lineWidth: frameLen(geo, bar.lineWidth),
        radius: frameLen(geo, bar.radius),
    });
    // 规则三行：`daily` 走今日挑战文案（行数一致 ⇒ 几何零漂）。
    const ruleLines = view.board === 'daily' ? RANK_DAILY_RULE_LINES : RANK_RULE_LINES;
    for (let i = 0; i < layout.rulesY.length; i += 1) {
        builder.text(cx, frameY(geo, layout.rulesY[i]!), ruleLines[i]!, {
            fill: WARM_CREAM_SUB,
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

    // 空态卡：非 ready 且非画布宿主 ⇒ 暗胡桃木凹槽框 + 上半三花猫插画 + 下半高对比状态文案
    //（`loading` 只换文案、不画进度条；K-253 双腿：位图 blit / 缺图腿程序化暖木双环爪印）。
    if (view.state !== 'ready' && !view.canvas) {
        const c = layout.card;
        const cardL = frameX(geo, c.xMin);
        const cardB = frameY(geo, c.yMin);
        const cardW = frameLen(geo, c.xMax - c.xMin);
        const cardH = frameLen(geo, c.yMax - c.yMin);
        drawWoodContentFrame(builder, cardL, cardB, cardW, cardH, false);
        const art = g.emptyArt;
        const artW = frameLen(geo, art.w);
        const artH = frameLen(geo, art.h);
        const artCx = cardL + cardW / 2;
        // 上半居中：卡片纵向 3/4 处 = 上半带中心。
        const artCy = cardB + cardH * 0.75;
        if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.rankEmptyCat)) {
            builder.blit(DIALOG_CONTENT_TEXTURES.rankEmptyCat, artCx - artW / 2, artCy - artH / 2, artW, artH);
        } else {
            // 程序化暖木双环爪印：外环 + 掌垫 + 三趾（零 hex，色单源 = wood-palette）。
            const padR = frameLen(geo, art.fallbackPadR);
            const toeR = frameLen(geo, art.fallbackToeR);
            builder.circle(artCx, artCy, padR * 1.45, { stroke: WALNUT_INSET_BORDER, lineWidth: frameLen(geo, 3) });
            builder.circle(artCx, artCy, padR, { fill: WALNUT_INSET });
            builder.circle(artCx - toeR * 1.8, artCy + padR * 1.05, toeR, { fill: WALNUT_INSET });
            builder.circle(artCx, artCy + padR * 1.35, toeR, { fill: WALNUT_INSET });
            builder.circle(artCx + toeR * 1.8, artCy + padR * 1.05, toeR, { fill: WALNUT_INSET });
        }
        // 下半高对比奶油色状态文案（替代旧白卡上的次级墨）。
        builder.text(artCx, cardB + cardH * 0.25, rankStatusText(view.state, view.count), {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, bodyFont(false, 'sub')),
            align: 'center',
            baseline: 'middle',
            shadow: BODY_SHADOW,
        });
    }

    // 双 Tab（内容区，非模版钮）：热区 88 内居中绘视觉 56。`[WXG-T-1246]` 撤白纸 chip：
    // 选中 = 暖琥珀木质 Tab（`amberTabTop` 底 + 下半 `amberTabBot` 微阶 + `amberTabBorder` 描边 +
    // `WOOD_CONTENT_TEXT` 粗体投影）；未选 = 暗胡桃木凹槽 Tab（`walnutInset` + `walnutInsetBorder` + 奶油字）。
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
        if (active) {
            builder.rect(bx, vy, bw, vh, {
                fill: AMBER_TAB_TOP,
                // 包 2 P2-①：描边宽与圆角同为长度量 ⇒ 过 `frameLen`（K-186；`scale === 1` 恒等 ⇒ 静息零漂移）。
                lineWidth: frameLen(geo, 2.5),
                radius: frameLen(geo, UI_CONTAINER.radiusChip),
            });
            // 下半微阶（稿面 y 向下：下半 = 较小 y 段）。
            builder.rect(bx, vy, bw, vh / 2, { fill: AMBER_TAB_BOT, radius: frameLen(geo, UI_CONTAINER.radiusChip) });
            builder.rect(bx, vy, bw, vh, { stroke: AMBER_TAB_BORDER, lineWidth: frameLen(geo, 2.5), radius: frameLen(geo, UI_CONTAINER.radiusChip) });
        } else {
            builder.rect(bx, vy, bw, vh, {
                fill: WALNUT_INSET,
                stroke: WALNUT_INSET_BORDER,
                lineWidth: frameLen(geo, 1.5),
                radius: frameLen(geo, UI_CONTAINER.radiusChip),
            });
        }
        builder.text(bx + bw / 2, vy + vh / 2,
            button.id === 'tab-total' ? RANK_PANEL_SUBTITLE_TOTAL : RANK_PANEL_SUBTITLE_DAILY, {
                fill: active ? WOOD_CONTENT_TEXT : WARM_CREAM_SUB,
                font: frameFont(geo, UI_FONT.button),
                align: 'center',
                baseline: 'middle',
                shadow: BODY_SHADOW,
            });
    }
}

/** 画好友榜面板（`view.visible === false` ⇒ 整屏不画）。 */
export function drawRankPanel(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    view: RankPanelView,
    reduceMotion = false,
): void {
    if (!view.visible) return;
    const layout = rankPanelLayout(view.settings, view.tabs);
    _rankView = view;
    _rankLayout = layout;
    _rankPalette = palette;
    // 底钮行不接 `pressed`（旧实现亦恒 false：好友榜无 meta 按压态通道）。
    _rankBtns[0]!.pressed = false;
    _rankBtns[1]!.pressed = false;
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', view.settings ? 2 : 0, true), {
        titleKey: 'rank',
        title: RANK_PANEL_TITLE,
        buttons: view.settings ? _rankBtns : undefined,
        // 内容自带奶油卡 / 纸 chip ⇒ 不叠整块内容框（spec §3.1 行 11 `contentFrame: false`）。
        contentFrame: false,
        clipContent: true,
        modalState: view.modalState,
        progress: view.progress,
        reduceMotion,
    }, drawRankContentLeg);
}
