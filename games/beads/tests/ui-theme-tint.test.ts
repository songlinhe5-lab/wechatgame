import { describe, expect, it } from 'vitest';
import { mulTintFxRead, nineSliceFxRead, RenderModelBuilder } from '@wxgame/framework';
import { allKnownSkins, DEFAULT_SKIN } from '../src/config/skins/registry.js';
import { DESIGN_H, DESIGN_W, MENU_TEXTURES } from '../src/config/tuning.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawCameraNavigation, drawHud } from '../src/view/play-page/draw-hud.js';
import { drawExpandButton } from '../src/view/play-page/draw-tray.js';
import { uiTintFxForSkin } from '../src/view/ui-tint-fx.js';
import { drawWoodActionButton, drawWoodContentFrame } from '../src/view/wood-controls.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

/** WCAG 2.1 sRGB 相对亮度计算（零外部依赖）。 */
function parseHex(hex: string): [number, number, number] {
    const raw = hex.startsWith('#') ? hex.slice(1) : hex;
    return [
        parseInt(raw.slice(0, 2), 16),
        parseInt(raw.slice(2, 4), 16),
        parseInt(raw.slice(4, 6), 16),
    ];
}

function srgbToLinear(c: number): number {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb: [number, number, number]): number {
    return 0.2126 * srgbToLinear(rgb[0]) + 0.7152 * srgbToLinear(rgb[1]) + 0.0722 * srgbToLinear(rgb[2]);
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
}

/** 模拟 L2 灰阶底纹（灰度值 luma ∈ [185, 240]）× tint 的像素颜色。 */
function mulGray(luma: number, hex: string): [number, number, number] {
    const [r, g, b] = parseHex(hex);
    return [
        Math.round((luma * r) / 255),
        Math.round((luma * g) / 255),
        Math.round((luma * b) / 255),
    ];
}

describe('多主题 L2 uiTint 对比度门禁（WCAG 2.1 AA ≥ 4.5:1）', () => {
    const skins = allKnownSkins();

    it('全部已注册皮肤均具备完整的 8 键 uiTint 色表且通过 AA 对比度门禁', () => {
        expect(skins.length).toBeGreaterThanOrEqual(4);
        for (const skin of skins) {
            const t = skin.uiTint;
            const lightText = parseHex(t.tintLightText);
            const darkText = parseHex(t.tintDarkText);

            // 深色木面 / 局内按钮在最亮木纹（L=240）上仍须满足浅字 ≥ 4.5:1
            const confirmCr = contrastRatio(lightText, mulGray(240, t.btnConfirmTint));
            const frameCr = contrastRatio(lightText, mulGray(240, t.woodFrameTint));
            const wellCr = contrastRatio(lightText, mulGray(240, t.woodWellTint));
            expect(confirmCr, `${skin.id} btnConfirm @ L=240`).toBeGreaterThanOrEqual(4.5);
            expect(frameCr, `${skin.id} woodFrame @ L=240`).toBeGreaterThanOrEqual(4.5);
            expect(wellCr, `${skin.id} woodWell @ L=240`).toBeGreaterThanOrEqual(4.5);

            // 浅色次钮 / 亚麻胶囊在最暗纹（L=185）上仍须满足深字 ≥ 4.5:1
            const cancelCr = contrastRatio(darkText, mulGray(185, t.btnCancelTint));
            const linenCr = contrastRatio(darkText, mulGray(185, t.woodLinenTint));
            expect(cancelCr, `${skin.id} btnCancel @ L=185`).toBeGreaterThanOrEqual(4.5);
            expect(linenCr, `${skin.id} woodLinen @ L=185`).toBeGreaterThanOrEqual(4.5);

            // `[WXG-T-1472]` 进度条亮色填充 vs 凹槽深底 ≥ 4.5:1
            const progressCr = contrastRatio(parseHex(t.progressFillTint), parseHex(t.woodWellTint));
            expect(progressCr, `${skin.id} progressFill vs woodWell`).toBeGreaterThanOrEqual(4.5);
        }
    });
});

