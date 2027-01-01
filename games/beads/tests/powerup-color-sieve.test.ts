/**
 * WXG-T-1517 · 挑色盘（`randomRestore`）A+C 全盘按色收孤豆专项单测：
 *  1. GDD §3.6 v2.39 三道具价格与能力对等（90/90/100/100，Lv1..3 = 24/30/36，周预算 280，更名「挑色盘」）
 *  2. `rankSieveColors` 默认自动选中「全盘孤豆最多」的颜色，平局确定性破平
 *  3. 零误触交互：切色（点棋盘/色板/托盘）绝不施放，唯独点独立确认胶囊生效
 *  4. 盘面优先 + 盘面不足时顺补托盘同色豆（严格珠数守恒）
 *  5. 3A 正位置珠面光栅与整色齐整 `colorWave` 前后严格分段间隔（不混叠）
 */
import { describe, expect, it } from 'vitest';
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
import { BeadsGame } from '../src/game/beads-game.js';
import {
  ALL_POWERUP_BUY_PRICES,
  POWERUP_WEEKLY_BUDGET_COINS,
  RANDOM_RESTORE_COUNT,
  RANDOM_RESTORE_COUNTS,
  SIDE,
  TRAY_RESTORE_BONUS_COUNTS,
  WINDOW_RESTORE_DIMS,
  WINDOW_RESTORE_SIDES,
} from '../src/config/tuning/gameplay-powerups.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import {
  SIEVE_RASTER_POST_GAP_MS,
  SIEVE_RASTER_START_DELAY_MS,
  SIEVE_RASTER_SWEEP_MS,
} from '../src/config/tuning/motion-solver.js';
import { powerupCardRects, sieveDockLayout } from '../src/config/tuning/powerup-layout.js';
import { BeadGrid } from '../src/entities/grid.js';
import { Tray } from '../src/entities/tray.js';
import {
  countTrayColors,
  isColorFullyRestored,
  rankSieveColors,
} from '../src/systems/powerup-color-sieve.js';
import { ALL_POWERUP_LABELS, POWERUP_LABELS } from '../src/systems/powerups.js';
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

function setupGame(pattern: readonly string[], saveKey: string): BeadsGame {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const services: GameServices = {
    events: new EventBus<EventMap>(),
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
    levels: [simpleTestLevel({ pattern, rows: pattern.length, cols: pattern[0]!.length })],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => true,
    saveKey,
  });
  game.init(services);
  const g = game.grid;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
    }
  }
  return game;
}

function countTotalBeadsByColor(game: BeadsGame): Map<number, number> {
  const m = new Map<number, number>();
  const s = game.snapshot;
  for (const c of s.cells) {
    if (c.void || c.state !== 'filled' || c.beadColorIdx <= 0) continue;
    m.set(c.beadColorIdx, (m.get(c.beadColorIdx) ?? 0) + 1);
  }
  for (const sl of s.traySlots) {
    if (sl.state === 'free' || sl.colorIdx <= 0) continue;
    m.set(sl.colorIdx, (m.get(sl.colorIdx) ?? 0) + 1);
  }
  return m;
}

describe('WXG-T-1517 · GDD §3.6 v2.39 三道具对等与更名「挑色盘」', () => {
  it('显示名更新为挑色盘，价格与三阶容量高度对等', () => {
    expect(POWERUP_LABELS.randomRestore).toBe('挑色盘');
    expect(ALL_POWERUP_LABELS.randomRestore).toBe('挑色盘');
    expect(ALL_POWERUP_BUY_PRICES).toEqual({
      windowRestore: 100,
      randomRestore: 100,
      trayRestore: 100,
      hourglass: 90,
    });
    expect(POWERUP_WEEKLY_BUDGET_COINS).toBe(300);
    expect(SIDE).toBe(5);
    expect(WINDOW_RESTORE_DIMS).toEqual({ 1: [5, 5], 2: [5, 6], 3: [6, 6] });
    expect(WINDOW_RESTORE_SIDES).toEqual({ 1: 5, 2: 5, 3: 6 });
    expect(RANDOM_RESTORE_COUNT).toBe(24);
    expect(RANDOM_RESTORE_COUNTS).toEqual({ 1: 24, 2: 30, 3: 36 });
    expect(TRAY_RESTORE_BONUS_COUNTS).toEqual({ 1: 0, 2: 0, 3: 0 });
  });
});

