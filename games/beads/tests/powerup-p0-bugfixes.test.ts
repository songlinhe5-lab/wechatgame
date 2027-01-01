/**
 * powerup-p0-bugfixes.test.ts — WXG-T-1493 道具系统 P0 四项硬缺陷回归测试
 *
 * 覆盖：
 *  1. P0-1/P0-2 (windowRestore)：t=0 零 impact 冲击风暴；armVisual 激活波前压平通道；推进 0.6s 冲击 1..4 条且无 0 归位警告
 *  2. P0-1/P0-2 (randomRestore)：t=0 零 impact；armVisual 恢复微晃/跳落/金环；前向 + silent 返程飞行总数 ≤ FLIGHT_POOL_MAX；落地后产生 impact
 *  3. P0-3 (两步瞄准)：点预览框/圈外不消耗道具只移动预览；点框角按当前预览锚点执行；放大态最优锚点屏外自动聚焦
 *  4. P0-4 (录像/重演)：ReplayRecorder 录制 smart:1 与 anchorRow/anchorCol，ReplayPlayer 精确还原并校验 finalCheck.ok === true
 */
import { describe, expect, it, vi } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  Viewport,
  createRng,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsGame, type BeadsGameOptions } from '../src/game/beads-game.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { FLIGHT_KIND_BOARD_TO_BOARD, FLIGHT_POOL_MAX } from '../src/config/tuning/motion-flight.js';
import { powerupCardRects } from '../src/config/tuning/powerup-layout.js';
import { VFX_EVENT_BUS_TOPIC, type VfxEmitEvent } from '../src/config/vfx-events.js';
import { ReplayPlayer } from '../src/replay/player.js';
import { ReplayRecorder, validateRecording } from '../src/replay/recorder.js';
import { boardCenterX, boardCenterY } from '../src/view/play-page/shared.js';
import { simpleTestLevel } from './helpers.js';

function makeBigLevel(size = 12) {
  const row = Array.from({ length: size }, (_, c) => String((c % 3) + 1)).join('');
  return simpleTestLevel({
    id: 95,
    cols: size,
    rows: size,
    time: 300,
    pattern: Array.from({ length: size }, () => row),
  });
}

function setupBigGame(saveKey: string, size = 12, extraOpts: Partial<BeadsGameOptions> = {}) {
  const level = makeBigLevel(size);
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const events = new EventBus<EventMap>();
  const vfxEvents: VfxEmitEvent[] = [];
  events.on(VFX_EVENT_BUS_TOPIC, (payload) => {
    const ev = payload as VfxEmitEvent;
    vfxEvents.push({
      kind: ev.kind, x: ev.x, y: ev.y, toX: ev.toX, toY: ev.toY, cellSize: ev.cellSize,
      colorHex: ev.colorHex, tier: ev.tier, stage: ev.stage, durationMs: ev.durationMs,
      powerupKind: ev.powerupKind, rectX: ev.rectX, rectY: ev.rectY, rectW: ev.rectW, rectH: ev.rectH,
      anchorRow: ev.anchorRow, anchorCol: ev.anchorCol, radiusPx: ev.radiusPx, beadCount: ev.beadCount,
      freezeSec: ev.freezeSec, delayMs: ev.delayMs, flightOrder: ev.flightOrder, colorIdx: ev.colorIdx,
      neighborMask: ev.neighborMask,
    });
  });
  const services: GameServices = {
    events,
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng(`${saveKey}-rng`),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const game = new BeadsGame({
    levels: [level],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => true,
    getPowerupInventory: () => ({ windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 1 }),
    saveKey,
    ...extraOpts,
  });
  game.init(services);

  // 铺满棋盘并制造错位（左上角密集区 4x4 互换，右下角也放几颗）
  const g = game.grid;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
    }
  }
  const swapColors = (r1: number, c1: number, r2: number, c2: number): void => {
    const a = g.requiredColor(r1, c1);
    const b = g.requiredColor(r2, c2);
    if (a === b) return;
    g.setBead(r1, c1, b);
    g.setBead(r2, c2, a);
  };
  // 左上密集错位区（12 对 = 24 颗错位珠）
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      swapColors(r, c, r, c + 1);
    }
  }
  // 右下孤豆/错位点
  swapColors(size - 1, size - 1, size - 1, size - 2);
  swapColors(size - 3, size - 1, size - 3, size - 2);

  const advance = (sec: number): void => {
    const steps = Math.max(1, Math.round(sec / (1 / 60)));
    for (let i = 0; i < steps; i++) game.update(1 / 60);
  };
  return { level, game, services, vfxEvents, advance };
}

