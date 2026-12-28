/**
 * **归位连击（普通模式 · 纯感官）判据（WXG-T-434）**
 * ─────────────────────────────────────────────────────────────────────────────
 * 立单出处 = MVP 验收线「归位连击（纯感官渐强，零 HUD 数字）」（`concept §7` /
 * `systems-index-changelog` v1.23：用户 2026-09-16 拍板，提案 Q15）。
 *
 * 口径（本批冻结的落码口径，**零新常量**）：
 *  - 阈值/窗口**复用冲刺腿**：`COMBO_STREAK_TIERS`（§3.10 C3）+ `COMBO_WINDOW_S`（C2）；
 *  - ⛔ 不算分、不乘倍率 ⇒ `combo:up.multiplier` 恒 `1`；
 *  - ⛔ 不上 HUD ⇒ 快照 `multiplier` 恒 1、`streak` 恒 0（那是冲刺腿的计分通道）。
 *
 * 三层不混：本文件只证 **game 层**事件与快照（`[Node]`）；观感与真机档分别留 `[B]`/`[R]`。
 */
import { describe, it, expect } from 'vitest';
import { FLOW_COMBO_MILESTONE_STEP, FLOW_COMBO_TIERS, FLOW_COMBO_WINDOWS_S } from '../src/config/tuning.js';
import { createBeadsHarness, placeColor, simpleTestLevel } from './helpers.js';
import { BeadGrid } from '../src/entities/grid.js';
import { countEmptyColorRun, planGroupFill } from '../src/systems/placement.js';

/**
 * 12×10 可填盘（120 格）：够逐颗归位跨满四阶并触达 Lv4 后里程碑。
 * ⚠ 格数下限 = `[6, 32] × [5, 32]`（关卡校验拦截），3×3 会被拒进 PLAYING。
 */
function mk(saveKey: string) {
  return createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ cols: 12, rows: 10, pattern: Array.from({ length: 10 }, () => '123123123123') })],
    saveKey,
    // 体力闸门放行：`retryLevel()` 在 normal 模式下会问 `canStartRun`（否则本判据腿走不到重开）。
    canStartRun: () => true,
  });
}

/**
 * 逐格投放**正确**珠（`placeColor` 走 `giveTrayBead` 死路径 + `selectTraySlot` + `tapGridCell`）。
 * ⚠ 每颗后推进 0.17s = **真人节奏 + 过触底帧**：[WXG-T-1286 · v2.24] 动作拍连击严格在
 * **末珠触底帧**点火（spec §3.3，飞行 ≈155ms）⇒ 推进过触底帧后本颗 `combo:up` / 飘字即时可查；
 * 若只推 1 帧/颗（超人工节奏），待点火槽（4 槽、满槽覆写最旧）会被后续拍积压覆写，
 * 早期 tierUp 事件按 K-249 判例被顶掉——那是夹具节奏失真，不是实现缺陷。
 */
function placeCorrect(h: ReturnType<typeof mk>, row: number, col: number): boolean {
  const ok = placeColor(h.game, h.game.grid.requiredColor(row, col), row, col);
  h.advance(0.17);
  return ok;
}

/** 可填格的行主序清单（跳过锁定 / void）。 */
function fillableCells(h: ReturnType<typeof mk>): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  for (let row = 0; row < h.game.grid.rows; row++) {
    for (let col = 0; col < h.game.grid.cols; col++) {
      if (h.game.grid.isFillable(row, col)) out.push({ row, col });
    }
  }
  return out;
}

