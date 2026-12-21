/**
 * `[WXG-T-1164 · TODO-AV-01]` 过关 3 段式「烫熨融合成型」专项单测（spec.md §6 S1–S4）。
 *
 * 判据分层：
 *  · **纯函数**：`ironFinaleEnvelope` / `ironCellFuseProgress` 段界、单调、D1、1×1/48×48 边界；
 *  · **game 真链**：末珠触底点火门、段界音震（K-052：毫秒 = 玩法时序）、`ironFused` 生命周期、
 *    快进防穿透（S2）、D1 退化（S3）、退出清理（S4-2）；
 *  · **play-page 命令层**：静态零分支（S4-3 封箱由 `bead-style-seal.test.ts` 另钉）、
 *    矢量臂底罩/锋线/星屑增量、tint-blit 臂 `holeless` 分流（S1-3 双臂）；
 *  · **PhaseRouteBinder**：演出期不压 `clear` 路由（S1-1 无提前 scrim）。
 *
 * ⛔ 不手改金样本 / 封箱 fixture；`COLOR_WAVE_*` 与 `WAVE_MS` 零变更由本文件常量腿钉死。
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    Navigator,
    NullAssetProvider,
    NullAudioBackend,
    RenderModelBuilder,
    Viewport,
    createRng,
    type BlitCommand,
    type CircleCommand,
    type DrawCommand,
    type EventMap,
    type GameServices,
    type RectCommand,
    type RenderModel,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell } from '../src/game/beads-shell.js';
import {
    AUDIO_CLIP_CLEAR,
    AUDIO_CLIP_DISSOLVE,
    AUDIO_CLIP_IRON_STEAM,
    AUDIO_CLIP_NEW_BEST,
    AUDIO_CLIP_PANEL_IN,
    BEAD_CELL,
    BEAD_PITCH,
    CLEAR_PANEL_DELAY_MS,
    COLOR_WAVE_MS,
    COLOR_WAVE_SWEEP_MS,
    COLOR_WAVE_TRAVEL_MS,
    COLOR_WAVE_FLASH_MS,
    DESIGN_H,
    DESIGN_W,
    FLIGHT_TRAY_TO_BOARD_MS,
    IRON_BULGE_RATIO,
    IRON_CELL_FUSE_MS,
    IRON_DING_MS,
    IRON_FINALE_MS,
    IRON_LIFT_PEAK_SCALE,
    IRON_PAPER_BASE_ALPHA,
    IRON_PAPER_EDGE_ALPHA,
    IRON_PEEL_DRIFT_PX,
    IRON_REDUCE_MOTION_MS,
    IRON_SHEEN_ALPHA,
    IRON_SKIP_UNLOCK_MS,
    IRON_STAGE1_MS,
    IRON_STAGE2_END_MS,
    IRON_STAGE2_START_MS,
    IRON_STAGE3_END_MS,
    IRON_STAGE3_START_MS,
    IRON_STAGE4_END_MS,
    IRON_STAGE4_START_MS,
    IRON_STEAM_COUNT,
    PANEL_SCRIM_ALPHA,
    PANEL_SCRIM_RGB,
    TILE_BLEED,
    WAVE_MS,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { resolveBeadIronGlazeAlpha } from '../src/config/bead-material-feedback.js';
import { drawFilledBead, setBeadTintRuntime } from '../src/view/bead-render.js';
import { computeFitZoom } from '../src/systems/board-camera.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { PhaseRouteBinder } from '../src/ui/phase-route-binder.js';
import {
    ironCellFuseProgress,
    ironFinaleEnvelope,
    type IronFinaleState,
} from '../src/view/scene-vfx.js';
import type { BeadsSnapshot } from '../src/game/state.js';

// ───────────────────────────────── 共用夹具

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

function mkClear(saveKey: string, extra: { noCameraPin?: boolean; onMenuRequest?: () => void } = {}): Harness {
    const h = createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel()],
        saveKey,
        ...(extra.noCameraPin ? { noCameraPin: true } : {}),
        ...(extra.onMenuRequest ? { onMenuRequest: extra.onMenuRequest } : {}),
    });
    fillBoard(h);
    expect(h.game.phase).toBe('level-clear');
    return h;
}

function renderModel(snap: BeadsSnapshot): RenderModel {
    const builder = new RenderModelBuilder(750, 1334);
    builder.begin();
    buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return builder.end();
}

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
    return renderModel(snap).commands;
}

function countFill(cmds: readonly DrawCommand[], kind: string, fill: string): number {
    return cmds.filter((c) => c.kind === kind && (c as { fill?: string }).fill === fill).length;
}

// ───────────────── G8 vfx_iron_finale（WXG-T-1164 · TODO-AV-01）

describe('G8 烫熨融合成型 · 四拍包络纯函数（v4.6 spec §2.1–2.3）', () => {
  const freshIron = (): IronFinaleState => ({
    active: false, stage: 0, elapsedMs: 0, sweepProgress: 0,
    paperAlpha: 0, paperDropProgress: 0, peelProgress: 0, liftScale: 1, sparkleProgress: 0,
  });

  it('progress ≤ 0 ⇒ 全字段归零（active=false 静态门哨兵），无条件覆写脏槽', () => {
    const dirty: IronFinaleState = {
      active: true, stage: 4, elapsedMs: 999, sweepProgress: 1,
      paperAlpha: 0.2, paperDropProgress: 0.8, peelProgress: 0.5, liftScale: 1.04, sparkleProgress: 0.5,
    };
    ironFinaleEnvelope(0, false, dirty);
    expect(dirty).toEqual({
      active: false, stage: 0, elapsedMs: 0, sweepProgress: 0,
      paperAlpha: 0, paperDropProgress: 0, peelProgress: 0, liftScale: 1, sparkleProgress: 0,
    });
    ironFinaleEnvelope(-1, true, dirty);
    expect(dirty.active).toBe(false);
  });

  it('四拍段界与零跳闪：拍1(0–280) / 拍2(280–1020 稳态0.32) / 拍3(1020–1380 无缝揭纸) / 拍4(1380–1650 单峰1.045)', () => {
    const s = freshIron();
    // 拍 1 末：paperDropProgress→1, paperAlpha→0.32
    ironFinaleEnvelope((IRON_STAGE1_MS - 0.01) / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(1);
    expect(s.sweepProgress).toBe(0);
    expect(s.paperDropProgress).toBeCloseTo(1, 3);
    expect(s.paperAlpha).toBeCloseTo(IRON_PAPER_BASE_ALPHA, 3);
    expect(s.liftScale).toBe(1);
    // 拍 2 起 / 中 / 末：steady paperAlpha = 0.32（消除 sin 跳闪）
    ironFinaleEnvelope(IRON_STAGE2_START_MS / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(2);
    expect(s.sweepProgress).toBeCloseTo(0, 6);
    expect(s.paperAlpha).toBe(IRON_PAPER_BASE_ALPHA);
    const mid2 = (IRON_STAGE2_START_MS + IRON_STAGE2_END_MS) / 2;
    ironFinaleEnvelope(mid2 / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(2);
    expect(s.sweepProgress).toBeCloseTo(0.5, 6); // easeInOutSine(0.5) = 0.5
    expect(s.paperAlpha).toBe(IRON_PAPER_BASE_ALPHA);
    expect(s.liftScale).toBe(1);
    // 拍 3 起：peelProgress=0, paperAlpha 精确等于 0.32（无缝连续）
    ironFinaleEnvelope(IRON_STAGE3_START_MS / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(3);
    expect(s.sweepProgress).toBe(1);
    expect(s.peelProgress).toBeCloseTo(0, 6);
    expect(s.paperAlpha).toBeCloseTo(IRON_PAPER_BASE_ALPHA, 6);
    // 拍 3 中：peelProgress=0.5, paperAlpha=0.16
    ironFinaleEnvelope(((IRON_STAGE3_START_MS + IRON_STAGE3_END_MS) / 2) / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(3);
    expect(s.peelProgress).toBeCloseTo(0.5, 6);
    expect(s.paperAlpha).toBeCloseTo(IRON_PAPER_BASE_ALPHA * 0.5, 6);
    // 拍 4 起 / 中 / 末：liftScale 单峰 1.00→1.045→1.00
    ironFinaleEnvelope(IRON_STAGE4_START_MS / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(4);
    expect(s.paperAlpha).toBe(0);
    expect(s.liftScale).toBeCloseTo(1, 6);
    ironFinaleEnvelope(((IRON_STAGE4_START_MS + IRON_STAGE4_END_MS) / 2) / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(4);
    expect(s.liftScale).toBeCloseTo(IRON_LIFT_PEAK_SCALE, 6);
    expect(s.sparkleProgress).toBeCloseTo(0.5, 6);
    ironFinaleEnvelope(1, false, s);
    expect(s.stage).toBe(4);
    expect(s.liftScale).toBeCloseTo(1, 6);
    expect(s.sparkleProgress).toBe(1);
  });

  it('resolveBeadIronGlazeAlpha：材质分流 0.22/0.10 与未知/原型链键回落 0.22', () => {
    expect(resolveBeadIronGlazeAlpha('facet-4')).toBe(0.22);
    expect(resolveBeadIronGlazeAlpha('matte')).toBe(0.22);
    for (const id of ['jelly', 'pearl', 'wood-lacquer', 'ceramic-glaze', 'celadon-crackle', 'amber-beeswax']) {
      expect(resolveBeadIronGlazeAlpha(id), id).toBe(0.10);
    }
    expect(resolveBeadIronGlazeAlpha(undefined)).toBe(0.22);
    expect(resolveBeadIronGlazeAlpha('unknown')).toBe(0.22);
    expect(resolveBeadIronGlazeAlpha('toString')).toBe(0.22);
    expect(resolveBeadIronGlazeAlpha('__proto__')).toBe(0.22);
    expect(resolveBeadIronGlazeAlpha('constructor')).toBe(0.22);
  });

  it('sweepProgress 全程单调不减、paperAlpha 恒 ≥ 0（D2 合规）', () => {
    const s = freshIron();
    let prevSweep = 0;
    for (let p = 0; p <= 1.0001; p += 0.005) {
      ironFinaleEnvelope(Math.min(1, p), false, s);
      expect(s.sweepProgress).toBeGreaterThanOrEqual(prevSweep - 1e-9);
      prevSweep = s.sweepProgress;
      expect(s.paperAlpha).toBeGreaterThanOrEqual(0);
    }
  });

  it('D1：stage ≡ 2 静态暖光晕、liftScale ≡ 1、无星屑、分母 = IRON_REDUCE_MOTION_MS', () => {
    const s = freshIron();
    ironFinaleEnvelope(0.5, true, s);
    expect(s.stage).toBe(2);
    expect(s.liftScale).toBe(1);
    expect(s.sparkleProgress).toBe(0);
    expect(s.paperAlpha).toBeCloseTo(IRON_PAPER_BASE_ALPHA, 6); // p=0.5 ⇒ sin 峰
    expect(s.elapsedMs).toBeCloseTo(IRON_REDUCE_MOTION_MS / 2, 6);
    ironFinaleEnvelope(1, true, s);
    expect(s.paperAlpha).toBeCloseTo(0, 6);
    expect(s.liftScale).toBe(1);
  });

  it('ironCellFuseProgress：时间单调、对角序（近行列先起）、末格恰在段2 收尾帧到 1（无截尾）', () => {
    const rows = 9;
    const cols = 13;
    expect(ironCellFuseProgress(0, 0, rows, cols, IRON_STAGE2_START_MS, false)).toBe(0);
    expect(ironCellFuseProgress(0, 0, rows, cols, IRON_STAGE2_START_MS + IRON_CELL_FUSE_MS, false)).toBe(1);
    expect(ironCellFuseProgress(0, 0, rows, cols, 500, false))
      .toBeGreaterThan(ironCellFuseProgress(rows - 1, cols - 1, rows, cols, 500, false));
    expect(ironCellFuseProgress(rows - 1, cols - 1, rows, cols, IRON_STAGE2_END_MS, false)).toBe(1);
    let prev = -1;
    for (let t = 0; t <= IRON_STAGE2_END_MS; t += 25) {
      const f = ironCellFuseProgress(4, 6, rows, cols, t, false);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
  });

  it('1×1 极小盘无 NaN；D1 全盘均匀去缝（无空间错峰）', () => {
    expect(ironCellFuseProgress(0, 0, 1, 1, IRON_STAGE2_START_MS, false)).toBe(0);
    expect(ironCellFuseProgress(0, 0, 1, 1, IRON_STAGE2_START_MS + IRON_CELL_FUSE_MS, false)).toBe(1);
    expect(Number.isNaN(ironCellFuseProgress(0, 0, 1, 1, 500, false))).toBe(false);
    const a = ironCellFuseProgress(0, 3, 9, 13, 200, true);
    const b = ironCellFuseProgress(8, 12, 9, 13, 200, true);
    expect(a).toBe(b);
    expect(a).toBeCloseTo(200 / IRON_REDUCE_MOTION_MS, 6);
  });
});

describe('G8 烫熨融合成型 · game 真链（点火门 / 定型位 / 快进）', () => {
  it('段2 终点 ironFused 置位且面板仍未开；段3 到点开面板、木牌下定型位保持', () => {
    const h = mkClear('wxgame.beads.test.g8-chain');
    expect(h.game.snapshot.ironFused).toBe(false);
    h.advance((IRON_STAGE2_END_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.05);
    expect(h.game.snapshot.ironFused).toBe(true); // S1-4
    expect(h.game.clearPanel.visible).toBe(false); // 面板等满 IRON_FINALE_MS（裁定 1 · 窗长改判）
    h.advance((IRON_FINALE_MS - IRON_STAGE2_END_MS) / 1000 + 0.1);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.game.snapshot.waveProgress).toBe(0);
    expect(h.game.snapshot.ironFused).toBe(true); // S1-5：定型态保持
  });

  it('快进：段1 内点击被忽略（演出继续）；解锁后任意点击即刻定型开牌', () => {
    const h = mkClear('wxgame.beads.test.g8-skip');
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 100) / 1000); // 演出 ~100ms < 300ms 解锁点
    h.game.tapDesign(375, 200);
    expect(h.game.clearPanel.visible).toBe(false); // S2-1
    h.advance(0.3);
    h.game.tapDesign(375, 200);
    expect(h.game.clearPanel.visible).toBe(true); // S2-2
    expect(h.game.snapshot.ironFused).toBe(true);
    expect(h.game.snapshot.waveProgress).toBe(0);
  });
});

describe('G8 烫熨融合成型 · play-page 命令层（S1 扫光 / S3 D1 / 定型闭缝）', () => {
  /** 演出期快照：真实 clear 链派生（面板已开 ⇒ 基线静帧），只覆写演出通道标量（L5 只读）。 */
  function ironSnap(saveKey: string, zoomOne = false): { snap: BeadsSnapshot; unfused: BeadsSnapshot } {
    const h = mkClear(saveKey);
    h.advance((CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.game.snapshot.ironFused).toBe(true); // 到点后定型位保持（S1-5）
    if (zoomOne) {
      // [WXG-T-1177] 熔融断言按 spec §3 绝对 px（30→33 / 过冲 1.6）⇒ 钉 zoom=1
      //（默认相机 fit=2 会把 gridCell/gridPitch 烘焙成 60/64，绝对值口径失真）。
      h.game.setZoomForDebug(1);
      h.advance(0.1);
      expect(h.game.snapshot.gridCell).toBe(30);
    }
    return { snap: h.game.snapshot, unfused: { ...h.game.snapshot, ironFused: false } };
  }

  const countFill = (
    cmds: readonly DrawCommand[],
    kind: string,
    fill: string,
  ): number => cmds.filter((c) => c.kind === kind && (c as { fill?: string }).fill === fill).length;

  it('拍2（t=700ms）：+1 暖白底罩 rect（全盘尺寸）+ 三层锋线 polygon；D1 无锋线（S3）', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-cmd-stage2');
    const snap2 = { ...snap, waveProgress: 700 / IRON_FINALE_MS };
    const cmds0 = renderSnap(unfused);
    const cmds2 = renderSnap(snap2);
    const bw = snap2.gridPitch * (snap2.gridCols - 1) + snap2.gridCell;
    const bh = snap2.gridPitch * (snap2.gridRows - 1) + snap2.gridCell;
    const paperCount = (cs: readonly DrawCommand[]): number =>
      cs.filter(
        (c) =>
          c.kind === 'rect' &&
          Math.abs((c as RectCommand).w - bw) < 0.01 &&
          Math.abs((c as RectCommand).h - bh) < 0.01,
      ).length;
    expect(paperCount(cmds0)).toBe(0);
    expect(paperCount(cmds2)).toBe(1);
    const midBandFill = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_EDGE_ALPHA * 0.55);
    expect(countFill(cmds2, 'polygon', midBandFill) - countFill(cmds0, 'polygon', midBandFill)).toBe(1);
    const d1 = renderSnap({ ...snap2, reduceMotion: true });
    expect(countFill(d1, 'polygon', midBandFill) - countFill(cmds0, 'polygon', midBandFill)).toBe(0);
    expect(paperCount(d1)).toBe(1); // 静态暖光晕仍在
  });

  it('拍1 后半（t=210ms）：助烫纸由左上落入（α=0.16, x<boardX0, y>boardY0）；D1 零落纸', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-cmd-stage1');
    const snap1 = { ...unfused, waveProgress: 210 / IRON_FINALE_MS };
    const cmds1 = renderSnap(snap1);
    const bw = snap1.gridPitch * (snap1.gridCols - 1) + snap1.gridCell;
    const bh = snap1.gridPitch * (snap1.gridRows - 1) + snap1.gridCell;
    const boardX0 = snap1.gridLeft;
    const boardY0 = snap1.gridTop - bh;
    const drops = cmds1.filter(
      (c) =>
        c.kind === 'rect' &&
        typeof (c as RectCommand).fill === 'string' &&
        (c as RectCommand).fill!.startsWith('rgba(255,252,246,') &&
        Math.abs((c as RectCommand).w - bw) < 0.01 &&
        Math.abs((c as RectCommand).h - bh) < 0.01,
    ) as RectCommand[];
    expect(drops.length).toBe(1);
    const dropAlpha = Number(/,([0-9.]+)\)$/.exec(drops[0]!.fill!)![1]!);
    expect(dropAlpha).toBeCloseTo(IRON_PAPER_BASE_ALPHA * 0.5, 3);
    expect(drops[0]!.x).toBeLessThan(boardX0);
    expect(drops[0]!.y).toBeGreaterThan(boardY0);
    // D1 下零落纸（静态暖光晕居中在 boardX0/boardY0，且不带左上偏移）
    const d1 = renderSnap({ ...snap1, reduceMotion: true });
    const d1Dropped = d1.filter(
      (c) =>
        c.kind === 'rect' &&
        Math.abs((c as RectCommand).w - bw) < 0.01 &&
        Math.abs((c as RectCommand).h - bh) < 0.01 &&
        ((c as RectCommand).x < boardX0 - 0.01 || (c as RectCommand).y > boardY0 + 0.01),
    );
    expect(d1Dropped.length).toBe(0);
    // 默认 snap 引用保持 used 避免 TS6133
    expect(snap.ironFused).toBe(true);
  });

  it('拍2→拍3 边界帧（t=1020ms, peelProgress=0）：助烫纸 α=0.32 连续不断帧', () => {
    const { snap } = ironSnap('wxgame.beads.test.g8-cmd-boundary-1020');
    const snapB = { ...snap, waveProgress: IRON_STAGE3_START_MS / IRON_FINALE_MS };
    const cmdsB = renderSnap(snapB);
    const bw = snapB.gridPitch * (snapB.gridCols - 1) + snapB.gridCell;
    const bh = snapB.gridPitch * (snapB.gridRows - 1) + snapB.gridCell;
    const steadyFill = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_BASE_ALPHA);
    const papers = cmdsB.filter(
      (c) =>
        c.kind === 'rect' &&
        (c as RectCommand).fill === steadyFill &&
        Math.abs((c as RectCommand).w - bw) < 0.01 &&
        Math.abs((c as RectCommand).h - bh) < 0.01,
    ) as RectCommand[];
    expect(papers.length).toBe(1);
    expect(papers[0]!.x).toBeCloseTo(snapB.gridLeft, 6);
    expect(papers[0]!.y).toBeCloseTo(snapB.gridTop - bh, 6);
  });

  it('拍4（中点）：星屑在场 + drawBoardOutline 随 boardScale 缩放 + back 暖棕投影；D1 全程归零', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-cmd-stage4');
    const mid4 = (IRON_STAGE4_START_MS + IRON_STAGE4_END_MS) / 2;
    const snap4 = { ...snap, waveProgress: mid4 / IRON_FINALE_MS };
    const m0 = renderModel(unfused);
    const m4 = renderModel(snap4);
    const mD1 = renderModel({ ...snap4, reduceMotion: true });
    const cmds0 = m0.commands;
    const cmds4 = m4.commands;
    const inkPrefix = withAlpha(DEFAULT_PALETTE.clearRewardInk, 1).slice(0, -2);
    const sheenPrefix = withAlpha(DEFAULT_PALETTE.woodSheen, 1).slice(0, -2);
    const stars = (cs: readonly DrawCommand[]): number =>
      cs.filter((c) => {
        if (c.kind !== 'polygon' || c.count !== 8) return false;
        const fill = (c as { fill?: string }).fill ?? '';
        return fill.startsWith(inkPrefix) || fill.startsWith(sheenPrefix);
      }).length;
    expect(stars(cmds4) - stars(cmds0)).toBeGreaterThan(0);
    expect(stars(cmds4) - stars(cmds0)).toBeLessThanOrEqual(8);
    expect(stars(mD1.commands) - stars(cmds0)).toBe(0);
    // `[T-Fix-03]` 拍 4 `drawBoardOutline(..., boardScale)` 缩放 + 暖棕投影
    const baseScale = snap4.gridPitch / BEAD_PITCH;
    expect(m4.backPan?.scale).toBeCloseTo(baseScale * IRON_LIFT_PEAK_SCALE, 6);
    expect(m0.backPan?.scale).toBeCloseTo(baseScale, 6);
    expect(mD1.backPan?.scale).toBeCloseTo(baseScale, 6);
    const shadowFill = withAlpha(DEFAULT_PALETTE.shadowInk, 0.14);
    const backShadows = (cs: readonly DrawCommand[]): number =>
      cs.filter((c) => c.kind === 'rect' && (c as RectCommand).fill === shadowFill && c.back === true).length;
    expect(backShadows(cmds4)).toBe(1);
    expect(backShadows(cmds0)).toBe(0);
    expect(backShadows(mD1.commands)).toBe(0);
  });

  it('定型态（ironFused=true, waveProgress=0）：保留 holeless 珠面材质 + 轻量融釉罩（严禁纯色死方块），无底罩/锋线残留', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-cmd-fused');
    const mF = renderModel(snap); // ironFused = true
    const mU = renderModel(unfused);
    const bx = snap.gridLeft + snap.gridCell / 2;
    const cy = snap.gridTop - snap.gridCell / 2;
    const glazeSide = snap.gridPitch + TILE_BLEED * 2;
    const glazeFill = withAlpha(DEFAULT_PALETTE.panel, resolveBeadIronGlazeAlpha(snap.beadStyle));
    const glazeRectAt = (m: RenderModel): number =>
      m.commands.filter(
        (c) =>
          c.kind === 'rect' &&
          (c as RectCommand).fill === glazeFill &&
          Math.abs((c as RectCommand).w - glazeSide) < 0.01 &&
          Math.abs((c as RectCommand).h - glazeSide) < 0.01 &&
          Math.abs((c as RectCommand).x + (c as RectCommand).w / 2 - bx) < 0.01 &&
          Math.abs((c as RectCommand).y + (c as RectCommand).h / 2 - cy) < 0.01,
      ).length;
    expect(glazeRectAt(mU)).toBe(0);
    expect(glazeRectAt(mF)).toBe(1);
    const cmdsF = mF.commands;
    const cmdsU = mU.commands;
    const midBandFill = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_EDGE_ALPHA * 0.55);
    expect(countFill(cmdsF, 'polygon', midBandFill)).toBe(countFill(cmdsU, 'polygon', midBandFill)); // 无锋线
    const bw = snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    expect(
      cmdsF.filter((c) => c.kind === 'rect' && Math.abs((c as RectCommand).w - bw) < 0.01).length,
    ).toBe(0); // 无底罩
  });

  // ───────── [WXG-T-1177] 熔融感知五要素（spec §6 S1/S3/S4；先红后绿）─────────
  // 数值字面量 = spec §3.1 七常量（Task 2.1 落码后回切常量导入）。
  afterEach(() => setBeadTintRuntime(undefined));
  // simpleTestLevel 6×5 ⇒ 对角归一分母 = rows+cols−2 = 9；`row+col === 5` 反对角线
  // tArrive = 280 + 620×5/9 = 624.444... ⇒ t=700ms fuseP = (700 - tArrive)/120 ≈ 0.6296 ∈ (0,1)。
  const MELT_ROW = 2;
  const MELT_COL = 3;
  const T_ARRIVE_5 = IRON_STAGE2_START_MS + (5 / 9) * (IRON_STAGE2_END_MS - IRON_STAGE2_START_MS - IRON_CELL_FUSE_MS);
  const FUSE_T700 = (700 - T_ARRIVE_5) / IRON_CELL_FUSE_MS;
  const PANEL_RGB = 'rgba(255,252,246,'; // withAlpha(palette.panel #FFFCF6)
  const SHEEN_PEAK = withAlpha(DEFAULT_PALETTE.woodSheen, IRON_SHEEN_ALPHA); // IRON_SHEEN_ALPHA 峰值
  const PEEL_MID = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_BASE_ALPHA * 0.5); // IRON_PAPER_BASE_ALPHA×(1−p3)

  /** 演出期格心（段2 `liftScale ≡ 1` ⇒ 与静息格心同式，无 boardScale 修正）。 */
  const meltCenter = (snap: BeadsSnapshot): { sx: number; sy: number } => ({
    sx: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * MELT_COL,
    sy: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * MELT_ROW,
  });

  /** 格心处孔层 circle 半径集（排除蒸汽暖白，按升序）。 */
  const holeRadiiAt = (cmds: readonly DrawCommand[], sx: number, sy: number): number[] => {
    const rs: number[] = [];
    for (const c of cmds) {
      if (c.kind !== 'circle') continue;
      const cc = c as CircleCommand;
      if (Math.abs(cc.x - sx) > 0.01 || Math.abs(cc.y - sy) > 0.01) continue;
      if (typeof cc.fill === 'string' && cc.fill.startsWith(PANEL_RGB)) continue; // 蒸汽
      rs.push(cc.r);
    }
    return rs.sort((a, b) => a - b);
  };

  const panelCircleCount = (cmds: readonly DrawCommand[]): number =>
    cmds.filter(
      (c) =>
        c.kind === 'circle' &&
        typeof (c as CircleCommand).fill === 'string' &&
        (c as CircleCommand).fill!.startsWith(PANEL_RGB),
    ).length;

  it('S1-① 矢量臂孔渐缩：t=700ms 融合格 hole circle 半径 ∈(0, 基线) 且两帧单调递减；fuseP=1 格无孔、fuseP=0 格半径=基线（逐格复位）', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-vector', true);
    const { sx, sy } = meltCenter(snap);
    const base = holeRadiiAt(renderSnap(unfused), sx, sy); // 静息：hideHole=false ⇒ 孔全量
    expect(base.length).toBeGreaterThanOrEqual(2); // HOLE + HOLE_RING
    // 段2 在途帧 = `ironFused:false + waveProgress`（真链同口径；定型位会把 fuseP 短路成 1）。
    const mid1 = holeRadiiAt(renderSnap({ ...unfused, waveProgress: 700 / IRON_FINALE_MS }), sx, sy);
    const mid2 = holeRadiiAt(renderSnap({ ...unfused, waveProgress: 710 / IRON_FINALE_MS }), sx, sy);
    expect(mid1.length).toBe(base.length);
    for (let k = 0; k < base.length; k++) {
      expect(mid1[k]!).toBeLessThan(base[k]!); // 渐缩（非瞬切）
      expect(mid1[k]!).toBeGreaterThan(0);
      expect(mid2[k]!).toBeLessThan(mid1[k]! - 1e-9); // 时间单调
    }
    // 同帧 fuseP=1 格（(0,0) tArrive=300 ⇒ 已闭缝）⇒ 孔整颗消失（今日二值口径保持）
    const c00 = { x: snap.gridLeft + snap.gridCell / 2, y: snap.gridTop - snap.gridCell / 2 };
    const cmds700 = renderSnap({ ...unfused, waveProgress: 700 / IRON_FINALE_MS });
    expect(holeRadiiAt(cmds700, c00.x, c00.y).length).toBe(0);
    // 同帧 fuseP=0 格（(0,5) tArrive=650+? d=5/9… 取 (0,4) d=4/9 ⇒ tArrive=580 ⇒ fuseP=1；
    // (4,4) d=8/9 ⇒ tArrive=860 > 700 ⇒ fuseP=0）⇒ 半径 = 基线（`draft.melt` 逐格复位无串漏）
    const c44 = {
      x: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * 4,
      y: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * 4,
    };
    const base44 = holeRadiiAt(renderSnap(unfused), c44.x, c44.y);
    expect(holeRadiiAt(cmds700, c44.x, c44.y)).toEqual(base44);
  });

  it('S1-② tint 臂双 blit α 交叉淡变：融合格恰 2 条（holed 先 + holeless 后）、α∈(0,1) 和=1；fuseP=1 单 blit 无 α；holed mask 缺失 ⇒ 降级单 blit', () => {
    const calls: Array<{ kind: string; gauge: string }> = [];
    setBeadTintRuntime({
      getMaskId(kind, gauge) {
        calls.push({ kind, gauge });
        return `tex:${kind}:${gauge}`;
      },
    });
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-blit', true);
    const { sx, sy } = meltCenter(snap);
    const blitsAt = (cmds: readonly DrawCommand[]): BlitCommand[] =>
      cmds.filter(
        (c) =>
          c.kind === 'blit' &&
          (c as BlitCommand).textureId.startsWith('tex:bead:') &&
          Math.abs((c as BlitCommand).x + (c as BlitCommand).w / 2 - sx) < 0.01 &&
          Math.abs((c as BlitCommand).y + (c as BlitCommand).h / 2 - sy) < 0.01,
      ) as BlitCommand[];
    const mid = blitsAt(renderSnap({ ...unfused, waveProgress: 700 / IRON_FINALE_MS }));
    expect(mid.length).toBe(2);
    expect(mid[0]!.textureId).toBe('tex:bead:holed');
    expect(mid[1]!.textureId).toBe('tex:bead:holeless');
    expect(mid[0]!.alpha!).toBeGreaterThan(0);
    expect(mid[0]!.alpha!).toBeLessThan(1);
    expect(mid[0]!.alpha! + mid[1]!.alpha!).toBeCloseTo(1, 9);
    expect(mid[0]!.alpha).toBeCloseTo(1 - FUSE_T700, 9);
    expect(mid[1]!.alpha).toBeCloseTo(FUSE_T700, 9);
    // fuseP=1 格（(0,0)）⇒ 保留单 holeless blit（不再用纯色死方块替换）
    const c00x = snap.gridLeft + snap.gridCell / 2;
    const c00y = snap.gridTop - snap.gridCell / 2;
    const doneBlits = (renderSnap({ ...unfused, waveProgress: 700 / IRON_FINALE_MS }) as readonly DrawCommand[])
      .filter(
        (c) =>
          c.kind === 'blit' &&
          (c as BlitCommand).textureId.startsWith('tex:bead:') &&
          Math.abs((c as BlitCommand).x + (c as BlitCommand).w / 2 - c00x) < 0.01 &&
          Math.abs((c as BlitCommand).y + (c as BlitCommand).h / 2 - c00y) < 0.01,
      ) as BlitCommand[];
    expect(doneBlits.length).toBe(1);
    expect(doneBlits[0]!.textureId).toBe('tex:bead:holeless');
    expect(doneBlits[0]!.alpha).toBeUndefined();
    // 定型帧（ironFused, waveProgress=0）⇒ 全盘无带 α 的 bead blit（α 复位不跨帧泄漏）
    const fusedBlits = renderSnap(snap).filter(
      (c) => c.kind === 'blit' && (c as BlitCommand).textureId.startsWith('tex:bead:') && (c as BlitCommand).alpha !== undefined,
    );
    expect(fusedBlits.length).toBe(0);
    // holed mask 缺失（白名单只给 holeless）⇒ 优雅降级：融合格仍单 holeless blit、零 α
    setBeadTintRuntime({
      getMaskId(kind, gauge) {
        return gauge === 'holeless' ? `tex:${kind}:holeless` : undefined;
      },
    });
    const degraded = blitsAt(renderSnap({ ...unfused, waveProgress: 700 / IRON_FINALE_MS }));
    expect(degraded.length).toBe(1);
    expect(degraded[0]!.textureId).toBe('tex:bead:holeless');
    expect(degraded[0]!.alpha).toBeUndefined();
  });

  it('S1-③ 鼓胀过冲：fuseP=0.5 格边长 > 定型 33px；D1 同 fuseP 边长 = 线性 31.5（无过冲）', () => {
    const calls: string[] = [];
    setBeadTintRuntime({
      getMaskId(kind, gauge) {
        calls.push(kind);
        return `tex:${kind}:${gauge}`;
      },
    });
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-bulge', true);
    const { sx, sy } = meltCenter(snap);
    const sizeAt = (sn: BeadsSnapshot): number => {
      const b = renderSnap(sn).filter(
        (c) =>
          c.kind === 'blit' &&
          (c as BlitCommand).textureId.startsWith('tex:bead:') &&
          Math.abs((c as BlitCommand).x + (c as BlitCommand).w / 2 - sx) < 0.01 &&
          Math.abs((c as BlitCommand).y + (c as BlitCommand).h / 2 - sy) < 0.01,
      ) as BlitCommand[];
      return b.length > 0 ? b[0]!.w : 0;
    };
    // tArrive + 60ms ⇒ fuseP=0.5：线性 31.5 + 等比过冲 gridCell*IRON_BULGE_RATIO*sin(π/2)
    const tHalf = T_ARRIVE_5 + IRON_CELL_FUSE_MS * 0.5;
    expect(sizeAt({ ...unfused, waveProgress: tHalf / IRON_FINALE_MS })).toBeCloseTo(31.5 + 30 * IRON_BULGE_RATIO, 6);
    // 定型 = 保留 holeless 单珠 blit（边长 33px = gridPitch + TILE_BLEED*2）
    expect(sizeAt({ ...snap, waveProgress: 0 })).toBeCloseTo(snap.gridPitch + TILE_BLEED * 2, 6);
    // D1 p=0.5 ⇒ elapsed 200ms ⇒ 全盘 fuseP=0.5 且 reduceMotion 门 ⇒ 恒 31.5 线性
    expect(sizeAt({ ...unfused, waveProgress: 0.5, reduceMotion: true })).toBeCloseTo(31.5, 6);
  });

  it('S1-④ 拍2 双圆柔雾热汽：9 朵全落在盘面内容包围盒内；同快照两次 build 逐字节相同；D1 零增量', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-steam');
    const cmds0 = renderSnap(unfused);
    const snap2 = { ...snap, waveProgress: 700 / IRON_FINALE_MS };
    const cmds2 = renderSnap(snap2);
    const base = panelCircleCount(cmds0);
    const bw = snap2.gridPitch * (snap2.gridCols - 1) + snap2.gridCell;
    const bh = snap2.gridPitch * (snap2.gridRows - 1) + snap2.gridCell;
    const bx0 = snap2.gridLeft;
    const by0 = snap2.gridTop - bh;
    const steam = cmds2.filter(
      (c) =>
        c.kind === 'circle' &&
        typeof (c as CircleCommand).fill === 'string' &&
        (c as CircleCommand).fill!.startsWith(PANEL_RGB),
    ) as CircleCommand[];
    expect(steam.length - base).toBeGreaterThan(0);
    expect(steam.length - base).toBeLessThanOrEqual(IRON_STEAM_COUNT * 2);
    const steamMaxAlpha = Math.min(0.65, IRON_PAPER_BASE_ALPHA * 1.45);
    for (const c of steam) {
      const a = Number(/,([0-9.]+)\)$/.exec(c.fill!)![1]!);
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThanOrEqual(steamMaxAlpha);
    }
    // 确定性（L4）：同快照两次 build 命令流逐字节相同
    expect(JSON.stringify(renderSnap(snap2))).toBe(JSON.stringify(renderSnap(snap2)));
    // `[T-Fix-03]` 差量多重集提取新增蒸汽圆（不依赖命令下标）并严格验证主圆+辅圆（含半径 r）全在包围盒内
    const basePool = new Map<string, number>();
    for (const c of cmds0) {
      if (c.kind === 'circle' && typeof (c as CircleCommand).fill === 'string' && (c as CircleCommand).fill!.startsWith(PANEL_RGB)) {
        const key = JSON.stringify(c);
        basePool.set(key, (basePool.get(key) ?? 0) + 1);
      }
    }
    const newlyAdded: CircleCommand[] = [];
    for (const c of steam) {
      const key = JSON.stringify(c);
      const left = basePool.get(key) ?? 0;
      if (left > 0) basePool.set(key, left - 1);
      else newlyAdded.push(c);
    }
    expect(newlyAdded.length).toBeGreaterThan(0);
    expect(newlyAdded.length % 2).toBe(0);
    expect(newlyAdded.length).toBeLessThanOrEqual(IRON_STEAM_COUNT * 2);
    for (const puff of newlyAdded) {
      expect(puff.x - puff.r).toBeGreaterThanOrEqual(bx0 - 0.01);
      expect(puff.x + puff.r).toBeLessThanOrEqual(bx0 + bw + 0.01);
      expect(puff.y - puff.r).toBeGreaterThanOrEqual(by0 - 0.01);
      expect(puff.y + puff.r).toBeLessThanOrEqual(by0 + bh + 0.01);
    }
    // D1 ⇒ 无蒸汽
    const d1 = renderSnap({ ...snap2, reduceMotion: true });
    expect(panelCircleCount(d1)).toBe(base);
  });

  it('S1-⑤ 拍3 光泽扫带 + 连续揭纸滑出：p3=0.5 ⇒ woodSheen +1、揭纸 rect 位移 38px α=0.16；D1 无', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-sheen');
    const cmds0 = renderSnap(unfused);
    const mid3 = (IRON_STAGE3_START_MS + IRON_STAGE3_END_MS) / 2;
    const snap3 = { ...snap, waveProgress: mid3 / IRON_FINALE_MS };
    const cmds3 = renderSnap(snap3);
    const sheen = (cs: readonly DrawCommand[]): number =>
      cs.filter((c) => c.kind === 'polygon' && (c as { fill?: string }).fill === SHEEN_PEAK).length;
    expect(sheen(cmds3) - sheen(cmds0)).toBe(1);
    const bw = snap3.gridPitch * (snap3.gridCols - 1) + snap3.gridCell;
    const bh = snap3.gridPitch * (snap3.gridRows - 1) + snap3.gridCell;
    const peels = (cmds3 as readonly DrawCommand[]).filter(
      (c) => c.kind === 'rect' && (c as RectCommand).fill === PEEL_MID,
    ) as RectCommand[];
    expect(peels.length).toBe(1);
    expect(Math.abs((peels[0] as RectCommand).w - bw)).toBeLessThan(0.01);
    expect((peels[0] as RectCommand).x).toBeCloseTo(snap3.gridLeft + IRON_PEEL_DRIFT_PX * 0.5, 6);
    expect((peels[0] as RectCommand).y).toBeCloseTo(snap3.gridTop - bh + IRON_PEEL_DRIFT_PX * 0.5, 6); // Y-up 右上
    const d1 = renderSnap({ ...snap3, reduceMotion: true });
    expect(sheen(d1) - sheen(cmds0)).toBe(0);
    expect((d1 as readonly DrawCommand[]).filter((c) => c.kind === 'rect' && (c as RectCommand).fill === PEEL_MID).length).toBe(0);
  });

  it('S1-⑥ 定型帧负断言：无双 blit α / 无蒸汽 / 无光泽 / 无揭纸（命令流零瞬态残留）', () => {
    const calls: string[] = [];
    setBeadTintRuntime({
      getMaskId(kind, gauge) {
        calls.push(`${kind}:${gauge}`);
        return `tex:${kind}:${gauge}`;
      },
    });
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-final');
    const cmds0 = renderSnap(unfused);
    const cmdsF = renderSnap(snap); // ironFused=true, waveProgress=0
    expect(
      cmdsF.filter((c) => c.kind === 'blit' && (c as BlitCommand).alpha !== undefined).length,
    ).toBe(0);
    expect(panelCircleCount(cmdsF)).toBe(panelCircleCount(cmds0));
    expect(
      cmdsF.filter((c) => c.kind === 'polygon' && (c as { fill?: string }).fill === SHEEN_PEAK).length,
    ).toBe(
      cmds0.filter((c) => c.kind === 'polygon' && (c as { fill?: string }).fill === SHEEN_PEAK).length,
    );
    expect(
      cmdsF.filter((c) => c.kind === 'rect' && (c as RectCommand).fill === PEEL_MID).length,
    ).toBe(0);
  });

  it('S3 D1 孔渐缩保留（连续量）：p=0.5 全盘 fuseP=0.5 ⇒ 格心孔半径 = 基线×0.5', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-melt-d1', true);
    const { sx, sy } = meltCenter(snap);
    const base = holeRadiiAt(renderSnap(unfused), sx, sy);
    const d1 = holeRadiiAt(renderSnap({ ...unfused, waveProgress: 0.5, reduceMotion: true }), sx, sy);
    expect(d1.length).toBe(base.length);
    for (let k = 0; k < base.length; k++) {
      expect(d1[k]!).toBeCloseTo(base[k]! * (1 - 0.5), 6); // melt=0.5 ⇒ r×(1−melt)
    }
  });

  it('S4-③ melt 判别力自证：undefined/0/1 与不传逐字节相同；0<melt<1 才改输出；非 hideHole 上下文零生效', () => {
    const ser = (opts: Parameters<typeof drawFilledBead>[4]): string => {
      const b = new RenderModelBuilder(750, 1334);
      b.begin();
      drawFilledBead(b, 100, 100, 0, opts);
      return JSON.stringify(b.end().commands);
    };
    const plain = ser({ forceVector: true, hideHole: true, targetColorIdx: 0 });
    expect(ser({ forceVector: true, hideHole: true, targetColorIdx: 0, melt: undefined })).toBe(plain);
    expect(ser({ forceVector: true, hideHole: true, targetColorIdx: 0, melt: 0 })).toBe(plain);
    expect(ser({ forceVector: true, hideHole: true, targetColorIdx: 0, melt: 1 })).toBe(plain);
    expect(ser({ forceVector: true, hideHole: true, targetColorIdx: 0, melt: -0.3 })).toBe(plain);
    expect(ser({ forceVector: true, hideHole: true, targetColorIdx: 0, melt: 1.4 })).toBe(plain);
    expect(ser({ forceVector: true, hideHole: true, targetColorIdx: 0, melt: 0.5 })).not.toBe(plain);
    // 非 hideHole 上下文 ⇒ melt 一律零生效（语义钉死）
    const holed = ser({ forceVector: true, targetColorIdx: 0 });
    expect(ser({ forceVector: true, targetColorIdx: 0, melt: 0.5 })).toBe(holed);
  });
});

