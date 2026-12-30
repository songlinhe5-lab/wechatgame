/**
 * `[WXG-T-602]` 关卡详情弹窗（Figma「关卡详情弹窗 v25b」· 文件 `PBIK3RbfGlfzFsAnd97ZsP` · 节点 `92:36`）：
 * 木牌容器 + 板标题 + 副标题（大关名·第 N 关）+ 橱窗缩略 + 四行信息（星行放大 / 难度突出 /
 * 色豆·时长弱化 / 随机教学提示最弱）+ 开始。
 * `[WXG-T-1344]` 用户 2026-12-19 令：**不放道具信息**；第一行三颗星放大突出、第二行难度
 * （bold 28 全墨突出）、第三行其它信息精简弱化、最底一行随机教学提示（最弱）。
 * 演示入口（`detailDemo`）不投匠人订单，CTA 改通用对话框 confirm 钮（280×76 通用尺寸）。
 *
 * `[WXG-T-1220 §3.1-1 / §3.2-2]` 包 2：外壳切 `drawDialogTemplate('tall', 0 钮, clipContent:true)`
 * —— 底板 / 标题 / 右上 ✕ / 动效全由模版托管；内容带落位改读 `levelDetailBand()`
 * （tall 内容框单源），子件经 `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。
 * ⚠ 性能注意：本页走 modal 路由（`UiRoot.draw` 包容器）⇒ 珠面 tint blit 全在容器内 ⇒ above 腿
 * ⇒ 逐帧 `setSiblingIndex`（详见 `drawLevelDetailPage` 内注释与 carrier 探针）。
 * 数值单源 = `config/tuning/level-detail.ts::LEVEL_DETAIL_CONTENT_BAND`（⛔ 本文件不另写数字）。
 * 位图缺省腿：木牌 → 纸面板、开始 → 通用主钮、星 → `STAR_LABELS` 文字 —— **同几何换皮**，⛔ 不做第二套版式。
 * 数据腿：`MetaViewData.detailLevelIndex` / `detailLevel` / `detailChapterTitle` / `starsByLevel` / `detailTierLabel` / `detailColorCount` / `detailBeadCount`（L5；道具存量不再消费）。
 */

import { BEAD_GAP } from '../config/tuning/board-grid.js';
import { benchPowerupOf } from '../config/tuning/gameplay-powerups.js';
import { LEVEL_DETAIL_GEO, LEVEL_DETAIL_TEXT_ALPHA, LEVEL_DETAIL_TEXTURES } from '../config/tuning/level-detail.js';