describe('uiTintFxForSkin 零分配查表与局内/弹窗资源物理隔离不变量', () => {
    it('返回冻结且引用稳定的 BlitFx 集合，未知 skinId 回落默认暖纸', () => {
        const def = uiTintFxForSkin(undefined);
        const warm = uiTintFxForSkin(DEFAULT_SKIN.id);
        const unknown = uiTintFxForSkin('non-existent-skin');
        expect(def).toBe(warm);
        expect(unknown).toBe(warm);
        expect(Object.isFrozen(warm)).toBe(true);
        expect(Object.isFrozen(warm.trayOuter)).toBe(true);
        expect(Object.isFrozen(warm.playBtn)).toBe(true);

        const cool = uiTintFxForSkin('cool-violet');
        expect(cool).not.toBe(warm);
        expect(uiTintFxForSkin('cool-violet')).toBe(cool);
        expect(mulTintFxRead(cool.trayOuter)).toBe('#487696');
        expect(nineSliceFxRead(cool.trayOuter)).toEqual({ capX: 64, capY: 64 });
        expect(mulTintFxRead(cool.playBtn)).toBe('#3D7299');
        expect(nineSliceFxRead(cool.playBtn)).toEqual({ capX: 48, capY: 36 });
        expect(mulTintFxRead(cool.matTile)).toBe('#DFEFFA');
    });

    it('drawHud：常态计时木牌施加 L2 主题 mulTint，告急态 hudTimerUrgent 严守 L1 零 tint', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.ui-theme-tint',
        });
        const base = h.game.snapshot;
        setMenuBitmapResolver(() => true);
        try {
            // 1. 非告急态 + 暮紫皮肤 ⇒ hudTimerWood 携带 #696187 mulTint
            const bNormal = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            bNormal.begin();
            drawHud(bNormal, { ...base, skinId: 'cool-violet', mode: 'normal', urgent: false, remaining: 90 }, DEFAULT_PALETTE);
            const normalWoodBlit = bNormal.end().commands.find(
                (c) => c.kind === 'blit' && c.textureId === MENU_TEXTURES.hudTimerWood,
            );
            expect(normalWoodBlit).toBeDefined();
            if (normalWoodBlit?.kind === 'blit') {
                expect(mulTintFxRead(normalWoodBlit.fx)).toBe('#487696');
            }

            // 2. 告急态 + 暮紫皮肤 ⇒ hudTimerUrgent 不带任何 mulTint（L1 语义告急红）
            const bUrgent = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            bUrgent.begin();
            drawHud(
                bUrgent,
                { ...base, skinId: 'cool-violet', mode: 'normal', urgent: true, urgentVisual: true, remaining: 8 },
                DEFAULT_PALETTE,
            );
            const urgentBlit = bUrgent.end().commands.find(
                (c) => c.kind === 'blit' && c.textureId === MENU_TEXTURES.hudTimerUrgent,
            );
            expect(urgentBlit).toBeDefined();
            if (urgentBlit?.kind === 'blit') {
                expect(mulTintFxRead(urgentBlit.fx)).toBeUndefined();
            }
        } finally {
            setMenuBitmapResolver(undefined);
        }
    });

    it('局内「全景/返回」「扩展/限免」消费独立 L2 资源 playBtn9s 并随皮肤换色', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.ui-theme-tint-play-btn',
        });
        const base = h.game.snapshot;
        setMenuBitmapResolver(() => true);
        try {
            const bNav = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            bNav.begin();
            drawCameraNavigation(
                bNav,
                { ...base, skinId: 'cool-violet', panoramaMode: 1, offscreenArrowVisible: false },
                DEFAULT_PALETTE,
                DEMO_BEAD_INKS,
            );
            const navBlit = bNav.end().commands.find(
                (c) => c.kind === 'blit' && c.textureId === MENU_TEXTURES.playBtn9s,
            );
            expect(navBlit).toBeDefined();
            if (navBlit?.kind === 'blit') {
                expect(mulTintFxRead(navBlit.fx)).toBe('#3D7299');
                expect(nineSliceFxRead(navBlit.fx)).toEqual({ capX: 48, capY: 36 });
            }

            const bExp = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            bExp.begin();
            drawExpandButton(
                bExp,
                { ...base, skinId: 'cool-violet', trayCanExpand: true, trayExpandFree: true },
                DEFAULT_PALETTE,
            );
            const expBlit = bExp.end().commands.find(
                (c) => c.kind === 'blit' && c.textureId === MENU_TEXTURES.playBtn9s,
            );
            expect(expBlit).toBeDefined();
            if (expBlit?.kind === 'blit') {
                expect(mulTintFxRead(expBlit.fx)).toBe('#3D7299');
                expect(nineSliceFxRead(expBlit.fx)).toEqual({ capX: 48, capY: 36 });
            }
        } finally {
            setMenuBitmapResolver(undefined);
        }
    });

    it('弹窗与局外 wood-controls 严守固定原版烘焙彩色，零 mulTint', () => {
        setMenuBitmapResolver(() => true);
        try {
            const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            b.begin();
            drawWoodContentFrame(b, 40, 200, 300, 180, false);
            drawWoodActionButton(b, 40, 100, 140, 56, '确认', '24px sans-serif', 'confirm', false, false, false);
            drawWoodActionButton(b, 200, 100, 140, 56, '取消', '24px sans-serif', 'cancel', false, false, false);
            const blits = b.end().commands.filter((c) => c.kind === 'blit');
            expect(blits.map((c) => c.textureId)).toEqual([
                MENU_TEXTURES.contentBox9s,
                MENU_TEXTURES.btnConfirm9s,
                MENU_TEXTURES.btnCancel9s,
            ]);
            for (const c of blits) {
                expect(mulTintFxRead(c.fx)).toBeUndefined();
            }
        } finally {
            setMenuBitmapResolver(undefined);
        }
    });
});
