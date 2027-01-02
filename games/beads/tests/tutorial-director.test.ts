/**
 * `[WXG-T-1428 · spec §3.1 / §6]` Layer A 强引导导演（`TutorialDirector`）聚焦单测：
 * - 纯状态机：优先级 / 同局互斥 / 模式屏蔽 / 场景 1 步 1 `1000ms` 自动推进 / 暗区连点脉冲 / 4 旗标镜像；
 * - `LEVELS[0]` 不变式：连片同色错位簇（count ≥ 2）与交换环（步骤 3→5→6 目标链可解析）；
 * - 真实宿主接线：默认（无 tutorial 回调）= 整层关闭；启用后场景 1 触发 / 冻表 / 跳过落档；
 *   场景 3 首次限免无视广告位直开 + 两枚布尔落档。
 *
 * 纪律（K-152 / K-051）：断言按系统规则与不变量写，⛔ 把本版夹具快照当不变量。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type PolygonCommand, type RectCommand, type TextCommand } from '@wxgame/framework';
import { DEFAULT_TUNING } from '../src/config/tuning.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { LEVELS, validateBeadsLevel } from '../src/config/levels.js';
import type { AllPowerupType } from '../src/config/tuning/gameplay-powerups.js';
import { TUTORIAL_MISS_PULSE_MS, TUTORIAL_STEP1_AUTO_MS, TUTORIAL_URGENT_SEC } from '../src/config/tuning/motion-hint.js';
import { gridLayoutFor } from '../src/config/tuning/board-camera.js';
import { BeadGrid } from '../src/entities/grid.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';
import { applyMisplacedToGrid } from '../src/game/misplaced-assembler.js';
import { findScene1EmptyOfColor, findScene1MisplacedCluster, type Scene1TargetResult } from '../src/systems/onboarding.js';
import { NO_TUTORIAL_FLAGS, TUTORIAL_SCENE1_STEP, TUTORIAL_SKIP_RECT, TutorialDirector, tutorialSkipCenterY, type TutorialFlagKey, type TutorialFlags, type TutorialRunHost, type TutorialTriggerConditions } from '../src/systems/tutorial-director.js';
import { drawTutorialSpotlight, TUTORIAL_MASK_ALPHA } from '../src/view/tutorial-spotlight.js';
import { DEFAULT_PALETTE, withAlpha } from '../src/view/palette.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import type { TutorialDirector as Director } from '../src/systems/tutorial-director.js';

// ────────────────────────────────────────────────────────── 纯状态机基建 ──

function conds(over: Partial<TutorialTriggerConditions> = {}): TutorialTriggerConditions {
  return {
    mode: 'normal', replaySandbox: false, assistActive: false,
    onboardDone: false, levelIndex: 0, level1ClearedBefore: false,
    trayNearlyFull: false, trayExpandable: false, stuck: false,
    castablePowerups: 0, remainingSec: 60, hourglassCount: 0,
    ...over,
  };
}

/** 后续三场（scene3 / scene4 / scene4b）同时满足的条件集：用于验证优先级顺序。 */
const ALL_SCENES = conds({
  trayNearlyFull: true, trayExpandable: true, stuck: true,
  castablePowerups: 1, remainingSec: TUTORIAL_URGENT_SEC, hourglassCount: 1,
});

// ────────────────────────────────────────────────────────── 纯状态机 ──

describe('WXG-T-1428 · TutorialDirector 优先级与互斥', () => {
  it('优先级：scene1 > scene3 > scene4 > scene4b（逐旗标遮蔽后依次降档）', () => {
    const d = new TutorialDirector();
    d.syncFlags(false, false, false, false);
    expect(d.resolveTrigger(ALL_SCENES)).toBe('scene1_opening');

    d.syncFlags(false, false, false, false);
    expect(d.resolveTrigger(conds({ ...ALL_SCENES, onboardDone: true }))).toBe('scene3_tray_expand');

    // 首免/扩槽落档 ⇒ 降档到 scene4。
    d.syncFlags(true, true, false, false);
    expect(d.resolveTrigger(conds({ ...ALL_SCENES, onboardDone: true }))).toBe('scene4_stuck_powerup');

    // 道具落档 ⇒ 降档到 scene4b（剩余 ≤ 15s 且持有沙漏）。
    d.syncFlags(true, true, true, false);
    expect(d.resolveTrigger(conds({ ...ALL_SCENES, onboardDone: true }))).toBe('scene4b_urgent_hourglass');

    // 四旗全落 ⇒ 不再触发任何强引导。
    d.syncFlags(true, true, true, true);
    expect(d.resolveTrigger(conds({ ...ALL_SCENES, onboardDone: true }))).toBe('');
  });

  it('模式屏蔽：zen / replaySandbox / assistActive 零强引导', () => {
    const d = new TutorialDirector();
    d.syncFlags(false, false, false, false);
    expect(d.resolveTrigger(conds({ mode: 'zen' }))).toBe('');
    expect(d.resolveTrigger(conds({ replaySandbox: true }))).toBe('');
    expect(d.resolveTrigger(conds({ assistActive: true }))).toBe('');
    // sprint / daily 合法（仅 zen 屏蔽）。
    expect(d.resolveTrigger(conds({ mode: 'sprint' }))).toBe('scene1_opening');
    expect(d.resolveTrigger(conds({ mode: 'daily' }))).toBe('scene1_opening');
  });

  it('已通关第 1 关重玩跳过 scene1_opening', () => {
    const d = new TutorialDirector();
    d.syncFlags(false, false, false, false);
    expect(d.resolveTrigger(conds({ level1ClearedBefore: true }))).toBe('');
    expect(d.resolveTrigger(conds({ level1ClearedBefore: true, levelIndex: 1 }))).toBe('');
  });

  it('同局最多 1 次强引导；complete 后同局不再触发；resetRun 后回位且旗标镜像保留', () => {
    const d = new TutorialDirector();
    d.setFlag('tutorialPowerupDone', true);
    expect(d.tryTrigger(conds())).toBe('scene1_opening');
    expect(d.active).toBe(true);
    expect(d.triggeredThisRun).toBe(true);
    // 同局第二个条件命中 ⇒ 被互斥吞掉。
    expect(d.resolveTrigger(conds({ onboardDone: true, trayNearlyFull: true, trayExpandable: true }))).toBe('');
    expect(d.complete()).toBe(true);
    expect(d.active).toBe(false);
    expect(d.resolveTrigger(conds({ onboardDone: true, trayNearlyFull: true, trayExpandable: true }))).toBe('');
    // 新小局：场景态归位，但持久化旗标镜像保留。
    d.resetRun();
    expect(d.triggeredThisRun).toBe(false);
    expect(d.tutorialPowerupDone).toBe(true);
    expect(d.resolveTrigger(conds({ onboardDone: true, trayNearlyFull: true, trayExpandable: true }))).toBe('scene3_tray_expand');
  });
});

