/**
 * `[WXG-T-1205 · beads-flow-hint-core]` 心流提示核心全场景验收（spec §6 Scenario 1–7）。
 *
 * 夹具口径：`simpleTestLevel()` = 6×5 图案 `123123`（底色恒 ∈ {1,2,3}，base 只随**列**变：
 * col 0/3 → 1、col 1/4 → 2、col 2/5 → 3）；干扰珠一律用 4–10。例外 = 候选色珠源：
 * `judgeRetrieve` 拒绝在位珠 ⇒ retrieve **错位的目标色珠**可同时得托盘珠 + 造洞（Scenario 1/2）。
 * 落子腿纪律：被落色的托盘组须恰好清空（残余锚仍在 ⇒ `_runSmartSelect` 让位门拦下，
 * beads-game.ts:2012），且留 ≥1 同底色洞防「齐备光带」。放大态判据需要
 * `zoom > fitZoom + PANORAMA_SHOW_DELTA`，而 6 列小盘 `computeFitZoom` 恒 = `CAMERA_ZOOM_MAX`
 * ⇒ 屏外/聚焦用例改用 20 列宽盘夹具（fit ≈ 0.7 < 1.5）。
 *
 * 智能续选触发时机 = 180ms 延迟 + 飞行/光带让位重试 ⇒ 各用例用**有界轮询**（240 帧 = 4s）
 * 等待 `locatePulse` / 锚出现，不写字面等待秒数。
 */
import { describe, expect, it } from 'vitest';
import {
  AUDIO_CLIP_UI_TAP,
  IDLE_HINT_DELAY_MS,
  IDLE_HINT_ENDGAME_DELAY_MS,
  LOCATE_FIRST_SELECT_MS,
  LOCATE_SELECTED_REPEAT_MS,
  TRAY_COLS,
  trayLayout,
  trayPreviewFits,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { pickActiveLocateTarget, pickBestNextHint, type LocateTarget } from '../src/systems/idle-hint.js';
import { BeadGrid } from '../src/entities/grid.js';
import { Tray } from '../src/entities/tray.js';
import { gridLayoutFor, type GridLayout } from '../src/config/tuning.js';
import type { BeadsGame } from '../src/game/beads-game.js';

/** 恒等相机档之外需要直写相机/私有时钟的现场（先例 = `idle-hint.test.ts::IdleInternals`）。 */
interface GameInternals {
  _board: {
    camera: { zoom: number; offsetX: number; offsetY: number };
    setZoom(zoom: number): void;
    focusCell(row: number, col: number): boolean;
    _focusActive: boolean;
  };
  _recomputeLayout(): void;
}

function internalsOf(game: BeadsGame): GameInternals {
  return game as unknown as GameInternals;
}

function mkHarness(saveKey: string): Harness {
  return createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
}

/** 20 列宽盘：`computeFitZoom` ≈ 0.7 < 1.5 ⇒ 恒等/1.5 倍率都构成「放大态」。 */
const WIDE_PATTERN = Array.from({ length: 5 }, () =>
  Array.from({ length: 20 }, (_, c) => String((c % 3) + 1)).join(''),
);

function mkWideHarness(saveKey: string): Harness {
  return createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ id: 91, cols: 20, rows: 5, pattern: WIDE_PATTERN })],
    saveKey: `wxgame.beads.test.${saveKey}`,
  });
}

function mkRecordingHarness(saveKey: string): { h: Harness; commands: string[] } {
  const commands: string[] = [];
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel()],
    saveKey,
    onCommandApplied: (type) => {
      commands.push(type);
    },
  });
  return { h, commands };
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

/** 托盘槽 `slot` 的触摸中心点（与 `smart-cadence.test.ts` 同源）。 */
function traySlotPoint(game: BeadsGame, slot: number): { x: number; y: number } {
  const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
  const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
  const lay = trayLayout(rows, game.tuning.width);
  return { x: lay.slotCenterX(slot % TRAY_COLS), y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)) };
}

/** 托盘中某色的首槽；无 ⇒ -1。 */
function firstTraySlotOfColor(game: BeadsGame, color: number): number {
  return game.snapshot.traySlots.findIndex((s) => s.state !== 'free' && s.colorIdx === color);
}

/** 有界轮询：逐帧推进直至 `cond` 为真（4s 上界，覆盖飞行/光带让位重试链）。 */
function advanceUntil(h: Harness, cond: () => boolean): boolean {
  for (let i = 0; i < 240; i++) {
    h.advance(1 / 60);
    if (cond()) return true;
  }
  return cond();
}

// ────────────────────────────── Scenario 1: 智能续选优先腾槽与盘内瀑布直填连招

