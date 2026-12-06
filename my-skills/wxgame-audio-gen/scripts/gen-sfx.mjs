#!/usr/bin/env node
/**
 * gen-sfx.mjs — beads 22 条 SFX 的 **ASMR 物理建模离线 DSP 合成**（WXG-T-1165 · TODO-AV-02）。
 *
 * 取代旧版 jsfxr 单振荡器路线（8-bit 电子感）：纯 Node 确定性浮点渲染
 * （Modal Synthesis 非谐波分音 + RBJ 二阶 Biquad LP/BP/HP + 微早反射 + 包络塑形），
 * 目标质感 = 拼豆 ABS 塑料珠（1.8–3.8 kHz 硬瞬态 + 260 Hz 木托盘温润共振）。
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

import { writeFileSync, readFileSync, mkdirSync, statSync, rmSync, existsSync } from 'node:fs';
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
const OUT_JS = resolve(arg('--out', 'games/beads/src/config/audioAssets.ts'));
const AUDITION_DIR = resolve(arg('--clips-dir', 'temp/sfx-clips'));
const RAW_DIR = resolve(arg('--raw-dir', 'games/beads/audio/sfx-raw'));

/** 预算守卫（与 `tuning/audio.ts` 的 `AUDIO_SFX_BASE64_BUDGET_KB` 同值；超预算自动降 64）。 */
const B64_BUDGET_KB = 120;

/* ───────────────────────── 22 条音效配方表 ─────────────────────────
 * `capMs` = ux-spec §5 硬上限（转录进 audio-dispatch DURATION_CAP_MS）；
 * `targetMs` = 设计时长（渲染长度，恒 ≤ capMs ⇒ 时长判据结构性成立）。
 */
