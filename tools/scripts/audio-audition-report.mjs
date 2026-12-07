#!/usr/bin/env node
/**
 * [WXG-T-1194 · Q4-A] 22 条 SFX 声学体检报告（零外部依赖，Node ≥18）。
 *
 * 用法：`node tools/scripts/audio-audition-report.mjs`（仓库根目录执行）。
 *
 * 数据源（单一真源，不复制数值）：
 *  · DSP 波形 = `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 的 `renderClip()`（与 `audioAssets.ts`
 *    同一确定性管线，无 Math.random）；
 *  · `voice.gain` / `bus` = `games/beads/src/config/audio-voices.ts`（正则解析，增益表达式按
 *    `AUDIO_BUS_GAIN_BGM/SFX/UI` = 0.30/0.42/0.28 求值）；
 *  · `capMs` / 描述 = `gen-sfx.mjs SFX_TABLE`。
 *
 * 输出：逐条 时长 / Peak / RMS(原始) / 有效 RMS(×voice.gain) / 与 BGM(−22.3 dBFS 实测档) 的 dB 差 /
 * 250–2000Hz 占比 / >2.5kHz 占比 / >4kHz 占比，并校验 spec §3.4 硬门槛（越线 exit 1）。
 * BGM 参考值 −22.3 dBFS = 2026-12-07 真机响度校准实测档（spec.md §3.4），非本脚本复测。
 */
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GEN_SFX = join(ROOT, 'my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs');
const VOICES_TS = join(ROOT, 'games/beads/src/config/audio-voices.ts');
const TUNING_TS = join(ROOT, 'games/beads/src/config/tuning/audio.ts');

const { SFX_TABLE, renderClip } = await import(GEN_SFX);
const SR = 44100; // gen-sfx.mjs 默认采样率（`--sr` 缺省档），不导出故本地定档

// ── 真源解析：tuning/audio.ts 常量 + audio-voices.ts 逐条 {bus, gain} ─────────────
const tuningSrc = readFileSync(TUNING_TS, 'utf8');
const busGain = {};
for (const m of tuningSrc.matchAll(/export const (AUDIO_BUS_GAIN_\w+)\s*=\s*([\d.]+)/g)) {
  busGain[m[1]] = Number(m[2]);
}
for (const [k, v] of Object.entries({ AUDIO_BUS_GAIN_BGM: 0.3, AUDIO_BUS_GAIN_SFX: 0.42, AUDIO_BUS_GAIN_UI: 0.28 })) {
  if (busGain[k] !== v) fail(`tuning/audio.ts 三总线漂移：${k}=${busGain[k]} ≠ 冻结值 ${v}`);
}

const voicesSrc = readFileSync(VOICES_TS, 'utf8');
// 解析 `[AUDIO_CLIP_XXX]: { bus: 'x', ... gain: <expr>, ... }` 块（到首个顶格 `},` 或 `  },`）。
const voiceBlocks = new Map(); // AUDIO_CLIP_XXX → { bus, gainExpr }
for (const m of voicesSrc.matchAll(/\[(AUDIO_CLIP_\w+)\]:\s*\{([\s\S]*?)\n  \},/g)) {
  const body = m[2];
  const bus = body.match(/bus:\s*'(\w+)'/)?.[1] ?? 'sfx';
  const gainExpr = body.match(/gain:\s*([^\n,]+)/)?.[1]?.trim();
  if (gainExpr) voiceBlocks.set(m[1], { bus, gainExpr });
}
// AUDIO_CLIP_XXX → clip id 字符串（正本 = tuning 常量）。
const clipConsts = new Map();
for (const m of tuningSrc.matchAll(/export const (AUDIO_CLIP_\w+)\s*=\s*'([\w]+)'/g)) {
  clipConsts.set(m[1], m[2]);
}
function evalGain(expr) {
  const js = expr
    .replace(/AUDIO_BUS_GAIN_BGM/g, busGain.AUDIO_BUS_GAIN_BGM)
    .replace(/AUDIO_BUS_GAIN_SFX/g, busGain.AUDIO_BUS_GAIN_SFX)
    .replace(/AUDIO_BUS_GAIN_UI/g, busGain.AUDIO_BUS_GAIN_UI);
  return Function(`"use strict"; return (${js});`)();
}

// spec §3.3/§3.4 四阶响度分层（标签面；层级不变式由 audio-dispatch.test.ts 机验）。
const TIER = {
  sfx_ui_tap: 'L1', sfx_denied: 'L1', sfx_select: 'L1', sfx_panel_in: 'L1', sfx_panel_out: 'L1',
  sfx_place: 'L2',
  sfx_reject: 'L3', sfx_urgent_beat: 'L3', sfx_timeup: 'L3', sfx_tray_full: 'L3', sfx_combo_break: 'L3',
  sfx_color_complete: 'L4', sfx_powerup: 'L4', sfx_clear: 'L4', sfx_revive_ok: 'L4',
  sfx_iron_steam: 'L4', sfx_star: 'L4', sfx_combo_t1: 'L4', sfx_combo_t2: 'L4', sfx_combo_t3: 'L4',
  sfx_stage: 'L4', sfx_dissolve: 'L4',
};
// spec §3.4 硬门槛集合。
const CORE_RITUAL = new Set(['sfx_place', 'sfx_select', 'sfx_ui_tap', 'sfx_powerup', 'sfx_star', 'sfx_clear', 'sfx_color_complete', 'sfx_timeup']);
const REMINDER = new Set(['sfx_reject', 'sfx_urgent_beat', 'sfx_timeup']);
const BGM_DBFS = -22.3;
const BGM_AMP = 10 ** (BGM_DBFS / 20);

