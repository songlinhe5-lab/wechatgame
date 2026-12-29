/**
 * `WXG-T-1291` 阶段 2 感官升级包 D1 专项回归套件（`spec.md §6` Scenario 1–5）。
 * ─────────────────────────────────────────────────────────────────────────────
 * 覆盖：
 *  - S1 无广告位 / 禅意 12 槽托盘全命中、旧幽灵行不中且透传；
 *  - S2 心流四阶递减窗口 `3/6/10/15`、`×1.5/2.5/4/5`、取回限续 40% 一次、超窗/错色归零；
 *  - S3 仅高阶首达 Lv3 `+4s` / Lv4 `+6s` / Lv4 后每 +5 拍 `+3s`（限 6 次，不重领），
 *    通用飞钟起飞 → 到达触发 `timerBounceProgress` 与 `timer:bonus-arrived`，D-4 累计实际到账；
 *  - S4 新版 C7 关卡工坊分（难度/选档/直填/从容/钳制）、老档 `settleBestByUid` 兼容、
 *    破纪录 / `bestComboByUid` / `settle-total` 上报、云合并取 `Math.max`；
 *  - S5 静态默认帧零新增图元、Lv1–Lv4 心流胶囊与四阶飘字/微星/Fever 盘缘/飞钟与
 *    `reduceMotion` 静态退化（含三张新切图的双腿注入）。
 */
import { describe, expect, it } from 'vitest';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import {
  CLEAR_ROLL_MS,
  DESIGN_H,
  DESIGN_W,
  FLOW_COMBO_BONUS_SEC_LV3,
  FLOW_COMBO_BONUS_SEC_LV4,
  FLOW_COMBO_DIRECT_FILL_MUL,
  FLOW_COMBO_MILESTONE_BONUS_SEC,
  FLOW_COMBO_MILESTONE_STEP,
  FLOW_COMBO_MULTIPLIERS,
  FLOW_COMBO_RETRIEVE_EXTEND_RATIO,
  FLOW_COMBO_TIERS,
  FLOW_COMBO_WINDOWS_S,
  FLOW_FEVER_RIM_PERIOD_MS,
  LEVEL_SCORE_BOSS_MUL,
  LEVEL_SCORE_CALM_MUL,
  LEVEL_SCORE_CLOCK_MULS,
  LEVEL_SCORE_NO_EXPAND_BONUS,
  LEVEL_SCORE_NO_POWERUP_BONUS,
  LEVEL_SCORE_PER_BEAD,
  LEVEL_SCORE_SPEED_SCALE,
  LEVEL_SCORE_STAR3_BONUS,
  LEVEL_SCORE_TIER_MULS,
  SETTLE_SCORE_MAX,
  TIME_FLY_MS,
  clockTierMultiplier,
  computeFlowBeatPoints,
  computeNormalLevelScore,
  EXPAND_BTN_DECK_CY_OFFSET,
  EXPAND_BTN_TEXT_INK_DY,
  expandButtonLayout,
  flowComboMultiplierForTier,
  flowComboTierForStreak,
  flowComboWindowForTier,
  levelDifficultyMultiplier,
  trayLayout,
  trayPreviewFits,
} from '../src/config/tuning.js';
import { DIALOG_CONTENT_TEXTURES } from '../src/config/tuning/dialog.js';
import { hitTrayPanel, hitTraySlot } from '../src/game/beads-game/hit-test.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { mergeBeadsSave } from '../src/game/cloud-sync.js';
import { CLEAR_COMBO_TIER4_PREFIX, clearComboBonusLabel, clearComboLabel, clearPanelLayout } from '../src/systems/clear-panel.js';
import { comboStarCount, comboToastText, comboVfxSpec } from '../src/systems/combo-vfx.js';
import { rollDisplayInt, timeFlyPointInto, timerBounceScale } from '../src/view/scene-vfx.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import {
  advancePastClearWave,
  createBeadsHarness,
  placeColor,
  simpleTestLevel,
  type Harness,
} from './helpers.js';

const FRAME = 1 / 60;

type PrivGame = {
  _placeStreak: number;
  _placeWindow: number;
  _placeWindowMax: number;
  _retrieveExtendedSincePlace: boolean;
  _runFlowScore: number;
  _starJudgeBonusSec: number;
  _comboBonusTimeGivenMask: number;
  _comboBonusMilestoneCount: number;
  _comboBonusSec: number;
  _tierThisLevel: number;
  _timer: { addTime(seconds: number, cap: number): number };
};

function privOf(game: Harness['game']): PrivGame {
  return game as unknown as PrivGame;
}

function renderSnap(snap: Parameters<typeof buildBeadsFrame>[1]): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

function kindCount(cmds: readonly DrawCommand[], kind: DrawCommand['kind']): number {
  let n = 0;
  for (const c of cmds) if (c.kind === kind) n++;
  return n;
}

function deltaKind(
  snap: Parameters<typeof buildBeadsFrame>[1],
  base: Parameters<typeof buildBeadsFrame>[1],
  kind: DrawCommand['kind'],
): number {
  return kindCount(renderSnap(snap), kind) - kindCount(renderSnap(base), kind);
}

function textsOf(cmds: readonly DrawCommand[]): string[] {
  const out: string[] = [];
  for (const c of cmds) if (c.kind === 'text') out.push(c.text);
  return out;
}

function fillableCells(h: Harness): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  for (let r = 0; r < h.game.grid.rows; r++) {
    for (let c = 0; c < h.game.grid.cols; c++) {
      if (h.game.grid.isFillable(r, c)) out.push({ row: r, col: c });
    }
  }
  return out;
}

/** 落一颗正确珠并推进过触底帧（真人节奏）。 */
function placeCorrect(h: Harness, row: number, col: number, wait = 0.17): boolean {
  const ok = placeColor(h.game, h.game.grid.requiredColor(row, col), row, col);
  h.advance(wait);
  return ok;
}

/** 三色 6×5 测试关（30 格，满足 BOOT 校验下限：cols≥6、rows≥5、≥3 色）。 */
function colorLevel() {
  return simpleTestLevel({
    id: 95,
    cols: 6,
    rows: 5,
    pattern: Array.from({ length: 5 }, () => '123123'),
  });
}

/** 三色 12×10 大盘（120 格）：够逐颗归位到 Lv4（85）与里程碑（100）。 */
function bigColorLevel() {
  return simpleTestLevel({
    id: 95,
    cols: 12,
    rows: 10,
    pattern: Array.from({ length: 10 }, () => '123123123123'),
  });
}

/** 三色 12×5 中盘（60 格）：够逐颗归位到 Lv3（55）并留 5 格慢放收尾。 */
function lv3ColorLevel() {
  return simpleTestLevel({
    id: 95,
    cols: 12,
    rows: 5,
    pattern: Array.from({ length: 5 }, () => '123123123123'),
  });
}

/** 三色 15×15 超大垫盘（225 格）：够验证满 6 次 Lv4 里程碑（最多 175 颗）。 */
function hugeColorLevel() {
  return simpleTestLevel({
    id: 95,
    cols: 15,
    rows: 15,
    pattern: Array.from({ length: 15 }, () => '123123123123123'),
  });
}

// ═════════════════════════ Scenario 1 · 托盘 12 槽命中与幽灵行透传

