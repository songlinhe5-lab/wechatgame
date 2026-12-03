/**
 * Epic T-133 · E2 — 统一选择锚 + 输入路由分支化（input-control v2.0 §2.1/§2.3/
 * §2.4/§8-11/§8-12；systems-index v1.22 §4 `board:selected`）。
 *
 * 路由口径（**非真输入链**，WXG-T-169 收口批口径校正 · QA §A4c.4-F7）：托盘/网格交互一律走
 * `tapDesign()`（直调 `_handleTap`、绕开 `_readInput` ⇒ 按 **K-038** 属**旁路**；热区坐标取
 * `gridLayoutFor` / `trayLayout` 单一真源）⇒ 本组不受 `input-control v2.5` 抬起提交时基影响，
 * 也**不覆盖**它（时基真链用例见 `board-input-timing.test.ts`）。旁路命令（selectTraySlot /
 * selectBoardBead / tapGridCell）只作装配与对照。
 * 局面全部手工构造（E1 判例：无关卡 JSON、无 swaps BOOT 校验）。
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { BEAD_CELL, FOCUS_DIM_MS, TRAY_BASE_SLOTS, UI_CONTAINER } from '../src/config/tuning.js';
import {
  TAP_HINT_NO_SELECTION_TEXT,
  SMART_SELECT_DELAY_MS,
  gridLayoutFor,
  powerupCardRects,
  trayLayout,
  trayPreviewFits,
  TRAY_COLS,
  TRAY_SLOT,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, beadColorOf, endpointOf, withAlpha } from '../src/view/palette.js';
import { LIFT_SHADOW_ALPHA } from '../src/config/tuning.js';
import { RenderModelBuilder, polygonVertices, type DrawCommand } from '../../../packages/framework/src/core/render/render-model.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import type { BeadsSnapshot } from '../src/game/state.js';

// ────────────────────────────────────────────────────────── 局面装配助手

/** 6×5 全可填板（simpleTestLevel 图案）。 */
function renderModel(snap: BeadsSnapshot) {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end();
}

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  return renderModel(snap).commands;
}

function traySlotArtCount(c: readonly DrawCommand[], lay: ReturnType<typeof trayLayout>, idx: number): number {
  const cx = lay.slotCenterX(idx % TRAY_COLS);
  const cy = lay.slotCenterY(Math.floor(idx / TRAY_COLS));
  const r = TRAY_SLOT * 0.75;
  return c.filter((k) => {
    const x = (k as { x?: number; cx?: number }).x ?? (k as { cx?: number }).cx;
    const y = (k as { y?: number; cy?: number }).y ?? (k as { cy?: number }).cy;
    if (x === undefined || y === undefined) return false;
    return Math.hypot(x - cx, y - cy) <= r;
  }).length;
}

function mkHarness(saveKey: string): Harness {
  return createBeadsHarness({
    noAssemble: true, levels: [simpleTestLevel()], saveKey
  });
}

/** 满盘就位 → 再经装配原语 `setBead` 交换两格珠色（两格皆错位，E1 判例同型）。 */
function fillBoardInPlace(game: BeadsGame): void {
  const grid = game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') grid.fill(r, c);
    }
  }
}

// ──────────────────────────────────────────────── 热区坐标（几何单一真源）

/** 网格格心（§3.8，`gridLayoutFor` 单一真源）。 */
function gridPoint(game: BeadsGame, row: number, col: number): { x: number; y: number } {
  const layout = gridLayoutFor(game.grid.cols, game.grid.rows);
  return { x: layout.colCenterX(col), y: layout.rowCenterY(row) };
}

/** 托盘槽心（§3.4，`trayLayout` 单一真源）。 */
function trayPoint(game: BeadsGame, slot: number): { x: number; y: number } {
  // `[WXG-T-1082]` 取样行数须与 `drawTray` **同源**：槽位改为随面板底板排布后，多画的「预览虚线行」
  // 会改变面板高度 ⇒ 槽位随之位移；此前这里只按 capacity 取行数 = 双源错位（取到空白处）。
  const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
  const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
  const lay = trayLayout(rows, game.tuning.width);
  return {
    x: lay.slotCenterX(slot % TRAY_COLS),
    y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)),
  };
}

/** 道具卡 0（region）中心（§3.8，`powerupCardRects` 与命中同源）。 */
function powerupPoint(): { x: number; y: number } {
  const r = powerupCardRects()[0]!;
  return { x: r.x + r.w / 2, y: r.bottom + r.h / 2 };
}

// ──────────────────────────────────────────────────────────────── 判据 8-12

describe('E2 · 锚互斥与换选转移（input-control §2.1 / §8-12）', () => {
  afterEach(() => vi.restoreAllMocks());

  it('tray → board：点错位珠清除托盘选中（静默零事件）并发 board:selected', () => {
    const h = mkHarness('wxgame.beads.test.e2-mutex-a');
    const game = h.game;
    fillBoardInPlace(game);
    // 【WXG-T-157】组选筛色 ⇒ 构造改「同色错位对」：色 3（底(0,0)=1、底(1,1)=2 均 ≠3）。
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    game.giveTrayBead(1);
    expect(game.selectTraySlot(0)).toBe(true);
    expect(game.selection).toBe('tray');

    expect(game.tapDesign(gridPoint(game, 0, 0).x, gridPoint(game, 0, 0).y)).toBe(false);

    // 锚转移：board 建立、tray 静默清除（槽位态 selected → holding，无 tray:selected）。
    expect(game.selection).toBe('board');
    expect(game.tray.slot(0)!.state).toBe('holding');
    expect(h.count('tray:selected')).toBe(1); // 换选不重发托盘事件
    expect(h.count('board:selected')).toBe(1);
    expect(h.last('board:selected')).toEqual({ row: 0, col: 0, colorIdx: 3, count: 2 });
    // 快照通道（E6 画高亮）：tray 侧 -1、board 侧命中格。
    expect(game.snapshot.traySelected).toBe(-1);
    expect(game.snapshot.boardSelectedRow).toBe(0);
    expect(game.snapshot.boardSelectedCol).toBe(0);
  });

  it('board → tray：点托盘珠清除错位珠选中（换选即转移，反向对称）', () => {
    const h = mkHarness('wxgame.beads.test.e2-mutex-b');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    game.giveTrayBead(1);
    expect(game.tapDesign(gridPoint(game, 0, 0).x, gridPoint(game, 0, 0).y)).toBe(false);
    expect(game.selection).toBe('board');

    expect(game.tapDesign(trayPoint(game, 0).x, trayPoint(game, 0).y)).toBe(false);

    expect(game.selection).toBe('tray');
    expect(game.boardSelected).toBeNull();
    expect(game.snapshot.boardSelectedRow).toBe(-1);
    expect(game.snapshot.boardSelectedCol).toBe(-1);
    expect(game.tray.slot(0)!.state).toBe('selected');
    expect(h.count('board:selected')).toBe(1); // 换选不重发 board 事件
    expect(h.count('tray:selected')).toBe(1);
  });

  it('带级次序不受锚态影响：锚 = board 点道具卡仍命中路由 2、锚态不变（§8-12）', () => {
    const h = mkHarness('wxgame.beads.test.e2-mutex-c');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    game.giveTrayBead(1);
    game.giveTrayBead(2);
    expect(game.selectBoardBead(0, 0)).toBe(true);
    expect(game.selection).toBe('board');

    const card = powerupPoint();
    game.tapDesign(card.x, card.y);

    expect(h.count('powerup:used')).toBe(1); // S6 收请求并生效（region 清槽）
    expect(game.selection).toBe('board'); // 锚态不变
    expect(game.boardSelected).toEqual({ row: 0, col: 0 });
  });

  it('同颗错位珠再点 = 2C 取回减税（[WXG-T-1151 TODO-FLOW-05 DEC-1]，旧 §8-6 纯幂等作废）；换选另一颗仍转移锚', () => {
    const h = mkHarness('wxgame.beads.test.e2-mutex-d');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    const p00 = gridPoint(game, 0, 0);

    game.tapDesign(p00.x, p00.y);
    expect(h.count('board:selected')).toBe(1);
    // 二次轻点已抬起头珠（[WXG-T-1151 2C]）：盘面 3 色 0 空格（全在位）+ 托盘有空槽
    // ⇒ **整组直收入托盘**（旧「双击幂等」裁定作废，规格同步 `input-control §2.4/§8-6`）。
    game.tapDesign(p00.x, p00.y);
    expect(h.count('board:selected'), '2C 不重发选中事件').toBe(1);
    expect(game.boardSelected).toBeNull(); // 整组离盘 ⇒ 锚失效
    expect(game.snapshot.traySlots.filter((s) => s.state !== 'free')).toHaveLength(2); // 组 2 颗入槽

    // 换选腿不受影响：再点 (1,1) 已空 ⇒ 不可选；重造错位后点另一颗照常建锚。
    game.grid.setBead(2, 2, 4);
    const p22 = gridPoint(game, 2, 2);
    game.tapDesign(p22.x, p22.y);
    expect(h.count('board:selected')).toBe(2);
    expect(h.last('board:selected')).toEqual({ row: 2, col: 2, colorIdx: 4, count: 1 });
    expect(game.boardSelected!.row).toBe(2);
  });
});