describe('WXG-T-1205 · spec §6-1：智能续选腾槽优先 + 盘内直填连招', () => {
  it('① 多色交集 ⇒ 可清空整组者胜（B：2 颗 2 洞可清空 > D：3 颗 1 洞），并挂 locatePulse 指向 B 色空洞', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc1-a');
    const game = h.game;
    fillBoardInPlace(game);
    // 落子腿 P = 色 1：托盘恰 1 颗 + 盘面 2 个 base1 空洞（填 1 留 1，防色 1 齐备起光带）
    // ⇒ 落子即清锚（执行门 beads-game.ts:2012：同色残余锚仍在 ⇒ 软预选让位，既有语义）。
    game.grid.setBead(0, 3, 2);
    expect(game.retrieveBead(0, 3)).toBe(true); // 洞 (0,3) base1；托盘 + 色 2（B 组珠源）
    game.grid.setBead(3, 3, 2);
    expect(game.retrieveBead(3, 3)).toBe(true); // 洞 (3,3) base1；托盘 + 色 2
    game.giveTrayBead(1);
    // B = 色 2：托盘 2 颗 + 盘面 2 个 base2 空洞（可清空整组）
    game.grid.setBead(1, 1, 5);
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) base2
    game.grid.setBead(1, 4, 5);
    expect(game.retrieveBead(1, 4)).toBe(true); // 洞 (1,4) base2
    // D = 色 3：托盘 3 颗 + 盘面仅 1 个 base3 空洞（不可清空整组）。
    game.grid.setBead(2, 2, 9);
    expect(game.retrieveBead(2, 2)).toBe(true); // 洞 (2,2) base3；托盘 + bead9（干扰珠）
    game.giveTrayBead(3);
    game.giveTrayBead(3);
    game.giveTrayBead(3);

    const slotA = firstTraySlotOfColor(game, 1);
    expect(game.selectTraySlot(slotA)).toBe(true);
    expect(game.tapGridCell(0, 3)).toBe(true); // 落 1 色清锚 ⇒ 挂起 Path A
    const tapsBefore = game.tapsThisLevel;
    const actionsBefore = game.actionsThisLevel;

    expect(advanceUntil(h, () => game.snapshot.locatePulseRow >= 0)).toBe(true);
    h.advance(1 / 60); // 挂起当帧 stepPresentation 未推进 ⇒ 再推一帧让 progress > 0
    const snap = game.snapshot;
    expect(snap.locatePulseProgress).toBeGreaterThan(0);
    expect(snap.locatePulseColorIdx).toBe(2);
    // B 色空洞 (1,1)/(1,4) 距带中心并列 ⇒ 行主序首格 (1,1) 胜（严格 `<`，K-055 同源纪律）。
    expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([1, 1]);
    expect(game.tray.selectedSlot).toBe(firstTraySlotOfColor(game, 2));
    expect(game.tapsThisLevel).toBe(tapsBefore); // 软选零触摸
    expect(game.actionsThisLevel).toBe(actionsBefore); // 软选零动作
  });

  it('② 托盘无可落位色 + 盘内有同色洞错位珠 ⇒ 软选距刚落子格最近的视口内错位珠（零录制命令）', () => {
    const { h, commands } = mkRecordingHarness('wxgame.beads.test.fh-sc1-b');
    const game = h.game;
    fillBoardInPlace(game);
    // C = 色 2 的错位珠两颗：距参照点 (2,2) 分别切比雪夫 2 / 3 ⇒ (0,0) 最近。
    game.grid.setBead(0, 0, 2); // bead2 压 base1
    game.grid.setBead(4, 5, 2); // bead2 压 base3（col5）
    // 空洞：base2（供 C 直填）+ base3 两处（落子腿用一处、另一处防色 3 齐备起光带）。
    game.grid.setBead(1, 1, 6);
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) base2；托盘 + bead6
    game.grid.setBead(2, 2, 7);
    expect(game.retrieveBead(2, 2)).toBe(true); // 洞 (2,2) base3；托盘 + bead7
    game.grid.setBead(3, 5, 8);
    expect(game.retrieveBead(3, 5)).toBe(true); // 洞 (3,5) base3；托盘 + bead8
    const slotP = game.giveTrayBead(3);
    expect(game.selectTraySlot(slotP)).toBe(true);
    expect(game.tapGridCell(2, 2)).toBe(true); // 落 3 色清锚；托盘余 [6,7,8] 均无可落位色
    const tapsBefore = game.tapsThisLevel;
    const commandsBefore = commands.length;

    expect(advanceUntil(h, () => game.boardSelected !== null)).toBe(true);
    expect([game.boardSelected!.row, game.boardSelected!.col]).toEqual([0, 0]); // 最近错位珠
    const snap = game.snapshot;
    expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([0, 0]);
    expect(snap.locatePulseColorIdx).toBe(2);
    expect(game.tapsThisLevel).toBe(tapsBefore);
    // 盘内直填连招不进录制命令（软选零上报；placement 的 tapGridCell 之外无新增）。
    expect(commands.slice(commandsBefore)).toEqual([]);
  });
});

