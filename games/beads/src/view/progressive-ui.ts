/**
 * `[WXG-T-1360 · spec §2.2]` 渐进 UI 纯视图辅助（T1）。
 *
 * 全部为只读绘制/文案纯函数：零导航、零状态、零新 hex（色值只引 `WOOD_CONTROL_INK` 与
 * `BeadsPalette`）、热路径零不必要分配（预派生色串 / 预分配 shadow 常量）。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../config/tuning/layout.js';

import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { estimateLabelWidth } from './wood-controls.js';
import { withAlpha } from './palette.js';
import type { BeadsPalette } from './palette.js';
import type { Box, ApprenticeStudyView } from './meta-types.js';
import type { AnchoredMenuGeo } from './meta-layout.js';
import type { ProgressiveUnlockState } from '../systems/progressive-unlock.js';
import { computeDialogLayout } from './dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { UI_FONT } from './ui-theme.js';

const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const AMBER_BORDER = WOOD_CONTROL_INK.amberTabBorder;
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const CREAM_TEXT = WOOD_CONTROL_INK.contentText;
const CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;

// 低饱和暖木静物占位（模块级预派生 ⇒ 每帧零 withAlpha 分配）。
const STILL_FILL = withAlpha(WALNUT_INSET, 0.14);
const STILL_BORDER = withAlpha(WALNUT_BORDER, 0.42);
const STILL_INNER = withAlpha(CREAM_SUB, 0.34);
const STILL_SHADOW = withAlpha(WALNUT_INSET, 0.2);

const NOTICE_SHADOW = Object.freeze({ color: WOOD_CONTROL_INK.contentTextShadow, offsetX: 1, offsetY: -1, blur: 2 });
const STUDY_SHADOW = Object.freeze({ color: WOOD_CONTROL_INK.contentTextShadow, offsetX: 1, offsetY: -1, blur: 2 });
/** `[WXG-T-1428 · spec §3.2]` 外框猫爪四向通知泡：9-slice（380×128 @2x，inset 40/24 ⇒ 源 80/48）/ 动态宽 / 大尾针。 */
export type PawBubbleDir = 'up' | 'down' | 'left' | 'right';
const PAW_BUBBLE_SLICE = nineSliceFx(80, 48);
const PAW_BUBBLE_H = 64;
const PAW_BUBBLE_MIN_W = 190;
const PAW_BUBBLE_MAX_W = 480;
const PAW_BUBBLE_PAD_X = 44;
const PAW_BUBBLE_GAP = 8;
const PAW_BUBBLE_AVOID_PAD = 8;
const PAW_BUBBLE_MARGIN = 8;
const PAW_ARROW_HALF_W = 14;
const PAW_ARROW_H = 16;
const _pawArrowPts = new Float32Array(6);

/** 方向推导：左右贴边 ⇒ 横向气泡（尾针指向锚点）；否则按下/上半屏决定在锚上/锚下。 */
export function pawBubbleDirFor(anchor: Box): PawBubbleDir {
    const cx = anchor.x + anchor.w / 2;
    const cy = anchor.y + anchor.h / 2;
    if (cx < 180) return 'left';
    if (cx > DESIGN_W - 180) return 'right';
    return cy < DESIGN_H / 2 ? 'down' : 'up';
}

/** 降级腿角缘雕刻猫爪浮雕（1 大掌垫 + 3 小指垫；暖金单色）。 */
function drawPawRelief(builder: RenderModelBuilder, cx: number, cy: number, color: string): void {
    const ink = withAlpha(color, 0.9);
    builder.circle(cx, cy - 2, 5.5, { fill: ink });
    builder.circle(cx - 6, cy + 4.5, 2.3, { fill: ink });
    builder.circle(cx, cy + 6.5, 2.3, { fill: ink });
    builder.circle(cx + 6, cy + 4.5, 2.3, { fill: ink });
}

/** 学徒五阶称号（`ApprenticeRank` 0..4 下标）。 */
const APPRENTICE_RANK_TITLES = ['见习学徒', '入门学徒', '巧手学徒', '匠心学徒', '出师学徒'] as const;

