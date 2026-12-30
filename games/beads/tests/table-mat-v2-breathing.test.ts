/**
 * `[WXG-T-1472]` 台面垫 V2.1 聚焦单测（≤ 400L，覆盖 spec §6 S1–S6）。
 */
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mulTintFxRead, RenderModelBuilder, type BlitCommand, type Canvas2DLike, type DrawCommand } from '@wxgame/framework';
import {
    ambientPulseDelta,
    matVariantSpec,
    stepAmbientPulseEnergy,
    tableMatAmbientPreset,
    TABLE_MAT_TEXTURES,
} from '../src/config/skins/mat-variants.js';
import { CELADON_CLOTH_SKIN, DEFAULT_SKIN_ID, SAKURA_LINEN_SKIN } from '../src/config/skins/registry.js';
import { COOL_VIOLET_SKIN } from '../src/config/skins/cool-violet.js';
import { WARM_PAPER_SKIN } from '../src/config/skins/warm-paper.js';
import { CAPSULE_AVOID, DESIGN_H, DESIGN_W, PUZZLE_BAND, TRAY_BAND, setLiveDesignHeight, setLiveVisibleXBounds } from '../src/config/tuning/layout.js';
import { MENU_TEXTURES } from '../src/config/tuning/menu-textures.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { LEVELS } from '../src/config/levels.js';
import { normalizeSettings } from '../src/game/save-schema.js';
import { exportPosterImage, setPosterTextureRegistry } from '../src/ui/poster-export.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { drawHudProgressBar } from '../src/view/play-page/hud/widgets.js';
import { drawTableMatPreviewSwatch } from '../src/view/table-mat-surface.js';
import { settingsContentButtons } from '../src/view/settings-content.js';
import { uiTintFxForSkin } from '../src/view/ui-tint-fx.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

function capture(w: number, h: number, fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(w, h);
    b.begin();
    fn(b);
    return b.end().commands;
}

const PAID_SKINS = [SAKURA_LINEN_SKIN, COOL_VIOLET_SKIN, CELADON_CLOTH_SKIN] as const;

afterEach(() => {
    setMenuBitmapResolver(undefined);
    setPosterTextureRegistry(undefined);
    setLiveDesignHeight(DESIGN_H);
    setLiveVisibleXBounds(0, DESIGN_W);
});

describe('S1: 托盘与进度条染色统一归口台面垫 uiTint（无 VfxTheme 覆写）', () => {
    it('穿戴付费台面垫 + window-sakura 光效时，托盘外框/内槽与进度条均跟随台面垫 uiTint', () => {
        setMenuBitmapResolver(() => false);
        const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.v21.s1' });
        const snap = { ...h.game.snapshot, skinId: 'cool-violet', vfxThemeId: 'window-sakura', remainingUnplaced: 4, fillableTotal: 10 };

        const cmds = capture(DESIGN_W, DESIGN_H, (b) => drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true));
        const rects = cmds.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');
        expect(rects.some((r) => r.fill === COOL_VIOLET_SKIN.uiTint.woodFrameTint)).toBe(true);
        expect(rects.some((r) => r.fill === COOL_VIOLET_SKIN.uiTint.woodWellTint)).toBe(true);

        const barCmds = capture(DESIGN_W, DESIGN_H, (b) => drawHudProgressBar(b, snap, DEFAULT_PALETTE, 1200));
        const barRects = barCmds.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');
        expect(barRects.some((r) => r.fill === COOL_VIOLET_SKIN.uiTint.progressFillTint)).toBe(true);
        expect(barRects.some((r) => r.fill === withAlpha(COOL_VIOLET_SKIN.uiTint.woodWellTint, 0.85))).toBe(true);
        const pctText = barCmds.find((c) => c.kind === 'text');
        expect(pctText?.kind === 'text' ? pctText.fill : '').toBe(COOL_VIOLET_SKIN.uiTint.tintDarkText);
    });
});