describe('S1 真机 P1 托盘单源门控：禅意 1 行 12 槽全命中、旧幽灵行不中并透传；无广告位 12 槽限免直开 24 槽', () => {
  function assertTray12Hit(h: Harness): void {
    const game = h.game;
    const width = game.tuning.width;
    expect(game.snapshot.traySlots).toHaveLength(12);
    expect(game.snapshot.trayCanExpand, '禅意锁 12 槽 ⇒ 不可扩容').toBe(false);
    expect(game.snapshot.trayExpandFree).toBe(false);
    expect(game.snapshot.trayExpanded).toBe(false);
    const lay = trayLayout(1, width);
    for (let c = 0; c < 12; c++) {
      expect(hitTraySlot(lay.slotCenterX(c), lay.slotCenterY(0), 12, width, 1), `槽位 ${c} 命中`).toBe(c);
    }
    // 端到端：真实点按渲染行槽心 ⇒ 命中同槽并建立 tray 锚。
    for (let c = 0; c < 12; c++) {
      const before = h.count('tray:selected');
      game.tapDesign(lay.slotCenterX(c), lay.slotCenterY(0));
      expect(h.count('tray:selected'), `点槽 ${c} 发 tray:selected`).toBe(before + 1);
      expect(h.last<{ slot: number }>('tray:selected')?.slot).toBe(c);
    }
    // 旧幽灵行（上方 48px = rows=2 的第 0 行）不再命中托盘，也不被托盘面板截胡。
    const ghostY = lay.slotCenterY(0) + lay.pitch;
    const gx = lay.slotCenterX(5);
    expect(hitTraySlot(gx, ghostY, 12, width, 1), '幽灵行不中槽').toBe(-1);
    expect(hitTrayPanel(gx, ghostY, 1, width), '幽灵行不在 1 行面板带内').toBe(false);
    const selected = game.snapshot.traySelected;
    const selectedEvents = h.count('tray:selected');
    expect(game.tapDesign(gx, ghostY), '托盘未消费该点（透传盘面）').toBe(false);
    expect(h.count('tray:selected')).toBe(selectedEvents);
    expect(game.snapshot.traySelected).toBe(selected);
  }

  it('无广告位（rewardedAdAvailable=false）普通关：12 槽全命中 + 限免按钮直开 24 槽，计时不动', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95 })],
      saveKey: 'wxgame.beads.test.fc-s1-noad',
    });
    (h.services as { rewardedAdAvailable?: boolean }).rewardedAdAvailable = false;
    h.advance(FRAME);
    for (let c = 0; c < 12; c++) expect(h.game.giveTrayBead(c + 1)).toBeGreaterThanOrEqual(0);
    const game = h.game;
    const width = game.tuning.width;
    expect(game.snapshot.traySlots).toHaveLength(12);
    expect(game.snapshot.trayCanExpand, '无广告位 ⇒ 首档限免可扩').toBe(true);
    expect(game.snapshot.trayExpandFree, '无广告位首档 ⇒ 限免按钮态').toBe(true);
    const cmds = renderSnap(game.snapshot);
    expect(textsOf(cmds)).toContain('限免');
    const eb = expandButtonLayout();
    const freeText = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === '限免',
    );
    expect(freeText, '限免文字在册').toBeDefined();
    expect(freeText!.x, '限免文字水平居中').toBeCloseTo(eb.x + eb.w / 2, 6);
    expect(freeText!.y, '限免文字光学居中于木钮台面（台面中心 − 中文墨迹基线回填）')
      .toBeCloseTo(eb.bottom + eb.h / 2 + EXPAND_BTN_DECK_CY_OFFSET - EXPAND_BTN_TEXT_INK_DY, 6);
    expect(freeText!.align).toBe('center');
    expect(freeText!.baseline).toBe('middle');
    expect(freeText!.shadow, '限免文字带阴影').toBeDefined();
    expect(freeText!.shadow!.color).toBeTruthy();
    expect(freeText!.shadow!.blur).toBeGreaterThan(0);
    // 渲染行与命中同源（含 1 行预览行）：12 槽位于真实槽行，预览行不命中。
    const rows = 1 + (game.snapshot.trayCanExpand && trayPreviewFits(1) ? 1 : 0);
    expect(rows).toBe(2);
    const lay = trayLayout(rows, width);
    for (let c = 0; c < 12; c++) {
      expect(hitTraySlot(lay.slotCenterX(c), lay.slotCenterY(0), 12, width, rows), `槽位 ${c} 命中`).toBe(c);
      const before = h.count('tray:selected');
      game.tapDesign(lay.slotCenterX(c), lay.slotCenterY(0));
      expect(h.count('tray:selected'), `点槽 ${c} 发 tray:selected`).toBe(before + 1);
      expect(h.last<{ slot: number }>('tray:selected')?.slot).toBe(c);
    }
    expect(hitTraySlot(lay.slotCenterX(5), lay.slotCenterY(1), 12, width, rows), '预览行不中槽').toBe(-1);
    // 点「限免」按钮中心 ⇒ 不拉广告直接 12 → 24，剩余时间不变。
    const beforeRemain = game.remaining;
    const beforeExpanded = h.count('tray:expanded');
    expect(game.tapDesign(eb.hitX + eb.hitW / 2, eb.hitBottom + eb.hitH / 2), '限免钮命中').toBe(true);
    expect(h.count('tray:expanded')).toBe(beforeExpanded + 1);
    expect(game.tray.capacity).toBe(24);
    expect(game.snapshot.traySlots).toHaveLength(24);
    expect(game.snapshot.trayExpanded).toBe(true);
    expect(game.remaining, '限免扩槽不动计时').toBe(beforeRemain);
    expect(game.snapshot.trayCanExpand, '无广告位 24 → 48 仍按广告位门控隐藏').toBe(false);
    expect(game.snapshot.trayExpandFree).toBe(false);
  });

  it('禅意模式：1 行 12 槽同样全命中，幽灵行不中且透传', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95 })],
      saveKey: 'wxgame.beads.test.fc-s1-zen',
    });
    h.game.startZenLevel(0);
    h.advance(FRAME);
    for (let c = 0; c < 12; c++) expect(h.game.giveTrayBead(c + 1)).toBeGreaterThanOrEqual(0);
    assertTray12Hit(h);
  });
});

// ═════════════════════════ Scenario 2 · 四阶递减窗口 + 取回限续

