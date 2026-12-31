#!/usr/bin/env node
/**
 * Block Blast 1000-game headless dealing & pacing stress test.
 *
 * Runs directly on Node >=22.18 with zero build step (uses Node native
 * type-stripping + a tiny ESM hook for `.js -> .ts` and `@wxgame/framework`).
 *
 * Usage:
 *   node games/block-blast/scripts/stress-test.mjs
 *   node games/block-blast/scripts/stress-test.mjs --games=1000 --policy=greedy
 *   node games/block-blast/scripts/stress-test.mjs --games=500 --with-revive --json
 */

import { existsSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..', '..');
const frameworkEntryUrl = pathToFileURL(
  resolve(repoRoot, 'packages', 'framework', 'src', 'core', 'math', 'rng.ts'),
).href;

// Register a minimal ESM resolve hook so TS sources run directly without build.
register(
  new URL(
    'data:text/javascript,' +
      encodeURIComponent(`
      import { existsSync } from 'node:fs';
      import { fileURLToPath } from 'node:url';
      const FW_ENTRY = ${JSON.stringify(frameworkEntryUrl)};
      export async function resolve(specifier, context, next) {
        if (specifier === '@wxgame/framework') {
          return next(FW_ENTRY, context);
        }
        if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
          const base = new URL(specifier, context.parentURL);
          if (!existsSync(fileURLToPath(base))) {
            const ts = new URL(specifier.replace(/\\.js$/, '') + '.ts', context.parentURL);
            if (existsSync(fileURLToPath(ts))) {
              return next(ts.href, context);
            }
          }
        }
        return next(specifier, context);
      }
    `),
  ),
  pathToFileURL(import.meta.filename),
);

const { BOARD_SIZE, GameCore, getPieceById } = await import('../src/index.ts');

// ─────────────────────────────────────────────────────────────── CLI options

function parseArgs(argv) {
  const opts = {
    games: 1000,
    maxRounds: 200,
    seed: 'bb-stress',
    policy: 'greedy',
    withRevive: false,
    asJson: false,
  };
  for (const arg of argv) {
    if (arg.startsWith('--games=')) opts.games = Math.max(1, Number(arg.slice(8)) || 1000);
    else if (arg.startsWith('--max-rounds=')) opts.maxRounds = Math.max(10, Number(arg.slice(13)) || 200);
    else if (arg.startsWith('--seed=')) opts.seed = arg.slice(7) || 'bb-stress';
    else if (arg.startsWith('--policy=')) opts.policy = arg.slice(9) === 'first' ? 'first' : 'greedy';
    else if (arg === '--with-revive') opts.withRevive = true;
    else if (arg === '--json') opts.asJson = true;
  }
  return opts;
}

/**
 * Choose a valid move for the simulated player.
 * - `first`: first legal (trayIndex, row, col) — fastest baseline.
 * - `greedy`: prefers line clears, then larger pieces, then compact board edges.
 */
function pickMove(core, state, policy) {
  let best = null;
  let bestScore = -Infinity;

  for (let i = 0; i < state.tray.length; i++) {
    const slot = state.tray[i];
    if (!slot) continue;
    const piece = getPieceById(slot.pieceId);
    const maxR = BOARD_SIZE - piece.rows;
    const maxC = BOARD_SIZE - piece.cols;

    for (let r = 0; r <= maxR; r++) {
      for (let c = 0; c <= maxC; c++) {
        const preview = core.preview(i, r, c);
        if (!preview.valid) continue;
        if (policy === 'first') {
          return { trayIndex: i, row: r, col: c };
        }
        const clears = preview.willClearRows.length + preview.willClearCols.length;
        // Favor multi-line clears, clearing larger pieces first, and hugging corners/edges.
        const edgeBonus =
          (r === 0 || r === maxR ? 2 : 0) + (c === 0 || c === maxC ? 2 : 0);
        const heuristic = clears * 100 + piece.cells.length * 3 + edgeBonus;
        if (heuristic > bestScore) {
          bestScore = heuristic;
          best = { trayIndex: i, row: r, col: c };
        }
      }
    }
  }
  return best;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

function summarizeSeries(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    min: sorted[0] ?? 0,
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    mean: Number((sum / Math.max(1, sorted.length)).toFixed(2)),
    p75: percentile(sorted, 0.75),
    p90: percentile(sorted, 0.9),
    max: sorted[sorted.length - 1] ?? 0,
  };
}

// ────────────────────────────────────────────────────────────────── run suite

const opts = parseArgs(process.argv.slice(2));
const tStart = performance.now();

const scores = [];
const rounds = [];
const maxCombos = [];
const linesClearedList = [];
const gameOverEmptyRatios = [];
const phaseCounts = { opening: 0, flow: 0, rescue: 0, monetize: 0 };
const blockerPieceCounts = new Map();

let totalMoves = 0;
let totalDeals = 0;
let maxMoveMs = 0;
let gamesHitRescue = 0;
let gamesHitMonetize = 0;
let runawayGames = 0;
let revivesApplied = 0;
let bestAcrossRuns = 0;

for (let g = 0; g < opts.games; g++) {
  const core = new GameCore({
    seed: `${opts.seed}-${g}`,
    bestScore: bestAcrossRuns,
    maxRevivesPerRun: opts.withRevive ? 1 : 0,
  });
  let state = core.startNewGame();
  phaseCounts[state.pacingPhase] += 1;
  totalDeals += 1;

  let hitRescue = state.pacingPhase === 'rescue';
  let hitMonetize = state.pacingPhase === 'monetize';
  let gameMaxCombo = 0;
  let gameLinesCleared = 0;
  let steps = 0;
  const maxSteps = opts.maxRounds * 3;

  while (steps < maxSteps) {
    if (state.isGameOver) {
      if (opts.withRevive && state.revivesUsed < state.maxRevivesPerRun) {
        const rev = core.applyPowerUp('revive_clear_3x3');
        if (rev.applied) {
          revivesApplied += 1;
          state = core.exportSave();
          totalDeals += 1;
          phaseCounts[state.pacingPhase] += 1;
          continue;
        }
      }
      break;
    }

    const move = pickMove(core, state, opts.policy);
    if (!move) break;

    const m0 = performance.now();
    const res = core.placePiece(move.trayIndex, move.row, move.col);
    const moveMs = performance.now() - m0;
    if (moveMs > maxMoveMs) maxMoveMs = moveMs;

    if (!res.accepted) {
      throw new Error(`Unexpected rejected move in game #${g} step ${steps}: ${res.reason}`);
    }

    totalMoves += 1;
    steps += 1;
    gameLinesCleared += res.clearedRows.length + res.clearedCols.length;
    if (res.combo > gameMaxCombo) gameMaxCombo = res.combo;

    if (res.trayRefilled) {
      totalDeals += 1;
      phaseCounts[res.pacingPhase] += 1;
      if (res.pacingPhase === 'rescue') hitRescue = true;
      if (res.pacingPhase === 'monetize') hitMonetize = true;
    }

    state = core.exportSave();
  }

  if (steps >= maxSteps && !state.isGameOver) {
    runawayGames += 1;
  }

  if (state.score > bestAcrossRuns) bestAcrossRuns = state.score;
  if (hitRescue) gamesHitRescue += 1;
  if (hitMonetize) gamesHitMonetize += 1;

  scores.push(state.score);
  rounds.push(state.round);
  maxCombos.push(gameMaxCombo);
  linesClearedList.push(gameLinesCleared);

  const emptyCells = state.board.reduce(
    (acc, row) => acc + row.filter((cell) => cell === 0).length,
    0,
  );
  gameOverEmptyRatios.push(Number(((emptyCells / (BOARD_SIZE * BOARD_SIZE)) * 100).toFixed(1)));

  for (const slot of state.tray) {
    if (!slot) continue;
    blockerPieceCounts.set(slot.pieceId, (blockerPieceCounts.get(slot.pieceId) ?? 0) + 1);
  }
}

const elapsedMs = performance.now() - tStart;
const topBlockers = [...blockerPieceCounts.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5)
  .map(([pieceId, count]) => ({ pieceId, count }));

const report = {
  config: opts,
  passed: runawayGames === 0,
  performance: {
    elapsedMs: Number(elapsedMs.toFixed(1)),
    avgGameMs: Number((elapsedMs / opts.games).toFixed(3)),
    maxMoveMs: Number(maxMoveMs.toFixed(3)),
    totalMoves,
    totalDeals,
  },
  stability: {
    runawayGames,
    revivesApplied,
  },
  distributions: {
    rounds: summarizeSeries(rounds),
    scores: summarizeSeries(scores),
    linesCleared: summarizeSeries(linesClearedList),
    maxCombo: summarizeSeries(maxCombos),
    gameOverEmptyPct: summarizeSeries(gameOverEmptyRatios),
  },
  pacing: {
    phaseDeals: phaseCounts,
    phaseSharePct: Object.fromEntries(
      Object.entries(phaseCounts).map(([k, v]) => [
        k,
        Number(((v / Math.max(1, totalDeals)) * 100).toFixed(1)),
      ]),
    ),
    gamesHitRescuePct: Number(((gamesHitRescue / opts.games) * 100).toFixed(1)),
    gamesHitMonetizePct: Number(((gamesHitMonetize / opts.games) * 100).toFixed(1)),
  },
  topGameOverPieces: topBlockers,
};

if (opts.asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const { distributions: d, pacing: p, performance: perf } = report;
  console.log('');
  console.log(
    `Block Blast Headless Stress Test (${opts.games} games · policy=${opts.policy}${opts.withRevive ? ' · +revive' : ''})`,
  );
  console.log(`Status       : ${report.passed ? 'PASS (0 runaway / 0 infinite loops)' : `FAIL (${runawayGames} runaway games)`}`);
  console.log(
    `Performance  : ${perf.elapsedMs}ms total · ${perf.avgGameMs}ms/game · max single move ${perf.maxMoveMs}ms · ${perf.totalMoves} moves / ${perf.totalDeals} deals`,
  );
  console.log(
    `Rounds       : min=${d.rounds.min}  p25=${d.rounds.p25}  med=${d.rounds.median}  mean=${d.rounds.mean}  p75=${d.rounds.p75}  p90=${d.rounds.p90}  max=${d.rounds.max}`,
  );
  console.log(
    `Score        : min=${d.scores.min}  p25=${d.scores.p25}  med=${d.scores.median}  mean=${d.scores.mean}  p75=${d.scores.p75}  p90=${d.scores.p90}  max=${d.scores.max}`,
  );
  console.log(
    `Lines Cleared: med=${d.linesCleared.median}  mean=${d.linesCleared.mean}  max=${d.linesCleared.max}  |  Max Combo: med=${d.maxCombo.median}  max=${d.maxCombo.max}`,
  );
  console.log(
    `GameOver 空位: med=${d.gameOverEmptyPct.median}%  mean=${d.gameOverEmptyPct.mean}%  (min=${d.gameOverEmptyPct.min}% max=${d.gameOverEmptyPct.max}%)`,
  );
  console.log(
    `Pacing Deals : opening=${p.phaseSharePct.opening}%  flow=${p.phaseSharePct.flow}%  rescue=${p.phaseSharePct.rescue}%  monetize=${p.phaseSharePct.monetize}%`,
  );
  console.log(
    `Trigger Rate : rescue=${p.gamesHitRescuePct}% of games  ·  monetize=${p.gamesHitMonetizePct}% of games`,
  );
  console.log(
    `Top Blockers : ${topBlockers.map((b) => `${b.pieceId}(${b.count})`).join(', ')}`,
  );
  console.log('');
}

process.exitCode = report.passed ? 0 : 1;
