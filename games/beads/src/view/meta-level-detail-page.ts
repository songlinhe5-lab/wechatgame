/**
 * `[WXG-T-602]` 关卡详情弹窗（Figma「关卡详情弹窗 v25b」· 文件 `PBIK3RbfGlfzFsAnd97ZsP` · 节点 `92:36`）：
 * 木牌容器 + 板标题 + 副标题（大关名·第 N 关）+ 橱窗缩略 + 星级行 + 时限 + 道具行 + 开始 / 返回。
 *
 * `[WXG-T-1220 §3.1-1 / §3.2-2]` 包 2：外壳切 `drawDialogTemplate('tall', 0 钮, clipContent:true)`
 * —— 底板 / 标题 / 右上 ✕ / 动效全由模版托管；内容带落位改读 `levelDetailBand()`
 * （tall 内容框单源），子件经 `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。
 * ⚠ 性能注意：本页走 modal 路由（`UiRoot.draw` 包容器）⇒ 珠面 tint blit 全在容器内 ⇒ above 腿
 * ⇒ 逐帧 `setSiblingIndex`（详见 `drawLevelDetailPage` 内注释与 carrier 探针）。
 * 数值单源 = `config/tuning/level-detail.ts::LEVEL_DETAIL_CONTENT_BAND`（⛔ 本文件不另写数字）。
 * 位图缺省腿：木牌 → 纸面板、开始 → 通用主钮、星 → `STAR_LABELS` 文字 —— **同几何换皮**，⛔ 不做第二套版式。
 * 数据腿：`MetaViewData.detailLevelIndex` / `detailLevel` / `detailChapterTitle` / `powerupStocks` / `starsByLevel`（L5）。
 */

