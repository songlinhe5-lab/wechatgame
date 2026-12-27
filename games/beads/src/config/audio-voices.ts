/**
 * audio-voices.ts — beads 的 clip → 合成配方表（WXG-T-096 / BD-05b）。
 *
 * **为什么住在游戏侧而不是框架**：框架的 `SynthAudioBackend` 是引擎，不是素材库。
 * 一旦 `sfx_place` 这类玩法 id 进了 `packages/framework`，框架就认识了一款游戏
 * （违反 ADR-0002 的分层方向）。因此游戏通过 `Game.audioVoices` 把配方交给
 * `Platform.createAudioBackend({ voices })` 渲染 —— 决策记录：ADR-0013。
 *
 * **数值的地位（必读）**：`systems-index §3.12` 明确「音色实现参数不属于 §3」，
 * 而 `audio-spec §4.3` 只冻结**结构**（波形候选 / 包络段 / 滤波类型），所有数值
 * 一律 `[TODO]`（待 `[B]` 后端可听 + `[P]` 人耳定档，见 §8 T1–T3）。所以本文件里
 * 的 Hz / ms / 增益全是**工程占位**：能响、结构对得上 §4.3，但**不得被任何文档
 * 回引为规格值**。唯一硬数值 = 时长上限，引自 `ux-spec §5`（下表每条注明）。
 *
 * `sfx_ui_tap` 的时长在 §5 **无行**（Q-A05-1 待文策渊归位）⇒ 40 ms 是纯占位，
 * 记账在案，不参与 A05-03/09/15/16 的 `[B]` 验收。
 */

import type { AudioVoice, AudioVoices } from '@wxgame/framework';
import { AUDIO_ASSETS } from './data-facade.js';

import { AUDIO_BUS_GAIN_BGM, AUDIO_BUS_GAIN_SFX, AUDIO_BUS_GAIN_UI, AUDIO_CLIP_APPRENTICE_RANKUP, AUDIO_CLIP_BGM, AUDIO_CLIP_BGM_EASY, AUDIO_CLIP_BGM_HARD, AUDIO_CLIP_CAT_CHIRP, AUDIO_CLIP_CLEAR, AUDIO_CLIP_COLOR_COMPLETE, AUDIO_CLIP_COMBO_BREAK, AUDIO_CLIP_COMBO_FEVER, AUDIO_CLIP_COMBO_T1, AUDIO_CLIP_COMBO_T2, AUDIO_CLIP_COMBO_T3, AUDIO_CLIP_DENIED, AUDIO_CLIP_DISSOLVE, AUDIO_CLIP_HOURGLASS_THAW, AUDIO_CLIP_IRON_STEAM, AUDIO_CLIP_NEW_BEST, AUDIO_CLIP_PANEL_IN, AUDIO_CLIP_PANEL_OUT, AUDIO_CLIP_PLACE, AUDIO_CLIP_POWERUP, AUDIO_CLIP_POWERUP_BRUSH, AUDIO_CLIP_POWERUP_HOURGLASS, AUDIO_CLIP_POWERUP_IRON, AUDIO_CLIP_POWERUP_SIEVE, AUDIO_CLIP_REJECT, AUDIO_CLIP_REVIVE_OK, AUDIO_CLIP_REWARD_CLAIM, AUDIO_CLIP_SELECT, AUDIO_CLIP_STAGE, AUDIO_CLIP_STAMP_SEAL, AUDIO_CLIP_STAR, AUDIO_CLIP_TIME_BONUS, AUDIO_CLIP_TIMEUP, AUDIO_CLIP_TRAY_FULL, AUDIO_CLIP_TRAY_LAND, AUDIO_CLIP_UI_TAP, AUDIO_CLIP_URGENT_BEAT } from './tuning/audio.js';


/**
 * BGM 循环乐句长度（ms）—— **`[TODO]` 的工程占位**。
 * `audio-spec §4.3` 给的是「循环 30–60 s（建议区间）」、§8 T2 把循环点/BPM/调性
 * 全列为待定。取 8 s 而不是 30 s 的理由是内存：离线渲染的 mono buffer ≈
 * `sampleRate × 8 × 4 B`（44.1 kHz 下约 1.4 MB），30 s 就是 5.6 MB，真机（`[R]`）
 * 未取证前不先撑这么大。定档后由 阮和鸣 回写 §4.3 再改本值。
 *
 * **v1.5-r11（2026-09-23）：占位五声琶音 → 真曲子 `bgm_main` Track 1（F 大调 / ♩=72）。**
 * 曲谱正本 = `design/audio/bgm-main-composition.md` §3；本处是其 **6 小节 / 20.000 s** 版：
 * 完整 12 小节 = 40 s 会把常驻缓冲推到 **≈ 7.0 MB**，跨过上面那条“真机取证前不先撑”
 * 的既有保守裁决 ⇒ 默认取 6 小节（**≈ 3.5 MB**，与旧注释里“30 s = 5.6 MB”同一量级口径）。
 * 升级到 12 小节 = 改本常量为 40000 + 两张表按谱补全小节（一行的事）。
 *
 * 时长恒等式（改 BPM 必须同步改小节数，否则循环点脱离乐句边界）：
 *   `loopMs = 小节数 × 4 拍 ÷ BPM × 60000` ⇒ 6 小节 @72 = 20.000 s；12 小节 @72 = 40.000 s。
 */
