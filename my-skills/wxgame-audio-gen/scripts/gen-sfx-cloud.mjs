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
/** 生成常量（当时 MCP 调用口径，WXG-T-1198 固化）：模型 / prompt_influence / 输出格式。 */
const GEN_PARAMS = {
  model: 'eleven_text_to_sound_v2',
  promptInfluence: 0.3,
  outputFormat: 'mp3_44100_128',
};
const MODEL = arg('--model', PROVIDER === 'eleven' ? GEN_PARAMS.model : 'stable-audio-2.5');
const OUT_DIR = resolve(arg('--out-dir', 'games/beads/audio/sfx-raw'));
const FORMAT = arg('--format', 'mp3');
const FORCE = flag('--force');
const KEY = (PROVIDER === 'eleven'
  ? (process.env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_API_KEY ?? '')
  : (process.env.STABILITY_API_KEY ?? env.STABILITY_API_KEY ?? '')).trim();
const keyName = PROVIDER === 'eleven' ? 'ELEVENLABS_API_KEY' : 'STABILITY_API_KEY';

/**
 * 每条 clip 的**实际生成规格**（WXG-T-1198 固化）：prompt = 当时 ElevenLabs MCP `text_to_sound_effects`
 * 实际调用用的提示词（⚠ 与最早单源稿有 9 条措辞差——当时为把返回文件按名映射回 clip id 而错开首词，
 * 已验收音色与这批措辞绑定，⛔ 不要「规范化」改写回旧稿）；seconds = 当时请求的 duration_seconds
 * （锚 = 入库素材实测时长）。两条教训已吸收：
 *   ① `sfx_denied` 首版「very light airy tap, soft and quiet」生成近静音（peak 0.0003）⇒ 现行版为
 *      重生成口径（clearly audible）——**提示词禁纯 quiet 描述**；
 *   ② `sfx_urgent_beat` 首版 2s 太长（解码 PCM 超预算）⇒ 现行 0.6s。
 * 重新生成：`node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --all --force`（逐条调 API，
 * 直接落 `sfx-raw/<id>.mp3`，不再依赖首词错开映射）。
 */
