// [WXG-T-1372] Wave B1 拆分片：计时/失败与错位区间（原 `config/tuning/gameplay.ts`，由 barrel 重导出）。

// ──────────────────────────────────────────────────────── §3.5 timer / fail
/** Default level countdown (s); levels may override within [MIN, MAX]. */
export const LEVEL_TIME_DEFAULT = 300;
/**
 * Level time legal minimum (s).
 *
 * **v1.23 冻结变更 180 → 120**（WXG-T-138 提案 Q10，用户拍板；WXG-T-139 落码）：
 * 下沿随 `LEVEL_TIME_OVERRIDE = clamp(k × 45s, 120, 420)` 放宽——k = 1/2 的关
 * 定价 45/90 s，一律被钳到 120 s 下限（systems-index §3.5 合法区间 `[LEVEL_TIME_MIN, LEVEL_TIME_MAX]`，
 * 当时上沿为 420；现值见下行）。
 * 旧值 180 会让 L1–L4（120/120/120/135 s）在 BOOT 被自家校验器拒收。
 *
 * **§3.5 v1.50 冻结变更 120 → 30**（用户 2026-09-23 拍板）。动因：**三档时钟制**（§3.7 v1.50）下
 * 2★/3★ = 1★ × 0.85 / × 0.70，而八关 1★ 实测最短只 84s ⇒ 其 3★ 档 = 59s。旧下限 120s 会把小关的
 * **三档全钳成同一个 120s ⇒ 档位塌缩、星级体系直接失效**（单档时钳位只是“该关变松”，三档时是
 * “该关没有星级”）。历史：180 → 120（v1.23）→ 30（v1.50）。
 */
export const LEVEL_TIME_MIN = 30;

/**
 * 单位错位对的定价（s/对）——`LEVEL_TIME_OVERRIDE` 公式的系数（§3.5 v1.23 冻结）。
 * 8 关 k 曲线 [1,2,2,3,4,5,6,8] ⇒ 120/120/120/135/180/225/270/360 s。
 */
export const LEVEL_TIME_PER_PAIR = 45;

