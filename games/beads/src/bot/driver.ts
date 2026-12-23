/**
 * EP15-S2 · 机器人驱动（ADR-0038 DEC-4/5 · `bot-replay §2.2.4`）。
 *
 * 两条腿共用本类：
 * - **托管（assist）**：仅在 `phase==='playing' && game.assist==='bot'` 出手；每拍
 *   `BOT_STEP_INTERVAL_MS` 调一次 `decide()`，`BotAction` 的命令按序在**连续两拍**
 *   施加（满足 `core-loop §2.2.2`「每帧最多 1 条输入指令」）；
 * - **演示（demo）**：由 `replay/demo.ts` 用同一驱动在影子实例上无头跑完整局。
 *
 * 停机口径：`decide()==null` 连续 `BOT_STUCK_LIMIT` 次 ⇒ `'stuck'`；动作数触顶
 * `BOT_MAX_MOVES` ⇒ `'exhausted'`。调用方（壳层）负责「自动暂停 + 关闭托管 + 轻提示」。
 *
 * `[WXG-T-1248]` **保星托管（`starGuarantee: true`，活托管专用；`demo.ts` 缺省 false 零影响）**：
 * 托管生效瞬间按当前 elapsed 锁定目标星级截止线（3★ 倒计时内锁 T3、2★ 内锁 T2、否则锁
 * 倒计时终点 = 1★ 截止；zen/sprint 无截止线；续时局星 = 进场档 ⇒ 只保不超时，同锁终点）。
 * 每拍按剩余安全时间动态压缩步间（`stepMs = min(interval, safeRemMs / estCmds)`，`estCmds`
 * 由 `BeadGrid` O(1) 计数估空位 + 错位珠，`[T-Fix-01]`）；开启保星后单拍按剩余预算批处理
 * 至多 16 条命令（可跨多个 `BotAction`）直至稳过截止线。
 *
 * 分层：纯逻辑，只 `import type` `BeadsGame`，⛔ 不持 UI / 事件 / RNG。
 */

import type { BeadsGame } from '../game/beads-game.js';
import { tierSecondsFor } from '../config/tuning/gameplay.js';
import { BOT_MAX_MOVES, BOT_STEP_INTERVAL_MS, BOT_STUCK_LIMIT } from '../config/tuning/replay.js';

import { applyBotCommand } from './apply.js';
import { observeGame } from './observe.js';
import { createBotPolicy } from './registry.js';
import type { BotCommand, BotPolicy } from './types.js';

/** `''` = 本拍无动作；其余 = 本拍结果（`stuck` / `exhausted` 由调用方收口）。 */
export type BotDriverEvent = '' | 'acted' | 'stuck' | 'exhausted';

export interface BotDriverOptions {
  readonly policy?: BotPolicy;
  readonly stepIntervalMs?: number;
  /** 演示逐拍间隔表（按 `BotAction` 序号取；缺省/越界回退 `stepIntervalMs`）。 */
  readonly stepIntervalsMs?: readonly number[];
  /** 每次 `decide()` 产出动作时上报其命令条数（演示节奏分配用；热路径可缺省）。 */
  readonly onAction?: (commands: number) => void;
  readonly stuckLimit?: number;
  readonly maxMoves?: number;
  /** `[WXG-T-1248]` 保星托管：动态压缩步间直至稳过开启时所处星级截止线。 */
  readonly starGuarantee?: boolean;
}

/** 极紧倒计时单拍批处理上限（spec §3.4 拍板 1..16）。 */
const GUARANTEE_BATCH_MAX = 16;
/** 截止线安全余量下限（ms）与判星口径补偿（发奖结算冻结前的 1.5s 缓冲）。 */
const GUARANTEE_SAFE_FLOOR_MS = 80;
const GUARANTEE_CLEAR_BUFFER_SEC = 1.5;

export class BotDriver {
  private readonly _policy: BotPolicy;
  private readonly _intervalMs: number;
  private readonly _intervalsMs: readonly number[] | null;
  private readonly _onAction: ((commands: number) => void) | null;
  private readonly _stuckLimit: number;
  private readonly _maxMoves: number;
  private readonly _starGuarantee: boolean;
  private _queue: BotCommand[] = [];
  private _accMs = 0;
  private _moves = 0;
  private _stuckRepeats = 0;
  /** 保星截止线（`elapsedPlayingMs` 秒域）；`null` = 无截止线（zen/sprint/未激活）。 */
  private _deadlineSec: number | null = null;
  /** 截止线随托管生效瞬间锁定（off→bot 再开须重锁 ⇒ 以 armed 门复位）。 */
  private _guaranteeArmed = false;

