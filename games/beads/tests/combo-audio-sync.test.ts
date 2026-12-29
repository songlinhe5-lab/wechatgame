/**
 * [WXG-T-1286 · beads-phase2-combo-audio-sync] 包 B 专项单测 —— 动作拍连击重做与触底声画同拍。
 * ─────────────────────────────────────────────────────────────────────────────
 * 覆盖 `production/specs/beads-phase2-combo-audio-sync/spec.md §6` Scenario 1–6：
 *  - S1 动作拍连击（批 = streak 单位）+ 盘内直填批 + 盘→托取回半窗续期；
 *  - S2 末珠触底帧四件套同步点火（combo:up / VFX / 工艺飘字 / `sfx_combo_t1` 同帧）
 *    + 断连 / 换关作废待点火队列（⛔ 不补发过时连击）；
 *  - S3 高档续连微脉冲（不重发 `combo:up`）+ Lv3 `+3` 里程碑 `rate = 1.06`；
 *  - S4 §3.12 v2.24 表冻结（自适应档 / 1.682× 音阶 / -6% 减益 / ×0.92 voice / 柔和和弦）；
 *  - S5 三档视觉重做命令数 + D6 负臂文案 + 飘字钳制 + `reduceMotion` 退化
 *    + K-245 多帧快照隔离口径；
 *  - S6 `[P2-1]` 邻珠涟漪 / denied 同格防覆写回归 + 冲刺模式零回归冒烟。
 *
 * 层级口径（K-037）：本文件只到 `[Node]` 层 —— S1–S3/S6 走 K-038 真输入链
 * （`giveTrayBead`/`selectTraySlot`/`tapGridCell`/`selectBoardBead`，`helpers.ts` 死路径原语）；
 * 观感与真机档分别留 `[B]` / `[R]`。
 */
import { describe, expect, it } from 'vitest';
import {
  RenderModelBuilder,
  polygonVertices,
  type BlitCommand,
  type DrawCommand,
  type RenderModel,
  type TextCommand,
} from '@wxgame/framework';
import {
  AUDIO_BUS_GAIN_SFX,
  AUDIO_CLIP_COMBO_FEVER,
  AUDIO_CLIP_COMBO_T1,
  AUDIO_CLIP_COMBO_T2,
  AUDIO_CLIP_COMBO_T3,
  AUDIO_CLIP_PLACE,
  AUDIO_HEARABLE_FLASH_HZ,
  AUDIO_NORMAL_COMBO_MILESTONE_RATE,
  AUDIO_NORMAL_COMBO_VOL_T1,
  AUDIO_NORMAL_COMBO_VOL_T2,
  AUDIO_NORMAL_COMBO_VOL_T3,
  AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL,
  AUDIO_PLACE_PENTATONIC_RATES,
  COMBO_PULSE_MS,
  COMBO_TOAST_FLOAT_Y,
  COMBO_TOAST_OFFSET_Y,
  DEFAULT_TUNING,
  DENIED_PRESS_MS,
  DENIED_PRESS_SCALE_TROUGH,
  DENIED_PRESS_TROUGH_MS,
  DESIGN_W,
  FLOW_COMBO_RETRIEVE_EXTEND_RATIO,
  FLOW_COMBO_WINDOWS_S,
  HUD_BAND,
  TRAY_BAND,
  placeCadenceForBatch,
  placeVolumeForRate,
} from '../src/config/tuning.js';
import { MATERIAL_PLACE_RATE_MAX } from '../src/config/bead-material-feedback.js';
import { BEADS_AUDIO_VOICES } from '../src/config/audio-voices.js';
import { comboToastText } from '../src/systems/combo-vfx.js';
import { comboToastXMargin } from '../src/view/play-page/combo/plaque-vfx.js';
import { neighborRippleScale } from '../src/view/scene-vfx.js';
import { setBeadTintRuntime, type BeadTintRuntime } from '../src/view/bead-render.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { createBeadsHarness, placeColor, simpleTestLevel, type Harness } from './helpers.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';

const FRAME = 1 / 60;
/** G7 轻压谷帧进度（`[WXG-T-1428]` 40/180，denied-press 判例同值）。 */
const TROUGH_P = DENIED_PRESS_TROUGH_MS / DENIED_PRESS_MS;

/** 6×5 可填盘（place-combo 判例同款，够放 10 连 + 直填 + 取回各腿）。 */
function mk(saveKey: string) {
  return createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ pattern: ['x23123', '123123', '123123', '12312.', '231231'] })],
    saveKey,
    canStartRun: () => true,
  });
}

/**
 * S1 专用 9×5 盘：row0 = 9 空色 1 格（7 颗托盘批 + 直填 2 目标），
 * rows2–4 前 5 格底色 ∈ {1,3}（造 5 颗同色错位组供整组取回）。
 */
function mkS1(saveKey: string) {
  return createBeadsHarness({
    noAssemble: true,
    levels: [
      simpleTestLevel({
        cols: 9,
        rows: 5,
        pattern: ['111111111', '231231231', '313131313', '131313131', '313131313'],
      }),
    ],
    saveKey,
  });
}

/** 逐颗计数专用大盘（三色循环，cols 为 3 的倍数）：按需给够到 Lv2/Lv4 里程碑的可填格。 */
function mkBig(saveKey: string, rows = 6, cols = 9) {
  const row = Array.from({ length: cols }, (_, i) => String((i % 3) + 1)).join('');
  return createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ cols, rows, pattern: Array.from({ length: rows }, () => row) })],
    saveKey,
  });
}

/** 逐格投放正确珠并推过触底帧（真人节奏，place-combo 判例：1/60 → 0.17s）。 */
function placeCorrect(h: Harness, row: number, col: number): boolean {
  const ok = placeColor(h.game, h.game.grid.requiredColor(row, col), row, col);
  h.advance(0.17);
  return ok;
}

/** 可填格的行主序清单（跳过锁定 / void，place-combo 判例同款）。 */
function fillableCells(h: Harness): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  for (let row = 0; row < h.game.grid.rows; row++) {
    for (let col = 0; col < h.game.grid.cols; col++) {
      if (h.game.grid.isFillable(row, col)) out.push({ row, col });
    }
  }
  return out;
}

/** 玩法层私有连击面（S8 判例同款窥探，不为测试扩公开 API）。 */
function comboPriv(game: Harness['game']): {
  _placeStreak: number;
  _placeWindow: number;
  _placeWindowMax: number;
  _retrieveExtendedSincePlace: boolean;
  _maxPlaceCombo: number;
} {
  return game as unknown as {
    _placeStreak: number;
    _placeWindow: number;
    _placeWindowMax: number;
    _retrieveExtendedSincePlace: boolean;
    _maxPlaceCombo: number;
  };
}

