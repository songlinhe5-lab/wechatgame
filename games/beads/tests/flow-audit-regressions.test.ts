/**
 * `WXG-T-1154 · Track A` 回溯盲审统一修复回归（spec §6 Scenario 1–10）。
 *
 * 判据纪律：
 *  · 每条断言对应 spec §3 的一处修法；正向（新行为生效）+ 负向（旧缺陷不复现）成对；
 *  · 端到端腿走真实 `BeadsGame` + `AudioScheduler` + `NullAudioBackend`（装配手法参照
 *    `flight-fx.test.ts` / `audio-dispatch.test.ts`）；
 *  · ⛔ 零 `Math.random()`（L4）；夹具全部确定性图案。
 *
 * Scenario 3（`check:contracts` 转绿 + `SynthAudioBackend` rate 单测）属门禁/框架侧，
 * 分别由 `tools/scripts/check-core-contracts.mjs` 与
 * `packages/framework/tests/platform/audio-synth.test.ts` 的 `ADR-0042` 段承担；
 * Scenario 10（全仓零回归）由收尾门禁清单承担——本文件不重复。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type BlitCommand, type DrawCommand, type RenderModel } from '@wxgame/framework';
import {
  AUDIO_CLIP_COLOR_COMPLETE,
  AUDIO_CLIP_PLACE,
  AUDIO_PLACE_PENTATONIC_RATES,
  DESIGN_W,
  FLIGHT_KIND_BOARD_TO_TRAY,
  FLIGHT_POOL_MAX,
  FLIGHT_TRAY_TO_BOARD_MS,
  FLIGHT_TRAY_TO_BOARD_SPREAD_MS,
  IDLE_HINT_DELAY_MS,
  gridLayoutFor,
  PANORAMA_RECT,
  PANORAMA_SHOW_DELTA,
  PUZZLE_BAND,
  TRAY_COLS,
  TRAY_DOT_ALPHA_STATIC,
  TRAY_DOT_RADIUS_PX,
  TRAY_SLOT,
  trayLayout,
  trayPreviewFits,
  ZOOM_FOCUS_MS,
} from '../src/config/tuning.js';
import { computeFitZoom } from '../src/systems/board-camera.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { createSnapshot } from '../src/game/state.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, endpointOf, TRAY_DOT_INK, withAlpha } from '../src/view/palette.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';

const FRAME = 1 / 60;
const FRAME_MS = FRAME * 1000;
const BAND_MID_Y = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;

/** 复刻生产 update 的两段调用（同 `flight-fx.test.ts` 判例）。 */
function stepFx(fx: FeedbackFx, dt: number): void {
  fx.stepLandings(dt);
  fx.stepPresentation(dt, false);
}

function render(snap: ReturnType<typeof createSnapshot>): RenderModel {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  drawPlayPage(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
  return builder.end();
}

function blits(model: RenderModel, textureId?: string): BlitCommand[] {
  return model.commands.filter(
    (c): c is BlitCommand => c.kind === 'blit' && (textureId === undefined || c.textureId === textureId),
  );
}

const harness = (key: string, level?: ReturnType<typeof simpleTestLevel>, assemble = false): Harness =>
  createBeadsHarness({
    ...(assemble ? {} : { noAssemble: true }),
    levels: [level ?? simpleTestLevel()],
    saveKey: `wxgame.beads.test.flow-audit-${key}`,
  });

/** 12×12 盘（≥3 色过校验地板）：row0 前 8 格留空（色 1，供 4/8 颗批量落子），其余填对位色。 */
function batchLevel(): ReturnType<typeof simpleTestLevel> {
  const pattern = Array.from({ length: 12 }, (_, r) =>
    r === 0 ? '1'.repeat(8) + '2'.repeat(4) : r % 2 === 1 ? '23'.repeat(6) : '32'.repeat(6),
  );
  return simpleTestLevel({ cols: 12, rows: 12, pattern });
}

function fillBoardExceptRow0Run(h: Harness): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (r === 0 && c < 8) continue; // 留空：色 1 连续 8 格
      const color = grid.requiredColor(r, c);
      if (color > 0) grid.fill(r, c, color);
    }
  }
}

/** 逐帧推进 + 帧号计数 + scheduler.play 捕获（rate / minInterval）。 */
function frameClock(h: Harness): {
  frame: number;
  calls: Array<{ id: string; frame: number; rate?: number; minInterval?: number }>;
  tick(): void;
  restore(): void;
} {
  const state = { frame: 0, calls: [] as Array<{ id: string; frame: number; rate?: number; minInterval?: number }> };
  const sched = h.services.audio as unknown as {
    play: (id: string, o?: { rate?: number; minInterval?: number }) => void;
  };
  const orig = sched.play.bind(h.services.audio);
  sched.play = (id, o) => {
    state.calls.push({ id, frame: state.frame, rate: o?.rate, minInterval: o?.minInterval });
    orig(id, o);
  };
  return {
    get frame() {
      return state.frame;
    },
    calls: state.calls,
    tick(): void {
      h.advance(FRAME);
      h.services.audio.flush(FRAME);
      state.frame += 1;
    },
    restore(): void {
      sched.play = orig;
    },
  };
}

// ───────────────────────── Scenario 1 · Focus Dim 退役门（WXG-T-1176，取代 1172 乘暗判据）

