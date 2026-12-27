#!/usr/bin/env node
/**
 * gen-sfx.mjs — beads 22 条 SFX 的 **ASMR 物理建模离线 DSP 合成**（WXG-T-1165 · TODO-AV-02）。
 *
 * 取代旧版 jsfxr 单振荡器路线（8-bit 电子感）：纯 Node 确定性浮点渲染
 * （Modal Synthesis 非谐波分音 + RBJ 二阶 Biquad LP/BP/HP + 微早反射 + 包络塑形）。
 * [WXG-T-1194] 沉静克制改版：目标质感 = 温润木陶/柔和马林巴/柔和钢片琴（起音 ≥2.5ms、
 * 全员柔低通 ≤3800、有调性音色 G 大调对齐、提醒音 250–2000Hz 可闻带，K-250）。
 *
 * **确定性（L4 同律 + S1-① 判据）**：⛔ 零 `Math.random()`；每条 clip 的噪声源 =
 * FNV-1a(`wxg-asmr:${id}`) 播种的 Mulberry32。同机连续两遍（除头注时间戳）逐字节一致。
 *
 * **双轨生成**：
 *  1. 实录覆写轨：`<raw-dir>/<id>.wav` 存在 ⇒ 优先。有 `ffmpeg` 走规格命令
 *     （`silenceremove=-45dB + loudnorm=-16:tp=-1.5`）；无 ffmpeg ⇒ 纯 JS 同语义处理
 *     （前导静音裁剪 / RMS 归一 / 峰值天花板 / capMs 硬钳位 / 末 12ms 线性淡出）。
 *  2. 物理建模 DSP 轨（缺省）：本文件 `RECIPES` 表。
 *
 * **编码器**：优先 `lame -m m -b <KBPS> -q 2`（规格命令）；本机无 lame 时回退
 * `lamejs`（LAME 3.98 的 JS 移植，同 MPEG-1 Layer III 帧格式）。回退搜索序 =
 * `$LAMEJS_DIR/node_modules/lamejs` → 仓根 `temp/tools-lamejs/node_modules/lamejs`
 * → `/private/tmp/tools-lamejs/node_modules/lamejs`（⚠ 仓内 temp/ 的 node_modules 会被
 * 命令后安全钩子扫进回收站 ⇒ 机器本地兜底位 = /private/tmp；均 ⛔ 不入仓）。
 *
 * USAGE
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs                    # 写 assets + 打印实测表
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --dry              # 只算不写
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --sr 22050 --kbps 64
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --raw-dir games/beads/audio/sfx-raw
 *
 * 语义/时长真源：`games/beads/design/audio/audio-spec.md §4.3` + `ux-spec.md §5`
 * （`durMs` = 硬上限，不得凭手感放宽；`targetMs` = 设计时长 ≤ 上限）。
 */

