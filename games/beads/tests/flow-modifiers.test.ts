/**
 * `[WXG-T-1349 · spec §3.1/§6]` 心流修饰器钳位与模式公平 —— 纯函数 + game 级接线。
 * 上半：Scenario I-1（钳位 + 每日/冲刺逐字节 = 0 阶）与硬约束（⛔ 废案字段）。
 * 下半：注入口生效、残局统一口径、满槽绕行、出错/盲点轻提示、点空白取消、
 * 告急迟滞与声景联动、失败归因埋点。
 */
import { describe, it, expect } from 'vitest';
import {
  gridLayoutFor,
  LOCATE_HINT_HIT_RECT,
  PUZZLE_BAND,
  SMART_URGENT_FREE_SLOTS,
  URGENT_BGM_DUCK_VOLUME,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { BeadGrid } from '../src/entities/grid.js';
import {
  canTriggerErrorHint,
  clampRunFlowModifiers,
  isVoidTapBeyondGuardBand,
  resolveRunFlowModifiers,
  voidGuardBandPx,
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
  it('TIER0 = 慢兜底 10s/10s + 残局 4 颗/8s + 寻珠常驻 7s 冷却 + null 印记 + A 档', () => {
    expect(TIER0_FLOW_MODIFIERS).toEqual({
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

  it('DEFAULT 全项经钳位（>=4500）且 locateEnabled:true（D2=C 寻珠常驻）', () => {
    expect(DEFAULT_RUN_FLOW_MODIFIERS.idleDelayMs).toBeGreaterThanOrEqual(4500);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.selectedIdleDelayMs).toBeGreaterThanOrEqual(4500);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.locateCooldownMs).toBeGreaterThanOrEqual(4500);
    expect(DEFAULT_RUN_FLOW_MODIFIERS.locateEnabled).toBe(true);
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

// ────────────────────── `[WXG-T-1351 · spec §2.5]` Wave 1-A 两条核心防线纯函数 ──────────────────────

describe('[WXG-T-1351 · spec §6-2] canTriggerErrorHint 双闸门冷却', () => {
  it('距有效操作必须 >= 2500ms（即使提示冷却已过）', () => {
    expect(canTriggerErrorHint(2499, 0, 0, 0, 7000)).toBe(false);
    expect(canTriggerErrorHint(2500, 0, 0, 0, 7000)).toBe(false); // 提示冷却未过仍拦
    expect(canTriggerErrorHint(2500, 0, 0, 2, 4500)).toBe(false);
    expect(canTriggerErrorHint(4500, 0, 0, 2, 4500)).toBe(true);
    expect(canTriggerErrorHint(9000, 6501, 0, 0, 7000)).toBe(false); // 距有效操作 2499ms
    expect(canTriggerErrorHint(9000, 6500, 0, 0, 7000)).toBe(true); // 距有效操作 2500ms 且提示冷却已过
  });

  it('距任意提示 >= max(4500, rank<=1 ? 6000 : locateCooldownMs)，弹出即刷新锚点', () => {
    // rank 0/1：硬 6000ms
    expect(canTriggerErrorHint(5999, 0, 0, 0, 4500)).toBe(false);
    expect(canTriggerErrorHint(6000, 0, 0, 0, 4500)).toBe(true);
    expect(canTriggerErrorHint(5999, 0, 0, 1, 7000)).toBe(false);
    expect(canTriggerErrorHint(6000, 0, 0, 1, 7000)).toBe(true);
    expect(canTriggerErrorHint(6500, 0, 0, 1, 7000)).toBe(true); // rank<=1 不吃 locateCooldownMs
    // rank >= 2：取 locateCooldownMs（不高于地板时由 4500ms 托底）
    expect(canTriggerErrorHint(6999, 0, 0, 2, 7000)).toBe(false);
    expect(canTriggerErrorHint(7000, 0, 0, 2, 7000)).toBe(true);
    expect(canTriggerErrorHint(4499, 0, 0, 3, 1000)).toBe(false);
    expect(canTriggerErrorHint(4500, 0, 0, 3, 1000)).toBe(true);
    expect(canTriggerErrorHint(5500, 0, 0, 3, 5500)).toBe(true);
    // 距上次提示 < 冷却（即使有效操作早已过 2500ms）⇒ 拦
    expect(canTriggerErrorHint(9000, 0, 6000, 2, 4500)).toBe(false);
    expect(canTriggerErrorHint(9000, 0, 4500, 2, 4500)).toBe(true);
  });
});

describe('[WXG-T-1351 · spec §6-3] void 保护带纯函数', () => {
  const { zoom } = { zoom: 20 / 30 };

  it('voidGuardBandPx = min(28, max(14, cell * 1.5))', () => {
    expect(voidGuardBandPx(20)).toBe(28); // clamp(30, 14, 28)
    expect(voidGuardBandPx(30)).toBe(28);
    expect(voidGuardBandPx(10)).toBe(15);
    expect(voidGuardBandPx(5)).toBe(14);
  });

  it('isVoidTapBeyondGuardBand：距最近可填格 10px ⇒ false；35px ⇒ true；非有限坐标 ⇒ false', () => {
    const grid = new BeadGrid(['1.']); // 仅 (0,0) 可填，(0,1) 为 void
    const layout = gridLayoutFor(2, 1, { zoom, offsetX: 0, offsetY: 0 });
    expect(layout.cell).toBe(20); // 保护带 = 28px
    const rightEdge = layout.left + layout.cell;
    const y = layout.top - layout.cell / 2;
    expect(isVoidTapBeyondGuardBand(rightEdge + 10, y, grid, layout)).toBe(false); // 10px 带内
    expect(isVoidTapBeyondGuardBand(rightEdge + 35, y, grid, layout)).toBe(true); // 35px 带外
    expect(isVoidTapBeyondGuardBand(rightEdge + 28, y, grid, layout)).toBe(true); // 边界 >= 28 放行
    expect(isVoidTapBeyondGuardBand(rightEdge + 27.9, y, grid, layout)).toBe(false);
    expect(isVoidTapBeyondGuardBand(Number.NaN, y, grid, layout)).toBe(false);
    // 斜向欧氏距离：dx=20,dy=20 ⇒ dist≈28.28 >= 28 ⇒ true；dx=19,dy=19 ⇒ ≈26.87 < 28 ⇒ false
    const top = layout.top;
    expect(isVoidTapBeyondGuardBand(rightEdge + 20, top + 20, grid, layout)).toBe(true);
    expect(isVoidTapBeyondGuardBand(rightEdge + 19, top + 19, grid, layout)).toBe(false);
  });
});

// ────────────────────── game 级接线（spec §6 剩余场景 · SubTask 3.2/3.3）──────────────────────

/** 直读私有现场（不为测试扩公开 API，先例 = `idle-hint.test.ts::IdleInternals`）。 */
interface FlowInternals {
  _flowModifiers: RunFlowModifiers;
  _idleNeedMs: number;
  _idleMs: number;
  _idleHintCount: number;
  _openingHintMs: number;
  _blindStreak: number;
  _wrongStreak: number;
  _runClockMs: number;
  _lastValidActionMs: number;
  _lastAnyHintMs: number;
  _urgentVisual: boolean;
  _locateCooldownMs: number;
  _timer: { _total: number; _remaining: number };
  _fx: { _endgameAudioOffset: number; _deselectDropElapsedMs: number; _deselectDropKind: number };
  _settings: { _bgmDucked: boolean; switchBgm(clipId: string): void };
  _hitGridCell(x: number, y: number): { row: number; col: number } | null;
  _unplacedTotal(): number;
}

/** 只采**带音量**的 `audio.play`（= `setBgmDuck` 腿）；换曲 / sfx 不传 volume ⇒ 不入列。 */
function duckVolumes(h: Harness): number[] {
  const out: number[] = [];
  const audio = h.services.audio as unknown as { play(c: string, o?: { volume?: number }): void };
  const orig = audio.play.bind(audio);
  audio.play = (c, o) => { if (typeof o?.volume === 'number') out.push(o.volume); orig(c, o); };
  return out;
}

interface FailPayload {
  reason: string; mode: string; levelId: number;
  remainingUnplaced: number; trayHolding: number; trayFull: boolean;
}

/** 6×5、底色 `((r+c)%4)+1`（三色以上满足关卡校验；col0 底 1、col1 底 2）。 */
const PATTERN = Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 6 }, (_, c) => String(((r + c) % 4) + 1)).join(''),
);

/** 末列挖空（`BeadGrid` 的 `.` = void 空白底面）⇒ spec §6 点空白取消选中腿。 */
const PATTERN_VOID = PATTERN.map((row) => `${row.slice(0, 5)}.`);

interface HintPayload { source: number; kind: number; mode: string; levelId: number; remainingUnplaced: number; urgent: boolean }

/**
 * 夹具现场。`helpers.ts` 的 `tracked` 名单不在本单白名单 ⇒ 新埋点一律就地订阅总线
 * （⛔ 不扩公共夹具）。
 */
function mkGame(saveKey: string, pattern = PATTERN): {
  h: Harness; g: FlowInternals; commands: string[]; hints: HintPayload[]; fails: FailPayload[];
} {
  const commands: string[] = [];
  const h = createBeadsHarness({
    // 生产 BOOT 装配自己造错位；本单自己摆 ⇒ 判据不随装配策略漂移。
    noAssemble: true,
    levels: [simpleTestLevel({ id: 90, cols: 6, rows: 5, pattern })],
    saveKey: `wxgame.beads.test.${saveKey}`,
    onCommandApplied: (type) => { commands.push(type); },
  });
  const hints: HintPayload[] = [];
  const fails: FailPayload[] = [];
  h.services.events.on('hint_triggered', (p) => { hints.push(p as HintPayload); });
  h.services.events.on('level_fail_reason', (p) => { fails.push(p as FailPayload); });
  return { h, g: h.game as unknown as FlowInternals, commands, hints, fails };
}

function gridPoint(h: Harness, row: number, col: number): { x: number; y: number } {
  const lay = gridLayoutFor(h.game.grid.cols, h.game.grid.rows);
  return { x: lay.colCenterX(col), y: lay.rowCenterY(row) };
}

/** 逐帧推进至条件成立（上界 8s；脉冲/飞行让位链留余量）。 */
function until(h: Harness, cond: () => boolean): boolean {
  for (let i = 0; i < 480; i++) {
    h.advance(1 / 60);
    if (cond()) return true;
  }
  return cond();
}

/** 首轮闲置环锁存前的累计时长（ms）：`_idleMs` 在触发帧归零 ⇒ 只能按帧数回推。 */
function idleMs(x: { h: Harness; g: FlowInternals }, alreadyAdvanced: number): number {
  for (let i = alreadyAdvanced + 1; i <= alreadyAdvanced + 600; i++) {
    x.h.advance(1 / 60);
    if (x.g._idleHintCount > 0) return (i * 1000) / 60;
  }
  return -1;
}

describe('[WXG-T-1349 · spec §6] 公开注入口与模式公平（game 级）', () => {
  it('注入即经钳位：1200/2000/1000 → 三项 4500，`_idleNeedMs` 随本局档归位', () => {
    const { h, g } = mkGame('fm-inject');
    h.game.setFlowModifiers({ idleDelayMs: 1200, selectedIdleDelayMs: 2000, locateCooldownMs: 1000 });
    expect(g._flowModifiers.idleDelayMs).toBe(4500);
    expect(g._flowModifiers.selectedIdleDelayMs).toBe(4500);
    expect(g._flowModifiers.locateCooldownMs).toBe(4500);
    expect(g._idleNeedMs).toBe(4500);
    // 省略 raw ⇒ 回默认基线（换关重解析点的同源语义）
    h.game.setFlowModifiers();
    expect(g._flowModifiers).toStrictEqual(DEFAULT_RUN_FLOW_MODIFIERS);
  });

  it('普通关带个人档 + 印记；每日装配 ⇒ 逐字节 0 阶且 `定心印` 关闭', () => {
    const { h, g } = mkGame('fm-mode');
    h.game.setFlowModifiers({
      idleDelayMs: 1200,
      selectedIdleDelayMs: 2000,
      locateEnabled: true,
      locateCooldownMs: 1000,
      openingHintDelayMs: 3000,
      hintStyleTier: 'B',
    });
    h.game.goToLevel(0);
    expect(g._flowModifiers.idleDelayMs).toBe(4500); // normal：钳位后个人档
    expect(g._openingHintMs).toBe(3000); // S12 `定心印` 装配倒计时
    h.game.startDailyLevel(0, '2026-12-21');
    expect(g._flowModifiers).toStrictEqual(TIER0_FLOW_MODIFIERS); // ⛔ 个人满配入每日
    expect(g._idleNeedMs).toBe(10000);
    expect(g._openingHintMs).toBe(-1);
  });

  it('选中态兜底走钳位档（<4.5s 静默、越档出 `source=2` 脉冲）；有效落子只清计数不锁 20s', () => {
    const { h, g } = mkGame('fm-selected');
    h.game.setFlowModifiers({ selectedIdleDelayMs: 2000 }); // → 钳 4500
    h.game.grid.fill(0, 0, 2); // base1 压 bead2 ⇒ 错位可动；(0,1) base2 空格
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    h.advance(4.3);
    expect(h.game.snapshot.locatePulseSource).toBe(0);
    expect(until(h, () => h.game.snapshot.locatePulseSource === 2)).toBe(true);
    expect(h.game.snapshot.locatePulseKind).toBe(1); // 指向同色空格
    // 盘内直填（真链落点 ⇒ `_settleIdleTap`）：旧码在此锁 20s 退避，现在只回本局档。
    h.game.tapDesign(gridPoint(h, 0, 1).x, gridPoint(h, 0, 1).y);
    expect(g._idleNeedMs).toBe(DEFAULT_RUN_FLOW_MODIFIERS.idleDelayMs);
    expect(g._idleNeedMs).toBeLessThan(20000); // 废 20s 退避
  });
});

describe('[WXG-T-1349 · spec §6] 残局统一口径与满槽绕行', () => {
  it('未归位 = 盘面错位 + 托盘持豆：7 颗不判残局、6 颗按 `idleEndgameDelayMs` 加速', () => {
    // 7 颗（2 错位 + 5 持豆 > 阈值 6）⇒ 仍走中盘档
    const a = mkGame('fm-unplaced-7');
    a.h.game.grid.fill(0, 0, 2);
    a.h.game.grid.fill(1, 0, 3);
    for (let i = 0; i < 5; i++) a.h.game.tray.insertGrouped(i < 2 ? 1 : 2);
    expect(a.g._unplacedTotal()).toBe(7);
    a.h.advance(1 / 60);
    expect(a.h.game.snapshot.remainingUnplaced).toBe(7); // 快照与判定同源
    expect(idleMs(a, 1)).toBeGreaterThanOrEqual(DEFAULT_RUN_FLOW_MODIFIERS.idleDelayMs);

    // 6 颗（2 错位 + 4 持豆 ≤ 6）⇒ 残局首轮加速
    const b = mkGame('fm-unplaced-6');
    b.h.game.grid.fill(0, 0, 2);
    b.h.game.grid.fill(1, 0, 3);
    for (let i = 0; i < 4; i++) b.h.game.tray.insertGrouped(i < 2 ? 1 : 2);
    expect(b.g._unplacedTotal()).toBe(6);
    const fastMs = idleMs(b, 0);
    expect(fastMs).toBeGreaterThanOrEqual(DEFAULT_RUN_FLOW_MODIFIERS.idleEndgameDelayMs);
    expect(fastMs).toBeLessThan(DEFAULT_RUN_FLOW_MODIFIERS.idleDelayMs);
  });

  it('挡路豆 + 托盘满槽 ⇒ 主动寻珠绕行：软选可直清组并指该色空格（`source=1 / kind=1`）', () => {
    const { h, g, hints } = mkGame('fm-bypass');
    const game = h.game;
    // 色 1 的底色格全被异色珠压住 ⇒ `pickActiveLocateTarget` 只出 `blocking`
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const cell = game.grid.cell(r, c)!;
        if (!cell.void && cell.colorIdx === 1) game.grid.fill(r, c, 9);
      }
    }
    const cap = game.tray.capacity;
    for (let i = 0; i < cap; i++) game.tray.insertGrouped(i < cap - 1 ? 1 : 2);
    expect(game.tray.freeCount).toBe(0);
    expect(game.selectTraySlot(0)).toBe(true); // 锚 = 色 1（无路可取回）
    expect(game.triggerLocateHint()).toBe(true);
    expect(game.tray.selectedColor).toBe(2); // 绕行 ⇒ 软选可直清组
    // `[WXG-T-1349 · spec §3.4]` 冷却写值 = 钳位后本局档（投影分母同源 ⇒ 进度恒 ≤1）
    expect(g._locateCooldownMs).toBe(DEFAULT_RUN_FLOW_MODIFIERS.locateCooldownMs);
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(1);
    expect(game.snapshot.locatePulseKind).toBe(1); // 该色空格，⛔ 不指挡路豆
    expect(hints[hints.length - 1]).toMatchObject({ source: 1, kind: 1, mode: 'normal' });
  });
});

describe('[WXG-T-1349 · spec §6] 出错/盲点轻提示与点空白取消', () => {
  it('选中态连错 2 次 ⇒ 当场轻标同色空格（第 1 次静默）；计数即清', () => {
    const { h, g } = mkGame('fm-wrong');
    const game = h.game;
    game.setFlowModifiers({ selectedIdleDelayMs: 10000, locateEnabled: false }); // 防选中自动脉冲在等待冷却期间抢发
    game.giveTrayBead(2);
    game.giveTrayBead(2);
    expect(game.selectTraySlot(0)).toBe(true); // 锚 = 色 2（t≈0 刷新有效操作时间戳）
    h.advance(6.1); // 越过双闸门：距提示/有效操作 ≥ 6000ms（rank 0），且未到 10s 兜底
    expect(g._runClockMs).toBeGreaterThanOrEqual(6000);
    expect(game.snapshot.locatePulseSource).toBe(0);
    expect(game.tapGridCell(0, 0)).toBe(false); // base1 空格 ⇒ 错色拒填 ①
    expect(g._wrongStreak).toBe(1);
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(0); // 第 1 次不骚扰
    expect(game.tapGridCell(0, 3)).toBe(false); // 错色拒填 ② ⇒ 轻提示
    expect(g._wrongStreak).toBe(0);
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(2); // 轻提示腿
    expect(game.snapshot.locatePulseKind).toBe(1); // 同色最近空格
    expect(g._lastAnyHintMs).toBeGreaterThanOrEqual(6000); // 弹出即刷新任意提示时间戳
  });

  it('错点双闸门：距有效操作 < 2500ms 拦截；距上次提示 < 6000ms（rank 0）拦截；rank>=2 用寻珠冷却', () => {
    // ① 距有效操作 < 2500ms（即使提示冷却已远超 6000ms）⇒ 不弹
    const a = mkGame('fm-gate-valid');
    const ga = a.h.game;
    ga.setFlowModifiers({ selectedIdleDelayMs: 10000, locateEnabled: false });
    ga.giveTrayBead(2);
    ga.giveTrayBead(2);
    expect(ga.selectTraySlot(0)).toBe(true);
    a.h.advance(6.1);
    expect(ga.selectTraySlot(0)).toBe(true); // 幂等再按亦刷新 `_lastValidActionMs`
    a.h.advance(1 / 60);
    ga.tapGridCell(0, 0);
    a.h.advance(1 / 60);
    ga.tapGridCell(0, 3);
    a.h.advance(1 / 60);
    expect(ga.snapshot.locatePulseSource).toBe(0);
    expect(a.hints.length).toBe(0);

    // ② 距上次提示 < 6000ms（rank 0）⇒ 拦截；有效操作早已过 2500ms
    const b = mkGame('fm-gate-hint');
    const gb = b.h.game;
    gb.setFlowModifiers({ selectedIdleDelayMs: 10000, locateEnabled: false });
    gb.giveTrayBead(2);
    gb.giveTrayBead(2);
    expect(gb.selectTraySlot(0)).toBe(true);
    b.h.advance(6.1);
    expect(gb.triggerLocateHint()).toBe(true); // 刷新 `_lastAnyHintMs`（source=1）
    expect(b.hints.length).toBe(1);
    b.h.advance(1 / 60);
    gb.tapGridCell(0, 0);
    b.h.advance(1 / 60);
    gb.tapGridCell(0, 3);
    b.h.advance(1 / 60);
    expect(gb.snapshot.locatePulseSource).not.toBe(2); // 未弹轻提示环
    expect(b.hints.filter((p) => p.source === 2).length).toBe(0);

    // ③ rank 2 起闸门改用本局寻珠冷却（默认 4500ms）：距提示 4.6s 即可弹
    const c = mkGame('fm-gate-rank2');
    const gc = c.h.game;
    gc.setApprenticeRank(2);
    gc.setFlowModifiers({ selectedIdleDelayMs: 10000, locateEnabled: false });
    gc.giveTrayBead(2);
    gc.giveTrayBead(2);
    expect(gc.selectTraySlot(0)).toBe(true);
    c.h.advance(6.1);
    expect(gc.triggerLocateHint()).toBe(true);
    c.h.advance(4.6); // 距上次提示 ≈ 4760ms >= 4500
    gc.tapGridCell(0, 0);
    c.h.advance(1 / 60);
    gc.tapGridCell(0, 3);
    c.h.advance(1 / 60);
    expect(gc.snapshot.locatePulseSource).toBe(2);
    expect(gc.snapshot.locatePulseKind).toBe(1);
  });

  it('点 `void` 空白 ⇒ 保护带内吸收不卸锚；带外静默取消 + 110ms 缓落零命令；无锚盲点 3 次轻亮', () => {
    const { h, g, commands } = mkGame('fm-void', PATTERN_VOID);
    const game = h.game;
    game.setFlowModifiers({ idleDelayMs: 10000, selectedIdleDelayMs: 10000, idleEndgameMaxUnplaced: 0, locateEnabled: false }); // 等冷却期间不弹兜底
    game.grid.fill(0, 0, 2); // 错位可动珠（(0,1) base2 空格 = 其家）
    expect(game.selectBoardBead(0, 0)).toBe(true);
    h.advance(1 / 60);
    expect(game.snapshot.boardSelectedRow).toBe(0);
    const lay = gridLayoutFor(6, 5);
    const near = gridPoint(h, 0, 5); // void 格心：距左侧非 void 格矩形仅 17px < 28px 保护带
    game.tapDesign(near.x, near.y);
    expect(game.snapshot.boardSelectedRow).toBe(0); // 带内静默吸收，绝不误卸锚珠
    expect(g._fx._deselectDropKind).toBe(0);
    const far = { x: lay.left + 5 * lay.pitch + lay.cell, y: lay.rowCenterY(0) }; // 距最近非 void 格 32px
    expect(isVoidTapBeyondGuardBand(far.x, far.y, game.grid, lay)).toBe(true);
    const commandsBefore = commands.length; // `selectBoardBead` 旁路命令本身计录
    game.tapDesign(far.x, far.y);
    expect(g._fx._deselectDropKind).toBe(1);
    expect(g._fx._deselectDropElapsedMs).toBe(0); // 110ms 缓落刚挂上
    expect(commands.length).toBe(commandsBefore); // ⛔ 取消不算动作、不进录像
    h.advance(1 / 60);
    expect(game.snapshot.boardSelectedRow).toBe(-1);
    // 无锚态再点 `void`（带外）⇒ 走既有 5c 口径，计入盲点（3 次 ⇒ 轻亮错位珠）
    h.advance(6.1); // 越过错点双闸门（距提示/有效操作 ≥ 6000ms）
    expect(g._runClockMs).toBeGreaterThanOrEqual(6000);
    game.tapDesign(far.x, far.y);
    game.tapDesign(far.x, far.y);
    expect(g._blindStreak).toBe(2);
    game.tapDesign(far.x, far.y);
    expect(g._blindStreak).toBe(0);
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(2);
    expect(game.snapshot.locatePulseKind).toBe(3); // 轻亮可动错位珠
  });

  it('开局 `定心印` 到点轻亮一次（不软选抢锚）；首次落点即撤', () => {
    const armed = mkGame('fm-opening-fire');
    armed.h.game.setFlowModifiers({ openingHintDelayMs: 3000 });
    armed.h.game.goToLevel(0);
    armed.h.game.grid.fill(0, 0, 2);
    expect(armed.g._openingHintMs).toBe(3000);
    armed.h.advance(3.1);
    expect(armed.g._openingHintMs).toBe(-1);
    expect(armed.hints.length).toBe(1);
    expect(armed.h.game.snapshot.locatePulseSource).toBe(2);
    expect(armed.h.game.snapshot.boardSelectedRow).toBe(-1); // ⛔ 不代软选

    const early = mkGame('fm-opening-cancel');
    early.h.game.setFlowModifiers({ openingHintDelayMs: 3000 });
    early.h.game.goToLevel(0);
    early.h.game.grid.fill(0, 0, 2);
    const q = gridPoint(early.h, 0, 2);
    early.h.game.tapDesign(q.x, q.y); // 首个盘面落点 ⇒ 即撤
    expect(early.g._openingHintMs).toBe(-1);
    early.h.advance(3.5);
    expect(early.hints.length).toBe(0);
  });
});

describe('[WXG-T-1349 · spec §6] 告急迟滞、声景联动与失败归因', () => {
  it('`T_vis=15s`：进入即退让 BGM；16s 维持、18s 才退出并恢复音量 1', () => {
    const { h, g } = mkGame('fm-urgent');
    const game = h.game;
    const volumes: (number | undefined)[] = [];
    const audio = h.services.audio as unknown as { play(c: string, o?: { volume?: number }): void };
    const orig = audio.play.bind(audio);
    audio.play = (c, o) => { volumes.push(o?.volume); orig(c, o); };
    g._timer._total = 150;
    expect(game.snapshot.showLocateHint).toBe(true); // D2=C 寻珠常驻默认开
    g._timer._remaining = 15;
    h.advance(1 / 60);
    expect(g._urgentVisual).toBe(true);
    expect(volumes[volumes.length - 1]).toBe(URGENT_BGM_DUCK_VOLUME);
    const duckCount = volumes.length;
    h.advance(0.2); // 幂等门闩：同档不重放
    expect(volumes.length).toBe(duckCount);
    g._timer._remaining = 16; // 加时跳档但在 +2s 迟滞内 ⇒ 维持
    h.advance(1 / 60);
    expect(g._urgentVisual).toBe(true);
    g._timer._remaining = 18.5; // > 15 + 2 ⇒ 退出并恢复音量 1
    h.advance(1 / 60);
    expect(g._urgentVisual).toBe(false);
    expect(volumes[volumes.length - 1]).toBe(1);
  });

  it('收官音阶：全盘未归位 ≤10 颗 ⇒ 基调 `+1` 档；11 颗 ⇒ 回 0', () => {
    const { h, g } = mkGame('fm-endgame-audio');
    const game = h.game;
    for (let i = 0; i < 10; i++) game.grid.fill(Math.floor(i / 6), i % 6, (i % 4) + 5);
    expect(g._unplacedTotal()).toBe(10);
    h.advance(1 / 60);
    expect(g._fx._endgameAudioOffset).toBe(1);
    game.grid.fill(1, 4, 9); // 第 11 颗 ⇒ 出收官期
    expect(g._unplacedTotal()).toBe(11);
    h.advance(1 / 60);
    expect(g._fx._endgameAudioOffset).toBe(0);
  });

  it('计时归零 ⇒ `level:failed` 同点发 `level_fail_reason`（扁平基元字段）', () => {
    const { h, g, fails } = mkGame('fm-fail');
    const game = h.game;
    game.grid.fill(0, 0, 2);
    g._timer._remaining = 0.01;
    h.advance(0.1);
    expect(h.count('level:failed')).toBe(1);
    expect(fails[0]).toMatchObject({
      reason: 'timeout',
      mode: 'normal',
      remainingUnplaced: 1,
      trayHolding: 0,
      trayFull: false,
    });
    expect(fails[0]).toHaveProperty('levelId');
  });
});

// ─────────────── 盲审返工队列 `[WXG-T-1349 · T-Fix-01..05]`（tasks.md Review Fix Queue）───────────────

/** 盘面上某色的全部家格（`!void && colorIdx === color`）。 */
function homesOf(grid: Harness['game']['grid'], color: number) {
  const out: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c);
      if (cell && !cell.void && cell.colorIdx === color) out.push({ row: r, col: c });
    }
  }
  return out;
}

