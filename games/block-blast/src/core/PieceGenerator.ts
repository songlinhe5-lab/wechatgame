import type { Rng } from '@wxgame/framework';
import {
  DFS_BRANCH_CAP,
  FLOW_DOUBLE_CLEAR_PROB,
  FLOW_STREAK_MIN_ROUNDS,
  FRAGMENTED_EMPTY_THRESHOLD,
  MAX_FLOW_GUARD_ATTEMPTS,
  MAX_SAFETY_ATTEMPTS,
  MONETIZE_BEST_RATIO,
  MONETIZE_ROUND_THRESHOLD,
  NEAR_BEST_MIN_SCORE,
  OPENING_EMPTY_THRESHOLD,
  OPENING_MAX_ROUND,
  RESCUE_EMPTY_THRESHOLD,
  TIER_WEIGHTS,
} from '../config/tuning.js';
import { BoardModel } from './BoardModel.js';
import { getPieceById, getPiecesByTier, PIECE_CATALOG } from './PieceCatalog.js';
import { TRAY_SIZE } from './types.js';
import type { PacingPhase, PieceDef, PieceTier, TraySlot } from './types.js';

export interface PacingContext {
  readonly round: number;
  readonly emptyRatio: number;
  readonly streakClearRounds: number;
  readonly score: number;
  readonly bestScore: number;
  readonly has3x3Space?: boolean;
  readonly runStartBestScore?: number;
  readonly rescueBufferPending?: number;
}

export interface DealResult {
  readonly phase: PacingPhase;
  readonly tray: readonly TraySlot[];
  readonly guaranteedPlayable: boolean;
}

const TIERS: readonly PieceTier[] = ['small', 'medium', 'large', 'awkward'];

export function determinePacingPhase(ctx: PacingContext): PacingPhase {
  // 复活缓冲优先于 monetize：刚看完激励复活的一轮强制回到 rescue。
  if ((ctx.rescueBufferPending ?? 0) > 0) {
    return 'rescue';
  }
  const baseBest = ctx.runStartBestScore ?? ctx.bestScore ?? 0;
  const nearBest = baseBest >= NEAR_BEST_MIN_SCORE && ctx.score >= baseBest * MONETIZE_BEST_RATIO;
  if (nearBest || ctx.round >= MONETIZE_ROUND_THRESHOLD) {
    return 'monetize';
  }
  const fragmented = ctx.has3x3Space === false && ctx.emptyRatio < FRAGMENTED_EMPTY_THRESHOLD;
  if (ctx.emptyRatio < RESCUE_EMPTY_THRESHOLD || fragmented) {
    return 'rescue';
  }
  if (ctx.streakClearRounds >= FLOW_STREAK_MIN_ROUNDS) {
    return 'flow';
  }
  if (ctx.round <= OPENING_MAX_ROUND || ctx.emptyRatio > OPENING_EMPTY_THRESHOLD) {
    return 'opening';
  }
  return 'flow';
}

/**
 * Safety Net DFS: checks whether there exists at least one ordering and valid
 * placement sequence that places all `pieces` onto `board`.
 * Branching is capped per step so worst-case latency stays bounded (< 1ms).
 */
export function hasPlayableOrder(board: BoardModel, pieces: readonly PieceDef[]): boolean {
  if (pieces.length === 0) return true;

  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    const placements = board.findPlacements(piece, DFS_BRANCH_CAP);
    if (placements.length === 0) continue;

    const rest = pieces.filter((_, idx) => idx !== i);
    if (rest.length === 0) return true;

    for (let p = 0; p < placements.length; p++) {
      const pos = placements[p]!;
      const nextBoard = board.clone();
      nextBoard.place(piece, pos.row, pos.col, piece.colorId);
      if (hasPlayableOrder(nextBoard, rest)) {
        return true;
      }
    }
  }
  return false;
}

