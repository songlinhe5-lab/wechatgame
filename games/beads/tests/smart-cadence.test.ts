/**
 * `[WXG-T-1151 · TODO-FLOW-05]` 取回减税（DEC-1 2A/2C）+ 智能续选（DEC-2 Path A/B）
 * 全链路验收（spec §6 八场景，含正 + 负/边界断言）。
 *
 * 夹具口径：`simpleTestLevel()` = 6×5 图案 `123123`（底色恒 ∈ {1,2,3}）；
 * 错位珠一律用 4–7（⛔ 与底色撞色，掩码判定才干净）。落子 / 取回飞行 ~175–220ms
 * ⇒ 智能续选执行门（`hasActiveFlights`）会 100ms 重试腿让位，各用例统一推进 1s 覆盖。
 */
import { describe, it, expect } from 'vitest';
import {
  TRAY_COLS,
  gridLayoutFor,
  trayLayout,
  trayPreviewFits,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { normalizeBeadsSave, SAVE_VERSION } from '../src/game/save-schema.js';

function mkHarness(saveKey: string): Harness {
  return createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
}

/** 6×5 全可填板（simpleTestLevel 图案）：逐格填成在位。 */
function fillBoardInPlace(game: BeadsGame): void {
  const grid = game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') grid.fill(r, c);
    }
  }
}

function gridPoint(game: BeadsGame, row: number, col: number): { x: number; y: number } {
  const layout = gridLayoutFor(game.grid.cols, game.grid.rows);
  return { x: layout.colCenterX(col), y: layout.rowCenterY(row) };
}

/** 托盘面板空白带落点（与 `trayBlankPoint` 同源：首行行心 + 面板左缘内侧）。 */
function trayBlankPoint(game: BeadsGame): { x: number; y: number } {
  const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
  const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
  const lay = trayLayout(rows, game.tuning.width);
  return { x: lay.panelX + 4, y: lay.slotCenterY(0) };
}

/** 托盘槽 `slot` 的触摸中心点。 */
function traySlotPoint(game: BeadsGame, slot: number): { x: number; y: number } {
  const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
  const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
  const lay = trayLayout(rows, game.tuning.width);
  return { x: lay.slotCenterX(slot % TRAY_COLS), y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)) };
}

/** 树① 共用夹具：落子后托盘只剩 1 色可直填（空 (0,0) 落 1 色，(1,1) 露 2 色洞）。 */
function fixtureA1(game: BeadsGame): { slotPlace: number; slotNext: number } {
  fillBoardInPlace(game);
  game.grid.setBead(0, 0, 4);
  game.grid.setBead(1, 1, 5);
  expect(game.retrieveBead(0, 0)).toBe(true); // 托盘 [4]，(0,0) 露洞底色 1
  expect(game.retrieveBead(1, 1)).toBe(true); // 托盘 [4,5]，(1,1) 露洞底色 2
  const slotPlace = game.giveTrayBead(1); // 托盘 [4,5,1]
  const slotNext = game.giveTrayBead(2); // 托盘 [4,5,1,2]
  return { slotPlace, slotNext };
}

describe('WXG-T-1151 · spec §6-1：2A 托盘空白热区取回（holding 仍优先换选）', () => {
  it('board 锚激活 + 点面板空白背景（槽间留白）⇒ 整组取回入槽', () => {
    const h = mkHarness('wxgame.beads.test.sc1-2a');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    game.grid.setBead(1, 1, 4);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.boardSelected).not.toBeNull();
    const blank = trayBlankPoint(game);
    game.tapDesign(blank.x, blank.y);
    expect(game.boardSelected).toBeNull();
    expect(game.snapshot.traySlots.filter((s) => s.state !== 'free')).toHaveLength(2);
  });

  it('负例：holding 槽仍走 4a 互斥换选（⛔ 不被 2A 截胡取回）', () => {
    const h = mkHarness('wxgame.beads.test.sc1-2a-holding');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4); // 盘面锚珠（色 4）
    const slot = game.giveTrayBead(5); // 托盘持色 5
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.boardSelected).not.toBeNull();
    const tp = traySlotPoint(game, slot);
    game.tapDesign(tp.x, tp.y); // 点 holding 槽 ⇒ 4a 换选，不触发取回
    expect(game.tray.selectedSlot).toBe(slot);
    expect(game.boardSelected).toBeNull(); // 4a 互斥清锚（非取回：珠未入托盘）
    expect(game.snapshot.traySlots.filter((s) => s.state !== 'free')).toHaveLength(1);
  });
});

