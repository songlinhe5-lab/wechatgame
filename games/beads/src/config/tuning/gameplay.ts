// [WXG-T-1372] Wave B1 拆分片：薄重导出桶 + 正则直读常量本体（原 `config/tuning/gameplay.ts`）。
//
// ⚠ 本文件必须原样保留以下声明（均被源码正则直读，不可迁入子片）：
// - `DIFFICULTY = Object.freeze(...)`：`games/beads/tests/difficulty.test.ts:140`
// - `LEVEL_TIME_MAX` / `SEC_PER_TAP_BY_TIER` / `STAR_TIER_K`：`tools/scripts/calibrate-level-timing.test.mjs:176,185`
// 依赖它们的派生函数（`levelTimeFor` / `tierSecondsFor` / `calmSecondsFor` / `computeClearStars`）随常量同置，避免薄桶与子片循环依赖。

import { LEVEL_TIME_DEFAULT, LEVEL_TIME_MIN, LEVEL_TIME_PER_PAIR, REVIVE_STAR_CAP } from './gameplay-timer.js';
import {
  CALM_MODE_STAR_CAP,
  CALM_MODE_TIME_MULTIPLIER,
  STAR_TIER_COUNT,
  STAR_TIER_FLOOR,
} from './gameplay-scoring.js';

/**
 * Level time legal maximum (s) —— **§3.5 v2.29 结构硬顶 1200 → 900**（WXG-T-1322，用户
 * 2026-12-17 拍板「极限时间不超过人能忍受的一局」；普通关门禁另控 ≤600s / 2★≤480 / 3★≤360，
 * BOSS ≤900s / 2★≤720 / 3★≤540）。现库 207 关最大 `time` 864s ⇒ 零越界、零钳位；规模闸收至
 * `900 ÷ 3.0 = 300` 批量动作；派生 `REPLAY_SEEK_MAX_MS` 同批 1200000 → 900000（`tuning/replay.ts`）。
 *
 * 历史（v1.47 开发期放宽注留档）：**§3.5 v1.47 开发期临时放宽 420 → 2500**（用户 2026-09-22
 * 拍板「改成 2500，我先验证玩法，时间上线需要再调整」）。
 *
 * **为何改**：规模闸 `taps × SEC_PER_TAP ≤ LEVEL_TIME_MAX` 等价于「点击数硬顶 = 本值 ÷ 3.6」；
 * 420 ⇒ 116 击，而全错位盘实测 `taps ≈ 0.65 × 错位珠数`（初始零洞 ⇒ 每颗都要挖+填两遍），
 * ⇒ 全错位盘只能做到 ~178 颗珠。一张 31×31 大色块图（M=828、同色相邻率 0.843）实测 540 击
 * = 1944s 被拒 —— **闸在系统性误杀「大色块 + 全错位」这类真正成片的盘**。
 *
 * 旧 2500 的性质 = 开发期验证档，不是产品值；**v2.13 已按协议回调至 1200，v2.29 进一步收敛到 900**（取证与回调协议
 * `levels-spec §5.0.1`）。ponytail: 未做分档预算（普通 600 / BOSS 900）——分档顶需先定
 * 「大盘 3★ 与失败页激励位怎么算」，属玩法裁定，留真机样本定案批（草案 §3 门槛）。
 *
 * **连带漂移（已登记 §6 v1.47）**：难度分 `D = round(100 × T / LEVEL_TIME_MAX)` 的分母是本值，
 * 改档后一切 D 读数缩水 ≈6×（旧 420s 顶格盘 D100 → D17）⇒ **D 不可跨档比较**，
 * 历史报告里的 D 值仅作当时档位记录。
 */
export const LEVEL_TIME_MAX = 900;