describe('WXG-T-1428 · TutorialDirector 场景 1 步进与暗区连点', () => {
  it('步 1 经 TUTORIAL_STEP1_AUTO_MS 自动推进到步 2', () => {
    const d = new TutorialDirector();
    d.tryTrigger(conds());
    expect(d.step).toBe(TUTORIAL_SCENE1_STEP.CLOCK);
    d.tick(TUTORIAL_STEP1_AUTO_MS - 1);
    expect(d.step).toBe(TUTORIAL_SCENE1_STEP.CLOCK);
    d.tick(1);
    expect(d.step).toBe(TUTORIAL_SCENE1_STEP.LOCATE_HINT);
    // 步 2 起不再自动推进。
    d.tick(TUTORIAL_STEP1_AUTO_MS * 3);
    expect(d.step).toBe(TUTORIAL_SCENE1_STEP.LOCATE_HINT);
  });

  it('步 1 任意点击跳过进步 2；advance 仅匹配 fromStep 才生效', () => {
    const d = new TutorialDirector();
    d.tryTrigger(conds());
    expect(d.advance(TUTORIAL_SCENE1_STEP.LOCATE_HINT, TUTORIAL_SCENE1_STEP.MISPLACED_GROUP)).toBe(false);
    expect(d.skipClockStep()).toBe(true);
    expect(d.step).toBe(TUTORIAL_SCENE1_STEP.LOCATE_HINT);
    expect(d.advanceScene1(TUTORIAL_SCENE1_STEP.LOCATE_HINT)).toBe(true);
    expect(d.step).toBe(TUTORIAL_SCENE1_STEP.MISPLACED_GROUP);
  });

  it('暗区连点：第 1 次无脉冲，第 2 次起脉冲高亮并按 TUTORIAL_MISS_PULSE_MS 衰减归零', () => {
    const d = new TutorialDirector();
    d.tryTrigger(conds());
    expect(d.noteMissTap()).toBe(false);
    expect(d.missPulseProgress).toBe(0);
    expect(d.noteMissTap()).toBe(true);
    expect(d.missPulseProgress).toBe(0);
    d.tick(TUTORIAL_MISS_PULSE_MS / 2);
    expect(d.missPulseProgress).toBeGreaterThan(0);
    expect(d.missPulseProgress).toBeLessThan(1);
    d.tick(TUTORIAL_MISS_PULSE_MS);
    expect(d.missPulseProgress).toBe(0);
    // clearMissTaps 清计数：再点 1 次不脉冲。
    d.noteMissTap();
    d.clearMissTaps();
    expect(d.noteMissTap()).toBe(false);
  });

  it('旗标镜像：syncFlags / setFlag 与 needsFlagSync 生命周期', () => {
    const d = new TutorialDirector();
    expect(d.needsFlagSync).toBe(true);
    d.syncFlags(false, false, true, false);
    expect(d.needsFlagSync).toBe(false);
    expect(d.trayExpandFirstFreeUsed).toBe(false);
    expect(d.tutorialTrayExpandDone).toBe(false);
    expect(d.tutorialPowerupDone).toBe(true);
    expect(d.tutorialHourglassDone).toBe(false);
    const keys: TutorialFlagKey[] = [
      'trayExpandFirstFreeUsed',
      'tutorialTrayExpandDone',
      'tutorialPowerupDone',
      'tutorialHourglassDone',
    ];
    for (const k of keys) d.setFlag(k, true);
    expect(d.trayExpandFirstFreeUsed && d.tutorialTrayExpandDone && d.tutorialPowerupDone && d.tutorialHourglassDone).toBe(true);
    d.resetRun();
    expect(d.needsFlagSync).toBe(true);
    expect(d.tutorialTrayExpandDone).toBe(true);
  });

  it('场景 4B 门：仅 0 < remaining ≤ 15 且持有沙漏才触发', () => {
    const d = new TutorialDirector();
    d.syncFlags(true, true, true, false);
    const base = conds({ onboardDone: true, hourglassCount: 1, remainingSec: TUTORIAL_URGENT_SEC + 1 });
    expect(d.resolveTrigger(base)).toBe('');
    base.remainingSec = TUTORIAL_URGENT_SEC;
    expect(d.resolveTrigger(base)).toBe('scene4b_urgent_hourglass');
    base.remainingSec = 0;
    expect(d.resolveTrigger(base)).toBe('');
    base.remainingSec = 5;
    base.hourglassCount = 0;
    expect(d.resolveTrigger(base)).toBe('');
  });
});

// ────────────────────────────────────────────────────────── LEVELS[0] 不变式 ──

