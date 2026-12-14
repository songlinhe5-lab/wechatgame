/**
 * [WXG-T-1167 · TODO-AV-04] 珠面材质差异化微振动与音色微调可扩展表 —— 全量机验。
 *
 * 判据纪律（同 `audio-cadence.test.ts`）：
 *  · 每条断言对应 spec §6 的一处 WHEN/THEN（S1–S4）；
 *  · 端到端腿走真实 `BeadsGame` + `AudioScheduler`（装配手法同 `audio-cadence.test.ts`）；
 *  · ⛔ 零 `Math.random()`（L4）；确定性步进时序（K-052）；
 *  · 边界可达性先经闭式不等式验算再落断言（K-241）：`jelly` 顶档 `1.498×1.06=1.58788 ≤ 1.75`。
 */
import { describe, expect, it } from 'vitest';
import {
  applyMaterialAudioRate,
  applyMaterialVolume,
  BEAD_MATERIAL_FEEDBACK_TABLE,
  DEFAULT_BEAD_MATERIAL_FEEDBACK,
  MATERIAL_PLACE_RATE_MAX,
  MATERIAL_RATE_MIN,
  MATERIAL_VOLUME_MAX,
  MATERIAL_VOLUME_MIN,
  modulatePlaceByMaterial,
  resolveBeadMaterialFeedback,
  shouldVibrateOnPlaceBeat,
} from '../src/config/bead-material-feedback.js';
import {
  AUDIO_CLIP_PLACE,
  AUDIO_PLACE_PENTATONIC_RATES,
  FACET4_STYLE_ID,
  JELLY_STYLE_ID,
  MATTE_STYLE_ID,
  PEARL_STYLE_ID,
  placeVolumeForRate,
} from '../src/config/tuning.js';
import { applyMaterialVolume as clampVolume } from '../src/config/bead-material-feedback.js';
import { registeredStyleIds } from '../src/config/bead-styles/registry.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const FRAME = 1 / 60;

/** 真实 `BeadsGame` 批量落子腿：切到 `styleId` 后单点连放 6 颗，录制触底拍/发声 opts/触觉。 */
function batchRig(styleId: string, saveKey: string) {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [
      simpleTestLevel({
        cols: 12,
        rows: 12,
        pattern: Array.from({ length: 12 }, (_, r) =>
          r === 0 ? '1'.repeat(8) + '2'.repeat(4) : r % 2 === 1 ? '23'.repeat(6) : '32'.repeat(6),
        ),
      }),
    ],
    saveKey,
  });
  const game = h.game as unknown as {
    applySettingsAction(action: string): void;
    _settings: { values: { beadStyle: string } };
    _fx: { _host: { placeBeat?: (rate: number, vibrate: boolean, lastInBatch?: boolean, order?: number) => void } };
  };
  let guard = 0;
  while (game._settings.values.beadStyle !== styleId && guard++ < 8) game.applySettingsAction('cycle-bead-style');
  expect(game._settings.values.beadStyle, styleId).toBe(styleId);
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (r === 0 && c < 8) continue; // 留空：色 1 连续 8 格（连放目标带）
      const color = grid.requiredColor(r, c);
      if (color > 0) grid.fill(r, c, color);
    }
  }
  for (let i = 0; i < 6; i++) h.game.giveTrayBead(1);
  const places: Array<{ rate?: number; volume?: number }> = [];
  const haptics: string[] = [];
  const beats: Array<{ order: number; lastInBatch: boolean }> = [];
  const sched = h.services.audio as unknown as { play: (id: string, o?: { rate?: number; volume?: number }) => void };
  const orig = sched.play.bind(h.services.audio);
  let rec = false;
  sched.play = (id, o) => {
    if (rec && id === AUDIO_CLIP_PLACE) places.push(o ?? {});
    orig(id, o);
  };
  h.events.on('haptic:trigger', (p) => {
    if (rec) haptics.push((p as { kind: string }).kind);
  });
  // 白盒窥探生产宿主 `placeBeat`（同 `audio-cadence.test.ts` fxInternals 判例：不为测试扩公开 API）。
  const host = game._fx._host;
  const origBeat = host.placeBeat!;
  host.placeBeat = (rate, vibrate, lastInBatch, order) => {
    if (rec) beats.push({ order: order ?? 0, lastInBatch: lastInBatch === true });
    origBeat.call(host, rate, vibrate, lastInBatch, order);
  };
  expect(h.game.selectTraySlot(0)).toBe(true);
  expect(h.game.tapGridCell(0, 0)).toBe(true); // 单点 ⇒ 智能连放 6 颗（TODO-FLOW-05）
  rec = true; // 落子帧后的触底拍才是本腿判据面（帧 0 声/震已被批量抑制门清零）
  for (let f = 0; f < 40; f++) {
    h.advance(FRAME);
    h.services.audio.flush(FRAME);
  }
  return { h, places, haptics, beats };
}