describe('S1 Focus Dim 退役：选中/斜坡/reduceMotion 全帧零 dim、零图集扩张（WXG-T-1176）', () => {
  it('选中满档 ⇒ 全部 blit 零 dim/dimStop/alpha；base 恒为原始色板 hex 且跨斜坡帧不变', () => {
    const h = harness('s1-dim', batchLevel());
    fillBoardExceptRow0Run(h);
    const slot = h.game.giveTrayBead(1);
    h.game.selectTraySlot(slot);
    setBeadTintRuntime({
      getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : kind === 'cell' ? 'tex:cell' : undefined),
      getTileMaskId: () => 'tex:tile',
    });
    // 斜坡中段（≈60ms）与满档（>120ms）各采一帧。
    h.advance(0.06);
    const mid = blits(render(h.game.snapshot));
    const midBases = new Set(mid.map((c) => c.fx?.base));
    h.advance(0.1);
    const snap = h.game.snapshot;
    expect(snap.focusDimProgress).toBe(1);
    const model = render(snap);
    const fullBases = new Set(blits(model).map((c) => c.fx?.base));
    // ① 混色腿已删：base 集合不随 dim 斜坡变化（旧实现每帧新增 mixWith 混色键 ⇒ 必红）。
    expect(fullBases).toEqual(midBases);
    // ② base 全部为原始 6 位 hex（⛔ 乘暗串）；唯一 (textureId, base) 键远低图集上限。
    for (const b of fullBases) {
      expect(
        b === undefined || (typeof b === 'string' && /^#[0-9a-fA-F]{6}$/.test(b)),
        `base=${b} 非原始 hex`,
      ).toBe(true);
    }
    const keys = new Set(blits(model).map((c) => `${c.textureId}|${c.fx?.base ?? ''}`));
    expect(keys.size, '唯一键 ≤ 色数×2 + 槽底（⛔ 随 dim 增长）').toBeLessThanOrEqual(3 * 2 + 2);
    // ③ [WXG-T-1176] 退役门：满档帧**全部** blit 零 `dim`/`dimStop`/`alpha`
    //    （旧乘暗实现每非目标格都带 dim ⇒ 本腿必红 = 变异自证）。
    for (const c of blits(model)) {
      expect(c.alpha, '退役后不得写 alpha').toBeUndefined();
      expect(c.fx?.dim, 'Focus Dim 退役：满档帧不得带 dim').toBeUndefined();
      expect(c.fx?.dimStop, 'Focus Dim 退役：满档帧不得带 dimStop').toBeUndefined();
    }
    // ④ 斜坡中段（≈60ms）同样全帧零 dim（状态斜坡保留，仅消费断流）。
    for (const c of mid) {
      expect(c.alpha, '退役后不得写 alpha').toBeUndefined();
      expect(c.fx?.dim, 'Focus Dim 退役：斜坡中段不得带 dim').toBeUndefined();
      expect(c.fx?.dimStop, 'Focus Dim 退役：斜坡中段不得带 dimStop').toBeUndefined();
    }
  });

  it('reduceMotion ⇒ 首帧同样零 dim 零 alpha；无选中态 ⇒ 全帧无 dim 无 alpha（逐字节 = 旧默认帧）', () => {
    const h = harness('s1-reduce', batchLevel());
    fillBoardExceptRow0Run(h);
    (h.game as unknown as { _settings: { values: { reduceMotion: boolean } } })._settings.values.reduceMotion = true;
    const slot = h.game.giveTrayBead(1);
    h.game.selectTraySlot(slot);
    setBeadTintRuntime({
      getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : kind === 'cell' ? 'tex:cell' : undefined),
      getTileMaskId: () => 'tex:tile',
    });
    h.advance(FRAME); // 状态斜坡当帧满档保留（selection-anchor 恒绿），但视图零消费
    for (const c of blits(render(h.game.snapshot))) {
      expect(c.alpha, '退役后不得写 alpha').toBeUndefined();
      expect(c.fx?.dim, 'Focus Dim 退役：reduceMotion 首帧不得带 dim').toBeUndefined();
      expect(c.fx?.dimStop, 'Focus Dim 退役：reduceMotion 首帧不得带 dimStop').toBeUndefined();
    }

    // 无选中：全部 blit 既无 alpha 键也无 dim 键（金样默认帧口径）。
    const h2 = harness('s1-nodim', batchLevel());
    fillBoardExceptRow0Run(h2);
    for (const c of blits(render(h2.game.snapshot))) {
      expect(c.alpha).toBeUndefined();
      expect(c.fx?.dim).toBeUndefined();
    }
  });
});

// ───────────────────────── Scenario 2 · 微光点右上角 + 挡路轻环（P1-1/P1-2）