import { DIALOG_BUTTON_ROW } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { type RenderModelBuilder } from '@wxgame/framework';
import { withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { drawBeadFace } from './menu-signage.js';
import { drawPowerupIcon } from './skins-content/powerup-cards.js';
import { STAR_LABELS, isPressed, label, menuBitmapReady } from './meta-widgets.js';
import { drawButton } from './ui-widgets.js';
// `[WXG-T-1220]` 包 2：外壳四件直调退场，整版走 `drawDialogTemplate` 唯一入口。
import { drawDialogSubtitlePill } from './dialog-shell.js';
import { computeDialogLayout, drawDialogTemplate, type DialogBox, type DialogExtraButtonSpec } from './dialog-template.js';
import { levelDetailBand } from './meta-layout.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import type { MetaViewData } from './meta-types.js';

const GEO = LEVEL_DETAIL_GEO;

/** 星级行合宽（3 枚 + 两缝）与中轴；文字回退档据此居中。 */
const STARS_W = GEO.stars.count * GEO.stars.size + (GEO.stars.count - 1) * GEO.stars.gap;

/**
 * 热路径零分配：`drawDialogTemplate` 内容回调为模块级函数 ⇒ 页面入参经模块级槽位
 * 同帧同步消费（⛔ 不持状态，L5：只读一帧后即被覆写）。
 */
let _detailData: MetaViewData | null = null;
let _detailPalette: BeadsPalette | null = null;
/**
 * `[WXG-T-1344]` 演示态「看演示」特化写槽（`[WXG-T-1222 后续]` `extraButtons` 先例）：
 * 复用通用对话框 confirm 木面钮，⛔ 不再在内容腿用 `drawButton('accent')` 自绘。
 * 几何 / 字号同通用底部单钮档（`DIALOG_BUTTON_ROW.one.w`×`btnH`、`UI_FONT.label`），居中于
 * 「开始」热区中心（正常关仍用烘焙「开始游戏」300×142 位图 / 缺图回退）。
 * 仅 `detailDemo === true` 时可见。
 */
const DETAIL_EXTRA_BUF: DialogExtraButtonSpec[] = [
    { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.label, x: 0, y: 0, w: 0, h: 0, visible: false },
    // `[主界面边侧重排 v2]` 正常关详情页右下「看演示」辅助钮（卡关/连续失败时高亮为 confirm 暖金档）。
    { label: '看演示', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.plateSub, x: 0, y: 0, w: 0, h: 0, visible: false },
];

/** 内容腿：全部落位 = `levelDetailBand()` 静止坐标过 `frame*`（静息帧恒等，零漂移）。 */
function drawDetailContentLeg(builder: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _detailData as MetaViewData;
    const palette = _detailPalette as BeadsPalette;
    const band = levelDetailBand();
    const level = data.detailLevel as NonNullable<MetaViewData['detailLevel']>;
    const levelIdx = data.detailLevelIndex as number;

    // `[WXG-T-609]` 橱窗面板（Figma 192:42）：稿层序在最前（木牌之后、缩略 / 星级 / 道具之前）。
    // 缺图 ⇒ 不画（纯木纹牌仍可读，⛔ 不叠程序化第二套玻璃框）。
    if (menuBitmapReady(LEVEL_DETAIL_TEXTURES.showcase)) {
        builder.blit(
            LEVEL_DETAIL_TEXTURES.showcase,
            frameX(geo, band.showcaseX),
            frameY(geo, band.showcaseY),
            frameLen(geo, band.showcaseW),
            frameLen(geo, band.showcaseH),
        );
    }

    // 副标题：大关名·小关名（无名字时回退关序）；两页同源深棕胶囊铭牌（位置方案 A + 样式方案 2）。
    const chapter = data.detailChapterTitle;
    const levelName = level.name || `第 ${levelIdx + 1} 关`;
    const subtitle = chapter ? `${chapter}·${levelName}` : levelName;
    drawDialogSubtitlePill(
        builder,
        palette,
        frameX(geo, band.cx),
        frameY(geo, band.subtitleCy),
        subtitle,
        data.largeText ? UI_FONT.bodyLarge : UI_FONT.labelBold,
        data.largeText,
        geo,
    );

    // 橱窗内容：关卡珠面（`[WXG-T-616]` 与选关格**同一绘制腿** `drawBeadFace`，用户令「两边一致」）；
    // `[WXG-T-918]` 用户 2026-11-12 令「图案需要落在托盘上，而且图案要居中显示」：
    // ① 垂直：内容框下缘 = 橱窗圆台顶面 ⇒ 图案**底对齐** `band.trayY`；`area` 仍是最大图案高。
    // ② 水平：中心 = 橱窗轴 = `band.cx`（`[WXG-T-1220]` 起橱窗随内容框居中，旧稿面 377.5 偏轴退场）。
    // `[WXG-T-621]` 用户令「用当前应用的珠面效果绘制缩略图」⇒ 透传 `data.beadStyle`（与盘面同肤）。
    // `[WXG-T-910]` 豆径档同透（与盘面同参 ⇒ 小豆档缩略亦无孔）。
    // `[WXG-T-924]` 占位取 `thumbFit`（底缘仍 = 台面、水平仍 = 橱窗轴）；稿面 295×285 框只留档。
    // `[WXG-T-951 三裁 · 用户 2026-12-12 拍板]` **详情橱窗恒纯色**（`flat = true`，与选关格 T-952 /
    // 主菜单橱窗 T-1006 同一条腿）：橱窗里 28~45 行密盘（实测第 27 / 45 / 135 关连 `minBeadEdge`
    // 门槛都不过）在「刻面 tint」与「平涂方块」间跳，用户令「很多难度关看不清楚纹理，意义不大」
    // ⇒ 珠面一律退色板基础色方块。**只退珠体，不退底块**：`tintArm` 仍 `true` ⇒ 格底 B0 目标色
    // tile 照旧（用户 2026-12-11 报的「没底色」正是这一层，⛔ 不得一并关掉）。
    // 副产物：珠体 blit 归零 ⇒ 详情页每帧少 448 条 blit，首进新烘格也少。
    const fit = GEO.thumbFit;
    drawBeadFace(
        builder,
        level,
        frameX(geo, band.cx - fit.w / 2),
        frameY(geo, band.trayY),
        frameLen(geo, fit.w),
        frameLen(geo, fit.h),
        palette,
        undefined,
        data.beadStyle,
        data.beadSize,
        'bottom',
        true,
        // `[WXG-T-1038]` 用户 A 裁：详情珠面留 `BEAD_GAP` 缝（盘面 B0 同口径），珠间不挤、
        // 描边贴珠面 ⇒ 底排不越台面；选关格（flat）与盘面不传本参。
        BEAD_GAP,
        false,
        // `[WXG-T-951 修订 · 用户 2026-12-11 拍板]` 橱窗槽比选关格大 4 倍 ⇒ 允许走 tint 臂：
        // 珠体 8 条矢量 → 1 条 blit（实测详情页矢段 72ms / 笔令比 139%）。底块同传 gauge
        // ⇒ 不会被主 Graphics 底块反盖；其余缩略消费方（海报 / 每日挑战 / 装扮馆 / 选关格）不传。
        true,
    );

    // `[WXG-T-1344]` 第一行星级行（放大突出：58×60、净距 12；`band.starsTop` 为顶缘，水平中轴随 band.cx）；
    // 得星 = 实心金，未得 = 空心描边；缺图 ⇒ 文字档同位居中。
    const stars = data.starsByLevel[levelIdx] ?? 0;
    const s = GEO.stars;
    const starsX = band.cx - STARS_W / 2;
    const starsY = band.starsTop - s.h;
    if (menuBitmapReady(LEVEL_DETAIL_TEXTURES.starFilled) && menuBitmapReady(LEVEL_DETAIL_TEXTURES.starEmpty)) {
        const sx = frameX(geo, starsX);
        const sy = frameY(geo, starsY);
        for (let i = 0; i < s.count; i++) {
            builder.blit(
                i < stars ? LEVEL_DETAIL_TEXTURES.starFilled : LEVEL_DETAIL_TEXTURES.starEmpty,
                sx + frameLen(geo, i * (s.size + s.gap)),
                sy,
                frameLen(geo, s.size),
                frameLen(geo, s.h),
            );
        }
    } else {
        builder.text(
            frameX(geo, band.cx),
            frameY(geo, band.starsTop - s.h / 2),
            STAR_LABELS[stars] ?? STAR_LABELS[0]!,
            {
                fill: stars > 0 ? palette.plateTitleInk : palette.textDim,
                font: frameFont(geo, UI_FONT.detailStar),
                align: 'center',
                baseline: 'middle',
            },
        );
    }

    // `[2026-12-26]` 匠人订单胶囊移到三颗星正下方（`orderCy = showcaseY + 76 = 396`，高 34 ⇒ 379..413，
    // 彻底离开玻璃橱窗圆台底边；未满 3★ / 关闭详情恒 undefined ⇒ 零图元）。
    const order = data.detailArtisanOrder;
    if (order !== undefined) {
        const orderW = 396;
        const orderH = 34;
        const orderCy = band.showcaseY + 76;
        const completed = order.completed === true;
        const ox = frameX(geo, band.cx - orderW / 2);
        const oy = frameY(geo, orderCy - orderH / 2);
        const ow = frameLen(geo, orderW);
        const oh = frameLen(geo, orderH);
        builder.rect(ox, oy, ow, oh, {
            fill: completed ? withAlpha(WOOD_CONTROL_INK.goldAccent, 0.22) : withAlpha(palette.woodEdge, 0.16),
            stroke: completed ? WOOD_CONTROL_INK.goldAccent : withAlpha(palette.woodEdge, 0.55),
            lineWidth: frameLen(geo, 1.5),
            radius: frameLen(geo, 17),
        });
        builder.text(ox + ow / 2, oy + oh / 2, completed ? `✦ 匠人徽记 · ${order.title}` : `匠人订单 · ${order.title}（${order.desc}）`, {
            fill: palette.plateTitleInk,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
        });
    }

    // `[2026-12-30 用户拍板 A2]` 明确覆盖 `WXG-T-1344` 对道具条的限制：仅当壳层传入
    // `activePowerupSlots` 且非演示关时，在主钮上方插入极简 3 槽 + 替补快捷换装条（保旧单测与金样零漂移）。
    const loadoutEnabled = data.activePowerupSlots !== undefined && data.detailDemo !== true;

    // `[2026-12-26]` 合并信息行：难度 + 色 + 豆 + 时间合并成同一行，
    // 字段缺省时优雅退化，不画空分隔符。
    const minutes = Math.max(1, Math.round(level.time / 60));
    const timeText = `约${minutes}分钟`;
    const baseInfo =
        data.detailColorCount !== undefined && data.detailBeadCount !== undefined
            ? `${data.detailColorCount}色·${data.detailBeadCount}豆·${timeText}`
            : timeText;
    const mergedInfo = data.detailTierLabel
        ? `难度：${data.detailTierLabel} · ${baseInfo}`
        : baseInfo;
    builder.text(frameX(geo, band.cx), frameY(geo, loadoutEnabled ? band.showcaseY + 43 : band.infoCy), mergedInfo, {
        fill: palette.plateTitleInk,
        font: frameFont(geo, loadoutEnabled ? UI_FONT.detailHint : UI_FONT.cell),
        align: 'center',
        baseline: 'middle',
    });

    if (loadoutEnabled) {
        const active = data.activePowerupSlots!;
        const bench = benchPowerupOf(active);
        const inv = data.powerupInventory;
        const barW = 346;
        const slotW = 76;
        const slotH = 56;
        const slotGap = 8;
        const barX = band.cx - barW / 2;
        const barY = 292;
        for (let i = 0; i < 3; i += 1) {
            const type = active[i]!;
            const sx = frameX(geo, barX + i * (slotW + slotGap));
            const sy = frameY(geo, barY);
            const sw = frameLen(geo, slotW);
            const sh = frameLen(geo, slotH);
            const pressedSlot = data.pressed?.id === 'detail-powerup-slot' && data.pressed.slot === i;
            builder.rect(sx, sy, sw, sh, {
                fill: pressedSlot ? WOOD_CONTROL_INK.contentBg : WOOD_CONTROL_INK.walnutInset,
                stroke: pressedSlot ? WOOD_CONTROL_INK.goldAccent : WOOD_CONTROL_INK.contentBorder,
                lineWidth: frameLen(geo, pressedSlot ? 3 : 2),
                radius: frameLen(geo, 12),
            });
            drawPowerupIcon(builder, type, sx + sw / 2, sy + sh / 2, frameLen(geo, 42), geo);
            if (inv !== undefined) {
                const count = inv[type] ?? 0;
                const bSize = frameLen(geo, 20);
                const bx = sx + sw - bSize - frameLen(geo, 2);
                const by = sy + sh - bSize - frameLen(geo, 2);
                builder.rect(bx, by, bSize, bSize, {
                    fill: count > 0 ? WOOD_CONTROL_INK.goldAccent : palette.danger,
                    radius: bSize / 2,
                });
                builder.text(bx + bSize / 2, by + bSize / 2, `${count}`, {
                    fill: count > 0 ? WOOD_CONTROL_INK.walnutInset : WOOD_CONTROL_INK.confirmText,
                    font: frameFont(geo, UI_FONT.badge),
                    align: 'center',
                    baseline: 'middle',
                });
            }
        }
        // 中间互换指示符
        builder.text(frameX(geo, barX + 244 + 13), frameY(geo, barY + slotH / 2), '⇄', {
            fill: palette.plateTitleInk,
            font: frameFont(geo, UI_FONT.plateSub),
            align: 'center',
            baseline: 'middle',
        });
        // 右侧替补道具槽（微暗淡虚边感，提示点左侧槽位换上）
        const bx = frameX(geo, barX + barW - slotW);
        const by = frameY(geo, barY);
        const bw = frameLen(geo, slotW);
        const bh = frameLen(geo, slotH);
        builder.rect(bx, by, bw, bh, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.52),
            stroke: withAlpha(WOOD_CONTROL_INK.contentBorder, 0.65),
            lineWidth: frameLen(geo, 2),
            radius: frameLen(geo, 12),
        });
        drawPowerupIcon(builder, bench, bx + bw / 2, by + bh * 0.58, frameLen(geo, 36), geo);
        builder.text(bx + bw / 2, by + frameLen(geo, 10), '替补', {
            fill: WOOD_CONTROL_INK.warmCreamSub,
            font: frameFont(geo, UI_FONT.badge),
            align: 'center',
            baseline: 'middle',
        });
    } else if (data.detailTip) {
        // `[2026-12-26]` 最底教学提示行（`band.tipCy = 331`）：前置「提示：」明确是提示内容。
        const tipText = data.detailTip.startsWith('提示：') ? data.detailTip : `提示：${data.detailTip}`;
        builder.text(frameX(geo, band.cx), frameY(geo, band.tipCy), tipText, {
            fill: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TEXT_ALPHA.tip),
            font: frameFont(geo, UI_FONT.detailHint),
            align: 'center',
            baseline: 'middle',
        });
    }

    // 「开始」：稿 326×154 整枚烘字，底缘贴内容框底（band.startX/startY 单源）；
    // 开启详情快捷换装条时下移至 y=160/h=128 与 `levelDetailLayout(band, true)` 同源。
    const st = GEO.start;
    const startX = frameX(geo, band.startX);
    const startY = frameY(geo, loadoutEnabled ? band.startY - 12 : band.startY);
    const startW = frameLen(geo, st.w);
    const startH = frameLen(geo, loadoutEnabled ? 128 : st.h);
    const startPressed = isPressed(data, 'start-detail');
    // `[WXG-T-1343]` 正常关走烘焙「开始游戏」位图；缺图回退同几何 `drawButton('accent')`。
    // `[WXG-T-1344]` 演示关（`detailDemo`）由模版 `extraButtons` 统一绘通用对话框 confirm 钮 ⇒ 此处不绘。
    if (data.detailDemo !== true) {
        if (menuBitmapReady(LEVEL_DETAIL_TEXTURES.start)) {
            builder.blit(LEVEL_DETAIL_TEXTURES.start, startX, startY, startW, startH);
        } else {
            // `[T-Fix-04]` 圆角 / 字号同样过 `frame*`（K-186：缩放帧不得漏裸常量）。
            drawButton(builder, palette, startX, startY, startW, startH, 'accent', frameLen(geo, 14), label('start-detail', data), frameFont(geo, UI_FONT.button), startPressed, false);
        }
    }
}

