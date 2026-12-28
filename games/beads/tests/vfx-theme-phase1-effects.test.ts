/**
 * `[WXG-T-1447 / WXG-T-1459]` 装扮馆光效主题（`VfxTheme`）一期双主题验收单测。
 *
 * 覆盖 M3 收敛后契约：
 * - 一期收敛为 2 套 GPU 光效主题（`classic` / `window-sakura`），色板与 `impactStyle` / `tagline` 明确区分；
 * - 2D 回退通道下 `classic` 零漂移，`reduceMotion=true` 保持简洁无多余散射；
 * - `drawSweep` / `drawTimeBonusFlies` / `drawFinaleFireworks` / `drawVfxThemeTrayRaw` 接通 `window-sakura` 主题色与樱瓣微标；
 * - 装扮馆确认页 `tagline`、买断/穿戴音效与成功 Toast；余额不足保留弹窗且 `toast` 容器置顶。
 */
import { describe, expect, it } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    RenderModelBuilder,
    Viewport,
    createRng,
    type DrawCommand,
    type EventMap,
    type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { CRAFT_STAMPS } from '../src/config/tuning/daily-challenge.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { VFX_THEME_PRICES_COINS } from '../src/config/tuning/menu-shop-cat.js';
import { WALL_ROWS } from '../src/config/tuning/menu-wall.js';
import {
    DEFAULT_VFX_THEME_ID,
    registeredVfxThemes,
    vfxThemeById,
} from '../src/config/vfx-themes.js';
import { DEFAULT_BEAD_STYLE_ID } from '../src/config/bead-styles/registry.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { drawSweep } from '../src/view/play-page/draw-powerup-band.js';
import { drawTimeBonusFlies } from '../src/view/play-page/draw-combo-vfx.js';
import { drawFinaleFireworks } from '../src/view/scene-vfx/finale-and-confetti.js';
import { drawVfxThemeTrayRaw } from '../src/view/skins-content/theme-cards.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import type { SkinConfirmMode, SkinsTabKind } from '../src/view/meta-types.js';
import type { ModalFrameGeometry } from '../src/view/modal-frame.js';

const NOW = 1796524800000;
const SAVE_KEY = 'test.vfx-phase1.save';
const META_KEY = 'test.vfx-phase1.meta';
const ALL_STAMP_IDS = CRAFT_STAMPS.map((s) => s.id);
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

type Snap = Parameters<typeof drawPlayPage>[1];
type CircleCmd = Extract<DrawCommand, { kind: 'circle' }>;
type PolyCmd = Extract<DrawCommand, { kind: 'polygon' }>;

function prefixOf(hex: string): string {
    return withAlpha(hex, 0).slice(0, -2);
}

let cachedSnap: Snap | null = null;
function baseSnap(): Snap {
    if (cachedSnap === null) {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t1447-base',
        });
        const grid = h.game.grid;
        for (let r = 0; r < grid.rows; r += 1) {
            for (let c = 0; c < grid.cols; c += 1) {
                const cell = grid.cell(r, c)!;
                if (!cell.void && cell.state === 'empty') grid.fill(r, c);
            }
        }
        cachedSnap = { ...h.game.snapshot };
    }
    return cachedSnap;
}

function quietSnap(over: Partial<Snap>): Snap {
    return {
        ...baseSnap(),
        trayCanExpand: false,
        reduceMotion: false,
        debugFlags: 0,
        panoramaMode: 0,
        urgentVisual: false,
        hourglassFreezeRemainingSec: 0,
        flowComboTier: 0,
        flowComboWindowRatio: 0,
        comboVfxKind: '',
        comboVfxProgress: 0,
        comboVfxRow: -1,
        comboVfxCol: -1,
        comboPulseProgress: 0,
        comboPulseRow: -1,
        comboPulseCol: -1,
        comboPulseTier: 0,
        impactCount: 0,
        colorWaveProgress: 0,
        waveProgress: 0,
        ironFused: false,
        ...over,
    };
}