describe('S2 托盘微光点严格右上角、仅组首槽；位掩码越界防御', () => {
  it('同色连续组仅组首槽画点，且 dotX > cx、dotY > cy（Y 向上 = 右上角）', () => {
    const h = harness('s2-dot', batchLevel());
    fillBoardExceptRow0Run(h);
    const a = h.game.giveTrayBead(1);
    const b = h.game.giveTrayBead(1);
    expect(b).toBe(a + 1); // 连续组
    h.game.selectTraySlot(a);
    const snap = h.game.snapshot;
    expect(snap.trayActionableMask & (1 << 1)).not.toBe(0);
    // [WXG-T-1173 · spec §3.5] 微光点收紧为仅满槽告警期（`trayFullAlertProgress > 0`）才画
    // ⇒ 本例传带告警进度的快照副本；告警期 `boost = sin(0.5π) = 1` ⇒ 半径 = 基准 + 2
    //（本例只验身份与右上角几何 ⇒ 按微光点墨色过滤，不钉死半径）。
    // [WXG-T-1174 · P2-b] 过滤前缀改由 `TRAY_DOT_INK` 令牌派生（⛔ 硬编码 rgba）；补非告警帧零枚断言（spec §4）。
    const dotPrefix = withAlpha(TRAY_DOT_INK, 0).slice(0, -2);
    const dotsIn = (progress: number): Extract<DrawCommand, { kind: 'circle' }>[] =>
      render({ ...snap, trayFullAlertProgress: progress }).commands.filter(
        (c): c is Extract<DrawCommand, { kind: 'circle' }> =>
          c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(dotPrefix),
      );
    const dots = dotsIn(0.5);
    expect(dots.length, '仅组首槽一枚微光点').toBe(1);
    // [WXG-T-1206 · beads-flow-hint-ui §3.4-2] 常态静态微标恢复（[WXG-T-1173]「未告警零枚」
    // 反转，K-053 划线）：未告警帧恰一枚**静态**微光点（半径基准、α = `TRAY_DOT_ALPHA_STATIC`）。
    const calmDots = dotsIn(0);
    expect(calmDots.length, '未告警帧恰一枚常态静态微光点').toBe(1);
    expect(calmDots[0]!.r, '常态半径 = 基准（零放大）').toBe(TRAY_DOT_RADIUS_PX);
    expect(calmDots[0]!.fill).toBe(withAlpha(TRAY_DOT_INK, TRAY_DOT_ALPHA_STATIC));
    // 与 `drawTray` 同源：绘制行数 = 已解锁行 + 可选预览行。
    const unlocked = Math.ceil(snap.traySlots.length / TRAY_COLS);
    const lay = trayLayout(unlocked + (snap.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0));
    const cx = lay.slotCenterX(a % TRAY_COLS);
    const cy = lay.slotCenterY(Math.floor(a / TRAY_COLS));
    const dot = dots[0]!;
    expect(dot.x, 'dotX = cx + 半槽 − 半径 − 2').toBeCloseTo(cx + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2, 6);
    expect(dot.x > cx, 'dotX > 槽心 X').toBe(true);
    expect(dot.y, 'dotY = cy + 半槽 − 半径 − 2（右上角，⛔ 旧右下算式）').toBeCloseTo(
      cy + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2,
      6,
    );
    expect(dot.y > cy, 'dotY > 槽心 Y（Y 向上 = 上）').toBe(true);
  });

  it('挡路轻环：选中色无空位且有异色错位珠 ⇒ 环出现；对照帧无环（blockCueOn 门生效）', () => {
    // `drawStateRing` = `rect` 描边（非 circle）；挡路环墨 = 选中色 `lit` 端点。
    const blockInk = endpointOf(DEMO_BEAD_INKS, 3).lit;
    const ringCount = (h: Harness): number =>
      render(h.game.snapshot).commands.filter(
        (c) => c.kind === 'rect' && (c as { stroke?: string | undefined }).stroke === blockInk,
      ).length;
    // 造挡路豆：(1,1) 底色 3 放色 2 珠（占住选中色的目标格）；色 3 无空位 ⇒ blockCueOn。
    const h = harness('s2-block', batchLevel());
    fillBoardExceptRow0Run(h);
    h.game.grid.setBead(1, 1, 2);
    const slot = h.game.giveTrayBead(3);
    h.game.selectTraySlot(slot);
    h.advance(0.13);
    expect(h.game.snapshot.emptyColorMask & (1 << 3)).toBe(0);
    const base = harness('s2-block-off', batchLevel());
    fillBoardExceptRow0Run(base);
    base.game.grid.setBead(1, 1, 2);
    const on = ringCount(h);
    const off = ringCount(base);
    expect(on, '挡路轻环仅在 blockCueOn 时出现（挡路豆一枚）').toBe(1);
    expect(off, '对照帧（无选中）零挡路环').toBe(0);
  });
});

// ───────────────────────── Scenario 4 · 五声音阶瀑布 + 末珠保底（P0-3）

describe('S4 端到端触底拍：抽稀后首/末记递增五声音阶、末音钉在末珠触底帧、跨批顺延半档', () => {
  const table = AUDIO_PLACE_PENTATONIC_RATES;

  it('真实 BeadsGame 4 颗托盘归位：70ms 抽稀后恰 2 记 rate ∈ 音阶表严格递增，末记 minInterval=0', () => {
    const h = harness('s4-four', batchLevel());
    fillBoardExceptRow0Run(h);
    for (let i = 0; i < 4; i++) h.game.giveTrayBead(1);
    h.game.selectTraySlot(0);
    const clock = frameClock(h);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    for (let f = 0; f < 40; f++) clock.tick();
    clock.restore();
    const place = clock.calls.filter((c) => c.id === AUDIO_CLIP_PLACE);
    expect(place.length, '恰 2 记触底拍（[WXG-T-1194] 70ms 地板 + 3 拍上限抽稀后）').toBe(2);
    for (let i = 1; i < place.length; i++) {
      expect(place[i]!.rate!, '音阶严格递增').toBeGreaterThan(place[i - 1]!.rate!);
      expect(table.includes(place[i]!.rate!), `rate=${place[i]!.rate} 必须是音阶表点`).toBe(true);
    }
    expect(place[0]!.rate).toBe(table[0]);
    expect(place[place.length - 1]!.minInterval, '末珠拍强制放行（minInterval=0）').toBe(0);
    // 末音帧 = 末珠触底帧（delay₃=80 + duration=155 ⇒ 235ms → 第 15 帧；±1 帧量化容差）。
    const expected = Math.ceil((FLIGHT_TRAY_TO_BOARD_SPREAD_MS + FLIGHT_TRAY_TO_BOARD_MS) / FRAME_MS);
    expect(Math.abs(place[place.length - 1]!.frame - expected)).toBeLessThanOrEqual(1);
  });

  it('真实 BeadsGame 8 颗批量：70ms 抽稀后 ∈ [2,3] 记递增且末音卡末珠触底帧', () => {
    const h = harness('s4-eight', batchLevel());
    fillBoardExceptRow0Run(h);
    for (let i = 0; i < 8; i++) h.game.giveTrayBead(1);
    h.game.selectTraySlot(0);
    const clock = frameClock(h);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    for (let f = 0; f < 40; f++) clock.tick();
    clock.restore();
    const place = clock.calls.filter((c) => c.id === AUDIO_CLIP_PLACE);
    expect(place.length, '抽稀后 ∈ [2,3]（帧量化容差，同 audio-cadence 口径）').toBeGreaterThanOrEqual(2);
    expect(place.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < place.length; i++) expect(place[i]!.rate!).toBeGreaterThan(place[i - 1]!.rate!);
    expect(place[place.length - 1]!.minInterval).toBe(0);
  });

  it('6 颗盘内直填（board→board 错峰）：70ms 抽稀后 ∈ [2,3] 记递增五声音阶', () => {
    const beats: Array<{ rate: number; vibrate: boolean }> = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate, vibrate) => beats.push({ rate, vibrate }) });
    // ⛔ 不叠 pushGroupLand：旧兼容队列自身会奏一记 `_placeBeatRate(0)`，与飞行拍混采。
    for (let i = 0; i < 6; i++) fx.pushBoardToBoard(0, i, 4, i, 1, i, 6);
    for (let f = 0; f < 30; f++) stepFx(fx, FRAME);
    expect(beats.length, '错峰后 6 颗批抽稀 ∈ [2,3]（帧量化容差）').toBeGreaterThanOrEqual(2);
    expect(beats.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < beats.length; i++) expect(beats[i]!.rate).toBeGreaterThan(beats[i - 1]!.rate);
  });

  it('跨批：2.5s 窗内起音顺延半档（插值 (1.0+1.059)/2）；断窗静默归零', () => {
    const fired: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => fired.push(rate) });
    fx.pushGroupLand(0, 0, 1);
    for (let i = 0; i < 4; i++) fx.pushTrayToBoard(i, 0, i, 1, i, 4);
    for (let f = 0; f < 30; f++) stepFx(fx, FRAME);
    expect(fired[0]).toBeCloseTo(1.0, 6);
    const n1 = fired.length;
    expect(n1, '首批 4 颗飞行批 = 首/末 2 记（[WXG-T-1194] 抽稀后）').toBe(2);
    // 窗内（≈0.5s < 2.5s）再批 ⇒ pushGroupLand 建批基 = 0.5 档 ⇒ 起音 = 相邻倍频插值。
    fx.pushGroupLand(1, 0, 1);
    for (let i = 0; i < 4; i++) fx.pushTrayToBoard(i, 1, i, 1, i, 4);
    for (let f = 0; f < 30; f++) stepFx(fx, FRAME);
    expect(fired.length).toBeGreaterThan(n1);
    expect(fired[n1], '跨批起音顺延半档').toBeCloseTo((1.0 + 1.059) / 2, 6);
    const n2 = fired.length;
    // 断窗 >2.5s ⇒ 静默归零（⛔ 不播 combo_break）。
    fx.stepPresentation(3, false);
    fx.pushGroupLand(2, 0, 1);
    for (let i = 0; i < 4; i++) fx.pushTrayToBoard(i, 2, i, 1, i, 4);
    for (let f = 0; f < 30; f++) stepFx(fx, FRAME);
    expect(fired.length).toBeGreaterThan(n2);
    expect(fired[n2], '断窗静默归零').toBeCloseTo(1.0, 6);
  });
});