function drawStillLife(builder: RenderModelBuilder, palette: BeadsPalette, box: Box): void {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const s = Math.min(box.w, box.h);
    if (s <= 0) return;
    // 浅木碟 + 内圈 + 两枚小珠 + 台面接触影（全矢量、低饱和、零新 hex）。
    builder.circle(cx, cy - s * 0.08, s * 0.28, { fill: STILL_FILL, stroke: STILL_BORDER, lineWidth: 2 });
    builder.circle(cx, cy - s * 0.08, s * 0.16, { fill: palette.slot, stroke: palette.slotBorder, lineWidth: 1.5 });
    builder.circle(cx - s * 0.26, cy + s * 0.14, s * 0.08, { fill: STILL_INNER });
    builder.circle(cx + s * 0.24, cy + s * 0.16, s * 0.07, { fill: STILL_INNER });
    builder.rect(cx - s * 0.34, cy - s * 0.32, s * 0.68, Math.max(3, s * 0.05), {
        fill: STILL_SHADOW,
        radius: 2,
    });
}

/**
 * 主菜单隐藏入口处的低饱和暖木静物占位（`!openGallery` / `!openSignin` / `!openSkins` /
 * `!botDemo` / `!openRank` / `!openDaily`）。`[WXG-T-1363]` 橱窗不再是占位位：用户裁定
 * 初始态也要画 A00 boss 展品 ⇒ `carouselAndLevels` 只收导航腿，静物不再叠在豆面之下。
 */
export function drawMenuTableStillLifeProps(
    builder: RenderModelBuilder,
    anchors: AnchoredMenuGeo,
    palette: BeadsPalette,
    state: ProgressiveUnlockState,
): void {
    if (!state.openGallery) drawStillLife(builder, palette, anchors.galleryBox);
    if (!state.openSignin) drawStillLife(builder, palette, anchors.mailHit);
    if (!state.openSkins) drawStillLife(builder, palette, anchors.skinsHit);
    if (!state.openRank) drawStillLife(builder, palette, anchors.rankHit);
    if (!state.openDaily) drawStillLife(builder, palette, anchors.dailyBox);
}

/**
 * `[WXG-T-1428 · spec §3.2]` 回厅全局通知泡（外框猫爪浮雕四向泡）：支持 `dir` 四向大尾针，
 * 接 `MENU_TEXTURES.catPawBubble9s`（缺图回落深胡桃金边 + 左上/右下角缘雕刻猫爪浮雕）；
 * 撤行内猫爪图标，估宽改 `estimateLabelWidth`，文案居中于气泡几何中心。
 */