/** scheduler.play 侦听（flow-audit `frameClock` 同款 + volume 侧信道）。 */
function frameClock(h: Harness): {
  frame: number;
  calls: Array<{ id: string; frame: number; rate?: number; volume?: number }>;
  tick(): void;
  restore(): void;
} {
  const state = { frame: 0, calls: [] as Array<{ id: string; frame: number; rate?: number; volume?: number }> };
  const sched = h.services.audio as unknown as {
    play: (id: string, o?: { rate?: number; volume?: number }) => void;
  };
  const orig = sched.play.bind(h.services.audio);
  sched.play = (id, o) => {
    state.calls.push({ id, frame: state.frame, rate: o?.rate, volume: o?.volume });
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

// ───────────────────────── 渲染半边 helper（denied-press 判例同款）

function renderModel(snap: BeadsSnapshot): RenderModel {
  const builder = new RenderModelBuilder(DESIGN_W, 1334);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end();
}

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  return renderModel(snap).commands;
}

const countKind = (cmds: readonly DrawCommand[], kind: DrawCommand['kind']): number =>
  cmds.filter((c) => c.kind === kind).length;

/** 相对基帧的命令增量（combo 专属命令计数）。 */
function deltaKind(snap: BeadsSnapshot, base: BeadsSnapshot, kind: DrawCommand['kind']): number {
  return countKind(renderSnap(snap), kind) - countKind(renderSnap(base), kind);
}

/** 活跃飘字槽按 streak 查找（`comboToastCount` 个活跃槽紧凑前置）。 */
function toastFor(snap: BeadsSnapshot, streak: number): { tier: number; text: string } | null {
  for (let i = 0; i < snap.comboToastCount; i++) {
    if (snap.comboToastStreaks[i] === streak) {
      const tier = snap.comboToastTiers[i]!;
      return { tier, text: comboToastText(streak, tier) };
    }
  }
  return null;
}

/** tint 臂珠体 blit（impact-and-flight-feel `beadBlitAt` 同款：格心重合、恰 1 条；
 * `[WXG-T-1428]` 错填微抖 ⇒ 水平容差放宽到 ±6px 抖动带，格距 52px 不串邻）。 */
function beadBlitAt(cmds: readonly DrawCommand[], snap: BeadsSnapshot, row: number, col: number): BlitCommand {
  const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
  const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
  const hit = cmds.filter(
    (c): c is BlitCommand =>
      c.kind === 'blit' &&
      c.textureId.startsWith('tex:bead') &&
      Math.abs(c.x + c.w / 2 - cx) < 8 &&
      Math.abs(c.y + c.h / 2 - cy) < 0.6,
  );
  expect(hit, `格 (${row},${col}) 应恰有 1 条珠体 blit`).toHaveLength(1);
  return hit[0]!;
}

/** impact-and-flight-feel `stubTintRuntime` 同款（mask id 仅作纹理键）。 */
function stubTintRuntime(): BeadTintRuntime {
  return {
    getMaskId(kind: string, gauge: string, styleId: string) {
      return `tex:${kind}:${gauge}:${styleId}`;
    },
  };
}

/** `FeedbackFx` 快照投影（impact-and-flight-feel `snapOf` 同款，T-Fix-01 回归用）。
 *  ⚠ 默认快照两处需覆盖：① `phase: 'boot'` ⇒ buildBeadsView 相位路由跳过 combo 绘制；
 *  ② `gridCell/gridPitch/...` 默认全 0 ⇒ 星芒半径 0 被 `drawGoldStar` 门跳过。
 *  `geom` = 真实 harness 快照：**整份浅拷作底**（cells/beadStyle 等数组与行列天然一致，
 *  渲染腿 drawGrid/drawBoardOutline 可直接消费），仅覆写 `phase` 并回写 fx 片字段；
 *  不传则退回默认快照（纯 fx 片断言用，K-245 数组别名只读）。 */
function fxSnapshot(fx: FeedbackFx, geom?: BeadsSnapshot): BeadsSnapshot {
  const base = geom ?? createSnapshot(DEFAULT_TUNING);
  const out = { ...base, phase: 'playing' } as BeadsSnapshot;
  fx.writeSnapshot(out);
  return out;
}

// ═════════════════════════ Scenario 1 · 动作拍连击 + 直填批 + 取回半窗续期

describe('S1 动作拍连击：逐颗计数、直填批累计、取回仅续当前档 40% 一次（spec §6-2，WXG-T-1317 门槛 15/32/55/85）', () => {
  it('7 颗托盘批 = streak 7；直填 2 颗 = 9；单颗到 15 升 Lv1（×15 / t1 / particles）；整组取回续 40% 恰一次且同间隙二次取回不再续；再落不断连；streak 0 取回零动作', () => {
    const h = mkS1('wxgame.beads.test.cas-s1');
    const game = h.game;
    const grid = game.grid;
    const priv = comboPriv(game);

    // ── 第 1 批：托盘 7 颗同色组（逐颗计数 7）──
    for (let i = 0; i < 7; i++) game.giveTrayBead(1);
    game.selectTraySlot(0);
    expect(game.tapGridCell(0, 0), '7 颗同批归位').toBe(true);
    // 第 0 帧（飞行在途）：零事件零表现（动作拍第 0 帧只判定不入火）。
    expect(game.comboVfx).toBeNull();
    expect(game.snapshot.comboToastCount).toBe(0);
    expect(h.count('combo:up')).toBe(0);
    h.advance(0.2); // 过末珠触底帧（160–180ms 飞行）
    // tier 0 无表现（阈值已抬至 15 颗）：streak 7。
    expect(h.count('combo:up')).toBe(0);
    expect(priv._placeStreak).toBe(7);
    expect(priv._maxPlaceCombo).toBe(7);

    // ── 第 2 批：盘内直填（2 颗错位组 → 2 个空色 1 格）累计到 streak 9（tier 0）──
    grid.fill(1, 0, grid.requiredColor(1, 0));
    grid.setBead(1, 0, 1); // 底 2 / 珠 1 ⇒ 错位
    grid.fill(1, 1, grid.requiredColor(1, 1));
    grid.setBead(1, 1, 1); // 底 3 / 珠 1 ⇒ 错位（8 连通同组）
    expect(game.selectBoardBead(1, 0)).toBe(true);
    expect(game.tapGridCell(0, 7), '直填 2 颗（(0,7)(0,8) 空色 1）').toBe(true);
    // 盘→盘 2 颗错峰（40ms/颗）+ 160ms 飞行 = 末珠 200ms 触底 ⇒ 推 0.25s 过帧量化。
    h.advance(0.25);
    expect(h.count('combo:up'), 'streak 9 未达 Lv1 阈值（15）零事件').toBe(0);
    expect(priv._placeStreak).toBe(9);
    expect(game.snapshot.flowComboTier, 'streak 9 = tier 0').toBe(0);
    expect(game.snapshot.comboToastCount, 'tier 0 不弹飘字').toBe(0);

    // ── 第 3 批：托盘 1 颗落 (1,0) 底 2 ⇒ streak 10（仍未达 Lv1）──
    const slot3 = game.giveTrayBead(2);
    game.selectTraySlot(slot3);
    expect(game.tapGridCell(1, 0), '第 3 批（(1,0) 空色 2）').toBe(true);
    h.advance(0.2);
    expect(priv._placeStreak).toBe(10);
    expect(h.count('combo:up')).toBe(0);

    // ── 连落 4 颗到 streak 14（仍 tier 0，零事件零飘字）──
    const preCells = [[1, 1], [1, 3], [1, 4], [1, 5]] as const;
    for (const [r, c] of preCells) {
      expect(placeCorrect(h, r, c), `预落 (${r},${c})`).toBe(true);
    }
    expect(priv._placeStreak).toBe(14);
    expect(h.count('combo:up')).toBe(0);
    expect(game.snapshot.comboToastCount).toBe(0);

    // ── 第 15 颗升 Lv1（sfx_combo_t1 / particles / ×15）──
    expect(placeColor(game, grid.requiredColor(1, 6), 1, 6), '第 15 颗（(1,6)）').toBe(true);
    expect(game.comboVfx, '第 0 帧（在途）零表现').toBeNull();
    h.advance(0.2);
    const ups = h.all<{ streak: number; multiplier: number; tier: number }>('combo:up');
    expect(ups, '第 15 颗恰发一次 tierUp（Lv1）').toHaveLength(1);
    expect(ups[0]).toMatchObject({ streak: 15, multiplier: 1, tier: 1 }); // D6：multiplier 恒 1
    expect(priv._placeStreak).toBe(15);
    expect(game.snapshot.flowComboTier).toBe(1);
    expect(game.snapshot.flowComboWindowRatio).toBeGreaterThan(0);
    expect(game.snapshot.comboVfxKind, '升档 VFX 已在播（200ms 内）').toBe('particles');
    expect(toastFor(game.snapshot, 15), 'Lv1 飘字 ×15').toMatchObject({ tier: 1, text: '×15' });

    // ── 盘→托整组取回 5 颗：仅续当前档（Lv1 窗 3.0s）40% 一次 ──
    for (const [r, c] of [[2, 0], [2, 1], [3, 0], [3, 1], [4, 0]] as const) {
      grid.fill(r, c, grid.requiredColor(r, c));
      grid.setBead(r, c, 2); // 底 ∈ {1,3} / 珠 2 ⇒ 5 颗错位同组
    }
    const fullWindow = FLOW_COMBO_WINDOWS_S[1]!;
    h.advance(1.3); // 自第 15 颗 arm 起 1.5s（0.2 + 1.3）
    const beforeExtend = priv._placeWindow;
    expect(beforeExtend, '续窗前窗余为正且低于满窗').toBeGreaterThan(0);
    expect(beforeExtend).toBeLessThan(fullWindow);
    expect(priv._placeWindowMax, 'Lv1 满窗 = FLOW_COMBO_WINDOWS_S[1]').toBe(fullWindow);
    expect(game.selectBoardBead(2, 0)).toBe(true);
    expect(game.retrieveSelectedGroup(), '整组 5 颗收进托盘').toBe(true);
    expect(priv._placeStreak, '取回零增 streak').toBe(15);
    expect(priv._placeWindow, '续窗 = min(满窗, 窗余 + 满窗 × 40%)').toBeCloseTo(
      Math.min(fullWindow, beforeExtend + fullWindow * FLOW_COMBO_RETRIEVE_EXTEND_RATIO),
      6,
    );
    expect(priv._retrieveExtendedSincePlace, '本间隙已续窗 1 次').toBe(true);
    expect(h.count('combo:up')).toBe(1);
    expect(h.count('combo:break')).toBe(0);

    // ── 同一落子间隙内第二次取回：不再续窗（限 1 次），逐条强断言 ──
    grid.fill(2, 2, grid.requiredColor(2, 2));
    grid.setBead(2, 2, 1); // 底 3 / 珠 1 ⇒ 单颗错位锚
    expect(game.selectBoardBead(2, 2)).toBe(true);
    const beforeSecond = priv._placeWindow;
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(priv._placeWindow, '同间隙第二次取回零续窗').toBeCloseTo(beforeSecond, 6);
    expect(priv._placeStreak).toBe(15);
    expect(h.count('combo:up')).toBe(1);

    // ── 再等 2.0s 后落 1 颗：自第 15 颗起总跨度 3.7s > 3.0s 原窗仍不断连（续期生效）──
    h.advance(2.0);
    const slot4 = game.giveTrayBead(grid.requiredColor(1, 7));
    game.selectTraySlot(slot4);
    expect(game.tapGridCell(1, 7), '空色可落（续期后仍在窗内）').toBe(true);
    h.advance(0.2);
    expect(h.count('combo:break')).toBe(0);
    expect(priv._placeStreak).toBe(16);
    expect(h.count('combo:up'), 'streak 16 仍属 Lv1（仅 toastOnly）').toBe(1);

    // ── 无活跃连击（streak 0）时取回：零动作（不续窗不发事件）──
    h.advance(3.5); // 越 Lv1 3.0s 窗 ⇒ timeout 断连恰一次
    expect(h.count('combo:break')).toBe(1);
    expect(h.last<{ reason: string }>('combo:break')).toMatchObject({ reason: 'timeout' });
    expect(priv._placeStreak).toBe(0);
    grid.fill(2, 0, grid.requiredColor(2, 0));
    grid.setBead(2, 0, 1); // (2,0) 已被取回腾空 ⇒ 造 1 颗错位锚
    expect(game.selectBoardBead(2, 0)).toBe(true);
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(priv._placeStreak).toBe(0);
    expect(priv._placeWindow, 'streak 0 取回不续窗').toBe(0);
    expect(h.count('combo:up')).toBe(1);
  });
});

// ═════════════════════════ Scenario 2 · 末珠触底同步点火 + 断连/换关作废

describe('S2 触底帧四件套同帧同步；错色断连 / 换关作废待点火队列不补发（spec §6-2，WXG-T-1317 Lv1@streak15 / Lv2@streak32）', () => {
  it('第 0 帧零表现零事件 → 第 15 颗末珠触底帧 combo:up + VFX + 飘字 ×15 + sfx_combo_t1 同帧 → 在途 streak 32 错色断连/重开不补发', () => {
    const h = mkBig('wxgame.beads.test.cas-s2', 6, 9);
    const game = h.game;
    const cells = fillableCells(h);
    const clock = frameClock(h);

    // 前 14 颗（streak 1..14）未达 Lv1 阈值（15）：tier 0 无事件无表现。
    for (let i = 0; i < 14; i++) {
      placeCorrect(h, cells[i]!.row, cells[i]!.col);
    }
    const ups0 = h.count('combo:up');
    expect(ups0, 'streak 1..14 未达 Lv1 阈值零事件').toBe(0);
    expect(game.snapshot.comboToastCount).toBe(0);
    expect(placeColor(game, game.grid.requiredColor(cells[14]!.row, cells[14]!.col), cells[14]!.row, cells[14]!.col)).toBe(true);

    // 第 0 帧（飞行在途 t < 155ms）：comboVfx 空、飘字 0、零 combo:up。
    expect(game.comboVfx).toBeNull();
    expect(game.snapshot.comboToastCount).toBe(0);
    expect(h.count('combo:up')).toBe(ups0);

    // 逐帧推进到末珠触底帧：四件套必须**同帧**出现。
    let landed = -1;
    for (let f = 0; f < 20; f++) {
      clock.tick();
      if (h.count('combo:up') > ups0) {
        landed = clock.frame;
        break;
      }
    }
    expect(landed, '触底帧在 155ms 飞行窗内到达').toBeGreaterThan(0);
    expect(game.snapshot.comboVfxKind, '同帧 ① 升档 VFX（Lv1）').toBe('particles');
    expect(game.snapshot.comboToastCount, '同帧 ② 工艺飘字恰 1 槽').toBe(1);
    expect(toastFor(game.snapshot, 15)?.text, '同帧 ② 文案 = ×15（Lv1 无前缀）').toBe('×15');
    const t1 = clock.calls.filter((c) => c.id === AUDIO_CLIP_COMBO_T1);
    expect(t1, '同帧 ③ sfx_combo_t1 恰 1 记').toHaveLength(1);
    // 同帧判据：spy 在 tick 内 advance 阶段记录（帧号未自增）⇒ 触底 tick = 记录帧 + 1。
    expect(t1[0]!.frame).toBe(landed - 1);
    clock.restore();

    // ── 在途错色断连 ⇒ 待点火槽作废，末珠触底不补发过时连击 ──
    for (let i = 15; i < 31; i++) {
      placeCorrect(h, cells[i]!.row, cells[i]!.col); // streak 16..31（Lv1 toastOnly）
    }
    const upsAfter31 = h.count('combo:up');
    expect(upsAfter31, '中间拍不发 combo:up').toBe(1);
    expect(h.game.snapshot.flowComboStreak).toBe(31);
    expect(placeColor(game, game.grid.requiredColor(cells[31]!.row, cells[31]!.col), cells[31]!.row, cells[31]!.col)).toBe(true);
    h.advance(2 * FRAME); // ≈33ms：第 32 颗（Lv2 tierUp）飞行在途
    const wrong = (game.grid.requiredColor(cells[32]!.row, cells[32]!.col) % 8) + 1;
    const wrongSlot = game.giveTrayBead(wrong);
    game.selectTraySlot(wrongSlot);
    game.tapGridCell(cells[32]!.row, cells[32]!.col);
    expect(h.count('combo:break')).toBe(1);
    h.advance(0.2); // 第 32 颗末珠触底
    expect(h.count('combo:up'), '断连后触底零补发').toBe(upsAfter31);
    const live: number[] = [];
    for (let i = 0; i < game.snapshot.comboToastCount; i++) live.push(game.snapshot.comboToastStreaks[i]!);
    // streak 15 的 ×15 飘字是第 15 颗**自己合法落地点火**的（placeCorrect 已推过其触底帧）；
    // 被断连作废的是第 32 颗（streak 32 Lv2 tierUp）⇒ 其 combo:up 与飘字都不得补发。
    expect(live, '断连批（streak 32）的飘字不得补发').not.toContain(32);

    // ── 在途换关（重开不是断连）⇒ 队列作废，旧盘连击不渗入新盘 ──
    for (let i = 32; i < 46; i++) {
      placeCorrect(h, cells[i]!.row, cells[i]!.col); // 断连后重起 streak 1..14
    }
    expect(h.game.snapshot.flowComboStreak).toBe(14);
    expect(placeColor(game, game.grid.requiredColor(cells[46]!.row, cells[46]!.col), cells[46]!.row, cells[46]!.col)).toBe(true);
    h.advance(FRAME); // streak 15 待点火在队（Lv1 tierUp）
    const upsBeforeReset = h.count('combo:up');
    const breaksBefore = h.count('combo:break');
    game.goToLevel(0);
    expect(h.count('combo:break'), '重开不发 combo:break').toBe(breaksBefore);
    h.advance(0.3);
    expect(h.count('combo:up'), '换关后触底零补发').toBe(upsBeforeReset);
    let stale = false;
    for (let i = 0; i < game.snapshot.comboToastCount; i++) {
      if (game.snapshot.comboToastStreaks[i] === 15) stale = true;
    }
    expect(stale, '换关后旧盘 streak 15 飘字不得残留').toBe(false);
  });
});

// ═════════════════════════ Scenario 3 · 心流四阶升档 + Lv4 里程碑

describe('S3 升档只在 15/32/55/85；中间拍仅微脉冲+飘字不重发；100 = Lv4 里程碑 sfx_combo_fever（spec §6-2/§6-3）', () => {
  it('streak 15→Lv1、32→Lv2、55→Lv3、85→Lv4 完整升档；100 里程碑 combo:up(tier 4) + sfx_combo_fever；全程 multiplier 恒 1（D6）', () => {
    const h = mkBig('wxgame.beads.test.cas-s3', 10, 12);
    const cells = fillableCells(h);
    const clock = frameClock(h);
    const ups: { streak: number; multiplier: number; tier: number }[] = [];
    let seen = 0;
    /** 收拢本颗落地后新增的 combo:up（跨帧容错，place-combo 判例）。 */
    const collect = (): void => {
      const all = h.all<{ streak: number; multiplier: number; tier: number }>('combo:up');
      for (; seen < all.length; seen++) ups.push(all[seen]!);
    };

    for (let i = 0; i < 100; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `第 ${i + 1} 颗`).toBe(true);
      collect();
      const streak = i + 1;
      if (streak === 15) {
        expect(ups.at(-1)).toMatchObject({ streak: 15, tier: 1, multiplier: 1 });
      } else if (streak === 32) {
        expect(ups.at(-1)).toMatchObject({ streak: 32, tier: 2, multiplier: 1 });
      } else if (streak === 55) {
        expect(ups.at(-1)).toMatchObject({ streak: 55, tier: 3, multiplier: 1 });
      } else if (streak === 85) {
        expect(ups.at(-1)).toMatchObject({ streak: 85, tier: 4, multiplier: 1 });
      } else if (streak === 100) {
        expect(ups.at(-1)).toMatchObject({ streak: 100, tier: 4, multiplier: 1 });
      } else if (streak <= 14) {
        // tier 0（未达 Lv1 阈值 15）：零事件、零飘字、零微脉冲。
        expect(h.count('combo:up'), `streak ${streak} 未达阈值零事件`).toBe(0);
        expect(h.game.snapshot.comboToastCount).toBe(0);
        expect(h.game.snapshot.comboPulseProgress).toBe(0);
      } else if (streak >= 16 && streak <= 31) {
        // Lv1 中间拍：toastOnly（×N，无微脉冲、不重发 combo:up）。
        expect(h.count('combo:up'), `streak ${streak} 不重发 combo:up`).toBe(ups.length);
        const snap = h.game.snapshot;
        expect(snap.comboPulseProgress, `streak ${streak} 非高档拍无微脉冲`).toBe(0);
        const toast = toastFor(snap, streak);
        expect(toast, `streak ${streak} 飘字在池`).not.toBeNull();
        expect(toast!.text).toBe(`×${streak}`);
      } else {
        // Lv2..Lv4 中间拍：高档续连 ⇒ 微脉冲 + 工艺飘字，⛔ 不重发 combo:up。
        expect(h.count('combo:up'), `streak ${streak} 不重发 combo:up`).toBe(ups.length);
        const snap = h.game.snapshot;
        expect(snap.comboPulseProgress, `streak ${streak} 微脉冲在播（200ms > 0.17s 推进）`).toBeGreaterThan(0);
        const toast = toastFor(snap, streak);
        expect(toast, `streak ${streak} 飘字在池`).not.toBeNull();
        const prefix = streak <= 54 ? '一气呵成' : streak <= 84 ? '行云流水' : '匠心入微';
        expect(toast!.text).toBe(`${prefix} ×${streak}`);
      }
    }
    clock.restore();

    // 升档全集 = {15→t1, 32→t2, 55→t3, 85→t4, 100→t4 里程碑}；其余 95 颗零事件。
    expect(ups.map((u) => [u.streak, u.tier])).toEqual([[15, 1], [32, 2], [55, 3], [85, 4], [100, 4]]);
    for (const u of ups) expect(u.multiplier, 'D6：普通模式 multiplier 恒 1').toBe(1);

    // 柔和和弦音量 + Lv4 Fever 真采样（A05-08 / v2.26 真链腿）。
    const t1s = clock.calls.filter((c) => c.id === AUDIO_CLIP_COMBO_T1);
    const t2s = clock.calls.filter((c) => c.id === AUDIO_CLIP_COMBO_T2);
    const t3s = clock.calls.filter((c) => c.id === AUDIO_CLIP_COMBO_T3);
    const fevers = clock.calls.filter((c) => c.id === AUDIO_CLIP_COMBO_FEVER);
    expect(t1s, 't1 恰 streak 15 一记').toHaveLength(1);
    expect(t1s[0]!.volume).toBeCloseTo(AUDIO_NORMAL_COMBO_VOL_T1, 6);
    expect(t2s, 't2 恰 streak 32 一记').toHaveLength(1);
    expect(t2s[0]!.volume).toBeCloseTo(AUDIO_NORMAL_COMBO_VOL_T2, 6);
    expect(t3s, 't3 恰 streak 55 一记（Lv3 首达）').toHaveLength(1);
    expect(t3s[0]!.volume).toBeCloseTo(AUDIO_NORMAL_COMBO_VOL_T3, 6);
    expect(fevers, 'fever 两记：streak 85 升档 + streak 100 里程碑').toHaveLength(2);
  });
});

