// [WXG-T-1372] Wave B1 拆分片：生成期基数、心流目标与四档边界（原 `config/tuning/gameplay.ts`，由 barrel 重导出）。

// ──────────────────────────────── 生成期基数 / 珠数带（WXG-T-1136，用户 2026-11-29）
/**
 * **生成期 `base` 与「档位 ↔ 总珠数」双约束**（用户 2026-11-29：「base 在一个区间，生成后的总珠数
 * 每个难度也要在一个区间，不能 base 高、生成的珠子少，导致难度降低」）。
 *
 * - `base` = 画布边长（方盘 `cols=rows=base`；非方盘取 `max(rows, cols)`）。**全局区间** `[10, 64]`
 *   沿用 WXG-T-1063 的扫参界，防「超大画布 + 稀疏图形」。
 * - `TIER_N_MIN/MAX` = 按**档位**（色数档）给总珠数 N 的合法区间。档位只由色数 C 决定后，
 *   N 不再参与定档，但必须与本档「体量」相符：高 base 却只有零星可填格 ⇒ 时长与工作量被稀释，
 *   表现为「难度降低」。本组把 N 重新绑回档位，防止该退化。
 *
 * 取值来源 = 2026-11-29 现池 A02–A06 45 关实测（tier0 N141–463 / tier1 236–487 / tier2 270–659 /
 * tier3 638–1149），上下界各留余量；`[待 playtest]`，不因单次门禁读数回改（K-025 / K-192）。
 *
 * ⛔ **不进 `systems-index §3`**（生成期判据，同门禁⑦/DI 组先例，非玩法运行时冻结）。
 * 消费方 = `sync-levels-data.mjs` 门禁⑨（`checkTierScaleGate`）；legacy 冻结关（`LEGACY_UIDS`）豁免。
 */
export const BASE_SIDE_MIN = 10;
export const BASE_SIDE_MAX = 64;
export const TIER_N_MIN = Object.freeze([180, 300, 450, 660] as const);
export const TIER_N_MAX = Object.freeze([300, 450, 660, 960] as const);

/**
 * **心流难度分档基线目标**（P1 · T4，来源：`level-flow-calibration-report-20261130.md`）。
 *
 * 与既有 `TIER_N_MIN/MAX`（legacy 兼容硬闸）解耦：本组专供心流质量闸（`checkFlowQualityGate`）
 * 与开局破冰/视觉区分/托盘压力诊断使用（默认 WARN，设 `BEADS_FLOW_STRICT=1` 转硬红）。
 */
export interface FlowTierTarget {
  readonly nMin: number;
  readonly nMax: number;
  readonly cEffMin: number;
  readonly maxShareCap: number;
  readonly islandCap: number;
  readonly openingMinSize: number;
  readonly peakTrayMax12: number;
}

export const FLOW_TIER_TARGETS: readonly FlowTierTarget[] = Object.freeze([
  Object.freeze({ nMin: 140, nMax: 240, cEffMin: 3.2, maxShareCap: 0.40, islandCap: 0.02, openingMinSize: 5, peakTrayMax12: 8 }),
  Object.freeze({ nMin: 250, nMax: 380, cEffMin: 4.8, maxShareCap: 0.35, islandCap: 0.02, openingMinSize: 5, peakTrayMax12: 8 }),
  Object.freeze({ nMin: 400, nMax: 560, cEffMin: 7.0, maxShareCap: 0.28, islandCap: 0.05, openingMinSize: 4, peakTrayMax12: 10 }),
  Object.freeze({ nMin: 600, nMax: 850, cEffMin: 9.5, maxShareCap: 0.22, islandCap: 0.05, openingMinSize: 4, peakTrayMax12: 11 }),
]);