// ── 频谱：radix-2 FFT + Hann 窗，全信号分窗累加频带能量（确定性，零依赖） ──────────
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
      }
    }
  }
}
function bandRatios(samples) {
  const N = 4096;
  const hop = N; // 不重叠分窗，逐窗累加（时长 ≤1s 音量足够）
  let eTotal = 0, eMid = 0, eHi25 = 0, eHi4 = 0, eLo250 = 0;
  for (let off = 0; off < samples.length; off += hop) { // 末窗零填充覆盖整条信号（短 clip 不丢窗）
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    const n = Math.min(N, samples.length - off);
    for (let i = 0; i < n; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)); // Hann
      re[i] = samples[off + i] * w;
    }
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const f = (k * SR) / N;
      const e = re[k] * re[k] + im[k] * im[k];
      eTotal += e;
      if (f >= 250 && f <= 2000) eMid += e;
      else if (f < 250) eLo250 += e;
      if (f > 2500) eHi25 += e;
      if (f > 4000) eHi4 += e;
    }
  }
  return { mid: eMid / eTotal, hi25: eHi25 / eTotal, hi4: eHi4 / eTotal, lo250: eLo250 / eTotal };
}

function fail(msg) {
  console.error(`⛔ FAIL: ${msg}`);
  process.exitCode = 1;
}

// ── 主表 ────────────────────────────────────────────────────────────────────────
const rows = [];
const violations = [];
for (const spec of SFX_TABLE) {
  const { samples: pcm, ms } = renderClip(spec, SR); // Int16Array（渲染管线已归一至峰值 29000/32767）
  const samples = new Float64Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 32768; // → dBFS 域
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / samples.length);
  // voiceBlocks 键 = AUDIO_CLIP_XXX 常量名 → 用 clipConsts 反查 clip id
  let bus = 'sfx';
  let gain = 1;
  for (const [constName, v] of voiceBlocks) {
    if (clipConsts.get(constName) === spec.id) {
      bus = v.bus;
      gain = evalGain(v.gainExpr);
      break;
    }
  }
  const effRms = rms * gain;
  const dB = 20 * Math.log10(Math.max(effRms, 1e-9) / BGM_AMP);
  const bands = bandRatios(samples);

  const tier = TIER[spec.id] ?? '?';
  rows.push({ id: spec.id, bus, tier, ms, capMs: spec.capMs, peak, rms, gain, effRms, dB, ...bands });

  if (ms > spec.capMs) violations.push(`${spec.id}: ${ms}ms > capMs ${spec.capMs}ms`);
  if (bus !== 'music' && bands.hi4 > (CORE_RITUAL.has(spec.id) ? 0.05 : 0.08)) {
    violations.push(`${spec.id}: >4kHz 占比 ${(bands.hi4 * 100).toFixed(1)}% 超线`);
  }
  if (CORE_RITUAL.has(spec.id) && bands.hi25 > 0.18) {
    violations.push(`${spec.id}: >2.5kHz 占比 ${(bands.hi25 * 100).toFixed(1)}% > 18%`);
  }
  if (REMINDER.has(spec.id) && bands.mid < 0.65) {
    violations.push(`${spec.id}: 250–2000Hz 占比 ${(bands.mid * 100).toFixed(1)}% < 65%（K-250）`);
  }
}

const pad = (s, n) => String(s).padEnd(n);
console.log('═'.repeat(148));
console.log(`[WXG-T-1194 · Q4-A] 22 条 SFX 声学体检 · SR=${SR} · BGM 参考 = ${BGM_DBFS} dBFS（2026-12-07 实测档）· 三总线 ${busGain.AUDIO_BUS_GAIN_BGM}/${busGain.AUDIO_BUS_GAIN_SFX}/${busGain.AUDIO_BUS_GAIN_UI}`);
console.log('═'.repeat(148));
console.log(
  `${pad('clip', 20)}${pad('bus', 6)}${pad('档', 4)}${pad('ms/cap', 11)}${pad('Peak', 8)}${pad('RMS原始', 9)}${pad('gain', 7)}${pad('有效RMS', 9)}${pad('ΔdB vs BGM', 12)}${pad('250-2k%', 9)}${pad('>2.5k%', 8)}${pad('>4k%', 7)}`,
);
for (const r of rows) {
  console.log(
    `${pad(r.id, 20)}${pad(r.bus, 6)}${pad(r.tier, 4)}${pad(`${r.ms}/${r.capMs}`, 11)}${pad(r.peak.toFixed(3), 8)}${pad(r.rms.toFixed(4), 9)}${pad(r.gain.toFixed(3), 7)}${pad(r.effRms.toFixed(4), 9)}${pad((r.dB >= 0 ? '+' : '') + r.dB.toFixed(1), 12)}${pad((r.mid * 100).toFixed(1), 9)}${pad((r.hi25 * 100).toFixed(1), 8)}${pad((r.hi4 * 100).toFixed(1), 7)}`,
  );
}
console.log('─'.repeat(148));
console.log(`合计 ${rows.length} 条 SFX（AUDIO_CLIP_TOTAL = 25 = 22 SFX + 3 BGM [WXG-T-1201]，clip 计数机验归 audio-asmr-assets.test.ts）。`);
console.log('预算守卫：base64 ≤120KB / PCM ≤1.2MB 由 `gen-sfx.mjs --dry` 与 audio-asmr-assets.test.ts 机验，本脚本不复测。');
if (violations.length) {
  for (const v of violations) fail(v);
  console.error(`⛔ ${violations.length} 条越线 ⇒ exit 1`);
  process.exit(1);
}
console.log('✅ PASS — spec §3.4 全部声学硬门槛达标（时长 ≤capMs、>4kHz ≤8%/核心 ≤5%、核心 >2.5kHz ≤18%、提醒音 250–2000Hz ≥65%）。');
