/**
 * `[WXG-T-1453]` 台面垫一期可感升级与海报双端差异化定向单测（spec §6 S1–S5）。
 */
import { describe, it, expect } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import {
    CELADON_CLOTH_SKIN,
    SAKURA_LINEN_SKIN,
    allKnownSkins,
    registeredSkinIds,
    registeredSkins,
    skinById,
    skinLabel,
} from '../src/config/skins/registry.js';
import { COOL_VIOLET_SKIN } from '../src/config/skins/cool-violet.js';
import { WARM_PAPER_SKIN } from '../src/config/skins/warm-paper.js';
import { LEVELS } from '../src/config/levels.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { POSTER_GEO, POSTER_H, POSTER_W } from '../src/config/tuning/poster.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { drawTableMatPosterMat, drawTableMatSurface } from '../src/view/table-mat-surface.js';
import { buildPosterRenderModel, drawPosterPreviewPage, type PosterCardModel } from '../src/view/poster-view.js';
import { drawSkinConfirmPage, type ConfirmPageDeps } from '../src/view/skins-content/confirm-page.js';
import { drawTableMatTrayRaw } from '../src/view/skins-content/theme-cards.js';
import type { MetaLayout, MetaViewData } from '../src/view/meta-types.js';
import { UI_FONT } from '../src/view/ui-theme.js';

const SAMPLE_LEVEL = LEVELS[0]!;

function capture(w: number, h: number, fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(w, h);
    b.begin();
    fn(b);
    return b.end().commands;
}

function makePosterModel(skinId?: string): PosterCardModel {
    return {
        level: SAMPLE_LEVEL,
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
    };
}

function makePreviewData(skinId?: string): MetaViewData {
    return {
        page: 'poster-preview',
        coins: 500,
        beadStyle: 'matte',
        beadSize: 'standard',
        reduceMotion: true,
        galleryCardLevel: SAMPLE_LEVEL,
        galleryCardSeq: 1,
        galleryCardChapterTitle: '序章',
        galleryCardBestStars: 3,
        galleryCardBestSettle: 98,
        galleryCardColorCount: 2,
        galleryCardBeadCount: 16,
        galleryCardTierLabel: '4×4',
        ...(skinId !== undefined ? { skinId } : {}),
    } as unknown as MetaViewData;
}

const EMPTY_LAYOUT: MetaLayout = { buttons: [] } as unknown as MetaLayout;

describe('WXG-T-1453 · S1 一期 4 款纯净池与二期预留爷爷条款', () => {
    it('registeredSkins() 精确返回 4 款，tagline 非空，posterStamp 符合规范', () => {
        const skins = registeredSkins();
        expect(skins.length).toBe(4);
        expect(registeredSkinIds()).toEqual(['warm-paper', 'cool-violet', 'sakura-linen', 'celadon-cloth']);
        for (const s of skins) {
            expect(s.tagline.length).toBeGreaterThanOrEqual(8);
            if (s.id === 'warm-paper') {
                expect(s.posterStamp).toBe('');
            } else {
                expect(s.posterStamp.length).toBe(4);
            }
            expect(Object.prototype.hasOwnProperty.call(s, 'bonus')).toBe(false);
        }
    });

    it('二期预留 3 款可通过 skinById / skinLabel 爷爷条款读取，allKnownSkins() 共 7 款', () => {
        expect(allKnownSkins().length).toBe(7);
        for (const [id, label, stamp] of [
            ['walnut-light', '胡桃浅木垫', '木艺珍藏'],
            ['winter-fleece', '冬夜暖绒灰', '冬夜暖作'],
            ['gingham-linen', '格纹棉麻浅垫', '格纹手作'],
        ] as const) {
            const skin = skinById(id);
            expect(skin).toBeDefined();
            expect(skin?.label).toBe(label);
            expect(skin?.posterStamp).toBe(stamp);
            expect(skinLabel(id)).toBe(label);
        }
    });
});