describe('WXG-T-1428 · LEVELS[0] 连片簇与交换环不变式', () => {
  it('LEVELS[0] 合法且含连片同色错位簇（count ≥ 2）与对应交换环目标链', () => {
    const lv0 = LEVELS[0]!;
    expect(validateBeadsLevel(lv0)).toEqual([]);

    const grid = new BeadGrid(lv0.pattern);
    applyMisplacedToGrid(grid, lv0.pattern, lv0.swaps, lv0.misplaced);

    // 步 3：连片同色错位簇（4-邻接，≥2 颗）。
    const out: Scene1TargetResult = { row: -1, col: -1, colorIdx: -1, minRow: -1, maxRow: -1, minCol: -1, maxCol: -1 };
    expect(findScene1MisplacedCluster(grid, 0, out)).toBe(true);
    expect(out.colorIdx).toBeGreaterThan(0);
    // 簇至少 2 颗：簇首有一颗 4-邻接同珠色错位邻格。
    const seedCell = grid.cell(out.row, out.col)!;
    expect(seedCell.beadColorIdx).toBe(out.colorIdx);
    expect(seedCell.colorIdx).not.toBe(out.colorIdx);
    const adj = [[out.row - 1, out.col], [out.row + 1, out.col], [out.row, out.col - 1], [out.row, out.col + 1]];
    const hasPartner = adj.some(([r, c]) => {
      const n = grid.cell(r!, c!);
      return !!n && !n.void && n.state === 'filled' && n.beadColorIdx === out.colorIdx && n.colorIdx !== out.colorIdx;
    });
    expect(hasPartner).toBe(true);

    // 交换环：簇格底色 X 在盘面另有「珠色 = X」的连片错位簇（步 5），且该 X 洞在簇格腾空后可被解析（步 6 目标色）。
    const baseX = seedCell.colorIdx;
    const out5: Scene1TargetResult = { row: -1, col: -1, colorIdx: -1, minRow: -1, maxRow: -1, minCol: -1, maxCol: -1 };
    expect(findScene1MisplacedCluster(grid, baseX, out5)).toBe(true);
    expect(out5.colorIdx).toBe(baseX);
    // 步 6：空盘里底色 X 的空格可被 `findScene1EmptyOfColor` 解析（腾空簇格后同一判据）。
    const emptyGrid = new BeadGrid(lv0.pattern);
    const out6: Scene1TargetResult = { row: -1, col: -1, colorIdx: -1, minRow: -1, maxRow: -1, minCol: -1, maxCol: -1 };
    expect(findScene1EmptyOfColor(emptyGrid, baseX, out6)).toBe(true);
    expect(out6.colorIdx).toBe(baseX);
    expect(emptyGrid.cell(out6.row, out6.col)!.colorIdx).toBe(baseX);
  });
});

// ────────────────────────────────────────────────────────── 宿主接线（真实 LEVELS/首关） ──

interface TutorialPatch {
  readonly flags: TutorialFlags;
  readonly writes: { flag: TutorialFlagKey; value: boolean }[];
}

/** 测试专用：开启 Layer A（等价 shell 注入 `getTutorialFlags` / `onTutorialFlag`）+ 同步 4 旗标镜像。 */
function enableTutorial(h: ReturnType<typeof createBeadsHarness>, initial: Partial<TutorialFlags> = {}): TutorialPatch {
  const flags: TutorialFlags = { ...NO_TUTORIAL_FLAGS, ...initial };
  const writes: { flag: TutorialFlagKey; value: boolean }[] = [];
  const g = h.game as unknown as {
    _tutorialEnabled: boolean;
    _getTutorialFlags: () => TutorialFlags;
    _onTutorialFlag: (flag: TutorialFlagKey, value: boolean) => void;
    _fx: { tutorial: Director };
  };
  g._tutorialEnabled = true;
  g._getTutorialFlags = () => flags;
  g._onTutorialFlag = (flag, value) => {
    writes.push({ flag, value });
    (flags as unknown as Record<string, boolean>)[flag] = value;
  };
  g._fx.tutorial.resetRun();
  g._fx.tutorial.syncFlags(
    flags.trayExpandFirstFreeUsed,
    flags.tutorialTrayExpandDone,
    flags.tutorialPowerupDone,
    flags.tutorialHourglassDone,
  );
  return { flags, writes };
}

