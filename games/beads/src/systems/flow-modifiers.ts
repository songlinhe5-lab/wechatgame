/**
 * `[WXG-T-1349 · spec §3.1]` 心流修饰器安全钳位 —— **纯函数**（Wave 1-A · 逻辑层地基）。
 *
 * 语义：玩家学徒阶 / S12 `定心印` 个人修饰器只能**放慢**提示节奏，⛔ 越过硬钳位地板
 * （中盘全项 `>= 4500ms`、主动寻珠冷却 `>= 4500ms`）；每日 / 冲刺模式固定统一 0 阶基准
 * （忽略个人阶与印记，保证竞技公平）；禅模式只允许基础提示。0 阶双态防退坑保底 =
 * {@link TIER0_FLOW_MODIFIERS}（慢兜底 + 关寻珠，⛔ 新手被连环提示劝退）。
 *
 * 数值真源：本文件承载的是**触发时序**（表现反馈何时出现），判例同 K-052 ⇒ 落 `tuning`
 * 口径，⛔ 不进 `systems-index §3`；基线常量复用 `motion.ts` 既有导出（单一真源）。
 *
 * 硬约束（spec §3.1）：`RunFlowModifiers` ⛔ 不得包含 `lowMidComboGraceSec` /
 * `flowActionScoreBonus`（旧单 WXG-T-1346 废案字段）。
 *
 * 性能契约：零分配热点仅在局装配调用；`clamp` 返回新扁平对象，热路径⛔ 调用。
 */

import type { GameMode } from '../game/state.js';
import type { BeadGrid } from '../entities/grid.js';
import type { GridLayout } from '../config/tuning/board-camera.js';
import { IDLE_HINT_ENDGAME_DELAY_MS, IDLE_HINT_ENDGAME_MAX_MISPLACED, IDLE_HINT_SELECTED_DELAY_MS, LOCATE_HINT_COOLDOWN_MS } from '../config/tuning/motion-flight.js';
import { IDLE_HINT_DELAY_MS, type HintStyleTier } from '../config/tuning/motion-hint.js';


/** 一局生效的心流修饰器（只读扁平；构造后 ⛔ 就地改）。 */
export interface RunFlowModifiers {
  /** 无选中中盘兜底提示延迟（ms；钳位 `>= 4500`）。 */
  readonly idleDelayMs: number;
  /** 选中态中盘兜底提示延迟（ms；钳位 `>= 4500`）。 */
  readonly selectedIdleDelayMs: number;
  /** 残局触发阈值（统一对比 `grid.misplacedCount + tray.holdingCount`）。 */
  readonly idleEndgameMaxUnplaced: number;
  /** 残局停顿阈值（ms；残局加速腿，不受中盘钳位抬升）。 */
  readonly idleEndgameDelayMs: number;
  /** 左下主动「寻珠指路」启用门（0–1 阶 `false`；现网金样默认 `false`）。 */
  readonly locateEnabled: boolean;
  /** 主动寻珠冷却（ms；钳位 `>= 4500`）。 */
  readonly locateCooldownMs: number;
  /** S12 `定心印` 开局提示槽位（ms）；`null` = 未启用，首点即撤。 */
  readonly openingHintDelayMs: number | null;
  /** 提示强度档（`'B'` = 强提示；残局/危急可由宿主动态升档）。 */
  readonly hintStyleTier: HintStyleTier;
}

/** 硬钳位地板（spec §3.1 逐字）：个人修饰器 ⛔ 越过此线加速提示。 */
export const FLOW_MODIFIER_CLAMPS = Object.freeze({
  minMidgameIdleMs: 4500,
  minSelectedIdleMs: 4500,
  minLocateCooldownMs: 4500,
});

/** 0 阶双态防退坑保底（每日/冲刺统一基准；spec §3.1；`[WXG-T-1424 · D2=C]` 主动寻珠常驻默认开启）。 */
export const TIER0_FLOW_MODIFIERS: RunFlowModifiers = Object.freeze({
  idleDelayMs: 10000,
  selectedIdleDelayMs: 10000,
  idleEndgameMaxUnplaced: 4,
  idleEndgameDelayMs: 8000,
  locateEnabled: true,
  locateCooldownMs: 7000,
  openingHintDelayMs: null,
  hintStyleTier: 'A',
});

/**
 * 向后兼容既有测试的默认基线：现网 `motion.ts` 常量经 {@link clampRunFlowModifiers}
 * 钳制（`IDLE_HINT_DELAY_MS` 已同数上调为 4500 基线、`LOCATE_HINT_COOLDOWN_MS 4000 → 4500`），
 * `[WXG-T-1424 · D2=C / hint-feedback-ux-spec §2]` `locateEnabled` 默认 `true`（主动寻珠钮常驻，
 * 受冷却控制，不打断点击 / 不代落子）。
 */
export const DEFAULT_RUN_FLOW_MODIFIERS: RunFlowModifiers = Object.freeze(
  clampRunFlowModifiers({
    idleDelayMs: IDLE_HINT_DELAY_MS,
    selectedIdleDelayMs: IDLE_HINT_SELECTED_DELAY_MS,
    idleEndgameMaxUnplaced: IDLE_HINT_ENDGAME_MAX_MISPLACED,
    idleEndgameDelayMs: IDLE_HINT_ENDGAME_DELAY_MS,
    locateEnabled: true,
    locateCooldownMs: LOCATE_HINT_COOLDOWN_MS,
    openingHintDelayMs: null,
    hintStyleTier: 'A',
  }),
);