// ───────────────── S1 完整路径 · 点火门 / 相机 / 音震 / 面板时序

describe('S1 完整 3 段式 · game 真链（放大态 + 在途末珠开局）', () => {
  it('点火门 + 段1 复位 + 段2 音 + 段3 定型 + 到点开牌（全链单测）', () => {
    const h = createBeadsHarness({ noAssemble: true, noCameraPin: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.if-s1b' });
    const grid = h.game.grid;
    const fit = computeFitZoom(grid.cols, grid.rows, grid.contentColSpan());
    const haptics: string[] = [];
    h.events.on('haptic:trigger', (p) => haptics.push((p as { kind: string }).kind));
    h.game.setZoomForDebug(Math.max(1, fit * 0.6)); // 低于 fit 侧偏移（fit=2 已触缩放上限）
    h.advance(0.1);
    const z0 = h.game.snapshot.camZoom;
    expect(z0).toBeLessThan(fit - 0.02); // 非 fit 偏移动态成立
    fillBoard(h);
    expect(h.game.phase).toBe('level-clear');
    // S1-1 点火门：末珠在途 ⇒ 通道未起播、面板未开、选区清零
    expect(h.game.snapshot.waveProgress).toBe(0);
    expect(h.game.clearPanel.visible).toBe(false);
    expect(h.game.snapshot.traySelected).toBeLessThan(0);
    expect(h.game.snapshot.boardGroupCount).toBe(0);
    // 触底 ⇒ 段1 起播，相机平滑补间（非 D1 ⇒ 未到点前仍在途中）
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 100) / 1000);
    expect(h.game.snapshot.waveProgress).toBeGreaterThan(0);
    expect(h.game.snapshot.camZoom).toBeGreaterThan(z0); // 平滑回补（非 D1 不瞬跳）
    expect(h.game.snapshot.camZoom).toBeLessThan(fit - 0.005);
    h.advance((IRON_STAGE1_MS - 100) / 1000 + 0.05); // 帧量化余量（补间尾帧）
    expect(h.game.snapshot.camZoom).toBeCloseTo(fit, 2); // 段1 终点 = fit 居中
    // S1-3 段2：热烫音 1 次（[WXG-T-1165] 专用 `sfx_iron_steam` 原速，⛔ 不再借 DISSOLVE@0.65）
    h.advance((IRON_STAGE2_START_MS - IRON_STAGE1_MS + 60) / 1000);
    h.services.audio.flush(0);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_IRON_STEAM).length).toBe(1);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_DISSOLVE).length, '段 2 不再借道 sfx_dissolve').toBe(0);
    // S1-4 拍2 终点：ironFused=true，叮延至拍3 IRON_DING_MS（1280ms）独占恰 1
    h.advance((IRON_STAGE2_END_MS - IRON_STAGE2_START_MS + 20) / 1000);
    h.services.audio.flush(0);
    expect(h.game.snapshot.ironFused).toBe(true);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_CLEAR).length).toBe(0);
    // 推进过 IRON_DING_MS（1280ms）触发 sfx_clear 叮 + success 震动
    h.advance((IRON_DING_MS - IRON_STAGE2_END_MS + 60) / 1000);
    h.services.audio.flush(0);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_CLEAR).length).toBe(1);
    expect(haptics.filter((k) => k === 'success').length).toBe(1);
    expect(h.game.clearPanel.visible).toBe(false);
    // S1-5 拍4 到点：面板 + 彩带；定型位保持
    h.advance((IRON_FINALE_MS - IRON_DING_MS + 60) / 1000);
    h.services.audio.flush(0);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.audio.played).not.toContain(AUDIO_CLIP_PANEL_IN);
    expect(h.game.snapshot.confettiProgress).toBeGreaterThan(0);
    expect(h.game.snapshot.ironFused).toBe(true);
    expect(h.game.snapshot.waveProgress).toBe(0);
  });
});

