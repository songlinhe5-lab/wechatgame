#!/usr/bin/env node
/**
 * audit-bgm-loop.mjs — BGM 候选循环接缝量化审计（[WXG-T-1200]）。
 *
 * 量什么（正本 = production/specs/beads-bgm-remake/spec.md §5）：
 *   ① 实际时长（三首须同长，spec §2 恒等式）；
 *   ② 循环点跳变比 = |末样本 − 首样本| ÷ 全曲平均逐样本差（porch 64k 先例 0.3×；
 *      目标 ≤1.0×，>1.0× = 接缝有可闻跳变风险）；
 *   ③ 首尾 12ms 淡化检查（末 12ms 能量应 ≈0，构造生效）；
 *   ④ RMS / 峰值响度（垫底定位：BGM 须显著低于 SFX 有效峰值 ≈0.55）；
 *   ⑤ 谱质心（中频旋律友好度，小喇叭口径 K-250 同源）。
 *
 * USAGE
 *   node my-skills/wxgame-audio-gen/scripts/audit-bgm-loop.mjs temp/bgm-remake/bgm_menu.mp3 [more.mp3 ...]
 *   node my-skills/wxgame-audio-gen/scripts/audit-bgm-loop.mjs --json   # 机读输出
 *
 * 依赖：ffmpeg（解码 mp3 → wav）；纯 JS 读 PCM 计算（零 npm 依赖）。
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json');
const files = args.filter((a) => !a.startsWith('--'));
if (!files.length) {
  console.error('用法：audit-bgm-loop.mjs [--json] <mp3...>');
  process.exit(2);
}

const SR = 44100;

function decodeMono(path) {
  const ff = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (ff.status !== 0) throw new Error('ffmpeg 不可用（解码 mp3 需要）');
  const dir = mkdtempSync(join(tmpdir(), 'bgm-audit-'));
  const wav = join(dir, 'a.wav');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', wav], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg 解码失败：${(r.stderr || '').slice(-200)}`);
  const buf = readFileSync(wav);
  rmSync(dir, { recursive: true, force: true });
  // 找 data chunk
  let off = 12, dataOff = 0, dataLen = 0;
  while (off < buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4), sz = buf.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(sz, buf.length - dataOff); break; }
    off += 8 + sz + (sz % 2);
  }
  if (!dataOff) throw new Error('wav 无 data chunk');
  const n = Math.floor(dataLen / 2);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = buf.readInt16LE(dataOff + i * 2) / 32768;
  return x;
}

function audit(path) {
  const x = decodeMono(path);
  const n = x.length;
  const dur = +(n / SR).toFixed(3);
  let peak = 0, sumSq = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    sumSq += x[i] * x[i];
  }
  const rms = Math.sqrt(sumSq / n);
  // 循环点跳变比（porch 口径）：|x[n-1] − x[0]| ÷ 平均逐样本差
  let absDiffSum = 0;
  for (let i = 1; i < n; i++) absDiffSum += Math.abs(x[i] - x[i - 1]);
  const meanDiff = absDiffSum / (n - 1);
  const jump = meanDiff > 0 ? Math.abs(x[n - 1] - x[0]) / meanDiff : Infinity;
  // 淡化检查：末 12ms 与首 12ms 能量
  const f12 = Math.round(0.012 * SR);
  const tailRms = Math.sqrt(x.slice(n - f12).reduce((s, v) => s + v * v, 0) / f12);
  const headRms = Math.sqrt(x.slice(0, f12).reduce((s, v) => s + v * v, 0) / f12);
  // 谱质心（radix-2 FFT，4 段 8192 点均匀取样；简化口径足够比较用）
  const N = 8192;
  let eSum = 0, eCent = 0;
  for (let seg = 0; seg < 4; seg++) {
    const off = Math.floor(((seg + 0.5) * n) / 4) - N / 2;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const v = (off + i >= 0 && off + i < n ? x[off + i] : 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
      re[i] = v;
    }
    for (let len = 2; len <= N; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      for (let i = 0; i < N; i += len) {
        for (let k = 0; k < len / 2; k++) {
          const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
          const ur = re[i + k], ui = im[i + k];
          const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
          const vi = im[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        }
      }
    }
    for (let k = 1; k < N / 2; k++) {
      const e = re[k] * re[k] + im[k] * im[k];
      eSum += e;
      eCent += e * ((k * SR) / N);
    }
  }
  const centroid = eSum > 0 ? eCent / eSum : 0;
  const db = (v) => (20 * Math.log10(Math.max(v, 1e-9))).toFixed(1);
  return {
    file: basename(path),
    durSec: dur,
    jumpRatio: +jump.toFixed(2),
    tail12msRmsDb: +db(tailRms),
    head12msRmsDb: +db(headRms),
    peakDbfs: +db(peak),
    rmsDbfs: +db(rms),
    centroidHz: Math.round(centroid),
    verdict: {
      同长: dur >= 59.9 && dur <= 60.1 ? '✅ ≈60s' : `⚠ ${dur}s（三首须同长）`,
      接缝: jump <= 1.0 ? '✅ ≤1.0×' : `⚠ ${jump.toFixed(2)}× >1.0×（可闻跳变风险，需定裁/重生成）`,
      淡出: tailRms < 0.12 ? '✅ 末 12ms 衰减（porch 基线 −21dB 同量级）' : `⚠ tail ${db(tailRms)}dBFS 偏响`,
      垫底: rms < 0.25 ? '✅ RMS 低于 SFX 峰值口径' : `⚠ rms ${db(rms)}dBFS 偏响`,
    },
  };
}

const results = files.map((f) => {
  try { return audit(f); } catch (e) { return { file: basename(f), error: String(e.message || e) }; }
});
if (JSON_OUT) console.log(JSON.stringify(results, null, 2));
else {
  for (const r of results) {
    if (r.error) { console.log(`${r.file}: ⛔ ${r.error}`); continue; }
    console.log(
      `${r.file.padEnd(18)} dur=${r.durSec}s 跳变=${r.jumpRatio}× tail=${r.tail12msRmsDb}dB ` +
      `peak=${r.peakDbfs}dBFS rms=${r.rmsDbfs}dBFS 质心=${r.centroidHz}Hz`,
    );
    for (const [k, v] of Object.entries(r.verdict)) console.log(`   ${k}: ${v}`);
  }
}