// ───────────────────────── Scenario 5 · 零取回误音 + 零第 0 帧双重震动（P0-3/P0-4）

describe('S5 取回零落子音/零触觉；批量落子第 0 帧零震动', () => {
  it('retrieveSelectedGroup 全程：0 次 AUDIO_CLIP_PLACE、0 次 haptic:trigger', () => {
    const h = harness('s5-retrieve', undefined, true); // 装配期制造错位组（生产语义）
    const haptics: unknown[] = [];
    h.events.on('haptic:trigger', (p) => haptics.push(p));
    const grid = h.game.grid;
    let picked: { row: number; col: number } | null = null;
    outer: for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c);
        if (cell && cell.state === 'filled' && cell.beadColorIdx !== cell.colorIdx) {
          picked = { row: r, col: c };
          break outer;
        }
      }
    }
    expect(picked, '装配后必有错位珠').not.toBeNull();
    expect(h.game.selectBoardBead(picked!.row, picked!.col)).toBe(true);
    expect(h.game.retrieveSelectedGroup()).toBe(true);
    const before = h.audio.played.length;
    for (let f = 0; f < 40; f++) h.advance(FRAME);
    expect(h.audio.played.slice(before).filter((id) => id === AUDIO_CLIP_PLACE), '取回零落子音').toHaveLength(0);
    expect(haptics, '取回零触觉（旧触底拍误音/误震必红）').toHaveLength(0);
  });

  it('池满取回同样零发声（负向锁，同 flight-fx 口径）', () => {
    const beats: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => beats.push(rate) });
    for (let i = 0; i < FLIGHT_POOL_MAX + 4; i++) fx.pushBoardToTray(0, i % 8, i % TRAY_COLS, 1, i, FLIGHT_POOL_MAX + 4);
    for (let f = 0; f < 40; f++) stepFx(fx, FRAME);
    expect(beats, 'BOARD_TO_TRAY 全程零 placeBeat').toHaveLength(0);
  });

  it('批量落子第 0 帧 haptic:trigger = 0；触底期按首/每 2/末拍 light', () => {
    const h = harness('s5-haptic', batchLevel());
    fillBoardExceptRow0Run(h);
    for (let i = 0; i < 4; i++) h.game.giveTrayBead(1);
    h.game.selectTraySlot(0);
    const haptics: Array<{ kind: string }> = [];
    h.events.on('haptic:trigger', (p) => haptics.push(p as { kind: string }));
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(FRAME);
    expect(haptics.filter((p) => p.kind === 'light'), '第 0 帧零抢跑震动').toHaveLength(0);
    for (let f = 0; f < 40; f++) h.advance(FRAME);
    const lights = haptics.filter((p) => p.kind === 'light');
    expect(lights.length, '触底拍节拍 light（首/每 2/末）').toBeGreaterThanOrEqual(2);
  });
});

// ───────────────────────── Scenario 6 · 快取在途托盘槽零错藏（P0-5）

