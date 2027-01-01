import type { PacingPhase, PieceTier } from '../core/types.js';

/**
 * Block Blast frozen tuning constants.
 * Single source of truth: `games/block-blast/design/gdd/systems-index.md §3`.
 * Audited mechanically via `node tools/scripts/check-frozen-values.mjs --game=block-blast`.
 */

// §3.1 画布与安全区
export const DESIGN_W = 750;
export const DESIGN_H = 1334;
export const MIN_BANNER_SAFE_GAP = 40;
export const DEFAULT_BANNER_HEIGHT = 100;
export const DEFAULT_BANNER_SAFE_GAP = 44;
export const DEFAULT_TOP_SAFE_INSET = 88;

// §3.2 棋盘、方块与拖拽手感
export const BOARD_SIZE_FROZEN = 8;
export const TRAY_SIZE_FROZEN = 3;
export const PIECE_CATALOG_COUNT = 19;
export const DEFAULT_DRAG_OFFSET_CELLS = 1.35;
export const DRAG_OFFSET_MIN_CELLS = 1.2;
export const DRAG_OFFSET_MAX_CELLS = 1.5;

// §3.3 4 状态动态发牌与安全网 DFS（经 1000 局压测验证）
export const OPENING_MAX_ROUND = 5;
export const OPENING_EMPTY_THRESHOLD = 0.7;
export const FLOW_STREAK_MIN_ROUNDS = 2;
export const RESCUE_EMPTY_THRESHOLD = 0.45;
export const FRAGMENTED_EMPTY_THRESHOLD = 0.55;
export const MONETIZE_BEST_RATIO = 0.85;
export const NEAR_BEST_MIN_SCORE = 300;
export const MONETIZE_ROUND_THRESHOLD = 22;
export const MAX_SAFETY_ATTEMPTS = 24;
export const MAX_FLOW_GUARD_ATTEMPTS = 8;
export const DFS_BRANCH_CAP = 12;
export const FLOW_DOUBLE_CLEAR_PROB = 0.65;

/** Tier weight tables ordered as [small, medium, large, awkward]. */
export const WEIGHTS_OPENING = [15, 40, 35, 10] as const;
export const WEIGHTS_FLOW = [25, 50, 10, 15] as const;
export const WEIGHTS_RESCUE = [55, 35, 5, 5] as const;
export const WEIGHTS_MONETIZE = [10, 25, 35, 30] as const;

export const TIER_WEIGHTS: Readonly<Record<PacingPhase, Readonly<Record<PieceTier, number>>>> = {
  opening: {
    small: WEIGHTS_OPENING[0],
    medium: WEIGHTS_OPENING[1],
    large: WEIGHTS_OPENING[2],
    awkward: WEIGHTS_OPENING[3],
  },
  flow: {
    small: WEIGHTS_FLOW[0],
    medium: WEIGHTS_FLOW[1],
    large: WEIGHTS_FLOW[2],
    awkward: WEIGHTS_FLOW[3],
  },
  rescue: {
    small: WEIGHTS_RESCUE[0],
    medium: WEIGHTS_RESCUE[1],
    large: WEIGHTS_RESCUE[2],
    awkward: WEIGHTS_RESCUE[3],
  },
  monetize: {
    small: WEIGHTS_MONETIZE[0],
    medium: WEIGHTS_MONETIZE[1],
    large: WEIGHTS_MONETIZE[2],
    awkward: WEIGHTS_MONETIZE[3],
  },
};

// §3.4 计分与道具
export const BASE_LINE_CLEAR_SCORE = 10;
export const ALL_CLEAR_BONUS = 200;
export const FREE_REFRESH_FIRST_RUN_COUNT = 1;
export const MAX_REFRESH_PER_RUN = 3;
export const DEFAULT_MAX_REVIVES = 2;
export const REVIVE_CLEAR_SIZE = 3;
export const REVIVE_COUNTDOWN_S = 5;
export const REVIVE_RESUME_COUNTDOWN_S = 3;
export const REVIVE_RESCUE_BUFFER_ROUNDS = 1;

// §3.5 IAA 商业化频控
export const INTERSTITIAL_MIN_GAMES = 2;
export const INTERSTITIAL_COOLDOWN_MS = 60000;

// §3.7 体感、磁吸与果冻 Duangduang 动效常量
export const MAGNET_SNAP_RADIUS_CELLS = 0.72;
export const CANCEL_RETURN_MS = 120;
export const HIT_STOP_MS = 33;
export const CLEAR_FLASH_MS = 240;
export const MAX_ACTIVE_PARTICLES = 48;
export const JELLY_PLACE_WOBBLE_AMP = 0.18;
export const JELLY_PLACE_WOBBLE_MS = 340;
export const JELLY_NEIGHBOR_AMP = 0.08;
export const JELLY_NEIGHBOR_DELAY_MS = 28;
export const MAT_PULSE_HALF_LIFE_S = 0.9;
