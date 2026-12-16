/**
 * `[WXG-T-1230 · TODO-P1-S3]`「一气呵成」连击进结算展示与印章事件钩子 —— 专项单测
 * （spec `production/specs/beads-phase2-combo-clear-display/spec.md` §6 Scenario 1–5）。
 *
 * 判据面：
 * - **S1** 纯函数 `clearComboLabel` 全边界（`< 4` / 非有限数 ⇒ `''`；4..6 ⇒ `一气呵成 ×N`；≥ 7 ⇒ `行云流水 ×N`）；
 * - **S2** 真输入链（K-038 `tapInFrame`）峰值追踪 + 超窗断连**保留峰值** + `level:cleared`
 *   payload 钩子 + 结算第 4 行小字 + 局内 HUD 零连击（D6 负臂）+ 跨关 / 跨模式清零隔离；
 * - **S3** 结算木牌第 4 行三级**排他**（从容 > 差距 `gap > 0` > 连击）与 E2 大字号 /
 *   opening 补间 `frame*` 同比缩放（K-186）；
 * - **S4** 崩溃快照保值（onPause → 重启恢复峰值不清）与老快照 / 非法值安全降级 `0`；
 * - **S5** 续时（revive）同局保值：超时续时后通关仍印 `行云流水 ×7` 且钩子带 tier 3。
 */

import { describe, expect, it } from 'vitest';
import { MockRewardedAdProvider, RenderModelBuilder, type DrawCommand, type TextCommand } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BEAD_CELL, BEAD_PITCH, DESIGN_H, DESIGN_W } from '../src/config/tuning.js';
import {
  CLEAR_COMBO_MIN_TIER,
  CLEAR_COMBO_TIER2_PREFIX,
  CLEAR_COMBO_TIER3_PREFIX,
  CLEAR_COMBO_TIER4_PREFIX,
  clearComboLabel,
  clearPanelLayout,
} from '../src/systems/clear-panel.js';
import { FLOW_COMBO_TIERS } from '../src/config/tuning.js';
import { failPanelLayout, type FailPanelAction } from '../src/systems/fail-panel.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { CRASH_KEY, parseCrashSnapshot } from '../src/game/crash-snapshot.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import {
  advancePastClearWave,
  createBeadsHarness,
  placeColor,
  simpleTestLevel,
  tapInFrame,
  type Harness,
} from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import type { BeadsSnapshot } from '../src/game/state.js';

// ───────────────────────────────────────────────────────── 夹具小件 ─────────

const SAVE_KEY = 'wxgame.beads.test.combo-clear-display';

type Patch = Partial<BeadsSnapshot>;

/** 静止态渲染（结算面板相位钉 `open`/1，patch 可覆盖；判例 = `dialog-content-play.test.ts`）。 */
function render(h: Harness, patch: Patch = {}): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, {
    ...h.game.snapshot,
    clearPanelModalState: 'open',
    clearPanelProgress: 1,
    ...patch,
  }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

function textOf(cmds: readonly DrawCommand[]): string[] {
  return cmds
    .filter((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text')
    .map((c) => c.text);
}

function textCmd(cmds: readonly DrawCommand[], text: string): TextCommand {
  const hit = cmds.filter(
    (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === text,
  );
  expect(hit.length, `text "${text}" 应恰出现一次`).toBe(1);
  return hit[0]!;
}

function fontSizeOf(font: string | undefined): number {
  const m = /([\d.]+)\s*px/.exec(font ?? '');
  expect(m, `font 串可解析字号：${font}`).not.toBeNull();
  return Number(m![1]!);
}

/** 格心设计坐标（与 `view-model.drawGrid` 同一公式；判例 = `denied-press.test.ts`）。 */
function cellCenter(snap: BeadsSnapshot, row: number, col: number): { x: number; y: number } {
  return {
    x: snap.gridLeft + BEAD_CELL / 2 + BEAD_PITCH * col,
    y: snap.gridTop - BEAD_CELL / 2 - BEAD_PITCH * row,
  };
}

/**
 * 小盘测试关：6×5 中右两列 locked（`x`）⇒ 可填 15 格（整关 BOOT 校验通过的**最小改动盘**，
 * 判例 = `denied-press.test.ts` 的 `x`/`.` 混排）。用途 = 减少「慢放通关」腿的推进成本。
 */
function smallLevel(overrides: Partial<Parameters<typeof simpleTestLevel>[0]> = {}): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    pattern: ['123xxx', '123xxx', '123xxx', '123xxx', '123xxx'],
    ...overrides,
  });
}

