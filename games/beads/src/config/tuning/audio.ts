import { TIMER_TICK } from './gameplay.js';
// [WXG-T-1286 · v2.24] 自适应流珠档位判据（单向无环：motion.ts 不回引本模块）。
import { IMPACT_TIER_BIG_MIN, IMPACT_TIER_MED_MIN } from './motion.js';

// ───────────── 音频 clip id（真源：`design/audio/audio-events.md §1`，共 23 条）
// A05-24：本导出集 **≡ §1 表**（双向无孤儿）；新增音效必须先改 §1 再改这里。
// v1.26（WXG-T-152）：+`sfx_denied`（WXG-T-128 裁定 3，G7 原子批）。
// WXG-T-1165（TODO-AV-02）：+`sfx_iron_steam` +`sfx_color_complete`（21 sfx + 1 bgm = 22）。
// WXG-T-1185：+`sfx_timeup`（22 sfx + 1 bgm = 23，v2.14）。
/** BGM clip played with `loop: true` on the bgm channel (architecture §2).
 *  [WXG-T-1201 · v2.20] `bgm_main` = **曲1 菜单主题曲**（BOOT/主菜单/关卡地图垫底；
 *  文件路线 = `audio-voices.ts` assetFile → `subpackages/audio/bgm_menu.mp3`，porch 退役）。 */
export const AUDIO_CLIP_BGM = 'bgm_main';
/** [WXG-T-1201 · v2.20] 曲2 简单/中等关（PLAYING tier 0–1 / BOOT 垫底 / 禅意）。 */
export const AUDIO_CLIP_BGM_EASY = 'bgm_easy';
/** [WXG-T-1201 · v2.20] 曲3 难/超难关（PLAYING tier 2–3 / boss / 冲刺）。 */
export const AUDIO_CLIP_BGM_HARD = 'bgm_hard';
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
/** [WXG-T-1185] 结束边界音：倒计时归零帧中性「时间到」下行三音+尾音下坠（ux-spec §5「时间到边界」行；K-250 小喇叭可闻；12-06 听检二轮返修）。 */
export const AUDIO_CLIP_TIMEUP = 'sfx_timeup';
// [WXG-T-1290 · v2.25] 六方原子批（与 §1 表行、systems-index §3.12、audio-voices、audioAssets、
// SFX_TABLE、SPEC_CLIPS 同批勿拆，A05-24 双向闭包）：四条手作真采样。
/** 盘→托取回落槽轻脆木豆声（ux-spec §5「取回入槽」行；`FeedbackFx.trayLandBeat` 触发；140ms）。 */
export const AUDIO_CLIP_TRAY_LAND = 'sfx_tray_land';
/** 熨贴片专属音（`powerup:used[windowRestore]`；480ms）。 */
export const AUDIO_CLIP_POWERUP_IRON = 'sfx_powerup_iron';
/** 抖豆筛专属音（`powerup:used[randomRestore]`；450ms）。 */
export const AUDIO_CLIP_POWERUP_SIEVE = 'sfx_powerup_sieve';
/** 扫豆刷专属音（`powerup:used[trayRestore]`；420ms）。 */
export const AUDIO_CLIP_POWERUP_BRUSH = 'sfx_powerup_brush';
// [WXG-T-1293 · v2.26 · 2.8d-0B] 六方原子批（AUDIO_CLIP_TOTAL 29→32，A05-24 双向闭包）：
// 3 条心流巅峰/飞钟加时/新纪录盖印仪式真采样，供包 D1（WXG-T-1291）直接接线消费。
/** Lv4 匠心入微 Fever 爆发音（温润古铜编钟 + 木琴共鸣和弦；650ms）。 */
export const AUDIO_CLIP_COMBO_FEVER = 'sfx_combo_fever';
/** +Xs 飞钟命中闹钟清脆黄铜小铃音（清色奖秒 & 高连击加秒共用；420ms）。 */
export const AUDIO_CLIP_TIME_BONUS = 'sfx_time_bonus';
/** 结算「新纪录」胡桃木盖印 + 亮金竖琴短琶音（750ms）。 */
export const AUDIO_CLIP_NEW_BEST = 'sfx_new_best';
// [WXG-T-1355 · v2.35 · v4.5] 六方原子批（AUDIO_CLIP_TOTAL 32→35，A05-24 双向闭包）：
// 3 条定格沙漏 / 学徒晋升手作真采样，供 WXG-T-1356（定格沙漏）与 WXG-T-1351（学徒晋升）接线消费。
/** 定格沙漏启动：温润玻璃轻翻 + 细腻落沙 + 静谧空灵短铃（450ms）。 */
export const AUDIO_CLIP_POWERUP_HOURGLASS = 'sfx_powerup_hourglass';
/** 定格沙漏解冻提醒：清脆短促双轻叮（260ms）。 */
export const AUDIO_CLIP_HOURGLASS_THAW = 'sfx_hourglass_thaw';
/** 学徒晋升 / 毕业出师：暖木风铃小和弦（G 大调；550ms）。 */
export const AUDIO_CLIP_APPRENTICE_RANKUP = 'sfx_apprentice_rankup';
// [WXG-T-1446] 外围正反馈与角色声标三件（AUDIO_CLIP_TOTAL 35→38）：
/** 领奖 / 购买 / 解锁：温暖清脆木铃金币音（G 大调；420ms）。 */
export const AUDIO_CLIP_REWARD_CLAIM = 'sfx_reward_claim';
/** 展厅火漆印章盖定：沉稳暖木闷击 + 轻脆落定（360ms）。 */
export const AUDIO_CLIP_STAMP_SEAL = 'sfx_stamp_seal';
/** 小猫「咪豆」气泡弹出：软萌轻巧短气声（260ms）。 */
export const AUDIO_CLIP_CAT_CHIRP = 'sfx_cat_chirp';

