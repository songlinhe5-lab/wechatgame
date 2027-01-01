// [WXG-T-1372] Wave B1 拆分片：飞行弧、智能续选与阶段 2 动效常量（原 `config/tuning/motion.ts`，由 barrel 重导出）。

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1149 · TODO-FLOW-04] 非阻塞分路径轻抛微弧飞入。
 * 规格正本 = Task 4 brief（玩法优化计划 §3.7 / §3.4 / §3.6 / §3.8）。
 * 这些时长决定「真实触底帧」⇒ 属玩法时序，不只是观感参数（K-052）。
 */

/** 定长零分配飞行槽容量；第 65 颗起原地落座（覆盖 6×6/7×6 烫熨全窗双车道换珠）。 */
export const FLIGHT_POOL_MAX = 64;
/** 路径 id（快照只读整数）。 */
export const FLIGHT_KIND_BOARD_TO_TRAY = 1;
export const FLIGHT_KIND_TRAY_TO_BOARD = 2;
export const FLIGHT_KIND_BOARD_TO_BOARD = 3;

/** 盘→托：单颗 240–320ms（清晰珠帘节奏）。 */
export const FLIGHT_BOARD_TO_TRAY_MS_MIN = 240;
export const FLIGHT_BOARD_TO_TRAY_MS_MAX = 320;
export const FLIGHT_BOARD_TO_TRAY_MS = 280;
export const FLIGHT_BOARD_TO_TRAY_STAGGER_MS = 24;
export const FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS = 240;

/** 托→盘：单颗 240–320ms（与盘→托同拍，成串清晰可见）。 */
export const FLIGHT_TRAY_TO_BOARD_MS_MIN = 240;
export const FLIGHT_TRAY_TO_BOARD_MS_MAX = 320;
export const FLIGHT_TRAY_TO_BOARD_MS = 280;
export const FLIGHT_TRAY_TO_BOARD_LARGE_N = 6;
export const FLIGHT_TRAY_TO_BOARD_SPREAD_MIN_MS = 140;
export const FLIGHT_TRAY_TO_BOARD_SPREAD_MAX_MS = 240;
export const FLIGHT_TRAY_TO_BOARD_SPREAD_MS = 180;

/** 落子飞行轻线性珠帘队列饱和颗数与总跨度上限（ms）。 */
export const FLIGHT_PLACE_BEZIER_SAT_COUNT = 20;
export const FLIGHT_PLACE_BEZIER_SPREAD_MS = 720;

/**
 * 落子/取回飞豆轻线性错峰延迟（闭式零分配）：
 * 前 4 颗略疏（+28/+26/+24/+22ms），第 5 颗起保持 36ms/颗均匀排队，总跨度封顶 720ms。
 */
export function placementFlightDelayMs(order: number): number {
  if (order <= 0) return 0;
  const k = Math.min(order, FLIGHT_PLACE_BEZIER_SAT_COUNT);
  const head = Math.min(k, 4);
  const lead = head * 10 - head * (head - 1);
  return Math.min(FLIGHT_PLACE_BEZIER_SPREAD_MS, k * 36 + lead);
}

/** 托盘重排滑行 / 跨行跳槽补位动画常量（纯表现层，零 Tray 数据改动）。 */
export const TRAY_SHIFT_MAX_SLOTS = 48;
export const TRAY_SHIFT_MS = 260;
export const TRAY_SHIFT_STAGGER_MS = 12;
export const TRAY_SHIFT_STAGGER_MAX_MS = 72;
export const TRAY_SHIFT_HOP_ARC_PX = 24;

/** 盘→盘：单颗 200–260ms；低拱弧高度 clamp(dist×0.18,18,42)。 */
export const FLIGHT_BOARD_TO_BOARD_MS_MIN = 200;
export const FLIGHT_BOARD_TO_BOARD_MS_MAX = 260;
export const FLIGHT_BOARD_TO_BOARD_MS = 230;
export const FLIGHT_ARC_DIST_RATIO = 0.18;
export const FLIGHT_ARC_MIN_PX = 18;
export const FLIGHT_ARC_MAX_PX = 42;

