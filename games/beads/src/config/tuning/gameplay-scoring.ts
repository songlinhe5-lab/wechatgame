// [WXG-T-1372] Wave B1 拆分片：§3.10 冲刺连击、计分与 tuning 校验（原 `config/tuning/gameplay.ts`，由 barrel 重导出）。

import { BEAD_COLOR_MAX, GRID_MAX_COLS, GRID_MAX_ROWS, SPAWN_INTERVAL_MIN } from './board.js';

import { DESIGN_H, DESIGN_W } from './layout.js';

import { LEVEL_TIME_MIN } from './gameplay-timer.js';

// ──────────────────────────────────────────────────────── §3.10 sprint (C1–C8)
/** Sprint run length (s); legal [90, 120], out-of-range falls back to default (C1). */
export const SPRINT_TIME_DEFAULT = 120;
export const SPRINT_TIME_MIN = 90;
export const SPRINT_TIME_MAX = 120;
/** Combo window: max gap between two correct placements (s) (C2). */
export const COMBO_WINDOW_S = 5.0;
/** streak thresholds → ×2/×3/×5; multiplier cap ×5 (C3). */
export const COMBO_STREAK_TIERS = [2, 4, 7] as const;
/**
 * [WXG-T-1286 · v2.24] 普通关盘→托取回活跃期续窗量（**派生** = `COMBO_WINDOW_S / 2` = 2.5s，
 * 封顶 `COMBO_WINDOW_S`；零增 streak。⛔ 不进 §3，K-174 派生不二次登记）。
 */
export const COMBO_RETRIEVE_EXTEND_S = COMBO_WINDOW_S / 2;
/** [WXG-T-1286 · v2.24] Lv3 `+3` 里程碑步进（`streak > COMBO_STREAK_TIERS[2]` 后每 +3 触发一次）。 */
export const COMBO_MILESTONE_STEP = 3;
export const COMBO_TIER_MULTIPLIERS = [2, 3, 5] as const;
export const COMBO_MULT_MAX = 5;
/** Base score per correct placement, before the multiplier (C4). */
export const SCORE_PER_BEAD = 10;
/** Stage-completion time bonus (s) (C5). */
export const STAGE_BONUS_TIME = 15;
/** Stage-completion score = base + step × stageIndex (C5). */
export const STAGE_CLEAR_BONUS_BASE = 200;
export const STAGE_CLEAR_BONUS_STEP = 50;

/** Normal-mode settle score weights (C7, not shown in-run). */
export const SETTLE_STAR_WEIGHT = 1000;
export const SETTLE_RATIO_SCALE = 1000;
export const SETTLE_POWERUP_PENALTY = 50;
export const SETTLE_NO_EXPAND_BONUS = 200;
/**
 * `[WXG-T-1291 · v2.27]` 抬升单关历史最高分钳制上界（旧值 4200 = C7 四项权重派生上限）。
 * 消费方：存档 `settleBestByUid` 的逐值钳制上界（兼容 0–4200 老档无损保留）。
 */
export const SETTLE_SCORE_MAX = 999999;

// ──────────────────────────────── [WXG-T-1291 · v2.27] 心流四阶递减连击 + 关卡工坊分（§3.10）
/**
 * 普通关四阶连击阈值（Lv1 顺手 / Lv2 一气呵成 / Lv3 行云流水 / Lv4 匠心入微 Fever）。
 * `[WXG-T-1317]` 计数口径 = **逐颗正确归位珠**（一批 N 颗 = +N，不再按动作拍 +1）；
 * 门槛相应抬高并保持高阶加时总量（Lv3 4s + Lv4 6s + 里程碑 6×3s = 28s 封顶）。
 */
export const FLOW_COMBO_TIERS: readonly number[] = Object.freeze([15, 32, 55, 85]);
/** 对应 Lv0..Lv4 衰减窗口（秒），越高级越难维持。 */
export const FLOW_COMBO_WINDOWS_S: readonly number[] = Object.freeze([3.2, 3.0, 2.4, 1.9, 1.5]);
/** 对应 Lv0..Lv4 关卡落珠分倍率（封顶 ×5.0）。 */
export const FLOW_COMBO_MULTIPLIERS: readonly number[] = Object.freeze([1.0, 1.5, 2.5, 4.0, 5.0]);
/** 盘→托取回在活跃连击期内至多续 1 次当前档窗口的 40%（封顶当前档窗口，零增 streak）。 */
export const FLOW_COMBO_RETRIEVE_EXTEND_RATIO = 0.4;
/** 盘内直填精准落子单拍得分加成。 */
export const FLOW_COMBO_DIRECT_FILL_MUL = 1.2;
/** Lv3 首次达成奖励时间（秒）。 */
export const FLOW_COMBO_BONUS_SEC_LV3 = 4;
/** Lv4 首次达成奖励时间（秒）。 */
export const FLOW_COMBO_BONUS_SEC_LV4 = 6;
/** Lv4 之后每 +15 颗（循逐颗计数口径）触发里程碑（`100 / 115 / 130…`）。 */
export const FLOW_COMBO_MILESTONE_STEP = 15;
/** Lv4 里程碑奖励时间（秒）。 */
export const FLOW_COMBO_MILESTONE_BONUS_SEC = 3;

