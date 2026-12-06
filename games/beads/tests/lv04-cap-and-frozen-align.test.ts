/**
 * `WXG-T-1184 / TODO-LV-04 先行收敛批` 专项守卫（spec §6 S1–S3）：
 * ① 五个冻结常量三方对齐读数（§3 v2.13 ↔ 本落码）；
 * ② 全库 207 关在 `LEVEL_TIME_MAX = 1200` 结构硬顶下零越界 + 越界拒收；
 * ③ 定价/回放边界函数精准上钳（正常 + 边界 + 异常入参兜底）。
 * ⛔ 不改任何既有断言，只新增本件。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  LEVEL_TIME_MAX,
  LEVEL_TIME_MIN,
  REPLAY_SEEK_MAX_MS,
  SEC_PER_STEP,
  SEC_PER_TAP_BY_TIER,
  MIN_SEC_PER_BEAD_BY_TIER,
  STAR_TIER_K,
  levelTimeFor,
} from '../src/config/tuning.js';
import { LEVELS, validateBeadsLevel } from '../src/config/levels.js';
import {
  measuredLevelTime,
  measuredLevelTimeByTaps,
  measuredLevelTimeByFlow,
} from '../src/game/level-import.js';
import { simpleTestLevel } from './helpers.js';

const SINGLES_DIR = fileURLToPath(new URL('../design/levels/singles/', import.meta.url));

describe('S1 · v2.13 冻结常量落码读数（K-190 三件套之落码半边）', () => {
  it('LEVEL_TIME_MAX = 1200（原 2500 开发档已收敛）', () => {
    expect(LEVEL_TIME_MAX).toBe(1200);
    expect(LEVEL_TIME_MIN).toBe(30); // 严格不变量（spec §3）
  });

  it('REPLAY_SEEK_MAX_MS = LEVEL_TIME_MAX × 1000 = 1200000（派生同源）', () => {
    expect(REPLAY_SEEK_MAX_MS).toBe(1200000);
    expect(REPLAY_SEEK_MAX_MS).toBe(LEVEL_TIME_MAX * 1000);
  });

  it('定价三组追平 47e102eb 落码值（§3.5/§3.7 v2.13 已回写）', () => {
    expect([...STAR_TIER_K]).toEqual([1.0, 0.8, 0.6]);
    expect([...SEC_PER_TAP_BY_TIER]).toEqual([0.95, 1.0, 1.18, 1.23]);
    expect([...MIN_SEC_PER_BEAD_BY_TIER]).toEqual([0.62, 0.67, 0.74, 1.02]);
    expect(SEC_PER_STEP).toBe(3.0); // 严格不变量
  });
});

describe('S2 · 全库 207 关零越界 + 校验器越界拒收', () => {
  it('LEVELS 全量 time ∈ [LEVEL_TIME_MIN, 1200]', () => {
    expect(LEVELS.length).toBe(207);
    for (const level of LEVELS) {
      expect(level.time, `L${level.id} time ${level.time}`).toBeGreaterThanOrEqual(LEVEL_TIME_MIN);
      expect(level.time, `L${level.id} time ${level.time}`).toBeLessThanOrEqual(1200);
    }
  });

  it('raw JSON 规模闸：pricing.steps × SEC_PER_STEP ≤ 1200（结构硬顶下不空转）', () => {
    const files = readdirSync(SINGLES_DIR).filter((f) => /^L\d+\.json$/.test(f));
    expect(files.length).toBe(207);
    for (const f of files) {
      const raw = JSON.parse(readFileSync(SINGLES_DIR + f, 'utf8')) as {
        time: number;
        pricing?: { steps?: number };
      };
      expect(raw.time, `${f} time`).toBeLessThanOrEqual(1200);
      if (typeof raw.pricing?.steps === 'number') {
        expect(raw.pricing.steps * SEC_PER_STEP, `${f} 规模闸`).toBeLessThanOrEqual(1200);
      }
    }
  });

  it('validateBeadsLevel：time = 1200 放行；1201 确定性拒收（含区间报错）', () => {
    expect(validateBeadsLevel(simpleTestLevel({ time: 1200 })).length).toBe(0);
    const errs = validateBeadsLevel(simpleTestLevel({ time: 1201 }));
    expect(errs.some((e) => e.includes('time 1201 outside [30, 1200]'))).toBe(true);
  });
});

describe('S3 · 定价与回放边界函数精准上钳', () => {
  it('measuredLevelTime(1000) ⇒ ceil(3000÷0.8)=3750 → 钳 1200（clamped）', () => {
    const r = measuredLevelTime(1000);
    expect(r.time).toBe(1200);
    expect(r.clamped).toBe(true);
  });

  it('measuredLevelTimeByTaps(2000, 3) ⇒ ceil(2460÷0.8)=3075 → 钳 1200（clamped）', () => {
    const r = measuredLevelTimeByTaps(2000, 3);
    expect(r.time).toBe(1200);
    expect(r.clamped).toBe(true);
  });

  it('levelTimeFor(30) ⇒ 30×45=1350 → 钳 1200', () => {
    expect(levelTimeFor(30)).toBe(1200);
  });

  it('measuredLevelTimeByFlow 极大输入 ⇒ time 钳 1200 且 clamped', () => {
    const r = measuredLevelTimeByFlow({ taps: 100000, steps12: 100000, tier: 3, base: 1024, cEff: 10 });
    expect(r.time).toBe(1200);
    expect(r.clamped).toBe(true);
  });

  it('异常入参安全兜底：负值/NaN 不抛错、读数有限', () => {
    for (const bad of [Number.NaN, -1, -Infinity]) {
      expect(Number.isFinite(measuredLevelTime(bad).time)).toBe(true);
      expect(Number.isFinite(measuredLevelTimeByTaps(bad, 0).time)).toBe(true);
      expect(Number.isFinite(levelTimeFor(bad))).toBe(true);
    }
    expect(
      Number.isFinite(measuredLevelTimeByFlow({ taps: Number.NaN, steps12: -5, tier: 99, base: -1, cEff: 0 }).time),
    ).toBe(true);
  });
});