describe('S2 四阶递减窗与取回限续 40% 一次、超窗/错色归 0', () => {
  it('纯函数：阈值 15/32/55/85（逐颗计数）、窗口 3.2..1.5、倍率 1..5、直填 ×1.2、越界钳制', () => {
    expect(FLOW_COMBO_TIERS).toEqual([15, 32, 55, 85]);
    expect(FLOW_COMBO_WINDOWS_S).toEqual([3.2, 3.0, 2.4, 1.9, 1.5]);
    expect(FLOW_COMBO_MULTIPLIERS).toEqual([1.0, 1.5, 2.5, 4.0, 5.0]);
    const cases: Array<[number, number]> = [
      [-3, 0], [0, 0], [1, 0], [14, 0], [15, 1], [31, 1], [32, 2], [54, 2],
      [55, 3], [84, 3], [85, 4], [200, 4], [NaN, 0], [Infinity, 0],
    ];
    for (const [streak, tier] of cases) expect(flowComboTierForStreak(streak), `streak ${streak}`).toBe(tier);
    for (let t = 0; t <= 4; t++) {
      expect(flowComboWindowForTier(t)).toBe(FLOW_COMBO_WINDOWS_S[t]);
      expect(flowComboMultiplierForTier(t)).toBe(FLOW_COMBO_MULTIPLIERS[t]);
    }
    expect(flowComboWindowForTier(-1)).toBe(FLOW_COMBO_WINDOWS_S[0]);
    expect(flowComboWindowForTier(7)).toBe(FLOW_COMBO_WINDOWS_S[4]);
    expect(flowComboMultiplierForTier(-1)).toBe(1);
    expect(flowComboMultiplierForTier(7)).toBe(5);
    // 单拍得分 = placedCount × 100 × 倍率 ×（直填 1.2），四舍五入。
    expect(computeFlowBeatPoints(1, 0, false)).toBe(LEVEL_SCORE_PER_BEAD);
    expect(computeFlowBeatPoints(3, 2, false)).toBe(Math.round(3 * 100 * 2.5));
    expect(computeFlowBeatPoints(3, 2, true)).toBe(Math.round(3 * 100 * 2.5 * FLOW_COMBO_DIRECT_FILL_MUL));
    expect(computeFlowBeatPoints(2, 4, false)).toBe(1000);
    expect(computeFlowBeatPoints(-5, 4, true)).toBe(0);
    expect(computeFlowBeatPoints(NaN, 4, false)).toBe(0);
  });

  it('运行态：15/32/55/85 升档对应窗口/倍率；取回续 40% 限一次（封顶满窗）；超窗与错色归零', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [bigColorLevel()],
      saveKey: 'wxgame.beads.test.fc-s2',
    });
    const game = h.game;
    const priv = privOf(game);
    const cells = fillableCells(h);
    const expectTier: Record<number, [number, number, number]> = {
      // streak: [tier, multiplier, window]
      15: [1, 1.5, 3.0],
      32: [2, 2.5, 2.4],
      55: [3, 4.0, 1.9],
      85: [4, 5.0, 1.5],
    };
    for (let i = 0; i < 85; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `第 ${i + 1} 拍`).toBe(true);
      const streak = i + 1;
      const snap = game.snapshot;
      const tier = flowComboTierForStreak(streak);
      expect(snap.flowComboStreak, `streak ${streak}`).toBe(streak);
      expect(snap.flowComboTier).toBe(tier);
      expect(snap.flowComboMultiplier).toBe(flowComboMultiplierForTier(tier));
      expect(priv._placeWindowMax).toBe(flowComboWindowForTier(tier));
      expect(snap.flowComboWindowRatio).toBeGreaterThan(0);
      expect(snap.flowComboWindowRatio).toBeLessThanOrEqual(1);
      if (expectTier[streak]) {
        expect(snap.flowComboTier).toBe(expectTier[streak]![0]);
        expect(snap.flowComboMultiplier).toBe(expectTier[streak]![1]);
        expect(priv._placeWindowMax).toBe(expectTier[streak]![2]);
      }
    }

    // Lv4 活跃期盘→托取回：续 40%（封顶 1.5s）恰一次。
    const empty = cells.slice(85);
    const anchor = empty[0]!;
    const anchorReq = game.grid.requiredColor(anchor.row, anchor.col);
    game.grid.fill(anchor.row, anchor.col, anchorReq);
    game.grid.setBead(anchor.row, anchor.col, (anchorReq % 8) + 1); // 与底色不同 ⇒ 错位珠
    expect(game.selectBoardBead(anchor.row, anchor.col)).toBe(true);
    const beforeExtend = priv._placeWindow;
    const fullWindow = FLOW_COMBO_WINDOWS_S[4]!;
    expect(beforeExtend).toBeGreaterThan(0);
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(priv._placeStreak).toBe(85);
    expect(priv._placeWindow).toBeCloseTo(
      Math.min(fullWindow, beforeExtend + fullWindow * FLOW_COMBO_RETRIEVE_EXTEND_RATIO),
      6,
    );
    expect(priv._retrieveExtendedSincePlace).toBe(true);
    expect(game.snapshot.flowComboWindowRatio).toBeLessThanOrEqual(1);

    // 同间隙第二次取回：零续窗。
    const anchor2 = empty[1]!;
    const anchor2Req = game.grid.requiredColor(anchor2.row, anchor2.col);
    game.grid.fill(anchor2.row, anchor2.col, anchor2Req);
    game.grid.setBead(anchor2.row, anchor2.col, (anchor2Req % 8) + 1);
    expect(game.selectBoardBead(anchor2.row, anchor2.col)).toBe(true);
    const beforeSecond = priv._placeWindow;
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(priv._placeWindow).toBeCloseTo(beforeSecond, 6);
    expect(priv._placeStreak).toBe(85);

    // 超窗 ⇒ timeout 断连并归零（投影同步中性值）。
    h.advance(1.8);
    expect(h.last<{ reason: string }>('combo:break')).toMatchObject({ reason: 'timeout' });
    expect(game.snapshot.flowComboStreak).toBe(0);
    expect(game.snapshot.flowComboTier).toBe(0);
    expect(game.snapshot.flowComboMultiplier).toBe(1);
    expect(game.snapshot.flowComboWindowRatio).toBe(0);

    // 再起 2 拍后用错色断连：同样归零。
    expect(placeCorrect(h, empty[2]!.row, empty[2]!.col)).toBe(true);
    expect(placeCorrect(h, empty[3]!.row, empty[3]!.col)).toBe(true);
    expect(game.snapshot.flowComboStreak).toBe(2);
    const wrongCell = empty[4]!;
    const wrong = (game.grid.requiredColor(wrongCell.row, wrongCell.col) % 8) + 1;
    const wrongSlot = game.giveTrayBead(wrong);
    game.selectTraySlot(wrongSlot);
    game.tapGridCell(wrongCell.row, wrongCell.col);
    expect(h.last<{ reason: string }>('combo:break')).toMatchObject({ reason: 'wrong' });
    expect(game.snapshot.flowComboStreak).toBe(0);
    expect(game.snapshot.flowComboTier).toBe(0);
    expect(game.snapshot.flowComboMultiplier).toBe(1);
    expect(game.snapshot.flowComboWindowRatio).toBe(0);
  });
});

// ═════════════════════════ Scenario 3 · 高阶奖时 + 飞钟 + D-4 + 首达不重领