/** 章内同档或升档相邻关 2★ 时长最大允许跃迁倍率（防锯齿断崖）。 */
export const FLOW_SAWTOOTH_MAX_JUMP = 1.70;
/** 简单/中等档视觉区分门槛（CIE76 ΔE < 28 计为近色风险对）。 */
export const FLOW_CLOSE_DELTA_E_GATE = 28;
/** 双分量心流模型里用于额外认知罚时的近色阈值（ΔE < 25）。 */
export const FLOW_CLOSE_DELTA_E_TIMING = 25;
/** 开局破冰大块最少个数。 */
export const FLOW_OPENING_BLOBS_MIN = 2;
/** `[WXG-T-1168]` 全库（含 T2/T3）不可跌破的最小 CIE76 色距红线（ΔE < 22 一律硬拦）。 */
export const FLOW_CLOSE_DELTA_E_HARD_FLOOR = 22;
/** `[WXG-T-1168]` 章内普通相邻升档/同档关 2★ 时长硬拦倍率上限（(1.70, 2.00] 保留 WARN 观察哨）。 */
export const FLOW_SAWTOOTH_HARD_JUMP = 2.00;
/** `[WXG-T-1168]` 章末 BOSS（T2 → T3）2★ 时长结构性硬拦倍率上限（≤ 2.50× 不报假红）。 */
export const FLOW_BOSS_MAX_JUMP = 2.50;

/**
 * **双分量心流倒计时权重**（P0 A01 首通实测 `t_act` 拟合定标）。
 * 消费方：`level-import.ts::measuredLevelTimeByFlow`。
 */
export const FLOW_TIMING_WEIGHTS = Object.freeze({
  scanBase: 4.0,
  scanPerCeff: 0.6,
  dec0: 0.60,
  dec1: 0.18,
  exec: 0.425,
  zoom: 0.004,
  zoomBase: 26,
  closeBonus: 0.025,
  fatigueSlope: 0.12,
  fatigueKnee: 180,
  fatigueScale: 300,
  a1EasyMid: 1.25,
  a1HardExtreme: 1.18,
  a3Short: 0.82,
  a3Mid: 0.78,
  a3Long: 0.75,
  a3ShortMaxT2: 90,
  a3MidMaxT2: 240,
  humanBase: 4.0,
  humanExec: 0.38,
  humanDec: 0.75,
  humanSafetyMul: 1.08,
  t2Floor: 26,
  t3Floor: 22,
  starGapMinSec: 6,
  starGapRatio: 0.10,
});

// ─────────────────── WXG-T-997 方案 C 离散四档（阶段 0 裁定 §6.1）
/**
 * 四档边界、G(12) 修正与确定性主键位权的**初锚**。
 *
 * ⛔ **非 `systems-index §3` 冻结常量**（§5 第 60 行：DI 系数住 tuning 不进 §3，四档边界同理）；
 * ⛔ **全部 `[待 playtest]`**：无真机 / 无 playtest 读数，这些值是先验可复核的起点，不是标定结果。
 *    要冻结某一项须另走 §3 变更单，不得因门禁读数不顺而回改本组（K-025 / K-192）。
 * ⛔ 只用于「序」与「档」，不用于「价」：`pricing.steps` 仍是定价 / 门禁⑦ / 规模闸的唯一真源。
 *
 * WXG-T-999（2026-11-20 用户令「1/2/3」之 ①）：两处 G 修正阈值已由**用户追认**，不再是落码方代定；
 * 追认的是取值口径，**不是手感标定** ⇒ `[待 playtest]` 仍全部有效，不因追认而升级为冻结值。
 */