/** 普通关单颗归位基础分。 */
export const LEVEL_SCORE_PER_BEAD = 100;
/** 结算余时占比速度奖满额。 */
export const LEVEL_SCORE_SPEED_SCALE = 1500;
/** 3★ 满星技艺奖。 */
export const LEVEL_SCORE_STAR3_BONUS = 1000;
/** 零道具无瑕技艺奖。 */
export const LEVEL_SCORE_NO_POWERUP_BONUS = 500;
/** 未扩托盘技艺奖。 */
export const LEVEL_SCORE_NO_EXPAND_BONUS = 300;
/** 从容一局（1★ 封顶）关卡分系数。 */
export const LEVEL_SCORE_CALM_MUL = 0.5;
/** 关卡难度系数（`level.tier` 0=简单 / 1=中等 / 2=难 / 3=超难）。 */
export const LEVEL_SCORE_TIER_MULS: readonly number[] = Object.freeze([1.0, 1.25, 1.55, 1.9]);
/** Boss 关难度系数（覆盖 `tier` 系数）。 */
export const LEVEL_SCORE_BOSS_MUL = 2.2;
/** 进场选档挑战乘区（1★=1.0 / 2★=1.15 / 3★=1.3）。 */
export const LEVEL_SCORE_CLOCK_MULS: readonly number[] = Object.freeze([1.0, 1.15, 1.3]);

function clampIntRange(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  const n = Math.floor(v);
  return n < lo ? lo : n > hi ? hi : n;
}

/** 动作拍 streak → 心流档位（0..4）：达到 `FLOW_COMBO_TIERS` 第 i 档 ⇒ i+1。 */
export function flowComboTierForStreak(streak: number): number {
  if (!Number.isFinite(streak)) return 0;
  const n = Math.floor(streak);
  let tier = 0;
  for (let i = 0; i < FLOW_COMBO_TIERS.length; i++) {
    if (n >= FLOW_COMBO_TIERS[i]!) tier = i + 1;
  }
  return tier;
}

/** 档位 → 当前窗口（秒）；`tier` 钳 `[0, 4]`。 */
export function flowComboWindowForTier(tier: number): number {
  const t = clampIntRange(tier, 0, FLOW_COMBO_WINDOWS_S.length - 1);
  return FLOW_COMBO_WINDOWS_S[t]!;
}

/** 档位 → 落珠分倍率；`tier` 钳 `[0, 4]`。 */
export function flowComboMultiplierForTier(tier: number): number {
  const t = clampIntRange(tier, 0, FLOW_COMBO_MULTIPLIERS.length - 1);
  return FLOW_COMBO_MULTIPLIERS[t]!;
}

/** 单拍心流落珠分（`placedCount × 100 × 倍率 ×（直填 ? 1.2 : 1）`，四舍五入）。 */
export function computeFlowBeatPoints(placedCount: number, tier: number, isDirectFill: boolean): number {
  const count = Number.isFinite(placedCount) ? Math.max(0, placedCount) : 0;
  return Math.round(
    count * LEVEL_SCORE_PER_BEAD * flowComboMultiplierForTier(tier) * (isDirectFill ? FLOW_COMBO_DIRECT_FILL_MUL : 1),
  );
}

/** 关卡难度系数：Boss 覆盖 `LEVEL_SCORE_BOSS_MUL`，否则 `tier` 钳 `[0, 3]` 查表。 */
export function levelDifficultyMultiplier(levelTier: number, isBoss: boolean): number {
  if (isBoss) return LEVEL_SCORE_BOSS_MUL;
  const t = clampIntRange(levelTier, 0, LEVEL_SCORE_TIER_MULS.length - 1);
  return LEVEL_SCORE_TIER_MULS[t]!;
}

/** 进场选档挑战乘区：`entryTier` 钳 `[1, 3]` 查表。 */
export function clockTierMultiplier(entryTier: number): number {
  const t = clampIntRange(entryTier, 1, LEVEL_SCORE_CLOCK_MULS.length);
  return LEVEL_SCORE_CLOCK_MULS[t - 1]!;
}