describe('S2: 4 槽真实可见区避让与零 clip 缩微预览卡', () => {
    it.each([
        { name: '16:9', h: 1334, xMin: 0, xMax: 750 },
        { name: '19.5:9', h: 1624, xMin: 0, xMax: 750 },
        { name: '4:3', h: 1334, xMin: -125, xMax: 875 },
    ])('$name 视口：底纹 mulTintFx 生效，tr 避让胶囊，bl/br 锚定底角', (vp) => {
        setMenuBitmapResolver(() => true);
        setLiveDesignHeight(vp.h);
        setLiveVisibleXBounds(vp.xMin, vp.xMax);
        const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: `wxgame.beads.test.v21.s2.${vp.name}` });
        const base = h.game.snapshot;

        for (const skin of PAID_SKINS) {
            const cmds = capture(DESIGN_W, vp.h, (b) => drawPlayPage(b, { ...base, skinId: skin.id }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true));
            const backBlits = cmds.filter((c): c is BlitCommand => c.kind === 'blit' && c.back === true);
            const tiles = backBlits.filter((c) => c.textureId.startsWith('table-mat:tile:'));
            const decors = backBlits.filter((c) => c.textureId.startsWith('table-mat:decor:'));
            expect(tiles.length).toBeGreaterThan(0);
            expect(tiles.every((t) => mulTintFxRead(t.fx) === skin.tokens.background && t.alpha === 1.0)).toBe(true);
            expect(decors.length).toBe(4);
            const trCapsuleTop = vp.h - (DESIGN_H - CAPSULE_AVOID.yMin) + 12;
            expect(decors[1]!.y + decors[1]!.h).toBe(trCapsuleTop);
            expect(decors[1]!.y + decors[1]!.h).toBeGreaterThanOrEqual(vp.h - 140);
            expect(decors[2]!.y).toBe(0);
            expect(decors[2]!.x).toBe(vp.xMin);
            expect(decors[3]!.y).toBe(0);
            expect(decors[3]!.x + decors[3]!.w).toBe(vp.xMax);
        }
    });

    it('drawTableMatPreviewSwatch 零 clip、含真实微缩 tl 角景与配套木框/进度条缩影', () => {
        setMenuBitmapResolver(() => true);
        for (const skin of PAID_SKINS) {
            const cmds = capture(DESIGN_W, DESIGN_H, (b) =>
                drawTableMatPreviewSwatch(b, skin, 80, 120, 216, 128, 12, 2.5, 1.2, 1.8, 2.5, 8),
            );
            const tlId = matVariantSpec(skin.id)!.corners[0]!.textureId;
            expect(cmds.some((c) => c.kind === 'clip' || c.kind === 'unclip')).toBe(false);
            expect(cmds.some((c) => c.kind === 'blit' && c.textureId === tlId)).toBe(true);
            expect(cmds.some((c) => c.kind === 'rect' && c.fill === skin.uiTint.woodFrameTint)).toBe(true);
            expect(cmds.some((c) => c.kind === 'rect' && c.fill === skin.uiTint.progressFillTint)).toBe(true);
        }
    });
});