/** 道具专属清晰可读飞行与波浪错峰时序（v12 舒缓清晰 · 业界上限甜区，不影响手动操作 155–280ms 节拍）。 */
export const POWERUP_IRON_FLIGHT_MS = 460;
export const POWERUP_IRON_WAVE_GAP_MS = 80;
export const POWERUP_SIEVE_FLIGHT_MS = 620;
export const POWERUP_SIEVE_PAIR_GAP_MS = 88;
export const POWERUP_BRUSH_EVICT_MS = 400;
export const POWERUP_BRUSH_SWEEP_MS = 620;
export const POWERUP_BRUSH_SWEEP_GAP_MS = 90;
export const POWERUP_STAGGER_MAX_MS = 2150;

function rawPowerupOffsetMs(k: number, baseGapMs: number): number {
  if (k <= 0) return 0;
  const head = k < 4 ? k : 4;
  // 前 4 步增量：24, 18, 12, 6 → 前 head 步累加 = head * (27 - 3 * head)
  const headExtra = head * (27 - 3 * head);
  return k * baseGapMs + headExtra;
}

/** 道具飞豆「前慢后顺（Accelerando）」闭式零分配发车偏移（ms）。 */
export function powerupStaggerDelayMs(
  index: number,
  count: number,
  baseGapMs: number,
  maxSpreadMs: number,
): number {
  if (index <= 0 || count <= 1) return 0;
  const raw = rawPowerupOffsetMs(index, baseGapMs);
  const rawLast = rawPowerupOffsetMs(count - 1, baseGapMs);
  if (rawLast <= maxSpreadMs || rawLast <= 0) return raw;
  return Math.round((raw * maxSpreadMs) / rawLast);
}

/**
 * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选软切入延迟（计划 §3.1 / §3.2-1）。
 *
 * 落子 / 取回收齐清空锚后**延迟本值再软预选**，等本批飞行与落座队列排空
 * （防 Focus Dim 第 0 帧闪切）。取 `160–200` 区间中值、与 `FLIGHT_BOARD_TO_TRAY_MS`
 * （175）同拍 ⇒ 入槽飞行结束瞬间软切入（黄金连招口径）。属玩法时序（K-052）。
 */
export const SMART_AUTO_SELECT_DELAY_MS = 180;

/** `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 满槽呼吸告警时长（计划 §3.1；对齐 audio-events 500ms 呼吸口径）。 */
export const TRAY_FULL_ALERT_MS = 500;

/** `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 直填引导闪烁时长（计划 §3.1；`2C` 存在同色空格时闪烁引导直填格）。 */
export const DIRECT_FILL_FLASH_MS = 900;

/** `[WXG-T-1446]` 智能续选默认关闭（收归二期 Fever 奖励时段储备，见 design/proposals/2026-12-26-phase2-fever-smart-autoselect.md）。 */
export const SMART_AUTO_SELECT_DEFAULT = false;

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1205 · beads-flow-hint-core] 心流提示核心（spec §3.1）。
 * 同 `IDLE_HINT_*` / `SMART_AUTO_SELECT_DELAY_MS` 判例（K-052）：这组毫秒只决定
 * **提示/脉冲何时出现**，不决定 `bead:placed` 在哪一帧 ⇒ 属表现层动效参数，
 * 落 `tuning`，⛔ 不进 `systems-index §3`（§3 只承载玩法数值）。
 */

/** 托盘剩余空槽 ≤ 本值时，多色续选优先「可腾空槽数」最多者（濒满槽腾位择优）。 */
export const SMART_URGENT_FREE_SLOTS = 2;
/** 已选中珠连续无有效落子/取回达本时长 ⇒ 单次定位脉冲（防卡壳兜底，非罚时）。[2026-12-25 方案 A] 4.5s → 6s。 */
export const IDLE_HINT_SELECTED_DELAY_MS = 6000;
/** 残局加速判据：全盘未归位（盘面错位珠 + 托盘持豆）`1..6` 颗时无选中首轮等待加速
 * （[WXG-T-1349 · spec §3.4] 口径由「仅盘面错位」统一为全盘未归位，与箭头/告急同源；
 * 不动 §3 `OFFSCREEN_ENDGAME_MAX_MISPLACED = 5`）。 */
export const IDLE_HINT_ENDGAME_MAX_MISPLACED = 6;
/** 残局无选中首轮闲置等待时长（[2026-12-25 方案 A] 3.5s → 6s；废 20s 退避后点空不再改档）。 */
export const IDLE_HINT_ENDGAME_DELAY_MS = 6000;
/** 定位收拢脉冲单次时长（0→1 到点归零，非持续往复）。 */
export const LOCATE_PULSE_MS = 700;