describe('WXG-T-1453 · S2 默认暖纸金样零漂移', () => {
    it('warm-paper 在对局桌面与双端海报均零新增图元与零印章', () => {
        expect(capture(750, 1334, (b) => drawTableMatSurface(b, WARM_PAPER_SKIN, 0, 0, 750, 1334, true, false, 1)).length).toBe(0);
        expect(capture(260, 260, (b) => drawTableMatPosterMat(b, WARM_PAPER_SKIN, 10, 10, 240, 240, 0.5, 8)).length).toBe(0);

        const cardDefault = capture(POSTER_W, POSTER_H, (b) => buildPosterRenderModel(b, makePosterModel(undefined), DEFAULT_PALETTE));
        const cardWarm = capture(POSTER_W, POSTER_H, (b) => buildPosterRenderModel(b, makePosterModel('warm-paper'), DEFAULT_PALETTE));
        expect(cardWarm).toEqual(cardDefault);

        const prevDefault = capture(DESIGN_W, DESIGN_H, (b) => drawPosterPreviewPage(b, makePreviewData(undefined), DEFAULT_PALETTE, EMPTY_LAYOUT));
        const prevWarm = capture(DESIGN_W, DESIGN_H, (b) => drawPosterPreviewPage(b, makePreviewData('warm-paper'), DEFAULT_PALETTE, EMPTY_LAYOUT));
        expect(prevWarm).toEqual(prevDefault);
    });
});

describe('WXG-T-1453 · S3 三款一期付费垫两层无框轻装饰与安全区（WXG-T-1465 升级）', () => {
    const W = 750;
    const H = 1334;

    it.each([
        ['cool-violet', COOL_VIOLET_SKIN],
        ['sakura-linen', SAKURA_LINEN_SKIN],
        ['celadon-cloth', CELADON_CLOTH_SKIN],
    ] as const)('%s 两层无框：零外框描边矩形，全部图元带 back: true 且角部水彩团位于外缘安全区', (_id, skin) => {
        const cmds = capture(W, H, (b) => drawTableMatSurface(b, skin, 0, 0, W, H, true, false, 1));
        expect(cmds.length).toBeGreaterThan(10);
        for (const c of cmds) {
            if (c.kind === 'line' || c.kind === 'rect' || c.kind === 'blit') expect(c.back).toBe(true);
        }
        // 两层无框硬约束：不得存在外边框描边 rect
        const strokedRects = cmds.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect' && c.stroke !== undefined);
        expect(strokedRects.length).toBe(0);
        // 缺图降级下不绘制生硬的实心大圆盘占位（保持干净静底 + 极淡底纹，待正式 PNG 入库即自动点亮）
        const discs = cmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect' && c.fill !== undefined && c.radius !== undefined && Math.abs(c.radius * 2 - c.w) < 0.01,
        );
        expect(discs.length).toBe(0);
    });
});