// ──────────────────────────────────────────────────────────── 路由 4 分支

describe('E2 · 路由 4 托盘带分支（input-control §2.1 4a/4b / §8-11）', () => {
  afterEach(() => vi.restoreAllMocks());

  it('4a：holding 槽 → tray:selected、锚置 tray（既有行为保持）', () => {
    const h = mkHarness('wxgame.beads.test.e2-r4a');
    const game = h.game;
    game.giveTrayBead(1);
    expect(game.tapDesign(trayPoint(game, 0).x, trayPoint(game, 0).y)).toBe(false);
    expect(game.selection).toBe('tray');
    expect(h.count('tray:selected')).toBe(1);
  });

  it('4b 取回全链：锚 = board 点空槽 → tray:stored 恰 1 次、board 锚随之清除', () => {
    const h = mkHarness('wxgame.beads.test.e2-r4b-retrieve');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    game.giveTrayBead(1);
    game.giveTrayBead(2); // 槽 0/1 holding，槽 2 free
    const beadAt00 = game.grid.cell(0, 0)!.beadColorIdx;

    // 真链：点错位珠（5a）→ 点托盘空槽（4b）。
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.selection).toBe('board');
    const pt = trayPoint(game, 2);
    game.tapDesign(pt.x, pt.y);

    // WXG-T-148 ④：锚 = 连通组（swap 两颗斜邻错位珠）⇒ 整组收进 = 2 次 stored
    //（原判据「恰 1 次」随单锚 → 组锚语义改写）。
    expect(h.count('tray:stored')).toBe(2);
    expect(h.last('tray:stored')).toEqual({
      slot: 3,
      colorIdx: 3, // 同色对：两颗珠色均 3
      fromRow: 1,
      fromCol: 1,
    });
    // S3/S4 双写 + 锚清理：组内格全转 empty、槽 holding、board 锚失效。
    expect(game.grid.cell(0, 0)!.state).toBe('empty');
    expect(game.grid.cell(1, 1)!.state).toBe('empty');
    expect(game.tray.slot(2)!.state).toBe('holding');
    expect(game.tray.slot(2)!.colorIdx).toBe(beadAt00);
    expect(game.selection).toBe('none');
    expect(game.snapshot.boardSelectedRow).toBe(-1);
  });

  it('4b 空槽且无锚 → 零事件零状态（轻提示几何属 E6，本单按零事件忽略）', () => {
    const h = mkHarness('wxgame.beads.test.e2-r4b-noanchor');
    const game = h.game;
    game.giveTrayBead(1); // 槽 0 holding，槽 1 free
    const before = h.emitted.length;
    const pt = trayPoint(game, 1);
    game.tapDesign(pt.x, pt.y);
    expect(h.emitted.length).toBe(before);
    expect(game.tray.slot(1)!.state).toBe('free');
    expect(game.selection).toBe('none');
  });

  it('4b 空槽且锚 = tray → 零事件零状态、托盘锚保持（合法落点在网格）', () => {
    const h = mkHarness('wxgame.beads.test.e2-r4b-trayanchor');
    const game = h.game;
    game.giveTrayBead(1);
    game.giveTrayBead(2);
    expect(game.selectTraySlot(0)).toBe(true);
    const before = h.emitted.length;
    const pt = trayPoint(game, 2);
    game.tapDesign(pt.x, pt.y);
    expect(h.emitted.length).toBe(before);
    expect(game.tray.slot(2)!.state).toBe('free');
    expect(game.selection).toBe('tray');
  });

  it('满槽换选（§8-11 v2.9 收窄，WXG-T-187）：锚 = board 托盘全满点 holding 槽 → 整组换选锚转移；腾槽后 4b 取回照旧', () => {
    const h = mkHarness('wxgame.beads.test.e2-r4b-full');
    const game = h.game;
    // 空板上造两颗**同色**错位珠（WXG-T-157 组选筛色：色 3，底 1/2 均 ≠3），托盘全满。
    expect(game.grid.fill(0, 0, 3)).toBe(true); // (0,0) 底色 1，珠色 3 ⇒ 错位
    expect(game.grid.fill(1, 1, 3)).toBe(true); // (1,1) 底色 2，珠色 3 ⇒ 错位
    for (let i = 0; i < TRAY_BASE_SLOTS; i++) expect(game.giveTrayBead(1)).toBeGreaterThanOrEqual(0);
    expect(game.tray.freeCount).toBe(0);

    // 真链选错位珠 → 点满托盘的 holding 槽 ⇒ 4a 换选：tray:selected 恰 1、
    // 锚转移 tray（board 锚清）、同色全组 selected、零 tray:stored。
    // （WXG-T-187：旧 §8-11「满槽吞任意槽」门制造 board 锚死锁，已删。）
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(h.count('board:selected')).toBe(1);
    const pt0 = trayPoint(game, 0);
    game.tapDesign(pt0.x, pt0.y);
    expect(h.count('tray:selected')).toBe(1);
    expect(h.count('tray:stored')).toBe(0); // 满槽禁的只是「取回」，不是换选
    expect(game.selection).toBe('tray'); // 锚转移
    expect(game.grid.cell(0, 0)!.state).toBe('filled'); // 棋盘零状态写
    for (let i = 0; i < TRAY_BASE_SLOTS; i++) {
      expect(game.tray.slot(i)!.state).toBe('selected'); // 同色全组入选
    }

    // 重建 board 锚（锚互斥：5a 清托盘选中），腾 1 槽 ⇒ 部分收纳 1 颗
    //（WXG-T-168 裁定②：腾 1 槽 < 组大小 2 ⇒ 只收距锚最近者，余珠留格、锚保持）。
    game.tapDesign(p00.x, p00.y);
    expect(h.count('board:selected')).toBe(2);
    expect(game.selection).toBe('board');
    expect(game.tray.slot(0)!.state).toBe('holding'); // 换选清托盘全组选中
    expect(game.tray.takeBead(TRAY_BASE_SLOTS - 1)).toBe(true);
    const ptLast = trayPoint(game, TRAY_BASE_SLOTS - 1); // 现 free → 4b 取回触发
    game.tapDesign(ptLast.x, ptLast.y);
    expect(h.count('tray:stored')).toBe(1); // 只收 1 颗（旧口径为 0）
    expect(game.grid.cell(0, 0)!.state).toBe('empty'); // 锚珠（最近）被收
    expect(game.grid.cell(1, 1)!.state).toBe('filled'); // 次近留格
    expect(game.tray.slot(TRAY_BASE_SLOTS - 1)!.colorIdx).toBe(3); // 落在被点槽
    expect(game.selection).toBe('board'); // 锚改指剩余珠 ⇒ 仍为 board

    // 再腾 1 槽 ⇒ 剩余 1 颗收进（累计 2 次 stored）。
    // v2.3（WXG-T-168）：落槽 = **玩家点槽定落位**（覆盖 v2.2 自动归类）。
    // ⚠ `takeBead` 会**左移补位**（§8-6b 紧凑不变式）⇒ 腾槽后 free 的仍是末槽，
    // 故第二次点击仍落在 TRAY_BASE_SLOTS-1。
    expect(game.tray.takeBead(TRAY_BASE_SLOTS - 2)).toBe(true);
    expect(game.tray.slot(TRAY_BASE_SLOTS - 1)!.state).toBe('free'); // 左移补位自证
    const ptPrev = trayPoint(game, TRAY_BASE_SLOTS - 1);
    game.tapDesign(ptPrev.x, ptPrev.y);
    expect(h.count('tray:stored')).toBe(2);
    expect(game.grid.cell(0, 0)!.state).toBe('empty');
    expect(game.grid.cell(1, 1)!.state).toBe('empty');
    expect(game.tray.slot(TRAY_BASE_SLOTS - 2)!.colorIdx).toBe(3); // v2.3：实际落位 = 被点槽
    expect(game.tray.slot(TRAY_BASE_SLOTS - 1)!.colorIdx).toBe(3);
    expect(game.selection).toBe('none'); // 整组离格 ⇒ 锚清
  });
});