export const SFX_TABLE = [
    { id: 'sfx_place', capMs: 120, targetMs: 110, desc: 'ABS 珠「咔-嗒」双瞬态落座' },
    { id: 'sfx_select', capMs: 100, targetMs: 92, desc: '轻拨塑料珠「啵」+短上滑' },
    { id: 'sfx_reject', capMs: 200, targetMs: 185, desc: '柔和低木闷「咚」' },
    { id: 'sfx_denied', capMs: 120, targetMs: 105, desc: '极轻空气感「哒」' },
    { id: 'sfx_dissolve', capMs: 200, targetMs: 190, desc: '「沙」噪声扫频（道具溶解）' },
    { id: 'sfx_powerup', capMs: 400, targetMs: 380, desc: '钟琴「叮」长尾' },
    { id: 'sfx_combo_t1', capMs: 200, targetMs: 190, desc: '上行双音（马林巴）' },
    { id: 'sfx_combo_t2', capMs: 150, targetMs: 140, desc: '三连上行（马林巴）' },
    { id: 'sfx_combo_t3', capMs: 350, targetMs: 340, desc: '和弦铺满（马林巴）' },
    { id: 'sfx_combo_break', capMs: 150, targetMs: 140, desc: '下行单音' },
    { id: 'sfx_urgent_beat', capMs: 1000, targetMs: 235, desc: '心跳 lub-dub（1Hz 周期）' },
    { id: 'sfx_tray_full', capMs: 500, targetMs: 480, desc: '轻提示（中性不威胁）' },
    { id: 'sfx_stage', capMs: 500, targetMs: 490, desc: '「唰」两段镜像' },
    { id: 'sfx_star', capMs: 150, targetMs: 145, desc: '逐星「叮」上行' },
    { id: 'sfx_panel_in', capMs: 200, targetMs: 190, desc: '抽屉「唰」入' },
    { id: 'sfx_panel_out', capMs: 150, targetMs: 140, desc: '抽屉「唰」出' },
    { id: 'sfx_revive_ok', capMs: 400, targetMs: 240, desc: '明亮上滑「叮」' },
    { id: 'sfx_clear', capMs: 800, targetMs: 780, desc: '揭纸「叮！」+ F 大调钟琴琶音' },
    { id: 'sfx_ui_tap', capMs: 40, targetMs: 36, desc: '极短点音' },
    { id: 'sfx_iron_steam', capMs: 750, targetMs: 745, desc: '助烫纸热烫「嘶——」（带通粉噪扫频）' },
    { id: 'sfx_color_complete', capMs: 400, targetMs: 395, desc: 'Fmaj9 温暖马林巴分解和弦' },
    { id: 'sfx_timeup', capMs: 400, targetMs: 380, desc: '中性「时间到」三音下行+尾音下坠（马林巴）' },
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
 * Modal strike：非谐波分音 + 指数衰减（ABS 塑料 / 木琴 / 钟琴靠 `partials` 区分）。
 * 默认分音 = 细棒弯曲模态 [1, 2.76, 5.40]（塑料珠硬瞬态）；马林巴 [1, 3.9, 9.2]；
 * 钟琴类 [1, 3.0, 5.2]。半毫秒起音斜坡防 click。
 */
function strike(buf, sr, t0Ms, f, tauMs, amp, mode, pGainsArg, pTauArg) {
    // 第 7 参双形态：`{ partials, pGains, pTau }` 配方对象（MARIMBA/GLOCK/ABS）或
    // 旧式数组 `partials`（第 8/9 参给 pGains/pTau）。缺省 = 细棒弯曲模态。
    const DEF_P = [1, 2.76, 5.40];
    const DEF_G = [1, 0.30, 0.12];
    const DEF_T = [1, 0.55, 0.30];
    const partials = Array.isArray(mode) ? mode : mode?.partials ?? DEF_P;
    const pGains = Array.isArray(mode) ? pGainsArg ?? DEF_G : mode?.pGains ?? DEF_G;
    const pTau = Array.isArray(mode) ? pTauArg ?? DEF_T : mode?.pTau ?? DEF_T;
    if (!Array.isArray(partials) || partials.length === 0) return; // 防御：⛔ 静默吞掉配方
    const t0 = Math.round((t0Ms / 1000) * sr);
    const atk = Math.max(1, Math.round((0.5 / 1000) * sr));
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

/** 正弦滑音（f0→f1 线性），指数衰减。 */
function glide(buf, sr, t0Ms, f0, f1, tauMs, amp) {
    const t0 = Math.round((t0Ms / 1000) * sr);
    const tp = (tauMs / 1000) * sr;
    const atk = Math.max(1, Math.round((0.4 / 1000) * sr));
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

/* ───────────────────────── 22 条渲染器 ───────────────────────── */

const MARIMBA = { partials: [1, 3.9, 9.2], pGains: [1, 0.28, 0.10], pTau: [1, 0.45, 0.25] };
const GLOCK = { partials: [1, 3.0, 5.2], pGains: [1, 0.35, 0.16], pTau: [1, 0.55, 0.35] };
const ABS = { partials: [1, 2.76, 5.4], pGains: [1, 0.34, 0.16], pTau: [1, 0.5, 0.3] };

const RECIPES = {
    sfx_place(buf, rng, sr) {
        // 「咔-嗒」：t=0 硬瞬态（1.8–3.8k 模态）+ t≈38ms 落座「嗒」+ 260Hz 木托盘微振。
        noiseBurst(buf, sr, rng, 0, 6, 0.30, { filter: { type: 'bandpass', f0: 3200, q: 1.1 }, attackMs: 0.3, releaseMs: 4 });
        strike(buf, sr, 0, 2100, 14, 0.34, ABS);
        strike(buf, sr, 0, 3400, 9, 0.20, ABS);
        noiseBurst(buf, sr, rng, 38, 8, 0.26, { filter: { type: 'bandpass', f0: 2400, q: 1.0 }, attackMs: 0.4, releaseMs: 6 });
        strike(buf, sr, 38, 1800, 18, 0.30, ABS);
        strike(buf, sr, 38, 260, 46, 0.22, { partials: [1, 2.4, 4.9], pGains: [1, 0.25, 0.08], pTau: [1, 0.5, 0.3] });
        runBiquad(buf, 'lowpass', 6800, null, 0.7, sr);
        earlyReflect(buf, sr, [[11, 0.07], [23, 0.035]]);
    },
    sfx_select(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 5, 0.20, { filter: { type: 'bandpass', f0: 3100, q: 1.2 }, attackMs: 0.3, releaseMs: 4 });
        strike(buf, sr, 0, 1900, 13, 0.30, ABS);
        glide(buf, sr, 2, 480, 640, 34, 0.34);
        runBiquad(buf, 'lowpass', 5200, null, 0.7, sr);
    },
    sfx_reject(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 8, 0.14, { filter: { type: 'lowpass', f0: 700, q: 0.7 }, attackMs: 1, releaseMs: 6 });
        strike(buf, sr, 0, 150, 92, 0.52, { partials: [1, 2.4, 4.9], pGains: [1, 0.30, 0.12], pTau: [1, 0.55, 0.32] });
        strike(buf, sr, 0, 296, 52, 0.20, { partials: [1, 2.7], pGains: [1, 0.2], pTau: [1, 0.5] });
        runBiquad(buf, 'lowpass', 950, null, 0.7, sr);
    },
    sfx_denied(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 6, 0.16, { filter: { type: 'bandpass', f0: 1400, f1: 900, q: 1.4 }, attackMs: 0.4, releaseMs: 5 });
        strike(buf, sr, 0, 330, 24, 0.16, { partials: [1, 2.6], pGains: [1, 0.18], pTau: [1, 0.5] });
        runBiquad(buf, 'lowpass', 2600, null, 0.7, sr);
    },
    sfx_dissolve(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 190, 0.34, { filter: { type: 'bandpass', f0: 2600, f1: 900, q: 0.8 }, attackMs: 8, releaseMs: 70 });
        runBiquad(buf, 'highpass', 500, null, 0.6, sr);
    },
    sfx_powerup(buf, rng, sr) {
        strike(buf, sr, 0, 1318.5, 300, 0.42, GLOCK);
        strike(buf, sr, 0, 2637, 150, 0.16, GLOCK);
        strike(buf, sr, 60, 1975.5, 120, 0.10, GLOCK);
        runBiquad(buf, 'highpass', 520, null, 0.6, sr);
        earlyReflect(buf, sr, [[14, 0.05]]);
    },
    sfx_combo_t1(buf, rng, sr) {
        strike(buf, sr, 0, 523.25, 95, 0.40, MARIMBA);
        strike(buf, sr, 95, 659.25, 95, 0.40, MARIMBA);
        runBiquad(buf, 'lowpass', 4200, null, 0.7, sr);
    },
    sfx_combo_t2(buf, rng, sr) {
        strike(buf, sr, 0, 523.25, 70, 0.38, MARIMBA);
        strike(buf, sr, 45, 659.25, 70, 0.38, MARIMBA);
        strike(buf, sr, 90, 783.99, 70, 0.38, MARIMBA);
        runBiquad(buf, 'lowpass', 4600, null, 0.7, sr);
    },
    sfx_combo_t3(buf, rng, sr) {
        strike(buf, sr, 0, 523.25, 250, 0.34, MARIMBA);
        strike(buf, sr, 0, 659.25, 220, 0.28, MARIMBA);
        strike(buf, sr, 0, 783.99, 190, 0.24, MARIMBA);
        strike(buf, sr, 30, 1046.5, 160, 0.18, MARIMBA);
        runBiquad(buf, 'lowpass', 5200, null, 0.7, sr);
    },
    sfx_combo_break(buf, rng, sr) {
        glide(buf, sr, 0, 440, 233, 95, 0.40);
        noiseBurst(buf, sr, rng, 0, 10, 0.08, { filter: { type: 'lowpass', f0: 1200, q: 0.7 }, attackMs: 1, releaseMs: 8 });
        runBiquad(buf, 'lowpass', 2400, null, 0.7, sr);
    },
    sfx_urgent_beat(buf, rng, sr) {
        // [WXG-T-1183] Q1=A 双层心跳：真机小喇叭辐射下限 ~180–250Hz（K-250），原低频层
        // 在小喇叭上不可闻 ⇒ lub-dub 保留但降增益（好设备加成）；新增高频敲击层
        // 330/300Hz + partial 2（660/600Hz ≥250Hz，A2 判据）保证小喇叭可闻；
        // lowpass 380→1200 放行敲击层。敲击增益 0.2 起步（spec §8 掩蔽风险预案）。
        strike(buf, sr, 0, 98, 62, 0.35, { partials: [1, 2.1], pGains: [1, 0.2], pTau: [1, 0.5] });
        strike(buf, sr, 140, 82, 80, 0.28, { partials: [1, 2.1], pGains: [1, 0.2], pTau: [1, 0.5] });
        strike(buf, sr, 0, 330, 38, 0.22, { partials: [1, 2], pGains: [1, 0.4], pTau: [1, 0.5] });
        strike(buf, sr, 140, 300, 38, 0.18, { partials: [1, 2], pGains: [1, 0.4], pTau: [1, 0.5] });
        runBiquad(buf, 'lowpass', 1200, null, 0.7, sr);
    },
    sfx_tray_full(buf, rng, sr) {
        strike(buf, sr, 0, 659.25, 200, 0.30, MARIMBA);
        strike(buf, sr, 220, 880, 240, 0.30, MARIMBA);
        runBiquad(buf, 'lowpass', 3600, null, 0.7, sr);
    },
    sfx_stage(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 250, 0.26, { filter: { type: 'bandpass', f0: 800, f1: 2200, q: 0.7 }, attackMs: 60, releaseMs: 40 });
        noiseBurst(buf, sr, rng, 250, 240, 0.26, { filter: { type: 'bandpass', f0: 2200, f1: 800, q: 0.7 }, attackMs: 40, releaseMs: 60 });
    },
    sfx_star(buf, rng, sr) {
        strike(buf, sr, 0, 1046.5, 115, 0.36, GLOCK);
        strike(buf, sr, 0, 1568, 70, 0.14, GLOCK);
        runBiquad(buf, 'highpass', 620, null, 0.6, sr);
    },
    sfx_panel_in(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 190, 0.20, { filter: { type: 'lowpass', f0: 600, f1: 1500, q: 0.7 }, attackMs: 25, releaseMs: 45 });
    },
    sfx_panel_out(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 140, 0.17, { filter: { type: 'lowpass', f0: 1500, f1: 600, q: 0.7 }, attackMs: 18, releaseMs: 55 });
    },
    sfx_revive_ok(buf, rng, sr) {
        glide(buf, sr, 0, 523.25, 1046.5, 170, 0.38);
        strike(buf, sr, 120, 1568, 90, 0.14, GLOCK);
        runBiquad(buf, 'highpass', 420, null, 0.6, sr);
    },
    sfx_clear(buf, rng, sr) {
        // 揭纸「叮！」泛音叠 + F 大调胜利钟琴琶音（523/659/784/1046 错峰 130ms）。
        strike(buf, sr, 0, 1568, 380, 0.34, GLOCK);
        strike(buf, sr, 0, 2093, 240, 0.16, GLOCK);
        strike(buf, sr, 0, 3136, 140, 0.08, GLOCK);
        // F 大调胜利琶音（F5/A5/C6/F6），与 sfx_color_complete（Fmaj9）调性一致（T-Fix-05②）。
        strike(buf, sr, 60, 698.46, 300, 0.30, GLOCK);
        strike(buf, sr, 190, 880, 300, 0.30, GLOCK);
        strike(buf, sr, 320, 1046.5, 300, 0.30, GLOCK);
        strike(buf, sr, 450, 1396.91, 320, 0.30, GLOCK);
        runBiquad(buf, 'lowpass', 7200, null, 0.7, sr);
        earlyReflect(buf, sr, [[12, 0.06], [26, 0.03]]);
    },
    sfx_ui_tap(buf, rng, sr) {
        noiseBurst(buf, sr, rng, 0, 4, 0.14, { filter: { type: 'bandpass', f0: 2800, q: 1.2 }, attackMs: 0.3, releaseMs: 3 });
        strike(buf, sr, 0, 880, 16, 0.26, { partials: [1, 2.7], pGains: [1, 0.2], pTau: [1, 0.4] });
        runBiquad(buf, 'lowpass', 5000, null, 0.7, sr);
    },
    sfx_iron_steam(buf, rng, sr) {
        // 45ms 软起音 + 带通粉噪 900→2600→1400 缓慢扫频 + 120ms 丝绒淡出。
        noiseBurst(buf, sr, rng, 0, 470, 0.30, { pink: true, filter: { type: 'bandpass', f0: 900, f1: 2600, q: 0.9 }, attackMs: 45, releaseMs: 30 });
        noiseBurst(buf, sr, rng, 470, 275, 0.26, { pink: true, filter: { type: 'bandpass', f0: 2600, f1: 1400, q: 0.9 }, attackMs: 20, releaseMs: 120 });
        runBiquad(buf, 'lowpass', 4800, null, 0.6, sr);
    },
    sfx_color_complete(buf, rng, sr) {
        // Fmaj9 = F5 698.46 / A5 880 / C6 1046.5 / G6 1567.98，马林巴分解 ~38ms 错峰。
        strike(buf, sr, 0, 698.46, 260, 0.34, MARIMBA);
        strike(buf, sr, 38, 880, 250, 0.32, MARIMBA);
        strike(buf, sr, 76, 1046.5, 240, 0.30, MARIMBA);
        strike(buf, sr, 114, 1567.98, 220, 0.26, MARIMBA);
        runBiquad(buf, 'lowpass', 5600, null, 0.7, sr);
        earlyReflect(buf, sr, [[16, 0.05]]);
    },
    sfx_timeup(buf, rng, sr) {
        // [WXG-T-1185] Q1=A 中性「时间到」下行音；听检返修两轮（用户 12-06）：
        // ①「没有可惜的效果」⇒ 双音 C6→E♭5 叹息音型；②「还是差」⇒ **三音下行 C6→E♭5→C5**
        // （三阶下行 = 收尾感）+ 末音叠 glide 下坠 −4%（523.25→502.3 = 「唉」的叹气尾）。
        // K-250：三基频 + MARIMBA 分音主能量全在 ≥250Hz 可闻带（C5=523Hz ✓ 小喇叭可闻）；
        // 下行轮廓与全部上行「叮」方向相反，与断连滑音（440→233 一滑）结构不同（三连击 vs 一滑）；
        // §5 否决线不动：末音 decay 170ms 仍无悲情长尾，不违支柱 1 / D7（中性边界音 ≠ 悲情音，spec §1）。
        strike(buf, sr, 0, 1046.5, 100, 0.38, MARIMBA);
        strike(buf, sr, 95, 622.25, 110, 0.34, MARIMBA);
        strike(buf, sr, 190, 523.25, 170, 0.30, MARIMBA);
        glide(buf, sr, 190, 523.25, 502.3, 170, 0.22); // 末音下坠弯（与 strike 基频干涉 = 叹气感）
        runBiquad(buf, 'lowpass', 4300, null, 0.7, sr);
    },
};

