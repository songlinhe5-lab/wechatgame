/**
 * `[WXG-T-1166 · TODO-AV-03]` 普通关卡音频调参表与红线守卫（spec §6 Scenario S1–S4）。
 *
 * 判据纪律：
 *  · 每条断言对应 spec §3 的一处契约（调参表 / 批状态机 / 普通模式超时静默 / 听觉红线）；
 *  · 端到端腿走真实 `BeadsGame` + `AudioScheduler`（装配手法同 `flow-audit-regressions.test.ts`）；
 *  · ⛔ 零 `Math.random()`（L4）；确定性步进时序（K-052：触底拍时刻 = 玩法时序判据）。
 *  · 边界可达性先经闭式不等式验算再落断言（K-241）：`2501ms → missed=1`、
 *    `5100ms → missed=2`、`base=2.5` 由 5 次窗内 `beginPlaceBatch` 可达。
 */
import { describe, expect, it } from 'vitest';
import {
  advancePlaceScaleBase,
  AUDIO_CLIP_BGM,
  AUDIO_CLIP_COMBO_BREAK,
  AUDIO_CLIP_PLACE,
  AUDIO_CLIP_REJECT,
  AUDIO_HEARABLE_FLASH_HZ,
  AUDIO_MAX_PER_FRAME,
  AUDIO_PLACE_BATCH_MAX_BEATS,
  AUDIO_PLACE_BEAT_MIN_INTERVAL,
  AUDIO_PLACE_PENTATONIC_RATES,
  AUDIO_PLACE_SCALE_BASE_MAX,
  AUDIO_PLACE_SCALE_FALLBACK_STEP,
  AUDIO_PLACE_SCALE_LEAN,
  AUDIO_PLACE_SCALE_WINDOW_MS,
  AUDIO_REJECT_MIN_INTERVAL,
  AUDIO_TRAYFULL_MIN_INTERVAL,
  AUDIO_URGENT_BEAT_PERIOD,
  AUDIO_URGENT_MIN_INTERVAL,
  COMBO_WINDOW_S,
  NORMAL_AUDIO_CADENCE,
  placeCadenceForBatch,
  placeVolumeForRate,
  samplePentatonicRate,
} from '../src/config/tuning.js';
import { BEADS_AUDIO_VOICES } from '../src/config/audio-voices.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { createBeadsHarness, placeColor, simpleTestLevel, type Harness } from './helpers.js';

const FRAME = 1 / 60;
const FRAME_MS = FRAME * 1000;

/** 复刻生产 update 的两段调用（同 `flight-fx.test.ts` / `flow-audit-regressions.test.ts` 判例）。 */
function stepFx(fx: FeedbackFx, dt: number): void {
  fx.stepLandings(dt);
  fx.stepPresentation(dt, false);
}

/** 只读窥探 `FeedbackFx` 音阶批私有面（同 S8 判例：不为测试扩公开 API）。 */
function fxInternals(fx: FeedbackFx): {
  _placeScaleBase: number;
  _placeBatchAtMs: number;
  _activeBatchId: number;
  _batchOpenForGroup: boolean;
  _batchOpenForFlight: boolean;
} {
  return fx as unknown as ReturnType<typeof fxInternals>;
}

// ═════════════════════════ Scenario S1 · 调参表结构与纯函数

