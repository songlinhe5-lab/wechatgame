/**
 * S8 崩溃恢复档（D-03 落码轮，WXG-T-059）—— 判据取自
 * `games/beads/design/proposals/in-level-snapshot.md` §6（原标 `[待冻结]`，
 * 2026-09-14 主理人裁定「执行」后去标）。
 *
 * 独立于 S8 常规档用例（提案 §7 明写：不把崩溃档断言塞进 S8 常规用例）。
 * 环境限制（提案 §7 末）：无真机，「杀进程」用「写快照 → 新 harness 读同一 storage」模拟。
 */

import { describe, it, expect } from 'vitest';
import type { Storage } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  CRASH_KEY,
  CrashSnapshotStore,
  decodeFilledBits,
  encodeFilledBits,
  parseCrashSnapshot,
} from '../src/game/crash-snapshot.js';
import { LEVELS } from '../src/config/levels.js';
import { TRAY_BASE_SLOTS } from '../src/config/tuning.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { multiplierForStreak, tierForStreak } from '../src/systems/sprint.js';
import {
  createBeadsHarness,
  firstEmptyCell,
  placeColor,
  simpleTestLevel,
  type Harness,
} from './helpers.js';

const SAVE_KEY = 'wxgame.beads.test.crash.s8';

interface WriteLog {
  key: string;
  kind: 'set' | 'remove';
}

/** 计数 storage：用于断言「S8 常规键写次数」这类事件级事实。 */
function spyStorage(inner: Storage): { storage: Storage; log: WriteLog[] } {
  const log: WriteLog[] = [];
  const storage: Storage = {
    get: (k: string) => inner.get(k),
    set: (k: string, v: string) => {
      log.push({ key: k, kind: 'set' });
      inner.set(k, v);
    },
    remove: (k: string) => {
      log.push({ key: k, kind: 'remove' });
      inner.remove(k);
    },
    keys: () => inner.keys(),
    clear: () => inner.clear(),
  };
  return { storage, log };
}