describe('S3: 交互微呼吸脉冲增量、指数衰减与泡泡禁旋转', () => {
    it('脉冲增量符合 0.35 / 0.55 / 1.0 且半衰期 0.9s 平滑衰减归零', () => {
        expect(ambientPulseDelta('impact')).toBe(0.35);
        expect(ambientPulseDelta('combo')).toBe(0.55);
        expect(ambientPulseDelta('color-wave')).toBe(1.0);
        expect(ambientPulseDelta('victory-finale')).toBe(1.0);

        const afterHalfLife = stepAmbientPulseEnergy(1.0, 0.9);
        expect(afterHalfLife).toBeCloseTo(0.5, 2);
        expect(stepAmbientPulseEnergy(0.004, 0.1)).toBe(0);
        expect(stepAmbientPulseEnergy(1.5, 0)).toBe(1.0);
        expect(stepAmbientPulseEnergy(-0.2, 0.5)).toBe(0);
    });

    it('所有付费主题槽数 ≤ 14、覆盖 8 方向且同 textureId 连续分组（保 2 DC 合批）、暖纸空数组、泡泡槽恒不旋转、零 Math.random', () => {
        expect(tableMatAmbientPreset(DEFAULT_SKIN_ID)).toEqual([]);
        expect(tableMatAmbientPreset('unknown-id')).toEqual([]);
        const allZones = ['tl', 'tc', 'tr', 'ml', 'mr', 'bl', 'bc', 'br'];
        const anchorOf = (zone: string): [number, number] => {
            if (zone === 'tl') return [0, DESIGN_H];
            if (zone === 'tc') return [DESIGN_W * 0.5, DESIGN_H];
            if (zone === 'tr') return [DESIGN_W, DESIGN_H - (DESIGN_H - CAPSULE_AVOID.yMin) + 12];
            if (zone === 'ml') return [0, DESIGN_H * 0.55];
            if (zone === 'mr') return [DESIGN_W, DESIGN_H * 0.55];
            if (zone === 'bc') return [DESIGN_W * 0.5, 0];
            return [zone === 'bl' ? 0 : DESIGN_W, 0];
        };
        for (const skin of PAID_SKINS) {
            const preset = tableMatAmbientPreset(skin.id);
            expect(preset.length).toBeGreaterThan(0);
            expect(preset.length).toBeLessThanOrEqual(14);
            const covered = new Set<string>();
            const seenTexOrder: string[] = [];
            for (const slot of preset) {
                covered.add(slot.zone);
                expect(slot.periodSec).toBeGreaterThanOrEqual(3);
                expect(slot.periodSec).toBeLessThanOrEqual(11);
                if (slot.textureId === TABLE_MAT_TEXTURES.ambientBubble) {
                    expect(slot.allowRotate).toBe(false);
                }
                if (seenTexOrder[seenTexOrder.length - 1] !== slot.textureId) {
                    expect(seenTexOrder.includes(slot.textureId), `${skin.id} textureId 必须连续分组以保合批`).toBe(false);
                    seenTexOrder.push(slot.textureId);
                }
                if (!slot.pulseOnly && slot.motion !== 'breathe') {
                    const [ax, ay] = anchorOf(slot.zone);
                    const x = ax + slot.offsetX;
                    const y = ay + slot.offsetY;
                    const inBoard = x > 65 && x < 685 && y > 565 && y < 1115;
                    const inTray = x > 55 && x < 695 && y > 225 && y < 440;
                    const inPowerups = x > 162 && x < 588 && y > 46 && y < 158;
                    expect(inBoard, `${skin.id} ${slot.zone} (${x},${y}) 不应被棋盘遮挡`).toBe(false);
                    expect(inTray, `${skin.id} ${slot.zone} (${x},${y}) 不应被托盘遮挡`).toBe(false);
                    expect(inPowerups, `${skin.id} ${slot.zone} (${x},${y}) 不应被道具栏遮挡`).toBe(false);
                }
            }
            for (const z of allZones) {
                expect(covered.has(z), `${skin.id} 应覆盖方向 ${z}`).toBe(true);
            }
        }
        const ctrlSrc = readFileSync(
            resolve(process.cwd(), 'cocos/assets/scripts/host/back-ambient-controller.ts'),
            'utf8',
        );
        expect(ctrlSrc).not.toContain('Math.random');
        expect(ctrlSrc).not.toContain('ADDITIVE');
    });
});