describe('S1 NORMAL_AUDIO_CADENCE 结构、8 档音域与 AV-04 调制纯函数', () => {
  it('调参表冻结且字段与 AUDIO_PLACE_* / AUDIO_HEARABLE_FLASH_HZ 同源（K-174：派生不二次登记）', () => {
    expect(Object.isFrozen(NORMAL_AUDIO_CADENCE)).toBe(true);
    expect(NORMAL_AUDIO_CADENCE.pentatonicRates).toBe(AUDIO_PLACE_PENTATONIC_RATES);
    expect(NORMAL_AUDIO_CADENCE.scaleWindowMs).toBe(AUDIO_PLACE_SCALE_WINDOW_MS);
    expect(NORMAL_AUDIO_CADENCE.scaleLeanStep).toBe(AUDIO_PLACE_SCALE_LEAN);
    expect(NORMAL_AUDIO_CADENCE.scaleBaseMax).toBe(AUDIO_PLACE_SCALE_BASE_MAX);
    expect(NORMAL_AUDIO_CADENCE.scaleFallbackStep).toBe(AUDIO_PLACE_SCALE_FALLBACK_STEP);
    expect(AUDIO_PLACE_SCALE_FALLBACK_STEP).toBe(1);
    expect(NORMAL_AUDIO_CADENCE.beatMinIntervalSec).toBe(AUDIO_PLACE_BEAT_MIN_INTERVAL);
    expect(NORMAL_AUDIO_CADENCE.batchMaxBeats).toBe(AUDIO_PLACE_BATCH_MAX_BEATS);
    expect(AUDIO_PLACE_BATCH_MAX_BEATS).toBe(5);
    expect(AUDIO_PLACE_BEAT_MIN_INTERVAL).toBe(0.060); // [WXG-T-1286 · v2.24] 60ms 地板
    expect(NORMAL_AUDIO_CADENCE.hearableFlashMaxHz).toBe(AUDIO_HEARABLE_FLASH_HZ);
    expect(NORMAL_AUDIO_CADENCE.silentTimeoutBreak).toBe(true);
  });

  it('倍频表 8 档（[WXG-T-1286 · v2.24] 拓宽音域）：冻结、首项 1.0、严格单调、尾档 1.682、顶部留 3 档爬升', () => {
    expect(Object.isFrozen(AUDIO_PLACE_PENTATONIC_RATES)).toBe(true);
    expect(AUDIO_PLACE_PENTATONIC_RATES).toHaveLength(8);
    expect(AUDIO_PLACE_PENTATONIC_RATES[0]).toBe(1.0);
    for (let i = 1; i < AUDIO_PLACE_PENTATONIC_RATES.length; i++) {
      expect(AUDIO_PLACE_PENTATONIC_RATES[i]!, `第 ${i} 档`).toBeGreaterThan(AUDIO_PLACE_PENTATONIC_RATES[i - 1]!);
    }
    expect(AUDIO_PLACE_PENTATONIC_RATES[7]).toBeLessThanOrEqual(1.682);
    expect([...AUDIO_PLACE_PENTATONIC_RATES]).toEqual([1.0, 1.059, 1.122, 1.26, 1.335, 1.498, 1.587, 1.682]);
    expect(AUDIO_PLACE_SCALE_BASE_MAX).toBe(4);
    expect(AUDIO_PLACE_PENTATONIC_RATES.length - 1 - AUDIO_PLACE_SCALE_BASE_MAX).toBe(3); // 顶部 3 档给批内爬升
  });

  it('samplePentatonicRate：越界钳位 / NaN 视作 0 / 空表兜底 / 半档插值（新表口径）', () => {
    expect(samplePentatonicRate(-3)).toBe(1.0);
    expect(samplePentatonicRate(99)).toBe(1.682);
    expect(samplePentatonicRate(Number.NaN)).toBe(1.0);
    expect(samplePentatonicRate(0, [])).toBe(1);
    expect(samplePentatonicRate(0.5)).toBeCloseTo((1.0 + 1.059) / 2, 10);
    expect(samplePentatonicRate(4)).toBe(1.335);
    expect(samplePentatonicRate(7)).toBe(1.682);
  });

  it('samplePentatonicRate：AV-04 rateMul 透传与非法值安全防御（恒等回退）', () => {
    expect(samplePentatonicRate(1, undefined, { rateMul: 2 })).toBeCloseTo(2.118, 10);
    expect(samplePentatonicRate(1, undefined, { rateMul: 0 })).toBe(1.059);
    expect(samplePentatonicRate(1, undefined, { rateMul: -1 })).toBe(1.059);
    expect(samplePentatonicRate(1, undefined, { rateMul: Number.NaN })).toBe(1.059);
    expect(samplePentatonicRate(1, undefined, { rateMul: Number.POSITIVE_INFINITY })).toBe(1.059);
    expect(samplePentatonicRate(1, undefined, {})).toBe(1.059);
    expect(samplePentatonicRate(1)).toBe(1.059);
  });

  it('placeVolumeForRate：正常衰减 / 越界与 NaN 确定性回退 / 1.682 钳位（零分配纯函数）', () => {
    expect(placeVolumeForRate(Number.NaN)).toBe(1.0);
    expect(placeVolumeForRate(-1)).toBe(1.0);
    expect(placeVolumeForRate(0)).toBe(1.0);
    expect(placeVolumeForRate(1)).toBe(1.0);
    expect(placeVolumeForRate(1.059)).toBeCloseTo(1 - 0.06 * (0.059 / 0.682), 10);
    expect(placeVolumeForRate(1.25)).toBeCloseTo(1 - 0.06 * ((1.25 - 1) / 0.682), 10);
    expect(placeVolumeForRate(1.498)).toBeCloseTo(1 - 0.06 * ((1.498 - 1) / 0.682), 10); // 线性段（未到钳位）
    expect(placeVolumeForRate(1.682)).toBeCloseTo(0.94, 10); // 精确边界 = 钳位
    expect(placeVolumeForRate(99)).toBe(0.94); // 钳位
    // 等响度减益单调不增（S3 判据；覆盖至 1.7 含钳位段）。
    for (let r = 1.0; r <= 1.7; r += 0.01) {
      expect(placeVolumeForRate(r + 0.01)).toBeLessThanOrEqual(placeVolumeForRate(r));
    }
  });

  it('advancePlaceScaleBase：首批/异常归 0、窗内 +半档封顶 4、精确 2500ms 算窗内、超窗阶梯回落', () => {
    expect(advancePlaceScaleBase(2.5, Number.POSITIVE_INFINITY)).toBe(0);
    expect(advancePlaceScaleBase(2.5, Number.NaN)).toBe(0);
    expect(advancePlaceScaleBase(2.5, -1)).toBe(0);
    expect(advancePlaceScaleBase(0, 0)).toBe(0.5);
    expect(advancePlaceScaleBase(3.5, 2500)).toBe(4); // 含精确边界 = 窗内
    expect(advancePlaceScaleBase(4, 100)).toBe(4); // 封顶不越 baseMax
    expect(advancePlaceScaleBase(6, 100)).toBe(4); // prevBase 越界先钳再推
    expect(advancePlaceScaleBase(2.5, 2501)).toBe(1.5); // 越 1 窗降 1 档
    expect(advancePlaceScaleBase(1.5, 5100)).toBe(0); // 越 2 窗归零（向下钳 0）
    expect(advancePlaceScaleBase(0.5, 3000)).toBe(0); // 闭式判例（spec §3.1）
  });
});