describe('WXG-T-1517 · rankSieveColors 默认选孤豆最多色', () => {
  it('color 3 散落 3 颗孤豆胜过成团错位的 color 2', () => {
    const grid = makeFilledGrid([
      '111222',
      '111222',
      '313131',
      '111111',
    ]);
    // 明确构造：color 3 在 (0,3),(0,5),(3,1) 呈 3 颗完全孤立错位豆；color 2 在 (2,0)-(2,2) 呈相邻 3 连团（isolatedCount=0）
    grid.setBead(0, 3, 3);
    grid.setBead(0, 4, 1);
    grid.setBead(0, 5, 3);
    grid.setBead(1, 3, 2);
    grid.setBead(1, 4, 2);
    grid.setBead(1, 5, 2);
    grid.setBead(2, 0, 2);
    grid.setBead(2, 1, 2);
    grid.setBead(2, 2, 2);
    grid.setBead(2, 4, 1);
    grid.setBead(3, 1, 3);

    const ranked = rankSieveColors(grid, 24, {});
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0]!.colorIdx).toBe(3);
    expect(ranked[0]!.isolatedCount).toBeGreaterThanOrEqual(2);
  });

  it('countTrayColors 只统计托盘占用槽并计入 achievableCount', () => {
    const grid = makeFilledGrid(['1122', '1122']);
    grid.clearCell(0, 2);
    grid.clearCell(0, 3);
    const tray = new Tray(12);
    tray.insertGrouped(2);
    tray.insertGrouped(2);
    const counts = countTrayColors(tray);
    expect(counts[2]).toBe(2);
    const ranked = rankSieveColors(grid, 24, counts);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]!.colorIdx).toBe(2);
    expect(ranked[0]!.boardSourceCount).toBe(0);
    expect(ranked[0]!.traySourceCount).toBe(2);
    expect(ranked[0]!.achievableCount).toBe(2);
    expect(ranked[0]!.canFinishColor).toBe(true);
  });
});