// ───────────────── S1 tint-blit 臂（WXG-T-226 运行时注入）

describe('S1 tint-blit 臂 · 融合格切 holeless mask（双臂一致）', () => {
  afterEach(() => setBeadTintRuntime(undefined));

  it('ironFused ⇒ 保留 holeless 单珠 blit + 轻量融釉罩；未融合基线 ⇒ 全为 holed', () => {
    const calls: Array<{ kind: string; gauge: string }> = [];
    setBeadTintRuntime({
      getMaskId(kind, gauge) {
        calls.push({ kind, gauge });
        return `tex:${kind}:${gauge}`;
      },
    });
    const h = mkClear('wxgame.beads.test.if-blit');
    h.advance((IRON_STAGE2_END_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.05); // 段2 扫完 ⇒ 定型位
    const fused = { ...h.game.snapshot, waveProgress: 0 }; // 定型展示态（到点后口径）
    expect(fused.ironFused).toBe(true);
    renderModel(fused);
    const fusedHoleless = calls.filter((c) => c.kind === 'bead' && c.gauge === 'holeless').length;
    const fusedHoled = calls.filter((c) => c.kind === 'bead' && c.gauge === 'holed').length;
    expect(fusedHoleless).toBeGreaterThan(0); // 定型后保留 holeless 珠面材质
    calls.length = 0;
    renderModel({ ...fused, ironFused: false, waveProgress: 0 }); // 真静帧基线
    const plainHoleless = calls.filter((c) => c.kind === 'bead' && c.gauge === 'holeless').length;
    const plainHoled = calls.filter((c) => c.kind === 'bead' && c.gauge === 'holed').length;
    expect(plainHoled).toBeGreaterThan(0); // 未融合基线 holed 取孔
    expect(plainHoled).toBeGreaterThan(fusedHoled);
    expect(plainHoleless).toBe(0);
    // 融釉罩尺寸腿：每格融釉罩边长恒 = `gridPitch + TILE_BLEED * 2`。
    const glazeSide = fused.gridPitch + TILE_BLEED * 2;
    const glazeFill = withAlpha(DEFAULT_PALETTE.panel, resolveBeadIronGlazeAlpha(fused.beadStyle));
    const glazeRects = renderModel(fused).commands.filter(
      (c) =>
        c.kind === 'rect' &&
        (c as RectCommand).fill === glazeFill &&
        Math.abs((c as RectCommand).w - glazeSide) < 0.01 &&
        Math.abs((c as RectCommand).h - glazeSide) < 0.01,
    ) as RectCommand[];
    expect(glazeRects.length).toBeGreaterThan(0);
  });
});

// ───────────────── S1 PhaseRouteBinder · 演出期无提前 scrim

describe('S1 PhaseRouteBinder · clear 路由挂面板可见门', () => {
  function mkBinder(): { nav: Navigator; b: PhaseRouteBinder } {
    const nav = new Navigator();
    const b = new PhaseRouteBinder(nav, {
      menu: () => {},
      play: () => {},
      replay: () => {},
      modal: () => {},
      panel: () => {},
      panelTap: () => true,
    }, 'play');
    return { nav, b };
  }

  it('level-clear + 面板未开 ⇒ 栈无 clear；面板开 ⇒ 压入；回 playing ⇒ 弹出', () => {
    const { nav, b } = mkBinder();
    const topName = (): string | undefined => nav.routes[nav.depth - 1]?.name;
    b.syncPhase('level-clear', 'normal', false);
    expect(topName()).toBe('play'); // 演出期栈顶 = 基础页（无 clear:scrim）
    b.syncPhase('level-clear', 'normal', true);
    expect(topName()).toBe('clear');
    b.syncPhase('playing', 'normal');
    expect(topName()).toBe('play');
  });

  it('默认参（clearPanelVisible 省略）= 旧口径（面板即压）', () => {
    const { nav: nav2, b } = mkBinder();
    b.syncPhase('level-clear', 'normal');
    expect(nav2.routes[nav2.depth - 1]?.name).toBe('clear');
  });
});

// ───────────────── S2 快进防穿透（主钮坐标）

describe('S2 300ms 快进 · 主钮坐标防穿透', () => {
  const nextRect = clearPanelLayout({ lastLevel: false }).buttons.find((btn) => btn.id === 'next')!.rect;
  const nextCx = (nextRect.xMin + nextRect.xMax) / 2;
  const nextCy = (nextRect.yMin + nextRect.yMax) / 2;

  it('150ms 点击被忽略；400ms 点击 = 快进开牌（不触发 next）；下一次点击正常走按钮', () => {
    const h = mkClear('wxgame.beads.test.if-s2');
    const haptics: string[] = [];
    h.events.on('haptic:trigger', (p) => haptics.push((p as { kind: string }).kind));
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 150) / 1000); // 演出 ~150ms
    const lvlBefore = h.game.levelIndex;
    h.game.tapDesign(nextCx, nextCy);
    expect(h.game.clearPanel.visible).toBe(false); // S2-1
    expect(h.game.levelIndex).toBe(lvlBefore);
    h.advance(0.25); // 演出 ~400ms > 解锁点
    // 测试夹具的 `advance` 不逐帧 flush 音频：先把填盘阶段排队的心跳/落子/飞钟等旧请求冲掉，
    // 避免其占满 `AudioScheduler._maxPerFrame`（6 种 clip/帧）把快进开牌同帧的 `sfx_new_best` 挤丢。
    h.services.audio.flush(0);
    h.game.tapDesign(nextCx, nextCy);
    expect(h.game.clearPanel.visible).toBe(true); // S2-2 跳至定型并开牌
    expect(h.game.phase).toBe('level-clear'); // ⛔ 不穿透触发 next
    expect(h.game.levelIndex).toBe(lvlBefore);
    expect(h.game.snapshot.ironFused).toBe(true);
    h.services.audio.flush(0);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_CLEAR).length).toBe(1); // 补触发"叮"
    // `[WXG-T-1291 · spec §3.5-7]` 首通刷新纪录：面板揭晓同帧补发 `sfx_new_best` + success；
    // 此处与快进补发的段界叮同帧 ⇒ 叮 1 + 新纪录 1 = success ×2（⛔ 双响叮仍恰 1）。
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_NEW_BEST).length).toBe(1);
    expect(haptics.filter((k) => k === 'success').length).toBe(2);
    h.advance(0.6); // 星级动画放行交互
    h.game.tapDesign(nextCx, nextCy);
    expect(h.game.phase).not.toBe('level-clear'); // S2-3 正常按钮命中
  });
});