describe('WXG-T-1428 · 宿主接线：场景 1 触发 / 冻表 / 暗区连点 / 跳过落档', () => {
  it('默认（无 tutorial 回调）整层关闭：旧软引导照常，tutorialScene 恒空', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1428-off' });
    h.advance(1 / 60);
    const s = h.game.snapshot;
    expect(s.tutorialScene).toBe('');
    expect(s.onboarding).toBe(true); // 旧 3 步软引导不受影响
  });

  it('启用后：首帧触发 scene1 步 1、主钟冻表、1000ms 自动进步 2、暗区连点脉冲、跳过落档 onboarded', () => {
    const key = 'wxgame.beads.test.t1428-s1';
    const h = createBeadsHarness({ levels: LEVELS, saveKey: key });
    enableTutorial(h);
    h.advance(1 / 60);
    let s = h.game.snapshot;
    expect(s.tutorialScene).toBe('scene1_opening');
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.CLOCK);
    expect(s.tutorialHoleW).toBeGreaterThan(0);
    expect(s.tutorialHoleH).toBeGreaterThan(0);
    expect(s.onboarding).toBe(false); // Layer A 活跃期旧软引导让位

    // 冻表：步 1 停 0.5s 主钟不走；未跨过 TUTORIAL_STEP1_AUTO_MS(2200) 仍停步 1。
    const rem0 = h.game.remaining;
    h.advance(0.5);
    expect(h.game.remaining).toBe(rem0);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.CLOCK);

    // 跨过 2200ms：默认 `flowModifiers.locateEnabled=true`（寻珠钮可见）自动推进到步 2；
    // 若 `locateEnabled=false` 则跳过步 2 直入步 3（见下方独立用例）。
    h.advance(TUTORIAL_STEP1_AUTO_MS / 1000);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.LOCATE_HINT);
    expect(h.game.remaining).toBe(rem0);
    expect(s.tutorialHoleW).toBeGreaterThan(0);

    // 步 2 点寻珠钮（挖洞内）⇒ 推进到步 3（不触发真实寻珠/软选）。
    h.game.tapDesign(s.tutorialHoleX + s.tutorialHoleW / 2, s.tutorialHoleY + s.tutorialHoleH / 2);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.MISPLACED_GROUP);

    // 暗区连点 ≥2 次 ⇒ 挖洞框脉冲高亮（tutorialPulse > 0）；避开挖洞框与右上「跳过」钮。
    const missX = 375;
    const missY = 1120;
    h.game.tapDesign(missX, missY);
    expect(h.game.snapshot.tutorialPulse).toBe(0);
    h.game.tapDesign(missX, missY);
    h.advance(1 / 60);
    expect(h.game.snapshot.tutorialPulse).toBeGreaterThan(0);

    // 右上角轻「跳过」⇒ 整场结束、时钟起跑、onboarded 落档（中途未写档）。
    const skipCx = TUTORIAL_SKIP_RECT.x + TUTORIAL_SKIP_RECT.w / 2;
    const skipCy = tutorialSkipCenterY(h.game.snapshot.hudDy);
    h.game.tapDesign(skipCx, skipCy);
    s = h.game.snapshot;
    expect(s.tutorialScene).toBe('');
    expect(JSON.parse(String(h.storage.get(key)))['onboarded']).toBe(true);
    expect(h.game.remaining).toBe(rem0); // 跳过当帧仍未走表
    // 跳过即起跑：再走 0.2s 主钟开始计时；同局不再重触发。
    h.advance(0.2);
    expect(h.game.remaining).toBeLessThan(rem0);
    expect(h.game.snapshot.tutorialScene).toBe('');
  });

  it('[2026-12-25] 引导中切后台自动暂停：暂停面板按钮不再被引导挖洞吞点击', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1428-pause' });
    enableTutorial(h);
    h.advance(1 / 60);
    expect(h.game.snapshot.tutorialScene).toBe('scene1_opening');
    h.game.onPause(); // 切后台 ⇒ 系统暂停
    expect(h.game.phase).toBe('paused');
    expect(h.game.panel.visible).toBe(true);
    const resume = pausePanelLayout('normal').buttons.find((b) => b.id === 'resume')!;
    const rx = (resume.rect.xMin + resume.rect.xMax) / 2;
    const ry = (resume.rect.yMin + resume.rect.yMax) / 2;
    expect(h.game.tapDesign(rx, ry)).toBe(true);
    expect(h.game.phase).toBe('playing'); // 修复前被引导 routeTap 吞掉 ⇒ 恒留 paused
    expect(h.game.snapshot.tutorialScene).toBe('scene1_opening'); // 引导未被误推进 / 误关
    expect(h.game.snapshot.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.CLOCK);
  });

  it('场景 1 七步闭环：步 3→4→5→6 真实动作推进，步 7 落豆结束后才完成并落档 onboarded', () => {
    const key = 'wxgame.beads.test.t1428-s1-full';
    const h = createBeadsHarness({ levels: LEVELS, saveKey: key, armClock: false });
    enableTutorial(h);
    h.advance(1 / 60);
    const rem0 = h.game.remaining;
    // 步 1 自动推进到步 2（locateEnabled=true）。
    h.advance(TUTORIAL_STEP1_AUTO_MS / 1000 + 0.05);
    let s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.LOCATE_HINT);
    // 步 2 点寻珠钮 → 步 3。
    h.game.tapDesign(s.tutorialHoleX + s.tutorialHoleW / 2, s.tutorialHoleY + s.tutorialHoleH / 2);
    h.advance(1 / 60);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.MISPLACED_GROUP);
    // `[WXG-T-1434]` 挖洞框改圈整片连通簇 ⇒ 框心可能落在格缝上：真实动作一律点目标格心。
    const layout = gridLayoutFor(h.game.grid.cols, h.game.grid.rows);
    const target: Scene1TargetResult = { row: -1, col: -1, colorIdx: -1, minRow: -1, maxRow: -1, minCol: -1, maxCol: -1 };
    expect(findScene1MisplacedCluster(h.game.grid, 0, target)).toBe(true);
    const vacatedColor = h.game.grid.cell(target.row, target.col)?.colorIdx ?? 0; // 步 3 记下的是目标格底色
    // 步 3 点连片错位簇 → 拿起；步 4 点底槽空槽 → 落入托盘。
    h.game.tapDesign(layout.colCenterX(target.col), layout.rowCenterY(target.row));
    h.advance(1 / 60);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.TRAY_SLOT);
    h.game.tapDesign(s.tutorialHoleX + s.tutorialHoleW / 2, s.tutorialHoleY + s.tutorialHoleH / 2);
    h.advance(1 / 60);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.SAME_COLOR_GROUP);
    // 步 5 点交换环同色簇 → 拿起；步 6 点刚腾出的同色空位 → 一口气直填归位。
    expect(findScene1MisplacedCluster(h.game.grid, vacatedColor, target)).toBe(true);
    expect(s.tutorialHoleX).toBeLessThanOrEqual(layout.colCenterX(target.minCol) - layout.cell / 2); // 挖洞框覆盖整片簇
    h.game.tapDesign(layout.colCenterX(target.col), layout.rowCenterY(target.row));
    h.advance(1 / 60);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.VACATED_CELL);
    expect(findScene1EmptyOfColor(h.game.grid, vacatedColor, target)).toBe(true);
    h.game.tapDesign(layout.colCenterX(target.col), layout.rowCenterY(target.row));
    h.advance(1 / 60);
    s = h.game.snapshot;
    expect(s.tutorialStep).toBe(TUTORIAL_SCENE1_STEP.LANDING_WAIT);
    expect(s.tutorialHoleW).toBe(0); // 步 7 撤遮罩（无挖洞）
    expect(h.game.remaining).toBe(rem0); // 落豆动画期间仍冻表
    // 步 7：等落豆动画完全结束才开表并落档。
    h.advance(1.2);
    s = h.game.snapshot;
    expect(s.tutorialScene).toBe('');
    expect(JSON.parse(String(h.storage.get(key)))['onboarded']).toBe(true);
    expect(h.game.remaining).toBeLessThan(rem0); // 完成后正式开表
  });
});

