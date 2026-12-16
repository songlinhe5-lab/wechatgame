/**
 * `[WXG-T-1153 · TODO-FLOW-06]` 首关 15 秒零文字 3 步软引导 —— spec §6 八场景验收。
 *
 * 纪律：真实首关用 `LEVELS`（id=1 触发门）；算法优选用纯函数构造（K-152：断言按**系统规则**
 * 写，⛔ 把本版夹具快照当不变量）；渲染断言用**开/关同构快照 diff**（K-051：新增图元数
 * 由 diff 重算，⛔ 推断）；随机性不涉及，落子全走公开命令。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type CircleCommand, type DrawCommand, type Storage } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { LEVELS } from '../src/config/levels.js';
import {
  DESIGN_H,
  DESIGN_W,
  HINT_PULSE_MS,
  TRAY_COLS,
  trayLayout,
  trayPreviewFits,
} from '../src/config/tuning.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import { BeadsGame } from '../src/game/beads-game.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import type { BeadsLevelRaw } from '../src/config/levels.js';
import {
  ONBOARDING_AUTONOMOUS_BEADS,
  ONBOARDING_AUTONOMOUS_GROUPS,
  isAutonomousOnboardingComplete,
  resolveOnboardingGuide,
  type OnboardingGuideInput,
  type OnboardingGuideResult,
} from '../src/systems/onboarding.js';

// ────────────────────────────────────────────────────────────── 基建夹具 ──

function newStorage(): Storage {
  return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

interface WriteLog { key: string; kind: 'set' | 'remove' }

/** 写档计数（同 `save-identity-boot` / `in-level-snapshot` 判例手法，⛔ 新造观测面）。 */
function spyStorage(inner: Storage): { storage: Storage; log: WriteLog[] } {
  const log: WriteLog[] = [];
  const storage: Storage = {
    get: (k: string) => inner.get(k),
    set: (k: string, v: string) => { log.push({ key: k, kind: 'set' }); inner.set(k, v); },
    remove: (k: string) => { log.push({ key: k, kind: 'remove' }); inner.remove(k); },
    keys: () => inner.keys(),
    clear: () => inner.clear(),
  };
  return { storage, log };
}

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

/** 同构「引导关闭」对照帧：触发门四字段归位 ⇒ 与激活帧的图元差 = 本单渲染挂点净增量。 */
function offFrame(s: BeadsSnapshot): BeadsSnapshot {
  return { ...s, onboarding: false, onboardingStep: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };
}

/**
 * [WXG-T-1174 · 复审 P2-a] 步帧隔离：浅拷只隔离标量；投影对 `cells` / `traySlots`
 * 是**原地复写同一批对象**（snapshot-projection 稳定缓冲），不深拷这两层则
 * 中间步帧仍渲染末态网格/托盘。测试专用，⛔ 不进运行时热路径。
 */
function frameCopy(s: BeadsSnapshot): BeadsSnapshot {
  return {
    ...s,
    cells: s.cells.map((c) => ({ ...c })),
    traySlots: s.traySlots.map((t) => ({ ...t })),
  };
}

const ringRects = (cmds: readonly DrawCommand[]): DrawCommand[] =>
  cmds.filter((c) => c.kind === 'rect' && c.stroke === DEFAULT_PALETTE.hintBlue);
/** [WXG-T-1173 划线] 原 `drawOnboardingTapRipple` 产物探测：外扩圆已删 ⇒ 本过滤恒空，留作反证锚点。 */
const rippleCircles = (cmds: readonly DrawCommand[]): CircleCommand[] =>
  cmds.filter(
    (c): c is CircleCommand => c.kind === 'circle'
      && typeof c.stroke === 'string'
      && c.stroke.startsWith(withAlpha(DEFAULT_PALETTE.hintBlue, 0).slice(0, -2)),
  );
const textCmds = (cmds: readonly DrawCommand[]): DrawCommand[] =>
  cmds.filter((c) => c.kind === 'text');

const cellAt = (s: BeadsSnapshot, r: number, c: number) => s.cells[r * s.gridCols + c]!;

function traySlotPoint(game: BeadsGame, slot: number): { x: number; y: number } {
  const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
  const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
  const lay = trayLayout(rows, game.tuning.width);
  return { x: lay.slotCenterX(slot % TRAY_COLS), y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)) };
}