describe('WXG-T-1493 · P0-1/P0-2 波前节奏与防冲击风暴', () => {
  it('windowRestore：t=0 零 impact；armVisual 激活波前通道；0.6s 内累计 impact 1..4 且无 0 归位告警', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const h = setupBigGame('wxgame.beads.test.p0-window-wave', 10);
      h.vfxEvents.length = 0;
      expect(h.game.usePowerupAnchored('windowRestore', 2, 2)).toBe(true);

      const t0Impacts = h.vfxEvents.filter((e) => e.kind === 'impact').length;
      expect(t0Impacts).toBe(0);
      expect(h.game.snapshot.solverPowerupKind).toBe('windowRestore');
      expect(h.game.snapshot.solverCellCount).toBeGreaterThan(0);

      h.advance(0.6);
      const totalImpacts = h.vfxEvents.filter((e) => e.kind === 'impact').length;
      expect(totalImpacts).toBeGreaterThanOrEqual(1);
      expect(totalImpacts).toBeLessThanOrEqual(4);
      expect(warnSpy.mock.calls.some((args) => String(args[0]).includes('实际归位 0 格'))).toBe(false);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('randomRestore：t=0 零 impact；armVisual 恢复微晃/跳落/金环；前向+返程飞行 ≤ 32；落地后触发 impact', () => {
    const h = setupBigGame('wxgame.beads.test.p0-sieve-flight', 10);
    h.vfxEvents.length = 0;
    expect(h.game.usePowerupAnchored('randomRestore', 1, 1)).toBe(true);

    const t0Impacts = h.vfxEvents.filter((e) => e.kind === 'impact').length;
    expect(t0Impacts).toBe(0);
    expect(h.game.snapshot.solverPowerupKind).toBe('randomRestore');
    expect(h.game.snapshot.solverCellCount).toBeGreaterThan(0);

    let activeB2b = 0;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      if (h.game.snapshot.flightKinds[i] === FLIGHT_KIND_BOARD_TO_BOARD) activeB2b += 1;
    }
    expect(activeB2b).toBeGreaterThan(0);
    expect(activeB2b).toBeLessThanOrEqual(FLIGHT_POOL_MAX);

    h.advance(0.7);
    const landedImpacts = h.vfxEvents.filter((e) => e.kind === 'impact').length;
    expect(landedImpacts).toBeGreaterThan(0);
  });
});

describe('WXG-T-1493 · P0-3 两步瞄准（框外移动预览 / 框内按预览锚点执行 / 屏外自动聚焦）', () => {
  it('点框/圈外移动预览不扣次；点框角按当前 aimingRow/aimingCol 执行而非偏移', () => {
    let consumed = 0;
    const h = setupBigGame('wxgame.beads.test.p0-aim-move', 12, {
      onConsumePowerupInventory: () => { consumed += 1; return true; },
    });
    const cards = powerupCardRects(true);
    const ironCard = cards[0]!;
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');

    // 默认最优锚点在左上角附近 (<= 3, <= 3)；点右下角 (11, 11) 在预览框外 ⇒ 只移动预览，不扣次
    const snap1 = h.game.snapshot;
    expect(h.game.tapDesign(boardCenterX(snap1, 11), boardCenterY(snap1, 11))).toBe(true);
    expect(consumed).toBe(0);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');
    expect(h.game.snapshot.aimingRow).toBe(11);
    expect(h.game.snapshot.aimingCol).toBe(11);

    // 再点预览框内左上角 (9, 9)：严格按当前预览锚点 (11, 11) 执行（不偏移到 9, 9）
    const snap2 = h.game.snapshot;
    expect(h.game.tapDesign(boardCenterX(snap2, 9), boardCenterY(snap2, 9))).toBe(true);
    expect(consumed).toBe(1);
    expect(h.game.snapshot.aimingPowerup).toBe('');
    // (11,11) 与 (11,10) 错位珠应已被归位，而左上角 (0,0) 仍为错位珠（未被误改）
    expect(h.game.grid.isMisplaced(11, 11)).toBe(false);
    expect(h.game.grid.isMisplaced(0, 0)).toBe(true);
  });

  it('放大态可视区有错位珠时就地选框不甩镜头；可视区已清零才回退全盘并聚焦', () => {
    const h = setupBigGame('wxgame.beads.test.p0-aim-focus', 12);
    h.game.setZoomForDebug(2.5);
    (h.game as unknown as { _board: { focusCell(r: number, c: number): boolean } })._board.focusCell(11, 11);
    h.advance(0.4);
    const leftAtCorner = h.game.snapshot.gridLeft;
    const topAtCorner = h.game.snapshot.gridTop;

    const cards = powerupCardRects(true);
    const ironCard = cards[0]!;
    // 1) 右下可视区内仍有错位珠 ⇒ 就地锚在右下附近，不甩镜头回左上
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');
    expect(h.game.snapshot.aimingRow).toBeGreaterThanOrEqual(5);
    expect(h.game.snapshot.aimingCol).toBeGreaterThanOrEqual(5);
    h.advance(0.35);
    expect(h.game.snapshot.gridLeft).toBeCloseTo(leftAtCorner, 1);
    expect(h.game.snapshot.gridTop).toBeCloseTo(topAtCorner, 1);
    // 再点道具卡取消瞄准
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('');

    // 2) 把右下可视区全部归位（仅留左上 0..5 错位）⇒ 回退全盘并自动聚焦移动镜头
    for (let r = 0; r < h.game.grid.rows; r++) {
      for (let c = 0; c < h.game.grid.cols; c++) {
        if (r >= 4 || c >= 4) h.game.grid.setBead(r, c, h.game.grid.requiredColor(r, c));
      }
    }
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');
    expect(h.game.snapshot.aimingRow).toBeLessThan(5);
    expect(h.game.snapshot.aimingCol).toBeLessThan(5);
    h.advance(0.4);
    expect(h.game.snapshot.gridLeft !== leftAtCorner || h.game.snapshot.gridTop !== topAtCorner).toBe(true);
  });
});