export function drawCatPawSpotlightBubble(
    builder: RenderModelBuilder,
    anchor: Box,
    text: string,
    _palette: BeadsPalette,
    reduceMotion: boolean,
    dir?: PawBubbleDir,
    avoid?: Box,
): void {
    if (text === '') return;
    const font = UI_FONT.labelBold;
    const textW = estimateLabelWidth(text, font);
    const w = Math.min(PAW_BUBBLE_MAX_W, Math.max(PAW_BUBBLE_MIN_W, textW + PAW_BUBBLE_PAD_X * 2));
    const h = PAW_BUBBLE_H;
    const arrowDir = dir ?? pawBubbleDirFor(anchor);
    let cx = anchor.x + anchor.w / 2;
    let cy = anchor.y + anchor.h / 2;
    if (arrowDir === 'down') cy = anchor.y + anchor.h + PAW_BUBBLE_GAP + h / 2;
    else if (arrowDir === 'up') cy = anchor.y - PAW_BUBBLE_GAP - h / 2;
    else if (arrowDir === 'left') cx = anchor.x + anchor.w + PAW_BUBBLE_GAP + w / 2;
    else cx = anchor.x - PAW_BUBBLE_GAP - w / 2;
    cx = Math.max(w / 2 + PAW_BUBBLE_MARGIN, Math.min(DESIGN_W - w / 2 - PAW_BUBBLE_MARGIN, cx));
    cy = Math.max(h / 2 + PAW_BUBBLE_MARGIN, Math.min(DESIGN_H - h / 2 - PAW_BUBBLE_MARGIN, cy));
    // `[2026-12-30]` 横向泡双向避让（如长屏下每日钮泡压住资源条「❤ 8/8」）：
    // 对 `avoid` 四周外扩 `PAW_BUBBLE_AVOID_PAD` 覆盖背板已烘胶囊边距，相交时按相对中心上下让开，
    // 尾针仍按 `tipY` 夹取指向锚点。
    if (avoid !== undefined && (arrowDir === 'left' || arrowDir === 'right')) {
        const ax0 = avoid.x - PAW_BUBBLE_AVOID_PAD;
        const ax1 = avoid.x + avoid.w + PAW_BUBBLE_AVOID_PAD;
        const ay0 = avoid.y - PAW_BUBBLE_AVOID_PAD;
        const ay1 = avoid.y + avoid.h + PAW_BUBBLE_AVOID_PAD;
        if (cx - w / 2 < ax1 && cx + w / 2 > ax0 && cy - h / 2 < ay1 && cy + h / 2 > ay0) {
            const avoidCy = avoid.y + avoid.h / 2;
            cy = avoidCy >= cy
                ? Math.max(h / 2 + PAW_BUBBLE_MARGIN, ay0 - PAW_BUBBLE_GAP - h / 2)
                : Math.min(DESIGN_H - h / 2 - PAW_BUBBLE_MARGIN, ay1 + PAW_BUBBLE_GAP + h / 2);
        }
    }
    const x = cx - w / 2;
    const y = cy - h / 2;
    // 尾针先于气泡绘制（根部被气泡遮住，接缝无描边线）。
    const anchorCx = anchor.x + anchor.w / 2;
    const anchorCy = anchor.y + anchor.h / 2;
    if (arrowDir === 'down' || arrowDir === 'up') {
        const tipX = Math.max(x + 24, Math.min(x + w - 24, anchorCx));
        if (arrowDir === 'down') {
            _pawArrowPts[0] = tipX - PAW_ARROW_HALF_W; _pawArrowPts[1] = y + 2;
            _pawArrowPts[2] = tipX + PAW_ARROW_HALF_W; _pawArrowPts[3] = y + 2;
            _pawArrowPts[4] = tipX; _pawArrowPts[5] = y - PAW_ARROW_H;
        } else {
            _pawArrowPts[0] = tipX - PAW_ARROW_HALF_W; _pawArrowPts[1] = y + h - 2;
            _pawArrowPts[2] = tipX + PAW_ARROW_HALF_W; _pawArrowPts[3] = y + h - 2;
            _pawArrowPts[4] = tipX; _pawArrowPts[5] = y + h + PAW_ARROW_H;
        }
    } else {
        const tipY = Math.max(y + 20, Math.min(y + h - 20, anchorCy));
        if (arrowDir === 'left') {
            _pawArrowPts[0] = x + 2; _pawArrowPts[1] = tipY - PAW_ARROW_HALF_W;
            _pawArrowPts[2] = x + 2; _pawArrowPts[3] = tipY + PAW_ARROW_HALF_W;
            _pawArrowPts[4] = x - PAW_ARROW_H; _pawArrowPts[5] = tipY;
        } else {
            _pawArrowPts[0] = x + w - 2; _pawArrowPts[1] = tipY - PAW_ARROW_HALF_W;
            _pawArrowPts[2] = x + w - 2; _pawArrowPts[3] = tipY + PAW_ARROW_HALF_W;
            _pawArrowPts[4] = x + w + PAW_ARROW_H; _pawArrowPts[5] = tipY;
        }
    }
    builder.polygon(_pawArrowPts, { fill: WALNUT_INSET, stroke: GOLD_ACCENT, lineWidth: 2.5 }, 6);
    if (!reduceMotion) {
        builder.rect(x, y - 3, w, h, { fill: STILL_SHADOW, radius: 24 });
    }
    if (menuBitmapReady(MENU_TEXTURES.catPawBubble9s)) {
        builder.blit(MENU_TEXTURES.catPawBubble9s, x, y, w, h, { fx: PAW_BUBBLE_SLICE });
    } else {
        // 降级腿：深胡桃内底 + 暖金外框 + 左上/右下角缘雕刻猫爪浮雕（中央文案区纯净）。
        builder.rect(x, y, w, h, { fill: WALNUT_INSET, stroke: GOLD_ACCENT, lineWidth: 2.5, radius: 24 });
        builder.rect(x + 22, y + h - 6, w - 44, 2, { fill: withAlpha(GOLD_ACCENT, 0.35), radius: 1 });
        drawPawRelief(builder, x + 26, y + h - 22, GOLD_ACCENT);
        drawPawRelief(builder, x + w - 26, y + 22, GOLD_ACCENT);
    }
    builder.text(cx, cy, text, {
        fill: CREAM_TEXT,
        font,
        align: 'center',
        baseline: 'middle',
        shadow: NOTICE_SHADOW,
    });
}