// ─────────── §3.12 冻结常量镜像（真源：`gdd/systems-index.md §3.12`，v1.18）
/** 高频短音（`sfx_place`/`sfx_select`）per-clip 最小重触发间隔。 */
export const AUDIO_SFX_MIN_INTERVAL = 0.05;
/**
 * [WXG-T-1147 · TODO-FLOW-02] 批量落子「触底拍」抽稀地板（§3.12 冻结镜像，**v2.24 自适应**）：
 * 0.070 → **0.060 s**（用户拍板 Q2=A，WXG-T-1286）：**小批**（`< 4` 颗）默认抽稀地板；
 * 中/大批走 `placeCadenceForBatch` 48ms/42ms。历史：0.035 → 0.070（v2.17 收紧沉静克制）。
 */
export const AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.060;
/**
 * [WXG-T-1286 · v2.24] 单批触底拍总上限：3 → **5**（自适应：小批 3 / 中批 4 / 大批 5，
 * 末拍 `lastInBatch` 强制放行；§3.12 冻结镜像；落地面 = `feedback-fx.ts`）。
 * 历史：v2.17（WXG-T-1194）钉 3。
 */
export const AUDIO_PLACE_BATCH_MAX_BEATS = 5;
/**
 * [WXG-T-1286 · v2.24] 自适应流珠档位（返回预分配深冻结对象，零分配；纯查表）：
 * `< IMPACT_TIER_MED_MIN`（4）⇒ 小批；`< IMPACT_TIER_BIG_MIN`（9）⇒ 中批；其余大批。
 */
export interface BatchAudioCadence {
  readonly maxBeats: number;
  readonly minIntervalSec: number;
}
export const AUDIO_PLACE_CADENCE_SMALL_MAX_BEATS = 3;
export const AUDIO_PLACE_CADENCE_SMALL_MIN_INTERVAL = AUDIO_PLACE_BEAT_MIN_INTERVAL;
export const AUDIO_PLACE_CADENCE_MED_MAX_BEATS = 4;
export const AUDIO_PLACE_CADENCE_MED_MIN_INTERVAL = 0.048;
export const AUDIO_PLACE_CADENCE_BIG_MAX_BEATS = AUDIO_PLACE_BATCH_MAX_BEATS;
export const AUDIO_PLACE_CADENCE_BIG_MIN_INTERVAL = 0.042;
/** [WXG-T-1286 · v2.24] 大批（`batchSize >= IMPACT_TIER_BIG_MIN`）末拍重音叠乘；经 `applyMaterialVolume` 钳 `[0.5, 1.0]` 防爆音。 */
export const AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL = 1.12;
const CADENCE_SMALL: BatchAudioCadence = Object.freeze({
  maxBeats: AUDIO_PLACE_CADENCE_SMALL_MAX_BEATS,
  minIntervalSec: AUDIO_PLACE_CADENCE_SMALL_MIN_INTERVAL,
});
const CADENCE_MED: BatchAudioCadence = Object.freeze({
  maxBeats: AUDIO_PLACE_CADENCE_MED_MAX_BEATS,
  minIntervalSec: AUDIO_PLACE_CADENCE_MED_MIN_INTERVAL,
});
const CADENCE_BIG: BatchAudioCadence = Object.freeze({
  maxBeats: AUDIO_PLACE_CADENCE_BIG_MAX_BEATS,
  minIntervalSec: AUDIO_PLACE_CADENCE_BIG_MIN_INTERVAL,
});
/** [WXG-T-1286 · v2.24] 批大小 → 触底拍档（零分配纯函数；异常输入按小批档回落）。 */
export function placeCadenceForBatch(batchSize: number): BatchAudioCadence {
  if (!Number.isFinite(batchSize) || batchSize < IMPACT_TIER_MED_MIN) return CADENCE_SMALL;
  if (batchSize < IMPACT_TIER_BIG_MIN) return CADENCE_MED;
  return CADENCE_BIG;
}
/**
 * [WXG-T-1286 · v2.24] 五声音阶拓宽（8 档严格单调，尾档 **1.682**）：
 * 历史：v2.17 收窄 `[1.0 … 1.498]`（纯五度封顶）；本批按拍板 Q2=A 拓宽至 `1.682`
 * （高音反降 18% → 减益 -6%，见 `placeVolumeForRate`）。`AUDIO_PLACE_SCALE_BASE_MAX = 4` 不变。
 */