// ═════════════════════════ Scenario 4 · §3.12 v2.24 表冻结

describe('S4 v2.24 冻结表：自适应档同引用、1.682× 音阶、-6% 减益、×0.92 voice、柔和和弦（spec §6-4）', () => {
  it('placeCadenceForBatch(1/4/9) 返回预分配冻结对象；音阶尾档 1.682；jelly 顶档 ≤ 1.85；末拍 1.12；A/B 端到端归 audio-cadence / audio-dispatch / effects-dispatch 判例', () => {
    // 自适应档：小批 <4 ⇒ 3 拍/60ms；中批 <9 ⇒ 4 拍/48ms；大批 ⇒ 5 拍/42ms。
    expect(placeCadenceForBatch(1)).toEqual({ maxBeats: 3, minIntervalSec: 0.060 });
    expect(placeCadenceForBatch(4)).toEqual({ maxBeats: 4, minIntervalSec: 0.048 });
    expect(placeCadenceForBatch(9)).toEqual({ maxBeats: 5, minIntervalSec: 0.042 });
    // 预分配冻结对象：同档同引用、零分配、且不可变。
    expect(placeCadenceForBatch(1)).toBe(placeCadenceForBatch(3));
    expect(Object.isFrozen(placeCadenceForBatch(9))).toBe(true);

    // 五声音阶 8 档严格单调，尾档 1.682。
    expect(AUDIO_PLACE_PENTATONIC_RATES).toHaveLength(8);
    expect(AUDIO_PLACE_PENTATONIC_RATES[7]).toBe(1.682);
    for (let i = 1; i < AUDIO_PLACE_PENTATONIC_RATES.length; i++) {
      expect(AUDIO_PLACE_PENTATONIC_RATES[i]!).toBeGreaterThan(AUDIO_PLACE_PENTATONIC_RATES[i - 1]!);
    }
    // jelly 材质顶档 = 1.682 × 1.06（里程碑口径）≤ MATERIAL_PLACE_RATE_MAX 1.85。
    expect(MATERIAL_PLACE_RATE_MAX).toBe(1.85);
    expect(AUDIO_PLACE_PENTATONIC_RATES[7]! * AUDIO_NORMAL_COMBO_MILESTONE_RATE).toBeCloseTo(1.78292, 5);
    expect(AUDIO_PLACE_PENTATONIC_RATES[7]! * AUDIO_NORMAL_COMBO_MILESTONE_RATE).toBeLessThanOrEqual(MATERIAL_PLACE_RATE_MAX);

    // 高音减益 -6%：rate ≤1 不减、1.682 恰 0.94、越界钳 0.94（单调不增）。
    expect(placeVolumeForRate(1)).toBe(1);
    expect(placeVolumeForRate(1.682)).toBeCloseTo(0.94, 6);
    expect(placeVolumeForRate(2)).toBe(0.94);
    expect(placeVolumeForRate(1.3)).toBeLessThanOrEqual(placeVolumeForRate(1.1));

    // `sfx_place` voice gain = SFX 总线 × 0.92（v2.24 0.80 → 0.92）。
    expect(BEADS_AUDIO_VOICES[AUDIO_CLIP_PLACE]!.gain).toBeCloseTo(AUDIO_BUS_GAIN_SFX * 0.92, 6);

    // 大批末拍重音叠乘 1.12（钳 ≤1.0 的端到端归 audio-dispatch 判例）。
    expect(AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL).toBe(1.12);
    // 普通关柔和和弦三档（端到端归 audio-dispatch / effects-dispatch 判例）。
    expect(AUDIO_NORMAL_COMBO_VOL_T1).toBe(0.65);
    expect(AUDIO_NORMAL_COMBO_VOL_T2).toBe(0.72);
    expect(AUDIO_NORMAL_COMBO_VOL_T3).toBe(0.78);
    // 听觉闪烁红线（§3.12 镜像）。
    expect(AUDIO_HEARABLE_FLASH_HZ).toBeLessThanOrEqual(3);
  });
});