/** 托盘同色 `count` 颗成组 → 选中 → 点 `(row, col)` 归位（自主落子腿，⛔ 不经 hint）。 */
function placeGroup(game: BeadsGame, color: number, count: number, row: number, col: number): boolean {
  let firstSlot = -1;
  for (let i = 0; i < count; i++) {
    const slot = game.giveTrayBead(color);
    if (slot < 0) return false;
    if (firstSlot < 0) firstSlot = slot;
  }
  if (!game.selectTraySlot(firstSlot)) return false;
  return game.tapGridCell(row, col);
}

/** 纯函数输入构造器（场景 2/8 用，零游戏实例）。 */
function guideInput(
  rows: number,
  cols: number,
  cells: OnboardingGuideInput['cells'],
  slots: OnboardingGuideInput['traySlots'],
  extra: Partial<OnboardingGuideInput> = {},
): OnboardingGuideInput {
  return {
    gridRows: rows,
    gridCols: cols,
    cells,
    traySlots: slots,
    boardSelectedRow: -1,
    boardSelectedCol: -1,
    activeColorIdx: -1,
    emptyColorMask: 0,
    ...extra,
  };
}
const filled = (colorIdx: number, beadColorIdx: number) => ({
  void: false, state: 'filled' as const, colorIdx, beadColorIdx,
});
const empty = (colorIdx: number) => ({ void: false, state: 'empty' as const, colorIdx, beadColorIdx: 0 });
const freeSlot = () => ({ state: 'free' as const, colorIdx: 0 });

// ────────────────────────────────────────────────────────── 场景 1（真实闭环）──

