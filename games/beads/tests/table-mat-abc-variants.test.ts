/**
 * `[WXG-T-1465 / WXG-T-1472]` 台面垫 V2.1 18 张资产清单、4 槽真实可见区（tl/tr/wl/wr）、
 * 设置页 A/B/C 入口退场与旧档解析容错定向单测。
 */
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mulTintFxRead, RenderModelBuilder, type BlitCommand, type DrawCommand } from '@wxgame/framework';
import {
    DEFAULT_MAT_VARIANT,
    TABLE_MAT_ASSET_ENTRIES,
    TABLE_MAT_CORNER_TEXTURE_IDS,
    TABLE_MAT_TEXTURES,
    TABLE_MAT_VARIANTS,
    isTableMatVariant,
    matVariantSpec,
    nextTableMatVariant,
    tableMatTileTextureId,
    type TableMatVariant,
} from '../src/config/skins/mat-variants.js';
import { CELADON_CLOTH_SKIN, SAKURA_LINEN_SKIN } from '../src/config/skins/registry.js';
import { COOL_VIOLET_SKIN } from '../src/config/skins/cool-violet.js';
import { WARM_PAPER_SKIN } from '../src/config/skins/warm-paper.js';
import {
    CAPSULE_AVOID,
    DESIGN_H,
    DESIGN_W,
    PUZZLE_BAND,
    TRAY_BAND,
    setLiveDesignHeight,
    setLiveVisibleXBounds,
} from '../src/config/tuning/layout.js';
import { SAVE_VERSION, normalizeSettings } from '../src/game/save-schema.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { drawTableMatPosterMat, drawTableMatSurface, drawTableMatPreviewSwatch } from '../src/view/table-mat-surface.js';
import { settingsContentButtons } from '../src/view/settings-content.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

function capture(w: number, h: number, fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(w, h);
    b.begin();
    fn(b);
    return b.end().commands;
}

const PAID_SKINS = [COOL_VIOLET_SKIN, SAKURA_LINEN_SKIN, CELADON_CLOTH_SKIN] as const;

afterEach(() => {
    setMenuBitmapResolver(undefined);
    setLiveDesignHeight(DESIGN_H);
    setLiveVisibleXBounds(0, DESIGN_W);
});

describe('WXG-T-1472 · V2.1 18 张资产规格表与默认暖纸守卫', () => {
    it('共 18 张贴图（3 底纹 + 12 定制可见区贴片 + 3 微呼吸精灵），每套付费主题统一 4 槽 tl/tr/wl/wr', () => {
        expect(TABLE_MAT_VARIANTS).toEqual(['a', 'b', 'c']);
        expect(TABLE_MAT_ASSET_ENTRIES.length).toBe(18);
        expect(TABLE_MAT_CORNER_TEXTURE_IDS.length).toBe(15);
        expect(tableMatTileTextureId('warm-paper')).toBe(TABLE_MAT_TEXTURES.tileWarmPaper);
        expect(tableMatTileTextureId('warm-paper', 'b')).toBe(TABLE_MAT_TEXTURES.tileWarmPaper);
        for (const v of TABLE_MAT_VARIANTS) {
            expect(matVariantSpec('warm-paper', v)).toBeNull();
        }

        const seenDecors = new Set<string>();
        for (const skin of PAID_SKINS) {
            const specA = matVariantSpec(skin.id, 'a')!;
            const specB = matVariantSpec(skin.id, 'b')!;
            const specC = matVariantSpec(skin.id, 'c')!;
            expect(specA).toBe(specB);
            expect(specB).toBe(specC);
            expect(specA.corners.map((c) => c.anchor)).toEqual(['tl', 'tr', 'wl', 'wr']);
            expect(tableMatTileTextureId(skin.id, 'b')).toBe(specA.tileId);
            for (const c of specA.corners) seenDecors.add(c.textureId);
        }
        expect(seenDecors.size).toBe(12);
        expect(isTableMatVariant('a')).toBe(true);
        expect(isTableMatVariant('c')).toBe(true);
        expect(isTableMatVariant('d')).toBe(false);
        expect(nextTableMatVariant('a')).toBe('b');
        expect(nextTableMatVariant('b')).toBe('c');
        expect(nextTableMatVariant('c')).toBe('a');
    });

    it('warm-paper 缺图时局内零新增图元；位图就绪时仅平铺暖纸底纹（零角贴、零 mulTint）', () => {
        setMenuBitmapResolver(() => false);
        const cmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatSurface(b, WARM_PAPER_SKIN, 0, 0, DESIGN_W, DESIGN_H, true, false, 1, undefined, 'a'),
        );
        expect(cmds.length).toBe(0);

        setMenuBitmapResolver(() => true);
        const readyCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatSurface(b, WARM_PAPER_SKIN, 0, 0, DESIGN_W, DESIGN_H, true, false, 1, undefined, 'a'),
        );
        expect(readyCmds.length).toBe(66);
        expect(readyCmds.every((c) => c.kind === 'blit' && c.back === true && c.textureId === TABLE_MAT_TEXTURES.tileWarmPaper)).toBe(true);
    });
});