describe('归位连击（普通模式 · 纯感官）', () => {
  it('档位 = FLOW_COMBO_TIERS（逐颗计数）且 multiplier 恒 1（⛔ 不乘倍率）；Lv4 后 +15 里程碑 streak = 85 + 15k', () => {
    const h = mk('combo-tiers');
    const cells = fillableCells(h);
    const tiers: number[] = [];
    let seen = 0;

    for (let i = 0; i < cells.length; i++) {
      const { row, col } = cells[i]!;
      expect(placeCorrect(h, row, col), `第 ${i + 1} 颗落子失败`).toBe(true);
      const ups = h.all<{ streak: number; multiplier: number; tier: number }>('combo:up');
      for (; seen < ups.length; seen++) {
        const up = ups[seen]!;
        expect(up.multiplier, '普通模式无倍率语义').toBe(1);
        const gate = FLOW_COMBO_TIERS[up.tier - 1]!;
        if (up.streak === gate) {
          tiers.push(up.tier); // 升档事件：streak 恰为门槛值。
        } else {
          // `[WXG-T-1291 · v2.26]` Lv4 后 `+5` 里程碑（kind2）：只在高档、streak = 15 + 5k。
          expect(up.tier, '里程碑只在 Lv4').toBe(4);
          expect(up.streak, '里程碑越过 Lv4 门槛').toBeGreaterThan(FLOW_COMBO_TIERS[3]!);
          expect((up.streak - FLOW_COMBO_TIERS[3]!) % FLOW_COMBO_MILESTONE_STEP, '里程碑步进恰 +5').toBe(0);
        }
      }
    }

    // 连续正确落子跨满四档（阈值 15 / 32 / 55 / 85），且全程不断连。
    expect(tiers).toEqual([1, 2, 3, 4]);
    expect(h.count('combo:break')).toBe(0);
  });

  it('⛔ 零 HUD 数字：快照 multiplier 恒 1、streak 恒 0（计分通道仍归冲刺）', () => {
    const h = mk('combo-hud');
    const cells = fillableCells(h);
    for (let i = 0; i < 15; i++) {
      const { row, col } = cells[i]!;
      placeCorrect(h, row, col);
      expect(h.game.snapshot.multiplier).toBe(1);
      expect(h.game.snapshot.streak).toBe(0);
    }
    expect(h.count('combo:up')).toBeGreaterThan(0); // 特效确实起了，但 HUD 不涨
  });

  it('错色落子 ⇒ combo:break(wrong)；无活跃 streak 时零事件', () => {
    const h = mk('combo-wrong');
    const cells = fillableCells(h);
    placeCorrect(h, cells[0]!.row, cells[0]!.col);
    placeCorrect(h, cells[1]!.row, cells[1]!.col);
    const before = h.count('combo:break');

    // 造一颗**错色**珠投到下一个可填格。
    const target = cells[2]!;
    const wrong = (h.game.grid.requiredColor(target.row, target.col) % 8) + 1;
    const slot = h.game.giveTrayBead(wrong);
    h.game.selectTraySlot(slot);
    h.game.tapGridCell(target.row, target.col);

    expect(h.count('combo:break')).toBe(before + 1);
    expect(h.last<{ reason: string }>('combo:break')?.reason).toBe('wrong');

    // 已断连 ⇒ 再错一次不得再发（无活跃 streak）。
    const slot2 = h.game.giveTrayBead(wrong);
    h.game.selectTraySlot(slot2);
    h.game.tapGridCell(target.row, target.col);
    expect(h.count('combo:break')).toBe(before + 1);
  });

  it('超窗 ⇒ combo:break(timeout)；未超窗不断连', () => {
    const h = mk('combo-timeout');
    const cells = fillableCells(h);
    placeCorrect(h, cells[0]!.row, cells[0]!.col);

    // 未超窗前推进 ⇒ 不断连（streak 1 属 Lv0，窗口 = `FLOW_COMBO_WINDOWS_S[0]` = 3.2s；
    // `placeCorrect` 自己已推进 0.17s，留 0.5 s 余量 ⇒ 总 2.87s < 3.2s）。
    const windowS = FLOW_COMBO_WINDOWS_S[0]!;
    h.advance(windowS - 0.5);
    expect(h.count('combo:break')).toBe(0);

    // 越窗 ⇒ timeout 断连恰一次（⛔ 不卡浮点边界：总推进 3.47s > 窗口 3.2s）。
    h.advance(0.6);
    expect(h.count('combo:break')).toBe(1);
    expect(h.last<{ reason: string }>('combo:break')?.reason).toBe('timeout');
  });

  it('重开本关 ⇒ 连击清零且**不发** combo:break（重开不是断连）', () => {
    const h = mk('combo-reset');
    const cells = fillableCells(h);
    placeCorrect(h, cells[0]!.row, cells[0]!.col);
    const breaks = h.count('combo:break');
    const ups = h.count('combo:up');

    // 重开本关（`goToLevel` 与 retry/restart 同走 `_setupLevel` ⇒ `_resetPlaceCombo`；
    // ⛔ 不用 `retryLevel()`：它要求相位 = `game-over`，且 normal 模式下还要过体力闸门）。
    h.game.goToLevel(0);
    expect(h.count('combo:break')).toBe(breaks);
    // 重开后从 streak 1 起算 ⇒ 第 15 颗才升 tier 1（前 14 颗不得发事件）。
    const after = fillableCells(h);
    for (let i = 0; i < 14; i++) placeCorrect(h, after[i]!.row, after[i]!.col);
    expect(h.count('combo:up')).toBe(ups);
    placeCorrect(h, after[14]!.row, after[14]!.col);
    expect(h.count('combo:up')).toBe(ups + 1);
  });
});

const fmtCells = (cells: readonly { row: number; col: number }[]): string =>
  cells.map((c) => `(${c.row},${c.col})`).join(' ');