describe('[WXG-T-1349 · T-Fix] 返工队列（盲审 5 项 P1）', () => {
  it('T-Fix-01 开冲刺 ⇒ 修饰器按 sprint 重解析 + 局态随 `_setupLevel` 同式复位', () => {
    const { h, g } = mkGame('fix-sprint-reset');
    h.game.setFlowModifiers(full); // 个人满配（钳位后仍带寻珠 / 定心印 / B 档）
    h.game.goToLevel(0);
    expect(g._flowModifiers.locateEnabled).toBe(true);
    expect(g._openingHintMs).toBe(3000);
    // 脏化上一局现场（⛔ 串进冲刺局）
    g._urgentVisual = true;
    g._locateCooldownMs = 3000;
    g._idleMs = 1234;
    g._idleHintCount = 2;
    h.game.startSprint();
    expect(g._flowModifiers).toStrictEqual(TIER0_FLOW_MODIFIERS); // ⛔ 继承普通关个人档
    expect(g._idleNeedMs).toBe(TIER0_FLOW_MODIFIERS.idleDelayMs);
    expect(g._openingHintMs).toBe(-1);
    expect(g._urgentVisual).toBe(false);
    expect(g._locateCooldownMs).toBe(0);
    expect(g._idleMs).toBe(0);
    expect(g._idleHintCount).toBe(0);
    h.advance(1 / 60);
    expect(h.game.snapshot.showLocateHint).toBe(true); // D2=C：冲刺 0 阶基准也默认开启
  });

  it('T-Fix-02 离开 playing（超时失败）⇒ 同帧恢复 BGM 常态音量并清告急闩锁', () => {
    const { h, g } = mkGame('fix-duck-restore');
    const volumes = duckVolumes(h);
    g._timer._total = 150;
    g._timer._remaining = 15;
    h.advance(1 / 60);
    expect(g._urgentVisual).toBe(true);
    expect(volumes[volumes.length - 1]).toBe(URGENT_BGM_DUCK_VOLUME);
    g._timer._remaining = 0.01;
    h.advance(0.1);
    expect(h.count('level:failed')).toBe(1);
    expect(g._urgentVisual).toBe(false);
    expect(g._settings._bgmDucked).toBe(false);
    expect(volumes[volumes.length - 1]).toBe(1); // 退让已解除
  });

  it('T-Fix-02 换曲即清退让闩锁（否则后续告急因幂等门永不再退让）', () => {
    const { h, g } = mkGame('fix-duck-switch');
    const volumes = duckVolumes(h);
    g._timer._total = 150;
    g._timer._remaining = 15;
    h.advance(1 / 60);
    expect(volumes[volumes.length - 1]).toBe(URGENT_BGM_DUCK_VOLUME);
    g._settings.switchBgm('bgm-other'); // 新曲以音量 1 重播 ⇒ 闩锁必须归位（不带 volume ⇒ 不入列）
    expect(g._settings._bgmDucked).toBe(false);
    g._urgentVisual = false;
    g._timer._remaining = 20; // 出档（> 15 + 2）
    h.advance(1 / 60);
    expect(g._urgentVisual).toBe(false);
    g._timer._remaining = 5; // 再入档 ⇒ 必须重新退让
    h.advance(1 / 60);
    expect(g._urgentVisual).toBe(true);
    expect(volumes[volumes.length - 1]).toBe(URGENT_BGM_DUCK_VOLUME);
  });

  it('T-Fix-02 禅意局隔离：计时读数濒死也不进告急档、零 BGM 退让', () => {
    const { h, g } = mkGame('fix-zen-no-urgent');
    const volumes = duckVolumes(h);
    h.game.startZenLevel(0);
    for (let i = 0; i < 30; i++) {
      g._timer._total = 150;
      g._timer._remaining = 5; // 禅意无倒计时 ⇒ 读数不参与迟滞判据
      h.advance(1 / 60);
      expect(g._urgentVisual).toBe(false);
    }
    expect(volumes).not.toContain(URGENT_BGM_DUCK_VOLUME);
    expect(g._settings._bgmDucked).toBe(false);
    h.advance(1 / 60);
    expect(h.game.snapshot.hintStyleTier).toBe(DEFAULT_RUN_FLOW_MODIFIERS.hintStyleTier); // ⛔ 误升 B 污染 urgent 埋点
  });

  it('T-Fix-03 齐色落子 ⇒ 烫环挂在该落子格；收官那一手不叠', () => {
    const { h } = mkGame('fix-color-ring');
    const game = h.game;
    const homes = homesOf(game.grid, 1);
    const last = homes.pop()!;
    for (const p of homes) game.grid.fill(p.row, p.col, 1);
    game.giveTrayBead(1);
    expect(game.selectTraySlot(0)).toBe(true);
    expect(game.tapGridCell(last.row, last.col)).toBe(true);
    expect(until(h, () => {
      const s = game.snapshot;
      return s.colorCompleteRingRow === last.row && s.colorCompleteRingCol === last.col;
    })).toBe(true);
    h.advance(1 / 60);
    const s = game.snapshot;
    expect(s.colorCompleteRingColorIdx).toBe(1);
    expect(s.colorCompleteRingProgress).toBeGreaterThan(0);
    expect(s.colorCompleteRingProgress).toBeLessThanOrEqual(1);

    // 全盘收官：最后一手令 `grid.isComplete()` ⇒ `_maybeColorCue` 早退（让位 G4 波浪），不挂环
    const done = mkGame('fix-color-ring-final');
    const dg = done.h.game;
    const all = homesOf(dg.grid, 1).concat(homesOf(dg.grid, 2), homesOf(dg.grid, 3), homesOf(dg.grid, 4));
    const tail = all[all.length - 1]!;
    for (const p of all) {
      if (p.row !== tail.row || p.col !== tail.col) dg.grid.fill(p.row, p.col, dg.grid.cell(p.row, p.col)!.colorIdx);
    }
    dg.giveTrayBead(dg.grid.cell(tail.row, tail.col)!.colorIdx);
    expect(dg.selectTraySlot(0)).toBe(true);
    expect(dg.tapGridCell(tail.row, tail.col)).toBe(true);
    expect(until(done.h, () => dg.grid.isComplete())).toBe(true);
    done.h.advance(1 / 60);
    expect(dg.snapshot.colorCompleteRingRow).toBe(-1);
  });

  it('T-Fix-04 `hintStyleTier` 动态升 B：告急 / 濒满槽 / 残局任一命中（标量零分配）', () => {
    const a = mkGame('fix-tier-idle');
    a.h.advance(1 / 60);
    expect(a.h.game.snapshot.hintStyleTier).toBe('A'); // 默认档 + 无残局 + 槽位宽裕

    const personal = mkGame('fix-tier-personal');
    personal.h.game.setFlowModifiers({ hintStyleTier: 'B' });
    personal.h.advance(1 / 60);
    expect(personal.h.game.snapshot.hintStyleTier).toBe('B');

    const endgame = mkGame('fix-tier-endgame');
    endgame.h.game.grid.fill(0, 0, 2); // 1 颗错位 ≤ `idleEndgameMaxUnplaced`
    expect(endgame.h.game.tray.freeCount).toBeGreaterThan(SMART_URGENT_FREE_SLOTS);
    endgame.h.advance(1 / 60);
    expect(endgame.h.game.snapshot.hintStyleTier).toBe('B');

    const tray = mkGame('fix-tier-tray');
    tray.h.game.setFlowModifiers({ idleEndgameMaxUnplaced: 1 }); // ⛔ 走残局腿
    let guard = 0;
    while (tray.h.game.tray.freeCount > SMART_URGENT_FREE_SLOTS && guard++ < 40) {
      tray.h.game.tray.insertGrouped((guard % 4) + 1);
    }
    expect(tray.h.game.tray.freeCount).toBe(SMART_URGENT_FREE_SLOTS);
    expect(tray.g._unplacedTotal()).toBeGreaterThan(1);
    tray.h.advance(1 / 60);
    expect(tray.h.game.snapshot.hintStyleTier).toBe('B');

    const urgent = mkGame('fix-tier-urgent');
    urgent.g._timer._total = 150;
    urgent.g._timer._remaining = 15;
    urgent.h.advance(1 / 60);
    expect(urgent.g._urgentVisual).toBe(true);
    expect(urgent.h.game.snapshot.hintStyleTier).toBe('B');
  });

  it('T-Fix-05 带内棋盘外空白 ⇒ 静默取消选中（零命令、不计盲点、不结算闲置）', () => {
    const { h, g, commands } = mkGame('fix-void-band'); // PATTERN = 满矩形，盘面无 `.` 格
    const game = h.game;
    game.grid.fill(0, 0, 2);
    expect(game.selectBoardBead(0, 0)).toBe(true);
    h.advance(1 / 60);
    expect(game.snapshot.boardSelectedRow).toBe(0);
    const x = 5; // 盘左缘外
    const y = gridPoint(h, 2, 2).y;
    expect(y).toBeGreaterThanOrEqual(PUZZLE_BAND.yMin);
    expect(y).toBeLessThanOrEqual(PUZZLE_BAND.yMax);
    expect(g._hitGridCell(x, y)).toBeNull();
    const before = commands.length;
    game.tapDesign(x, y);
    expect(g._fx._deselectDropKind).toBe(1); // 与 `.` 空格同口径 110ms 缓落
    expect(g._fx._deselectDropElapsedMs).toBe(0);
    expect(commands.length).toBe(before); // ⛔ 不进录像
    expect(g._blindStreak).toBe(0); // ⛔ 不计盲点
    h.advance(1 / 60);
    expect(game.snapshot.boardSelectedRow).toBe(-1);
  });

  it('T-Fix-05 寻珠钮：`showLocateHint` 开 ⇒ 真链触发进冷却；托管中先接管吞点击', () => {
    const { h, g, hints } = mkGame('fix-locate-btn');
    const game = h.game;
    game.giveTrayBead(2);
    expect(game.selectTraySlot(0)).toBe(true);
    game.setFlowModifiers({ locateEnabled: true });
    h.advance(1 / 60);
    expect(game.snapshot.showLocateHint).toBe(true);
    const cx = LOCATE_HINT_HIT_RECT.x + LOCATE_HINT_HIT_RECT.w / 2;
    const cy = LOCATE_HINT_HIT_RECT.y + LOCATE_HINT_HIT_RECT.h / 2;
    expect(game.tapDesign(cx, cy)).toBe(true);
    expect(hints.length).toBe(1);
    expect(g._locateCooldownMs).toBeGreaterThan(0);
    // 托管中再点 ⇒ 玩家接管（吞点击、⛔ 不触发寻珠）
    game.setAssist('bot');
    g._locateCooldownMs = 0;
    expect(game.tapDesign(cx, cy)).toBe(false); // swallowed ⇒ 不计消费、不进寻珠
    expect(hints.length).toBe(1);
    h.advance(1 / 60);
    expect(game.snapshot.assist).toBe('off');
  });
});