// ═════════════════════════ Scenario S2 · 批状态机（封顶 / 并发 / 阶梯 / 清零）

describe('S2 独立批次音阶状态机：封顶爬升、<200ms 并发双槽、阶梯静默回落、拒绝不误推', () => {
  it('连续 10 批窗内推进：基准封顶 4（interp=1.335），批内 4 颗飞行批发声恰 3 记（首 1.335 / 中 1.498 / 末拍强制 1.587，4 拍上限 + 48ms 地板）', () => {
    const beats: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => beats.push(rate) });
    for (let i = 0; i < 10; i++) {
      expect(fx.beginPlaceBatch(), `第 ${i + 1} 批`).toBeLessThanOrEqual(AUDIO_PLACE_SCALE_BASE_MAX);
    }
    expect(fxInternals(fx)._placeScaleBase).toBe(4);
    // 第 11 批（同帧仍窗内）⇒ 基准恒 4；4 颗托→盘飞行批（总跨度 120ms、错峰 40ms/颗）按
    // [WXG-T-1286 · v2.24] `placeCadenceForBatch(4)` = 4 拍上限 + 48ms 地板帧量化（16.67ms）
    // 口径 ⇒ 恰 3 记（首拍必响 + 地板放行中记 + 末拍强制放行），音阶严格递增（spec §6 S3）。
    fx.beginPlaceBatch();
    for (let i = 0; i < 4; i++) fx.pushTrayToBoard(0, 0, i, 1, i, 4);
    for (let f = 0; f < 20; f++) stepFx(fx, FRAME); // 帧步进推过末珠触底帧（333ms > 275ms）
    expect(beats, '4 颗飞行批 = 首 + 中 + 末拍强制 恰 3 记').toHaveLength(3);
    expect(beats[0]).toBeCloseTo(1.335, 6); // interp(4) = 首拍
    expect(beats[1]).toBeCloseTo(1.498, 6); // interp(5) = 48ms 地板放行中记（被抽稀拍不推进游标）
    expect(beats[2]).toBeCloseTo(1.587, 6); // interp(6) = 末拍强制放行
  });

  it('<200ms 并发两批：Batch 2 正确顺延 +0.5 并续窗，双槽游标互不污染（错时起批避开 70ms 地板）', () => {
    const fired: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => fired.push(rate) });
    // Batch 1（t=0）：首批断窗 ⇒ base=0。
    expect(fx.beginPlaceBatch()).toBe(0);
    fx.pushTrayToBoard(0, 0, 0, 1, 0, 2);
    fx.pushTrayToBoard(0, 0, 1, 1, 1, 2);
    stepFx(fx, 0.08); // t=80ms < 200ms ⇒ 旧 _groupLandFx 生命周期仍存活
    stepFx(fx, 0.05); // t=130ms（<200ms 仍窗内；且 B2 首拍与 B1 末拍隔 >70ms，不被地板抽稀）
    // Batch 2（t=130ms）：窗内 ⇒ 0 + 0.5 = 0.5，并续期 2.5s 窗。
    expect(fx.beginPlaceBatch()).toBeCloseTo(0.5, 6);
    expect(fxInternals(fx)._placeBatchAtMs).toBeCloseTo(130, 6);
    fx.pushTrayToBoard(0, 1, 0, 1, 0, 2);
    fx.pushTrayToBoard(0, 1, 1, 1, 1, 2);
    for (let f = 0; f < 20; f++) stepFx(fx, 0.02);
    // 单游标旧病灶：Batch 2 首拍会继承 Batch 1 已推进的游标（1.26）；双槽隔离后从各自 base 起步。
    expect(fired, '两批各 2 记触底拍').toHaveLength(4);
    expect(fired[0]).toBeCloseTo(1.0, 6); // B1 首 = interp(0)
    expect(fired[1]).toBeCloseTo(1.059, 6); // B1 末 = interp(1)
    expect(fired[2]).toBeCloseTo((1.0 + 1.059) / 2, 6); // B2 首 = interp(0.5)（⛔ 1.122 = 串游标）
    expect(fired[3]).toBeCloseTo((1.059 + 1.122) / 2, 6); // B2 末 = interp(1.5)
  });

  it('断窗阶梯：精确 2500ms 仍算窗内（2.5→3.0）；2501ms 降 1 档（2.5→1.5）；再 5100ms 归零', () => {
    // 可达性（K-241）：首批断窗归 0（`_placeBatchAtMs = -Infinity`），随后 5 次窗内推进 = 2.5。
    const ramp = (): FeedbackFx => {
      const fx = new FeedbackFx({ playing: true, placeBeat: () => {} });
      expect(fx.beginPlaceBatch()).toBe(0); // 首批
      for (let i = 1; i <= 5; i++) expect(fx.beginPlaceBatch(), `窗内第 ${i} 批`).toBeCloseTo(0.5 * i, 6);
      return fx;
    };
    // 案 A：从 2.5 停顿**精确** 2500ms ⇒ 含边界仍算窗内 ⇒ 3.0。
    const a = ramp();
    a.stepPresentation(2.5, false);
    expect(a.beginPlaceBatch()).toBeCloseTo(3.0, 6);
    // 案 B：从 2.5 停顿 2501ms（越 1 窗）⇒ 静默降 1 档 = 1.5；再 5100ms（越 2 窗）⇒ 钳 0。
    const b = ramp();
    b.stepPresentation(2.501, false);
    expect(b.beginPlaceBatch()).toBeCloseTo(1.5, 6);
    b.stepPresentation(5.1, false);
    expect(b.beginPlaceBatch()).toBe(0);
    expect(fxInternals(b)._placeScaleBase).toBe(0);
  });

  it('真实 BeadsGame：被拒落子不误推进音阶基准；resetForLevel() 彻底清零', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.cadence-reject',
    });
    const fx = (h.game as unknown as { _fx: FeedbackFx })._fx;
    const priv = fxInternals(fx);
    // 两批正常落子 ⇒ base = 0 → 0.5。
    const s1 = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(s1)).toBe(true);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(0.5);
    const s2 = h.game.giveTrayBead(2);
    expect(h.game.selectTraySlot(s2)).toBe(true);
    expect(h.game.tapGridCell(0, 1)).toBe(true); // (0,1) 底色 2 ⇒ 成功第二批
    expect(priv._placeScaleBase).toBeCloseTo(0.5, 6);
    const batchIdAfterPlaced = priv._activeBatchId;
    // 错色被拒 ⇒ rejected 分支 ⇒ ⛔ 不得开批。
    const s3 = h.game.giveTrayBead(3);
    expect(h.game.selectTraySlot(s3)).toBe(true);
    expect(h.game.tapGridCell(1, 1)).toBe(false); // (1,1) 底色 2、珠色 3 ⇒ mismatch 拒绝
    expect(priv._placeScaleBase, '被拒不误推进音阶基准').toBeCloseTo(0.5, 6);
    expect(priv._activeBatchId, '被拒不开批').toBe(batchIdAfterPlaced);
    // 换关彻底清零。
    fx.resetForLevel();
    expect(priv._placeScaleBase).toBe(0);
    expect(priv._placeBatchAtMs).toBe(Number.NEGATIVE_INFINITY);
    expect(priv._activeBatchId).toBe(0);
    expect(priv._batchOpenForGroup).toBe(false);
    expect(priv._batchOpenForFlight).toBe(false);
  });
});