describe('WXG-T-1472 · Cocos carrier 静态接线与 4 槽真实可见区多屏适配', () => {
    it('beads-blit-carrier.ts 静态注册 TABLE_MAT_ASSET_ENTRIES 并暴露 BackAmbient 挂载口', () => {
        const src = readFileSync(
            resolve(process.cwd(), 'cocos/assets/scripts/host/beads-blit-carrier.ts'),
            'utf8',
        );
        expect(src).toContain('TABLE_MAT_ASSET_ENTRIES');
        expect(src).toContain('TABLE_MAT_CORNER_TEXTURE_IDS');
        expect(src).toContain('getSpriteFrame');
        expect(src).toContain('getBackLayerNode');
        expect(src).toContain('setPosterTextureRegistry');
    });

    const VIEWPORTS = [
        { name: '16:9 (750×1334)', w: 750, h: 1334, xMin: 0, xMax: 750 },
        { name: '19.5:9 (750×1624)', w: 750, h: 1624, xMin: 0, xMax: 750 },
        { name: '4:3 (1000×1334)', w: 1000, h: 1334, xMin: -125, xMax: 875 },
    ] as const;

    it.each(VIEWPORTS)('$name：Layer 1 携带 mulTintFx，Layer 2 发射 4 枚 tl/tr/wl/wr 且严格避让胶囊与中心', (vp) => {
        setMenuBitmapResolver(() => true);
        setLiveDesignHeight(vp.h);
        setLiveVisibleXBounds(vp.xMin, vp.xMax);
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: `wxgame.beads.test.v21.${vp.w}x${vp.h}`,
        });
        const baseSnap = h.game.snapshot;

        for (const skin of PAID_SKINS) {
            const spec = matVariantSpec(skin.id)!;
            const cmds = capture(DESIGN_W, vp.h, (b) =>
                drawPlayPage(b, { ...baseSnap, skinId: skin.id }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
            );
            const matBlits = cmds.filter((c): c is BlitCommand => c.kind === 'blit' && c.back === true);
            const tiles = matBlits.filter((c) => c.textureId === spec.tileId);
            const decors = matBlits.filter((c) => c.textureId.startsWith('table-mat:decor:'));
            expect(tiles.length).toBeGreaterThan(0);
            expect(tiles.every((t) => mulTintFxRead(t.fx) === skin.tokens.background && t.alpha === 1.0)).toBe(true);
            expect(decors.length).toBe(4);
            const tr = decors[1]!;
            const trCapsuleTop = vp.h - (DESIGN_H - CAPSULE_AVOID.yMin) + 12;
            expect(tr.y + tr.h).toBe(trCapsuleTop);
            expect(tr.y + tr.h).toBeGreaterThanOrEqual(vp.h - 140);
            const wl = decors[2]!;
            const wr = decors[3]!;
            expect(wl.y + wl.h * 0.5).toBeGreaterThanOrEqual(TRAY_BAND.yMax);
            expect(wl.y + wl.h * 0.5).toBeLessThanOrEqual(PUZZLE_BAND.yMin);
            expect(wr.y + wr.h * 0.5).toBeGreaterThanOrEqual(TRAY_BAND.yMax);
            expect(wr.y + wr.h * 0.5).toBeLessThanOrEqual(PUZZLE_BAND.yMin);
        }
    });
});

describe('WXG-T-1472 · 设置页退场与旧档兼容性、零 clip 预览卡', () => {
    it('设置页不再展示 cycle-mat-variant 行，旧档含 matVariant 仍无损解析', () => {
        expect(SAVE_VERSION).toBe(7);
        const ids = settingsContentButtons(true).map((b) => b.id);
        expect(ids).not.toContain('cycle-mat-variant');
        expect(normalizeSettings({ matVariant: 'b' }).matVariant).toBe('b');
        expect(normalizeSettings({ matVariant: 'd' as unknown as TableMatVariant }).matVariant).toBe(DEFAULT_MAT_VARIANT);
        expect(normalizeSettings(undefined).matVariant).toBe(DEFAULT_MAT_VARIANT);
    });

    it('drawTableMatPosterMat 位图就绪时跳过 fillBase；装扮馆预览卡零 clip 且包含配套木框/进度条缩影', () => {
        setMenuBitmapResolver(() => true);
        const readyCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawTableMatPosterMat(b, COOL_VIOLET_SKIN, 50, 100, 300, 400, 0.5, 12, 'a'),
        );
        expect(readyCmds.some((c) => c.kind === 'blit')).toBe(true);
        expect(readyCmds.filter((c) => c.kind === 'rect' && c.x === 50 && c.y === 100 && c.w === 300 && c.h === 400).length).toBe(0);

        for (const skin of PAID_SKINS) {
            const cmds = capture(DESIGN_W, DESIGN_H, (b) =>
                drawTableMatPreviewSwatch(b, skin, 100, 200, 216, 128, 12, 2.5, 1.2, 1.8, 2.5, 8, 'a'),
            );
            expect(cmds.some((c) => c.kind === 'clip' || c.kind === 'unclip')).toBe(false);
            const rects = cmds.filter((c) => c.kind === 'rect');
            expect(rects.some((r) => r.fill === skin.uiTint.woodFrameTint)).toBe(true);
            expect(rects.some((r) => r.fill === skin.uiTint.woodWellTint)).toBe(true);
            expect(rects.some((r) => r.fill === skin.uiTint.progressFillTint)).toBe(true);
        }
    });
});
