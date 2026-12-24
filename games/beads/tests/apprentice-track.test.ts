/**
 * `[WXG-T-1351 · spec §2.1 / §6-1]` 学徒成长轨（0→4 阶、交棒边界、老档不降阶、S12 定心印）。
 * 纯函数，零引擎 / 存档 / 随机数依赖。
 */
import { describe, it, expect } from 'vitest';
import {
  apprenticeFlowModifiers,
  isS12HandedOff,
  resolveApprenticeRank,
  type ApprenticeFacts,
  type ApprenticeRank,
} from '../src/systems/apprentice-track.js';
import {
  DEFAULT_RUN_FLOW_MODIFIERS,
  resolveRunFlowModifiers,
  TIER0_FLOW_MODIFIERS,
} from '../src/systems/flow-modifiers.js';

const BASE: ApprenticeFacts = {
  clearedCount: 0,
  firstThreeArcsStars: 0,
  bestNormalComboStreak: 0,
  clearedArc0Boss: false,
  clearedArc1Boss: false,
  clearedArc2Boss: false,
};

function facts(patch: Partial<ApprenticeFacts> = {}): ApprenticeFacts {
  return { ...BASE, ...patch };
}

describe('[WXG-T-1351 · spec §6-1] resolveApprenticeRank 0→4 阶门槛', () => {
  it('0 阶（进场默认）：无门槛命中且未交棒 / 未提前毕业', () => {
    const t = resolveApprenticeRank(facts());
    expect(t).toEqual({
      rank: 0,
      previousRank: 0,
      promoted: false,
      s12HandedOff: false,
      earlyGraduated: false,
    });
    expect(isS12HandedOff(facts())).toBe(false);
  });

  it('1 阶：通 L01（clearedCount >= 1）；4 关仍 1 阶', () => {
    expect(resolveApprenticeRank(facts({ clearedCount: 1 })).rank).toBe(1);
    expect(resolveApprenticeRank(facts({ clearedCount: 1 })).promoted).toBe(true);
    expect(resolveApprenticeRank(facts({ clearedCount: 4 })).rank).toBe(1);
    // 仅通 A00 Boss（L09）但未计关数 ⇒ 不越级
    expect(resolveApprenticeRank(facts({ clearedArc0Boss: true })).rank).toBe(0);
  });

  it('2 阶：clearedCount >= 5 或 firstThreeArcsStars >= 12', () => {
    expect(resolveApprenticeRank(facts({ clearedCount: 5 })).rank).toBe(2);
    expect(resolveApprenticeRank(facts({ firstThreeArcsStars: 12 })).rank).toBe(2);
    expect(resolveApprenticeRank(facts({ clearedCount: 4, firstThreeArcsStars: 11 })).rank).toBe(1);
  });

  it('3 阶：clearedCount >= 13 或 firstThreeArcsStars >= 32', () => {
    expect(resolveApprenticeRank(facts({ clearedCount: 13 })).rank).toBe(3);
    expect(resolveApprenticeRank(facts({ firstThreeArcsStars: 32 })).rank).toBe(3);
    expect(resolveApprenticeRank(facts({ clearedCount: 12, firstThreeArcsStars: 31 })).rank).toBe(2);
  });

  it('4 阶提前毕业：58★ + bestNormalComboStreak=32 且未通 L27 ⇒ 满配但未交棒 S12', () => {
    const t = resolveApprenticeRank(facts({ firstThreeArcsStars: 58, bestNormalComboStreak: 32 }));
    expect(t.rank).toBe(4);
    expect(t.promoted).toBe(true);
    expect(t.earlyGraduated).toBe(true);
    expect(t.s12HandedOff).toBe(false);
    expect(isS12HandedOff(facts({ firstThreeArcsStars: 58, bestNormalComboStreak: 32 }))).toBe(false);
    // 任一门槛差 1 ⇒ 不提前毕业，仅 3 阶
    expect(resolveApprenticeRank(facts({ firstThreeArcsStars: 57, bestNormalComboStreak: 32 })).rank).toBe(3);
    expect(resolveApprenticeRank(facts({ firstThreeArcsStars: 58, bestNormalComboStreak: 31 })).rank).toBe(3);
    expect(resolveApprenticeRank(facts({ firstThreeArcsStars: 57, bestNormalComboStreak: 32 })).earlyGraduated).toBe(false);
  });

  it('4 阶保底毕业：通 L27（clearedArc2Boss）⇒ 统一授匾交棒 S12', () => {
    const t = resolveApprenticeRank(facts({ clearedArc2Boss: true }));
    expect(t.rank).toBe(4);
    expect(t.s12HandedOff).toBe(true);
    expect(t.earlyGraduated).toBe(false);
    expect(isS12HandedOff(facts({ clearedArc2Boss: true }))).toBe(true);
    // 同时满足提前毕业条件时，交棒优先
    const both = resolveApprenticeRank(facts({
      clearedArc2Boss: true,
      firstThreeArcsStars: 58,
      bestNormalComboStreak: 32,
    }));
    expect(both.rank).toBe(4);
    expect(both.s12HandedOff).toBe(true);
    expect(both.earlyGraduated).toBe(false);
  });

  it('老档兼容：clearedCount >= 27 自动 4 阶已交棒；1..26 关取 max(computed, storedRank) 单调不降阶', () => {
    expect(isS12HandedOff(facts({ clearedCount: 30 }))).toBe(true);
    const legacy30 = resolveApprenticeRank(facts({ clearedCount: 30 }));
    expect(legacy30.rank).toBe(4);
    expect(legacy30.s12HandedOff).toBe(true);
    expect(resolveApprenticeRank(facts({ clearedCount: 26 })).rank).toBe(3);
    expect(isS12HandedOff(facts({ clearedCount: 26 }))).toBe(false);
    // 已落档阶位高于现算门槛 ⇒ 保持高阶，不降阶
    const kept = resolveApprenticeRank(facts({ clearedCount: 2, storedRank: 3 }));
    expect(kept.rank).toBe(3);
    expect(kept.previousRank).toBe(3);
    expect(kept.promoted).toBe(false);
    // 现算高于落档 ⇒ 晋升
    const up = resolveApprenticeRank(facts({ clearedCount: 5, storedRank: 1 }));
    expect(up.rank).toBe(2);
    expect(up.previousRank).toBe(1);
    expect(up.promoted).toBe(true);
    // 同阶不重复晋升
    const same = resolveApprenticeRank(facts({ clearedCount: 1, storedRank: 1 }));
    expect(same.rank).toBe(1);
    expect(same.promoted).toBe(false);
    // 老档 1..26 已落档 4 阶：不提前交棒（需通 L27 / >=27 关）
    const stored4 = resolveApprenticeRank(facts({ clearedCount: 10, storedRank: 4 }));
    expect(stored4.rank).toBe(4);
    expect(stored4.s12HandedOff).toBe(false);
  });

  it('非法 / 负值事实按 0 兜底；非法 storedRank 按 0 处理', () => {
    expect(resolveApprenticeRank(facts({
      clearedCount: Number.NaN,
      firstThreeArcsStars: -3,
      bestNormalComboStreak: -1,
    })).rank).toBe(0);
    const weird = resolveApprenticeRank(facts({
      clearedCount: 5,
      storedRank: 9 as unknown as ApprenticeRank,
    }));
    expect(weird.rank).toBe(2);
    expect(weird.previousRank).toBe(0);
    expect(weird.promoted).toBe(true);
  });
});

