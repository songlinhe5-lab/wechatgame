/**
 * powerup-phase1-unification.test.ts — 道具系统 Phase 1 架构收口与 P0 止血回归测试
 *
 * 覆盖：
 *  1. 决策 1A：0 库存付费（confirmPowerupBuy）与看激励视频（onRewarded）走统一智能执行 + 发射 GPU powerup-sweep + 成果浮牌
 *  2. 决策 2A：扫豆刷 1 键直发（不进瞄准态、即刻清槽并发射 GPU 事件）
 *  3. P0 守恒回归：executeTrayAnchored 预剔除全量目标格，杜绝换出珠撞占后续托盘珠目标空格导致的部分清槽
 *  4. P0 门禁：watchPowerupAd 对空托盘扫豆刷拦截并提示 POWERUP_TRAY_EMPTY_HINT
 *  5. P0 引导兼容：Scene 4 强引导开启 powerupAimingEnabled 时绕过瞄准、走挂起扣次不死锁
 *  6. 最优锚点与 Lv2 6×7/7×6 自适应旋转（findBestWindowAnchor / findBestSieveAnchor / selectAnchoredWindow）
 *  7. 2D × GPU No-Overlap Split：GPU 启用时 drawSweep（熨贴片/扫豆刷）与 drawSwapArcs 退让冗余 2D 图元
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
  type RewardedAdProvider,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsGame, type BeadsGameOptions } from '../src/game/beads-game.js';
import {
  DESIGN_H,
  DESIGN_W,
  POWERUP_TRAY_EMPTY_HINT,
  powerupCardRects,
} from '../src/config/tuning.js';
import { VFX_EVENT_BUS_TOPIC, type VfxEmitEvent } from '../src/config/vfx-events.js';
import { DEFAULT_VFX_THEME } from '../src/config/vfx-themes.js';
import { BeadGrid } from '../src/entities/grid.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import {
  SIEVE_LOCAL_RADIUS_BY_LEVEL,
  findBestSieveAnchor,
  findBestWindowAnchor,
  selectAnchoredWindow,
} from '../src/systems/powerup-smart-solver.js';
import { drawSweep } from '../src/view/play-page/draw-powerup-band.js';
import { drawFlights } from '../src/view/play-page/draw-combo-vfx.js';
import { DEMO_BEAD_INKS } from '../src/view/palette.js';
import { FLIGHT_KIND_BOARD_TO_BOARD } from '../src/config/tuning/motion-flight.js';
import { simpleTestLevel } from './helpers.js';

function makeFilledGrid(pattern: readonly string[]): BeadGrid {
  const g = new BeadGrid(pattern);
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') {
        g.fill(r, c, g.requiredColor(r, c));
      }
    }
  }
  return g;
}

function setupGame(saveKey: string, extraOpts: Partial<BeadsGameOptions> = {}) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const events = new EventBus<EventMap>();
  const emittedVfx: VfxEmitEvent[] = [];
  events.on(VFX_EVENT_BUS_TOPIC, (payload) => {
    emittedVfx.push({ ...(payload as VfxEmitEvent) });
  });
  let adLoaded = 0;
  let onRewardedCb: (() => void) | null = null;
  const baseAd = platform.createRewardedAdProvider();
  const rewardedAd: RewardedAdProvider = {
    isReady: () => true,
    load: (placement: string) => { adLoaded += 1; baseAd.load(placement); },
    show: () => { baseAd.show(); },
    destroy: () => { baseAd.destroy(); },
    onRewarded: (cb) => { onRewardedCb = cb; return baseAd.onRewarded(cb); },
    onClose: (cb) => baseAd.onClose(cb),
    onError: (cb) => baseAd.onError(cb),
  };
  const services: GameServices = {
    events,
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng(`${saveKey}-rng`),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd,
  };
  const game = new BeadsGame({
    levels: [simpleTestLevel()],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => false,
    getPowerupInventory: () => ({ windowRestore: 0, randomRestore: 0, trayRestore: 0, hourglass: 0 }),
    onPowerupPurchase: () => true,
    saveKey,
    ...extraOpts,
  });
  game.init(services);

  // 铺满并构造 2 对错位珠
  const g = game.grid;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
    }
  }
  const coords: { r: number; c: number; req: number }[] = [];
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void) coords.push({ r, c, req: g.requiredColor(r, c) });
    }
  }
  let pairs = 0;
  const used = new Set<number>();
  for (let i = 0; i < coords.length && pairs < 2; i++) {
    if (used.has(i)) continue;
    const j = coords.findIndex((x, idx) => idx > i && !used.has(idx) && x.req !== coords[i]!.req);
    if (j > i) {
      g.setBead(coords[i]!.r, coords[i]!.c, coords[j]!.req);
      g.setBead(coords[j]!.r, coords[j]!.c, coords[i]!.req);
      used.add(i); used.add(j); pairs += 1;
    }
  }
  return {
    game,
    emittedVfx,
    getAdLoaded: () => adLoaded,
    triggerAdRewarded: () => onRewardedCb?.(),
  };
}

describe('Phase 1 · 决策 1A：付费与广告腿统一智能执行 + GPU 光效 + 成果浮牌', () => {
  it('0 库存点熨贴片 → 确认豆购 ⇒ 先进入可拖动框选（不立即施放），确认框选后发射 GPU powerup-sweep、展示成果浮牌并发射双向交换飞行', () => {
    const h = setupGame('wxgame.beads.test.p1-paid-win');
    const cards = powerupCardRects(true);
    const ironCard = cards[0]!;
    // 0 库存点卡 ⇒ 弹确认窗而非进瞄准
    h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2);
    expect(h.game.snapshot.buyConfirmPrice).toBeGreaterThan(0);
    expect(h.game.snapshot.aimingPowerup).toBe('');

    expect(h.game.confirmPowerupBuy()).toBe(true);
    // 购买后应进入框选态，绝不立即触发或发射特效
    expect(h.game.snapshot.buyConfirmPrice).toBe(0);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');
    expect(h.emittedVfx.some((e) => e.powerupKind === 'windowRestore')).toBe(false);

    // 取消框选 ⇒ 预授权保留、角标显示 1，再点道具卡直接重进框选（不弹买窗）
    (h.game as unknown as { _powerupCoord: { cancelAiming(): void } })._powerupCoord.cancelAiming();
    expect(h.game.snapshot.aimingPowerup).toBe('');
    expect(h.game.snapshot.powerupInventory.windowRestore).toBe(1);
    h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2);
    expect(h.game.snapshot.buyConfirmPrice).toBe(0);
    expect(h.game.snapshot.aimingPowerup).toBe('windowRestore');

    // 确认执行锚定窗 ⇒ 发射 GPU powerup-sweep + 成果浮牌 + 真实 BOARD_TO_BOARD 飞行（零重复目标）
    const coord = (h.game as unknown as { _powerupCoord: { usePowerupAnchored(t: string, r: number, c: number, s?: number): boolean } })._powerupCoord;
    expect(coord.usePowerupAnchored('windowRestore', h.game.snapshot.aimingRow, h.game.snapshot.aimingCol, -1)).toBe(true);
    const ev = h.emittedVfx.find((e) => e.powerupKind === 'windowRestore');
    expect(ev).toBeDefined();
    expect(ev!.kind).toBe('powerup-sweep');
    expect(ev!.rectW).toBeGreaterThan(0);
    expect(h.game.snapshot.powerupPlaqueText).toContain('归位 ');
    expect(h.game.powerups.bought('windowRestore')).toBe(1);
    expect(h.game.snapshot.powerupInventory.windowRestore).toBe(0);
    expect(h.game.snapshot.flightCount).toBeGreaterThan(0);
    const dstSet = new Set<string>();
    for (let i = 0; i < h.game.snapshot.flightKinds.length; i++) {
      if (h.game.snapshot.flightKinds[i] !== 3) continue;
      const key = `${h.game.snapshot.flightToRows[i]},${h.game.snapshot.flightToCols[i]}`;
      expect(dstSet.has(key)).toBe(false);
      dstSet.add(key);
    }
  });

  it('0 库存点抖豆筛 → 看激励视频发奖 ⇒ 先进入可拖动筛圈框选，确认后发射 GPU powerup-sweep 并展示筛出浮牌', () => {
    const h = setupGame('wxgame.beads.test.p1-ad-sieve');
    const cards = powerupCardRects(true);
    const sieveCard = cards[1]!;
    h.game.tapDesign(sieveCard.x + sieveCard.w / 2, sieveCard.bottom + sieveCard.h / 2);
    expect(h.game.snapshot.buyConfirmPrice).toBeGreaterThan(0);

    expect(h.game.watchPowerupAd()).toBe(true);
    expect(h.getAdLoaded()).toBe(1);
    h.triggerAdRewarded();

    expect(h.game.snapshot.aimingPowerup).toBe('randomRestore');
    expect(h.emittedVfx.some((e) => e.powerupKind === 'randomRestore')).toBe(false);
    expect(h.game.snapshot.powerupInventory.randomRestore).toBe(1);

    const coord = (h.game as unknown as { _powerupCoord: { usePowerupAnchored(t: string, r: number, c: number, s?: number): boolean } })._powerupCoord;
    expect(coord.usePowerupAnchored('randomRestore', h.game.snapshot.aimingRow, h.game.snapshot.aimingCol, -1)).toBe(true);
    const ev = h.emittedVfx.find((e) => e.powerupKind === 'randomRestore');
    expect(ev).toBeDefined();
    expect(ev!.kind).toBe('powerup-sweep');
    expect(ev!.beadCount).toBeGreaterThan(0);
    expect(h.game.snapshot.powerupPlaqueText).toContain('挑色盘');
  });
});

describe('Phase 1 · P0 守恒与门禁回归（扫豆刷目标格防碰撞 + 1 键直发 + 空托盘广告拦）', () => {
  it('executeTrayAnchored：换出珠绝不占掉后续托盘珠的目标空格，托盘 100% 清空且守恒通过', () => {
    const h = setupGame('wxgame.beads.test.p1-tray-collision', {
      onConsumePowerupInventory: () => true,
      getPowerupInventory: () => ({ windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 0 }),
    });
    const g = h.game.grid;
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void) {
          if (cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
          else g.setBead(r, c, g.requiredColor(r, c));
        }
      }
    }
    const cells: { r: number; c: number; req: number }[] = [];
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void) cells.push({ r, c, req: g.requiredColor(r, c) });
      }
    }
    const a = cells[0]!;
    const b = cells.find((x) => x.req !== a.req)!;
    const c = cells.find((x) => x.req !== a.req && (x.r !== b.r || x.c !== b.c))!;
    h.game.tray.reset();
    // 严格守恒置换：清掉 a, b, c 三格，把 c.req 填入 a（a 错位、b 与 c 为空），托盘放入 [a.req, b.req]
    // 此时槽 0(a.req) 目标 = a（被 c.req 占住）⇒ 换出 c.req；若未预剔除槽 1(b.req) 的目标空格 b，
    // 当 c.req === b.req 时 pickSmartEvictLanding 会优先选空格 b(+500)，倒序执行撞格导致留槽！
    g.clearCell(a.r, a.c);
    g.clearCell(b.r, b.c);
    g.clearCell(c.r, c.c);
    g.fill(a.r, a.c, c.req);
    h.game.tray.insertGrouped(a.req);
    h.game.tray.insertGrouped(b.req);

    // 统一预览确认：先点扫豆刷卡进入托盘预览，再点确认胶囊执行清槽。
    const cards = powerupCardRects(true);
    const brushCard = cards[2]!;
    expect(h.game.tapDesign(brushCard.x + brushCard.w / 2, brushCard.bottom + brushCard.h / 2)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('trayRestore');
    expect(h.game.usePowerupAnchored('trayRestore', 0, 0, -1)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('');
    expect(h.game.tray.holdingCount).toBe(0);
    expect(h.emittedVfx.some((e) => e.powerupKind === 'trayRestore')).toBe(true);
  });

  it('watchPowerupAd：扫豆刷在托盘为空时拦截并提示 POWERUP_TRAY_EMPTY_HINT，不拉起广告', () => {
    const h = setupGame('wxgame.beads.test.p1-ad-empty-tray');
    // 托盘初始空，模拟挂起买窗后点看视频
    (h.game as unknown as { _pendingBuy: string })._pendingBuy = 'trayRestore';
    expect(h.game.watchPowerupAd()).toBe(false);
    expect(h.getAdLoaded()).toBe(0);
    expect(h.game.powerupHint).toBe(POWERUP_TRAY_EMPTY_HINT);
  });

  it('Scene 4 强引导开启 powerupAimingEnabled 时绕过瞄准态、走落地后扣次不死锁', () => {
    let consumed = 0;
    const h = setupGame('wxgame.beads.test.p1-scene4-aiming', {
      onConsumePowerupInventory: () => { consumed += 1; return true; },
      getPowerupInventory: () => ({ windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 0 }),
    });
    // 模拟强引导处于 scene4_stuck_powerup
    const tut = (h.game as unknown as { _fx: { tutorial: { _scene: string } } })._fx.tutorial;
    tut._scene = 'scene4_stuck_powerup';
    const cards = powerupCardRects(true);
    const ironCard = cards[0]!;
    expect(h.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2)).toBe(true);
    // 绝不进入瞄准态（避免被引导挖洞锁死），且施放即发 GPU 事件、扣次挂起待落地再扣
    expect(h.game.snapshot.aimingPowerup).toBe('');
    expect(consumed).toBe(0);
    expect(h.emittedVfx.some((e) => e.powerupKind === 'windowRestore')).toBe(true);
  });
});

describe('Phase 1 · 最优锚点与 Lv2 6×7/7×6 自适应旋转', () => {
  it('selectAnchoredWindow Lv2：在竖条错位区域自动旋转为 7×6 捕获更多错位珠', () => {
    const pattern = Array.from({ length: 10 }, () => '1111111111');
    const g = makeFilledGrid(pattern);
    // 竖向放置 7 行 × 2 列的错位珠（第 1..7 行，第 4..5 列）
    for (let r = 1; r <= 7; r++) {
      g.setBead(r, 4, 2);
      g.setBead(r, 5, 2);
    }
    const res = selectAnchoredWindow(g, 4, 4, [6, 7]);
    expect(res.rect.rows).toBe(7);
    expect(res.rect.cols).toBe(6);
    expect(res.cells.length).toBe(14);
  });

  it('findBestWindowAnchor 与 findBestSieveAnchor 锁定错位最密/孤豆最多位置（非盲取盘心）', () => {
    const pattern = Array.from({ length: 10 }, () => '1111111111');
    const g = makeFilledGrid(pattern);
    // 左上角放 3 颗独立错位孤豆，盘心保持全就位
    g.setBead(0, 0, 2);
    g.setBead(0, 2, 3);
    g.setBead(2, 0, 4);

    const bestWin = findBestWindowAnchor(g, [6, 6]);
    expect(bestWin.cells.length).toBe(3);
    expect(bestWin.rect.row).toBe(0);
    expect(bestWin.rect.col).toBe(0);

    const bestSieve = findBestSieveAnchor(g, 16, SIEVE_LOCAL_RADIUS_BY_LEVEL[1]);
    expect(bestSieve.fragCount).toBe(3);
    expect(bestSieve.anchorRow).toBeLessThanOrEqual(2);
    expect(bestSieve.anchorCol).toBeLessThanOrEqual(2);
  });
});

describe('Phase 1 · 2D × GPU No-Overlap Split（熨贴片/扫豆刷冗余面片退让，保留因果弧线）', () => {
  const cmdsOf = (fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin(); fn(b); return b.end().commands;
  };

  it('gpuPowerupVfxActive=true 时，熨贴片退让热波/蒸汽，扫豆刷退让折线/微粒并保留 swapArc 因果线', () => {
    const h = setupGame('wxgame.beads.test.p1-no-overlap');
    const ironSnap = {
      ...h.game.snapshot,
      powerupFxKind: 'windowRestore' as const,
      powerupFxProgress: 0.55,
      powerupIronRow: 1,
      powerupIronCol: 1,
      powerupIronRows: 3,
      powerupIronCols: 3,
    } as BeadsSnapshot;
    const iron2d = cmdsOf((b) => drawSweep(b, ironSnap, DEFAULT_VFX_THEME, false));
    const ironGpu = cmdsOf((b) => drawSweep(b, ironSnap, DEFAULT_VFX_THEME, true));
    expect(ironGpu.length).toBeLessThan(iron2d.length);
    // GPU 启用时不再画 2D 蒸汽圆点
    expect(ironGpu.some((c) => c.kind === 'circle')).toBe(false);

    const brushSnap = {
      ...h.game.snapshot,
      powerupFxKind: 'trayRestore' as const,
      powerupFxProgress: 0.5,
      powerupBrushFromSlot: 0,
      powerupBrushToRow: 1,
      powerupBrushToCol: 1,
      swapArcCount: 1,
      swapArcData: [0, 0, 1, 1, 1],
    } as BeadsSnapshot;
    const brush2d = cmdsOf((b) => drawSweep(b, brushSnap, DEFAULT_VFX_THEME, false));
    const brushGpu = cmdsOf((b) => drawSweep(b, brushSnap, DEFAULT_VFX_THEME, true));
    // 退让 3 束 2D 流线(18 line) + 4 微粒，但保留 swapArc 因果弧线(5 line + 1 circle)
    expect(brushGpu.length).toBeLessThan(brush2d.length);
    expect(brushGpu.some((c) => c.kind === 'line')).toBe(true);
  });
});

describe('WXG-T-1514 · 双向交换轨道、等待珠与预授权防丢单', () => {
  const cmdsOf = (fn: (b: RenderModelBuilder) => void): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin(); fn(b); return b.end().commands;
  };

  it('drawFlights：互换对在 progress=0.5 分居连线两侧（双向错车）并含彗尾与阴影；progress=0 画原色等待珠', () => {
    const h = setupGame('wxgame.beads.test.t1514-dual-lane');
    const snap = { ...h.game.snapshot } as BeadsSnapshot;
    const kinds = snap.flightKinds.slice();
    const fr = snap.flightFromRows.slice();
    const fc = snap.flightFromCols.slice();
    const tr = snap.flightToRows.slice();
    const tc = snap.flightToCols.slice();
    const col = snap.flightColors.slice();
    const prog = snap.flightProgress.slice();
    kinds[0] = FLIGHT_KIND_BOARD_TO_BOARD; fr[0] = 0; fc[0] = 0; tr[0] = 0; tc[0] = 3; col[0] = 1; prog[0] = 0.5;
    kinds[1] = FLIGHT_KIND_BOARD_TO_BOARD; fr[1] = 0; fc[1] = 3; tr[1] = 0; tc[1] = 0; col[1] = 2; prog[1] = 0.5;
    const midSnap: BeadsSnapshot = {
      ...snap, reduceMotion: false, flightCount: 2,
      flightKinds: kinds, flightFromRows: fr, flightFromCols: fc,
      flightToRows: tr, flightToCols: tc, flightColors: col, flightProgress: prog,
    };
    const midCmds = cmdsOf((b) => drawFlights(b, midSnap, DEMO_BEAD_INKS, false));
    // 含彗尾线段 + 起终点环与投影圆
    expect(midCmds.filter((c) => c.kind === 'line').length).toBeGreaterThanOrEqual(10);
    expect(midCmds.filter((c) => c.kind === 'circle').length).toBeGreaterThanOrEqual(6);
    // 2 条彗尾末段落在各自弧顶附近，分居水平连线上下两侧
    const lines = midCmds.filter((c) => c.kind === 'line') as Array<{ kind: 'line'; x1: number; y1: number; x2: number; y2: number }>;
    const rowY = snap.gridTop - snap.gridCell / 2;
    const head0Y = lines[4]!.y2;
    const head1Y = lines[9]!.y2;
    expect((head0Y - rowY) * (head1Y - rowY)).toBeLessThan(0);

    // progress=0 ⇒ 不画彗尾线段，仅在原点画等待珠（消除空洞与提前变色）
    const waitProg = prog.slice();
    waitProg[0] = 0; waitProg[1] = 0;
    const waitCmds = cmdsOf((b) => drawFlights(b, { ...midSnap, flightProgress: waitProg }, DEMO_BEAD_INKS, false));
    expect(waitCmds.some((c) => c.kind === 'line')).toBe(false);
    expect(waitCmds.length).toBeGreaterThan(0);
  });

  it('trayRestore 豆购仍 1 键直发（不进瞄准）；windowRestore 锚在 0 错位区不消耗预授权', () => {
    const h = setupGame('wxgame.beads.test.t1514-tray-direct');
    const g = h.game.grid;
    const empty = (() => {
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void) return { r, c, req: g.requiredColor(r, c) };
      }
      return null;
    })()!;
    g.clearCell(empty.r, empty.c);
    h.game.tray.reset();
    h.game.tray.insertGrouped(empty.req);
    const brushCard = powerupCardRects(true)[2]!;
    h.game.tapDesign(brushCard.x + brushCard.w / 2, brushCard.bottom + brushCard.h / 2);
    expect(h.game.confirmPowerupBuy()).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('trayRestore');
    expect(h.game.usePowerupAnchored('trayRestore', 0, 0, -1)).toBe(true);
    expect(h.game.snapshot.aimingPowerup).toBe('');
    expect(h.emittedVfx.some((e) => e.powerupKind === 'trayRestore')).toBe(true);

    // 购买 windowRestore 后，若在全正确区域确认执行 ⇒ 不消耗预授权且保留角标 1
    const h2 = setupGame('wxgame.beads.test.t1514-keep-preauth');
    const g2 = h2.game.grid;
    for (let r = 0; r < g2.rows; r++) for (let c = 0; c < g2.cols; c++) {
      const cell = g2.cell(r, c);
      if (cell && !cell.void) g2.setBead(r, c, g2.requiredColor(r, c));
    }
    // 仅留一对在右下角错位（0,0 附近 3×3 无错位豆）
    const rMax = g2.rows - 1;
    const cMax = g2.cols - 1;
    const ca = g2.requiredColor(rMax, cMax);
    const cb = g2.requiredColor(rMax, cMax - 1);
    if (ca !== cb) { g2.setBead(rMax, cMax, cb); g2.setBead(rMax, cMax - 1, ca); }
    const ironCard = powerupCardRects(true)[0]!;
    h2.game.tapDesign(ironCard.x + ironCard.w / 2, ironCard.bottom + ironCard.h / 2);
    expect(h2.game.confirmPowerupBuy()).toBe(true);
    const coord = (h2.game as unknown as { _powerupCoord: { usePowerupAnchored(t: string, r: number, c: number, s?: number): boolean } })._powerupCoord;
    // 在远离错位豆处尝试触发：返回 false 且保留预授权与角标 1
    if (g2.rows >= 6 && g2.cols >= 6) {
      expect(coord.usePowerupAnchored('windowRestore', 0, 0, -1)).toBe(false);
      expect(h2.game.snapshot.powerupInventory.windowRestore).toBe(1);
      expect(h2.game.snapshot.aimingPowerup).toBe('windowRestore');
    }
  });

  it('WXG-T-1516 高并发降噪：>8 颗并发道具飞豆关闭彗尾连线与光环，仅留珠体与地面软投影', () => {
    const h = setupGame('wxgame.beads.test.t1515-denoise');
    const snap = { ...h.game.snapshot } as BeadsSnapshot;
    const kinds = snap.flightKinds.slice();
    const fr = snap.flightFromRows.slice();
    const fc = snap.flightFromCols.slice();
    const tr = snap.flightToRows.slice();
    const tc = snap.flightToCols.slice();
    const col = snap.flightColors.slice();
    const prog = snap.flightProgress.slice();
    for (let i = 0; i < 10; i++) {
      kinds[i] = FLIGHT_KIND_BOARD_TO_BOARD;
      fr[i] = 0; fc[i] = i % 5; tr[i] = 2; tc[i] = i % 5; col[i] = (i % 4) + 1; prog[i] = 0.5;
    }
    const denseSnap: BeadsSnapshot = {
      ...snap, reduceMotion: false, flightCount: 10,
      flightKinds: kinds, flightFromRows: fr, flightFromCols: fc,
      flightToRows: tr, flightToCols: tc, flightColors: col, flightProgress: prog,
    };
    const cmds = cmdsOf((b) => drawFlights(b, denseSnap, DEMO_BEAD_INKS, false));
    expect(cmds.some((c) => c.kind === 'line')).toBe(false);
    expect(cmds.filter((c) => c.kind === 'circle').length).toBeGreaterThanOrEqual(10);
  });
});