export const AUDIO_PLACE_PENTATONIC_RATES: readonly number[] = Object.freeze([
  1.0, 1.059, 1.122, 1.26, 1.335, 1.498, 1.587, 1.682,
]);
/** [WXG-T-1147] 音阶顺延连续窗（ms）：断窗 >2.5s ⇒ **静默**回落基准（不播 combo_break）。 */
export const AUDIO_PLACE_SCALE_WINDOW_MS = 2500;
/** [WXG-T-1147] 窗内每批起始音阶顺延量（半档 = 0.5 个表索引）。 */
export const AUDIO_PLACE_SCALE_LEAN = 0.5;
/**
 * [WXG-T-1166 · TODO-AV-03] 批起始音阶基准封顶（表索引）：8 档末索引 `7`，基准只推到
 * `4` ⇒ 保留顶部 3 档 `4→5→6→7` 给批内逐颗爬升（⛔ 长连后整批贴顶平直）。
 */
export const AUDIO_PLACE_SCALE_BASE_MAX = 4;
/** [WXG-T-1166] 断窗阶梯回落：每完整越过 1 个 `AUDIO_PLACE_SCALE_WINDOW_MS` 静默降 1 档（钳至 0）。 */
export const AUDIO_PLACE_SCALE_FALLBACK_STEP = 1;
/**
 * [WXG-T-1166] 听觉闪烁红线（镜像 `systems-index.md §3.12`，⛔ 不改 §3.12 本体）：
 * 任一周期性音频源起音密度 `≤ 3 Hz`。机验 = `tests/audio-cadence.test.ts` S4
 * （此前 review-2026-10-27 L70/L113 登记「未机验」，本单补守卫）。
 */
export const AUDIO_HEARABLE_FLASH_HZ = 3;
/** [WXG-T-1194 · v2.17] 盘面珠选（`board:selected`）变调 = `sfx_select` 的 1.05x 温和变体（旧 1.12 刺耳）。 */
export const AUDIO_BOARD_SELECT_RATE = 1.05;
/**
 * [WXG-T-1194 · v2.17] `sfx_ui_tap` 限流（§3.12 冻结镜像）：旧无限流（0）⇒ 连点每帧响；
 * 0.08s 窗内去重只发 1 声（落地面 = `game-settings.ts::SFX_MIN_INTERVAL`）。
 */
export const AUDIO_UI_TAP_MIN_INTERVAL = 0.08;
/**
 * [WXG-T-1194 · v2.17] `sfx_select` 限流（§3.12 冻结镜像）：共用 0.05 → 独立 0.08。
 * `AUDIO_SFX_MIN_INTERVAL = 0.05` 冻结值保留给单发 `sfx_place` 不动。
 */
export const AUDIO_SELECT_MIN_INTERVAL = 0.08;
/**
 * [WXG-T-1194 · v2.17] 三总线基准增益（§3.12 `[TODO]` 定档，audio-spec §2.1）：
 * BGM 0.30（实测 RMS ≈ -22.3 dBFS）/ SFX 0.42 / UI 0.28。四阶响度全部派生自这三档（K-174）。
 */