/**
 * 关卡详情弹窗整版（tall 模版 0 钮 + 右上 ✕，标题缺省暖杏金 = `palette.clearTitleInk`；
 * `clipContent: true`（曾做关裁切对照，已证伪回退，见下）；动效由 `modalState`/`modalProgress` 驱动，静息帧恒等零漂移）。
 */
export function drawLevelDetailPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
): void {
    const level = data.detailLevel;
    const levelIdx = data.detailLevelIndex ?? -1;
    if (level === undefined || levelIdx < 0) return; // ⛔ 占位
    _detailData = data;
    _detailPalette = palette;
    const band = levelDetailBand();
    const st = GEO.start;
    const extra = DETAIL_EXTRA_BUF[0]!;
    extra.visible = data.detailDemo === true;
    if (extra.visible) {
        // `[WXG-T-1344]` 通用单钮档（宽 `DIALOG_BUTTON_ROW.one.w`=280 / 高 `btnH`=76），
        // 居中于「开始」热区中心（正常关大钮 300×142 的中心），尺寸与通用对话框按钮一致。
        const w = DIALOG_BUTTON_ROW.one.w;
        const h = DIALOG_BUTTON_ROW.btnH;
        extra.label = label('start-detail', data);
        extra.pressed = isPressed(data, 'start-detail');
        extra.x = band.cx - w / 2;
        extra.y = band.startY + (st.h - h) / 2;
        extra.w = w;
        extra.h = h;
    }
    const demoExtra = DETAIL_EXTRA_BUF[1]!;
    demoExtra.visible = data.detailDemo !== true;
    if (demoExtra.visible) {
        const loadoutEnabled = data.activePowerupSlots !== undefined;
        const sY = loadoutEnabled ? band.startY - 12 : band.startY;
        const sH = loadoutEnabled ? 128 : st.h;
        const hi = data.detailDemoHighlight === true;
        demoExtra.variant = hi ? 'confirm' : 'cancel';
        demoExtra.highlighted = hi;
        demoExtra.pressed = isPressed(data, 'demo-detail');
        demoExtra.w = 96;
        demoExtra.h = 56;
        demoExtra.x = band.startX + st.w + 6;
        demoExtra.y = sY + (sH - demoExtra.h) / 2;
    }
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 0, true), {
        titleKey: 'levelDetail',
        title: '关卡详情',
        closePressed: isPressed(data, 'close-detail'),
        // `[WXG-T-951 修订]` `clipContent: true`（**回退**）：曾做关裁切对照实验
        // （`e1ca31f8`），真机实测「位」段 70ms 未变 ⇒ **证伪 `clip` 是元凶**。
        // 真凶 = 详情页走 modal 路由 ⇒ `UiRoot.draw` 包容器 ⇒ 896 条 tint blit 全在容器内
        // ⇒ `below = false` 走 **above 腿** ⇒ 每条进 carrier 的 `setSiblingIndex` 钉兄弟位
        // （T-1048）⇒ 兄弟数组重排（T-1122 在册同量级：位 65ms）；盘面不在容器内 ⇒ below
        // 腿 ⇒ 零重排 ⇒ 实测位 2ms。`clip` 只改 `parent` 取值、**不改腿别** ⇒ 关它无效。
        clipContent: false,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
        extraButtons: DETAIL_EXTRA_BUF,
    }, drawDetailContentLeg);
}