export const DIFFICULTY_TIERS = Object.freeze({
  /** 四档中文标签的**唯一真源**：UI 接界面时只读本组，⛔ 不在视图 / 生成页硬编第二份中文。 */
  LABELS: ['简单', '中等', '难', '超难'],
  /**
   * ── 旧口径（**仅存量关冻结档**用，WXG-T-1060）──
   * 档₀ 由 N 查表：N < 150 简单 / 150–299 中等 / 300–699 难 / ≥ 700 超难。
   * ⛔ 不得用于新关：新口径见下方 `COLOR_TIER_MAX_C`。
   */
  N_SIMPLE: 150,
  N_HARD: 300,
  N_EXTREME: 700,
  /** 旧口径：C ≥ 6 时在 N 档上再升一档（与 G 修正叠加后夹到 0–3）。 */
  C_PROMOTE: 6,
  /** 主序锁 12 槽；24 / 48 只出参考 G 值，不回写档。 */
  T_PRIMARY: 12,
  T_REFS: [12, 24, 48],
  /** G(12) ÷ ceil(N/12) 超此值升一档、低于此值降一档；G 修正整体至多 ±1。
   *  两值由用户 2026-11-20 追认（WXG-T-999），仍标 `[待 playtest]`：真机手感标定须另走变更单。
   *  ⚠ 仅旧口径（存量关）参与档位；新口径只用 C 与 N（用户 2026-11-26 令「难度和颜色数要有对应」）。 */
  G_PROMOTE_RATIO: 2,
  G_DEMOTE_RATIO: 1.25,
  /**
   * ── 色数硬定档（全库统一，用户 2026-11-29 裁定；WXG-T-1136 并入 A02–A05）──
   *
   * 用户原话：「超难才 6 色，这不太符合吧？……我说颜色上限 16 色，每个难度颜色需要有下限」。
   * 定档规则：简 4–5 色 / 中 6–8 色 / 难 9–11 色 / 超 12–16 色
   * （2026-12-17 裁定：超难常规制作选 12–14，15–16 为合法预留色不纳入常规选色；16 = `BEAD_COLOR_MAX`）；
   * 档位**只由色数落在哪个区间决定**，珠数 N 不参与定档（N 只决定时长与同档内排序）。
   *
   * 生效范围：除 `LEGACY_UIDS` 冻结关外全库生效（A02 起 + 缺省 uid 的合成盘）。
   * 旧 `D = C + N/250` 公式已退役：它允许 7 色 + 大珠数判「难」，与色带 9–11 冲突，
   * 且补到 9 色必越档界 ⇒ 无法同时满足「色数区间 + 档位」（WXG-T-1136 审计）。
   */
  /** 色数档上界：C≤5 简单 / ≤8 中等 / ≤11 难 / ≥12 超难（12–14 常规制作，15–16 合法预留）。 */
  COLOR_TIER_MAX_C: [5, 8, 11],
  /**
   * **存量关冻结名单**（2026-11-26 新口径生效时已落库的 27 关，= 当日 manifest 全集）。
   * 命中者沿用旧口径（N 档 + C≥6 + G 修正）算档 ⇒ A00 已验收档位、定价 `pricing.tier`
   * 与「章末 boss 必须超难」硬闸零扰动（先例 = 3 色关 uid 白名单豁免，levels-spec §2）。
   * ⛔ **不得追加**：A01 起全库走色数硬定档（`COLOR_TIER_MAX_C`）。
   * 本名单随旧章退役自然收缩，不新增条目。
   * 2026-11-28：L00029（A02 章末 boss）按 48 base / 8 色重做并改用新口径，移出本名单（27→26）。
   * 2026-11-28：L00022 / L00025 按小盘重做（15×15 / 18×18）并改用新口径，移出本名单（26→24）。
   * 2026-11-28：A02 全章按 简3/中3/难2/超1 重排，L00021/23/24/26/27/28 重做并改用新口径，
   *   移出本名单（24→18）。A02 现仅存 L00022 / L00025 不在名单（此前已移出）、P9 亦已移出。
   * 2026-11-29：A01 全章九关补色到各关声明档位色带（简4–5/中6–8/难9–12/超13–16）后
   *   改走色数硬定档，L00012–L00020 移出本名单（18→9）。
   * 2026-12-17：用户令取消 A00「曼陀罗」九关的 legacy 规则豁免（L00001–L00009 移出，9→0），
   *   全库 207 关统一走色数硬定档与门禁⑩–⑫。
   */
  LEGACY_UIDS: [] as readonly string[],
  /** 确定性主键位权：`di = tier×1e12 + N×1e8 + C×1e4 + G(12)`，人可按查表复算。 */
  KEY_TIER: 1e12,
  KEY_N: 1e8,
  KEY_C: 1e4,
  TIER_MAX: 3,
} as const);

/**
 * 环长分布 `cycleProfile` 的目标环长（v1.23 增补，**levels JSON 建议值、不冻结**）。
 * 环 = 「珠→格→珠」追踪链：`short` 全 2-环（短对换）、`mixed` 长短混合、
 * `long` 偏长环。k 相同下长环更难（心理难度），但**长环会让错位珠数 = k + 环数
 * 而非 2k**——与 levels-spec §2.1 恒等式冲突，故 8 关数据暂一律取 `short`
 * （恒等式与 §3 表「2k」优先），长环留给 playtest 调参。详见
 * `game/misplaced-assembler.ts` 文件头。
 */
export const CYCLE_LEN_SHORT = 2;
export const CYCLE_LEN_MIXED = 3;
export const CYCLE_LEN_LONG = 5;