describe('S3 仅 Lv3/Lv4/里程碑加时 + 飞钟弹跳 + D-4 累计实际到账 + 首达不重领', () => {
  it('Lv1/Lv2 无奖时；55/85/100/115/130/145/160/175 颗发 +4/+6/6×+3；190 颗第 7 次里程碑不再发；D-4 账 = 实际 addTime 增量', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [hugeColorLevel()],
      saveKey: 'wxgame.beads.test.fc-s3-timeline',
    });
    const game = h.game;
    const priv = privOf(game);
    const cells = fillableCells(h);
    const origAddTime = priv._timer.addTime.bind(priv._timer);
    const arrivals: number[] = [];
    priv._timer.addTime = (seconds: number, cap: number): number => {
      const before = game.remaining;
      const after = origAddTime(seconds, cap);
      arrivals.push(after - before);
      return after;
    };

    const comboBonuses: { seconds: number; reason: string; colorIdx: number }[] = [];
    const expected: Record<number, number> = {
      55: FLOW_COMBO_BONUS_SEC_LV3,
      85: FLOW_COMBO_BONUS_SEC_LV4,
      100: FLOW_COMBO_MILESTONE_BONUS_SEC,
      115: FLOW_COMBO_MILESTONE_BONUS_SEC,
      130: FLOW_COMBO_MILESTONE_BONUS_SEC,
      145: FLOW_COMBO_MILESTONE_BONUS_SEC,
      160: FLOW_COMBO_MILESTONE_BONUS_SEC,
      175: FLOW_COMBO_MILESTONE_BONUS_SEC,
    };
    let sawBounce = false;
    let sawArrived = false;
    let arrived = 0;
    h.events.on('timer:bonus-arrived', () => {
      arrived++;
    });

    for (let i = 0; i < 180; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `第 ${i + 1} 拍`).toBe(true);
      const streak = i + 1;
      const all = h.all<{ seconds: number; reason: string; colorIdx: number }>('timer:bonus');
      for (let k = comboBonuses.length; k < all.length; k++) {
        if (all[k]!.reason === 'combo-bonus') comboBonuses.push(all[k]!);
      }
      const expCount = Object.keys(expected)
        .map(Number)
        .filter((s) => s <= streak).length;
      expect(comboBonuses.length, `streak ${streak} 累计加时次数`).toBe(expCount);
      if (expected[streak]) {
        expect(comboBonuses.at(-1)).toMatchObject({ seconds: expected[streak], reason: 'combo-bonus', colorIdx: 0 });
      }
      if (streak === 55) {
        const snap = game.snapshot;
        expect(snap.timeFlyCount, 'Lv3 首达同帧飞钟在池').toBeGreaterThan(0);
        expect(snap.timeFlyReason[0]).toBe(1);
        expect(snap.timeFlySeconds[0]).toBe(FLOW_COMBO_BONUS_SEC_LV3);
        // 推进至飞钟到达：广播 timer:bonus-arrived 且倒计时胶囊弹跳可见（同帧/窗内）。
        for (let f = 0; f < 60; f++) {
          h.advance(FRAME);
          if (arrived > 0) sawArrived = true;
          if (game.snapshot.timerBounceProgress > 0) sawBounce = true;
          if (sawArrived && sawBounce) break;
        }
        expect(sawArrived, '飞钟到达广播 timer:bonus-arrived').toBe(true);
        expect(sawBounce, '到达后 timerBounceProgress > 0').toBe(true);
      }
    }

    expect(comboBonuses.map((b) => b.seconds)).toEqual([4, 6, 3, 3, 3, 3, 3, 3]);
    expect(priv._comboBonusTimeGivenMask, 'Lv3/Lv4 首达位图均已置').toBe(3);
    expect(priv._comboBonusMilestoneCount, '里程碑封顶 6 次').toBe(6);
    // D-4：补偿只累计实际到账；票面合计 28s，早期被 total 上限吸收的部分不入账。
    const ticketSum =
      FLOW_COMBO_BONUS_SEC_LV3 +
      FLOW_COMBO_BONUS_SEC_LV4 +
      FLOW_COMBO_MILESTONE_BONUS_SEC * (6);
    const actualSum = arrivals.reduce((s, v) => s + v, 0);
    expect(priv._starJudgeBonusSec).toBeCloseTo(actualSum, 9);
    expect(priv._comboBonusSec).toBeCloseTo(actualSum, 9);
    expect(priv._starJudgeBonusSec).toBeLessThanOrEqual(ticketSum);
    expect(priv._starJudgeBonusSec).toBeGreaterThan(0);
  });

  it('首达加时不重领：断连后重新达 Lv3 不再发 +4s', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [bigColorLevel()],
      saveKey: 'wxgame.beads.test.fc-s3-no-reaward',
    });
    const game = h.game;
    const cells = fillableCells(h);
    for (let i = 0; i < 55; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `首轮第 ${i + 1} 拍`).toBe(true);
    }
    const firstBonuses = h.all<{ seconds: number; reason: string }>('timer:bonus').filter((b) => b.reason === 'combo-bonus');
    expect(firstBonuses).toHaveLength(1);
    expect(firstBonuses[0]!.seconds).toBe(FLOW_COMBO_BONUS_SEC_LV3);
    h.advance(2.0); // 越 Lv3 1.9s 窗 ⇒ 断连
    expect(h.last<{ reason: string }>('combo:break')).toMatchObject({ reason: 'timeout' });
    for (let i = 55; i < 110; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `次轮第 ${i - 54} 拍`).toBe(true);
    }
    const allBonuses = h.all<{ seconds: number; reason: string }>('timer:bonus').filter((b) => b.reason === 'combo-bonus');
    expect(allBonuses, '重新达 Lv3 不再发首达加时').toHaveLength(1);
    expect(privOf(game)._comboBonusTimeGivenMask & 1).toBe(1);
  });
});

// ═════════════════════════ Scenario 4 · 关卡分 / 老档兼容 / 破纪录 / 云合并

