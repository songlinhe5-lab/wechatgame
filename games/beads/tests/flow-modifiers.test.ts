/**
 * `[WXG-T-1349 · spec §3.1/§6]` 心流修饰器钳位与模式公平 —— 纯函数单测。
 * 覆盖 Scenario I-1（钳位 + 每日/冲刺逐字节 = 0 阶）与硬约束（⛔ 废案字段）。
 */
import { describe, it, expect } from 'vitest';
import {
  clampRunFlowModifiers,
  resolveRunFlowModifiers,
  DEFAULT_RUN_FLOW_MODIFIERS,
  FLOW_MODE_POLICY,
  FLOW_MODIFIER_CLAMPS,
  TIER0_FLOW_MODIFIERS,
  type RunFlowModifiers,
} from '../src/systems/flow-modifiers.js';

const full: RunFlowModifiers = {
  idleDelayMs: 1200,
  selectedIdleDelayMs: 2000,
  idleEndgameMaxUnplaced: 2,
  idleEndgameDelayMs: 1500,
  locateEnabled: true,
  locateCooldownMs: 1000,
  openingHintDelayMs: 3000,
  hintStyleTier: 'B',
};

describe('clampRunFlowModifiers · 三项地板（spec §6 I-1）', () => {
  it('1200/2000/1000 全部钳至 >= 4500', () => {
    const c = clampRunFlowModifiers(full);
    expect(c.idleDelayMs).toBe(4500);
    expect(c.selectedIdleDelayMs).toBe(4500);
    expect(c.locateCooldownMs).toBe(4500);
  });

  it('高于地板的原样保留；残局加速腿不受中盘钳位抬升', () => {
    const c = clampRunFlowModifiers({ ...DEFAULT_RUN_FLOW_MODIFIERS, idleDelayMs: 9000, idleEndgameDelayMs: 3000 });
    expect(c.idleDelayMs).toBe(9000);
    expect(c.idleEndgameDelayMs).toBe(3000);
  });

  it('⛔ 改入参（返回新对象）', () => {
    const snapshot = { ...full };
    clampRunFlowModifiers(full);
    expect(full).toEqual(snapshot);
  });

  it('钳位地板常量冻结且三项均 4500', () => {
    expect(FLOW_MODIFIER_CLAMPS).toEqual({ minMidgameIdleMs: 4500, minSelectedIdleMs: 4500, minLocateCooldownMs: 4500 });
    expect(Object.isFrozen(FLOW_MODIFIER_CLAMPS)).toBe(true);
  });
});

describe('基线常量（spec §3.1）', () => {
  it('TIER0 = 慢兜底 10s/10s + 残局 4 颗/8s + 关寻珠 7s 冷却 + null 印记 + A 档', () => {
    expect(TIER0_FLOW_MODIFIERS).toEqual({
      idleDelayMs: 10000,
      selectedIdleDelayMs: 10000,
      idleEndgameMaxUnplaced: 4,
      idleEndgameDelayMs: 8000,
      locateEnabled: false,
      locateCooldownMs: 7000,
      openingHintDelayMs: null,
      hintStyleTier: 'A',
    });
  });

  it('DEFAULT 全项经钳位（>=4500）且 locateEnabled:false（保现网金样）', () => {
    expect(DEFAULT_RUN_FLOW_MODIFIERS.idleDelayMs).toBeGreaterThanOrEqual(4500);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.selectedIdleDelayMs).toBeGreaterThanOrEqual(4500);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.locateCooldownMs).toBeGreaterThanOrEqual(4500);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.locateEnabled).toBe(false);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.openingHintDelayMs).toBeNull();
  });

  it('RunFlowModifiers ⛔ 含废案字段 lowMidComboGraceSec / flowActionScoreBonus（spec §3.1 硬约束）', () => {
    for (const mods of [TIER0_FLOW_MODIFIERS, DEFAULT_RUN_FLOW_MODIFIERS, clampRunFlowModifiers(full)]) {
      expect(Object.keys(mods)).not.toContain('lowMidComboGraceSec');
      expect(Object.keys(mods)).not.toContain('flowActionScoreBonus');
    }
  });
});

describe('resolveRunFlowModifiers · 模式公平（spec §6 I-1）', () => {
  const personalMax = {
    idleDelayMs: 4500,
    selectedIdleDelayMs: 4500,
    locateEnabled: true,
    locateCooldownMs: 4500,
    openingHintDelayMs: 5000,
    hintStyleTier: 'B' as const,
  };

  it('daily / sprint：个人满配 ⇒ 与 0 阶基准逐字节一致', () => {
    expect(resolveRunFlowModifiers('daily', personalMax)).toStrictEqual(TIER0_FLOW_MODIFIERS);
    expect(resolveRunFlowModifiers('sprint', personalMax)).toStrictEqual(TIER0_FLOW_MODIFIERS);
  });

  it('zen：固定基础默认，忽略个人 raw', () => {
    expect(resolveRunFlowModifiers('zen', personalMax)).toStrictEqual(DEFAULT_RUN_FLOW_MODIFIERS);
  });

  it('normal：raw 叠默认后整体钳位（4000 → 4500、B 档保留、印记透传）', () => {
    const r = resolveRunFlowModifiers('normal', { idleDelayMs: 4000, hintStyleTier: 'B', openingHintDelayMs: 6000 });
    expect(r.idleDelayMs).toBe(4500);
    expect(r.hintStyleTier).toBe('B');
    expect(r.openingHintDelayMs).toBe(6000);
  });

  it('normal 无 raw ⇒ 默认基线', () => {
    expect(resolveRunFlowModifiers('normal')).toStrictEqual(DEFAULT_RUN_FLOW_MODIFIERS);
  });

  it('FLOW_MODE_POLICY 四模式全覆盖且冻结', () => {
    expect(FLOW_MODE_POLICY).toEqual({
      normal: 'personal-clamped',
      zen: 'baseline',
      daily: 'tier0-fixed',
      sprint: 'tier0-fixed',
    });
    expect(Object.isFrozen(FLOW_MODE_POLICY)).toBe(true);
  });
});