/**
 * 每个「批量动作」的秒数预算（§3.5 v1.50 冻结变更：**改名 `SEC_PER_TAP` → `SEC_PER_STEP` 并重锚**）。
 *
 * ⚠ **量纲变了，不是改数值**：旧自变量 = 「每次成功点击」（bot 四个公开命令返回 true 的计数，
 * 含选锚/选槽那一下）；新自变量 = **`refSteps` = 一个玩家可感知的批量动作**
 * （`直填 + 取回 + 落子` 三类之和，选锚并入被它服务的那个动作）。
 * 同一个盘两个数差≈2 倍 ⇒ 不改名不重锚就会让注释与代码说两套话。
 *
 * **取值 4.14 = 「等节奏平移」值（v0.6 / WXG-T-394，2026-10-25，用户选 A）**：
 * 旧 1.69 是八关 `t_act ÷ **BAC** 步数` 的中位数（2026-09-23），而 BAC = **取回优先**。
 * 该序在容量可变后失效：只要空槽就先囤货，把「直填 1 步/颗」换成「取回 + 逐颗落子 ≈2 步/颗」
 * ⇒ 步数随托盘容量**递增**（L5 12/24/48 槽 = 64/68/110），容量轴不可解释。
 * 定价改 `branchOrder='ACB'`（归位 → 直填 → 取回，即本文件头注的回归基准）后，10 关**全部单调**。
 * 单价随之按「整体节奏不变」平移：`1.69 × ΣBAC ÷ ΣACB = 1.69 × 1686 ÷ 689 = 4.14`（均为 12 槽读数）。
 * 语义仍是「每个玩家可感知批量动作的秒数」。
 *
 * ⚠ **4.14 未经新 `t_act` 重抽中位数**（`[待 playtest]`）：它是按旧节奏等比换算的应急值，
 * 保住了「整体总秒数不跳变」这一条，但没有重做「秒/动作」的人类标定。
 * 重标定路径 = 逐关记 `t_act` ⇒ 取 `median(t_act ÷ ACB步数)` ⇒ 本值 + §3.5 公式同批更新。
 *
 * ⚠ **本值的用途已降格为「新关引导值」**（公式 v0.4）：已人工试玩过的关一律直接用实测
 * `t_act` 定 1★ 时钟，不经过本常数。**切勿把它当“可预测人类用时”的模型**：
 * 历史上同族先验已三次被同一批数据证伪（`t_act÷bot_taps` 四点崩、`M×1.6` 八点 ρ 仅 0.69、
 * n=4 上选的 `CAB` 到 n=8 最大误差 **162%**）。
 *
 * ── 2026-11-22 · A01「花间集」入关后收节奏（WXG-T-983，用户裁定）──
 * `SEC_PER_STEP` 4.14 → **3.0**。依据是**实测点击/步比重算**，不是拍脑袋：
 * 2026-09-23 八关实测中位 **1.69 s/点击**；A01 九关实测 `taps 1,889 ÷ steps 945 = 2.00 点击/步`
 * ⇒ 诚实值 = 1.69 × 2.00 = **3.38 s/步**。旧 4.14 = 1.69 × **2.45**（旧池 BAC/ACB 比），
 * 旧池 ACB 每步裹的点击多，32×32 盘上每步只裹 2 次点击 ⇒ 4.14 对大盘系统性偏长。
 * 取 **3.0**（≈1.5 s/点击，比实测快 11%）是**节奏目标**而非重标中位数：让 A01 的 3★ 时钟
 * 落回 30–40 min 章预算（38.9 min），同时教学章仍 18.3 min 不紧。
 * 连带影响：门禁⑦ `NORMAL_STEPS_MIN` 7→9、`BOSS_STEPS_MIN` 49→68（保持「≈203s 工量」秒量纲：
 * 202.8÷3.0=67.6⇒68）；`NORMAL_STEPS_MAX` 保持 160（20 大关重定标，见下）。
 * ⚠ 仍是 `[待 playtest]` 引导值：已试玩关仍按 §5.0.1 用实测 `t_act` 覆盖。
 *
 * ── 2026-11-22 · 定价档切到 24 槽（WXG-T-985，用户令「按 24 槽计算，保持紧凑」）──
 * 门禁⑦ 的 `steps` 入参 = `pricing.steps`，而 §3.5 v2.03 起 `pricing.steps` 取
 * `stepsByCap[24]`（不再取 12 槽）⇒ 本组阈值的**步数口径随之下移约 20–25%**。
 * 三值按秒量纲不动（MIN=9 / MAX=160 / BOSS=68），实测仍全部落闸：旧池 L2–L8 13–25 步、
 * boss L9=88 / L10=282；A01 44–129 步、boss L20=101（首次出现 boss 步数 > 全章普通关）。
 *
 * 校准机制不变（§5.0.1）：单关 `|t_act − T|/T > 25%` ⇒ 该关改用实测覆盖；均值超阈 ⇒ 回调本值。
 *
 * ── 2026-11-25 · 定价自变量换点击（公式 v1.0，用户拍板）──
 * `time` 不再由本常数推导，改走下方 `SEC_PER_TAP_BY_TIER × taps`。本值保留两处用途：
 * ① 规模闸 `steps × 本值 ≤ LEVEL_TIME_MAX`；② 门禁⑦阈值（9/160/68）的秒量纲推导记录。
 */
export const SEC_PER_STEP = 3.0;

/**
 * 四档 1★ 按豆数保底单价（秒/颗，2026-12-02 第一稿）：
 * 防止 T0 等少色大色块关卡因 bot taps 偏低而低估人类认图与点选下限。
 */
export const MIN_SEC_PER_BEAD_BY_TIER: readonly number[] = Object.freeze([0.62, 0.67, 0.74, 1.02]);

