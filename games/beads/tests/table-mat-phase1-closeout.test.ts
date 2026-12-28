/**
 * `[WXG-T-1463]` 台面垫一期 4 款三面同源收口与局内接线闭环单测（spec §6 S1–S5）。
 */
import { describe, it, expect } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { POSTER_H, POSTER_W } from '../src/config/tuning/poster.js';
import { LEVELS } from '../src/config/levels.js';
import {
    CELADON_CLOTH_SKIN,
    SAKURA_LINEN_SKIN,
    allKnownSkins,
    registeredSkinIds,
} from '../src/config/skins/registry.js';
import { COOL_VIOLET_SKIN } from '../src/config/skins/cool-violet.js';
import { WARM_PAPER_SKIN } from '../src/config/skins/warm-paper.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { drawTableMatSurface as woodDrawTableMatSurface } from '../src/view/wood-controls.js';
import {
    drawTableMatPreviewSwatch,
    drawTableMatSurface as surfaceDrawTableMatSurface,
} from '../src/view/table-mat-surface.js';
import { drawTableMatTrayRaw } from '../src/view/skins-content/theme-cards.js';
import { buildPosterRenderModel, drawPosterPreviewPage, type PosterCardModel } from '../src/view/poster-view.js';
import type { MetaLayout, MetaViewData } from '../src/view/meta-types.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

function capture(w: number, h: number, fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(w, h);
    b.begin();
    fn(b);
    return b.end().commands;
}

function parseAlpha(color: string | undefined): number {
    if (!color) return 1;
    const m = /^rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)$/i.exec(color.trim());
    return m ? Number(m[1]) : 1;
}

function makeHarness() {
    return createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel()],
        saveKey: 'wxgame.beads.test.wxg1463',
    });
}

describe('WXG-T-1463 · S1 局内真路径（drawPlayPage）接线闭合', () => {
    it('wood-controls.ts 与 table-mat-surface.ts 导出同一 drawTableMatSurface 引用', () => {
        expect(woodDrawTableMatSurface).toBe(surfaceDrawTableMatSurface);
        expect(registeredSkinIds()).toEqual(['warm-paper', 'cool-violet', 'sakura-linen', 'celadon-cloth']);
    });

    it('drawPlayPage 渲染 cool-violet / sakura-linen / celadon-cloth 时输出对应 back: true 外缘轻装饰', () => {
        const h = makeHarness();
        const baseSnap = h.game.snapshot;

        // cool-violet：16 条 alpha ≈ 0.22 的四角准星与左右刻度
        const violetCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...baseSnap, skinId: 'cool-violet' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const violetDeco = violetCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'line' }> =>
                c.kind === 'line' && c.back === true && Math.abs(parseAlpha(c.stroke) - 0.22) < 0.01,
        );
        expect(violetDeco.length).toBe(16);

        // sakura-linen：10 个 alpha ≈ 0.20 的 4 瓣小樱花圆盘 rect + 1 条外实框 + back 亚麻虚线内框
        const sakuraCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...baseSnap, skinId: 'sakura-linen' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const sakuraDiscs = sakuraCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect'
                && c.back === true
                && c.fill !== undefined
                && c.radius !== undefined
                && Math.abs(c.radius * 2 - c.w) < 0.01
                && Math.abs(parseAlpha(c.fill) - 0.20) < 0.01,
        );
        expect(sakuraDiscs.length).toBe(10);
        const sakuraFrames = sakuraCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect' && c.back === true && c.stroke !== undefined,
        );
        expect(sakuraFrames.length).toBe(1);
        const sakuraDashed = sakuraCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'line' }> =>
                c.kind === 'line' && c.back === true && Math.abs(parseAlpha(c.stroke) - 0.22) < 0.01,
        );
        expect(sakuraDashed.length).toBeGreaterThanOrEqual(32);

        // celadon-cloth：16 条 alpha ≈ 0.24 的四角中式直角回纹正交线段
        const celadonCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...baseSnap, skinId: 'celadon-cloth' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const celadonHuiwen = celadonCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'line' }> =>
                c.kind === 'line' && c.back === true && Math.abs(parseAlpha(c.stroke) - 0.24) < 0.01,
        );
        expect(celadonHuiwen.length).toBe(16);
    });
});

