#!/usr/bin/env node
/**
 * gen-music.mjs — 调 **Stable Audio 2.5**（默认）或 **ElevenLabs Music** 生成 BGM，落盘并按包体口径转码。
 *
 * 端点（官方文档 + 2026-12-07 实测）：
 *   Stable Audio: POST https://api.stability.ai/v2beta/audio/stable-audio-2/text-to-audio
 *     Header: authorization: Bearer $STABILITY_API_KEY ，accept: audio/*
 *     Body  : multipart/form-data —— prompt / duration(1–190 s) / model(stable-audio-2.5|stable-audio-2) / output_format(mp3|wav)
 *     返回  : 音频字节；响应头带 seed / finish-reason。8 credits/次（2.5）
 *   ElevenLabs:  POST https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128
 *     Header: xi-api-key: $ELEVENLABS_API_KEY
 *     Body  : { prompt, music_length_ms(3000–600000), model_id(music_v2_5|music_v2|music_v1), force_instrumental }
 *     返回  : 音频字节；响应头带 song-id
 *
 * 凭证（⛔ 不打印、不落盘）：环境变量或仓库根 `.env.local`（已 gitignore）
 *   STABILITY_API_KEY=sk-xxx        # platform.stability.ai → API Keys
 *   ELEVENLABS_API_KEY=sk_xxx       # elevenlabs.io → Profile → API Keys
 *
 * USAGE
 *   node my-skills/wxgame-audio-gen/scripts/gen-music.mjs --check
 *   node my-skills/wxgame-audio-gen/scripts/gen-music.mjs \
 *     --prompt "Gentle handmade bead-craft game background music, music box and soft electric piano, warm, no drums, no vocals, seamless loop" \
 *     --duration 60 --out games/beads/audio/bgm_porch.mp3
 *   --provider eleven 改用 ElevenLabs Music；--kbps 64 走 ffmpeg 转码（守 audio-spec §4.2 BGM ≤1536 KB）
 */