describe('WXG-T-1428 · 宿主接线：场景 3 首次限免门与旗标落档', () => {
  it('启用且首免未用 ⇒ 无视广告位直显首次限免并直开 24 槽 + 两枚布尔落档', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.t1428-s3' });
    const tut = enableTutorial(h);
    expect(h.game.snapshot.trayExpandFree).toBe(true);
    const before = h.game.tray.capacity;
    expect(h.game.requestTrayExpand()).toBe(true);
    expect(h.game.tray.capacity).toBeGreaterThan(before);
    expect(tut.flags.trayExpandFirstFreeUsed).toBe(true);
    expect(tut.flags.tutorialTrayExpandDone).toBe(true);
    expect(tut.writes.map((w) => w.flag)).toContain('trayExpandFirstFreeUsed');
    expect(tut.writes.map((w) => w.flag)).toContain('tutorialTrayExpandDone');
    expect(h.game.snapshot.trayExpandFree).toBe(false); // 已升档不再显示首免
  });

  it('未启用（默认）走原广告路径不直开；已用首免的档不再限免', () => {
    const plain = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.t1428-s3b' });
    const cap0 = plain.game.tray.capacity;
    plain.game.requestTrayExpand();
    expect(plain.game.tray.capacity).toBe(cap0);

    const used = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.t1428-s3c' });
    enableTutorial(used, { trayExpandFirstFreeUsed: true, tutorialTrayExpandDone: true });
    expect(used.game.snapshot.trayExpandFree).toBe(false);
    const cap1 = used.game.tray.capacity;
    used.game.requestTrayExpand();
    expect(used.game.tray.capacity).toBe(cap1);
  });
});

// ────────────────────────────────────────────────── y-up 几何（T-Fix-01）──

/** `tutorial-spotlight.ts` 私有泡高镜像（K-051：断言按契约写,不依赖具体实现）。 */
const BUBBLE_H = 72;

function spotlightText(scene: BeadsSnapshot['tutorialScene'], step: number, hy: number, hh: number): number {
  const snap = {
    ...createSnapshot(DEFAULT_TUNING), tutorialScene: scene, tutorialStep: step,
    tutorialHoleX: 300, tutorialHoleY: hy, tutorialHoleW: 150, tutorialHoleH: hh, tutorialPulse: 0,
  } as BeadsSnapshot;
  const b = new RenderModelBuilder(750, DESIGN_H);
  b.begin();
  drawTutorialSpotlight(b, snap, DEFAULT_PALETTE);
  const text = b.end().commands.find((c): c is TextCommand => c.kind === 'text');
  return text!.y;
}