// ═════════════════════════ Scenario 5 · 三档视觉重做 + D6 飘字 + reduceMotion + K-245

describe('S5 三档渲染命令数、D6 负臂文案、飘字钳制、reduceMotion 退化、K-245 快照口径（spec §6-5）', () => {
  it('Lv1 6 星芒 / Lv2 8 星芒+双环（row/col<0 零命令）/ Lv3 星芒+三层灯晕+45° 斜扫且零 palette.panel；D1 关星芒斜扫留灯晕', () => {
    const h = mk('wxgame.beads.test.cas-s5a');
    h.advance(FRAME);
    const base = { ...h.game.snapshot };

    const lv1 = { ...base, comboVfxKind: 'particles', comboVfxProgress: 0.5, comboVfxRow: 1, comboVfxCol: 1 } as BeadsSnapshot;
    expect(deltaKind(lv1, base, 'polygon'), 'Lv1 恰 6 枚暖金星芒').toBe(6);
    expect(deltaKind(lv1, base, 'circle')).toBe(0);

    const lv2 = { ...base, comboVfxKind: 'pseudoShake', comboVfxProgress: 0.5, comboVfxRow: 1, comboVfxCol: 1 } as BeadsSnapshot;
    expect(deltaKind(lv2, base, 'polygon'), 'Lv2 恰 8 星芒').toBe(8);
    expect(deltaKind(lv2, base, 'circle'), 'Lv2 恰双层暖金细环').toBe(2);

    // 护栏：row/col < 0 ⇒ 0 命令（shake-h 逐字节不变的同门，combo-shake 判例复证）。
    const lv2Guard = { ...base, comboVfxKind: 'pseudoShake', comboVfxProgress: 0.5, comboVfxRow: -1, comboVfxCol: -1 } as BeadsSnapshot;
    expect(deltaKind(lv2Guard, base, 'polygon')).toBe(0);
    expect(deltaKind(lv2Guard, base, 'circle')).toBe(0);

    const lv3 = { ...base, comboVfxKind: 'burst', comboVfxProgress: 0.5, comboVfxRow: 1, comboVfxCol: 1 } as BeadsSnapshot;
    expect(deltaKind(lv3, base, 'polygon'), 'Lv3 = 8 星芒 + 1 条 45° 斜扫').toBe(9);
    expect(deltaKind(lv3, base, 'rect'), 'Lv3 = 三层灯晕 × 4 边').toBe(12);
    // combo 绘制零 palette.panel 灰条（基帧自带的 panel 图元不算）。
    const panelFillCount = (cmds: readonly DrawCommand[]): number =>
      cmds.filter((c) => 'fill' in c && (c as { fill?: string }).fill === DEFAULT_PALETTE.panel).length;
    expect(panelFillCount(renderSnap(lv3)), '⛔ combo 命令零 palette.panel 灰条（旧实现残留）').toBe(
      panelFillCount(renderSnap(base)),
    );

    // D1（reduceMotion）：星芒/斜扫关停（无形变）、灯晕减半仍画、Lv2 整分支关停。
    const lv1rm = { ...lv1, reduceMotion: true } as BeadsSnapshot;
    expect(deltaKind(lv1rm, base, 'polygon'), 'Lv1 D1 = 原地采样位星芒仍绘').toBe(6);
    const lv2rm = { ...lv2, reduceMotion: true } as BeadsSnapshot;
    expect(deltaKind(lv2rm, base, 'polygon') + deltaKind(lv2rm, base, 'circle'), 'Lv2 D1 整分支关停').toBe(0);
    const lv3rm = { ...lv3, reduceMotion: true } as BeadsSnapshot;
    expect(deltaKind(lv3rm, base, 'polygon'), 'Lv3 D1 星芒+斜扫关停').toBe(0);
    expect(deltaKind(lv3rm, base, 'rect'), 'Lv3 D1 灯晕三层保留').toBe(12);
  });

  it('D6 负臂：飘字文案只允许 ×N / 前缀 ×N，零分数/倍率字样；坐标钳制带内；Lv3 斜扫光 1 + 火星 18；K-245 浅拷隔离标量、数组仍别名', () => {
    // D6 负臂（纯函数真源）。
    expect(comboToastText(1, 1)).toBe(''); // streak < 2 不弹
    expect(comboToastText(NaN, 3)).toBe('');
    expect(comboToastText(2, 1)).toBe('×2');
    for (const [s, t, prefix] of [[5, 2, '一气呵成'], [10, 3, '行云流水'], [15, 4, '匠心入微']] as const) {
      const label = comboToastText(s, t);
      expect(label).toBe(`${prefix} ×${s}`);
      expect(label).toMatch(/^(×\d+|一气呵成 ×\d+|行云流水 ×\d+|匠心入微 ×\d+)$/);
      expect(label).not.toContain('分');
      expect(label).not.toContain('倍');
    }

    // 渲染腿：钳制 + 文案落命令 + Lv3 牌面斜扫光/火星。
    const h = mk('wxgame.beads.test.cas-s5b');
    h.advance(FRAME);
    const base = { ...h.game.snapshot };
    const mkToast = (streak: number, tier: number): BeadsSnapshot =>
      ({
        ...base,
        comboToastCount: 1,
        comboToastStreaks: [streak, 0, 0, 0],
        comboToastTiers: [tier, 0, 0, 0],
        comboToastRows: [0, -1, -1, -1],
        comboToastCols: [0, -1, -1, -1],
        comboToastProgress: [0.9, 0, 0, 0], // dy = 24×0.9 = 21.6：顶部行吃 yHi 钳制
      }) as BeadsSnapshot;
    const label = comboToastText(5, 2);
    const texts = renderSnap(mkToast(5, 2)).filter(
      (c): c is TextCommand => c.kind === 'text' && c.text === label,
    );
    expect(texts, '暖焦糖浅影 + 主体两条 text 命令').toHaveLength(2);
    const yLo = TRAY_BAND.yMax + COMBO_TOAST_OFFSET_Y;
    const yHi = HUD_BAND.yMin - COMBO_TOAST_OFFSET_Y;
    // 精确钳制点（replica 公式：锚 = row 0 格心上方 + 上浮 dy）。
    const ay = base.gridTop - base.gridCell / 2 - base.gridPitch * 0;
    const expectedY = Math.min(yHi, Math.max(yLo, ay + COMBO_TOAST_OFFSET_Y + COMBO_TOAST_FLOAT_Y * 0.9));
    const ax = base.gridLeft + base.gridCell / 2 + base.gridPitch * 0;
    const marginX = comboToastXMargin(2);
    const expectedX = Math.min(DESIGN_W - marginX, Math.max(marginX, ax));
    for (const t of texts) {
      expect(t.x, 'x 按档位牌面半宽+安全留白钳制 [marginX, DESIGN_W−marginX]').toBeCloseTo(expectedX, 6);
      expect(t.y).toBeGreaterThanOrEqual(yLo - 1.01); // 影命令 ty−1
      expect(t.y).toBeLessThanOrEqual(yHi + 0.01);
      expect(t.text).not.toContain('分');
      expect(t.text).not.toContain('倍');
    }
    expect(
      texts.some((t) => Math.abs(t.y - expectedY) < 0.01),
      '主体文字落在钳制点（y = clamp(锚+36+dy)）',
    ).toBe(true);
    expect(
      texts.some((t) => Math.abs(t.y - (expectedY - 1)) < 0.01),
      '暖焦糖浅影在主体 y−1',
    ).toBe(true);

    // Lv3 飘字（`[WXG-T-1434]` 新契约）：火星池 18 枚中每第 3 枚（i=0,3,6,9,12,15）为 4 角星
    // polygon（6 枚），其中偶序号 3 枚（i=0,6,12）叠中心高光 circle；其余 12 枚 + 3 高光 = 15 circle。
    // p=0.9 已越过 Lv3 斜扫光窗 (0.10, 0.65) ⇒ 扫光 0 枚。
    const lv3Toast = mkToast(10, 3);
    (lv3Toast as { comboToastTiers: number[] }).comboToastTiers = [3, 0, 0, 0];
    expect(deltaKind(lv3Toast, base, 'text')).toBe(2);
    expect(deltaKind(lv3Toast, base, 'polygon'), 'Lv3 4 角星 6 枚（扫光在窗外 0 枚）').toBe(6);
    expect(deltaKind(lv3Toast, base, 'circle'), 'Lv3 火星 12 枚 + 星心高光 3 枚').toBe(15);

    // K-245：快照 = 共享对象原地复写 ⇒ 多帧对比必须浅拷标量；数组缓冲仍别名（读数组以 count 为界）。
    const h2 = mk('wxgame.beads.test.cas-s5-k245');
    const cells = fillableCells(h2);
    for (let i = 0; i < 15; i++) {
      placeCorrect(h2, cells[i]!.row, cells[i]!.col); // 第 15 颗 → Lv1 VFX 活跃
    }
    const live = h2.game.snapshot;
    const held = { ...live };
    expect(held.comboVfxKind).toBe('particles');
    expect(held.comboToastCount).toBe(1);
    h2.advance(0.3); // VFX 200ms 播完自清
    expect(h2.game.snapshot.comboVfxKind).toBe('');
    expect(held.comboVfxKind, '浅拷标量隔离成立（K-245 正半边）').toBe('particles');
    expect(held.comboToastProgress, 'K-245 警示半边：数组缓冲仍别名到共享快照').toBe(
      h2.game.snapshot.comboToastProgress,
    );
  });

  it('[T-Fix-02 · 一轮盲审 P1] rot=π/4 菱形星芒几何不变量：对角线垂直且半长比 ≈ 1:0.55（非轴对齐扁平矩形）', () => {
    const h = mk('wxgame.beads.test.cas-s5-diamond');
    h.advance(FRAME);
    const base = { ...h.game.snapshot };
    // 微脉冲 4 枚微星：`drawGoldStar(..., Math.PI / 4)` 精确 rot=π/4、半径 `gridCell×0.14`。
    const snap = { ...base, comboPulseProgress: 0.5, comboPulseTier: 2, comboPulseRow: 1, comboPulseCol: 1 } as BeadsSnapshot;
    const model = renderModel(snap);
    const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * 1;
    const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * 1;
    const d = snap.gridCell * 0.62 * 0.7071; // 微星四象限偏移（play-page 同式）
    const r = snap.gridCell * 0.14;
    const nearCenter = (px: number): boolean =>
      Math.abs(px - (cx + d)) < 0.6 ||
      Math.abs(px - (cx - d)) < 0.6; // x 侧 ±d；y 由下方联合判定
    const stars = model.commands.filter((c) => {
      if (c.kind !== 'polygon') return false;
      const v = polygonVertices(model, c);
      if (v.length !== 8) return false; // 4 点菱形
      const mx = (v[0]! + v[2]! + v[4]! + v[6]!) / 4;
      const my = (v[1]! + v[3]! + v[5]! + v[7]!) / 4;
      return (
        nearCenter(mx) &&
        (Math.abs(my - (cy + d)) < 0.6 || Math.abs(my - (cy - d)) < 0.6)
      );
    });
    expect(stars, '恰 4 枚微星菱形 polygon').toHaveLength(4);
    for (const c of stars) {
      if (c.kind !== 'polygon') continue;
      const v = polygonVertices(model, c);
      // 菱形顶点序 = v0..v3：对角线 = v0−v2 与 v1−v3。
      const d1x = v[0]! - v[4]!;
      const d1y = v[1]! - v[5]!;
      const d2x = v[2]! - v[6]!;
      const d2y = v[3]! - v[7]!;
      expect(d1x * d2x + d1y * d2y, '两条对角线垂直（点积 = 0，旧实现 ≈ −0.7r² 必红）').toBeCloseTo(0, 4);
      const l1 = Math.hypot(d1x, d1y);
      const l2 = Math.hypot(d2x, d2y);
      expect(l2 / l1, '半长比 ≈ 1 : 0.55（ry = rx × 0.55）').toBeCloseTo(0.55, 3);
      expect(l1, '主对角线全长 = 2r').toBeCloseTo(2 * r, 6);
    }
  });
});

