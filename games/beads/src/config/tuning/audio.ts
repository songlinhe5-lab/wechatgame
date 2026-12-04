import { TIMER_TICK } from './gameplay.js';

// ───────────── 音频 clip id（真源：`design/audio/audio-events.md §1`，共 22 条）
// A05-24：本导出集 **≡ §1 表**（双向无孤儿）；新增音效必须先改 §1 再改这里。
// v1.26（WXG-T-152）：+`sfx_denied`（WXG-T-128 裁定 3，G7 原子批）。
// WXG-T-1165（TODO-AV-02）：+`sfx_iron_steam` +`sfx_color_complete`（21 sfx + 1 bgm = 22）。
/** BGM clip played with `loop: true` on the bgm channel (architecture §2). */
export const AUDIO_CLIP_BGM = 'bgm_main';
/** UI tap sfx — every panel button uses it（§5 无行 ⇒ 待 Q-A05-1 归位，见 §5 未纳入）。 */
export const AUDIO_CLIP_UI_TAP = 'sfx_ui_tap';
/** 结算星入场音效（ux-spec §5「每星"叮"上行」，逐颗 150ms）。 */
export const AUDIO_CLIP_STAR = 'sfx_star';
export const AUDIO_CLIP_PLACE = 'sfx_place';
export const AUDIO_CLIP_SELECT = 'sfx_select';
export const AUDIO_CLIP_REJECT = 'sfx_reject';
export const AUDIO_CLIP_DISSOLVE = 'sfx_dissolve';
export const AUDIO_CLIP_POWERUP = 'sfx_powerup';
export const AUDIO_CLIP_COMBO_T1 = 'sfx_combo_t1';
export const AUDIO_CLIP_COMBO_T2 = 'sfx_combo_t2';
export const AUDIO_CLIP_COMBO_T3 = 'sfx_combo_t3';
export const AUDIO_CLIP_COMBO_BREAK = 'sfx_combo_break';
export const AUDIO_CLIP_URGENT_BEAT = 'sfx_urgent_beat';
export const AUDIO_CLIP_TRAY_FULL = 'sfx_tray_full';
export const AUDIO_CLIP_STAGE = 'sfx_stage';
export const AUDIO_CLIP_CLEAR = 'sfx_clear';
export const AUDIO_CLIP_PANEL_IN = 'sfx_panel_in';
export const AUDIO_CLIP_PANEL_OUT = 'sfx_panel_out';
export const AUDIO_CLIP_REVIVE_OK = 'sfx_revive_ok';
/** G7 不可填格轻压（WXG-T-128 裁定 3 新增第 20 剪辑；ux-spec §5「不可填格轻压」行 = 权威源）。 */
export const AUDIO_CLIP_DENIED = 'sfx_denied';
// [WXG-T-1165 · TODO-AV-02] 两条新 clip（与 audio-events §1 / systems-index §3.12 /
// audio-voices / audioAssets 五方同批转正，A05-24 双向闭包）：
// `sfx_iron_steam` = 烫熨段 2 热烫起音（原速独占，替代 `sfx_dissolve@0.65` 借道）；
// `sfx_color_complete` = 单色齐备引爆帧 Fmaj9 和弦（替代 `sfx_combo_t3` 复用）。
export const AUDIO_CLIP_IRON_STEAM = 'sfx_iron_steam';
export const AUDIO_CLIP_COLOR_COMPLETE = 'sfx_color_complete';

// ─────────── §3.12 冻结常量镜像（真源：`gdd/systems-index.md §3.12`，v1.18）
/** 高频短音（`sfx_place`/`sfx_select`）per-clip 最小重触发间隔。 */
export const AUDIO_SFX_MIN_INTERVAL = 0.05;
/**
 * [WXG-T-1147 · TODO-FLOW-02] 批量落子「触底拍」抽稀地板（§3.12 冻结镜像）：
 * 一批珠在 150–220ms 窗内逐颗触底发声而不糊成机关枪（帧量化 16.7ms ⇒
 * 实际间隔 ~33–50ms，奏出 4–6 记，计划 §3.4）。
 */
export const AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.035;
/**
 * [WXG-T-1147] 五声音阶倍频表（计划 §3.4）：第 i 档 = 基准音 × 表值，零新增
 * 音频资源。逐颗音阶基为**浮点**（批起始可占半档），相邻两档线性插值。
 */
export const AUDIO_PLACE_PENTATONIC_RATES: readonly number[] = [1.0, 1.122, 1.26, 1.498, 1.682, 2.0];
/** [WXG-T-1147] 音阶顺延连续窗（ms）：断窗 >2.5s ⇒ **静默**回落基准（不播 combo_break）。 */
export const AUDIO_PLACE_SCALE_WINDOW_MS = 2500;
/** [WXG-T-1147] 窗内每批起始音阶顺延量（半档 = 0.5 个表索引）。 */
export const AUDIO_PLACE_SCALE_LEAN = 0.5;
/** [WXG-T-1147] 盘面珠选（`board:selected`）变调 = `sfx_select` 的 1.12x 变体（哑巴修复②）。 */
export const AUDIO_BOARD_SELECT_RATE = 1.12;
/** `sfx_reject` 限流 = §3.8「错误反馈 ≤2 次/秒」的音频侧换算。 */
export const AUDIO_REJECT_MIN_INTERVAL = 0.5;
/** 告急心跳周期：**不新造数值** = `TIMER_TICK`（与 §5 视觉 1000ms 脉冲同周期）。 */
export const AUDIO_URGENT_BEAT_PERIOD = TIMER_TICK;
/** 告急心跳派生限流 = 周期 − 0.1s 余量（吸收 fixedStep 尾差，防偶发双拍）。 */
export const AUDIO_URGENT_MIN_INTERVAL = 0.9;
/**
 * 满槽告警防御档。⛔ v1.22 作废死值保留（§3.12g，WXG-T-130 案 A / WXG-T-136）：
 * 触发源 `tray:full` 玩法侧零发射 ⇒ 本间隔无事件可限；死路径保留（供料复活自动
 * 恢复生效）。**不删**——`AUDIO_CLIP_TRAY_FULL` 仍在 A05-24 20-clip 闭合集内，
 * `audio-events §1`（音频域，本单禁改）未删行。
 */
export const AUDIO_TRAYFULL_MIN_INTERVAL = 1.0;
/** 单帧派发上限（框架 `AudioScheduler` 默认值的显式冻结，不传参漂移）。 */
export const AUDIO_MAX_PER_FRAME = 6;
/** 本游 clip 总数（= §1 表行数；A05-24 闭合判据的账目）。
 *  v1.26：19→20（+`sfx_denied`，WXG-T-152）· v2.11：20→22（+`sfx_iron_steam` +`sfx_color_complete`，
 *  WXG-T-1165 原子批：与 §1 表行、id 常量、audio-voices、audioAssets、SPEC_CLIPS 同批，勿拆）。 */
export const AUDIO_CLIP_TOTAL = 22;

/** SFX base64 资产总预算（KB，进主包 JS；WXG-T-1165 抬 90→120，实测 112.7 KB）。
 *  守卫 = `tests/audio-asmr-assets.test.ts`（Σ base64 长度 ≤ 本值）。 */
export const AUDIO_SFX_BASE64_BUDGET_KB = 120;

/** SFX 解码后 PCM 估算预算（字节 = 1.2 MB；实测估算 990.2 KB）。
 *  口径 = Σ ceil(durMs/1000 × 44100 × 4)，时长真源 = `audioAssets.ts::AUDIO_ASSET_DURATIONS_MS`。 */
export const AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291;