describe('WXG-T-1428 · T-Fix-01 y-up 几何契约', () => {
  it('[2026-12-25] 跳过钮贴右缘、与设置齿轮同高（随 hudDy 上移），高屏落在胶囊下方不压胶囊区', () => {
    expect(TUTORIAL_SKIP_RECT.x + TUTORIAL_SKIP_RECT.w).toBe(DESIGN_W - 14);
    expect(TUTORIAL_SKIP_RECT.x).toBeGreaterThan(DESIGN_W / 2);
    // 静态（无胶囊）：落在屏顶内容区，不再贴 1214 硬线悬在盘面右上。
    const cy0 = tutorialSkipCenterY(0);
    expect(cy0).toBeLessThan(DESIGN_H);
    expect(cy0).toBeGreaterThan(DESIGN_H * 0.8);
    // 动态高屏：实际胶囊位于 [screenH - capsuleBottom, screenH]，跳过钮顶缘严格在其下。
    const extra = 404; const capsuleBottom = 64; const hudDy = extra - capsuleBottom;
    const screenH = DESIGN_H + extra;
    const cy = tutorialSkipCenterY(hudDy);
    expect(cy - cy0).toBe(hudDy);
    expect(cy + TUTORIAL_SKIP_RECT.h / 2).toBeLessThanOrEqual(screenH - capsuleBottom);
    expect(cy + TUTORIAL_SKIP_RECT.h / 2).toBeGreaterThan(DESIGN_H);
  });

  it('[2026-12-25] 动态高屏遮罩按实际画布高铺满到顶（不再在顶栏留白）', () => {
    const fullH = 1738;
    const snap = {
      ...createSnapshot(DEFAULT_TUNING), tutorialScene: 'scene1_opening', tutorialStep: TUTORIAL_SCENE1_STEP.LOCATE_HINT,
      tutorialHoleX: 300, tutorialHoleY: 600, tutorialHoleW: 100, tutorialHoleH: 100, tutorialPulse: 0,
    } as BeadsSnapshot;
    const b = new RenderModelBuilder(750, fullH);
    b.begin();
    drawTutorialSpotlight(b, snap, DEFAULT_PALETTE);
    const rects = b.end().commands.filter((c): c is RectCommand => c.kind === 'rect');
    expect(rects.some((r) => r.x === 0 && r.w === 750 && Math.abs(r.y + r.h - fullH) < 1e-6 && r.h > 100),
      '顶部遮罩应补到实际画布高').toBe(true);
  });

  it('[2026-12-25] 遮罩/前景走独立容器（真机压住默认 Labels/Blit 通道，HUD 文字与位图不再浮在遮罩上）', () => {
    const snap = {
      ...createSnapshot(DEFAULT_TUNING), tutorialScene: 'scene1_opening', tutorialStep: TUTORIAL_SCENE1_STEP.LOCATE_HINT,
      tutorialHoleX: 300, tutorialHoleY: 400, tutorialHoleW: 100, tutorialHoleH: 100, tutorialPulse: 0,
    } as BeadsSnapshot;
    const b = new RenderModelBuilder(750, DESIGN_H);
    b.begin();
    drawTutorialSpotlight(b, snap, DEFAULT_PALETTE);
    const cmds = b.end().commands;
    const ids = cmds
      .filter((c) => c.kind === 'container')
      .map((c) => (c as unknown as { id: string }).id);
    expect(ids).toEqual(['tutorialMask', 'tutorialHud']);
    // 容器必须成对闭合。
    const ends = cmds.filter((c) => c.kind === 'containerEnd').length;
    expect(ends).toBe(ids.length);
  });

  it('[2026-12-25] 全屏遮罩铺满右上胶囊区（不再为胶囊留空）', () => {
    const fullH = 1692; const capsuleBottom = 160;
    const snap = {
      ...createSnapshot(DEFAULT_TUNING), hudDy: 100, safeTop: 96, capsuleBottom,
      tutorialScene: 'scene1_opening', tutorialStep: TUTORIAL_SCENE1_STEP.LOCATE_HINT,
      tutorialHoleX: 20, tutorialHoleY: 466, tutorialHoleW: 88, tutorialHoleH: 88, tutorialPulse: 0,
    } as BeadsSnapshot;
    const b = new RenderModelBuilder(750, fullH);
    b.begin();
    drawTutorialSpotlight(b, snap, DEFAULT_PALETTE);
    const maskFill = withAlpha(DEFAULT_PALETTE.shadowInk, TUTORIAL_MASK_ALPHA);
    const masks = b.end().commands.filter((c): c is RectCommand => c.kind === 'rect' && c.fill === maskFill);
    const covers = (x: number, y: number): boolean =>
      masks.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    // 整屏铺满：右上胶囊区、顶部左侧与盘面均须被遮罩覆盖。
    expect(covers(650, fullH - 40), '胶囊区须被遮罩覆盖').toBe(true);
    expect(covers(100, fullH - 40), '顶部左侧仍须被遮罩覆盖').toBe(true);
    expect(covers(375, fullH - 300), '盘面中部仍须被遮罩覆盖').toBe(true);
  });

  it('[2026-12-25] 提示泡带明显箭头指向挖洞目标（箭头三角落在气泡与洞框之间）', () => {
    const snap = {
      ...createSnapshot(DEFAULT_TUNING), tutorialScene: 'scene1_opening', tutorialStep: TUTORIAL_SCENE1_STEP.LOCATE_HINT,
      tutorialHoleX: 300, tutorialHoleY: 400, tutorialHoleW: 100, tutorialHoleH: 100, tutorialPulse: 0,
    } as BeadsSnapshot;
    const b = new RenderModelBuilder(750, DESIGN_H);
    b.begin();
    drawTutorialSpotlight(b, snap, DEFAULT_PALETTE);
    const model = b.end();
    const tris = model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon' && c.count === 3);
    expect(tris.length).toBeGreaterThanOrEqual(1);
    // 气泡在洞框上方（holeCenterY=450 < 0.45×1334）⇒ 箭头向下：顶点最小 y（尖端）须落在洞框顶缘(506)与气泡底缘之间。
    const v = polygonVertices(model, tris[0]!);
    let minY = Infinity; let apexX = 0;
    for (let k = 0; k < v.length; k += 2) {
      if (v[k + 1]! < minY) { minY = v[k + 1]!; apexX = v[k]!; }
    }
    expect(minY).toBeGreaterThan(400 + 100 + 6); // 不压进挖洞框
    expect(minY).toBeLessThan(400 + 100 + 6 + 38); // 高于气泡底缘
    expect(Math.abs(apexX - 350)).toBeLessThan(1e-6); // 对准挖洞中心
  });

  it('[2026-12-25] 高屏跳过钮绘制位置随 hudDy 上移（文本中心 = 齿轮同高）', () => {
    const hudDy = 340;
    const snap = {
      ...createSnapshot(DEFAULT_TUNING), hudDy, tutorialScene: 'scene1_opening', tutorialStep: TUTORIAL_SCENE1_STEP.LOCATE_HINT,
      tutorialHoleX: 300, tutorialHoleY: 600, tutorialHoleW: 100, tutorialHoleH: 100, tutorialPulse: 0,
    } as BeadsSnapshot;
    const b = new RenderModelBuilder(750, 1738);
    b.begin();
    drawTutorialSpotlight(b, snap, DEFAULT_PALETTE);
    const text = b.end().commands.find((c): c is TextCommand => c.kind === 'text' && c.text === '跳过');
    expect(text).toBeTruthy();
    expect(text!.y).toBeCloseTo(tutorialSkipCenterY(hudDy), 6);
    expect(text!.y).toBeGreaterThan(DESIGN_H);
  });

  it('Scene 1 步 4（底槽,挖洞中心偏低）⇒ 气泡翻到挖洞框上方（y-up：气泡底缘 > 挖洞顶缘）', () => {
    const hy = 300; const hh = 64; // 底槽区(低 y)
    const textY = spotlightText('scene1_opening', TUTORIAL_SCENE1_STEP.TRAY_SLOT, hy, hh);
    expect(textY - BUBBLE_H / 2, '气泡底缘').toBeGreaterThan(hy + hh);
  });

  it('Scene 1 步 1（闹钟,挖洞中心偏高）⇒ 气泡放挖洞框下方（y-up：气泡顶缘 < 挖洞底缘）', () => {
    const hy = 1150; const hh = 60; // 顶区 HUD 带(高 y)
    const textY = spotlightText('scene1_opening', TUTORIAL_SCENE1_STEP.CLOCK, hy, hh);
    expect(textY + BUBBLE_H / 2, '气泡顶缘').toBeLessThan(hy);
  });
});

// ────────────────────────────  Scene 4 经济直施门 + 落地后扣次（T-Fix-02）──

/**
 * 构造「卡关且有错位、无直接落子」的 stepRun 宿主面：仅 `_pickCastablePowerup` 的经济判据
 * （`powerupCastable`）可变；盘面 1 颗错位珠 + 1 颗无匹配托盘色的空格 ⇒ `stuck` 为真。
 */
