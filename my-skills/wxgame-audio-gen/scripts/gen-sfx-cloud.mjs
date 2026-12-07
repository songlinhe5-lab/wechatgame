#!/usr/bin/env node
/**
 * gen-sfx-cloud.mjs — 调 **ElevenLabs Sound Effects**（默认）或 **Stable Audio 2.5** 生成音效素材，
 * 落到 `games/<game>/audio/sfx-raw/<id>.mp3`，再由 `gen-sfx.mjs` 裁剪/归一/编码进 `audioAssets.ts`。
 *
 * 端点（官方文档 + 2026-12-07 实测）：
 *   ElevenLabs: POST https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128
 *     Header: xi-api-key: $ELEVENLABS_API_KEY
 *     Body  : { text, duration_seconds(0.5–30), prompt_influence(0–1), model_id(eleven_text_to_sound_v2|v3), loop? }
 *     返回  : 音频字节；响应头带 character-cost
 *   Stable Audio: POST https://api.stability.ai/v2beta/audio/stable-audio-2/text-to-audio
 *     Header: authorization: Bearer $STABILITY_API_KEY ，accept: audio/*
 *     Body  : multipart/form-data —— prompt / duration(1–190 s) / model / output_format(mp3|wav)
 *     返回  : 音频字节；8 credits/次（2.5）
 *
 * 为什么先落 raw：现有 `gen-sfx.mjs` 已实现「raw 存在即优先」的裁剪（-45dB 静音裁剪 + RMS 归一 +
 * capMs 钳位 + 12ms 淡出）与 base64 打包。云端只产素材，不重复实现这条已验证的链路。
 *
 * USAGE
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --check
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --print-prompts       # 零计费，导出全部提示词
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --dry --all           # 只打印将发的请求
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --all                 # 全量生成（计费）
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --id sfx_place,sfx_star
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --all --provider stableaudio
 *   node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs                            # 收尾：打包进 audioAssets.ts
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { SFX_TABLE } from './gen-sfx.mjs';

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const arg = (f, d) => {
  const i = argv.indexOf(f);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

function dotenv(p) {
  try {
    const out = {};
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return out;
  } catch {
    return {};
  }
}
const env = dotenv(resolve(process.cwd(), '.env.local'));

const PROVIDER = arg('--provider', 'eleven');
const MODEL = arg('--model', PROVIDER === 'eleven' ? 'eleven_text_to_sound_v2' : 'stable-audio-2.5');
const OUT_DIR = resolve(arg('--out-dir', 'games/beads/audio/sfx-raw'));
const FORMAT = arg('--format', 'mp3');
const FORCE = flag('--force');
const KEY = (PROVIDER === 'eleven'
  ? (process.env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_API_KEY ?? '')
  : (process.env.STABILITY_API_KEY ?? env.STABILITY_API_KEY ?? '')).trim();
const keyName = PROVIDER === 'eleven' ? 'ELEVENLABS_API_KEY' : 'STABILITY_API_KEY';

/** 每条 clip 的英文提示词（网页版可直接贴；与 SFX_TABLE 的 id 一一对应）。 */
export const PROMPTS = {
  sfx_place: 'soft warm wooden bead dropping onto a wooden tray, single short click, mellow, no music',
  sfx_select: 'light wooden tap with a tiny upward pitch blip, soft, single hit, no music',
  sfx_reject: 'gentle low wooden knock, dull and non-threatening, single hit, no music',
  sfx_denied: 'very light airy tap, soft and quiet, single hit, no music',
  sfx_dissolve: 'soft sandy noise sweep, short gentle whoosh, no music',
  sfx_powerup: 'soft celesta chime in G major, warm long tail, single note, no music',
  sfx_combo_t1: 'two ascending marimba notes, soft, short, no music',
  sfx_combo_t2: 'three quick ascending marimba notes, soft, short, no music',
  sfx_combo_t3: 'warm marimba chord, soft, short, no music',
  sfx_combo_break: 'single descending marimba note, soft, short, no music',
  sfx_urgent_beat: 'soft low heartbeat lub-dub, gentle, non-threatening, no music',
  sfx_tray_full: 'neutral soft wooden notification tap, two tiny notes, no music',
  sfx_stage: 'soft cloth swish sweep, short and gentle, no music',
  sfx_star: 'single bright soft chime, bell-like, short, no music',
  sfx_panel_in: 'soft drawer sliding open, cloth swish, short, no music',
  sfx_panel_out: 'soft drawer sliding closed, cloth swish, short, no music',
  sfx_revive_ok: 'warm glissando chime rising D5 to G5, soft, short, no music',
  sfx_clear: 'soft celesta arpeggio in G major, warm, short, no music',
  sfx_ui_tap: 'very short soft wooden tap, tiny, no music',
  sfx_iron_steam: 'gentle steam hiss from an iron, soft, short, no music',
  sfx_color_complete: 'warm marimba arpeggio in G major 9, soft, short, no music',
  sfx_timeup: 'three descending marimba notes D5 B4 G4, soft, short, no music',
};

