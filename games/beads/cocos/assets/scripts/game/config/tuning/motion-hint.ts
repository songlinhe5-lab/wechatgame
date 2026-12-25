// [WXG-T-1372] Wave B1 拆分片：轻压/彩带/脉冲与提示强度档（原 `config/tuning/motion.ts`，由 barrel 重导出）。

/* G7 `vfx_denied_press` — 不可填格轻压（WXG-T-152，T-128 动态质感章落码③·音频原子批）。
   规格正本 = assets-spec §1.6.7；毫秒真源 = ux-spec §5「不可填格轻压」行（120ms，
   复用「珠子落座」行值、**不新造时长**）⇒ 视觉侧零 §3 变更；唯一跨域例外 =
   裁定 3 的 `sfx_denied` 连带 §3.12 `AUDIO_CLIP_TOTAL` 19→20（冻结变更单 v1.26，
   与本组、clip 常量、voice 配方、`SPEC_CLIPS`、`audio-events §1` 表行**同批**，
   拆开即 A05-24 红；解除条件清单见 `audio-events §5` Q-A05-5）。 */
/** `[WXG-T-1428]` 轻压动画总时长（180ms；D1 退化静态红圈同窗口，到点由 game 侧清除）。 */
export const DENIED_PRESS_MS = 180;
/** `[WXG-T-1428]` 错填左右阻尼微抖峰值（±6px，解点在 `cell-filled-render`）。 */
export const DENIED_PRESS_SHAKE_PX = 6;
/** 压下段时长（与 `FILL_POP_PRESS_MS` 同族分段）。 */
export const DENIED_PRESS_TROUGH_MS = 40;
/** 压下谷 scale（与 `FILL_POP_SCALE_TROUGH` 同值；clamp [0.96, 1.00]，起点/终点恒 1.00）。 */
export const DENIED_PRESS_SCALE_TROUGH = 0.96;
/**
 * **同格**重启门（§1.6.7「同格计」⇒ 逐颗独立门，区别于 G1 的全局单槽门）：
 * 不同格的轻压可并存（game 侧走定长槽数组）；同格 250ms ⇒ 每格 ≤4 次/秒。
 * 音频侧 `sfx_denied` 的 `minInterval` **由本值换算**（/1000，不新造数值，裁定 3 / Q-A05-5 ⑥）。
 */
export const DENIED_PRESS_RESTART_GATE_MS = 250;
/** D1（`reduceMotion`）退化态：1px `slot_border` 静态描边环线宽（§1.6.7 `DENIED_RING_LINEWIDTH`）。 */
export const DENIED_RING_LINEWIDTH = 1;
/**
 * 并存轻压的槽容量（**工程容量选择、非规格值**）：§1.6.7 只钉「同格 250ms 门」，
 * 未给并存上限 ⇒ 取 4 覆盖「相邻格快速连扫」的现实上限，占满时逐出最旧起播者。
 * 快照数组按本常量**一次性预分配**（热路径只写值，零分配）。
 */
export const DENIED_MAX_CELLS = 4;

/* G6 `vfx_confetti` — 结算彩带礼花（WXG-T-153，T-128 动态质感章落码④）。
 * 规格卡 = `art/assets-spec.md §1.6.6`；[2026-12-25 用户拍板 WXG-T-1434] 总窗长 800 → 1600ms
 * （配合 3 枚升空火箭 + 炸裂两段式礼花；纯表现层常量，⛔ 不改 `systems-index §3`）。
 * 零 RNG（L4）：44 枚全由 idx 黄金比/黄金角派生，同输入同画面。 */