import { BEAD_GAP, LEVEL_DETAIL_GEO, LEVEL_DETAIL_TEXTURES, POWERUP_ICON_SCALE, POWERUP_RESTORE_BASE_TILE, POWERUP_TILE_TEXTURES, POWERUP_TYPES } from '../config/tuning.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { type RenderModelBuilder } from '@wxgame/framework';
import { POWERUP_LABELS } from '../systems/powerups.js';
import { withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { drawBeadFace } from './menu-signage.js';
import { STAR_LABELS, isPressed, label, menuBitmapReady } from './meta-widgets.js';
import { drawButton } from './ui-widgets.js';
// `[WXG-T-1220]` 包 2：外壳四件直调退场，整版走 `drawDialogTemplate` 唯一入口。
import { computeDialogLayout, drawDialogTemplate, type DialogBox, type DialogExtraButtonSpec } from './dialog-template.js';
import { levelDetailBand } from './meta-layout.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import type { MetaViewData } from './meta-types.js';

const GEO = LEVEL_DETAIL_GEO;

/** 星级行合宽（3 枚 + 两缝）与中轴；文字回退档据此居中。 */
const STARS_W = GEO.stars.count * GEO.stars.size + (GEO.stars.count - 1) * GEO.stars.gap;
/** 道具行合宽。 */
const ITEMS_W = POWERUP_TYPES.length * GEO.items.size + (POWERUP_TYPES.length - 1) * GEO.items.gap;

/**
 * `[T-Fix-04]` 难度 / 时长双标签的**相对内容中轴偏移**（稿面绝对 x 以 `DESIGN_W / 2` 为中轴）
 * ⇒ 随牌严格居中，⛔ 钉死稿面绝对 x（高屏 / 不同内容宽时错位）；模块级派生，帧内零算。
 *
 * **[WXG-T-1248 R4 · 2026-12-12]** **±155 → ±140**：三列同排（色豆 / 难度 / 时长）自详情页
 * 信息带重排起落在 **469 宽橱窗**内，玻璃内腔 ≈422（半宽 211 = `thumbFit.w/2 + 31`，
 * 见 `level-detail.ts::thumbFit` 注的资源实扫），而 ±155 是**旧 581 木牌档**的列距。
 * 真机截图标定实测（1128×2444，牌外缘 x∈[128,970] ⇒ 1 设计px = 1.4492 屏幕px）：
 * 三列合跨 **±210**，距玻璃内墙只剩 **1.0 / 3.2 px** ⇒ 用户报「信息内容超过了面板」。
 * 逐关实测 207 关最坏档 = `难度：超难` 110 / `约 12 分钟` 105.6 / 色豆列（带空格）158：
 * 同时守住「两侧 ≥16」与「两两列间 ≥16」需 `d ≥ 154.5` 且 `d ≤ 141` ⇒ **旧文案下无解**。
 * 故同批把色豆行 **4 个空格全去**（`13色·731豆`，−28.2 px，与海报卡 `poster-share` 无空格档同口径），
 * d = 138 ⇒ 外缘 ±193（墙距 18）、列间 18.1 / 20.3 ✓。判据住
 * `tests/detail-pause-assist.test.ts` Scenario 1（逐关实测，⛔ 不写死关数）。
 * ponytail: 豆数进 4 位（≥1000）⇒ 列间净距掉到 11.7 < 16，本档失效，须撤三列同排。
 */
export const DIFFICULTY_DX = -150;
export const TIME_DX = 150;

/**
 * 道具徽章单字（**仅**位图缺省腿用；切图在册时整行 blit）。
 * 由 `POWERUP_LABELS` 一次派生 ⇒ 顺序 / 首字与道具系统同源，模块级只算一次（帧内零分配）。
 */
const ITEM_GLYPHS: readonly string[] = POWERUP_TYPES.map((t) => POWERUP_LABELS[t].slice(0, 1));
/** `powerupStocks` 缺省档（单测 mock / 未投影 ⇒ 三枚全可用）。 */
const POWERUP_STOCKS_DEFAULT: readonly number[] = POWERUP_TYPES.map(() => 1);

/**
 * 热路径零分配：`drawDialogTemplate` 内容回调为模块级函数 ⇒ 页面入参经模块级槽位
 * 同帧同步消费（⛔ 不持状态，L5：只读一帧后即被覆写）。
 */
let _detailData: MetaViewData | null = null;
let _detailPalette: BeadsPalette | null = null;
/**
 * `[WXG-T-1344]` 演示态「看演示」特化写槽（`[WXG-T-1222 后续]` `extraButtons` 先例）：
 * 复用通用对话框 confirm 木面钮，⛔ 不再在内容腿用 `drawButton('accent')` 自绘。
 * 仅 `detailDemo === true` 时可见（正常关仍用烘焙「开始游戏」位图 / 缺图回退）。
 */
const DETAIL_EXTRA_BUF: DialogExtraButtonSpec[] = [
    { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.button, x: 0, y: 0, w: 0, h: 0, visible: false },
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

    // 副标题：大关名·小关名（无名字时回退关序）；中心 = 内容顶 − subtitleTop（band 单源）。
    const chapter = data.detailChapterTitle;
    const levelName = level.name || `第 ${levelIdx + 1} 关`;
    const subtitle = chapter ? `${chapter}·${levelName}` : levelName;
    builder.text(frameX(geo, band.cx), frameY(geo, band.subtitleCy), subtitle, {
        fill: palette.text,
        font: frameFont(geo, data.largeText ? UI_FONT.bodyLarge : UI_FONT.labelBold),
        align: 'center',
        baseline: 'middle',
    });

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

    // 星级行：得星 = 实心金，未得 = 空心描边（`[WXG-T-1220]` 顶缘 = `band.starsTop`，水平中轴随 band.cx）；
    // 缺图 ⇒ 文字档同位居中。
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
                font: frameFont(geo, UI_FONT.cell),
                align: 'center',
                baseline: 'middle',
            },
        );
    }

    // `[WXG-T-1135]` 双标签同一行（band.infoCy）：难度 = 色数档（shell 投影，缺省不画）；
    // 工作量 = 约时长。两列均**居中锚**于 `cx ± DX`（⛔ 一列左缘锚会随文案长度错位），
    // 列距预算与真机实测依据见 {@link DIFFICULTY_DX}。
    if (data.detailTierLabel) {
        builder.text(frameX(geo, band.cx + DIFFICULTY_DX), frameY(geo, band.infoCy), `难度：${data.detailTierLabel}`, {
            fill: palette.plateTitleInk,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
        });
    }
    const minutes = Math.max(1, Math.round(level.time / 60));
    builder.text(frameX(geo, band.cx + TIME_DX), frameY(geo, band.infoCy), `约 ${minutes} 分钟`, {
        fill: palette.plateTitleInk,
        font: frameFont(geo, UI_FONT.cell),
        align: 'center',
        baseline: 'middle',
    });

    // `[WXG-T-1231]` 匠人订单胶囊（只读、**零热区**）：仅当该关已 3★（shell 投影
    // `detailArtisanOrder`）时画；未满 3★ / 关闭详情恒 undefined ⇒ 零图元、金样本零漂移。
    // 几何：`orderCy = showcaseY + 193` = `infoCy(152)+11` 与 `trayY(223)` 净空带正中
    //（上下各 ≥13px）；宽 396（半宽 198 ≤ 211 玻璃橱窗内腔）、高 34、圆角 17，
    // 全量 `frame*` 换算（K-186：缩放帧不得漏裸常量）。烫金 = 已达成 / 暖木 = 未达成。
    const order = data.detailArtisanOrder;
    if (order !== undefined) {
        const orderW = 396;
        const orderH = 34;
        const orderCy = band.showcaseY + 193;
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

    // `[WXG-T-1179]` 橱窗说明行「N色·M豆」：两字段齐才画（shell 投影，⛔ 视图自查关表）；
    // 中心 = 橱窗轴（band.cx），⛔ 不读 largeText（同 §13 双标签判例）。
    // `[WXG-T-1248 R4]` 去字段内外全部 4 个空格（−28.2 px）——三列同排的横向预算见 {@link DIFFICULTY_DX}；
    // ⛔ 改本串须同批改 `detail-pause-assist` 越框门内的构造串（门测的是串宽，不是命令流）。
    if (data.detailColorCount !== undefined && data.detailBeadCount !== undefined) {
        builder.text(
            frameX(geo, band.cx),
            frameY(geo, band.captionCy),
            `${data.detailColorCount}色·${data.detailBeadCount}豆`,
            {
                fill: palette.plateTitleInk,
                font: frameFont(geo, UI_FONT.cell),
                align: 'center',
                baseline: 'middle',
            },
        );
    }

    // 道具行：三枚 84×84（框图含木框 + 米底 + 本体）；顶缘 = band.itemsTop，水平中轴随 band.cx。
    const stocks = data.powerupStocks ?? POWERUP_STOCKS_DEFAULT;
    const it = GEO.items;
    const rowLeft = band.cx - ITEMS_W / 2;
    const itemY = band.itemsTop - it.size;
    // `[WXG-T-1049]` 道具件/程序化徽章一律内缩到背景件的**中央道具区**（160/336）并居中：
    // 背景件是「木框 + 米底」的整格大图（336²），道具件自带宽米色实底（铺满 160²）⇒ 同尺寸
    // 叠加会把木框整圈盖掉（用户报「道具图标缺少背景框」）。⛔ 两条腿同口径，缺图臂不另画满格。
    const iconSize = it.size * POWERUP_ICON_SCALE;
    const iconPad = (it.size - iconSize) / 2;
    for (let i = 0; i < POWERUP_TYPES.length; i++) {
        const x = frameX(geo, rowLeft + i * (it.size + it.gap));
        const y = frameY(geo, itemY);
        const size = frameLen(geo, it.size);
        const iconId = POWERUP_TILE_TEXTURES[POWERUP_TYPES[i]!];
        // `[WXG-T-1019]` 拆分共背景：背景件（环带单源）+ 道具件两段 blit；道具缺图 ⇒
        // 程序化圆底 + 单字徽章（叠在背景米底上，与 `[WXG-T-601]` 缺图臂同视觉）。
        if (menuBitmapReady(POWERUP_RESTORE_BASE_TILE)) {
            builder.blit(POWERUP_RESTORE_BASE_TILE, x, y, size, size);
        }
        if (menuBitmapReady(iconId)) {
            const pad = frameLen(geo, iconPad);
            const iSize = frameLen(geo, iconSize);
            builder.blit(iconId, x + pad, y + pad, iSize, iSize);
        } else {
            const cx = x + size / 2;
            const cy = y + size / 2;
            builder.circle(cx, cy, frameLen(geo, iconSize / 2), { fill: palette.slot, stroke: palette.slotBorder, lineWidth: frameLen(geo, 2) });
            builder.text(cx, cy, ITEM_GLYPHS[i]!, {
                fill: palette.text,
                font: frameFont(geo, UI_FONT.cell),
                align: 'center',
                baseline: 'middle',
            });
        }
        // 角标：可用数（0 档转灰 = 「已用」，灰底亮字保证可读）。
        const n = stocks[i] ?? 0;
        const bd = frameLen(geo, GEO.badge.size);
        const bx = x + size - bd;
        const by = y + size - bd;
        builder.rect(bx, by, bd, bd, { fill: n > 0 ? palette.text : palette.textDim, radius: frameLen(geo, GEO.badge.radius) });
        builder.text(bx + bd / 2, by + bd / 2, `${n}`, {
            fill: palette.woodText,
            font: frameFont(geo, UI_FONT.badge),
            align: 'center',
            baseline: 'middle',
        });
    }

    // 「开始」：稿 326×154 整枚烘字，底缘贴内容框底（band.startX/startY 单源）；
    // 缺图 ⇒ 通用主钮同几何（文案走 `label()` 令牌表）。
    const st = GEO.start;
    const startX = frameX(geo, band.startX);
    const startY = frameY(geo, band.startY);
    const startW = frameLen(geo, st.w);
    const startH = frameLen(geo, st.h);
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
        extra.label = label('start-detail', data);
        extra.pressed = isPressed(data, 'start-detail');
        extra.x = band.startX;
        extra.y = band.startY;
        extra.w = st.w;
        extra.h = st.h;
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