describe('WXG-T-1151 · spec §6-2：2C 盘面 0 空格 + 有空槽 ⇒ 整组取回', () => {
  it('二次轻点已抬起锚珠 ⇒ 组入托盘（tray:stored > 0、锚清）', () => {
    const h = mkHarness('wxgame.beads.test.sc2-2c-retrieve');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    game.grid.setBead(1, 1, 4);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.boardSelected).not.toBeNull();
    h.emitted.length = 0;
    game.tapDesign(p00.x, p00.y); // 2C：0 空格 + 空槽 ⇒ 取回
    expect(h.count('board:selected'), '2C 不重发选中事件').toBe(0);
    expect(h.count('tray:stored'), '取回链照发 tray:stored').toBeGreaterThan(0);
    expect(game.boardSelected).toBeNull();
    expect(game.snapshot.traySlots.filter((s) => s.state !== 'free')).toHaveLength(2);
  });
});

describe('WXG-T-1151 · spec §6-3：2C 盘面存在同色空格 ⇒ 闪烁引导直填（⛔ 不入托盘）', () => {
  it('同色空格存在 ⇒ 零 tray:stored + hintRow/hintCol 指向可直填空格', () => {
    const h = mkHarness('wxgame.beads.test.sc3-2c-hint');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4); // 错位珠先造
    expect(game.retrieveBead(0, 0)).toBe(true); // (0,0) 露洞底色 1
    game.grid.setBead(1, 1, 1); // 锚珠色 1（(1,1) 底色 2 ⇒ 错位）
    const p11 = gridPoint(game, 1, 1);
    game.tapDesign(p11.x, p11.y);
    expect(game.boardSelected).not.toBeNull();
    const before = game.snapshot.traySlots.filter((s) => s.state !== 'free').length;
    h.emitted.length = 0;
    game.tapDesign(p11.x, p11.y); // 2C：盘面有 1 色空格 (0,0) ⇒ 引导腿
    expect(game.snapshot.traySlots.filter((s) => s.state !== 'free')).toHaveLength(before);
    expect(h.count('tray:stored')).toBe(0);
    expect(game.boardSelected).not.toBeNull(); // 锚不动
    expect(game.snapshot.hintRow).toBe(0); // 直填引导覆写 hint 通道 → (0,0)
    expect(game.snapshot.hintCol).toBe(0);
  });

  it('边界：多同色空格 ⇒ hintRow/hintCol 指向切比雪夫最近空格（并列行主序）[T-Fix-03]', () => {
    const h = mkHarness('wxgame.beads.test.sc3-2c-nearest');
    const game = h.game;
    fillBoardInPlace(game);
    // 底色 2 空格三处（图案 123123 ⇒ 列 1/4 底色 2）：距锚 (3,3) 分别 3 / 1 / 1。
    game.grid.setBead(0, 1, 4);
    expect(game.retrieveBead(0, 1)).toBe(true); // 洞 (0,1) 底色 2，切比雪夫 3
    game.grid.setBead(2, 4, 5);
    expect(game.retrieveBead(2, 4)).toBe(true); // 洞 (2,4) 底色 2，切比雪夫 1（并列行主序胜）
    game.grid.setBead(4, 4, 6);
    expect(game.retrieveBead(4, 4)).toBe(true); // 洞 (4,4) 底色 2，切比雪夫 1（并列负）
    game.grid.setBead(3, 3, 2); // 锚珠色 2（(3,3) 底色 1 ⇒ 错位孤立组）
    const p33 = gridPoint(game, 3, 3);
    game.tapDesign(p33.x, p33.y);
    expect(game.boardSelected).not.toBeNull();
    game.tapDesign(p33.x, p33.y); // 2C 引导腿
    expect(game.snapshot.hintRow).toBe(2);
    expect(game.snapshot.hintCol).toBe(4);
  });

  it('边界：引导超时自动回 -1（DIRECT_FILL_FLASH_MS 到点自清）', () => {
    const h = mkHarness('wxgame.beads.test.sc3-2c-expire');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    expect(game.retrieveBead(0, 0)).toBe(true);
    game.grid.setBead(1, 1, 1);
    const p11 = gridPoint(game, 1, 1);
    game.tapDesign(p11.x, p11.y);
    game.tapDesign(p11.x, p11.y);
    expect(game.snapshot.hintRow).toBe(0);
    h.advance(1.0); // > 900ms
    expect(game.snapshot.hintRow).toBe(-1);
    expect(game.snapshot.hintCol).toBe(-1);
  });
});