export const AUDIO_BUS_GAIN_BGM = 0.3;
export const AUDIO_BUS_GAIN_SFX = 0.42;
export const AUDIO_BUS_GAIN_UI = 0.28;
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
/**
 * [WXG-T-1290 · v2.25] 盘→托取回落槽「触槽拍」抽稀与倍频（§3.3；与落子音阶游标硬隔离）：
 * `MIN_INTERVAL = 0.04` s（40ms 批内间隔地板，与批内 1–2 拍抽稀双保险）；
 * 总上限 `MAX_BEATS = 2`（首+末）；双音触发最小颗数 `DUAL_MIN_COUNT = 3`（1–2 颗仅末 1 拍）；
 * 首/末拍微倍频 `FIRST_RATE = 0.98` / `LAST_RATE = 1.04`（经 `applyMaterialAudioRate` 叠材质 rateMul）。
 */
export const AUDIO_TRAY_LAND_MIN_INTERVAL = 0.04;
export const AUDIO_TRAY_LAND_MAX_BEATS = 2;
export const AUDIO_TRAY_LAND_DUAL_MIN_COUNT = 3;
export const AUDIO_TRAY_LAND_FIRST_RATE = 0.98;
export const AUDIO_TRAY_LAND_LAST_RATE = 1.04;
/** 单帧派发上限（框架 `AudioScheduler` 默认值的显式冻结，不传参漂移）。 */
export const AUDIO_MAX_PER_FRAME = 6;
/** 本游 clip 总数（= §1 表行数；A05-24 闭合判据的账目）。
 *  v1.26：19→20（+`sfx_denied`，WXG-T-152）· v2.11：20→22（+`sfx_iron_steam` +`sfx_color_complete`，
 *  WXG-T-1165 原子批：与 §1 表行、id 常量、audio-voices、audioAssets、SPEC_CLIPS 同批，勿拆）·
 *  v2.14：22→23（+`sfx_timeup`，WXG-T-1185 同批五方，引 §3.12）·
 *  v2.20：23→25（+`bgm_easy` +`bgm_hard`，WXG-T-1201 同批六方：§1 表行、id 常量、audio-voices、
 *  SPEC_CLIPS、systems-index §3.12、audio-spec §3.1 同批——BGM 由 1 首 → 3 首难度映射，porch 退役）。
 *  v2.25：25→29（+`sfx_tray_land` +`sfx_powerup_iron` +`sfx_powerup_sieve` +`sfx_powerup_brush`，
 *  WXG-T-1290 六方原子批：§1 表行、id 常量、audio-voices、audioAssets、SFX_TABLE、SPEC_CLIPS、
 *  systems-index §3.12、ux-spec §5、audio-spec §2.2/§4.3 同批，A05-24 双向闭包，勿拆）。
 *  v2.26：29→32（+`sfx_combo_fever` +`sfx_time_bonus` +`sfx_new_best`，WXG-T-1293 / 2.8d-0B
 *  前置声音采样批六方原子批，A05-24 双向闭包，供 WXG-T-1291 包 D1 直接消费）。
 *  v2.35：32→35（+`sfx_powerup_hourglass` +`sfx_hourglass_thaw` +`sfx_apprentice_rankup`，
 *  WXG-T-1355 六方原子批，A05-24 双向闭包，供 WXG-T-1356 / WXG-T-1351 接线消费）。
 *  v2.38：35→38（+`sfx_reward_claim` +`sfx_stamp_seal` +`sfx_cat_chirp`，WXG-T-1446）。 */
export const AUDIO_CLIP_TOTAL = 38;

/** [WXG-T-1201 · v2.20] tier→BGM clip 冻结映射（正本 = `production/specs/beads-bgm-remake/spec.md` §2
 *  v0.3；用户拍板「简单/中等关一首、难/超难关一首」，替代 audio-spec §3.1b rng 轮播）。
 *  L4 纯函数零 rng；`tier ∈ {0,1}` → 曲2，`tier ≥ 2`（含 boss）→ 曲3；异常/未知 tier 确定性回退曲2。
 *  机验 = `tests/audio-dispatch.test.ts`（映射表 + 边界）。 */
export function bgmClipForTier(tier: number): string {
  return Number.isFinite(tier) && tier >= 2 ? AUDIO_CLIP_BGM_HARD : AUDIO_CLIP_BGM_EASY;
}

/**
 * [WXG-T-1290 · v2.25] 道具类型 → 专属音效 clip 分流（零分配纯函数；L4 无 rng）。
 * `windowRestore → sfx_powerup_iron`、`randomRestore → sfx_powerup_sieve`、
 * `trayRestore → sfx_powerup_brush`；其余/旧测试/未知类型兜底 `sfx_powerup`（K-053）。
 * 机验 = `tests/effects-dispatch.test.ts`。
 */