// ═════════════════════════ Scenario S3 · 普通模式超时静默

describe('S3 普通模式 combo:break(timeout) 零声零震；错色与冲刺模式照旧', () => {
  interface Rig {
    h: Harness;
    clips: string[];
    haptics: string[];
  }
  function rig(saveKey: string): Rig {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
    const clips: string[] = [];
    const haptics: string[] = [];
    const sched = h.services.audio as unknown as {
      play: (id: string, o?: { rate?: number; minInterval?: number }) => void;
    };
    const orig = sched.play.bind(h.services.audio);
    sched.play = (id, o) => {
      clips.push(id);
      orig(id, o);
    };
    h.events.on('haptic:trigger', (p) => haptics.push((p as { kind: string }).kind));
    return { h, clips, haptics };
  }

  it('普通模式连放后停顿 > 5s ⇒ 总线仍广播 timeout，但零 sfx_combo_break、零 heavy 震动', () => {
    const r = rig('wxgame.beads.test.cadence-silent');
    const { h } = r;
    const slot = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(slot)).toBe(true);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(0.4); // 触底拍落定，隔离本批 sfx_place
    r.clips.length = 0;
    r.haptics.length = 0;
    h.advance(COMBO_WINDOW_S + 0.3); // 超窗 ⇒ timeout 断连
    expect(h.last<{ reason: string }>('combo:break')?.reason, '总线事件照常').toBe('timeout');
    expect(r.clips.filter((id) => id === AUDIO_CLIP_COMBO_BREAK), '普通模式 timeout 零音效').toHaveLength(0);
    expect(r.haptics.filter((k) => k === 'heavy'), '普通模式 timeout 零 heavy 震动').toHaveLength(0);
  });

  it('[WXG-T-1171 改判] 普通模式错色落子 ⇒ 零 sfx_combo_break，仅 sfx_reject + heavy 震动同帧并存', () => {
    const r = rig('wxgame.beads.test.cadence-wrong');
    const { h } = r;
    const s1 = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(s1)).toBe(true);
    expect(h.game.tapGridCell(0, 0)).toBe(true); // 活跃 streak
    h.advance(0.4);
    r.clips.length = 0;
    r.haptics.length = 0;
    // 显式错色：色 3 珠点 (0,1)（底色 2）⇒ rejected + combo:break(wrong)。
    const s2 = h.game.giveTrayBead(3);
    expect(h.game.selectTraySlot(s2)).toBe(true);
    expect(h.game.tapGridCell(0, 1)).toBe(false);
    expect(h.last<{ reason: string }>('combo:break')?.reason).toBe('wrong');
    // [WXG-T-1171 · AV-05] wrong 断连退出 sfx_combo_break 播放（事件与 heavy 触觉照常）。
    expect(r.clips, 'wrong 零 combo_break（WXG-T-1171）').not.toContain(AUDIO_CLIP_COMBO_BREAK);
    expect(r.clips, 'wrong 与 reject 同帧并存').toContain(AUDIO_CLIP_REJECT);
    expect(r.haptics, 'wrong 保留 heavy 震动').toContain('heavy');
  });

  it('[WXG-T-1171 改判] 冲刺模式 timeout ⇒ 照常 sfx_combo_break + heavy；wrong ⇒ 零 clip 但 heavy 照常', () => {
    const r = rig('wxgame.beads.test.cadence-sprint');
    const { h } = r;
    h.game.startSprint();
    // 冲刺 stage 图案自生成 ⇒ 目标格按盘面动态取（同 `sprint.test.ts` 判例）。
    const firstEmpty = (): { row: number; col: number } | null => {
      const g = h.game.grid;
      for (let row = 0; row < g.rows; row++) {
        for (let col = 0; col < g.cols; col++) {
          const cell = g.cell(row, col);
          if (cell && cell.state === 'empty' && g.isFillable(row, col)) return { row, col };
        }
      }
      return null;
    };
    const c0 = firstEmpty();
    expect(c0).not.toBeNull();
    expect(placeColor(h.game, h.game.grid.requiredColor(c0!.row, c0!.col), c0!.row, c0!.col)).toBe(true);
    h.advance(0.4);
    r.clips.length = 0;
    r.haptics.length = 0;
    h.advance(COMBO_WINDOW_S + 0.3); // sprint 超窗 timeout ⇒ ⛔ 不受普通模式静默门影响
    expect(h.last<{ reason: string }>('combo:break')?.reason).toBe('timeout');
    expect(r.clips, '冲刺 timeout 照常发声').toContain(AUDIO_CLIP_COMBO_BREAK);
    expect(r.haptics, '冲刺 timeout 照常 heavy').toContain('heavy');
    r.clips.length = 0;
    r.haptics.length = 0;
    const c1 = firstEmpty();
    expect(c1).not.toBeNull();
    const req = h.game.grid.requiredColor(c1!.row, c1!.col);
    const wrongColor = req === 2 ? 3 : 2;
    const s2 = h.game.giveTrayBead(wrongColor);
    expect(h.game.selectTraySlot(s2)).toBe(true);
    expect(h.game.tapGridCell(c1!.row, c1!.col)).toBe(false); // 错色 ⇒ wrong
    expect(h.last<{ reason: string }>('combo:break')?.reason).toBe('wrong');
    // [WXG-T-1171 · AV-05] wrong 静默门不限模式（冲刺同普通关：只剩 reject/视觉 + heavy）。
    expect(r.clips, '冲刺 wrong 零 combo_break（WXG-T-1171）').not.toContain(AUDIO_CLIP_COMBO_BREAK);
    expect(r.haptics).toContain('heavy');
  });
});