/** 普通关新版 C7「关卡工坊分」输入参数。 */
export interface NormalLevelScoreParams {
  readonly runPoints: number;
  readonly stars: number;
  readonly ratio: number;
  readonly powerupsUsed: number;
  readonly expandUsed: boolean;
  readonly levelTier: number;
  readonly isBoss: boolean;
  readonly entryTier: number;
  readonly calmMode: boolean;
}

/**
 * `[WXG-T-1291 · v2.27]` 普通关新版 C7「关卡工坊分」：
 * `round((连击落珠分 + 速度奖 + 技艺无瑕奖) × 难度系数 × 选档乘区)`，钳 `[0, SETTLE_SCORE_MAX]`。
 */
export function computeNormalLevelScore(params: NormalLevelScoreParams): number {
  const runPoints = Number.isFinite(params.runPoints) ? Math.max(0, params.runPoints) : 0;
  const ratio = Number.isFinite(params.ratio) ? Math.max(0, Math.min(1, params.ratio)) : 0;
  const stars = Number.isFinite(params.stars) ? Math.max(0, params.stars) : 0;
  const powerupsUsed =
    Number.isFinite(params.powerupsUsed) && params.powerupsUsed > 0 ? Math.floor(params.powerupsUsed) : 0;
  const raw =
    runPoints +
    Math.round(ratio * LEVEL_SCORE_SPEED_SCALE) +
    (stars >= 3 ? LEVEL_SCORE_STAR3_BONUS : 0) +
    (powerupsUsed <= 0 ? LEVEL_SCORE_NO_POWERUP_BONUS : 0) +
    (!params.expandUsed ? LEVEL_SCORE_NO_EXPAND_BONUS : 0);
  const mul =
    levelDifficultyMultiplier(params.levelTier, params.isBoss) *
    clockTierMultiplier(params.entryTier) *
    (params.calmMode ? LEVEL_SCORE_CALM_MUL : 1);
  const score = Math.round(raw * mul);
  return score < 0 ? 0 : score > SETTLE_SCORE_MAX ? SETTLE_SCORE_MAX : score;
}

/** One sprint stage's mechanical parameters (C6 ladder rung). */
export interface StageParams {
  /** Distinct colours on the stage pattern. */
  readonly colors: number;
  /** Fillable-cell target for the stage. */
  readonly cells: number;
  /**
   * Spawn interval for the stage (s). ⛔ v1.22 作废（C6 供料间隔公式段随供料关停
   * 失去消费方，WXG-T-136）：stage 切换后新错位布置改由 `misplaced` 交换构造生成
   * （systems-index §3.10f / §3.13），无供料可注入。公式与死值保留（供料复活零成本）。
   */
  readonly interval: number;
}

/**
 * C6 ladder — stage `n` (0-based) parameters, endpoints aligned to §3.2/3.3/3.4.
 * ⛔ v1.22：`interval` 段作废（同上），`colors` / `cells` 两段现行有效。
 */
export function stageParamsFor(n: number): StageParams {
  const index = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return {
    // §3.2 v1.55 抬上限后本式的封顶由 10 变 35（高梯级不再在 10 色处触顶）。
    // 现网不可观测：`buildStagePattern` 另有 `min(params.colors, 池图案实际色数)`
    // 二次钳制，而池 = 已入库 8 关（实测最大 8 色）⇒ 冲刺实际仍 ≤8 色。
    // 是否另冻 `SPRINT_COLORS_MAX` = 正本 §7-Q3，推荐 丙（挂账），本单不发明新值。
    colors: Math.min(3 + Math.floor(index / 2), BEAD_COLOR_MAX),
    cells: Math.min(30 + 10 * index, GRID_MAX_COLS * GRID_MAX_ROWS),
    interval: Math.max(6.0 - 0.5 * index, SPAWN_INTERVAL_MIN),
  };
}

/** Stage-clear score bonus for the stage that was just completed (C5). */
export function stageClearBonus(stageIndex: number): number {
  return STAGE_CLEAR_BONUS_BASE + STAGE_CLEAR_BONUS_STEP * stageIndex;
}

/** Tuning bundle handed to the game (mirrors the breakout `BreakoutTuning` shape). */
export interface BeadsTuning {
  readonly width: number;
  readonly height: number;
  /** Sprint run length after C1 validation (out-of-range overrides fall back). */
  readonly sprintTime: number;
}

export const DEFAULT_TUNING: BeadsTuning = {
  width: DESIGN_W,
  height: DESIGN_H,
  sprintTime: SPRINT_TIME_DEFAULT,
};

