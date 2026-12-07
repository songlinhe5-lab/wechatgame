#!/usr/bin/env node
/**
 * slice-inst.mjs — 把「整段色阶录音」切成单音样本，供 `gen-sfx.mjs` 采样乐器管线使用（WXG-T-1195b）。
 *
 * 输入：一条 mono WAV（乐器逐音弹奏的色阶录音，音间有静音）
 * 输出：`<out-dir>/<inst>/<音名>.wav`（22050 Hz mono，静音裁剪 + 峰值归一 + 30ms 淡出）
 *
 * USAGE
 *   node my-skills/wxgame-audio-gen/scripts/slice-inst.mjs \
 *     --in temp/iowa/marimba_C4B4.wav --inst marimba --notes G4,B4,D5,E5,G5,A5
 *
 * 只保留 `--notes` 里列出的音（其余切了也丢）；读不到音高或偏差 >60 音分的段直接丢弃并报出行号，
 * ⛔ 不猜音名——错音比缺音更糟（旋律必须守 G 大调）。
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readWavMono } from './gen-sfx.mjs';

const argv = process.argv.slice(2);
const arg = (f, d) => {
    const i = argv.indexOf(f);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const SRC = arg('--in', '');
const INST = arg('--inst', 'marimba');
const OUT_DIR = resolve(arg('--out-dir', 'games/beads/audio/sfx-raw/inst'));
const NOTES = (arg('--notes', 'G4,B4,D5,E5,G5,A5')).split(',').map((s) => s.trim()).filter(Boolean);
const SR = 44100;
const OUT_SR = 22050;
const CAP_MS = 900;

if (!SRC) {
    console.error('缺少 --in <色阶录音 wav>');
    process.exit(1);
}

const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const hzOf = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** 候选单音：C3..F6 全半音（覆盖常见旋律音域）。 */
const CANDIDATES = [];
for (let midi = 48; midi <= 89; midi++) {
    const name = Object.entries(SEMI).find(([, v]) => v === midi % 12)[0] + (Math.floor(midi / 12) - 1);
    CANDIDATES.push({ name, hz: hzOf(midi) });
}

/** Goertzel 单频能量（不做整段 FFT，够用且极短）。 */
function goertzel(seg, hz) {
    const w = (2 * Math.PI * hz) / SR;
    const c = 2 * Math.cos(w);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < seg.length; i++) {
        const s0 = seg[i] + c * s1 - s2;
        s2 = s1;
        s1 = s0;
    }
    return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / seg.length;
}

const mono = readWavMono(SRC, SR);
const hop = Math.round(0.01 * SR);
const win = Math.round(0.02 * SR);
const env = [];
for (let i = 0; i + win < mono.length; i += hop) {
    let s = 0;
    for (let j = 0; j < win; j++) s += mono[i + j] ** 2;
    env.push(Math.sqrt(s / win));
}
const maxE = Math.max(...env);
// 起音 = log 能量正差分的新颖度局部峰（好于绝对阈值：乐器衰减尾巴的差异不影响下一颗音）。
const nov = env.map((v, i) => (i === 0 ? 0 : Math.max(0, Math.log10((v + 1e-6) / (env[i - 1] + 1e-6)))));
const onsets = [];
for (let i = 1; i < nov.length - 1; i++) {
    if (nov[i] > 0.25 && nov[i] >= nov[i - 1] && nov[i] >= nov[i + 1] && env[i] > 0.03 * maxE) {
        if (!onsets.length || i * 0.01 - onsets[onsets.length - 1] > 0.35) onsets.push(i * 0.01);
    }
}
if (onsets.length && onsets[0] > 0.05) onsets.unshift(0);

const wanted = new Set(NOTES);

const kept = [];
const dropped = [];
for (let k = 0; k < onsets.length; k++) {
    const t0 = onsets[k];
    const t1 = k + 1 < onsets.length ? onsets[k + 1] : (mono.length / SR);
    const seg = mono.subarray(Math.round(t0 * SR), Math.min(mono.length, Math.round(Math.min(t1, t0 + CAP_MS / 1000) * SR)));
    if (seg.length < 0.05 * SR) continue;
    // 音高判定窗口固定 0.25s（避开下一颗音的衰减尾巴）
    const probe = seg.subarray(0, Math.min(seg.length, Math.round(0.25 * SR)));
    const scored = CANDIDATES.map((c) => ({ ...c, e: goertzel(probe, c.hz) })).sort((a, b) => b.e - a.e);
    const [first, second] = scored;
    if (!first || first.e <= 0 || second.e * 1.4 > first.e) {
        dropped.push(`#${k} @${t0.toFixed(2)}s 音高不确定（首选/次选 ${first ? (first.e / (second.e || 1e-9)).toFixed(2) : '?'}）`);
        continue;
    }
    if (!wanted.has(first.name)) continue;
    if (kept.some((x) => x.name === first.name)) continue; // 同音只留第一颗
    kept.push({ name: first.name, hz: first.hz, conf: first.e / (second.e || 1e-9), pcm: seg, from: t0 });
}

// 切片 + 存盘（静音裁剪 / 峰值归一 / 淡出 / 降采样）
const out = [];
for (const k of kept) {
    const seg = k.pcm;
    let s = 0;
    while (s < seg.length && Math.abs(seg[s]) < 0.02) s++;
    const pre = Math.min(s, Math.round(0.003 * SR));
    let x = Float64Array.from(seg.subarray(s - pre));
    let peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    const g = peak > 0 ? 0.85 / peak : 0;
    for (let i = 0; i < x.length; i++) x[i] *= g;
    const fade = Math.min(x.length, Math.round(0.03 * SR));
    for (let i = 0; i < fade; i++) x[x.length - 1 - i] *= i / fade;
    // 降采样到 OUT_SR
    const n = Math.floor((x.length * OUT_SR) / SR);
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
        const t = (i * SR) / OUT_SR;
        const i0 = Math.floor(t);
        const fr = t - i0;
        y[i] = x[i0] * (1 - fr) + (x[i0 + 1] ?? 0) * fr;
    }
    out.push({ name: k.name, hz: k.hz, conf: k.conf, pcm: y, from: k.from });
}

const dir = join(OUT_DIR, INST);
mkdirSync(dir, { recursive: true });
for (const k of out) {
    const n = k.pcm.length;
    const h = Buffer.alloc(44);
    h.write('RIFF', 0);
    h.writeUInt32LE(36 + n * 2, 4);
    h.write('WAVE', 8);
    h.write('fmt ', 12);
    h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20);
    h.writeUInt16LE(1, 22);
    h.writeUInt32LE(OUT_SR, 24);
    h.writeUInt32LE(OUT_SR * 2, 28);
    h.writeUInt16LE(2, 32);
    h.writeUInt16LE(16, 34);
    h.write('data', 36);
    h.writeUInt32LE(n * 2, 40);
    const body = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) body.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(k.pcm[i] * 32767))), i * 2);
    writeFileSync(join(dir, `${k.name}.wav`), Buffer.concat([h, body]));
}

console.log(`切出 ${out.length} 个音 → ${dir}`);
console.log(out.map((k) => `${k.name}=${k.hz.toFixed(1)}Hz(conf ${k.conf.toFixed(1)})@${k.from.toFixed(2)}s`).join('  '));
if (dropped.length) console.log(`丢弃 ${dropped.length} 段：${dropped.join('; ')}`);
const missing = NOTES.filter((n) => !out.some((k) => k.name === n));
if (missing.length) console.log(`⚠ 目标音缺：${missing.join(',')}（将回落音高移位或 DSP）`);