describe('WXG-T-1517 · 零误触切色、确认触发、托盘顺补与光栅/整色波间隔', () => {
  it('进入瞄准后点棋盘格/色板圆钮只切色不施放，点独立确认胶囊才触发并保持守恒', () => {
    const game = setupGame(
      [
        '112233',
        '112233',
        '112233',
        '112233',
        '112233',
      ],
      'wxgame.beads.test.color-sieve-ux',
    );
    const g = game.grid;
    // 构造 3 种颜色互相错位
    g.setBead(0, 0, 2); g.setBead(0, 1, 3);
    g.setBead(0, 2, 3); g.setBead(0, 3, 1);
    g.setBead(0, 4, 1); g.setBead(0, 5, 2);
    const beforeCounts = countTotalBeadsByColor(game);

    const cards = powerupCardRects(true);
    const sieveCard = cards[1]!;
    expect(game.tapDesign(sieveCard.x + sieveCard.w / 2, sieveCard.bottom + sieveCard.h / 2)).toBe(true);
    const s0 = game.snapshot;
    expect(s0.aimingPowerup).toBe('randomRestore');
    expect(s0.aimingColorIdx).toBeGreaterThan(0);
    expect(s0.aimingColorCount).toBeGreaterThanOrEqual(2);

    // 点底部第 2 个色板圆钮 ⇒ 只切色、绝不施放
    const dock = sieveDockLayout(s0.aimingColorCount, 2, s0.hudDy);
    const sw1 = dock.swatches[1]!;
    const targetSwColor = s0.aimingColors[sw1.idx]!;
    game.tapDesign(sw1.cx, sw1.cy);
    game.update(0.016);
    const s1 = game.snapshot;
    expect(s1.aimingPowerup).toBe('randomRestore');
    expect(s1.aimingColorIdx).toBe(targetSwColor);

    // 点棋盘某格 ⇒ 只切色、绝不施放
    const cellX = s1.gridLeft + s1.gridCell * 0.5;
    const cellY = s1.gridTop - s1.gridCell * 0.5;
    game.tapDesign(cellX, cellY);
    game.update(0.016);
    expect(game.snapshot.aimingPowerup).toBe('randomRestore');

    // 点底部独立确认胶囊 ⇒ 正式执行
    const cf = dock.confirmRect;
    game.tapDesign(cf.x + cf.w * 0.5, cf.bottom + cf.h * 0.5);
    const s3 = game.snapshot;
    expect(s3.aimingPowerup).toBe('');
    expect(s3.powerupPlaqueText).toContain('挑色盘');
    expect(countTotalBeadsByColor(game)).toEqual(beforeCounts);
  });

  it('盘面该色错位豆不足时顺手补取托盘同色豆，并在整色齐整前严格先播光栅再隔 180ms 播 colorWave', () => {
    const game = setupGame(
      [
        '112233',
        '112233',
        '111133',
        '111133',
        '111133',
      ],
      'wxgame.beads.test.color-sieve-raster-wave',
    );
    const priv = game as unknown as {
      _play: { _tray: Tray };
      _fx: { powerupVfx: { sieveRasterPending: boolean; sieveRasterElapsedMs: number } };
    };
    // 把色 2 的两颗珠取到托盘，再让色 1/色 2 在 (1,2)/(2,0) 互换，
    // 另把色 1/色 3 在 (3,0)/(3,4) 互换，确保色 2 齐整后整盘尚未过关（以便触发单色齐整 colorWave）。
    game.grid.clearCell(0, 2);
    game.grid.clearCell(0, 3);
    priv._play._tray.insertGrouped(2);
    priv._play._tray.insertGrouped(2);
    game.grid.setBead(1, 2, 1);
    game.grid.setBead(2, 0, 2);
    game.grid.setBead(3, 0, 3);
    game.grid.setBead(3, 4, 1);

    const beforeTotal = countTotalBeadsByColor(game);
    const ok = game.usePowerupAnchored('randomRestore', 0, 0, 2);
    expect(ok).toBe(true);
    expect(isColorFullyRestored(game.grid, 2)).toBe(true);
    expect(priv._play._tray.holdingCount).toBe(0);
    expect(countTotalBeadsByColor(game)).toEqual(beforeTotal);

    // 刚施放时：光栅 pending、colorWave 尚未点火
    expect(priv._fx.powerupVfx.sieveRasterPending).toBe(true);
    expect(game.snapshot.colorWaveProgress).toBe(0);

    // 推进直到飞行全部落地 → 进入光栅播放期（v12 舒缓漏斗+吐豆 ≈ 2.1s）
    let enteredRaster = false;
    for (let i = 0; i < 220; i++) {
      game.update(0.016);
      const s = game.snapshot;
      if (s.sieveRasterElapsedMs >= 0) {
        enteredRaster = true;
        expect(s.colorWaveProgress).toBe(0);
        break;
      }
    }
    expect(enteredRaster).toBe(true);

    // 在光栅中段仍保持 colorWave === 0
    for (let i = 0; i < 20; i++) game.update(0.016);
    expect(game.snapshot.sieveRasterElapsedMs).toBeGreaterThanOrEqual(SIEVE_RASTER_START_DELAY_MS);
    expect(game.snapshot.colorWaveProgress).toBe(0);

    // 推进越过光栅 + POST_GAP_MS 后，整色齐整 colorWave 才点火
    const maxExtraSteps = Math.ceil((SIEVE_RASTER_SWEEP_MS + SIEVE_RASTER_POST_GAP_MS + 200) / 16);
    let waveFired = false;
    for (let i = 0; i < maxExtraSteps; i++) {
      game.update(0.016);
      const s = game.snapshot;
      if (s.colorWaveProgress > 0 && s.colorWaveColorIdx === 2) {
        expect(s.sieveRasterElapsedMs).toBe(-1);
        waveFired = true;
        break;
      }
    }
    expect(waveFired).toBe(true);
  });
});