export const CONFETTI_MS = 1600;
/** 总枚数 = 主体 + 前景（回退阀 44→24 本轮不预埋，裁定 5）。 */
export const CONFETTI_COUNT = 44;
/** 主体层（drawClearPanel **之前** ⇒ 被 scrim α0.5 压住，读作「远处彩带」）。 */
export const CONFETTI_MAIN_COUNT = 36;
/** 前景层（drawClearPanel **之后**）；44 − 36。 */
export const CONFETTI_FG_COUNT = 8;
/** 单枚 6×14 px（面积 84px² ≈ 占屏 0.008%，D2 闪烁阈值余量极大）。 */
export const CONFETTI_W = 6;
export const CONFETTI_H = 14;
/** 落程系数 >1 ⇒ 保末帧已出屏。 */
export const CONFETTI_FALL_FACTOR = 1.15;
/** 横向摆动：±18px × 2 周期（叠加旋转致单枚可见面积 1.25Hz < 3Hz 红线）。 */
export const CONFETTI_SWAY_PX = 18;
export const CONFETTI_SWAY_CYCLES = 2;
/** 全场旋转 1.25 转 ⇒ D2 核算基准 1.25Hz。 */
export const CONFETTI_SPIN_TURNS = 1.25;
/** 末段淡出起点（p 比），避免 800ms 硬切。 */
export const CONFETTI_FADE_START = 0.7;
/** 五档错高（idx mod 5），避免齐平下落。 */
export const CONFETTI_SPAWN_STEP_Y = 60;
/**
 * 前景禁飞带（clear 面板几何派生）：下沿 = 主钮行 hit `yMin`（458）下方留 30（= 428）；
 * 上沿 = **模版木牌底**（`computeDialogLayout('medium', 3, false).plate.yMax`，基准档 960）。
 * FG 枚入带**跳过绘制**；MAIN 不受限。
 * `[WXG-T-946]` 旧上沿 787 是 v1.40 缎带几何（ribbonH 84）；T-510 改木牌后未同步，
 * 导致 FG 彩带可盖住「过关」木牌与星级行 ⇒ `[WXG-T-949]` 按 Figma 545×585 木牌重推。
 * `[WXG-T-1222]` 包 3：clear 面板迁 `computeDialogLayout('medium', 3)` 模版
 * （plate 549×586，plate.yMax 960），禁飞带随之重推；旧「与 finish 货架共用下沿」
 * 语义随货架入牌作废（confetti 仅在过关臂起，finish 无关）。
 */
export const CONFETTI_NOFLY_YMIN = 392;
export const CONFETTI_NOFLY_YMAX = 960;
/** 零 RNG 分布参数（承 `comboParticleOffsets` 判例）：x = 750 × frac(idx × 0.618)；phase = idx × 137.5°。 */
export const CONFETTI_GOLDEN_RATIO = 0.618;
export const CONFETTI_GOLDEN_ANGLE = 137.5;

/* `[WXG-T-1428 · spec §3.3]` 空中烟花 + 双彩带炮（预分配 ≤180 槽确定性粒子池，零 RNG）。 */
/** 粒子池总槽数上限。 */
export const FINALE_POOL_MAX = 180;
export const FINALE_FIREWORK_ROCKETS = 3;
export const FINALE_FIREWORK_TRAIL = 24;
export const FINALE_FIREWORK_SPARKS = 14;
export const FINALE_CONFETTI_CANNONS = 54;
export const FINALE_CONFETTI_PER_SIDE = 27;
/** 三枚菊花弹错峰升空起点（占总进度比）。 */
export const FINALE_ROCKET_DELAYS = [0, 0.14, 0.28] as const;
/** 彩纸炮初速（px，按 progress 归一后衰减）与重力下坠系数。 */
export const FINALE_CANNON_RANGE_PX = 520;
export const FINALE_CANNON_GRAVITY_PX = 240;
export const FINALE_CANNON_SPREAD_RAD = 0.55;

/* `[WXG-T-1428 · spec §3.1]` Layer A 强引导（TutorialDirector）时序常量。
 * 步 1 自动推进 1000ms / 暗区连点脉冲高亮 600ms / 场景 4B 告急沙漏门 15s。
 * 属玩法时序常量（K-052）⇒ 住 tuning；`systems/tutorial-director.ts` 直连本片。 */
/** 场景 1 步 1（时钟显示框）自动推进到下一步的毫秒数（`[2026-12-26 方案 A]` 1000→2200ms，对齐 10 字阅读时长公式 ≥2050ms）。 */
export const TUTORIAL_STEP1_AUTO_MS = 2200;
/** `[WXG-T-1434]` 场景 1 步 2→3 飞萤过渡时长（ms，纯表现层；到点自清）。 */
export const TUTORIAL_FIREFLY_MS = 380;
/** 暗区连点 ≥2 次触发的挖洞框脉冲高亮时长（ms）。 */
export const TUTORIAL_MISS_PULSE_MS = 600;
/** 场景 4B（首次告急定格沙漏）触发的剩余秒阈值。 */
export const TUTORIAL_URGENT_SEC = 15;

