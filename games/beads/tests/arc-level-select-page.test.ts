/**
 * 选关**弹窗**版面（`[WXG-T-605]`：用户 2026-11-09 令「沿用关卡详情的面板，只是中间区域改成选关页面」）。
 *
 * 验收真源 = `design/ux/level-select-page-layout.md` v0.8 §2：
 * 关卡详情同款木牌 581×1044 @(89,124)、标题「选关」同槽同投影、右上 38² 凹槽 ✕、
 * 中间橱窗内 3×3 格墙（128 / 16）、橱窗下带放判星对照行；**无底部返回钮**。
 *
 * 本文件只钉**弹窗版面**；格状态与点击语义归 `arc-level-select` / `arc-wall-locked`。
 */

import { describe, it, expect } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { buildMetaModal, buildMetaView, hitTestMeta, metaLayout, type MetaViewData } from '../src/view/meta-view.js';
import { levelDetailPlate } from '../src/view/meta-layout.js';
import { drawBeadFace } from '../src/view/menu-signage.js';
import { DEBUG_OUTLINE_TILE_HEX, DEFAULT_PALETTE } from '../src/view/palette.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { scrimFill, UI_FONT, UI_SCRIM } from '../src/view/ui-theme.js';
import { LEVELS } from '../src/config/levels.js';
import {
    DESIGN_H,
    DESIGN_W,
    HANDDRAWN_STYLE_ID,
    LEVEL_DETAIL_GEO,
    LEVEL_SELECT_GEO,
    THUMB_AREA,
    THUMB_BEAD_SHAPE,
    THUMB_STAR_BAND,
    THUMB_TOP_INSET,
    WALL_CAPACITY,
    WALL_ROWS,
} from '../src/config/tuning.js';

const dataFor = (extra: Partial<MetaViewData> = {}): MetaViewData => {
    const slots: number[] = [];
    const levels: (typeof LEVELS)[number][] = [];
    for (let i = 0; i < WALL_CAPACITY; i++) { slots.push(i); levels.push(LEVELS[i]!); }
    return {
        stamina: 5, staminaMax: 5, coins: 0, overlay: 'levels', signinDay: 0, canClaim: false,
        bgmMuted: false, sfxMuted: false, reduceMotion: false, largeText: false, vibrate: true,
        debugInfo: false, debugGuides: false, beadStyle: 'facet-4', beadSize: 'full', skinId: 'tokens',
        levelCount: LEVELS.length,
        currentLevelIndex: 0,
        maxUnlockedLevel: LEVELS.length,
        starsByLevel: [],
        wallSlots: slots,
        wallLevels: levels,
        carouselLevel: LEVELS[0],
        carouselState: 'pushing',
        ...extra,
    };
};

/** 弹窗帧（= `UiRoot` 只画 modal 的那条腿）。 */
const modalFrame = (data: MetaViewData): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    buildMetaModal(b, data, DEFAULT_PALETTE);
    return b.end().commands;
};

/** 页面帧（基础页 = 主菜单；弹窗打开时底下就是它）。 */
const pageFrame = (data: MetaViewData): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    buildMetaView(b, data, DEFAULT_PALETTE);
    return b.end().commands;
};

const cells = () => metaLayout('levels', WALL_ROWS).buttons.filter((b) => b.id === 'pick-level');