// ──────────────────────────────────────────────────────────── 路由 5 分支

describe('E2 · 路由 5 网格带分支（input-control §2.1 5a/5b/5c）', () => {
  afterEach(() => vi.restoreAllMocks());

  it('归位全链·匹配：锚 = tray 点匹配空格 → bead:placed、格就位、槽转 free、锚清', () => {
    const h = mkHarness('wxgame.beads.test.e2-r5-place');
    const game = h.game;
    const slot = game.giveTrayBead(1); // (0,0) 底色 1
    const pt = trayPoint(game, slot);
    game.tapDesign(pt.x, pt.y);
    expect(game.selection).toBe('tray');

    const pg = gridPoint(game, 0, 0);
    expect(game.tapDesign(pg.x, pg.y)).toBe(false);

    expect(h.count('bead:placed')).toBe(1);
    expect(h.last('bead:placed')).toEqual({ row: 0, col: 0, colorIdx: 1, slot });
    expect(game.grid.cell(0, 0)!.state).toBe('filled');
    expect(game.grid.isMisplaced(0, 0)).toBe(false);
    expect(game.tray.slot(slot)!.state).toBe('free');
    expect(game.selection).toBe('none');
  });

  it('归位全链·不匹配：锚 = tray 点不匹配空格 → bead:rejected、珠留托盘、锚保持', () => {
    const h = mkHarness('wxgame.beads.test.e2-r5-reject');
    const game = h.game;
    game.giveTrayBead(2); // (0,0) 底色 1 ⇒ 不匹配
    game.selectTraySlot(0);
    const pg = gridPoint(game, 0, 0);
    expect(game.tapDesign(pg.x, pg.y)).toBe(false);

    expect(h.count('bead:rejected')).toBe(1);
    expect(h.last('bead:rejected')).toEqual({ row: 0, col: 0, colorIdx: 2 });
    expect(game.tray.slot(0)!.state).toBe('selected'); // 珠留托盘（rejected 不 consume，选中态保留）
    expect(game.selection).toBe('tray');
  });

  it('5b 无锚点空格 → 不发归位请求（零事件）+ 轻提示仅给可落空格（§8-7）', () => {
    const h = mkHarness('wxgame.beads.test.e2-r5-noanchor');
    const game = h.game;
    const before = h.emitted.length;
    const pg = gridPoint(game, 2, 2);
    game.tapDesign(pg.x, pg.y);
    expect(h.emitted.length).toBe(before); // S3 请求计数 = 0
    expect(game.snapshot.tapHintText).toBe(TAP_HINT_NO_SELECTION_TEXT);
    expect(game.snapshot.tapHintRow).toBe(2);
    expect(game.snapshot.tapHintCol).toBe(2);
    expect(game.selection).toBe('none');
  });

  it('5b 锚 = board 点空格 → 无效落点：零事件、锚保持（合法落点在托盘空槽）', () => {
    const h = mkHarness('wxgame.beads.test.e2-r5-boardanchor');
    const game = h.game;
    expect(game.grid.fill(0, 0, 2)).toBe(true); // 造一颗错位珠
    game.tapDesign(gridPoint(game, 0, 0).x, gridPoint(game, 0, 0).y);
    expect(game.selection).toBe('board');

    const before = h.emitted.length;
    const pg = gridPoint(game, 2, 2);
    game.tapDesign(pg.x, pg.y);
    expect(h.emitted.length).toBe(before); // 不发归位请求
    expect(h.count('bead:placed')).toBe(0);
    expect(h.count('bead:rejected')).toBe(0);
    expect(game.selection).toBe('board');
    expect(game.grid.cell(2, 2)!.state).toBe('empty');
  });

  it('5c 已就位珠点击：事件计数 = 0、零状态写、锚不变（§8-5 零事件红线）', () => {
    const h = mkHarness('wxgame.beads.test.e2-r5-inplace');
    const game = h.game;
    expect(game.grid.fill(0, 0)).toBe(true); // 就位珠（珠色 = 底色）
    game.giveTrayBead(1);
    game.selectTraySlot(0); // 有托盘锚也不得被就位珠吸走
    expect(game.selection).toBe('tray');

    const before = h.emitted.length;
    const pg = gridPoint(game, 0, 0);
    game.tapDesign(pg.x, pg.y);
    expect(h.emitted.length).toBe(before); // 零事件（含无 board:selected）
    expect(game.grid.cell(0, 0)!.state).toBe('filled');
    expect(game.grid.isMisplaced(0, 0)).toBe(false);
    expect(game.selection).toBe('tray'); // 锚零变化
    expect(game.snapshot.boardSelectedRow).toBe(-1);
  });

  it('5c 锁定格点击：事件计数 = 0（§2.4，锁定格恒定）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95, pattern: ['1231x3', '123123', '123123', '123123', '123123'] })],
      saveKey: 'wxgame.beads.test.e2-r5-locked',
    });
    const game = h.game;
    const before = h.emitted.length;
    const pg = gridPoint(game, 0, 4);
    game.tapDesign(pg.x, pg.y);
    expect(h.emitted.length).toBe(before);
    expect(game.grid.cell(0, 4)!.state).toBe('locked');
  });
});