describe('S6 shiftTrayFlightTargets：取走槽取消、邻槽前移、零 -1 错绑', () => {
  it('delta=-1：命中槽飞行取消，更大槽号前移；无负槽', () => {
    const fx = new FeedbackFx({ playing: true });
    expect(fx.pushBoardToTray(0, 0, 2, 1, 0, 3)).toBe(true);
    expect(fx.pushBoardToTray(0, 1, 3, 1, 1, 3)).toBe(true);
    expect(fx.pushBoardToTray(0, 2, 4, 1, 2, 3)).toBe(true);
    fx.shiftTrayFlightTargets(3, -1);
    const flights = (fx as unknown as {
      _flights: Array<{ active: boolean; kind: number; slot: number }>;
    })._flights.filter((f) => f.active && f.kind === FLIGHT_KIND_BOARD_TO_TRAY);
    expect(flights.map((f) => f.slot).sort(), 'slot 2 不动、slot 4→3、slot 3 取消').toEqual([2, 3]);
    expect(flights.every((f) => f.slot >= 0), '⛔ 无 -1 槽').toBe(true);
  });

  it('端到端：取回入槽后 50ms 立即取出放置 ⇒ 在途飞行无 -1、邻槽不被误藏', () => {
    const h = harness('s6-e2e', undefined, true);
    const grid = h.game.grid;
    let picked: { row: number; col: number } | null = null;
    outer: for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c);
        if (cell && cell.state === 'filled' && cell.beadColorIdx !== cell.colorIdx) {
          picked = { row: r, col: c };
          break outer;
        }
      }
    }
    expect(h.game.selectBoardBead(picked!.row, picked!.col)).toBe(true);
    expect(h.game.retrieveSelectedGroup()).toBe(true);
    h.advance(0.05); // 50ms：取回飞行仍在途
    const slotColor = h.game.snapshot.traySlots[0]!.colorIdx;
    expect(slotColor, '取回珠已入槽 0（数据侧即时）').toBeGreaterThan(0);
    h.game.selectTraySlot(0);
    // 取回组留下的空格底色 ≠ 珠色（错位组语义）⇒ 用装配原语造一个同色空格：
    // setBead 造错位 → grid.retrieve 移除 ⇒ 空格底色 = slotColor（可放置）。
    let drop: { row: number; col: number } | null = null;
    for (let r = 0; r < grid.rows && !drop; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c);
        if (!cell || cell.colorIdx !== slotColor) continue;
        if (cell.state === 'empty') {
          drop = { row: r, col: c };
          break;
        }
        grid.setBead(r, c, slotColor === 2 ? 3 : 2);
        grid.retrieve(r, c);
        drop = { row: r, col: c };
        break;
      }
    }
    expect(drop, '存在可放置空位').not.toBeNull();
    expect(h.game.tapGridCell(drop!.row, drop!.col)).toBe(true);
    const snap = h.game.snapshot;
    for (let i = 0; i < snap.flightCount; i++) {
      if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY) {
        expect(snap.flightSlots[i], '在途取回飞行无 -1 错绑').toBeGreaterThanOrEqual(0);
      }
    }
  });
});

// ───────────────────────── Scenario 7 · 容器层序（P0-6）

describe('S7 双臂容器层序', () => {
  it('carrier=off（tint 臂关）⇒ drawFlights 仍发 flights 容器；静态帧零容器命令', () => {
    setBeadTintRuntime(undefined); // 矢量臂：⛔ 旧实现此臂零 beginContainer ⇒ 飞行被托盘盖住
    const fx = new FeedbackFx({ playing: true });
    fx.pushBoardToTray(0, 0, 0, 1, 0, 1);
    stepFx(fx, 0.05);
    const h = harness('s7-container');
    const base = h.game.snapshot;
    fx.writeSnapshot(base);
    expect(base.flightCount).toBe(1);
    const cmds = render(base).commands;
    // [WXG-T-1169] board→tray 路容器改名 'flightsTray'（托盘之上专用；toGrid 路已改无容器）。
    const opened = cmds.filter((c) => c.kind === 'container' && (c as { id?: string }).id === 'flightsTray');
    expect(opened.length, '矢量臂飞入托盘的珠必须进 flightsTray 容器').toBe(1);
    expect(cmds.some((c) => c.kind === 'containerEnd')).toBe(true);

    const staticSnap = harness('s7-static').game.snapshot;
    expect(staticSnap.flightCount).toBe(0);
    expect(
      render(staticSnap).commands.filter((c) => c.kind === 'container' && (c as { id?: string }).id === 'flightsTray'),
      '静态金样帧零 flights 容器命令（CONTAINER_EXPECT 不变）',
    ).toHaveLength(0);
  });

  it('[WXG-T-1182 · P2-A] flightCount>0 但本路零活跃（纯 tray→board）⇒ 零 flightsTray 命令', () => {
    setBeadTintRuntime(undefined); // 矢量臂，与上例同口径
    const fx = new FeedbackFx({ playing: true });
    fx.pushTrayToBoard(0, 0, 0, 1, 0, 1);
    stepFx(fx, 0.05);
    const h = harness('s7-trayonly');
    const snap = h.game.snapshot;
    fx.writeSnapshot(snap);
    expect(snap.flightCount).toBe(1);
    const cmds = render(snap).commands;
    expect(
      cmds.filter((c) => c.kind === 'container' && (c as { id?: string }).id === 'flightsTray'),
      'toTray 路零活跃珠 ⇒ 预扫短路，不得开 flightsTray 容器',
    ).toHaveLength(0);
    const nCont = cmds.filter((c) => c.kind === 'container').length;
    const nEnd = cmds.filter((c) => c.kind === 'containerEnd').length;
    expect(nEnd, '容器成对性不破坏（无孤立 containerEnd）').toBe(nCont);
  });
});

// ───────────────────────── Scenario 8 · 换关清理 + 精确触底 + reduceMotion + 过关让位（P0-4/P1-4/P1-5/P1-6）