/** `hint` / 引导脉冲呼吸周期（α 0.5↔1.0，600ms ≈1.67Hz，落 §3.8 ≤3Hz 红线内）。 */
export const HINT_PULSE_MS = 600;
// [2026-12-24 用户反馈 #9/#10] `tapHintText` 纯文字轻提示通道全链删除（含 `TAP_HINT_MS`）；
// 无选中 / 无效落点静默，指路改由闲置静止蓝环接手（K-053 口径延续）。
/** 倒计时告急 α 脉冲周期（1→0.6→1，ux-spec §5 / art §7「1000/循环」）。 */
export const DANGER_PULSE_MS = 1000;
/**
 * 托盘满槽告警描边呼吸周期（ux-spec §5「满槽告警」行：500ms/循环，BD-10）。
 * ≈2Hz 落 §3.8 ≤3Hz 红线内；α 幅度沿用 `hud_timer_danger` 同族 0.6↔1.0（不新造第三档，
 * 见 `assets-spec §1.5` `tray_panel_danger`）；`reduceMotion` 下退为静态描边（D1）。
 */
export const TRAY_FULL_PULSE_MS = 500;

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1146 · 2026-12-01 计划 §3.3] **Focus Dim 双向视觉桥**（TODO-FLOW-01）。
 * 真源 = `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`
 * §3.3；同 `WRONG_FX_MS` / `HINT_PULSE_MS` 判例属**表现层动效参数** ⇒ 落 `tuning`，
 * **不进 `systems-index §3`**。呼吸周期均落 §3.8 ≤3Hz 红线内；`reduceMotion` 一律退静态档（D1）。
 */

/** 非目标格暖化退让的过渡时长（ms，与 DEC-2 软切换齐步；抬起斜坡同触发点）。 */
export const FOCUS_DIM_MS = 120;
/** 退让满档：合成结果乘暗的比例（计划定稿 26%；`WXG-T-1172` 起不再向底板暖色混入、格底不透出）。
 *  `WXG-T-1176` 起消费退役（play-page `dimMix` 恒 0），值保留作休眠基建真源。 */
export const FOCUS_DIM_MIX = 0.26;
/** 目标 `empty` 空格呼吸环周期（≈0.91Hz）。 */
export const FOCUS_RING_PERIOD_MS = 1100;
/** 呼吸环 α 波段下/上沿。 */
export const FOCUS_RING_ALPHA_MIN = 0.45;
export const FOCUS_RING_ALPHA_MAX = 0.9;
/** D1（`reduceMotion`）静态档。 */
export const FOCUS_RING_ALPHA_STATIC = 0.75;
/** 呼吸环线宽（设计 px）。 */
export const FOCUS_RING_LINEWIDTH = 2;
/**
 * 0 空格「挡路豆」外沿轻提示：复用呼吸通道。
 * **[WXG-T-1206 · beads-flow-hint-ui §3.1] 抬升识别度**：0.18/0.42/0.30 → **0.32/0.68/0.55**
 * （旧值整段「严格低于空槽呼吸环 0.45..0.90」的前提随抬升不再全段成立；保留的视觉主次 =
 * 挡路环峰值 0.68 **仍低于**空槽环峰值 0.90，K-053 划线留档）。表现层动效参数，⛔ 不进 §3。
 */
export const FOCUS_BLOCK_RING_ALPHA_MIN = 0.32;
export const FOCUS_BLOCK_RING_ALPHA_MAX = 0.68;
export const FOCUS_BLOCK_RING_ALPHA_STATIC = 0.55;
/** 托盘「可直清」组首槽微光点：脉冲周期（≈0.83Hz）、α 波段、D1 静态档、半径（px，计划「4px」）。 */
export const TRAY_DOT_PERIOD_MS = 1200;
export const TRAY_DOT_ALPHA_MIN = 0.55;
export const TRAY_DOT_ALPHA_MAX = 0.95;
export const TRAY_DOT_ALPHA_STATIC = 0.85;
export const TRAY_DOT_RADIUS_PX = 4;

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1173 · beads-idle-hint] **闲置选珠提示**（静止蓝环）。
 * 规格正本 = `production/specs/beads-idle-hint/spec.md §3`。
 * 这几个毫秒只决定**环何时出现**，不决定 `bead:placed` 在哪一帧（K-052）⇒
 * 属表现层动效参数，落 `tuning`，⛔ 不进 `systems-index §3`（K-012）。
 */