// ────────────────────────────────────────────── 轻提示迁移 + 旁路兼容 + 生命周期

describe('E2 · 轻提示迁移与锚生命周期', () => {
  afterEach(() => vi.restoreAllMocks());

  it('旁路 tapGridCell（无选中）保留 BD-16 轻提示语义：fillable 才提示、返回 false', () => {
    const h = mkHarness('wxgame.beads.test.e2-hint-bypass');
    const game = h.game;
    const before = h.emitted.length;
    expect(game.tapGridCell(2, 2)).toBe(false);
    expect(h.emitted.length).toBe(before);
    expect(game.snapshot.tapHintText).toBe(TAP_HINT_NO_SELECTION_TEXT);
    expect(game.snapshot.tapHintRow).toBe(2);
    // 仅 fillable 格提示（旧判据保持）：locked 格点击后 hint 锚不迁移。
    expect(game.grid.cell(0, 0)!.state).toBe('empty'); // (0,0) 本案是可填格，另造锁定格
    const locked = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 96, pattern: ['1231x3', '123123', '123123', '123123', '123123'] })],
      saveKey: 'wxgame.beads.test.e2-hint-bypass-locked',
    });
    expect(locked.game.tapGridCell(0, 4)).toBe(false);
    expect(locked.game.snapshot.tapHintText).toBe(''); // 未给提示
  });

  it('换关清锚：board 锚在 _setupLevel 后失效（selection 回 none）', () => {
    const h = mkHarness('wxgame.beads.test.e2-anchor-reset');
    const game = h.game;
    expect(game.grid.fill(0, 0, 2)).toBe(true);
    expect(game.selectBoardBead(0, 0)).toBe(true);
    expect(game.selection).toBe('board');
    game.goToLevel(0);
    expect(game.selection).toBe('none');
    expect(game.boardSelected).toBeNull();
    expect(game.snapshot.boardSelectedRow).toBe(-1);
  });

  it('selectBoardBead 拒绝非错位珠：就位珠 / 空格 / 越界一律 false 且零事件', () => {
    const h = mkHarness('wxgame.beads.test.e2-selectboard-guard');
    const game = h.game;
    expect(game.grid.fill(0, 0)).toBe(true); // 就位
    const before = h.emitted.length;
    expect(game.selectBoardBead(0, 0)).toBe(false);
    expect(game.selectBoardBead(2, 2)).toBe(false); // 空格
    expect(game.selectBoardBead(99, 99)).toBe(false);
    expect(h.emitted.length).toBe(before);
    expect(game.selection).toBe('none');
  });
});


// ── [WXG-T-237 v6.0 · 用户 2026-10-04 裁定「托盘还是还原之前颜色」] ──────────
//
// v5.0 曾把托盘底改成「格底（关卡主色 `edge`）」，用户看图后裁**还原**。
// ⇒ 本批把 `mainColorIdx`（关卡主色字段）**一并删除**（随回滚无人消费 ⇒ 不留死代码），
//    并用两条守卫把「托盘保持中性」钉死：
//  ① 托盘面板 fill ≡ `palette.panel`（中性，不随关卡变）。
//  ② **反向守卫**：面板 fill **不得等于任何关卡色的 `edge`** —— 若有人再把托盘底接回
//     主色/目标色，此腿当场红（v5.0 的回归方向被封死）。
describe('托盘保持中性底（WXG-T-237 v6.0）', () => {
  it('① 面板底 = palette.panel（中性，不随关卡色变）', () => {
    const h = mkHarness('wxgame.beads.test.tray-base-v60');
    const cmds = renderSnap(h.game.snapshot);
    // [EP12-S3] 托盘面板纸化：圆角 18→radiusPanel(24)，判据改钉「面」图元 =
    // radius 24 + panelBorder 描边（投影 rect 无描边、告警描边非 panelBorder，均被排除）。
    const panel = cmds.filter(
      (c) =>
        c.kind === 'rect' &&
        c.radius === UI_CONTAINER.radiusPanel &&
        (c as { stroke?: string }).stroke === DEFAULT_PALETTE.panelBorder,
    ) as { fill?: string }[];
    expect(panel.length, '托盘面板 rect 在场').toBeGreaterThan(0);
    expect(panel.every((c) => c.fill === DEFAULT_PALETTE.panel), '面板 ≡ 中性 panel').toBe(true);
  });

  it('② ⛔ 反向守卫：面板底不得等于任何关卡色的 edge（封死 v5.0 回归方向）', () => {
    const h = mkHarness('wxgame.beads.test.tray-base-v60-guard');
    const cmds = renderSnap(h.game.snapshot);
    const panel = cmds.filter(
      (c) =>
        c.kind === 'rect' &&
        c.radius === UI_CONTAINER.radiusPanel &&
        (c as { stroke?: string }).stroke === DEFAULT_PALETTE.panelBorder,
    ) as { fill?: string }[];
    // 关卡色板所有 `edge`（格底色）—— 托盘底**必须**与之逐条不等
    const edgeSet = new Set<string>();
    for (const c of h.game.snapshot.cells) {
      if (c.colorIdx > 0) edgeSet.add(endpointOf(DEMO_BEAD_INKS, c.colorIdx).edge);
    }
    expect(edgeSet.size, '测试关卡有目标色').toBeGreaterThan(0);
    for (const p of panel) {
      expect(edgeSet.has(p.fill ?? ''), '托盘底不得接回格底/主色').toBe(false);
    }
  });
});