/** 模式策略（spec §3.1）：`tier0-fixed` 忽略个人阶与印记；`baseline` 只给基础提示；`personal-clamped` 个人修饰器经钳位。 */
export const FLOW_MODE_POLICY = Object.freeze({
  normal: 'personal-clamped',
  zen: 'baseline',
  daily: 'tier0-fixed',
  sprint: 'tier0-fixed',
} as const satisfies Record<GameMode, 'personal-clamped' | 'baseline' | 'tier0-fixed'>);

/** 三项地板钳位（残局加速腿原样保留；返回新对象，⛔ 不改入参）。 */
export function clampRunFlowModifiers(mods: RunFlowModifiers): RunFlowModifiers {
  return {
    idleDelayMs: Math.max(mods.idleDelayMs, FLOW_MODIFIER_CLAMPS.minMidgameIdleMs),
    selectedIdleDelayMs: Math.max(mods.selectedIdleDelayMs, FLOW_MODIFIER_CLAMPS.minSelectedIdleMs),
    idleEndgameMaxUnplaced: mods.idleEndgameMaxUnplaced,
    idleEndgameDelayMs: mods.idleEndgameDelayMs,
    locateEnabled: mods.locateEnabled,
    locateCooldownMs: Math.max(mods.locateCooldownMs, FLOW_MODIFIER_CLAMPS.minLocateCooldownMs),
    openingHintDelayMs: mods.openingHintDelayMs,
    hintStyleTier: mods.hintStyleTier,
  };
}

/**
 * 模式 × 个人原始修饰器 → 本局生效值。
 * 每日/冲刺 ⇒ 恒 0 阶基准（与 `raw` 逐字节无关）；禅 ⇒ 基础默认（忽略个人阶与 S12）；
 * 普通 ⇒ `raw` 叠到默认基线后整体钳位。
 */
export function resolveRunFlowModifiers(mode: GameMode, raw?: Partial<RunFlowModifiers>): RunFlowModifiers {
  if (mode === 'daily' || mode === 'sprint') return TIER0_FLOW_MODIFIERS;
  if (mode === 'zen') return DEFAULT_RUN_FLOW_MODIFIERS;
  if (raw === undefined) return DEFAULT_RUN_FLOW_MODIFIERS;
  return clampRunFlowModifiers({ ...DEFAULT_RUN_FLOW_MODIFIERS, ...raw });
}

/**
 * `[WXG-T-1351 · spec §2.5 Delta-1]` 错点/盲点直给轻提示双闸门（防故意连错刷雷达）：
 * 须同时满足 `nowMs - lastValidActionMs >= 2500` **且**
 * `nowMs - lastAnyHintMs >= max(4500, rank <= 1 ? 6000 : locateCooldownMs)`。
 * 纯函数，确定性 `nowMs` 入参（⛔ `Date.now()`）。
 */
export function canTriggerErrorHint(
  nowMs: number,
  lastValidActionMs: number,
  lastAnyHintMs: number,
  rank: number,
  locateCooldownMs: number,
): boolean {
  const sharedCooldownMs = Math.max(4500, rank <= 1 ? 6000 : locateCooldownMs);
  return nowMs - lastValidActionMs >= 2500 && nowMs - lastAnyHintMs >= sharedCooldownMs;
}

/**
 * `[WXG-T-1351 · spec §2.5 Delta-2]` 异形边缘 `void` 取消选中保护带宽度（px）：
 * `clamp(cellScreenPx * 1.5, 14, 28)`（`cell=20` ⇒ `28px`）。
 */
export function voidGuardBandPx(cellScreenPx: number): number {
  return Math.min(28, Math.max(14, cellScreenPx * 1.5));
}

/**
 * `[WXG-T-1351 · spec §2.5 Delta-2]` 点击点是否已越过最邻近非 `void` 格矩形的保护带：
 * 遍历全部非 `void` 格取「点到格矩形边界最小欧氏距离」，仅 `dist >= voidGuardBandPx(layout.cell)`
 * 返回 `true`（紧贴异形轮廓缝隙内的 `void` 点击返回 `false`，静默吸收、绝不误卸锚珠）。
 */
export function isVoidTapBeyondGuardBand(
  tapX: number,
  tapY: number,
  grid: BeadGrid,
  layout: GridLayout,
): boolean {
  if (!Number.isFinite(tapX) || !Number.isFinite(tapY)) return false;
  const band = voidGuardBandPx(layout.cell);
  let minDist = Infinity;
  for (let row = 0; row < grid.rows; row += 1) {
    const top = layout.top - row * layout.pitch;
    const bottom = top - layout.cell;
    for (let col = 0; col < grid.cols; col += 1) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void) continue;
      const left = layout.left + col * layout.pitch;
      const right = left + layout.cell;
      const dx = tapX < left ? left - tapX : tapX > right ? tapX - right : 0;
      const dy = tapY < bottom ? bottom - tapY : tapY > top ? tapY - top : 0;
      const dist = dx === 0 ? dy : dy === 0 ? dx : Math.sqrt(dx * dx + dy * dy);
      if (dist < minDist) minDist = dist;
      if (minDist < band) return false;
    }
  }
  return minDist >= band;
}