// ─────────────── 盲审返工队列 `[WXG-T-1351 · T-Fix-02]`（tasks.md Review Fix Queue）───────────────

describe('[WXG-T-1351 · T-Fix-02] 错点双闸门冷却运行期缺陷回归', () => {
  it('新局 t<6s 零历史提示：连续 2 次错点可立即触发提示（_lastAnyHintMs = -Infinity）', () => {
    const { h, g } = mkGame('fix1351-new-run');
    const game = h.game;
    expect(g._lastAnyHintMs).toBe(Number.NEGATIVE_INFINITY);
    game.setFlowModifiers({ selectedIdleDelayMs: 10000, locateEnabled: false });
    game.giveTrayBead(2);
    game.giveTrayBead(2);
    expect(game.selectTraySlot(0)).toBe(true); // t≈0 刷新有效操作
    h.advance(2.6);
    expect(g._runClockMs).toBeGreaterThanOrEqual(2500);
    expect(g._runClockMs).toBeLessThan(6000);
    expect(game.tapGridCell(0, 0)).toBe(false); // base1 空格 ⇒ 错色拒填 ①
    h.advance(1 / 60);
    expect(game.tapGridCell(0, 3)).toBe(false); // base4 空格 ⇒ 错色拒填 ②
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(2);
    expect(g._lastAnyHintMs).toBeGreaterThanOrEqual(2500);
  });

  it('兜底 pickIdleHints 弹环刷新 _lastAnyHintMs：6000ms 内错点轻提示被抑制', () => {
    const { h, g } = mkGame('fix1351-idle-refresh');
    const game = h.game;
    const hintEvents: unknown[] = [];
    h.services.events.on('hint_triggered', (p) => { hintEvents.push(p); });
    game.setFlowModifiers({ idleDelayMs: 4500, selectedIdleDelayMs: 10000, idleEndgameMaxUnplaced: 0, locateEnabled: false });
    game.grid.fill(0, 0, 2);
    game.grid.fill(0, 1, 3);
    game.grid.fill(0, 2, 4);
    game.grid.fill(0, 3, 1);
    game.grid.fill(0, 4, 2);
    expect(until(h, () => g._idleHintCount > 0)).toBe(true);
    const hintAt = g._lastAnyHintMs;
    expect(hintAt).toBeGreaterThanOrEqual(4500);
    game.giveTrayBead(2);
    expect(game.selectTraySlot(0)).toBe(true); // 锚 = 色 2
    h.advance(2.6); // 距有效操作 2600ms >= 2500；距兜底弹环 < 6000 ⇒ 仍拦
    expect(game.tapGridCell(1, 1)).toBe(false); // base3 空格 ⇒ 错色拒填 ①
    h.advance(1 / 60);
    expect(game.tapGridCell(1, 2)).toBe(false); // base4 空格 ⇒ 错色拒填 ②
    h.advance(1 / 60);
    expect(g._lastAnyHintMs).toBe(hintAt); // 未弹出 ⇒ 不刷新
    expect(hintEvents.length).toBe(0);
    // 越过兜底弹环 6000ms 后再次连错 2 次 ⇒ 放行
    h.advance(3.5);
    expect(g._runClockMs - hintAt).toBeGreaterThanOrEqual(6000);
    expect(game.tapGridCell(1, 1)).toBe(false);
    h.advance(1 / 60);
    expect(game.tapGridCell(1, 2)).toBe(false);
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(2);
  });

  it('soft 软选（selectTraySlot / selectBoardBead soft=true）不刷新 _lastValidActionMs', () => {
    const { h, g } = mkGame('fix1351-soft');
    const game = h.game;
    game.grid.fill(0, 0, 2); // (0,0) 错位可动珠
    game.giveTrayBead(2);
    h.advance(1);
    const before = g._lastValidActionMs;
    expect(game.selectTraySlot(0, true)).toBe(true);
    expect(g._lastValidActionMs).toBe(before);
    expect(game.selectBoardBead(0, 0, true)).toBe(true);
    expect(g._lastValidActionMs).toBe(before);
    // 手动操作仍刷新
    h.advance(1);
    expect(game.selectTraySlot(0)).toBe(true);
    expect(g._lastValidActionMs).toBe(g._runClockMs);
  });

  it('daily 模式屏蔽学徒阶：rank=2 仍按 0 阶 6000ms 闸门判', () => {
    const { h, g, hints } = mkGame('fix1351-daily-rank');
    const game = h.game;
    game.startDailyLevel(0, '2026-12-21');
    game.setApprenticeRank(2);
    g._lastAnyHintMs = 0; // 已知上次提示时刻，便于区分 6000ms / 7000ms 门槛
    game.giveTrayBead(2);
    game.giveTrayBead(2);
    expect(game.selectTraySlot(0)).toBe(true);
    h.advance(6.1);
    expect(g._runClockMs).toBeGreaterThanOrEqual(6000);
    expect(g._runClockMs).toBeLessThan(7000);
    expect(game.tapGridCell(1, 1)).toBe(false);
    h.advance(1 / 60);
    expect(game.tapGridCell(1, 2)).toBe(false);
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseSource).toBe(2);
    expect(hints.some((p) => p.source === 2)).toBe(true);
  });
});