// ── [WXG-T-240 · 2026-10-04 用户报「点击珠子选择时候，下面的槽没有显示」] ──────────
//
// 病因：`drawTray` 里 `if (slot.state === 'free')` 才画槽 ⇒ **有珠的槽从不画坑**。
// 静息时珠正好盖住坑，看不出来；但**选中时珠抬起 `TRAY_SELECTED_LIFT_PX`** ⇒ 坑底位置
// 暴露成一片空白 ⇒ 读作「珠悬在半空」。
//
// 修法：**有珠的槽一律在珠之前补画槽**（口径与空槽路径逐字同源）——
//   首版只补「选中态」，用户续报「**非抬起状态**也没有槽绘制」⇒ 范围扩到**所有有珠的槽**。
// ⛔ 层序是本质：画在 `drawFilledBead` **之后**会被珠面完全盖住 = 等于没画。
describe('托盘选中态画坑（WXG-T-240）', () => {
  it('有珠的槽在**静息与选中两态**都不得为空白（WXG-T-240 两轮：① 选中空槽 · ② 静息也画）', () => {
    const h = mkHarness('wxgame.beads.test.t240-tray-slot');
    h.game.giveTrayBead(1);
    // `[WXG-T-1082]` 与 `drawTray` 同源（含预览虚线行），否则槽位错位取到空白。
    const _unlocked = Math.ceil(h.game.tray.capacity / TRAY_COLS);
    const lay = trayLayout(
        _unlocked + (h.game.snapshot.trayCanExpand && trayPreviewFits(_unlocked) ? 1 : 0),
        h.game.tuning.width,
    );
    // ① 静息（未选中）：珠面 26 / 格面 30 ⇒ 本该露出 4dp 坑沿
    const before = traySlotArtCount(renderSnap(h.game.snapshot), lay, 0);
    expect(before, '⛔ 静息态槽区不得为空白（否则珠读作浮在面板上）').toBeGreaterThan(0);
    // ② 选中（珠抬起）：坑位暴露，仍须有图元
    h.game.selectTraySlot(0);
    const after = traySlotArtCount(renderSnap(h.game.snapshot), lay, 0);
    expect(after, '⛔ 选中态槽区不得为空白（否则读作悬空）').toBeGreaterThan(0);
  });
});

// ── [T-244 十四批 · 2026-10-04 → **2026-10-05 推翻**·用户裁「格子底色和托盘底色一样」] ──
//
// 沿革（留档，别再翻烧饼）：十四批把有珠槽的格底改成**珠色**，修的是 tint 臂真透孔
//   透出近白（实测孔心 托盘 (172,172,175) vs 盘面 (142,37,34)）。代价当时未记：
//   有珠槽与 22 个空槽**不同色** ⇒ 珠四周多出一块珠色方片（用户 2026-10-05 报「底色不对」）。
// 现口径（WXG-T-261 二批 · 2026-10-06 用户裁「孔需要透明透底」）：槽底加深为 `traySlot` 深灰 ⇒
//   **补孔撤除**（`liveHole` 已删），真透直接透出槽底（腿在 `bead-tint-arm.test.ts`；
//   矢量臂由风格层集自画实色孔底，本腿只校调用侧传的色）。
describe('托盘有珠的槽格底 ≡ 中性（与空槽同色，2026-10-05 推翻十四批）', () => {
  it('有珠槽的 socket 亮底 ≡ `palette.traySlot`（⛔ 不得再拿珠色当格底）', () => {
    const h = mkHarness('wxgame.beads.test.t244-tray-socket-ink');
    h.game.giveTrayBead(3);
    h.advance(0.4);                                   // 进珠包络越窗（⚠ 单位 = **秒**）
    const snap = h.game.snapshot;
    const slot = snap.traySlots[0]!;
    expect(slot.state, '前置：第 0 槽应有珠').toBe('holding');

    // `[WXG-T-1082]` 与 `drawTray` 同源（含预览虚线行），否则槽位错位取到空白。
    const _unlocked = Math.ceil(h.game.tray.capacity / TRAY_COLS);
    const lay = trayLayout(
        _unlocked + (h.game.snapshot.trayCanExpand && trayPreviewFits(_unlocked) ? 1 : 0),
        h.game.tuning.width,
    );
    const cx = lay.slotCenterX(0);
    const cy = lay.slotCenterY(0);
    // socket 自带亮底 = 唯一一枚**槽径 `TRAY_SLOT`**、居槽心的 rect（珠面比槽小、面板 rect 大得多 ⇒ 不撞）
    // `[WXG-T-1086]` 槽径 rect 现在有**两枚**：坑底（带 fill）+ 坑沿（只 stroke，压住珠外缘）。
    // 本断言只关心「槽底还在」⇒ 过滤改为只看带 fill 的那枚。
    const base = (renderSnap(snap) as readonly { kind: string; x?: number; y?: number; w?: number; fill?: string }[]).filter(
      (k) => k.kind === 'rect' && k.w === TRAY_SLOT && k.fill !== undefined
        && Math.abs((k.x ?? 0) + TRAY_SLOT / 2 - cx) < 0.01
        && Math.abs((k.y ?? 0) + TRAY_SLOT / 2 - cy) < 0.01,
    );
    expect(base.length, '有珠的槽仍须画出槽底（⛔ 不得回退成“有珠就不画坑”）').toBe(1);
    // [WXG-T-261 · 2026-10-06 用户裁「托盘槽底更深一些」] 锚点由 `slot` 改为**托盘专用档** `traySlot`；
    // ⛔ 盘面空格仍落 `slot`（同一颗色不会跟着变深）。
    expect(base[0]!.fill, '格底 ≡ 托盘中性色（与空槽同图）').toBe(DEFAULT_PALETTE.traySlot);
    expect(DEFAULT_PALETTE.traySlot, '前置：托盘档必须与盘面中性档不同色（否则本批等于没改）')
      .not.toBe(DEFAULT_PALETTE.slot);
    expect(base[0]!.fill, '⛔ 不得再是珠色（十四批旧口径 ⇒ 珠四周多出一块方片）')
      .not.toBe(beadColorOf(DEMO_BEAD_INKS, slot.colorIdx));
  });
});

