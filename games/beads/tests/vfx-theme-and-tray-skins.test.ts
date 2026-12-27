/**
 * `[WXG-T-1357 · beads-v4-vfx-theme-and-tray-skins]` Wave 4 · 程序化 `VfxTheme` 光效主题与
 * 托盘皮肤 + S12 良工 9 折券转项验收（spec §4 S1–S7 + 静态门）。
 *
 * 覆盖：
 * - S1 色板 / 饱和度 / WCAG 对比度机械门 + 定价 350/500/700/900（总池 2450）；
 * - S2 默认经典态零漂移（`classic` 与未注册 id 回落命令流逐字节相等；同色非经典档证明分支生效）；
 * - S3 非默认 4 套程序化托盘皮肤（外框 / 高光条 / 内槽 / 槽环 `α 0.28`），0 PNG 托盘 blit，扩容 `panelH` 兼容；
 * - S4 `VfxTheme` 染色（impact / comboVfx particles / burst / fever / M2 / U1 盘缘优先级栈）与
 *      `gold-stardust` 专属 ≤300ms 星尘门（烫熨拍 4 与单色齐备光带前 300ms，`>300ms` / `reduceMotion` 均 0）；
 * - S5 装扮馆 3 页签、2 页 5 卡分页、`buy-vfx` 仅 2 钮、买断精确扣豆穿戴并写档 / 零余额 / equip / 重开复位；
 * - S6 S12 良工 9 折券：第 7 枚不发 / 第 8 枚原子发 1 张幂等 / 老档补发 / 三类装扮 9 折核销 / 0 券隐藏按原价 / 余额不足零扣；
 * - S7 存档降级与 CRDT 云合并（`SAVE_VERSION = 7`、`META_SAVE_VERSION = 3`、并集去重、`||`、LWW、钳 99）；
 * - 静态门：零裸 hex（去注释）、禁 `Math.random(` / `import 'cc'`、K-186 补间缩放同轴换算。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
    polygonVertices,
    type DrawCommand,
    type EventMap,
    type GameServices,
    type RenderModel,
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { SAVE_VERSION, defaultBeadsSave, normalizeSettings } from '../src/game/save-schema.js';
import { META_SAVE_VERSION, defaultBeadsMeta, normalizeBeadsMeta } from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { MetaState } from '../src/game/meta-state.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import type { SkinConfirmMode, SkinsTabKind } from '../src/view/meta-types.js';
import {
    BEAD_STYLE_PRICES_COINS,
    CRAFT_STAMPS,
    COLOR_WAVE_SWEEP_MS,
    DESIGN_H,
    DESIGN_W,
    IRON_FINALE_MS,
    IRON_STAGE4_START_MS,
    MENU_TEXTURES,
    SKIN_PRICES_COINS,
    STAMP_CRAFTSMAN_THRESHOLD,
    STAMP_DISCOUNT_RATE,
    STAMP_DISCOUNT_TICKET_MAX,
    TRAY_COLS,
    TRAY_SLOT,
    UI_CONTAINER,
    VFX_THEME_PRICES_COINS,
    WALL_ROWS,
    beadStyleLabel,
    discountedCosmeticPrice,
} from '../src/config/tuning.js';
import {
    DEFAULT_VFX_THEME,
    DEFAULT_VFX_THEME_ID,
    GOLD_STARDUST_FLASH_MAX_MS,
    VFX_THEME_MAX_ACCENT_SATURATION,
    VFX_THEME_MAX_WELL_SATURATION,
    VFX_THEME_MIN_INK_CONTRAST,
    isRegisteredVfxThemeId,
    registeredVfxThemeIds,
    registeredVfxThemes,
    vfxThemeById,
    vfxThemeLabel,
    type VfxTheme,
} from '../src/config/vfx-themes.js';
import { registeredSkins } from '../src/config/skins/registry.js';
import { DEFAULT_BEAD_STYLE_ID, skinHallStyleIds } from '../src/config/bead-styles/registry.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import {
    BEAD_HIGHLIGHT_HEX,
    DEFAULT_PALETTE,
    DEMO_BEAD_INKS,
    withAlpha,
} from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { drawWoodTripleTabs } from '../src/view/wood-controls.js';
import { drawVfxThemeCard } from '../src/view/skins-content.js';
import {
    skinCardBoxesFor,
    skins3TabBoxes,
    skinsTabBoxes,
    skinsTotalPages,
} from '../src/view/skins-geometry.js';
import { computeDialogLayout, dialogFrameGeometry, sampleDialogMotion } from '../src/view/dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../src/view/modal-frame.js';

const NOW = 1796524800000;
const SAVE_KEY = 'test.vfx-tray.save';
const META_KEY = 'test.vfx-tray.meta';

const ALL_STAMP_IDS = CRAFT_STAMPS.map((s) => s.id);

// ────────────────────────────────────────────────────────────── 公共辅助

function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
    if (!m) throw new Error(`非法 hex：${hex}`);
    const n = Number.parseInt(m[1] ?? '', 16);
    return {
        r: ((n >> 16) & 255) / 255,
        g: ((n >> 8) & 255) / 255,
        b: (n & 255) / 255,
    };
}

function hsvSV(hex: string): { s: number; v: number } {
    const { r, g, b } = hexToRgb(hex);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return { s: max === 0 ? 0 : (max - min) / max, v: max };
}

function relLuminance(hex: string): number {
    const { r, g, b } = hexToRgb(hex);
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function wcagContrast(a: string, b: string): number {
    const la = relLuminance(a);
    const lb = relLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function alphaOf(color: string): number {
    return Number(color.slice(color.lastIndexOf(',') + 1, -1));
}

function prefixOf(hex: string): string {
    return withAlpha(hex, 0).slice(0, -2);
}

function newStorage(): Storage {
    return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

// ────────────────────────────────────────────────────────────── 对局渲染辅助

type Snap = Parameters<typeof drawPlayPage>[1];
type Cmd = RenderModel['commands'][number];
type RectCmd = Extract<Cmd, { kind: 'rect' }>;
type CircleCmd = Extract<Cmd, { kind: 'circle' }>;
type PolyCmd = Extract<Cmd, { kind: 'polygon' }>;
type BlitCmd = Extract<Cmd, { kind: 'blit' }>;

function fillBoardInPlace(game: BeadsGame): void {
    const grid = game.grid;
    for (let r = 0; r < grid.rows; r += 1) {
        for (let c = 0; c < grid.cols; c += 1) {
            const cell = grid.cell(r, c)!;
            if (!cell.void && cell.state === 'empty') grid.fill(r, c);
        }
    }
}

let baseCache: Snap | null = null;

/** 共享基线快照（6×5 满盘，恒等相机，静态默认帧）。 */
function baseSnap(): Snap {
    if (baseCache === null) {
        const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.t1357-base' });
        fillBoardInPlace(h.game);
        baseCache = { ...h.game.snapshot };
    }
    return baseCache;
}

function render(snap: Snap): RenderModel {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
    return b.end();
}

function rectsOf(cmds: readonly DrawCommand[]): RectCmd[] {
    return cmds.filter((c): c is RectCmd => c.kind === 'rect');
}

function circlesOf(cmds: readonly DrawCommand[]): CircleCmd[] {
    return cmds.filter((c): c is CircleCmd => c.kind === 'circle');
}

function polygonsOf(cmds: readonly DrawCommand[]): PolyCmd[] {
    return cmds.filter((c): c is PolyCmd => c.kind === 'polygon');
}

function blitsOf(cmds: readonly DrawCommand[]): BlitCmd[] {
    return cmds.filter((c): c is BlitCmd => c.kind === 'blit');
}