// ───────────────── S3 reduceMotion（D1）退化路径

describe('S3 D1 退化 · 400ms 静态窗（相机 0ms 复位 / 无锋线星屑 / 点击防穿透）', () => {
  it('相机瞬时 fit；命令层无 45° 锋线与星屑；期间点击立即开牌且不触发按钮', () => {
    const h = createBeadsHarness({ noAssemble: true, noCameraPin: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.if-s3' });
    h.game.applySettingsAction('toggle-reduce-motion');
    const grid = h.game.grid;
    const fit = computeFitZoom(grid.cols, grid.rows, grid.contentColSpan());
    h.game.setZoomForDebug(fit * 1.4);
    h.advance(0.1);
    fillBoard(h);
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 50) / 1000); // 触底点火（D1 亦起播）
    expect(h.game.snapshot.waveProgress).toBeGreaterThan(0);
    expect(h.game.snapshot.camZoom).toBeCloseTo(fit, 4); // 0ms 瞬时复位
    const snap = h.game.snapshot;
    const cmdsShow = renderSnap(snap);
    const cmdsBase = renderSnap({ ...snap, waveProgress: 0, ironFused: false });
    const bandFill = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_EDGE_ALPHA);
    expect(countFill(cmdsShow, 'polygon', bandFill)).toBe(countFill(cmdsBase, 'polygon', bandFill)); // 无移动锋线
    expect(countFill(cmdsShow, 'polygon', withAlpha(DEFAULT_PALETTE.clearRewardInk, 1)))
      .toBe(countFill(cmdsBase, 'polygon', withAlpha(DEFAULT_PALETTE.clearRewardInk, 1))); // 无星屑
    const bw = snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    expect(cmdsShow.some((c) => c.kind === 'rect' && Math.abs((c as RectCommand).w - bw) < 0.01)).toBe(true); // 静态暖光晕在
    // 期间点击 ⇒ 立即开牌、防穿透
    const rect = clearPanelLayout({ lastLevel: false }).buttons.find((btn) => btn.id === 'next')!.rect;
    const lvlBefore = h.game.levelIndex;
    h.game.tapDesign((rect.xMin + rect.xMax) / 2, (rect.yMin + rect.yMax) / 2);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.game.levelIndex).toBe(lvlBefore); // ⛔ 不穿透
  });

  it('无点击 ⇒ 400ms 到点自动开牌（不空等 1400ms）', () => {
    const h = mkClear('wxgame.beads.test.if-s3b');
    const haptics: string[] = [];
    h.events.on('haptic:trigger', (p) => haptics.push((p as { kind: string }).kind));
    h.game.applySettingsAction('toggle-reduce-motion');
    h.game.retryLevel();
    fillBoard(h);
    expect(h.game.clearPanel.visible).toBe(false);
    h.advance((IRON_REDUCE_MOTION_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.game.snapshot.ironFused).toBe(true);
    // [WXG-T-1165 T-Fix-04③] D1 退化到点开牌：叮 + success 各恰 1，⛔ 蒸汽音不播（段 2 被跳过）。
    h.services.audio.flush(0);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_CLEAR).length).toBe(1);
    // `[WXG-T-1291 · spec §3.5-7]` D1 首通新纪录同帧 `sfx_new_best` + success ⇒ success = 2。
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_NEW_BEST).length).toBe(1);
    expect(haptics.filter((k) => k === 'success').length).toBe(2);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_IRON_STEAM).length).toBe(0);
  });
});