// ═════════════════════════ Scenario S4 · 听觉闪烁红线全周期机验

describe('S4 AUDIO_HEARABLE_FLASH_HZ ≤ 3 Hz 全周期红线、70ms 抽稀与 maxPerFrame', () => {
  it('红线常量镜像 §3.12；四大周期源换算密度均 ≤ 3 Hz', () => {
    expect(AUDIO_HEARABLE_FLASH_HZ).toBe(3);
    // 告急心跳：周期 = TIMER_TICK 1.0s ⇒ 1 Hz；限流地板 0.9s ⇒ ≤ 1.12 Hz。
    expect(1 / AUDIO_URGENT_BEAT_PERIOD).toBeLessThanOrEqual(AUDIO_HEARABLE_FLASH_HZ);
    expect(1 / AUDIO_URGENT_MIN_INTERVAL).toBeLessThanOrEqual(AUDIO_HEARABLE_FLASH_HZ);
    // 错误拒绝：0.5s ⇒ 2 Hz。
    expect(1 / AUDIO_REJECT_MIN_INTERVAL).toBeLessThanOrEqual(AUDIO_HEARABLE_FLASH_HZ);
    // 满槽防御：1.0s ⇒ 1 Hz。
    expect(1 / AUDIO_TRAYFULL_MIN_INTERVAL).toBeLessThanOrEqual(AUDIO_HEARABLE_FLASH_HZ);
  });

  it('BGM 合成回退轨：任意半开 [t, t+1000ms) 窗去重起音数 ≤ 3（含循环接缝）', () => {
    const voice = BEADS_AUDIO_VOICES[AUDIO_CLIP_BGM];
    expect(voice, 'BGM voice 表存在').toBeDefined();
    const notes = voice!.notes as readonly { startMs: number; durMs: number }[];
    expect(notes.length).toBeGreaterThan(0);
    // 循环乐句 = 24 拍 × (60000/72) ms（♩=72 · 4/4 · 6 小节，真源 audio-voices.ts）。
    const loopMs = Math.round(24 * (60_000 / 72));
    const onsets = [...new Set(notes.map((n) => n.startMs))].sort((a, b) => a - b);
    const ext = onsets.concat(onsets.map((o) => o + loopMs));
    for (const t of onsets) {
      let count = 0;
      for (const o of ext) if (o >= t && o < t + 1000) count++;
      expect(count, `起音窗 [${t}, ${t + 1000}) 去重起音数`).toBeLessThanOrEqual(AUDIO_HEARABLE_FLASH_HZ);
    }
  });

  it('真实 BeadsGame 8 颗批量落子：48ms 地板 + 4 拍上限（中批档 placeCadenceForBatch(8)，≥9 才进 42ms/5 拍大批）⇒ 总拍数 ∈ [2,4]、窗长 ≤250ms、单帧发声 ≤6', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [
        simpleTestLevel({
          cols: 12,
          rows: 12,
          pattern: Array.from({ length: 12 }, (_, r) => (r === 0 ? '1'.repeat(8) + '2'.repeat(4) : r % 2 === 1 ? '23'.repeat(6) : '32'.repeat(6))),
        }),
      ],
      saveKey: 'wxgame.beads.test.cadence-8beads',
    });
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (r === 0 && c < 8) continue; // 留空：色 1 连续 8 格
        const color = grid.requiredColor(r, c);
        if (color > 0) grid.fill(r, c, color);
      }
    }
    for (let i = 0; i < 8; i++) h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(0)).toBe(true);
    const calls: Array<{ id: string; frame: number }> = [];
    const sched = h.services.audio as unknown as { play: (id: string, o?: unknown) => void };
    const orig = sched.play.bind(h.services.audio);
    let frame = 0;
    sched.play = (id, o) => {
      calls.push({ id, frame });
      orig(id, o);
    };
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    for (let f = 0; f < 40; f++) {
      h.advance(FRAME);
      h.services.audio.flush(FRAME);
      frame += 1;
    }
    const place = calls.filter((c) => c.id === AUDIO_CLIP_PLACE);
    // ① 总拍数 ∈ [2, 4]（spec §3.3 v2.24 不变量：8 颗属**中批档** `placeCadenceForBatch(8)`
    //    = 4 拍上限 + 48ms 地板（`4 ≤ 8 < 9`，≥9 才进 42ms/5 拍大批）；
    //    首拍必响 + 末拍槽永留给 lastInBatch ⇒ 至少 2 记）。
    //    [T-Fix-03 · 一轮盲审 P2] 旧标题/断言误写「42ms + 5 拍上限」= 大批档口径串到中批。
    expect(place.length, '抽稀后总拍数 ∈ [2,4]').toBeGreaterThanOrEqual(2);
    expect(place.length, '抽稀后总拍数 ∈ [2,4]').toBeLessThanOrEqual(placeCadenceForBatch(8).maxBeats);
    // ② 相邻发声拍间隔 ≥ 48ms 地板的帧量化（3 帧 = 50.1ms ≥ 48ms）；
    //    末拍（lastInBatch）强制放行豁免地板（v2.24 spec §3.3：minInterval=0 精确卡末珠触底帧）。
    for (let i = 1; i < place.length; i++) {
      const isLast = i === place.length - 1;
      expect(place[i]!.frame - place[i - 1]!.frame, `第 ${i} 拍帧距 ≥3 帧（末拍豁免）`)
        .toBeGreaterThanOrEqual(isLast ? 1 : 3);
    }
    // ③ 批窗长 ≤ 250ms（中批 4 拍 × 48ms 帧量化后仍充裕）。
    expect((place[place.length - 1]!.frame - place[0]!.frame) * FRAME_MS, '触底拍窗长 ≤250ms').toBeLessThanOrEqual(250);
    // ④ 单帧全 clip 发声数 ≤ AUDIO_MAX_PER_FRAME（6）。
    const perFrame = new Map<number, number>();
    for (const c of calls) perFrame.set(c.frame, (perFrame.get(c.frame) ?? 0) + 1);
    for (const [f, n] of perFrame) expect(n, `第 ${f} 帧发声数 ≤ maxPerFrame`).toBeLessThanOrEqual(AUDIO_MAX_PER_FRAME);
  });
});