function textsOf(cmds: readonly DrawCommand[]): string[] {
    return cmds
        .filter((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text')
        .map((c) => c.text);
}

/** 某 hex 是否以实色或 `withAlpha(hex, *)` 前缀出现在任一图元的 fill / stroke 中。 */
function colorUsed(cmds: readonly DrawCommand[], hex: string): boolean {
    const pre = prefixOf(hex);
    for (const c of cmds) {
        if (c.kind !== 'rect' && c.kind !== 'circle' && c.kind !== 'polygon') continue;
        for (const color of [c.fill, c.stroke]) {
            if (color === undefined) continue;
            if (color === hex || color.startsWith(pre)) return true;
        }
    }
    return false;
}

const NON_CLASSIC_THEMES: readonly VfxTheme[] = registeredVfxThemes().filter((t) => !t.isClassic);

const FREE_SLOT: Snap['traySlots'][number] = { state: 'free', colorIdx: 0 };

function freeSlots(n: number): Snap['traySlots'] {
    return Array.from({ length: n }, () => ({ ...FREE_SLOT }));
}

// ────────────────────────────────────────────────────────────── 壳层辅助

interface Rig {
    readonly shell: BeadsShell;
    readonly storage: Storage;
    readonly iaa: { type: string; payload: unknown }[];
}

function rig(opts: {
    seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>;
    saveVfxThemeId?: string;
} = {}): Rig {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const events = new EventBus<EventMap>();
    const input = new InputManager();
    const services: GameServices = {
        events,
        input,
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('vfx-theme-and-tray-skins-test'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const save = defaultBeadsSave();
    const saveDoc = opts.saveVfxThemeId === undefined
        ? save
        : { ...save, settings: { ...save.settings, vfxThemeId: opts.saveVfxThemeId } };
    storage.set(SAVE_KEY, JSON.stringify(saveDoc));
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), ...(opts.seedMeta ?? {}) }));

    const iaa: { type: string; payload: unknown }[] = [];
    (events as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on(
        'iaa:offer',
        (payload) => iaa.push({ type: 'iaa:offer', payload }),
    );
    const shell = createBeadsShell({
        clock: () => NOW,
        metaKey: META_KEY,
        play: { saveKey: SAVE_KEY },
        initialScreen: 'menu',
    });
    shell.init(services);
    return { shell, storage, iaa };
}

function centerOfBox(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function pointFor(
    shell: BeadsShell,
    overlay: MetaOverlay,
    id: MetaAction,
    slot?: number,
    mode: SkinConfirmMode = 'buy',
    tab: SkinsTabKind = 'bead-style',
    page = 0,
): { x: number; y: number } {
    const found = metaLayout(overlay, WALL_ROWS, shell.menuAnchors, true, mode, tab, page).buttons.find(
        (btn) => btn.id === id && (slot === undefined || btn.slot === slot),
    );
    if (!found) throw new Error(`button not found: ${overlay}/${id}/${slot ?? ''}`);
    return centerOfBox(found.box);
}

function frame(shell: BeadsShell): readonly DrawCommand[] {
    shell.update(0.25);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    shell.buildRenderModel(b);
    return b.end().commands;
}

function settledFrame(shell: BeadsShell, maxRounds = 12): readonly DrawCommand[] {
    const signature = (cs: readonly DrawCommand[]) => cs.map((c) => {
        if (c.kind === 'rect' || c.kind === 'blit') return `${c.x},${c.y},${c.w},${c.h}`;
        if (c.kind === 'text' || c.kind === 'circle') return `${c.x},${c.y}`;
        return '';
    }).join('|');
    let prev: string | null = null;
    let cmds: readonly DrawCommand[] = [];
    for (let i = 0; i < maxRounds; i += 1) {
        cmds = frame(shell);
        const sig = signature(cmds);
        if (prev !== null && sig === prev) break;
        prev = sig;
    }
    return cmds;
}

function openSkins(shell: BeadsShell): void {
    const entry = pointFor(shell, 'none', 'open-skins');
    expect(shell.tapMeta(entry.x, entry.y), 'open-skins').toBe(true);
    expect(shell.overlay).toBe('skins');
    shell.update(0.25);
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
    const p = pointFor(shell, overlay, id, slot, mode, tab, page);
    return shell.tapMeta(p.x, p.y);
}

/** 壳层禁用「额外印章加豆 / 启动自动发券」干扰的干净种子（全印章已解锁且发券已置位）。 */
const QUIET_SEED = {
    unlockedStampIds: ALL_STAMP_IDS,
    stampCraftsmanTierGranted: true,
    stampDiscountTickets: 0,
} as const;

// ══════════════════════════════════════════════════════════════ S1 色板 / 门禁 / 定价

describe('WXG-T-1357 S1 —— 色板 / 饱和度 / WCAG 对比度机械门与定价', () => {
    it('5 档齐全、注册序与 id 表一致、仅 classic 为 isClassic、仅 gold-stardust 走 300ms 星尘门', () => {
        const themes = registeredVfxThemes();
        expect(themes).toHaveLength(5);
        expect(registeredVfxThemeIds()).toEqual([
            'classic',
            'warm-wood-origin',
            'window-sakura',
            'celadon-ripple',
            'gold-stardust',
        ]);
        expect(themes.map((t) => t.id)).toEqual([...registeredVfxThemeIds()]);
        expect(themes.map((t) => t.label)).toEqual(['经典原木', '暖木原韵', '晴窗樱落', '青瓷水韵', '金箔星尘']);

        for (const t of themes) {
            expect(t.isClassic, t.id).toBe(t.id === 'classic');
            expect(t.stardustFlashOnly, t.id).toBe(t.id === 'gold-stardust');
            if (t.id === 'gold-stardust') {
                expect(t.stardustFlashMaxMs).toBe(GOLD_STARDUST_FLASH_MAX_MS);
                expect(t.stardustFlashMaxMs).toBe(300);
            } else {
                expect(t.stardustFlashMaxMs, t.id).toBe(0);
            }
        }
        expect(DEFAULT_VFX_THEME_ID).toBe('classic');
        expect(DEFAULT_VFX_THEME).toBe(vfxThemeById('classic'));
        expect(vfxThemeById('nope')).toBeUndefined();
        expect(vfxThemeLabel('nope')).toBe('nope');
        expect(isRegisteredVfxThemeId('classic')).toBe(true);
        expect(isRegisteredVfxThemeId('gold-stardust')).toBe(true);
        expect(isRegisteredVfxThemeId('bogus')).toBe(false);
        expect(isRegisteredVfxThemeId('toString')).toBe(false);
        expect(isRegisteredVfxThemeId('__proto__')).toBe(false);
    });

    it('门禁常量精确；4 套非经典 well S_hsv <= 0.12、vfxAccent S_hsv <= 0.60、CR(ink, well) >= 4.5:1', () => {
        expect(VFX_THEME_MAX_WELL_SATURATION).toBe(0.12);
        expect(VFX_THEME_MAX_ACCENT_SATURATION).toBe(0.6);
        expect(VFX_THEME_MIN_INK_CONTRAST).toBe(4.5);
        expect(GOLD_STARDUST_FLASH_MAX_MS).toBe(300);

        expect(NON_CLASSIC_THEMES).toHaveLength(4);
        for (const t of NON_CLASSIC_THEMES) {
            const wellS = hsvSV(t.trayInnerWell).s;
            const accentS = hsvSV(t.vfxAccent).s;
            const cr = wcagContrast(t.ink, t.trayInnerWell);
            expect(wellS, `${t.id}.trayInnerWell S_hsv=${wellS.toFixed(4)}`).toBeLessThanOrEqual(
                VFX_THEME_MAX_WELL_SATURATION,
            );
            expect(accentS, `${t.id}.vfxAccent S_hsv=${accentS.toFixed(4)}`).toBeLessThanOrEqual(
                VFX_THEME_MAX_ACCENT_SATURATION,
            );
            expect(cr, `${t.id} CR(ink, well)=${cr.toFixed(4)}`).toBeGreaterThanOrEqual(VFX_THEME_MIN_INK_CONTRAST);
        }
        // K-060 阴性对照：高饱和 / 同色无对比必被门挡下。
        expect(hsvSV('#FF88AA').s).toBeGreaterThan(VFX_THEME_MAX_WELL_SATURATION);
        expect(wcagContrast('#FFFFFF', '#FFFFFF')).toBeLessThan(VFX_THEME_MIN_INK_CONTRAST);
    });

    it('定价 350 / 500 / 700 / 900（总池 2450）与 4 套非经典 id 双向锁定', () => {
        expect(VFX_THEME_PRICES_COINS).toEqual({
            'warm-wood-origin': 350,
            'window-sakura': 500,
            'celadon-ripple': 700,
            'gold-stardust': 900,
        });
        const ids = Object.keys(VFX_THEME_PRICES_COINS).sort();
        const nonClassicIds = NON_CLASSIC_THEMES.map((t) => t.id).sort();
        expect(ids).toEqual(nonClassicIds);
        expect(VFX_THEME_PRICES_COINS['classic']).toBeUndefined();
        let pool = 0;
        for (const id of nonClassicIds) pool += VFX_THEME_PRICES_COINS[id]!;
        expect(pool).toBe(2450);

        expect(STAMP_CRAFTSMAN_THRESHOLD).toBe(8);
        expect(STAMP_DISCOUNT_RATE).toBe(0.9);
        expect(STAMP_DISCOUNT_TICKET_MAX).toBe(99);

        expect(discountedCosmeticPrice(0, true)).toBe(0);
        expect(discountedCosmeticPrice(-5, true)).toBe(0);
        expect(discountedCosmeticPrice(Number.NaN, true)).toBe(0);
        expect(discountedCosmeticPrice(Number.POSITIVE_INFINITY, true)).toBe(0);
        expect(discountedCosmeticPrice(350, true)).toBe(315);
        expect(discountedCosmeticPrice(500, true)).toBe(450);
        expect(discountedCosmeticPrice(700, true)).toBe(630);
        expect(discountedCosmeticPrice(900, true)).toBe(810);
        expect(discountedCosmeticPrice(250, true)).toBe(225);
        expect(discountedCosmeticPrice(200, true)).toBe(180);
        expect(discountedCosmeticPrice(150, true)).toBe(135);
        expect(discountedCosmeticPrice(350, false)).toBe(350);
        expect(discountedCosmeticPrice(3.9, false)).toBe(3);
        expect(discountedCosmeticPrice(3.9, true)).toBe(Math.floor(3 * STAMP_DISCOUNT_RATE));
        for (const price of [150, 200, 250, 350, 500, 700, 900]) {
            expect(discountedCosmeticPrice(price, true), `price ${price}`).toBe(Math.floor(price * STAMP_DISCOUNT_RATE));
        }
    });
});

// ══════════════════════════════════════════════════════════════ S2 默认经典态零漂移

describe('WXG-T-1357 S2 —— 经典态零漂移与未注册 id 回落', () => {
    it('classic 与未注册 / 空串 vfxThemeId 命令流逐字节相等；无任何非经典主题色', () => {
        const base = baseSnap();
        const classic = render({ ...base, vfxThemeId: 'classic' }).commands;
        const unknown = render({ ...base, vfxThemeId: 'unknown-id' }).commands;
        const empty = render({ ...base, vfxThemeId: '' }).commands;
        expect(JSON.stringify(unknown)).toBe(JSON.stringify(classic));
        expect(JSON.stringify(empty)).toBe(JSON.stringify(classic));

        for (const t of NON_CLASSIC_THEMES) {
            for (const key of ['trayOuterFrame', 'trayInnerWell', 'traySlotRing', 'vfxAccent', 'vfxGlow', 'vfxSecondary'] as const) {
                // warm-wood-origin 与 classic 同值不具判别性；其余 3 套色值必不出现。
                if (t.id === 'warm-wood-origin') continue;
                expect(colorUsed(classic, t[key]), `classic 不应出现 ${t.id}.${key}`).toBe(false);
            }
        }
        // 经典态无槽环（槽环为非默认 4 套程序化新语汇）。
        const classicRings = circlesOf(classic).filter(
            (c) => c.lineWidth === 1.5 && c.r === TRAY_SLOT * 0.46 && c.stroke !== undefined && alphaOf(c.stroke) === 0.28,
        );
        expect(classicRings).toHaveLength(0);
    });

    it('warm-wood-origin（与 classic 同色但 isClassic=false）命令数更多且出现槽环 ⇒ 非默认分支真实生效', () => {
        const base = baseSnap();
        // 同一静态帧口径（关扩容动画）下对比，避免扩容 CTA 干扰命令数差。
        const still: Snap = { ...base, trayCanExpand: false, trayExpandProgress: 0, trayExpandFromRows: 0 };
        const classic = render({ ...still, vfxThemeId: 'classic' }).commands;
        const warm = vfxThemeById('warm-wood-origin')!;
        const warmCmds = render({ ...still, vfxThemeId: 'warm-wood-origin' }).commands;
        expect(warmCmds.length).toBeGreaterThan(classic.length);
        const rings = circlesOf(warmCmds).filter(
            (c) => c.stroke === withAlpha(warm.traySlotRing, 0.28) && c.lineWidth === 1.5 && c.r === TRAY_SLOT * 0.46,
        );
        expect(rings).toHaveLength(base.traySlots.length);
    });
});

// ══════════════════════════════════════════════════════════════ S3 程序化托盘皮肤

describe('WXG-T-1357 S3 —— 非默认 4 套程序化托盘皮肤（0 PNG）与扩容兼容', () => {
    it('逐套出现外框 / 高光条 / 内槽 / 槽环，0 托盘纹理 blit', () => {
        const base = baseSnap();
        for (const theme of NON_CLASSIC_THEMES) {
            const snap: Snap = {
                ...base,
                vfxThemeId: theme.id,
                trayCanExpand: false,
                trayExpandProgress: 0,
                trayExpandFromRows: 0,
                reduceMotion: false,
            };
            const cmds = render(snap).commands;

            const outer = rectsOf(cmds).find(
                (r) => r.fill === theme.trayOuterFrame
                    && r.stroke === theme.trayOuterBorder
                    && r.lineWidth === 2.5
                    && r.radius === UI_CONTAINER.radiusPanel,
            );
            expect(outer, `${theme.id} 外框`).toBeDefined();

            const highlight = rectsOf(cmds).find(
                (r) => r.fill === withAlpha(theme.trayOuterHighlight, 0.45)
                    && r.h === 3
                    && r.radius === 1.5
                    && outer !== undefined && r.w === outer.w - 16,
            );
            expect(highlight, `${theme.id} 顶部高光条`).toBeDefined();

            const well = rectsOf(cmds).find(
                (r) => r.fill === theme.trayInnerWell
                    && r.stroke === theme.trayOuterBorder
                    && r.lineWidth === 2
                    && r.radius === 14,
            );
            expect(well, `${theme.id} 内槽`).toBeDefined();

            const rings = circlesOf(cmds).filter(
                (c) => c.stroke === withAlpha(theme.traySlotRing, 0.28)
                    && c.lineWidth === 1.5
                    && Math.abs(c.r - TRAY_SLOT * 0.46) < 1e-9,
            );
            expect(rings.length, `${theme.id} 槽环数`).toBe(snap.traySlots.length);

            const trayBlits = blitsOf(cmds).filter(
                (c) => c.textureId === MENU_TEXTURES.trayOuter9s || c.textureId === MENU_TEXTURES.trayInner9s,
            );
            expect(trayBlits, `${theme.id} 不应有托盘 9s blit`).toHaveLength(0);
        }
    });

    it('有珠槽深墨细环层序：圆环位于内槽底矩形之后，且严格早于同一槽位珠体绘制命令', () => {
        const base = baseSnap();
        const theme = vfxThemeById('window-sakura')!;
        const slots: Snap['traySlots'] = [
            { state: 'holding', colorIdx: 1 },
            ...freeSlots(Math.max(0, base.traySlots.length - 1)),
        ];
        const snap: Snap = {
            ...base,
            vfxThemeId: theme.id,
            traySlots: slots,
            trayCanExpand: false,
            trayExpandProgress: 0,
            trayExpandFromRows: 0,
            reduceMotion: false,
        };
        const model = render(snap);
        const cmds = model.commands;
        const rings = cmds
            .map((c, i) => ({ c, i }))
            .filter(
                (e): e is { c: CircleCmd; i: number } => e.c.kind === 'circle'
                    && e.c.stroke === withAlpha(theme.traySlotRing, 0.28)
                    && e.c.lineWidth === 1.5
                    && Math.abs(e.c.r - TRAY_SLOT * 0.46) < 1e-9,
            );
        expect(rings).toHaveLength(slots.length);
        const wellIdx = cmds.findIndex(
            (c) => c.kind === 'rect'
                && c.fill === theme.trayInnerWell
                && c.stroke === theme.trayOuterBorder
                && c.lineWidth === 2
                && c.radius === 14,
        );
        expect(wellIdx).toBeGreaterThanOrEqual(0);

        let checked = 0;
        for (const { c: ring, i: ringIdx } of rings) {
            // facet-4 四枚刻面 polygon 的首顶点 = 该珠中心（原点是格心）⇒ 同槽位珠体命令。
            const beadIndices: number[] = [];
            for (let i = 0; i < cmds.length; i += 1) {
                const cmd = cmds[i]!;
                if (cmd.kind !== 'polygon') continue;
                const verts = polygonVertices(model, cmd);
                if (Math.abs(verts[0]! - ring.x) < 1e-6 && Math.abs(verts[1]! - ring.y) < 1e-6) {
                    beadIndices.push(i);
                }
            }
            if (beadIndices.length === 0) continue;
            checked += 1;
            expect(ringIdx, '槽环应位于内槽底矩形之后').toBeGreaterThan(wellIdx);
            for (const bi of beadIndices) {
                expect(ringIdx, '槽环下标应严格小于同一槽位珠体命令下标').toBeLessThan(bi);
            }
        }
        expect(checked, '应定位到恰一个含珠槽位').toBe(1);
    });

    it('扩容：24 槽 expandFromRows=1 时 panelH 从 1 行高展开至 2 行高，p=1 槽环 24 枚，中间帧介于两行高之间', () => {
        const base = baseSnap();
        const theme = vfxThemeById('window-sakura')!;
        const outerH = (cmds: readonly DrawCommand[]): number => {
            const outer = rectsOf(cmds).find(
                (r) => r.fill === theme.trayOuterFrame
                    && r.stroke === theme.trayOuterBorder
                    && r.lineWidth === 2.5
                    && r.radius === UI_CONTAINER.radiusPanel,
            );
            if (!outer) throw new Error('outer frame not found');
            return outer.h;
        };

        function snapWith(slotCount: number, progress: number): Snap {
            return {
                ...base,
                vfxThemeId: theme.id,
                traySlots: freeSlots(slotCount),
                trayCanExpand: false,
                trayExpandFromRows: 1,
                trayExpandProgress: progress,
                reduceMotion: false,
            };
        }

        const h1Row = outerH(render(snapWith(TRAY_COLS, 0)).commands);
        const h2Rows = outerH(render(snapWith(TRAY_COLS * 2, 1)).commands);
        // p=0.2：trayExpandDisplayHeight 的 back-out 缓动处于 (0,1) 上升段 ⇒ 严格介于两行高之间。
        const hMid = outerH(render(snapWith(TRAY_COLS * 2, 0.2)).commands);
        expect(h2Rows).toBeGreaterThan(h1Row);
        expect(hMid).toBeGreaterThan(h1Row);
        expect(hMid).toBeLessThan(h2Rows);
        // p=0.5：back-out 过冲段允许高于目标高（与 toH 同阶，不爆到离谱值）。
        const hOver = outerH(render(snapWith(TRAY_COLS * 2, 0.5)).commands);
        expect(hOver).toBeGreaterThan(h1Row);
        expect(hOver).toBeLessThan(h2Rows * 1.05);

        const expanded = render(snapWith(TRAY_COLS * 2, 1)).commands;
        const rings = circlesOf(expanded).filter(
            (c) => c.stroke === withAlpha(theme.traySlotRing, 0.28)
                && c.lineWidth === 1.5
                && Math.abs(c.r - TRAY_SLOT * 0.46) < 1e-9,
        );
        expect(rings).toHaveLength(TRAY_COLS * 2);
        // 非展开帧（progress=0）两行也是满高：扩容不改变未扩容槽位几何。
        expect(outerH(render(snapWith(TRAY_COLS * 2, 0)).commands)).toBe(h2Rows);
    });
});

// ══════════════════════════════════════════════════════════════ S4 光效染色与金箔 300ms 门

function filledRectPrefix(cmds: readonly DrawCommand[], hex: string): RectCmd[] {
    const pre = prefixOf(hex);
    return rectsOf(cmds).filter((r) => r.fill !== undefined && r.fill.startsWith(pre));
}

function filledPolyPrefix(cmds: readonly DrawCommand[], hex: string): PolyCmd[] {
    const pre = prefixOf(hex);
    return polygonsOf(cmds).filter((p) => p.fill !== undefined && p.fill.startsWith(pre));
}

function strokedCirclePrefix(cmds: readonly DrawCommand[], hex: string): CircleCmd[] {
    const pre = prefixOf(hex);
    return circlesOf(cmds).filter((c) => c.stroke !== undefined && c.stroke.startsWith(pre));
}

function filledCirclePrefix(cmds: readonly DrawCommand[], hex: string): CircleCmd[] {
    const pre = prefixOf(hex);
    return circlesOf(cmds).filter((c) => c.fill !== undefined && c.fill.startsWith(pre));
}

describe('WXG-T-1357 S4 —— VfxTheme 染色、盘缘优先级栈与 gold-stardust ≤300ms 星尘门', () => {
    const base = baseSnap();
    const sakura = vfxThemeById('window-sakura')!;
    const stardust = vfxThemeById('gold-stardust')!;

    const quietSnap = (over: Partial<Snap>): Snap => ({
        ...base,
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
    });

    it('冲击环 / 星屑：非经典主题换主题色，gold-stardust 无星屑且环 α 上限 0.45', () => {
        const impactOver: Partial<Snap> = {
            beadStyle: 'facet-4',
            impactCount: 1,
            impactRows: [1],
            impactCols: [1],
            impactColors: [1],
            impactProgress: [0.5],
            impactTiers: [1],
        };

        const sakuraCmds = render(quietSnap({ ...impactOver, vfxThemeId: sakura.id })).commands;
        const sakuraRings = strokedCirclePrefix(sakuraCmds, sakura.vfxAccent);
        expect(sakuraRings).toHaveLength(1);
        expect(alphaOf(sakuraRings[0]!.stroke!)).toBeLessThanOrEqual(0.65);
        // [WXG-T-1447] sakura-petal 改为 4 枚旋转椭圆花瓣多边形（2 vfxAccent + 2 vfxGlow）。
        const sakuraPetals = filledPolyPrefix(sakuraCmds, sakura.vfxAccent).concat(filledPolyPrefix(sakuraCmds, sakura.vfxGlow));
        expect(sakuraPetals).toHaveLength(4);
        // 非 gold-stardust 不应触发窗口② 金箔星尘配色。
        expect(filledPolyPrefix(sakuraCmds, stardust.vfxAccent)).toHaveLength(0);

        const goldCmds = render(quietSnap({ ...impactOver, vfxThemeId: stardust.id })).commands;
        const goldRings = strokedCirclePrefix(goldCmds, stardust.vfxAccent);
        expect(goldRings).toHaveLength(1);
        // [WXG-T-1447] gold-glint 恢复星屑并取消 0.45 压暗上限。
        expect(alphaOf(goldRings[0]!.stroke!)).toBeGreaterThan(0);
        expect(filledCirclePrefix(goldCmds, stardust.vfxAccent).concat(filledCirclePrefix(goldCmds, stardust.vfxGlow)).length).toBeGreaterThan(0);
    });

    it('comboVfx particles / burst：星芒与灯晕随主题色染色，不出现 goldAccent 星芒', () => {
        const particles = render(quietSnap({
            vfxThemeId: sakura.id,
            comboVfxKind: 'particles',
            comboVfxProgress: 0.5,
            comboVfxRow: 1,
            comboVfxCol: 2,
        })).commands;
        const stars = polygonsOf(particles).filter(
            (p) => p.fill?.startsWith(prefixOf(BEAD_HIGHLIGHT_HEX)) && p.stroke?.startsWith(prefixOf(sakura.vfxAccent)),
        );
        expect(stars.length).toBeGreaterThan(0);
        for (const st of stars) {
            const fillA = alphaOf(st.fill!);
            expect(alphaOf(st.stroke!), 'stroke α = 0.85 * fill α').toBeCloseTo(0.85 * fillA, 9);
        }
        const wrongStars = polygonsOf(particles).filter(
            (p) => p.fill?.startsWith(prefixOf(BEAD_HIGHLIGHT_HEX))
                && p.stroke?.startsWith(prefixOf(WOOD_CONTROL_INK.goldAccent)),
        );
        expect(wrongStars).toHaveLength(0);

        const burst = render(quietSnap({
            vfxThemeId: sakura.id,
            comboVfxKind: 'burst',
            comboVfxProgress: 0.5,
            comboVfxRow: 1,
            comboVfxCol: 2,
        })).commands;
        // 3 层灯晕 × 4 条边 = 12 枚 rect，统染 vfxGlow。
        expect(filledRectPrefix(burst, sakura.vfxGlow)).toHaveLength(12);
        // 8 枚星芒 + 1 枚 45° 斜扫。
        expect(stoppedStarCount(burst, sakura.vfxAccent)).toBeGreaterThan(0);
        const sweep = filledPolyPrefix(burst, sakura.vfxGlow);
        expect(sweep.length).toBeGreaterThanOrEqual(1);
    });

    it('盘缘优先级栈：U1 告急 / M2 青瓷冻结均让位主题灯晕，M2 青瓷描边不被覆盖', () => {
        const burstOver: Partial<Snap> = {
            vfxThemeId: sakura.id,
            comboVfxKind: 'burst',
            comboVfxProgress: 0.5,
            comboVfxRow: 1,
            comboVfxCol: 2,
        };
        const urgent = render(quietSnap({ ...burstOver, urgentVisual: true })).commands;
        expect(filledRectPrefix(urgent, sakura.vfxGlow), 'U1 命中时主题灯晕归零').toHaveLength(0);
        expect(stoppedStarCount(urgent, sakura.vfxAccent), 'U1 命中仍保留主题星芒').toBeGreaterThan(0);

        const m2 = render(quietSnap({ ...burstOver, hourglassFreezeRemainingSec: 1, hourglassFreezeTotalSec: 5 })).commands;
        expect(filledRectPrefix(m2, sakura.vfxGlow), 'M2 冻结时主题灯晕归零').toHaveLength(0);
        const celadonRims = polygonsOf(m2).filter(
            (p) => p.stroke === PLAY_PLAN_D_TOKENS.celadonRim && p.back === true,
        );
        expect(celadonRims.length, 'M2 青瓷描边存在且未被主题色覆盖').toBeGreaterThan(0);

        const fever = render(quietSnap({
            vfxThemeId: sakura.id,
            flowComboTier: 4,
            flowComboWindowRatio: 0.5,
            phaseElapsed: 0,
        })).commands;
        expect(filledRectPrefix(fever, sakura.vfxGlow), 'Fever 2 层灯晕 × 4').toHaveLength(8);
        const feverUrgent = render(quietSnap({
            vfxThemeId: sakura.id,
            flowComboTier: 4,
            flowComboWindowRatio: 0.5,
            phaseElapsed: 0,
            urgentVisual: true,
        })).commands;
        expect(filledRectPrefix(feverUrgent, sakura.vfxGlow), 'U1 命中 Fever 让位').toHaveLength(0);
    });

    it('gold-stardust 窗口②：≤300ms 出现 6 枚金箔星尘，>300ms 与 reduceMotion 均 0', () => {
        const windowTwo = (progress: number, reduceMotion = false): readonly DrawCommand[] => render(quietSnap({
            vfxThemeId: stardust.id,
            colorCueMode: 'pulse',
            colorWaveProgress: progress,
            reduceMotion,
        })).commands;

        const pIn = 0.1;
        const cwT = pIn * COLOR_WAVE_SWEEP_MS;
        expect(cwT).toBeGreaterThan(0);
        expect(cwT).toBeLessThanOrEqual(GOLD_STARDUST_FLASH_MAX_MS);
        const flashA = Math.sin(Math.PI * (cwT / GOLD_STARDUST_FLASH_MAX_MS));
        const inCmds = windowTwo(pIn);
        expect(filledPolyPrefix(inCmds, stardust.vfxAccent).filter((p) => p.fill === withAlpha(stardust.vfxAccent, flashA))).toHaveLength(3);
        expect(filledPolyPrefix(inCmds, stardust.vfxGlow).filter((p) => p.fill === withAlpha(stardust.vfxGlow, flashA))).toHaveLength(3);

        // >300ms 立即 0 命令。
        expect(0.5 * COLOR_WAVE_SWEEP_MS).toBeGreaterThan(GOLD_STARDUST_FLASH_MAX_MS);
        const outCmds = windowTwo(0.5);
        expect(filledPolyPrefix(outCmds, stardust.vfxAccent)).toHaveLength(0);
        expect(filledPolyPrefix(outCmds, stardust.vfxGlow)).toHaveLength(0);

        // reduceMotion 整条关停。
        const rmCmds = windowTwo(pIn, true);
        expect(filledPolyPrefix(rmCmds, stardust.vfxAccent)).toHaveLength(0);
        expect(filledPolyPrefix(rmCmds, stardust.vfxGlow)).toHaveLength(0);
    });

    it('gold-stardust 窗口①：烫熨拍 4 星屑改主题色；其余主题保持 palette 原色', () => {
        const p4 = (IRON_STAGE4_START_MS + 135) / IRON_FINALE_MS; // 1515 / 1650 = 0.918.., 拍4 sparkleProgress = 0.5
        const ironOver: Partial<Snap> = { waveProgress: p4, ironFused: true };

        const goldCmds = render(quietSnap({ ...ironOver, vfxThemeId: stardust.id })).commands;
        expect(filledPolyPrefix(goldCmds, stardust.vfxAccent).length).toBeGreaterThan(0);
        expect(filledPolyPrefix(goldCmds, stardust.vfxGlow).length).toBeGreaterThan(0);

        const sakuraCmds = render(quietSnap({ ...ironOver, vfxThemeId: sakura.id })).commands;
        // [WXG-T-1447] 全部非经典主题拍 4 星屑均按主题 vfxAccent / vfxGlow 着色。
        expect(filledPolyPrefix(sakuraCmds, sakura.vfxAccent).length).toBeGreaterThan(0);
        expect(filledPolyPrefix(sakuraCmds, sakura.vfxGlow).length).toBeGreaterThan(0);

        // D1（reduceMotion）⇒ 无拍 4 星屑（stage 2）。
        const goldRm = render(quietSnap({ ...ironOver, vfxThemeId: stardust.id, reduceMotion: true })).commands;
        expect(filledPolyPrefix(goldRm, stardust.vfxAccent)).toHaveLength(0);
        expect(filledPolyPrefix(goldRm, stardust.vfxGlow)).toHaveLength(0);
    });

    function stoppedStarCount(cmds: readonly DrawCommand[], accentHex: string): number {
        return polygonsOf(cmds).filter(
            (p) => p.fill?.startsWith(prefixOf(BEAD_HIGHLIGHT_HEX)) && p.stroke?.startsWith(prefixOf(accentHex)),
        ).length;
    }
});

// ══════════════════════════════════════════════════════════════ S5 装扮馆 3 页签与 2 页 5 卡

describe('WXG-T-1357 S5 —— 装扮馆 3 页签 / 2 页 5 卡 / buy-vfx 二钮 / 买断穿戴写档', () => {
    it('几何：skinsTabBoxes 2-tuple 一字不动、skins3TabBoxes 等宽无重叠、vfx 2 页 4+1 卡、buy-vfx 仅 2 钮', () => {
        const content = computeDialogLayout('tall', 0, true).content;

        // 既有 2-tuple 兼容门（签到 / 展厅 / skins-dual-tab 共用）。
        const legacy = skinsTabBoxes(content);
        expect(legacy).toHaveLength(2);
        expect(legacy[0]!.w).toBeCloseTo((509 - 12) / 2, 9);
        expect(legacy[0]!.x).toBe(content.x);
        expect(legacy[1]!.x).toBeCloseTo(legacy[0]!.x + legacy[0]!.w + 12, 9);

        // 3 页签等宽、gap 10、无重叠且铺满 content 宽。
        const tabs3 = skins3TabBoxes(content);
        expect(tabs3).toHaveLength(3);
        expect(tabs3[0]!.w).toBeCloseTo((509 - 20) / 3, 9);
        expect(tabs3[0]!.x).toBe(content.x);
        expect(tabs3[1]!.x).toBeCloseTo(tabs3[0]!.x + tabs3[0]!.w + 10, 9);
        expect(tabs3[2]!.x).toBeCloseTo(tabs3[1]!.x + tabs3[1]!.w + 10, 9);
        expect(tabs3[2]!.x + tabs3[2]!.w).toBeCloseTo(content.x + content.w, 9);
        for (let i = 0; i < 3; i += 1) {
            expect(tabs3[i]!.w).toBeCloseTo(tabs3[0]!.w, 9);
            expect(tabs3[i]!.y).toBe(content.y + content.h - 8 - 56);
            expect(tabs3[i]!.h).toBe(56);
            if (i > 0) expect(tabs3[i]!.x).toBeGreaterThan(tabs3[i - 1]!.x + tabs3[i - 1]!.w);
        }

        // vfx 5 档 ⇒ 2 页，第 0 页 4 卡、第 1 页仅 1 卡。
        expect(skinsTotalPages('vfx-tray')).toBe(2);
        expect(skinCardBoxesFor(content, 'vfx-tray', 0)).toHaveLength(4);
        expect(skinCardBoxesFor(content, 'vfx-tray', 1)).toHaveLength(1);

        // buy-vfx 仅 2 钮（零试用中槽幽灵）；第 1 页仅 slot 4 一个可点热区。
        const confirm = metaLayout('skin-confirm', WALL_ROWS, undefined, true, 'buy-vfx', 'vfx-tray');
        expect(confirm.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);
        expect(confirm.buttons.some((b) => b.id === 'skin-confirm-trial')).toBe(false);
        const vfx1 = metaLayout('skins', WALL_ROWS, undefined, true, 'buy', 'vfx-tray', 1);
        expect(vfx1.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([4]);
        expect(vfx1.buttons.some((b) => b.id === 'skin-tap' && b.slot === 5)).toBe(false);
    });

    it('买断暖木原韵（350）：3 页签 5 卡分页、确认页 buy-vfx 二钮零试用、扣豆穿戴并写档', () => {
        const price = VFX_THEME_PRICES_COINS['warm-wood-origin']!;
        expect(price).toBe(350);
        const r = rig({ seedMeta: { ...QUIET_SEED, coins: 1000 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);

        const vfx0 = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'vfx-tray', 0);
        expect(vfx0.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([0, 1, 2, 3]);
        expect(vfx0.buttons.some((b) => b.id === 'skins-page-prev')).toBe(true);
        expect(vfx0.buttons.some((b) => b.id === 'skins-page-next')).toBe(true);
        const texts0 = textsOf(settledFrame(r.shell));
        expect(texts0).toContain('珠面');
        expect(texts0).toContain('台面垫');
        expect(texts0).toContain('光效');
        expect(texts0).toContain('1/2');
        expect(texts0).not.toContain('2/2');
        expect(texts0).toContain('经典原木');
        expect(texts0).toContain('暖木原韵');
        expect(texts0).toContain('晴窗樱落');
        expect(texts0).toContain('青瓷水韵');
        expect(texts0).not.toContain('金箔星尘');
        expect(texts0).toContain('穿戴中');
        expect(texts0).toContain('解锁 350');
        expect(texts0).toContain('解锁 500');
        expect(texts0).toContain('解锁 700');

        // 第 2 页：1 张卡（slot 4 = 金箔星尘），无第 2 槽幽灵热区。
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'vfx-tray', 0)).toBe(true);
        const vfx1 = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'vfx-tray', 1);
        expect(vfx1.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([4]);
        const texts1 = textsOf(settledFrame(r.shell));
        expect(texts1).toContain('2/2');
        expect(texts1).toContain('金箔星尘');
        expect(texts1).toContain('解锁 900');
        const content = computeDialogLayout('tall', 0, true).content;
        const ghost = centerOfBox(skinCardBoxesFor(content, 'vfx-tray', 0)[1]!);
        expect(r.shell.tapMeta(ghost.x, ghost.y)).toBe(false);
        expect(r.shell.overlay).toBe('skins');

        // 回第 0 页点暖木原韵（slot 1）→ buy-vfx 二钮确认。
        expect(tapButton(r.shell, 'skins', 'skins-page-prev', undefined, 'buy', 'vfx-tray', 1)).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        expect(r.iaa).toHaveLength(0);
        const confirmLayout = metaLayout('skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'buy-vfx', 'vfx-tray');
        expect(confirmLayout.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);
        const confirmTexts = textsOf(settledFrame(r.shell));
        expect(confirmTexts).toContain('确认解锁');
        expect(confirmTexts).toContain('暖木原韵');
        expect(confirmTexts).toContain(`确定消耗 ${price} 豆子解锁该光效吗？`);
        expect(confirmTexts).toContain('确认购买');
        expect(confirmTexts).not.toContain('试用1局');
        expect(confirmTexts.some((t) => t.includes('免费试用'))).toBe(false);
        expect(confirmTexts.some((t) => t.includes('9折') || t.includes('良工') || t.includes('原价'))).toBe(false);
        // 原 buy 三钮布局的「试用中槽」中心在 buy-vfx 下无幽灵命中。
        const trialPt = centerOfBox(computeDialogLayout('medium', 3, false).buttons[1]!.hit);
        expect(r.shell.tapMeta(trialPt.x, trialPt.y)).toBe(false);
        expect(r.shell.overlay).toBe('skin-confirm');

        // 确认购买：精确扣 350 豆、落档拥有、穿戴并回落到 skins 叠层。
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(true);
        expect(r.shell.meta!.coins).toBe(1000 - price);
        expect(r.shell.meta!.ownsVfxTheme('warm-wood-origin')).toBe(true);
        expect(r.shell.play.vfxThemeId).toBe('warm-wood-origin');
        expect(r.shell.overlay).toBe('skins');
        const saved = JSON.parse(r.storage.get(SAVE_KEY)!) as { settings: { vfxThemeId: string } };
        expect(saved.settings.vfxThemeId).toBe('warm-wood-origin');
        const metaDoc = JSON.parse(r.storage.get(META_KEY)!) as { coins: number; ownedVfxThemeIds: string[] };
        expect(metaDoc.coins).toBe(1000 - price);
        expect(metaDoc.ownedVfxThemeIds).toContain('warm-wood-origin');
        r.shell.dispose();
    });

    it('点当前已穿戴「经典原木」：返 true、零弹窗、零写档、零试用曝光', () => {
        const r = rig({ seedMeta: { ...QUIET_SEED, coins: 0 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        const saveBefore = r.storage.get(SAVE_KEY);
        const metaBefore = r.storage.get(META_KEY);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 0, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(r.shell.overlay).toBe('skins');
        expect(r.shell.play.vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        expect(r.storage.get(META_KEY)).toBe(metaBefore);
        expect(r.iaa).toHaveLength(0);
        r.shell.dispose();
    });

    it('已拥有未穿戴「晴窗樱落」：弹 equip 二钮（零试用），确认穿戴且零扣款', () => {
        const r = rig({
            seedMeta: { ...QUIET_SEED, coins: 0, ownedVfxThemeIds: [DEFAULT_VFX_THEME_ID, 'window-sakura'] },
        });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        const hubTexts = textsOf(settledFrame(r.shell));
        expect(hubTexts).toContain('晴窗樱落');
        expect(hubTexts).toContain('穿戴');
        expect(hubTexts).not.toContain('解锁 500');

        expect(tapButton(r.shell, 'skins', 'skin-tap', 2, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        const equipLayout = metaLayout('skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'equip', 'vfx-tray');
        expect(equipLayout.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);
        const confirmTexts = textsOf(settledFrame(r.shell));
        expect(confirmTexts).toContain('确认穿戴');
        expect(confirmTexts).toContain('晴窗樱落');
        expect(confirmTexts).toContain('确定切换穿戴该光效吗？');
        expect(confirmTexts).not.toContain('试用1局');
        expect(r.iaa).toHaveLength(0);

        const metaBefore = r.storage.get(META_KEY);
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'equip', 'vfx-tray')).toBe(true);
        expect(r.shell.play.vfxThemeId).toBe('window-sakura');
        expect(r.shell.meta!.coins).toBe(0);
        expect(r.shell.overlay).toBe('skins');
        expect(r.storage.get(META_KEY)).toBe(metaBefore);
        const saved = JSON.parse(r.storage.get(SAVE_KEY)!) as { settings: { vfxThemeId: string } };
        expect(saved.settings.vfxThemeId).toBe('window-sakura');
        r.shell.dispose();
    });

    it('余额差 1 豆（349 < 350）：确认返 false、零扣款零写档、弹窗保留可取消', () => {
        const price = VFX_THEME_PRICES_COINS['warm-wood-origin']!;
        const r = rig({ seedMeta: { ...QUIET_SEED, coins: price - 1 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');

        const metaBefore = r.storage.get(META_KEY);
        const saveBefore = r.storage.get(SAVE_KEY);
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(false);
        expect(r.shell.meta!.coins).toBe(price - 1);
        expect(r.shell.meta!.ownsVfxTheme('warm-wood-origin')).toBe(false);
        expect(r.shell.play.vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(r.shell.overlay).toBe('skin-confirm');
        expect(r.storage.get(META_KEY)).toBe(metaBefore);
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        const keptTexts = textsOf(settledFrame(r.shell));
        expect(keptTexts).toContain('确认解锁');
        expect(keptTexts).toContain('确认购买');
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-cancel', undefined, 'buy-vfx', 'vfx-tray')).toBe(true);
        expect(r.shell.overlay).toBe('skins');
        r.shell.dispose();
    });

    it('关闭重开复位：从光效托盘第 2 页关闭后重开 ⇒ 回珠面第 0 页（1/2）', () => {
        const r = rig({ seedMeta: { ...QUIET_SEED, coins: 0 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(textsOf(settledFrame(r.shell))).toContain('2/2');
        expect(tapButton(r.shell, 'skins', 'close-skins', undefined, 'buy', 'vfx-tray', 1)).toBe(true);
        expect(r.shell.overlay).toBe('none');
        openSkins(r.shell);
        const reopened = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors);
        expect(reopened.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([0, 1, 2, 3]);
        const reopenedTexts = textsOf(settledFrame(r.shell));
        expect(reopenedTexts).toContain('1/2');
        expect(reopenedTexts).not.toContain('2/2');
        expect(reopenedTexts).toContain(beadStyleLabel(DEFAULT_BEAD_STYLE_ID));
        expect(reopenedTexts).not.toContain('经典原木');
        r.shell.dispose();
    });
});

// ══════════════════════════════════════════════════════════════ S6 S12 良工 9 折券

function metaRig(seed: Partial<ReturnType<typeof defaultBeadsMeta>> = {}): { storage: Storage; ms: MetaState } {
    const storage = newStorage();
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), ...seed }));
    const ms = new MetaState({ storage, clock: () => NOW, metaKey: META_KEY });
    return { storage, ms };
}

describe('WXG-T-1357 S6 —— S12 良工 9 折券发券 / 三类装扮 9 折核销 / 0 券隐藏', () => {
    it('印章发券：第 7 枚不发，第 8 枚原子 +1 并置位，再调幂等零写盘，第 9 枚不重复发', () => {
        const { storage, ms } = metaRig();
        for (let i = 0; i < STAMP_CRAFTSMAN_THRESHOLD - 1; i += 1) {
            ms.unlockStamps([CRAFT_STAMPS[i]!.id]);
            expect(ms.stampDiscountTickets, `stamp ${i + 1}`).toBe(0);
            expect(ms.stampCraftsmanTierGranted, `stamp ${i + 1}`).toBe(false);
        }
        expect(STAMP_CRAFTSMAN_THRESHOLD).toBe(8);
        expect(ms.unlockStamps([CRAFT_STAMPS[7]!.id]).newlyUnlocked).toEqual([CRAFT_STAMPS[7]!.id]);
        expect(ms.stampDiscountTickets).toBe(1);
        expect(ms.stampCraftsmanTierGranted).toBe(true);
        const after8 = storage.get(META_KEY);
        const doc = JSON.parse(after8!) as { stampDiscountTickets: number; stampCraftsmanTierGranted: boolean };
        expect(doc.stampDiscountTickets).toBe(1);
        expect(doc.stampCraftsmanTierGranted).toBe(true);

        expect(ms.ensureCraftsmanDiscountTicket()).toBe(false);
        expect(storage.get(META_KEY)).toBe(after8);
        ms.unlockStamps([CRAFT_STAMPS[8]!.id]);
        expect(ms.stampDiscountTickets).toBe(1);
        expect(ms.stampCraftsmanTierGranted).toBe(true);
    });

    it('老档 ≥8 章未置位：ensureCraftsmanDiscountTicket 补发 1 张并钳 99；壳层启动自动补发', () => {
        const legacy = metaRig({
            unlockedStampIds: ALL_STAMP_IDS.slice(0, STAMP_CRAFTSMAN_THRESHOLD),
            stampCraftsmanTierGranted: false,
            stampDiscountTickets: 0,
        });
        expect(legacy.ms.stampDiscountTickets).toBe(0);
        expect(legacy.ms.stampCraftsmanTierGranted).toBe(false);
        expect(legacy.ms.ensureCraftsmanDiscountTicket()).toBe(true);
        expect(legacy.ms.stampDiscountTickets).toBe(1);
        expect(legacy.ms.stampCraftsmanTierGranted).toBe(true);
        const afterGrant = legacy.storage.get(META_KEY);
        expect(legacy.ms.ensureCraftsmanDiscountTicket()).toBe(false);
        expect(legacy.storage.get(META_KEY)).toBe(afterGrant);

        // 已有 98 张：补发 1 张后钳到 99。
        const capped = metaRig({
            unlockedStampIds: ALL_STAMP_IDS,
            stampCraftsmanTierGranted: false,
            stampDiscountTickets: STAMP_DISCOUNT_TICKET_MAX - 1,
        });
        expect(capped.ms.ensureCraftsmanDiscountTicket()).toBe(true);
        expect(capped.ms.stampDiscountTickets).toBe(STAMP_DISCOUNT_TICKET_MAX);

        // 壳层启动：老档 ≥8 章自动补发并落盘。
        const r = rig({
            seedMeta: {
                coins: 0,
                unlockedStampIds: ALL_STAMP_IDS.slice(0, STAMP_CRAFTSMAN_THRESHOLD),
                stampCraftsmanTierGranted: false,
                stampDiscountTickets: 0,
            },
        });
        expect(r.shell.meta!.stampDiscountTickets).toBe(1);
        expect(r.shell.meta!.stampCraftsmanTierGranted).toBe(true);
        const shellDoc = JSON.parse(r.storage.get(META_KEY)!) as {
            stampDiscountTickets: number;
            stampCraftsmanTierGranted: boolean;
        };
        expect(shellDoc.stampDiscountTickets).toBe(1);
        expect(shellDoc.stampCraftsmanTierGranted).toBe(true);
        r.shell.dispose();
    });

    it('三类装扮 9 折核销：250→225 / 200→180 / 350→315 原子扣豆扣券；默认 false 按原价', () => {
        const skinPrice = SKIN_PRICES_COINS['sakura-linen']!;
        expect(skinPrice).toBe(250);
        const a = metaRig({ coins: 1000, stampDiscountTickets: 1, stampCraftsmanTierGranted: true });
        expect(a.ms.buySkin('sakura-linen', true)).toBe(true);
        expect(a.ms.coins).toBe(1000 - discountedCosmeticPrice(skinPrice, true));
        expect(a.ms.coins).toBe(775);
        expect(a.ms.stampDiscountTickets).toBe(0);
        expect(a.ms.ownsSkin('sakura-linen')).toBe(true);
        const aDoc = JSON.parse(a.storage.get(META_KEY)!) as {
            coins: number;
            stampDiscountTickets: number;
            ownedSkinIds: string[];
        };
        expect(aDoc.coins).toBe(775);
        expect(aDoc.stampDiscountTickets).toBe(0);
        expect(aDoc.ownedSkinIds).toContain('sakura-linen');

        const beadId = skinHallStyleIds()[1]!;
        const beadPrice = BEAD_STYLE_PRICES_COINS[beadId]!;
        expect(beadId).toBe('matte');
        expect(beadPrice).toBe(200);
        const b = metaRig({ coins: 1000, stampDiscountTickets: 1, stampCraftsmanTierGranted: true });
        expect(b.ms.buyBeadStyle(beadId, true)).toBe(true);
        expect(b.ms.coins).toBe(1000 - discountedCosmeticPrice(beadPrice, true));
        expect(b.ms.coins).toBe(820);
        expect(b.ms.stampDiscountTickets).toBe(0);
        expect(b.ms.ownsBeadStyle(beadId)).toBe(true);
        const bDoc = JSON.parse(b.storage.get(META_KEY)!) as {
            coins: number;
            stampDiscountTickets: number;
            ownedBeadStyleIds: string[];
        };
        expect(bDoc.coins).toBe(820);
        expect(bDoc.stampDiscountTickets).toBe(0);
        expect(bDoc.ownedBeadStyleIds).toContain(beadId);

        const vfxPrice = VFX_THEME_PRICES_COINS['warm-wood-origin']!;
        const c = metaRig({ coins: 1000, stampDiscountTickets: 1, stampCraftsmanTierGranted: true });
        expect(c.ms.buyVfxTheme('warm-wood-origin', true)).toBe(true);
        expect(c.ms.coins).toBe(1000 - discountedCosmeticPrice(vfxPrice, true));
        expect(c.ms.coins).toBe(685);
        expect(c.ms.stampDiscountTickets).toBe(0);
        expect(c.ms.ownsVfxTheme('warm-wood-origin')).toBe(true);
        const cDoc = JSON.parse(c.storage.get(META_KEY)!) as {
            coins: number;
            stampDiscountTickets: number;
            ownedVfxThemeIds: string[];
        };
        expect(cDoc.coins).toBe(685);
        expect(cDoc.stampDiscountTickets).toBe(0);
        expect(cDoc.ownedVfxThemeIds).toContain('warm-wood-origin');

        // 默认 useDiscountTicket=false：原价扣豆、不扣券（既有单测兼容门）。
        const d = metaRig({ coins: 350, stampDiscountTickets: 1, stampCraftsmanTierGranted: true });
        expect(d.ms.buyVfxTheme('warm-wood-origin')).toBe(true);
        expect(d.ms.coins).toBe(0);
        expect(d.ms.stampDiscountTickets).toBe(1);
        // 0 券即便传 true 仍按原价。
        const e = metaRig({ coins: 350, stampDiscountTickets: 0, stampCraftsmanTierGranted: true });
        expect(e.ms.buyVfxTheme('warm-wood-origin', true)).toBe(true);
        expect(e.ms.coins).toBe(0);
        expect(e.ms.stampDiscountTickets).toBe(0);
    });

    it('余额不足（314 < 315）与未知价目：返 false、零扣豆零扣券零写盘', () => {
        const { storage, ms } = metaRig({ coins: 314, stampDiscountTickets: 1, stampCraftsmanTierGranted: true });
        const before = storage.get(META_KEY);
        expect(ms.buyVfxTheme('warm-wood-origin', true)).toBe(false);
        expect(ms.coins).toBe(314);
        expect(ms.stampDiscountTickets).toBe(1);
        expect(ms.ownsVfxTheme('warm-wood-origin')).toBe(false);
        expect(storage.get(META_KEY)).toBe(before);
        expect(ms.buyVfxTheme('bogus', true)).toBe(false);
        expect(storage.get(META_KEY)).toBe(before);
    });

    it('壳层三类装扮确认页（券余额 1）：均显 9 折实付与余券提示，确认按折后价扣豆扣 1 券', () => {
        // 光效托盘：暖木原韵 350 → 315。
        const rVfx = rig({ seedMeta: { ...QUIET_SEED, coins: 1000, stampDiscountTickets: 1 } });
        openSkins(rVfx.shell);
        expect(tapButton(rVfx.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(rVfx.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);
        expect(rVfx.shell.overlay).toBe('skin-confirm');
        let texts = textsOf(settledFrame(rVfx.shell));
        expect(texts).toContain('原价 350 → 9折实付 315 豆');
        expect(texts).toContain('已启用良工 9 折券（余 1 张）');
        expect(texts).not.toContain('确定消耗 350 豆子解锁该光效托盘吗？');
        expect(tapButton(rVfx.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(true);
        expect(rVfx.shell.meta!.coins).toBe(1000 - discountedCosmeticPrice(350, true));
        expect(rVfx.shell.meta!.coins).toBe(685);
        expect(rVfx.shell.meta!.stampDiscountTickets).toBe(0);
        expect(rVfx.shell.meta!.ownsVfxTheme('warm-wood-origin')).toBe(true);
        expect(rVfx.shell.play.vfxThemeId).toBe('warm-wood-origin');
        rVfx.shell.dispose();

        // 台面垫：cool-violet 150 → 135。
        const matPrice = SKIN_PRICES_COINS['cool-violet']!;
        expect(matPrice).toBe(150);
        expect(registeredSkins()[1]!.id).toBe('cool-violet');
        const rMat = rig({ seedMeta: { ...QUIET_SEED, coins: 1000, stampDiscountTickets: 1 } });
        openSkins(rMat.shell);
        expect(tapButton(rMat.shell, 'skins', 'skins-tab-mat')).toBe(true);
        expect(tapButton(rMat.shell, 'skins', 'skin-tap', 1, 'buy', 'table-mat', 0)).toBe(true);
        expect(rMat.shell.overlay).toBe('skin-confirm');
        texts = textsOf(settledFrame(rMat.shell));
        expect(texts).toContain(`原价 ${matPrice} → 9折实付 ${discountedCosmeticPrice(matPrice, true)} 豆`);
        expect(texts).toContain('原价 150 → 9折实付 135 豆');
        expect(texts).toContain('已启用良工 9 折券（余 1 张）');
        expect(tapButton(rMat.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-mat', 'table-mat')).toBe(true);
        expect(rMat.shell.meta!.coins).toBe(1000 - discountedCosmeticPrice(matPrice, true));
        expect(rMat.shell.meta!.coins).toBe(865);
        expect(rMat.shell.meta!.stampDiscountTickets).toBe(0);
        expect(rMat.shell.meta!.ownsSkin('cool-violet')).toBe(true);
        expect(rMat.shell.play.skinId).toBe('cool-violet');
        rMat.shell.dispose();

        // 珠面：slot 1 = matte，200 → 180。
        const beadId = skinHallStyleIds()[1]!;
        const beadPrice = BEAD_STYLE_PRICES_COINS[beadId]!;
        expect(beadId).not.toBe(DEFAULT_BEAD_STYLE_ID);
        const rBead = rig({ seedMeta: { ...QUIET_SEED, coins: 1000, stampDiscountTickets: 1 } });
        openSkins(rBead.shell);
        expect(tapButton(rBead.shell, 'skins', 'skin-tap', 1, 'buy', 'bead-style', 0)).toBe(true);
        expect(rBead.shell.overlay).toBe('skin-confirm');
        const beadFrame = settledFrame(rBead.shell);
        texts = textsOf(beadFrame);
        expect(texts).toContain(`原价 ${beadPrice} → 9折实付 ${discountedCosmeticPrice(beadPrice, true)} 豆`);
        expect(texts).toContain('原价 200 → 9折实付 180 豆');
        expect(texts).toContain('已启用良工 9 折券（余 1 张）');
        // `[T-Fix-02]` 珠面 9 折确认页纵深非重叠几何断言 + 新锚位校验。
        const beadTextCmds = beadFrame.filter(
            (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text',
        );
        const textCmdWith = (needle: string) => {
            const found = beadTextCmds.find((c) => c.text.includes(needle));
            if (!found) throw new Error(`未找到确认页文案：${needle}`);
            return found;
        };
        const promptCmd = textCmdWith('9折实付');
        const discountCmd = textCmdWith('已启用良工 9 折券');
        const trialCmd = textCmdWith('看视频免费试用 1 局');
        expect(promptCmd.y - discountCmd.y, '提示行与 9 折副行净空').toBeGreaterThanOrEqual(28);
        expect(discountCmd.y - trialCmd.y, '9 折副行与试用余量行净空').toBeGreaterThanOrEqual(24);
        const beadContent = computeDialogLayout('medium', 3, false).content;
        expect(textCmdWith(beadStyleLabel(beadId)).y).toBeCloseTo(beadContent.y + beadContent.h * 0.51, 6);
        expect(promptCmd.y).toBeCloseTo(beadContent.y + beadContent.h * 0.35, 6);
        expect(discountCmd.y).toBeCloseTo(beadContent.y + beadContent.h * 0.21, 6);
        expect(trialCmd.y).toBeCloseTo(beadContent.y + beadContent.h * (24 / 256), 6);
        expect(tapButton(rBead.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy', 'bead-style')).toBe(true);
        expect(rBead.shell.meta!.coins).toBe(1000 - discountedCosmeticPrice(beadPrice, true));
        expect(rBead.shell.meta!.coins).toBe(820);
        expect(rBead.shell.meta!.stampDiscountTickets).toBe(0);
        expect(rBead.shell.meta!.ownsBeadStyle(beadId)).toBe(true);
        expect(rBead.shell.play.beadStyle).toBe(beadId);
        rBead.shell.dispose();
    });

    it('壳层三类装扮确认页（券余额 0）：完全隐藏原价 / 9折 / 良工文案，按原价扣豆', () => {
        const rVfx = rig({ seedMeta: { ...QUIET_SEED, coins: 1000, stampDiscountTickets: 0 } });
        openSkins(rVfx.shell);
        expect(tapButton(rVfx.shell, 'skins', 'skins-tab-vfx')).toBe(true);
        expect(tapButton(rVfx.shell, 'skins', 'skin-tap', 1, 'buy', 'vfx-tray', 0)).toBe(true);
        const vfxTexts = textsOf(settledFrame(rVfx.shell));
        expect(vfxTexts).toContain('确定消耗 350 豆子解锁该光效吗？');
        expect(vfxTexts.some((t) => t.includes('9折') || t.includes('良工') || t.includes('原价'))).toBe(false);
        expect(tapButton(rVfx.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-vfx', 'vfx-tray')).toBe(true);
        expect(rVfx.shell.meta!.coins).toBe(1000 - 350);
        expect(rVfx.shell.meta!.stampDiscountTickets).toBe(0);
        rVfx.shell.dispose();

        const rMat = rig({ seedMeta: { ...QUIET_SEED, coins: 1000, stampDiscountTickets: 0 } });
        openSkins(rMat.shell);
        expect(tapButton(rMat.shell, 'skins', 'skins-tab-mat')).toBe(true);
        expect(tapButton(rMat.shell, 'skins', 'skin-tap', 1, 'buy', 'table-mat', 0)).toBe(true);
        const matTexts = textsOf(settledFrame(rMat.shell));
        expect(matTexts).toContain('确定消耗 150 豆子解锁该台面垫吗？');
        expect(matTexts.some((t) => t.includes('9折') || t.includes('良工') || t.includes('原价'))).toBe(false);
        expect(tapButton(rMat.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-mat', 'table-mat')).toBe(true);
        expect(rMat.shell.meta!.coins).toBe(1000 - 150);
        expect(rMat.shell.meta!.stampDiscountTickets).toBe(0);
        rMat.shell.dispose();

        const rBead = rig({ seedMeta: { ...QUIET_SEED, coins: 1000, stampDiscountTickets: 0 } });
        openSkins(rBead.shell);
        expect(tapButton(rBead.shell, 'skins', 'skin-tap', 1, 'buy', 'bead-style', 0)).toBe(true);
        const beadZeroFrame = settledFrame(rBead.shell);
        const beadTexts = textsOf(beadZeroFrame);
        expect(beadTexts).toContain('确定消耗 200 豆子解锁该豆面吗？');
        expect(beadTexts.some((t) => t.includes('9折') || t.includes('良工') || t.includes('原价'))).toBe(false);
        // `[T-Fix-02]` 0 券态原锚位不变（0.43 / 0.27 + 试用行旧比例）。
        const beadIdZero = skinHallStyleIds()[1]!;
        const beadZeroCmds = beadZeroFrame.filter(
            (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text',
        );
        const beadZeroContent = computeDialogLayout('medium', 3, false).content;
        const zeroNameCmd = beadZeroCmds.find((c) => c.text === beadStyleLabel(beadIdZero));
        const zeroPromptCmd = beadZeroCmds.find((c) => c.text === '确定消耗 200 豆子解锁该豆面吗？');
        const zeroTrialCmd = beadZeroCmds.find((c) => c.text.includes('看视频免费试用 1 局'));
        expect(zeroNameCmd).toBeDefined();
        expect(zeroPromptCmd).toBeDefined();
        expect(zeroTrialCmd).toBeDefined();
        expect(zeroNameCmd!.y).toBeCloseTo(beadZeroContent.y + beadZeroContent.h * 0.43, 6);
        expect(zeroPromptCmd!.y).toBeCloseTo(beadZeroContent.y + beadZeroContent.h * 0.27, 6);
        expect(zeroTrialCmd!.y).toBeCloseTo(beadZeroContent.y + beadZeroContent.h * (24 / 256), 6);
        expect(tapButton(rBead.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy', 'bead-style')).toBe(true);
        expect(rBead.shell.meta!.coins).toBe(1000 - 200);
        expect(rBead.shell.meta!.stampDiscountTickets).toBe(0);
        rBead.shell.dispose();
    });
});

// ══════════════════════════════════════════════════════════════ S7 存档降级与 CRDT 云合并

describe('WXG-T-1357 S7 —— 存档降级、零升版与 CRDT 云合并', () => {
    it('版本冻结：SAVE_VERSION === 7、META_SAVE_VERSION === 3；出厂默认含新三字段', () => {
        expect(SAVE_VERSION).toBe(7);
        expect(META_SAVE_VERSION).toBe(3);
        expect(defaultBeadsSave().settings.vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(defaultBeadsSave().settings.vfxThemeId).toBe('classic');
        const meta = defaultBeadsMeta();
        expect(meta.ownedVfxThemeIds).toEqual([DEFAULT_VFX_THEME_ID]);
        expect(meta.stampDiscountTickets).toBe(0);
        expect(meta.stampCraftsmanTierGranted).toBe(false);
    });

    it('normalizeSettings：非法 / 缺失 vfxThemeId 回落 classic，合法保留', () => {
        const base = defaultBeadsSave().settings;
        expect(normalizeSettings({ ...base, vfxThemeId: 'bogus' }).vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(normalizeSettings({ ...base, vfxThemeId: 123 }).vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(normalizeSettings({ ...base, vfxThemeId: '' }).vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(normalizeSettings({ ...base, vfxThemeId: 'toString' }).vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        const noField: Record<string, unknown> = { ...base };
        delete noField['vfxThemeId'];
        expect(normalizeSettings(noField).vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(normalizeSettings({ ...base, vfxThemeId: 'gold-stardust' }).vfxThemeId).toBe('gold-stardust');
        expect(normalizeSettings({ ...base, vfxThemeId: 'window-sakura' }).vfxThemeId).toBe('window-sakura');
    });

    it('normalizeBeadsMeta：ownedVfxThemeIds 去重保序保底 classic、tickets 钳 [0,99]、granted 取布尔', () => {
        const raw = {
            ...defaultBeadsMeta(),
            ownedVfxThemeIds: ['window-sakura', 'bogus', 'classic', 'window-sakura', 7],
            stampDiscountTickets: 150,
            stampCraftsmanTierGranted: 'yes',
        };
        const { meta, changed } = normalizeBeadsMeta(raw);
        expect(changed).toBe(true);
        expect(meta.ownedVfxThemeIds).toEqual(['classic', 'window-sakura']);
        expect(meta.stampDiscountTickets).toBe(STAMP_DISCOUNT_TICKET_MAX);
        expect(meta.stampCraftsmanTierGranted).toBe(false);

        const dirty = normalizeBeadsMeta({
            ...defaultBeadsMeta(),
            ownedVfxThemeIds: 'not-an-array',
            stampDiscountTickets: -5,
            stampCraftsmanTierGranted: true,
        });
        expect(dirty.meta.ownedVfxThemeIds).toEqual(['classic']);
        expect(dirty.meta.stampDiscountTickets).toBe(0);
        expect(dirty.meta.stampCraftsmanTierGranted).toBe(true);

        const frac = normalizeBeadsMeta({ ...defaultBeadsMeta(), stampDiscountTickets: 3.7 });
        expect(frac.meta.stampDiscountTickets).toBe(3);
        const nan = normalizeBeadsMeta({ ...defaultBeadsMeta(), stampDiscountTickets: Number.NaN });
        expect(nan.meta.stampDiscountTickets).toBe(0);

        // 干净出厂档不回写。
        const clean = normalizeBeadsMeta(defaultBeadsMeta());
        expect(clean.changed).toBe(false);
        expect(clean.meta.ownedVfxThemeIds).toEqual(['classic']);
    });

    it('mergeBeadsMeta：owned 并集保底 classic、granted 单调 ||、tickets 较新端 LWW 并钳 99', () => {
        const base = defaultBeadsMeta();
        const local = {
            ...base,
            ownedVfxThemeIds: ['classic', 'window-sakura'],
            stampCraftsmanTierGranted: true,
            stampDiscountTickets: 2,
        };
        const remote = {
            ...base,
            ownedVfxThemeIds: ['window-sakura', 'gold-stardust', 'bogus'],
            stampCraftsmanTierGranted: false,
            stampDiscountTickets: 5,
        };

        const remoteNewer = mergeBeadsMeta(local, remote, { localUpdatedAt: 1000, remoteUpdatedAt: 3000 });
        const ownedR = remoteNewer.ownedVfxThemeIds ?? [];
        expect(ownedR[0]).toBe('classic');
        expect([...ownedR].sort()).toEqual(['classic', 'gold-stardust', 'window-sakura']);
        expect(remoteNewer.stampCraftsmanTierGranted).toBe(true);
        expect(remoteNewer.stampDiscountTickets).toBe(5);

        const localNewer = mergeBeadsMeta(local, remote, { localUpdatedAt: 3000, remoteUpdatedAt: 1000 });
        expect(localNewer.stampDiscountTickets).toBe(2);
        expect(localNewer.stampCraftsmanTierGranted).toBe(true);
        expect(localNewer.ownedVfxThemeIds ?? []).toEqual(expect.arrayContaining(['classic', 'window-sakura', 'gold-stardust']));

        // 远端较新且超上限 ⇒ normalize 收尾钳 99。
        const over = mergeBeadsMeta(base, { ...base, stampDiscountTickets: 150 }, { localUpdatedAt: 0, remoteUpdatedAt: 10 });
        expect(over.stampDiscountTickets).toBe(STAMP_DISCOUNT_TICKET_MAX);
        // 双端均未列 classic（脏远端）⇒ 收尾 normalize 仍保底 classic 居首。
        const noClassic = mergeBeadsMeta(
            { ...base, ownedVfxThemeIds: ['window-sakura'] },
            { ...base, ownedVfxThemeIds: ['celadon-ripple'] },
        );
        expect(noClassic.ownedVfxThemeIds?.[0]).toBe('classic');
        expect([...(noClassic.ownedVfxThemeIds ?? [])].sort()).toEqual(['celadon-ripple', 'classic', 'window-sakura']);
    });

    it('未拥有 / 未注册 vfxThemeId：wearVfxTheme 零写档且当前主题不变', () => {
        const r = rig({ seedMeta: { ...QUIET_SEED, coins: 0, ownedVfxThemeIds: [DEFAULT_VFX_THEME_ID] } });
        expect(r.shell.play.vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        const saveBefore = r.storage.get(SAVE_KEY);
        r.shell.play.wearVfxTheme('gold-stardust');
        expect(r.shell.play.vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        r.shell.play.wearVfxTheme('bogus');
        expect(r.shell.play.vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        // 已穿戴同款：仍零写档。
        r.shell.play.wearVfxTheme(DEFAULT_VFX_THEME_ID);
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        r.shell.dispose();
    });
});

// ══════════════════════════════════════════════════════════════ 静态门与 K-186

function drawCommands(draw: (builder: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    draw(b);
    return b.end().commands;
}

function expectK186(idle: readonly DrawCommand[], anim: readonly DrawCommand[], geo: ModalFrameGeometry, label: string): void {
    expect(anim.length, label).toBe(idle.length);
    const tol = 32 * Math.abs(1 - geo.scale) + 1e-9;
    const near = (got: number, want: number, name: string) => {
        expect(Math.abs(got - want), name).toBeLessThanOrEqual(tol);
    };
    for (let i = 0; i < idle.length; i += 1) {
        const a = anim[i]!;
        const b = idle[i]!;
        expect(a.kind, `${label}#${i}`).toBe(b.kind);
        if (a.kind === 'rect' || a.kind === 'blit') {
            const bb = b as Extract<DrawCommand, { kind: 'rect' | 'blit' }>;
            expect(a.w, `${label}#${i} w > 0`).toBeGreaterThan(0);
            expect(a.h, `${label}#${i} h > 0`).toBeGreaterThan(0);
            near(a.x, frameX(geo, bb.x), `${label}#${i} x`);
            near(a.y, frameY(geo, bb.y), `${label}#${i} y`);
            near(a.w, frameLen(geo, bb.w), `${label}#${i} w`);
            near(a.h, frameLen(geo, bb.h), `${label}#${i} h`);
        } else if (a.kind === 'text') {
            const bb = b as Extract<DrawCommand, { kind: 'text' }>;
            near(a.x, frameX(geo, bb.x), `${label}#${i} text.x`);
            near(a.y, frameY(geo, bb.y), `${label}#${i} text.y`);
            expect(a.font).toBe(frameFont(geo, bb.font ?? ''));
        } else if (a.kind === 'circle') {
            const bb = b as Extract<DrawCommand, { kind: 'circle' }>;
            near(a.x, frameX(geo, bb.x), `${label}#${i} circle.x`);
            near(a.y, frameY(geo, bb.y), `${label}#${i} circle.y`);
            near(a.r, frameLen(geo, bb.r), `${label}#${i} circle.r`);
        } else if (a.kind === 'line') {
            const bb = b as Extract<DrawCommand, { kind: 'line' }>;
            near(a.x1, frameX(geo, bb.x1), `${label}#${i} line.x1`);
            near(a.y1, frameY(geo, bb.y1), `${label}#${i} line.y1`);
            near(a.x2, frameX(geo, bb.x2), `${label}#${i} line.x2`);
            near(a.y2, frameY(geo, bb.y2), `${label}#${i} line.y2`);
        }
    }
}

describe('WXG-T-1357 静态门 —— 零裸 hex / L3 / L4 / K-186', () => {
    it('view/ 与 game/ 相关源码（去注释）零裸 hex 色值（白名单仅 config/vfx-themes.ts）', () => {
        const files = [
            '../src/view/play-page.ts',
            '../src/view/skins-content.ts',
            '../src/view/wood-controls.ts',
            '../src/view/skins-geometry.ts',
            '../src/view/meta-layout.ts',
            '../src/game/beads-shell.ts',
            '../src/game/meta-state.ts',
            '../src/game/meta-save-schema.ts',
            '../src/game/cloud-sync.ts',
            '../src/game/save-schema.ts',
            '../src/game/beads-game.ts',
            '../src/game/state.ts',
            '../src/game/beads-game/game-settings.ts',
            '../src/game/beads-game/snapshot-projection.ts',
        ];
        for (const rel of files) {
            const src = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
            expect(src, rel).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        }
        // 阳性对照：白名单数据表内确实存在 hex（说明扫描器可命中）。
        const table = readFileSync(fileURLToPath(new URL('../src/config/vfx-themes.ts', import.meta.url)), 'utf8');
        expect(table).toMatch(/#[0-9a-fA-F]{6}\b/);
    });

    it('L3 / L4：新增与修改源码无 import cc、无 Math.random()', () => {
        const files = [
            '../src/config/vfx-themes.ts',
            '../src/view/play-page.ts',
            '../src/view/skins-content.ts',
            '../src/view/wood-controls.ts',
            '../src/view/skins-geometry.ts',
            '../src/view/meta-layout.ts',
            '../src/game/beads-shell.ts',
            '../src/game/meta-state.ts',
            '../src/game/meta-save-schema.ts',
            '../src/game/cloud-sync.ts',
            '../src/game/save-schema.ts',
            '../src/game/beads-game.ts',
            '../src/game/state.ts',
            '../src/game/beads-game/game-settings.ts',
            '../src/game/beads-game/snapshot-projection.ts',
        ];
        for (const rel of files) {
            const raw = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
            const src = raw
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
            expect(src, `${rel} 禁 cc`).not.toMatch(/(?:import|from)\s+['"]cc['"]/);
            expect(src, `${rel} 禁 Math.random`).not.toMatch(/Math\.random\s*\(/);
        }
    });

    it('K-186：drawWoodTripleTabs / drawVfxThemeCard 在补间缩放下满足 a = c + (b − c)·s', () => {
        const tall = computeDialogLayout('tall', 0, true);
        const content = tall.content;
        const tabs3 = skins3TabBoxes(content);
        const card = skinCardBoxesFor(content, 'vfx-tray', 0)[0]!;
        const s = sampleDialogMotion('opening', 0.5, false).scale;
        expect(s).not.toBe(1);
        const geo = dialogFrameGeometry(tall.plate, s);

        const tabIdle = drawCommands((b) => drawWoodTripleTabs(
            b, tabs3[0], tabs3[1], tabs3[2], '珠面', '台面垫', '光效托盘', 2, null, false,
        ));
        const tabAnim = drawCommands((b) => drawWoodTripleTabs(
            b, tabs3[0], tabs3[1], tabs3[2], '珠面', '台面垫', '光效托盘', 2, null, false, geo,
        ));
        expectK186(tabIdle, tabAnim, geo, 'drawWoodTripleTabs');
        const fills = new Set(rectsOf(tabIdle).map((r) => r.fill));
        expect(fills.has(WOOD_CONTROL_INK.amberTabTop)).toBe(true);
        expect(fills.has(WOOD_CONTROL_INK.cancelBg)).toBe(true);

        const cardIdle = drawCommands((b) => drawVfxThemeCard(
            b, card, 2, 'classic', DEFAULT_BEAD_STYLE_ID, false, false,
        ));
        const cardAnim = drawCommands((b) => drawVfxThemeCard(
            b, card, 2, 'classic', DEFAULT_BEAD_STYLE_ID, false, false, geo,
        ));
        expectK186(cardIdle, cardAnim, geo, 'drawVfxThemeCard');
    });
});