describe('WXG-T-1463 · S2 装扮馆预览卡三面同源与 K-186 缩放', () => {
    const geoFull = { cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 };
    const geoHalf = { cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 0.5 };

    it('一期 4 款预览样本与局内视觉同源（去冗余独创元素）且 scale=0.5/1 命令数一致', () => {
        const warmFull = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 216, 128, WARM_PAPER_SKIN, 'matte', 24, geoFull),
        );
        const warmHalf = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 108, 64, WARM_PAPER_SKIN, 'matte', 12, geoHalf),
        );
        expect(warmFull.length).toBeGreaterThanOrEqual(8);
        expect(warmHalf.length).toBe(warmFull.length);
        expect(warmFull.some((c) => c.kind === 'circle' || c.kind === 'polygon')).toBe(false);

        const violetFull = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 216, 128, COOL_VIOLET_SKIN, 'matte', 24, geoFull),
        );
        const violetHalf = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 108, 64, COOL_VIOLET_SKIN, 'matte', 12, geoHalf),
        );
        expect(violetFull.some((c) => c.kind === 'circle')).toBe(false);
        expect(
            violetFull.filter(
                (c): c is Extract<DrawCommand, { kind: 'line' }> =>
                    c.kind === 'line' && Math.abs(parseAlpha(c.stroke) - 0.48) < 0.01,
            ).length,
        ).toBe(16);
        expect(violetHalf.length).toBe(violetFull.length);

        const sakuraFull = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 216, 128, SAKURA_LINEN_SKIN, 'matte', 24, geoFull),
        );
        const sakuraHalf = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 108, 64, SAKURA_LINEN_SKIN, 'matte', 12, geoHalf),
        );
        const swatchDiscs = sakuraFull.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect' && c.fill !== undefined && c.radius !== undefined && Math.abs(c.radius * 2 - c.w) < 0.01,
        );
        expect(swatchDiscs.length).toBe(10);
        const swatchDashed = sakuraFull.filter(
            (c): c is Extract<DrawCommand, { kind: 'line' }> =>
                c.kind === 'line' && Math.abs(parseAlpha(c.stroke) - 0.40) < 0.01,
        );
        expect(swatchDashed.length).toBe(32);
        expect(sakuraHalf.length).toBe(sakuraFull.length);

        const celadonFull = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 216, 128, CELADON_CLOTH_SKIN, 'matte', 24, geoFull),
        );
        const celadonHalf = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatTrayRaw(b, 100, 200, 108, 64, CELADON_CLOTH_SKIN, 'matte', 12, geoHalf),
        );
        expect(celadonFull.some((c) => c.kind === 'polygon')).toBe(false);
        expect(
            celadonFull.filter(
                (c): c is Extract<DrawCommand, { kind: 'line' }> =>
                    c.kind === 'line' && Math.abs(parseAlpha(c.stroke) - 0.52) < 0.01,
            ).length,
        ).toBe(16);
        expect(celadonHalf.length).toBe(celadonFull.length);
    });
});