export function powerupClipForType(type: unknown): string {
  if (type === 'windowRestore') return AUDIO_CLIP_POWERUP_IRON;
  if (type === 'randomRestore') return AUDIO_CLIP_POWERUP_SIEVE;
  if (type === 'trayRestore') return AUDIO_CLIP_POWERUP_BRUSH;
  // `[WXG-T-1356 · spec §2.4-3]` 定格沙漏专属真采样（WXG-T-1355 六方原子批已入库）。
  if (type === 'hourglass') return AUDIO_CLIP_POWERUP_HOURGLASS;
  return AUDIO_CLIP_POWERUP;
}

/** SFX base64 资产总预算（KB，进主包 JS；WXG-T-1165 抬 90→120，实测 119.7 KB @ WXG-T-1185）。
 *  守卫 = `tests/audio-asmr-assets.test.ts`（Σ base64 长度 ≤ 本值）。 */
export const AUDIO_SFX_BASE64_BUDGET_KB = 120;

/** SFX 素材轨烧入采样率（Hz；WXG-T-1198 方案 A 拍板：素材**保留全长** + 22.05kHz 降采样守 PCM 预算——
 *  22 条全长 ≈21s @44.1kHz = 1879KB 超门，@22.05kHz ≈940KB 门内。>11kHz 切除对已过 3800Hz
 *  低通的高频类无损，旋律类泛音 ≤10kHz 仍在奈奎斯特内）。DSP 合成回退轨仍 44100Hz。 */
export const AUDIO_SFX_ASSET_SR = 22050;

/** SFX 解码后 PCM 估算预算（字节 = 1.2 MB；WXG-T-1198 实测估算 ≈940 KB @22.05kHz 全长）。
 *  口径（v1.52 素材轨改真实值）= Σ ceil(durMs/1000 × AUDIO_SFX_ASSET_SR × 2)（mono 16bit），
 *  时长真源 = `audioAssets.ts::AUDIO_ASSET_DURATIONS_MS`。 */
export const AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291;

// ─────────── [WXG-T-1166 · TODO-AV-03] 普通关卡音频调参表（spec §3.1）

/** 普通关卡落子音频节拍调参表（只读；字段一律**派生**自上方冻结镜像，⛔ 二次登记数值 = K-174）。 */
export interface NormalAudioCadenceTuning {
  readonly pentatonicRates: readonly number[];
  readonly scaleWindowMs: number;
  readonly scaleLeanStep: number;
  readonly scaleBaseMax: number;
  readonly scaleFallbackStep: number;
  readonly beatMinIntervalSec: number;
  /** [WXG-T-1194 · v2.17] 单批触底拍上限（`AUDIO_PLACE_BATCH_MAX_BEATS` 派生）。 */
  readonly batchMaxBeats: number;
  readonly hearableFlashMaxHz: number;
  readonly silentTimeoutBreak: boolean;
}

/** 普通关卡音频节拍唯一调参入口（`FeedbackFx` 与单测共读；新增档位只改这里）。 */
export const NORMAL_AUDIO_CADENCE: NormalAudioCadenceTuning = Object.freeze({
  pentatonicRates: AUDIO_PLACE_PENTATONIC_RATES,
  scaleWindowMs: AUDIO_PLACE_SCALE_WINDOW_MS,
  scaleLeanStep: AUDIO_PLACE_SCALE_LEAN,
  scaleBaseMax: AUDIO_PLACE_SCALE_BASE_MAX,
  scaleFallbackStep: AUDIO_PLACE_SCALE_FALLBACK_STEP,
  beatMinIntervalSec: AUDIO_PLACE_BEAT_MIN_INTERVAL,
  batchMaxBeats: AUDIO_PLACE_BATCH_MAX_BEATS,
  hearableFlashMaxHz: AUDIO_HEARABLE_FLASH_HZ,
  silentTimeoutBreak: true,
});

/**
 * [WXG-T-1166 · AV-04 预留] 单批落子调制（材质差异化倍频/音量，TODO-AV-04 才实现查表）：
 * 本单只锁类型签名与 `samplePentatonicRate` 透传口，⛔ 不建材质表。
 */
export interface AudioPlaceModulation {
  readonly rateMul?: number;
  readonly volumeMul?: number;
}
/** AV-04 预留调制器签名：`(基准倍频, 材质 id) → 调制量`。 */
export type AudioPlaceModulator = (baseRate: number, materialId?: string) => AudioPlaceModulation;