/** 无任何抬起的珠累计多久后出现提示（ms）。[WXG-T-1319 修订] 10s → 4s；[WXG-T-1349] 4s → 4.5s；
 *  [2026-12-25 方案 A] 4.5s → 8s，避免比玩家找珠更频繁，并为后续奖励/道具缩短留出空间。 */
export const IDLE_HINT_DELAY_MS = 8000;
/** 一轮最多提示几种颜色（每种一颗）。 */
export const IDLE_HINT_MAX_COLORS = 3;
/** 静止蓝环透明度（旧默认留档；现由 `IDLE_HINT_STYLES[HINT_STYLE_TIER]` 接管）。 */
export const IDLE_HINT_ALPHA = 0.85;

/* ─────────────────────────────────────────────────────────────────────
 * [2026-12-20 用户裁定] 闲置提示 & 落子提示双档实现（方案 A / B 一键切换）。
 * 默认先落 `'A'`（温和强化）；后续如需增强，直接改为 `'B'`（强提示档）。
 * 均属表现层动效参数 ⇒ 落 `tuning`，⛔ 不进 `systems-index §3`（K-012 / K-052）。
 */

export type HintStyleTier = 'A' | 'B';

/** 当前启用的提示强度档位：`'A'` 温和强化（默认）| `'B'` 强提示档。 */
export const HINT_STYLE_TIER: HintStyleTier = 'A';

export interface IdleHintStyleSpec {
  readonly periodMs: number;
  readonly alphaMin: number;
  readonly alphaMax: number;
  readonly alphaStatic: number;
  readonly sizeScale: number;
  readonly haloLineWidth: number;
  readonly haloAlphaScale: number;
  readonly mainLineWidth: number;
  readonly pulseEnabled: boolean;
  readonly pulsePeriodMs: number;
  readonly pulseExpand: number;
  readonly pulseAlphaMax: number;
  readonly pulseLineWidth: number;
}

export const IDLE_HINT_STYLES: Readonly<Record<HintStyleTier, IdleHintStyleSpec>> = {
  A: {
    periodMs: 1800,
    alphaMin: 0.4,
    alphaMax: 0.78,
    alphaStatic: 0.78,
    sizeScale: 1.04,
    haloLineWidth: 3.5,
    haloAlphaScale: 0.45,
    mainLineWidth: 2.5,
    pulseEnabled: false,
    pulsePeriodMs: 1400,
    pulseExpand: 0.24,
    pulseAlphaMax: 0.65,
    pulseLineWidth: 2.2,
  },
  B: {
    periodMs: 1100,
    alphaMin: 0.72,
    alphaMax: 1,
    alphaStatic: 1,
    sizeScale: 1.05,
    haloLineWidth: 7.5,
    haloAlphaScale: 0.85,
    mainLineWidth: 4.2,
    pulseEnabled: true,
    pulsePeriodMs: 1400,
    pulseExpand: 0.24,
    pulseAlphaMax: 0.65,
    pulseLineWidth: 2.2,
  },
};

export interface FocusRingStyleSpec {
  readonly periodMs: number;
  readonly alphaMin: number;
  readonly alphaMax: number;
  readonly alphaStatic: number;
  readonly sizeScale: number;
  readonly sizePulseGain: number;
  readonly fillAlpha: number;
  readonly fillScale: number;
  readonly haloLineWidth: number;
  readonly haloAlphaScale: number;
  readonly mainLineWidth: number;
}

export const FOCUS_RING_STYLES: Readonly<Record<HintStyleTier, FocusRingStyleSpec>> = {
  A: {
    periodMs: 1000,
    alphaMin: 0.58,
    alphaMax: 1,
    alphaStatic: 0.92,
    sizeScale: 1.02,
    sizePulseGain: 0,
    fillAlpha: 0.14,
    fillScale: 0.94,
    haloLineWidth: 5.5,
    haloAlphaScale: 0.62,
    mainLineWidth: 3.5,
  },
  B: {
    periodMs: 900,
    alphaMin: 0.62,
    alphaMax: 1,
    alphaStatic: 0.95,
    sizeScale: 1.0,
    sizePulseGain: 0.06,
    fillAlpha: 0.24,
    fillScale: 0.96,
    haloLineWidth: 6.5,
    haloAlphaScale: 0.78,
    mainLineWidth: 4.0,
  },
};