const BGM_LOOP_MS = 20_000;
/**
 * BGM 曲式常量：♩=72、4/4、6 小节。
 *
 * ⚠ **v1.5-r13：和声垫已废弃**——引擎渲染是 `env = 1 − (rel−atk)/decay`，即
 * **attack→线性衰到 0 的拨奏引擎，没有 sustain**。上一版写的“3.3 s 长音 pad”在这个引擎里
 * 物理上不成立：18 个长音 = **18 个正在死掉的蜂鸣**，那是“难听 / midi 味”的根因，
 * 不是调参能救的。⇒ 现在整首写成**音乐盒点描**（全音 durMs ≤ 2 拍），顺着引擎能力写。
 *
 * 音区下限仍守 **≥ 170 Hz**（给 `sfx_reject` 与 1Hz 心跳让位）；低音拨弦用 `triangle`
 * ⇒ 奇次泛音（3×175 = 525 Hz）在小喇叭上仍可辐射，不会“写了但听不到”（D3 = 146.8 越线，已上置八度）。
 */
const BGM_BEAT_MS = 60_000 / 72;

/** 低音拨弦：`[拍位(0-based), 时值(拍), 频率, 力度]`，每小节开头一下。 */
const BGM_BASS: readonly (readonly [number, number, number, number])[] = [
  [0, 1.5, 174.61, 0.3], // F3  · Fmaj7
  [4, 1.5, 293.66, 0.3], // D4  · Dm7（D3 = 146.8 越 170 下限 ⇒ 上置八度）
  [8, 1.5, 233.08, 0.3], // B♭3 · B♭maj7
  [12, 1.5, 261.63, 0.3], // C4 · C6
  [16, 1.5, 233.08, 0.3], // B♭3 · B♭maj7
  [20, 1.5, 261.63, 0.3], // C4 · C6 → 循环回 F
];

/** 旋律拨弦：`[拍位, 时值(拍), 频率, 力度]`。音值下限 8 分 ⇒ 最密 2.4 音/秒 < 3Hz 红线。 */
const BGM_MELODY: readonly (readonly [number, number, number, number])[] = [
  [2.0, 0.5, 880.0, 0.7], // A5
  [2.5, 0.5, 783.99, 0.6], // G5
  [5.0, 1.0, 698.46, 0.65], // F5
  [9.0, 0.5, 783.99, 0.7], // G5 —— 乐句 A
  [9.5, 0.5, 880.0, 0.7], // A5
  [10.0, 1.0, 932.33, 0.75], // B♭5 —— 小高点
  [13.0, 0.5, 880.0, 0.7], // A5 —— 乐句 B（同材料转位，不写新旋律）
  [13.5, 0.5, 783.99, 0.6], // G5
  [14.0, 1.0, 659.25, 0.6], // E5
  [17.0, 1.0, 1174.66, 0.75], // D6 —— 全曲最高音
  [18.0, 1.0, 1046.5, 0.7], // C6
  [21.0, 1.5, 880.0, 0.65], // A5 —— 悬在循环点前，靠回到 Fmaj7 完成回归
];

/**
 * 力度（note gain × voice gain = 有效峰值）：
 * 旋律 0.7 ⇒ **0.196**；低音 0.3 ⇒ 0.084；同峰叠加 ≤ 0.28。
 * 对比：`sfx_place` 有效峰值 0.55 ⇒ BGM 比落座音低约 **7 dB**（SFX ≥ Music 仍成立）。
 * 上一版是 0.039 ⇒ **差 23 dB**，“听不清 / 太小”的真正原因在此。
 * voice 总 `gain: 0.28` **一字未改** ⇒ 总线电平关系（与 SFX 的相对响度档）不变，
 * 改的只是谱子内部的力度分（上限 0.75，判据钉住）。
 */

/**
 * BGM 音符表（确定性手工排布 ⇒ 可 Node 断言、可复现；L4 禁 `Math.random()`）。
 * ⚠ 谱子 §3.4 里的“失谐双正弦合唱 pad”**本批不做** —— `AudioVoice` 无 per-note detune 位，
 *   加它要动框架侧形状 ⇒ 以“三音和弦长音”近似同一功能（宽、软、不抢前景）。
 */
