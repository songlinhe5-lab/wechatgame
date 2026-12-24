/**
 * `[WXG-T-1360 · spec §2.2]` 渐进 UI 纯视图辅助（T1）。
 *
 * 全部为只读绘制/文案纯函数：零导航、零状态、零新 hex（色值只引 `WOOD_CONTROL_INK` 与
 * `BeadsPalette`）、热路径零不必要分配（预派生色串 / 预分配 shadow 常量）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../config/tuning/layout.js';

import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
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
/** `[WXG-T-1424 · #24 方案 A]` 猫爪通知泡指向尾针：半宽 / 高（设计 px）与模块级 3 点池（零分配）。 */
const PAW_ARROW_HALF_W = 9;
const PAW_ARROW_H = 9;
const _pawArrowPts = new Float32Array(6);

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
 * 回厅全局通知气泡：暗胡桃木胶囊 + 琥珀描边 + 极小纯矢量暖木猫爪印章（1 大掌垫 + 3 小指垫）。
 * 锚定对应入口上方（顶栏位改下方），水平/纵向钳在屏内，不遮挡 CTA。
 */
export function drawCatPawSpotlightBubble(
    builder: RenderModelBuilder,
    anchor: Box,
    text: string,
    palette: BeadsPalette,
    reduceMotion: boolean,
): void {
    if (text === '') return;
    const font = UI_FONT.cell;
    const textW = text.length * 22;
    const pawW = 36;
    const padX = 16;
    const w = Math.min(320, Math.max(128, textW + pawW + padX * 2));
    const h = 56;
    const margin = 8;
    let cx = anchor.x + anchor.w / 2;
    cx = Math.max(w / 2 + margin, Math.min(DESIGN_W - w / 2 - margin, cx));
    let y = anchor.y + anchor.h + 8;
    if (y + h > DESIGN_H - margin) y = anchor.y - h - 8;
    if (y < margin) y = margin;
    const x = cx - w / 2;
    if (!reduceMotion) {
        builder.rect(x, y - 3, w, h, { fill: STILL_SHADOW, radius: h / 2 });
    }
    builder.rect(x, y, w, h, { fill: WALNUT_INSET, stroke: AMBER_BORDER, lineWidth: 2, radius: h / 2 });
    // `[WXG-T-1424 · #24 方案 A]` 指向尾针（零全屏遮罩）：气泡在锚上方 ⇒ 底缘下指；翻到锚下方 ⇒ 顶缘上指。
    const tipX = Math.max(x + h / 2 + 6, Math.min(x + w - h / 2 - 6, anchor.x + anchor.w / 2));
    if (y > anchor.y) {
        _pawArrowPts[0] = tipX - PAW_ARROW_HALF_W;
        _pawArrowPts[1] = y + 1;
        _pawArrowPts[2] = tipX + PAW_ARROW_HALF_W;
        _pawArrowPts[3] = y + 1;
        _pawArrowPts[4] = tipX;
        _pawArrowPts[5] = y - PAW_ARROW_H;
    } else {
        _pawArrowPts[0] = tipX - PAW_ARROW_HALF_W;
        _pawArrowPts[1] = y + h - 1;
        _pawArrowPts[2] = tipX + PAW_ARROW_HALF_W;
        _pawArrowPts[3] = y + h - 1;
        _pawArrowPts[4] = tipX;
        _pawArrowPts[5] = y + h + PAW_ARROW_H;
    }
    builder.polygon(_pawArrowPts, { fill: WALNUT_INSET, stroke: AMBER_BORDER, lineWidth: 2 }, 6);
    const pawCx = x + padX + 11;
    const pawCy = y + h / 2;
    const pawColor = palette.slotBorder;
    builder.circle(pawCx, pawCy - 2, 6, { fill: pawColor });
    builder.circle(pawCx - 6.5, pawCy + 5, 2.5, { fill: pawColor });
    builder.circle(pawCx, pawCy + 7.5, 2.5, { fill: pawColor });
    builder.circle(pawCx + 6.5, pawCy + 5, 2.5, { fill: pawColor });
    builder.text(x + padX + pawW + (w - padX * 2 - pawW) / 2, pawCy, text, {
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
    // 顶栏凹槽条（与印章册汇总条同几何）。
    const barX = frameX(geo, dc.x + 24);
    const barW = frameLen(geo, dc.w - 48);
    const barH = frameLen(geo, 44);
    const barY = frameY(geo, top - 76 - 44);
    builder.rect(barX, barY, barW, barH, {
        fill: WALNUT_INSET,
        stroke: WALNUT_BORDER,
        lineWidth: frameLen(geo, 1.5),
        radius: frameLen(geo, 20),
    });
    builder.text(frameX(geo, dc.x + 48), frameY(geo, top - 98), '工坊研习', {
        fill: CREAM_SUB,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'left',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
    builder.text(frameX(geo, dc.x + dc.w - 48), frameY(geo, top - 98), title, {
        fill: GOLD_ACCENT,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'right',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
    // 下一目标行。
    builder.text(frameX(geo, cx), frameY(geo, top - 162), study.nextGoal, {
        fill: CREAM_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: STUDY_SHADOW,
    });
    // 能力列表（已解锁逐条打勾）。
    const perks = study.unlockedPerks;
    const startY = top - 214;
    const step = 58;
    const cardX = frameX(geo, dc.x + 24);
    const cardW = frameLen(geo, dc.w - 48);
    for (let i = 0; i < perks.length && i < 5; i += 1) {
        const cy = startY - i * step;
        const cardH = frameLen(geo, 48);
        builder.rect(cardX, frameY(geo, cy) - cardH / 2, cardW, cardH, {
            fill: WALNUT_INSET,
            stroke: WALNUT_BORDER,
            lineWidth: frameLen(geo, 1.5),
            radius: frameLen(geo, 16),
        });
        builder.circle(frameX(geo, dc.x + 54), frameY(geo, cy), frameLen(geo, 10), { fill: GOLD_ACCENT });
        builder.text(frameX(geo, dc.x + 78), frameY(geo, cy), perks[i]!, {
            fill: CREAM_TEXT,
            font: frameFont(geo, UI_FONT.cell),
            align: 'left',
            baseline: 'middle',
            shadow: STUDY_SHADOW,
        });
    }
    if (study.s12HandedOff) {
        builder.circle(frameX(geo, dc.x + 54), frameY(geo, top - 514), frameLen(geo, 14), {
            fill: palette.danger,
            stroke: GOLD_ACCENT,
            lineWidth: frameLen(geo, 2),
        });
        builder.text(frameX(geo, dc.x + 78), frameY(geo, top - 514), '定心印已交棒', {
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
