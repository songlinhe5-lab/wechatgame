/**
 * Block Blast 纯表现层曲线参数（M2 果冻弹簧 / 粒子 / 飘字 / 音阶 / 节流）。
 *
 * 不进入 `systems-index.md §3` 冻结表；只服务观感，严禁反向决定任何玩法逻辑时序（K-052）。
 * 弹簧基础曲线数值集中在 `src/config/tuning.ts §3.7`，本文件只放表现层衍生参数。
 */

// 果冻弹簧曲线
export const JELLY_SPRING_DAMPING = 7.5;
export const JELLY_SPRING_OMEGA = 30;
export const JELLY_NEIGHBOR_MS = 240;

// 抓起与悬停
export const PICKUP_WOBBLE_AMP = 0.14;
export const PICKUP_WOBBLE_MS = 220;
export const HOVER_SCALE = 1.04;
export const HOVER_SCALE_MS = 90;
export const DRAG_SHADOW_OFFSET_Y = 10;
export const DRAG_SHADOW_ALPHA = 0.22;

// 新牌入场错峰
export const TRAY_DEAL_STAGGER_MS = 45;
export const TRAY_DEAL_START_SCALE = 0.72;
export const TRAY_DEAL_MS = 280;

// 满行预判微颤与消除前鼓胀
export const PREVIEW_TREMBLE_AMP = 0.035;
export const PREVIEW_TREMBLE_OMEGA = 18;
export const CLEAR_SWELL_MS = 55;
export const CLEAR_SWELL_SCALE = 1.16;

// 微震 / 粒子 / 飘字 / 彩屑 / 波纹 / 扫光 / 桌垫脉冲
export const SHAKE_DURATION_MS = 110;
export const SHAKE_AMP_PX = 5;
export const PARTICLE_GRAVITY = 460;
export const PARTICLE_LIFE_MS = 320;
export const POPUP_POOL_SIZE = 8;
export const POPUP_LIFE_MS = 620;
export const POPUP_RISE_PX = 56;
export const CONFETTI_POOL_SIZE = 24;
export const ALL_CLEAR_WAVE_MS = 360;
export const RECORD_SWEEP_MS = 450;
export const MAT_PULSE_IMPULSE = 0.45;
export const MAT_PULSE_STOP_EPS = 0.005;

// 五声音阶变调与节流 / 延迟补震
export const COMBO_PENTATONIC_RATES: readonly number[] = Object.freeze([
  1.0,
  1.122,
  1.26,
  1.498,
  1.682,
  2.0,
]);
export const SNAP_SFX_MIN_INTERVAL_S = 0.055;
export const MULTI_CLEAR_ECHO_HAPTIC_S = 0.07;
export const ALL_CLEAR_ECHO_HAPTIC_S = 0.09;