function newStorage(): Storage {
  return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

function boot(storage: Storage, options: { levels?: ReturnType<typeof simpleTestLevel>[] } = {}): Harness {
  return createBeadsHarness({
    noAssemble: true,
    ...(options.levels ? { levels: options.levels } : {}),
    saveKey: SAVE_KEY,
    storage,
  });
}

/** 暂停面板的「继续」按钮中心——走真实 UI 路径退出 PAUSED。 */
function tapResume(game: Harness['game']): void {
  const button = pausePanelLayout('normal').buttons.find((b) => b.id === 'resume')!;
  game.tapDesign((button.rect.xMin + button.rect.xMax) / 2, (button.rect.yMin + button.rect.yMax) / 2);
}

function crashRaw(storage: Storage): string | null {
  return storage.get(CRASH_KEY);
}

const s8Writes = (log: WriteLog[], kind: 'set' | 'remove' = 'set'): number =>
  log.filter((e) => e.key === SAVE_KEY && e.kind === kind).length;

describe('S8 §8-11 崩溃档：onHide 写入与 S8 隔离', () => {
  // §8-11 PLAYING 中 onPause（模拟 onHide）→ 崩溃键存在且关键字段与内存一致；
  // 随后连续落子 **S8 常规键写次数仍为 0**（联合 S8 §8-9 的「PLAYING 不写档」）。
  it('§8-11 writes the crash key on hide and never touches S8 while placing', () => {
    const inner = newStorage();
    const { storage, log } = spyStorage(inner);
    const harness = boot(storage, { levels: [simpleTestLevel()] });
    const game = harness.game;

    // 放几颗，制造可观测的局内态差异。
    expect(placeColor(game, 1, 0, 0)).toBe(true);
    expect(placeColor(game, 2, 0, 1)).toBe(true);
    harness.advance(12);
    const remainingBefore = game.remaining;

    game.onPause(); // = platform.onHide
    expect(game.phase).toBe('paused');

    const raw = crashRaw(storage);
    expect(raw).not.toBeNull();
    const snapshot = JSON.parse(raw!) as Record<string, unknown>;
    expect(snapshot['version']).toBe(1);
    expect(snapshot['mode']).toBe('normal');
    expect(snapshot['levelIndex']).toBe(game.levelIndex);
    expect(snapshot['remaining']).toBeCloseTo(remainingBefore, 6);
    expect(snapshot['timeTotal']).toBe(300); // simpleTestLevel 的 time

    // 位图：只含可填格，行主序；(0,0) 与 (0,1) 已填 ⇒ 前两位为 '1'。
    const bits = snapshot['gridFilled'] as string;
    expect(bits).toHaveLength(game.grid.fillableTotal);
    expect(bits.slice(0, 2)).toBe('11');
    expect(bits.slice(2)).toMatch(/^0*$/);

    // 托盘与内存一致（两槽已被消费 ⇒ 快照里应为 free）。
    const slots = snapshot['traySlots'] as { colorIdx: number }[];
    expect(slots).toHaveLength(TRAY_BASE_SLOTS); // v1.42：丙档 12→24（WXG-T-203）
    // 逐槽与内存一致 —— 注意 advance(12) 期间供料器已按节律投过珠，不能假设全 free。
    for (let i = 0; i < slots.length; i++) {
      const live = game.tray.slot(i)!;
      expect(slots[i]!.colorIdx, `slot ${i}`).toBe(live.state === 'free' ? 0 : live.colorIdx);
    }

    // 回到 PLAYING 后连续落子：S8 常规键**零写**（仅崩溃键会被 onHide 再写）。
    // [WXG-T-1153 · TODO-FLOW-06] 旧 BD-32「首次落子即写 onboarded」腿已移除，新退场门
    // 自主臂 = 累计 ≥3 组且 ≥6 颗（暂停前已落 2 颗）⇒ 恢复后先落 4 颗把那一笔合法
    // 即写**消耗进基线**，再断言后续连放零增量（守卫语义不变、⛔ 不削弱）。
    tapResume(game);
    expect(game.phase).toBe('playing');
    for (let i = 0; i < 4; i++) {
      placeColor(game, game.grid.requiredColor(1, i), 1, i);
    }
    harness.advance(1 / 60);
    const s8AfterFirstPlace = s8Writes(log);
    for (let i = 4; i < 40; i++) {
      placeColor(game, game.grid.requiredColor(1, i % 6), 1, i % 6); // 命中/未命中都算一次动作
    }
    for (let i = 0; i < 60; i++) harness.advance(1 / 60);
    expect(s8Writes(log)).toBe(s8AfterFirstPlace);
  });

  // §8-12 PAUSED（手动齿轮）后再 onPause → 崩溃键被覆盖写入；onResume 不删不改；
  // 点「继续」前杀进程再 BOOT → 恢复为 PAUSED，remaining 误差 ≤ 1 帧 dt。
  it('§8-12 overwrites the crash key when already paused; onResume is a no-op', () => {
    const inner = newStorage();
    const harness = boot(inner, { levels: [simpleTestLevel()] });
    const game = harness.game;
    harness.advance(20);

    // 齿轮 → 手动暂停。
    game.tapDesign(40, 1270);
    expect(game.phase).toBe('paused');
    expect(game.pauseIntent).toBe('manual');
    expect(crashRaw(inner)).toBeNull(); // 手动暂停**不写**快照（提案 §3：只挂 onHide）

    // 手动暂停期间切出 → 仍要写（否则杀进程丢手动暂停局）。
    const remainingBefore = game.remaining;
    game.onPause();
    const first = crashRaw(inner);
    expect(first).not.toBeNull();
    // 快照**如实**记录「当时为何暂停」= manual（提案 §2：D-04 助手字段）；
    // 归一为 system 发生在**恢复**时（§4），见下方 BOOT 断言。
    expect((JSON.parse(first!) as { pauseIntent: string }).pauseIntent).toBe('manual');

    // onResume（回前台）不删不改。
    game.onResume();
    expect(crashRaw(inner)).toBe(first);
    expect(game.phase).toBe('paused');

    // 杀进程 → 新 harness 读同一 storage。
    const relaunch = boot(inner, { levels: [simpleTestLevel()] });
    expect(relaunch.game.phase).toBe('paused');
    expect(relaunch.game.pauseIntent).toBe('system');
    expect(Math.abs(relaunch.game.remaining - remainingBefore)).toBeLessThanOrEqual(1 / 60 + 1e-6);
  });

  // §8-13 损坏 / 长度不符 / 越界 → 进常规新局，S8 字段无损，无异常抛出。
  it('§8-13 degrades every corrupt shape to a normal boot without touching S8', () => {
    const cases: [string, string][] = [
      ['JSON 坏', '{not json'],
      ['非对象', '42'],
      ['version 不符', JSON.stringify({ version: 99 })],
      ['位图长度不符', JSON.stringify({ version: 1, mode: 'normal', levelIndex: 0, gridFilled: '11' })],
      ['levelIndex 越界', JSON.stringify({ version: 1, mode: 'normal', levelIndex: 99, gridFilled: '' })],
    ];

    for (const [label, raw] of cases) {
      const inner = newStorage();
      inner.set(CRASH_KEY, raw);
      // S8 先落一份真实进度，验证「不因快照坏而受损」。
      // ⚠️ `runs` 每次 BOOT **按设计 +1**（不是损坏），故比对时把它排除、单独断言 +1。
      boot(inner, { levels: [simpleTestLevel()] });
      const s8Before = JSON.parse(inner.get(SAVE_KEY)!) as Record<string, unknown>;

      let relaunch!: Harness;
      expect(() => {
        relaunch = boot(inner, { levels: [simpleTestLevel()] });
      }, label).not.toThrow();
      expect(relaunch.game.phase, label).toBe('playing');

      const s8After = JSON.parse(inner.get(SAVE_KEY)!) as Record<string, unknown>;
      expect(s8After['runs'], label).toBe((s8Before['runs'] as number) + 1);
      const { runs: _before, ...restBefore } = s8Before;
      const { runs: _after, ...restAfter } = s8After;
      expect(restAfter, label).toEqual(restBefore);
      expect(crashRaw(inner), label).toBeNull(); // 坏档已被清掉
    }
  });

  // §8-14 过关 / 失败路径结束时崩溃键被删除；再 BOOT 不得恢复已结束的那一局。
  it('§8-14 clears the crash key when the level ends (clear and game-over)', () => {
    // 过关
    const cleared = newStorage();
    const level = simpleTestLevel();
    const h1 = boot(cleared, { levels: [level] });
    h1.game.onPause();
    expect(crashRaw(cleared)).not.toBeNull();
    tapResume(h1.game);
    for (let r = 0; r < level.rows; r++) {
      for (let c = 0; c < level.cols; c++) {
        placeColor(h1.game, h1.game.grid.requiredColor(r, c), r, c);
      }
    }
    expect(h1.game.phase).toBe('level-clear');
    expect(crashRaw(cleared)).toBeNull();
    expect(boot(cleared, { levels: [level] }).game.phase).toBe('playing'); // 不得恢复已结束的那局

    // 失败（倒计时归零）
    const over = newStorage();
    const h2 = boot(over, { levels: [simpleTestLevel()] });
    h2.game.onPause();
    expect(crashRaw(over)).not.toBeNull();
    tapResume(h2.game);
    h2.advance(320);
    expect(h2.game.phase).toBe('game-over');
    expect(crashRaw(over)).toBeNull();
  });

  // §8-15 sprint：恢复后 streak / windowRemaining / stageIndex / score 与 hide 前一致；
  // PAUSED 期间连击窗口继续冻结。
  it('§8-15 restores the sprint runtime state faithfully', () => {
    const inner = newStorage();
    const harness = boot(inner, { levels: [simpleTestLevel()] });
    const game = harness.game;
    game.startSprint();
    expect(game.mode).toBe('sprint');
    // v2.0（WXG-T-136）：供料关停 ⇒ 托盘珠由夹具直接投放（giveTrayBead 死路径），
    // 连续命中凑 ≥2 次（streak ≥ 2 才有 ×2 tier）；落子直接喂，无供料依赖。
    let placed = 0;
    for (let i = 0; i < 4 && placed < 2; i++) {
      const cell = firstEmptyCell(game)!;
      if (placeColor(game, game.grid.requiredColor(cell.row, cell.col), cell.row, cell.col)) {
        placed += 1;
      }
    }
    expect(placed).toBeGreaterThanOrEqual(2);
    expect(game.sprintTracker.streak).toBe(placed);
    harness.advance(1.5);

    const before = {
      streak: game.sprintTracker.streak,
      score: game.sprintTracker.score,
      stageIndex: game.sprintTracker.stageIndex,
      bestStreak: game.sprintTracker.bestStreak,
      window: game.sprintTracker.windowRemaining,
      remaining: game.remaining,
    };
    // WXG-T-067：最高连击随快照往返（`ux-spec §3.5` 左列的展示量；提案 §4 例外：缺省 ⇒ 0）。
    expect(before.bestStreak).toBeGreaterThanOrEqual(2);
    game.onPause();
    const relaunch = boot(inner, { levels: [simpleTestLevel()] });
    const restored = relaunch.game;
    expect(restored.phase).toBe('paused');
    expect(restored.mode).toBe('sprint');
    expect(restored.sprintTracker.streak).toBe(before.streak);
    expect(restored.sprintTracker.score).toBe(before.score);
    expect(restored.sprintTracker.stageIndex).toBe(before.stageIndex);
    expect(restored.sprintTracker.bestStreak).toBe(before.bestStreak);
    // 口径：恢复**不信任**快照里的 multiplier/tier，而是由 streak **重算**（提案 §2）。
    // 故这里用同一个纯函数独立复核，而不是复述档位表（[2,4,7] → ×2/×3/×5）。
    expect(restored.sprintTracker.multiplier).toBe(multiplierForStreak(before.streak));
    expect(restored.sprintTracker.tier).toBe(tierForStreak(before.streak));
    expect(restored.sprintTracker.windowRemaining).toBeCloseTo(before.window, 6);
    expect(restored.remaining).toBeCloseTo(before.remaining, 6);

    // PAUSED 期间窗口冻结。
    relaunch.advance(5);
    expect(restored.sprintTracker.windowRemaining).toBeCloseTo(before.window, 6);
  });

  // D-03 普通关往返（CrashSnapshotIO.apply 普通关分支）：棋盘逐格、关卡索引、剩余时间须一致。
  it('round-trips a normal-mode level: grid cells, levelIndex and remaining time', () => {
    const inner = newStorage();
    const harness = boot(inner, { levels: [simpleTestLevel()] });
    const game = harness.game;
    let placed = 0;
    for (let i = 0; i < 4 && placed < 2; i++) {
      const cell = firstEmptyCell(game)!;
      if (placeColor(game, game.grid.requiredColor(cell.row, cell.col), cell.row, cell.col)) {
        placed += 1;
      }
    }
    expect(placed).toBeGreaterThanOrEqual(1);
    harness.advance(1.5);
    const cellStates = (g: typeof game): string[] => {
      const out: string[] = [];
      for (let r = 0; r < g.grid.rows; r++) {
        for (let c = 0; c < g.grid.cols; c++) out.push(g.grid.cell(r, c)?.state ?? '-');
      }
      return out;
    };
    const before = { cells: cellStates(game), levelIndex: game.levelIndex, remaining: game.remaining };
    game.onPause();

    const relaunch = boot(inner, { levels: [simpleTestLevel()] });
    const restored = relaunch.game;
    expect(restored.phase).toBe('paused');
    expect(restored.mode).toBe('normal');
    expect(restored.levelIndex).toBe(before.levelIndex);
    expect(cellStates(restored)).toEqual(before.cells);
    expect(restored.remaining).toBeCloseTo(before.remaining, 6);
  });

  // **WXG-T-246 回归**：多关卡表（真实 LEVELS）+ BOOT 装配关 ≠ 快照崩前关。
  // 现码 BOOT 流程：`bootLevel(save, lastPlayedIndex)` 算目标关 → _setupLevel(target) →
  // `crashIO.restore()` 内部 `apply()` 再按 `snapshot.levelIndex` 重装配。
  // 这是 DETAIL §三条候选「跨关索引错位」的现码覆盖（旧代码曾按 `levelIndex + 1` 顶到下一关）。
  it('WXG-T-246 boot path restores correct level when boot target ≠ crash snapshot levelIndex', () => {
    const inner = newStorage();
    // 用真实多关卡表（10 关 2 章），不用 simpleTestLevel
    const harness = boot(inner, { levels: [...LEVELS] });
    const game = harness.game;

    // BOOT 首次：runs=0 → bootLevel=1 → _setupLevel(0) 装配 L1
    expect(game.levelIndex).toBe(0);
    expect(game.phase).toBe('playing');

    // goToLevel(6)：跳 L7，但不写档 → lastPlayedIndex 保持 0
    game.goToLevel(6);
    expect(game.levelIndex).toBe(6);
    expect(game.phase).toBe('playing');

    // 放 2 颗 → 制造局内态差异
    let placed = 0;
    for (let i = 0; i < 4 && placed < 2; i++) {
      const cell = firstEmptyCell(game)!;
      if (placeColor(game, game.grid.requiredColor(cell.row, cell.col), cell.row, cell.col)) {
        placed += 1;
      }
    }
    expect(placed).toBeGreaterThanOrEqual(2);

    const cellStates = (g: typeof game): string[] => {
      const out: string[] = [];
      for (let r = 0; r < g.grid.rows; r++) {
        for (let c = 0; c < g.grid.cols; c++) out.push(g.grid.cell(r, c)?.state ?? '-');
      }
      return out;
    };
    const before = {
      levelIndex: game.levelIndex, // 6
      cells: cellStates(game),
      remaining: game.remaining,
    };

    // 写快照（crashIO.write → snapshot.levelIndex = 6）
    game.onPause();
    expect(game.phase).toBe('paused');

    // 验证快照里 levelIndex 是 6（不是 BOOT 初始的 0）
    const raw = crashRaw(inner);
    expect(raw).not.toBeNull();
    const snapshot = JSON.parse(raw!) as Record<string, unknown>;
    expect(snapshot['levelIndex']).toBe(6); // ← 关键

    // 新 harness 同 storage BOOT：
    //   runs > 0 → bootLevel(save, lastPlayedIndex=0) = 1 → _setupLevel(0) 装配 L1
    //   然后 crashIO.restore() 读快照里的 levelIndex=6 → apply() 重装配 L7 → 位图盖回
    const relaunch = boot(inner, { levels: [...LEVELS] });
    const restored = relaunch.game;

    // 断言：恢复后 levelIndex = 6（快照里的值），cells 一致，phase = paused
    expect(restored.levelIndex, 'levelIndex 应回到崩前关 (T-246 候选①)').toBe(before.levelIndex);
    expect(restored.phase).toBe('paused');
    expect(cellStates(restored), 'cells 应与崩前一致').toEqual(before.cells);
    expect(restored.remaining, 'remaining 应与崩前一致').toBeCloseTo(before.remaining, 6);
  });

  // **[WXG-T-1204]** 生产装配（`noAssemble=false`）恢复保真：初盘满盘错位局面下，
  // 位图 `'0'` 格必须真清（旧码只补不清 ⇒ 恢复盘恒回初盘）、托盘珠必须逐槽还原
  // （旧码漏还原循环 ⇒ 恢复后托盘恒空）。既有 round-trip 用例全走 `noAssemble`
  // 夹具（空盘 ⇒ 补填可行）⇒ 生产路径从未被覆盖，本例补上。
  it('WXG-T-1204 restores faithfully from an assembled (production) board, tray included', () => {
    const inner = newStorage();
    const h = createBeadsHarness({
      seed: 'crash-assembled',
      levels: [simpleTestLevel()],
      saveKey: SAVE_KEY,
      storage: inner,
    }); // ⚠️ 不传 noAssemble ⇒ 生产语义：初盘满盘错位
    const game = h.game;
    expect(game.grid.misplacedCount).toBeGreaterThanOrEqual(2); // defaultSwaps 一对 ⇒ 初盘有错位珠
    expect(game.grid.filledCount).toBe(game.grid.fillableTotal); // 初盘满盘

    // 取回一颗错位珠（board→tray），制造「盘不满 + 托盘有珠」的中局态。
    let target: { row: number; col: number } | null = null;
    for (let r = 0; r < game.grid.rows && !target; r++) {
      for (let c = 0; c < game.grid.cols && !target; c++) {
        if (game.grid.isMisplaced(r, c)) target = { row: r, col: c };
      }
    }
    expect(target).not.toBeNull();
    expect(game.retrieveBead(target!.row, target!.col)).toBe(true);

    const cellsOf = (g: typeof game): string[] => {
      const out: string[] = [];
      for (let r = 0; r < g.grid.rows; r++) {
        for (let c = 0; c < g.grid.cols; c++) out.push(g.grid.cell(r, c)?.state ?? '-');
      }
      return out;
    };
    const trayOf = (g: typeof game): number[] => {
      const out: number[] = [];
      for (let i = 0; i < g.tray.capacity; i++) {
        const s = g.tray.slot(i)!;
        out.push(s.state === 'free' ? 0 : s.colorIdx);
      }
      return out;
    };
    const before = {
      filled: game.grid.filledCount,
      misplaced: game.grid.misplacedCount,
      cells: cellsOf(game),
      tray: trayOf(game),
    };
    expect(before.tray.some((v) => v > 0)).toBe(true); // 托盘确有珠

    game.onPause();
    expect(crashRaw(inner)).not.toBeNull();

    // 杀进程 → 新 harness 同 storage BOOT（同样生产装配语义）。
    const relaunch = createBeadsHarness({
      seed: 'crash-assembled-2',
      levels: [simpleTestLevel()],
      saveKey: SAVE_KEY,
      storage: inner,
    });
    const restored = relaunch.game;
    expect(restored.phase).toBe('paused');
    expect(restored.grid.filledCount, 'filled 忠实').toBe(before.filled);
    expect(restored.grid.misplacedCount, 'misplaced 忠实').toBe(before.misplaced);
    expect(cellsOf(restored), '逐格状态忠实').toEqual(before.cells);
    expect(trayOf(restored), '托盘逐槽忠实').toEqual(before.tray);
    expect(restored.grid.filledCount + restored.tray.holdingCount).toBe(restored.grid.fillableTotal);
    expect(restored.checkBeadConservation('恢复后体检')).toBe(true);
  });

  // §8-16 道具次数：缺省字段不导致丢快照；越界按字段钳制而不丢整份。
  // WXG-T-060（S6 落码）起上限也可钳：`POWERUP_FREE_USES` 常量已可用 ⇒ 钳到 [0, 1]。
  it('§8-16 treats powerupUses as an optional, field-clamped document', () => {
    const base = {
      version: 1,
      mode: 'normal',
      levelIndex: 0,
      gridFilled: '0'.repeat(30),
      traySlots: Array.from({ length: TRAY_BASE_SLOTS }, () => ({ colorIdx: 0 })),
      trayExpanded: false,
      traySelected: -1,
      remaining: 120,
      timeTotal: 300,
      spawnAcc: 1,
      spawnInterval: 4,
      spawnFullReported: false,
    };
    const ctx = { levelCount: 1, fillableCountFor: () => 30 };

    const missing = parseCrashSnapshot(base, ctx);
    expect(missing.snapshot).not.toBeNull();
    expect(missing.snapshot!.powerupUses).toEqual({ windowRestore: 0, randomRestore: 0, trayRestore: 0 });

    const clamped = parseCrashSnapshot(
      { ...base, powerupUses: { windowRestore: -3, randomRestore: 2.5, trayRestore: 7 } },
      ctx,
    );
    // 上限 = POWERUP_FREE_USES = 1（§3.6；同值由 powerups.test.ts 的常量镜像断言守卫）。
    expect(clamped.snapshot?.powerupUses).toEqual({ windowRestore: 0, randomRestore: 0, trayRestore: 1 });
  });

  // 提案 §2 的两项增补字段（T-057 冻结规则的必要载体）：缺省 0，且会被真正持久化。
  it('carries reviveCount / reviveBonusSec, which guard REVIVE_MAX_PER_LEVEL', () => {
    const ctx = { levelCount: 1, fillableCountFor: () => 30 };
    const missing = parseCrashSnapshot({ version: 1, mode: 'normal', levelIndex: 0, gridFilled: '0'.repeat(30), traySlots: Array.from({ length: TRAY_BASE_SLOTS }, () => ({ colorIdx: 0 })), trayExpanded: false, remaining: 10, timeTotal: 300, spawnAcc: 0, spawnInterval: 4 }, ctx);
    expect(missing.snapshot?.reviveCount).toBe(0);
    expect(missing.snapshot?.reviveBonusSec).toBe(0);

    const inner = newStorage();
    const harness = boot(inner, { levels: [simpleTestLevel()] });
    harness.game.onPause();
    const raw = JSON.parse(crashRaw(inner)!) as Record<string, unknown>;
    expect(raw['reviveCount']).toBe(0);
    expect(raw['reviveBonusSec']).toBe(0);
  });
});

describe('崩溃档纯函数（位图与存储）', () => {
  it('round-trips the fillable-cell bitmap and rejects wrong shapes', () => {
    const bits = [true, false, true, true];
    expect(encodeFilledBits(bits)).toBe('1011');
    expect(decodeFilledBits('1011', 4)).toEqual(bits);
    expect(decodeFilledBits('1011', 5)).toBeNull(); // 长度不符
    expect(decodeFilledBits('10x1', 4)).toBeNull(); // 非法字符
    expect(decodeFilledBits(42, 4)).toBeNull(); // 非字符串
  });

  it('never throws from the store, and clears an unparseable document', () => {
    const inner = newStorage();
    inner.set(CRASH_KEY, '{oops');
    const store = new CrashSnapshotStore(inner);
    expect(() => store.read({ levelCount: 0, fillableCountFor: () => 0 })).not.toThrow();
    expect(store.read({ levelCount: 0, fillableCountFor: () => 0 })).toBeNull();
    expect(inner.get(CRASH_KEY)).toBeNull();
    expect(store.write).toBeTypeOf('function');
  });
});