describe('WXG-T-1463 · S3 双端海报画芯与暖纸零漂移', () => {
    const sampleLevel = LEVELS[0]!;
    const emptyLayout: MetaLayout = { buttons: [] } as unknown as MetaLayout;

    it('暖纸在双端海报零新增图元，三款付费垫均带 clip 画芯与 4 字印章', () => {
        const makeCard = (skinId?: string): PosterCardModel => ({
            level: sampleLevel,
            levelSeq: 1,
            chapterTitle: '序章',
            beadStyle: 'matte',
            beadSize: 'standard',
            stars: 3,
            bestSettle: 98,
            colorCount: 2,
            beadCount: 16,
            tierLabel: '4×4',
            ...(skinId !== undefined ? { skinId } : {}),
        });
        const makePreview = (skinId?: string): MetaViewData => ({
            page: 'poster-preview',
            coins: 500,
            beadStyle: 'matte',
            beadSize: 'standard',
            reduceMotion: true,
            galleryCardLevel: sampleLevel,
            galleryCardSeq: 1,
            galleryCardChapterTitle: '序章',
            galleryCardBestStars: 3,
            galleryCardBestSettle: 98,
            galleryCardColorCount: 2,
            galleryCardBeadCount: 16,
            galleryCardTierLabel: '4×4',
            ...(skinId !== undefined ? { skinId } : {}),
        } as unknown as MetaViewData);

        expect(capture(POSTER_W, POSTER_H, (b) => buildPosterRenderModel(b, makeCard('warm-paper'), DEFAULT_PALETTE)))
            .toEqual(capture(POSTER_W, POSTER_H, (b) => buildPosterRenderModel(b, makeCard(undefined), DEFAULT_PALETTE)));
        expect(capture(DESIGN_W, DESIGN_H, (b) => drawPosterPreviewPage(b, makePreview('warm-paper'), DEFAULT_PALETTE, emptyLayout)))
            .toEqual(capture(DESIGN_W, DESIGN_H, (b) => drawPosterPreviewPage(b, makePreview(undefined), DEFAULT_PALETTE, emptyLayout)));

        for (const [skin, stamp] of [
            [COOL_VIOLET_SKIN, '静心手作'],
            [SAKURA_LINEN_SKIN, '樱窗小记'],
            [CELADON_CLOTH_SKIN, '青瓷雅集'],
        ] as const) {
            const cardCmds = capture(POSTER_W, POSTER_H, (b) => buildPosterRenderModel(b, makeCard(skin.id), DEFAULT_PALETTE));
            expect(cardCmds.some((c) => c.kind === 'clip')).toBe(true);
            expect(cardCmds.some((c) => c.kind === 'text' && c.text === stamp)).toBe(true);
            // P1：双线主题方印内框（radius=3）与外衬联动 skin.tokens.panel
            expect(cardCmds.some((c) => c.kind === 'rect' && c.radius === 3 && c.stroke !== undefined)).toBe(true);
            expect(cardCmds.some((c) => c.kind === 'rect' && c.fill === skin.tokens.panel)).toBe(true);
            const prevCmds = capture(DESIGN_W, DESIGN_H, (b) => drawPosterPreviewPage(b, makePreview(skin.id), DEFAULT_PALETTE, emptyLayout));
            expect(prevCmds.some((c) => c.kind === 'rect' && c.radius === 3 && c.stroke !== undefined)).toBe(true);
            expect(prevCmds.some((c) => c.kind === 'rect' && c.fill === skin.tokens.panel)).toBe(true);
        }
    });
});

describe('WXG-T-1463 · S4 边界回落与零尺寸安全保护', () => {
    it('未知 skinId 在 drawPlayPage 安全回落 warm-paper（零异常、零付费垫装饰）', () => {
        const h = makeHarness();
        const warmCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...h.game.snapshot, skinId: 'warm-paper' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const unknownCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...h.game.snapshot, skinId: 'non-existent-mat' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        expect(unknownCmds).toEqual(warmCmds);
    });

    it('w <= 0 || h <= 0 时 drawTableMatSurface 与 drawTableMatPreviewSwatch 安全早退零图元', () => {
        expect(capture(DESIGN_W, DESIGN_H, (b) => surfaceDrawTableMatSurface(b, COOL_VIOLET_SKIN, 0, 0, 0, 100, true, false, 1)).length).toBe(0);
        expect(capture(DESIGN_W, DESIGN_H, (b) => surfaceDrawTableMatSurface(b, SAKURA_LINEN_SKIN, 0, 0, 100, -10, true, false, 1)).length).toBe(0);
        expect(capture(DESIGN_W, DESIGN_H, (b) => drawTableMatPreviewSwatch(b, CELADON_CLOTH_SKIN, 0, 0, 0, 128, 12, 2.5, 1.2, 1.8, 2.5, 8)).length).toBe(0);
        expect(capture(DESIGN_W, DESIGN_H, (b) => drawTableMatPreviewSwatch(b, WARM_PAPER_SKIN, 0, 0, 216, -4, 12, 2.5, 1.2, 1.8, 2.5, 8)).length).toBe(0);
    });
});

describe('WXG-T-1463 · S5 全量 7 款 S6 零嵌套裁切不变量', () => {
    const idGeo = { cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 };

    it('allKnownSkins() 全量 7 款均零 clip/unclip/blit 且图元数 >= 8', () => {
        for (const skin of allKnownSkins()) {
            const cmds = capture(DESIGN_W, DESIGN_H, (b) =>
                drawTableMatTrayRaw(b, 100, 200, 216, 128, skin, 'matte', 24, idGeo),
            );
            expect(cmds.some((c) => c.kind === 'clip' || c.kind === 'unclip')).toBe(false);
            expect(cmds.some((c) => c.kind === 'blit')).toBe(false);
            expect(cmds.length).toBeGreaterThanOrEqual(8);
        }
    });
});