/** 免费「寻珠指路」钮冷却时长（[WXG-T-1206 · beads-flow-hint-ui §3.1]；只决定钮何时恢复可点，非玩法提交时序 ⇒ 不进 §3）。 */
export const LOCATE_HINT_COOLDOWN_MS = 4000;

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1349 · beads-v4-flow-modifiers-and-hint-core spec §3.3] 寻珠驻留、告急
 * 声景与出错轻提示表现常量。判例同 `WRONG_FX_MS` / `LOCATE_PULSE_MS`（K-052）：
 * 本组只决定**表现反馈何时出现/多响**，不决定 `bead:placed` 在哪一帧 ⇒ 落 `tuning`，
 * ⛔ 不进 `systems-index §3`。纯追加，零覆写既有常量。
 */

/** 寻珠脉冲收拢（`LOCATE_PULSE_MS`）后的驻留时长（驻留期内有效操作清零）。 */
export const LOCATE_HOLD_MS = 1200;
/* `[WXG-T-1424 · D2=C / hint-feedback-ux-spec §2]` 定位提示触发频率（表现层动效参数，K-052 ⇒ 落 `tuning`）。 */
/** 首次选中后首次定位脉冲延迟（ms；[2026-12-25 方案 A] 2s → 6s）。 */
export const LOCATE_FIRST_SELECT_MS = 6000;
/** 选中态连续无有效落子重复定位脉冲间隔（ms；[2026-12-25 方案 A] 3s → 8s）。 */
export const LOCATE_SELECTED_REPEAT_MS = 8000;
/** 同色连续顺畅操作（距上次有效操作 < 本值 ms）抑制自动兜底脉冲（[2026-12-25 方案 A] 1.5s → 2.5s）。 */
export const LOCATE_AUTO_SUPPRESS_GAP_MS = 2500;

/* ─────────────────────────────────────────────────────────────────────
 * `[WXG-T-1359 · beads-v4-play-locate-and-guide-ui spec §3.1]` 主动寻珠独立三拍时间轴
 * 与学徒阶开局轻飘小标表现常量。判例同 `LOCATE_PULSE_MS`（K-052）：只决定表现反馈
 * 何时出现，不决定玩法提交时序 ⇒ 落 `tuning`，⛔ 不进 `systems-index §3`。
 * ⛔ 不改 `LOCATE_PULSE_MS = 700` / `LOCATE_HOLD_MS = 1200`（兜底/轻提示/智能续选口径不变）。
 */
/** 主动寻珠（`source === 1`）独立三拍时间轴总长（ms）。 */
export const LOCATE_ACTIVE_TOTAL_MS = 1500;
/** 主动寻珠飞萤飞行时长下限 / 上限（ms；基准 = `clamp(dist / 2.0, MIN, MAX)`）。 */
export const LOCATE_ACTIVE_FIREFLY_MIN_MS = 220;
export const LOCATE_ACTIVE_FIREFLY_MAX_MS = 320;
/** 主动寻珠 4 矩形抠窗暗罩起始 / 结束（ms；`t < 120` 无暗罩，`t ≥ 780` 暗罩散尽）。 */
export const LOCATE_ACTIVE_CUTOUT_START_MS = 120;
export const LOCATE_ACTIVE_CUTOUT_END_MS = 780;
/** 抠窗边长倍率（× 格径）与暗罩峰值 alpha。 */
export const LOCATE_CUTOUT_SCALE = 1.30;
export const LOCATE_CUTOUT_MAX_ALPHA = 0.15;
/** 主动寻珠夹心环收拢结束 / 驻留锁框起始（ms）。 */
export const LOCATE_ACTIVE_HOLD_START_MS = 780;
/** 学徒阶开局轻飘暖木小标时长（ms）。 */
export const OPENING_TAG_MS = 1500;
/** 告急视觉阈值 = 关长比例（钳 `[MIN, MAX]` 秒，四舍五入）。 */
export const URGENT_VISUAL_RATIO = 0.10;
export const URGENT_VISUAL_MIN_S = 10;
export const URGENT_VISUAL_MAX_S = 20;
/** `urgentVisual` 退出迟滞（防抖：剩余回到阈值 + 本值秒才解除，⛔ 加时跳档闪烁）。 */
export const URGENT_VISUAL_HYSTERESIS_S = 2;
/** `urgentSprint` 门槛（告急段内剩余 ≤ 本值秒 ⇒ 冲刺态视觉）。 */
export const URGENT_SPRINT_S = 5;
/** 选中态连错本次数 ⇒ 当场轻环同色最近空格（废 20s 退避后的直给提示）。 */
export const ERROR_HINT_WRONG_STREAK = 2;
/** 无选中态连点已就位珠/空槽本次数 ⇒ 轻亮 1 颗可动错位珠。 */
export const ERROR_HINT_BLIND_STREAK = 3;
/** 收官期判据：`remainingUnplaced` ≤ 本值 ⇒ 落子音阶基调 +1 档（钳数组尾）。 */
export const ENDGAME_AUDIO_UNPLACED_MAX = 10;
/** 告急段 BGM 退让音量（`setBgmDuck(true)` 目标；解除回 1）。 */
export const URGENT_BGM_DUCK_VOLUME = 0.85;
/** 单色齐备深红烫环时长（`armColorCompleteRing` 单峰 0→1）。 */
export const COLOR_COMPLETE_RING_MS = 380;