// ────────────────────────────── Scenario 2: 濒满槽腾位择优

describe('WXG-T-1205 · spec §6-2：托盘濒满（freeCount ≤ 2）⇒ 优先可腾空槽最多者', () => {
  it('freeCount = 2 时，E（4 颗 4 洞，腾 4 槽）胜 D（1 颗，腾 1 槽）', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc2');
    const game = h.game;
    fillBoardInPlace(game);
    // E = 色 2：托盘 4 颗（retrieve 错位 bead2 即得珠）+ 盘面 4 个 base2 空洞 ⇒ 腾 4 槽。
    // 珠源洞 = 4 个 base1（col0），freed(色 1) = min(洞 4, 珠 1) = 1 仍成立。
    for (const [r, c] of [[0, 0], [1, 0], [2, 0], [3, 0]] as const) {
      game.grid.setBead(r, c, 2);
      expect(game.retrieveBead(r, c)).toBe(true); // 洞 (r,0) base1；托盘 + 色 2
    }
    // D = 色 1：托盘 1 颗（retrieve 错位 bead1 即得珠）；洞 (0,1) base2 并入 E 的洞集。
    game.grid.setBead(0, 1, 1);
    expect(game.retrieveBead(0, 1)).toBe(true); // 洞 (0,1) base2；托盘 + 色 1
    // E 的 base2 洞补足 4 个。
    for (const [r, c] of [[1, 4], [2, 1], [3, 4]] as const) {
      game.grid.setBead(r, c, 5);
      expect(game.retrieveBead(r, c)).toBe(true); // 洞 base2；托盘 + bead5（无洞 ⇒ 干扰珠）
    }
    // 落子腿 P = 色 3：托盘恰 1 颗 + base3 空洞 ×2（填 1 留 1，防色 3 齐备起光带）⇒ 落子即清锚。
    game.grid.setBead(0, 2, 9);
    expect(game.retrieveBead(0, 2)).toBe(true); // 洞 (0,2) base3
    game.grid.setBead(0, 5, 9);
    expect(game.retrieveBead(0, 5)).toBe(true); // 洞 (0,5) base3
    game.giveTrayBead(3);
    expect(game.tray.freeCount).toBe(1); // 12 − 11 = 1
    const slotP = firstTraySlotOfColor(game, 3);
    expect(game.selectTraySlot(slotP)).toBe(true);
    expect(game.tapGridCell(0, 2)).toBe(true);
    expect(game.tray.freeCount).toBe(2); // ≤ SMART_URGENT_FREE_SLOTS ⇒ 濒满档

    expect(advanceUntil(h, () => game.tray.selectedSlot >= 0)).toBe(true);
    expect(game.tray.selectedSlot).toBe(firstTraySlotOfColor(game, 2)); // 腾 4 槽 > 腾 1 槽
  });
});

// ────────────────────────────── Scenario 3: 托盘已选中槽二次点击雷达定位