function bgmPhrase(): AudioVoice['notes'] {
  const notes: { freq: number; startMs: number; durMs: number; gain: number }[] = [];
  for (const src of [BGM_BASS, BGM_MELODY]) {
    for (const [beat, durBeats, freq, gain] of src) {
      notes.push({
        freq,
        startMs: Math.round(beat * BGM_BEAT_MS),
        durMs: Math.round(durBeats * BGM_BEAT_MS),
        gain,
      });
    }
  }
  return notes;
}

/** §4.3 结构列 → 本表逐条落点；时长列 = `ux-spec §5` 硬上限。
 *  [WXG-T-1194 · v2.17] 四阶响度：全 23 条 gain **派生自 `AUDIO_BUS_GAIN_BGM/SFX/UI`**（零魔法数，K-174）——
 *  BGM = BGM；L1 耳语微反馈（ui_tap/denied/select/panel）= 总线 × 0.48–0.72；L2 温润核心手感（place）= SFX × 0.92（[WXG-T-1286 · v2.24] 0.80 → 0.92）；
 *  L3 清晰温和提醒（reject/urgent/timeup/tray_full/combo_break）= SFX × 0.78–0.95；
 *  L4 仪式感释放（color_complete/powerup/clear/revive_ok = SFX × 1.00，iron_steam × 0.72，star = UI × 1.00，combo/stage/dissolve = SFX × 0.80）。
 *  层级不变式 L1 < L2 < L3 ≤ L4 由 `audio-dispatch.test.ts` 机验。 */