describe('[WXG-T-1351 · spec §2.1] apprenticeFlowModifiers 阶位参数表', () => {
  it('0 阶：双态防退坑保底（10s/10s + 残局 4 颗/8s + D2=C 寻珠常驻 CD 7s + A 档）', () => {
    expect(apprenticeFlowModifiers(0, false)).toEqual({
      idleDelayMs: 10000,
      selectedIdleDelayMs: 10000,
      idleEndgameMaxUnplaced: 4,
      idleEndgameDelayMs: 8000,
      locateEnabled: true,
      locateCooldownMs: 7000,
      openingHintDelayMs: null,
      hintStyleTier: 'A',
    });
  });

  it('1 阶：残局提升为 6 颗 / 4.5s，其余同 0 阶', () => {
    expect(apprenticeFlowModifiers(1, false)).toEqual({
      idleDelayMs: 10000,
      selectedIdleDelayMs: 10000,
      idleEndgameMaxUnplaced: 6,
      idleEndgameDelayMs: 4500,
      locateEnabled: true,
      locateCooldownMs: 7000,
      openingHintDelayMs: null,
      hintStyleTier: 'A',
    });
  });

  it('2 阶：开启寻珠指路（CD 7s），残局同 1 阶', () => {
    expect(apprenticeFlowModifiers(2, false)).toEqual({
      idleDelayMs: 10000,
      selectedIdleDelayMs: 10000,
      idleEndgameMaxUnplaced: 6,
      idleEndgameDelayMs: 4500,
      locateEnabled: true,
      locateCooldownMs: 7000,
      openingHintDelayMs: null,
      hintStyleTier: 'A',
    });
  });

  it('3 阶：中盘 5000/5500 + 寻珠 CD 5500 + 残局 6 颗/4500', () => {
    expect(apprenticeFlowModifiers(3, false)).toEqual({
      idleDelayMs: 5000,
      selectedIdleDelayMs: 5500,
      idleEndgameMaxUnplaced: 6,
      idleEndgameDelayMs: 4500,
      locateEnabled: true,
      locateCooldownMs: 5500,
      openingHintDelayMs: null,
      hintStyleTier: 'A',
    });
  });

  it('4 阶满配：4500/5000 + 残局 9 颗/3500 + 寻珠 CD 4500 + B 档', () => {
    expect(apprenticeFlowModifiers(4, false)).toEqual({
      idleDelayMs: 4500,
      selectedIdleDelayMs: 5000,
      idleEndgameMaxUnplaced: 9,
      idleEndgameDelayMs: 3500,
      locateEnabled: true,
      locateCooldownMs: 4500,
      openingHintDelayMs: null,
      hintStyleTier: 'B',
    });
  });

  it('S12 定心印：仅 4 阶且已交棒且佩戴 ⇒ openingHintDelayMs=2000；未交棒 / 非 4 阶为 null', () => {
    expect(apprenticeFlowModifiers(4, true, true).openingHintDelayMs).toBe(2000);
    expect(apprenticeFlowModifiers(4, true).openingHintDelayMs).toBe(2000); // 缺省 s12HandedOff = rank>=4
    expect(apprenticeFlowModifiers(4, false, true).openingHintDelayMs).toBeNull();
    expect(apprenticeFlowModifiers(4, true, false).openingHintDelayMs).toBeNull(); // 提前毕业未交棒
    expect(apprenticeFlowModifiers(3, true, true).openingHintDelayMs).toBeNull();
    expect(apprenticeFlowModifiers(0, true, true).openingHintDelayMs).toBeNull();
  });

  it('非法阶位钳至 0（非整数截断 / 越界）', () => {
    expect(apprenticeFlowModifiers(9 as unknown as ApprenticeRank, false)).toEqual(apprenticeFlowModifiers(0, false));
    expect(apprenticeFlowModifiers(-1 as unknown as ApprenticeRank, false)).toEqual(apprenticeFlowModifiers(0, false));
  });
});