describe('WXG-T-1151 · spec §6-4：满槽再点告警闭环（零 tray:stored + progress > 0 + sfx）', () => {
  it('2C 满槽再点 与 2A 面板空白 ⇒ tray:full 各恰 1 次、trayFullAlertProgress > 0、锚保留', () => {
    const h = mkHarness('wxgame.beads.test.sc4-full');
    const game = h.game;
    fillBoardInPlace(game);
    for (let i = 0; i < game.tray.capacity; i++) {
      expect(game.giveTrayBead(1 + (i % 5))).toBeGreaterThanOrEqual(0);
    }
    expect(game.tray.freeCount).toBe(0);
    game.grid.setBead(0, 0, 4);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.boardSelected).not.toBeNull();
    h.emitted.length = 0;
    game.tapDesign(p00.x, p00.y); // 2C 满槽腿
    expect(h.count('tray:full')).toBe(1);
    expect(h.count('tray:stored')).toBe(0);
    h.advance(0.05);
    expect(game.snapshot.trayFullAlertProgress).toBeGreaterThan(0);
    expect(game.boardSelected).not.toBeNull(); // 锚保留可续点
    h.emitted.length = 0;
    const blank = trayBlankPoint(game);
    game.tapDesign(blank.x, blank.y); // 2A 满槽腿
    expect(h.count('tray:full')).toBe(1);
    expect(h.count('tray:stored')).toBe(0);
    h.advance(0.05);
    expect(game.snapshot.trayFullAlertProgress).toBeGreaterThan(0);
  });

  it('边界：告警 500ms 到点自回 0（TRAY_FULL_ALERT_MS）', () => {
    const h = mkHarness('wxgame.beads.test.sc4-full-expire');
    const game = h.game;
    fillBoardInPlace(game);
    for (let i = 0; i < game.tray.capacity; i++) game.giveTrayBead(1);
    game.grid.setBead(0, 0, 4);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    game.tapDesign(p00.x, p00.y);
    h.advance(0.05);
    expect(game.snapshot.trayFullAlertProgress).toBeGreaterThan(0);
    h.advance(0.6);
    expect(game.snapshot.trayFullAlertProgress).toBe(0);
  });

  it('边界：部分收纳后再点 ⇒ 首击收 1 颗余 2 留锚、二击满槽告警零 tray:stored [T-Fix-03]', () => {
    const h = mkHarness('wxgame.beads.test.sc4-partial');
    const game = h.game;
    fillBoardInPlace(game);
    // 3 颗同色错位组（(0,0)(0,1)(0,2) 横连，珠色 4）；托盘只留 1 空槽。
    game.grid.setBead(0, 0, 4);
    game.grid.setBead(0, 1, 4);
    game.grid.setBead(0, 2, 4);
    for (let i = 0; i < game.tray.capacity - 1; i++) {
      expect(game.giveTrayBead(1)).toBeGreaterThanOrEqual(0);
    }
    expect(game.tray.freeCount).toBe(1);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.boardSelected).not.toBeNull();
    h.emitted.length = 0;
    game.tapDesign(p00.x, p00.y); // 2C 首击：0 空格 + 1 空槽 ⇒ 部分收纳
    expect(h.count('tray:stored'), '首击收进 1 颗').toBe(1);
    expect(game.boardSelected, '余 2 颗仍留锚').not.toBeNull();
    expect(game.tray.freeCount).toBe(0);
    h.emitted.length = 0;
    const anchor = game.boardSelected!;
    const pHead = gridPoint(game, anchor.row, anchor.col);
    game.tapDesign(pHead.x, pHead.y); // 二击（新头珠）：满槽 ⇒ 告警腿
    expect(h.count('tray:full'), '二击恰 1 次 tray:full').toBe(1);
    expect(h.count('tray:stored'), '告警腿零入槽').toBe(0);
    h.advance(0.05);
    expect(game.snapshot.trayFullAlertProgress).toBeGreaterThan(0);
    expect(game.boardSelected).not.toBeNull(); // 锚保留可续点
  });
});