/** 触觉预期序列 = 逐拍走 `shouldVibrateOnPlaceBeat`（与生产宿主同一纯函数，非复制真源）。 */
function expectedHaptics(
  beats: readonly { order: number; lastInBatch: boolean }[],
  id: string,
): string[] {
  const profile = BEAD_MATERIAL_FEEDBACK_TABLE[id]!;
  const out: string[] = [];
  for (const b of beats) {
    const k = shouldVibrateOnPlaceBeat(b.order, b.lastInBatch, profile);
    if (k !== null) out.push(k);
  }
  return out;
}

// ═════════════════════════ Scenario S1 · 材质表完整性、深冻结、安全防线与纯数据可扩展性

describe('S1 材质表完整性、深冻结、安全防线与纯数据可扩展性', () => {
  it('① 表覆盖 `registeredStyleIds()` 全 4 款正式珠面，表体与嵌套配置全 `Object.isFrozen`', () => {
    const ids = registeredStyleIds();
    expect(ids).toContain(FACET4_STYLE_ID);
    expect(ids).toContain(MATTE_STYLE_ID);
    expect(ids).toContain(JELLY_STYLE_ID);
    expect(ids).toContain(PEARL_STYLE_ID);
    expect(Object.isFrozen(BEAD_MATERIAL_FEEDBACK_TABLE)).toBe(true);
    for (const id of [FACET4_STYLE_ID, MATTE_STYLE_ID, JELLY_STYLE_ID, PEARL_STYLE_ID]) {
      const profile = BEAD_MATERIAL_FEEDBACK_TABLE[id];
      expect(profile, id).toBeDefined();
      expect(Object.isFrozen(profile), `${id} profile`).toBe(true);
      expect(Object.isFrozen(profile!.place), `${id}.place`).toBe(true);
      expect(Object.isFrozen(profile!.select), `${id}.select`).toBe(true);
    }
  });

  it('② `facet-4` 逐字段等于现网恒等基准（rateMul=1, volumeMul=1, stride=2, light/light）', () => {
    const facet4 = BEAD_MATERIAL_FEEDBACK_TABLE[FACET4_STYLE_ID]!;
    expect(facet4.place.rateMul).toBe(1);
    expect(facet4.place.volumeMul).toBe(1);
    expect(facet4.select.rateMul).toBe(1);
    expect(facet4.select.volumeMul).toBe(1);
    expect(facet4.placeHaptic).toBe('light');
    expect(facet4.lastBeatHaptic).toBe('light');
    expect(facet4.hapticBeatStride).toBe(2);
    expect(DEFAULT_BEAD_MATERIAL_FEEDBACK).toBe(facet4);
  });

  it('③ 全表 `place.rateMul × max(AUDIO_PLACE_PENTATONIC_RATES) ∈ [0.75, 1.75]`、`volumeMul ∈ [0.5, 1.0]`、WeChat 安全触觉', () => {
    const maxRate = AUDIO_PLACE_PENTATONIC_RATES[AUDIO_PLACE_PENTATONIC_RATES.length - 1]!;
    for (const id of [FACET4_STYLE_ID, MATTE_STYLE_ID, JELLY_STYLE_ID, PEARL_STYLE_ID]) {
      const p = BEAD_MATERIAL_FEEDBACK_TABLE[id]!;
      const peak = p.place.rateMul * maxRate;
      expect(peak, `${id} 顶档倍频`).toBeGreaterThanOrEqual(MATERIAL_RATE_MIN);
      expect(peak, `${id} 顶档倍频`).toBeLessThanOrEqual(MATERIAL_PLACE_RATE_MAX);
      expect(p.place.volumeMul, `${id} 音量倍率`).toBeGreaterThanOrEqual(MATERIAL_VOLUME_MIN);
      expect(p.place.volumeMul, `${id} 音量倍率`).toBeLessThanOrEqual(MATERIAL_VOLUME_MAX);
      expect(p.select.volumeMul, `${id} 选珠音量`).toBeGreaterThanOrEqual(MATERIAL_VOLUME_MIN);
      expect(p.select.volumeMul, `${id} 选珠音量`).toBeLessThanOrEqual(MATERIAL_VOLUME_MAX);
      for (const h of [p.placeHaptic, p.lastBeatHaptic]) {
        expect(h === 'light' || h === 'medium' || h === null, `${id} 触觉 ∈ light|medium|null`).toBe(true);
      }
      expect(Number.isInteger(p.hapticBeatStride), `${id} 步幅整数`).toBe(true);
      expect(p.hapticBeatStride, `${id} 步幅 ≥1`).toBeGreaterThanOrEqual(1);
    }
    expect(MATERIAL_PLACE_RATE_MAX).toBe(1.85);
    // jelly 顶档闭式验算（K-241）：1.682 × 1.06 = 1.78292 ≤ 1.85。
    const jellyPeak = BEAD_MATERIAL_FEEDBACK_TABLE[JELLY_STYLE_ID]!.place.rateMul * maxRate;
    expect(jellyPeak).toBeCloseTo(1.78292, 4);
  });

  it('④ 未知 id / 空串 / 池外旧 id / 原型链键全回落 `DEFAULT_BEAD_MATERIAL_FEEDBACK`', () => {
    expect(resolveBeadMaterialFeedback()).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback('')).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback('lineart-18')).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback('wood')).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback('toString')).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback('__proto__')).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback('constructor')).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
    expect(resolveBeadMaterialFeedback(undefined)).toBe(DEFAULT_BEAD_MATERIAL_FEEDBACK);
  });

  it('⑤ 传入自定义扩展表（含 `wood`）零改代码即命中', () => {
    const custom = {
      ...BEAD_MATERIAL_FEEDBACK_TABLE,
      wood: {
        id: 'wood',
        place: { rateMul: 0.9, volumeMul: 0.85 },
        select: { rateMul: 0.92, volumeMul: 0.88 },
        placeHaptic: 'medium' as const,
        lastBeatHaptic: 'medium' as const,
        hapticBeatStride: 2,
      },
    };
    const wood = resolveBeadMaterialFeedback('wood', custom);
    expect(wood.id).toBe('wood');
    expect(wood.place.rateMul).toBe(0.9);
    expect(wood.placeHaptic).toBe('medium');
  });

  it('⑥ `applyMaterialAudioRate` / `applyMaterialVolume` / `shouldVibrateOnPlaceBeat` 妥善防御异常输入', () => {
    // applyMaterialAudioRate：异常 baseRate 回恒等 1。
    expect(applyMaterialAudioRate(Number.NaN, 1.5)).toBe(1);
    expect(applyMaterialAudioRate(0, 1.5)).toBe(1);
    expect(applyMaterialAudioRate(-1, 1.5)).toBe(1);
    expect(applyMaterialAudioRate(Number.POSITIVE_INFINITY, 1.5)).toBe(1);
    // 异常 rateMul 回 baseRate（钳至合法区间）。
    expect(applyMaterialAudioRate(1.5, Number.NaN)).toBe(1.5);
    expect(applyMaterialAudioRate(1.5, 0)).toBe(1.5);
    expect(applyMaterialAudioRate(1.5, -1)).toBe(1.5);
    // 正常路径：钳位生效。
    expect(applyMaterialAudioRate(1, 2.5)).toBe(1.85); // 超上限钳 1.85（[WXG-T-1286 · v2.24]）
    expect(applyMaterialAudioRate(1, 0.5)).toBe(0.75); // 低下限钳 0.75
    expect(applyMaterialAudioRate(1, 1.5)).toBeCloseTo(1.5, 10);
    // applyMaterialVolume：异常输入回恒等 1。
    expect(applyMaterialVolume(Number.NaN)).toBe(1);
    expect(applyMaterialVolume(0)).toBe(1);
    expect(applyMaterialVolume(-1)).toBe(1);
    expect(applyMaterialVolume(Number.POSITIVE_INFINITY)).toBe(1);
    // 正常路径：钳位生效。
    expect(applyMaterialVolume(0.3)).toBe(0.5);
    expect(applyMaterialVolume(1.5)).toBe(1.0);
    expect(applyMaterialVolume(0.8)).toBe(0.8);
    // shouldVibrateOnPlaceBeat：末拍走 lastBeatHaptic。
    const facet4 = DEFAULT_BEAD_MATERIAL_FEEDBACK;
    expect(shouldVibrateOnPlaceBeat(0, true, facet4)).toBe('light');
    expect(shouldVibrateOnPlaceBeat(1, true, facet4)).toBe('light');
    // 过程拍按 stride 稀疏（facet-4 stride=2）。
    expect(shouldVibrateOnPlaceBeat(0, false, facet4)).toBe('light');
    expect(shouldVibrateOnPlaceBeat(1, false, facet4)).toBeNull();
    expect(shouldVibrateOnPlaceBeat(2, false, facet4)).toBe('light');
    expect(shouldVibrateOnPlaceBeat(3, false, facet4)).toBeNull();
    // matte stride=3。
    const matte = BEAD_MATERIAL_FEEDBACK_TABLE[MATTE_STYLE_ID]!;
    expect(shouldVibrateOnPlaceBeat(0, false, matte)).toBe('light');
    expect(shouldVibrateOnPlaceBeat(1, false, matte)).toBeNull();
    expect(shouldVibrateOnPlaceBeat(2, false, matte)).toBeNull();
    expect(shouldVibrateOnPlaceBeat(3, false, matte)).toBe('light');
    // jelly stride=1（每拍都震）。
    const jelly = BEAD_MATERIAL_FEEDBACK_TABLE[JELLY_STYLE_ID]!;
    expect(shouldVibrateOnPlaceBeat(0, false, jelly)).toBe('light');
    expect(shouldVibrateOnPlaceBeat(1, false, jelly)).toBe('light');
    expect(shouldVibrateOnPlaceBeat(2, false, jelly)).toBe('light');
    // pearl 末拍 medium。
    const pearl = BEAD_MATERIAL_FEEDBACK_TABLE[PEARL_STYLE_ID]!;
    expect(shouldVibrateOnPlaceBeat(0, true, pearl)).toBe('medium');
    expect(shouldVibrateOnPlaceBeat(1, true, pearl)).toBe('medium');
    // 非法 stride 回落 2。
    const bad = { ...facet4, hapticBeatStride: 0 };
    expect(shouldVibrateOnPlaceBeat(1, false, bad)).toBeNull();
    expect(shouldVibrateOnPlaceBeat(2, false, bad)).toBe('light');
  });

  it('modulatePlaceByMaterial：AV-03 预留调制器接线落点（基准倍频不参与查表）', () => {
    const mod = modulatePlaceByMaterial(1.5, JELLY_STYLE_ID);
    expect(mod.rateMul).toBe(1.06);
    expect(mod.volumeMul).toBe(0.96);
    const unknown = modulatePlaceByMaterial(1.5, 'unknown');
    expect(unknown.rateMul).toBe(1);
    expect(unknown.volumeMul).toBe(1);
  });
});