  constructor(options: BotDriverOptions = {}) {
    this._policy = options.policy ?? createBotPolicy();
    this._intervalMs = options.stepIntervalMs ?? BOT_STEP_INTERVAL_MS;
    this._intervalsMs = options.stepIntervalsMs && options.stepIntervalsMs.length > 0
      ? options.stepIntervalsMs
      : null;
    this._onAction = options.onAction ?? null;
    this._stuckLimit = options.stuckLimit ?? BOT_STUCK_LIMIT;
    this._maxMoves = options.maxMoves ?? BOT_MAX_MOVES;
    this._starGuarantee = options.starGuarantee ?? false;
  }

  /** 第 `index` 个待执行 `BotAction` 的步间（演示逐拍表优先；缺省固定间隔）。 */
  private _intervalAt(index: number): number {
    const list = this._intervalsMs;
    if (list === null) return this._intervalMs;
    return list[index < list.length ? index : list.length - 1]!;
  }

  /** 已施加的 `BotAction` 数（演示/托管一致口径）。 */
  get moves(): number {
    return this._moves;
  }

  /** 重新计时（开始托管 / 换局 / 重试）。 */
  reset(): void {
    this._queue = [];
    this._accMs = 0;
    this._moves = 0;
    this._stuckRepeats = 0;
    this._deadlineSec = null;
    this._guaranteeArmed = false;
  }

  get policyId(): string {
    return this._policy.id;
  }

  /**
   * 推进一拍（`dtMs` = 帧间隔毫秒）。返回本拍结果：
   * - `'acted'`：本拍施加了至少一条命令（保星档单拍可批 1..16 条、跨多个 `BotAction`）；
   * - `'stuck'`：连续无合法动作触顶（宿主应自动暂停并关闭托管）；
   * - `'exhausted'`：`BOT_MAX_MOVES` 触顶；
   * - `''`：未到拍 / 非托管 / 非 PLAYING。
   */
  tick(dtMs: number, game: BeadsGame): BotDriverEvent {
    if (game.phase !== 'playing' || game.assist !== 'bot') {
      this._guaranteeArmed = false; // off→bot 再开须按当下 elapsed 重锁截止线
      return '';
    }
    // `[WXG-T-1248]` 保星托管：托管生效瞬间锁当前星级截止线（reset() 后首拍同口径）。
    if (this._starGuarantee && !this._guaranteeArmed) {
      this._guaranteeArmed = true;
      this._lockDeadline(game);
    }
    const stepMs = this._deadlineSec !== null ? this._stepMsUnderDeadline(game) : this._intervalAt(this._moves);
    // `[T-Fix-01]` 保星 + 截止线路径：单拍按剩余预算批 1..16 条命令（排空 `_queue` 后
    // 继续 `decide()` 施加后续 `BotAction`；每条命令扣减 `stepMs`，拍尾钳制防堆积）。
    if (this._starGuarantee && this._deadlineSec !== null) {
      return this._tickBatch(stepMs, dtMs, game);
    }
    // 非保星（demo 录制 / 常规托管）：历史语义恒「单拍至多 1 条公开命令」（T-Fix-04：
    // 大帧 `dtMs > stepMs` 也不批——批处理仅保星腿 `_tickBatch` 专用，对齐
    // `core-loop §2.2.2`「每帧最多 1 条输入指令」；一条 BotAction 的后续命令占用后续拍）。
    if (this._queue.length > 0) {
      applyBotCommand(game, this._queue.shift()!);
      return 'acted';
    }
    this._accMs += Math.max(0, dtMs);
    if (this._accMs < stepMs) return '';
    this._accMs = 0;
    if (this._moves >= this._maxMoves) return 'exhausted';
    const action = this._policy.decide(observeGame(game));
    if (!action || action.commands.length === 0) {
      this._stuckRepeats += 1;
      return this._stuckRepeats >= this._stuckLimit ? 'stuck' : '';
    }
    this._stuckRepeats = 0;
    this._moves += 1;
    if (this._onAction !== null) this._onAction(action.commands.length);
    this._queue = action.commands.slice(1);
    applyBotCommand(game, action.commands[0]!);
    return 'acted';
  }