/**
 * 生成期「工作量」难度门禁（**门禁⑦**，2026-10-10 用户裁定：普通关落区间 / boss 高于阈值）。
 *
 * 量纲 = **实测 `steps`（BAC 批量动作数）**，⛔ 不用 `DI` —— 依据 `level-difficulty.md §1.2`
 * 「DI 够排序不够估工」（2026-10-24 全池重测 DI 对 steps 残差 +92.5%/−61.1%、极差 ≈154pp）⇒
 * 「绝对区间」这种判据只敢压在真源 `steps` 上，不敢压在相对序 `DI` 上。
 * 本组**不进 `systems-index §3`**（生成期判据、非玩法运行时冻结，同 `DIFFICULTY` 组先例）。
 *
 * 三档判据（消费方 = `sync-levels-data.mjs` 门禁⑦ + `apps/beads-studio/server.mjs` 入关当场拒）：
 * - **首关 = 教学引导关，全豁免**（沿用既有「首关豁免」先例，`ux-spec §1 原则3`「纯动效引导」）。
 * - `NORMAL_STEPS_MIN = ceil(LEVEL_TIME_MIN × STAR_TIER_K[1] ÷ SEC_PER_STEP) = ceil(30×0.85÷3.0) = 9`
 *   ⇒ **派生自 §3.5**、非新发明（2026-11-22 随单价 4.14→3.0 重推；历次 16 → 7 → 9）：
 *   普通关工作量若低于此值，`time` 会被钳到 `LEVEL_TIME_MIN=30s` 而无差异。
 * - `NORMAL_STEPS_MAX = 160`（2026-11-22 20 大关重定标，见下）/ `BOSS_STEPS_MIN = 68`
 *   （保持秒量纲：旧 49×4.14=202.9s ⇒ 202.9÷3.0=67.6 ⇒ 68）。
 * ⚠ 若将来继续重定标，依据是「普通关 vs boss 的相对跳档」而非绝对秒数。
 *
 * 现池校验（2026-10-25 **ACB + 12 槽**重测，steps）：L1 教学豁免｜L2=27 L3=26 L4=28 L5=27
 * L6=19 L7=34 L8=26 ∈ [7,37] ✅（余量最紧 = L7 34/37）｜boss L9=112、L10=378 ≥ 49 ✅。
 *
 * ── 2026-11-22 · 20 大关（A01「花间集」）沉盘重定标（WXG-T-982）──
 * `NORMAL_STEPS_MAX` 37 → **160**：A01 九关是 32×32 单图（用户 2026-11-18 定珠面基准），
 * 12 槽实测 steps 84–120（time 352–683s）⇒ 旧上沿 37（≈152s 工量）把整个 20 大关挡在关表外
 * （门禁⑦ 当场红）。新上沿按「32×32 大盘 ≈6–9 min/关」口径取 160（现池最大 120，留 40 步余量）。
 * ⚠ 语义变化如实登记：① 普通关工量上限由 ≈152s 放宽到 ≈662s；② boss 跳档判据
 * （`BOSS_STEPS_MIN=49` 不动）在 20 大关下不再「高于全章普通关」——A01-P01=120 > boss P09=109，
 * boss 身份改由 manifest `kind:"boss"` + 章末位定义，步数阈值仅作下限；③ 旧章 L1–L11 全部
 * 落 [7,160] 不受影响；④ 本值属**开发期验证档**，上线前须按 `level-difficulty` 与 §5.0.1
 * 协议重推（正本登记 = `levels-spec.md` §6 公式表 v0.7）。
 */
export const NORMAL_STEPS_MIN = 9;
export const NORMAL_STEPS_MAX = 160;
export const BOSS_STEPS_MIN = 68;

/** Urgent threshold (s): timer switches to danger presentation. */
export const TIMER_URGENT_T = 10;
/**
 * `[WXG-T-1179]` 倒计时前半哑色分界（表现层）：剩余 > total×本值 ⇒ 数字 `textDim`，
 * 之后恢复 `text`；≤`TIMER_URGENT_T` 告急三通道不变。⛔ 不进 systems-index §3（同 DI 系数判例）。
 */
export const TIMER_CALM_FRAC = 0.5;
/** Display refresh granularity (s); internal accumulation is per-dt. */
export const TIMER_TICK = 1.0;
/** Failure condition is *only* the countdown reaching zero (tray full never fails). */

// ────────────────────────────────────────────────────── §3.13 misplaced (v1.22/1.23)
/**
 * 单关错位交换对数下限（§3.13 冻结）：0 对 = 无错位 = 无玩法 ⇒ BOOT 拒收。
 */
export const MISPLACED_PAIRS_MIN = 1;
/**
 * 单关错位交换对数上限（§3.13 冻结）：= 色板 8 色上限的保守界，防单色全灭型死局。
 */
export const MISPLACED_PAIRS_MAX = 8;