describe('planGroupFill · 模块级 scratch 复用零串扰', () => {
  it('不同尺寸棋盘/源格/组色/珠数交替调用与参考实现逐颗一致', () => {
    const small = new BeadGrid(['111111', '111111', '111111', '111111', '111111', '111111']);
    const wide = new BeadGrid([
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
      '111111111111',
    ]);
    const mixed = new BeadGrid([
      '112211',
      '121211',
      '112211',
      '221122',
      '212121',
    ]);
    const calls: {
      g: BeadGrid;
      r: number;
      c: number;
      color: number;
      n: number;
    }[] = [
      { g: small, r: 0, c: 0, color: 1, n: 40 },
      { g: wide, r: 5, c: 6, color: 1, n: 200 },
      { g: small, r: 3, c: 3, color: 1, n: 1 },
      { g: mixed, r: 0, c: 0, color: 1, n: 12 },
      { g: wide, r: 0, c: 11, color: 1, n: 5 },
      { g: mixed, r: 4, c: 5, color: 2, n: 20 },
      { g: small, r: 5, c: 5, color: 1, n: 100 },
      { g: wide, r: 9, c: 0, color: 1, n: 1000 },
    ];
    for (let round = 0; round < 3; round++) {
      for (const call of calls) {
        const got = planGroupFill(call.g, call.r, call.c, call.color, call.n);
        const want = referencePlanGroupFill(call.g, call.r, call.c, call.color, call.n);
        expect(fmtCells(got)).toBe(fmtCells(want));
      }
    }
  });

  it('边界守卫：beadCount<=0 / 源坐标越界 / 空盘均安全返回 []', () => {
    const g = new BeadGrid(['111', '111', '111']);
    expect(planGroupFill(g, 1, 1, 1, 0)).toEqual([]);
    expect(planGroupFill(g, 1, 1, 1, -3)).toEqual([]);
    expect(planGroupFill(g, -1, 0, 1, 4)).toEqual([]);
    expect(planGroupFill(g, 0, 3, 1, 4)).toEqual([]);
    expect(planGroupFill(g, 3, 0, 1, 4)).toEqual([]);
    expect(planGroupFill(new BeadGrid([]), 0, 0, 1, 4)).toEqual([]);
  });

  it('与 countEmptyColorRun 交替调用互不串扰', () => {
    const g1 = new BeadGrid(['111111', '111111', '111111']);
    const g2 = new BeadGrid(['121212', '212121']);
    expect(countEmptyColorRun(g1, 0, 0, 1, 100)).toBe(18);
    expect(countEmptyColorRun(g2, 0, 0, 1, 100)).toBe(6);
    expect(planGroupFill(g1, 0, 0, 1, 5)).toEqual([
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 0, col: 2 },
      { row: 2, col: 0 },
    ]);
    expect(countEmptyColorRun(g1, 0, 0, 1, 4)).toBe(4);
    expect(countEmptyColorRun(g2, 0, 1, 2, 100)).toBe(6);
    expect(planGroupFill(g2, 0, 0, 1, 2)).toEqual([
      { row: 1, col: 1 },
      { row: 0, col: 2 },
    ]);
  });
});

/** 参考实现（分层 8 向 + 先判越界 + 正交优先 + 同层欧氏距离平方升序），用于逐颗等价对拍。 */
function referencePlanGroupFill(
  grid: BeadGrid,
  fromRow: number,
  fromCol: number,
  colorIdx: number,
  beadCount: number,
): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  if (beadCount <= 0) return out;
  const seen = new Set<number>();
  seen.add(fromRow * grid.cols + fromCol);
  const DELTAS = [
    [-1, 0], [0, -1], [0, 1], [1, 0],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ];
  let frontier: { row: number; col: number }[] = [{ row: fromRow, col: fromCol }];
  while (frontier.length > 0 && out.length < beadCount) {
    const next: { row: number; col: number }[] = [];
    for (const cellPos of frontier) {
      for (const [dr, dc] of DELTAS) {
        const r = cellPos.row + dr;
        const c = cellPos.col + dc;
        if (r < 0 || r >= grid.rows || c < 0 || c >= grid.cols) continue;
        const key = r * grid.cols + c;
        if (seen.has(key)) continue;
        seen.add(key);
        const cell = grid.cell(r, c);
        if (!cell || cell.state !== 'empty' || cell.colorIdx !== colorIdx) continue;
        next.push({ row: r, col: c });
      }
    }
    next.sort((a, b) => {
      const da = (a.row - fromRow) ** 2 + (a.col - fromCol) ** 2;
      const db = (b.row - fromRow) ** 2 + (b.col - fromCol) ** 2;
      if (da !== db) return da - db;
      return a.row * grid.cols + a.col - (b.row * grid.cols + b.col);
    });
    for (const p of next) {
      if (out.length >= beadCount) break;
      out.push(p);
    }
    frontier = next;
  }
  return out;
}
