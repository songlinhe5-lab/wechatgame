#!/usr/bin/env node
/**
 * compare-schemes.mjs — 试听产物客观对比（WXG-T-1195）：给若干 `gen-sfx.mjs --clips-dir` 目录，
 * 逐条算 时长 / 峰值 / >4kHz 能量占比 / 250–2000Hz 占比 / 频谱质心，输出 Markdown 表。
 *
 * USAGE
 *   node my-skills/wxgame-audio-gen/scripts/compare-schemes.mjs \
 *     --dirs temp/sfx-clips,temp/sfx-clips-dspplus,temp/sfx-clips-eleven,temp/sfx-clips-u1
 *
 * mp3 用系统 `afconvert` 解成 mono WAV 再读；缺 afconvert / ffmpeg 时提示改用 wav 目录。
 * 能量比例用 Goertzel 扫 100–8000Hz（步进 50Hz），与 `audio-asmr-assets.test.ts` 的 S8 口径同量级。
 */

import { readFileSync, readdirSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve, basename } from 'node:path';
import { readWavMono } from './gen-sfx.mjs';

const argv = process.argv.slice(2);
const arg = (f, d) => {
    const i = argv.indexOf(f);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const DIRS = arg('--dirs', 'temp/sfx-clips,temp/sfx-clips-dspplus,temp/sfx-clips-u1')
    .split(',')
    .map((s) => resolve(s.trim()))
    .filter((d) => existsSync(d));
const TMP = resolve('temp/.compare-wav');
mkdirSync(TMP, { recursive: true });

const SR = 44100;

function loadMono(dir, id) {
    const mp3 = join(dir, `${id}.mp3`);
    const wav = join(dir, `${id}.wav`);
    if (existsSync(wav)) return readWavMono(wav, SR);
    if (!existsSync(mp3)) return null;
    const out = join(TMP, `${basename(dir)}-${id}.wav`);
    const r = spawnSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${SR}`, '-c', '1', mp3, out], { encoding: 'utf8' });
    if (r.status !== 0 || !existsSync(out)) return null;
    const x = readWavMono(out, SR);
    rmSync(out, { force: true });
    return x;
}

/** 逐频点 Goertzel 幅度谱（100–8000Hz / 50Hz 步进）。 */
function spectrum(x) {
    const bins = [];
    for (let f = 100; f <= 8000; f += 50) {
        const w = (2 * Math.PI * f) / SR;
        const c = 2 * Math.cos(w);
        let s1 = 0;
        let s2 = 0;
        for (let i = 0; i < x.length; i++) {
            const s0 = x[i] + c * s1 - s2;
            s2 = s1;
            s1 = s0;
        }
        bins.push({ f, m: Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / x.length });
    }
    return bins;
}

const ids = readdirSync(DIRS[0])
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => f.replace(/\.mp3$/, ''))
    .sort();

const rows = [];
for (const id of ids) {
    const row = { id };
    for (const dir of DIRS) {
        const x = loadMono(dir, id);
        if (!x || !x.length) {
            row[basename(dir)] = '—';
            continue;
        }
        let peak = 0;
        for (const v of x) peak = Math.max(peak, Math.abs(v));
        const bins = spectrum(x);
        let total = 0;
        let hi = 0;
        let mid = 0;
        let wsum = 0;
        for (const b of bins) {
            total += b.m;
            if (b.f > 4000) hi += b.m;
            if (b.f >= 250 && b.f <= 2000) mid += b.m;
            wsum += b.f * b.m;
        }
        const ms = +((x.length / SR) * 1000).toFixed(0);
        row[basename(dir)] = `${ms}ms peak${peak.toFixed(2)} >4k ${((hi / (total || 1)) * 100).toFixed(1)}% · 250-2k ${((mid / (total || 1)) * 100).toFixed(1)}% · 质心 ${(wsum / (total || 1)).toFixed(0)}Hz`;
    }
    rows.push(row);
}

const cols = ['id', ...DIRS.map((d) => basename(d))];
console.log('| ' + cols.join(' | ') + ' |');
console.log('|' + cols.map(() => '---').join('|') + '|');
for (const r of rows) console.log('| ' + cols.map((c) => r[c] ?? '').join(' | ') + ' |');