// ──────────────────────────────────────────────────────── §3.11 fail revive
/**
 * Seconds written onto the playable clock after a completed fail-page ad.
 * **v1.25 冻结变更 60→180**（WXG-T-149，用户 2026-09-17 拍板）：对齐参考视频
 * 实测量级（ref-video §10.5：失败挽留后 +180s 原局续打）。原 60 为 WXG-T-057
 * 初版值。注意星级口径不受影响：`computeClearStars` 的 `starRemaining` 扣减
 * 与 `revived` 2★ 封顶逻辑按本常量自动放大，无需另改。
 */
export const REVIVE_BONUS_SEC = 180;
/** 续时加秒下限（短关保护，防 60–90s 小关续时过短）。 */
export const REVIVE_BONUS_MIN_SEC = 60;
/** 续时加秒占本关总时长的目标比例（§3.11 v2.38：0.35→0.30）。 */
export const REVIVE_BONUS_RATIO = 0.30;
/** 续时加秒上限（§3.11 v2.38：300→180，防长关续时过长）。 */
export const REVIVE_BONUS_MAX_SEC = 180;
/** 续命通关星级硬封顶（§3.7 v2.38：1★档→1★，2★/3★档→2★）。 */
export const REVIVE_STAR_CAP = 2;
/** 按本关总时长计算激励续时秒数：`clamp(round(levelTime × 0.30 / 5) × 5, 60, 180)`；非法入参回落 `REVIVE_BONUS_SEC`。 */
export function reviveBonusFor(levelTime: number): number {
  if (!Number.isFinite(levelTime) || levelTime <= 0) return REVIVE_BONUS_SEC;
  return Math.min(
    REVIVE_BONUS_MAX_SEC,
    Math.max(REVIVE_BONUS_MIN_SEC, Math.round((levelTime * REVIVE_BONUS_RATIO) / 5) * 5),
  );
}
/** Successful revives allowed per attempt (reset on full level restart). */
export const REVIVE_MAX_PER_LEVEL = 1;
/**
 * 广告加心激励位（§3.11 v1.28 第二 live 位 / §3.14 **v1.99** 激励视频 onRewarded）。
 * 0 心时 retry/restart 被拒 → 看此广告加 `HEART_AD_GAIN` 颗心（**⛔ 不钳 `STAMINA_MAX`** ——
 * 上限只限自然恢复、可突破；**满心也可看**；唯一约束 = 日限 `HEART_AD_DAILY_LIMIT`）再重试
 * （WXG-T-164 立项 / WXG-T-351 v1.80 改判为固定加心 / 用户 2026-11-07 v1.99 解钳上限）。
 * 框架 `REWARDED_PLACEMENT` 未列本值，但 `RewardedAdPlacement` 型别容 `| string`，
 * 故用游戏侧字符串位（不改冻结框架枚举）；ponytail: 真机广告单元映射待发布侧接入。
 */
export const STAMINA_REFILL_PLACEMENT = 'stamina-refill';

// ─────────────────── §3.11 v2.16 正向 IAA 闭环（WXG-T-1191 / TODO-MT-05，用户 2026-12-06 拍板 Q1–Q4=A）
/** 过关结算 2× 领豆激励视频每日上限（本地 `YYYY-M-D` 跨日归零；独立于复刷日上限 45；仅普通关非封顶开放）。 */
export const CLEAR_DOUBLE_AD_DAILY_LIMIT = 5;
/** 高阶珠面材质单局免费试用激励视频每日上限（本地 `YYYY-M-D` 跨日归零）。 */
export const MATERIAL_TRIAL_AD_DAILY_LIMIT = 3;
/** `[WXG-T-1248]` 暂停页托管激励视频每日上限（与材质试用同口径 3 次；本地 `YYYY-M-D` 跨日归零；非 §3 冻结常量）。 */
export const ASSIST_AD_DAILY_LIMIT = 3;
/** 自然断点插屏新手保护门槛：累计过关 < 9 零插屏（A00 全 9 关零插屏，§3.11 v2.36）。 */
export const INTERSTITIAL_MIN_CLEARS = 9;
/** 自然断点插屏最小过关间隔：每满 2 局普通结算后最多尝试 1 次。 */
export const INTERSTITIAL_LEVEL_INTERVAL = 2;
/** 自然断点插屏最小冷却秒数；任意激励视频看完发奖后同步重置此冷却计时。 */
export const INTERSTITIAL_COOLDOWN_SEC = 180;