/* ───────────────────────── 渲染 → PCM ───────────────────────── */

/** 渲染单条 DSP 轨（导出供 `audio-asmr-assets.test.ts` 做确定性/上限机验）。 */
export function renderClip(spec, sr = SR) {
    const n = Math.round((spec.targetMs / 1000) * sr);
    const buf = new Float64Array(n);
    const rng = mulberry32(fnv1a(`wxg-asmr:${spec.id}`));
    RECIPES[spec.id](buf, rng, sr);
    tailFade(buf, sr, 12);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]));
    const scale = peak > 0 ? 29000 / peak : 0;
    const samples = new Int16Array(buf.length);
    for (let i = 0; i < buf.length; i++) samples[i] = Math.max(-32768, Math.min(32767, Math.round(buf[i] * scale)));
    return { samples, ms: +((samples.length / sr) * 1000).toFixed(1) };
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
export function rawTrackToPcm(id, capMs, rawDir = RAW_DIR, sr = SR, tmpDir = AUDITION_DIR) {
    const src = join(rawDir, `${id}.wav`);
    if (!existsSync(src)) return null;
    const ffmpegPath = findCli('ffmpeg', ['-version']);
    let mono;
    if (ffmpegPath) {
        const tmp = join(tmpDir, `${id}.raw.wav`);
        const r = spawnSync(ffmpegPath, ['-y', '-i', src, '-ac', '1', '-ar', String(sr),
            '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=-16:tp=-1.5', tmp], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`ffmpeg 覆写轨失败（${id}）：${r.stderr?.slice(-300)}`);
        mono = readWavMono(tmp, sr);
        rmSync(tmp, { force: true });
    } else {
        mono = readWavMono(src, sr);
    }
    const proc = ffmpegPath ? (() => {
        // ffmpeg 已做 loudnorm：仅补 capMs 硬钳位 + 12ms 淡出。
        const capN = Math.round((capMs / 1000) * sr);
        const x = mono.length > capN ? mono.subarray(0, capN) : Float64Array.from(mono);
        const fade = Math.min(x.length, Math.round(0.012 * sr));
        for (let i = 0; i < fade; i++) x[x.length - 1 - i] *= i / fade;
        return x;
    })() : jsRawProcess(mono, capMs, sr);
    const samples = new Int16Array(proc.length);
    for (let i = 0; i < proc.length; i++) samples[i] = Math.max(-32768, Math.min(32767, Math.round(proc[i] * 32767)));
    return { samples, ms: +((samples.length / sr) * 1000).toFixed(1) };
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

async function encodeMp3(samples, kbps, wavPath, mp3Path) {
    const lamePath = findCli('lame');
    if (lamePath) {
        const cli = spawnSync(lamePath, ['-m', 'm', '-b', String(kbps), '-q', '2', wavPath, mp3Path], { encoding: 'utf8' });
        if (cli.status === 0 && existsSync(mp3Path) && statSync(mp3Path).size > 0) return { enc: 'lame-cli' };
    }
    const L = await loadLamejs();
    if (!L) throw new Error('lame CLI 与 lamejs 均不可用 ⇒ 无法编码 MP3（brew install lame 或 npm i lamejs 到 temp/tools-lamejs）');
    const enc = new L.Mp3Encoder(1, SR, kbps);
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
    for (const c of SFX_TABLE) {
        const raw = rawTrackToPcm(c.id, c.capMs);
        const { samples, ms } = raw ?? renderClip(c);
        const over = ms > c.capMs;
        const wavPath = join(AUDITION_DIR, c.id + '.wav');
        const mp3Path = join(AUDITION_DIR, c.id + '.mp3');
        writeFileSync(wavPath, wavOf(samples));
        const { enc } = await encodeMp3(samples, kbps, wavPath, mp3Path);
        const base64 = readFileSync(mp3Path).toString('base64');
        const bytes = statSync(mp3Path).size;
        assets[c.id] = `data:audio/mpeg;base64,${base64}`;
        durations[c.id] = ms;
        sizes[c.id] = kb(base64.length);
        rows.push({ id: c.id, desc: c.desc, ms, 上限ms: c.capMs, mp3KB: kb(bytes), b64KB: kb(base64.length), pcmKB: kb(Math.ceil((ms / 1000) * SR) * 4), 轨: raw ? 'raw' : 'dsp', 编码器: enc, 状态: over ? '⚠ 超上限' : 'ok' });
        rmSync(wavPath, { force: true });
    }
    return { rows, assets, durations, sizes };
}

// 仅 CLI 直跑时执行主流程（`audio-asmr-assets.test.ts` import 本文件取纯函数，⛔ 不触发副作用）。
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
const { rows, assets, durations, sizes } = await runOnce(KBPS);
console.table(rows);

const totalB64 = kb(Object.values(assets).reduce((a, s) => a + s.length, 0));
const totalPcm = Object.values(durations).reduce((a, ms) => a + Math.ceil((ms / 1000) * SR) * 4, 0);
console.log(`base64 总量（进 JS 源码，主包按此计）= ${totalB64} KB ｜ 预算 ${B64_BUDGET_KB} KB ｜ 估算解码 PCM = ${kb(totalPcm)} KB ｜ 预算 ${kb(1_258_291)} KB`);
if (totalB64 > B64_BUDGET_KB && KBPS !== 64) {
    console.log(`⚠ 超预算 ⇒ 自动降 96→64 kbps 重编`);
    const retry = await runOnce(64);
    Object.assign(assets, retry.assets);
    Object.assign(durations, retry.durations);
    Object.assign(sizes, retry.sizes);
    KBPS = 64;
    console.table(retry.rows);
}

if (!flag('--dry')) {
    mkdirSync(dirname(OUT_JS), { recursive: true });
    const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    writeFileSync(OUT_JS, [
        '/* 自动生成，请勿手改 —— 改配方请改 my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs 后重跑。',
        ' *',
        ' * ⚠ 为什么是 .ts 而不是 .js：本仓 harness 的 tsconfig 只收 TS 源文件，framework:sync 也只镜像',
        ' * .ts 进 Cocos 产物 —— 放 assets/ 下的 .js 永远不会被编译，等于「有文件但放不出」。',
        ` * 生成时间：${stamp} UTC ｜ 工具：物理建模离线 DSP（Modal+Biquad+早反射，确定性 PRNG）+ lame ${KBPS}kbps mono @${SR}Hz`,
        ' * 语义依据：games/beads/design/audio/audio-spec.md §4.3 配方表 + ux-spec.md §5 时长上限（WXG-T-1165 TODO-AV-02 重制）',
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
}
}