describe('WXG-T-1151 · spec §6-5：DEC-2 Path A 四级决策树', () => {
  it('树①：恰 1 个托盘色可直填 ⇒ 软选该色首槽', () => {
    const h = mkHarness('wxgame.beads.test.sc5-a1');
    const game = h.game;
    const { slotPlace } = fixtureA1(game);
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const pHole = gridPoint(game, 0, 0);
    game.tapDesign(pHole.x, pHole.y); // 落 1 色入 (0,0) ⇒ 清锚挂起
    expect(game.tray.selectedSlot).toBe(-1);
    // 落子后托盘可能归拢（insertGrouped 语义）⇒ 期望槽按当下事实取。
    const wantSlot = game.snapshot.traySlots.findIndex((s) => s.state !== 'free' && s.colorIdx === 2);
    h.advance(1.5); // 覆盖飞行 + 色带（WAVE_MS 800）让位重试腿
    expect(game.tray.selectedSlot).toBe(wantSlot); // 唯一交集色 2 的首槽
  });

  it('树②：多色可直填 ⇒ 距刚落子最近空格所属色首槽（并列行主序）', () => {
    const h = mkHarness('wxgame.beads.test.sc5-a2');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    game.grid.setBead(1, 1, 5);
    game.grid.setBead(2, 2, 6);
    game.grid.setBead(3, 3, 7);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) 底色 1
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) 底色 2
    expect(game.retrieveBead(2, 2)).toBe(true); // 洞 (2,2) 底色 3
    expect(game.retrieveBead(3, 3)).toBe(true); // 洞 (3,3) 底色 1
    const slotPlace = game.giveTrayBead(1);
    game.giveTrayBead(2); // 交集色之一：(1,1) 距 (0,0) 切比雪夫 1（应胜出）
    game.giveTrayBead(3); // 交集色之二：(2,2) 距 (0,0) 切比雪夫 2
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    expect(game.tray.selectedSlot).toBe(-1);
    const wantSlot = game.snapshot.traySlots.findIndex((s) => s.state !== 'free' && s.colorIdx === 2);
    h.advance(1.5);
    expect(game.tray.selectedSlot).toBe(wantSlot); // 最近空格 (1,1) 底色 2 的首槽
  });

  it('树③：托盘全空 + 全盘仅剩 1 组错位 ⇒ 软抬起该组头珠（board 提案）', () => {
    const h = mkHarness('wxgame.beads.test.sc5-a3');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(1, 1, 4);
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) 底色 2
    game.tray.clearSlots([0]); // 清走取回的 4 色珠 ⇒ 托盘全空
    expect(game.grid.cell(0, 0)!.colorIdx).not.toBe(5);
    game.grid.setBead(0, 0, 5); // 全盘唯一错位组（孤立单珠）
    const slot = game.giveTrayBead(2);
    expect(game.selectTraySlot(slot)).toBe(true);
    const pHole = gridPoint(game, 1, 1);
    game.tapDesign(pHole.x, pHole.y);
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(1.5);
    expect(game.boardSelected).not.toBeNull();
    expect(game.boardSelected!.row).toBe(0);
    expect(game.boardSelected!.col).toBe(0);
  });

  it('树③ 负例：唯一残组完全在视口外 ⇒ 不软选（visibleBounds 门）[T-Fix-03]', () => {
    const h = mkHarness('wxgame.beads.test.sc5-a3-offscreen');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(1, 1, 4);
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) 底色 2
    game.tray.clearSlots([0]); // 清走取回的 4 色珠 ⇒ 托盘全空
    game.grid.setBead(0, 0, 5); // 全盘唯一错位组在第 0 行
    const slot = game.giveTrayBead(2);
    expect(game.selectTraySlot(slot)).toBe(true);
    const pHole = gridPoint(game, 1, 1);
    game.tapDesign(pHole.x, pHole.y); // 落 2 色清锚 ⇒ 挂起 Path A（树③ 候选 = (0,0)）
    expect(game.tray.selectedSlot).toBe(-1);
    // 相机下移视口（恒等档 6×5 盘 top=919 ⇒ offsetY=+300 把行 0 珠心推到 1204 > 带上沿 1120，
    // 行 3–4 仍可见满足「至少 4 格」语义）；读写私有相机 + 重算布局 = pinIdentityCamera 先例。
    const cam = (game as unknown as { _board: { camera: { offsetY: number } } })._board.camera;
    cam.offsetY = 300;
    (game as unknown as { _recomputeLayout(): void })._recomputeLayout();
    h.advance(1.5);
    expect(game.boardSelected, '残组全在屏外 ⇒ 树③ 软提示不得触发').toBeNull();
    expect(game.tray.selectedSlot).toBe(-1);
  });

  it('让位门：colorWave 激活期推进 180ms+ 不软选，光带结束后放行 [T-Fix-03]', () => {
    const h = mkHarness('wxgame.beads.test.sc5-wave-gate');
    const game = h.game;
    const { slotPlace } = fixtureA1(game);
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const pHole = gridPoint(game, 0, 0);
    game.tapDesign(pHole.x, pHole.y); // 落 1 色 ⇒ 色 1 全盘齐备起光带（pulse 档 800ms）+ 挂起 Path A
    const wantSlot = game.snapshot.traySlots.findIndex((s) => s.state !== 'free' && s.colorIdx === 2);
    expect(wantSlot).toBeGreaterThanOrEqual(0);
    h.advance(0.4); // 180ms 到点 + 飞行已收尾，但光带（≈1.0s 窗）在播 ⇒ 让位保持挂起
    expect(game.snapshot.colorWaveProgress > 0, '光带在播').toBe(true);
    expect(game.tray.selectedSlot, '光带期 ⛔ 不得闪切抢焦点').toBe(-1);
    expect(game.boardSelected).toBeNull();
    h.advance(1.2); // 光带收尾 ⇒ 重试腿放行
    expect(game.tray.selectedSlot).toBe(wantSlot);
  });

  it('负例：树④ 无确定下家 ⇒ 保持 none（托盘非空但交集空 + 多组错位）', () => {
    const h = mkHarness('wxgame.beads.test.sc5-a4');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    game.grid.setBead(1, 1, 5);
    game.grid.setBead(2, 2, 6);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) 底色 1
    const slotPlace = game.giveTrayBead(1);
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    h.advance(1.0);
    // 落子后：无空格（交集空）+ 托盘持 4 色 ⇒ 树①② 空；托盘非空 ⇒ 树③ 空 ⇒ 树④
    expect(game.tray.selectedSlot).toBe(-1);
    expect(game.boardSelected).toBeNull();
  });
});