const VOICE_TABLE: Record<string, AudioVoice> = {
  // §5「珠子落座 120ms｜软『嗒』」：膜质 = 低频正弦下滑 + 极低通。L2 = SFX × 0.92（0.386，[WXG-T-1286 · v2.24] 基准 0.80 → 0.92，仍 < L4 0.420）。
  [AUDIO_CLIP_PLACE]: {
    bus: 'sfx',
    durationMs: 120,
    wave: 'sine',
    freq: 190,
    glideTo: 118,
    gain: AUDIO_BUS_GAIN_SFX * 0.92,
    attackMs: 4,
    filter: 'lowpass',
    filterFreq: 900,
  },
  // §5「托盘选中 100ms｜轻『啵』」：正弦轻微上滑。L1 = SFX × 0.62。
  [AUDIO_CLIP_SELECT]: {
    bus: 'sfx',
    durationMs: 100,
    wave: 'sine',
    freq: 520,
    glideTo: 640,
    gain: AUDIO_BUS_GAIN_SFX * 0.62,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 2600,
  },
  // §5「放错拒绝 200ms｜低『咚』（≤2 次/秒）」：低频钝击，**不加失真**。L3 = SFX × 0.92。
  [AUDIO_CLIP_REJECT]: {
    bus: 'sfx',
    durationMs: 200,
    wave: 'sine',
    freq: 138,
    glideTo: 92,
    gain: AUDIO_BUS_GAIN_SFX * 0.92,
    attackMs: 8,
    filter: 'lowpass',
    filterFreq: 520,
  },
  // §5「不可填格轻压 120ms｜极轻闷『哒』」（WXG-T-128 裁定 3 / WXG-T-152）：
  // 非惩罚语义 = 更低增益 + 更短时长 + 更低频（对照 reject 的 L3 档）。
  // ⚠️ Hz/增益 = 工程占位（§4.3 只冻结结构：正弦 + 下滑 + 极低通）；唯一硬值 =
  // 时长上限 120ms（引 `ux-spec §5`「不可填格轻压」行，与视觉同窗）。L1 = SFX × 0.48。
  [AUDIO_CLIP_DENIED]: {
    bus: 'sfx',
    durationMs: 120,
    wave: 'sine',
    freq: 120,
    glideTo: 88,
    gain: AUDIO_BUS_GAIN_SFX * 0.48,
    attackMs: 6,
    filter: 'lowpass',
    filterFreq: 420,
  },
  // §5「消除（道具）200ms｜溶解『沙』」：噪声 + 带通。L4 = SFX × 0.80。
  [AUDIO_CLIP_DISSOLVE]: {
    bus: 'sfx',
    durationMs: 200,
    noise: true,
    gain: AUDIO_BUS_GAIN_SFX * 0.8,
    attackMs: 12,
    releaseMs: 60,
    filter: 'bandpass',
    filterFreq: 1800,
  },
  // §5「道具生效 400ms｜魔法『叮』」：基音 + 泛音同起（钟琴叠音），高通去浊。L4 = SFX × 1.00。
  [AUDIO_CLIP_POWERUP]: {
    bus: 'sfx',
    durationMs: 400,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX,
    attackMs: 3,
    filter: 'highpass',
    filterFreq: 700,
    notes: [
      { freq: 659.25, durMs: 400, gain: 1 },
      { freq: 1318.5, startMs: 0, durMs: 200, gain: 0.38 },
      { freq: 1979.0, startMs: 0, durMs: 120, gain: 0.18 },
    ],
  },
  // §5「连击 ×2（Lv1）200ms｜上行双音」。L4 = SFX × 0.80。
  [AUDIO_CLIP_COMBO_T1]: {
    bus: 'sfx',
    durationMs: 200,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.8,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 3200,
    notes: [
      { freq: 523.25, durMs: 100 },
      { freq: 659.25, startMs: 100, durMs: 100 },
    ],
  },
  // §5「连击 ×3（Lv2）150ms｜三连上行音」。**伪震屏（scale 1.015）与本 clip 同帧**（A05-09）
  // ——梯级归属经 WXG-T-103 / 冲突 C1 追正：旧注误把伪震屏记在 T3（`combo-vfx.ts` tier=2→pseudoShake、tier=3→burst）。
  // L4 = SFX × 0.80。
  [AUDIO_CLIP_COMBO_T2]: {
    bus: 'sfx',
    durationMs: 150,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.8,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 3600,
    notes: [
      { freq: 523.25, durMs: 50 },
      { freq: 659.25, startMs: 50, durMs: 50 },
      { freq: 783.99, startMs: 100, durMs: 50 },
    ],
  },
  // §5「连击 ×5（Lv3）350ms｜和弦爆发」（与 `comboVfxKind === 'burst'` 同帧，A05-09b；伪震屏属 Lv2，见 T2 注——WXG-T-103 追正）。
  // L4 = SFX × 0.80。
  [AUDIO_CLIP_COMBO_T3]: {
    bus: 'sfx',
    durationMs: 350,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.8,
    attackMs: 4,
    filter: 'lowpass',
    filterFreq: 4200,
    notes: [
      { freq: 523.25, durMs: 350, gain: 1 },
      { freq: 659.25, startMs: 0, durMs: 350, gain: 0.8 },
      { freq: 783.99, startMs: 0, durMs: 350, gain: 0.7 },
      { freq: 1046.5, startMs: 0, durMs: 300, gain: 0.45 },
    ],
  },
  // §5「连击断连 150ms｜下行单音」（两 `reason` 同音，A05-10）。L3 = SFX × 0.78。
  [AUDIO_CLIP_COMBO_BREAK]: {
    bus: 'sfx',
    durationMs: 150,
    wave: 'sine',
    freq: 440,
    glideTo: 233,
    gain: AUDIO_BUS_GAIN_SFX * 0.78,
    attackMs: 5,
    filter: 'lowpass',
    filterFreq: 2200,
  },
  // §5「倒计时告急 1000ms/循环｜心跳节拍」：lub-dub 双击，周期由 §3.12 限流保证。
  // L3 = SFX × 0.86；`filterFreq` 1100（[WXG-T-1194] 与 gen-sfx 配方同步：放行 ≥250Hz 敲击层，K-250）。
  [AUDIO_CLIP_URGENT_BEAT]: {
    bus: 'sfx',
    durationMs: 240,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 0.86,
    attackMs: 4,
    filter: 'lowpass',
    filterFreq: 1100,
    notes: [
      { freq: 98, durMs: 70, gain: 1 },
      { freq: 82, startMs: 140, durMs: 90, gain: 0.8 },
    ],
  },
  // §5「满槽告警 500ms（音只 1 次）｜轻提示音」：中性上行双音，**不带威胁感**。L3 = SFX × 0.78。
  [AUDIO_CLIP_TRAY_FULL]: {
    bus: 'sfx',
    durationMs: 500,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.78,
    attackMs: 6,
    filter: 'lowpass',
    filterFreq: 3000,
    notes: [
      { freq: 659.25, durMs: 220 },
      { freq: 880, startMs: 220, durMs: 280 },
    ],
  },
  // §5「stage 切换 250+250｜换场『唰』」：噪声双段镜像（出段 + 入段，A05-15）。L4 = SFX × 0.80。
  [AUDIO_CLIP_STAGE]: {
    bus: 'sfx',
    durationMs: 500,
    noise: true,
    gain: AUDIO_BUS_GAIN_SFX * 0.8,
    attackMs: 20,
    filter: 'bandpass',
    filterFreq: 1400,
    notes: [
      { freq: 0, durMs: 250, gain: 1 },
      { freq: 0, startMs: 250, durMs: 250, gain: 1 },
    ],
  },
  // §5「过关庆祝 800ms｜胜利琶音」（单条，不逐列分层——§5 未纳入清单）。L4 = SFX × 1.00。
  [AUDIO_CLIP_CLEAR]: {
    bus: 'sfx',
    durationMs: 800,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX,
    attackMs: 3,
    filter: 'highpass',
    filterFreq: 500,
    notes: [
      { freq: 523.25, durMs: 180 },
      { freq: 659.25, startMs: 140, durMs: 180 },
      { freq: 783.99, startMs: 280, durMs: 180 },
      { freq: 1046.5, startMs: 420, durMs: 220 },
      { freq: 1318.5, startMs: 560, durMs: 240, gain: 0.7 },
    ],
  },
  // §5「结算星入场 150ms×3｜每星『叮』上行」（音高递增表 = §4.3 `[TODO]`）。L4 = UI × 1.00。
  [AUDIO_CLIP_STAR]: {
    bus: 'ui',
    durationMs: 150,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_UI,
    attackMs: 3,
    filter: 'highpass',
    filterFreq: 700,
    notes: [
      { freq: 1046.5, durMs: 150 },
      { freq: 1568, startMs: 0, durMs: 90, gain: 0.35 },
    ],
  },
  // §5「面板入 200ms｜抽屉音」：短噪 + 低通（入/出镜像）。L1 = UI × 0.65。
  [AUDIO_CLIP_PANEL_IN]: {
    bus: 'ui',
    durationMs: 200,
    noise: true,
    gain: AUDIO_BUS_GAIN_UI * 0.65,
    attackMs: 18,
    filter: 'lowpass',
    filterFreq: 1200,
  },
  // §5「面板出 150ms｜抽屉音」。L1 = UI × 0.65。
  [AUDIO_CLIP_PANEL_OUT]: {
    bus: 'ui',
    durationMs: 150,
    noise: true,
    gain: AUDIO_BUS_GAIN_UI * 0.65,
    attackMs: 14,
    filter: 'lowpass',
    filterFreq: 900,
  },
  // §5「续时成功 150 出 + ≤400 反馈红线｜轻『叮』」：明亮上滑（与 reject 语义相反）。
  // bus 由 `audio-events §0` 的**前缀派生规则**给出（`sfx_revive_ok` 不属 `sfx_ui_*` /
  // `sfx_panel_*` / `sfx_star` 三个 UI 例外）⇒ sfx，与 `audio-spec §2.1` 的通道归属一致；
  // 它同样走 `_sfx()` 门控（`settings.sfxMuted`），归 ui 会让总线增益与静音开关错位。
  // L4 = SFX × 1.00。
  [AUDIO_CLIP_REVIVE_OK]: {
    bus: 'sfx',
    durationMs: 250,
    wave: 'sine',
    freq: 523.25,
    glideTo: 1046.5,
    gain: AUDIO_BUS_GAIN_SFX,
    attackMs: 3,
    filter: 'highpass',
    filterFreq: 600,
  },
  // §5「过关庆祝（段 2）」热烫「嘶——」（WXG-T-1165 转正，原速独占，⛔ 不再借
  // `sfx_dissolve@0.65`）：噪声 + 带通；Hz/ms = 合成回退工程占位（现网 = DSP 素材轨），
  // 唯一硬值 = 时长上限 750ms（= `IRON_STAGE2_END_MS − IRON_STAGE2_START_MS`，引 §5 行）。
  // L4 = SFX × 0.72。
  [AUDIO_CLIP_IRON_STEAM]: {
    bus: 'sfx',
    durationMs: 750,
    noise: true,
    gain: AUDIO_BUS_GAIN_SFX * 0.72,
    attackMs: 45,
    releaseMs: 120,
    filter: 'bandpass',
    filterFreq: 1600,
  },
  // §5「单色齐备提示」Gmaj9 马林巴分解和弦（[WXG-T-1194] Fmaj9 → Gmaj9 对齐 BGM 主调；
  // 唯一硬值 = 时长上限 400ms（= `COLOR_WAVE_MS` 同窗）。L4 = SFX × 1.00。
  [AUDIO_CLIP_COLOR_COMPLETE]: {
    bus: 'sfx',
    durationMs: 400,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 5600,
    notes: [
      { freq: 392, durMs: 260 },
      { freq: 493.88, startMs: 38, durMs: 250 },
      { freq: 587.33, startMs: 76, durMs: 240 },
      { freq: 880, startMs: 114, durMs: 220, gain: 0.8 },
    ],
  },
  // §5「时间到边界」中性下行三音（[WXG-T-1194] G 大调 D5→B4→G4 + 末音轻坠；
  // 现网 = DSP 素材轨，本条仅解码失败回退）：数值 = 工程占位（不回引规格），
  // 唯一硬值 = 时长上限 400ms（ux-spec §5 红线）。L3 = SFX × 0.95。
  [AUDIO_CLIP_TIMEUP]: {
    bus: 'sfx',
    durationMs: 400,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.95,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 4600,
    notes: [
      { freq: 587.33, durMs: 150 },
      { freq: 493.88, startMs: 110, durMs: 160 },
    ],
  },
  // [WXG-T-1290 · v2.25] 四条手作真采样的合成回退配方（现网 = ElevenLabs 素材轨，本表仅
  // 解码失败兜底；唯一硬值 = 时长上限引 ux-spec §5）。L2 = SFX × 0.72。
  // §5「取回入槽 140ms｜木豆落槽「咔嗒-哒」」：软木下滑 + 低通。
  [AUDIO_CLIP_TRAY_LAND]: {
    bus: 'sfx',
    durationMs: 140,
    wave: 'sine',
    freq: 620,
    glideTo: 300,
    gain: AUDIO_BUS_GAIN_SFX * 0.72,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 2200,
  },
  // L4 = SFX × 0.95。§5「熨贴片 480ms｜暖铜压理顺「嚓—嗡」+ 末音轻叮」。
  [AUDIO_CLIP_POWERUP_IRON]: {
    bus: 'sfx',
    durationMs: 480,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 0.95,
    attackMs: 6,
    filter: 'lowpass',
    filterFreq: 3000,
    notes: [
      { freq: 196, durMs: 260 },
      { freq: 783.99, startMs: 360, durMs: 150, gain: 0.7 },
    ],
  },
  // L4 = SFX × 0.95。§5「抖豆筛 450ms｜竹筛撒豆「沙沙-嗒嗒」」。
  [AUDIO_CLIP_POWERUP_SIEVE]: {
    bus: 'sfx',
    durationMs: 450,
    noise: true,
    gain: AUDIO_BUS_GAIN_SFX * 0.95,
    attackMs: 12,
    releaseMs: 60,
    filter: 'bandpass',
    filterFreq: 1100,
  },
  // L4 = SFX × 0.95。§5「扫豆刷 420ms｜麦茬刷顺拂「唰—叮」」。
  [AUDIO_CLIP_POWERUP_BRUSH]: {
    bus: 'sfx',
    durationMs: 420,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 0.95,
    attackMs: 20,
    filter: 'lowpass',
    filterFreq: 2600,
    notes: [
      { freq: 587.33, startMs: 300, durMs: 130 },
      { freq: 783.99, startMs: 360, durMs: 150, gain: 0.7 },
    ],
  },
  // [WXG-T-1293 · 2.8d-0B] L4 = SFX × 1.00。Lv4 匠心入微 Fever 暖铜编钟与木琴和弦（650ms）。
  [AUDIO_CLIP_COMBO_FEVER]: {
    bus: 'sfx',
    durationMs: 650,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 1.0,
    attackMs: 4,
    filter: 'lowpass',
    filterFreq: 3600,
    notes: [
      { freq: 392.0, startMs: 0, durMs: 300 },
      { freq: 493.88, startMs: 40, durMs: 280 },
      { freq: 587.33, startMs: 90, durMs: 280 },
      { freq: 783.99, startMs: 150, durMs: 360 },
    ],
  },
  // [WXG-T-1293 · 2.8d-0B] L4 = SFX × 0.90。+Xs 飞钟命中闹钟清脆黄铜小铃（420ms）。
  [AUDIO_CLIP_TIME_BONUS]: {
    bus: 'sfx',
    durationMs: 420,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 0.9,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 3600,
    notes: [
      { freq: 587.33, startMs: 40, durMs: 150 },
      { freq: 783.99, startMs: 120, durMs: 260 },
    ],
  },
  // [WXG-T-1293 · 2.8d-0B] L4 = SFX × 1.00。结算新纪录胡桃木盖印 + 亮金竖琴短琶音（750ms）。
  [AUDIO_CLIP_NEW_BEST]: {
    bus: 'sfx',
    durationMs: 750,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 1.0,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 3600,
    notes: [
      { freq: 240.0, startMs: 0, durMs: 70 },
      { freq: 392.0, startMs: 75, durMs: 200 },
      { freq: 587.33, startMs: 180, durMs: 220 },
      { freq: 783.99, startMs: 290, durMs: 360 },
    ],
  },
  // [WXG-T-1355 · v2.35 · v4.5] 三条定格沙漏 / 学徒晋升手作真采样回退配方（现网 = 素材轨，
  // 本表仅解码失败兜底；唯一硬值 = 时长上限引本批 spec §2）。L4/L3 = SFX × 1.00 / × 0.92。
  // 定格沙漏启动 450ms（温润玻璃轻翻 + 细腻落沙 + 短铃，G 大调）。
  [AUDIO_CLIP_POWERUP_HOURGLASS]: {
    bus: 'sfx',
    durationMs: 450,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 1.0,
    attackMs: 6,
    filter: 'lowpass',
    filterFreq: 3200,
    notes: [
      { freq: 392.0, startMs: 0, durMs: 180 },
      { freq: 587.33, startMs: 35, durMs: 160, gain: 0.8 },
      { freq: 783.99, startMs: 230, durMs: 180, gain: 0.7 },
    ],
  },
  // 解冻前 2s 温柔提醒 260ms（清脆短促双轻叮 G5→D6）。L3 = SFX × 0.92。
  [AUDIO_CLIP_HOURGLASS_THAW]: {
    bus: 'sfx',
    durationMs: 260,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 0.92,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 3400,
    notes: [
      { freq: 783.99, startMs: 0, durMs: 120 },
      { freq: 1174.66, startMs: 90, durMs: 120, gain: 0.8 },
    ],
  },
  // 学徒晋升 / 毕业出师确认 550ms（暖木风铃小和弦 G4/B4/D5/G5）。L4 = SFX × 1.00。
  [AUDIO_CLIP_APPRENTICE_RANKUP]: {
    bus: 'sfx',
    durationMs: 550,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 1.0,
    attackMs: 4,
    filter: 'lowpass',
    filterFreq: 3400,
    notes: [
      { freq: 392.0, startMs: 0, durMs: 260 },
      { freq: 493.88, startMs: 45, durMs: 250, gain: 0.9 },
      { freq: 587.33, startMs: 90, durMs: 250, gain: 0.9 },
      { freq: 783.99, startMs: 140, durMs: 280, gain: 0.8 },
    ],
  },
  // [WXG-T-1446] 外围领奖 / 购买 / 解锁 420ms（温暖清脆木铃金币音）。L3 = SFX × 0.95（§0 前缀派生归 sfx）。
  [AUDIO_CLIP_REWARD_CLAIM]: {
    bus: 'sfx',
    durationMs: 420,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.95,
    attackMs: 3,
    filter: 'lowpass',
    filterFreq: 3600,
    notes: [
      { freq: 392.0, startMs: 0, durMs: 140 },
      { freq: 493.88, startMs: 55, durMs: 160, gain: 0.95 },
      { freq: 783.99, startMs: 115, durMs: 220, gain: 1.0 },
    ],
  },
  // [WXG-T-1446] 展厅火漆印章盖定 360ms（暖木沉稳闷击 + 轻脆落定）。L3 = SFX × 0.95（§0 前缀派生归 sfx）。
  [AUDIO_CLIP_STAMP_SEAL]: {
    bus: 'sfx',
    durationMs: 360,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_SFX * 0.95,
    attackMs: 2,
    filter: 'lowpass',
    filterFreq: 2200,
    notes: [
      { freq: 196.0, startMs: 0, durMs: 120 },
      { freq: 146.83, startMs: 18, durMs: 140, gain: 0.8 },
      { freq: 392.0, startMs: 60, durMs: 90, gain: 0.45 },
    ],
  },
  // [WXG-T-1446] 小猫「咪豆」气泡轻音 260ms（软萌短促气声/柔滑双音）。L2 = SFX × 0.78（§0 前缀派生归 sfx）。
  [AUDIO_CLIP_CAT_CHIRP]: {
    bus: 'sfx',
    durationMs: 260,
    wave: 'sine',
    gain: AUDIO_BUS_GAIN_SFX * 0.78,
    attackMs: 4,
    filter: 'lowpass',
    filterFreq: 3000,
    notes: [
      { freq: 587.33, startMs: 0, durMs: 100 },
      { freq: 783.99, startMs: 65, durMs: 120, gain: 0.85 },
    ],
  },
  // §5 **无行**（Q-A05-1 / §8 T4 `[TODO]`）⇒ 时长为工程占位，不参与 `[B]` 验收。L1 = UI × 0.72。
  [AUDIO_CLIP_UI_TAP]: {
    bus: 'ui',
    durationMs: 40,
    wave: 'triangle',
    freq: 880,
    gain: AUDIO_BUS_GAIN_UI * 0.72,
    attackMs: 2,
    filter: 'lowpass',
    filterFreq: 4000,
  },
  // BGM 三首（[WXG-T-1201 · v2.20] 难度映射，正本 = production/specs/beads-bgm-remake/spec.md §2 v0.3）：
  // 曲1 `bgm_main` = 菜单主题曲（C 糖果节拍 ♩=96）｜曲2 `bgm_easy` = 简单/中等关（A 手作工坊 ♩=84 3/4）｜
  // 曲3 `bgm_hard` = 难/超难关（凝神推进 ♩=84）。tier→曲真源 = `tuning/audio.ts::bgmClipForTier`。
  // 三首同长 60.000 s（§3.2 整小节口径）、44.1kHz mono 64kbps（各 469KB ≤ §4.2 1536KB）、
  // 首尾 12ms 淡化 + 跳变比 0.01×/0.03×/0×（porch 基线 0.06× 量级，audit-bgm-loop 实测 2026-12-07）。
  // 原件归档 = games/beads/audio/bgm-raw/（128kbps + MANIFEST.json）。
  // 总 gain = `AUDIO_BUS_GAIN_BGM`（[WXG-T-1194] 0.30 定档）。
  [AUDIO_CLIP_BGM]: {
    bus: 'music',
    /**
     * 文件路线（v1.52 分流）：BGM 走平台原生播放器 ⇒ JS 堆不驻 60 s × 44.1 kHz × 4 B ≈ 10 MB PCM。
     * 同一相对串三端通吃：weapp 解析为包内相对路径，文件由 `build-cocos.mjs`
     * 的 `stageExtraAssets()` 在**构建后**拷进产物（从仓内正本 `games/beads/audio/<文件名>` 按文件名解析）；
     * harness 无原生播放器 ⇒ 自动走下方 notes 合成回退（不静音）。
     * ⚠ **本串 = 包体落位的唯一真源**：`subpackages/audio/` 前缀 = 分包声明、`wx.loadSubpackage('audio')`
     *   预载、`check:size` 分包识别全部自动跟上（2026-10-18 装配链就位；真机行为 `[R]` 由 T-1201 真机验证）。
     *   加载/播放失败时 `_startFileLoop` 逐 clip 回退合成路线（不静音）。
     * ⚠ `loopMs` 在文件路线下只当「是否走 loop 分支」的门用，**实际循环长度 = 文件自身 60.000 s**；
     *   它同时仍是下方 notes 合成回退的渲染周期，两个用途同源但值不同，改值前先看判据。
     */
    assetFile: 'subpackages/audio/bgm_menu.mp3',
    durationMs: BGM_LOOP_MS,
    loopMs: BGM_LOOP_MS,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_BGM,
    attackMs: 4,
    releaseMs: 120,
    filter: 'lowpass',
    filterFreq: 2000,
    notes: bgmPhrase(),
  },
  // 曲2/曲3 同管线（文件 + 合成回退）：回退谱复用 `bgmPhrase()`——回退只在文件缺失/播放失败时
  // 兜底不静音（ponytail：不为回退配独立谱面；主听感由 mp3 文件承载）。
  [AUDIO_CLIP_BGM_EASY]: {
    bus: 'music',
    assetFile: 'subpackages/audio/bgm_easy.mp3',
    durationMs: BGM_LOOP_MS,
    loopMs: BGM_LOOP_MS,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_BGM,
    attackMs: 4,
    releaseMs: 120,
    filter: 'lowpass',
    filterFreq: 2000,
    notes: bgmPhrase(),
  },
  [AUDIO_CLIP_BGM_HARD]: {
    bus: 'music',
    assetFile: 'subpackages/audio/bgm_hard.mp3',
    durationMs: BGM_LOOP_MS,
    loopMs: BGM_LOOP_MS,
    wave: 'triangle',
    gain: AUDIO_BUS_GAIN_BGM,
    attackMs: 4,
    releaseMs: 120,
    filter: 'lowpass',
    filterFreq: 2000,
    notes: bgmPhrase(),
  },
};