/** 三色矩形盘（cols 为 3 的倍数）：按需给够逐颗连击到目标档位的可填格。 */
function rectLevel(rows: number, cols: number, overrides: Partial<Parameters<typeof simpleTestLevel>[0]> = {}): ReturnType<typeof simpleTestLevel> {
  const row = Array.from({ length: cols }, (_, i) => String((i % 3) + 1)).join('');
  return simpleTestLevel({ cols, rows, pattern: Array.from({ length: rows }, () => row), ...overrides });
}

/** 正确归位 `count` 颗（首个可填空格填应填色；不推进时钟 ⇒ 连击窗口不流逝）。 */
function placeCorrect(game: BeadsGame, count: number): void {
  let placed = 0;
  for (let r = 0; r < game.grid.rows && placed < count; r++) {
    for (let c = 0; c < game.grid.cols && placed < count; c++) {
      if (!game.grid.isFillable(r, c)) continue;
      if (game.grid.cell(r, c)?.state === 'filled') continue;
      if (!placeColor(game, game.grid.requiredColor(r, c), r, c)) {
        throw new Error(`place failed at (${r},${c})`);
      }
      placed++;
    }
  }
  if (placed < count) throw new Error(`only placed ${placed}/${count}`);
}

/** 填满剩余格（跳过已填格；通关语义同 `dialog-content-play.test.ts::fillBoard`）。 */
function fillRemaining(game: BeadsGame): void {
  for (let r = 0; r < game.grid.rows; r++) {
    for (let c = 0; c < game.grid.cols; c++) {
      if (!game.grid.isFillable(r, c)) continue;
      if (game.grid.cell(r, c)?.state === 'filled') continue;
      if (!placeColor(game, game.grid.requiredColor(r, c), r, c)) {
        throw new Error(`place failed at (${r},${c})`);
      }
    }
  }
}

/**
 * **单颗慢放**填满剩余格（spec §6 S2/S4/S5 语义）：每颗之间推进 > `COMBO_WINDOW_S`（5s）
 * ⇒ 每颗落子前 streak 已被超窗断连归 0，当前 streak 恒 ≤ 1，**峰值不被抬高**。
 */
function fillRemainingSlow(h: Harness): void {
  for (let r = 0; r < h.game.grid.rows; r++) {
    for (let c = 0; c < h.game.grid.cols; c++) {
      if (!h.game.grid.isFillable(r, c)) continue;
      if (h.game.grid.cell(r, c)?.state === 'filled') continue;
      if (!placeColor(h.game, h.game.grid.requiredColor(r, c), r, c)) {
        throw new Error(`place failed at (${r},${c})`);
      }
      h.advance(6, 0.5); // 超窗断连（streak 归 0；峰值不动）。board 已满时本帧即 level-clear，无副作用。
    }
  }
}

function tapFail(game: BeadsGame, id: FailPanelAction): boolean {
  const button = failPanelLayout(true, game.calmOfferAvailable).buttons.find((b) => b.id === id);
  if (!button) throw new Error(`fail-panel: no button "${id}"`);
  return game.tapDesign((button.rect.xMin + button.rect.xMax) / 2, (button.rect.yMin + button.rect.yMax) / 2);
}

/** 真输入链（K-038）归位一颗：托盘装配走命令前置，落珠走 `beginFrame → push → update → endFrame`。 */
function placeViaRealChain(h: Harness, row: number, col: number): void {
  const color = h.game.grid.requiredColor(row, col);
  const slot = h.game.giveTrayBead(color);
  if (slot < 0) throw new Error(`托盘满：(${row},${col})`);
  expect(h.game.selectTraySlot(slot)).toBe(true);
  const p = cellCenter(h.game.snapshot, row, col);
  tapInFrame(h, p.x, p.y);
  expect(h.game.grid.cell(row, col)?.state).toBe('filled');
}

// ───────────────────────────────────────────────── Scenario 1 · 纯函数 ────