describe('[WXG-T-1351 · spec §6-1] 直喂 resolveRunFlowModifiers 与模式公平', () => {
  it('普通关 4 阶：严守中盘 >= 4500ms 硬钳位（寻珠 CD 4500、定心印 2000 不被钳）', () => {
    const mods = apprenticeFlowModifiers(4, true, true);
    const r = resolveRunFlowModifiers('normal', mods);
    expect(r).toStrictEqual(mods);
    expect(r.idleDelayMs).toBeGreaterThanOrEqual(4500);
    expect(r.selectedIdleDelayMs).toBeGreaterThanOrEqual(4500);
    expect(r.locateCooldownMs).toBeGreaterThanOrEqual(4500);
    expect(r.openingHintDelayMs).toBe(2000);
    expect(r.hintStyleTier).toBe('B');
    expect(r.idleEndgameDelayMs).toBe(3500); // 残局加速腿不受中盘钳位抬升
  });

  it('每日 / 冲刺模式恒固定 0 阶基准（忽略学徒阶与定心印）', () => {
    for (let rank = 0; rank <= 4; rank += 1) {
      const mods = apprenticeFlowModifiers(rank as ApprenticeRank, true, true);
      expect(resolveRunFlowModifiers('daily', mods)).toStrictEqual(TIER0_FLOW_MODIFIERS);
      expect(resolveRunFlowModifiers('sprint', mods)).toStrictEqual(TIER0_FLOW_MODIFIERS);
      expect(resolveRunFlowModifiers('daily', mods).openingHintDelayMs).toBeNull();
    }
  });

  it('禅模式只给基础默认（忽略个人阶与定心印）', () => {
    const r = resolveRunFlowModifiers('zen', apprenticeFlowModifiers(4, true, true));
    expect(r).toStrictEqual(DEFAULT_RUN_FLOW_MODIFIERS);
    expect(r.openingHintDelayMs).toBeNull();
    expect(r.locateEnabled).toBe(true); // `[WXG-T-1424 · D2=C]` 常驻默认开启
  });
});