function scene4Host(director: Director, castable: (type: AllPowerupType) => boolean): TutorialRunHost {
  const grid = {
    misplacedCount: 1, rows: 1, cols: 2,
    cell: (_r: number, c: number) => (c === 0
      ? { state: 'filled', colorIdx: 2, beadColorIdx: 3, void: false }
      : { state: 'empty', colorIdx: 4, void: false }),
  };
  const tray = {
    freeCount: 0, canExpand: false, holdingCount: 1, capacity: 1, firstFree: () => -1,
    slot: () => ({ state: 'holding', colorIdx: 1 }),
  };
  return {
    tutorialEnabled: true, levels: [{ id: 1 }], mode: 'normal', assist: 'off', replaySandbox: false,
    onboardDone: true, levelIndex: 0, level1ClearedBefore: false, hourglassInventoryCount: 0, hourglassSlotEnabled: false,
    tray, grid, layout: null, timer: { remaining: 60 }, freezeRemainingSec: 0,
    boardSelected: null, clockArmed: false, consumedTap: false, trayDrawRows: () => 1,
    readTutorialFlags: () => ({ trayExpandFirstFreeUsed: true, tutorialTrayExpandDone: true, tutorialPowerupDone: false, tutorialHourglassDone: false }),
    markTutorialFlag: () => {}, powerupCastable: (type: AllPowerupType) => castable(type),
    fx: { tutorial: director, powerupFxActive: false, placeFxBusy: false, hasActiveFlights: false, groupLanding: false, trayExpandDone: false },
  } as unknown as TutorialRunHost;
}

describe('WXG-T-1428 · T-Fix-02 Scene 4 经济直施门（防暗区死锁）', () => {
  it('全道具不可免费/库存直施 ⇒ Scene 4 不触发（⛔ 不挖道具卡致遮罩吞点击死锁）', () => {
    const d = new TutorialDirector();
    d.stepRun(1 / 60, scene4Host(d, () => false));
    expect(d.scene).toBe('');
    expect(d.triggeredThisRun).toBe(false);
  });

  it('有 `randomRestore` 额度 ⇒ Scene 4 触发并停在步 1（等玩家点道具卡）', () => {
    const d = new TutorialDirector();
    d.stepRun(1 / 60, scene4Host(d, (t) => t === 'randomRestore'));
    expect(d.scene).toBe('scene4_stuck_powerup');
    expect(d.step).toBe(1);
  });
});

describe('WXG-T-1428 · T-Fix-02 Scene 4 落地后扣次（真实宿主链）', () => {
  it('施放当帧挂起未扣次 + 冻表；落地后一次性扣免费额度并落档 tutorialPowerupDone', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1428-s4' });
    const tut = enableTutorial(h, { trayExpandFirstFreeUsed: true, tutorialTrayExpandDone: true });
    (h.game as unknown as { _progress: { _onboardDone: boolean } })._progress._onboardDone = true;
    const director = (h.game as unknown as { _fx: { tutorial: Director } })._fx.tutorial;
    const freeDepleted = () => (h.game as unknown as { _powerups: { freeDepleted: Record<string, boolean> } })._powerups.freeDepleted;

    h.advance(1 / 60); // 托盘未卡关 ⇒ 无自然触发
    expect(h.game.snapshot.tutorialScene).toBe('');

    director.beginScene('scene4_stuck_powerup');
    const rem0 = h.game.remaining;
    h.advance(0.5); // Layer A 活跃 ⇒ 主钟冻表
    expect(h.game.remaining, '强引导活跃期应冻表').toBe(rem0);

    expect(freeDepleted().windowRestore, '施放前未耗尽').toBe(false);
    expect(h.game.usePowerup('windowRestore'), 'windowRestore 直施成功').toBe(true);
    // 施放当帧：效果已点名但扣次挂起（⛔ 未写 `_freeDepleted`、未落 `tutorialPowerupDone`）。
    expect(freeDepleted().windowRestore, '挂起中不得提前扣免费额度').toBe(false);
    expect(tut.writes.map((w) => w.flag)).not.toContain('tutorialPowerupDone');

    let guard = 0;
    while (director.scene === 'scene4_stuck_powerup' && guard++ < 60 * 15) h.advance(1 / 60);

    expect(director.scene, '落地提交后整场完成').toBe('');
    expect(freeDepleted().windowRestore, '落地后扣免费额度').toBe(true);
    expect(tut.writes.map((w) => w.flag)).toContain('tutorialPowerupDone');
  });
});

// ────────────────────────  Scene 4B hourglassSlotEnabled 门（T-Fix-03）──

/** 「已到告急且持有沙漏」的 stepRun 宿主面（前 3 场旗标均已落档 ⇒ 仅 Scene 4B 为候选）。 */
function hourglassHost(director: Director, opts: { slotEnabled: boolean; inventory: number; remaining: number; onFlag: (f: TutorialFlagKey) => void }): TutorialRunHost {
  const grid = { misplacedCount: 0, rows: 1, cols: 1, cell: () => ({ state: 'empty', colorIdx: 0, void: false }) };
  const tray = { freeCount: 3, canExpand: false, holdingCount: 0, capacity: 4, firstFree: () => 0, slot: () => null };
  return {
    tutorialEnabled: true, levels: [{ id: 1 }], mode: 'normal', assist: 'off', replaySandbox: false,
    onboardDone: true, levelIndex: 0, level1ClearedBefore: false,
    hourglassInventoryCount: opts.inventory, hourglassSlotEnabled: opts.slotEnabled,
    tray, grid, layout: null, timer: { remaining: opts.remaining }, freezeRemainingSec: 0,
    boardSelected: null, clockArmed: false, consumedTap: false, trayDrawRows: () => 1,
    readTutorialFlags: () => ({ trayExpandFirstFreeUsed: true, tutorialTrayExpandDone: true, tutorialPowerupDone: true, tutorialHourglassDone: false }),
    markTutorialFlag: (f: TutorialFlagKey) => opts.onFlag(f), powerupCastable: () => false,
    fx: { tutorial: director, powerupFxActive: false, placeFxBusy: false, hasActiveFlights: false, groupLanding: false, trayExpandDone: false },
  } as unknown as TutorialRunHost;
}