describe('WXG-T-1205 · spec §6-3：已选中托盘槽再点 = 雷达定位（低层命令幂等不变）', () => {
  it('盘面有同色空格（带内）⇒ 脉冲指向最近空格，零网格/托盘写入、零计量、播 ui_tap', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc3-a');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) base1
    const slot = game.giveTrayBead(1);
    expect(game.selectTraySlot(slot)).toBe(true);
    game.sprintTracker.onPlaced(); // 仅 combo 窗口内允许再点定位
    const gridBefore = game.grid.misplacedCount;
    const tapsBefore = game.tapsThisLevel;
    const actionsBefore = game.actionsThisLevel;
    const trayBefore = game.snapshot.traySlots.map((s) => `${s.state}:${s.colorIdx}`).join(',');
    h.audio.played.length = 0;

    game.tapDesign(traySlotPoint(game, slot).x, traySlotPoint(game, slot).y); // 4a′ 再点已选中槽
    // `[WXG-T-1359]` 主动寻珠独立三拍：120–780ms 夹心环收拢段才有 progress（150ms 已进入收拢）。
    h.advance(0.15);
    h.services.audio.flush(1 / 60); // harness 不代 flush（先例 = iron-finale/audio-cadence）
    const snap = game.snapshot;
    expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([0, 0]);
    expect(snap.locatePulseColorIdx).toBe(1);
    expect(snap.locatePulseProgress).toBeGreaterThan(0);
    // 零玩法写入 / 零录制（低层 selectTraySlot 未被路由调用）；tapsThisLevel = 物理触摸
    // 计数（input-router 每次点击 +1）⇒ 本次 tapDesign 本身计 1，locate 路由零额外指令。
    expect(game.grid.misplacedCount).toBe(gridBefore);
    expect(game.snapshot.traySlots.map((s) => `${s.state}:${s.colorIdx}`).join(',')).toBe(trayBefore);
    expect(game.tray.selectedSlot).toBe(slot);
    expect(game.tapsThisLevel).toBe(tapsBefore + 1);
    expect(game.actionsThisLevel).toBe(actionsBefore);
    expect(h.audio.played).toContain(AUDIO_CLIP_UI_TAP);
    expect(internalsOf(game)._board._focusActive).toBe(false); // 带内目标不推镜头

    // 对照：低层 selectTraySlot(slot) 保持幂等（同色再点 = 保持选中，不破坏 bot/replay）。
    const selectedEventsBefore = h.count('tray:selected');
    expect(game.selectTraySlot(slot)).toBe(true);
    expect(game.tray.selectedSlot).toBe(slot);
    expect(h.count('tray:selected')).toBe(selectedEventsBefore);
  });

  it('放大态且目标带外 ⇒ 额外触发相机平滑聚焦 focusCell', () => {
    const h = mkWideHarness('wxgame.beads.test.fh-sc3-b');
    const game = h.game;
    const g = internalsOf(game);
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) base1（20 列盘 base 随列循环）
    const slot = game.giveTrayBead(1);
    expect(game.selectTraySlot(slot)).toBe(true);
    game.sprintTracker.onPlaced(); // 仅 combo 窗口内允许再点定位
    g._board.setZoom(1.5); // fit ≈ 0.7 ⇒ 1.5 > fit + PANORAMA_SHOW_DELTA = 放大态
    g._board.camera.offsetY = 400; // 行 0 珠心推出 PUZZLE_BAND（判例 = smart-cadence 树③负例）
    g._recomputeLayout();
    h.audio.played.length = 0;

    game.tapDesign(traySlotPoint(game, slot).x, traySlotPoint(game, slot).y);
    h.services.audio.flush(1 / 60); // harness 不代 flush（先例 = iron-finale/audio-cadence）
    expect(g._board._focusActive).toBe(true); // focusCell 补间在途
    const snap = game.snapshot;
    expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([0, 0]);
    expect(h.audio.played).toContain(AUDIO_CLIP_UI_TAP);
    h.advance(0.35); // OFFSCREEN_TARGET_MS = 240ms 补间收尾
    expect(g._board.camera.offsetY).toBeLessThan(400); // 相机已向目标平滑移动
  });

  it('盘面 0 空格有挡路豆 ⇒ 静默不触发脉冲，零写入、不播 ui_tap', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc3-c');
    const game = h.game;
    fillBoardInPlace(game); // 全盘在位 ⇒ 0 空格
    game.grid.setBead(0, 3, 5); // 挡路豆：bead5 压 base1（col3）= 选中色底格被异色珠占据
    const slot = game.giveTrayBead(1);
    expect(game.selectTraySlot(slot)).toBe(true);
    const tapsBefore = game.tapsThisLevel;
    h.audio.played.length = 0;

    const p = traySlotPoint(game, slot);
    game.tapDesign(p.x, p.y);
    h.advance(0.15);
    h.services.audio.flush(1 / 60);
    const snap = game.snapshot;
    expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([-1, -1]);
    expect(snap.locatePulseColorIdx).toBe(0);
    expect(game.grid.misplacedCount).toBe(1); // 挡路豆原样（零写入）
    expect(game.tapsThisLevel).toBe(tapsBefore + 1); // 物理触摸 +1，locate 零额外指令
    expect(h.audio.played).not.toContain(AUDIO_CLIP_UI_TAP);
  });

  it('非 combo 期（streak=0）再点已选托盘槽 ⇒ 静默不触发脉冲与移镜头', () => {
    const h = mkWideHarness('wxgame.beads.test.fh-sc3-no-combo');
    const game = h.game;
    const g = internalsOf(game);
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true);
    const slot = game.giveTrayBead(1);
    expect(game.selectTraySlot(slot)).toBe(true);
    expect(game.sprintTracker.streak).toBe(0);
    g._board.setZoom(1.5);
    g._board.camera.offsetY = 400;
    g._recomputeLayout();
    h.audio.played.length = 0;

    const p = traySlotPoint(game, slot);
    game.tapDesign(p.x, p.y);
    h.advance(0.15);
    h.services.audio.flush(1 / 60);
    const snap = game.snapshot;
    expect([snap.locatePulseRow, snap.locatePulseCol]).toEqual([-1, -1]);
    expect(g._board._focusActive).toBe(false);
    expect(h.audio.played).not.toContain(AUDIO_CLIP_UI_TAP);
  });
});

// ────────────────────────────── Scenario 4: 选中态 4.5s 防卡壳兜底（不反复骚扰）