describe('S8 换关/触底边界/表现档清理', () => {
  it('_loadStage 清残留飞行与触底拍状态（冲刺换 stage 不渗新关）', () => {
    const h = harness('s8-stage', batchLevel());
    fillBoardExceptRow0Run(h);
    for (let i = 0; i < 4; i++) h.game.giveTrayBead(1);
    h.game.selectTraySlot(0);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(FRAME);
    expect(h.game.snapshot.flightCount).toBeGreaterThan(0);
    (h.game as unknown as { _loadStage(n: number): void })._loadStage(2);
    const snap = h.game.snapshot;
    expect(snap.flightCount, '新 stage 活动飞行池 = 0').toBe(0);
    // [WXG-T-1166 · TODO-AV-03] 边界兼容：旧单游标 `_flightBeatOrdinal` 已重构为**批游标双槽**
    // ⇒ 断言换到新字段面（判据强度不降：双槽 ord/id + 批号 + 批旗 + 基准全清）。
    const fx = (h.game as unknown as {
      _fx: {
        _beatCursorOrd0: number; _beatCursorOrd1: number; _beatCursorId0: number; _beatCursorId1: number;
        _flightBeatAtMs: number; _placeScaleBase: number; _activeBatchId: number;
        _batchOpenForGroup: boolean; _batchOpenForFlight: boolean; _trayLandFx: unknown;
      };
    })._fx;
    expect(fx._beatCursorOrd0).toBe(0);
    expect(fx._beatCursorOrd1).toBe(0);
    expect(fx._beatCursorId0).toBe(-1);
    expect(fx._beatCursorId1).toBe(-1);
    expect(fx._flightBeatAtMs).toBe(Number.NEGATIVE_INFINITY);
    expect(fx._placeScaleBase).toBe(0);
    expect(fx._activeBatchId, '批号归零（⛔ 上一 stage 批号渗入）').toBe(0);
    expect(fx._batchOpenForGroup).toBe(false);
    expect(fx._batchOpenForFlight).toBe(false);
    expect(fx._trayLandFx).toBeNull();
  });

  it('精确 localMs === durationMs 当帧：_hasFlyingFlights 判假 ⇒ colorCueClimax 同步引爆（零滞后 1 帧）', () => {
    let climax = 0;
    const fx = new FeedbackFx({ playing: true, colorCueClimax: () => climax++ });
    fx.setCue('pulse');
    fx.pushTrayToBoard(0, 0, 0, 1, 0, 1);
    fx.markColorAligned(1);
    fx.stepPresentation(FLIGHT_TRAY_TO_BOARD_MS / 1000, false); // 恰好触底帧
    expect(climax, '触底当帧引爆（旧 popMs=0 混判必滞后 1 帧）').toBe(1);
    expect(fx.groupLanding, '触底当帧落子飞行判假').toBe(false);
  });

  it('reduceMotion ⇒ 飞行 delayMs 全 0（零错峰延后）', () => {
    const h = harness('s8-reduce', batchLevel());
    fillBoardExceptRow0Run(h);
    (h.game as unknown as { _settings: { values: { reduceMotion: boolean } } })._settings.values.reduceMotion = true;
    for (let i = 0; i < 4; i++) h.game.giveTrayBead(1);
    h.game.selectTraySlot(0);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    const flights = (h.game as unknown as {
      _fx: { _flights: Array<{ active: boolean; delayMs: number; durationMs: number }> };
    })._fx._flights.filter((f) => f.active);
    expect(flights.length).toBeGreaterThan(0);
    for (const f of flights) {
      expect(f.delayMs, 'D1 零延后').toBe(0);
      expect(f.durationMs).toBe(1);
    }
  });

  it('单色齐备同帧过关 ⇒ _colorWavePendingIdx 清零，不误播 color_complete', () => {
    const h = harness('s8-clear');
    const grid = h.game.grid;
    // 手工造局：全盘只剩 (0,0) 未填，且色 1 仅此一空。
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (r === 0 && c === 0) continue;
        const color = grid.requiredColor(r, c);
        if (color > 0) grid.fill(r, c, color);
      }
    }
    const last = grid.requiredColor(0, 0);
    const slot = h.game.giveTrayBead(last);
    h.game.selectTraySlot(slot);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(FRAME);
    expect(h.game.phase, '同帧过关').toBe('level-clear');
    expect((h.game as unknown as { _fx: { _colorWavePendingIdx: number } })._fx._colorWavePendingIdx).toBe(0);
    for (let f = 0; f < 60; f++) h.advance(FRAME);
    // [WXG-T-1165] 单色齐备引爆音转正为 `sfx_color_complete`（原复用 `sfx_combo_t3` 已撤）
    // ⇒ 回归判据同步：过关面板期不误播的 clip = color_complete。
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_COLOR_COMPLETE), '过关面板期不误播 color_complete').toHaveLength(0);
  });
});

// ───────────────────────── Scenario 9 · 相机六态与导航闭环（P1-7~P1-11）