describe('S1 · clearComboLabel 纯函数档位映射与非法入参防线（spec §6 S1）', () => {
  it('四阶边界：< 32 与非有限数 ⇒ ""；32..54 ⇒ 一气呵成 ×N；55..84 ⇒ 行云流水 ×N；≥ 85 ⇒ 匠心入微 ×N（逐颗计数）', () => {
    const cases: readonly [number, string][] = [
      [-1, ''],
      [0, ''],
      [15, ''],
      [31, ''],
      [32, `${CLEAR_COMBO_TIER2_PREFIX} ×32`],
      [54, `${CLEAR_COMBO_TIER2_PREFIX} ×54`],
      [55, `${CLEAR_COMBO_TIER3_PREFIX} ×55`],
      [84, `${CLEAR_COMBO_TIER3_PREFIX} ×84`],
      [85, `${CLEAR_COMBO_TIER4_PREFIX} ×85`],
      [120, `${CLEAR_COMBO_TIER4_PREFIX} ×120`],
      [32.9, `${CLEAR_COMBO_TIER2_PREFIX} ×32`],
      [Number.NaN, ''],
      [Number.POSITIVE_INFINITY, ''],
    ];
    for (const [input, expected] of cases) {
      expect(clearComboLabel(input), `clearComboLabel(${input})`).toBe(expected);
    }
  });

  it('文案绝不含分值 / 倍率字样；常量钉死（复用 §3.10 零魔法阈值）', () => {
    expect(CLEAR_COMBO_MIN_TIER).toBe(2);
    expect(CLEAR_COMBO_TIER2_PREFIX).toBe('一气呵成');
    expect(CLEAR_COMBO_TIER3_PREFIX).toBe('行云流水');
    expect(CLEAR_COMBO_TIER4_PREFIX).toBe('匠心入微');
    expect(FLOW_COMBO_TIERS).toEqual([15, 32, 55, 85]);
    for (const n of [32, 54, 55, 84, 85, 120, 999]) {
      const label = clearComboLabel(n);
      expect(label).not.toContain('分');
      expect(label).not.toContain('倍');
      expect(label).toMatch(/^[\u4e00-\u9fa5]+ ×\d+$/);
    }
  });
});

// ────────────────────────────── Scenario 2 · 真链峰值 / 断连保留 / 钩子 ────

describe('S2 · 真输入链峰值追踪、断连保留与跨局 / 跨模式隔离（spec §6 S2）', () => {
  it('真链连归 32 颗（峰值 32）→ 超窗断连不清峰值 → 慢放通关（3★）钩子 maxCombo 32 / tier 2 + 第 4 行小字', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [rectLevel(6, 6, { id: 90 }), simpleTestLevel({ id: 92 })],
      saveKey: SAVE_KEY,
    });
    expect(h.game.phase).toBe('playing');
    expect(h.game.mode).toBe('normal');

    // ① 真输入链连续归位 32 颗（K-038：关键交互必有一条真链用例；`[WXG-T-1317]` 逐颗计数下 streak 32 = Lv2）。
    const cells: { row: number; col: number }[] = [];
    outer: for (let r = 0; r < h.game.grid.rows; r++) {
      for (let c = 0; c < h.game.grid.cols; c++) {
        if (!h.game.grid.isFillable(r, c)) continue;
        cells.push({ row: r, col: c });
        if (cells.length === 32) break outer;
      }
    }
    for (const { row, col } of cells) placeViaRealChain(h, row, col);
    expect(h.game.maxPlaceCombo).toBe(32);

    // ② 局内 HUD 零连击字样（D6 负臂：play-page 渲染流无「一气呵成 / 行云流水 / COMBO」）。
    const hudTexts = textOf(render(h));
    expect(hudTexts.some((t) => t.includes('一气呵成') || t.includes('行云流水') || t.includes('COMBO'))).toBe(false);

    // ③ 等待超 Lv2 窗口断连：`combo:break` 发出、当前 streak 归 0，**峰值保留 32**。
    expect(h.count('combo:break')).toBe(0);
    h.advance(6); // 窗口 2.4s（`FLOW_COMBO_WINDOWS_S[2]`）+ 余量 ⇒ timeout 断连
    expect(h.count('combo:break')).toBe(1);
    expect(h.game.maxPlaceCombo).toBe(32);

    // ④ 单颗慢放通关（每颗间隔 > 3.2s 超窗 ⇒ streak 恒 ≤ 1，峰值保留 32；不推进 ⇒ 3★）。
    fillRemainingSlow(h);
    expect(h.game.phase).toBe('level-clear');
    expect(h.game.maxPlaceCombo).toBe(32);
    advancePastClearWave(h);
    expect(h.game.lastStars).toBe(3);
    expect(h.game.snapshot.clearMaxCombo).toBe(32);

    const payload = h.last<{ maxCombo: number; maxComboTier: number }>('level:cleared')!;
    expect(payload.maxCombo).toBe(32);
    expect(payload.maxComboTier).toBe(2);

    // ⑤ 结算木牌第 4 行（hintY）印连击小字。
    const cmds = render(h);
    const combo = textCmd(cmds, '一气呵成 ×32');
    const layout = clearPanelLayout({ lastLevel: false });
    expect(combo.y).toBe(layout.hintY);
  });

  it('跨局清零（下一关）与跨模式隔离（zen / sprint 投影恒 0）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [smallLevel({ id: 90 }), simpleTestLevel({ id: 92 })],
      saveKey: `${SAVE_KEY}-isolation`,
    });
    placeCorrect(h.game, 5);
    expect(h.game.maxPlaceCombo).toBe(5);
    h.advance(6, 0.5); // 先超窗断连（streak 归 0），⇒ 后续慢放不抬高峰值（主臂同门）
    fillRemainingSlow(h);
    advancePastClearWave(h);
    expect(h.game.snapshot.clearMaxCombo).toBe(5);

    // 下一关：换关 = 新局 ⇒ 峰值归 0（`_setupLevel` → `_resetPlaceCombo`）。
    const next = clearPanelLayout({ lastLevel: false }).buttons.find((b) => b.id === 'next')!.rect;
    expect(h.game.tapDesign((next.xMin + next.xMax) / 2, (next.yMin + next.yMax) / 2)).toBe(true);
    expect(h.game.phase).toBe('playing');
    expect(h.game.maxPlaceCombo).toBe(0);
    expect(h.game.snapshot.clearMaxCombo).toBe(0);

    // 切禅意：非 normal 模式投影结构性归 0（守 D6 / 模式隔离）。
    h.game.startZenLevel(0);
    expect(h.game.mode).toBe('zen');
    expect(h.game.snapshot.clearMaxCombo).toBe(0);

    // 切冲刺：`startSprintRun` 复位点清峰值，投影同恒 0。
    h.game.startSprint();
    expect(h.game.mode).toBe('sprint');
    expect(h.game.maxPlaceCombo).toBe(0);
    expect(h.game.snapshot.clearMaxCombo).toBe(0);
  });
});

