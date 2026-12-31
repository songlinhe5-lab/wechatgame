/**
 * 主菜单侧钮族厚木切图位图腿定向判据（`WXG-T-1337` · 单张 normal + 程序化按下高亮）。
 */
import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, MENU_TEXTURES, UI_CONTAINER, UI_PRESS_SINK } from '../src/config/tuning.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { drawButton } from '../src/view/ui-widgets.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

const SIDE_TEX = MENU_TEXTURES.btnSideWood;

function makeBuilder(): RenderModelBuilder {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    return b;
}

afterEach(() => {
    setMenuBitmapResolver(undefined);
});

describe('WXG-T-1337 · 侧钮族厚木切图单张位图腿（程序化按下高亮）', () => {
    it('S1: 缺图（resolver 缺省 false）时，传 tex 与不传 tex 的命令流逐字节全等', () => {
        const bWithout = makeBuilder();
        drawButton(bWithout, DEFAULT_PALETTE, 24, 100, 140, 88, 'wood', UI_CONTAINER.radiusCard, '看演示', UI_FONT.label, false, false, true);

        const bWith = makeBuilder();
        drawButton(bWith, DEFAULT_PALETTE, 24, 100, 140, 88, 'wood', UI_CONTAINER.radiusCard, '看演示', UI_FONT.label, false, false, true, SIDE_TEX);

        const cmdsWithout = bWithout.end().commands;
        const cmdsWith = bWith.end().commands;

        expect(cmdsWith).toEqual(cmdsWithout);
        expect(cmdsWith.map((c) => c.kind)).toEqual(['rect', 'line', 'line', 'text']);
    });

    it('S2: 常态有图时发 1 条 blit（含 10px 阴影留白外扩）+ 投影粗体系统字，无 rect / line', () => {
        setMenuBitmapResolver((id) => id === SIDE_TEX);

        const b = makeBuilder();
        drawButton(b, DEFAULT_PALETTE, 24, 100, 140, 88, 'wood', UI_CONTAINER.radiusCard, '看演示', UI_FONT.label, false, false, true, SIDE_TEX);
        const cmds = b.end().commands;

        expect(cmds.map((c) => c.kind)).toEqual(['blit', 'text', 'text']);
        expect(cmds[0]).toMatchObject({
            kind: 'blit',
            textureId: SIDE_TEX,
            x: 14,
            y: 90,
            w: 160,
            h: 108,
        });
        expect(cmds[1]).toMatchObject({
            kind: 'text',
            text: '看演示',
            fill: WOOD_CONTROL_INK.confirmTextShadow,
            font: UI_FONT.panelButton,
            align: 'center',
            baseline: 'middle',
        });
        expect(cmds[2]).toMatchObject({
            kind: 'text',
            text: '看演示',
            fill: WOOD_CONTROL_INK.confirmText,
            font: UI_FONT.panelButton,
            align: 'center',
            baseline: 'middle',
        });
    });

    it('S2: pressed 态复用 normal 纹理并叠程序化暗影 rect（保留 pressDy 位移，免第二张高亮图）', () => {
        setMenuBitmapResolver((id) => id === SIDE_TEX);
        const bPressed = makeBuilder();
        drawButton(
            bPressed,
            DEFAULT_PALETTE,
            24,
            100 - UI_PRESS_SINK,
            140,
            88,
            'wood',
            UI_CONTAINER.radiusCard,
            '展厅',
            UI_FONT.label,
            true,
            false,
            true,
            SIDE_TEX,
        );
        const cmdsPressed = bPressed.end().commands;
        expect(cmdsPressed.map((c) => c.kind)).toEqual(['blit', 'rect', 'text', 'text']);
        expect(cmdsPressed[0]).toMatchObject({
            kind: 'blit',
            textureId: SIDE_TEX,
            y: 100 - UI_PRESS_SINK - 10,
        });
        expect(cmdsPressed[1]).toMatchObject({
            kind: 'rect',
            fill: DEFAULT_PALETTE.shadowInk,
            alpha: 0.16,
            radius: UI_CONTAINER.radiusCard,
        });
    });

    it('S3: meta-menu.ts 零侧钮传 MENU_TEXTURES.btnSideWood（公告与每日均已改圆钮），CTA start 保持无 tex', () => {
        const src = readFileSync(resolve(SRC_ROOT, 'view/meta-menu.ts'), 'utf8');
        const matches = src.match(/MENU_TEXTURES\.btnSideWood\b/g) ?? [];
        expect(matches.length).toBe(0); // `[2026-12-30]` 每日钮亦改 btnCircle 圆钮 ⇒ 主界面零厚木侧钮
        expect(src).toMatch(/g\.ctaBox\.h,\s*'accent',\s*14,\s*label\('start',\s*data\),\s*UI_FONT\.button,\s*ctaPressed\);/);
    });

    it('S5: resolver 抛错时回落程序化腿且不冒泡', () => {
        setMenuBitmapResolver(() => {
            throw new Error('boom');
        });
        const b = makeBuilder();
        expect(() => {
            drawButton(b, DEFAULT_PALETTE, 24, 100, 140, 88, 'wood', UI_CONTAINER.radiusCard, '每日', UI_FONT.label, false, false, true, SIDE_TEX);
        }).not.toThrow();
        expect(b.end().commands.map((c) => c.kind)).toEqual(['rect', 'line', 'line', 'text']);
    });
});