// ═════════════════════════ Scenario 6 · [P2-1] 防覆写回归 + 冲刺零回归冒烟

describe('S6 [P2-1] 同格 denied / 邻珠涟漪防覆写；冲刺模式零回归冒烟（spec §6-6）', () => {
  it('30ms 延迟窗（rs=1）与涟漪窗中段（rs=1.05）内 denied 珠保住 deniedS，无 denied 邻珠涟漪照常（tint 臂 = 生产路径）', () => {
    setBeadTintRuntime(stubTintRuntime());
    try {
      const h = mk('wxgame.beads.test.cas-s6');
      const grid = h.game.grid;
      // 涟漪中心 (1,0)：邻圈 = (2,0)(1,1)（(0,0) = 锁定格无珠）；距 2 对照 = (3,0)。
      for (const [r, c] of [[1, 0], [2, 0], [1, 1], [3, 0]] as const) {
        grid.fill(r, c, grid.requiredColor(r, c));
      }
      h.advance(FRAME);
      const snap = h.game.snapshot;
      const mkBoth = (elapsedMs: number): BeadsSnapshot =>
        ({
          ...snap,
          deniedRows: snap.deniedRows.map((_, k) => (k === 0 ? 1 : -1)),
          deniedCols: snap.deniedCols.map((_, k) => (k === 0 ? 1 : -1)),
          deniedProgress: snap.deniedProgress.map((_, k) => (k === 0 ? TROUGH_P : 0)),
          deniedCount: 1,
          rippleCenterRow: 1,
          rippleCenterCol: 0,
          rippleElapsedMs: elapsedMs,
        }) as BeadsSnapshot;
      // tint 臂珠体宽 = gridCell × scaleX/Y（生产不吃 draft.scale，spec §3.5 同步缩放口径）。

      // ① 15ms（30ms 延迟窗内 rs = 1）：旧行为把 deniedS 覆写回 1 ⇒ 修复后保谷宽。
      const at15 = mkBoth(15);
      expect(
        beadBlitAt(renderSnap(at15), at15, 1, 1).w,
        'P2-1：延迟窗内 denied 谷宽保留（52 × 0.96）',
      ).toBeCloseTo(snap.gridCell * DENIED_PRESS_SCALE_TROUGH, 6);

      // ② 110ms（涟漪窗中段 rs = 1.05）：denied 珠仍谷宽；无 denied 邻珠涟漪照常；距 2 不参与。
      const at110 = mkBoth(110);
      expect(
        beadBlitAt(renderSnap(at110), at110, 1, 1).w,
        'P2-1：涟漪窗中段 denied 珠仍保谷宽',
      ).toBeCloseTo(snap.gridCell * DENIED_PRESS_SCALE_TROUGH, 6);
      const rs = neighborRippleScale(110, false);
      expect(rs).toBeGreaterThan(1);
      expect(
        beadBlitAt(renderSnap(at110), at110, 2, 0).w,
        '无 denied 邻珠涟漪 scale 照常生效',
      ).toBeCloseTo(snap.gridCell * rs, 6);
      expect(beadBlitAt(renderSnap(at110), at110, 3, 0).w, '距 2 不参与涟漪').toBeCloseTo(snap.gridCell, 6);
    } finally {
      setBeadTintRuntime(undefined);
    }
  });

  it('冲刺模式零回归冒烟：按颗计 streak、真实倍率语义、comboVfx 照常（端到端归 sprint / combo-vfx 判例）', () => {
    const h = createBeadsHarness({ sprintTime: 30, saveKey: 'wxgame.beads.test.cas-s6-sprint' });
    h.game.startSprint();
    const placeOne = (): boolean => {
      const grid = h.game.grid;
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          if (!grid.isFillable(r, c)) continue;
          const slot = h.game.giveTrayBead(grid.requiredColor(r, c));
          if (slot < 0) return false;
          h.game.selectTraySlot(slot);
          return h.game.tapGridCell(r, c);
        }
      }
      return false;
    };
    expect(placeOne()).toBe(true);
    expect(placeOne()).toBe(true); // streak 2 ⇒ tier 1
    const up = h.last<{ streak: number; multiplier: number; tier: number }>('combo:up');
    expect(up).toMatchObject({ streak: 2, tier: 1 });
    expect(up!.multiplier, '冲刺保留真实倍率语义（D6 只约束普通模式）').toBeGreaterThan(1);
    expect(h.game.snapshot.streak, 'HUD 计分通道归冲刺').toBe(2);
    expect(h.game.snapshot.comboVfxKind).toBe('particles');
  });
});