describe('S4: 海报离屏导出纹理与 blitResolver 接线', () => {
    it('exportPosterImage 将 textureRegistry / blitResolver 注入 Canvas2DRenderer 并消费台面垫 blit', () => {
        setMenuBitmapResolver(() => true);
        let resolveCalls = 0;
        const fakeCtx = new Proxy(
            { save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, fill() {}, stroke() {}, rect() {}, clip() {}, fillRect() {}, strokeRect() {}, clearRect() {}, fillText() {}, strokeText() {}, setLineDash() {}, translate() {}, scale() {}, rotate() {}, drawImage() {}, measureText: () => ({ width: 20 }) },
            { get: (t, p) => (t as Record<PropertyKey, unknown>)[p] ?? (() => {}) },
        ) as unknown as Canvas2DLike;
        const fakeCanvas = {
            width: 0,
            height: 0,
            getContext: () => fakeCtx,
            toDataURL: () => 'data:image/png;base64,stub',
        };
        const model = {
            level: LEVELS[0]!,
            levelSeq: 1,
            chapterTitle: '序章',
            beadStyle: 'matte',
            beadSize: 'standard' as const,
            stars: 3,
            bestSettle: 98,
            colorCount: 2,
            beadCount: 16,
            tierLabel: '4×4',
            skinId: 'sakura-linen',
        };
        setPosterTextureRegistry({ get: () => ({}) });
        const res = exportPosterImage(model, SAKURA_LINEN_SKIN.tokens, () => fakeCanvas, {
            blitResolver: {
                resolve: () => {
                    resolveCalls += 1;
                    return undefined;
                },
            },
        });
        expect(res.kind).toBe('data-url');
        expect(resolveCalls).toBeGreaterThan(0);
    });

    it('exportPosterImage 传给 createTintBlitResolver 的画布工厂显式写死 width/height（微信兼容）', () => {
        setMenuBitmapResolver(() => true);
        const created: Array<{ c: { width: number; height: number }; argW: number; argH: number }> = [];
        const fakeCtx = new Proxy(
            { save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, fill() {}, stroke() {}, rect() {}, clip() {}, fillRect() {}, strokeRect() {}, clearRect() {}, fillText() {}, strokeText() {}, setLineDash() {}, translate() {}, scale() {}, rotate() {}, drawImage() {}, measureText: () => ({ width: 20 }), getImageData: () => ({ data: new Uint8ClampedArray(128 * 128 * 4) }), putImageData() {} },
            { get: (t, p) => (t as Record<PropertyKey, unknown>)[p] ?? (() => {}) },
        ) as unknown as Canvas2DLike;
        const makeCanvas = (argW: number, argH: number) => {
            // 模拟微信 wx.createCanvas() 忽略宽高参数、默认返回 300×150
            const c = {
                width: 300,
                height: 150,
                getContext: () => fakeCtx,
                toDataURL: () => 'data:image/png;base64,stub',
            };
            created.push({ c, argW, argH });
            return c;
        };
        const model = {
            level: LEVELS[0]!,
            levelSeq: 1,
            chapterTitle: '序章',
            beadStyle: 'matte',
            beadSize: 'standard' as const,
            stars: 3,
            bestSettle: 98,
            colorCount: 2,
            beadCount: 16,
            tierLabel: '4×4',
            skinId: 'sakura-linen',
        };
        const fakeTex = { width: 128, height: 128 };
        const res = exportPosterImage(model, SAKURA_LINEN_SKIN.tokens, makeCanvas, {
            textureRegistry: { get: () => fakeTex },
        });
        expect(res.kind).toBe('data-url');
        const tintCanvases = created.slice(1);
        expect(tintCanvases.length).toBeGreaterThan(0);
        for (const entry of tintCanvases) {
            expect(entry.c.width).toBe(entry.argW);
            expect(entry.c.height).toBe(entry.argH);
            expect(entry.c.width === 300 && entry.c.height === 150).toBe(false);
        }
        expect(tintCanvases.some((e) => e.c.width === 128 && e.c.height === 128)).toBe(true);
    });
});

