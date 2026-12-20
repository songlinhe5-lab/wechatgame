/**
 * craft-audio-and-powerup-vfx.test.ts — WXG-T-1290（阶段 2 感官升级包 C）专项单测
 *
 * 契约正本：`production/specs/beads-phase2-craft-audio-and-powerup-vfx/spec.md §6`
 * 覆盖 Scenario 1–6：六方原子批 25→29 闭合 / `sfx_tray_land` 取回节拍与硬隔离 /
 * 三道具音频分流 + 未知兜底 / 烫熨 6×6 铜框热波蒸汽 / 筛豆微晃高拱 + 扫豆刷流线弧 /
 * 旧 `drawSweep` 兼容 + 防串档 + 空类型回退。
 *
 * ⛔ 不碰金样本 / 封箱夹具；观感判据一律走「同快照仅切特效字段」的命令差分（零像素耦合）。
 */

import { describe, expect, it } from 'vitest';
import {
  RenderModelBuilder,
  type CircleCommand,
  type DrawCommand,
  type LineCommand,
  type PolygonCommand,
  type RectCommand,
} from '@wxgame/framework';
import {
  AUDIO_CLIP_POWERUP,
  AUDIO_CLIP_POWERUP_BRUSH,
  AUDIO_CLIP_POWERUP_IRON,
  AUDIO_CLIP_POWERUP_SIEVE,
  AUDIO_CLIP_TOTAL,
  AUDIO_CLIP_TRAY_LAND,
  BEAD_CELL,
  BEAD_PITCH,
  POWERUP_BRUSH_MOTE_COUNT,
  POWERUP_BRUSH_STRANDS,
  POWERUP_FX_IRON_MS,
  POWERUP_IRON_STEAM_COUNT,
  POWERUP_SIEVE_HOP_PX,
  POWERUP_SIEVE_RATTLE_PX,
  POWERUP_SIEVE_SPARKLE_COUNT,
  SOLVER_HINT_MS,
  powerupClipForType,
} from '../src/config/tuning.js';
import { BEADS_AUDIO_VOICES } from '../src/config/audio-voices.js';
import {
  SWEEP_LAYER_COUNT,
  brushStreamlinePointInto,
  ironPowerupEnvelopeInto,
  sieveHopLiftPx,
  sieveRattleOffsetX,
} from '../src/view/scene-vfx.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

const s = (ms: number): number => ms / 1000;
const mk = (saveKey: string): Harness =>
  createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });

const FRAME = 1 / 60;
/**
 * 复刻 `App.tick` 帧序：玩法 `advance` 一帧 → 帧末 `services.audio.flush` 一帧。
 * 事件仅入 `AudioScheduler._pending`，backend `played` 要 flush 才落地；触槽拍的
 * 40ms 地板限流按 scheduler 时钟计，故须逐帧推进（一次性大 flush 会误并拍）。
 */
function advanceFlushed(h: Harness, seconds: number): void {
  const steps = Math.max(1, Math.round(seconds / FRAME));
  for (let i = 0; i < steps; i++) {
    h.advance(FRAME);
    h.services.audio.flush(FRAME);
  }
}

/** 装配 `n` 颗**同行连续**的错位珠（首行 col 0..n-1），返回起点格（供整组取回节拍）。 */
function buildRetrievable(h: Harness, n: number): void {
  const grid = h.game.grid;
  const req = (c: number): number => grid.requiredColor(0, c);
  for (let c = 0; c < n; c++) {
    grid.fill(0, c, req(c));
    grid.setBead(0, c, req(c) === 3 ? 1 : 3); // 珠色 ≠ 底色 ⇒ 错位
  }
}

/** 装配满盘就位后做 `swaps` 次异色对调 ⇒ 错位局面（同 `solver-vfx.test.ts` 判据）。 */
function buildMisplaced(h: Harness, swaps: number): void {
  const grid = h.game.grid;
  const flat: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') flat.push({ row: r, col: c });
    }
  }
  for (const { row, col } of flat) grid.fill(row, col, grid.requiredColor(row, col));
  const used = new Set<number>();
  let done = 0;
  for (let a = 0; a < flat.length && done < swaps; a++) {
    if (used.has(a)) continue;
    for (let b = a + 1; b < flat.length; b++) {
      if (used.has(b)) continue;
      if (grid.requiredColor(flat[a]!.row, flat[a]!.col) === grid.requiredColor(flat[b]!.row, flat[b]!.col)) continue;
      const ba = grid.cell(flat[a]!.row, flat[a]!.col)!.beadColorIdx;
      const bb = grid.cell(flat[b]!.row, flat[b]!.col)!.beadColorIdx;
      grid.setBead(flat[a]!.row, flat[a]!.col, bb);
      grid.setBead(flat[b]!.row, flat[b]!.col, ba);
      used.add(a);
      used.add(b);
      done += 1;
      break;
    }
  }
}