import { writeFileSync, readFileSync, mkdirSync, statSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..', '..', '..');
const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const arg = (f, d) => {
    const i = argv.indexOf(f);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const SR = parseInt(arg('--sr', '44100'), 10);
let KBPS = parseInt(arg('--kbps', '96'), 10);
/**
 * [WXG-T-1198 · 方案 A] 素材轨烧入采样率（Hz）——云端/实录真素材**保留全长**，靠 22.05kHz
 * 降采样守解码 PCM 预算（22 条全长 ≈21s：44.1kHz→1879KB 超门，22.05kHz→≈940KB 门内）。
 * PCM 大小 = 采样率 × 时长 × 2B，与 MP3 码率无关；>11kHz 内容切除对已过 3800Hz 低通的
 * 高频类无损、旋律类泛音（≤10kHz）仍在奈奎斯特内。DSP 配方轨（试听档）仍走 SR=44100。
 */
const ASSET_SR = parseInt(arg('--asset-sr', '22050'), 10);
/** 素材轨烧入钳位（ms）——防异常超长源的兜底钳，非听感截断点（最长源 sfx_clear ≈2.04s）。 */
const ASSET_CAP_MS = parseInt(arg('--asset-cap-ms', '3000'), 10);
const OUT_JS = resolve(arg('--out', 'games/beads/src/config/audioAssets.ts'));
const AUDITION_DIR = resolve(arg('--clips-dir', 'temp/sfx-clips'));
const RAW_DIR = resolve(arg('--raw-dir', 'games/beads/audio/sfx-raw'));
/** [WXG-T-1195] 方案位：`--scheme=base`（默认，现役 1194 配方）| `--scheme=dspplus`（升级实验室改良后处理）。
 *  dspplus 不改任何配方本体，只在渲染输出后追加 `applyDspPlus` 后处理；配 `--no-assets` 只产试听 MP3。 */
const SCHEME = arg('--scheme', 'base');

/** [WXG-T-1197] raw 轨柔低通开关：E1 云端素材高频类 >4kHz 超刺耳门（spec §3.2），接入现役时开启（≤3800Hz，与 finalizeBuf 同 Q）。 */
const RAW_LOWPASS = flag('--raw-lowpass');

/** [WXG-T-1201] raw 轨逐条响度微调（归一**之后**追加，不破坏 −16dBFS 归一口径）：
 *  `--raw-trim "sfx_place=0.7"`（逗号分隔多条）＝ 该 clip ×0.7（≈−3.1dB）。用途 = 单条音效
 *  用户听感偏强（落珠音 2026-12-07 反馈）时只削这一条，档位表/机验/材质 profile 全不动。
 *  S9 门按 trim 后实测写 sidecar（peak ≥ −20dBFS 须仍满足，trim ≥ 0.5 一般安全）。 */
const RAW_TRIMS = new Map(
  arg('--raw-trim', '')
    .split(',')
    .map((kv) => kv.split('='))
    .filter((kv) => kv.length === 2 && kv[0].trim() && Number.isFinite(Number(kv[1])))
    .map((kv) => [kv[0].trim(), Number(kv[1])]),
);

/** 预算守卫（与 `tuning/audio.ts` 的 `AUDIO_SFX_BASE64_BUDGET_KB` 同值；超预算自动降 64）。 */
const B64_BUDGET_KB = 120;

/* ───────────────────────── 22 条音效配方表 ─────────────────────────
 * `capMs` = ux-spec §5 硬上限（转录进 audio-dispatch DURATION_CAP_MS）；
 * `targetMs` = 设计时长（渲染长度，恒 ≤ capMs ⇒ 时长判据结构性成立）。
 */
export const SFX_TABLE = [
    { id: 'sfx_place', capMs: 120, targetMs: 110, desc: '温润木陶「嗒-落」双瞬态落座' },
    { id: 'sfx_select', capMs: 100, targetMs: 92, desc: '轻拨温润木「啵」+短上滑' },
    { id: 'sfx_reject', capMs: 200, targetMs: 185, desc: '280–450Hz 木质提醒「咚」（K-250）' },
    { id: 'sfx_denied', capMs: 120, targetMs: 105, desc: '极轻空气感「哒」' },
    { id: 'sfx_dissolve', capMs: 200, targetMs: 190, desc: '「沙」噪声扫频（道具溶解）' },
    { id: 'sfx_powerup', capMs: 400, targetMs: 380, desc: 'G 大调柔和钢片琴「叮」长尾（B4/D5/G5）' },
    { id: 'sfx_combo_t1', capMs: 200, targetMs: 190, desc: '上行双音（马林巴）' },
    { id: 'sfx_combo_t2', capMs: 150, targetMs: 140, desc: '三连上行（马林巴）' },
    { id: 'sfx_combo_t3', capMs: 350, targetMs: 340, desc: '和弦铺满（马林巴）' },
    { id: 'sfx_combo_break', capMs: 150, targetMs: 140, desc: '下行单音' },
    { id: 'sfx_urgent_beat', capMs: 1000, targetMs: 235, desc: '心跳 lub-dub（1Hz 周期）' },
    { id: 'sfx_tray_full', capMs: 500, targetMs: 480, desc: '轻提示（中性不威胁）' },
    { id: 'sfx_stage', capMs: 500, targetMs: 490, desc: '「唰」两段镜像' },
    { id: 'sfx_star', capMs: 150, targetMs: 145, desc: '逐星「叮」G5/D6 柔和' },
    { id: 'sfx_panel_in', capMs: 200, targetMs: 190, desc: '抽屉「唰」入' },
    { id: 'sfx_panel_out', capMs: 150, targetMs: 140, desc: '抽屉「唰」出' },
    { id: 'sfx_revive_ok', capMs: 400, targetMs: 240, desc: 'G 大调上滑「叮」D5→G5' },
    { id: 'sfx_clear', capMs: 800, targetMs: 780, desc: 'G 大调柔和钢片琴琶音 G4/B4/D5/G5' },
    { id: 'sfx_ui_tap', capMs: 40, targetMs: 36, desc: '极短温润木陶点音' },
    { id: 'sfx_iron_steam', capMs: 750, targetMs: 745, desc: '助烫纸热烫「嘶——」（600→1500→850 低扫频）' },
    { id: 'sfx_color_complete', capMs: 400, targetMs: 395, desc: 'Gmaj9 温暖马林巴分解和弦' },
    { id: 'sfx_timeup', capMs: 400, targetMs: 380, desc: 'G 大调三音下行 D5→B4→G4+末音轻坠（马林巴）' },
    { id: 'sfx_tray_land', capMs: 140, targetMs: 130, desc: '木/塑豆落进胡桃木分格盒温润「咔嗒-哒」' },
    { id: 'sfx_powerup_iron', capMs: 480, targetMs: 460, desc: '熨贴片暖铜轻压理顺「嚓—嗡」+ 末音轻「叮」' },
    { id: 'sfx_powerup_sieve', capMs: 450, targetMs: 430, desc: '竹圆筛轻摇撒豆灵动「沙沙-嗒嗒」' },
    { id: 'sfx_powerup_brush', capMs: 420, targetMs: 400, desc: '细密麦茬毛刷顺滑拂过木盘「唰—叮」' },
    { id: 'sfx_combo_fever', capMs: 750, targetMs: 725, desc: '心流巅峰 Lv4 暖木马林巴急速上行 + 亮金钢片琴风铃绽放（G 大调）' },
    { id: 'sfx_time_bonus', capMs: 420, targetMs: 365, desc: '+Xs 飞钟命中闹钟清亮上行双音钢片琴「叮-叮」（D5→G5）' },
    { id: 'sfx_new_best', capMs: 1100, targetMs: 1050, desc: '结算新纪录扎实木印章盖定 + 四音铝板琴/马林巴凯旋和弦（G 大调）' },
    { id: 'sfx_powerup_hourglass', capMs: 450, targetMs: 440, desc: '定格沙漏启动：温润玻璃轻翻 + 细腻落沙 + 静谧空灵短铃' },
    { id: 'sfx_hourglass_thaw', capMs: 260, targetMs: 250, desc: '定格沙漏解冻提醒：清脆短促双轻叮' },
    { id: 'sfx_apprentice_rankup', capMs: 550, targetMs: 540, desc: '学徒晋升/毕业出师：暖木风铃小和弦（G 大调）' },
    { id: 'sfx_reward_claim', capMs: 420, targetMs: 400, desc: '外围领奖/购买/解锁：温暖清脆木铃金币双音（G 大调）' },
    { id: 'sfx_stamp_seal', capMs: 360, targetMs: 340, desc: '展厅火漆印章盖定：扎实暖木闷击 + 轻微清脆落定' },
    { id: 'sfx_cat_chirp', capMs: 260, targetMs: 240, desc: '小猫「咪豆」气泡提示：软萌轻巧短气声/柔木滑音' },
];

/* ───────────────────────── 确定性噪声源（L4） ───────────────────────── */

/** FNV-1a 32-bit 字符串哈希。 */
function fnv1a(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
}

/** Mulberry32 PRNG（确定性；id 播种）。 */
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 白噪声 [-1,1)。 */
function white(rng) {
    return rng() * 2 - 1;
}

/** Paul Kellet 粉噪发生器（闭式滤波，确定性）。 */
function pinkSource(rng) {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    return () => {
        const w = white(rng);
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        b6 = w * 0.115926;
        return (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    };
}

/* ───────────────────────── RBJ 二阶 Biquad ───────────────────────── */

function biquadCoef(type, f0, q, sr) {
    const w0 = (2 * Math.PI * Math.min(f0, sr / 2 - 1)) / sr;
    const cw = Math.cos(w0);
    const sw = Math.sin(w0);
    const alpha = sw / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'highpass') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; } // bandpass（恒定 -3dB 峰增益）
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** 就地滤波；`f1` 给定时在窗内对中心频率做线性扫频。 */
function runBiquad(buf, type, f0, f1, q, sr, fromMs = 0, toMs = null) {
    const i0 = Math.max(0, Math.floor((fromMs / 1000) * sr));
    const i1 = Math.min(buf.length, toMs == null ? buf.length : Math.ceil((toMs / 1000) * sr));
    const span = Math.max(1, i1 - i0);
    const [x1, x2, y1, y2] = [0, 0, 0, 0];
    let s = { x1, x2, y1, y2 };
    let c = biquadCoef(type, f0, q, sr);
    for (let i = i0; i < i1; i++) {
        if (f1 != null && (i - i0) % 64 === 0) c = biquadCoef(type, f0 + ((f1 - f0) * (i - i0)) / span, q, sr);
        const x = buf[i];
        const y = c[0] * x + c[1] * s.x1 + c[2] * s.x2 - c[3] * s.y1 - c[4] * s.y2;
        s = { x1: x, x2: s.x1, y1: y, y2: s.y1 };
        buf[i] = y;
    }
}

/* ───────────────────────── 源生成器 ───────────────────────── */

/**
 * Modal strike：非谐波分音 + 指数衰减（木陶 / 马林巴 / 钢片琴靠 `partials` 区分）。
 * [WXG-T-1194] 沉静克制改版：默认起音斜坡 **≥ 2.5ms**（旧 0.5ms 硬 click 是刺耳根因之一），
 * 可经 `mode.attackMs` 覆盖；高频分音增益压低，配合全员柔低通去刮耳区。
 */
function strike(buf, sr, t0Ms, f, tauMs, amp, mode, pGainsArg, pTauArg) {
    // 第 7 参双形态：`{ partials, pGains, pTau, attackMs }` 配方对象或旧式数组 `partials`
    //（第 8/9 参给 pGains/pTau）。缺省 = 温润木陶模态。
    const DEF_P = [1, 2.4, 4.9];
    const DEF_G = [1, 0.22, 0.07];
    const DEF_T = [1, 0.5, 0.3];
    const partials = Array.isArray(mode) ? mode : mode?.partials ?? DEF_P;
    const pGains = Array.isArray(mode) ? pGainsArg ?? DEF_G : mode?.pGains ?? DEF_G;
    const pTau = Array.isArray(mode) ? pTauArg ?? DEF_T : mode?.pTau ?? DEF_T;
    const atkMs = Array.isArray(mode) ? 2.5 : mode?.attackMs ?? 2.5;
    if (!Array.isArray(partials) || partials.length === 0) return; // 防御：⛔ 静默吞掉配方
    const t0 = Math.round((t0Ms / 1000) * sr);
    const atk = Math.max(1, Math.round((atkMs / 1000) * sr));
    for (let p = 0; p < partials.length; p++) {
        const fp = f * partials[p];
        if (fp >= sr / 2) continue;
        const tp = Math.max(1, (tauMs * pTau[p]) / 1000) * sr;
        const w = (2 * Math.PI * fp) / sr;
        const a = amp * pGains[p];
        const end = Math.min(buf.length, t0 + Math.ceil(tp * 9));
        for (let i = t0; i < end; i++) {
            const k = i - t0;
            buf[i] += a * Math.exp(-k / tp) * Math.sin(w * k) * Math.min(1, k / atk);
        }
    }
}

/** 正弦滑音（f0→f1 线性），指数衰减；起音斜坡 ≥ 2.5ms（[WXG-T-1194]，可配）。 */
function glide(buf, sr, t0Ms, f0, f1, tauMs, amp, attackMs = 2.5) {
    const t0 = Math.round((t0Ms / 1000) * sr);
    const tp = (tauMs / 1000) * sr;
    const atk = Math.max(1, Math.round((attackMs / 1000) * sr));
    const end = Math.min(buf.length, t0 + Math.ceil(tp * 9));
    let ph = 0;
    for (let i = t0; i < end; i++) {
        const k = i - t0;
        const f = f0 + ((f1 - f0) * k) / Math.max(1, end - t0);
        ph += (2 * Math.PI * f) / sr;
        buf[i] += amp * Math.exp(-k / tp) * Math.sin(ph) * Math.min(1, k / atk);
    }
}

/** 噪声窗：白/粉 + 可选 Biquad 扫频 + 起/止斜坡。 */
function noiseBurst(buf, sr, rng, t0Ms, durMs, amp, opts = {}) {
    const t0 = Math.round((t0Ms / 1000) * sr);
    const n = Math.round((durMs / 1000) * sr);
    const end = Math.min(buf.length, t0 + n);
    const atk = Math.max(1, Math.round(((opts.attackMs ?? 2) / 1000) * sr));
    const rel = Math.max(1, Math.round(((opts.releaseMs ?? 20) / 1000) * sr));
    const pink = !!opts.pink;
    const src = pink ? pinkSource(rng) : null;
    const seg = new Float64Array(Math.max(0, end - t0));
    for (let i = 0; i < seg.length; i++) {
        const w = pink ? src() : white(rng);
        const e = Math.min(1, i / atk, (seg.length - i) / rel);
        seg[i] = w * amp * Math.max(0, e);
    }
    if (opts.filter) runBiquad(seg, opts.filter.type, opts.filter.f0, opts.filter.f1 ?? null, opts.filter.q ?? 1.0, sr);
    for (let i = 0; i < seg.length; i++) buf[t0 + i] += seg[i];
}

/** 微早反射（木托盘/空气感）：前馈抽头，⛔ 反馈混响。 */
function earlyReflect(buf, sr, taps) {
    const src = buf.slice();
    for (const [ms, g] of taps) {
        const d = Math.round((ms / 1000) * sr);
        for (let i = d; i < buf.length; i++) buf[i] += g * src[i - d];
    }
}

/** 末 12ms 线性淡出（防 click；S1 契约）。 */
function tailFade(buf, sr, ms = 12) {
    const n = Math.min(buf.length, Math.round((ms / 1000) * sr));
    for (let i = 0; i < n; i++) buf[buf.length - 1 - i] *= i / n;
}

/* ───────────────────────── 22 条渲染器 ─────────────────────────
 * [WXG-T-1194] 沉静克制改版（audio-spec §2/§4 · spec §3.4 硬门槛）：
 *  · 柔和模态三件套 WARM_WOOD / SOFT_MARIMBA / SOFT_CELESTA（高频分音大幅压低）；
 *  · 起音斜坡 ≥ 2.5ms（strike/glide 默认，去 click）；
 *  · 核心互动音柔低通 ≤ 3200Hz、仪式音 ≤ 3800Hz；`renderClip` 再叠一道全员 ≤3800 兜底；
 *  · 有调性音色统一对齐 BGM 现役主调 **G 大调**（bgm_porch.mp3 实测），消除小二度打架；
 *  · 提醒音（reject/urgent_beat/timeup）主能量锚定 250–2000 Hz（K-250 小喇叭辐射下限）。
 */
const WARM_WOOD = { partials: [1, 2.4, 4.9], pGains: [1, 0.22, 0.07], pTau: [1, 0.5, 0.3] };
const SOFT_MARIMBA = { partials: [1, 3.9, 9.2], pGains: [1, 0.18, 0.05], pTau: [1, 0.45, 0.2] };
const SOFT_CELESTA = { partials: [1, 3.0, 5.2], pGains: [1, 0.25, 0.08], pTau: [1, 0.55, 0.3] };
/** G 大调音高位（spec §3.4）：G4/A4/B4/D5/E5/G5/A5/B5/D6。 */
const G4 = 392, A4 = 440, B4 = 493.88, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, B5 = 987.77, D6 = 1174.66;

const RECIPES = {
    sfx_place(buf, rng, sr) {
        // 温润木陶「嗒-落」：t=0 软木瞬态（~1.1k 模态）+ 260Hz 木托盘微振 + t≈38ms 落座「嗒」。
        // [WXG-T-1194] 去除 2.8–3.4kHz 白噪爆破与 2.1/3.4k ABS 硬模态（刮耳根因）。
        noiseBurst(buf, sr, rng, 0, 6, 0.10, { filter: { type: 'lowpass', f0: 1400, q: 0.7 }, attackMs: 1.5, releaseMs: 4 });
        strike(buf, sr, 0, 1050, 18, 0.30, WARM_WOOD);
        strike(buf, sr, 0, 260, 46, 0.24, WARM_WOOD);
        strike(buf, sr, 38, 900, 20, 0.26, WARM_WOOD);
        strike(buf, sr, 38, 230, 52, 0.20, WARM_WOOD);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
        earlyReflect(buf, sr, [[11, 0.06], [23, 0.03]]);
    },
    sfx_select(buf, rng, sr) {
        // 轻拨温润木「啵」+ 短上滑（去 3.1kHz 白噪爆破）。
        strike(buf, sr, 0, 850, 16, 0.26, WARM_WOOD);
        glide(buf, sr, 2, 480, 640, 34, 0.30);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
    },
    sfx_reject(buf, rng, sr) {
        // [WXG-T-1194] K-250：150Hz 主音低于小喇叭辐射下限 ⇒ 主共鸣上移至 280–450Hz 木质带。
        noiseBurst(buf, sr, rng, 0, 8, 0.08, { filter: { type: 'lowpass', f0: 600, q: 0.7 }, attackMs: 1.5, releaseMs: 6 });
        strike(buf, sr, 0, 300, 90, 0.48, WARM_WOOD);
        strike(buf, sr, 0, 420, 60, 0.24, WARM_WOOD);
        strike(buf, sr, 0, 590, 46, 0.14, WARM_WOOD);
        runBiquad(buf, 'lowpass', 2400, null, 0.7, sr);
    },
    sfx_denied(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 6, 0.14, { filter: { type: 'bandpass', f0: 1400, f1: 900, q: 1.4 }, attackMs: 1.2, releaseMs: 5 });
        strike(buf, sr, 0, 330, 24, 0.16, WARM_WOOD);
        runBiquad(buf, 'lowpass', 2600, null, 0.7, sr);
    },
    sfx_dissolve(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 190, 0.34, { filter: { type: 'bandpass', f0: 2600, f1: 900, q: 0.8 }, attackMs: 8, releaseMs: 70 });
        runBiquad(buf, 'highpass', 500, null, 0.6, sr);
        // [WXG-T-1194] 带通宽 Q 残留 >4kHz 泄漏恰压 8% 线 ⇒ 加一道 3000Hz 低通收边（spec §3.4 全员 ≤8% 机验门）。
        runBiquad(buf, 'lowpass', 3000, null, 0.7, sr);
    },
    sfx_powerup(buf, rng, sr) {
        // [WXG-T-1194] G 大调对齐 B4/D5/G5 柔和钢片琴（旧 1318/2637/1975Hz 高倍分音刺耳）。
        strike(buf, sr, 0, B4, 300, 0.40, SOFT_CELESTA);
        strike(buf, sr, 60, D5, 260, 0.34, SOFT_CELESTA);
        strike(buf, sr, 120, G5, 220, 0.30, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
        earlyReflect(buf, sr, [[14, 0.05]]);
    },
    sfx_combo_t1(buf, rng, sr) {
        // G 大调上行双音 B4→D5（旧 C5→E5 含表外音）。
        strike(buf, sr, 0, B4, 95, 0.40, SOFT_MARIMBA);
        strike(buf, sr, 95, D5, 95, 0.40, SOFT_MARIMBA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
    },
    sfx_combo_t2(buf, rng, sr) {
        // G 大调三连上行 G4→B4→D5。
        strike(buf, sr, 0, G4, 70, 0.38, SOFT_MARIMBA);
        strike(buf, sr, 45, B4, 70, 0.38, SOFT_MARIMBA);
        strike(buf, sr, 90, D5, 70, 0.38, SOFT_MARIMBA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
    },
    sfx_combo_t3(buf, rng, sr) {
        // G 大调和弦铺满 G4/B4/D5/G5。
        strike(buf, sr, 0, G4, 250, 0.34, SOFT_MARIMBA);
        strike(buf, sr, 0, B4, 220, 0.28, SOFT_MARIMBA);
        strike(buf, sr, 0, D5, 190, 0.24, SOFT_MARIMBA);
        strike(buf, sr, 30, G5, 160, 0.18, SOFT_MARIMBA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
    },
    sfx_combo_break(buf, rng, sr) {
        // G 大调下行 A4→D4（旧 440→233 的 233 = B♭3 表外音）。
        glide(buf, sr, 0, A4, 293.66, 95, 0.40);
        noiseBurst(buf, sr, rng, 0, 10, 0.08, { filter: { type: 'lowpass', f0: 1200, q: 0.7 }, attackMs: 1.5, releaseMs: 8 });
        runBiquad(buf, 'lowpass', 2400, null, 0.7, sr);
    },
    sfx_urgent_beat(buf, rng, sr) {
        // [WXG-T-1194] 保持双层结构（低频 lub-dub 作好设备加成 + ≥250Hz 敲击层主能量）
        // 并按 250–2000Hz ≥65% 门槛重配增益：低频层 0.35/0.28 → 0.16/0.13，
        // 敲击层 0.22/0.18 → 0.34/0.30；起音走 strike 默认 2.5ms 软斜坡；lowpass 1200→1100。
        strike(buf, sr, 0, 98, 62, 0.16, { partials: [1, 2.1], pGains: [1, 0.2], pTau: [1, 0.5] });
        strike(buf, sr, 140, 82, 80, 0.13, { partials: [1, 2.1], pGains: [1, 0.2], pTau: [1, 0.5] });
        strike(buf, sr, 0, 330, 38, 0.34, { partials: [1, 2], pGains: [1, 0.4], pTau: [1, 0.5] });
        strike(buf, sr, 140, 300, 38, 0.30, { partials: [1, 2], pGains: [1, 0.4], pTau: [1, 0.5] });
        runBiquad(buf, 'lowpass', 1100, null, 0.7, sr);
    },
    sfx_tray_full(buf, rng, sr) {
        // E5→A5 均在 G 大调集合内；换 SOFT_MARIMBA 并压低通。
        strike(buf, sr, 0, E5, 200, 0.30, SOFT_MARIMBA);
        strike(buf, sr, 220, A5, 240, 0.30, SOFT_MARIMBA);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
    },
    sfx_stage(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 250, 0.26, { filter: { type: 'bandpass', f0: 800, f1: 2200, q: 0.7 }, attackMs: 60, releaseMs: 40 });
        noiseBurst(buf, sr, rng, 250, 240, 0.26, { filter: { type: 'bandpass', f0: 2200, f1: 800, q: 0.7 }, attackMs: 40, releaseMs: 60 });
    },
    sfx_star(buf, rng, sr) {
        // [WXG-T-1194] G5/D6 柔和钢片琴（旧 1046.5/1568 + highpass 620 刺耳组合拆除）。
        strike(buf, sr, 0, G5, 115, 0.34, SOFT_CELESTA);
        strike(buf, sr, 0, D6, 70, 0.12, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
    },
    sfx_panel_in(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 190, 0.20, { filter: { type: 'lowpass', f0: 600, f1: 1500, q: 0.7 }, attackMs: 25, releaseMs: 45 });
    },
    sfx_panel_out(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 140, 0.17, { filter: { type: 'lowpass', f0: 1500, f1: 600, q: 0.7 }, attackMs: 18, releaseMs: 55 });
    },
    sfx_revive_ok(buf, rng, sr) {
        // [WXG-T-1194] G 大调 D5→G5 上滑 + B5 轻叮（旧 C5→C6 高通组合）。
        glide(buf, sr, 0, D5, G5, 170, 0.36);
        strike(buf, sr, 120, B5, 90, 0.12, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
    },
    sfx_clear(buf, rng, sr) {
        // [WXG-T-1194] G 大调柔和钢片琴琶音 G4/B4/D5/G5（旧揭纸 1568/2093/3136 泛音叠
        // 把 GLOCK 分音推上 8–16kHz，与 F 大调琶音共同构成刺耳 + 调性打架双根因）。
        strike(buf, sr, 0, G4, 300, 0.30, SOFT_CELESTA);
        strike(buf, sr, 130, B4, 300, 0.30, SOFT_CELESTA);
        strike(buf, sr, 260, D5, 300, 0.30, SOFT_CELESTA);
        strike(buf, sr, 390, G5, 340, 0.30, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
        earlyReflect(buf, sr, [[12, 0.06], [26, 0.03]]);
    },
    sfx_ui_tap(buf, rng, sr) {
        // 温润木陶极短点音（去 2.8kHz 白噪爆破；880Hz 单振荡改木质双模态）。
        strike(buf, sr, 0, 660, 14, 0.24, WARM_WOOD);
        strike(buf, sr, 0, 240, 22, 0.12, WARM_WOOD);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
    },
    sfx_iron_steam(buf, rng, sr) {
        // [WXG-T-1194] 扫频压低 900→2600→1400 ⇒ 600→1500→850 + lowpass 2600（热烫「嘶」不再嘶尖）。
        noiseBurst(buf, sr, rng, 0, 470, 0.30, { pink: true, filter: { type: 'bandpass', f0: 600, f1: 1500, q: 0.9 }, attackMs: 45, releaseMs: 30 });
        noiseBurst(buf, sr, rng, 470, 275, 0.26, { pink: true, filter: { type: 'bandpass', f0: 1500, f1: 850, q: 0.9 }, attackMs: 20, releaseMs: 120 });
        runBiquad(buf, 'lowpass', 2600, null, 0.6, sr);
    },
    sfx_color_complete(buf, rng, sr) {
        // [WXG-T-1194] Fmaj9 → **Gmaj9**（G4/B4/D5/A5，对齐 bgm_porch 实测主调 G 大调），
        // SOFT_MARIMBA 分解 ~38ms 错峰。
        strike(buf, sr, 0, G4, 260, 0.34, SOFT_MARIMBA);
        strike(buf, sr, 38, B4, 250, 0.32, SOFT_MARIMBA);
        strike(buf, sr, 76, D5, 240, 0.30, SOFT_MARIMBA);
        strike(buf, sr, 114, A5, 220, 0.26, SOFT_MARIMBA);
        runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
        earlyReflect(buf, sr, [[16, 0.05]]);
    },
    sfx_timeup(buf, rng, sr) {
        // [WXG-T-1194] 三音下行改 G 大调 **D5→B4→G4** + 末音轻坠 −3.5%（392→378.3）：
        // 移除与 BGM F#/D/E 碰撞的 E♭（622.25）；三基频 + 分音主能量全部落在
        // 250–2000 Hz（K-250 小喇叭可闻带）。
        strike(buf, sr, 0, D5, 100, 0.38, SOFT_MARIMBA);
        strike(buf, sr, 95, B4, 110, 0.34, SOFT_MARIMBA);
        strike(buf, sr, 190, G4, 170, 0.30, SOFT_MARIMBA);
        glide(buf, sr, 190, G4, 378.28, 170, 0.22); // 末音轻坠弯（−3.5%，与 strike 基频干涉 = 叹气感）
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
    },
    sfx_tray_land(buf, rng, sr) {
        // [WXG-T-1290] 豆落胡桃木分格盒「咔嗒-哒」：软木起音 + 260Hz 盒腔微振 + t≈36ms 落座「哒」。
        // 结构对齐 sfx_place（CORE_RITUAL 已过门），低通 3200 守 >4kHz ≤5% / >2.5kHz ≤18%。
        noiseBurst(buf, sr, rng, 0, 6, 0.10, { filter: { type: 'lowpass', f0: 1400, q: 0.7 }, attackMs: 2.5, releaseMs: 4 });
        strike(buf, sr, 0, 1020, 16, 0.28, WARM_WOOD);
        strike(buf, sr, 0, 260, 44, 0.22, WARM_WOOD);
        strike(buf, sr, 36, 880, 18, 0.24, WARM_WOOD);
        strike(buf, sr, 36, 230, 48, 0.18, WARM_WOOD);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
        earlyReflect(buf, sr, [[10, 0.06], [21, 0.03]]);
    },
    sfx_powerup_iron(buf, rng, sr) {
        // [WXG-T-1290] 熨贴片暖铜轻压理顺「嚓—嗡」+ 末音 G5 轻「叮」：柔压摩擦（600→1300 带通，粉噪）
        // + 暖铜低嗡（G3）+ G4 中频实体（K-250 可闻带）+ 尾端 G 大调钢片琴轻叮。低通 3600 守 CORE_RITUAL。
        noiseBurst(buf, sr, rng, 0, 220, 0.20, { pink: true, filter: { type: 'bandpass', f0: 600, f1: 1300, q: 0.9 }, attackMs: 35, releaseMs: 80 });
        strike(buf, sr, 30, 196, 260, 0.18, { partials: [1, 2.01, 3.02], pGains: [1, 0.35, 0.12], pTau: [1, 0.6, 0.4] }); // G3 暖铜嗡
        strike(buf, sr, 30, 392, 180, 0.14, WARM_WOOD); // G4 中频实体
        strike(buf, sr, 360, G5, 150, 0.24, SOFT_CELESTA); // 末音轻叮
        runBiquad(buf, 'lowpass', 3600, null, 0.7, sr);
        earlyReflect(buf, sr, [[12, 0.05]]);
    },
    sfx_powerup_sieve(buf, rng, sr) {
        // [WXG-T-1290] 竹圆筛轻摇撒豆灵动「沙沙-嗒嗒」：细沙带通扫动 + 4 记错位木质落豆短点。
        // 低通 3200 守 CORE_RITUAL（>4kHz ≤5% / >2.5kHz ≤18%）。
        noiseBurst(buf, sr, rng, 0, 200, 0.16, { pink: true, filter: { type: 'bandpass', f0: 1200, f1: 700, q: 1.1 }, attackMs: 12, releaseMs: 60 });
        strike(buf, sr, 40, 900, 14, 0.22, WARM_WOOD);
        strike(buf, sr, 130, 760, 16, 0.20, WARM_WOOD);
        strike(buf, sr, 230, 980, 14, 0.18, WARM_WOOD);
        strike(buf, sr, 320, 700, 18, 0.16, WARM_WOOD);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
        earlyReflect(buf, sr, [[9, 0.04], [18, 0.02]]);
    },
    sfx_powerup_brush(buf, rng, sr) {
        // [WXG-T-1290] 细密麦茬毛刷顺滑拂过木盘「唰—叮」：柔扫频唰（800→1600→900，粉噪）
        // + 尾音 G 大调 D5/G5 轻叮。低通 3400 守 CORE_RITUAL。
        noiseBurst(buf, sr, rng, 0, 300, 0.18, { pink: true, filter: { type: 'bandpass', f0: 800, f1: 1600, q: 0.9 }, attackMs: 50, releaseMs: 70 });
        noiseBurst(buf, sr, rng, 300, 90, 0.10, { pink: true, filter: { type: 'bandpass', f0: 1600, f1: 900, q: 0.9 }, attackMs: 15, releaseMs: 60 });
        strike(buf, sr, 300, D5, 130, 0.20, SOFT_CELESTA);
        strike(buf, sr, 360, G5, 150, 0.16, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3400, null, 0.7, sr);
        earlyReflect(buf, sr, [[13, 0.05]]);
    },
    sfx_combo_fever(buf, rng, sr) {
        // [WXG-T-1293] Lv4 匠心入微 Fever：G 大调温润古铜编钟 + 暖木马林巴共鸣和弦（G4/B4/D5/G5/B5）。
        strike(buf, sr, 0, G4, 380, 0.30, SOFT_MARIMBA);
        strike(buf, sr, 0, B4, 340, 0.24, SOFT_CELESTA);
        strike(buf, sr, 45, D5, 320, 0.24, SOFT_CELESTA);
        strike(buf, sr, 95, G5, 300, 0.26, SOFT_CELESTA);
        strike(buf, sr, 150, B5, 280, 0.18, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3600, null, 0.7, sr);
        earlyReflect(buf, sr, [[14, 0.06], [28, 0.03]]);
    },
    sfx_time_bonus(buf, rng, sr) {
        // [WXG-T-1293] +Xs 飞钟命中闹钟：短木发条「咔」+ G 大调清脆黄铜小铃 D5→G5 轻叮。
        strike(buf, sr, 0, 720, 16, 0.22, WARM_WOOD);
        strike(buf, sr, 45, D5, 160, 0.30, SOFT_CELESTA);
        strike(buf, sr, 115, G5, 200, 0.32, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3600, null, 0.7, sr);
        earlyReflect(buf, sr, [[11, 0.05]]);
    },
    sfx_new_best(buf, rng, sr) {
        // [WXG-T-1293] 结算新纪录：胡桃木印章沉实「咚」+ 亮金钢片琴上行短琶音 G4→B4→D5→G5→B5。
        strike(buf, sr, 0, 240, 70, 0.36, WARM_WOOD);
        strike(buf, sr, 0, 520, 36, 0.20, WARM_WOOD);
        strike(buf, sr, 75, G4, 220, 0.24, SOFT_CELESTA);
        strike(buf, sr, 145, B4, 220, 0.24, SOFT_CELESTA);
        strike(buf, sr, 215, D5, 240, 0.26, SOFT_CELESTA);
        strike(buf, sr, 285, G5, 260, 0.28, SOFT_CELESTA);
        strike(buf, sr, 360, B5, 240, 0.20, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3600, null, 0.7, sr);
        earlyReflect(buf, sr, [[15, 0.06], [30, 0.03]]);
    },
    sfx_powerup_hourglass(buf, rng, sr) {
        // [WXG-T-1355] 定格沙漏启动：温润玻璃轻翻（G4/D5 柔玻璃模态）+ 细腻落沙（粉噪带通）
        // + 静谧空灵短铃（G5 轻叮）；低通 3200 守 CORE_RITUAL，忌尖锐高频与科幻嗡鸣。
        strike(buf, sr, 0, G4, 150, 0.24, SOFT_CELESTA);
        strike(buf, sr, 35, D5, 130, 0.20, SOFT_CELESTA);
        noiseBurst(buf, sr, rng, 70, 190, 0.14, { pink: true, filter: { type: 'bandpass', f0: 1700, f1: 1200, q: 1.0 }, attackMs: 25, releaseMs: 70 });
        strike(buf, sr, 230, G5, 170, 0.22, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3200, null, 0.7, sr);
        earlyReflect(buf, sr, [[13, 0.05]]);
    },
    sfx_hourglass_thaw(buf, rng, sr) {
        // [WXG-T-1355] 解冻提醒：清脆短促双轻叮（G5 → D6 错峰 ~90ms），低通 3400 收刺耳边。
        strike(buf, sr, 0, G5, 95, 0.30, SOFT_CELESTA);
        strike(buf, sr, 90, D6, 95, 0.26, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3400, null, 0.7, sr);
        earlyReflect(buf, sr, [[12, 0.05]]);
    },
    sfx_apprentice_rankup(buf, rng, sr) {
        // [WXG-T-1355] 学徒晋升/毕业出师：暖木风铃小和弦（G 大调 G4/B4/D5/G5 上行），
        // 木马林巴打底 + 钢片琴轻风铃；低通 3400 守 CORE_RITUAL。
        strike(buf, sr, 0, G4, 260, 0.28, SOFT_MARIMBA);
        strike(buf, sr, 45, B4, 250, 0.25, SOFT_MARIMBA);
        strike(buf, sr, 90, D5, 250, 0.24, SOFT_CELESTA);
        strike(buf, sr, 140, G5, 280, 0.22, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3400, null, 0.7, sr);
        earlyReflect(buf, sr, [[14, 0.05]]);
    },
    sfx_reward_claim(buf, rng, sr) {
        // [WXG-T-1446] 外围领奖/解锁：G5→B5→D6 轻快柔和木铃双/三连音。
        strike(buf, sr, 0, G4, 160, 0.24, SOFT_MARIMBA);
        strike(buf, sr, 55, B4, 180, 0.26, SOFT_CELESTA);
        strike(buf, sr, 115, G5, 240, 0.28, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3600, null, 0.7, sr);
        earlyReflect(buf, sr, [[12, 0.05]]);
    },
    sfx_stamp_seal(buf, rng, sr) {
        // [WXG-T-1446] 展厅火漆盖章：扎实暖木低击 + 轻微落定余音。
        strike(buf, sr, 0, 196, 120, 0.40, SOFT_MARIMBA);
        strike(buf, sr, 18, 147, 140, 0.28, SOFT_MARIMBA);
        strike(buf, sr, 60, G4, 90, 0.14, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 2200, null, 0.7, sr);
        earlyReflect(buf, sr, [[10, 0.06]]);
    },
    sfx_cat_chirp(buf, rng, sr) {
        // [WXG-T-1446] 小猫气泡轻音（DSP 兜底）：柔和短促上滑双柔音。
        strike(buf, sr, 0, D5, 110, 0.24, SOFT_CELESTA);
        strike(buf, sr, 65, G5, 130, 0.22, SOFT_CELESTA);
        runBiquad(buf, 'lowpass', 3000, null, 0.7, sr);
        earlyReflect(buf, sr, [[8, 0.04]]);
    },
};

/* ───────────────── [WXG-T-1195] 拟音层叠（melody 类 clip 的真采样起音瞬态） ───────────────── */

/**
 * 旋律类 clip 无法纯替换（须守 G 大调音高结构）⇒ 行业做法是层叠：真采样打击瞬态
 * （Kenney impact-* CC0，已入库 `games/beads/audio/sfx-raw/tex_*.ogg`）作每颗音符的
 * 起音「实体感」，DSP 音高尾巴保留旋律。增益按 buf 当前峰值比例缩放，混入点在
 * RECIPES 之后、全局 3800Hz 软低通之前 ⇒ S8 反刺耳门仍然覆盖层样本。
 * 仅 `--scheme=dspplus` 启用；测试直调 renderClip 不传 foley ⇒ base 行为零漂移。
 */
const FOLEY_LAYERS = {
    sfx_combo_t1: { tex: 'tex_wood_light', onsets: [0, 95], gain: 0.30 },
    sfx_combo_t2: { tex: 'tex_wood_light', onsets: [0, 45, 90], gain: 0.28 },
    sfx_combo_t3: { tex: 'tex_wood_light', onsets: [0, 30], gain: 0.26 },
    sfx_color_complete: { tex: 'tex_wood_light', onsets: [0, 38, 76, 114], gain: 0.26 },
    sfx_timeup: { tex: 'tex_wood_light', onsets: [0, 95, 190], gain: 0.26 },
    sfx_clear: { tex: 'tex_glass_light', onsets: [0, 130, 260, 390], gain: 0.24 },
    sfx_powerup: { tex: 'tex_glass_light', onsets: [0, 60, 120], gain: 0.22 },
    sfx_star: { tex: 'tex_glass_light', onsets: [0], gain: 0.24 },
    sfx_revive_ok: { tex: 'tex_glass_light', onsets: [120], gain: 0.20 },
    sfx_combo_break: { tex: 'tex_wood_light', onsets: [0], gain: 0.18 },
    sfx_tray_full: { tex: 'tex_wood_light', onsets: [0, 220], gain: 0.24 },
};

/* ───────────────── [WXG-T-1195b] 采样乐器（真采样单音 → 音高移位渲染旋律类 clip） ───────────────── */

/**
 * 用户听检：4+4 条实录过关、其余（尤其旋律类）仍像 midi。加法合成已到上限 ⇒ 旋律类改走
 * **真采样乐器**：`games/beads/audio/sfx-raw/inst/<inst>/<音符>.ogg|wav|mp3|m4a`（如 `marimba/B4.ogg`），
 * 渲染时按目标音高对最近样本做变速移位（step = f_target / f_sample）+ 指数衰减包络。
 * 样本缺失 ⇒ 静默回落 DSP+ 拟音层叠（本管线零副作用）。
 * 覆盖组合与各配方 strike 时刻/增益一一对应（`INST_LAYERS`）。
 */
const INST_LAYERS = {
    sfx_combo_t1: { inst: 'marimba', decayMs: 170, notes: [[0, 'B4', 0.40], [95, 'D5', 0.40]] },
    sfx_combo_t2: { inst: 'marimba', decayMs: 130, notes: [[0, 'G4', 0.38], [45, 'B4', 0.38], [90, 'D5', 0.38]] },
    sfx_combo_t3: { inst: 'marimba', decayMs: 320, notes: [[0, 'G4', 0.34], [0, 'B4', 0.28], [0, 'D5', 0.24], [30, 'G5', 0.18]] },
    sfx_color_complete: { inst: 'marimba', decayMs: 330, notes: [[0, 'G4', 0.34], [38, 'B4', 0.32], [76, 'D5', 0.30], [114, 'A5', 0.26]] },
    sfx_timeup: { inst: 'marimba', decayMs: 240, notes: [[0, 'D5', 0.38], [95, 'B4', 0.34], [190, 'G4', 0.30]] },
    sfx_tray_full: { inst: 'marimba', decayMs: 300, notes: [[0, 'E5', 0.30], [220, 'A5', 0.30]] },
    sfx_powerup: { inst: 'celesta', decayMs: 380, notes: [[0, 'B4', 0.40], [60, 'D5', 0.34], [120, 'G5', 0.30]] },
    sfx_star: { inst: 'celesta', decayMs: 170, notes: [[0, 'G5', 0.34], [0, 'D6', 0.12]] },
    sfx_clear: { inst: 'celesta', decayMs: 420, notes: [[0, 'G4', 0.30], [130, 'B4', 0.30], [260, 'D5', 0.30], [390, 'G5', 0.30]] },
    sfx_revive_ok: { inst: 'celesta', decayMs: 260, notes: [[0, 'D5', 0.30], [120, 'B5', 0.12]] },
};

const NOTE_SEMITONE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

/** 音名（如 `B4` / `F#5`）→ Hz（12 平均律，A4=440）。 */
function noteHz(name) {
    const m = /^([A-G]#?)(\d)$/.exec(name);
    if (!m) throw new Error(`非法音名：${name}`);
    return 440 * 2 ** (((Number(m[2]) + 1) * 12 + NOTE_SEMITONE[m[1]] - 69) / 12);
}

/** 扫描 `inst/<inst>/` 下的单音样本（文件名含音名即可，如 `marimba_B4.wav`）。 */
async function loadInstSamples() {
    const out = {};
    for (const inst of new Set(Object.values(INST_LAYERS).map((l) => l.inst))) {
        const dir = join(RAW_DIR, 'inst', inst);
        if (!existsSync(dir)) continue;
        const list = [];
        for (const f of readdirSync(dir)) {
            const m = /([A-G]#?\d)/.exec(f);
            if (!m) continue;
            const id = f.replace(/\.[^.]+$/, '');
            const pcm = await rawTrackToPcm(id, 3000, dir);
            if (pcm) list.push({ hz: noteHz(m[1]), pcm: Float64Array.from(pcm.samples, (v) => v / 32768) });
        }
        if (list.length) out[inst] = list;
    }
    return out;
}

/** 采样乐器渲染：每个音符取最近音高样本变速移位 + 指数衰减包络。导出供自检。 */
export function renderInstClip(spec, instSamples, layer, sr = SR) {
    const n = Math.round((spec.targetMs / 1000) * sr);
    const buf = new Float64Array(n);
    for (const [t0, note, gain] of layer.notes) {
        const hz = noteHz(note);
        let src = null;
        let best = Infinity;
        for (const s of instSamples) {
            const d = Math.abs(Math.log2(hz / s.hz));
            if (d < best) {
                best = d;
                src = s;
            }
        }
        if (!src) continue;
        const step = hz / src.hz;
        const off = Math.round((t0 / 1000) * sr);
        const tau = layer.decayMs / 1000;
        const len = Math.min(n - off, Math.ceil(src.pcm.length / step));
        for (let i = 0; i < len; i++) {
            const pos = i * step;
            const i0 = Math.floor(pos);
            const fr = pos - i0;
            const v = (src.pcm[i0] ?? 0) * (1 - fr) + (src.pcm[i0 + 1] ?? 0) * fr;
            const t = i / sr;
            buf[off + i] += v * gain * Math.min(1, t / 0.002) * Math.exp(-t / tau);
        }
    }
    return finalizeBuf(buf, sr);
}

/* ───────────────────────── 渲染 → PCM ───────────────────────── */

/** 渲染单条 DSP 轨（导出供 `audio-asmr-assets.test.ts` 做确定性/上限机验）。 */
export function renderClip(spec, sr = SR, foley = null) {
    const n = Math.round((spec.targetMs / 1000) * sr);
    const buf = new Float64Array(n);
    const rng = mulberry32(fnv1a(`wxg-asmr:${spec.id}`));
    RECIPES[spec.id](buf, rng, sr);
    // [WXG-T-1195] 拟音层叠：真采样瞬态按 buf 峰值比例缩放后叠加（须在低通前，见 FOLEY_LAYERS 注）。
    if (foley && foley.tex && foley.tex.length > 0) {
        let bufPeak = 0;
        let texPeak = 0;
        for (let i = 0; i < buf.length; i++) bufPeak = Math.max(bufPeak, Math.abs(buf[i]));
        for (let i = 0; i < foley.tex.length; i++) texPeak = Math.max(texPeak, Math.abs(foley.tex[i]));
        const ls = bufPeak > 0 && texPeak > 0 ? (foley.gain * bufPeak) / texPeak : 0;
        for (const t0 of foley.onsets) {
            const off = Math.round((t0 / 1000) * sr);
            for (let i = 0; i < foley.tex.length; i++) {
                const idx = off + i;
                if (idx >= n) break;
                buf[idx] += foley.tex[i] * ls;
            }
        }
    }
    // [WXG-T-1194] 全员柔低通兜底 ≤3800Hz（spec §3.4 反刺耳硬门槛的第一道结构性防线）。
    return finalizeBuf(buf, sr);
}

/** 全局收尾：3800Hz 柔低通 + 尾部淡出 + 峰值归一 29000（renderClip / renderInstClip 共用）。 */
function finalizeBuf(buf, sr) {
    runBiquad(buf, 'lowpass', 3800, null, 0.7, sr);
    tailFade(buf, sr, 12);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]));
    const scale = peak > 0 ? 29000 / peak : 0;
    const samples = new Int16Array(buf.length);
    for (let i = 0; i < buf.length; i++) samples[i] = Math.max(-32768, Math.min(32767, Math.round(buf[i] * scale)));
    return { samples, ms: +((samples.length / sr) * 1000).toFixed(1) };
}

/* ───────────────── [WXG-T-1195] DSP+ 改良后处理（`--scheme=dspplus`） ───────────────── */

/**
 * 升级实验室 DSP+ 方案：在 base 配方渲染输出上追加三段确定性后处理（mulberry32，L4 合规）——
 * ① 软饱和 `tanh(1.8x)`（偶次谐波暖感，削加法合成的玻璃感硬边）；
 * ② 0.7ms 延迟 ×0.10 假双轨（双话筒空间厚度）；
 * ③ 包络跟随（4ms 平滑）× 低电平材质噪声（真实表面摩擦底，去 midi 味的关键段）。
 * 输入/输出均为 Int16 PCM，峰值重归一至与 base 相同的 29000。
 */
export function applyDspPlus(samples, sr = SR) {
    const n = samples.length;
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = samples[i] / 32768;
    const DRIVE = 2.6; // [WXG-T-1195 用户反馈「五档听起来一样」] 1.8 → 2.6：饱和暖感拉开可闻差距
    const norm = Math.tanh(DRIVE);
    const lag = Math.max(1, Math.round(sr * 0.001)); // 0.7ms → 1.0ms：假双轨更厚
    const sat = new Float64Array(n);
    for (let i = 0; i < n; i++) sat[i] = Math.tanh(DRIVE * x[i]) / norm;
    // 确定性噪声源（同配方判例：mulberry32，种子 = clip 无关常量 + 长度；只作纹理不参与音高）
    let s = (0x9e3779b9 ^ n) >>> 0;
    const rnd = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const out = new Float64Array(n);
    let env = 0;
    let hissLp = 0;
    const g = Math.exp(-1 / (sr * 0.004)); // 4ms 包络平滑
    const hg = Math.exp(-1 / (sr * 0.0006)); // 0.6ms 一阶低通 ⇒ 白噪变暖噪（磁带/胶片质感，非沙沙白噪）
    for (let i = 0; i < n; i++) {
        const a = Math.abs(x[i]);
        env = a > env ? a : env * g;
        const doub = i >= lag ? sat[i - lag] : 0;
        hissLp = hissLp + hg * ((rnd() * 2 - 1) * 0.12 * env - hissLp); // ≈ −18 dB 暖噪纹理
        out[i] = sat[i] + 0.18 * doub + hissLp;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    const scale = peak > 0 ? 29000 / peak : 0;
    const res = new Int16Array(n);
    for (let i = 0; i < n; i++) res[i] = Math.max(-32768, Math.min(32767, Math.round(out[i] * scale)));
    return res;
}

export function wavOf(samples, sr = SR) {
    const n = samples.length;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + n * 2, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sr, 24);
    header.writeUInt32LE(sr * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(n * 2, 40);
    const body = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) body.writeInt16LE(samples[i], i * 2);
    return Buffer.concat([header, body]);
}

/* ───────────────────────── 实录覆写轨（raw WAV） ───────────────────────── */

/** 解析 16/24/32-bit PCM / 32-bit float WAV → mono Float64（线性重采样到 sr）。导出供测试。 */
export function readWavMono(path, sr = SR) {
    const b = readFileSync(path);
    if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error(`非 RIFF/WAVE：${path}`);
    }
    let fmt = null;
    let data = null;
    let off = 12;
    while (off + 8 <= b.length) {
        const id = b.toString('ascii', off, off + 4);
        const sz = b.readUInt32LE(off + 4);
        if (id === 'fmt ') {
            fmt = { audioFormat: b.readUInt16LE(off + 8), channels: b.readUInt16LE(off + 10), sampleRate: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) };
        } else if (id === 'data') {
            data = b.subarray(off + 8, off + 8 + Math.min(sz, b.length - off - 8));
        }
        off += 8 + sz + (sz % 2);
    }
    if (!fmt || !data) throw new Error(`WAV 缺 fmt/data：${path}`);
    const { channels, sampleRate, bits, audioFormat } = fmt;
    const isFloat = audioFormat === 3;
    const bytesPer = (isFloat ? 4 : bits / 8);
    const total = Math.floor(data.length / bytesPer);
    const mono = new Float64Array(Math.floor(total / channels));
    for (let i = 0; i < mono.length; i++) {
        let acc = 0;
        for (let ch = 0; ch < channels; ch++) {
            const p = (i * channels + ch) * bytesPer;
            if (isFloat) acc += data.readFloatLE(p);
            else if (bits === 16) acc += data.readInt16LE(p) / 32768;
            else if (bits === 24) { const v = (data[p + 2] << 16) | (data[p + 1] << 8) | data[p]; acc += (v >= 0x800000 ? v - 0x1000000 : v) / 8388608; }
            else if (bits === 32) acc += data.readInt32LE(p) / 2147483648;
            else throw new Error(`不支持位深 ${bits}：${path}`);
        }
        mono[i] = acc / channels;
    }
    if (sampleRate === sr) return mono;
    const out = new Float64Array(Math.floor((mono.length * sr) / sampleRate));
    for (let i = 0; i < out.length; i++) {
        const t = (i * sampleRate) / sr;
        const i0 = Math.floor(t);
        const fr = t - i0;
        out[i] = mono[i0] * (1 - fr) + (mono[Math.min(mono.length - 1, i0 + 1)] ?? 0) * fr;
    }
    return out;
}

/** 纯 JS 同语义处理（无 ffmpeg 时）：-45dBFS 前导静音裁剪 + RMS≈-16dBFS 归一 + tp -1.5dB + capMs 钳位 + 12ms 淡出。导出供测试。 */
export function jsRawProcess(mono, capMs, sr = SR) {
    const gate = Math.pow(10, -45 / 20);
    let start = 0;
    while (start < mono.length && Math.abs(mono[start]) < gate) start++;
    const pre = Math.min(start, Math.round(0.005 * sr));
    let x = mono.subarray(start - pre);
    const capN = Math.round((capMs / 1000) * sr);
    if (x.length > capN) x = x.subarray(0, capN);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < x.length; i++) { sumSq += x[i] * x[i]; peak = Math.max(peak, Math.abs(x[i])); }
    const rms = Math.sqrt(sumSq / Math.max(1, x.length)) || 1e-9;
    const targetRms = Math.pow(10, -16 / 20);
    const tp = Math.pow(10, -1.5 / 20);
    let gain = targetRms / rms;
    if (peak * gain > tp) gain = tp / (peak || 1e-9);
    const out = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = x[i] * gain;
    const fade = Math.min(out.length, Math.round(0.012 * sr));
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
    return out;
}