describe('WXG-T-605 · 木牌版面单源（`LEVEL_SELECT_GEO`）', () => {
    it('木牌沿用详情 581×1044 @(89,124)；格 158×181 / 列 158 / 行 194；无返回钮、关闭热区 88 落在 (622,1121)', () => {
        const plate = levelDetailPlate();
        expect(plate).toEqual({ x: 89, y: 124, w: 581, h: 1044 });
        expect(LEVEL_DETAIL_GEO.plate).toEqual({ x: 89, yDown: 166, w: 581, h: 1044 });
        // `[WXG-T-607]` 旧 128 / 16 方形格随 Figma `159:3` 稿退场（K-053 划线留档）。
        expect(LEVEL_SELECT_GEO.grid.cellW).toBe(158);
        expect(LEVEL_SELECT_GEO.grid.cellH).toBe(181);
        expect(LEVEL_SELECT_GEO.grid.pitchX).toBe(158);
        expect(LEVEL_SELECT_GEO.grid.pitchY).toBe(194);

        const btns = metaLayout('levels', WALL_ROWS).buttons;
        expect(btns.some((b) => b.id === 'back'), '底部返回钮退场').toBe(false);
        const close = btns.find((b) => b.id === 'close-levels')!;
        // `[WXG-T-610]` 右上 38² 凹槽 ✕ / 88² 热区随稿退场（K-053 旧值留档），
        // 改稿面底部木质「关闭」按钮（301×105 @225,1028），绘制与命中共源。
        const cb = LEVEL_SELECT_GEO.closeBtn;
        const plateY = DESIGN_H - LEVEL_DETAIL_GEO.plate.yDown - LEVEL_DETAIL_GEO.plate.h;
        expect(close.box).toEqual({
            x: plate.x + (cb.x - LEVEL_DETAIL_GEO.plate.x),
            y: plate.y + (DESIGN_H - cb.yDown - cb.h - plateY),
            w: cb.w,
            h: cb.h,
        });
    });

    it('热区：九格列左缘 138/296/454、行下缘 739/545/351；✕ 可命中；牌外 = 关闭带', () => {
        const cs = cells();
        expect(cs).toHaveLength(WALL_CAPACITY);
        const L = LEVEL_SELECT_GEO.grid.left;
        const pitch = LEVEL_SELECT_GEO.grid.pitchX;
        const g = LEVEL_SELECT_GEO.grid;
        expect(cs[0]!.box).toEqual({ x: L, y: g.topUp - g.cellH, w: g.cellW, h: g.cellH });
        expect(cs.map((c) => c.box.x)).toEqual([L, L + pitch, L + 2 * pitch, L, L + pitch, L + 2 * pitch, L, L + pitch, L + 2 * pitch]);
        expect([cs[0]!.box.y, cs[3]!.box.y, cs[6]!.box.y]).toEqual([739, 545, 351]);
        // `[WXG-T-610]` 命中点改到稿面底部关闭钮中心（旧右上 ✕ (622,1121) 留档）。
        expect(hitTestMeta('levels', 375, 253)?.id, '关闭钮可命中').toBe('close-levels');
        expect(hitTestMeta('levels', 10, 10)?.id, '牌外 = 关闭带').toBe('dismiss-levels');
        // 旧空白点 (375,401) 已落进第 9 格；(375,200) 又贴关闭钮下沿 ⇒ 取 (375,170)。
        expect(hitTestMeta('levels', 375, 170), '牌内空白 = 零命中').toBeNull();
        // `[WXG-T-612]` 右上 ✕ 恢复（用户令）：与详情页同槽（`LEVEL_DETAIL_GEO.close`，
        // 中心 y_up 1121）⇒ 旧命中点回归；`close-levels` = 底部木质钮 + 右上 ✕ 两处出口。
        expect(hitTestMeta('levels', 622, 1121)?.id, '右上 ✕ 可命中').toBe('close-levels');
        expect(cells().filter((b) => b.id === 'pick-level').length, '九格热区不受影响').toBe(WALL_CAPACITY);
        const closeExits = metaLayout('levels', WALL_ROWS).buttons.filter((b) => b.id === 'close-levels');
        expect(closeExits, '底部木质钮 + 右上 ✕ 两处出口').toHaveLength(2);
    });

    it('缩略 84 不随格放大（与作品墙同一套）', () => {
        expect(THUMB_AREA).toBe(84);
        expect(THUMB_AREA).toBe(120 - THUMB_TOP_INSET - THUMB_STAR_BAND);
    });
});