/**
 * **按点击定价**（公式 v1.0，2026-11-25 用户拍板）：2★ 档「每点击秒数」，按四档难度取斜率。
 *
 * 为何换自变量：旧口径按 `steps`（批量动作）定价，而人类耗时跟的是点击。现池 `taps ÷ steps`
 * 跨 **2.07–4.00** ⇒ 同一星级落到不同关的实际节奏差 1.7 倍：3★ 需 0.71–1.20 s/点击，
 * 碎盘 P03 只要 0.72（已低于八关实测人类最快 0.81 ⇒ 正常手速拿不到），块状大盘 L00029
 * 反而 1.20（偏松）。用户 2026-11-25 试玩反馈「简单关偏松、难关偏紧」。
 *
 * 锚值 = 2026-09-23 八关实测 `s/点击` 中位 **1.13**（0.81–1.36，`levels-spec §5.0.1`）；
 * 四档斜率 = 用户 2026-11-25 选「标准」：简单收紧 ~10%、难/超难放宽 5–20%。
 * ⛔ 属设计档、不是回归拟合，全组 `[待 playtest]`（已试玩关仍按 §5.0.1 用实测 `t_act` 覆盖）。
 *
 * 公式：`need = ceil(taps × 本值)`；`time = clamp(ceil(need ÷ STAR_TIER_K[1]), MIN, MAX)`。
 * `taps` = bot 基础档（12 槽）实测成功点击数；托盘容量主要改「批量动作数」，
 * 不改「每颗珠各点一次」的量级 ⇒ 点击口径对容量轴不敏感。
 *
 * ── 2026-11-25 · A01 九关实测后整体回调（斜率 v1.1，WXG-T-1075，用户令「按 2★ 数据整体调整斜率」）──
 * 四档 `[1.00, 1.13, 1.28, 1.42]` → **[0.79, 0.89, 1.01, 1.12]**。依据：A01 P01–P09 首通实测
 * （82/86/88 + 70/166/226/147/339/334s，同一玩家 harness；T-1069/T-1072 已按「实测 = 2★」逐关落库），
 * 折回 s/点击 = `t_act ÷ bot taps`：tier0 ≈ 0.78（n=3）/ tier1 0.87（n=3）/ tier2 1.13（n=2）/
 * tier3 0.94（n=1），九关总均值 **0.906**；现役四档在同九关的加权均值 1.152 ⇒ 统一缩放 **0.7867**。
 * ⚠ 原生分档均值**非单调**（tier2 1.13 > tier3 0.94）且 tier2/tier3 仅 2/1 样本 ⇒ 不直取分档均值，
 * 取统一缩放以保四档相对形状；tier3 的 1.12 仍是单样本先验。全部 `[待 playtest]`。
 */
/**
 * 四档 2★ 秒/点击（2026-12-02 第一稿，基于 T0–T3 全四档 12/24/48 槽真人实测定稿）：
 * 配合 `MIN_SEC_PER_BEAD_BY_TIER`（按豆数保底），保证 1★ 留 +25%~30% 容错。
 */
// 形态注（WXG-T-1184）：`Object.freeze([...]) + : readonly number[]`（沿 `TRAY_TIER_SLOTS` 先例），
// 使 `check:frozen-values` A 面可解本行进机械守（`Object.freeze([…] as const)` 形态解析不出）。
export const SEC_PER_TAP_BY_TIER: readonly number[] = Object.freeze([0.95, 1.00, 1.18, 1.23]);

/**
 * **时间按 k 定价**（§3.5 v1.23）：`clamp(k × LEVEL_TIME_PER_PAIR, MIN, MAX)`。
 * `k` 非有限 / 非正时按 `LEVEL_TIME_DEFAULT` 兜底（不产生 NaN 倒计时——NaN 永
 * 不到零 = 唯一失败条件永不触发，见 `levels.ts` 同款注释）。
 */
export function levelTimeFor(pairs: number): number {
  if (!Number.isFinite(pairs) || pairs <= 0) return LEVEL_TIME_DEFAULT;
  const raw = Math.floor(pairs) * LEVEL_TIME_PER_PAIR;
  return Math.max(LEVEL_TIME_MIN, Math.min(LEVEL_TIME_MAX, raw));
}