describe('WXG-T-1424 · D2=C / spec §6-4：选中态 2s 首拍 + 3s 重复定位脉冲', () => {
  it('托盘选中色静止 2s ⇒ 首拍脉冲；之后每 3s 重复；换选后重新计时', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc4');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) base1
    game.grid.setBead(1, 1, 6);
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) base2
    const s1 = game.giveTrayBead(1);
    const s2 = game.giveTrayBead(2);
    expect(game.selectTraySlot(s1)).toBe(true);
    const camBefore = { ...internalsOf(game)._board.camera };

    h.advance(LOCATE_FIRST_SELECT_MS / 1000 - 0.1);
    expect(game.snapshot.locatePulseRow).toBe(-1); // 未达 2s 首拍
    h.advance(0.3); // 越过 2s 首拍
    expect([game.snapshot.locatePulseRow, game.snapshot.locatePulseCol]).toEqual([0, 0]);
    expect(game.snapshot.locatePulseProgress).toBeGreaterThan(0);
    expect(h.audio.played).not.toContain(AUDIO_CLIP_UI_TAP); // 不发声
    expect(internalsOf(game)._board.camera.offsetY).toBe(camBefore.offsetY); // 不推镜头

    h.advance(0.8); // [WXG-T-1349] 收拢 700ms 后接 1200ms 驻留 ⇒ 读数钳 1 坐标保持
    expect(game.snapshot.locatePulseRow).toBe(0);
    expect(game.snapshot.locatePulseProgress).toBe(1);
    expect(game.snapshot.locateHoldProgress).toBeGreaterThan(0);
    h.advance(1.5); // 驻留到点自然归零（总计 1900ms）
    expect(game.snapshot.locatePulseRow).toBe(-1);
    expect(game.snapshot.locateHoldProgress).toBe(0);
    const repeatS = LOCATE_SELECTED_REPEAT_MS / 1000;
    h.advance(repeatS - 2.4); // 静止未到 3s 重复档（首拍 2.0s 起算，重复点 5.0s）
    expect(game.snapshot.locatePulseRow).toBe(-1);
    h.advance(0.3); // 越过 5.0s ⇒ D2=C 重复档再次触发
    expect([game.snapshot.locatePulseRow, game.snapshot.locatePulseCol]).toEqual([0, 0]);
    h.advance(2.0); // 收拢 + 驻留到点归零
    expect(game.snapshot.locatePulseRow).toBe(-1);

    expect(game.selectTraySlot(s2)).toBe(true); // 换选 ⇒ 重新计时
    h.advance(LOCATE_FIRST_SELECT_MS / 1000 + 0.2);
    expect([game.snapshot.locatePulseRow, game.snapshot.locatePulseCol]).toEqual([1, 1]);
  });

  it('盘面选中色静止 2s ⇒ 脉冲指向最近同色空格', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc4-board');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) base1
    game.grid.setBead(3, 2, 1); // 错位珠色 1 压 base3（col2）⇒ 可被 5a 选中
    expect(game.selectBoardBead(3, 2)).toBe(true);
    h.advance(LOCATE_FIRST_SELECT_MS / 1000 + 0.2);
    expect([game.snapshot.locatePulseRow, game.snapshot.locatePulseCol]).toEqual([0, 0]);
    expect(game.snapshot.locatePulseColorIdx).toBe(1);
  });

  it('[T-Fix-02] 同色部分落子（残余锚保持）⇒ 选中停顿重新计时 2s 且能再次触发脉冲', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc4-fix02');
    const game = h.game;
    fillBoardInPlace(game);
    // base1 洞 ×2（相邻 ⇒ 批落 BFS 可达，落 2 颗、托盘余 1 颗 = 部分落子）+
    // base1 挡路豆 ×1（既防色 1 齐备起光带，又作第二次脉冲的命中目标）。
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true); // 洞 (0,0) base1
    game.grid.setBead(1, 0, 6);
    expect(game.retrieveBead(1, 0)).toBe(true); // 洞 (1,0) base1
    game.grid.setBead(0, 3, 7); // bead7 压 base1（col3）：挡路豆，不被取回
    game.giveTrayBead(1);
    game.giveTrayBead(1);
    game.giveTrayBead(1);
    expect(game.selectTraySlot(firstTraySlotOfColor(game, 1))).toBe(true);

    // 第一轮：静止 2s ⇒ 脉冲指向 (1,0)（两个 base1 洞中距带中心最近者：
    // 行 0 位于带顶、行 1 更靠带中心；取回飞行冻结 ~0.2s ⇒ 墙钟多给 0.4s）。
    h.advance(LOCATE_FIRST_SELECT_MS / 1000 + 0.4);
    expect([game.snapshot.locatePulseRow, game.snapshot.locatePulseCol]).toEqual([1, 0]);
    // [WXG-T-1349] 收拢 700ms 后接 1200ms 驻留 ⇒ 读数钳 1 坐标保持，驻留到点才归零。
    h.advance(0.8);
    expect(game.snapshot.locatePulseRow).toBe(1);
    expect(game.snapshot.locatePulseProgress).toBe(1);
    expect(game.snapshot.locateHoldProgress).toBeGreaterThan(0);
    h.advance(1.5);
    expect(game.snapshot.locatePulseRow).toBe(-1);

    // 部分落子：批填 2 颗（(0,0) + BFS 最近 (3,0)），托盘余 1 颗色 1 ⇒ 锚与键保持。
    expect(game.tapGridCell(0, 0)).toBe(true);
    expect(game.tray.selectedSlot).toBe(firstTraySlotOfColor(game, 1)); // 残余锚仍在
    expect(game.grid.misplacedCount).toBe(1); // 只剩挡路豆 bead7（base1 未齐备 ⇒ 无光带）

    // [T-Fix-02] 落子复位计时 ⇒ 推进 1.6s 不提前触发；越过 2s 首拍后再次触发新脉冲。
    h.advance(1.6);
    expect(game.snapshot.locatePulseRow).toBe(-1); // 未提前（旧实现此处已被 fired 旗永久压制）
    // 越过首拍等待（批落 2 颗飞行冻结 ~0.3s ⇒ 轮询窗口按 LOCATE_FIRST_SELECT_MS 给足余量）；脉冲 700ms 自清
    // ⇒ 逐帧捕获触发窗口，不能用一次大步进后断言（会错过自清后的静默帧）。
    let refired = false;
    const maxFrames = Math.ceil((LOCATE_FIRST_SELECT_MS / 1000) * 60) + 120;
    for (let i = 0; i < maxFrames && !refired; i++) {
      h.advance(1 / 60);
      refired = game.snapshot.locatePulseRow >= 0;
    }
    expect(refired).toBe(true);
    expect([game.snapshot.locatePulseRow, game.snapshot.locatePulseCol]).toEqual([0, 3]);
    expect(game.snapshot.locatePulseColorIdx).toBe(1); // 0 空格 ⇒ 指向挡路豆 bead7
  });
});