describe('S9 相机手势/导航修复腿', () => {
  const cameraOf = (game: BeadsGame) =>
    (game as unknown as { _board: { camera: { zoom: number; offsetX: number; offsetY: number } } })._board.camera;
  const gestureOf = (game: BeadsGame) =>
    (game as unknown as { _board: { state: string; glideSpeed: number } })._board;

  function gframe(h: Harness, samples: Array<{ id: number; x: number; y: number; phase: 'down' | 'move' | 'up' }>): void {
    h.input.beginFrame();
    for (const s of samples) h.input.push({ ...s, time: 0 });
    h.game.update(FRAME);
    h.input.endFrame(FRAME);
  }
  function gscreen(h: Harness, dx: number, dy: number): { x: number; y: number } {
    const s = { x: 0, y: 0 };
    h.services.viewport.designToScreen(s, dx, dy);
    return s;
  }

  it('① 甩盘 → 捏合 → 退单指 → 全抬 ⇒ 零假惯性（采样环已清）', () => {
    const h = harness('s9-pinch-clear');
    const mid = BAND_MID_Y;
    const p = gscreen(h, DESIGN_W / 2, mid);
    // 快速甩盘（不抬手）直接叠第二指 ⇒ pinching 清环。
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 4; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    const p2 = gscreen(h, DESIGN_W / 2 + 120, mid);
    gframe(h, [
      { id: 1, x, y: p.y, phase: 'move' },
      { id: 2, x: p2.x, y: p2.y, phase: 'down' },
    ]);
    expect(gestureOf(h.game).state, '双指在场 = pinching').toBe('pinching');
    // 第二指拉开（捏合缩放）后退单指、再全抬。
    gframe(h, [
      { id: 1, x, y: p.y, phase: 'move' },
      { id: 2, x: p2.x + 60, y: p2.y, phase: 'move' },
    ]);
    gframe(h, [{ id: 2, x: p2.x + 60, y: p2.y, phase: 'up' }]);
    expect(gestureOf(h.game).state, '退单指 = panning').toBe('panning');
    gframe(h, [{ id: 1, x, y: p.y, phase: 'up' }]);
    expect(gestureOf(h.game).state, '捏合后抬手零假惯性（旧环残留必进 gliding）').not.toBe('gliding');
  });

  it('③ 暂停 ⇒ panoramaMode 归 0 且 _returnTtl 不扣；恢复后记忆仍在', () => {
    // 12×12 盘 fit≈1.743（6×5 fit 钉死 CAMERA_ZOOM_MAX ⇒ 无法越阈）。
    const h = harness('s9-pause', batchLevel());
    const fit = computeFitZoom(h.game.grid.cols, h.game.grid.rows, h.game.grid.contentColSpan());
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(fit + PANORAMA_SHOW_DELTA + 0.15);
    expect(h.game.snapshot.panoramaMode, '放大阈上 ⇒ 全景入口').toBe(1);
    // 直接置记忆态（点胶囊腿已由 board-camera.test 覆盖，本腿专测 TTL/相位门）。
    const board = h.game as unknown as {
      _board: { _memoryActive: boolean; _returnTtl: number; _panoramaMode: number; panoramaMode: number };
    };
    board._board._memoryActive = true;
    board._board._panoramaMode = 2;
    board._board._returnTtl = 4;
    expect(h.game.snapshot.panoramaMode).toBe(2);
    h.game.onPause();
    expect(h.game.snapshot.panoramaMode, '非 PLAYING 胶囊不露出').toBe(0);
    h.advance(2);
    expect(board._board._returnTtl, '暂停期 TTL 不扣').toBeCloseTo(4, 6);
    // `onResume` 按设计 no-op（面板按钮才是唯一出口，WXG-T-055 D-04）⇒ 走真链恢复。
    const resume = pausePanelLayout('normal').buttons.find((x) => x.id === 'resume')!;
    h.game.tapDesign((resume.rect.xMin + resume.rect.xMax) / 2, (resume.rect.yMin + resume.rect.yMax) / 2);
    expect(h.game.phase, '「继续」退出 PAUSED').toBe('playing');
    expect(h.game.snapshot.panoramaMode, '恢复后仍在「返回」态').toBe(2);
    h.advance(1);
    expect(board._board._returnTtl, 'PLAYING 恢复倒计时').toBeLessThan(4);
  });

  it('④ 购买确认弹窗在屏 ⇒ 导航钮让位（相机零变化）；撤弹窗后同点可导航', () => {
    const h = harness('s9-buygate', batchLevel());
    const c = cameraOf(h.game);
    const fit = computeFitZoom(h.game.grid.cols, h.game.grid.rows, h.game.grid.contentColSpan());
    const board = h.game as unknown as {
      _board: { setZoom(z: number): void; _panoramaMode: number };
      _pendingBuy: unknown;
    };
    board._board.setZoom(fit + PANORAMA_SHOW_DELTA + 0.15); // 阈上 ⇒ 胶囊「全景」态
    expect(board._board._panoramaMode, '前置：全景入口已亮').toBe(1);
    const capsule = { x: PANORAMA_RECT.x + PANORAMA_RECT.w / 2, y: PANORAMA_RECT.y + PANORAMA_RECT.h / 2 };
    board._pendingBuy = 'tray'; // 弹窗在屏（PowerupType 合法值）
    h.game.tapDesign(capsule.x, capsule.y);
    h.advance(FRAME);
    expect(c.zoom, '弹窗期导航钮让位 ⇒ 相机零变化').toBeCloseTo(fit + PANORAMA_SHOW_DELTA + 0.15, 9);
    expect(board._board._panoramaMode, '弹窗期未进全景态').toBe(1);
    board._pendingBuy = null;
    h.game.tapDesign(capsule.x, capsule.y);
    h.advance(0.5); // PANORAMA_MS=220ms 补间到位
    expect(Math.abs(c.zoom - fit), '撤弹窗后同点可导航（正向对照：全景补间到 fit）').toBeLessThan(0.05);
  });

  it('⑤ Gliding 滑行中起补间（全景按钮）⇒ 立即清滑行', () => {
    const h = harness('s9-glide-tween');
    const p = gscreen(h, DESIGN_W / 2, BAND_MID_Y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 4; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    gframe(h, [{ id: 1, x, y: p.y, phase: 'up' }]);
    expect(gestureOf(h.game).state).toBe('gliding');
    const board = h.game as unknown as { _board: { _panoramaMode: number; activatePanorama(): boolean } };
    board._board._panoramaMode = 1; // 全景入口前置（6×5 fit 钉顶 ⇒ zoom 无法越阈，直设态）
    expect(board._board.activatePanorama(), 'mode=1 ⇒ 进入全景成功').toBe(true);
    expect(gestureOf(h.game).state, '补间即清 Gliding').toBe('idle');
    expect(gestureOf(h.game).glideSpeed).toBe(0);
  });

  it('⑥ pitch < 22dp 点击 1 格 ⇒ 220ms 聚焦，点击格被拉向带中心（旧 zoomAtPoint 原位放大必红）', () => {
    const h = harness('s9-focus', batchLevel());
    fillBoardExceptRow0Run(h);
    const c = cameraOf(h.game);
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(0.5); // pitch = 32×0.5 = 16dp < 22
    const grid = h.game.grid;
    const hit = { row: 5, col: 5 }; // 近中心格（clampCamera 允许其居中）
    const layout0 = gridLayoutFor(grid.cols, grid.rows, c);
    const before = {
      dx: Math.abs(layout0.colCenterX(hit.col) - DESIGN_W / 2),
      dy: Math.abs(layout0.rowCenterY(hit.row) - BAND_MID_Y),
    };
    const p = gscreen(h, layout0.colCenterX(hit.col), layout0.rowCenterY(hit.row));
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(c.zoom, '聚焦起跳（补间中或到位）').toBeGreaterThan(0.5);
    h.advance(ZOOM_FOCUS_MS / 1000 + 0.05);
    const layout = gridLayoutFor(grid.cols, grid.rows, c);
    expect(c.zoom, '到位倍率 = ZOOM_FOCUS_TARGET').toBeCloseTo(1.15, 6);
    const after = {
      dx: Math.abs(layout.colCenterX(hit.col) - DESIGN_W / 2),
      dy: Math.abs(layout.rowCenterY(hit.row) - BAND_MID_Y),
    };
    expect(after.dx, '点击格居中 X 收敛到带中心').toBeLessThan(20);
    expect(after.dy, '点击格居中 Y 收敛到带中心（⛔ 整屏高基准）').toBeLessThan(20);
    expect(after.dx + after.dy < before.dx + before.dy, '聚焦后显著更居中').toBe(true);
  });
});

// ───────────────────────── 附加负向锁：取回飞行不得让位门误阻塞（P0-3 让位门）

describe('S4/5 交叉：取回飞行不误阻塞单色引爆、不误吞落子声', () => {
  it('取回在途时并发落子：批落子仍奏触底拍；colorCue 不被取回误门', () => {
    let climax = 0;
    const beats: number[] = [];
    const fx = new FeedbackFx({
      playing: true,
      placeBeat: (rate) => beats.push(rate),
      colorCueClimax: () => climax++,
    });
    fx.setCue('pulse');
    fx.pushBoardToTray(0, 0, 0, 1, 0, 1); // 取回在途（180ms）
    fx.pushTrayToBoard(1, 0, 0, 2, 0, 1); // 并发落子（155ms 先触底）
    fx.markColorAligned(2);
    stepFx(fx, (FLIGHT_TRAY_TO_BOARD_MS + 1) / 1000);
    expect(beats, '落子触底拍不被取回吞掉').toHaveLength(1);
    fx.stepPresentation(FRAME, false);
    expect(climax, '引爆门不被取回飞行误阻塞').toBe(1);
  });
});

// ───────────────────────── [WXG-T-1173 · spec §3.6] 闲置箭头腿

describe('[WXG-T-1173] 锁存组全在带外 ⇒ 箭头指最近一颗（不画环）', () => {
  const BIG = 20;
  interface IdleCam {
    _idleHintCount: number;
    _idleAvoidMask: number;
    _idleNeedMs: number;
    _idlePicks: { row: number; col: number; slot: number; colorIdx: number }[];
    _board: { camera: { zoom: number; offsetX: number; offsetY: number }; setZoom(z: number): void };
  }

  /** 20×20 空盘 + 两颗对角错位珠 ⇒ 锁存 2 条盘面 pick（档③）。 */
  function idleBoard(key: string, zoomDelta: number): Harness {
    const pattern = Array.from({ length: BIG }, (_, r) =>
      Array.from({ length: BIG }, (_, c) => String(((r + c) % 4) + 1)).join(''),
    );
    const h = harness(key, simpleTestLevel({ cols: BIG, rows: BIG, pattern }));
    const g = h.game as unknown as IdleCam;
    h.game.grid.fill(0, 0, 2);
    h.game.grid.fill(BIG - 1, BIG - 1, 1);
    h.advance(10.1);
    expect(g._idleHintCount).toBe(2);
    const cam = g._board.camera;
    cam.zoom = computeFitZoom(BIG, BIG, h.game.grid.contentColSpan()) + zoomDelta;
    cam.offsetY = -600; // 整盘推出 PUZZLE_BAND
    g._board.setZoom(cam.zoom);
    h.advance(1 / 60);
    return h;
  }

  it('带外不画环；箭头色 = 离带中心最近那颗的 colorIdx，且贴在带边', () => {
    const h = idleBoard('idle-arrow', PANORAMA_SHOW_DELTA + 0.5);
    const g = h.game as unknown as IdleCam;
    const snap = h.game.snapshot;
    expect(snap.idleHintCount, '全部代表珠出带 ⇒ 不画环').toBe(0);
    expect(snap.offscreenArrowVisible, '闲置锁存组出带 ⇒ 箭头亮（旧逻辑此处早退）').toBe(true);

    const layout = gridLayoutFor(BIG, BIG, g._board.camera);
    const cy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    let nearest = g._idlePicks[0]!;
    let best = Infinity;
    for (let i = 0; i < g._idleHintCount; i++) {
      const p = g._idlePicks[i]!;
      const dx = layout.colCenterX(p.col) - DESIGN_W / 2;
      const dy = layout.rowCenterY(p.row) - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) {
        best = d2;
        nearest = p;
      }
    }
    expect(snap.offscreenArrowColorIdx).toBe(nearest.colorIdx);
    expect(Math.min(
      Math.abs(snap.offscreenArrowX - 28),
      Math.abs(snap.offscreenArrowX - (DESIGN_W - 28)),
      Math.abs(snap.offscreenArrowY - (PUZZLE_BAND.yMin + 28)),
      Math.abs(snap.offscreenArrowY - (PUZZLE_BAND.yMax - 28)),
    ), '箭头沿用插边公式').toBeLessThan(1e-6);
  });

  it('倍率未过阈 ⇒ 箭头不出现', () => {
    const h = idleBoard('idle-arrow-gate', PANORAMA_SHOW_DELTA * 0.5);
    expect(h.game.snapshot.offscreenArrowVisible).toBe(false);
  });

  it('点箭头只平移居中：锁存保留，珠进带后改画环、箭头灭', () => {
    const h = idleBoard('idle-arrow-tap', PANORAMA_SHOW_DELTA + 0.5);
    const g = h.game as unknown as IdleCam;
    const snap = h.game.snapshot;
    const locked = g._idleHintCount;
    const colors = g._idlePicks.slice(0, locked).map((p) => p.colorIdx).join(',');
    h.game.tapDesign(snap.offscreenArrowX, snap.offscreenArrowY);
    h.advance(1 / 60);
    expect(g._idleHintCount, '点箭头不结束本轮（spec §3.3）').toBe(locked);
    expect(g._idleAvoidMask).toBe(0);
    expect(g._idleNeedMs, '不结算 ⇒ 间隔仍停在 10 秒档').toBe(IDLE_HINT_DELAY_MS);

    h.advance(0.6); // 240ms 平移收尾
    expect(h.game.snapshot.idleHintCount, '珠带进带内 ⇒ 改画环').toBeGreaterThan(0);
    expect(h.game.snapshot.offscreenArrowVisible, '带内已有目标 ⇒ 箭头灭').toBe(false);
    expect(g._idlePicks.slice(0, g._idleHintCount).map((p) => p.colorIdx).join(',')).toBe(colors);
  });
});
