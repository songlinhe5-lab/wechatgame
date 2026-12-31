/**
 * `[WXG-T-1492]` 方案 C 回归单测：
 *  1. 收集装裱快照首通固化（beadStyle / skinId / matVariant），换装复刷不覆写；
 *  2. 旧档无装裱字段向后兼容不崩溃；
 *  3. CRDT `mergeBeadsSave` 保留最早首通时间，同时按 `remadeAtMs ?? clearedAtMs` LWW 合并装裱样式；
 *  4. 展厅 30 豆重制闭环：样式未变不扣豆、豆子不足不扣豆、豆足扣 30 豆更新快照；
 *  5. 镂空 9-slice 橡木相框 + 玻璃斜反光 + 展厅墙/详情/海报同源绘制。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AudioScheduler, EventBus, InputManager, NodePlatform, NullAssetProvider, NullAudioBackend, RenderModelBuilder, Viewport, createRng, type BlitCommand, type EventMap, type GameServices } from '@wxgame/framework';
import { TABLE_MAT_TEXTURES } from '../src/config/skins/mat-variants.js';
import { DIALOG_CONTENT_TEXTURES } from '../src/config/tuning/dialog.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { mergeBeadsSave } from '../src/game/cloud-sync/crdt-merge.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave, normalizeBeadsSave, type FirstClearRecord } from '../src/game/save-schema.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { drawThumbOutline } from '../src/view/bead-outline.js';
import { GALLERY_REMAKE_COST_COINS, drawGalleryMatBackdrop, drawHollowGalleryFrame, drawMuseumGlassSheen, ironedFinishForStyle } from '../src/view/gallery-artwork-frame.js';
import { drawBeadFace } from '../src/view/menu-signage.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

function fillBoard(harness: Harness): void {
    const grid = harness.game.grid;
    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            if (!grid.isFillable(r, c)) continue;
            const slot = harness.game.giveTrayBead(grid.requiredColor(r, c));
            if (slot < 0) throw new Error(`tray full at (${r},${c})`);
            harness.game.selectTraySlot(slot);
            if (!harness.game.tapGridCell(r, c)) throw new Error(`place failed at (${r},${c})`);
        }
    }
}

function shellRig(coins: number) {
    const saveKey = 'wxgame.beads.test.wxg1492-shell-save';
    const metaKey = 'wxgame.beads.test.wxg1492-shell-meta';
    const keys = levelIdentityKeys(LEVELS);
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const events = new EventBus<EventMap>();
    const services: GameServices = {
        events, input: new InputManager(), storage,
        audio: new AudioScheduler(new NullAudioBackend()),
        rng: createRng('wxg1492-test'), viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(), platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const save = defaultBeadsSave();
    save.starsByUid[keys[0]!] = 3;
    save.firstClearByUid[keys[0]!] = {
        elapsedMs: 11000, stars: 3, clearedAtMs: 1000,
        beadStyle: 'facet-4', skinId: 'warm-paper', matVariant: 'a',
    };
    storage.set(saveKey, JSON.stringify(save));
    const meta = defaultBeadsMeta();
    meta.coins = coins;
    meta.ownedBeadStyleIds = ['facet-4', 'pearl'];
    meta.ownedSkinIds = ['warm-paper', 'sakura-linen'];
    storage.set(metaKey, JSON.stringify(meta));
    const shell = new BeadsShell({
        clock: () => 50000, initialScreen: 'menu', metaKey,
        play: { saveKey },
    });
    shell.init(services);
    return { shell, metaKey, storage };
}

afterEach(() => {
    setMenuBitmapResolver(undefined);
});

describe('WXG-T-1492 收集装裱快照固化、CRDT LWW 与 30 豆重制', () => {
    it('首通自动固化 beadStyle / skinId / matVariant，换装复刷不覆写，remakeGalleryArtwork 更新样式', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1492-freeze',
        });
        h.game.wearBeadStyle('facet-4');
        h.game.wearSkin('sakura-linen');
        fillBoard(h);

        const fc1 = h.game.firstClearForLevel(0)!;
        expect(fc1).toBeDefined();
        expect(fc1.beadStyle).toBe('facet-4');
        expect(fc1.skinId).toBe('sakura-linen');
        expect(fc1.matVariant).toBe('a');
        expect(fc1.remadeAtMs).toBeUndefined();

        // 换装复刷同关：定格快照纹丝不动
        h.game.wearBeadStyle('pearl');
        h.game.wearSkin('cool-violet');
        h.game.retryLevel();
        fillBoard(h);

        const fc2 = h.game.firstClearForLevel(0)!;
        expect(fc2.beadStyle).toBe('facet-4');
        expect(fc2.skinId).toBe('sakura-linen');
        expect(fc2.matVariant).toBe('a');
        expect(fc2.clearedAtMs).toBe(fc1.clearedAtMs);

        // 显式重制：保留首通指标，仅更新装裱快照与 remadeAtMs
        expect(h.game.remakeGalleryArtwork(0, 'pearl', 'cool-violet', 'c')).toBe(true);
        const fc3 = h.game.firstClearForLevel(0)!;
        expect(fc3.clearedAtMs).toBe(fc1.clearedAtMs);
        expect(fc3.elapsedMs).toBe(fc1.elapsedMs);
        expect(fc3.beadStyle).toBe('pearl');
        expect(fc3.skinId).toBe('cool-violet');
        expect(fc3.matVariant).toBe('c');
        expect(fc3.remadeAtMs).toBeGreaterThan(0);
    });

    it('旧档无装裱字段向后兼容且合法字段原样保留', () => {
        const keys = ['L00001'];
        const raw = {
            ...defaultBeadsSave(),
            firstClearByUid: {
                L00001: { elapsedMs: 12000, stars: 3, clearedAtMs: 1000 } satisfies FirstClearRecord,
            },
        };
        const res = normalizeBeadsSave(raw, 1, keys);
        expect(res.save.firstClearByUid['L00001']).toEqual({ elapsedMs: 12000, stars: 3, clearedAtMs: 1000 });
    });

    it('mergeBeadsSave 保留最早首通时间并按 remadeAtMs LWW 合并装裱快照', () => {
        const keys = ['L00001'];
        const base = defaultBeadsSave();
        const local = {
            ...base,
            firstClearByUid: {
                L00001: { elapsedMs: 9000, stars: 3, clearedAtMs: 1000, beadStyle: 'facet-4', skinId: 'warm-paper', matVariant: 'a' as const },
            },
        };
        const remote = {
            ...base,
            firstClearByUid: {
                L00001: { elapsedMs: 15000, stars: 2, clearedAtMs: 5000, beadStyle: 'pearl', skinId: 'sakura-linen', matVariant: 'b' as const, remadeAtMs: 8000 },
            },
        };
        const merged = mergeBeadsSave(local, remote, keys);
        expect(merged.firstClearByUid['L00001']).toEqual({
            elapsedMs: 9000,
            stars: 3,
            clearedAtMs: 1000,
            beadStyle: 'pearl',
            skinId: 'sakura-linen',
            matVariant: 'b',
            remadeAtMs: 8000,
        });
    });

    it('BeadsShell 展厅重制闭环：样式未变不扣豆、豆不足不扣豆、豆足扣 30 豆并更新快照', () => {
        // 1. 豆不足（20 < 30）
        const poor = shellRig(20);
        (poor.shell as unknown as { _galleryDaily: { openGallery(): void; openGalleryCard(slot: number): boolean; remakeGalleryCardArtwork(): boolean } })._galleryDaily.openGallery();
        (poor.shell as unknown as { _galleryDaily: { openGalleryCard(slot: number): boolean } })._galleryDaily.openGalleryCard(0);
        // 样式未变 → false，零扣豆
        expect((poor.shell as unknown as { _galleryDaily: { remakeGalleryCardArtwork(): boolean } })._galleryDaily.remakeGalleryCardArtwork()).toBe(false);
        expect(poor.shell.meta!.coins).toBe(20);
        // 换上新桌垫再试 → 豆不足仍 false，零扣豆
        poor.shell.play.wearSkin('sakura-linen');
        expect((poor.shell as unknown as { _galleryDaily: { remakeGalleryCardArtwork(): boolean } })._galleryDaily.remakeGalleryCardArtwork()).toBe(false);
        expect(poor.shell.meta!.coins).toBe(20);
        expect(poor.shell.play.firstClearForLevel(0)?.skinId).toBe('warm-paper');

        // 2. 豆充足（50 >= 30）
        const rich = shellRig(50);
        const gd = (rich.shell as unknown as { _galleryDaily: { openGallery(): void; openGalleryCard(slot: number): boolean; remakeGalleryCardArtwork(): boolean } })._galleryDaily;
        gd.openGallery();
        gd.openGalleryCard(0);
        rich.shell.play.wearSkin('sakura-linen');
        expect(gd.remakeGalleryCardArtwork()).toBe(true);
        expect(rich.shell.meta!.coins).toBe(20);
        expect(rich.shell.play.firstClearForLevel(0)?.skinId).toBe('sakura-linen');
        expect(rich.shell.play.firstClearForLevel(0)?.remadeAtMs).toBe(50000);
    });

    it('GALLERY_REMAKE_COST_COINS === 30 且镂空 9-slice 橡木相框与玻璃原语发出正确图元', () => {
        expect(GALLERY_REMAKE_COST_COINS).toBe(30);
        setMenuBitmapResolver((id) => id === DIALOG_CONTENT_TEXTURES.galleryFrameCard);
        const b = new RenderModelBuilder(750, 1334);
        b.begin();
        drawGalleryMatBackdrop(b, 'warm-paper', 'a', 100, 100, 220, 220);
        drawHollowGalleryFrame(b, 88, 88, 244, 244, 1, true);
        drawMuseumGlassSheen(b, 112, 112, 196, 196, 0.8, 8, true, 0);
        const cmds = b.end().commands;
        const frameBlit = cmds.find((c): c is BlitCommand => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.galleryFrameCard);
        expect(frameBlit).toBeDefined();
        expect(frameBlit!.back).toBe(true);
        expect(cmds.filter((c) => c.kind === 'polygon' && !c.back).length).toBeGreaterThanOrEqual(3);
    });

    it('drawGalleryMatBackdrop 在付费垫角饰就绪时绘制 tl/br 微缩角饰，showCorners=false 时跳过', () => {
        setMenuBitmapResolver((id) =>
            id === TABLE_MAT_TEXTURES.tileLinenNeutral
            || id === TABLE_MAT_TEXTURES.decorSakuraTl
            || id === TABLE_MAT_TEXTURES.decorSakuraBr,
        );
        const withCorners = new RenderModelBuilder(400, 400);
        withCorners.begin();
        drawGalleryMatBackdrop(withCorners, 'sakura-linen', 'a', 40, 40, 200, 200);
        const c1 = withCorners.end().commands.filter((c): c is BlitCommand => c.kind === 'blit').map((c) => c.textureId);
        expect(c1).toContain(TABLE_MAT_TEXTURES.tileLinenNeutral);
        expect(c1).toContain(TABLE_MAT_TEXTURES.decorSakuraTl);
        expect(c1).toContain(TABLE_MAT_TEXTURES.decorSakuraBr);

        const noCorners = new RenderModelBuilder(400, 400);
        noCorners.begin();
        drawGalleryMatBackdrop(noCorners, 'sakura-linen', 'a', 40, 40, 200, 200, false);
        const c2 = noCorners.end().commands.filter((c): c is BlitCommand => c.kind === 'blit').map((c) => c.textureId);
        expect(c2).toEqual([TABLE_MAT_TEXTURES.tileLinenNeutral]);
    });

    it('drawBeadFace ironed 态按 8 材质区分工艺、含 3D 倒角 rect 且零 circle', () => {
        expect(ironedFinishForStyle('pearl-holeless').sheenMode).toBe('pearl');
        expect(ironedFinishForStyle('celadon-crackle').sheenMode).toBe('crackle');
        const lv = simpleTestLevel();
        const renderIroned = (styleId: string) => {
            const b = new RenderModelBuilder(240, 240);
            b.begin();
            drawBeadFace(b, lv, 20, 20, 200, 200, DEFAULT_PALETTE, DEMO_BEAD_INKS, styleId, 'full', 'center', false, undefined, true);
            return b.end().commands;
        };
        const facetCmds = renderIroned('facet-4');
        const pearlCmds = renderIroned('pearl');
        const crackleCmds = renderIroned('celadon-crackle');
        expect(facetCmds.filter((c) => c.kind === 'circle').length).toBe(0);
        expect(pearlCmds.filter((c) => c.kind === 'circle').length).toBe(0);
        expect(crackleCmds.filter((c) => c.kind === 'circle').length).toBe(0);
        expect(JSON.stringify(pearlCmds)).not.toBe(JSON.stringify(facetCmds));
        expect(JSON.stringify(crackleCmds)).not.toBe(JSON.stringify(facetCmds));
        // 含边缘 3D 倒角 rect（比纯底 tile + 1 张纯色熔平块更多）
        expect(facetCmds.filter((c) => c.kind === 'rect').length).toBeGreaterThan(lv.rows * lv.cols * 2);
    });

    it('drawThumbOutline outset=true 与默认骑线缓存隔离且产出外置几何', () => {
        const lv = {
            ...simpleTestLevel(),
            id: 99, name: '单格', cols: 1, rows: 1,
            pattern: ['1'], misplaced: ['1'], swaps: [],
        };
        const renderOutline = (outset: boolean) => {
            const b = new RenderModelBuilder(200, 200);
            b.begin();
            drawThumbOutline(b, lv, 80, 120, 20, 16, DEFAULT_PALETTE.shadowInk, outset);
            return b.end().commands;
        };
        const straddle = renderOutline(false);
        const outset = renderOutline(true);
        expect(straddle.length).toBeGreaterThan(0);
        expect(outset.length).toBe(straddle.length);
        expect(JSON.stringify(outset)).not.toBe(JSON.stringify(straddle));
    });
});