describe('WXG-T-1153 §6-1：真实首关 L00001 完整 3 步闭环直填退场', () => {
  it('Step 0 → 1 → 2a → 2b → 直填落盘，指针与步号逐拍吻合', () => {
    const storage = newStorage();
    const key = 'wxgame.beads.test.t1153-s1';
    const h = createBeadsHarness({ levels: LEVELS, saveKey: key, storage });
    h.advance(1 / 60);
    let s = h.game.snapshot;
    expect(s.phase).toBe('playing');
    expect(s.onboarding).toBe(true);
    expect(s.onboardingStep).toBe(0);
    expect(s.guideSlot).toBe(-1);
    const t0 = cellAt(s, s.hintRow, s.hintCol);
    expect(t0.state, 'Step 0 目标 = 有珠格').toBe('filled');
    expect(t0.beadColorIdx).not.toBe(t0.colorIdx);

    // ① 选 Step 0 错位珠 ⇒ Step 1 指最前空槽
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(s.boardSelectedRow).toBeGreaterThanOrEqual(0);
    expect(s.onboardingStep).toBe(1);
    expect(s.hintRow).toBe(-1);
    expect(s.guideSlot).toBeGreaterThanOrEqual(0);

    // ② 点空槽取回露洞 ⇒ Step 2a 指可直填错位珠（大块按容量部分收纳）
    const gp = traySlotPoint(h.game, s.guideSlot);
    h.game.tapDesign(gp.x, gp.y); // 取回走 4b（tapDesign 返回值仅「相位/消费」语义 ⇒ 断言看状态）
    s = h.game.snapshot;
    // ⚠ 大块按容量**部分收纳** ⇒ 余珠仍留 board 锚（2C 语义，spec §3 不动 2C 逻辑）。
    expect(s.onboardingStep).toBe(2);
    expect(s.guideSlot).toBe(-1);
    const bBead = cellAt(s, s.hintRow, s.hintCol);
    expect(bBead.state, '2a 目标 = 错位珠').toBe('filled');
    expect(bBead.beadColorIdx).not.toBe(bBead.colorIdx);
    expect(s.traySlots.filter((x) => x.state !== 'free').length, '取回后托盘非空')
      .toBeGreaterThan(0);

    // ③ 选 2a 珠 ⇒ 2b 指最近同色空洞（spec §3 优先级①）
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(s.onboardingStep).toBe(2);
    const hole = cellAt(s, s.hintRow, s.hintCol);
    expect(hole.state, '2b 目标 = 空洞').toBe('empty');
    expect(hole.colorIdx, '洞底色 = 选中珠色').toBe(bBead.beadColorIdx);

    // ④ 点洞 ⇒ 盘内直填落地 ⇒ 退场 + 落盘
    expect(h.game.tapGridCell(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(s.onboarding).toBe(false);
    expect(s.onboardingStep).toBe(-1);
    expect(s.hintRow).toBe(-1);
    expect(s.hintCol).toBe(-1);
    expect(s.guideSlot).toBe(-1);
    expect(JSON.parse(String(storage.get(key)))['onboarded']).toBe(true);
  });
});

// ────────────────────────────────────────────────────────── 场景 2（起点优选）──

describe('WXG-T-1153 §6-2：Step 0 优选小块（可闭环 + 组小）vs 纯大块回落', () => {
  /** 5×6 全 filled 盘：小块 = (0,0)/(0,1) 两颗；大块 = 行 1–3 全 12 + 行 4 前 3 = 15 颗。 */
  function mixedInput(withSmall: boolean): OnboardingGuideInput {
    const rows = 5;
    const cols = 6;
    const cells: { void: boolean; state: 'filled' | 'empty' | 'locked'; colorIdx: number; beadColorIdx: number }[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const base = [1, 2, 3, 1, 2, 3][c]!;
        let bead = base;
        if (withSmall && r === 0 && c === 0) bead = 2;
        else if (withSmall && r === 0 && c === 1) bead = 1;
        else if (r >= 1 && r <= 3) bead = base === 1 ? 2 : 1;
        else if (r === 4 && c <= 2) bead = base === 1 ? 2 : 1;
        cells.push(filled(base, bead));
      }
    }
    return guideInput(rows, cols, cells, [freeSlot(), freeSlot(), freeSlot(), freeSlot()]);
  }

  it('混合盘：Step 0 指向 2 颗小块（行主序 + 组小优先）', () => {
    const out: OnboardingGuideResult = { step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };
    resolveOnboardingGuide(mixedInput(true), out);
    expect(out.step).toBe(0);
    expect(out.hintRow, '小块在行 0 ⇒ 优先于大块行 1+').toBe(0);
    expect(out.hintCol).toBeLessThanOrEqual(1);
    expect(out.guideSlot).toBe(-1);
  });

  it('纯大块盘：Step 0 按行主序落在首个可闭环块', () => {
    const out: OnboardingGuideResult = { step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };
    resolveOnboardingGuide(mixedInput(false), out);
    expect(out.step).toBe(0);
    expect(out.hintRow, '无小块 ⇒ 行主序首块落在行 1').toBe(1);
  });

  it('[WXG-T-1318] 自落位守卫：链不闭环降级行主序，交换对入闭环优选', () => {
    const out: OnboardingGuideResult = { step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };
    // 链 3→9→7（(0,0) 底5珠7、(0,1) 底9珠3、(0,2) 底7珠9）：旧判据色 3/色 9 均「露洞」
    // ⇒ 闭环首选 (0,1)；但拿开色 3 后它自己无家（无底色 3 的错位珠）⇒ 新判据全排除，
    // 降级行主序首个错位格 (0,0)。
    const chain = [filled(5, 7), filled(9, 3), filled(7, 9)];
    resolveOnboardingGuide(guideInput(1, 3, chain, [freeSlot(), freeSlot()]), out);
    expect(out.step).toBe(0);
    expect([out.hintRow, out.hintCol], '链不闭环 ⇒ 降级首格而非 (0,1)').toEqual([0, 0]);
    // (0,2) 改底色 3 ⇒ 色 3/色 9 成双色交换对（对方格底色 = 本珠珠色）⇒ 闭环优选 (0,1)。
    const loop = [filled(5, 7), filled(9, 3), filled(3, 9)];
    resolveOnboardingGuide(guideInput(1, 3, loop, [freeSlot(), freeSlot()]), out);
    expect(out.step).toBe(0);
    expect([out.hintRow, out.hintCol], '交换对 ⇒ 闭环候选').toEqual([0, 1]);
  });

  it('真实 L00001：Step 0 落在有效错位珠，点空槽部分取回后稳定推进 Step 2', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1153-s2' });
    h.advance(1 / 60);
    let s = h.game.snapshot;
    expect(s.onboardingStep).toBe(0);
    expect(cellAt(s, s.hintRow, s.hintCol).state).toBe('filled');
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(s.onboardingStep).toBe(1);
    const gp = traySlotPoint(h.game, s.guideSlot);
    h.game.tapDesign(gp.x, gp.y); // 取回走 4b（tapDesign 返回值仅「相位/消费」语义 ⇒ 断言看状态）
    s = h.game.snapshot;
    expect(s.onboardingStep, '取回露洞后稳定进入 Step 2').toBe(2);
    expect(s.traySlots.filter((x) => x.state !== 'free').length, '大块按容量部分收纳')
      .toBeGreaterThan(0);
  });
});