import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const arg = (f, d) => {
  const i = argv.indexOf(f);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

// 轻量读 .env.local（不引 dotenv；不打印值）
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

const PROVIDER = arg('--provider', 'stableaudio'); // stableaudio | eleven
const MODEL = arg('--model', PROVIDER === 'eleven' ? 'music_v2_5' : 'stable-audio-2.5');

/**
 * [WXG-T-1200] BGM 重制三首 preset（正本 = production/specs/beads-bgm-remake/spec.md v0.3）：
 * 曲 1 菜单主题曲 / 曲 2 简单+中等关 / 曲 3 难+超难关（用户 2026-12-07 改判：**按关卡难度映射**，
 * 替代 audio-spec §3.1b 的 rng 随机轮播—— Candy Crush「按关卡类型分曲」先例；接入批 T-1201
 * 回写 §3.1b）。全部 G 大调、60s 整、少 hook 垫底、主奏避开马林巴（防与 SFX combo/color_complete
 * 打架）、BPM 落消除类 80–110 区间、守「无鼓组驱动」负面清单（曲 3 张力 = 低音拨弦 ostinato +
 * 半音色彩，非鼓点非音量）。
 * 再生：`node gen-music.mjs --all-bgms`（ElevenLabs Music 单路线，计费）；单首 `--preset menu --force`。
 */
export const BGM_PRESETS = {
  menu: {
    name: 'bgm_menu',
    label: '曲1 菜单主题曲（C 糖果节拍）',
    prompt: 'Cheerful cozy welcome theme for a casual bead-craft puzzle game menu. Memorable playful melody led by glockenspiel, pizzicato strings bouncing underneath, soft brushed shaker keeping a light steady groove, gentle plucked bass. G major, 96 BPM, 4/4. Bright, bouncy and inviting like a candy shop doorbell, consistent energy from start to end, loop-ready ending that matches the opening. No drum kit, no vocals, no solo break, no fade out.',
    seconds: 60,
  },
  easy: {
    name: 'bgm_easy',
    label: '曲2 简单/中等关（A 手作工坊）',
    prompt: 'Soft unhurried background music for easy levels of a relaxing bead-craft puzzle game, stays gently behind the gameplay so the player can focus. Sparse delicate notes from a music box and celesta floating over warm fingerpicked acoustic guitar and a light string pad. G major, 84 BPM, 3/4 gentle waltz feel. Narrow dynamics, minimal melody, calm consistent energy, loop-ready ending that matches the opening. No drum kit, no vocals, no sudden changes, no fade out.',
    seconds: 60,
  },
  // [WXG-T-1212] 普通关 BGM 换代候选（用户 2026-12-08 令：参考手嶌葵《森林里的小餐馆》
  // （森の小さなレストラン，森山直太朗曲/兼松衆编）伴奏曲风——**只借曲风/拍感/配器气质，
  // ⛔ 不复刻原曲旋律**（版权红线）。调研锚点：6/8 摇曳拍、♩≈112.5、C 大调（Am 侧色彩）、
  // 童话治愈 + 微奇趣。规格门不变：60s / 44.1kHz / mono / 64kbps / 首尾 12ms 淡化 / 循环点量化。
  easy2: {
    name: 'bgm_easy_v2',
    label: '曲2v2 普通关（森林小餐馆·童话摇曳 6/8）',
    prompt: 'Dreamy storybook background music for easy levels of a cozy bead-craft puzzle game, gently swaying like a Japanese fairy-tale song about a tiny restaurant deep in the forest, stays softly behind the gameplay so the player can focus. Layered arrangement: a simple singable music box and celesta melody with lots of space and long notes, warm fingerpicked acoustic guitar and soft piano chords underneath, gentle pizzicato strings and a light upright bass pulse, occasional airy flute color and subtle glockenspiel sparkle. C major with wistful minor-side shading, 6/8 lilting sway, 108 BPM quarter notes (36 bars). Whimsical, tender and slightly quirky like a storybook illustration, narrow dynamics, consistent energy from start to end, loop-ready ending that matches the opening. No drum kit, no vocals, no solo break, no sudden changes, no fade out.',
    seconds: 60,
  },
  hard: {
    name: 'bgm_hard',
    label: '曲3 难/超难关（凝神推进）',
    prompt: 'Quietly-driving background music for difficult puzzle levels of a bead-craft game, focused calm concentration under pressure. Warm harp arpeggios and soft piano chords flowing over a gentle repeating low pizzicato bass ostinato, subtle chromatic chord colors adding quiet tension, steady creeping forward momentum. G major with occasional borrowed minor colors, 84 BPM, 4/4. Narrow dynamics, stays softly in the background, no dramatic build-ups, loop-ready ending that matches the opening. No drum kit, no vocals, no fade out.',
    seconds: 60,
  },
};

const BGMS_OUT_DIR = 'temp/bgm-remake'; // 候选未拍板不入库（SFX E1 同惯例：拍板后才落 audio/）

const PROMPT = arg('--prompt', '');
const DUR = Number(arg('--duration', '60'));
const FORMAT = arg('--format', 'mp3'); // mp3 | wav
const KBPS = parseInt(arg('--kbps', '64'), 10);
const FADE = Number(arg('--fade', '0.012'));
const OUT = resolve(arg('--out', 'temp/bgm_generated.mp3'));
const SEED = arg('--seed', '');
const FORCE = flag('--force');

const KEY = PROVIDER === 'eleven'
  ? (process.env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_API_KEY ?? '').trim()
  : (process.env.STABILITY_API_KEY ?? env.STABILITY_API_KEY ?? '').trim();

const LIMITS = PROVIDER === 'eleven' ? { min: 3, max: 600 } : { min: 1, max: 190 };
const keyName = PROVIDER === 'eleven' ? 'ELEVENLABS_API_KEY' : 'STABILITY_API_KEY';

function fallback(msg) {
  console.error(JSON.stringify({
    error: msg,
    provider: PROVIDER,
    model: MODEL,
    prompt: PROMPT,
    out: OUT,
    format: FORMAT,
    place: {
      bgm: 'games/<game>/audio/<name>.mp3（运行时 audio-voices.ts 的 assetFile: "audio/<name>.mp3"；构建由 build-cocos.mjs::stageExtraAssets() 拷入包）',
      spec: 'mp3 · 44.1 kHz · 60 s · 64 kbps · 首尾 12 ms 淡化 · ≤1536 KB（audio-spec §4.2）',
    },
    manual: [
      'Stable Audio: https://stableaudio.com/workspace-next/apps/generate?mode=music',
      'ElevenLabs: https://elevenlabs.io/app/music',
      `然后把音频放进上面 out 的路径；若走页面导出，文件名与路径必须一致`,
    ],
  }, null, 2));
  process.exit(1);
}

// 零计费自检：只验凭证是否被读到，不发请求
if (flag('--check')) {
  console.log(JSON.stringify({
    provider: PROVIDER,
    model: MODEL,
    key: KEY ? `已读到：${KEY.slice(0, 3)}…${KEY.length} 位` : `未读到 ⇒ 在仓库根 .env.local 写 ${keyName}=…`,
    duration: `${DUR}s（允许 ${LIMITS.min}–${LIMITS.max}s）`,
    out: OUT,
    billable: false,
  }, null, 2));
  process.exit(KEY ? 0 : 2);
}

// [WXG-T-1200] 单条路径的参数校验移到批量/preset 分支之后（--all-bgms 不带 --prompt，勿在此拦）。

/** 生成一首：fetch + 首尾 12ms 淡化 + 64kbps 转码（[WXG-T-1200] 从顶层线性流程抽出，供批量复用）。 */
async function genOne({ prompt, seconds, out }) {
  const t0 = Date.now();
  let res;
  let requestId = null;
  let seed = SEED || null;

  if (PROVIDER === 'eleven') {
    const url = 'https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128';
    res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        music_length_ms: Math.round(seconds * 1000),
        model_id: MODEL,
        force_instrumental: true,
      }),
    });
    requestId = res.headers.get('song-id');
  } else {
    const form = new FormData();
    form.set('prompt', prompt);
    form.set('duration', String(seconds));
    form.set('model', MODEL);
    form.set('output_format', FORMAT);
    if (SEED) form.set('seed', SEED);
    res = await fetch('https://api.stability.ai/v2beta/audio/stable-audio-2/text-to-audio', {
      method: 'POST',
      headers: { authorization: `Bearer ${KEY}`, accept: 'audio/*' },
      body: form,
    });
    seed = res.headers.get('seed') ?? seed;
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    fallback(`HTTP ${res.status} · ${((Date.now() - t0) / 1000).toFixed(1)}s · ${body.slice(0, 400)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(out), { recursive: true });
  const tmp = out.replace(/(\.[^.]+)$/, '.dl$1');
  writeFileSync(tmp, buf);

  // 首尾淡化 + 降码率（缺 ffmpeg 时保留原字节并告警，不静默丢处理）
  let post = { applied: false };
  const ff = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (ff.status === 0) {
    const filters = [];
    if (FADE > 0) filters.push(`afade=t=in:st=0:d=${FADE}`, `afade=t=out:st=${Math.max(0, seconds - FADE).toFixed(3)}:d=${FADE}`);
    const codec = FORMAT === 'wav' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libmp3lame', '-b:a', `${KBPS}k`];
    const args = ['-y', '-loglevel', 'error', '-i', tmp];
    if (filters.length) args.push('-af', filters.join(','));
    args.push(...codec, out);
    const r = spawnSync('ffmpeg', args, { encoding: 'utf8' });
    if (r.status === 0) {
      rmSync(tmp, { force: true });
      post = { applied: true, fade: FADE || null, kbps: FORMAT === 'wav' ? null : KBPS };
    } else {
      renameSync(tmp, out);
      post = { applied: false, reason: (r.stderr || '').slice(0, 200) };
    }
  } else {
    renameSync(tmp, out);
    if (ff.status !== 0) post = { applied: false, reason: 'ffmpeg 缺失 ⇒ 未淡化/未转码' };
  }

  const size = readFileSync(out).length;
  const info = {
    out, bytes: size, KB: +(size / 1024).toFixed(1),
    provider: PROVIDER, model: MODEL, duration: seconds, format: FORMAT,
    seed, request_id: requestId, post,
    next: '用 audit-bgm-loop.mjs 量化循环接缝；循环点必须真听复验后才可写"无缝"（audio-spec §3.2）',
  };
  console.log(JSON.stringify(info, null, 2));
  return info;
}

// [WXG-T-1200] 批量：三首 BGM 候选一次生成（计费；--force 覆盖已存在）。
if (flag('--all-bgms')) {
  if (!KEY) fallback(`缺 ${keyName}`);
  mkdirSync(BGMS_OUT_DIR, { recursive: true });
  const results = [];
  for (const p of Object.values(BGM_PRESETS)) {
    const out = join(BGMS_OUT_DIR, `${p.name}.mp3`);
    if (existsSync(out) && !FORCE) {
      console.log(`⏭ 已存在（--force 覆盖）：${out}`);
      continue;
    }
    console.log(`🎵 ${p.label} → ${out}`);
    results.push({ label: p.label, ...(await genOne({ prompt: p.prompt, seconds: p.seconds, out })) });
  }
  console.log(`\n完成 ${results.length}/${Object.keys(BGM_PRESETS).length} · 量化审计：node my-skills/wxgame-audio-gen/scripts/audit-bgm-loop.mjs`);
  process.exit(0);
}

// 单 preset 再生（--preset menu|easy|hard，配 --force 覆盖）。
const PRESET = arg('--preset', '');
if (PRESET) {
  const p = BGM_PRESETS[PRESET];
  if (!p) fallback(`未知 preset：${PRESET}（可选 ${Object.keys(BGM_PRESETS).join(' / ')}）`);
  if (!KEY) fallback(`缺 ${keyName}`);
  const out = resolve(arg('--out', join(BGMS_OUT_DIR, `${p.name}.mp3`)));
  await genOne({ prompt: p.prompt, seconds: p.seconds, out });
  process.exit(0);
}

if (!KEY) fallback(`缺 ${keyName}`);
if (!PROMPT) fallback('缺 --prompt（或用 --preset menu|easy|easy2|hard / --all-bgms；接口失败时本提示词可直接贴进网页版）');
if (!(DUR >= LIMITS.min && DUR <= LIMITS.max)) fallback(`时长超范围：${DUR}s（${PROVIDER} 允许 ${LIMITS.min}–${LIMITS.max}s）`);
if (!['mp3', 'wav'].includes(FORMAT)) fallback('--format 只支持 mp3 | wav');
if (PROVIDER === 'eleven' && FORMAT !== 'mp3') fallback('ElevenLabs Music 只输出 mp3 ⇒ --format mp3');

await genOne({ prompt: PROMPT, seconds: DUR, out: OUT });