// ───────────────── S4 边界 / 退出清理 / 常量零变更

describe('S4 边界与清理', () => {
  it('48×48 大盘：t=1020ms 末格 (47,47) fuseP === 1（无截尾）；1×1 无 NaN/Infinity', () => {
    expect(ironCellFuseProgress(47, 47, 48, 48, IRON_STAGE2_END_MS, false)).toBe(1);
    for (const p of [0, 0.001, 0.5, 0.999, 1]) {
      const s: IronFinaleState = { active: false, stage: 0, elapsedMs: 0, sweepProgress: 0, paperAlpha: 0, paperDropProgress: 0, peelProgress: 0, liftScale: 1, sparkleProgress: 0 };
      ironFinaleEnvelope(p, false, s);
      expect(Number.isFinite(s.elapsedMs)).toBe(true);
      expect(Number.isFinite(s.paperAlpha)).toBe(true);
      expect(Number.isFinite(s.liftScale)).toBe(true);
    }
  });

  it('离开 level-clear 即清：retryLevel / next（advanceAfterClear）后 ironFused=false、waveProgress=0', () => {
    const h = mkClear('wxgame.beads.test.if-s4-retry');
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 1100) / 1000);
    expect(h.game.snapshot.ironFused).toBe(true);
    h.game.retryLevel();
    expect(h.game.snapshot.ironFused).toBe(false);
    expect(h.game.snapshot.waveProgress).toBe(0);

    const h2 = mkClear('wxgame.beads.test.if-s4-next');
    h2.advance((IRON_FINALE_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
    expect(h2.game.clearPanel.visible).toBe(true);
    h2.advance(0.6); // 放行交互
    const rect = clearPanelLayout({ lastLevel: false }).buttons.find((btn) => btn.id === 'next')!.rect;
    h2.game.tapDesign((rect.xMin + rect.xMax) / 2, (rect.yMin + rect.yMax) / 2);
    expect(h2.game.phase).not.toBe('level-clear');
    expect(h2.game.snapshot.ironFused).toBe(false);
    expect(h2.game.snapshot.waveProgress).toBe(0);
  });

  it('常量零变更：WAVE_MS=800 保留派生 / COLOR_WAVE_MS=400 / COLOR_WAVE_SWEEP_MS=800 / TRAVEL=FLASH=400（WXG-T-1211 重分配腿）/ 面板延迟挂 IRON_FINALE_MS / 融合边长 = BEAD_PITCH + TILE_BLEED×2', () => {
    expect(WAVE_MS).toBe(800);
    expect(COLOR_WAVE_MS).toBe(400);
    expect(COLOR_WAVE_SWEEP_MS).toBe(800);
    // [WXG-T-1211] 通道总长不动（上面 800 腿原样），800 内部 600/200 → 400/400 重分配。
    expect(COLOR_WAVE_TRAVEL_MS).toBe(400);
    expect(COLOR_WAVE_FLASH_MS).toBe(400);
    expect(CLEAR_PANEL_DELAY_MS).toBe(IRON_FINALE_MS);
    expect(BEAD_PITCH + TILE_BLEED * 2).toBe(33);
    expect(BEAD_CELL).toBe(30);
    expect(IRON_STAGE2_END_MS - IRON_STAGE2_START_MS - IRON_CELL_FUSE_MS).toBe(620);
  });
});