const ids = flag('--all')
  ? SFX_TABLE.map((c) => c.id)
  : arg('--id', '').split(',').map((s) => s.trim()).filter(Boolean);

function secondsFor(capMs) {
  // ElevenLabs 最短 0.5 s；Stable Audio 最短 1 s。多给 0.2 s 余量，交给 gen-sfx.mjs 按 capMs 裁。
  return PROVIDER === 'eleven'
    ? Math.min(2, Math.max(0.5, +(capMs / 1000 + 0.2).toFixed(2)))
    : Math.max(1, Math.ceil(capMs / 1000));
}

function plan(id) {
  const c = SFX_TABLE.find((x) => x.id === id);
  if (!c) throw new Error(`未知 id：${id}（可选：${SFX_TABLE.map((x) => x.id).join(', ')}）`);
  return {
    id,
    prompt: PROMPTS[id],
    seconds: secondsFor(c.capMs),
    capMs: c.capMs,
    out: resolve(OUT_DIR, `${id}.${FORMAT}`),
  };
}

async function generate(p) {
  if (!PROMPTS[p.id]) throw new Error(`id 无提示词：${p.id}`);
  if (PROVIDER === 'eleven') {
    const res = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: p.prompt,
        duration_seconds: p.seconds,
        prompt_influence: 0.3,
        model_id: MODEL,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} · ${(await res.text()).slice(0, 300)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  const form = new FormData();
  form.set('prompt', p.prompt);
  form.set('duration', String(p.seconds));
  form.set('model', MODEL);
  form.set('output_format', FORMAT);
  const res = await fetch('https://api.stability.ai/v2beta/audio/stable-audio-2/text-to-audio', {
    method: 'POST',
    headers: { authorization: `Bearer ${KEY}`, accept: 'audio/*' },
    body: form,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} · ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

function manual(p, err) {
  return JSON.stringify({
    id: p.id, error: err, prompt: p.prompt,
    out: p.out, format: FORMAT, seconds: p.seconds,
    place: '存成上面 out 的路径后跑 node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs（会按 capMs 裁剪并打包）',
    manual: PROVIDER === 'eleven'
      ? 'https://elevenlabs.io/app/sound-effects → Text to Sound Effects，贴 prompt，下载 mp3'
      : 'https://stableaudio.com/workspace-next/apps/generate?mode=music → 贴 prompt，duration 填 seconds，下载 mp3',
  }, null, 2);
}

if (flag('--print-prompts')) {
  console.log(SFX_TABLE.map((c) => JSON.stringify({
    id: c.id, capMs: c.capMs, out: resolve(OUT_DIR, `${c.id}.${FORMAT}`), prompt: PROMPTS[c.id],
  })).join('\n'));
  process.exit(0);
}

if (flag('--check')) {
  console.log(JSON.stringify({
    provider: PROVIDER, model: MODEL,
    key: KEY ? `已读到：${KEY.slice(0, 3)}…${KEY.length} 位` : `未读到 ⇒ 在仓库根 .env.local 写 ${keyName}=…`,
    outDir: OUT_DIR, format: FORMAT, ids: ids.length ? ids : '（未指定，用 --id 或 --all）',
    billable: false,
  }, null, 2));
  process.exit(KEY ? 0 : 2);
}

if (!['mp3', 'wav'].includes(FORMAT)) {
  console.error('--format 只支持 mp3 | wav');
  process.exit(2);
}
if (PROVIDER === 'eleven' && FORMAT !== 'mp3') {
  console.error('ElevenLabs Sound Effects 只输出 mp3 ⇒ --format mp3');
  process.exit(2);
}

const plans = ids.map(plan);
if (!plans.length) {
  console.error('给 --id a,b 或 --all；先看计划用 --dry，零计费导出提示词用 --print-prompts');
  process.exit(2);
}

if (flag('--dry')) {
  console.log(JSON.stringify({ provider: PROVIDER, model: MODEL, count: plans.length, plans }, null, 2));
  process.exit(0);
}
if (!KEY) {
  console.error(JSON.stringify({ error: `缺 ${keyName}（.env.local 或环境变量）`, plans }, null, 2));
  process.exit(2);
}

mkdirSync(OUT_DIR, { recursive: true });
const failed = [];
for (const p of plans) {
  if (existsSync(p.out) && !FORCE) {
    console.log(`⏭ 已存在（--force 覆盖）：${p.out}`);
    continue;
  }
  try {
    const buf = await generate(p);
    writeFileSync(p.out, buf);
    console.log(`✅ ${p.id} ${(buf.length / 1024).toFixed(1)} KB → ${p.out}`);
  } catch (e) {
    failed.push(p.id);
    console.error(manual(p, String(e.message || e)));
  }
}
console.log(`\n完成 ${plans.length - failed.length}/${plans.length}${failed.length ? ` · 失败：${failed.join(', ')}` : ''}`);
if (failed.length) process.exit(1);