// ═════════════════════════ Scenario S2 · effects-dispatch 物理接触双音调制与非目标音效隔离

describe('S2 effects-dispatch 物理接触双音调制与非目标音效隔离', () => {
  it('① 4 款材质下 `bead:placed`（非批量）/ `tray:selected` / `board:selected` 透传准确 `rate` + `volume`', () => {
    // 此腿在 `effects-dispatch.test.ts` 扩充（SubTask 3.2）；本文件只钉住调制纯函数。
    const jelly = BEAD_MATERIAL_FEEDBACK_TABLE[JELLY_STYLE_ID]!;
    expect(applyMaterialAudioRate(1, jelly.place.rateMul)).toBeCloseTo(1.06, 10);
    expect(applyMaterialVolume(jelly.place.volumeMul)).toBeCloseTo(0.96, 10);
    const pearl = BEAD_MATERIAL_FEEDBACK_TABLE[PEARL_STYLE_ID]!;
    expect(applyMaterialAudioRate(1, pearl.select.rateMul)).toBeCloseTo(1.03, 10);
    expect(applyMaterialVolume(pearl.select.volumeMul)).toBeCloseTo(0.98, 10);
  });

  // ② 其余 9 clip 零调制、③ hapticKindForMaterial 委托、④ 未传 getMaterialId 恒等
  // ⇒ 由 `effects-dispatch.test.ts` 的 [WXG-T-1167] 扩充腿真实覆盖（SubTask 3.2）。
});

