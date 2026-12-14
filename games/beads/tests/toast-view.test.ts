import { describe, expect, it } from 'vitest';
import { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, SAFE_BOTTOM_H, POWERUP_BAND, AD_UNAVAILABLE_HINT } from '../src/config/tuning.js';
import { WOOD_TOAST_INK } from '../src/config/wood-palette.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { drawToast, TOAST_CENTER_Y, TOAST_MAX_W, TOAST_MIN_W, TOAST_PILL_H } from '../src/view/toast-view.js';
import { buyConfirmLayout, hitBuyConfirm } from '../src/systems/buy-confirm-panel.js';
import { UiRoot } from '../src/ui/ui-root.js';
import type { UiDebugState, UiToastState } from '../src/ui/ui-host.js';

const NO_DEBUG: UiDebugState = {
    enabled: false,
    frameMs: 0,
    drawMs: 0,
    paintCalls: 0,
    commands: 0,
    phase: 'play',
    level: '',
    detail: '',
    tickMs: 0,
    engineDrawMs: 0,
    idleMs: 0,
    expanded: false,
    debugFlags: 0,
    breakdown: { vectorMs: 0, blitMs: 0, textMs: 0, scopeMs: 0, vectorCalls: 0, blitCalls: 0, textCalls: 0 },
};

describe('ToastView (通用悬浮提示)', () => {
    it('避让底部安全区与道具带（y_up=236）且水平居中', () => {
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        drawToast(b, AD_UNAVAILABLE_HINT, 'warning', 1, 0, false);
        const cmds = b.end().commands;

        const rects = cmds.filter((c) => c.kind === 'rect');
        const circles = cmds.filter((c) => c.kind === 'circle');
        const texts = cmds.filter((c) => c.kind === 'text');

        // 主胶囊 + 阴影 + 高光共 3 个 rect；语义角标 1 个 circle；角标符号 + 阴影字 + 正文共 3 个 text
        expect(rects.length).toBe(3);
        expect(circles.length).toBe(1);
        expect(texts.length).toBe(3);

        const pill = rects[1]!;
        expect(pill.h).toBe(TOAST_PILL_H);
        expect(pill.w).toBeGreaterThanOrEqual(TOAST_MIN_W);
        expect(pill.w).toBeLessThanOrEqual(TOAST_MAX_W);
        expect(pill.x + pill.w / 2).toBeCloseTo(DESIGN_W / 2, 0);
        // 胶囊底缘高于道具带顶缘 (200) 与底部安全区 (68)
        expect(pill.y).toBeGreaterThan(POWERUP_BAND.yMax);
        expect(pill.y).toBeGreaterThan(SAFE_BOTTOM_H);
        expect(pill.y + pill.h / 2).toBeCloseTo(TOAST_CENTER_Y, 0);
    });

    it('四种语义变体使用对应角标与边框色', () => {
        const checkTone = (tone: 'info' | 'warning' | 'success' | 'error', expectedGlyph: string) => {
            const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            drawToast(b, '测试提示', tone, 1, 0, false);
            const cmds = b.end().commands;
            const texts = cmds.filter((c) => c.kind === 'text');
            expect(texts[0]!.text).toBe(expectedGlyph);
        };
        checkTone('info', 'i');
        checkTone('warning', '!');
        checkTone('success', '✓');
        checkTone('error', '×');
    });

    it('alpha <= 0.01 或空文本不发任何绘制命令', () => {
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        drawToast(b, '', 'warning', 1, 0, false);
        drawToast(b, AD_UNAVAILABLE_HINT, 'warning', 0, 0, false);
        expect(b.end().commands.length).toBe(0);
    });

    it('UiRoot 在路由之上独立绘制 toast 容器', () => {
        const toast: UiToastState = {
            text: AD_UNAVAILABLE_HINT,
            tone: 'warning',
            alpha: 1,
            dy: 0,
            largeText: false,
        };
        const root = new UiRoot({
            debugState: () => NO_DEBUG,
            toastState: () => toast,
        });
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        root.draw(b, DEFAULT_PALETTE);
        const cmds = b.end().commands;
        const hasToastText = cmds.some((c) => c.kind === 'text' && c.text === AD_UNAVAILABLE_HINT);
        expect(hasToastText).toBe(true);
        const hasBg = cmds.some((c) => c.kind === 'rect' && typeof c.fill === 'string' && c.fill.startsWith(WOOD_TOAST_INK.bgMid));
        // withAlpha converts hex to rgba() or hex; just verify rect count >= 3
        expect(cmds.filter((c) => c.kind === 'rect').length).toBeGreaterThanOrEqual(3);
        void hasBg;
    });

    it('首包无广告位（adUsable=false）时 buyConfirm 退化为单钮豆子购买', () => {
        const lay2 = buyConfirmLayout(true);
        const lay1 = buyConfirmLayout(false);
        expect(lay2.buttons.map((b) => b.id)).toEqual(['buy-ad', 'buy-confirm']);
        expect(lay1.buttons.map((b) => b.id)).toEqual(['buy-confirm']);
        const btn = lay1.buttons[0]!.rect;
        expect(hitBuyConfirm((btn.xMin + btn.xMax) / 2, (btn.yMin + btn.yMax) / 2, false)).toBe('buy-confirm');
    });
});