/**
 * [WXG-T-1166] 批起始音阶基准推进（零分配纯函数，`FeedbackFx` 与单测共调）：
 * ① 首批/异常时差（非有限或负）⇒ 归 0；
 * ② 窗内（含精确边界 2500ms）⇒ `+scaleLeanStep`，封顶 `scaleBaseMax`；
 * ③ 超窗 ⇒ 每完整越过 1 窗静默降 `scaleFallbackStep` 档（阶梯回落，向下钳 0）。
 */
export function advancePlaceScaleBase(
  prevBase: number,
  elapsedSinceLastBatchMs: number,
  cadence: NormalAudioCadenceTuning = NORMAL_AUDIO_CADENCE,
): number {
  if (!Number.isFinite(elapsedSinceLastBatchMs) || elapsedSinceLastBatchMs < 0) return 0;
  if (elapsedSinceLastBatchMs <= cadence.scaleWindowMs) {
    return Math.min(Math.max(0, prevBase) + cadence.scaleLeanStep, cadence.scaleBaseMax);
  }
  const missedWindows = Math.floor(elapsedSinceLastBatchMs / cadence.scaleWindowMs);
  return Math.max(0, Math.min(prevBase, cadence.scaleBaseMax) - missedWindows * cadence.scaleFallbackStep);
}

/**
 * [WXG-T-1166] 音阶表采样（零分配纯函数）：浮点索引钳至 `[0, len-1]`（NaN 视作 0）后
 * 相邻两档线性插值；AV-04 `mod.rateMul` 为有限正数时透传乘算，否则恒等。空表兜底 1。
 */
export function samplePentatonicRate(
  scaleIndex: number,
  rates: readonly number[] = AUDIO_PLACE_PENTATONIC_RATES,
  mod?: AudioPlaceModulation,
): number {
  if (rates.length === 0) return 1;
  const last = rates.length - 1;
  const idx = Math.min(Math.max(Number.isFinite(scaleIndex) ? scaleIndex : 0, 0), last);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const baseRate = rates[lo]! + (rates[hi]! - rates[lo]!) * (idx - lo);
  const mul = mod?.rateMul;
  return mul !== undefined && Number.isFinite(mul) && mul > 0 ? baseRate * mul : baseRate;
}

/**
 * [WXG-T-1194 · v2.17] 高音等响度微减益（零分配纯函数，`beads-game.ts` placeBeat 共调）；
 * **[WXG-T-1286 · v2.24]** 减益斜率 **-18% → -6%**、封顶 **0.82 → 0.94**（音阶同步拓宽至 1.682）：
 * ① 非有限或 `rate ≤ 1` ⇒ 1.0（低音不减、异常确定性回退）；
 * ② `rate ∈ (1, 1.682]` 线性衰减至 0.94（`1 - 0.06 × min(1, (rate-1)/0.682)`）；
 * ③ `rate > 1.682` 钳位 0.94（单调不增）。
 * 接入：`placeBeat` 将 `profile.place.volumeMul × placeVolumeForRate(finalRate)`
 * 经 `applyMaterialVolume` 透传 `_sfx(AUDIO_CLIP_PLACE, ...)`（随 rate 升高 volume 单调不增）。
 */
export function placeVolumeForRate(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 1) return 1;
  if (rate <= 1.682) return 1 - 0.06 * Math.min(1, (rate - 1) / 0.682);
  return 0.94;
}

// ─────────── [WXG-T-1286 · v2.24] 普通关柔和连击和弦（spec §3.2；派发面 = effects-dispatch.ts）
/** Lv1 柔和增益（`combo:up` tier=1；旧 v2.17 普通关硬静音 → 恢复柔和和弦）。 */
export const AUDIO_NORMAL_COMBO_VOL_T1 = 0.65;
/** Lv2 柔和增益。 */
export const AUDIO_NORMAL_COMBO_VOL_T2 = 0.72;
/** Lv3 柔和增益（`+3` 里程碑另行叠 `rate = AUDIO_NORMAL_COMBO_MILESTONE_RATE`）。 */
export const AUDIO_NORMAL_COMBO_VOL_T3 = 0.78;
/** Lv3 `+3` 里程碑（`streak > COMBO_STREAK_TIERS[2]`）倍频 = 1.06（对齐 jelly 材质顶档倍率口径）。 */
export const AUDIO_NORMAL_COMBO_MILESTONE_RATE = 1.06;