describe('S4 新版 C7 关卡分、难度/选档/直填/从容、老档兼容、破纪录与云 max 合并', () => {
  it('纯函数：基础式、难度 1.25..2.2、选档 1/1.15/1.3、3★/1★ 1.30×、从容 0.5×、钳制与边界', () => {
    expect(LEVEL_SCORE_TIER_MULS).toEqual([1.0, 1.25, 1.55, 1.9]);
    expect(LEVEL_SCORE_CLOCK_MULS).toEqual([1.0, 1.15, 1.3]);
    for (let t = 0; t <= 3; t++) expect(levelDifficultyMultiplier(t, false)).toBe(LEVEL_SCORE_TIER_MULS[t]);
    expect(levelDifficultyMultiplier(-2, false)).toBe(1.0);
    expect(levelDifficultyMultiplier(9, false)).toBe(1.9);
    expect(levelDifficultyMultiplier(2, true)).toBe(LEVEL_SCORE_BOSS_MUL);
    expect(LEVEL_SCORE_BOSS_MUL).toBe(2.2);
    for (let t = 1; t <= 3; t++) expect(clockTierMultiplier(t)).toBe(LEVEL_SCORE_CLOCK_MULS[t - 1]);
    expect(clockTierMultiplier(0)).toBe(1.0);
    expect(clockTierMultiplier(9)).toBe(1.3);

    const base = {
      runPoints: 14450,
      stars: 3,
      ratio: 0.5,
      powerupsUsed: 0,
      expandUsed: false,
      levelTier: 0,
      isBoss: false,
      entryTier: 1,
      calmMode: false,
    };
    const raw = 14450 + Math.round(0.5 * LEVEL_SCORE_SPEED_SCALE) + LEVEL_SCORE_STAR3_BONUS + LEVEL_SCORE_NO_POWERUP_BONUS + LEVEL_SCORE_NO_EXPAND_BONUS;
    expect(computeNormalLevelScore(base)).toBe(raw);
    // 难度档与 Boss 覆盖。
    expect(computeNormalLevelScore({ ...base, levelTier: 1 })).toBe(Math.round(raw * 1.25));
    expect(computeNormalLevelScore({ ...base, levelTier: 2 })).toBe(Math.round(raw * 1.55));
    expect(computeNormalLevelScore({ ...base, levelTier: 3 })).toBe(Math.round(raw * 1.9));
    expect(computeNormalLevelScore({ ...base, levelTier: 2, isBoss: true })).toBe(Math.round(raw * 2.2));
    // 选档乘区 1★ vs 3★ 同操作 = 1.30×（无舍入损失的 raw）。
    const flat = { ...base, runPoints: 10000, ratio: 0, stars: 3, powerupsUsed: 1, expandUsed: true };
    const rawFlat = 10000 + LEVEL_SCORE_STAR3_BONUS;
    expect(computeNormalLevelScore({ ...flat, entryTier: 1 })).toBe(rawFlat);
    expect(computeNormalLevelScore({ ...flat, entryTier: 2 })).toBe(Math.round(rawFlat * 1.15));
    expect(computeNormalLevelScore({ ...flat, entryTier: 3 })).toBe(14300);
    expect(computeNormalLevelScore({ ...flat, entryTier: 3 }) / computeNormalLevelScore({ ...flat, entryTier: 1 })).toBeCloseTo(1.3, 9);
    // 技艺无瑕：2★ 无 3★ 奖 / 用道具 / 扩托盘 逐项移除。
    expect(computeNormalLevelScore({ ...flat, stars: 2, powerupsUsed: 0, expandUsed: false, ratio: 0 })).toBe(
      10000 + LEVEL_SCORE_NO_POWERUP_BONUS + LEVEL_SCORE_NO_EXPAND_BONUS,
    );
    expect(computeNormalLevelScore({ ...base, stars: 2 })).toBe(raw - LEVEL_SCORE_STAR3_BONUS);
    expect(computeNormalLevelScore({ ...base, powerupsUsed: 1 })).toBe(raw - LEVEL_SCORE_NO_POWERUP_BONUS);
    expect(computeNormalLevelScore({ ...base, expandUsed: true })).toBe(raw - LEVEL_SCORE_NO_EXPAND_BONUS);
    // 从容 0.5×；负分归 0；上界钳 999999；ratio / powerups 越界钳制。
    expect(computeNormalLevelScore({ ...base, calmMode: true })).toBe(Math.round(raw * LEVEL_SCORE_CALM_MUL));
    expect(computeNormalLevelScore({ ...base, runPoints: -100 })).toBe(
      Math.round((Math.round(0.5 * LEVEL_SCORE_SPEED_SCALE) + LEVEL_SCORE_STAR3_BONUS + LEVEL_SCORE_NO_POWERUP_BONUS + LEVEL_SCORE_NO_EXPAND_BONUS)),
    );
    expect(computeNormalLevelScore({ ...base, ratio: 9 })).toBe(
      Math.round(raw - Math.round(0.5 * LEVEL_SCORE_SPEED_SCALE) + LEVEL_SCORE_SPEED_SCALE),
    );
    expect(computeNormalLevelScore({ ...base, ratio: -3 })).toBe(
      Math.round(raw - Math.round(0.5 * LEVEL_SCORE_SPEED_SCALE)),
    );
    expect(computeNormalLevelScore({ ...base, runPoints: 1_000_000_000 })).toBe(SETTLE_SCORE_MAX);
    expect(computeNormalLevelScore({ ...base, powerupsUsed: -4 })).toBe(raw);
    expect(computeNormalLevelScore({ ...base, powerupsUsed: 2 })).toBe(raw - LEVEL_SCORE_NO_POWERUP_BONUS);

    // 4 阶连击视觉纯函数（Lv4 补齐）。
    expect(comboVfxSpec(4)).toEqual({ tier: 4, kind: 'burst', durationMs: 420 });
    expect(comboStarCount(4)).toBeGreaterThan(0);
    expect(comboToastText(15, 4)).toBe(`${CLEAR_COMBO_TIER4_PREFIX} ×15`);
    expect(CLEAR_COMBO_TIER4_PREFIX).toBe('匠心入微');
    expect(clearComboLabel(15)).toBe('');
    expect(clearComboLabel(32)).toBe('一气呵成 ×32');
    expect(clearComboLabel(55)).toBe('行云流水 ×55');
    expect(clearComboLabel(85)).toBe('匠心入微 ×85');
  });

  it('老 v7 档（无 bestComboByUid）载入无损；通关新分破纪录置 clearIsNewBest、写 bestComboByUid 并上报 settle-total', async () => {
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const storage = platform.createStorage();
    const saveKey = 'wxgame.beads.test.fc-s4-runtime';
    const old = { ...defaultBeadsSave(), maxUnlockedKey: 'L00095', lastPlayedKey: 'L00095' };
    delete (old as { bestComboByUid?: unknown }).bestComboByUid;
    old.settleBestByUid = { L00095: 3800 };
    storage.set(saveKey, JSON.stringify(old));

    const level = simpleTestLevel({ id: 95 });
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [level],
      saveKey,
      storage,
      canStartRun: () => true,
    });
    const game = h.game;
    expect(game.bestComboForLevel(0), '老档缺省 bestComboByUid = {}').toBe(0);
    const rankCalls: Array<{ board: string; key: string; total: number }> = [];
    (h.services as unknown as { capabilities?: unknown }).capabilities = {
      social: {
        submitRankScore: (board: string, key: string, total: number) => {
          rankCalls.push({ board, key, total });
          return Promise.resolve(true);
        },
      },
    };

    // 填满整个棋盘（不推时钟 ⇒ 3★、ratio=1）。
    const grid = game.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (!grid.isFillable(r, c)) continue;
        const slot = game.giveTrayBead(grid.requiredColor(r, c));
        expect(slot).toBeGreaterThanOrEqual(0);
        game.selectTraySlot(slot);
        expect(game.tapGridCell(r, c), `落子 (${r},${c})`).toBe(true);
      }
    }
    const totalCells = grid.fillableTotal;
    let expectedRunPoints = 0;
    for (let streak = 1; streak <= totalCells; streak++) {
      expectedRunPoints += computeFlowBeatPoints(1, flowComboTierForStreak(streak), false);
    }
    expect(privOf(game)._runFlowScore, '逐拍累计落珠分').toBe(expectedRunPoints);
    const levelTier = difficultyOf(level).tier;
    const expectedScore = computeNormalLevelScore({
      runPoints: expectedRunPoints,
      stars: 3,
      ratio: 1,
      powerupsUsed: 0,
      expandUsed: false,
      levelTier,
      isBoss: false,
      entryTier: 1,
      calmMode: false,
    });
    expect(privOf(game)._tierThisLevel).toBe(1);
    expect(game.lastStars).toBe(3);
    expect(game.lastSettleScore).toBe(expectedScore);
    expect(expectedScore).toBeGreaterThan(3800);
    expect(game.snapshot.clearScore).toBe(expectedScore);
    expect(game.snapshot.clearIsNewBest).toBe(true);
    expect(game.clearScorePrevBest).toBe(3800);
    expect(game.snapshot.clearDifficultyMul).toBeCloseTo(
      levelDifficultyMultiplier(levelTier, false) * clockTierMultiplier(1),
      6,
    );
    expect(game.bestComboForLevel(0), '最高连击写入内存镜像').toBe(totalCells);
    // 续接总榜：旧 3800 被新分覆盖 ⇒ 总榜分 = 新分。
    await Promise.resolve();
    expect(rankCalls).toContainEqual({ board: 'settle-total', key: '', total: expectedScore });

    advancePastClearWave(h);
    game.dispose();
    const persisted = JSON.parse(storage.get(saveKey) ?? '{}') as {
      version: number;
      settleBestByUid: Record<string, number>;
      bestComboByUid: Record<string, number>;
    };
    expect(persisted.version).toBe(7);
    expect(persisted.settleBestByUid.L00095).toBe(expectedScore);
    expect(persisted.bestComboByUid.L00095).toBe(totalCells);
  });

  it('云合并 bestComboByUid 按 Math.max CRDT 合并（稀疏，不补零）', () => {
    const keys = ['L00001', 'L00002', 'L00003'];
    const local = {
      ...defaultBeadsSave(),
      bestComboByUid: { L00001: 5, L00002: 12 },
    };
    const remote = {
      ...defaultBeadsSave(),
      bestComboByUid: { L00001: 9, L00003: 4 },
    };
    const merged = mergeBeadsSave(local, remote, keys);
    expect(merged.bestComboByUid).toEqual({ L00001: 9, L00002: 12, L00003: 4 });
    // 任一侧缺字段（老档）不抛错、以有值侧为准。
    const oldLocal = { ...defaultBeadsSave() };
    delete (oldLocal as { bestComboByUid?: unknown }).bestComboByUid;
    const merged2 = mergeBeadsSave(oldLocal, { ...defaultBeadsSave(), bestComboByUid: { L00001: 7 } }, keys);
    expect(merged2.bestComboByUid).toEqual({ L00001: 7 });
  });
});