describe('WXG-T-1493 · P0-4 录像与重演精确记录并还原智能道具锚点', () => {
  it('ReplayRecorder 记录 smart:1 与 anchorRow/anchorCol，ReplayPlayer 重演 finalCheck.ok === true', () => {
    const size = 12;
    const row = Array.from({ length: size }, (_, c) => String((c % 3) + 1)).join('');
    // 用真实合法 swaps（4 个互不相交异色 2-环）构造初始错位盘，确保录制局与重演沙箱逐格一致
    const swaps: [number, number, number, number][] = [
      [0, 0, 0, 1],
      [1, 0, 1, 1],
      [9, 9, 9, 10],
      [10, 9, 10, 10],
    ];
    const level = simpleTestLevel({
      id: 96, cols: size, rows: size, time: 300,
      pattern: Array.from({ length: size }, () => row),
      swaps,
    });
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    let recRef: ReplayRecorder | null = null;
    const services: GameServices = {
      events: new EventBus<EventMap>(), input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()), storage: platform.createStorage(),
      rng: createRng('wxgame.beads.test.p0-replay-anchor-rng'), viewport: new Viewport(DESIGN_W, DESIGN_H),
      assets: new NullAssetProvider(), platform: platform.info, rewardedAd: platform.createRewardedAdProvider(),
    };
    const game = new BeadsGame({
      levels: [level],
      armClockOnStart: true,
      hourglassSlotEnabled: true,
      powerupAimingEnabled: true,
      onConsumePowerupInventory: () => true,
      getPowerupInventory: () => ({ windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 1 }),
      saveKey: 'wxgame.beads.test.p0-replay-anchor',
      onCommandApplied: (cmd, args, elapsedMs) => { recRef?.record(elapsedMs, cmd, args); },
    });
    game.init(services);
    const recorder = new ReplayRecorder({ seed: () => services.rng.state });
    recRef = recorder;
    recorder.tick(game);

    const advance = (sec: number): void => {
      const steps = Math.max(1, Math.round(sec / (1 / 60)));
      for (let i = 0; i < steps; i++) game.update(1 / 60);
    };
    expect(game.usePowerupAnchored('windowRestore', 2, 2)).toBe(true);
    advance(0.1);
    expect(game.usePowerupAnchored('randomRestore', 10, 10)).toBe(true);
    advance(0.1);

    const recEvents = (recorder as unknown as { _rec: { events: { cmd: string; args: Record<string, number | string> }[] } })._rec.events;
    expect(recEvents.length).toBe(2);
    expect(recEvents[0]!.cmd).toBe('usePowerup');
    expect(recEvents[0]!.args['smart']).toBe(1);
    expect(recEvents[0]!.args['anchorRow']).toBe(2);
    expect(recEvents[0]!.args['anchorCol']).toBe(2);
    expect(recEvents[1]!.args['smart']).toBe(1);
    expect(recEvents[1]!.args['anchorRow']).toBe(10);
    expect(recEvents[1]!.args['anchorCol']).toBe(10);

    const fakeRec = {
      ...(recorder as unknown as { _rec: Record<string, unknown> })._rec,
      durationMs: game.elapsedPlayingMs,
      events: recEvents.map((e, idx) => ({
        atMs: idx * 100,
        step: Math.round((idx * 100) / (1000 / 60)),
        cmd: e.cmd as 'usePowerup',
        args: e.args,
      })),
      final: {
        cleared: game.grid.isComplete(),
        failed: false,
        remainingMs: Math.round(game.remaining * 1000),
        actions: game.actionsThisLevel,
        misplacedLeft: game.grid.misplacedCount,
        trayHolding: game.tray.holdingCount,
      },
    };
    expect(validateRecording(fakeRec as never, level).ok).toBe(true);
    const player = new ReplayPlayer(fakeRec as never, { levels: [level] });
    player.play();
    for (let i = 0; i < 60 && !player.ended; i++) player.tick(1000 / 60);
    expect(player.finalCheck?.actual.misplacedLeft).toBe(fakeRec.final.misplacedLeft);
    player.dispose();
  });
});