describe('WXG-T-1151 · spec §6-6：DEC-2 Path B 取回露洞黄金连招', () => {
  it('取回清锚 + 新露底色在托盘 ⇒ 收尾瞬间软预选该色首槽', () => {
    const h = mkHarness('wxgame.beads.test.sc6-b-golden');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    expect(game.giveTrayBead(1)).toBeGreaterThanOrEqual(0); // 托盘持 (0,0) 露洞底色 1
    expect(game.selectBoardBead(0, 0)).toBe(true);
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(game.boardSelected).toBeNull();
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(1.0);
    expect(game.tray.selectedSlot).toBe(0);
    expect(game.tray.slot(0)!.colorIdx).toBe(1);
  });

  it('负例：新露底色不在托盘 ⇒ 严格保持 none（⛔ 不回落 Path A 树）', () => {
    const h = mkHarness('wxgame.beads.test.sc6-b-miss');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    game.grid.setBead(1, 1, 5);
    expect(game.giveTrayBead(2)).toBeGreaterThanOrEqual(0); // 托盘只持色 2（≠ 露洞底色 1）
    expect(game.selectBoardBead(0, 0)).toBe(true);
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(1.0);
    // 露洞 (0,0) 底色 1 不在托盘（持 4、2）⇒ Path B 严格 null；
    // 树② 若被误用会选到色 2（(1,1) 底色 2 空格在盘）⇒ 本断言即防回落。
    expect(game.tray.selectedSlot).toBe(-1);
    expect(game.boardSelected).toBeNull();
  });
});

