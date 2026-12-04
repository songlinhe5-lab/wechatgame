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
    polygonVertices,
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
    AUDIO_CLIP_PANEL_IN,
    BEAD_CELL,
    BEAD_PITCH,
    CLEAR_PANEL_DELAY_MS,
    COLOR_WAVE_MS,
    COLOR_WAVE_SWEEP_MS,
    DESIGN_H,
    DESIGN_W,
    FLIGHT_TRAY_TO_BOARD_MS,
    IRON_CELL_FUSE_MS,
    IRON_FINALE_MS,
    IRON_LIFT_PEAK_SCALE,
    IRON_PAPER_BASE_ALPHA,
    IRON_PAPER_EDGE_ALPHA,
    IRON_REDUCE_MOTION_MS,
    IRON_SKIP_UNLOCK_MS,
    IRON_SPARKLE_COUNT,
    IRON_STAGE1_MS,
    IRON_STAGE2_END_MS,
    IRON_STAGE2_START_MS,
    PANEL_SCRIM_ALPHA,
    PANEL_SCRIM_RGB,
    TILE_BLEED,
    WAVE_MS,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';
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

describe('G8 烫熨融合成型 · 包络纯函数（ux-spec §5 / assets-spec §1.6.4 指针注）', () => {
  const freshIron = (): IronFinaleState => ({
    active: false, stage: 0, elapsedMs: 0, sweepProgress: 0,
    paperAlpha: 0, liftScale: 1, sparkleProgress: 0,
  });

  it('progress ≤ 0 ⇒ 全字段归零（active=false 静态门哨兵），无条件覆写脏槽', () => {
    const dirty: IronFinaleState = {
      active: true, stage: 3, elapsedMs: 999, sweepProgress: 1,
      paperAlpha: 0.2, liftScale: 1.04, sparkleProgress: 0.5,
    };
    ironFinaleEnvelope(0, false, dirty);
    expect(dirty).toEqual({
      active: false, stage: 0, elapsedMs: 0, sweepProgress: 0,
      paperAlpha: 0, liftScale: 1, sparkleProgress: 0,
    });
    ironFinaleEnvelope(-1, true, dirty);
    expect(dirty.active).toBe(false);
  });

  it('段界：0–300 段1 纯复位 / 300–1050 段2 扫光 / 1050–1400 段3 轻抬定型（α=sin 单峰）', () => {
    const s = freshIron();
    ironFinaleEnvelope((IRON_STAGE1_MS - 0.01) / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(1);
    expect(s.sweepProgress).toBe(0);
    expect(s.paperAlpha).toBe(0);
    expect(s.liftScale).toBe(1);
    ironFinaleEnvelope(IRON_STAGE2_START_MS / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(2);
    expect(s.sweepProgress).toBeCloseTo(0, 6);
    ironFinaleEnvelope(700 / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(2);
    expect(s.sweepProgress).toBeCloseTo((700 - IRON_STAGE2_START_MS) / (IRON_STAGE2_END_MS - IRON_STAGE2_START_MS), 6);
    expect(s.paperAlpha).toBeCloseTo(IRON_PAPER_BASE_ALPHA * Math.sin(Math.PI * s.sweepProgress), 9);
    expect(s.liftScale).toBe(1);
    ironFinaleEnvelope(IRON_STAGE2_END_MS / IRON_FINALE_MS, false, s);
    expect(s.stage).toBe(3);
    expect(s.sweepProgress).toBe(1);
    expect(s.paperAlpha).toBe(0);
    expect(s.liftScale).toBeCloseTo(1, 6); // p3=0 ⇒ sin=0 ⇒ 两端恒 1.00
    ironFinaleEnvelope((IRON_STAGE2_END_MS + 175) / IRON_FINALE_MS, false, s); // p3=0.5 ⇒ 峰值
    expect(s.liftScale).toBeCloseTo(IRON_LIFT_PEAK_SCALE, 6);
    expect(s.sparkleProgress).toBeCloseTo(0.5, 6);
    ironFinaleEnvelope(1, false, s);
    expect(s.stage).toBe(3);
    expect(s.liftScale).toBeCloseTo(1, 6); // 0 往复：终点落回 1.00
    expect(s.sparkleProgress).toBe(1);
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
  function ironSnap(saveKey: string): { snap: BeadsSnapshot; unfused: BeadsSnapshot } {
    const h = mkClear(saveKey);
    h.advance((CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.game.snapshot.ironFused).toBe(true); // 到点后定型位保持（S1-5）
    return { snap: h.game.snapshot, unfused: { ...h.game.snapshot, ironFused: false } };
  }

  const countFill = (
    cmds: readonly DrawCommand[],
    kind: string,
    fill: string,
  ): number => cmds.filter((c) => c.kind === kind && (c as { fill?: string }).fill === fill).length;

  it('段2（t=700ms）：+1 暖白底罩 rect（全盘尺寸）+ 锋线 polygon 比基线 +1；D1 无锋线（S3）', () => {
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
    // 基线帧本就有同色 UI 十边形 ⇒ 判据取**增量**（⛔ 绝对计数，防误绑无关图元）。
    const bandFill = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_EDGE_ALPHA);
    expect(countFill(cmds2, 'polygon', bandFill) - countFill(cmds0, 'polygon', bandFill)).toBe(1);
    const d1 = renderSnap({ ...snap2, reduceMotion: true });
    expect(countFill(d1, 'polygon', bandFill) - countFill(cmds0, 'polygon', bandFill)).toBe(0);
    expect(paperCount(d1)).toBe(1); // 静态暖光晕仍在
  });

  it('段3（p3=0.5）：星屑两色各 +4 枚（合计 IRON_SPARKLE_COUNT）；D1 全程无星屑', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-cmd-stage3');
    const snap3 = { ...snap, waveProgress: (IRON_STAGE2_END_MS + 175) / IRON_FINALE_MS };
    const cmds0 = renderSnap(unfused);
    const cmds3 = renderSnap(snap3);
    const ink = withAlpha(DEFAULT_PALETTE.clearRewardInk, 1);
    const sheen = withAlpha(DEFAULT_PALETTE.woodSheen, 1);
    const diff =
      countFill(cmds3, 'polygon', ink) - countFill(cmds0, 'polygon', ink) +
      (countFill(cmds3, 'polygon', sheen) - countFill(cmds0, 'polygon', sheen));
    expect(diff).toBe(IRON_SPARKLE_COUNT);
    const d1 = renderSnap({ ...snap3, reduceMotion: true });
    expect(countFill(d1, 'polygon', ink) - countFill(cmds0, 'polygon', ink)).toBe(0);
  });

  it('定型态（ironFused=true, waveProgress=0）：珠体面片宽度较未融合基线放大（闭缝）且无底罩/锋线残留', () => {
    const { snap, unfused } = ironSnap('wxgame.beads.test.g8-cmd-fused');
    const mF = renderModel(snap); // ironFused = true
    const mU = renderModel(unfused);
    const bx = snap.gridLeft + snap.gridCell / 2;
    const cy = snap.gridTop - snap.gridCell / 2;
    /** 格心 ±4px 窗内最宽 polygon 的横向跨度（珠体面片，八边形斜放 ⇒ 跨度 ≈ size×√2）。 */
    const widestAt = (m: RenderModel): number => {
      let w = 0;
      for (const c of m.commands) {
        if (c.kind !== 'polygon') continue;
        const pts = polygonVertices(m, c);
        let x0 = Infinity;
        let x1 = -Infinity;
        let y0 = Infinity;
        let y1 = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          x0 = Math.min(x0, pts[i]!);
          x1 = Math.max(x1, pts[i]!);
          y0 = Math.min(y0, pts[i + 1]!);
          y1 = Math.max(y1, pts[i + 1]!);
        }
        if (Math.abs((x0 + x1) / 2 - bx) < 4 && Math.abs((y0 + y1) / 2 - cy) < snap.gridPitch / 2) w = Math.max(w, x1 - x0);
      }
      return w;
    };
    const wU = widestAt(mU);
    const wF = widestAt(mF);
    expect(wU).toBeGreaterThan(0);
    expect(wF).toBeGreaterThan(wU * 1.05); // 30 − inset → 33px 闭缝（方向钉死，不绑精确斜放系数）
    const cmdsF = mF.commands;
    const cmdsU = mU.commands;
    const bandFill = withAlpha(DEFAULT_PALETTE.panel, IRON_PAPER_EDGE_ALPHA);
    expect(countFill(cmdsF, 'polygon', bandFill)).toBe(countFill(cmdsU, 'polygon', bandFill)); // 无锋线
    const bw = snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    expect(
      cmdsF.filter((c) => c.kind === 'rect' && Math.abs((c as RectCommand).w - bw) < 0.01).length,
    ).toBe(0); // 无底罩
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
    // S1-4 段2 终点：叮 + success 震动 + ironFused（面板仍未开 = 裁定 1 窗长）
    h.advance((IRON_STAGE2_END_MS - IRON_STAGE2_START_MS + 60) / 1000);
    h.services.audio.flush(0);
    expect(h.game.snapshot.ironFused).toBe(true);
    // [WXG-T-1165 去重后] `level:cleared` 0ms 抢跑声震映射已撤（effects-dispatch），
    // `sfx_clear` + `success` 由段界 `onIronDing` **独占恰 1**（AV-01 回传缺口①收编）。
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_CLEAR).length).toBe(1);
    expect(haptics.filter((k) => k === 'success').length).toBe(1);
    expect(h.game.clearPanel.visible).toBe(false);
    // S1-5 段3 到点：面板 + 彩带（[WXG-T-1171 · AV-05] 抽屉音退出播放 ⇒ 面板仍开、零 panel_in）；定型位保持
    h.advance((IRON_FINALE_MS - IRON_STAGE2_END_MS + 60) / 1000);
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

  it('ironFused ⇒ bead 取孔全为 holeless；未融合基线 ⇒ 全为 holed', () => {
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
    expect(fusedHoleless).toBeGreaterThan(0); // 盘面珠走 holeless blit（⛔ 静默回退矢量）
    calls.length = 0;
    renderModel({ ...fused, ironFused: false, waveProgress: 0 }); // 真静帧基线
    const plainHoleless = calls.filter((c) => c.kind === 'bead' && c.gauge === 'holeless').length;
    const plainHoled = calls.filter((c) => c.kind === 'bead' && c.gauge === 'holed').length;
    expect(plainHoled).toBeGreaterThan(0); // 未融合基线 holed 取孔
    // 差分判据：融合 ⇒ 盘面珠整批从 holed 切到 holeless（托盘小珠两态恒定，不参与差分）。
    expect(fusedHoleless - plainHoleless).toBe(plainHoled - fusedHoled);
    expect(fusedHoleless - plainHoleless).toBeGreaterThan(0);
    // [T-Fix-03] 闭缝尺寸腿：融合后盘面珠 blit 边长恒 = `gridPitch + TILE_BLEED×2`（33px，
    // 与矢量臂 `draft.size` 同式；托盘珠走 holed ⇒ `bead:holeless` 集内无混入）。
    const fuseSide = fused.gridPitch + TILE_BLEED * 2;
    const holelessBlits = renderModel(fused).commands.filter(
      (c) => c.kind === 'blit' && (c as { textureId?: string }).textureId === 'tex:bead:holeless',
    ) as Array<{ w: number; h: number }>;
    expect(holelessBlits.length).toBe(fusedHoleless);
    expect(holelessBlits.length).toBeGreaterThan(0);
    for (const b of holelessBlits) {
      expect(b.w).toBeCloseTo(fuseSide, 6);
      expect(b.h).toBeCloseTo(fuseSide, 6);
    }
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
    h.game.tapDesign(nextCx, nextCy);
    expect(h.game.clearPanel.visible).toBe(true); // S2-2 跳至定型并开牌
    expect(h.game.phase).toBe('level-clear'); // ⛔ 不穿透触发 next
    expect(h.game.levelIndex).toBe(lvlBefore);
    expect(h.game.snapshot.ironFused).toBe(true);
    h.services.audio.flush(0);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_CLEAR).length).toBe(1); // 补触发"叮"
    // [WXG-T-1165 T-Fix-04②] 快进补发的段界叮与 success 震动成对恰 1（⛔ 双响不复现）。
    expect(haptics.filter((k) => k === 'success').length).toBe(1);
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
    expect(haptics.filter((k) => k === 'success').length).toBe(1);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_IRON_STEAM).length).toBe(0);
  });
});

