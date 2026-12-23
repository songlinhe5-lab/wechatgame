/**
 * EP15-S2 · 演示预计算（ADR-0038 DEC-4 · `bot-replay §2.2.4` 演示半边）。
 *
 * 在**影子沙箱**里用 `BotDriver` 无头跑完整局，产出 `bot-demo` 录像；跑不完整局 /
 * 卡死 / 溢出 ⇒ 返回 `null`（「不生成、不播半局」，GDD §2.2.4 / §6）。
 *
 * `[WXG-T-1344]` 演示节奏：影子固定按 **1★ 档时钟**装配（演示不计星，玩家历史星数不影响
 * 演示时长）；先跑一趟标定动作数/命令数，再把总时长按 `1★ 时间 − BOT_DEMO_FINISH_MARGIN_MS`
 * 倒推均步长，每步在 `[1−BOT_DEMO_PACE_SPREAD, 1+BOT_DEMO_PACE_SPREAD]` 内确定性随机分配
 * （`seed = hash(levelId + salt + ':pace')`，同关逐帧一致）。
 *
 * 关卡 = 调用方指定的已开通关（调用方通常传选关/关卡详情所选关；缺省 = 当前最远解锁关，
 * `BOT_DEMO_LEVEL='unlocked-selected'`，旧值 `'farthest-unlocked'` 留档）。
 * 影子侧零存档 / 零钱包 / 零体力（复用 S3 沙箱），演示录像驻内存、不占「上一局」槽。
 */

import { createRngFromState, hashSeed } from '@wxgame/framework';
import type { BeadsLevelRaw } from '../config/levels.js';
import type { BeadsTuning } from '../config/tuning/gameplay-scoring.js';
import { tierSecondsFor } from '../config/tuning/gameplay.js';
import { BOT_DEMO_FINISH_MARGIN_MS, BOT_DEMO_PACE_SPREAD, BOT_MAX_MOVES, BOT_STEP_INTERVAL_MS, REPLAY_DEMO_SEED_SALT, REPLAY_FIXED_DT_MS } from '../config/tuning/replay.js';

import { BotDriver } from '../bot/driver.js';
import { levelIdOf } from './level-hash.js';
import { ReplayRecorder, type ReplayRecording } from './recorder.js';
import { createReplaySandboxGame } from './sandbox.js';

export interface BotDemoOptions {
  readonly levels: readonly BeadsLevelRaw[];
  readonly levelIndex: number;
  /** 关卡当前星数（保持接口兼容；`[WXG-T-1344]` 起演示恒按 0 星 = 1★ 档时钟录制）。 */
  readonly starsBefore: number;
  readonly tuning?: BeadsTuning;
  readonly maxMoves?: number;
  /** 显式固定步间（测试 / 旧调用方）；缺省走演示随机节奏。 */
  readonly stepIntervalMs?: number;
}

interface DemoRunOptions {
  readonly levels: readonly BeadsLevelRaw[];
  readonly levelIndex: number;
  readonly tuning?: BeadsTuning;
  readonly maxMoves?: number;
  readonly seed: number;
  readonly stepIntervalMs: number;
  readonly stepIntervalsMs?: readonly number[];
  readonly actionSizes?: number[];
}

interface DemoRunResult {
  readonly rec: ReplayRecording | null;
  readonly moves: number;
}

/** 在隔离影子实例里跑完一局并录制（失败返回 `rec = null`）。 */
function runDemo(options: DemoRunOptions): DemoRunResult {
  const context = { levelIndex: options.levelIndex, starsBefore: 0, revived: false };
  const recorder = new ReplayRecorder({ source: 'bot-demo', seed: () => options.seed });
  const actionSizes = options.actionSizes;
  const sandbox = createReplaySandboxGame(
    { seed: options.seed, context },
    {
      levels: options.levels,
      ...(options.tuning ? { tuning: options.tuning } : {}),
      onCommandApplied: (type, args, elapsedMs) => recorder.record(elapsedMs, type, args),
    },
  );
  const game = sandbox.game;
  const driver = new BotDriver({
    ...(options.maxMoves !== undefined ? { maxMoves: options.maxMoves } : {}),
    stepIntervalMs: options.stepIntervalMs,
    ...(options.stepIntervalsMs ? { stepIntervalsMs: options.stepIntervalsMs } : {}),
    ...(actionSizes
      ? {
          onAction: (commands: number) => {
            actionSizes.push(commands);
          },
        }
      : {}),
  });
  game.setAssist('bot');
  recorder.tick(game);
  const dtMs = REPLAY_FIXED_DT_MS;
  let maxIntervalMs = options.stepIntervalMs;
  if (options.stepIntervalsMs) {
    for (let i = 0; i < options.stepIntervalsMs.length; i += 1) {
      const v = options.stepIntervalsMs[i]!;
      if (v > maxIntervalMs) maxIntervalMs = v;
    }
  }
  const guardMax = (options.maxMoves ?? BOT_MAX_MOVES) * 2 * Math.ceil(maxIntervalMs / dtMs) * 2;
  let guard = 0;
  let failed = false;
  while (game.phase === 'playing' && guard++ < guardMax) {
    game.update(dtMs / 1000);
    if (game.phase !== 'playing') break;
    const event = driver.tick(dtMs, game);
    if (event === 'stuck' || event === 'exhausted') {
      failed = true;
      break;
    }
    recorder.tick(game);
  }
  recorder.tick(game);
  const rec = recorder.lastRecording;
  sandbox.dispose();
  if (failed || guard >= guardMax || !rec || rec.source !== 'bot-demo' || !rec.final.cleared) {
    recorder.discard();
    return { rec: null, moves: driver.moves };
  }
  return { rec, moves: driver.moves };
}