describe('WXG-T-1151 · spec §6-7：禁用 / 竞争取消 / 只读计量护栏', () => {
  it('设置关（toggle-smart-auto-select）⇒ 清空锚后不软预选', () => {
    const h = mkHarness('wxgame.beads.test.sc7-off');
    const game = h.game;
    expect(game.smartAutoSelect).toBe(true); // 默认开
    game.applySettingsAction('toggle-smart-auto-select');
    expect(game.smartAutoSelect).toBe(false);
    const { slotPlace } = fixtureA1(game);
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    h.advance(1.0);
    expect(game.tray.selectedSlot).toBe(-1);
    expect(game.boardSelected).toBeNull();
  });

  it('bot 托管 ⇒ 执行门拒绝软预选（挂起已臂但 assist 门拦下）', () => {
    const h = mkHarness('wxgame.beads.test.sc7-bot');
    const game = h.game;
    game.setAssist('bot');
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4);
    expect(game.giveTrayBead(1)).toBeGreaterThanOrEqual(0); // 露洞底色 1 在托盘
    // 公开命令臂 Path B（⛔ 不走 tapDesign：托管中触摸先触发接管吞点击）。
    expect(game.selectBoardBead(0, 0)).toBe(true);
    expect(game.retrieveSelectedGroup()).toBe(true);
    expect(game.tray.selectedSlot).toBe(-1);
    h.advance(1.0);
    expect(game.tray.selectedSlot).toBe(-1); // 执行门 `assist !== 'bot'` 拦下
  });

  it('180ms 窗口内手动换选 ⇒ 立即取消挂起（不漂移）', () => {
    const h = mkHarness('wxgame.beads.test.sc7-cancel');
    const game = h.game;
    const { slotPlace, slotNext } = fixtureA1(game);
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y); // 落子 ⇒ 挂起 Path A
    h.advance(0.1); // 窗口内
    const other = game.giveTrayBead(3); // 再造一个可选手槽
    expect(game.selectTraySlot(other)).toBe(true); // 手动换选 ⇒ 清挂起
    h.advance(1.0);
    expect(game.tray.selectedSlot).toBe(other); // 不被软选漂移回 slotNext
    void slotNext;
  });

  it('过关（grid.isComplete）⇒ 不软预选', () => {
    const h = mkHarness('wxgame.beads.test.sc7-complete');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 4); // 全盘唯一错位
    const slot = game.giveTrayBead(1); // 落子即过关
    expect(game.selectTraySlot(slot)).toBe(true);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    h.advance(1.0);
    // 过关相位 ⇒ 挂起作废（离开 playing 或 isComplete 门）
    expect(game.tray.selectedSlot).toBe(-1);
  });

  it('成功的自动续选不递增 tapsPlaying / 不新增动作计数', () => {
    const h = mkHarness('wxgame.beads.test.sc7-taps');
    const game = h.game;
    const { slotPlace } = fixtureA1(game);
    expect(game.selectTraySlot(slotPlace)).toBe(true);
    const p00 = gridPoint(game, 0, 0);
    game.tapDesign(p00.x, p00.y);
    const tapsBefore = game.tapsThisLevel;
    const actionsBefore = game.actionsThisLevel;
    const wantSlot = game.snapshot.traySlots.findIndex((s) => s.state !== 'free' && s.colorIdx === 2);
    h.advance(1.5);
    expect(game.tray.selectedSlot).toBe(wantSlot); // 软选确实发生
    expect(game.tapsThisLevel).toBe(tapsBefore); // 软选零触摸
    expect(game.actionsThisLevel).toBe(actionsBefore); // 软选零动作（bot/replay 同口径）
  });
});