// ────────────────────────── Scenario 3 · 第 4 行排他 + K-186 缩放 ──────────

describe('S3 · 结算木牌第 4 行排他优先级与缩放 / 大字号保真（spec §6 S3）', () => {
  /** 已通关 3★ 的活局夹具（四态 patch 全在其快照上做）。 */
  function clearedHarness(key: string): Harness {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key });
    placeCorrect(h.game, 1);
    fillRemaining(h.game);
    advancePastClearWave(h);
    expect(h.game.phase).toBe('level-clear');
    return h;
  }

  it('四态排他：从容 > 差距（gap > 0）> 连击；gap === 0 / 3★ / 续时让位连击；峰值 31（tier 1）零第 4 行', () => {
    const h = clearedHarness(`${SAVE_KEY}-s3`);
    const noComboText = (texts: readonly string[]): boolean =>
      texts.some((t) => t.includes('行云流水') || t.includes('一气呵成') || t.includes('匠心入微'));
    // ① calmMode（1★ 封顶）：只印从容，不印连击。
    let texts = textOf(render(h, { calmMode: true, clearMaxCombo: 55 }));
    expect(texts).toContain('从容一局 · 封顶1★');
    expect(noComboText(texts)).toBe(false);

    // ② 未满 3★ 且 gap > 0：只印差距，不印连击。
    texts = textOf(render(h, { calmMode: false, revived: false, clearStars: 2, clearElapsed: 250, clearMaxCombo: 55 }));
    expect(texts.some((t) => t.includes('可得3★'))).toBe(true);
    expect(noComboText(texts)).toBe(false);

    // ②' gap === 0（已踩线）：行让位连击小字。
    texts = textOf(render(h, { calmMode: false, revived: false, clearStars: 2, clearElapsed: 0, clearMaxCombo: 55 }));
    expect(texts).toContain('行云流水 ×55');

    // ③ 续时通关（revived）：印连击小字。
    texts = textOf(render(h, { calmMode: false, revived: true, clearStars: 1, clearMaxCombo: 55 }));
    expect(texts).toContain('行云流水 ×55');

    // ④ 3★ 满星：印连击小字。
    texts = textOf(render(h, { calmMode: false, revived: false, clearStars: 3, clearMaxCombo: 55 }));
    expect(texts).toContain('行云流水 ×55');

    // 峰值 31（tier 1 < 2）：③④ 均不印第 4 行。
    for (const patch of [
      { calmMode: false, revived: true, clearStars: 1, clearMaxCombo: 31 },
      { calmMode: false, revived: false, clearStars: 3, clearMaxCombo: 31 },
    ]) {
      texts = textOf(render(h, patch));
      expect(noComboText(texts)).toBe(false);
    }
  });

  it('K-186：连击小字接 E2 大字号放大，opening 补间（scale ≠ 1）字号与坐标同比缩放', () => {
    const h = clearedHarness(`${SAVE_KEY}-s3-k186`);
    const draw = (patch: Patch): readonly DrawCommand[] => render(h, { clearMaxCombo: 55, ...patch });

    // scale === 1（K-186「返原引用」）：字号 = CLEAR_HELPER 字面档（WXG-T-1303 第三层级重设计）；锚 y = layout.hintY。
    const idleNormal = draw({ largeText: false });
    const idleLarge = draw({ largeText: true });
    const bNormal = textCmd(idleNormal, '行云流水 ×55');
    const bLarge = textCmd(idleLarge, '行云流水 ×55');
    expect(bNormal.font).toBe('24px sans-serif');
    expect(bLarge.font).toBe('30px sans-serif');
    expect(fontSizeOf(bLarge.font)).toBeGreaterThan(fontSizeOf(bNormal.font));
    const layout = clearPanelLayout({ lastLevel: false });
    expect(bNormal.y).toBe(layout.hintY);
    expect(bLarge.y).toBe(layout.hintY);

    // opening 0.5 补间：命令数与静止帧全等；字号 / 坐标 = 缩放后牌框同轴换算（⛔ 不钉内部缓动，
    // 判例 = `dialog-content-play.test.ts` K-186 腿：s 由牌框 rect 实测，media 牌 549×586 档）。
    const anim = draw({ largeText: true, clearPanelModalState: 'opening', clearPanelProgress: 0.5 });
    expect(anim.length).toBe(idleLarge.length);
    const plateW = 549; // medium 木牌（`computeDialogLayout('medium', 3, false)`）：非全屏牌级矩形
    const isPlate = (w: number, hh: number): boolean =>
      !(w >= DESIGN_W - 1 && hh >= DESIGN_H - 1) && w >= plateW * 0.9;
    const plateOf = (cmds: readonly DrawCommand[]): { x: number; y: number; w: number; h: number } => {
      const rs = cmds
        .filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect')
        .filter((c) => isPlate(c.w, c.h));
      expect(rs.length, '牌级矩形在册').toBeGreaterThan(0);
      let best = rs[0]!;
      for (const r of rs) if (r.w * r.h > best.w * best.h) best = r;
      return best;
    };
    const idlePlate = plateOf(idleLarge);
    const animPlate = plateOf(anim);
    const s = animPlate.w / idlePlate.w;
    // ⛔ 不钉内部缓动（K-186 判例）：opening 中点可为过冲（Q 弹 > 1）或收缩，只钉「同比」。
    expect(s).toBeGreaterThan(0);
    const cy = idlePlate.y + idlePlate.h / 2;
    const a = textCmd(anim, '行云流水 ×55');
    expect(Math.abs(a.y - (cy + (bLarge.y - cy) * s))).toBeLessThanOrEqual(2);
    expect(Math.abs(fontSizeOf(a.font) - fontSizeOf(bLarge.font) * s)).toBeLessThanOrEqual(1.5);
  });
});