describe('WXG-T-1428 · T-Fix-03 Scene 4B hourglassSlotEnabled 门', () => {
  it('3 槽模式（hourglassSlotEnabled=false）⇒ 即使持有沙漏且告急, Scene 4B 绝不触发（防挖错洞死锁）', () => {
    const d = new TutorialDirector();
    d.stepRun(1 / 60, hourglassHost(d, { slotEnabled: false, inventory: 1, remaining: TUTORIAL_URGENT_SEC, onFlag: () => {} }));
    expect(d.scene).toBe('');
    expect(d.triggeredThisRun).toBe(false);
  });

  it('4 槽模式且 remaining ≤ 15 ∧ 持有沙漏 ⇒ 触发并挖洞在沙漏卡；开冻后落档 tutorialHourglassDone', () => {
    const d = new TutorialDirector();
    const flags: TutorialFlagKey[] = [];
    const host = hourglassHost(d, { slotEnabled: true, inventory: 1, remaining: TUTORIAL_URGENT_SEC, onFlag: (f) => flags.push(f) });
    d.stepRun(1 / 60, host);
    expect(d.scene).toBe('scene4b_urgent_hourglass');
    expect(d.holeW).toBeGreaterThan(0);
    expect(d.holeH).toBeGreaterThan(0);
    // 玩家点沙漏开启冻结 ⇒ 下一帧落档并完成（恢复操作）。
    (host as unknown as { freezeRemainingSec: number }).freezeRemainingSec = 5;
    d.stepRun(1 / 60, host);
    expect(d.scene).toBe('');
    expect(flags).toContain('tutorialHourglassDone');
  });
});

// ────────────────────────  [WXG-T-1517] L02 主动道具引导与撤遮罩 ──

describe('WXG-T-1517 · L02 主动道具新手引导 + 隐藏期防挖洞 + 步 2 撤遮罩', () => {
  it('L02（levelIndex≥1）+ onboardDone + 道具栏可见 ⇒ 无需卡关即主动触发 scene4_stuck_powerup', () => {
    const d = new TutorialDirector();
    d.syncFlags(false, false, false, false);
    expect(d.resolveTrigger(conds({
      onboardDone: true, levelIndex: 1, powerupBarVisible: true,
      stuck: false, trayNearlyFull: false, castablePowerups: 1,
    }))).toBe('scene4_stuck_powerup');
    // 已完成道具引导后不再重触。
    d.setFlag('tutorialPowerupDone', true);
    expect(d.resolveTrigger(conds({
      onboardDone: true, levelIndex: 1, powerupBarVisible: true,
      stuck: false, castablePowerups: 1,
    }))).toBe('');
  });

  it('powerupBarVisible=false ⇒ 即使卡关或 L02 也不触发 scene4（防隐藏期挖洞死锁）', () => {
    const d = new TutorialDirector();
    d.syncFlags(true, true, false, false);
    expect(d.resolveTrigger(conds({
      onboardDone: true, levelIndex: 1, powerupBarVisible: false,
      stuck: true, castablePowerups: 1,
    }))).toBe('');
  });

  it('视图：scene4 步 1 绘制遮罩与新文案，步 2 撤除遮罩（零绘制命令）', () => {
    const make = (step: number): BeadsSnapshot => ({
      ...createSnapshot(DEFAULT_TUNING),
      tutorialScene: 'scene4_stuck_powerup',
      tutorialStep: step,
      tutorialHoleX: 120, tutorialHoleY: 80, tutorialHoleW: 132, tutorialHoleH: 116,
    });
    const b1 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b1.begin();
    drawTutorialSpotlight(b1, make(1), DEFAULT_PALETTE);
    const cmds1 = b1.end().commands;
    expect(cmds1.length).toBeGreaterThan(0);
    const texts1 = cmds1.filter((c): c is TextCommand => c.kind === 'text').map((c) => c.text);
    expect(texts1).toContain('道具已开启！点这里自动归位');

    const b2 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b2.begin();
    drawTutorialSpotlight(b2, make(2), DEFAULT_PALETTE);
    expect(b2.end().commands.length).toBe(0);
  });

  it('真实宿主：L02 开局首帧自动触发 scene4 并冻表，施放落地后扣次落档且不再重触', () => {
    const h = createBeadsHarness({ levels: LEVELS, saveKey: 'wxgame.beads.test.t1517-l02' });
    const tut = enableTutorial(h, { trayExpandFirstFreeUsed: false, tutorialTrayExpandDone: false });
    const g = h.game as unknown as {
      _progress: { _onboardDone: boolean };
      _starsByLevel: number[];
      _fx: { tutorial: Director };
      _powerups: { freeDepleted: Record<string, boolean> };
      goToLevel(i: number): void;
      setPowerupBarVisible(v: boolean): void;
    };
    g._progress._onboardDone = true;
    g._starsByLevel[0] = 1;
    g.setPowerupBarVisible(true);
    g.goToLevel(1); // L02
    g._fx.tutorial.resetRun();

    h.advance(1 / 60);
    expect(h.game.snapshot.tutorialScene).toBe('scene4_stuck_powerup');
    expect(h.game.snapshot.tutorialStep).toBe(1);
    const rem0 = h.game.remaining;
    h.advance(0.5);
    expect(h.game.remaining, 'L02 道具引导活跃期应冻表').toBe(rem0);

    expect(h.game.usePowerup('randomRestore')).toBe(true);
    expect(g._powerups.freeDepleted.randomRestore, '施放当帧不得提前扣免费额度').toBe(false);
    h.advance(1 / 60);
    expect(g._fx.tutorial.step, '施放后下一帧进步 2（撤遮罩待落地）').toBe(2);
    expect(g._powerups.freeDepleted.randomRestore, '落地前不得扣免费额度').toBe(false);

    let guard = 0;
    while (g._fx.tutorial.scene === 'scene4_stuck_powerup' && guard++ < 60 * 15) h.advance(1 / 60);
    expect(g._fx.tutorial.scene).toBe('');
    expect(g._powerups.freeDepleted.randomRestore).toBe(true);
    expect(tut.writes.map((w) => w.flag)).toContain('tutorialPowerupDone');

    // 再开 L02 不再重触。
    g._fx.tutorial.resetRun();
    g.goToLevel(1);
    h.advance(1 / 60);
    expect(h.game.snapshot.tutorialScene).toBe('');
  });
});