// ────────────────────────────────────────────────────── 场景 3（非锁死 + 阈值）──

describe('WXG-T-1153 §6-3：非锁死自由度与自主退场双门阈值', () => {
  /** 6×5 空盘（noAssemble）：色 1 = 列 0 五连、色 2 = 列 1、色 3 = 列 2。 */
  function runGroups(groups: readonly (readonly [number, number, number, number])[], key: string) {
    const inner = newStorage();
    const spy = spyStorage(inner);
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 1 })],
      saveKey: key,
      storage: spy.storage,
    });
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(true);
    for (const [color, count, row, col] of groups) {
      expect(placeGroup(h.game, color, count, row, col), `落子 ${color}×${count}`).toBe(true);
    }
    h.advance(1 / 60);
    const doc = JSON.parse(String(inner.get(key))) as Record<string, unknown>;
    return { doc, h, spy, inner, key };
  }

  it('2 组 5 颗 ⇒ 不落盘、引导仍在（忽略 hint 自由落子不被拦截）', () => {
    const { doc, h } = runGroups([[1, 3, 0, 0], [2, 2, 0, 1]], 'wxgame.beads.test.t1153-s3a');
    expect(doc['onboarded']).toBe(false);
    expect(h.game.snapshot.onboarding).toBe(true);
  });

  it('3 组 5 颗 ⇒ 不落盘（组数满、颗数未满）', () => {
    const { doc } = runGroups([[1, 2, 0, 0], [2, 2, 0, 1], [3, 1, 0, 2]], 'wxgame.beads.test.t1153-s3b');
    expect(doc['onboarded']).toBe(false);
  });

  it('2 组 6 颗 ⇒ 不落盘（颗数满、组数未满）', () => {
    const { doc } = runGroups([[1, 3, 0, 0], [2, 3, 0, 1]], 'wxgame.beads.test.t1153-s3c');
    expect(doc['onboarded']).toBe(false);
  });

  it('3 组 6 颗 ⇒ 瞬间落盘退场，此后继续落子零额外写档', () => {
    const { doc, h, spy, inner, key } = runGroups(
      [[1, 3, 0, 0], [2, 2, 0, 1], [3, 1, 0, 2]],
      'wxgame.beads.test.t1153-s3d',
    );
    expect(doc['onboarded']).toBe(true);
    expect(h.game.snapshot.onboarding).toBe(false);
    const writesAtGate = spy.log.filter((e) => e.key === key && e.kind === 'set').length;
    expect(placeGroup(h.game, 1, 2, 3, 0), '退场后继续自由落子').toBe(true);
    h.advance(1 / 60);
    expect(spy.log.filter((e) => e.key === key && e.kind === 'set').length, '退场后零额外写')
      .toBe(writesAtGate);
    expect(inner.get(key)).not.toBeNull();
  });

  it('纯函数判据：双门同满才为真', () => {
    expect(isAutonomousOnboardingComplete(ONBOARDING_AUTONOMOUS_GROUPS, ONBOARDING_AUTONOMOUS_BEADS)).toBe(true);
    expect(isAutonomousOnboardingComplete(2, 99)).toBe(false);
    expect(isAutonomousOnboardingComplete(99, 5)).toBe(false);
    expect(isAutonomousOnboardingComplete(0, 0)).toBe(false);
  });
});

// ────────────────────────────────────────────────────── 场景 4（BD-32 防重放）──