/** 实录覆写轨（导出供测试注入 rawDir/tmpDir）。 */
async function decodeOggMono(src, sr) {
    // [WXG-T-1195] Ogg Vorbis 解码：@wasm-audio-decoders/ogg-vorbis（纯 wasm 零系统依赖——
    // 本机 ffmpeg 为精简构建无 vorbis 解码器）。注意该 API 全量样本在 flush() 交付。
    const { OggVorbisDecoder } = await import('@wasm-audio-decoders/ogg-vorbis');
    const dec = new OggVorbisDecoder();
    await dec.ready;
    await dec.decode(new Uint8Array(readFileSync(src)));
    const out = await dec.flush();
    const chans = out.channelData;
    const rate = out.sampleRate;
    const n = chans[0].length;
    const monoLen = Math.max(1, Math.round((n / rate) * sr));
    const mono = new Float64Array(monoLen);
    for (let i = 0; i < monoLen; i++) {
        const t = (i * rate) / sr;
        const i0 = Math.min(n - 1, Math.floor(t));
        const fr = t - i0;
        let v = 0;
        for (let c = 0; c < chans.length; c++) {
            v += chans[c][i0] * (1 - fr) + (chans[c][i0 + 1] ?? chans[c][i0]) * fr;
        }
        mono[i] = v / chans.length;
    }
    return mono;
}