// ───────────────────────────── Scenario 4 · 崩溃保值 / 老快照兼容 ──────────

describe('S4 · 崩溃恢复保值与老快照兼容（spec §6 S4）', () => {
  it('32 连后 onPause 写快照（含峰值 32）→ 重启恢复峰值不清 → 通关钩子 maxCombo 32 + 一气呵成 ×32', () => {
    const storage = newStorage();
    const level = rectLevel(6, 6, { id: 90 });
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [level],
      saveKey: `${SAVE_KEY}-crash`,
      storage,
    });
    placeCorrect(h.game, 32);
    expect(h.game.maxPlaceCombo).toBe(32);
    h.advance(0.1);
    h.game.onPause();
    expect(h.game.phase).toBe('paused');

    const raw = storage.get(CRASH_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(parsed['maxPlaceCombo']).toBe(32);

    // 「杀进程」= 同 storage 重启新 harness ⇒ BOOT 走崩溃恢复，峰值保值。
    const h2 = createBeadsHarness({
      noAssemble: true,
      levels: [level],
      saveKey: `${SAVE_KEY}-crash`,
      storage,
    });
    expect(h2.game.phase).toBe('paused');
    expect(h2.game.maxPlaceCombo).toBe(32);

    // 恢复后慢放通关：钩子 maxCombo 32 / tier 2 + 结算小字「一气呵成 ×32」。
    const resume = pauseResumeRect();
    expect(h2.game.tapDesign((resume.xMin + resume.xMax) / 2, (resume.yMin + resume.yMax) / 2)).toBe(true);
    expect(h2.game.phase).toBe('playing');
    fillRemainingSlow(h2);
    advancePastClearWave(h2);
    const payload = h2.last<{ maxCombo: number; maxComboTier: number }>('level:cleared')!;
    expect(payload.maxCombo).toBe(32);
    expect(payload.maxComboTier).toBe(2);
    expect(textOf(render(h2))).toContain('一气呵成 ×32');
  });

  it('老快照（缺 maxPlaceCombo）/ 非法值（-3 / "bad"）⇒ parse 不丢整份快照，安全降级 0', () => {
    const storage = newStorage();
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: `${SAVE_KEY}-compat`,
      storage,
    });
    placeCorrect(h.game, 2);
    h.game.onPause();
    const raw = JSON.parse(storage.get(CRASH_KEY)!) as Record<string, unknown>;

    const ctx = { levelCount: 1, fillableCountFor: () => 30 };
    // 缺字段（老 v1 快照）。
    const missing = { ...raw };
    delete missing['maxPlaceCombo'];
    const r1 = parseCrashSnapshot(missing, ctx);
    expect(r1.snapshot).not.toBeNull();
    expect(r1.snapshot!.maxPlaceCombo).toBe(0);
    // 非法值：负数 / 字符串。
    for (const bad of [-3, 'bad']) {
      const r2 = parseCrashSnapshot({ ...raw, maxPlaceCombo: bad }, ctx);
      expect(r2.snapshot).not.toBeNull();
      expect(r2.snapshot!.maxPlaceCombo).toBe(0);
    }
  });
});