// ── [T-244 十二批 · 2026-10-04 用户报「盘面阴影 OK，但托盘的珠子阴影还是不行」] ──
//
// 病因：`drawLiftBeadShadow` 有 **9 个同类型位置参数**，托盘调用把 `TRAY_SLOT`(30) 填进了
//   第 4 槽位（`colorIdx`）⇒ `endpointOf` 越出色板 ⇒ 影墨**静默落进 `FALLBACK_ENDPOINTS` 炭黑**
//   （`warnIndexOutOfRange` 只响一次，且 harness 控制台不归因到本层）⇒ 同一个影函数在盘面
//   是「珠色影」、在托盘是「一块黑」。
//   **实测两墨**（本例变异核得：把托盘改回旧写法 ⇒ 本腿红）：错 = `rgba(10,10,12,0.52)`
//   （炭黑 `#33333D` 的 `shadeOuter`）/ 对 = `rgba(51,49,47,0.52)`（珠色的 `shadeOuter`）
//   ⇒ 托盘那块比盘面**暗一档且去色**，正是「不行」的读感。已把两处收拢到
//   `view-model::drawLiftShadowOn`。
//
// ⛔ 本例锁的是**调用侧**：`bead-render.test.ts` ①③ 直接调函数、自己传 colorIdx，
//   对「槽位填错」零判别力（K-035/K-060 同族的验证盲区）。
describe('抬起影墨与进珠「出现」两处同口径（T-244 十二/十三批）', () => {
  /** 一帧里的多边形墨列表（影 = 抬起帧相对静息帧**新出现**的那一条）。 */
  const polyFills = (cmds: readonly DrawCommand[]): string[] =>
    cmds.filter((c) => c.kind === 'polygon').map((c) => (c as { fill?: string }).fill ?? '');

  it('托盘选中抬起帧新增的多边形墨 ≡ 该珠 colorIdx 的 `shadeOuter` 带 α（⛔ 不得是越界兜底炭黑）', () => {
    const h = mkHarness('wxgame.beads.test.t244-tray-lift-shadow');
    h.game.giveTrayBead(1);
    h.advance(0.4);                       // 进珠包络越窗（⚠ `advance` 单位是**秒**）
    const snap = h.game.snapshot;
    const slot = snap.traySlots[0]!;
    expect(slot.state, '前置：托盘第 0 槽应有珠（holding = 有珠待取）').toBe('holding');

    const rest = polyFills(renderSnap(snap));                       // 静息：有珠无影
    h.game.selectTraySlot(0);
    h.advance(0.4);                                                  // 越过 SELECT_LIFT_MS = 200ms
    const lifted = polyFills(renderSnap(h.game.snapshot));
    const added = lifted.filter((f) => !rest.includes(f));

    const ink = withAlpha(endpointOf(DEMO_BEAD_INKS, slot.colorIdx).shadeOuter, LIFT_SHADOW_ALPHA);
    expect(added, '抬起帧必须新出一条影多边形').toContain(ink);
    // 反证腿：越界兜底墨（即本批事故值 `colorIdx = TRAY_SLOT`）不得在场。
    const fallbackInk = withAlpha(endpointOf(DEMO_BEAD_INKS, TRAY_SLOT).shadeOuter, LIFT_SHADOW_ALPHA);
    expect(fallbackInk, '前置：`TRAY_SLOT` 越出色板 ⇒ 该墨即兜底炭黑').not.toBe(ink);
    expect(added, '⛔ 影墨不得走越界兜底炭黑（托盘曾填错槽位的事故值）').not.toContain(fallbackInk);
  });

  it('盘面选中抬起影墨 ≡ **珠色**（⛔ 不得是格目标色 ⇒ 错位珠「灰珠投红影」）', () => {
    const h = mkHarness('wxgame.beads.test.t244-board-lift-ink');
    const game = h.game;
    fillBoardInPlace(game);
    // 同色错位对（WXG-T-157 组选筛色口径）：两颗珠同为色 3，两格目标色互异且均 ≠3
    // ⇒ 新码下影墨集 = {色3 墨}，旧码下 = {两格目标色墨} ⇒ 两条腿都能红（非假绿）。
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    h.advance(0.2);

    const rest = game.snapshot;
    expect(rest.cells[0]!.beadColorIdx, '前置：(0,0) 须为错位珠').not.toBe(rest.cells[0]!.colorIdx);
    const restFills = polyFills(renderSnap(rest));

    expect(game.selectBoardBead(0, 0), 'board 锚建立').toBe(true);
    h.advance(0.4);                                                 // 越过 SELECT_LIFT_MS = 200ms
    const snap = game.snapshot;
    const added = polyFills(renderSnap(snap)).filter((f) => !restFills.includes(f));

    const cell = snap.cells[0]!;
    const inkOf = (idx: number) => withAlpha(endpointOf(DEMO_BEAD_INKS, idx).shadeOuter, LIFT_SHADOW_ALPHA);
    expect(added, '抬起帧影墨须跟珠体同族').toContain(inkOf(cell.beadColorIdx));
    expect(added, '⛔ 影不得取格**目标色**（本批之前的旧口径）').not.toContain(inkOf(cell.colorIdx));
  });

  it('[WXG-T-1149] 盘→托首帧：目标槽隐藏，飞行珠从盘面来源起飞', () => {
    const h = mkHarness('wxgame.beads.test.t244-tray-hidden');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    h.advance(0.2);
    expect(game.grid.isMisplaced(0, 0) && game.grid.isMisplaced(1, 1), '前置：两格皆错位珠').toBe(true);
    expect(game.retrieveBead(0, 0), '第一颗取回').toBe(true);
    expect(game.retrieveBead(1, 1), '第二颗取回').toBe(true);
    const snap = game.snapshot;
    expect(snap.flightCount, '前置：两颗都进飞行池').toBe(2);
    expect(snap.trayLandCount, '旧快照兼容队列仍在').toBe(2);

    const cmds = renderSnap(snap);
    const artNear = (x: number, y: number): number => cmds.filter((k) => {
      const kx = (k as { x?: number; cx?: number }).x ?? (k as { cx?: number }).cx;
      const ky = (k as { y?: number; cy?: number }).y ?? (k as { cy?: number }).cy;
      return kx !== undefined && ky !== undefined && Math.hypot(kx - x, ky - y) <= 6;
    }).length;
    const slot = snap.trayLandSlots[0]!;
    const tray = trayPoint(game, slot);
    expect(artNear(tray.x, tray.y), '⛔ 已提交目标槽不得提前画珠').toBe(0);
    const sourceX = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * 0;
    const sourceY = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * 0;
    expect(artNear(sourceX, sourceY), '对照：首颗飞行珠在盘面来源').toBeGreaterThan(0);
  });

  // ── [用户 2026-10-06 裁定「盘面放大缩小，不能影响托盘的珠子的 zoom」] ──
  //
  // 耦合点只有一处：`drawTray` 的抬起量曾乘 `selectLiftScale(snap)` = `gridCell / BEAD_CELL` = **camZoom**
  // （T-244 十三批并轨时带进来）。而托盘槽 `TRAY_SLOT` 恒 30、⛔ 不随棋盘变尺 ⇒ 乘上它只会让珠
  // 抬离**自己的槽**（放大档 12dp、fit 档抬得更少）。⇒ 本例钉「盘面变尺时托盘面板内图元逐位不变」。
  it('托盘珠抬起 ⛔ 不吃盘面 zoom（`gridCell` 变尺时托盘图元逐位不变）', () => {
    const h = mkHarness('wxgame.beads.test.tray-lift-zoom-decoupled');
    h.game.giveTrayBead(1);
    h.advance(0.4);                                  // 进珠包络越窗（⚠ 单位 = 秒）
    expect(h.game.selectTraySlot(0)).toBe(true);
    h.advance(0.4);                                  // 越过 `SELECT_LIFT_MS` = 200ms
    const base = h.game.snapshot;
    expect(base.traySlots[0]!.state, '前置：第 0 槽须为 selected').toBe('selected');
    expect(base.gridCell, '前置：夹具须落恒等档').toBe(BEAD_CELL);

    // `[WXG-T-1082]` 行数须含预览行（与 `drawTray` 同源）。
    const unlockedRows = Math.ceil(h.game.tray.capacity / TRAY_COLS);
    const lay = trayLayout(
        unlockedRows + (h.game.snapshot.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0),
        h.game.tuning.width,
    );
    /**
     * 托盘面板矩形（`trayLayout` 单一真源）内**全部图元坐标**的逐位指纹。
     *
     * ⛔ 不取「最上缘」：面板内总有静态高件（实测 y=528）当上界 ⇒ 珠子怎么抬都被它盖住
     *   ⇒ 变异也量不出来（本例初版就因此假绿）。全量指纹则任何位移都会红。
     * 六个 kind 逐一入列、⛔ 不写 `default: break`（K-031/K-033：凑不齐的枚举必须**会红**）——
     * 将来往 `DrawCommand` 联合里加新 kind，末端 `else` 的类型收窄就会编译报错。
     */
    const traySig = (z: number): string => {
      const model = renderModel({
        ...base,
        gridCell: BEAD_CELL * z,
        gridPitch: base.gridPitch * z,
      });
      const out: string[] = [];
      const push = (k: string, x: number, y: number): void => {
        if (x < lay.panelX || x > lay.panelX + lay.panelW) return;
        if (y < lay.panelBottom || y > lay.panelBottom + lay.panelH) return;
        out.push(`${k}:${x.toFixed(2)},${y.toFixed(2)}`);
      };
      for (const c of model.commands) {
        if (c.kind === 'rect' || c.kind === 'blit') {
          push(c.kind, c.x, c.y); push(c.kind, c.x + c.w, c.y + c.h);
        } else if (c.kind === 'circle') {
          push(c.kind, c.x, c.y); push(c.kind, c.x, c.y + c.r);
        } else if (c.kind === 'line') {
          push(c.kind, c.x1, c.y1); push(c.kind, c.x2, c.y2);
        } else if (c.kind === 'text') {
          push(c.kind, c.x, c.y);
        } else if (c.kind === 'polygon') {
          // clip/unclip（走马灯裁切腿）无顶点坐标 ⇒ 不进几何指纹。
          const v = polygonVertices(model, c);
          for (let k = 0; k < c.count; k++) push(c.kind, v[k * 2]!, v[k * 2 + 1]!);
        }
      }
      return out.join('|');
    };

    const one = traySig(1);
    expect(one, '前置：托盘面板内必须有图元（空指纹会让下面两条假绿）').not.toBe('');
    // 变异自证：把 `selectLiftScale(snap)` 加回 `drawTray` ⇒ z=2 抬起 12dp / z=0.5 只抬 3dp
    // ⇒ 珠与影的坐标集体位移 ⇒ 本两条同时红（实测已验）。
    expect(traySig(2), '⛔ 托盘图元不得随盘面 zoom 位移').toBe(one);
    expect(traySig(0.5), '⛔ 托盘图元不得随盘面 zoom 位移').toBe(one);
  });
});