/** 实录覆写轨（导出供测试注入 rawDir/tmpDir）。ogg 路径为 async（wasm 解码），wav 路径同步兼容。 */
export async function rawTrackToPcm(id, capMs, rawDir = RAW_DIR, sr = SR, tmpDir = AUDITION_DIR, lowpass = false) {
    const ffmpegPath = findCli('ffmpeg', ['-version']);
    // [WXG-T-1195] 实录素材格式宽容：`<id>.wav` 优先；缺则按序探 m4a/mp3/aac/ogg——ffmpeg 在位时
    // 任意格式直读（ogg 仅 ffmpeg 能解，Kenney CC0 包即 ogg）；ffmpeg 缺位时 m4a/mp3/aac 经
    // macOS 自带 `afconvert` 转 LEI16 WAV mono@sr（二进制缺失 ⇒ spawnSync status=null 自然回落）。
    let src = join(rawDir, `${id}.wav`);
    if (!existsSync(src)) {
        const alts = ffmpegPath ? ['m4a', 'mp3', 'aac', 'ogg'] : ['m4a', 'mp3', 'aac'];
        for (const alt of alts) {
            const candidate = join(rawDir, `${id}.${alt}`);
            if (existsSync(candidate)) {
                src = candidate;
                break;
            }
        }
        if (!existsSync(src) && !ffmpegPath) {
            for (const alt of ['m4a', 'mp3', 'aac']) {
                const candidate = join(rawDir, `${id}.${alt}`);
                if (!existsSync(candidate)) continue;
                const tmp = join(tmpDir, `${id}.afconvert.wav`);
                const r = spawnSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${sr}`, '-c', '1', candidate, tmp], { encoding: 'utf8' });
                if (r.status === 0 && existsSync(tmp)) {
                    src = tmp;
                    break;
                }
            }
        }
    }
    if (!existsSync(src)) return null;
    const isOgg = src.endsWith('.ogg');
    let mono;
    if (isOgg) {
        mono = await decodeOggMono(src, sr);
    } else if (ffmpegPath) {
        const tmp = join(tmpDir, `${id}.raw.wav`);
        const r = spawnSync(ffmpegPath, ['-y', '-i', src, '-ac', '1', '-ar', String(sr),
            '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=-16:tp=-1.5', tmp], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`ffmpeg 覆写轨失败（${id}）：${r.stderr?.slice(-300)}`);
        mono = readWavMono(tmp, sr);
        rmSync(tmp, { force: true });
    } else {
        mono = readWavMono(src, sr);
    }
    const proc = isOgg || !ffmpegPath ? jsRawProcess(mono, capMs, sr) : (() => {
        // [WXG-T-1198] 尾部 −45dB 静音裁剪（保留尾 50ms 再 12ms 淡出）：压 base64 预算，
        // 不算截伤（可闻内容零损失）。srcMs 口径 = 裁尾+钳位**之后**，S9 门只防真截短。
        let last = mono.length - 1;
        const TRIM_TH = 0.0056; // ≈ −45dBFS
        while (last > 0 && Math.abs(mono[last]) < TRIM_TH) last--;
        const kept = Math.min(mono.length, last + 1 + Math.round(0.05 * sr));
        const capN = Math.round((capMs / 1000) * sr);
        const x = kept > capN ? mono.subarray(0, capN) : Float64Array.from(mono.subarray(0, kept));
        const fade = Math.min(x.length, Math.round(0.012 * sr));
        for (let i = 0; i < fade; i++) x[x.length - 1 - i] *= i / fade;
        return x;
    })();
    if (lowpass) runBiquad(proc, 'lowpass', 3800, null, 0.7, sr);
    // [WXG-T-1201] 逐条响度微调：归一（loudnorm/jsRawProcess）之后追加，ffmpe 与 js 两路同覆盖。
    const trim = RAW_TRIMS.get(id);
    if (trim !== undefined && trim !== 1) {
        for (let i = 0; i < proc.length; i++) proc[i] *= trim;
        console.log(`  🔉 raw trim：${id} ×${trim}（≈${(20 * Math.log10(trim)).toFixed(1)} dB）`);
    }
    const samples = new Int16Array(proc.length);
    for (let i = 0; i < proc.length; i++) samples[i] = Math.max(-32768, Math.min(32767, Math.round(proc[i] * 32767)));
    // [WXG-T-1198] srcMs = 静音裁尾+钳位**之后**的时长（截伤 audit 用）：outMs < srcMs 即发生截断。
    const srcMs = +((proc.length / sr) * 1000).toFixed(1);
    return { samples, ms: +((samples.length / sr) * 1000).toFixed(1), srcMs };
}

/* ───────────────────────── MP3 编码（lame CLI 优先，lamejs 兜底） ───────────────────────── */

let _lamejs = null;
async function loadLamejs() {
    if (_lamejs) return _lamejs;
    const dirs = [process.env.LAMEJS_DIR, join(ROOT, 'temp/tools-lamejs'), '/private/tmp/tools-lamejs'].filter(Boolean);
    for (const d of dirs) {
        const bundle = join(d, 'node_modules/lamejs/lame.all.js');
        if (!existsSync(bundle)) continue;
        try {
            // 包内 src/js 各文件靠浏览器全局互引（CommonJS 下 `MPEGMode is not defined`），
            // `lame.all.js` 才是自包含工厂：`function lamejs(){…} lamejs();` ⇒ 取返回值。
            const factory = new Function(`${readFileSync(bundle, 'utf8')}\nreturn lamejs;`);
            _lamejs = factory();
            return _lamejs;
        } catch {
            /* 沙箱/权限读不到 ⇒ 继续找下一目录 */
        }
    }
    return null;
}

/** 探测 CLI 可执行路径：先 PATH 内裸名，再显式 Homebrew 默认路径（IDE 精简 PATH 下漏检兜底）。 */
function findCli(name, versionArgs = ['--version']) {
    const probe = spawnSync(name, versionArgs, { encoding: 'utf8' });
    if (probe.status === 0) return name;
    const extras = ['/opt/homebrew/bin/' + name, '/usr/local/bin/' + name];
    for (const p of extras) {
        if (existsSync(p)) {
            const r = spawnSync(p, versionArgs, { encoding: 'utf8' });
            if (r.status === 0) return p;
        }
    }
    return null;
}

/** 导出供 `audio-asmr-assets.test.ts` 机验 MP3 帧魔数。 */
export { encodeMp3 };

async function encodeMp3(samples, kbps, wavPath, mp3Path, sr = SR) {
    const lamePath = findCli('lame');
    if (lamePath) {
        const cli = spawnSync(lamePath, ['-m', 'm', '-b', String(kbps), '-q', '2', wavPath, mp3Path], { encoding: 'utf8' });
        if (cli.status === 0 && existsSync(mp3Path) && statSync(mp3Path).size > 0) return { enc: 'lame-cli' };
    }
    const L = await loadLamejs();
    if (!L) throw new Error('lame CLI 与 lamejs 均不可用 ⇒ 无法编码 MP3（brew install lame 或 npm i lamejs 到 temp/tools-lamejs）');
    const enc = new L.Mp3Encoder(1, sr, kbps);
    const chunks = [];
    const BLOCK = 1152;
    for (let i = 0; i < samples.length; i += BLOCK) {
        const buf = enc.encodeBuffer(samples.subarray(i, i + BLOCK));
        if (buf.length > 0) chunks.push(Buffer.from(buf));
    }
    const end = enc.flush();
    if (end.length > 0) chunks.push(Buffer.from(end));
    writeFileSync(mp3Path, Buffer.concat(chunks));
    return { enc: 'lamejs' };
}

/* ─────────────────────────── 主流程 ─────────────────────────── */

const kb = (b) => +(b / 1024).toFixed(1);

async function runOnce(kbps) {
    mkdirSync(AUDITION_DIR, { recursive: true });
    const rows = [];
    const assets = {};
    const durations = {};
    const sizes = {};
    const audit = {};
    // [WXG-T-1195] dspplus 方案预载拟音纹理样本（rawTrackToPcm 同管线：静音裁剪+归一+capMs 钳位）。
    const foleyTex = {};
    let foleyLoaded = 0;
    if (SCHEME === 'dspplus') {
        const texIds = [...new Set(Object.values(FOLEY_LAYERS).map((l) => l.tex))];
        for (const texId of texIds) {
            const pcm = await rawTrackToPcm(texId, 1500);
            if (pcm) {
                foleyTex[texId] = Float64Array.from(pcm.samples, (v) => v / 32768);
                foleyLoaded++;
            }
        }
    }
    const foleyTotal = new Set(Object.values(FOLEY_LAYERS).map((l) => l.tex)).size;
    // [WXG-T-1195b] 采样乐器预载：`inst/<inst>/` 有单音样本 ⇒ 对应旋律类 clip 走真采样渲染。
    const instSamples = SCHEME === 'dspplus' ? await loadInstSamples() : {};
    let instClips = 0;
    const instNotes = Object.fromEntries(Object.entries(instSamples).map(([k, v]) => [k, v.length]));
    for (const c of SFX_TABLE) {
        // [WXG-T-1198 · 方案 A] 素材轨（云端/实录真采样）：**保留全长**（钳位 ASSET_CAP_MS 仅兜底），
        // 采样率降 22.05kHz 守 PCM 预算；DSP 配方轨（试听/回落）仍 SR=44100 + ux-spec §5 capMs。
        const raw = await rawTrackToPcm(c.id, ASSET_CAP_MS, RAW_DIR, ASSET_SR, AUDITION_DIR, RAW_LOWPASS);
        const foleyLayer = !raw && FOLEY_LAYERS[c.id] && foleyTex[FOLEY_LAYERS[c.id].tex]
            ? { tex: foleyTex[FOLEY_LAYERS[c.id].tex], onsets: FOLEY_LAYERS[c.id].onsets, gain: FOLEY_LAYERS[c.id].gain }
            : null;
        const instLayer = !raw && INST_LAYERS[c.id] && instSamples[INST_LAYERS[c.id].inst] ? INST_LAYERS[c.id] : null;
        let samples;
        let ms;
        if (instLayer) {
            ({ samples, ms } = renderInstClip(c, instSamples[instLayer.inst], instLayer));
            instClips++;
        } else {
            ({ samples, ms } = raw ?? renderClip(c, SR, foleyLayer));
            // [WXG-T-1195] dspplus 方案位：仅 base DSP 轨追加后处理（实录 raw 轨保持原样——实录不改良）。
            if (!raw && SCHEME === 'dspplus') samples = applyDspPlus(samples, SR);
        }
        const cap = raw ? ASSET_CAP_MS : c.capMs;
        const over = ms > cap;
        const wavPath = join(AUDITION_DIR, c.id + '.wav');
        const mp3Path = join(AUDITION_DIR, c.id + '.mp3');
        writeFileSync(wavPath, wavOf(samples, raw ? ASSET_SR : SR));
        const { enc } = await encodeMp3(samples, kbps, wavPath, mp3Path, raw ? ASSET_SR : SR);
        const base64 = readFileSync(mp3Path).toString('base64');
        const bytes = statSync(mp3Path).size;
        assets[c.id] = `data:audio/mpeg;base64,${base64}`;
        durations[c.id] = ms;
        sizes[c.id] = kb(base64.length);
        // [WXG-T-1198] 截伤 audit：peak/rms 供机验 S9 门（防「烧入近静音/被截短」再漏检）。
        let peak = 0;
        let sumSq = 0;
        for (let i = 0; i < samples.length; i++) {
            const v = samples[i] / 32768;
            const a = v < 0 ? -v : v;
            if (a > peak) peak = a;
            sumSq += v * v;
        }
        audit[c.id] = {
            srcMs: raw ? raw.srcMs : ms,
            outMs: ms,
            peak: +peak.toFixed(4),
            rms: +Math.sqrt(sumSq / samples.length).toFixed(4),
            sr: raw ? ASSET_SR : SR,
            kbps,
        };
        rows.push({ id: c.id, desc: c.desc, ms, 上限ms: cap, mp3KB: kb(bytes), b64KB: kb(base64.length), pcmKB: kb(Math.ceil((ms / 1000) * (raw ? ASSET_SR : SR)) * 2), 轨: raw ? 'raw' : instLayer ? 'inst' : 'dsp', 编码器: enc, 状态: over ? '⚠ 超上限' : 'ok' });
        rmSync(wavPath, { force: true });
    }
    return { rows, assets, durations, sizes, audit, foleyLoaded, foleyTotal, instClips, instNotes };
}

// 仅 CLI 直跑时执行主流程（`audio-asmr-assets.test.ts` import 本文件取纯函数，⛔ 不触发副作用）。
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
const { rows, assets, durations, sizes, audit, foleyLoaded, foleyTotal, instClips, instNotes } = await runOnce(KBPS);
console.table(rows);

let totalB64 = kb(Object.values(assets).reduce((a, s) => a + s.length, 0));
const rawCount = rows.filter((r) => r.轨 === 'raw').length;
console.log(`实录轨使用 = ${rawCount}/${SFX_TABLE.length} 条（其余回落 base DSP）${rawCount === 0 ? ' ｜ ⚠ sfx-raw/ 无素材 ⇒ 本产物与 base 完全相同（U1 档将「点亮但听感不变」）' : ''}`);
if (SCHEME === 'dspplus') console.log(`拟音层叠 = ${foleyLoaded}/${foleyTotal} 纹理样本已载入（覆盖 ${Object.keys(FOLEY_LAYERS).length} 条旋律类 clip）${foleyLoaded < foleyTotal ? ' ｜ ⚠ 缺料 clip 回落纯 DSP' : ''}`);
if (SCHEME === 'dspplus') {
    const notes = Object.entries(instNotes).map(([k, v]) => `${k} ${v} 音`).join(' / ') || '无';
    console.log(`采样乐器 = ${instClips}/${Object.keys(INST_LAYERS).length} 条旋律类 clip（样本：${notes}）${instClips === 0 ? ' ｜ ⚠ sfx-raw/inst/ 无样本 ⇒ 仍走 DSP+ 拟音层叠' : ''}`);
}
// [WXG-T-1198 · 方案 A] PCM 口径改真实值：素材轨 mono 16bit @ AUDIO_SFX_ASSET_SR = 2B/样本。
const totalPcm = Object.entries(durations).reduce((a, [id, ms]) => {
    const sr = audit[id]?.sr ?? SR;
    return a + Math.ceil((ms / 1000) * sr) * 2;
}, 0);
console.log(`base64 总量（进 JS 源码，主包按此计）= ${totalB64} KB ｜ 预算 ${B64_BUDGET_KB} KB ｜ 估算解码 PCM = ${kb(totalPcm)} KB ｜ 预算 ${kb(1_258_291)} KB`);
// [WXG-T-1198 / WXG-T-1293] 降级链 96→64→48→32→24（22.05kHz 全长 29 条素材 24kbps 进 120KB base64 门）。
for (const next of [64, 48, 32, 24]) {
    if (totalB64 <= B64_BUDGET_KB) break;
    if (KBPS <= next) break;
    console.log(`⚠ base64 超预算 ⇒ 自动降 ${KBPS}→${next} kbps 重编`);
    const retry = await runOnce(next);
    Object.assign(assets, retry.assets);
    Object.assign(durations, retry.durations);
    Object.assign(sizes, retry.sizes);
    Object.assign(audit, retry.audit);
    rows.length = 0;
    rows.push(...retry.rows);
    KBPS = next;
    totalB64 = kb(Object.values(assets).reduce((a, s) => a + s.length, 0)); // [WXG-T-1290] 按重试结果重算，防 stale 值导致无效重编
    console.table(retry.rows);
}

if (!flag('--dry') && !flag('--no-assets')) {
    mkdirSync(dirname(OUT_JS), { recursive: true });
    const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    writeFileSync(OUT_JS, [
        '/* 自动生成，请勿手改 —— 改配方请改 my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs 后重跑。',
        ' *',
        ' * ⚠ 为什么是 .ts 而不是 .js：本仓 harness 的 tsconfig 只收 TS 源文件，framework:sync 也只镜像',
        ' * .ts 进 Cocos 产物 —— 放 assets/ 下的 .js 永远不会被编译，等于「有文件但放不出」。',
        ` * 生成时间：${stamp} UTC ｜ 工具：ElevenLabs 云端素材（全长，截伤门见 asset-audit.json）+ lame ${KBPS}kbps mono @${ASSET_SR}Hz（[WXG-T-1198] 方案 A：素材全长 + 22.05kHz 降采样守 PCM 预算；DSP 回退配方仍 44100Hz）`,
        ' * 语义依据：games/beads/design/audio/audio-spec.md §4.3 配方表 + §4.1 素材轨烧入口径（ux-spec §5 capMs 只约束合成回退轨，不钳素材全长）',
        ' * 消费者：audio-voices.ts 的 withAssets() 把本表按 clip id 挂到 AudioVoice.asset，',
        ' *   后端（SynthAudioBackend）在 unlock 时解码一次；命中即优先于 notes 合成，',
        ' *   解码失败或 runtime 无 decodeAudioData ⇒ 自动回退合成（不静音）。weapp 侧解码能力属 `[R]` 真机待验。',
        ' *   规格与接线状态见 audio-spec §4.1（v1.52 改判）与 my-skills/wxgame-audio-gen/SKILL.md。',
        ' */',
        'export const AUDIO_ASSETS: Readonly<Record<string, string>> = {',
        ...Object.entries(assets).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`),
        '};',
        '',
        '/** 供设置面板/调试用：每条 base64 的字符长度（KB）——主包按此计。 */',
        `export const AUDIO_ASSET_SIZES: Readonly<Record<string, number>> = ${JSON.stringify(sizes)};`,
        '',
        '/** 每条送入 MP3 编码器前的精确 PCM 时长（ms）——`AUDIO_SFX_PCM_BUDGET_BYTES` 守卫与 ux-spec §5 上限对账用。 */',
        `export const AUDIO_ASSET_DURATIONS_MS: Readonly<Record<string, number>> = ${JSON.stringify(durations)};`,
        '',
    ].join('\n'));
    console.log(`已写入 ${OUT_JS}（${kb(statSync(OUT_JS).size)} KB）`);
    // [WXG-T-1198] 截伤 audit sidecar（机验 S9 门数据源；不入包，仅测试读）。
    const auditPath = join(RAW_DIR, 'asset-audit.json');
    writeFileSync(auditPath, JSON.stringify({ generatedAt: stamp, assetSr: ASSET_SR, kbps: KBPS, clips: audit }, null, 2) + '\n');
    console.log(`已写入 ${auditPath}（截伤机验数据源）`);
}
}