// ───────────────── 观感判据：同快照仅切特效字段 ⇒ 命令差分（零像素耦合）─────────────────

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

/** `#RRGGBB` → `withAlpha` 产物前缀 `rgba(r,g,b,`（判据仅按色族匹配，不比 alpha）。 */
function rgbPrefix(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`;
}
const FILL_IRON = rgbPrefix(WOOD_CONTROL_INK.amberTabTop); // 烫熨暖光底（压框独有：fill + goldAccent stroke）
const STROKE_GOLD = rgbPrefix(WOOD_CONTROL_INK.goldAccent); // 柔框 / 柔环描边
const INK_WAVE = rgbPrefix(WOOD_CONTROL_INK.amberTabBorder); // 热波 polygon / 星屑 / 微粒 fill
const INK_STEAM = rgbPrefix(WOOD_CONTROL_INK.warmCreamSub); // 蒸汽微粒 fill

const ironFrame = (cmds: readonly DrawCommand[]): RectCommand[] =>
  cmds.filter(
    (c): c is RectCommand =>
      c.kind === 'rect' &&
      c.fill !== undefined &&
      c.fill.startsWith(FILL_IRON) &&
      c.stroke !== undefined &&
      c.stroke.startsWith(STROKE_GOLD),
  );
const wavePolys = (cmds: readonly DrawCommand[]): PolygonCommand[] =>
  cmds.filter((c): c is PolygonCommand => c.kind === 'polygon' && (c.fill ?? '').startsWith(INK_WAVE));
const steamDots = (cmds: readonly DrawCommand[]): CircleCommand[] =>
  cmds.filter((c): c is CircleCommand => c.kind === 'circle' && (c.fill ?? '').startsWith(INK_STEAM));
const softRings = (cmds: readonly DrawCommand[]): RectCommand[] =>
  cmds.filter(
    (c): c is RectCommand =>
      c.kind === 'rect' &&
      c.fill === undefined &&
      c.stroke === WOOD_CONTROL_INK.goldAccent, // drawStateRing 传裸 hex（非 withAlpha）
  );
const brushStrokes = (cmds: readonly DrawCommand[]): LineCommand[] =>
  cmds.filter((c): c is LineCommand => c.kind === 'line' && c.stroke === WOOD_CONTROL_INK.goldAccent);
const moteDots = (cmds: readonly DrawCommand[]): CircleCommand[] =>
  cmds.filter((c): c is CircleCommand => c.kind === 'circle' && (c.fill ?? '').startsWith(INK_WAVE));
const polys = (cmds: readonly DrawCommand[]): PolygonCommand[] =>
  cmds.filter((c): c is PolygonCommand => c.kind === 'polygon');

/** 取一份「解环器上弦 + 托盘有豆」的活快照作基底（提供网格几何、solverCell、traySlots）。 */
function armedBase(h: Harness): BeadsSnapshot {
  buildMisplaced(h, 4);
  h.game.giveTrayBead(1);
  h.game.giveTrayBead(2);
  expect(h.game.usePowerup('randomRestore')).toBe(true);
  return h.game.snapshot;
}

// ═══════════════════════════════ Scenario 1 · 六方原子批 25→29 闭合

describe('Scenario 1 · 六方原子批 25→29 与音频账本闭合（K-190）', () => {
  it('AUDIO_CLIP_TOTAL = 35（v2.35）；包 C 4 新 clip 常量互不相同且都在 voice 表有配方', () => {
    expect(AUDIO_CLIP_TOTAL).toBe(35);
    const news = [AUDIO_CLIP_TRAY_LAND, AUDIO_CLIP_POWERUP_IRON, AUDIO_CLIP_POWERUP_SIEVE, AUDIO_CLIP_POWERUP_BRUSH];
    expect(new Set(news).size).toBe(4);
    for (const id of news) {
      expect(BEADS_AUDIO_VOICES[id], `${id} 缺 voice 配方`).toBeDefined();
      const v = BEADS_AUDIO_VOICES[id]!;
      // 无外网兜底也须可发声（notes / freq / noise 三驱动之一）+ base64 素材已接线。
      expect((v.notes ?? []).length > 0 || (v.freq ?? 0) > 0 || v.noise === true, id).toBe(true);
      expect(typeof v.asset === 'string' && (v.asset as string).startsWith('data:audio/mpeg;base64,'), id).toBe(true);
    }
  });

  it('powerupClipForType 三道具分流 + 旧/未知兜底 sfx_powerup（K-053 不删）', () => {
    expect(powerupClipForType('windowRestore')).toBe(AUDIO_CLIP_POWERUP_IRON);
    expect(powerupClipForType('randomRestore')).toBe(AUDIO_CLIP_POWERUP_SIEVE);
    expect(powerupClipForType('trayRestore')).toBe(AUDIO_CLIP_POWERUP_BRUSH);
    expect(powerupClipForType('clear-slot')).toBe(AUDIO_CLIP_POWERUP);
    expect(powerupClipForType(undefined)).toBe(AUDIO_CLIP_POWERUP);
  });
});

// ═══════════════════════════ Scenario 2 · sfx_tray_land 取回节拍 + 音阶硬隔离

describe('Scenario 2 · 盘→托取回触槽节拍（1/2/6 颗 + reduceMotion 去重）', () => {
  const trayLandCount = (h: Harness): number => h.audio.played.filter((id: string) => id === AUDIO_CLIP_TRAY_LAND).length;

  it('1 颗与 2 颗取回各恰 1 声（仅末珠触槽）', () => {
    for (const n of [1, 2]) {
      const h = mk(`wxgame.beads.test.tray-${n}`);
      buildRetrievable(h, n);
      expect(h.game.selectBoardBead(0, 0)).toBe(true);
      expect(h.game.retrieveSelectedGroup()).toBe(true);
      advanceFlushed(h, 0.3);
      expect(trayLandCount(h), `${n} 颗取回应恰 1 声`).toBe(1);
    }
  });

  it('6 颗取回最多 2 声（首 + 末，间隔 ≥40ms）', () => {
    const h = mk('wxgame.beads.test.tray-6');
    buildRetrievable(h, 6);
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    expect(h.game.retrieveSelectedGroup()).toBe(true);
    advanceFlushed(h, 0.5);
    const c = trayLandCount(h);
    expect(c).toBeGreaterThanOrEqual(1);
    expect(c).toBeLessThanOrEqual(2);
  });

  it('reduceMotion 同帧齐落去重为恰 1 声', () => {
    const h = mk('wxgame.beads.test.tray-rm');
    (h.game as unknown as { _settings: { values: { reduceMotion: boolean } } })._settings.values.reduceMotion = true;
    buildRetrievable(h, 4);
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    expect(h.game.retrieveSelectedGroup()).toBe(true);
    advanceFlushed(h, 0.5);
    expect(trayLandCount(h)).toBe(1);
  });

  it('硬隔离：触槽拍不改动落子五声音阶基准 / 不阻塞并发落子', () => {
    const h = mk('wxgame.beads.test.tray-isolate');
    buildRetrievable(h, 3);
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    expect(h.game.retrieveSelectedGroup()).toBe(true);
    advanceFlushed(h, 0.5);
    const before = h.audio.played.filter((id: string) => id === AUDIO_CLIP_TRAY_LAND).length;
    // 取回后再落子：仍走落子通道发声（触槽拍未吞占落子音 / 未污染游标）。
    const slot = h.game.giveTrayBead(h.game.grid.requiredColor(1, 0));
    h.game.selectTraySlot(slot);
    h.game.tapGridCell(1, 0);
    advanceFlushed(h, 0.3);
    expect(h.audio.played.some((id: string) => id !== AUDIO_CLIP_TRAY_LAND)).toBe(true);
    expect(h.audio.played.filter((id: string) => id === AUDIO_CLIP_TRAY_LAND).length).toBe(before);
  });
});

// ═══════════════════════════ Scenario 3 · 三道具音频分流 + 空集静默

describe('Scenario 3 · powerup:used 音频分流与未知类型兜底', () => {
  const lastSfx = (h: Harness): string => h.audio.played[h.audio.played.length - 1] as string;

  it('windowRestore/randomRestore/trayRestore/unknown 分别派发 iron/sieve/brush/兜底', () => {
    const cases: [string, string][] = [
      ['windowRestore', AUDIO_CLIP_POWERUP_IRON],
      ['randomRestore', AUDIO_CLIP_POWERUP_SIEVE],
      ['trayRestore', AUDIO_CLIP_POWERUP_BRUSH],
      ['mystery', AUDIO_CLIP_POWERUP],
    ];
    for (const [type, clip] of cases) {
      const h = mk(`wxgame.beads.test.pw-${type}`);
      h.events.emit('powerup:used', { type, affectedCells: [{ row: 0, col: 0 }, { row: 1, col: 1 }] });
      h.services.audio.flush(FRAME);
      expect(lastSfx(h), `type=${type}`).toBe(clip);
    }
  });

  it('affectedCells 为空 ⇒ 零发声（powerups §4 零噪声）', () => {
    const h = mk('wxgame.beads.test.pw-empty');
    h.events.emit('powerup:used', { type: 'windowRestore', affectedCells: [] });
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id: string) => id === AUDIO_CLIP_POWERUP_IRON).length).toBe(0);
  });
});

// ═══════════════════════════ Scenario 4 · 熨贴片 6×6 铜框热波蒸汽

describe('Scenario 4 · windowRestore 6×6 暖铜压框 + 热波 + 蒸汽（含 reduceMotion 退化）', () => {
  it('压合后窗（p≈0.5）出现柔框 + 45° 热波 + 5 枚蒸汽；越界与关类型零图元', () => {
    const h = mk('wxgame.beads.test.iron');
    const base = armedBase(h);
    const fx: Partial<BeadsSnapshot> = {
      sweepProgress: 0,
      powerupFxKind: 'windowRestore',
      powerupFxProgress: 0.5,
      powerupIronRow: 0,
      powerupIronCol: 0,
      powerupIronRows: 5,
      powerupIronCols: 6,
    };
    const cmds = renderSnap({ ...base, reduceMotion: false, ...fx } as BeadsSnapshot);
    expect(ironFrame(cmds).length, '暖铜柔框在场').toBe(1);
    expect(wavePolys(cmds).length, '45° 热波 polygon 在场').toBeGreaterThanOrEqual(1);
    expect(steamDots(cmds).length).toBe(POWERUP_IRON_STEAM_COUNT);

    // 到点 / 未起播（p∉(0,1)）⇒ 零特效图元。
    const zero = renderSnap({ ...base, reduceMotion: false, ...fx, powerupFxProgress: 0 } as BeadsSnapshot);
    expect(ironFrame(zero).length).toBe(0);
    // 关类型（kind=''）即便 progress 落在窗内也须回退（kind 优先判定）。
    const off = renderSnap({ ...base, reduceMotion: false, powerupFxKind: '', powerupFxProgress: 0.5 } as BeadsSnapshot);
    expect(ironFrame(off).length).toBe(0);
  });

  it('reduceMotion ⇒ 仅静态柔框，零热波零蒸汽', () => {
    const h = mk('wxgame.beads.test.iron-rm');
    const base = armedBase(h);
    const cmds = renderSnap({
      ...base,
      reduceMotion: true,
      sweepProgress: 0,
      powerupFxKind: 'windowRestore',
      powerupFxProgress: 0.5,
      powerupIronRow: 1,
      powerupIronCol: 0,
      powerupIronRows: 4,
      powerupIronCols: 5,
    } as BeadsSnapshot);
    expect(ironFrame(cmds).length).toBe(1);
    expect(wavePolys(cmds).length).toBe(0);
    expect(steamDots(cmds).length).toBe(0);
  });

  it('包络纯函数：越界全零、reduceMotion 静态、正常单峰 0 往复且 α 上阈 ≤(0.16/0.22)', () => {
    const out = { pressScale: 1, frameAlpha: 0, fillAlpha: 0, waveProgress: 0, waveAlpha: 0, steamProgress: 0 };
    ironPowerupEnvelopeInto(0, false, out);
    expect(out.frameAlpha).toBe(0);
    expect(out.fillAlpha).toBe(0);
    ironPowerupEnvelopeInto(1, false, out);
    expect(out.frameAlpha).toBe(0);
    ironPowerupEnvelopeInto(0.5, true, out);
    expect(out.pressScale).toBe(1);
    expect(out.waveAlpha).toBe(0);
    expect(out.steamProgress).toBe(0);
    ironPowerupEnvelopeInto(0.5, false, out);
    expect(out.fillAlpha).toBeLessThanOrEqual(0.16 + 1e-9);
    expect(out.waveAlpha).toBeLessThanOrEqual(0.22 + 1e-9);
  });
});

// ═══════════════════════════ Scenario 5 · 筛豆微晃高拱 + 扫豆刷流线弧

describe('Scenario 5 · randomRestore 微晃高拱（零屏震）+ trayRestore 暖金流线弧', () => {
  it('randomRestore：柔环点名 + 微星屑；solverPowerupKind 经真链投影为 randomRestore', () => {
    const h = mk('wxgame.beads.test.sieve');
    const base = armedBase(h);
    expect(base.solverPowerupKind).toBe('randomRestore');
    const named = base.solverCellCount;
    const cmds = renderSnap({ ...base, reduceMotion: false, sweepProgress: 0, powerupFxKind: 'randomRestore', powerupFxProgress: 0.5 } as BeadsSnapshot);
    expect(softRings(cmds).length, '点名格柔环数 = solverCellCount').toBe(named);
    expect(polys(cmds).filter((p) => (p.fill ?? '').startsWith(INK_WAVE)).length, '微星屑在场').toBeGreaterThanOrEqual(POWERUP_SIEVE_SPARKLE_COUNT);
    // reduceMotion ⇒ 纯静态柔环（无星屑）。
    const rm = renderSnap({ ...base, reduceMotion: true, sweepProgress: 0, powerupFxKind: 'randomRestore', powerupFxProgress: 0.5 } as BeadsSnapshot);
    expect(softRings(rm).length).toBe(named);
    expect(polys(rm).filter((p) => (p.fill ?? '').startsWith(INK_WAVE)).length).toBe(0);
  });

  it('筛豆纯函数：微晃仅窗内 ±RATTLE_PX 且 reduceMotion 归 0；高拱 lift∈[0,HOP_PX] 抛物', () => {
    expect(sieveRattleOffsetX(0, 0, false)).toBe(0);
    expect(sieveRattleOffsetX(SOLVER_HINT_MS, 0, false)).toBe(0);
    expect(sieveRattleOffsetX(SOLVER_HINT_MS / 2, 1, true)).toBe(0);
    for (let t = 1; t < SOLVER_HINT_MS; t += 7) {
      expect(Math.abs(sieveRattleOffsetX(t, 2, false))).toBeLessThanOrEqual(POWERUP_SIEVE_RATTLE_PX + 1e-9);
    }
    expect(sieveHopLiftPx(0, false)).toBe(0);
    expect(sieveHopLiftPx(1, false)).toBe(0);
    expect(sieveHopLiftPx(0.5, true)).toBe(0);
    expect(sieveHopLiftPx(0.5, false)).toBeCloseTo(POWERUP_SIEVE_HOP_PX, 6);
    expect(sieveHopLiftPx(0.25, false)).toBeLessThanOrEqual(POWERUP_SIEVE_HOP_PX + 1e-9);
  });

  it('trayRestore：3 束暖金流线弧段 + 4 枚随行微粒；reduceMotion 退化目标簇柔环', () => {
    const h = mk('wxgame.beads.test.brush');
    const base = armedBase(h);
    const cmds = renderSnap({
      ...base,
      reduceMotion: false,
      sweepProgress: 0,
      powerupFxKind: 'trayRestore',
      powerupFxProgress: 0.4,
      powerupBrushFromSlot: 0,
      powerupBrushToRow: 2,
      powerupBrushToCol: 3,
    } as BeadsSnapshot);
    expect(brushStrokes(cmds).length, '流线弧段 = 束数 × 段数').toBe(POWERUP_BRUSH_STRANDS * 6);
    expect(moteDots(cmds).length).toBe(POWERUP_BRUSH_MOTE_COUNT);
    const rm = renderSnap({
      ...base,
      reduceMotion: true,
      sweepProgress: 0,
      powerupFxKind: 'trayRestore',
      powerupFxProgress: 0.4,
      powerupBrushFromSlot: 0,
      powerupBrushToRow: 2,
      powerupBrushToCol: 3,
    } as BeadsSnapshot);
    expect(brushStrokes(rm).length).toBe(0);
    expect(softRings(rm).length, '静态目标簇柔环').toBe(1);
  });

  it('brushStreamlinePointInto 端点收敛 + 确定性（同参同值、零 Math.random）', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 0 };
    brushStreamlinePointInto(0, 1, 10, 20, 90, 200, a);
    expect(a.x).toBeCloseTo(10, 6);
    expect(a.y).toBeCloseTo(20, 6);
    brushStreamlinePointInto(1, 1, 10, 20, 90, 200, b);
    expect(b.x).toBeCloseTo(90, 6);
    expect(b.y).toBeCloseTo(200, 6);
  });
});

// ═══════════════════════════ Scenario 6 · 旧 drawSweep 兼容 + 防串档

describe('Scenario 6 · 空类型回退原 3 层白扫 + 连切道具防串档', () => {
  it('kind===\'\' ∧ sweepProgress=0.5 ⇒ 恰叠加 SWEEP_LAYER_COUNT 层白扫多边形（scene-vfx 兼容）', () => {
    const h = mk('wxgame.beads.test.sweep-compat');
    const base = armedBase(h);
    const plain = renderSnap({ ...base, reduceMotion: false, sweepProgress: 0, powerupFxKind: '', powerupFxProgress: 0 } as BeadsSnapshot);
    const sweep = renderSnap({ ...base, reduceMotion: false, sweepProgress: 0.5, powerupFxKind: '', powerupFxProgress: 0 } as BeadsSnapshot);
    expect(polys(sweep).length - polys(plain).length).toBe(SWEEP_LAYER_COUNT);
  });

  it('连切道具（熨贴片 → 抖豆筛）⇒ 旧道具铜框锚点完全清零无串档', () => {
    const h = mk('wxgame.beads.test.switch');
    buildMisplaced(h, 4);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.advance(s(POWERUP_FX_IRON_MS / 3));
    expect(h.game.snapshot.powerupFxKind).toBe('windowRestore');
    expect(h.game.snapshot.powerupIronRows).toBeGreaterThan(0);
    expect(h.game.usePowerup('randomRestore')).toBe(true);
    const snap = h.game.snapshot;
    expect(snap.powerupFxKind).toBe('randomRestore');
    // 切到筛豆 ⇒ 烫熨锚点必须清零（不残留 6×6 窗口）。
    expect(snap.powerupIronRows).toBe(0);
    expect(snap.powerupIronCols).toBe(0);
    expect(snap.powerupIronRow).toBe(-1);
    expect(snap.powerupIronCol).toBe(-1);
  });

  it('几何单一真源：柔框/柔环格心与 boardCenter 公式一致（col 0 / row 0 命中）', () => {
    const h = mk('wxgame.beads.test.geom');
    const base = armedBase(h);
    const cx = base.gridLeft + BEAD_CELL / 2;
    const cyTop = base.gridTop - BEAD_CELL / 2;
    const cmds = renderSnap({ ...base, reduceMotion: false, sweepProgress: 0, powerupFxKind: 'windowRestore', powerupFxProgress: 0.5, powerupIronRow: 0, powerupIronCol: 0, powerupIronRows: 1, powerupIronCols: 1 } as BeadsSnapshot);
    const frame = ironFrame(cmds)[0]!;
    // 1×1 窗口：框心 = 格心 (col0,row0)；pressScale=1（p=0.5 已贴合）⇒ 边长 = gridCell。
    expect(Math.abs(frame.x + frame.w / 2 - cx)).toBeLessThan(0.5);
    expect(Math.abs(frame.y + frame.h / 2 - cyTop)).toBeLessThan(0.5);
    // 蒸汽上飘沿 +y（y-up）递增。
    const dots = steamDots(renderSnap({ ...base, reduceMotion: false, sweepProgress: 0, powerupFxKind: 'windowRestore', powerupFxProgress: 0.5, powerupIronRow: 0, powerupIronCol: 0, powerupIronRows: 2, powerupIronCols: 2 } as BeadsSnapshot));
    for (const d of dots) expect(d.y).toBeGreaterThan(cyTop - (base.gridPitch ?? BEAD_PITCH));
  });

  it('withAlpha 串色一致（收尾判据依赖）：金墨描边前缀与色族匹配', () => {
    expect(withAlpha(WOOD_CONTROL_INK.goldAccent, 0.5).startsWith(STROKE_GOLD)).toBe(true);
  });
});