// ─────────────────────────────────────────── WXG-T-266 EP12-S5 难度分 DI（level-difficulty §3.1）
/**
 * 结构难度分 `DI` 公式系数（正本 = `games/beads/design/art/proposals/ui-style-redesign/level-difficulty.md` §3；
 * 实现 = `game/difficulty.ts::difficultyOf()`，全仓唯一）。
 *
 * ⛔ **不进 `systems-index §3`**（§6.1：判例同 `PAUSE_PANEL_H`，非玩法冻结常量）。
 * ⛔ **只用于「序」（陈列序 / 类别分带 / 单调守卫），不得用于「价」**（§1.2：DI 对 steps 绝对
 * 残差最大 ≈58%；定价继续走实测 `steps × SEC_PER_STEP`，本组零涉）。
 * 系数全部为**语义锚定值**（非回归拟合，§3.3：n=9 上拟合出 `c_C<0` 物理错误 ⇒ 拒绝拟合标定）。
 */
export const DIFFICULTY = Object.freeze({
  /** 每多 1 色 ⇒ 等效错位珠数 +10%（锚：长环心理难度 > 多个短对换，§3.13）。 */
  c_C: 0.10,
  /** 色数参考锚 = 入门图锚（使小色数 `f_C < 1` 得折扣）。 */
  C_REF: 5,
  /** 碎片度每高 0.1 ⇒ 等效珠数 +16%（锚：同色聚块可批量落子降步，T-186）。 */
  c_K: 1.60,
  /** 碎片度中位锚（聚块 `f_K < 1`、碎片 `f_K > 1`）。 */
  K_REF: 0.50,
  /** 防退化地板：`K→0`（近纯色块）时 `f_K` 不得归零（否则 DI=0 退化）。 */
  FK_FLOOR: 0.35,
  /** 色数因子钳位下界（C=1 ⇒ 0.60）。 */
  FC_LO: 0.60,
  /** 色数因子钳位上界（C≥15 ⇒ 2.00，外推区未实测，§8 B-1）。 */
  FC_HI: 2.00,
} as const);

/**
 * **三档时钟系数（§3.7 v1.50 冻结）**——星级 = 本局所选档位，**不再看剩余时间占比**。
 *
 * 旧 `STAR3_RATIO = 0.32` / `STAR2_RATIO = 0.12` 已**删除**（不是弃用，是删：让任何残留引用在
 * 类型检查上红）。删除动因：旧制把「失败压力（倒计时→广告）」与「效率奖励（星级）」
 * 焊在同一只时钟上，二者互相绑死：时钟调紧 ⇒ 人人看广告且 3★ 实质作废；调松 ⇒ 广告位不开张。
 * 拆成三只时钟后两条线各自成立（`levels-spec §5.0` 公式 v0.4 / `systems-index-changelog` v1.50）。
 *
 * 关卡 JSON 的 `time` 字段语义 = **1★ 档时钟**（不存三个数）；2★/3★ 由 `tierSecondsFor` 派生
 * ⇒ 单一真源，不会三个数各自漂移。
 *
 * **v1.82 补（WXG-T-353 · R-2）**：v1.50–v1.81 期间三档共用 `LEVEL_TIME_MIN` 一个地板 ⇒
 * 短关（`time` 30–37 s）的 2★/3★ 会双双触底塌成同一个数，现改为按档分设（见 `STAR_TIER_FLOOR`）。
 */
export const STAR_TIER_K = [1.00, 0.80, 0.60] as const;

/**
 * 本关 `time`（= 1★ 时钟）在第 `tier` 档实际给多少秒。
 * 地板按档取 `STAR_TIER_FLOOR`（§3.7 v1.82）⇒ 短关的 2★/3★ 不再双双钳到同一个 30。
 *
 * @param starTierK **单关覆盖**（可选，§3.7 v1.86）：缺省用全局 `STAR_TIER_K`。
 *   用途 = 「这一关的某一档要专门规划」（例：boss 关要求 3★ 必须开 48 槽才紧平衡）。
 *   仍走「`time` × 系数」同一算式 ⇒ `time` 仍是 1★ 时钟的单一真源（v1.76 不破），
 *   只是系数可按关取值。合法性由 `sync-levels-data.mjs` 生成期断言（3 个数 / [0]=1 / 严格递减）。
 */
