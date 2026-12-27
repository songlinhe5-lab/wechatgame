/**
 * `[WXG-T-1447 · beads-vfx-theme-phase1]` 装扮馆光效主题（`VfxTheme`）一期可感升级聚焦单测。
 *
 * 覆盖 spec §6：
 * - 5 套主题元数据（tagline / impactStyle / colorWaveBurst / finaleTintRatio）与暖木原韵去撞色；
 * - 4 种 `impactStyle` 落子冲击指令形态差异 + `classic` 零漂移 + `reduceMotion` 单环退化；
 * - `colorWaveBurst` `maxMs` / `starCount` 驱动（`> maxMs` 立即 0 命令）；
 * - `drawSweep` / `drawTimeBonusFlies` / `drawFinaleFireworks` / 烫熨拍 4 主题染色接通；
 * - `drawVfxThemeTrayRaw` 卡片右上按 `impactStyle` 绘制专属微标；
 * - 装扮馆统一「光效」文案、确认页 `tagline`、购买/穿戴音效与成功 Toast；
 * - 余额不足点击 `skin-confirm-ok` 保留弹窗且 `toast` 容器绘制在 `skin-confirm` 上方。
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
import { COLOR_WAVE_SWEEP_MS, IRON_FINALE_MS, IRON_STAGE4_START_MS } from '../src/config/tuning/motion-wave.js';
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

describe('WXG-T-1447 光效主题一期 —— 五通道元数据与去撞色', () => {
    it('5 套主题色板与 impactStyle / tagline 两两不重复，暖木原韵与经典原木分离', () => {
        const themes = registeredVfxThemes();
        expect(themes).toHaveLength(5);
        expect(new Set(themes.map((t) => t.impactStyle)).size).toBe(5);
        expect(new Set(themes.map((t) => t.trayOuterFrame)).size).toBe(5);
        expect(new Set(themes.map((t) => t.vfxAccent)).size).toBe(5);
        expect(new Set(themes.map((t) => t.vfxGlow)).size).toBe(5);
        expect(themes.every((t) => t.tagline.length > 0)).toBe(true);

        const classic = vfxThemeById('classic')!;
        const warm = vfxThemeById('warm-wood-origin')!;
        expect(warm.trayOuterFrame).not.toBe(classic.trayOuterFrame);
        expect(warm.vfxAccent).not.toBe(classic.vfxAccent);
        expect(warm.trayOuterFrame).toBe('#A85A34');
        expect(warm.vfxAccent).toBe('#E8A068');
    });
});

describe('WXG-T-1447 光效主题一期 —— 落子冲击形态与降级', () => {
    const impactOver: Partial<Snap> = {
        beadStyle: 'facet-4',
        impactCount: 1,
        impactRows: [1],
        impactCols: [1],
        impactColors: [1],
        impactProgress: [0.5],
        impactTiers: [1],
    };

    it('4 种非经典 impactStyle 产生可区分图元（双暖环 / 4 樱花瓣 / 双水波 / 四角星芒）', () => {
        const warm = vfxThemeById('warm-wood-origin')!;
        const sakura = vfxThemeById('window-sakura')!;
        const celadon = vfxThemeById('celadon-ripple')!;
        const gold = vfxThemeById('gold-stardust')!;

        const warmCmds = renderPlay(quietSnap({ ...impactOver, vfxThemeId: warm.id }));
        expect(circlesOf(warmCmds).filter((c) => c.stroke?.startsWith(prefixOf(warm.vfxAccent)))).toHaveLength(1);
        expect(circlesOf(warmCmds).filter((c) => c.stroke?.startsWith(prefixOf(warm.vfxGlow)))).toHaveLength(1);
        expect(circlesOf(warmCmds).filter((c) => c.fill?.startsWith(prefixOf(warm.vfxSecondary)))).toHaveLength(2);
        expect(circlesOf(warmCmds).filter((c) => c.fill?.startsWith(prefixOf(warm.vfxGlow)))).toHaveLength(2);

        const sakuraCmds = renderPlay(quietSnap({ ...impactOver, vfxThemeId: sakura.id }));
        expect(polysOf(sakuraCmds).filter((p) => p.fill?.startsWith(prefixOf(sakura.vfxAccent)))).toHaveLength(2);
        expect(polysOf(sakuraCmds).filter((p) => p.fill?.startsWith(prefixOf(sakura.vfxGlow)))).toHaveLength(2);

        const celadonCmds = renderPlay(quietSnap({ ...impactOver, vfxThemeId: celadon.id }));
        expect(circlesOf(celadonCmds).filter((c) => c.stroke?.startsWith(prefixOf(celadon.vfxAccent)))).toHaveLength(1);
        expect(circlesOf(celadonCmds).filter((c) => c.stroke?.startsWith(prefixOf(celadon.vfxGlow)))).toHaveLength(1);
        expect(circlesOf(celadonCmds).filter((c) => c.fill?.startsWith(prefixOf(celadon.vfxGlow)))).toHaveLength(3);

        const goldCmds = renderPlay(quietSnap({ ...impactOver, vfxThemeId: gold.id }));
        expect(polysOf(goldCmds).filter((p) => p.fill?.startsWith(prefixOf(gold.vfxGlow)))).toHaveLength(1);
        expect(circlesOf(goldCmds).filter((c) => c.fill?.startsWith(prefixOf(gold.vfxAccent)) || c.fill?.startsWith(prefixOf(gold.vfxGlow))).length).toBeGreaterThan(0);
    });

    it('classic 零漂移；reduceMotion=true 时非经典退化为单层轻柔和光环，零散射多边形', () => {
        const sakura = vfxThemeById('window-sakura')!;
        const classicBase = renderPlay(quietSnap({ ...impactOver, vfxThemeId: 'classic' }));
        const unknownFallback = renderPlay(quietSnap({ ...impactOver, vfxThemeId: 'unknown-theme' }));
        expect(JSON.stringify(unknownFallback)).toBe(JSON.stringify(classicBase));

        const sakuraRm = renderPlay(quietSnap({ ...impactOver, vfxThemeId: sakura.id, reduceMotion: true }));
        expect(circlesOf(sakuraRm).filter((c) => c.stroke?.startsWith(prefixOf(sakura.vfxAccent)))).toHaveLength(1);
        expect(polysOf(sakuraRm).filter((p) => p.fill?.startsWith(prefixOf(sakura.vfxAccent)))).toHaveLength(0);
        expect(polysOf(sakuraRm).filter((p) => p.fill?.startsWith(prefixOf(sakura.vfxGlow)))).toHaveLength(0);
        const gold = vfxThemeById('gold-stardust')!;
        const goldRm = renderPlay(quietSnap({ ...impactOver, vfxThemeId: gold.id, reduceMotion: true }));
        expect(circlesOf(goldRm).filter((c) => c.stroke?.startsWith(prefixOf(gold.vfxAccent)))).toHaveLength(1);
        expect(polysOf(goldRm).filter((p) => p.fill?.startsWith(prefixOf(gold.vfxGlow)) || p.fill?.startsWith(prefixOf(gold.vfxAccent)))).toHaveLength(0);
    });

    it('colorWaveBurst 按 maxMs/starCount 门控：<= maxMs 输出星芒，> maxMs 立即 0 命令', () => {
        const gold = vfxThemeById('gold-stardust')!;
        const pIn = (gold.colorWaveBurst.maxMs * 0.5) / COLOR_WAVE_SWEEP_MS;
        const pOut = (gold.colorWaveBurst.maxMs + 60) / COLOR_WAVE_SWEEP_MS;

        const inCmds = renderPlay(quietSnap({ vfxThemeId: gold.id, colorCueMode: 'pulse', colorWaveProgress: pIn }));
        expect(polysOf(inCmds).filter((p) => p.fill?.startsWith(prefixOf(gold.vfxAccent))).length).toBeGreaterThan(0);

        const outCmds = renderPlay(quietSnap({ vfxThemeId: gold.id, colorCueMode: 'pulse', colorWaveProgress: pOut }));
        expect(polysOf(outCmds).filter((p) => p.fill?.startsWith(prefixOf(gold.vfxAccent)))).toHaveLength(0);
    });
});

describe('WXG-T-1447 光效主题一期 —— 局内高潮链路与卡片微标', () => {
    it('drawSweep / drawTimeBonusFlies / drawFinaleFireworks / 烫熨拍 4 均接通非经典主题色', () => {
        const celadon = vfxThemeById('celadon-ripple')!;
        const classic = vfxThemeById('classic')!;
        const ironSnap = quietSnap({ powerupFxKind: 'windowRestore', powerupFxProgress: 0.4, powerupIronRow: 0, powerupIronCol: 0, powerupIronRows: 2, powerupIronCols: 2 });
        const b1 = new RenderModelBuilder(DESIGN_W, DESIGN_H); b1.begin(); drawSweep(b1, ironSnap, celadon);
        const sweepCmds = b1.end().commands;
        expect(sweepCmds.some((c) => (c.kind === 'rect' || c.kind === 'polygon') && ((c.stroke?.startsWith(prefixOf(celadon.vfxAccent)) ?? false) || (c.fill?.startsWith(prefixOf(celadon.vfxGlow)) ?? false)))).toBe(true);
        const b1c = new RenderModelBuilder(DESIGN_W, DESIGN_H); b1c.begin(); drawSweep(b1c, ironSnap, classic);
        expect(b1c.end().commands.some((c) => (c.kind === 'rect' || c.kind === 'polygon') && ((c.stroke?.startsWith(prefixOf(celadon.vfxAccent)) ?? false) || (c.fill?.startsWith(prefixOf(celadon.vfxGlow)) ?? false)))).toBe(false);

        const b2 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b2.begin();
        drawTimeBonusFlies(b2, quietSnap({
            timeFlyCount: 1,
            timeFlySeconds: [5],
            timeFlyReason: [1],
            timeFlyRows: [1],
            timeFlyCols: [1],
            timeFlyProgress: [0.5],
        }), celadon);
        const flyCmds = b2.end().commands;
        expect(flyCmds.some((c) => c.kind === 'rect' && (c.stroke?.startsWith(prefixOf(celadon.vfxGlow)) || c.fill?.startsWith(prefixOf(celadon.vfxAccent))))).toBe(true);

        const fwSnap = quietSnap({ confettiProgress: 0.35 });
        const b3 = new RenderModelBuilder(DESIGN_W, DESIGN_H); b3.begin(); drawFinaleFireworks(b3, fwSnap, celadon);
        const fwCmds = b3.end().commands;
        const b3c = new RenderModelBuilder(DESIGN_W, DESIGN_H); b3c.begin(); drawFinaleFireworks(b3c, fwSnap, classic);
        const fwClassicCmds = b3c.end().commands;
        const fillSet = (cs: readonly DrawCommand[]) => new Set(cs.filter((c): c is Extract<DrawCommand, { kind: 'polygon' | 'circle' }> => (c.kind === 'polygon' || c.kind === 'circle') && c.fill !== undefined).map((c) => c.fill!));
        const celadonFills = fillSet(fwCmds), classicFills = fillSet(fwClassicCmds);
        expect(celadonFills.size).toBeGreaterThan(0);
        expect([...celadonFills].some((f) => !classicFills.has(f))).toBe(true);

        const p4 = (IRON_STAGE4_START_MS + 135) / IRON_FINALE_MS;
        const ironCmds = renderPlay(quietSnap({ vfxThemeId: celadon.id, waveProgress: p4, ironFused: true }));
        expect(polysOf(ironCmds).filter((p) => p.fill?.startsWith(prefixOf(celadon.vfxAccent))).length).toBeGreaterThan(0);
    });

    it('drawVfxThemeTrayRaw 右上角按 impactStyle 输出对应微标', () => {
        const renderTray = (id: string) => {
            const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            b.begin();
            drawVfxThemeTrayRaw(b, 100, 100, 180, 120, vfxThemeById(id)!, DEFAULT_BEAD_STYLE_ID, 24, IDENTITY_GEO);
            return b.end().commands;
        };
        const warmCmds = renderTray('warm-wood-origin');
        const sakuraCmds = renderTray('window-sakura');
        const celadonCmds = renderTray('celadon-ripple');
        const goldCmds = renderTray('gold-stardust');

        expect(polysOf(sakuraCmds).some((p) => p.fill === vfxThemeById('window-sakura')!.vfxAccent)).toBe(true);
        expect(polysOf(goldCmds).some((p) => p.fill === vfxThemeById('gold-stardust')!.vfxAccent)).toBe(true);
        expect(circlesOf(warmCmds).some((c) => c.fill === vfxThemeById('warm-wood-origin')!.vfxAccent)).toBe(true);
        expect(circlesOf(celadonCmds).some((c) => c.stroke?.startsWith(prefixOf(vfxThemeById('celadon-ripple')!.vfxAccent)))).toBe(true);
    });
});

describe('WXG-T-1447 光效主题一期 —— 装扮馆反馈与余额不足 Toast 置顶', () => {
    it('确认页展示 tagline，买断与切换均播放音效并弹对应 Toast', () => {
        const warm = vfxThemeById('warm-wood-origin')!;
        const r = createRig(1000, [DEFAULT_VFX_THEME_ID, 'window-sakura']);
        expect(tapButton(r.shell, 'none', 'open-skins')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);

        const confirmTexts = textsOf(buildFrame(r.shell, 0.25).cmds);
        expect(confirmTexts).toContain(warm.tagline);

        r.audio.played.length = 0;
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(true);
        const buyToastTexts = textsOf(buildFrame(r.shell, 0.25).cmds);
        r.audioScheduler.flush(1);
        expect(buyToastTexts).toContain(`已解锁并穿戴：${warm.label}`);
        expect(r.audio.played.length).toBeGreaterThan(0);

        r.audio.played.length = 0;
        expect(tapButton(r.shell, 'skins', 'skin-tap', 2, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'equip', 'vfx-tray')).toBe(true);
        const equipToastTexts = textsOf(buildFrame(r.shell, 0.25).cmds);
        r.audioScheduler.flush(2);
        expect(r.audio.played.length).toBeGreaterThan(0);
        expect(equipToastTexts).toContain('已切换：晴窗樱落');
        r.shell.dispose();
    });

    it('豆子不足点击确认购买：skin-confirm 保留且 toast 容器排在弹窗上方显示差额', () => {
        const price = VFX_THEME_PRICES_COINS['warm-wood-origin']!;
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