/**
 * 告急视觉阈值秒（纯函数）：`clamp(round(timeTotal × 0.10), 10, 20)`；
 * 负输入钳 0 后参与（返地板 10s）。调用方：`snapshot-projection` 告急腿。
 */
export function visualUrgentThresholdSec(timeTotal: number): number {
  return Math.min(URGENT_VISUAL_MAX_S, Math.max(URGENT_VISUAL_MIN_S, Math.round(Math.max(0, timeTotal) * URGENT_VISUAL_RATIO)));
}

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1285 · beads-phase2-impact-and-flight-feel] 阶段 2 感官升级包 A 表现层动效常量
 * （spec §3.1）。判例同 `WRONG_FX_MS` / `LOCATE_PULSE_MS`（K-052）：这组毫秒只决定
 * **表现反馈何时出现**，不决定 `bead:placed` 在哪一帧 ⇒ 落 `tuning`，
 * ⛔ 不进 `systems-index §3`（§3 只承载玩法数值；改冻结常量须走变更单）。
 * ⛔ 不改既有 `FILL_POP_*` / `WRONG_FX_*` / `FLIGHT_*`（本块零覆写，纯追加）。
 */

/* J1-1 挤压回弹与冲击环池（不改 FILL_POP_MS = 120） */
/** 冲击环定长池容量（spec §3.4 预分配；溢出覆写最老槽）。 */
export const IMPACT_POOL_MAX = 16;
/** 冲击环扩散时长（单峰 0 往复，≤3Hz 红线内）。 */
export const IMPACT_RING_MS = 180;
/** 暖白高光闪 α 峰值上限（材质 `flashMul` 叠乘后仍钳在此档）。 */
export const IMPACT_FLASH_ALPHA_MAX = 0.32;
/** 冲击环 α 峰值（随 progress 单调衰减到 0）。 */
export const IMPACT_RING_ALPHA_MAX = 0.55;
/** 冲击环起始半径比（× `gridCell`）。 */
export const IMPACT_RING_RADIUS_START = 0.55;
/** 冲击环终止半径比（× `gridCell`；单峰不越格心外接圈）。 */
export const IMPACT_RING_RADIUS_END = 0.98;
/** 挤压段占包络进度的比例（`[0, 0.32]` 压至 `(squashX, squashY)`）。 */
export const IMPACT_SQUASH_PRESS_RATIO = 0.32;
/** 回弹段结束比例（`(0.32, 0.72]` 弹至 `(reboundX, reboundY)`，`(0.72, 1]` 收定）。 */
export const IMPACT_SQUASH_REBOUND_RATIO = 0.72;

