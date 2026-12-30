/**
 * `[WXG-T-1482]` 过关结算三阶段分档（首次 3★ 完整尊享版 vs 其余缩减版）与纯净物理小熨斗位图单测。
 *
 * 覆盖：
 *  1. 玩法真链分档：首通 3★ → grand(3200ms, tier=2)；1★/2★ → compact(1700ms, tier=1)；
 *     2★ 升 3★（首次 3★）→ grand；已 3★ 复刷 → compact；
 *  2. 视图纯净位图滑行：grand + bitmap ready → 拍 1 落斗 / 拍 2 对角压平 / 拍 3 抬斗淡出 / 拍 4 零遮挡；
 *     bitmap 未签发 → 零位图零程序化兜底；compact / D1 → 零熨斗；
 *  3. 纯函数双包络（3200ms vs 1700ms）与末格闭缝对齐；
 *  4. GPU `vfx-pool-runner.ts` ≤ 320L 烟花分档（tier=1 居中单组 / tier=2 三组错峰）与位图注册。
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, type BlitCommand, type RectCommand } from '@wxgame/framework';
import {
    DIALOG_CONTENT_TEXTURES,
} from '../src/config/tuning/dialog.js';
import {
    FLIGHT_TRAY_TO_BOARD_MS,
    IRON_COMPACT_FINALE_MS,
    IRON_COMPACT_LIFT_PEAK_SCALE,
    IRON_COMPACT_STAGE1_MS,
    IRON_COMPACT_STAGE2_END_MS,
    IRON_COMPACT_STAGE3_END_MS,
    IRON_FINALE_MS,
    IRON_FRAME_FIT_SCALE,
    IRON_STAGE1_MS,
    IRON_STAGE2_END_MS,
    IRON_STAGE3_END_MS,
    IRON_STAGE4_START_MS,
    IRON_SWEEPER_TEXTURE,
} from '../src/config/tuning.js';
import { VFX_EVENT_BUS_TOPIC, type VfxEmitEvent } from '../src/config/vfx-events.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { drawBeadFace } from '../src/view/menu-signage.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { ironCellFuseProgress, ironFinaleEnvelope, type IronFinaleState } from '../src/view/scene-vfx.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { computeIronMountFrame, type IronMountFrameRect } from '../src/view/play-page/shared.js';
import { DESIGN_W } from '../src/config/tuning/layout.js';
import type { BeadsSnapshot } from '../src/game/state.js';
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

function renderBlits(snap: BeadsSnapshot): BlitCommand[] {
    const builder = new RenderModelBuilder(750, 1334);
    builder.begin();
    buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return builder.end().commands.filter((c): c is BlitCommand => c.kind === 'blit');
}

afterEach(() => {
    setMenuBitmapResolver(undefined);
});

describe('WXG-T-1482 三阶段分档纯函数包络（grand 3200ms vs compact 1700ms）', () => {
    const fresh = (): IronFinaleState => ({
        active: false, stage: 0, elapsedMs: 0, sweepProgress: 0,
        paperAlpha: 0, paperDropProgress: 0, peelProgress: 0, liftScale: 1, sparkleProgress: 0,
    });

    it('compact(1700ms) 四拍段界精确且拍 4 轻抬峰值为 1.04×', () => {
        const s = fresh();
        ironFinaleEnvelope(100 / IRON_COMPACT_FINALE_MS, false, s, false);
        expect(s.stage).toBe(1);
        ironFinaleEnvelope(500 / IRON_COMPACT_FINALE_MS, false, s, false);
        expect(s.stage).toBe(2);
        expect(s.sweepProgress).toBeGreaterThan(0);
        ironFinaleEnvelope(950 / IRON_COMPACT_FINALE_MS, false, s, false);
        expect(s.stage).toBe(3);
        ironFinaleEnvelope((IRON_COMPACT_STAGE3_END_MS + (IRON_COMPACT_FINALE_MS - IRON_COMPACT_STAGE3_END_MS) * 0.5) / IRON_COMPACT_FINALE_MS, false, s, false);
        expect(s.stage).toBe(4);
        expect(s.liftScale).toBeCloseTo(IRON_FRAME_FIT_SCALE * IRON_COMPACT_LIFT_PEAK_SCALE, 5);
    });

    it('compact 与 grand 末格 (r-1,c-1) 均恰好在各自 Stage 2 终点达到 fuseP === 1，且按自上而下行序推进', () => {
        expect(ironCellFuseProgress(7, 7, 8, 8, IRON_COMPACT_STAGE2_END_MS, false, false)).toBe(1);
        expect(ironCellFuseProgress(7, 7, 8, 8, IRON_COMPACT_STAGE2_END_MS - 60, false, false)).toBeLessThan(1);
        expect(ironCellFuseProgress(7, 7, 8, 8, IRON_STAGE2_END_MS, false, true)).toBe(1);
        const midT = (IRON_STAGE1_MS + IRON_STAGE2_END_MS) * 0.5;
        expect(ironCellFuseProgress(0, 7, 8, 8, midT, false, true)).toBeGreaterThan(ironCellFuseProgress(7, 0, 8, 8, midT, false, true));
        const s = fresh();
        ironFinaleEnvelope((IRON_STAGE2_END_MS + (IRON_STAGE3_END_MS - IRON_STAGE2_END_MS)) / IRON_FINALE_MS - 0.001, false, s, true);
        expect(s.stage).toBe(3);
        expect(s.liftScale).toBeCloseTo(IRON_FRAME_FIT_SCALE, 2);
        const s4Span = IRON_FINALE_MS - IRON_STAGE4_START_MS;
        ironFinaleEnvelope((IRON_STAGE4_START_MS + s4Span * 0.26) / IRON_FINALE_MS, false, s, true);
        expect(s.liftScale).toBeCloseTo(IRON_FRAME_FIT_SCALE * 1.055, 4);
        ironFinaleEnvelope((IRON_STAGE4_START_MS + s4Span * 0.56) / IRON_FINALE_MS, false, s, true);
        expect(s.liftScale).toBeCloseTo(IRON_FRAME_FIT_SCALE * 1.015, 4);
        ironFinaleEnvelope((IRON_STAGE4_START_MS + s4Span * 0.99) / IRON_FINALE_MS, false, s, true);
        expect(s.liftScale).toBeCloseTo(IRON_FRAME_FIT_SCALE, 3);
    });
});

describe('WXG-T-1482 玩法真链分档判定：仅首次 3★ 走 grand，其余走 compact', () => {
    it('首通 3★ → grand(3200ms, tier=2)；已 3★ 复刷 → compact(1700ms, tier=1)', () => {
        const events: VfxEmitEvent[] = [];
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1482-first3-vs-repeat',
        });
        h.services.events.on(VFX_EVENT_BUS_TOPIC, (ev) => events.push({ ...(ev as VfxEmitEvent) }));

        // 第 1 次快速通关 → 首次 3★ → grand
        fillBoard(h);
        expect(h.game.phase).toBe('level-clear');
        expect(h.game.snapshot.clearStars).toBe(3);
        expect(h.game.snapshot.ironFinaleGrand).toBe(true);
        // 推进 1.9s（> compact 1700ms 但 < grand 3200ms）→ 面板仍未开
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + 1900) / 1000);
        expect(h.game.clearPanel.visible).toBe(false);
        // 再推 1.4s 过 3200ms → 面板开，阶段 4 发射 tier=2
        h.advance(1.4);
        expect(h.game.clearPanel.visible).toBe(true);
        const grandStage4 = events.filter((e) => e.kind === 'iron-finale' && e.stage === 4);
        expect(grandStage4.length).toBe(1);
        expect(grandStage4[0]!.tier).toBe(2);

        // 第 2 次重玩同关（prevStars 已为 3）→ 即使仍 3★ 也走 compact(1700ms, tier=1)
        events.length = 0;
        h.game.retryLevel();
        fillBoard(h);
        expect(h.game.snapshot.clearStars).toBe(3);
        expect(h.game.snapshot.ironFinaleGrand).toBe(false);
        // 推进 1.85s（> compact 1700ms）→ 面板直接开启，无需等到 3200ms
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + IRON_COMPACT_FINALE_MS + 150) / 1000);
        expect(h.game.clearPanel.visible).toBe(true);
        const compactStage4 = events.filter((e) => e.kind === 'iron-finale' && e.stage === 4);
        expect(compactStage4.length).toBe(1);
        expect(compactStage4[0]!.tier).toBe(1);
    });

    it('首通 2★ → compact(1700ms)；随后重玩冲到首次 3★ → 触发 grand(3200ms)', () => {
        const lvl = simpleTestLevel({ time: 60 }); // 3★ <= 36s, 2★ <= 48s
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [lvl],
            saveKey: 'wxgame.beads.test.wxg1482-2star-upgrade-3star',
        });
        // 拖到 40s 再归位 → 拿到 2★（prevStars=0 → stars=2）→ compact
        h.advance(40);
        fillBoard(h);
        expect(h.game.snapshot.clearStars).toBe(2);
        expect(h.game.snapshot.ironFinaleGrand).toBe(false);
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + IRON_COMPACT_FINALE_MS + 150) / 1000);
        expect(h.game.clearPanel.visible).toBe(true);

        // 重玩速通拿到 3★（prevStars=2 < 3 → stars=3）→ 触发 grand 完整加冕！
        h.game.retryLevel();
        fillBoard(h);
        expect(h.game.snapshot.clearStars).toBe(3);
        expect(h.game.snapshot.ironFinaleGrand).toBe(true);
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + 1900) / 1000);
        expect(h.game.clearPanel.visible).toBe(false);
        h.advance(1.4);
        expect(h.game.clearPanel.visible).toBe(true);
    });
});

describe('WXG-T-1482 物理小熨斗纯净位图滑行（零程序化兜底）', () => {
    function makeSnap(): BeadsSnapshot {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1482-view',
        });
        fillBoard(h);
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + 50) / 1000);
        return h.game.snapshot;
    }

    it('grand + 位图就绪：拍 1 落斗 → 拍 2 左上至右下对角滑行 → 拍 3 抬斗淡出 → 拍 4 消失', () => {
        setMenuBitmapResolver((id) => id === IRON_SWEEPER_TEXTURE);
        const base = makeSnap();

        const b1 = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: (IRON_STAGE1_MS * 0.5) / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(b1.length).toBe(1);
        expect(b1[0]!.alpha).toBeGreaterThan(0);
        expect(b1[0]!.alpha).toBeLessThan(1);

        const b2Early = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: (IRON_STAGE1_MS + 120) / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        const b2Late = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: (IRON_STAGE2_END_MS - 120) / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(b2Early.length).toBe(1);
        expect(b2Late.length).toBe(1);
        expect(b2Early[0]!.alpha).toBe(1);
        // 固定居中 S 形往返示意：严锁画面中心区（不飞出屏幕边缘）且纵向自上而下推进
        expect(b2Early[0]!.x).toBeGreaterThan(150);
        expect(b2Early[0]!.x).toBeLessThan(550);
        expect(b2Late[0]!.x).toBeGreaterThan(150);
        expect(b2Late[0]!.x).toBeLessThan(550);
        expect(b2Late[0]!.y).toBeLessThan(b2Early[0]!.y); // Y-up：自上而下推进

        const b3Mid = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: (IRON_STAGE2_END_MS + 150) / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(b3Mid.length).toBe(1);
        expect(b3Mid[0]!.alpha).toBeLessThan(1);

        const b3Done = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: (IRON_STAGE3_END_MS - 30) / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(b3Done.length).toBe(0);

        const b4 = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: (IRON_STAGE4_START_MS + 200) / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(b4.length).toBe(0);
    });

    it('位图未就绪 / compact / reduceMotion 均严禁绘制熨斗位图或程序化兜底', () => {
        const base = makeSnap();
        // 1. 位图未就绪（零兜底）
        setMenuBitmapResolver(() => false);
        const noTex = renderBlits({ ...base, ironFinaleGrand: true, waveProgress: 700 / IRON_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(noTex.length).toBe(0);

        // 2. 位图就绪但 compact 档 → 零熨斗
        setMenuBitmapResolver((id) => id === IRON_SWEEPER_TEXTURE);
        const compact = renderBlits({ ...base, ironFinaleGrand: false, waveProgress: (IRON_COMPACT_STAGE1_MS + 200) / IRON_COMPACT_FINALE_MS }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(compact.length).toBe(0);

        // 3. 位图就绪但 reduceMotion → 零熨斗
        const rm = renderBlits({ ...base, ironFinaleGrand: true, reduceMotion: true, waveProgress: 0.5 }).filter((c) => c.textureId === IRON_SWEEPER_TEXTURE);
        expect(rm.length).toBe(0);
    });
});

describe('WXG-T-1482 Cocos 位图注册、资产与烟花分档静态契约', () => {
    const repoRoot = path.resolve(import.meta.dirname, '../../..');

    it('纯净小熨斗位图已落盘且体量紧凑（< 20KB），beads-blit-carrier 已注册', () => {
        const pngPath = path.join(repoRoot, 'games/beads/cocos/assets/textures/vfx_iron_sweeper.png');
        expect(fs.existsSync(pngPath)).toBe(true);
        const stat = fs.statSync(pngPath);
        expect(stat.size).toBeGreaterThan(2000);
        expect(stat.size).toBeLessThan(20000);

        const carrier = fs.readFileSync(path.join(repoRoot, 'games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts'), 'utf8');
        expect(carrier).toContain("[IRON_SWEEPER_TEXTURE]: { path: 'vfx_iron_sweeper' }");
    });

    it('vfx-pool-runner.ts 严格 ≤ 320L 且按 ev.tier === 1 分派双侧高定礼花炮规模；vfx-theme-loader 禁动态合图', () => {
        const runner = fs.readFileSync(path.join(repoRoot, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts'), 'utf8');
        expect(runner.split('\n').length).toBeLessThanOrEqual(320);
        expect(runner).toContain('const compact = ev.tier === 1');
        expect(runner).toContain('IRON_POPPER_PAL');
        expect(runner).toContain('Math.max(64, VFX_GOVERNOR_TUNING.poolCapImpact * 8)');
        expect(runner).toContain('Math.max(24, VFX_GOVERNOR_TUNING.poolCapOverlay * 24)');
        expect(runner).toContain("if (stg === 2)");
        const loader = fs.readFileSync(path.join(repoRoot, 'games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts'), 'utf8');
        expect(loader).toContain('sf.packable = false;');
        const boot = fs.readFileSync(path.join(repoRoot, 'games/beads/cocos/assets/scripts/BeadsBootstrap.ts'), 'utf8');
        expect(boot).toContain('setLiveDesignHeight(ch);');
    });

    it('WXG-T-1485 拍 3→4 展厅木框 + 拍 4 火漆盖印 + 质感 A ironed 布纹画法一致性', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1485-gallery-frame',
        });
        fillBoard(h);
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + 50) / 1000);
        setMenuBitmapResolver((id) => id === DIALOG_CONTENT_TEXTURES.memorialSeal);

        const builder = new RenderModelBuilder(750, 1334);
        builder.begin();
        buildBeadsFrame(builder, { ...h.game.snapshot, ironFinaleGrand: true, waveProgress: (IRON_STAGE4_START_MS + 500) / IRON_FINALE_MS }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
        const cmds = builder.end().commands;
        const backRects = cmds.filter((c): c is RectCommand => c.kind === 'rect' && c.back === true);
        expect(backRects.length).toBeGreaterThanOrEqual(4);
        const sealBlits = cmds.filter((c): c is BlitCommand => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.memorialSeal);
        expect(sealBlits.length).toBe(1);

        const faceBuilder = new RenderModelBuilder(240, 240);
        faceBuilder.begin();
        drawBeadFace(faceBuilder, simpleTestLevel(), 20, 20, 200, 200, DEFAULT_PALETTE, DEMO_BEAD_INKS, 'facet-4', 'full', 'center', false, undefined, true);
        const faceCmds = faceBuilder.end().commands;
        expect(faceCmds.some((c) => c.kind === 'line')).toBe(true);
    });

    it('WXG-T-1486 玻璃蒙版斜反光 + 夸张火漆盖印冲击波 + 台面垫同源底纹画芯', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1486-glass-seal',
        });
        fillBoard(h);
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + 50) / 1000);
        setMenuBitmapResolver((id) => id === DIALOG_CONTENT_TEXTURES.memorialSeal);

        const s4Span = IRON_FINALE_MS - IRON_STAGE4_START_MS;
        const renderAt = (p4: number, skinId?: string) => {
            const b = new RenderModelBuilder(750, 1334);
            b.begin();
            buildBeadsFrame(b, { ...h.game.snapshot, skinId: skinId ?? h.game.snapshot.skinId, ironFinaleGrand: true, waveProgress: (IRON_STAGE4_START_MS + s4Span * p4) / IRON_FINALE_MS }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
            return b.end().commands;
        };

        const slamEarly = renderAt(0.06);
        const settled = renderAt(0.50);
        const sealEarly = slamEarly.find((c): c is BlitCommand => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.memorialSeal);
        const sealSettled = settled.find((c): c is BlitCommand => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.memorialSeal);
        expect(sealEarly).toBeDefined();
        expect(sealSettled).toBeDefined();
        expect(sealEarly!.w).toBeGreaterThan(sealSettled!.w * 2.2);

        const impactFrame = renderAt(0.25);
        const impactCircles = impactFrame.filter((c) => c.kind === 'circle');
        expect(impactCircles.length).toBeGreaterThanOrEqual(4);
        expect(impactFrame.filter((c) => c.kind === 'polygon' && !c.back).length).toBeGreaterThanOrEqual(3);

        for (const skin of ['sakura-linen', 'cool-violet', 'celadon-cloth']) {
            const cmds = renderAt(0.50, skin);
            expect(cmds.filter((c) => c.kind === 'line' && c.back === true).length).toBeGreaterThan(8);
        }
    });

    it('WXG-T-1488 结算定格留屏：ironFused && waveProgress===0 持续保持 0.84 缩放、3D斜接木框、玻璃蒙版、火漆章与名牌', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1488-settled-freeze',
        });
        fillBoard(h);
        h.advance((FLIGHT_TRAY_TO_BOARD_MS + IRON_FINALE_MS + 150) / 1000);
        setMenuBitmapResolver((id) => id === DIALOG_CONTENT_TEXTURES.memorialSeal);

        const base = h.game.snapshot;
        expect(base.ironFused).toBe(true);
        expect(base.waveProgress).toBe(0);
        expect(h.game.clearPanel.visible).toBe(true);

        const b = new RenderModelBuilder(750, 1334);
        b.begin();
        buildBeadsFrame(b, { ...base, ironFinaleGrand: true, reduceMotion: false }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
        const cmds = b.end().commands;

        // 3D 45°斜接实木相框纯走 Background rect/line（back: true），避免 BoardOutline 缩放错位
        const backRects = cmds.filter((c) => c.kind === 'rect' && c.back === true);
        const backLines = cmds.filter((c) => c.kind === 'line' && c.back === true);
        expect(backRects.length).toBeGreaterThanOrEqual(20);
        expect(backLines.length).toBeGreaterThanOrEqual(24);
        // 博物馆玻璃蒙版前向斜反光 polygon
        const frontPolys = cmds.filter((c) => c.kind === 'polygon' && !c.back);
        expect(frontPolys.length).toBeGreaterThanOrEqual(3);
        // 火漆章与「已收录」名牌持续定格
        const sealBlit = cmds.find((c): c is BlitCommand => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.memorialSeal);
        expect(sealBlit).toBeDefined();
        expect(cmds.some((c) => c.kind === 'text' && c.text.startsWith('已收录'))).toBe(true);

        // 豆面缩放保持 IRON_FRAME_FIT_SCALE（而非跳回 1.00）：验证已填珠子居中聚集程度小于未融合态
        const fusedBeads = cmds.filter((c): c is BlitCommand => c.kind === 'blit' && c.textureId.startsWith('bead:'));
        const bNormal = new RenderModelBuilder(750, 1334);
        bNormal.begin();
        buildBeadsFrame(bNormal, { ...base, ironFused: false, waveProgress: 0, reduceMotion: false }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
        const normalBeads = bNormal.end().commands.filter((c): c is BlitCommand => c.kind === 'blit' && c.textureId.startsWith('bead:'));
        if (fusedBeads.length > 0 && normalBeads.length > 0) {
            expect(fusedBeads[0]!.w).toBeLessThan(normalBeads[0]!.w * 0.92);
        }
    });

    it('WXG-T-1488 computeIronMountFrame 按非 void 缩放后尺寸自适应裁框并严守边距与 inset 比例', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.wxg1488-frame-fit',
        });
        const snap = h.game.snapshot;
        const makeGrid = (rows: number, cols: number, activeR0: number, activeR1: number, activeC0: number, activeC1: number): BeadsSnapshot => {
            const tpl = snap.cells[0]!;
            const cells = Array.from({ length: rows * cols }, (_, idx) => {
                const r = Math.floor(idx / cols), c = idx % cols;
                const isVoid = r < activeR0 || r > activeR1 || c < activeC0 || c > activeC1;
                return { ...tpl, state: isVoid ? 'empty' : 'filled', void: isVoid } satisfies BeadsSnapshot['cells'][number];
            });
            return { ...snap, gridRows: rows, gridCols: cols, gridPitch: 30, gridCell: 28, gridLeft: 165, gridTop: 1050, cells };
        };
        const outSmall: IronMountFrameRect = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, inset: 0 };
        const outTall: IronMountFrameRect = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, inset: 0 };
        computeIronMountFrame(makeGrid(14, 14, 4, 9, 4, 9), IRON_FRAME_FIT_SCALE, 340, 1140, outSmall, 4);
        computeIronMountFrame(makeGrid(20, 14, 0, 19, 1, 12), IRON_FRAME_FIT_SCALE, 340, 1140, outTall, 4);

        expect(outSmall.w).toBeLessThan(outTall.w);
        expect(outSmall.h).toBeLessThan(outTall.h);
        expect(outSmall.inset).toBeGreaterThanOrEqual(20);
        expect(outSmall.inset).toBeLessThanOrEqual(28);
        expect(outTall.x).toBeGreaterThanOrEqual(28);
        expect(outTall.x + outTall.w).toBeLessThanOrEqual(DESIGN_W - 28);
        expect(outSmall.inset).toBeLessThanOrEqual(outTall.inset);
    });
});