function renderPlay(snap: Snap): readonly DrawCommand[] {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
    return b.end().commands;
}

function circlesOf(cmds: readonly DrawCommand[]): CircleCmd[] {
    return cmds.filter((c): c is CircleCmd => c.kind === 'circle');
}

function polysOf(cmds: readonly DrawCommand[]): PolyCmd[] {
    return cmds.filter((c): c is PolyCmd => c.kind === 'polygon');
}

function textsOf(cmds: readonly DrawCommand[]): string[] {
    return cmds
        .filter((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text')
        .map((c) => c.text);
}

interface ShellRig {
    readonly shell: BeadsShell;
    readonly audio: NullAudioBackend;
    readonly audioScheduler: AudioScheduler;
}

function createRig(coins: number, ownedVfxThemeIds: string[] = [DEFAULT_VFX_THEME_ID]): ShellRig {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const audio = new NullAudioBackend();
    const audioScheduler = new AudioScheduler(audio);
    const services: GameServices = {
        events: new EventBus<EventMap>(),
        input: new InputManager(),
        audio: audioScheduler,
        storage,
        rng: createRng('vfx-theme-phase1-test'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    storage.set(SAVE_KEY, JSON.stringify(defaultBeadsSave()));
    storage.set(META_KEY, JSON.stringify({
        ...defaultBeadsMeta(),
        unlockedStampIds: ALL_STAMP_IDS,
        stampCraftsmanTierGranted: true,
        stampDiscountTickets: 0,
        coins,
        ownedVfxThemeIds,
    }));
    const shell = createBeadsShell({
        clock: () => NOW,
        metaKey: META_KEY,
        play: { saveKey: SAVE_KEY },
        initialScreen: 'menu',
    });
    shell.init(services);
    return { shell, audio, audioScheduler };
}

function tapButton(
    shell: BeadsShell,
    overlay: MetaOverlay,
    id: MetaAction,
    slot?: number,
    mode: SkinConfirmMode = 'buy',
    tab: SkinsTabKind = 'bead-style',
    page = 0,
): boolean {
    const btn = metaLayout(overlay, WALL_ROWS, shell.menuAnchors, true, mode, tab, page).buttons.find(
        (b) => b.id === id && (slot === undefined || b.slot === slot),
    );
    if (!btn) throw new Error(`button not found: ${overlay}/${id}/${slot ?? ''}`);
    return shell.tapMeta(btn.box.x + btn.box.w / 2, btn.box.y + btn.box.h / 2);
}

function buildFrame(shell: BeadsShell, dt: number): { cmds: readonly DrawCommand[]; scopes: string[] } {
    shell.update(dt);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    shell.buildRenderModel(b);
    const model = b.end();
    const scopes: string[] = [];
    for (const c of model.commands) {
        if (c.kind === 'container') scopes.push(c.id);
    }
    return { cmds: model.commands, scopes };
}

describe('WXG-T-1447 / WXG-T-1459 光效主题一期 —— 双主题元数据与区分度', () => {
    it('2 套一期 GPU 主题色板与 impactStyle / tagline 两两不重复', () => {
        const themes = registeredVfxThemes();
        expect(themes).toHaveLength(2);
        expect(themes.map((t) => t.id)).toEqual(['classic', 'window-sakura']);
        expect(new Set(themes.map((t) => t.impactStyle)).size).toBe(2);
        expect(new Set(themes.map((t) => t.trayOuterFrame)).size).toBe(2);
        expect(new Set(themes.map((t) => t.vfxAccent)).size).toBe(2);
        expect(new Set(themes.map((t) => t.vfxGlow)).size).toBe(2);
        expect(themes.every((t) => t.tagline.length > 0)).toBe(true);
    });
});

describe('WXG-T-1447 / WXG-T-1459 光效主题一期 —— 2D 回退落子冲击与降级', () => {
    const impactOver: Partial<Snap> = {
        beadStyle: 'facet-4',
        impactCount: 1,
        impactRows: [1],
        impactCols: [1],
        impactColors: [1],
        impactProgress: [0.5],
        impactTiers: [1],
    };

    it('classic 零漂移；unknown 与已下线主题无损回退 classic；非经典 2D 回退使用主题色轻环', () => {
        const sakura = vfxThemeById('window-sakura')!;
        const classicBase = renderPlay(quietSnap({ ...impactOver, vfxThemeId: 'classic' }));
        const unknownFallback = renderPlay(quietSnap({ ...impactOver, vfxThemeId: 'unknown-theme' }));
        expect(JSON.stringify(unknownFallback)).toBe(JSON.stringify(classicBase));

        const sakura2d = renderPlay(quietSnap({ ...impactOver, vfxThemeId: sakura.id }));
        expect(circlesOf(sakura2d).filter((c) => c.stroke?.startsWith(prefixOf(sakura.vfxAccent)))).toHaveLength(1);

        const sakuraRm = renderPlay(quietSnap({ ...impactOver, vfxThemeId: sakura.id, reduceMotion: true }));
        expect(circlesOf(sakuraRm).filter((c) => c.stroke?.startsWith(prefixOf(sakura.vfxAccent)))).toHaveLength(0);
        expect(polysOf(sakuraRm).filter((p) => p.fill?.startsWith(prefixOf(sakura.vfxAccent)))).toHaveLength(0);
    });
});

describe('WXG-T-1447 / WXG-T-1459 光效主题一期 —— 局内高潮链路与卡片微标', () => {
    it('drawSweep / drawTimeBonusFlies / drawFinaleFireworks 接通 window-sakura 主题色', () => {
        const sakura = vfxThemeById('window-sakura')!;
        const classic = vfxThemeById('classic')!;
        const ironSnap = quietSnap({ powerupFxKind: 'windowRestore', powerupFxProgress: 0.4, powerupIronRow: 0, powerupIronCol: 0, powerupIronRows: 2, powerupIronCols: 2 });
        const b1 = new RenderModelBuilder(DESIGN_W, DESIGN_H); b1.begin(); drawSweep(b1, ironSnap, sakura);
        const sweepCmds = b1.end().commands;
        expect(sweepCmds.some((c) => (c.kind === 'rect' || c.kind === 'polygon') && ((c.stroke?.startsWith(prefixOf(sakura.vfxAccent)) ?? false) || (c.fill?.startsWith(prefixOf(sakura.vfxGlow)) ?? false)))).toBe(true);
        const b1c = new RenderModelBuilder(DESIGN_W, DESIGN_H); b1c.begin(); drawSweep(b1c, ironSnap, classic);
        expect(b1c.end().commands.some((c) => (c.kind === 'rect' || c.kind === 'polygon') && ((c.stroke?.startsWith(prefixOf(sakura.vfxAccent)) ?? false) || (c.fill?.startsWith(prefixOf(sakura.vfxGlow)) ?? false)))).toBe(false);

        const b2 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b2.begin();
        drawTimeBonusFlies(b2, quietSnap({
            timeFlyCount: 1,
            timeFlySeconds: [5],
            timeFlyReason: [1],
            timeFlyRows: [1],
            timeFlyCols: [1],
            timeFlyProgress: [0.5],
        }), sakura);
        const flyCmds = b2.end().commands;
        expect(flyCmds.some((c) => c.kind === 'rect' && (c.stroke?.startsWith(prefixOf(sakura.vfxGlow)) || c.fill?.startsWith(prefixOf(sakura.vfxAccent))))).toBe(true);

        const fwSnap = quietSnap({ confettiProgress: 0.35 });
        const b3 = new RenderModelBuilder(DESIGN_W, DESIGN_H); b3.begin(); drawFinaleFireworks(b3, fwSnap, sakura);
        const fwCmds = b3.end().commands;
        const b3c = new RenderModelBuilder(DESIGN_W, DESIGN_H); b3c.begin(); drawFinaleFireworks(b3c, fwSnap, classic);
        const fwClassicCmds = b3c.end().commands;
        const fillSet = (cs: readonly DrawCommand[]) => new Set(cs.filter((c): c is Extract<DrawCommand, { kind: 'polygon' | 'circle' }> => (c.kind === 'polygon' || c.kind === 'circle') && c.fill !== undefined).map((c) => c.fill!));
        const sakuraFills = fillSet(fwCmds), classicFills = fillSet(fwClassicCmds);
        expect(sakuraFills.size).toBeGreaterThan(0);
        expect([...sakuraFills].some((f) => !classicFills.has(f))).toBe(true);
    });

    it('drawVfxThemeTrayRaw 右上角按 impactStyle 输出经典星标与樱花瓣微标', () => {
        const renderTray = (id: string) => {
            const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            b.begin();
            drawVfxThemeTrayRaw(b, 100, 100, 180, 120, vfxThemeById(id)!, DEFAULT_BEAD_STYLE_ID, 24, IDENTITY_GEO);
            return b.end().commands;
        };
        const classicCmds = renderTray('classic');
        const sakuraCmds = renderTray('window-sakura');

        expect(polysOf(classicCmds).some((p) => p.fill === vfxThemeById('classic')!.vfxAccent)).toBe(true);
        expect(polysOf(sakuraCmds).some((p) => p.fill === vfxThemeById('window-sakura')!.vfxAccent)).toBe(true);
    });
});

describe('WXG-T-1447 / WXG-T-1459 光效主题一期 —— 装扮馆反馈与余额不足 Toast 置顶', () => {
    it('确认页展示 tagline，买断与切换均播放音效并弹对应 Toast', () => {
        const sakura = vfxThemeById('window-sakura')!;
        const r = createRig(1000, [DEFAULT_VFX_THEME_ID]);
        expect(tapButton(r.shell, 'none', 'open-skins')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);

        const confirmTexts = textsOf(buildFrame(r.shell, 0.25).cmds);
        expect(confirmTexts).toContain(sakura.tagline);

        r.audio.played.length = 0;
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(true);
        const buyToastTexts = textsOf(buildFrame(r.shell, 0.25).cmds);
        r.audioScheduler.flush(1);
        expect(buyToastTexts).toContain(`已解锁并穿戴：${sakura.label}`);
        expect(r.audio.played.length).toBeGreaterThan(0);

        r.audio.played.length = 0;
        expect(tapButton(r.shell, 'skins', 'skin-tap', 0, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'equip', 'vfx-tray')).toBe(true);
        const equipToastTexts = textsOf(buildFrame(r.shell, 0.25).cmds);
        r.audioScheduler.flush(2);
        expect(r.audio.played.length).toBeGreaterThan(0);
        expect(equipToastTexts).toContain('已切换：经典原木');
        r.shell.dispose();
    });

    it('豆子不足点击确认购买：skin-confirm 保留且 toast 容器排在弹窗上方显示差额', () => {
        const price = VFX_THEME_PRICES_COINS['window-sakura']!;
        const r = createRig(price - 10);
        expect(tapButton(r.shell, 'none', 'open-skins')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');

        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(false);
        expect(r.shell.overlay).toBe('skin-confirm');

        const { cmds, scopes } = buildFrame(r.shell, 0.2);
        const modalIdx = scopes.indexOf('skin-confirm');
        const toastIdx = scopes.indexOf('toast');
        expect(modalIdx).toBeGreaterThanOrEqual(0);
        expect(toastIdx, 'toast 容器必须排在 skin-confirm 容器之后').toBeGreaterThan(modalIdx);
        expect(textsOf(cmds)).toContain('豆子不足，还差 10 豆');
        r.shell.dispose();
    });
});