// ═════════════════════════ Scenario 5 · 静态帧零图元 + Lv1–Lv4 演出 + reduceMotion

describe('S5 静态默认帧零新增图元、Lv1–Lv4 胶囊/飘字/盘缘/飞钟与 reduceMotion 退化', () => {
  it('纯函数：飞钟弧线、胶囊弹跳、结算滚动与 Fever 周期 ≤ 1.5Hz', () => {
    const out = { x: 0, y: 0, alpha: 0 };
    timeFlyPointInto(0, 100, 200, 375, 1200, out);
    expect(out.x).toBeCloseTo(100, 6);
    expect(out.y).toBeCloseTo(200, 6);
    expect(out.alpha).toBe(0);
    timeFlyPointInto(0.5, 100, 200, 375, 1200, out);
    expect(out.alpha).toBe(1);
    expect(out.y).toBeGreaterThan((200 + 1200) / 2); // 控制点上偏 ⇒ 上弧
    timeFlyPointInto(1, 100, 200, 375, 1200, out);
    expect(out.x).toBeCloseTo(375, 6);
    expect(out.y).toBeCloseTo(1200, 6);
    expect(out.alpha).toBe(0);

    expect(timerBounceScale(0, false)).toBe(1);
    expect(timerBounceScale(0.5, false)).toBeCloseTo(1.16, 6);
    expect(timerBounceScale(1, false)).toBe(1);
    expect(timerBounceScale(0.5, true)).toBe(1);

    expect(rollDisplayInt(1234, 0, CLEAR_ROLL_MS, false)).toBe(0);
    expect(rollDisplayInt(1234, CLEAR_ROLL_MS / 2, CLEAR_ROLL_MS, false)).toBe(Math.round(1234 * 0.875));
    expect(rollDisplayInt(1234, CLEAR_ROLL_MS, CLEAR_ROLL_MS, false)).toBe(1234);
    expect(rollDisplayInt(1234, 10, CLEAR_ROLL_MS, true)).toBe(1234);
    expect(rollDisplayInt(NaN, 10, CLEAR_ROLL_MS, false)).toBe(0);
    // §3.8 红线：Fever 盘缘呼吸周期 900ms ⇒ 1.11Hz ≤ 1.5Hz < 3Hz。
    expect(FLOW_FEVER_RIM_PERIOD_MS).toBe(900);
    expect(1000 / FLOW_FEVER_RIM_PERIOD_MS).toBeLessThanOrEqual(1.5);

    expect(TIME_FLY_MS).toBe(900);
    expect(FLOW_COMBO_MILESTONE_STEP).toBe(15);
  });

  it('静态默认帧：flowComboTier 0 / 无飘字 / 无飞钟 / 无弹跳；渲染命令与中性快照逐字节一致且零新图元', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [colorLevel()],
      saveKey: 'wxgame.beads.test.fc-s5-static',
    });
    h.advance(FRAME);
    const base = h.game.snapshot;
    expect(base.flowComboStreak).toBe(0);
    expect(base.flowComboTier).toBe(0);
    expect(base.flowComboMultiplier).toBe(1);
    expect(base.flowComboWindowRatio).toBe(0);
    expect(base.comboToastCount).toBe(0);
    expect(base.timeFlyCount).toBe(0);
    expect(base.timerBounceProgress).toBe(0);
    const neutral = {
      ...base,
      flowComboStreak: 0,
      flowComboTier: 0,
      flowComboMultiplier: 1,
      flowComboWindowRatio: 0,
    };
    const cmds = renderSnap(base);
    expect(JSON.stringify(renderSnap(neutral))).toBe(JSON.stringify(cmds));
    const texts = textsOf(cmds);
    expect(texts.some((t) => t.startsWith('连击 ×'))).toBe(false);
    expect(texts.some((t) => /^\+\d+s$/.test(t))).toBe(false);
  });

  it('Lv1–Lv4 心流胶囊、飘字（铜牌/多层光晕/微星/+N）、Fever 盘缘、飞钟与 reduceMotion', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [colorLevel()],
      saveKey: 'wxgame.beads.test.fc-s5-visual',
    });
    h.advance(FRAME);
    const base = { ...h.game.snapshot };
    const weak = base as Parameters<typeof buildBeadsFrame>[1];

    // ① 心流胶囊：tier 1..3 各 4 rect + 2 text，tier 4 另叠 Fever 盘缘 8 rect。
    const tiers: Array<[number, number, string]> = [
      [1, 3, '×1.5'],
      [2, 6, '×2.5'],
      [3, 10, '×4'],
      [4, 15, '×5'],
    ];
    for (const [tier, streak, label] of tiers) {
      const snap = {
        ...base,
        mode: 'normal' as const,
        flowComboTier: tier,
        flowComboStreak: streak,
        flowComboMultiplier: flowComboMultiplierForTier(tier),
        flowComboWindowRatio: 0.5,
      };
      expect(deltaKind(snap, weak, 'rect'), `tier ${tier} 胶囊（tier4 含 Fever 8 边）`).toBe(tier >= 4 ? 12 : 4);
      expect(deltaKind(snap, weak, 'text'), `tier ${tier} 徽标 + 连击文案`).toBe(2);
      const texts = textsOf(renderSnap(snap));
      expect(texts).toContain(label);
      expect(texts).toContain(`连击 ×${streak}`);
    }

    // ② 四阶飘字牌面/火星/+N 跳分（程序化回退腿，`[WXG-T-1428]` 四档强区分）。
    const toastSnap = (tier: number, streak: number, reduceMotion = false) =>
      ({
        ...base,
        reduceMotion,
        mode: 'normal' as const,
        comboToastCount: 1,
        comboToastStreaks: [streak, 0, 0, 0],
        comboToastTiers: [tier, 0, 0, 0],
        comboToastRows: [0, -1, -1, -1],
        comboToastCols: [0, -1, -1, -1],
        comboToastProgress: [0.9, 0, 0, 0],
        comboToastPoints: [120, 0, 0, 0],
      }) as typeof weak;
    // `[WXG-T-1434]` 火星每第 3 枚改旋转 4 角星 polygon（Lv1/2/3/4 星数 = 2/4/6/12），偶数星叠暖白圆心；
    // p=0.9 时 Lv3 扫光（p<0.65）与 Lv4 冲击波（p<0.55）已过窗，仅星芒/静态皇冠计 polygon。
    const t1 = toastSnap(1, 3);
    expect(deltaKind(t1, weak, 'rect'), 'Lv1 暖橡牌：底框 + 底缘高光条').toBe(2);
    expect(deltaKind(t1, weak, 'polygon'), 'Lv1 4 角星屑 2 枚').toBe(2);
    expect(deltaKind(t1, weak, 'circle'), 'Lv1 非星火星 4 + 暖白圆心 1').toBe(5);
    expect(deltaKind(t1, weak, 'text'), '含 +{points} 1px 投影（WXG-T-1471）').toBe(4);
    expect(textsOf(renderSnap(t1))).toContain('+120');
    const t2 = toastSnap(2, 6);
    expect(deltaKind(t2, weak, 'rect'), 'Lv2 古铜牌 1 底框').toBe(1);
    expect(deltaKind(t2, weak, 'circle'), 'Lv2 四角铜锈钉 4 + 火星圆 8').toBe(12);
    expect(deltaKind(t2, weak, 'polygon'), 'Lv2 4 角星屑 4 枚').toBe(4);
    expect(deltaKind(t2, weak, 'text'), '含 +{points} 1px 投影（WXG-T-1471）').toBe(4);
    expect(textsOf(renderSnap(t2))).toContain('一气呵成 ×6');
    const t3 = toastSnap(3, 10);
    expect(deltaKind(t3, weak, 'rect'), 'Lv3 2 层光晕 + 底框 + 内压边').toBe(4);
    expect(deltaKind(t3, weak, 'polygon'), 'Lv3 4 角星屑 6 枚').toBe(6);
    expect(deltaKind(t3, weak, 'circle'), 'Lv3 火星圆 15 枚').toBe(15);
    expect(textsOf(renderSnap(t3))).toContain('行云流水 ×10');
    const t4 = toastSnap(4, 15);
    expect(deltaKind(t4, weak, 'rect'), 'Lv4 3 层光晕 + 底框 + 熔核内压').toBe(5);
    expect(deltaKind(t4, weak, 'polygon'), 'Lv4 顶缘皇冠剪影 1 + 4 角星屑 12').toBe(13);
    expect(deltaKind(t4, weak, 'circle'), 'Lv4 火星圆 30 枚').toBe(30);
    expect(textsOf(renderSnap(t4))).toContain('匠心入微 ×15');

    // reduceMotion：火星/扫光/冲击波全关停，牌面/光晕/皇冠静态保留，+N 仍在。
    const t4rm = toastSnap(4, 15, true);
    expect(deltaKind(t4rm, weak, 'circle'), 'rm 关停火星与冲击波').toBe(0);
    expect(deltaKind(t4rm, weak, 'polygon'), 'rm 仍保留静态皇冠').toBe(1);
    expect(deltaKind(t4rm, weak, 'rect'), 'rm 仍保留静态宽匾 + 3 层光晕 + 熔核').toBe(5);
    expect(textsOf(renderSnap(t4rm))).toContain('匠心入微 ×15');
    expect(textsOf(renderSnap(t4rm))).toContain('+120');

    // ③ Lv4 Fever 盘缘：tier4 比 tier3 多 2 层 × 4 边 = 8 rect；rm 恒 8 rect（静止框）。
    const cap3 = {
      ...base,
      mode: 'normal' as const,
      flowComboTier: 3,
      flowComboStreak: 10,
      flowComboMultiplier: 4,
      flowComboWindowRatio: 0.5,
    };
    const cap4 = { ...cap3, flowComboTier: 4, flowComboStreak: 15, flowComboMultiplier: 5 };
    expect(deltaKind(cap4, cap3, 'rect')).toBe(8);
    expect(deltaKind({ ...cap4, reduceMotion: true }, { ...cap3, reduceMotion: true }, 'rect')).toBe(8);
    expect(deltaKind(cap4, cap3, 'text')).toBe(0);

    // ④ 通用飞钟：reason 1 多琥珀外环（+1 rect），2 星 + `+Xs` 文案；rm 无星仍显文案。
    const flySnap = (reason: number, reduceMotion = false, progress = 0.5) =>
      ({
        ...base,
        reduceMotion,
        timeFlyCount: 1,
        timeFlySeconds: [4, 0, 0, 0],
        timeFlyReason: [reason, 0, 0, 0],
        timeFlyRows: [1, -1, -1, -1],
        timeFlyCols: [1, -1, -1, -1],
        timeFlyProgress: [progress, 0, 0, 0],
      }) as typeof weak;
    const flyCombo = flySnap(1);
    expect(deltaKind(flyCombo, weak, 'rect'), 'reason 1 = 外环 + 微牌').toBe(2);
    expect(deltaKind(flyCombo, weak, 'text')).toBe(1);
    expect(deltaKind(flyCombo, weak, 'polygon'), '2 枚随行微星').toBe(2);
    expect(textsOf(renderSnap(flyCombo))).toContain('+4s');
    const flyColor = flySnap(0);
    expect(deltaKind(flyColor, weak, 'rect'), 'reason 0 = 仅微牌').toBe(1);
    expect(deltaKind(flyColor, weak, 'polygon')).toBe(2);
    const flyRm = flySnap(1, true);
    expect(deltaKind(flyRm, weak, 'polygon'), 'rm 飞钟无星屑').toBe(0);
    expect(deltaKind(flyRm, weak, 'text')).toBe(1);
    expect(deltaKind(flyRm, weak, 'rect')).toBe(2);
  });

  it('四张新暖木切图双腿：resolver 就绪时胶囊/飘字走 blit 资产键，缺图回落程序化', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [colorLevel()],
      saveKey: 'wxgame.beads.test.fc-s5-bitmap',
    });
    h.advance(FRAME);
    const base = { ...h.game.snapshot };
    const makeSnap = (tier: number, streak: number, multiplier: number) =>
      ({
        ...base,
        mode: 'normal' as const,
        flowComboTier: tier,
        flowComboStreak: streak,
        flowComboMultiplier: multiplier,
        flowComboWindowRatio: 0.5,
        comboToastCount: 1,
        comboToastStreaks: [streak, 0, 0, 0],
        comboToastTiers: [tier, 0, 0, 0],
        comboToastRows: [0, -1, -1, -1],
        comboToastCols: [0, -1, -1, -1],
        comboToastProgress: [0.9, 0, 0, 0],
        comboToastPoints: [120, 0, 0, 0],
      }) as typeof base;
    const allow = new Set<string>([
      DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood,
      DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold,
      DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze,
      DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten,
      DIALOG_CONTENT_TEXTURES.newBestBadge,
    ]);
    try {
      setMenuBitmapResolver((id) => allow.has(id));
      const blitIds = (snap: typeof base): string[] =>
        renderSnap(snap)
          .filter((c) => c.kind === 'blit')
          .map((c) => (c as { textureId: string }).textureId);
      const gold4 = blitIds(makeSnap(4, 15, 5));
      expect(gold4.filter((id) => id === DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold).length, 'tier4 胶囊 lv3 gold 1 次').toBe(1);
      expect(
        gold4.filter((id) => id === DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten).length,
        'Lv4 飘字牌面走 comboPlaqueLv4Molten 1 次',
      ).toBe(1);
      const wood2 = blitIds(makeSnap(2, 6, 2.5));
      expect(wood2.filter((id) => id === DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood).length, 'tier2 胶囊 lv1 wood 1 次').toBe(1);
      expect(
        wood2.filter((id) => id === DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze).length,
        'Lv2 飘字牌面走 comboPlaqueLv2Bronze 1 次',
      ).toBe(1);

      // 结算「新纪录」徽章走 newBestBadge blit 腿。
      const h2 = createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel({ id: 95 })],
        saveKey: 'wxgame.beads.test.fc-s5-bitmap-clear',
      });
      const grid = h2.game.grid;
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          if (!grid.isFillable(r, c)) continue;
          const slot = h2.game.giveTrayBead(grid.requiredColor(r, c));
          h2.game.selectTraySlot(slot);
          h2.game.tapGridCell(r, c);
        }
      }
      advancePastClearWave(h2);
      expect(h2.game.snapshot.clearIsNewBest).toBe(true);
      const clearSnap = {
        ...h2.game.snapshot,
        clearPanelModalState: 'open' as const,
        clearPanelProgress: 1,
        clearPanelAgeMs: CLEAR_ROLL_MS,
      };
      const clearBlits = renderSnap(clearSnap)
        .filter((c) => c.kind === 'blit')
        .map((c) => (c as { textureId: string }).textureId);
      expect(clearBlits).toContain(DIALOG_CONTENT_TEXTURES.newBestBadge);
    } finally {
      setMenuBitmapResolver();
    }
  });
});