// ═════════════════════════ 一轮盲审返工回归（T-Fix-01 · f6d4f077 Review Fix Queue）

describe('S7 · T-Fix-01：高档微脉冲到期归零防串档 + 飘字尾槽清零', () => {
  it('armComboPulse(3) 过期后再打 armComboPulse(2) ⇒ tier 归 2、零 Lv3 四边灯晕（串档根治）', () => {
    const h = mk('wxgame.beads.test.cas-s7-pulse');
    h.advance(FRAME); // 几何捐赠源（默认快照 gridCell = 0 ⇒ 星芒半径 0）
    const geom = h.game.snapshot;
    const fx = new FeedbackFx({ playing: true });
    // 第 1 轮：Lv3 高档微脉冲（`Math.max` 只在活跃期有效）。
    fx.armComboPulse(3, 1, 1);
    expect(fxSnapshot(fx).comboPulseTier).toBe(3);
    fx.stepPresentation(COMBO_PULSE_MS / 1000 + 1 / 60, false); // 推进过 200ms 到期
    const expired = fxSnapshot(fx);
    expect(expired.comboPulseProgress, '到期自清').toBe(0);
    expect(expired.comboPulseTier, '到期同步归零 tier（旧实现残留 3）').toBe(0);
    // 第 2 轮：断连后再打 Lv2 续连 ⇒ 未激活期直接赋值，不取 max。
    fx.armComboPulse(2, 2, 2);
    fx.stepPresentation(1 / 60, false); // 推 1 帧（arm 当帧 progress = 0）
    const live = fxSnapshot(fx, geom);
    expect(live.comboPulseTier, '再武装 tier = 2（旧实现 Math.max(3,2)=3 串档）').toBe(2);
    expect(live.comboPulseProgress).toBeGreaterThan(0);
    // tier 2 微脉冲 = 1 环 + 4 微星，⛔ 不绘 Lv3 四边灯晕（rect 计数与零脉冲帧相同）。
    const zeroed = { ...live, comboPulseProgress: 0 } as BeadsSnapshot;
    expect(countKind(renderSnap(live), 'rect')).toBe(countKind(renderSnap(zeroed), 'rect'));
    expect(deltaKind(live, zeroed, 'polygon'), 'tier 2 微脉冲仍绘 4 枚微星').toBe(4);
  });

  it('comboToastCount 降 0 后尾槽全归 0/-1（K-245 数组别名防脏读，对齐 impactRows 零残留口径）', () => {
    const fx = new FeedbackFx({ playing: true });
    fx.armComboToast(2, 1, 0, 0);
    const live = fxSnapshot(fx);
    expect(live.comboToastCount).toBe(1);
    expect(live.comboToastStreaks[0]).toBe(2);
    expect(live.comboToastRows[0]).toBe(0);
    fx.stepPresentation(0.55, false); // Lv1 飘字 500ms 播完
    const done = fxSnapshot(fx);
    expect(done.comboToastCount, '播完自清').toBe(0);
    for (let i = 0; i < done.comboToastStreaks.length; i++) {
      expect(done.comboToastStreaks[i], `槽 ${i} streak 归 0`).toBe(0);
      expect(done.comboToastTiers[i], `槽 ${i} tier 归 0`).toBe(0);
      expect(done.comboToastRows[i], `槽 ${i} row 归 -1`).toBe(-1);
      expect(done.comboToastCols[i], `槽 ${i} col 归 -1`).toBe(-1);
      expect(done.comboToastProgress[i], `槽 ${i} progress 归 0`).toBe(0);
    }
  });
});