describe('WXG-T-1153 §6-4：BD-32 杀进程与回访防重放', () => {
  it('未达退场门即重启 ⇒ 首关仍恢复 Step 0 软引导', () => {
    const storage = newStorage();
    const key = 'wxgame.beads.test.t1153-s4';
    const first = createBeadsHarness({ levels: LEVELS, saveKey: key, storage });
    first.advance(1 / 60);
    expect(first.game.snapshot.onboarding).toBe(true);
    // 只选珠不取回（不触发任何退场门）
    const s = first.game.snapshot;
    expect(first.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    expect(JSON.parse(String(storage.get(key)))['onboarded']).toBe(false);
    // 杀进程：同 storage 新实例
    const second = createBeadsHarness({ levels: LEVELS, saveKey: key, storage });
    second.advance(1 / 60);
    expect(second.game.snapshot.onboarding).toBe(true);
    expect(second.game.snapshot.onboardingStep).toBe(0);
  });

  it('达退场门后重启 ⇒ 第 1 帧起不再引导', () => {
    const storage = newStorage();
    const key = 'wxgame.beads.test.t1153-s4b';
    const first = createBeadsHarness({ levels: LEVELS, saveKey: key, storage });
    first.advance(1 / 60);
    let s = first.game.snapshot;
    expect(first.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = first.game.snapshot;
    const gp = traySlotPoint(first.game, s.guideSlot);
    first.game.tapDesign(gp.x, gp.y); // 同上：断言看状态
    s = first.game.snapshot;
    expect(first.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = first.game.snapshot;
    expect(first.game.tapGridCell(s.hintRow, s.hintCol)).toBe(true);
    expect(JSON.parse(String(storage.get(key)))['onboarded']).toBe(true);
    const second = createBeadsHarness({ levels: LEVELS, saveKey: key, storage });
    second.advance(1 / 60);
    expect(second.game.snapshot.onboarding).toBe(false);
    expect(second.game.snapshot.onboardingStep).toBe(-1);
  });
});

// ────────────────────────────────────────────────────── 场景 5（门与零拦断）──

describe('WXG-T-1153 §6-5：save=null / 测试关 / 非首关 / 冲刺模式零拦断', () => {
  it('save = null（未 init）⇒ 不引导、零抛错', () => {
    const bare = new BeadsGame({ levels: [LEVELS[0]] });
    expect(bare.snapshot.onboarding).toBe(false);
    expect(bare.snapshot.onboardingStep).toBe(-1);
    expect(bare.snapshot.hintRow).toBe(-1);
    expect(bare.snapshot.guideSlot).toBe(-1);
    expect(() => bare.resetOnboarding()).not.toThrow();
  });

  it('测试关（id 90）携带 storage ⇒ 零受扰', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.t1153-s5a' });
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(false);
    expect(h.game.snapshot.onboardingStep).toBe(-1);
  });

  it('第 2 关（levelIndex=1）⇒ 关引导；回第 1 关 ⇒ 恢复（未退场）', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1153-s5b' });
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(true);
    h.game.goToLevel(1);
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(false);
    expect(h.game.snapshot.hintRow).toBe(-1);
    expect(h.game.snapshot.hintCol).toBe(-1);
    expect(h.game.snapshot.guideSlot).toBe(-1);
    h.game.goToLevel(0);
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(true);
  });

  it('冲刺模式 ⇒ 零拦断（指针全 -1，操作照常）', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1153-s5c' });
    h.advance(1 / 60);
    h.game.startSprint();
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(false);
    expect(h.game.snapshot.onboardingStep).toBe(-1);
  });

  it('过关兜底：5 颗单珠未达双门 ⇒ 过关帧才写 onboarded（同一次落盘）', () => {
    const storage = newStorage();
    const key = 'wxgame.beads.test.t1153-s5d';
    // 5 可填格小盘（3 色、空盘）：5 颗单珠即过关，恒 < 6 颗自主门。
    const tiny: BeadsLevelRaw = simpleTestLevel({
      id: 1,
      cols: 6,
      rows: 5,
      pattern: ['12312.', '......', '......', '......', '......'],
    });
    const h = createBeadsHarness({ noAssemble: true, levels: [tiny], saveKey: key, storage });
    h.advance(1 / 60);
    expect(h.game.snapshot.onboarding).toBe(true);
    expect(placeGroup(h.game, 1, 1, 0, 0)).toBe(true);
    expect(placeGroup(h.game, 2, 1, 0, 1)).toBe(true);
    expect(placeGroup(h.game, 3, 1, 0, 2)).toBe(true);
    expect(placeGroup(h.game, 1, 1, 0, 3)).toBe(true);
    h.advance(1 / 60);
    expect(JSON.parse(String(storage.get(key)))['onboarded'], '4 组 4 颗未达双门')
      .toBe(false);
    expect(placeGroup(h.game, 2, 1, 0, 4)).toBe(true); // 最后一颗 ⇒ 过关
    h.advance(1 / 60);
    expect(JSON.parse(String(storage.get(key)))['onboarded'], '过关兜底落盘').toBe(true);
    expect(h.game.snapshot.onboarding).toBe(false);
    // 已过关后再重启 ⇒ 不再引导
    const second = createBeadsHarness({ noAssemble: true, levels: [tiny], saveKey: key, storage });
    second.advance(1 / 60);
    expect(second.game.snapshot.onboarding).toBe(false);
  });
});