// ═════════════════════════ WXG-T-1315 结算面板连击奖励总加时
describe('WXG-T-1315 结算面板连击奖励总加时（页脚汇总行 + 快照投影 + 跨局/模式隔离）', () => {
  it('纯函数 clearComboBonusLabel：非法/非正 ⇒ ""；有效秒数四舍五入为「连击加时 +N秒」', () => {
    expect(clearComboBonusLabel(0)).toBe('');
    expect(clearComboBonusLabel(-3)).toBe('');
    expect(clearComboBonusLabel(Number.NaN)).toBe('');
    expect(clearComboBonusLabel(Number.POSITIVE_INFINITY)).toBe('');
    expect(clearComboBonusLabel(0.4), '四舍五入不足 1 秒 ⇒ 不绘制').toBe('');
    expect(clearComboBonusLabel(4)).toBe('连击加时 +4秒');
    expect(clearComboBonusLabel(13.6)).toBe('连击加时 +14秒');
  });

  it('普通关 55 连（+4s 实际到账）→ 结算快照 clearComboBonusSec=4、面板页脚绘制且位于 hint 行之下；跨局/禅意/冲刺归零', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [lv3ColorLevel(), simpleTestLevel({ id: 96 })],
      saveKey: 'wxgame.beads.test.t1315-normal',
    });
    const cells = fillableCells(h);
    h.advance(10); // 先走掉一段，避开满钟 cap 吸收（否则 +4s 只到账 1.5s）
    for (let i = 0; i < 55; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `第 ${i + 1} 拍`).toBe(true);
    }
    expect(privOf(h.game)._comboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
    expect(h.game.snapshot.clearComboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
    h.advance(6, 0.5); // 超窗断连（峰值保留 55，后续慢放不再抬高峰值）

    // 慢放填完剩余格（每颗间隔 6s 超窗断连，不触发新的连击加时）。
    for (let i = 55; i < cells.length; i++) {
      expect(placeColor(h.game, h.game.grid.requiredColor(cells[i]!.row, cells[i]!.col), cells[i]!.row, cells[i]!.col)).toBe(true);
      h.advance(6, 0.5);
    }
    expect(h.game.phase).toBe('level-clear');
    advancePastClearWave(h);
    expect(h.game.snapshot.clearMaxCombo).toBe(55);
    expect(h.game.snapshot.clearComboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);

    const layout = clearPanelLayout({ lastLevel: false });
    expect(layout.comboBonusY).toBeLessThan(layout.hintY);
    expect(layout.comboBonusY).toBeGreaterThan(layout.content.yMin);
    const snap = {
      ...h.game.snapshot,
      clearPanelModalState: 'open' as const,
      clearPanelProgress: 1,
    };
    const cmds = renderSnap(snap);
    const footer = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> =>
        c.kind === 'text' && c.text === `连击加时 +${FLOW_COMBO_BONUS_SEC_LV3}秒`,
    );
    expect(footer, '结算面板绘制连击加时汇总').toBeDefined();
    expect(footer!.y).toBe(layout.comboBonusY);

    // 2★ 差距提示与连击加时汇总行可同时存在（回放钮避让区同提示行居中）。
    const gapSnap = {
      ...snap,
      mode: 'normal' as const,
      calmMode: false,
      revived: false,
      clearArtisanOrderTitle: '',
      clearArtisanOrderFirst: false,
      clearStars: 2,
      clearStarsShown: 2,
      clearElapsed: 250,
      clearMaxCombo: 10,
      clearComboBonusSec: 13,
      finishLevels: [colorLevel()],
      levelIndex: 0,
    };
    const gapTexts = textsOf(renderSnap(gapSnap));
    expect(gapTexts.some((t) => t.startsWith('再快') && t.includes('可得3★')), '差距提示在位').toBe(true);
    expect(gapTexts).toContain('连击加时 +13秒');
    // 默认值 0 ⇒ 零页脚命令（金样零漂移）。
    expect(textsOf(renderSnap({ ...gapSnap, clearComboBonusSec: 0 })).some((t) => t.includes('连击加时'))).toBe(false);

    // 下一关：换关 = 新局 ⇒ 累计归零。
    const next = layout.buttons.find((b) => b.id === 'next')!.rect;
    expect(h.game.tapDesign((next.xMin + next.xMax) / 2, (next.yMin + next.yMax) / 2)).toBe(true);
    expect(h.game.phase).toBe('playing');
    expect(privOf(h.game)._comboBonusSec).toBe(0);
    expect(h.game.snapshot.clearComboBonusSec).toBe(0);

    // 跨模式隔离：禅意 / 冲刺投影恒 0。
    h.game.startZenLevel(0);
    expect(h.game.mode).toBe('zen');
    expect(h.game.snapshot.clearComboBonusSec).toBe(0);
    h.game.startSprint();
    expect(h.game.mode).toBe('sprint');
    expect(h.game.snapshot.clearComboBonusSec).toBe(0);
  });

  it('Boss 关连击加时同样计入汇总（实际到账）且同口径计入 D-4 补偿账 _starJudgeBonusSec', () => {
    const bossWide = { ...bigColorLevel(), id: 9, uid: 'L00009' };
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [bossWide],
      saveKey: 'wxgame.beads.test.t1315-boss',
    });
    const cells = fillableCells(h);
    h.advance(10); // 先走掉一段，避开满钟 cap 吸收
    for (let i = 0; i < 55; i++) {
      expect(placeCorrect(h, cells[i]!.row, cells[i]!.col), `第 ${i + 1} 拍`).toBe(true);
    }
    expect(privOf(h.game)._comboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
    expect(privOf(h.game)._starJudgeBonusSec, 'Boss 关 D-4 同口径补偿').toBe(FLOW_COMBO_BONUS_SEC_LV3);
    expect(h.game.snapshot.clearComboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
  });
});