describe('S5 & S6: 暖纸零漂移、缺图降级、设置退场与静态熔断守卫', () => {
    it('warm-paper 进度条保持原暖木金；设置页移除 cycle-mat-variant 但旧档无损兼容', () => {
        const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.v21.s5' });
        const warmSnap = { ...h.game.snapshot, skinId: 'warm-paper', remainingUnplaced: 3, fillableTotal: 10 };
        const barCmds = capture(DESIGN_W, DESIGN_H, (b) => drawHudProgressBar(b, warmSnap, WARM_PAPER_SKIN.tokens, 1200));
        expect(barCmds.some((c) => c.kind === 'rect' && c.fill === WOOD_CONTROL_INK.goldAccent)).toBe(true);
        expect(uiTintFxForSkin('warm-paper').matTile).toBeDefined();

        expect(settingsContentButtons(true).map((b) => b.id)).not.toContain('cycle-mat-variant');
        expect(normalizeSettings({ matVariant: 'b' }).matVariant).toBe('b');
    });

    it('BackAmbientController 静态守卫：含 30 FPS 降频、frozen 停更、居中本地系转换与 dispose 清理', () => {
        const src = readFileSync(
            resolve(process.cwd(), 'cocos/assets/scripts/host/back-ambient-controller.ts'),
            'utf8',
        );
        expect(src).toContain('STEP_INTERVAL_SEC = 1 / 30');
        expect(src).toContain('this._frozen');
        expect(src).toContain('this._root.active = false');
        expect(src).toContain('dispose()');
        expect(src).toContain('px - DESIGN_W * 0.5, py - this._designH * 0.5');

        // 居中本地系换算：16:9 / 19.5:9 / 4:3 四槽锚点均落在可视范围内
        const viewports = [
            { xMin: 0, xMax: 750, h: 1334 },
            { xMin: 0, xMax: 750, h: 1624 },
            { xMin: -125, xMax: 875, h: 1334 },
        ];
        for (const vp of viewports) {
            const halfW = DESIGN_W * 0.5;
            const halfH = vp.h * 0.5;
            const visLeft = vp.xMin - halfW;
            const visRight = vp.xMax - halfW;
            const midY = (TRAY_BAND.yMax + PUZZLE_BAND.yMin) * 0.5;
            const anchors = [
                { x: vp.xMin, y: vp.h },
                { x: vp.xMax, y: vp.h - (DESIGN_H - CAPSULE_AVOID.yMin) + 12 },
                { x: vp.xMin, y: midY },
                { x: vp.xMax, y: midY },
            ];
            for (const a of anchors) {
                const lx = a.x - halfW;
                const ly = a.y - halfH;
                expect(lx).toBeGreaterThanOrEqual(visLeft);
                expect(lx).toBeLessThanOrEqual(visRight);
                expect(ly).toBeGreaterThanOrEqual(-halfH);
                expect(ly).toBeLessThanOrEqual(halfH);
            }
        }
    });

    it('BeadsBootstrap 静态守卫：update(dt) 驱动 ambient.tick(dt)、无 replay 枚举且 onVfxEvent 前置', () => {
        const bootSrc = readFileSync(
            resolve(process.cwd(), 'cocos/assets/scripts/BeadsBootstrap.ts'),
            'utf8',
        );
        expect(bootSrc).not.toContain("'replay'");
        expect(bootSrc).toContain('update(dt: number): void');
        expect(bootSrc).toContain('ambient.tick(dt)');
        expect(bootSrc).toContain('!metaOpen');
        const emitIdx = bootSrc.indexOf('self._ambientCtrl?.onVfxEvent(ev.kind);');
        const readyIdx = bootSrc.indexOf('if (!d || !d.isReady', bootSrc.indexOf('VFX_EVENT_BUS_TOPIC'));
        const clipIdx = bootSrc.indexOf('clipGameplayVfxToViewport(ev, snap, designH)');
        expect(emitIdx).toBeGreaterThan(0);
        expect(emitIdx).toBeLessThan(readyIdx);
        expect(emitIdx).toBeLessThan(clipIdx);
    });
});

describe('S7: 方案 A 轻透明暂停微圆钮、盘框跟色与顶带日光柔晕', () => {
    it('局内不再绘旧齿轮/厚木圆钮，改绘 Ø50 半透明主题暂停钮；盘框跟随 woodFrameTint，暖纸保持原木', () => {
        setMenuBitmapResolver(() => true);
        const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.v21.s7' });
        const warmCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...h.game.snapshot, skinId: 'warm-paper' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const skyCmds = capture(DESIGN_W, DESIGN_H, (b) =>
            drawPlayPage(b, { ...h.game.snapshot, skinId: 'cool-violet' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );

        const skyBlits = skyCmds.filter((c): c is BlitCommand => c.kind === 'blit');
        expect(skyBlits.some((b) => b.textureId === MENU_TEXTURES.btnCircle || b.textureId === MENU_TEXTURES.iconSettings)).toBe(false);

        const pauseCircles = skyCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'circle' }> =>
                c.kind === 'circle' && c.r === 25 && c.fill === withAlpha(COOL_VIOLET_SKIN.tokens.panel, 0.74),
        );
        expect(pauseCircles.length).toBe(1);
        const pauseBars = skyCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> =>
                c.kind === 'rect' && c.w === 5 && c.h === 18 && c.fill === withAlpha(COOL_VIOLET_SKIN.uiTint.woodFrameTint, 0.88),
        );
        expect(pauseBars.length).toBe(2);

        const skyOutlinePolys = skyCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'polygon' }> =>
                c.kind === 'polygon' && c.back === true && c.fill === COOL_VIOLET_SKIN.uiTint.woodFrameTint,
        );
        expect(skyOutlinePolys.length).toBeGreaterThan(0);
        const warmOutlinePolys = warmCmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'polygon' }> =>
                c.kind === 'polygon' && c.back === true && c.fill === WOOD_CONTROL_INK.walnutInsetBorder,
        );
        expect(warmOutlinePolys.length).toBeGreaterThan(0);

        const topGlows = skyBlits.filter((b) => b.back === true && b.textureId === TABLE_MAT_TEXTURES.ambientLightSoft);
        expect(topGlows.length).toBe(1);
        expect(topGlows[0]!.y).toBeGreaterThan(1000);
    });
});