/* J1-2 分级批量冲击、零位移轻缩脉冲与 1 圈邻珠涟漪 */
/** 中批门槛（≥ 颗 ⇒ 整盘轻缩脉冲 + 4 枚微星屑）。 */
export const IMPACT_TIER_MED_MIN = 4;
/** 大批门槛（≥ 颗 ⇒ 高档脉冲 + 6 枚微星屑 + 邻珠涟漪 + `medium` 短震）。 */
export const IMPACT_TIER_BIG_MIN = 9;
/** 中批微星屑枚数（黄金角确定性布点，零 RNG）。 */
export const IMPACT_SPARK_MED_COUNT = 4;
/** 大批微星屑枚数。 */
export const IMPACT_SPARK_BIG_COUNT = 6;
/** 中批整盘轻缩脉冲峰值（零 dx/dy，§3.8 零位移震屏）。 */
export const BATCH_PULSE_MED_SCALE = 1.008;
/** 中批脉冲时长（单峰三角 1→peak→1）。 */
export const BATCH_PULSE_MED_MS = 110;
/** 大批整盘轻缩脉冲峰值。 */
export const BATCH_PULSE_BIG_SCALE = 1.016;
/** 大批脉冲时长。 */
export const BATCH_PULSE_BIG_MS = 140;
/** 邻珠涟漪起弹延迟（末珠触底后缓一拍再弹邻珠）。 */
export const NEIGHBOR_RIPPLE_DELAY_MS = 30;
/** 邻珠涟漪时长（单峰 `1 + 0.05·sin(πp)`）。 */
export const NEIGHBOR_RIPPLE_MS = 160;
/** 邻珠涟漪峰值放大比。 */
export const NEIGHBOR_RIPPLE_SCALE_PEAK = 1.05;
/** `[WXG-T-1489]` 单颗落入正确槽时的轻邻珠微震（4 向正交，防连片共振）。 */
export const NEIGHBOR_RIPPLE_SINGLE_DELAY_MS = 20;
export const NEIGHBOR_RIPPLE_SINGLE_MS = 110;
export const NEIGHBOR_RIPPLE_SINGLE_SCALE_PEAK = 1.026;

/* J4-1 飞行透视缩放与定长光尾 */
/** 飞行弧线高度透视缩放峰值（`1 + 0.12·sin(πp)`，中心坐标逐像素不变）。 */
export const FLIGHT_ARC_SCALE_PEAK = 0.12;
/** 中长距飞行光尾节数。 */
export const FLIGHT_TRAIL_STEPS = 3;
/** 光尾相邻节的时间滞后步长（progress 域）。 */
export const FLIGHT_TRAIL_LAG_STEP = 0.06;
/** 光尾可见的最小飞行距离（× `gridCell`；短距零尾迹）。 */
export const FLIGHT_TRAIL_MIN_DIST_CELLS = 2.5;
/** 光尾 3 节半径比（由近及远递减）。 */
export const FLIGHT_TRAIL_RADIUS_RATIOS: readonly number[] = Object.freeze([0.32, 0.22, 0.14]);
/** 光尾 3 节 α（由近及远递减）。 */
export const FLIGHT_TRAIL_ALPHAS: readonly number[] = Object.freeze([0.28, 0.16, 0.08]);

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1291 · spec §3.3] 阶段 2 包 D1 表现层动效常量（心流四阶 / 通用飞钟 / 结算滚动
 * 与星屑 / Fever 盘缘）。判例同 `WRONG_FX_MS` / `LOCATE_PULSE_MS`（K-052）：纯表现层参数，
 * 落 `tuning`，⛔ 不进 `systems-index §3`（§3 只承载玩法数值）。
 */
/** Lv4 飘字时长（ms）。 */
export const COMBO_TOAST_LV4_MS = 850;
/** Lv4 落点星芒枚数。 */
export const COMBO_STAR_COUNT_LV4 = 10;
/** Lv4 特效时长（ms；形态沿用 `'burst'`）。 */
export const COMBO_VFX_LV4_MS = 420;
/** 通用 `+Xs` 飞钟定长池槽位上限（预分配）。 */
export const TIME_FLY_POOL_MAX = 4;
/** 飞钟弧飞时长（ms）。`[WXG-T-1424 · #16]` 450/550 → 900（小幅微牌放大后降速可读）。 */
export const TIME_FLY_MS = 900;
/** 倒计时胶囊弹跳时长（ms）。 */
export const TIMER_BOUNCE_MS = 260;
/** 倒计时胶囊弹跳峰值缩放。`[WXG-T-1424 · #16]` 1.0→1.16→1.0（落钟弹跳）。 */
export const TIMER_BOUNCE_SCALE_MAX = 1.16;
/** 结算总分 / 发豆数字滚动时长（ms）。 */
export const CLEAR_ROLL_MS = 360;
/** 结算逐星落定星屑枚数。 */
export const CLEAR_STAR_SPARK_COUNT = 6;
/** 结算逐星星屑时长（ms）。 */
export const CLEAR_STAR_SPARK_MS = 360;
/** Lv4 Fever 盘缘流动温光周期（ms；1.11Hz ≤ 1.5Hz < 3Hz 红线）。 */
export const FLOW_FEVER_RIM_PERIOD_MS = 900;
/* `[WXG-T-1424 · #18]` 心流连击胶囊暴击增量动效（`hint-feedback-art-spec §5`）：弹跳 + 进度条粒子；
 * 属表现层动效参数（K-052）⇒ 落 `tuning`，⛔ 不进 `systems-index §3`。 */