// ──────────────  WXG-T-1146 · TODO-FLOW-01 Focus Dim 投影（计划 §3.3）

describe('WXG-T-1146 · Focus Dim 双掩码 / 活性色 / 呼吸环零图元门（§3.3）', () => {
  it('掩码 = 只读投影不依赖锚；trayActionable = 盘空色 ∩ 托有珠；锚建才出 activeColorIdx', () => {
    const h = mkHarness('wxgame.beads.test.flow01-masks');
    const game = h.game;
    // 期望集同口径手扫（⛔ 不复用投影实现自证）。
    let emptyExpect = 0;
    for (let r = 0; r < game.grid.rows; r++) {
      for (let c = 0; c < game.grid.cols; c++) {
        const cell = game.grid.cell(r, c)!;
        if (cell.state === 'empty' && !cell.void && cell.colorIdx > 0) emptyExpect |= 1 << cell.colorIdx;
      }
    }
    expect(emptyExpect, '前置：夹具盘面须有目标空格').toBeGreaterThan(0);
    // 无锚帧：掩码恒投影（纯读），锚系字段全关。
    expect(game.snapshot.emptyColorMask).toBe(emptyExpect);
    expect(game.snapshot.trayActionableMask).toBe(0);
    expect(game.snapshot.activeColorIdx).toBe(-1);

    const lowBit = ((m: number): number => { let i = 0; while (((m >> i) & 1) === 0) i += 1; return i; })(emptyExpect);
    const slot = game.giveTrayBead(lowBit);
    expect(slot).toBeGreaterThanOrEqual(0);
    // 托盘有珠 ≠ 锚：actionable 集已非空，但 activeColorIdx 仍 -1（封箱静态帧零新图元的前提）。
    expect(game.snapshot.trayActionableMask).toBe(1 << lowBit);
    expect(game.snapshot.activeColorIdx).toBe(-1);
    expect(game.selectTraySlot(slot)).toBe(true);
    expect(game.snapshot.activeColorIdx).toBe(lowBit);
  });

  it('同色呼吸环：未选中帧 0 枚；选中锚后恰 = 同色空格数（stroke=lit 可辨）', () => {
    const h = mkHarness('wxgame.beads.test.flow01-rings');
    const game = h.game;
    const litOf = (idx: number): string => endpointOf(DEMO_BEAD_INKS, idx).lit;
    // 选一个盘上确有的目标色（与掩码同源：最低位）。
    const color = ((m: number): number => { let i = 0; while (((m >> i) & 1) === 0) i += 1; return i; })(game.snapshot.emptyColorMask);
    const expectCells = (() => {
      let n = 0;
      for (let r = 0; r < game.grid.rows; r++) {
        for (let c = 0; c < game.grid.cols; c++) {
          const cell = game.grid.cell(r, c)!;
          if (cell.state === 'empty' && !cell.void && cell.colorIdx === color) n += 1;
        }
      }
      return n;
    })();
    expect(expectCells).toBeGreaterThan(0);
    const ringCount = (snap: BeadsSnapshot): number =>
      renderSnap(snap).filter(
        (c) => c.kind === 'rect' && (c as unknown as { stroke?: string }).stroke === litOf(color),
      ).length;
    expect(ringCount(game.snapshot), '未选中帧不得画呼吸环（封箱红线）').toBe(0);
    // giveTrayBead 返回值 = 分组排序后的最终槽位（`tray:spawned` 同源）。
    const slotIdx = game.giveTrayBead(color);
    expect(slotIdx).toBeGreaterThanOrEqual(0);
    expect(game.selectTraySlot(slotIdx)).toBe(true);
    h.advance(FOCUS_DIM_MS / 1000 + 0.02); // 进格斜坡满档，排除混色途中的待稳态
    expect(ringCount(game.snapshot), '选中后同色空格各一枚环').toBe(expectCells);
  });

  it('focusDimProgress 120ms 入坡：锚建帧 0 → 斜坡后钉顶 1（与 lift 同时钟族）', () => {
    const h = mkHarness('wxgame.beads.test.flow01-dimramp');
    const game = h.game;
    const color = ((m: number): number => { let i = 0; while (((m >> i) & 1) === 0) i += 1; return i; })(game.snapshot.emptyColorMask);
    const slotIdx = game.giveTrayBead(color);
    expect(slotIdx).toBeGreaterThanOrEqual(0);
    expect(game.selectTraySlot(slotIdx)).toBe(true);
    expect(game.snapshot.focusDimProgress, '锚建帧应从 0 入坡').toBe(0);
    h.advance(FOCUS_DIM_MS / 1000 + 0.02);
    expect(game.snapshot.focusDimProgress, '斜坡过 FOCUS_DIM_MS 后钉顶').toBe(1);
  });
});

// ───────────────────────────────────────── [WXG-T-1151 · TODO-FLOW-05] 2A + DEC-2