  /**
   * `[T-Fix-01]` 保星批处理拍（spec §3.4）：`_accMs` 累进后按 `floor(accMs / stepMs)`
   * 换算本拍命令预算（上限 `GUARANTEE_BATCH_MAX`），先排空 `_queue`，空了继续 `decide()`
   * 施加后续 `BotAction`；每施加 1 条命令扣减相应 `stepMs`，遇通关 / 非 playing /
   * stuck / exhausted 立即中止；拍尾把欠账钳在一拍步内防 `_accMs` 无界堆积。
   */
  private _tickBatch(stepMs: number, dtMs: number, game: BeadsGame): BotDriverEvent {
    this._accMs += Math.max(0, dtMs);
    let budget = Math.min(GUARANTEE_BATCH_MAX, Math.floor(this._accMs / stepMs));
    let acted = 0;
    while (budget > 0 && game.phase === 'playing') {
      if (this._moves >= this._maxMoves) return 'exhausted';
      if (this._queue.length > 0) {
        applyBotCommand(game, this._queue.shift()!);
      } else {
        const action = this._policy.decide(observeGame(game));
        if (!action || action.commands.length === 0) {
          this._stuckRepeats += 1;
          if (this._stuckRepeats >= this._stuckLimit) return 'stuck';
          break; // 本拍无新动作 ⇒ 留预算下拍再试
        }
        this._stuckRepeats = 0;
        this._moves += 1;
        this._queue = action.commands.slice(1);
        applyBotCommand(game, action.commands[0]!);
      }
      acted += 1;
      budget -= 1;
    }
    this._accMs -= acted * stepMs;
    if (this._accMs > stepMs) this._accMs = stepMs; // 拍尾钳制：欠账至多补一拍步
    return acted > 0 ? 'acted' : '';
  }

  /**
   * `[WXG-T-1248]` 锁定目标星级截止线（spec §3.4）：未续时按绝对三线（T3/T2），
   * 其余（含续时局 = 进场档保底）锁倒计时终点（elapsed + remaining = 1★ 截止）。
   * zen/sprint 无截止线 ⇒ 走常规 `BOT_STEP_INTERVAL_MS` 悠闲节拍。
   */
  private _lockDeadline(game: BeadsGame): void {
    this._deadlineSec = null;
    const mode = game.mode;
    if (mode !== 'normal' && mode !== 'daily') return;
    const level = game.currentLevel;
    const elapsedSec = game.elapsedPlayingMs / 1000;
    const t3 = tierSecondsFor(level.time, 3, level.starTierK);
    const t2 = tierSecondsFor(level.time, 2, level.starTierK);
    if (!game.revived && elapsedSec <= t3) this._deadlineSec = t3;
    else if (!game.revived && elapsedSec <= t2) this._deadlineSec = t2;
    else this._deadlineSec = elapsedSec + game.remaining;
  }

  /**
   * `[WXG-T-1248]` 保星步间（spec §3.4 公式）：`estCmds = max(2, empty×2 + misplaced×4 + 8)`
   * （空位约 2 命令/珠、错位珠取回+放回约 4 命令/珠），`safeRemMs = max(80, (deadline −
   * elapsed − 1.5s) × 1000)`，`stepMs = min(interval, safeRemMs / estCmds)`。
   * `[T-Fix-01]` 全程 `BeadGrid` O(1) 增量计数（`fillableTotal − filledCount` / `misplacedCount`
   * 公开 getter）：满盘错位局（`empty = 0`）不再算出 `remBeads = 0` 假慢拍，且零循环扫描零分配。
   */
  private _stepMsUnderDeadline(game: BeadsGame): number {
    const deadline = this._deadlineSec as number;
    const elapsedSec = game.elapsedPlayingMs / 1000;
    const safeRemMs = Math.max(GUARANTEE_SAFE_FLOOR_MS, (deadline - elapsedSec - GUARANTEE_CLEAR_BUFFER_SEC) * 1000);
    const grid = game.grid;
    const emptyCells = Math.max(0, grid.fillableTotal - grid.filledCount);
    const estCmds = Math.max(2, emptyCells * 2 + grid.misplacedCount * 4 + 8);
    return Math.min(this._intervalMs, safeRemMs / estCmds);
  }
}