// ───────────────── S4 边界 / 退出清理 / 常量零变更

describe('S4 边界与清理', () => {
  it('48×48 大盘：t=1050ms 末格 (47,47) fuseP === 1（无截尾）；1×1 无 NaN/Infinity', () => {
    expect(ironCellFuseProgress(47, 47, 48, 48, IRON_STAGE2_END_MS, false)).toBe(1);
    for (const p of [0, 0.001, 0.5, 0.999, 1]) {
      const s: IronFinaleState = { active: false, stage: 0, elapsedMs: 0, sweepProgress: 0, paperAlpha: 0, liftScale: 1, sparkleProgress: 0 };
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

  it('常量零变更：WAVE_MS=800 保留派生 / COLOR_WAVE_MS=400 / COLOR_WAVE_SWEEP_MS=800 / 面板延迟挂 IRON_FINALE_MS / 融合边长 = BEAD_PITCH + TILE_BLEED×2', () => {
    expect(WAVE_MS).toBe(800);
    expect(COLOR_WAVE_MS).toBe(400);
    expect(COLOR_WAVE_SWEEP_MS).toBe(800);
    expect(CLEAR_PANEL_DELAY_MS).toBe(IRON_FINALE_MS);
    expect(BEAD_PITCH + TILE_BLEED * 2).toBe(33);
    expect(BEAD_CELL).toBe(30);
    expect(IRON_STAGE2_END_MS - IRON_STAGE2_START_MS - IRON_CELL_FUSE_MS).toBe(630);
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
    expect(hasScrim(emit())).toBe(true); // 遮罩随面板同帧落下（裁定 1 延续）
  });
});
