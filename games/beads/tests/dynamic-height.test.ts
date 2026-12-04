/**
 * 动态设计高（`dynamicHeight`，宽恒 750、高 = max(1334, 750×屏高/屏宽)）下的对局页适配（P1 / A1–A3）。
 *
 * 钉三件事：① `snap.hudDy` = 实际设计高 − 1334（此前全仓无赋值、恒 0 ⇒ HUD 浮在屏下 290px）；
 * ② 齿轮热区与 HUD 绘制同源上移（图 ≠ 热区 = 点不动设置）；③ 全屏图元（scrim）铺满真实屏高。
 * 基准档（1334）零变化由既有套件（封箱快照等）守。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, Viewport } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, GEAR_HIT_SIZE, HUD_BAND, SAFE_EDGE_MARGIN } from '../src/config/tuning.js';
import { setLiveDesignHeight } from '../src/config/tuning/layout.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { renderPlayFrame, renderPlayPage, renderPlayPanel } from '../src/ui/play-binding.js';
import { UiRoot } from '../src/ui/ui-root.js';
import { PhaseRouteBinder } from '../src/ui/phase-route-binder.js';

/** iPhone X 级 375×812 ⇒ 设计高 round(750×812/375) = 1624。 */
const TALL_H = 1624;
const DY = TALL_H - 1334;

function tallHarness(key: string): Harness {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key });
    const vp = new Viewport(750, 1334, true);
    vp.resize(375, 812);
    (h.services as { viewport: Viewport }).viewport = vp;
    return h;
}

function frame(h: Harness): ReturnType<RenderModelBuilder['end']> {
    const b = new RenderModelBuilder(DESIGN_W, h.services.viewport.designHeight);
    b.begin();
    buildBeadsFrame(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return b.end();
}

describe('对局页 · 动态设计高', () => {
    it('视口前提：高屏设计高 = 1624', () => {
        expect(tallHarness('wxgame.beads.test.dh-pre').services.viewport.designHeight).toBe(TALL_H);
    });

    it('hudDy = 实际设计高 − 1334（基准档为 0）', () => {
        const base = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.dh-base' });
        renderPlayFrame(base.game, new RenderModelBuilder(DESIGN_W, 1334));
        expect(base.game.snapshot.hudDy).toBe(0);

        const h = tallHarness('wxgame.beads.test.dh-dy');
        renderPlayFrame(h.game, new RenderModelBuilder(DESIGN_W, TALL_H));
        expect(h.game.snapshot.hudDy).toBe(DY);
    });

    it('齿轮热区随 HUD 上移：新位置可点，旧位置不再响应', () => {
        const old = tallHarness('wxgame.beads.test.dh-gear-old');
        old.advance(1 / 60);
        const oldY = (HUD_BAND.yMin + HUD_BAND.yMax) / 2;
        old.game.tapDesign(GEAR_HIT_SIZE / 2, oldY);
        expect(old.game.phase).not.toBe('paused');

        const moved = tallHarness('wxgame.beads.test.dh-gear-new');
        moved.advance(1 / 60);
        moved.game.tapDesign(GEAR_HIT_SIZE / 2, oldY + DY);
        expect(moved.game.phase).toBe('paused');
    });

    // `[WXG-T-1170]` pause 遮罩上收路由注入（`{pause}:scrim` 平级前置容器，T-1097 判例）
    // ⇒ 铺满判据走 UiRoot 真装配链：注入腿用 `liveDesignHeight()`（逐机实际屏高）。
    it('暂停遮罩铺满真实屏高（不是 1334）', () => {
        const h = tallHarness('wxgame.beads.test.dh-scrim');
        h.advance(1 / 60);
        h.game.tapDesign(GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2 + DY);
        h.advance(1);
        expect(h.game.snapshot.panelVisible).toBe(true);
        setLiveDesignHeight(TALL_H);
        try {
            const root = new UiRoot({
                debugState: () => ({ enabled: false, frameMs: 0, drawMs: 0, paintCalls: 0, commands: 0, tickMs: 0, engineDrawMs: 0, idleMs: 0, breakdown: { vectorMs: 0, blitMs: 0, textMs: 0, scopeMs: 0, vectorCalls: 0, blitCalls: 0, textCalls: 0 }, phase: 'paused', level: '', detail: '', expanded: false, debugFlags: 0 }),
            });
            const binder = new PhaseRouteBinder(root.nav, {
                menu: () => {},
                play: (b) => renderPlayPage(h.game, b),
                replay: () => {},
                modal: () => {},
                panel: (b, name) => renderPlayPanel(h.game, b, name),
                panelTap: () => true,
            }, 'play');
            binder.syncPhase('paused', 'normal');
            const b = new RenderModelBuilder(DESIGN_W, TALL_H);
            b.begin();
            root.draw(b, DEFAULT_PALETTE);
            const rects = b.end().commands.filter((c) => c.kind === 'rect' && c.x === 0 && c.y === 0 && c.w === DESIGN_W);
            expect(rects.some((c) => c.kind === 'rect' && c.h === TALL_H)).toBe(true);
        } finally {
            setLiveDesignHeight(DESIGN_H);
        }
    });

    // `[WXG-T-295 续]` 胶囊避让：真机胶囊值不可在 node 平台复现 ⇒ 白盒钉公式与热区同源。
    it('小游戏胶囊：hudDy 再减胶囊避让量，齿轮随 HUD 下移', () => {
        const BT = 171;
        const h = tallHarness('wxgame.beads.test.dh-cap');
        (h.game as unknown as { _capsuleBottom: number })._capsuleBottom = BT;
        renderPlayFrame(h.game, new RenderModelBuilder(DESIGN_W, TALL_H));
        expect(h.game.snapshot.hudDy).toBe(DY - BT);

        h.advance(1 / 60);
        const mid = (HUD_BAND.yMin + HUD_BAND.yMax) / 2;
        h.game.tapDesign(GEAR_HIT_SIZE / 2, mid + DY); // 旧「贴屏顶」位置：已出热区
        expect(h.game.phase).not.toBe('paused');
        h.game.tapDesign(GEAR_HIT_SIZE / 2, mid + DY - BT); // 避让后位置：可点
        expect(h.game.phase).toBe('paused');
    });

    it('debugGuides：对局页画三条标定线（与主菜单同口径）', () => {
        const BT = 171;
        const ST = 88;
        const SB = 68;
        const h = tallHarness('wxgame.beads.test.dh-guides');
        const priv = h.game as unknown as { _capsuleBottom: number; _safeTop: number; _safeBottom: number };
        priv._capsuleBottom = BT;
        priv._safeTop = ST;
        priv._safeBottom = SB;
        h.game.setDebugGuides(true);
        const lines = frame(h).commands.filter((c) => c.kind === 'line' && c.x1 === 0 && c.x2 === DESIGN_W);
        const ys = lines.map((c) => (c as unknown as { y1: number }).y1);
        expect(ys).toContain(TALL_H - ST);
        expect(ys).toContain(TALL_H - (BT - SAFE_EDGE_MARGIN));
        expect(ys).toContain(SB);
    });
});