// ───────────────────────────────────── Scenario 5 · 续时同局保值 ──────────

describe('S5 · 续时（revive）同局保值（spec §6 S5）', () => {
  it('55 连后超时 → 续时再通关：峰值保留、钩子 maxCombo 55 / tier 3、结算印 行云流水 ×55', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [rectLevel(10, 6, { id: 90 })],
      saveKey: `${SAVE_KEY}-revive`,
    });
    placeCorrect(h.game, 55);
    expect(h.game.maxPlaceCombo).toBe(55);

    // 超时进失败页（窗口断连不动峰值）。
    while (h.game.phase === 'playing') h.advance(0.5);
    expect(h.game.phase).toBe('game-over');
    expect(h.game.maxPlaceCombo).toBe(55);

    // 点「继续本关」+ 广告结算 ⇒ 续时回 playing（同局延续；bonus = reviveBonusFor(300) = 105s）。
    expect(tapFail(h.game, 'revive')).toBe(true);
    (h.services.rewardedAd as MockRewardedAdProvider).settle('complete');
    expect(h.game.phase).toBe('playing');
    expect(h.game.maxPlaceCombo).toBe(55);

    fillRemainingSlow(h);
    advancePastClearWave(h);
    expect(h.game.snapshot.revived).toBe(true);
    const payload = h.last<{ maxCombo: number; maxComboTier: number }>('level:cleared')!;
    expect(payload.maxCombo).toBe(55);
    expect(payload.maxComboTier).toBe(3);
    expect(textOf(render(h))).toContain('行云流水 ×55');
  });
});

// ───────────────────────────────────────────────────── 附属小件 ────────────

function newStorage(): ReturnType<NodePlatform['createStorage']> {
  return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

/** 暂停面板「继续」钮热区（判例 = `in-level-snapshot.test.ts::tapResume`）。 */
function pauseResumeRect(): { xMin: number; yMin: number; xMax: number; yMax: number } {
  return pausePanelLayout('normal').buttons.find((b) => b.id === 'resume')!.rect;
}