describe('WXG-T-605 · 弹窗性质（遮罩 + 木牌 + 同款标题）', () => {
    it('弹窗帧含半透明遮罩与 581×1044 木牌；底页帧无两者', () => {
        const modal = modalFrame(dataFor());
        const scrim = scrimFill(UI_SCRIM.overlay, UI_SCRIM.alpha);
        // `[WXG-T-1029]` 蒙版上收 `UiRoot`（`{overlay}:scrim` 平级前置容器）⇒ 页面绘制不得再自发
        // （双份 = 弹窗被罩暗）；经真 UiRoot 的遮罩在册断言见 `modal-scrim-layer.test.ts`。
        expect(modal.some((c) => c.kind === 'rect' && c.fill === scrim), '页面不自发蒙版').toBe(false);
        expect(modal.some((c) => c.kind === 'rect' && c.w === 581 && c.h === 1044), '木牌回退腿').toBe(true);

        const page = pageFrame(dataFor());
        expect(page.some((c) => c.kind === 'rect' && c.fill === scrim), '底页不画遮罩').toBe(false);
        expect(page.some((c) => c.kind === 'rect' && c.w === 581 && c.h === 1044), '底页不画木牌').toBe(false);
    });

    it('标题 = 文案表「选关」，与详情同槽（380,1056）且带投影', () => {
        const title = modalFrame(dataFor()).find(
            (c) => c.kind === 'text' && (c as { text?: string }).text === COPY_TOKENS.btn_levels_label,
        ) as { x: number; y: number; font?: string; shadow?: unknown } | undefined;
        expect(title).toBeDefined();
        expect(title!.x).toBe(380);
        expect(title!.y).toBe(DESIGN_H - 278);
        expect(title!.font).toBe(UI_FONT.detailTitle);
        expect(title!.shadow, '标题投影').toBeDefined();
    });
});

describe('WXG-T-605 · 信息两行（章名+星进度同行 / 判星对照行）', () => {
    const textsOf = (extra: Partial<MetaViewData>) =>
        modalFrame(dataFor(extra)).filter((c) => c.kind === 'text') as unknown as
        { text: string; x: number; y: number; font?: string; fill?: string; align?: string }[];

    it('关卡名字控件：木牌中轴居中 / 深蓝（`T-611` 用户令）；星进度 967（右对齐 x=630）', () => {
        const ts = textsOf({ chapterTitle: '曼陀罗', arcStarGot: 18, arcStarNeed: 21 });
        const chapter = ts.find((c) => c.text === '曼陀罗')!;
        const bar = ts.find((c) => c.text === '★ 18/21 差3')!;
        // `[WXG-T-611]` 用户令「居中显示」⇒ 木牌中轴（title.cx=380，同标题）；
        // 稿 `159:10` 84 宽槽 @278 左锚退场（K-053）；y/h/ink 仍按稿。
        const n = LEVEL_SELECT_GEO.name;
        expect(chapter.x).toBe(levelDetailPlate().x + (LEVEL_SELECT_GEO.title.cx - LEVEL_DETAIL_GEO.plate.x));
        expect(chapter.y).toBe(DESIGN_H - (n.yDown + n.h / 2));
        expect(chapter.fill).toBe(n.ink);
        expect(chapter.align).toBe('center');
        expect(chapter.font).toBe(UI_FONT.sub);
        expect(bar.y).toBe(DESIGN_H - 367);
        expect(bar.x).toBe(630);
        expect(bar.align).toBe('right');
        expect(bar.font).toBe(UI_FONT.sub);
    });

    it('中带不展示判星/用时信息（用户 2026-11-09 令）', () => {
        const ts = textsOf({});
        expect(ts.some((c) => c.text.startsWith('3★ 用时')), '判星对照行退场').toBe(false);
        expect(ts.some((c) => c.text.includes('用时')), '中带零用时文案').toBe(false);
    });

    it('E2 大字号：星进度随放大到 35（29 档 → bodyLarge）', () => {
        const ts = textsOf({ largeText: true, arcStarGot: 1, arcStarNeed: 9 });
        expect(ts.find((c) => c.text === '★ 1/9 差8')!.font).toBe(UI_FONT.bodyLarge);
    });
});

