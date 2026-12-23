/**
 * Beads phases, transition table and the render snapshot contract.
 *
 * Six states straight from core-loop §2.1; the sprint mode is a *mode flag on
 * the Game*, so the machine itself has zero sprint branches (score-combo §2.1).
 *
 * The snapshot is the ONLY thing the view layer sees — flat, read-only,
 * rebuilt in place from authoritative state each frame (control-manifest §8).
 *
 * WXG-T-420 T8：字段全集按**归属**登记成五片（对局 / 面板 / 菜单 / 调试 / 特效），
 * 清单与分片类型在 `snapshot-shards.ts`；本文件的 `BeadsSnapshot` 仍是扁平契约（⛔ 不
 * 改运行形状），逐片预分配见 `createSnapshot`，逐片写出见 `beads-game/snapshot-projection.ts`。
 * WXG-T-1375：五分片字段声明与初值工厂迁入 `game/state/{play,panel,menu,debug,fx}.ts`，
 * 本文件瘦身为聚合入口（`BeadsSnapshot` = 五片接口交集，`createSnapshot` = 五片合并）。
 */

import type { SlotState } from '../entities/tray.js';
import type { CellState } from '../entities/grid.js';
import type { BeadsTuning } from '../config/tuning/gameplay-scoring.js';

import { createPlayShard, type PlaySnapshotFields } from './state/play.js';
import { createPanelShard, type PanelSnapshotFields } from './state/panel.js';
import { createMenuShard, type MenuSnapshotFields } from './state/menu.js';
import { createDebugShard, type DebugSnapshotFields } from './state/debug.js';
import { createFxShard, type FxSnapshotFields } from './state/fx.js';

export type {
  PlaySnapshotFields,
  PanelSnapshotFields,
  MenuSnapshotFields,
  DebugSnapshotFields,
  FxSnapshotFields,
};

// #region phase-types-transitions 相位类型与迁移表
export type BeadsPhase = 'boot' | 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish';
export type GameMode = 'normal' | 'sprint' | 'zen' | 'daily';

/**
 * [T-244 十八批 · 用户裁「几种方案都实现出来对比」] **单色齐备提示**的三种候选表达（同一时机、
 * 同一参与集，只换**渲染通道**）：
 *  · `jump`  该色珠逐列**跳一次**（十七批现状；走 `lift`+`scale` ⇒ 与落位动画同通道，靠让位门避开的）
 *  · `pulse` 该色格**亮一档**（单峰 α：格底罩层 + 锁边环，墨 = 本格目标色 `lit`）⇒ **零位移零缩放**
 *  · `lock`  该色进入**常驻锁定态**（环 α 恒亮到本关结束，无任何往复）
 *  · `off`   全关（对照基准）
 * 默认 `pulse`；dev 侧 `?cue=jump|pulse|lock|off` 可切（`BeadsGame.setColorCueMode`）。
 */
export type ColorCueMode = 'jump' | 'pulse' | 'lock' | 'off';

/**
 * Declared legal edges. Anything not listed is impossible by construction:
 * cleared/failed/pause all leave PLAYING; only PLAYING resumes from PAUSED;
 * retry / revive (game-over) and next-level (level-clear) re-enter PLAYING.
 */
export const PHASE_TRANSITIONS: Readonly<Record<BeadsPhase, readonly BeadsPhase[]>> = {
  boot: ['playing'],
  playing: ['paused', 'level-clear', 'game-over'],
  paused: ['playing'],
  'level-clear': ['playing', 'finish'],
  'game-over': ['playing'],
  finish: ['playing', 'level-clear'],
};
// #endregion

// #region snapshot-structs 快照单元结构
/** Mutable per-cell view struct — reused, never retained (hot-path rule). */
export interface SnapshotCell {
  state: CellState;
  /** 底色 — the colour the pattern requires at this cell (0 locked/void). */
  colorIdx: number;
  /**
   * Colour of the bead occupying the cell (v2.0 错位归位; 0 = empty). Differs
   * from `colorIdx` exactly on misplaced cells — E6 renders the bead from
   * this and the socket from `colorIdx`.
   */
  beadColorIdx: number;
  /** `.` cells: outside the pattern shape — render as background. */
  void: boolean;
}

/** Mutable per-slot view struct — reused, never retained. */
export interface SnapshotSlot {
  state: SlotState;
  colorIdx: number;
}
// #endregion

// #region snapshot-contract 快照契约接口
/** Read-only, per-frame view of the world handed to the renderer. */
export interface BeadsSnapshot
  extends PlaySnapshotFields,
    PanelSnapshotFields,
    MenuSnapshotFields,
    DebugSnapshotFields,
    FxSnapshotFields {}
// #endregion

// #region snapshot-prealloc 快照预分配入口
/**
 * 逐片预分配（WXG-T-420 T8）：`createSnapshot` = 五片初始值的合并，**运行形状仍是那一份扁平
 * 对象**（消费面零改动 ⇒ 渲染指令逐字节一致）。返回类型取 `snapshot-shards.ts` 的分片面
 * ⇒ 某片漏了字段的初始值 = 编译错误（与「投影只写本片」同一道门）。
 * 稳定缓冲（`cells` / `traySlots` / `boardGroup*` / `solver*` / `groupLand*` / `denied*`）
 * 由所属片一次造好 ⇒ 逐帧只写值，热路径零分配。
 */

/** Build the mutable snapshot object (created once, updated in place). */
export function createSnapshot(tuning: BeadsTuning): BeadsSnapshot {
  return {
    ...createPlayShard(tuning),
    ...createPanelShard(),
    ...createMenuShard(),
    ...createDebugShard(),
    ...createFxShard(),
  };
}
// #endregion

// #region banner-helper 横幅文案辅助
/** Human-readable banner copy per phase (kept out of the renderer). */
export function bannerFor(phase: BeadsPhase, isLastLevel: boolean): { banner: string; sub: string } {
  switch (phase) {
    case 'boot':
      return { banner: '', sub: '' };
    case 'playing':
      return { banner: '', sub: '' };
    case 'paused':
      return { banner: '已暂停', sub: '' };
    case 'level-clear':
      return { banner: '过关！', sub: isLastLevel ? '全部完成！' : '下一关来了…' };
    case 'game-over':
      return { banner: '时间到', sub: '' };
    case 'finish':
      return { banner: '全部通关！', sub: '' };
    default:
      return { banner: '', sub: '' };
  }
}
// #endregion
