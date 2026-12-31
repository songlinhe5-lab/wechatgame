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
import { PowerupVfxState } from '../src/game/beads-game/feedback-fx/powerup-vfx-state.js';
import { createSnapshot } from '../src/game/state.js';
import { findBestWindowAnchor } from '../src/systems/powerup-smart-solver.js';
import { boardCenterY } from '../src/view/play-page/shared.js';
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
  return { game, events, rec, powerupEvents };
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