export const PROMPTS = {
  sfx_place: { prompt: 'warm wooden bead pressing down into a snug wooden board socket with a single clean crisp click and gentle muted wooden thud, tactile button-like snap fit, cozy craft ASMR, clearly audible, dry close studio recording, no reverb, no music', seconds: 0.5 },
  sfx_select: { prompt: 'light wooden tap with a tiny upward pitch blip, soft, single hit, no music', seconds: 0.5 },
  sfx_reject: { prompt: 'gentle low wooden knock, dull and non-threatening, single hit, no music', seconds: 0.7 },
  sfx_denied: { prompt: 'a single soft airy fabric tap, gentle quiet puff sound, clearly audible, dry close recording, no music', seconds: 0.8 },
  sfx_dissolve: { prompt: 'soft sandy noise sweep, short gentle whoosh, no music', seconds: 1 },
  sfx_powerup: { prompt: 'soft celesta chime in G major, warm long tail, single note, no music', seconds: 1 },
  sfx_combo_t1: { prompt: 'two ascending marimba notes, soft, short, no music', seconds: 1 },
  sfx_combo_t2: { prompt: 'quick ascending marimba notes, three, soft, short, no music', seconds: 0.8 },
  sfx_combo_t3: { prompt: 'marimba chord, warm, soft, short, no music', seconds: 1 },
  sfx_combo_break: { prompt: 'descending marimba note, single, soft, short, no music', seconds: 0.8 },
  sfx_urgent_beat: { prompt: 'heartbeat lub-dub, soft low double thump, gentle, non-threatening, no music', seconds: 0.6 },
  sfx_tray_full: { prompt: 'neutral soft wooden notification tap, two tiny notes, no music', seconds: 1.2 },
  sfx_stage: { prompt: 'cloth swish sweep, short and gentle, no music', seconds: 1.5 },
  sfx_star: { prompt: 'single bright soft chime, bell-like, short, no music', seconds: 1 },
  sfx_panel_in: { prompt: 'drawer sliding open, soft cloth swish, short, no music', seconds: 0.8 },
  sfx_panel_out: { prompt: 'sliding closed, soft cloth swish, short, no music', seconds: 0.6 },
  sfx_revive_ok: { prompt: 'glissando chime rising D5 to G5, warm, soft, short, no music', seconds: 1.2 },
  sfx_clear: { prompt: 'soft celesta arpeggio in G major, warm, short, no music', seconds: 2 },
  sfx_ui_tap: { prompt: 'very short soft wooden tap, tiny, no music', seconds: 0.5 },
  sfx_iron_steam: { prompt: 'gentle steam hiss from an iron, soft, short, no music', seconds: 1.5 },
  sfx_color_complete: { prompt: 'arpeggio in G major 9, warm marimba, soft, short, no music', seconds: 1.5 },
  sfx_timeup: { prompt: 'three descending marimba notes D5 B4 G4, soft, short, no music', seconds: 1.2 },
  sfx_tray_land: { prompt: 'warm wooden bead dropping into a walnut wood compartment tray, crisp short clack click, clearly audible, dry close recording, no music', seconds: 0.5 },
  sfx_powerup_iron: { prompt: 'warm copper iron pressing gently onto wooden craft beads, soft brief steam whoosh followed by a tiny warm chime in G major, clearly audible, dry close recording, no music', seconds: 0.8 },
  sfx_powerup_sieve: { prompt: 'small woven bamboo sieve shaking craft beads softly, crisp rattling beads settling into wood tray, clearly audible, dry close recording, no music', seconds: 0.8 },
  sfx_powerup_brush: { prompt: 'soft straw bristle craft brush sweeping smoothly across wooden bead board ending with a gentle warm sparkle chime, clearly audible, dry close recording, no music', seconds: 0.8 },
  sfx_combo_fever: { prompt: 'energetic ascending four-note warm wooden marimba arpeggio building into a radiant golden celesta and sparkling wind chime flourish in G major, joyful game combo fever power-up burst, crisp attack, rich warm resonance, clearly audible, dry close studio recording, no background music', seconds: 1.2 },
  sfx_time_bonus: { prompt: 'bright sparkling ascending two-note celesta bell chime ding-ding in G major rising from D5 to G5, joyful rewarding extra time gained mobile game UI pickup sound, clean musical chime resonance, clearly audible, dry close studio recording, no background music', seconds: 0.9 },
  sfx_new_best: { prompt: 'satisfying crisp wooden stamp impact followed immediately by a joyous triumphant four-note ascending glockenspiel and warm marimba victory fanfare in G major ending on a bright sparkling chord, new high score celebration game sound effect, clearly audible, dry close studio recording, no background music', seconds: 1.5 },
  sfx_powerup_hourglass: { prompt: 'warm wooden and glass hourglass gently turning over, soft warm glass chime, gentle sand pouring, ending with a warm soft bell chime in G major, cozy handmade craft game power-up sound, warm mid-range tone, clearly audible, dry close studio recording, no hiss, no harsh high frequency, no sci-fi hum, no background music', seconds: 0.9 },
  sfx_hourglass_thaw: { prompt: 'clean warm two-note celesta bell chime ding-ding in G major rising from D5 to G5, warm mid-range wooden celesta tone, prominent and clearly audible at moderate loud studio level, cheerful gentle thaw reminder sound for a cozy handmade craft mobile game, dry close studio recording, no background music, no high-pitched metallic ringing, no high octave glass bell', seconds: 0.5 },
  sfx_apprentice_rankup: { prompt: 'warm wooden wind chime small major chord, gentle marimba and soft wind bell arpeggio in G major, cozy handmade craft game apprentice graduation rank up celebration, positive confirmation, clearly audible, dry close recording, no background music', seconds: 0.75 },
  sfx_reward_claim: { prompt: 'warm joyful reward pickup chime, gentle ascending two-note celesta and soft wooden coin clink in G major, cozy handmade craft mobile game daily reward claim and unlock confirmation, bright yet gentle, clearly audible, dry close studio recording, no background music', seconds: 0.65 },
  sfx_stamp_seal: { prompt: 'satisfying warm wooden wax seal stamp press thud followed by a crisp tiny ceramic click, cozy craft workshop stamp mark confirmation sound, tactile mid-range tone, clearly audible, dry close studio recording, no background music', seconds: 0.55 },
  sfx_cat_chirp: { prompt: 'cute soft gentle kitten chirp meow purr vocalization, short cozy pet greeting sound, warm friendly and quiet, clearly audible, dry close recording, no harsh high pitch, no background music', seconds: 0.5 },
};

const ids = flag('--all')
  ? SFX_TABLE.map((c) => c.id)
  : arg('--id', '').split(',').map((s) => s.trim()).filter(Boolean);

function plan(id) {
  const c = SFX_TABLE.find((x) => x.id === id);
  if (!c) throw new Error(`未知 id：${id}（可选：${SFX_TABLE.map((x) => x.id).join(', ')}）`);
  const spec = PROMPTS[id];
  if (!spec) throw new Error(`id 无提示词：${id}`);
  // [WXG-T-1198] seconds = 表内固化值（= 当时已验收素材的请求时长），不再由 capMs 推导——
  // 素材轨已全长保留（capMs 只约束合成回退轨），且云端时长语义 = 素材自然长度。
  // Stable Audio 最短 1s：短条目向上钳（ElevenLabs 不钳，表值即请求值）。
  return {
    id,
    prompt: spec.prompt,
    seconds: PROVIDER === 'eleven' ? spec.seconds : Math.max(1, spec.seconds),
    capMs: c.capMs,
    out: resolve(OUT_DIR, `${id}.${FORMAT}`),
  };
}

async function generate(p) {
  if (!PROMPTS[p.id]) throw new Error(`id 无提示词：${p.id}`);
  if (PROVIDER === 'eleven') {
    const res = await fetch(`https://api.elevenlabs.io/v1/sound-generation?output_format=${GEN_PARAMS.outputFormat}`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: p.prompt,
        duration_seconds: p.seconds,
        prompt_influence: GEN_PARAMS.promptInfluence,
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
    id: c.id, capMs: c.capMs, seconds: PROMPTS[c.id]?.seconds, out: resolve(OUT_DIR, `${c.id}.${FORMAT}`), prompt: PROMPTS[c.id]?.prompt,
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