/** 暴击弹跳段时长（ms，ease-out 1.00→1.18→1.00；占 360ms 总窗的前半段 `q ∈ [0,1]`）。 */
export const FLOW_COMBO_CRIT_BOUNCE_MS = 180;
/** 暴击弹跳峰值缩放（1.00→1.18→1.00）。 */
export const FLOW_COMBO_CRIT_SCALE_MAX = 1.18;
/** 暴击粒子总窗 / 单粒子寿命（ms）。 */
export const FLOW_COMBO_CRIT_PARTICLE_MS = 360;
/** 暴击弹跳 + 粒子总窗（ms；= max(弹跳, 粒子) = 单槽计时长度）。 */
export const FLOW_COMBO_CRIT_TOTAL_MS = FLOW_COMBO_CRIT_PARTICLE_MS;
/** 进度条头喷出暖金粒子总数（6–8 枚，定长 8 槽模块池零分配）。 */
export const FLOW_COMBO_CRIT_PARTICLE_COUNT = 8;
/** 粒子喷射半角（度，沿条头外法向 ±35° 扇形）。 */
export const FLOW_COMBO_CRIT_PARTICLE_SPREAD_DEG = 35;
/** 粒子基准射程（px）与末径（px；随进度线性收拢）。 */
export const FLOW_COMBO_CRIT_PARTICLE_REACH_PX = 46;
export const FLOW_COMBO_CRIT_PARTICLE_R0_PX = 3.2;
export const FLOW_COMBO_CRIT_PARTICLE_R1_PX = 1.1;
/** `reduceMotion` 静态瞬跳高亮时长（ms；不弹跳不喷粒，仅描边高亮）。 */
export const FLOW_COMBO_CRIT_REDUCE_HIGHLIGHT_MS = 200;
/** 粒子扇形方向（弧度；y-up 正上略偏左 = 沿进度条头外法向）。 */
export const FLOW_COMBO_CRIT_PARTICLE_BASE_RAD = Math.PI * 0.62;

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1294 · spec §3.1] 阶段 2 包 D2 表现层动效常量（进关亚麻卷帘 / 取消选中缓落 /
 * 托盘扩容抽屉展开）。判例同 `WRONG_FX_MS` / `LOCATE_PULSE_MS`（K-052）：只决定表现反馈
 * 何时出现，不决定 `bead:placed` 在哪一帧 ⇒ 落 `tuning`，⛔ 不进 `systems-index §3`。
 */
/** 进关亚麻卷帘闭幕驻留时长（ms，确保首帧及驻留期内完全合拢可见后再开启对开）。 */
export const LEVEL_ENTER_CURTAIN_HOLD_MS = 120;
/** 进关亚麻卷帘单步推进上限（ms，防首帧切关耗时尖峰直接跳过闭幕期）。 */
export const LEVEL_ENTER_CURTAIN_STEP_CAP_MS = 50;
/** 进关亚麻卷帘对开时长（ms，单峰 ease-in-out smoothstep，起势缓、零往复）。 */
export const LEVEL_ENTER_CURTAIN_MS = 300;
/** 取消选中缓落归位时长（ms，ease-out 衰减至 0）。 */
export const DESELECT_DROP_MS = 110;
/** 托盘扩容抽屉展开时长（ms，底板 easeOutBack 伸展 + 新增行错峰淡入）。 */
export const TRAY_EXPAND_MS = 220;