// ═════════════════════════ Scenario S3 · 端到端真实 BeadsGame 运行时切换材质即时生效

describe('S3 端到端真实 BeadsGame 运行时切换材质即时生效', () => {
  it('① 同局内切换 `beadStyle` 后下一拍立即生效（零需重开关卡）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.material-switch',
    });
    const game = h.game as unknown as { _settings: { values: { beadStyle: string } } };
    expect(game._settings.values.beadStyle).toBe(FACET4_STYLE_ID);
    // 切换至 matte。
    h.game.applySettingsAction('cycle-bead-style');
    while (game._settings.values.beadStyle !== MATTE_STYLE_ID) h.game.applySettingsAction('cycle-bead-style');
    expect(game._settings.values.beadStyle).toBe(MATTE_STYLE_ID);
    // 下一拍立即生效：`resolveBeadMaterialFeedback` 读实时 `beadStyle`（无缓存）。
    const profile = resolveBeadMaterialFeedback(game._settings.values.beadStyle);
    expect(profile.id).toBe(MATTE_STYLE_ID);
    expect(profile.place.rateMul).toBe(0.94);
  });

  it('② 批量落子首拍 `rate` 严格满足 `matte < facet-4 < pearl < jelly`', () => {
    const rates = [MATTE_STYLE_ID, FACET4_STYLE_ID, PEARL_STYLE_ID, JELLY_STYLE_ID].map((id) => {
      const profile = resolveBeadMaterialFeedback(id);
      return applyMaterialAudioRate(1, profile.place.rateMul);
    });
    for (let i = 1; i < rates.length; i++) {
      expect(rates[i]!, `${i} > ${i - 1}`).toBeGreaterThan(rates[i - 1]!);
    }
  });

  it('③④ 真实批量落子：`volume` 实传 scheduler、首拍倍频序 `matte < facet-4 < pearl < jelly`、触觉序列 = 材质步幅、`pearl` 末拍 `medium`', () => {
    const facet = batchRig(FACET4_STYLE_ID, 'wxgame.beads.test.mat-facet');
    const matte = batchRig(MATTE_STYLE_ID, 'wxgame.beads.test.mat-matte');
    const jelly = batchRig(JELLY_STYLE_ID, 'wxgame.beads.test.mat-jelly');
    const pearl = batchRig(PEARL_STYLE_ID, 'wxgame.beads.test.mat-pearl');
    for (const [id, r] of [
      [FACET4_STYLE_ID, facet],
      [MATTE_STYLE_ID, matte],
      [JELLY_STYLE_ID, jelly],
      [PEARL_STYLE_ID, pearl],
    ] as const) {
      expect(r.beats.length, `${id} 触底拍 = 3（48ms 地板 + 4 拍上限帧量化后：首 + 地板放行中记 + 末拍强制）`).toBe(3);
      expect(r.places.length, `${id} 每拍恰一次 sfx_place`).toBe(r.beats.length);
      expect(r.beats[r.beats.length - 1]!.lastInBatch, `${id} 末拍旗`).toBe(true);
      // 首拍 = 首批 base 0 ⇒ rate = 1.0 × place.rateMul（钳位内）。
      expect(r.beats[0]!.order, `${id} 首拍 order 0`).toBe(0);
    }
    // volume 实传（S3②）：volume = applyMaterialVolume(volumeMul × placeVolumeForRate(rate))，
    // 逐拍按记录 rate 用同一对生产纯函数复算（非复制真源）。
    for (const [id, r] of [
      [FACET4_STYLE_ID, facet],
      [MATTE_STYLE_ID, matte],
      [JELLY_STYLE_ID, jelly],
      [PEARL_STYLE_ID, pearl],
    ] as const) {
      const volMul = BEAD_MATERIAL_FEEDBACK_TABLE[id]!.place.volumeMul;
      for (const p of r.places) {
        expect(p.volume, `${id} volume@rate=${p.rate}`).toBe(clampVolume(volMul * placeVolumeForRate(p.rate!)));
      }
    }
    // 首拍倍频严格序（base 同为 0 ⇒ 材质倍率直接可比）。
    expect(matte.places[0]!.rate!).toBeCloseTo(0.94, 6);
    expect(facet.places[0]!.rate!).toBeCloseTo(1.0, 6);
    expect(pearl.places[0]!.rate!).toBeCloseTo(1.02, 6);
    expect(jelly.places[0]!.rate!).toBeCloseTo(1.06, 6);
    // 触觉序列 = 材质步幅判定（S3③）；jelly stride=1 ⇒ 每拍皆震。
    expect(facet.haptics).toEqual(expectedHaptics(facet.beats, FACET4_STYLE_ID));
    expect(matte.haptics).toEqual(expectedHaptics(matte.beats, MATTE_STYLE_ID));
    expect(jelly.haptics).toEqual(expectedHaptics(jelly.beats, JELLY_STYLE_ID));
    expect(jelly.haptics.length, 'jelly stride=1 ⇒ 触觉数 = 拍数').toBe(jelly.beats.length);
    expect(matte.haptics.length, 'matte stride=3 ⇒ 触觉稀疏').toBeLessThanOrEqual(facet.haptics.length + 1);
    // pearl：末拍 medium 恰 1 枚且收尾，过程拍全 light。
    expect(pearl.haptics.filter((k) => k === 'medium'), 'pearl 仅末拍 medium').toEqual(['medium']);
    expect(pearl.haptics[pearl.haptics.length - 1]).toBe('medium');
  });

  it('④b 同局实时切换：facet-4 批后切 jelly，下一批 volume 即 0.96（零重开）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [
        simpleTestLevel({
          cols: 12,
          rows: 12,
          pattern: Array.from({ length: 12 }, (_, r) =>
            r === 0 ? '1'.repeat(10) + '2'.repeat(2) : r % 2 === 1 ? '23'.repeat(6) : '32'.repeat(6),
          ),
        }),
      ],
      saveKey: 'wxgame.beads.test.mat-live',
    });
    const game = h.game as unknown as {
      applySettingsAction(action: string): void;
      _settings: { values: { beadStyle: string } };
    };
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (r === 0 && c < 10) continue;
        const color = grid.requiredColor(r, c);
        if (color > 0) grid.fill(r, c, color);
      }
    }
    const places: Array<{ rate?: number; volume?: number }> = [];
    const sched = h.services.audio as unknown as { play: (id: string, o?: { volume?: number }) => void };
    const orig = sched.play.bind(h.services.audio);
    let rec = false;
    sched.play = (id, o) => {
      if (rec && id === AUDIO_CLIP_PLACE) places.push(o ?? {});
      orig(id, o);
    };
    for (let i = 0; i < 4; i++) h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(0)).toBe(true);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    rec = true;
    for (let f = 0; f < 30; f++) {
      h.advance(FRAME);
      h.services.audio.flush(FRAME);
    }
    expect(places.length).toBeGreaterThanOrEqual(1);
    expect(places.every((p) => p.volume === clampVolume(placeVolumeForRate(p.rate!)))).toBe(true); // facet-4 volumeMul=1
    places.length = 0;
    // 同局切到 jelly（注册序第 3 档 ⇒ 两次循环）。
    game.applySettingsAction('cycle-bead-style');
    game.applySettingsAction('cycle-bead-style');
    expect(game._settings.values.beadStyle).toBe(JELLY_STYLE_ID);
    for (let i = 0; i < 4; i++) h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(0)).toBe(true);
    expect(h.game.tapGridCell(0, 4)).toBe(true);
    for (let f = 0; f < 30; f++) {
      h.advance(FRAME);
      h.services.audio.flush(FRAME);
    }
    expect(places.length, '第二批仍发声').toBeGreaterThanOrEqual(1);
    const jellyVolMul = BEAD_MATERIAL_FEEDBACK_TABLE[JELLY_STYLE_ID]!.place.volumeMul;
    expect(
      places.every((p) => p.volume === clampVolume(jellyVolMul * placeVolumeForRate(p.rate!))),
      '下一拍即 jelly 音量',
    ).toBe(true);
  });

  it('⑤ `sfxMuted = true` 零声；材质触觉意图恒在 WeChat 安全子集（`vibrateOn=false` 零震闸门在 shell 层，由 `ux04-stress-probe.test.ts` 既有腿守）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.material-mute',
    });
    const clips: string[] = [];
    const haptics: string[] = [];
    const sched = h.services.audio as unknown as { play: (id: string, o?: unknown) => void };
    const orig = sched.play.bind(h.services.audio);
    sched.play = (id, o) => {
      clips.push(id);
      orig(id, o);
    };
    h.events.on('haptic:trigger', (p) => haptics.push((p as { kind: string }).kind));
    // 静音：零声（`GameSettings.sfx` 请求门，材质调制不得绕过）。
    h.game.applySettingsAction('toggle-sfx');
    const slot = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(slot)).toBe(true);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(0.4);
    expect(clips.filter((id) => id === AUDIO_CLIP_PLACE), 'sfxMuted ⇒ 零落子声').toHaveLength(0);
    // 恢复声后切 pearl 批量：触觉意图仍恒在 light|medium 安全子集。
    h.game.applySettingsAction('toggle-sfx');
    const game = h.game as unknown as { applySettingsAction(a: string): void; _settings: { values: { beadStyle: string } } };
    let guard = 0;
    while (game._settings.values.beadStyle !== PEARL_STYLE_ID && guard++ < 8) game.applySettingsAction('cycle-bead-style');
    haptics.length = 0;
    const slot2 = h.game.giveTrayBead(h.game.grid.requiredColor(0, 1));
    expect(h.game.selectTraySlot(slot2)).toBe(true);
    expect(h.game.tapGridCell(0, 1)).toBe(true);
    h.advance(0.4);
    for (const k of haptics) expect(k === 'light' || k === 'medium', `触觉 ${k} 越界`).toBe(true);
  });
});

// ═════════════════════════ Scenario S4 · 默认档零回归、框架镜像与视觉封箱

describe('S4 默认档零回归（facet-4 恒等 ⇒ 逐字等价现网节拍）', () => {
  it('facet-4 触觉判定逐拍等价旧 `vibrate` 公式；倍频/音量恒等透传', () => {
    const p = BEAD_MATERIAL_FEEDBACK_TABLE[FACET4_STYLE_ID]!;
    for (let order = 0; order < 8; order++) {
      for (const last of [false, true]) {
        const legacyVibrate = order === 0 || order % 2 === 0 || last; // 现网 `_fireFlightBeatAt` 公式
        expect(shouldVibrateOnPlaceBeat(order, last, p) !== null, `order=${order} last=${last}`).toBe(legacyVibrate);
      }
    }
    expect(applyMaterialAudioRate(2.245, p.place.rateMul)).toBe(MATERIAL_PLACE_RATE_MAX); // 超上限钳 1.75（[WXG-T-1194]）
    expect(applyMaterialVolume(p.place.volumeMul)).toBe(1);
  });
  // S4 其余腿（既有 9 个测试文件零改夹具全绿 + 静态门禁 + 镜像）由 SubTask 3.2/4.1 验证命令守。
});