export function tierSecondsFor(
  levelTime: number,
  tier: number,
  starTierK: readonly number[] = STAR_TIER_K,
): number {
  const t = Math.max(1, Math.min(STAR_TIER_COUNT, Math.round(tier)));
  const k = starTierK[t - 1] ?? STAR_TIER_K[t - 1] ?? 1;
  return Math.max(STAR_TIER_FLOOR[t - 1] ?? LEVEL_TIME_MIN, Math.round(levelTime * k));
}

/**
 * 从容一局的局内时钟总长（§3.5 v2.23，WXG-T-1270）：`min(round(T₁ × 1.2), LEVEL_TIME_MAX)`。
 * T₁ = 1★ 档时钟（`tierSecondsFor(levelTime, 1, starTierK)`，单一真源不另存数）；非法入参
 * 走 `tierSecondsFor` 自身的钳制链，不在此另立兜底（K-174：能派生不另写）。
 */
export function calmSecondsFor(levelTime: number, starTierK?: readonly number[]): number {
  return Math.min(
    Math.round(tierSecondsFor(levelTime, 1, starTierK) * CALM_MODE_TIME_MULTIPLIER),
    LEVEL_TIME_MAX,
  );
}

/**
 * §3.7 v1.78：**档内按实际用时判星**（三档时钟只收紧倒计时，不压星）。
 * 倒计时内完成 ⇒ 用时 `elapsed = total − remaining` 对**绝对三线**定星：
 * ≤ 3★ 线（= `tierSecondsFor(levelTime, 3)`）→ 3★；≤ 2★ 线 → 2★；其余 → 1★
 * （边界含 `≤`；三线不另存数，⛔ 零新常量，star-collect-rule R1–R3）。
 * 因此任意档位倒计时内完成都保底 1★；1★ 档快通可当场跳 3★。
 *
 * **续时保底（R4，用户裁定）**：本局用过激励视频加时（`revived`）⇒ stars = 进场档位星
 * （`tier`），⛔ 不按用时跳档——旧 v1.50「选档即定星」对本腿仍是真语义，对未续时腿作废。
 * `ratio` 仍输出，只供 `normalSettleScore` 的展示/排行分量，与判星无关。
 *
 * 订正声明（K-053 换形不换判据源）：旧签名 `(remaining, total, tier)` 的
 * 「星级 = 档位」语义整族作废（判据正本 = score-combo §8-1 v1.78 四臂族）。
 *
 * **v2.23 追加末参 `calmMode`（WXG-T-1270，用户 2026-12-10 拍板 D-6）**：从容一局
 * （§3.5/§3.7）过关**硬封顶** `CALM_MODE_STAR_CAP` = 1★——优先级高于 `revived` 保底与
 * 用时三线；`ratio` 计算方式不变（仍供结算展示）。
 */
export function computeClearStars(
  remaining: number,
  total: number,
  levelTime: number,
  tier: number,
  revived = false,
  /** 单关覆盖（§3.7 v1.86）；缺省 = 全局 `STAR_TIER_K`。 */
  starTierK?: readonly number[],
  /** 从容一局（§3.7 v2.23）：真 ⇒ 星级硬封顶 `CALM_MODE_STAR_CAP`。 */
  calmMode = false,
): { ratio: number; stars: number } {
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  if (calmMode) {
    return { ratio, stars: CALM_MODE_STAR_CAP };
  }
  if (revived) {
    return { ratio, stars: Math.max(1, Math.min(REVIVE_STAR_CAP, Math.round(tier))) };
  }
  const elapsed = total - remaining;
  if (elapsed <= tierSecondsFor(levelTime, 3, starTierK)) return { ratio, stars: 3 };
  if (elapsed <= tierSecondsFor(levelTime, 2, starTierK)) return { ratio, stars: 2 };
  return { ratio, stars: 1 };
}

export * from './gameplay-timer.js';
export * from './gameplay-tiers.js';
export * from './gameplay-powerups.js';
export * from './gameplay-scoring.js';