export class PieceGenerator {
  dealTray(
    board: BoardModel,
    ctx: PacingContext,
    rng: Rng,
    forceSafetyNet = false,
  ): DealResult {
    const has3x3Space =
      ctx.has3x3Space ?? board.canPlaceAnywhere(getPieceById('sq_3x3'));
    const phase = determinePacingPhase({ ...ctx, has3x3Space });
    const needFullSafety = forceSafetyNet || phase === 'rescue' || phase === 'opening';

    if (needFullSafety) {
      for (let attempt = 0; attempt < MAX_SAFETY_ATTEMPTS; attempt++) {
        const candidate = this.sampleCandidate(board, phase, rng, has3x3Space);
        if (hasPlayableOrder(board, candidate)) {
          return {
            phase,
            tray: candidate.map(toTraySlot),
            guaranteedPlayable: true,
          };
        }
      }

      // Deterministic constructive fallback: pick pieces one by one on a simulated board.
      const constructed = this.constructGuaranteedTray(board, rng);
      return {
        phase,
        tray: constructed.map(toTraySlot),
        guaranteedPlayable: hasPlayableOrder(board, constructed),
      };
    }

    if (phase === 'flow') {
      // Lightweight flow guard: ensure every dealt piece is at least individually
      // placeable on the current board (avoid sudden unfair sq_3x3 kills mid-combo).
      let candidate = this.sampleCandidate(board, phase, rng, has3x3Space);
      for (let attempt = 0; attempt < MAX_FLOW_GUARD_ATTEMPTS; attempt++) {
        if (candidate.every((piece) => board.canPlaceAnywhere(piece))) {
          return {
            phase,
            tray: candidate.map(toTraySlot),
            guaranteedPlayable: hasPlayableOrder(board, candidate),
          };
        }
        candidate = this.sampleCandidate(board, phase, rng, has3x3Space);
      }
      return {
        phase,
        tray: candidate.map(toTraySlot),
        guaranteedPlayable: hasPlayableOrder(board, candidate),
      };
    }

    const candidate = this.sampleCandidate(board, phase, rng, has3x3Space);
    return {
      phase,
      tray: candidate.map(toTraySlot),
      guaranteedPlayable: hasPlayableOrder(board, candidate),
    };
  }

  private sampleCandidate(
    board: BoardModel,
    phase: PacingPhase,
    rng: Rng,
    has3x3Space: boolean,
  ): PieceDef[] {
    const pieces: PieceDef[] = [];
    for (let i = 0; i < TRAY_SIZE; i++) {
      if ((phase === 'flow' || phase === 'opening') && i === 0) {
        const clearHelper = this.pickClearHelper(board, rng, phase);
        if (clearHelper) {
          pieces.push(clearHelper);
          continue;
        }
      }
      const tier = pickWeightedTier(TIER_WEIGHTS[phase], rng);
      let pool = getPiecesByTier(tier);
      if (phase === 'flow' && !has3x3Space && tier === 'large') {
        const without3x3 = pool.filter((p) => p.id !== 'sq_3x3');
        if (without3x3.length > 0) pool = without3x3;
      }
      pieces.push(rng.pick(pool));
    }
    return pieces;
  }

  private pickClearHelper(
    board: BoardModel,
    rng: Rng,
    phase: PacingPhase,
  ): PieceDef | null {
    const helpers: PieceDef[] = [];
    const doubleHelpers: PieceDef[] = [];
    for (let i = 0; i < PIECE_CATALOG.length; i++) {
      const piece = PIECE_CATALOG[i]!;
      const potential = board.bestClearPotential(piece);
      if (potential > 0) {
        helpers.push(piece);
        if (potential >= 2) {
          doubleHelpers.push(piece);
        }
      }
    }
    if (phase === 'flow' && doubleHelpers.length > 0 && rng.bool(FLOW_DOUBLE_CLEAR_PROB)) {
      return rng.pick(doubleHelpers);
    }
    if (helpers.length === 0) return null;
    return rng.pick(helpers);
  }

  private constructGuaranteedTray(board: BoardModel, rng: Rng): PieceDef[] {
    const sim = board.clone();
    const out: PieceDef[] = [];
    const fallbackOrder: readonly PieceTier[] = ['small', 'medium', 'awkward', 'large'];

    for (let i = 0; i < TRAY_SIZE; i++) {
      let picked: PieceDef | null = null;
      for (const tier of fallbackOrder) {
        const candidates = [...getPiecesByTier(tier)];
        rng.shuffle(candidates);
        for (const piece of candidates) {
          const placements = sim.findPlacements(piece, 1);
          if (placements.length > 0) {
            const pos = placements[0]!;
            sim.place(piece, pos.row, pos.col, piece.colorId);
            picked = piece;
            break;
          }
        }
        if (picked) break;
      }
      out.push(picked ?? getPiecesByTier('small')[0]!);
    }
    return out;
  }
}

function pickWeightedTier(weights: Readonly<Record<PieceTier, number>>, rng: Rng): PieceTier {
  let total = 0;
  for (const tier of TIERS) total += weights[tier];
  let roll = rng.float(0, total);
  for (const tier of TIERS) {
    roll -= weights[tier];
    if (roll <= 0) return tier;
  }
  return 'medium';
}

function toTraySlot(piece: PieceDef): TraySlot {
  return { pieceId: piece.id, colorId: piece.colorId };
}
