/**
 * 效果派发协作模块单测（WXG-T-420 T5）。
 *
 * 判据 = `docs/architecture/beads-arch-review-2026-10-26.md` §6 T5 行 +
 * `production/TASKS-DETAIL.md` WXG-T-420 §3.5：抽 `effects-dispatch.ts` 承接
 * 音频 / 震动 / 广告 / 分享 / 体力弹窗的**副作用派发**，订阅顺序与用户可见行为不变。
 *
 * 反假绿纪律（K-042 / K-152）：本文件断言的是**契约**（事件 → clip / haptic kind、
 * ad load+show、share 透传），⛔ 不复制被测真源；`attachAudioCues` 的端到端时序与限流
 * 由既有 `audio-dispatch.test.ts`（36 例）守，广告发奖路由由 `revive` / `run-start-stamina` /
 * `arc-stamina-refill` 守 —— 本文件只补它们**没覆盖**的：模块级派发契约 + 震动派生的
 * 「接线证明」（K-106：新模块须被运行时真正走到，而不只是被 typecheck 看到）。
 */

import { existsSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';

import { EventBus, type EventMap, type GameServices, type RewardedAdProvider } from '@wxgame/framework';

import {
  attachAudioCues,
  fireRewardedAd,
  fireShare,
  hapticKindFor,
  hapticKindForMaterial,
} from '../src/game/beads-game/effects-dispatch.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import {
  AUDIO_BOARD_SELECT_RATE,
  AUDIO_CLIP_COMBO_BREAK,
  AUDIO_CLIP_COMBO_T1,
  AUDIO_CLIP_COMBO_T2,
  AUDIO_CLIP_COMBO_T3,
  AUDIO_CLIP_PLACE,
  AUDIO_CLIP_POWERUP,
  AUDIO_CLIP_REJECT,
  AUDIO_CLIP_SELECT,
  AUDIO_CLIP_STAGE,
  AUDIO_CLIP_TRAY_FULL,
  AUDIO_CLIP_URGENT_BEAT,
  FLIGHT_TRAY_TO_BOARD_MS,
  TIMER_URGENT_T,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

/** 收集所有派发出去的 clip（顺序即注册序内同一 emit 的处理序）。 */
function recordingSink(): { played: string[]; sfx: (clipId: string) => void } {
  const played: string[] = [];
  return { played, sfx: (clipId) => played.push(clipId) };
}

describe('hapticKindFor · 事件 → 触觉 kind 映射（震动派发的唯一真源）', () => {
  it('六条映射逐条命中（[WXG-T-1165] 撤 level:cleared 后与 WXG-T-403 表差一）', () => {
    expect(hapticKindFor('bead:placed')).toBe('light');
    expect(hapticKindFor('bead:rejected')).toBe('heavy');
    expect(hapticKindFor('combo:up')).toBe('medium');
    expect(hapticKindFor('combo:break')).toBe('heavy');
    expect(hapticKindFor('level:failed')).toBe('warning');
    expect(hapticKindFor('powerup:used')).toBe('medium');
  });

  it('故意不映射的事件返回 undefined（元事件 / 已过细 / haptic 自身防递归；[WXG-T-1165] +`level:cleared` = 过关震动改 onIronDing 独占）', () => {
    for (const type of [
      'haptic:trigger',
      'tray:selected',
      'tray:full',
      'tray:expanded',
      'timer:tick',
      'timer:urgent',
      'settings:vibrate',
      'sprint:stage',
      'level:cleared',
      'game:paused',
      'unknown:event',
    ]) {
      expect(hapticKindFor(type), type).toBeUndefined();
    }
  });
});

describe('attachAudioCues · 事件 → clip 派发契约（audio-events §1 触发源）', () => {
  function rig() {
    const bus = new EventBus<EventMap>();
    const sink = recordingSink();
    const unsubs = attachAudioCues(bus, sink.sfx);
    return { bus, played: sink.played, unsubs };
  }

  it('单事件 → 单 clip：place / select / reject / break / stage / tray_full；[WXG-T-1165] level:cleared 零发声（sfx_clear 由 onIronDing 独占）', () => {
    const cases: [string, unknown, string][] = [
      ['bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 }, AUDIO_CLIP_PLACE],
      ['tray:selected', { slot: 0, colorIdx: 0 }, AUDIO_CLIP_SELECT],
      ['bead:rejected', { row: 0, col: 0, colorIdx: 0 }, AUDIO_CLIP_REJECT],
      ['combo:break', { reason: 'timeout' }, AUDIO_CLIP_COMBO_BREAK],
      ['sprint:stage', { stageIndex: 1, nextParams: {} }, AUDIO_CLIP_STAGE],
      ['tray:full', {}, AUDIO_CLIP_TRAY_FULL],
    ];
    for (const [type, payload, clip] of cases) {
      const { bus, played } = rig();
      bus.emit(type, payload);
      expect(played, type).toEqual([clip]);
    }
    // [WXG-T-1165 · A05-16] `level:cleared` 订阅腿已撤 ⇒ 事件照常广播但**零发声**。
    const cleared = rig();
    cleared.bus.emit('level:cleared', { levelId: 'L90', remaining: 1, ratio: 1, stars: 3 });
    expect(cleared.played).toEqual([]);
  });

  it('[WXG-T-1171 · A05-10 改判] combo:break：wrong 任意模式静默；timeout 仅普通模式静默（默认 isNormalMode=false 向后兼容）', () => {
    // 普通模式门：timeout / wrong 均零派发（wrong 只剩 `sfx_reject` + heavy 触觉腿）。
    const normal = recordingSink();
    const busN = new EventBus<EventMap>();
    attachAudioCues(busN, normal.sfx, () => false, () => true);
    busN.emit('combo:break', { reason: 'timeout' });
    expect(normal.played, '普通模式 timeout 静默').toEqual([]);
    busN.emit('combo:break', { reason: 'wrong' });
    expect(normal.played, '普通模式 wrong 静默（WXG-T-1171）').toEqual([]);
    // 默认第四参（冲刺模式 / 旧调用面）⇒ timeout 照常；wrong 仍静默（任意模式）。
    const legacy = recordingSink();
    const busL = new EventBus<EventMap>();
    attachAudioCues(busL, legacy.sfx);
    busL.emit('combo:break', { reason: 'timeout' });
    busL.emit('combo:break', { reason: 'wrong' });
    expect(legacy.played, '冲刺 timeout 各 1 次、wrong 零').toEqual([AUDIO_CLIP_COMBO_BREAK]);
  });

  it('[WXG-T-1171 · A05-07 改判] powerup:used 有作用格 ⇒ 只播魔法"叮"（sfx_dissolve 退出播放）；空格 ⇒ 零发声', () => {
    const hit = rig();
    hit.bus.emit('powerup:used', { type: 'clear-slot', affectedCells: [{ row: 0, col: 0 }] });
    expect(hit.played).toEqual([AUDIO_CLIP_POWERUP]);

    const empty = rig();
    empty.bus.emit('powerup:used', { type: 'clear-slot', affectedCells: [] });
    expect(empty.played).toEqual([]);

    const missing = rig();
    missing.bus.emit('powerup:used', { type: 'random' });
    expect(missing.played).toEqual([]);
  });

  it('combo:up 三档分流不串音；tier=0 零发声', () => {
    const byTier: Record<number, string> = {
      1: AUDIO_CLIP_COMBO_T1,
      2: AUDIO_CLIP_COMBO_T2,
      3: AUDIO_CLIP_COMBO_T3,
    };
    for (const tier of [1, 2, 3]) {
      const { bus, played } = rig();
      bus.emit('combo:up', { streak: tier + 1, multiplier: tier, tier });
      expect(played, `tier=${tier}`).toEqual([byTier[tier]]);
    }
    const zero = rig();
    zero.bus.emit('combo:up', { streak: 1, multiplier: 1, tier: 0 });
    expect(zero.played).toEqual([]);
  });

  it('[WXG-T-1286 · A05-08 v2.24 复判] combo:up 普通模式 ⇒ 三档各播柔和连击和弦（t1/t2/t3 同序）', () => {
    const normal = recordingSink();
    const bus = new EventBus<EventMap>();
    attachAudioCues(bus, normal.sfx, () => false, () => true);
    for (const tier of [1, 2, 3]) {
      bus.emit('combo:up', { streak: tier + 1, multiplier: tier, tier });
    }
    expect(normal.played, '普通模式三档柔和和弦同序').toEqual([
      AUDIO_CLIP_COMBO_T1,
      AUDIO_CLIP_COMBO_T2,
      AUDIO_CLIP_COMBO_T3,
    ]);
  });

  it('告急心跳：timer:urgent 边沿发一拍；timer:tick 仅 remaining ≤ 阈值发拍', () => {
    const urgent = rig();
    urgent.bus.emit('timer:urgent', {});
    expect(urgent.played).toEqual([AUDIO_CLIP_URGENT_BEAT]);

    const low = rig();
    low.bus.emit('timer:tick', { remaining: TIMER_URGENT_T });
    expect(low.played).toEqual([AUDIO_CLIP_URGENT_BEAT]);

    const high = rig();
    high.bus.emit('timer:tick', { remaining: TIMER_URGENT_T + 1 });
    expect(high.played).toEqual([]);
  });

  it('返回的 unsub 全部生效：解绑后再 emit 零派发（teardown 顺序无关）', () => {
    const { bus, played, unsubs } = rig();
    expect(unsubs.length).toBeGreaterThan(0);
    for (const unsub of unsubs) unsub();
    bus.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
    bus.emit('level:cleared', { levelId: 'L90', remaining: 1, ratio: 1, stars: 3 });
    expect(played).toEqual([]);
  });
});

describe('fireRewardedAd · 广告 / 体力弹窗的 load+show 单点', () => {
  function fakeAd() {
    const calls: string[] = [];
    const ad = {
      load: (placement: string) => calls.push(`load:${placement}`),
      show: () => calls.push('show'),
      onRewarded: () => () => {},
      onClose: () => () => {},
      onError: () => () => {},
    } as unknown as RewardedAdProvider;
    return { ad, calls };
  }

  it('先 load(placement) 后 show()（顺序即真机契约）', () => {
    const { ad, calls } = fakeAd();
    fireRewardedAd(ad, 'tray-expand');
    expect(calls).toEqual(['load:tray-expand', 'show']);
  });

  it('体力位 placement 原样透传', () => {
    const { ad, calls } = fakeAd();
    fireRewardedAd(ad, 'stamina-refill');
    expect(calls).toEqual(['load:stamina-refill', 'show']);
  });
});

describe('fireShare · 分享透传（WXG-T-405）', () => {
  it('宿主有 share ⇒ 以定制标题 + 配图调用一次（WXG-T-589/590 起不再是空 opts）', () => {
    const share = vi.fn();
    fireShare({ share } as unknown as GameServices);
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({
      title: COPY_TOKENS.share_title,
      imageUrl: 'share-card.jpg',
    });
  });

  it('分享配图契约：正本在约定目录 `games/beads/share/`（构建期拷到产物根同名文件）', () => {
    expect(existsSync(new URL('../share/share-card.jpg', import.meta.url))).toBe(true);
  });

  it('分享标题契约：非空 / ≤30 字（平台上限）/ 不含旧名', () => {
    const title = COPY_TOKENS.share_title;
    expect(title.trim().length).toBeGreaterThan(0);
    expect(title.length).toBeLessThanOrEqual(30);
    expect(title).not.toContain('拼豆小铺');
  });

  it('宿主无 share（Node/harness）⇒ 静默 noop，不抛', () => {
    expect(() => fireShare({} as unknown as GameServices)).not.toThrow();
  });

  it('share 抛错 ⇒ 吞掉不外泄（分享失败不得打断玩法）', () => {
    const share = vi.fn(() => {
      throw new Error('share failed');
    });
    expect(() => fireShare({ share } as unknown as GameServices)).not.toThrow();
  });
});

// ═════════════════ [WXG-T-1167 · TODO-AV-04] 材质调制腿（spec §6 S2）

interface SfxCall {
  id: string;
  opts?: { rate?: number; volume?: number; minInterval?: number };
}

function optsSink(): { calls: SfxCall[]; sfx: (clipId: string, opts?: SfxCall['opts']) => void } {
  const calls: SfxCall[] = [];
  return { calls, sfx: (clipId, opts) => calls.push({ id: clipId, opts }) };
}

function materialRig(materialId: string) {
  const bus = new EventBus<EventMap>();
  const sink = optsSink();
  attachAudioCues(bus, sink.sfx, () => false, () => false, () => materialId);
  return { bus, calls: sink.calls };
}

/** 期望值 = `spec.md §3.1` 冻结表（board rate = `AUDIO_BOARD_SELECT_RATE × select.rateMul`）。 */
const MATERIAL_EXPECT: Record<
  string,
  { place: SfxCall['opts']; select: SfxCall['opts']; board: SfxCall['opts'] }
> = {
  'facet-4': { place: undefined, select: undefined, board: { rate: AUDIO_BOARD_SELECT_RATE } },
  matte: {
    place: { rate: 0.94, volume: 0.92 },
    select: { rate: 0.95, volume: 0.92 },
    board: { rate: AUDIO_BOARD_SELECT_RATE * 0.95, volume: 0.92 },
  },
  jelly: {
    place: { rate: 1.06, volume: 0.96 },
    select: { rate: 1.08, volume: 0.96 },
    board: { rate: AUDIO_BOARD_SELECT_RATE * 1.08, volume: 0.96 },
  },
  pearl: {
    place: { rate: 1.02, volume: 0.98 },
    select: { rate: 1.03, volume: 0.98 },
    board: { rate: AUDIO_BOARD_SELECT_RATE * 1.03, volume: 0.98 },
  },
};

describe('attachAudioCues · [WXG-T-1167] 材质调制（getMaterialId 第五参）', () => {
  it('S2① 物理接触双音：bead:placed（非批量）/ tray:selected / board:selected 按 4 款材质透传 rate + volume', () => {
    for (const id of ['facet-4', 'matte', 'jelly', 'pearl']) {
      const exp = MATERIAL_EXPECT[id]!;
      const place = materialRig(id);
      place.bus.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
      expect(place.calls, `${id} bead:placed`).toEqual([{ id: AUDIO_CLIP_PLACE, opts: exp.place }]);

      const tray = materialRig(id);
      tray.bus.emit('tray:selected', { slot: 0, colorIdx: 0 });
      expect(tray.calls, `${id} tray:selected`).toEqual([{ id: AUDIO_CLIP_SELECT, opts: exp.select }]);

      const board = materialRig(id);
      board.bus.emit('board:selected', { row: 0, col: 0, colorIdx: 0 });
      expect(board.calls, `${id} board:selected`).toEqual([{ id: AUDIO_CLIP_SELECT, opts: exp.board }]);
    }
  });

  it('S2② 其余 clip 零调制：传入 getMaterialId 后 reject/combo×3/urgent×2/tray_full/stage/powerup 仍无 opts', () => {
    const r = materialRig('jelly');
    r.bus.emit('bead:rejected', { row: 0, col: 0, colorIdx: 0 });
    r.bus.emit('combo:up', { streak: 2, multiplier: 1, tier: 1 });
    r.bus.emit('combo:up', { streak: 3, multiplier: 1.5, tier: 2 });
    r.bus.emit('combo:up', { streak: 5, multiplier: 2, tier: 3 });
    r.bus.emit('combo:break', { reason: 'wrong' });
    r.bus.emit('timer:urgent', {});
    r.bus.emit('timer:tick', { remaining: TIMER_URGENT_T });
    r.bus.emit('tray:full', {});
    r.bus.emit('sprint:stage', { stageIndex: 1, nextParams: {} });
    r.bus.emit('powerup:used', { type: 'clear-slot', affectedCells: [{ row: 0, col: 0 }] });
    expect(r.calls.map((c) => c.id)).toEqual([
      AUDIO_CLIP_REJECT,
      AUDIO_CLIP_COMBO_T1,
      AUDIO_CLIP_COMBO_T2,
      AUDIO_CLIP_COMBO_T3,
      AUDIO_CLIP_URGENT_BEAT,
      AUDIO_CLIP_URGENT_BEAT,
      AUDIO_CLIP_TRAY_FULL,
      AUDIO_CLIP_STAGE,
      AUDIO_CLIP_POWERUP,
    ]); // [WXG-T-1171] wrong 断连已静默（combo_break 不在列）；dissolve 退出播放
    for (const c of r.calls) expect(c.opts, c.id).toBeUndefined();
  });

  it('S2③ hapticKindForMaterial：bead:placed 随材质解析（4 款 + 池外回落均 light），其余事件逐字委托 hapticKindFor', () => {
    for (const id of ['facet-4', 'matte', 'jelly', 'pearl', 'lineart-18', '']) {
      expect(hapticKindForMaterial('bead:placed', id), id).toBe('light');
    }
    expect(hapticKindForMaterial('bead:placed')).toBe('light');
    expect(hapticKindForMaterial('bead:rejected', 'pearl')).toBe('heavy');
    expect(hapticKindForMaterial('combo:up', 'pearl')).toBe('medium');
    expect(hapticKindForMaterial('combo:break', 'pearl')).toBe('heavy');
    expect(hapticKindForMaterial('level:failed', 'pearl')).toBe('warning');
    expect(hapticKindForMaterial('powerup:used', 'pearl')).toBe('medium');
    expect(hapticKindForMaterial('tray:selected', 'pearl')).toBeUndefined();
    expect(hapticKindForMaterial('level:cleared', 'pearl')).toBeUndefined();
  });

  it('S2④ 向后兼容：未传 getMaterialId ⇒ 三处接触事件与现网 100% 恒等', () => {
    const sink = optsSink();
    const bus = new EventBus<EventMap>();
    attachAudioCues(bus, sink.sfx);
    bus.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
    bus.emit('tray:selected', { slot: 0, colorIdx: 0 });
    bus.emit('board:selected', { row: 0, col: 0, colorIdx: 0 });
    expect(sink.calls).toEqual([
      { id: AUDIO_CLIP_PLACE, opts: undefined },
      { id: AUDIO_CLIP_SELECT, opts: undefined },
      { id: AUDIO_CLIP_SELECT, opts: { rate: AUDIO_BOARD_SELECT_RATE } },
    ]);
  });

  it('S2⑤ 池外材质 id 经 getMaterialId 实时回落 facet-4 恒等（零 opts）', () => {
    const r = materialRig('lineart-18');
    r.bus.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
    r.bus.emit('tray:selected', { slot: 0, colorIdx: 0 });
    expect(r.calls).toEqual([
      { id: AUDIO_CLIP_PLACE, opts: undefined },
      { id: AUDIO_CLIP_SELECT, opts: undefined },
    ]);
  });
});

describe('K-106 接线证明 · 震动派生经 BeadsGame._emit 真正走到', () => {
  it('放珠（bead:placed，映射事件）⇒ 总线出现 haptic:trigger{light}；选槽（tray:selected，未映射）⇒ 零触觉', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel({ id: 90 })] });
    const haptics: unknown[] = [];
    h.events.on('haptic:trigger', (payload) => haptics.push(payload));

    const slot = h.game.giveTrayBead(h.game.grid.requiredColor(0, 0));
    h.game.selectTraySlot(slot); // tray:selected —— 未映射 ⇒ 不派生触觉
    expect(haptics).toEqual([]);

    expect(h.game.tapGridCell(0, 0)).toBe(true); // bead:placed —— 映射 ⇒ light
    // `[WXG-T-1154 · P0-4]` 飞行接管批的帧 0 重复震动被门控（⛔ 抢跑 ~140ms）；
    // 触觉改由触底拍按「首拍 / 每 2 / 末拍」在真实触底帧触发。
    expect(haptics.filter((p) => (p as { kind: string }).kind === 'light'), '第 0 帧零抢跑震动').toHaveLength(0);
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 20) / 1000);
    expect(haptics.some((p) => (p as { kind: string }).kind === 'light'), '触底拍仍派生 light').toBe(true);
  });
});