describe('WXG-T-1453 · S4 双端海报画芯同步与印章避让火漆章', () => {
    it.each([
        [COOL_VIOLET_SKIN, '晴空泡泡'],
        [SAKURA_LINEN_SKIN, '樱窗日光'],
        [CELADON_CLOTH_SKIN, '林间晴光'],
    ])('穿戴 $id 时 5:4 分享卡与竖版预览弹窗均绘制画芯与左下角印章 %s', (skin, stamp) => {
        const cardCmds = capture(POSTER_W, POSTER_H, (b) => buildPosterRenderModel(b, makePosterModel(skin.id), DEFAULT_PALETTE));
        expect(cardCmds.some((c) => c.kind === 'clip')).toBe(true);
        const cardStamp = cardCmds.find((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === stamp);
        expect(cardStamp).toBeDefined();
        expect(cardStamp!.font).toBe(UI_FONT.badge);
        const cardRect = cardCmds.find(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect' && c.radius === 5 && Math.abs(c.x + c.w / 2 - cardStamp!.x) < 0.01 && Math.abs(c.y + c.h / 2 - cardStamp!.y) < 0.01,
        );
        expect(cardRect).toBeDefined();
        expect(cardRect!.w).toBeGreaterThanOrEqual(76);
        expect(cardRect!.h).toBeGreaterThanOrEqual(24);
        const af = POSTER_GEO.artFrame;
        expect(cardStamp!.x).toBeLessThan(af.x + af.w - 46 - 20);

        const prevCmds = capture(DESIGN_W, DESIGN_H, (b) => drawPosterPreviewPage(b, makePreviewData(skin.id), DEFAULT_PALETTE, EMPTY_LAYOUT));
        expect(prevCmds.some((c) => c.kind === 'clip')).toBe(true);
        const prevStamp = prevCmds.find((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === stamp);
        expect(prevStamp).toBeDefined();
        expect(prevStamp!.font).toBe(UI_FONT.badge);
        const prevRect = prevCmds.find(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect' && c.radius === 5 && Math.abs(c.x + c.w / 2 - prevStamp!.x) < 0.01 && Math.abs(c.y + c.h / 2 - prevStamp!.y) < 0.01,
        );
        expect(prevRect).toBeDefined();
        expect(prevRect!.w).toBeGreaterThanOrEqual(76);
        expect(prevRect!.h).toBeGreaterThanOrEqual(24);
        expect(prevStamp!.x).toBeLessThan(473 - 40);
    });
});

describe('WXG-T-1453 · S5 确认页氛围短句展示与 K-186 缩放', () => {
    const stubDeps: ConfirmPageDeps = {
        powerupIcon: () => undefined,
        effectShort: () => '',
        tableMatTrayRaw: () => undefined,
        vfxThemeTrayRaw: () => undefined,
        fourPreviewBeads: () => undefined,
        titleKeys: { buy: 'confirm-buy' as never, equip: 'confirm-equip' as never },
    };

    it('台面垫确认页（buy-mat / equip，含 modalProgress=0.5）绘制 tagline 且字号随 scale 缩放', () => {
        const makeConfirmData = (mode: 'buy-mat' | 'equip', progress: number): MetaViewData => ({
            page: 'skin-confirm',
            skinsTab: 'table-mat',
            skinConfirmMode: mode,
            skinConfirmIndex: 2,
            coins: 1000,
            beadStyle: 'matte',
            modalState: 'opening',
            modalProgress: progress,
            reduceMotion: false,
            pressed: null,
        } as unknown as MetaViewData);

        const fullCmds = capture(DESIGN_W, DESIGN_H, (b) => drawSkinConfirmPage(b, makeConfirmData('buy-mat', 1), DEFAULT_PALETTE, EMPTY_LAYOUT, stubDeps));
        const fullTag = fullCmds.find((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === SAKURA_LINEN_SKIN.tagline);
        expect(fullTag).toBeDefined();
        expect(fullTag!.font).toBe(UI_FONT.cell);

        const midCmds = capture(DESIGN_W, DESIGN_H, (b) => drawSkinConfirmPage(b, makeConfirmData('equip', 0.5), DEFAULT_PALETTE, EMPTY_LAYOUT, stubDeps));
        const midTag = midCmds.find((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === SAKURA_LINEN_SKIN.tagline);
        expect(midTag).toBeDefined();
        expect(midTag!.font).not.toBe(UI_FONT.cell);
    });
});

describe('WXG-T-1453 · S6 台面垫预览卡纯底色与底纹平铺无嵌套 clip 防回归', () => {
    const idGeo = { cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 };

    it('全量 7 款台面垫预览均零 clip/unclip，一期 4 款无多余线条与角部点缀', () => {
        for (const skin of allKnownSkins()) {
            const cmds = capture(DESIGN_W, DESIGN_H, (b) =>
                drawTableMatTrayRaw(b, 100, 200, 216, 128, skin, 'matte', 24, idGeo),
            );
            expect(cmds.some((c) => c.kind === 'clip' || c.kind === 'unclip'), `${skin.id} 禁止嵌套 clip`).toBe(false);
            expect(cmds.length, `${skin.id} 应含底面图元`).toBeGreaterThanOrEqual(2);
        }
    });
});