/**
 * 把等待帧预算按随机因子分配到 N 个动作（最大余数法保证总和精确 = 预算、步长随机）。
 * 预算不足 N 时退化为每步 1 帧（极短测试关防御）。
 */
function allocateWaitFrames(factors: readonly number[], budget: number): number[] {
  const n = factors.length;
  const out = new Array<number>(n);
  if (budget <= n) {
    for (let i = 0; i < n; i += 1) out[i] = 1;
    return out;
  }
  let sumF = 0;
  for (let i = 0; i < n; i += 1) sumF += factors[i]!;
  let used = 0;
  const order: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const ideal = (budget * factors[i]!) / sumF;
    const whole = Math.max(1, Math.floor(ideal));
    out[i] = whole;
    used += whole;
    order.push(i);
  }
  const fracOf = (i: number): number => (budget * factors[i]!) / sumF - out[i]!;
  order.sort((a, b) => fracOf(b) - fracOf(a) || a - b);
  let rem = budget - used;
  let cursor = 0;
  while (rem > 0) {
    const idx = order[cursor % n]!;
    out[idx] = out[idx]! + 1;
    rem -= 1;
    cursor += 1;
  }
  if (rem < 0) {
    // 极小预算下个别步被 `Math.max(1, …)` 抬高：从最大的步里回收。
    let need = -rem;
    while (need > 0) {
      let maxIdx = 0;
      for (let i = 1; i < n; i += 1) if (out[i]! > out[maxIdx]!) maxIdx = i;
      if (out[maxIdx]! <= 1) break;
      out[maxIdx] = out[maxIdx]! - 1;
      need -= 1;
    }
  }
  return out;
}

/**
 * 预计算一局演示录像。
 * @returns 完整过关的 `bot-demo` 录像；任何失败口径 ⇒ `null`。
 */
export function precomputeBotDemo(options: BotDemoOptions): ReplayRecording | null {
  const level = options.levels[options.levelIndex];
  if (!level) return null;
  const seed = hashSeed(levelIdOf(level) + REPLAY_DEMO_SEED_SALT) >>> 0;

  if (options.stepIntervalMs !== undefined) {
    return runDemo({
      levels: options.levels,
      levelIndex: options.levelIndex,
      ...(options.tuning ? { tuning: options.tuning } : {}),
      ...(options.maxMoves !== undefined ? { maxMoves: options.maxMoves } : {}),
      seed,
      stepIntervalMs: options.stepIntervalMs,
    }).rec;
  }

  // 1) 标定趟：固定基线步间，收集动作数 / 每动作命令数 / 固定残余帧。
  const actionSizes: number[] = [];
  const dry = runDemo({
    levels: options.levels,
    levelIndex: options.levelIndex,
    ...(options.tuning ? { tuning: options.tuning } : {}),
    ...(options.maxMoves !== undefined ? { maxMoves: options.maxMoves } : {}),
    seed,
    stepIntervalMs: BOT_STEP_INTERVAL_MS,
    actionSizes,
  });
  if (!dry.rec || dry.rec.source !== 'bot-demo' || actionSizes.length === 0) return dry.rec;

  const dt = REPLAY_FIXED_DT_MS;
  const n = actionSizes.length;
  const baseWaitFrame = Math.ceil(BOT_STEP_INTERVAL_MS / dt - 1e-9);
  let extraFrames = 0;
  for (let i = 0; i < n; i += 1) extraFrames += Math.max(0, actionSizes[i]! - 1);
  const dryFrames = Math.round(dry.rec.durationMs / dt);
  const residualFrames = dryFrames - n * baseWaitFrame - extraFrames;

  // 2) 目标 = 1★ 时钟 − 收尾余量（卡着 1★ 时间完成）。
  const oneStarMs = tierSecondsFor(level.time, 1, level.starTierK) * 1000;
  const targetFrames = Math.floor(((oneStarMs - BOT_DEMO_FINISH_MARGIN_MS) * 60) / 1000 + 1e-9);

  // 3) 确定性随机因子（同关逐帧一致）：每步 ∈ [1−spread, 1+spread]。
  const paceSeed = hashSeed(levelIdOf(level) + REPLAY_DEMO_SEED_SALT + ':pace') >>> 0;
  const rng = createRngFromState(paceSeed);
  const factors = new Array<number>(n);
  for (let i = 0; i < n; i += 1) factors[i] = 1 - BOT_DEMO_PACE_SPREAD + 2 * BOT_DEMO_PACE_SPREAD * rng.next();

  // 4) 预算分配 + 实测微调（首轮即命中；留 2 次兜底修正量化偏差）。
  let budget = targetFrames - extraFrames - residualFrames;
  let best: ReplayRecording | null = null;
  let bestErr = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const waits = allocateWaitFrames(factors, budget);
    const intervals = new Array<number>(n);
    for (let i = 0; i < n; i += 1) intervals[i] = waits[i]! * dt;
    const run = runDemo({
      levels: options.levels,
      levelIndex: options.levelIndex,
      ...(options.tuning ? { tuning: options.tuning } : {}),
      ...(options.maxMoves !== undefined ? { maxMoves: options.maxMoves } : {}),
      seed,
      stepIntervalMs: intervals[0]!,
      stepIntervalsMs: intervals,
    });
    if (!run.rec) {
      // 超时失败（预算过大）：收缩一轮再试。
      budget = Math.max(n, budget - 300);
      continue;
    }
    const actualFrames = Math.round(run.rec.durationMs / dt);
    const err = actualFrames - targetFrames;
    if (Math.abs(err) <= (best === null ? 1 : Math.abs(bestErr))) {
      best = run.rec;
      bestErr = err;
    }
    if (Math.abs(err) <= 1) break;
    budget -= err;
    if (budget < n) break;
  }
  return best;
}
