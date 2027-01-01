/**
 * powerup-p2-polish.test.ts — WXG-T-1495 道具 P2 细节抛光回归测试。
 *
 * 覆盖：
 *  - P2-1：换珠弧线池扩容至 ≥49（覆盖 Lv3 7×7）；多弧线波前错峰显隐（非齐闪），单弧保持兼容
 *  - P2-2：`findBestWindowAnchor` 选色加权（Lv2/Lv3）；`trayRestore` Lv2/Lv3 额外直归珠计入 `affectedCells`
 *  - P2-3a：`drawPowerupPlaque` 避让高盘面、冻结条与上方连击飘字且不越出 `TRAY_BAND`
 *  - P2-3b：三道具释放首帧（t=0）仅播专属器物音不抢发 `sfx_place`；`windowRestore` 波前推进时依次奏响升调五声音阶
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
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { DEFAULT_TUNING } from '../src/config/tuning.js';
import {
  AUDIO_CLIP_PLACE,
  AUDIO_CLIP_POWERUP_BRUSH,
  AUDIO_CLIP_POWERUP_IRON,
  AUDIO_CLIP_POWERUP_SIEVE,
} from '../src/config/tuning/audio.js';
import { DESIGN_H, DESIGN_W, TRAY_BAND } from '../src/config/tuning/layout.js';
import { FLIGHT_KIND_BOARD_TO_BOARD } from '../src/config/tuning/motion-flight.js';
import { POWERUP_SWAP_ARC_MAX } from '../src/config/tuning/motion-solver.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { powerupCardRects, aimConfirmCapsuleRect } from '../src/config/tuning/powerup-layout.js';
import { trayTopY } from '../src/config/tuning/board-tray.js';
import { findBestWindowAnchor } from '../src/systems/powerup-smart-solver.js';
import { drawAimOverlay } from '../src/view/play-page/powerup/aim-overlay.js';
import { boardCenterX, boardCenterY } from '../src/view/play-page/shared.js';
import { evaluateVfxLifecycle, createVfxLifecycleState, VFX_LC_CAMERA_FADE } from '../src/view/vfx-event-coords.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { PowerupVfxState } from '../src/game/beads-game/feedback-fx/powerup-vfx-state.js';
import { createSnapshot } from '../src/game/state.js';
import { drawPowerupPlaque, drawSwapArcs } from '../src/view/play-page/powerup/vfx-burst.js';
import { simpleTestLevel } from './helpers.js';

interface RecordedPlay { clipId: string; rate?: number; volume?: number; }

function createRecordingAudio() {
  const plays: RecordedPlay[] = [];
  const scheduler = new AudioScheduler(new NullAudioBackend());
  const origPlay = scheduler.play.bind(scheduler);
  scheduler.play = (clipId, opts) => {
    plays.push({ clipId, rate: opts?.rate, volume: opts?.volume });
    origPlay(clipId, opts);
  };
  return { plays, scheduler };
}

function setupGame(saveKey: string, extraLevels?: { level?: ReturnType<typeof simpleTestLevel> }) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const events = new EventBus<EventMap>();
  const rec = createRecordingAudio();
  const powerupEvents: Array<{ type: string; affectedCells: Array<{ row: number; col: number }> }> = [];
  events.on('powerup:used', (payload) => {
    powerupEvents.push(payload as { type: string; affectedCells: Array<{ row: number; col: number }> });
  });
  const services: GameServices = {
    events,
    input: new InputManager(),
    audio: rec.scheduler,
    storage: platform.createStorage(),
    rng: createRng(`${saveKey}-rng`),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const game = new BeadsGame({
    levels: [extraLevels?.level ?? simpleTestLevel({ time: 180 })],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => true,
    saveKey,
  });
  game.init(services);
  return { game, events, rec, powerupEvents, services };
}

function fillBoard(game: BeadsGame): void {
  const g = game.grid;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
    }
  }
}

function makeSnap() {
  const snap = createSnapshot(DEFAULT_TUNING);
  snap.gridRows = 12;
  snap.gridCols = 12;
  snap.gridCell = 40;
  snap.gridPitch = 44;
  snap.gridLeft = 100;
  snap.gridTop = 1000;
  snap.reduceMotion = false;
  return snap;
}

describe('P2-1: 换珠弧线扩容至 49 与波前错峰显隐', () => {
  it('POWERUP_SWAP_ARC_MAX ≥ 49 且多弧线在 p=0.15/0.5/0.85 错峰分段显隐', () => {
    expect(POWERUP_SWAP_ARC_MAX).toBeGreaterThanOrEqual(49);
    const snap = makeSnap();
    snap.swapArcCount = 24;
    for (let i = 0; i < 24; i++) {
      const base = i * 5;
      snap.swapArcData[base] = 0;
      snap.swapArcData[base + 1] = i % 6;
      snap.swapArcData[base + 2] = 5;
      snap.swapArcData[base + 3] = 11 - (i % 6);
      snap.swapArcData[base + 4] = 1;
    }
    const countDotsAt = (p: number): number => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawSwapArcs(b, snap, p, '#E0B866');
      return b.end().commands.filter((c) => c.kind === 'circle').length;
    };
    const early = countDotsAt(0.10);
    const mid = countDotsAt(0.50);
    const late = countDotsAt(0.90);
    expect(early).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(0);
    expect(early).toBeLessThan(15);
    expect(mid).toBeLessThan(15);
    expect(late).toBeLessThan(15);

    // 单弧兼容：8 段彗尾渐细线 + 恰 1 个光晕圆点 + 1 枚旋转四角星芒
    snap.swapArcCount = 1;
    expect(countDotsAt(0.5)).toBe(1);
    const singleB = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    singleB.begin();
    drawSwapArcs(singleB, snap, 0.5, '#E0B866');
    const singleCmds = singleB.end().commands;
    expect(singleCmds.filter((c) => c.kind === 'line').length).toBe(8);
    expect(singleCmds.filter((c) => c.kind === 'circle').length).toBe(1);
    expect(singleCmds.filter((c) => c.kind === 'polygon').length).toBe(1);
  });
});

describe('P2-2: 智能链 Lv2/Lv3 focusColor 加权与直归珠入 affectedCells', () => {
  it('findBestWindowAnchor 传 focusColor 时优先选中含该珠色的等密错位窗', () => {
    const { game } = setupGame('wxgame.beads.test.p2-focus-color');
    const g = game.grid;
    fillBoard(game);
    // 左上窗口与右下窗口各 2 颗错位珠，均使用合法异色置换
    const rMax = g.rows - 1;
    const cMax = g.cols - 1;
    const topLeftC = g.requiredColor(0, 0);
    const botRightC = g.requiredColor(rMax, cMax);
    expect(topLeftC).not.toBe(botRightC);
    // (0,0) 放 botRightC 珠，(rMax,cMax) 放 topLeftC 珠 ⇒ focusColor=topLeftC 应选右下窗
    g.setBead(0, 0, botRightC);
    g.setBead(rMax, cMax, topLeftC);
    const unweighted = findBestWindowAnchor(g, [3, 3]);
    const pickBot = findBestWindowAnchor(g, [3, 3], topLeftC);
    expect(unweighted.rect.row).toBe(0);
    expect(pickBot.rect.row).toBeGreaterThanOrEqual(rMax - 2);
    expect(pickBot.rect.col).toBeGreaterThanOrEqual(cMax - 2);
  });

  it('trayRestore Lv2/Lv3 额外直归珠计入 powerup:used.affectedCells 且走 BOARD_TO_BOARD 短弧飞入', () => {
    const { game, powerupEvents, rec } = setupGame('wxgame.beads.test.p2-tray-bonus-cells');
    const g = game.grid;
    fillBoard(game);
    // 清 1 个空格给托盘珠，并制造 2 颗错位珠给 Lv3 bonus（TRAY_RESTORE_BONUS_COUNTS[3] = 8）
    const req0 = g.requiredColor(0, 0);
    g.clearCell(0, 0);
    game.tray.insertGrouped(req0);
    let a: { r: number; c: number; req: number } | null = null;
    let bPt: { r: number; c: number; req: number } | null = null;
    for (let r = 1; r < g.rows && !bPt; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (!cell || cell.void || cell.state !== 'filled') continue;
        const req = g.requiredColor(r, c);
        if (!a) a = { r, c, req };
        else if (req !== a.req) { bPt = { r, c, req }; break; }
      }
    }
    expect(a).not.toBeNull();
    expect(bPt).not.toBeNull();
    g.setBead(a!.r, a!.c, bPt!.req);
    g.setBead(bPt!.r, bPt!.c, a!.req);
    expect(game.usePowerupAnchored('trayRestore', 0, 0, 0, 3)).toBe(true);
    const ev = powerupEvents.find((e) => e.type === 'trayRestore')!;
    expect(ev).toBeDefined();
    expect(ev.affectedCells.length).toBeGreaterThanOrEqual(2);
    const snap = game.snapshot;
    expect(snap.groupLandCount).toBe(0);
    let b2bFlights = 0;
    for (let i = 0; i < snap.flightKinds.length; i++) {
      if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_BOARD) b2bFlights += 1;
    }
    expect(b2bFlights).toBeGreaterThanOrEqual(1);
    rec.scheduler.flush(1 / 60);
    expect(rec.plays.some((p) => p.clipId === AUDIO_CLIP_POWERUP_BRUSH)).toBe(true);
    expect(rec.plays.some((p) => p.clipId === AUDIO_CLIP_PLACE)).toBe(false);
    for (let i = 0; i < 45; i++) {
      game.update(1 / 60);
      rec.scheduler.flush(1 / 60);
    }
    expect(rec.plays.some((p) => p.clipId === AUDIO_CLIP_PLACE)).toBe(true);
  });
});

describe('P2-3: 浮牌智能避让与音效乐句分层', () => {
  it('drawPowerupPlaque 在沙漏冻结条或上方连击飘字在场时下移避让且不越出 TRAY_BAND', () => {
    const plaqueCenterY = (snap: ReturnType<typeof makeSnap>): number => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawPowerupPlaque(b, snap);
      const txt = b.end().commands.find((c) => c.kind === 'text')!;
      return (txt as { y: number }).y;
    };
    const base = makeSnap();
    base.powerupPlaqueText = '归位 8 颗';
    base.powerupPlaqueKind = 'windowRestore';
    base.powerupPlaqueProgress = 0.5;
    base.gridTop = 1140;

    const withFreeze = makeSnap();
    withFreeze.powerupPlaqueText = '冻结 +18s';
    withFreeze.powerupPlaqueKind = 'hourglass';
    withFreeze.powerupPlaqueProgress = 0.5;
    withFreeze.gridTop = 1140;
    withFreeze.hourglassFreezeRemainingSec = 10;

    const withCombo = makeSnap();
    withCombo.powerupPlaqueText = '归位 8 颗';
    withCombo.powerupPlaqueKind = 'windowRestore';
    withCombo.powerupPlaqueProgress = 0.5;
    withCombo.gridTop = 1140;
    withCombo.comboToastCount = 1;
    withCombo.comboToastProgress[0] = 0.4;
    withCombo.comboToastRows[0] = 1;

    const yBase = plaqueCenterY(base);
    const yFreeze = plaqueCenterY(withFreeze);
    const yCombo = plaqueCenterY(withCombo);
    expect(yFreeze).toBeLessThanOrEqual(yBase);
    expect(yCombo).toBeLessThan(yBase);
    expect(yCombo).toBeGreaterThanOrEqual(TRAY_BAND.yMax + 40);
  });

  it('高锚点 randomRestore 浮牌避开筛圈上沿，且筛圈锚点在浮牌播完前不清零', () => {
    const snap = makeSnap();
    snap.powerupPlaqueText = '筛出 20 颗';
    snap.powerupPlaqueKind = 'randomRestore';
    snap.powerupPlaqueProgress = 0.5;
    snap.gridTop = 1040;
    snap.powerupSieveRow = 2;
    snap.powerupSieveCol = 5;
    snap.powerupSieveRadius = 4.6;
    const sieveY = boardCenterY(snap, snap.powerupSieveRow);
    const sieveR = snap.powerupSieveRadius * snap.gridCell * 1.08;

    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPowerupPlaque(b, snap);
    const txt = b.end().commands.find((c) => c.kind === 'text') as { y: number };
    const avoided = txt.y <= sieveY - sieveR - 26 || txt.y >= sieveY + sieveR + 26;
    expect(avoided).toBe(true);
    expect(txt.y).toBeGreaterThanOrEqual(TRAY_BAND.yMax + 40);

    const vfx = new PowerupVfxState();
    vfx.setSievePreview(2, 5, 4.6);
    vfx.startPlaque('筛出 20 颗', 'randomRestore');
    vfx.step(0.5, false);
    expect(vfx.sieveRadius).toBeCloseTo(4.6, 4);
    vfx.step(0.6, false);
    expect(vfx.sieveRadius).toBe(0);
    expect(vfx.sieveRow).toBe(-1);
  });

  it('三道具 t=0 仅播器物音不抢发 sfx_place；windowRestore 波前推进奏响升调五声音阶', () => {
    // 1) windowRestore（8×8 盘确保 6×6 窗外仍有错位珠，避免立即过关终止波前音效）
    const level8x8 = simpleTestLevel({
      cols: 8,
      rows: 8,
      time: 180,
      pattern: [
        '12121234',
        '21212134',
        '12121234',
        '21212134',
        '12121234',
        '21212134',
        '34343434',
        '43434343',
      ],
    });
    const w = setupGame('wxgame.beads.test.p2-audio-iron', { level: level8x8 });
    fillBoard(w.game);
    const wg = w.game.grid;
    // 窗内 [0..5, 0..5] 全是色 1/2，窗外 [6..7, 0..7] 全是色 3/4 ⇒ 互不借珠，保证窗后仍为 playing
    const pairs: Array<[number, number, number, number]> = [
      [0, 0, 0, 1], [1, 0, 1, 1], [2, 0, 2, 1], [3, 0, 3, 1],
      [7, 0, 7, 1],
    ];
    for (const [r1, c1, r2, c2] of pairs) {
      const a = wg.requiredColor(r1, c1);
      const b = wg.requiredColor(r2, c2);
      wg.setBead(r1, c1, b);
      wg.setBead(r2, c2, a);
    }
    expect(w.game.usePowerupAnchored('windowRestore', 2, 2, -1, 1)).toBe(true);
    w.rec.scheduler.flush(1 / 60);
    expect(w.rec.plays.some((p) => p.clipId === AUDIO_CLIP_POWERUP_IRON)).toBe(true);
    expect(w.rec.plays.some((p) => p.clipId === AUDIO_CLIP_PLACE)).toBe(false);

    for (let i = 0; i < 40; i++) {
      w.game.update(1 / 60);
      w.rec.scheduler.flush(1 / 60);
    }
    const waveNotes = w.rec.plays.filter((p) => p.clipId === AUDIO_CLIP_PLACE);
    expect(waveNotes.length).toBeGreaterThanOrEqual(2);
    expect((waveNotes[waveNotes.length - 1]!.rate ?? 1)).toBeGreaterThan(waveNotes[0]!.rate ?? 1);

    // 2) randomRestore
    const s = setupGame('wxgame.beads.test.p2-audio-sieve');
    fillBoard(s.game);
    const sg = s.game.grid;
    const sc1 = sg.requiredColor(0, 0);
    const sc2 = sg.requiredColor(1, 1);
    if (sc1 !== sc2) { sg.setBead(0, 0, sc2); sg.setBead(1, 1, sc1); }
    expect(s.game.usePowerupAnchored('randomRestore', 1, 1, -1, 1)).toBe(true);
    s.rec.scheduler.flush(1 / 60);
    expect(s.rec.plays.some((p) => p.clipId === AUDIO_CLIP_POWERUP_SIEVE)).toBe(true);
    expect(s.rec.plays.some((p) => p.clipId === AUDIO_CLIP_PLACE)).toBe(false);

    // 3) trayRestore
    const t = setupGame('wxgame.beads.test.p2-audio-brush');
    fillBoard(t.game);
    const tg = t.game.grid;
    const req = tg.requiredColor(0, 0);
    tg.clearCell(0, 0);
    t.game.tray.insertGrouped(req);
    expect(t.game.usePowerupAnchored('trayRestore', 0, 0, 0, 1)).toBe(true);
    t.rec.scheduler.flush(1 / 60);
    expect(t.rec.plays.some((p) => p.clipId === AUDIO_CLIP_POWERUP_BRUSH)).toBe(true);
    expect(t.rec.plays.some((p) => p.clipId === AUDIO_CLIP_PLACE)).toBe(false);
  });
});

describe('WXG-T-1501: 烫贴片交互/特效重构、屏外箭头修正与道具期清提示', () => {
  const mkBig = (key: string, size = 16) => {
    const row = Array.from({ length: size }, (_, c) => String((c % 3) + 1)).join('');
    const lvl = simpleTestLevel({ cols: size, rows: size, pattern: Array.from({ length: size }, () => row) });
    const h = setupGame(key, { level: lvl });
    fillBoard(h.game);
    const g = h.game.grid;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c + 1 < size; c += 2) {
        const a = g.requiredColor(r, c);
        const b = g.requiredColor(r, c + 1);
        if (a !== b) { g.setBead(r, c, b); g.setBead(r, c + 1, a); }
      }
    }
    return h;
  };

  it('Req1: findBestWindowAnchor 传入 preferredRegion 时优先选视野内距中心最近满错位窗', () => {
    const { game } = mkBig('wxgame.beads.test.t1501-region', 16);
    const win = findBestWindowAnchor(game.grid, [6, 6], undefined, {
      rowMin: 8, rowMax: 15, colMin: 8, colMax: 15, centerRow: 12, centerCol: 12,
    });
    expect(win.anchorRow).toBeGreaterThanOrEqual(8);
    expect(win.anchorCol).toBeGreaterThanOrEqual(8);
    expect(win.cells.length).toBeGreaterThan(0);
  });

  it('Req2/3: 框内直拖移动选框不拖棋盘且松手不误放；点确认胶囊触发；drawAimOverlay 含暗角与确认胶囊', () => {
    const { game, services } = mkBig('wxgame.beads.test.t1501-drag', 16);
    const vp = services.viewport;
    const toScreen = (dx: number, dy: number) => ({ x: dx * vp.fit.scale + vp.fit.offsetX, y: (DESIGN_H - dy) * vp.fit.scale + vp.fit.offsetY });
    let tMs = 0;
    const sendFrame = (phase: 'down' | 'move' | 'up', dx: number, dy: number) => {
      const p = toScreen(dx, dy);
      tMs += 16;
      services.input.push({ id: 1, x: p.x, y: p.y, phase, time: tMs });
      game.update(1 / 60);
      services.input.endFrame(1 / 60);
    };
    const cards = powerupCardRects(true);
    expect(game.tapDesign(cards[0]!.x + cards[0]!.w / 2, cards[0]!.bottom + cards[0]!.h / 2)).toBe(true);
    const s0 = game.snapshot;
    expect(s0.aimingPowerup).toBe('windowRestore');
    const r0 = s0.aimingRow, c0 = s0.aimingCol, left0 = s0.gridLeft, top0 = s0.gridTop;
    const xStart = boardCenterX(s0, c0), yStart = boardCenterY(s0, r0);
    const targetC = Math.min(13, c0 + 2);
    const xEnd = boardCenterX(s0, targetC);
    sendFrame('down', xStart, yStart);
    sendFrame('move', xEnd, yStart);
    sendFrame('up', xEnd, yStart);
    const s1 = game.snapshot;
    expect(s1.aimingPowerup).toBe('windowRestore');
    expect(s1.aimingCol).toBe(targetC);
    expect(s1.gridLeft).toBeCloseTo(left0, 2);
    expect(s1.gridTop).toBeCloseTo(top0, 2);

    // 验证 drawAimOverlay 渲染暗角 + 确认胶囊
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawAimOverlay(b, s1, DEFAULT_PALETTE);
    const cmds = b.end().commands;
    expect(cmds.some((c) => c.kind === 'text' && String((c as { text: string }).text).includes('熨贴'))).toBe(true);
    expect(cmds.filter((c) => c.kind === 'rect').length).toBeGreaterThanOrEqual(7);

    // 点击确认胶囊直接释放熨贴
    const cell = s1.gridCell;
    const box = {
      x0: boardCenterX(s1, Math.max(0, Math.min(s1.gridCols - 6, Math.round(s1.aimingCol - 2.5)))) - cell * 0.5,
      x1: boardCenterX(s1, Math.max(0, Math.min(s1.gridCols - 6, Math.round(s1.aimingCol - 2.5))) + 5) + cell * 0.5,
      yTop: boardCenterY(s1, Math.max(0, Math.min(s1.gridRows - 6, Math.round(s1.aimingRow - 2.5)))) + cell * 0.5,
      yBot: boardCenterY(s1, Math.max(0, Math.min(s1.gridRows - 6, Math.round(s1.aimingRow - 2.5))) + 5) - cell * 0.5,
    };
    const cap = aimConfirmCapsuleRect(box, s1.hudDy, trayTopY(2));
    expect(game.tapDesign(cap.x + cap.w * 0.5, cap.bottom + cap.h * 0.5)).toBe(true);
    expect(game.snapshot.aimingPowerup).toBe('');
  });

  it('Req4: evaluateVfxLifecycle 在道具演出期忽略相机微动不触发 VFX_LC_CAMERA_FADE', () => {
    const st = createVfxLifecycleState();
    const s1 = makeSnap();
    s1.mode = 'normal'; s1.levelIndex = 0; s1.levelId = 'L1';
    s1.gridLeft = 100; s1.gridTop = 900; s1.camZoom = 1;
    evaluateVfxLifecycle(st, s1, true, false, false, true);
    const s2 = makeSnap();
    s2.mode = 'normal'; s2.levelIndex = 0; s2.levelId = 'L1';
    s2.gridLeft = 112; s2.gridTop = 908; s2.camZoom = 1;
    s2.powerupFxKind = 'windowRestore';
    const flags = evaluateVfxLifecycle(st, s2, true, false, false, true);
    expect(flags & VFX_LC_CAMERA_FADE).toBe(0);
  });

  it('Req5/Req6: 瞄准期屏外箭头必灭且所有提示倒计时与效果立即清空并在道具期间保持归零', () => {
    const { game } = mkBig('wxgame.beads.test.t1501-clear-hints', 16);
    const gInternal = game as unknown as {
      _play: { _idleMs: number; _idleHintCount: number; _selectedIdleMs: number; _openingHintMs: number };
      _fx: { armLocatePulse(r: number, c: number, col: number, s: number, k: number): void; clearLocatePulse(): void; locatePulseRow: number; powerupLocate?: unknown };
      _board: { offscreenArrowVisible: boolean; offscreenArrowY: number; refreshNavigation(): void };
    };
    gInternal._play._idleMs = 6000;
    gInternal._play._idleHintCount = 1;
    gInternal._play._selectedIdleMs = 5000;
    gInternal._play._openingHintMs = 1200;
    gInternal._fx.armLocatePulse(2, 2, 1, 2, 1);

    const cards = powerupCardRects(true);
    expect(game.tapDesign(cards[0]!.x + cards[0]!.w / 2, cards[0]!.bottom + cards[0]!.h / 2)).toBe(true);
    expect(game.snapshot.aimingPowerup).toBe('windowRestore');
    expect(gInternal._play._idleMs).toBe(0);
    expect(gInternal._play._idleHintCount).toBe(0);
    expect(gInternal._play._selectedIdleMs).toBe(0);
    expect(gInternal._play._openingHintMs).toBe(-1);
    expect(game.snapshot.locatePulseRow).toBe(-1);
    expect(game.snapshot.offscreenArrowVisible).toBe(false);

    // 持续推进 12s，道具瞄准期间不得重新弹出提示或倒计时
    for (let i = 0; i < 60 * 12; i++) game.update(1 / 60);
    expect(gInternal._play._idleMs).toBe(0);
    expect(gInternal._play._idleHintCount).toBe(0);
    expect(gInternal._play._openingHintMs).toBe(-1);
    expect(game.snapshot.offscreenArrowVisible).toBe(false);
  });

  it('Req5: 豆子落在 [trayTopY, PUZZLE_BAND.yMin) 时箭头不亮；真正离屏时箭头在 trayTopY+36 上方不盖道具栏', () => {
    const { game } = mkBig('wxgame.beads.test.t1501-arrow-band', 24);
    game.setZoomForDebug(2.5);
    const trayTop = trayTopY(2);
    const gInternal = game as unknown as {
      _board: { refreshNavigation(): void; focusCell(r: number, c: number): boolean; camera: { offsetX: number; offsetY: number } };
      _play: { _selectedIdleFired: boolean };
    };
    for (let r = 0; r < game.grid.rows; r++) {
      for (let c = 0; c < game.grid.cols; c++) {
        game.grid.setBead(r, c, game.grid.requiredColor(r, c));
      }
    }
    const targetR = 23, targetC = 12;
    game.grid.clearCell(targetR, targetC);
    const targetColor = game.grid.requiredColor(targetR, targetC);
    const s2 = game.giveTrayBead(targetColor);
    expect(s2).toBeGreaterThanOrEqual(0);
    game.selectTraySlot(s2);
    gInternal._play._selectedIdleFired = true;
    // 把目标格移到 [trayTopY, 560) 区间内（实际清晰可见，旧逻辑误判屏外）
    gInternal._board.camera.offsetY = trayTop + 50 - boardCenterY(game.snapshot, targetR) + gInternal._board.camera.offsetY;
    game.update(1 / 60);
    gInternal._board.refreshNavigation();
    const afterVis = game.snapshot;
    const placedY = boardCenterY(afterVis, targetR);
    if (placedY >= trayTop && placedY < 560) {
      expect(afterVis.offscreenArrowVisible).toBe(false);
    }
    // 聚焦到最顶行 (0, 12)，使底部 (23, 12) 真正落到托盘顶缘下方离屏 ⇒ 箭头亮且 ≥ trayTop + 36
    gInternal._board.focusCell(0, 12);
    for (let i = 0; i < 30; i++) game.update(1 / 60);
    gInternal._play._selectedIdleFired = true;
    gInternal._board.refreshNavigation();
    game.update(1 / 60);
    const offSnap = game.snapshot;
    expect(offSnap.offscreenArrowVisible).toBe(true);
    expect(offSnap.offscreenArrowY).toBeGreaterThanOrEqual(trayTop + 36 - 0.5);
  });
});
