/**
 * WXG-T-1373 · Wave B2a — `board-tap-router.ts::tryDirectFill` 点击热路径零分配
 *
 * 覆盖：
 *  - 完整直填（单格 / 多格 BFS）：落格、消费序、清锚、`armSmartSelect`、守恒核验；
 *  - 部分直填留锚 + 连续第二次部分直填：`anchorRow/Col` 不变、头珠前移、复用缓冲
 *    无别名污染（`_aliveBuf` 与 `_remainOrderBuf` 独立）、`order` 数组引用复用；
 *  - 边界 / 异常：空 `order`、全失活清锚、错色空格不消费、无锚直返 null；
 *  - 源码静态门：`tryDirectFill` 函数体内不含 `.filter(` / `.slice(`。
 *
 * 夹具直接构造真实 `BeadGrid` + `Tray` + 最小 `BoardTapRouterHost`（按契约实现全部成员），
 * 经公开入口 `routeGridEmpty` 进入 `tryDirectFill`（托盘无选中槽）。
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BeadGrid } from '../src/entities/grid.js';
import { Tray } from '../src/entities/tray.js';
import {
  BoardTapRouter,
  type BoardAnchor,
  type BoardTapRouterHost,
} from '../src/game/beads-game/board-tap-router.js';
import type { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';

interface HostLog {
  consumed: number;
  conservation: string[];
  completed: { placedCount: number; lastRow?: number; lastCol?: number; pushedFlight?: boolean }[];
  smartSelect: { path: number; row: number; col: number; color: number }[];
  placed: { row: number; col: number; colorIdx: number }[];
  wrong: { row: number; col: number }[];
  wrongTaps: number;
  blindTaps: number;
  countActionCalls: number;
  reportCommands: number;
  setBoardCalls: (BoardAnchor | null)[];
}

function makeHost(grid: BeadGrid, anchor: BoardAnchor | null) {
  const tray = new Tray();
  const log: HostLog = {
    consumed: 0,
    conservation: [],
    completed: [],
    smartSelect: [],
    placed: [],
    wrong: [],
    wrongTaps: 0,
    blindTaps: 0,
    countActionCalls: 0,
    reportCommands: 0,
    setBoardCalls: [],
  };
  const fx = {
    armWrong(row: number, col: number) {
      log.wrong.push({ row, col });
    },
    beginPlaceBatch() {},
    pushGroupLand() {},
    pushBoardToBoard() {
      return false;
    },
  } as unknown as FeedbackFx;
  let selected: BoardAnchor | null = anchor;
  const host: BoardTapRouterHost = {
    grid,
    tray,
    get boardSelected() {
      return selected;
    },
    setBoardSelected(next: BoardAnchor | null) {
      selected = next;
      log.setBoardCalls.push(next);
    },
    fx,
    mode: 'normal',
    emit(type, payload) {
      if (type === 'bead:placed') {
        log.placed.push(payload as unknown as { row: number; col: number; colorIdx: number });
      }
    },
    checkConservation(op: string) {
      log.conservation.push(op);
    },
    completeStage() {},
    requestLevelClear() {},
    countAction(ok: boolean) {
      log.countActionCalls++;
      return ok;
    },
    reportCommand() {
      log.reportCommands++;
    },
    placeSelected() {
      return false;
    },
    selectTraySlot() {
      return false;
    },
    selectBoardBead() {
      return false;
    },
    retrieveSelectedGroup() {
      return false;
    },
    locateSelectedTrayTarget() {},
    markConsumed() {
      log.consumed++;
    },
    armDenied() {},
    armSmartSelect(path: number, row: number, col: number, color: number) {
      log.smartSelect.push({ path, row, col, color });
    },
    hasEmptyOfColor() {
      return false;
    },
    armDirectFillHintForColor() {},
    triggerTrayFullAlert() {},
    noteWrongTap() {
      log.wrongTaps++;
    },
    noteBlindTap() {
      log.blindTaps++;
    },
    cancelSelectionOnVoid() {
      return false;
    },
    onDirectFillCompleted(placedCount: number, lastRow?: number, lastCol?: number, pushedFlight?: boolean) {
      log.completed.push({ placedCount, lastRow, lastCol, pushedFlight });
    },
  };
  const router = new BoardTapRouter(host);
  return { host, router, log, grid, tray };
}

function gridWithBeads(pattern: readonly string[], beads: readonly [number, number, number][]): BeadGrid {
  const grid = new BeadGrid(pattern);
  for (const [row, col, beadColorIdx] of beads) {
    expect(grid.fill(row, col, beadColorIdx), `预置错位珠 (${row},${col}) 色 ${beadColorIdx}`).toBe(true);
  }
  return grid;
}

function anchorOf(color: number, order: { row: number; col: number }[], anchorRow: number, anchorCol: number): BoardAnchor {
  const head = order[0];
  return {
    row: head ? head.row : anchorRow,
    col: head ? head.col : anchorCol,
    anchorRow,
    anchorCol,
    color,
    order,
  };
}

describe('WXG-T-1373 · tryDirectFill 完整直填（单格 / 多格 BFS）', () => {
  it('单格完整直填 ⇒ 落格、消费序、清锚、armSmartSelect', () => {
    // (1,0) 底色 2，预置错位珠色 1；唯一同色空格 (0,1) 底色 1。
    const grid = gridWithBeads(['21', '21'], [[1, 0, 1]]);
    const anchor = anchorOf(1, [{ row: 1, col: 0 }], 1, 0);
    const { router, host, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 1)).toBe(true);

    expect(grid.cell(0, 1)).toMatchObject({ state: 'filled', beadColorIdx: 1, colorIdx: 1 });
    expect(grid.cell(1, 0)?.state).toBe('empty');
    expect(log.placed).toEqual([{ row: 0, col: 1, colorIdx: 1 }]);
    expect(log.consumed).toBe(1);
    expect(log.conservation).toEqual(['盘内直填 directFill']);
    expect(log.completed).toEqual([{ placedCount: 1, lastRow: 0, lastCol: 1, pushedFlight: false }]);
    expect(log.smartSelect).toEqual([{ path: 1, row: 0, col: 1, color: -1 }]);
    expect(host.boardSelected).toBeNull();
    expect(log.countActionCalls).toBe(1);
    expect(log.reportCommands).toBe(1);
  });

  it('多格 BFS 完整直填 ⇒ 按消费序同序配对、整片落格后清锚', () => {
    // 被点格 (1,1) 底色 1；8 向 BFS 行主序先收 (0,1) 再收 (1,0)（上限 = 珠数 3 ⇒ 共 3 格）；
    // (1,2) 同色空格未被 BFS 选中（超出本批珠数）。
    const grid = gridWithBeads(
      ['212', '111', '222'],
      [
        [2, 0, 1],
        [2, 1, 1],
        [2, 2, 1],
      ],
    );
    const order = [
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
    ];
    const anchor = anchorOf(1, order, 2, 0);
    const { router, host, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(1, 1)).toBe(true);

    expect(log.placed).toEqual([
      { row: 1, col: 1, colorIdx: 1 },
      { row: 0, col: 1, colorIdx: 1 },
      { row: 1, col: 0, colorIdx: 1 },
    ]);
    for (const [r, c] of [
      [1, 1],
      [0, 1],
      [1, 0],
    ] as const) {
      expect(grid.cell(r, c)).toMatchObject({ state: 'filled', beadColorIdx: 1, colorIdx: 1 });
    }
    expect(grid.cell(1, 2)?.state).toBe('empty'); // 超出本批珠数的同色空格保持空
    for (const [r, c] of [
      [2, 0],
      [2, 1],
      [2, 2],
    ] as const) {
      expect(grid.cell(r, c)?.state).toBe('empty');
    }
    expect(log.consumed).toBe(1);
    expect(log.conservation).toEqual(['盘内直填 directFill']);
    expect(log.completed).toEqual([{ placedCount: 3, lastRow: 1, lastCol: 0, pushedFlight: false }]);
    expect(log.smartSelect).toEqual([{ path: 1, row: 1, col: 0, color: -1 }]);
    expect(host.boardSelected).toBeNull();
  });
});

describe('WXG-T-1373 · 部分直填留锚与连续第二次部分直填（别名安全）', () => {
  it('连续两次部分直填 ⇒ anchorRow/Col 恒定、头珠前移、复用 order 引用、无别名污染', () => {
    // 底色：色 1 连通空格 A = {(0,0),(0,1)}（size 2），孤立空格 B = {(2,3)}（size 1）。
    // 预置 6 颗色 1 错位珠（底色均 2）：(1,0..3) 与 (2,0..1)。
    const grid = gridWithBeads(
      ['1122', '2222', '2221'],
      [
        [1, 0, 1],
        [1, 1, 1],
        [1, 2, 1],
        [1, 3, 1],
        [2, 0, 1],
        [2, 1, 1],
      ],
    );
    const order = [
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 1, col: 2 },
      { row: 1, col: 3 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
    ];
    const anchor = anchorOf(1, order, 1, 0);
    const { router, host, log } = makeHost(grid, anchor);

    // 首次部分直填：A 区 2 格 ⇒ 消费前 2 颗，余 4 颗留锚。
    expect(router.routeGridEmpty(0, 0)).toBe(true);
    expect(log.placed).toEqual([
      { row: 0, col: 0, colorIdx: 1 },
      { row: 0, col: 1, colorIdx: 1 },
    ]);
    expect(host.boardSelected).not.toBeNull();
    expect(host.boardSelected).toMatchObject({
      row: 1,
      col: 2,
      anchorRow: 1,
      anchorCol: 0,
      color: 1,
    });
    expect(host.boardSelected!.order).toEqual([
      { row: 1, col: 2 },
      { row: 1, col: 3 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
    ]);
    const orderRef = host.boardSelected!.order;
    const anchorRef = host.boardSelected;
    expect(log.smartSelect).toEqual([]);
    expect(log.completed).toEqual([{ placedCount: 2, lastRow: 0, lastCol: 1, pushedFlight: false }]);

    // 复用缓冲为独立数组实例（防连续部分直填别名覆盖）。
    const slots = router as unknown as { _aliveBuf: unknown; _remainOrderBuf: unknown; _nextAnchor: BoardAnchor };
    expect(slots._aliveBuf).not.toBe(slots._remainOrderBuf);
    expect(slots._nextAnchor.order).toBe(slots._remainOrderBuf);

    // 连续第二次部分直填：B 区 1 格 ⇒ 消费余序首颗，仍留锚。
    expect(router.routeGridEmpty(2, 3)).toBe(true);
    expect(log.placed).toEqual([
      { row: 0, col: 0, colorIdx: 1 },
      { row: 0, col: 1, colorIdx: 1 },
      { row: 2, col: 3, colorIdx: 1 },
    ]);
    expect(grid.cell(2, 3)).toMatchObject({ state: 'filled', beadColorIdx: 1, colorIdx: 1 });
    // 已消费源珠清空、未消费头珠仍在盘（无重复消费 / 无坐标丢失）。
    expect(grid.cell(1, 0)?.state).toBe('empty');
    expect(grid.cell(1, 1)?.state).toBe('empty');
    expect(grid.cell(1, 2)?.state).toBe('empty');
    expect(grid.cell(1, 3)).toMatchObject({ state: 'filled', beadColorIdx: 1 });
    expect(grid.cell(2, 0)).toMatchObject({ state: 'filled', beadColorIdx: 1 });
    expect(grid.cell(2, 1)).toMatchObject({ state: 'filled', beadColorIdx: 1 });

    expect(host.boardSelected).toBe(anchorRef);
    expect(host.boardSelected).toMatchObject({
      row: 1,
      col: 3,
      anchorRow: 1,
      anchorCol: 0,
      color: 1,
    });
    expect(host.boardSelected!.order).toBe(orderRef);
    expect(host.boardSelected!.order).toEqual([
      { row: 1, col: 3 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
    ]);
    expect(log.consumed).toBe(2);
    expect(log.smartSelect).toEqual([]);
    expect(log.completed).toEqual([
      { placedCount: 2, lastRow: 0, lastCol: 1, pushedFlight: false },
      { placedCount: 1, lastRow: 2, lastCol: 3, pushedFlight: false },
    ]);
  });
});

describe('WXG-T-1373 · 边界 / 空状态 / 异常', () => {
  it('全部失活 ⇒ 清锚、不消费、走无锚分支返回 false', () => {
    const grid = new BeadGrid(['11']);
    const anchor = anchorOf(1, [{ row: 0, col: 0 }], 0, 0);
    const { router, host, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 1)).toBe(false);

    expect(host.boardSelected).toBeNull();
    expect(log.consumed).toBe(0);
    expect(log.countActionCalls).toBe(0);
    expect(log.reportCommands).toBe(0);
    expect(log.blindTaps).toBe(1);
    expect(grid.cell(0, 1)?.state).toBe('empty');
  });

  it('空 order ⇒ 清锚、不消费', () => {
    const grid = new BeadGrid(['11']);
    const anchor = anchorOf(1, [], 0, 0);
    const { router, host, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 0)).toBe(false);

    expect(host.boardSelected).toBeNull();
    expect(log.consumed).toBe(0);
    expect(log.countActionCalls).toBe(0);
    expect(log.blindTaps).toBe(1);
  });

  it('错色空格 ⇒ 不消费、不调用 markConsumed、保留锚并走错色提示', () => {
    // (1,0) 底色 2 预置色 1 错位珠（锚存活）；(0,1) 底色 2 ≠ 锚色 1。
    const grid = gridWithBeads(['12', '22'], [[1, 0, 1]]);
    const anchor = anchorOf(1, [{ row: 1, col: 0 }], 1, 0);
    const { router, host, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 1)).toBe(false);

    expect(log.consumed).toBe(0);
    expect(log.countActionCalls).toBe(0);
    expect(log.conservation).toEqual([]);
    expect(log.placed).toEqual([]);
    expect(host.boardSelected).toBe(anchor);
    expect(grid.cell(1, 0)).toMatchObject({ state: 'filled', beadColorIdx: 1 });
    expect(log.wrong).toEqual([{ row: 0, col: 1 }]);
    expect(log.wrongTaps).toBe(1);
  });

  it('无锚（boardSelected === null）⇒ 直返 null，不消费', () => {
    const grid = new BeadGrid(['11']);
    const { router, host, log } = makeHost(grid, null);

    expect(router.routeGridEmpty(0, 0)).toBe(false);

    expect(host.boardSelected).toBeNull();
    expect(log.consumed).toBe(0);
    expect(log.countActionCalls).toBe(0);
    expect(log.blindTaps).toBe(1);
  });
});

describe('WXG-T-1373 · 源码静态门', () => {
  function extractMethod(src: string, marker: string): string {
    const start = src.indexOf(marker);
    expect(start, `找到方法标记 ${marker}`).toBeGreaterThanOrEqual(0);
    let depth = 0;
    let inSingle = false;
    let inDouble = false;
    let inTemplate = false;
    let inLineComment = false;
    let inBlockComment = false;
    for (let i = src.indexOf('{', start); i < src.length; i++) {
      const ch = src[i]!;
      const next = src[i + 1];
      if (inLineComment) {
        if (ch === '\n') inLineComment = false;
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inSingle) {
        if (ch === '\\') i++;
        else if (ch === "'") inSingle = false;
        continue;
      }
      if (inDouble) {
        if (ch === '\\') i++;
        else if (ch === '"') inDouble = false;
        continue;
      }
      if (inTemplate) {
        if (ch === '\\') i++;
        else if (ch === '`') inTemplate = false;
        continue;
      }
      if (ch === '/' && next === '/') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === "'") {
        inSingle = true;
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        continue;
      }
      if (ch === '`') {
        inTemplate = true;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return src.slice(start, i + 1);
      }
    }
    throw new Error(`未配对的方法体：${marker}`);
  }

  it('tryDirectFill 函数体内不含 `.filter(` / `.slice(`，且使用独立复用缓冲', () => {
    const src = readFileSync(new URL('../src/game/beads-game/board-tap-router.ts', import.meta.url), 'utf8');
    const body = extractMethod(src, 'private tryDirectFill(');
    expect(body).not.toContain('.filter(');
    expect(body).not.toContain('.slice(');
    expect(body).toContain('this._aliveBuf');
    expect(body).toContain('this._targetsBuf');
    expect(body).toContain('this._remainOrderBuf');
  });

  it('BoardTapRouterHost 声明只读 boardSelected 与 setBoardSelected 写口，且无直接写回残留', () => {
    const src = readFileSync(new URL('../src/game/beads-game/board-tap-router.ts', import.meta.url), 'utf8');
    expect(src).toContain('readonly boardSelected: BoardAnchor | null;');
    expect(src).toContain('setBoardSelected(anchor: BoardAnchor | null): void;');
    expect(src).not.toContain('this._host.boardSelected =');
  });
});

describe('WXG-T-1377 · setBoardSelected 写口', () => {
  it('alive 为空 ⇒ 收到 null', () => {
    const grid = new BeadGrid(['11']);
    const anchor = anchorOf(1, [{ row: 0, col: 0 }], 0, 0);
    const { router, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 1)).toBe(false);
    expect(log.setBoardCalls).toEqual([null]);
  });

  it('完整直填清空锚 ⇒ 收到 null', () => {
    const grid = gridWithBeads(['21', '21'], [[1, 0, 1]]);
    const anchor = anchorOf(1, [{ row: 1, col: 0 }], 1, 0);
    const { router, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 1)).toBe(true);
    expect(log.setBoardCalls).toEqual([null]);
  });

  it('部分消费余锚 ⇒ 收到更新后的 BoardAnchor（next）', () => {
    const grid = gridWithBeads(['1122', '2222', '2221'], [
      [1, 0, 1],
      [1, 1, 1],
      [1, 2, 1],
    ]);
    const order = [
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 1, col: 2 },
    ];
    const anchor = anchorOf(1, order, 1, 0);
    const { router, log } = makeHost(grid, anchor);

    expect(router.routeGridEmpty(0, 0)).toBe(true);
    expect(log.setBoardCalls).toHaveLength(1);
    expect(log.setBoardCalls[0]).toMatchObject({ row: 1, col: 2, anchorRow: 1, anchorCol: 0, color: 1 });
  });
});