// ────────────────────────────────────────────────────── 场景 6（resetOnboarding）──

describe('WXG-T-1153 §6-6：resetOnboarding() 引擎 API', () => {
  it('有档退场后 reset ⇒ 计数清零、存档复 false、重开首关可观测 Step 0', () => {
    const storage = newStorage();
    const key = 'wxgame.beads.test.t1153-s6';
    const h = createBeadsHarness({ levels: LEVELS, saveKey: key, storage });
    h.advance(1 / 60);
    // 走一遍三步闭环（同场景 1）触发退场
    let s = h.game.snapshot;
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    const gp = traySlotPoint(h.game, s.guideSlot);
    h.game.tapDesign(gp.x, gp.y); // 取回走 4b（tapDesign 返回值仅「相位/消费」语义 ⇒ 断言看状态）
    s = h.game.snapshot;
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(h.game.tapGridCell(s.hintRow, s.hintCol)).toBe(true);
    expect(JSON.parse(String(storage.get(key)))['onboarded']).toBe(true);

    h.game.resetOnboarding();
    expect(JSON.parse(String(storage.get(key)))['onboarded'], '存档复为未引导').toBe(false);
    // 重开首关（盘面复位 ⇒ 无洞 ⇒ Step 0 重新可观测）
    h.game.goToLevel(0);
    h.advance(1 / 60);
    s = h.game.snapshot;
    expect(s.onboarding).toBe(true);
    expect(s.onboardingStep).toBe(0);
    expect(s.hintRow).toBeGreaterThanOrEqual(0);
  });

  it('save = null 下调用：安全返回、零抛错、不开启拦断', () => {
    const bare = new BeadsGame({ levels: [LEVELS[0]] });
    expect(() => bare.resetOnboarding()).not.toThrow();
    expect(bare.snapshot.onboarding).toBe(false);
  });
});

// ────────────────────────────────────────────────────── 场景 7（渲染断言）──