// ────────────────────────────── Scenario 5: 残局 ≤ 6 颗错位珠加速（非罚时档）

describe('WXG-T-1205 · spec §6-5：残局首轮 3.5s 加速 vs [WXG-T-1349] 废 20s 退避', () => {
  it('全盘未归位 ≤6 ⇒ 首轮 3.5s 即亮环；点空不再锁死 ⇒ 下一轮残局加速仍生效', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc5');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 2); // 错位珠色 2 压 base1（col0）
    game.grid.setBead(1, 1, 9);
    expect(game.retrieveBead(1, 1)).toBe(true); // 洞 (1,1) base2（档③ 色 2 可直填）
    expect(game.grid.misplacedCount).toBe(1);

    h.advance(IDLE_HINT_ENDGAME_DELAY_MS / 1000 - 0.1);
    expect(game.snapshot.idleHintCount).toBe(0); // 3.4s 未到
    h.advance(0.3);
    expect(game.snapshot.idleHintCount).toBeGreaterThan(0); // 3.5s 即亮（远小于 10s）

    // 点空（未选中）⇒ `[WXG-T-1349 · spec §3.6]` 废 20s 退避：下一轮不再改档，
    // 全盘未归位（盘面 1 错位 + 托盘 1 持豆）≤ 6 ⇒ 残局加速仍生效。
    const empty = gridPoint(game, 1, 1);
    game.tapDesign(empty.x, empty.y);
    h.advance(1 / 60);
    expect(game.snapshot.idleHintCount).toBe(0);
    h.advance(IDLE_HINT_ENDGAME_DELAY_MS / 1000 - 0.2);
    expect(game.snapshot.idleHintCount).toBe(0); // 3.3s 未到
    h.advance(0.3);
    expect(game.snapshot.idleHintCount).toBeGreaterThan(0); // 3.5s 即亮（旧口径此处要等 20s）
  });

  it('全盘未归位 > 6 颗 ⇒ 仍走默认首轮档（不享 3.5s 加速）', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc5-wide');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 2);
    game.grid.setBead(1, 1, 9);
    expect(game.retrieveBead(1, 1)).toBe(true);
    // 垫 6 颗「隐形」错位珠（珠色 5..10 无同色洞 ⇒ 档③不可见；底色 1/3 不在错位珠色
    // 位图 ⇒ 档②不可见），把全盘未归位推到 7 错位 + 1 持豆 = 8 > 6 ⇒ 退出残局档。
    game.grid.setBead(1, 0, 5);
    game.grid.setBead(1, 3, 6);
    game.grid.setBead(2, 2, 7);
    game.grid.setBead(2, 5, 8);
    game.grid.setBead(3, 0, 9);
    game.grid.setBead(3, 3, 10);
    expect(game.grid.misplacedCount).toBe(7);

    h.advance(IDLE_HINT_DELAY_MS / 1000 - 0.1);
    expect(game.snapshot.idleHintCount).toBe(0); // 未到默认档（非残局档不享 3.5s）
    h.advance(0.3);
    expect(game.snapshot.idleHintCount).toBeGreaterThan(0); // 默认档到点亮环
  });
});