describe('WXG-T-605 · 格内与转场', () => {
    it('格内图元不越格；缩略珠落在图案槽带内', () => {
        const cmds = modalFrame(dataFor({ maxUnlockedLevel: 1 }));
        const first = cells()[0]!.box;
        const bandTop = first.y + first.h - THUMB_TOP_INSET;
        // `[WXG-T-620]` 解锁格珠面 = 盘面同款 `drawFilledBead`（facet-4）：底 rect 边长 =
        // pitch × `diameterRatio`（>1 ⇒ 交叠，边缘珠越出槽框 `(edge − pitch)/2`）；
        // 孔环/孔为两道小圆。旧「三圆/珠 + 剪影」档随本单退役（K-053）。
        const lv = LEVELS[0]!;
        const a = LEVEL_SELECT_GEO.cellArt;
        const pitch = Math.min(a.imageW / lv.cols, a.imageH / lv.pattern.length);
        const edge = pitch * THUMB_BEAD_SHAPE.diameterRatio;
        const overhang = (edge - pitch) / 2;
        const blocks = cmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> | Extract<DrawCommand, { kind: 'circle' }> => {
                if (c.kind === 'circle') {
                    if (c.alpha !== undefined) return false;
                    return c.x - c.r > first.x + 1 && c.x + c.r < first.x + first.w - 1 &&
                        c.y - c.r > first.y + 1 && c.y + c.r <= bandTop + 1;
                }
                if (c.kind !== 'rect') return false;
                return c.w <= edge + 0.01 && c.h <= edge + 0.01 &&
                    c.x > first.x + 1 && c.x + c.w < first.x + first.w - 1 &&
                    c.y > first.y + 1 && c.y + c.h <= bandTop + overhang + 1;
            },
        );
        expect(blocks.length).toBeGreaterThan(0);
        for (const b of blocks) {
            const w = b.kind === 'circle' ? b.r * 2 : b.w;
            expect(w).toBeLessThanOrEqual(edge + 0.01);
        }
    });

    it('`[WXG-T-952]` 选关缩略与珠体风格解耦：flat 纯色腿 ⇒ 两档 beadStyle 帧逐字节相同', () => {
        const hand = modalFrame(dataFor({ beadStyle: HANDDRAWN_STYLE_ID }));
        const facet = modalFrame(dataFor());
        // 用户令「缩略图的珠面 tint 可以省略，看不清楚」⇒ 选关格不再画珠面，风格设置不影响缩略。
        expect(hand.map((c) => JSON.stringify(c))).toEqual(facet.map((c) => JSON.stringify(c)));
        const first = cells()[0]!.box;
        const a = LEVEL_SELECT_GEO.cellArt;
        const ref = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        ref.begin();
        drawBeadFace(
            ref, LEVELS[0]!,
            first.x + a.imageLeft,
            first.y + (first.h - a.imageTopDown - a.imageH),
            a.imageW, a.imageH,
            DEFAULT_PALETTE,
            undefined,
            HANDDRAWN_STYLE_ID,
            undefined,
            'center',
            true,
        );
        const refSigs = ref.end().commands.map((c) => JSON.stringify(c));
        const frameSigs = hand.map((c) => JSON.stringify(c));
        const at = frameSigs.indexOf(refSigs[0]!);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(frameSigs.slice(at, at + refSigs.length)).toEqual(refSigs);
    });

    it('pageFade 转场：木牌命令乘 0.75；静息帧无 alpha 字段', () => {
        const faded = modalFrame(dataFor({ pageFade: 0.75 }));
        const plate = faded.find((c) => c.kind === 'rect' && c.w === 581 && c.h === 1044) as { alpha?: number };
        expect(plate.alpha).toBeCloseTo(0.75, 5);
        const rest = modalFrame(dataFor());
        const plate2 = rest.find((c) => c.kind === 'rect' && c.w === 581 && c.h === 1044) as { alpha?: number };
        expect(plate2.alpha).toBeUndefined();
    });

    it('`[WXG-T-1030]` 图案腿在 \'hud\' 段外先发 ⇒ 星带 / 编号牌不被珠面图案盖住', () => {
        const cmds = modalFrame(dataFor());
        const hudAt = cmds.findIndex(
            (c) => c.kind === 'segment' && (c as unknown as { segment?: string }).segment === 'hud',
        );
        expect(hudAt).toBeGreaterThanOrEqual(0);
        // 珠面图案（首格 flat 块序列，与 drawBeadFace 同参复算）必须整体先于 'hud' 段：
        // 容器序 blit < graphics < labels < segments ⇒ 段内星 / 编号牌恒在图案之上。
        const first = cells()[0]!.box;
        const a = LEVEL_SELECT_GEO.cellArt;
        const ref = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        ref.begin();
        drawBeadFace(
            ref, LEVELS[0]!,
            first.x + a.imageLeft,
            first.y + (first.h - a.imageTopDown - a.imageH),
            a.imageW, a.imageH,
            DEFAULT_PALETTE,
            undefined, undefined, undefined, 'center', true,
        );
        const refSigs = ref.end().commands.map((c) => JSON.stringify(c));
        const sigs = cmds.map((c) => JSON.stringify(c));
        const artAt = sigs.indexOf(refSigs[0]!);
        expect(artAt).toBeGreaterThanOrEqual(0);
        expect(artAt, '珠面图案先于 hud 段（容器 Graphics）').toBeLessThan(hudAt);
        // 饰层在 'hud' 段内：编号牌文案（[WXG-T-1136] 起优先小关名，首关 = 「爱心」）与首格星带文字都晚于段开始。
        const numAt = cmds.findIndex((c) => c.kind === 'text' && (c as { text?: string }).text === (LEVELS[0]!.name || '1'));
        expect(numAt, '编号牌数字在 hud 段内').toBeGreaterThan(hudAt);
        const starAt = cmds.findIndex((c) => c.kind === 'text' && (c as { text?: string }).text === '☆☆☆');
        expect(starAt, '星带文字在 hud 段内').toBeGreaterThan(hudAt);
    });

    it('`[WXG-T-1179]` 难/超难角标在 \'hud\' 段内（恒在珠面 Graphics 之上）', () => {
        const cmds = modalFrame(dataFor({ wallTierBadges: ['难', undefined, '超难'] }));
        const hudAt = cmds.findIndex(
            (c) => c.kind === 'segment' && (c as unknown as { segment?: string }).segment === 'hud',
        );
        const badges = cmds.filter(
            (c) => c.kind === 'text' && (c as { font?: string }).font === UI_FONT.badge
                && ((c as { text?: string }).text === '难' || (c as { text?: string }).text === '超难'),
        );
        expect(badges).toHaveLength(2);
        for (const b of badges) {
            expect(cmds.indexOf(b), '角标文字在 hud 段内（T-1030 层序）').toBeGreaterThan(hudAt);
        }
    });

    it('`[WXG-T-1037]` Debug 开 ⇒ 每格画珠面**绘制区域**框（同源同几何），关 ⇒ 一帧零框', () => {
        const on = modalFrame(dataFor({ debugGuides: true }));
        const off = modalFrame(dataFor());
        const a = LEVEL_SELECT_GEO.cellArt;
        const hitRects = (cmds: readonly DrawCommand[]): readonly DrawCommand[] => cmds.filter(
            (c) => c.kind === 'rect' && (c as { stroke?: string }).stroke === DEBUG_OUTLINE_TILE_HEX,
        );
        expect(hitRects(on)).toHaveLength(cells().length);
        expect(hitRects(off), 'debug 关 ⇒ 零框').toHaveLength(0);
        const first = cells()[0]!.box;
        const want = {
            x: first.x + a.imageLeft,
            y: first.y + (first.h - a.imageTopDown - a.imageH),
            w: a.imageW,
            h: a.imageH,
        };
        expect(hitRects(on)[0]).toMatchObject(want);
    });

    it('`[WXG-T-1055]` 选关格 flat 缩略按**有墨包围盒** contain-fit：L9 大盘（30×30 名义阵、墨 24×24）填满槽高', () => {
        // 用户 2026-11-24 令「第九关缩略图是不是太小了」⇒ 选关格腿与详情/橱窗同源改墨界口径；
        // 其余八关墨界 = 名义阵 ⇒ 零漂移（本例只钉 L9）。
        const a = LEVEL_SELECT_GEO.cellArt;
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(b, LEVELS[8]!, 0, 0, a.imageW, a.imageH, DEFAULT_PALETTE, undefined, undefined, undefined, 'center', true);
        const rects = b.end().commands.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');
        let minY = Infinity;
        let maxY = -Infinity;
        for (const r of rects) {
            if (r.y < minY) minY = r.y;
            if (r.y + r.h > maxY) maxY = r.y + r.h;
        }
        // 墨界 contain-fit ⇒ pitch = 槽高/24 ≈ 4.13，垂直跨度 ≈ 槽高 99；旧名义阵只有 23×3.3 + 块边 ≈ 79。
        expect(maxY - minY, 'L9 缩略垂直铺满槽高（⛔ 名义阵被 30 摊薄）').toBeGreaterThan(a.imageH - 6);
    });

    it('`[WXG-T-1058]` 选关格 flat 缩略垂直居中锚 = **墨盒**（非 0..末行+1 盒）：L9 底缘不越槽、不压星带', () => {
        // 用户 2026-11-25 真机裁「boss 关缩略图被下面星星覆盖一点，整体靠下」：旧式
        // `(h + (r0+spanRows)×pitch)/2` 把顶部 3 行空边也算进被居中盒 ⇒ 墨盒整盒下移 1 pitch，
        // 底行珠心压槽底、底块外延 2.56px 越过 2px 净距盖星带。新式 = 墨盒两轴居中。
        // ⛔ 只动 'center' 档（详情 'bottom' 档 T-1040 腿零扰动）；墨界=名义阵的八关逐字节不变。
        const a = LEVEL_SELECT_GEO.cellArt;
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawBeadFace(b, LEVELS[8]!, 0, 0, a.imageW, a.imageH, DEFAULT_PALETTE, undefined, undefined, undefined, 'center', true);
        const rects = b.end().commands.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');
        let minY = Infinity;
        let maxY = -Infinity;
        for (const r of rects) {
            if (r.y < minY) minY = r.y;
            if (r.y + r.h > maxY) maxY = r.y + r.h;
        }
        // 星带上沿 = 槽底 − 2（本基准下 y = −2）：底缘最低 = 墨盒底 + 底块 TILE_BLEED 0.5（设计外延，
        // 恰贴槽底）；旧式下移 1 pitch 时为 −6.6875（越槽 4.7px 盖星带）。
        expect(minY, 'L9 底缘不越槽（⛔ 墨盒下移 1 pitch 压星带）').toBeGreaterThanOrEqual(-0.5 - 0.001);
        expect(maxY, 'L9 顶缘与底缘对称（墨盒居中，外延同 = TILE_BLEED）').toBeLessThanOrEqual(a.imageH + 0.5 + 0.001);
        expect(maxY - minY, '墨界 contain-fit 仍铺满收缩窗（T-1055 放大不回收）').toBeGreaterThan(a.imageH - 6);
    });
});