// ───────────────── S1-2 / S2-2 壳级蒙版门（[T-Fix-01] 自 beads-shell.test.ts 迁入，⛔ 不回迁）

const SCRIM_FILL = `rgba(${PANEL_SCRIM_RGB.r},${PANEL_SCRIM_RGB.g},${PANEL_SCRIM_RGB.b},${PANEL_SCRIM_ALPHA})`;

/** 最小壳 rig（[WXG-T-1164] 只为蒙版判据；不复制 beads-shell.test.ts 的完整夹具）。 */
function shellRig(): ReturnType<typeof createBeadsShell> {
  let now = 1_700_000_000_000;
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const services: GameServices = {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng('iron-finale-shell-seed'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const shell = createBeadsShell({
    clock: () => now,
    metaKey: 'test.if1164.shell.meta',
    play: { saveKey: 'test.if1164.shell.play', noBootAssembly: true, levels: [simpleTestLevel()] },
    initialScreen: 'play',
  });
  shell.init(services);
  return shell;
}

describe('S1 壳级 · 演出期无 clear:scrim + 快进开牌同帧落遮罩（S1-2 / S2-2）', () => {
  it('烫熨窗内盘面不被提前压暗；快进点击后遮罩随面板同帧落下', () => {
    const shell = shellRig();
    const game = shell.play;
    const grid = game.grid;
    outer: for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        if (!grid.isFillable(row, col)) continue;
        const slot = game.giveTrayBead(grid.requiredColor(row, col));
        if (slot < 0) throw new Error('tray full');
        game.selectTraySlot(slot);
        if (!game.tapGridCell(row, col)) throw new Error('place failed');
        if (game.phase !== 'playing') break outer;
      }
    }
    for (let i = 0; i < 30 && game.phase === 'playing'; i++) game.update(1 / 60);
    expect(game.phase).toBe('level-clear');
    expect(game.clearPanel.visible).toBe(false);
    const emit = (): readonly DrawCommand[] => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      shell.buildRenderModel(b);
      return b.end().commands;
    };
    const hasScrim = (cmds: readonly DrawCommand[]): boolean =>
      cmds.some(
        (c) =>
          c.kind === 'rect' &&
          (c as RectCommand).w === DESIGN_W &&
          (c as RectCommand).h === DESIGN_H &&
          (c as { fill?: string }).fill === SCRIM_FILL,
      );
    expect(hasScrim(emit())).toBe(false); // 演出期盘面不被半透黑罩提前压暗
    // 越过点火门 + 快进解锁点（300ms + 末珠飞行余量），再点任意处。
    const frames = Math.ceil((IRON_SKIP_UNLOCK_MS + FLIGHT_TRAY_TO_BOARD_MS + 80) / (1000 / 60));
    for (let i = 0; i < frames; i++) game.update(1 / 60);
    expect(game.clearPanel.visible).toBe(false); // 仍未到 1400ms 自动开牌点
    game.tapDesign(375, 120);
    expect(game.clearPanel.visible).toBe(true); // 快进命中 ⇒ 跳至定型展示态并开牌
    expect(game.snapshot.ironFused).toBe(true);
    // `[WXG-T-1222]` 包 3：遮罩改路由 `dialogPhaseRoute('clear')` 动态渐变（scrimProgress 随
    // 面板 ModalLifecycle 采样）——开牌当帧 α≈0（零突变，S1-2「演出期不压暗」精神保留），
    // 推进完 200ms 入场后遮罩落满浓度（裁定 1 延续）。
    for (let i = 0; i < 14; i++) game.update(1 / 60);
    expect(hasScrim(emit())).toBe(true);
  });
});