// ────────────────────────────── Scenario 6: 放大态选中色 0 空格 ⇒ 箭头指向挡路豆

describe('WXG-T-1205 · spec §6-6：放大态选中色 0 空格 ⇒ 屏外箭头指向最近挡路豆', () => {
  it('全部挡路豆带外 ⇒ 箭头亮（色 = 选中色）；点击箭头平滑居中；挡路豆回带 ⇒ 箭头灭', () => {
    const h = mkWideHarness('wxgame.beads.test.fh-sc6');
    const game = h.game;
    const g = internalsOf(game);
    fillBoardInPlace(game); // 0 空格
    game.grid.setBead(0, 3, 5); // 挡路豆：bead5 压 base1（col3，宽盘 base 随列循环）
    game.grid.setBead(0, 6, 6); // 第二颗挡路豆（col6 → base1）
    const slot = game.giveTrayBead(1);
    expect(game.selectTraySlot(slot)).toBe(true);
    g._board.setZoom(1.5);
    g._board.camera.offsetY = 400; // 行 0 全部挡路豆出带
    g._recomputeLayout();
    h.advance(1 / 60);

    const snap = game.snapshot;
    expect(snap.offscreenArrowVisible).toBe(true);
    expect(snap.offscreenArrowColorIdx).toBe(1); // 颜色用 selected
    const arrowX = snap.offscreenArrowX;
    const arrowY = snap.offscreenArrowY;
    game.tapDesign(arrowX, arrowY); // 点击箭头 ⇒ focusCell 平滑居中最近挡路豆
    expect(g._board._focusActive).toBe(true);
    h.advance(0.35);
    expect(g._board.camera.offsetY).toBeLessThan(400);

    g._board.camera.offsetY = 0; // 挡路豆回带 ⇒ 箭头隐藏
    g._recomputeLayout();
    h.advance(1 / 60);
    expect(game.snapshot.offscreenArrowVisible).toBe(false);
  });
});

// ────────────────────────────── Scenario 7: 边界 / 空状态 / 越界色号与快照分片守卫