describe('FLOW-05 · DEC-1 2A 托盘空白热区 + DEC-2 智能续选（input-control §2.1/§2.4 · 计划 §3.2）', () => {
  afterEach(() => vi.restoreAllMocks());

  /** 面板空白背景取样点：面板左缘 +4（槽列带自 `panelX + panelPadX` 起，⛔ 不命中任何槽）。 */
  function trayBlankPoint(game: BeadsGame): { x: number; y: number } {
    const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
    const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
    const lay = trayLayout(rows, game.tuning.width);
    return { x: lay.panelX + 4, y: lay.slotCenterY(0) };
  }

  it('2A：board 锚激活 ⇒ 点托盘面板空白背景即整组取回入槽（免精准点空槽）', () => {
    const h = mkHarness('wxgame.beads.test.flow05-2a');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 3);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.boardSelected).not.toBeNull();
    const blank = trayBlankPoint(game);
    expect(game.tapDesign(blank.x, blank.y), '空白背景 tap 应被消费').toBe(true);
    expect(game.boardSelected).toBeNull(); // 取回收齐 ⇒ 锚失效
    expect(game.snapshot.traySlots.filter((s) => s.state !== 'free')).toHaveLength(2); // 组 2 颗入槽
    expect(h.count('board:selected'), '2A 不新增选中事件').toBe(1);
  });

  it('2C 满槽腿：托盘满 + 0 空格 ⇒ 再点头珠发 `tray:full` 恰一次、零状态写、锚保留', () => {
    const h = mkHarness('wxgame.beads.test.flow05-full');
    const game = h.game;
    fillBoardInPlace(game);
    for (let i = 0; i < game.tray.capacity; i++) expect(game.giveTrayBead(1 + (i % 5))).toBeGreaterThanOrEqual(0);
    game.grid.setBead(0, 0, 3);
    expect(game.selectBoardBead(0, 0)).toBe(true);
    h.emitted.length = 0;
    expect(game.selectBoardBead(0, 0)).toBe(true); // 满槽再点 ⇒ 告警
    expect(h.count('tray:full')).toBe(1);
    expect(game.boardSelected).not.toBeNull(); // 锚保留可续
    expect(game.snapshot.traySlots.every((s) => s.state !== 'free')).toBe(true); // 零状态写
  });

  it('DEC-2 路径 A：落子清空锚 ⇒ 延迟后软顺延托盘下一可落色（树②）', () => {
    const h = mkHarness('wxgame.beads.test.flow05-smartA');
    const game = h.game;
    fillBoardInPlace(game);
    // 造两个空格：先错置再取回 ⇒ 露洞底色 = 格底色。
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 4);
    expect(game.retrieveBead(0, 0)).toBe(true);
    expect(game.retrieveBead(1, 1)).toBe(true);
    const holeA = game.grid.cell(0, 0)!.colorIdx;
    const holeB = game.grid.cell(1, 1)!.colorIdx;
    expect(holeA).not.toBe(holeB); // 夹具自证：两洞异色才可验顺延
    const slotB = game.giveTrayBead(holeB);
    const slotA = game.giveTrayBead(holeA);
    expect(game.selectTraySlot(slotA)).toBe(true);
    const pHoleA = gridPoint(game, 0, 0);
    game.tapDesign(pHoleA.x, pHoleA.y); // 落子 A ⇒ 组空 ⇒ 清锚挂起
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(0.05); // 延迟未到 ⇒ 不抢锚
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(SMART_SELECT_DELAY_MS / 1000 + 0.05); // 到点 ⇒ 软顺延 B
    expect(game.tray.selectedSlot).toBe(slotB);
    expect(game.tray.slot(game.tray.selectedSlot)!.colorIdx).toBe(holeB);
  });

  it('DEC-2 路径 B 黄金连招：取回露洞底色已在托盘 ⇒ 收尾瞬间软预选该色', () => {
    const h = mkHarness('wxgame.beads.test.flow05-golden');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    const holeColor = game.grid.cell(0, 0)!.colorIdx; // 露洞前读底色（在位 = 底色即珠色）
    expect(game.giveTrayBead(holeColor)).toBeGreaterThanOrEqual(0); // 托盘已持 C_hole
    expect(game.selectBoardBead(0, 0)).toBe(true);
    expect(game.retrieveSelectedGroup()).toBe(true); // 收齐 ⇒ 清锚挂 path B
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(SMART_SELECT_DELAY_MS / 1000 + 0.05);
    expect(game.tray.selectedSlot, '黄金连招应软预选 C_hole 组首槽').toBeGreaterThanOrEqual(0);
    expect(game.tray.slot(game.tray.selectedSlot)!.colorIdx).toBe(holeColor);
  });

  it('DEC-2 树③：落子后托盘全空且全盘仅剩一色错位 ⇒ 软抬起该组', () => {
    const h = mkHarness('wxgame.beads.test.flow05-last');
    const game = h.game;
    fillBoardInPlace(game);
    // 唯一空格：(1,1) 错置再取回 ⇒ 露洞底色 H；取回入槽的杂色珠直接清掉（noAssemble 守恒关）。
    game.grid.setBead(1, 1, 4);
    expect(game.retrieveBead(1, 1)).toBe(true);
    const holeColor = game.grid.cell(1, 1)!.colorIdx;
    game.tray.clearSlots(game.snapshot.traySlots.map((_, i) => i).filter((i) => game.tray.slot(i)!.state !== 'free'));
    // 唯一错位珠：(0,0) 置非底色珠 3。
    expect(game.grid.cell(0, 0)!.colorIdx).not.toBe(3); // 夹具自证
    game.grid.setBead(0, 0, 3);
    const slot = game.giveTrayBead(holeColor);
    expect(game.selectTraySlot(slot)).toBe(true);
    const pHole = gridPoint(game, 1, 1);
    game.tapDesign(pHole.x, pHole.y); // 落子 ⇒ 托盘全空 + 清锚挂起
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(SMART_SELECT_DELAY_MS / 1000 + 0.25); // 光带让位延后重试也须覆盖
    expect(game.boardSelected, '树③应软抬起最后 1 组').not.toBeNull();
    expect(game.boardSelected!.row).toBe(0); // (0,0) 色 3 组头
  });

  it('DEC-2 设置关 ⇒ 清空锚后不软预选（toggle-smart-select 生效面）', () => {
    const h = mkHarness('wxgame.beads.test.flow05-off');
    const game = h.game;
    expect(game.smartSelect, '默认开').toBe(true);
    game.applySettingsAction('toggle-smart-select');
    expect(game.smartSelect).toBe(false);
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 3);
    game.grid.setBead(1, 1, 4);
    expect(game.retrieveBead(0, 0)).toBe(true);
    expect(game.retrieveBead(1, 1)).toBe(true);
    const holeA = game.grid.cell(0, 0)!.colorIdx;
    const holeB = game.grid.cell(1, 1)!.colorIdx;
    const slotB = game.giveTrayBead(holeB);
    const slotA = game.giveTrayBead(holeA);
    expect(game.selectTraySlot(slotA)).toBe(true);
    const pHoleA = gridPoint(game, 0, 0);
    game.tapDesign(pHoleA.x, pHoleA.y);
    h.advance(SMART_SELECT_DELAY_MS / 1000 + 0.05);
    expect(game.tray.selectedSlot, '关后不得软预选').toBe(-1);
    expect(game.boardSelected).toBeNull();
    void slotB;
  });
});