describe('WXG-T-1153 §6-7：0 文字气泡 + 三步挂点增量 [WXG-T-1173] 示意环已删⇒断言反转为零外扩圆', () => {
  /** 真实首关夹具：逐步推进并返回各步快照。 */
  function stepFrames() {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1153-s7' });
    h.advance(1 / 60);
    // ⚠ 快照是复用对象（`get snapshot()` 恒返回同一实例）⇒ 每步标量 + 嵌套稳定缓冲
    // 都隔离一份，否则四个「步」渲染的都是末态（T-Fix-01 暴露、P2-a 补深拷）。
    const f0 = frameCopy(h.game.snapshot);
    expect(f0.onboardingStep).toBe(0);
    expect(h.game.selectBoardBead(f0.hintRow, f0.hintCol)).toBe(true);
    const f1 = frameCopy(h.game.snapshot);
    expect(f1.onboardingStep).toBe(1);
    const gp = traySlotPoint(h.game, f1.guideSlot);
    h.game.tapDesign(gp.x, gp.y); // 取回走 4b（tapDesign 返回值仅「相位/消费」语义 ⇒ 断言看状态）
    const f2a = frameCopy(h.game.snapshot);
    expect(f2a.onboardingStep).toBe(2);
    expect(cellAt(f2a, f2a.hintRow, f2a.hintCol).state).toBe('filled');
    expect(h.game.selectBoardBead(f2a.hintRow, f2a.hintCol)).toBe(true);
    const f2b = frameCopy(h.game.snapshot);
    expect(cellAt(f2b, f2b.hintRow, f2b.hintCol).state).toBe('empty');
    return { f0, f1, f2a, f2b };
  }

  /**
   * `[WXG-T-1173 · spec §3.5]` 各步期望的 `hint` 蓝环净增：目标格为**已选中锚同色的空格**
   * （会画呼吸环）⇒ 让位不叠第二层（0）；其余（含**有珠格**上的引导环）照旧 +1。
   */
  const HINT_RING_DELTA: Record<'step0' | 'step1' | 'step2a' | 'step2b', number> = {
    step0: 1, step1: 1, step2a: 1, step2b: 0,
  };

  it('Step 0/1/2a/2b：text 命令数严格相等；呼吸蓝环按 §3.5 让位、[WXG-T-1173] 示意环恒 +0', () => {
    const { f0, f1, f2a, f2b } = stepFrames();
    for (const [name, frame] of [['step0', f0], ['step1', f1], ['step2a', f2a], ['step2b', f2b]] as const) {
      const on = renderSnap(frame);
      const off = renderSnap(offFrame(frame));
      expect(textCmds(on).length, `${name} 零新增文字`).toBe(textCmds(off).length);
      expect(ringRects(on).length - ringRects(off).length, `${name} 呼吸蓝环净增`).toBe(HINT_RING_DELTA[name]);
      // [WXG-T-1173 · spec §3.5] 外扩脉冲示意环已删：引导帧相对关闭帧**零新增圆**
      //（基线里另有 HUD 时钟图标圆两帧共用 ⇒ 用差值而非绝对值）。
      expect(rippleCircles(on).length, `${name} ⛔ 不再有外扩示意环（净增 0）`).toBe(rippleCircles(off).length);
    }
  });

  it('[WXG-T-1173 改写] 引导帧不再有外扩示意环（任意 pulseClock/reduceMotion）；呼吸蓝环仍在', () => {
    const { f0 } = stepFrames();
    // 旧例证「静态退化（α/r 与 pulseClock 无关）」随示意环一并删除；
    // 新判据：任意相位、任意 reduceMotion 档 ⇒ 引导帧相对关闭帧净增 0 个外扩圆。
    const baselineAt = (clock: number, reduce: boolean): number =>
      rippleCircles(renderSnap({ ...offFrame(f0), reduceMotion: reduce, pulseClock: clock })).length;
    for (const reduce of [true, false]) {
      for (const clock of [0, HINT_PULSE_MS * 0.25, HINT_PULSE_MS * 0.45]) {
        expect(rippleCircles(renderSnap({ ...f0, reduceMotion: reduce, pulseClock: clock })).length,
          `引导帧零外扩圆净增（reduce=${reduce}）`).toBe(baselineAt(clock, reduce));
      }
    }
    // 首关蓝环仍在（step 0 目标 = 盘面错位珠，无选中 ⇒ 呼吸 `rect` 环 +1）。
    expect(
      ringRects(renderSnap(f0)).length - ringRects(renderSnap(offFrame(f0))).length,
      '呼吸蓝环仍在（+1）',
    ).toBe(HINT_RING_DELTA.step0);
  });

  it('非引导帧零新增图元：退场帧与关闭引导同构帧逐字节一致', () => {
    // 退场（场景 1 尾拍）后 onboarding=false ⇒ 与 offFrame 渲染完全一致
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1153-s7b' });
    h.advance(1 / 60);
    let s = h.game.snapshot;
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    const gp = traySlotPoint(h.game, s.guideSlot);
    h.game.tapDesign(gp.x, gp.y); // 取回走 4b（tapDesign 返回值仅「相位/消费」语义 ⇒ 断言看状态）
    s = h.game.snapshot;
    expect(h.game.selectBoardBead(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(h.game.tapGridCell(s.hintRow, s.hintCol)).toBe(true);
    s = h.game.snapshot;
    expect(s.onboarding).toBe(false);
    const a = JSON.stringify(renderSnap(s));
    const b = JSON.stringify(renderSnap(offFrame(s)));
    expect(a, '退场帧与关闭引导同构帧逐字节一致').toBe(b);
  });
});

// ────────────────────────────────────────────────────── 场景 8（边界退化）──

describe('WXG-T-1153 §6-8：边界 / 空状态 / 退化棋盘安全降级', () => {
  const out: OnboardingGuideResult = { step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };

  it('0×0 空盘 / 全 void / 全就位 / 全 locked / 满槽无洞 / 越界锚 ⇒ 全 -1 零抛错', () => {
    const cases: readonly (readonly [string, OnboardingGuideInput])[] = [
      ['0×0', guideInput(0, 0, [], [])],
      ['全 void', guideInput(2, 2, [
        { void: true, state: 'empty', colorIdx: 0, beadColorIdx: 0 },
        { void: true, state: 'empty', colorIdx: 0, beadColorIdx: 0 },
        { void: true, state: 'empty', colorIdx: 0, beadColorIdx: 0 },
        { void: true, state: 'empty', colorIdx: 0, beadColorIdx: 0 },
      ], [freeSlot()])],
      ['全就位无洞无槽', guideInput(1, 2, [filled(1, 1), filled(2, 2)], [])],
      ['全 locked', guideInput(1, 2, [
        { void: false, state: 'locked', colorIdx: 1, beadColorIdx: 2 },
        { void: false, state: 'locked', colorIdx: 2, beadColorIdx: 1 },
      ], [freeSlot()])],
      ['满槽无洞（托盘珠无同色洞）', guideInput(1, 2, [
        { void: false, state: 'filled', colorIdx: 1, beadColorIdx: 1 },
        { void: false, state: 'filled', colorIdx: 2, beadColorIdx: 2 },
      ], [{ state: 'holding', colorIdx: 3 }, { state: 'selected', colorIdx: 4 }])],
      ['越界锚已重置（selected=-1 + mask=0）', guideInput(1, 1, [empty(1)], [freeSlot()], {
        boardSelectedRow: -7, boardSelectedCol: -7, activeColorIdx: -1, emptyColorMask: 0,
      })],
    ];
    for (const [name, input] of cases) {
      out.step = 9 as OnboardingGuideResult['step']; // 预污染：验证每条分支全量复写
      expect(() => resolveOnboardingGuide(input, out), name).not.toThrow();
      expect(out.step, `${name} ⇒ step -1`).toBe(-1);
      expect(out.hintRow, `${name} ⇒ hintRow -1`).toBe(-1);
      expect(out.hintCol, `${name} ⇒ hintCol -1`).toBe(-1);
      expect(out.guideSlot, `${name} ⇒ guideSlot -1`).toBe(-1);
    }
  });

  it('out 为调用方复用实例：连续两次解析原地复写（零新对象）', () => {
    const same: OnboardingGuideResult = { step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };
    const before = same;
    resolveOnboardingGuide(guideInput(1, 2, [filled(1, 2), filled(2, 1)], [freeSlot()]), same);
    expect(same.step, '有错位珠 ⇒ Step 0').toBe(0);
    resolveOnboardingGuide(guideInput(0, 0, [], []), same);
    expect(same.step, '空盘 ⇒ 安全退化').toBe(-1);
    expect(same, '同一引用被复写').toBe(before);
  });

  it('热路径零分配静态守卫：函数体无 new / Set / Map / 字面量集合', () => {
    // 与 `snapshot-shards.test.ts` 同族手法：源码级锁死 spec §3 纪律（⛔ 运行时近似）。
    const src = (resolveOnboardingGuide as unknown as { toString(): string }).toString();
    expect(/new\s+[A-Z]/.test(src), '⛔ new').toBe(false);
    expect(/\bSet\(/.test(src), '⛔ Set').toBe(false);
    expect(/\bMap\(/.test(src), '⛔ Map').toBe(false);
    expect(/\[\s*\]/.test(src), '⛔ 数组字面量').toBe(false);
    expect(/\{\s*\}/.test(src), '⛔ 对象字面量').toBe(false);
  });
});