describe('WXG-T-1205 · spec §6-7：边界 / 空状态 / 越界与守卫', () => {
  const BAND_CX = 375;
  const BAND_CY = 700;
  const layoutStub = ({ colCenterX: (c: number) => 100 + c * 32, rowCenterY: (r: number) => 700 - r * 32 }) as unknown as GridLayout;

  function newOut(): LocateTarget {
    return { kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 };
  }

  it('pickActiveLocateTarget：色号 0/31/-1 ⇒ 写无效值返 false；空盘 ⇒ false', () => {
    const grid = new BeadGrid(['..']); // 全 void ⇒ 无候选
    const tray = new Tray(6);
    for (const bad of [0, 31, -1]) {
      const out = newOut();
      expect(pickActiveLocateTarget(grid, tray, bad, BAND_CX, BAND_CY, layoutStub, out)).toBe(false);
      expect(out).toEqual({ kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 });
    }
    const out = newOut();
    expect(pickActiveLocateTarget(grid, tray, 1, BAND_CX, BAND_CY, layoutStub, out)).toBe(false);
    expect(out).toEqual({ kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 });
  });

  it('pickBestNextHint：①托盘可放 → avoid 能跳则跳（跳后无解复用）→ ②盘面直填 → ③闭环挖洞（仅 freeCount>0）', () => {
    // ① 托盘可放优先。
    const g1 = new BeadGrid(['12']);
    g1.fill(0, 0, 2); // bead2 压 base1；洞 (0,1) base2
    const tray1 = new Tray(6);
    tray1.insertGrouped(2);
    const out1 = newOut();
    expect(pickBestNextHint(g1, tray1, 0, out1)).toBe(true);
    expect(out1).toEqual({ kind: 'tray', row: -1, col: -1, slot: 0, colorIdx: 2 });
    // avoid 能跳则跳：全盘唯一候选色被避开 ⇒ 第二趟放行（复用）。
    const outAvoid = newOut();
    expect(pickBestNextHint(g1, tray1, 1 << 2, outAvoid)).toBe(true);
    expect(outAvoid).toEqual({ kind: 'tray', row: -1, col: -1, slot: 0, colorIdx: 2 });
    // ② 盘面直填：托盘无可放色 ⇒ 洞色错位珠。
    const g2 = new BeadGrid(['12']);
    g2.fill(0, 0, 2);
    const out2 = newOut();
    expect(pickBestNextHint(g2, new Tray(6), 0, out2)).toBe(true);
    expect(out2).toEqual({ kind: 'board', row: 0, col: 0, slot: -1, colorIdx: 2 });
    // ③ 闭环挖洞（`[WXG-T-1349]` 守卫收紧 = [WXG-T-1318] 双色交换环）：bead5/base1 与
    // bead1/base5 成对互落；bead 色无洞 ⇒ 档②不可见；freeCount>0 才进。
    const g3 = new BeadGrid(['15']);
    g3.fill(0, 0, 5); // bead5 压 base1（对方 bead1 正坐 base5 ⇒ 交换环成立）
    g3.fill(0, 1, 1); // bead1 压 base5（同环另一腿）
    const out3 = newOut();
    expect(pickBestNextHint(g3, new Tray(6), 0, out3)).toBe(true);
    expect(out3).toEqual({ kind: 'board', row: 0, col: 0, slot: -1, colorIdx: 5 });
    const fullTray = new Tray(2);
    fullTray.insertGrouped(7);
    fullTray.insertGrouped(8);
    const outNoFree = newOut();
    expect(pickBestNextHint(g3, fullTray, 0, outNoFree)).toBe(false); // freeCount = 0 ⇒ 档③整档跳过
    const out4 = newOut();
    expect(pickBestNextHint(g3, new Tray(6), 0, out4)).toBe(true);
    expect(out4.row).toBe(0); // out 复用：原地覆写
  });

  it('[T-Fix-01] 档② 优先于档③：(0,0) 档③闭环珠不得压过 (1,0) 档②直填珠；无解 ⇒ out 重置', () => {
    // 同盘：行主序靠前的 (0,0) 是档③闭环候选，靠后的 (1,0) 是档②可直填候选
    //（空格 (1,1) base2）⇒ 必选 (1,0)。旧实现档②③同循环早退 ⇒ 倒挂返回 (0,0)。
    const g = new BeadGrid(['12', '12', '53']);
    g.fill(0, 0, 5); // bead5 压 base1：档③候选（(2,0) 的 bead1 正坐 base5 ⇒ 双色交换环）
    g.fill(0, 1, 1); // bead1 压 base2：错位见证（无空 base1 ⇒ 自身不成档②）
    g.fill(1, 0, 2); // bead2 压 base1：档②候选（空格 (1,1) base2）
    g.fill(2, 0, 1); // bead1 压 base5：与 (0,0) 成交换环对腿
    const out = newOut();
    expect(pickBestNextHint(g, new Tray(6), 0, out)).toBe(true); // freeCount 6 > 0
    expect(out).toEqual({ kind: 'board', row: 1, col: 0, slot: -1, colorIdx: 2 });

    // 无解（全盘在位、托盘空）⇒ 返 false 且复用槽被重置 -1/-1/-1/0（旧实现残留旧值）。
    const g2 = new BeadGrid(['12']);
    g2.fill(0, 0);
    g2.fill(0, 1);
    const outDirty: LocateTarget = { kind: 'board', row: 7, col: 8, slot: 3, colorIdx: 9 };
    expect(pickBestNextHint(g2, new Tray(6), 0, outDirty)).toBe(false);
    expect(outDirty).toEqual({ kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 });
  });

  it('focusCell：越界 / 非 PLAYING ⇒ false（零副作用）', () => {
    const h = mkHarness('wxgame.beads.test.fh-sc7-focus');
    const game = h.game;
    const g = internalsOf(game);
    expect(g._board.focusCell(-1, 0)).toBe(false);
    expect(g._board.focusCell(0, 99)).toBe(false);
    expect(g._board.focusCell(0, 0)).toBe(true);
    game.pauseForAssistStop();
    h.advance(1 / 60);
    expect(game.phase).toBe('paused');
    expect(g._board.focusCell(0, 0)).toBe(false);
  });

  it('离开 playing ⇒ locatePulse 自清（row = -1、progress = 0）；默认帧恒 -1/-1/0/0', () => {
    const h0 = mkHarness('wxgame.beads.test.fh-sc7-default');
    const snap0 = h0.game.snapshot;
    expect([snap0.locatePulseRow, snap0.locatePulseCol, snap0.locatePulseColorIdx, snap0.locatePulseProgress])
      .toEqual([-1, -1, 0, 0]);

    const h = mkHarness('wxgame.beads.test.fh-sc7-pause');
    const game = h.game;
    fillBoardInPlace(game);
    game.grid.setBead(0, 0, 5);
    expect(game.retrieveBead(0, 0)).toBe(true);
    const slot = game.giveTrayBead(1);
    expect(game.selectTraySlot(slot)).toBe(true);
    const p = traySlotPoint(game, slot);
    game.tapDesign(p.x, p.y); // 再点已选中槽 ⇒ 脉冲起播
    h.advance(1 / 60);
    expect(game.snapshot.locatePulseRow).toBe(0);
    game.pauseForAssistStop();
    h.advance(1 / 60);
    expect(game.phase).toBe('paused');
    expect(game.snapshot.locatePulseRow).toBe(-1);
    expect(game.snapshot.locatePulseProgress).toBe(0);
  });
});