describe('WXG-T-1151 · spec §6-8：静态默认帧零漂移 + 旧档回落', () => {
  it('默认帧 trayFullAlertProgress === 0 且 hintRow/hintCol === -1', () => {
    const h = mkHarness('wxgame.beads.test.sc8-default');
    const game = h.game;
    fillBoardInPlace(game);
    expect(game.snapshot.trayFullAlertProgress).toBe(0);
    expect(game.snapshot.hintRow).toBe(-1);
    expect(game.snapshot.hintCol).toBe(-1);
  });

  it('旧档缺 smartAutoSelect 字段 ⇒ 回落 true；SAVE_VERSION 恒 7', () => {
    expect(SAVE_VERSION, 'WXG-T-1186 首通纪念账 bump').toBe(7);
    const legacy = {
      version: SAVE_VERSION,
      starsByLevel: {},
      settleBestByUid: {},
      settings: {
        bgmMuted: false,
        sfxMuted: false,
        reduceMotion: false,
        largeText: false,
        vibrate: true,
        debugInfo: false,
        debugGuides: false,
        ghostSymbol: false,
        beadStyle: 'facet-4',
        beadSize: 'full',
        skinId: 'warm-paper',
        // ⛔ 不写 smartAutoSelect（模拟旧档缺字段）
      },
      onboarded: true,
      lastPlayedLevel: 0,
      maxUnlockedLevel: 0,
    };
    const norm = normalizeBeadsSave(legacy, 1, ['L00090']);
    expect(norm.save.settings.smartAutoSelect).toBe(true);
    expect(norm.save.version).toBe(SAVE_VERSION);
  });

  it('旧档 smartAutoSelect=false ⇒ 如实读回 false（逐字段降级不误伤显式关）', () => {
    const legacy = {
      version: SAVE_VERSION,
      starsByLevel: {},
      settleBestByUid: {},
      settings: { smartAutoSelect: false },
      onboarded: true,
      lastPlayedLevel: 0,
      maxUnlockedLevel: 0,
    };
    const norm = normalizeBeadsSave(legacy, 1, ['L00090']);
    expect(norm.save.settings.smartAutoSelect).toBe(false);
  });
});