/**
 * 交给 `Game.audioVoices` 的只读配方表。
 * key 集 = `audio-events §1` 的 38 个 clip id（A05-24 由 `audio-dispatch.test.ts` 机验；
 * v1.26 起 +`sfx_denied`，WXG-T-152 · v2.11 起 +`sfx_iron_steam` +`sfx_color_complete`，WXG-T-1165 ·
 * v2.14 起 +`sfx_timeup`，WXG-T-1185 · v2.20 起 +`bgm_easy` +`bgm_hard`（BGM 三首难度映射，
 * WXG-T-1201 六方同批）· v2.25 起 +`sfx_tray_land` +`sfx_powerup_iron` +`sfx_powerup_sieve`
 * +`sfx_powerup_brush`（WXG-T-1290 六方原子批）· v2.26 起 +`sfx_combo_fever` +`sfx_time_bonus`
 * +`sfx_new_best`（WXG-T-1293）· v2.35 起 +`sfx_powerup_hourglass` +`sfx_hourglass_thaw`
 * +`sfx_apprentice_rankup`（WXG-T-1355 六方原子批）。
 */
/**
 * v1.52 素材接线：把 `audioAssets.ts`（WXG-T-1165 起 = 确定性物理建模离线 DSP 生成、base64 mp3；
 * 历史 jsfxr 管线已退役）按 clip id 挂到 voice 上。
 * 后端在 unlock 时解码，命中即**优先于 notes 合成**；解码失败/无 `decodeAudioData`
 * ⇒ 自动回退下面的 notes（**不会静音**，weapp 侧能力属 `[R]` 真机待验）。
 * BGM（`bgm_main`/`bgm_easy`/`bgm_hard`）走 **assetFile 文件路线**（平台原生播放器，
 * [WXG-T-1201] 三首 60.000s mp3，不入 base64 `AUDIO_ASSETS`）⇒ harness 无原生播放器自动走合成回退。
 */
function withAssets(table: AudioVoices): AudioVoices {
  const out: Record<string, AudioVoice> = {};
  for (const [id, voice] of Object.entries(table)) {
    const asset = (AUDIO_ASSETS as Record<string, string>)[id];
    out[id] = asset ? { ...voice, asset } : voice;
  }
  return out;
}

export const BEADS_AUDIO_VOICES: AudioVoices = withAssets(VOICE_TABLE);