/**
 * 展厅右页签 `'apprentice'` 页（工坊研习）：称号 + 下一目标 + 已解锁能力列表。
 * 所有设计坐标由 `computeDialogLayout('tall', 0, true).content` 推导，并经 `frame*` 同比换算（K-186）。
 */
export function drawApprenticeStudyLeg(
    builder: RenderModelBuilder,
    geo: ModalFrameGeometry,
    study: ApprenticeStudyView,
    palette: BeadsPalette,
): void {
    const dc = computeDialogLayout('tall', 0, true).content;
    const top = dc.y + dc.h;
    const cx = dc.x + dc.w / 2;
    const rank = study.rank >= 0 && study.rank <= 4 ? study.rank : 0;
    const title = APPRENTICE_RANK_TITLES[rank]!;
    // 顶栏凹槽条（与页签及下方木牌严格左右齐平，满宽 `dc.w`）。
    const barX = frameX(geo, dc.x);
    const barW = frameLen(geo, dc.w);
    const barH = frameLen(geo, 46);
    const barY = frameY(geo, top - 76 - 46);
    const cardSlice = nineSliceFx(28, 28);
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, barX, barY, barW, barH, { fx: cardSlice });
    } else {
        builder.rect(barX, barY, barW, barH, {
            fill: WALNUT_INSET,
            stroke: WALNUT_BORDER,
            lineWidth: frameLen(geo, 1.5),
            radius: frameLen(geo, 14),
        });
    }
    builder.text(frameX(geo, dc.x + 28), frameY(geo, top - 99), '工坊研习', {
        fill: CREAM_SUB,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'left',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
    builder.text(frameX(geo, dc.x + dc.w - 28), frameY(geo, top - 99), title, {
        fill: GOLD_ACCENT,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'right',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
    // 下一目标行（与首张木牌拉开清晰间距，零碰撞）。
    builder.text(frameX(geo, cx), frameY(geo, top - 150), study.nextGoal, {
        fill: CREAM_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
    // `[WXG-T-1446 · 版式 D]` 5 阶学徒进阶木牌墙（满宽 `dc.w`，与顶栏页签/汇总条严格左右齐平）。
    const perks = study.unlockedPerks;
    const rankGoals = ['通关 L01 解锁', '通关 L03 解锁', '通关 L05 或 12★', '通关 L07 或 18★', '通关 L09 或 24★'];
    const rankDescs = ['基础提示陪伴', '残局提示延长至 6 颗', '智能定位冷却缩短', '高亮引导自动响应', '手艺印章册开启'];
    const startY = top - 232;
    const step = 110;
    const cardX = frameX(geo, dc.x);
    const cardW = frameLen(geo, dc.w);
    const cardH = frameLen(geo, 92);
    for (let i = 0; i < 5; i += 1) {
        const cy = startY - i * step;
        const cardY = frameY(geo, cy) - cardH / 2;
        const unlocked = i <= rank;
        const tex = unlocked ? DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s : DIALOG_CONTENT_TEXTURES.stampCardLocked9s;
        const ready = menuBitmapReady(tex);
        if (ready) {
            builder.blit(tex, cardX, cardY, cardW, cardH, { fx: cardSlice });
        } else {
            builder.rect(cardX, cardY, cardW, cardH, {
                fill: unlocked ? WOOD_CONTROL_INK.contentBg : WALNUT_INSET,
                stroke: unlocked ? AMBER_BORDER : WALNUT_BORDER,
                lineWidth: frameLen(geo, 1.5),
                radius: frameLen(geo, 16),
            });
        }
        const iconCx = frameX(geo, dc.x + 64);
        const iconCy = frameY(geo, cy);
        if (unlocked) {
            if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampSealUnlocked)) {
                const sSize = frameLen(geo, 62);
                builder.blit(DIALOG_CONTENT_TEXTURES.stampSealUnlocked, iconCx - sSize / 2, iconCy - sSize / 2, sSize, sSize);
            } else {
                builder.circle(iconCx, iconCy, frameLen(geo, 22), { fill: GOLD_ACCENT });
            }
        } else if (menuBitmapReady(MENU_TEXTURES.lock)) {
            builder.circle(iconCx, iconCy, frameLen(geo, 28), { stroke: WALNUT_BORDER, lineWidth: frameLen(geo, 2) });
            const lw = frameLen(geo, 30);
            const lh = frameLen(geo, 34);
            builder.blit(MENU_TEXTURES.lock, iconCx - lw / 2, iconCy - lh / 2, lw, lh);
        } else {
            builder.circle(iconCx, iconCy, frameLen(geo, 18), { stroke: WALNUT_BORDER, lineWidth: frameLen(geo, 2) });
        }
        const lightOak = unlocked && ready;
        const titleTxt = APPRENTICE_RANK_TITLES[i] ?? '';
        const descTxt = unlocked ? (perks[i] ?? rankDescs[i]!) : rankGoals[i]!;
        builder.text(frameX(geo, dc.x + 112), frameY(geo, cy + 16), titleTxt, {
            fill: unlocked ? (lightOak ? WOOD_CONTROL_INK.linenText : CREAM_TEXT) : CREAM_SUB,
            font: frameFont(geo, UI_FONT.labelBold),
            align: 'left',
            baseline: 'middle',
            ...(lightOak ? {} : { shadow: STUDY_SHADOW }),
        });
        builder.text(frameX(geo, dc.x + 112), frameY(geo, cy - 18), descTxt, {
            fill: unlocked ? (lightOak ? WOOD_CONTROL_INK.contentBg : CREAM_SUB) : withAlpha(CREAM_SUB, 0.72),
            font: frameFont(geo, UI_FONT.cell),
            align: 'left',
            baseline: 'middle',
        });
        if (i === rank) {
            builder.text(frameX(geo, dc.x + dc.w - 36), iconCy, '当前', {
                fill: lightOak ? WOOD_CONTROL_INK.amberTabBot : GOLD_ACCENT,
                font: frameFont(geo, UI_FONT.cell),
                align: 'right',
                baseline: 'middle',
            });
        }
    }
    if (study.s12HandedOff) {
        builder.circle(frameX(geo, dc.x + 54), frameY(geo, top - 742), frameLen(geo, 14), {
            fill: palette.danger,
            stroke: GOLD_ACCENT,
            lineWidth: frameLen(geo, 2),
        });
        builder.text(frameX(geo, dc.x + 78), frameY(geo, top - 742), '定心印已交棒', {
            fill: GOLD_ACCENT,
            font: frameFont(geo, UI_FONT.labelBold),
            align: 'left',
            baseline: 'middle',
            shadow: STUDY_SHADOW,
        });
    }
}

/** L09 首次开启手艺印章页签时的过渡气泡（内容带顶栏下方暖木胶囊，≤16 字）。 */
export function drawL09StampsTransitionBubble(
    builder: RenderModelBuilder,
    geo: ModalFrameGeometry,
    _palette: BeadsPalette,
): void {
    const dc = computeDialogLayout('tall', 0, true).content;
    const top = dc.y + dc.h;
    const cx = dc.x + dc.w / 2;
    const w = 248;
    const h = 52;
    const y = top - 158 - h;
    builder.rect(frameX(geo, cx - w / 2), frameY(geo, y), frameLen(geo, w), frameLen(geo, h), {
        fill: WALNUT_INSET,
        stroke: AMBER_BORDER,
        lineWidth: frameLen(geo, 2),
        radius: frameLen(geo, h / 2),
    });
    builder.text(frameX(geo, cx), frameY(geo, y + h / 2), '手艺印章开张啦', {
        fill: CREAM_TEXT,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'center',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
}

/**
 * 结算文案两枚纯函数（`[WXG-T-1360 · spec §2.2 导出 5/6]`）：实现下沉 `systems/clear-panel.ts`
 * 以便 `game/beads-shell.ts` 复用而不触 L6 `game → view` 运行时依赖；此处按契约再导出。
 */
export { clearApprenticeUnlockText, clearNextTeaserText } from '../systems/clear-panel.js';