/** C1 validation: sprint time overrides outside [90, 120] fall back to default. */
export function validatedSprintTime(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return SPRINT_TIME_DEFAULT;
  if (value < SPRINT_TIME_MIN || value > SPRINT_TIME_MAX) {
    return SPRINT_TIME_DEFAULT; // BOOT rejects the override, falls back (score-combo §6)
  }
  return value;
}

// ───────────────────────────────── [WXG-T-1202 · TODO-AD-01] 局内激励失败轻提示
/** 激励广告错误/不可用统一友好提示（`skipped` 用户主动关闭不弹）。 */
export const AD_UNAVAILABLE_HINT = '广告暂不可用，请稍后再试';
/** 轻提示可见时长（ms），与 `_showHint` ttl 通道同口径。 */
export const AD_UNAVAILABLE_HINT_MS = 2200;
/** `[WXG-T-1248]` 托管日限耗尽拒拉广告的轻提示文案（暂停面板点托管时弹）。 */
export const ASSIST_AD_EXHAUSTED_HINT = '今日托管次数已用完';

// ───────────────────────────────── [WXG-T-1317] 关卡耗时遥测端点
/**
 * beads-studio VPS `POST /api/telemetry/level-clear`（接收客户端 `HttpBatchSink` 批量信封）。
 * **部署配置，非 §3 玩法数值**：空串（默认）⇒ `BeadsSinkWirePlugin` 不挂 `HttpBatchSink`，
 * 零请求零行为；上线前填 VPS 基址，并在微信后台把该 HTTPS 域名加入 request 合法域名白名单
 *（开发/体验版可勾「不校验合法域名」先跑通）。
 */
export const TELEMETRY_ENDPOINT = '';

// ──────────────────────────────────────────────────────── §3.7 stars & settle

/** 档位数（1★/2★/3★）。 */
export const STAR_TIER_COUNT = 3;

/**
 * **档间最小可感差（§3.7 v1.82 新增 · 数值 `[待 playtest]`）** —— 由 WXG-T-350 体检 R-2 /
 * WXG-T-353 逐关实算引入：系数 ×0.85 / ×0.70 遇短关时 2★ 与 3★ 会塌成同一个数（L00001 甚至
 * 三档全塌）⇒ 档内计时判星失去梯度（v1.78 星制下这是唯一升星通道 ⇒ 塌缩即高星无从取得；原句曾写作「高星只能靠时间流（`PLAY_STREAK_STAR_UP_SECONDS`）」，该常量从未存在，2026-10-23 WXG-T-358 核实后删去）。
 * 4 s = 按「L00008 两线只差 1 s ≈ 无梯度」反推的最小可感差，**无试玩依据**，
 * 待 playtest 校准（沿 `SPRINT_K_CURVE` 的 `[待 playtest]` 口径；ponytail: 先保证有梯度，不先调曲线）。
 */
export const STAR_TIER_MIN_GAP = 4;

/**
 * **按档地板（§3.7 v1.82）** = `[LEVEL_TIME_MIN, −GAP, −2×GAP]` = `[30, 26, 22]`。
 *
 * ⚠ 与 `LEVEL_TIME_MIN` 的分工（WXG-T-353 实搜确认：两值此前是**同一个常量兼两职**）：
 * - `LEVEL_TIME_MIN` = **关表 `time` 字段的合法下界**（`levels.ts` 校验、`level-import.ts` 的
 *   `measuredLevelTime` 钳制），⛔ 不随本组改动——改了会连带放宽关表合法区间；
 * - 本组 = **三档时钟各自的地板**，允许 2★/3★ 低于 30 s（用户 2026-10-22 选「丙」即含此裁定）。
 * ⇒ 1★ 地板仍 = `LEVEL_TIME_MIN`，所以「关表 `time` = 1★ 时钟」的单一真源语义（v1.76）不破。
 */
export const STAR_TIER_FLOOR = [
  LEVEL_TIME_MIN,
  LEVEL_TIME_MIN - STAR_TIER_MIN_GAP,
  LEVEL_TIME_MIN - STAR_TIER_MIN_GAP * 2,
] as const;

/**
 * 本局应开哪一档（§3.7 v1.78 单条件闸门）。**没有“选档”操作**——合法档唯一，由本关
 * 历史最高星推导：**档 = min(3, 历史最高 + 1)**（用户 2026-10-16 裁定，star-collect-rule R5）。
 *
 * 旧双条件 (b)「上一关同档已过」腿已删（订正声明 K-053：判据源从 §3.7 v1.50 换为
 * v1.78）：单条件下不再需要首关豁免——每关自成链，`starsByLevel` 仍是历史最高，
 * 存档零改动。
 *
 * @param starsThisLevel 本关历史最高星（新档传 0）。
 */
export function nextTierFor(starsThisLevel: number): number {
  const bySelf = Math.floor(starsThisLevel) + 1;
  return Math.max(1, Math.min(STAR_TIER_COUNT, bySelf));
}

// ───────────────────────── §3.5 / §3.7 v2.23 从容一局（WXG-T-1270，用户 2026-12-10 拍板 D-6）
/**
 * 同一普通关连续超时失败触发「从容一局」的阈值（§3.5 v2.23 原子行）。
 * 连败记账**纯内存**（⛔ 不入长期存档 `save-schema.ts`）；仅 `mode === 'normal'` 且非回放
 * 沙箱进 `game-over` 时记账；过关清零、装配换关清零；`daily` / `zen` / `sprint` 恒不触发。
 */
export const CALM_MODE_FAIL_STREAK = 2;
/**
 * 从容一局 1★ 时钟放大倍率（§3.5 v2.23 原子行）：`calmSecondsFor = min(round(T₁ × 本值),
 * LEVEL_TIME_MAX)`。⛔ **运行期局内缩放，绝不改写关卡 JSON `time` 字段**，也不受 LV-04
 * 普通关入关 600s 候选顶拦断（bot 仿真 §3.2：BOSS 最高 864→1037s、L00206 569→683s 零越界）。
 */
export const CALM_MODE_TIME_MULTIPLIER = 1.2;
/**
 * 从容一局过关星级硬封顶（§3.7 v2.23 原子行）：`computeClearStars(..., calmMode = true)`
 * 直接返回本值（优先级高于 `revived` 保底与用时三线）；零额外豆 / 零免费道具。
 */
export const CALM_MODE_STAR_CAP = 1;

/** Demo level count（**§3.7 v1.46 pre-release 重置第二批**：原 demo 8 关已按用户裁定移出，关表改由
 * beads-studio 生成的盘逐张入关重建，本值**随表走 = 当前关数**（先例 = v1.43 随入关 9→10）；
 * **2026-09-22 已入满 8 张**（`L00001..L00008`，均 studio 产物、`time` 全来自真引擎实测）⇒ 回到 v1.44 关数基线，
 * 但**内容全换**（旧 demo 1–8 关的 playtest 校准值已脱离关表）。uid 5 位零填充与区间 5–10 不变，
 * 见 `level-content-pipeline.md` §1.2 v0.7。
 * ⚠️ 再入/再移出关时本值需同步改，否则 `levels.test` / `misplaced-assembler.test` / `level-import.test` 三处断言即红。
 * **8 → 9（WXG-T-231，2026-10-02 用户拍板「A」）**：第 9 张由 `81b08ed`（WXG-T-203 关卡表 pre-release
 * 全量重置，uid 序号改 5 位）入关（`L00009`/`studio-8-f857`，palette `artkal-s`）时漏同步 ⇒ 3 处断言红至今。
 * ⚠️ **本值设计上「随表走」而关表由 beads-studio 逐张入关重建 ⇒ 9 是中途态、漂移必然复发**
 * ⇒ 已同批在 `tools/scripts/sync-levels-data.mjs` 加门禁断言⑤：声明了 `DEMO_LEVEL_COUNT` 的游戏，
 * 该值必须 == manifest `entries` 数，不等即 `levels:check` 硬红（此前只有事后单测红，无生成期拦截）。 */
export const DEMO_LEVEL_COUNT = 207;
/**
 * 单关满星数（§3.7 星级 1–3 语义）。`computeClearStars` 的上限、S8 存档
 * `stars` 数组的逐项钳制上界（save-progress §2.2/§6）、通关画面总览的分母共用它。
 */
export const STAR_MAX = 3;

/**
 * C7 normal-mode settle score (not shown in-run; for ranking/segments).
 * `settleScore = stars×1000 + round(ratio×1000) − powerupsUsed×50 + (未用扩展 ? 200 : 0)`
 */
export function normalSettleScore(
  stars: number,
  ratio: number,
  powerupsUsed: number,
  expandUsed: boolean,
): number {
  const s = Math.max(0, Math.min(3, Math.floor(stars)));
  const r = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  const p = Number.isFinite(powerupsUsed) && powerupsUsed > 0 ? Math.floor(powerupsUsed) : 0;
  return (
    s * SETTLE_STAR_WEIGHT +
    Math.round(r * SETTLE_RATIO_SCALE) -
    p * SETTLE_POWERUP_PENALTY +
    (expandUsed ? 0 : SETTLE_NO_EXPAND_BONUS)
  );
}
