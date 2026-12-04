/**
 * audio-asmr-assets.test.ts — WXG-T-1165 ASMR 音效资产机验（11 条断言）
 *
 * 守卫 `gen-sfx.mjs` 的确定性、预算、时长上限、实录覆写轨、MP3 编码、
 * `audioAssets.ts` 三导出闭合。纯函数测试，零 I/O 副作用（⛔ 不触发主流程）。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// 离线生成脚本 = 无类型 .mjs（⛔ 不为测试给它造 d.ts）；本文件内局部收口 any。
/* eslint-disable @typescript-eslint/no-explicit-any */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- 脚本无声明文件，运行期即真源
import * as genSfx from '../../../my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs';
/* eslint-enable @typescript-eslint/no-explicit-any */
const { SFX_TABLE, renderClip, wavOf, readWavMono, jsRawProcess, rawTrackToPcm, encodeMp3 } =
  genSfx as any;
type SfxSpec = { id: string; capMs: number; targetMs: number; desc: string };
const SPECS = SFX_TABLE as SfxSpec[];
import {
  AUDIO_ASSETS,
  AUDIO_ASSET_SIZES,
  AUDIO_ASSET_DURATIONS_MS,
} from '../src/config/audioAssets.js';
import {
  AUDIO_SFX_BASE64_BUDGET_KB,
  AUDIO_SFX_PCM_BUDGET_BYTES,
  AUDIO_CLIP_TOTAL,
  AUDIO_CLIP_COLOR_COMPLETE,
  AUDIO_CLIP_COMBO_T3,
  AUDIO_URGENT_BEAT_PERIOD,
  FLIGHT_TRAY_TO_BOARD_MS,
} from '../src/config/tuning.js';

const SR = 44100;
const TMP_DIR = join(process.cwd(), 'temp/audio-asmr-test');

describe('S1 确定性（L4 同律）', () => {
  it('同 id 两遍渲染逐字节一致（FNV-1a+Mulberry32 种子 PRNG）', () => {
    const spec = SPECS.find((s) => s.id === 'sfx_place')!;
    const a = renderClip(spec);
    const b = renderClip(spec);
    expect(a.samples.length).toBe(b.samples.length);
    for (let i = 0; i < a.samples.length; i++) {
      expect(a.samples[i]).toBe(b.samples[i]);
    }
  });
});

describe('S2 时长上限（ux-spec §5 硬约束）', () => {
  it('每条 clip 渲染时长 ≤ capMs（结构性成立，⛔ 不凭手感放宽）', () => {
    for (const spec of SPECS) {
      const { ms } = renderClip(spec);
      expect(ms).toBeLessThanOrEqual(spec.capMs);
    }
  });
});

describe('S3 预算守卫（主包口径）', () => {
  it('base64 总量 ≤ AUDIO_SFX_BASE64_BUDGET_KB（120 KB）', () => {
    const totalB64 = Object.values(AUDIO_ASSETS).reduce((a, s) => a + s.length, 0);
    expect(totalB64 / 1024).toBeLessThanOrEqual(AUDIO_SFX_BASE64_BUDGET_KB);
  });

  it('估算解码 PCM ≤ AUDIO_SFX_PCM_BUDGET_BYTES（1.2 MB）', () => {
    const totalPcm = Object.values(AUDIO_ASSET_DURATIONS_MS).reduce(
      (a, ms) => a + Math.ceil((ms / 1000) * SR) * 4,
      0,
    );
    expect(totalPcm).toBeLessThanOrEqual(AUDIO_SFX_PCM_BUDGET_BYTES);
  });
});

describe('S4 audioAssets.ts 三导出闭合', () => {
  it('AUDIO_ASSETS 键集 ≡ SFX_TABLE id 集（A05-24 双向闭包）', () => {
    const specIds: Set<string> = new Set(SPECS.map((s) => s.id));
    const assetIds = new Set(Object.keys(AUDIO_ASSETS));
    expect(assetIds.size).toBe(specIds.size);
    for (const id of specIds) expect(assetIds.has(id)).toBe(true);
  });

  it('AUDIO_ASSET_SIZES / AUDIO_ASSET_DURATIONS_MS 键集 ≡ AUDIO_ASSETS', () => {
    const assetIds = Object.keys(AUDIO_ASSETS);
    expect(Object.keys(AUDIO_ASSET_SIZES).sort()).toEqual(assetIds.sort());
    expect(Object.keys(AUDIO_ASSET_DURATIONS_MS).sort()).toEqual(assetIds.sort());
  });

  it('AUDIO_CLIP_TOTAL = 22（A05-24 账本：21 SFX + 1 BGM）', () => {
    expect(AUDIO_CLIP_TOTAL).toBe(22);
  });
});

describe('S5 实录覆写轨（WAV 解析 + 纯 JS 处理）', () => {
  it('readWavMono 解析 16-bit PCM 单声道（线性重采样到 SR）', () => {
    mkdirSync(TMP_DIR, { recursive: true });
    const wavPath = join(TMP_DIR, 'test.wav');
    const samples = new Int16Array(100);
    for (let i = 0; i < 100; i++) samples[i] = Math.round(Math.sin((i / 10) * Math.PI) * 10000);
    writeFileSync(wavPath, wavOf(samples, 22050)); // 半采样率 ⇒ 重采样到 44100
    const mono = readWavMono(wavPath);
    expect(mono.length).toBe(200); // 100 × (44100/22050)
    rmSync(TMP_DIR, { recursive: true, force: true });
  });

  it('jsRawProcess 同语义处理：-45dBFS 裁剪 + RMS 归一 + capMs 钳位 + 12ms 淡出', () => {
    const mono = new Float64Array(1000);
    for (let i = 0; i < 1000; i++) mono[i] = Math.sin((i / 50) * Math.PI) * 0.5;
    const proc = jsRawProcess(mono, 15, SR); // capMs = 15ms ⇒ 钳位到 ~661 采样    expect(proc.length).toBeLessThanOrEqual(Math.ceil((15 / 1000) * SR));
    // 末 12ms 淡出 ⇒ 尾采样衰减到 ~0
    expect(Math.abs(proc[proc.length - 1])).toBeLessThan(0.01);
  });

  it('rawTrackToPcm 实录覆写轨：sfx-raw/<id>.wav 存在 ⇒ 优先 DSP 轨', () => {
    mkdirSync(TMP_DIR, { recursive: true });
    const rawPath = join(TMP_DIR, 'sfx_place.wav');
    const samples = new Int16Array(2000);
    for (let i = 0; i < 2000; i++) samples[i] = Math.round(Math.sin((i / 20) * Math.PI) * 20000);
    writeFileSync(rawPath, wavOf(samples, SR));
    const result = rawTrackToPcm('sfx_place', 120, TMP_DIR, SR, TMP_DIR);
    expect(result).not.toBeNull();
    expect(result!.ms).toBeLessThanOrEqual(120);
    rmSync(TMP_DIR, { recursive: true, force: true });
  });
});

describe('S6 MP3 编码（lamejs 回退）', () => {
  it('lamejs 编码产物 = 合法 MPEG 帧（sync word 0xFFE0）', async () => {
    const spec = SPECS.find((s) => s.id === 'sfx_ui_tap')!;
    const { samples } = renderClip(spec);
    const wavPath = join(TMP_DIR, 'test.mp3');
    mkdirSync(TMP_DIR, { recursive: true });
    const { enc } = await encodeMp3(samples, 64, wavPath, wavPath);
    expect(enc).toBe('lamejs');
    const buf = readFileSync(wavPath);
    const b0 = buf[0];
    const b1 = buf[1];
    expect(b0).toBe(0xff);
    expect(b1 & 0xe0).toBe(0xe0); // MPEG sync word
    rmSync(TMP_DIR, { recursive: true, force: true });
  });
});

describe('S7 脚本红线与真链接线', () => {
  it('④ gen-sfx.mjs 源码零 `Math.random()`（L4 同律：噪声源 = 种子 PRNG）', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../../../my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs', import.meta.url)),
      'utf8',
    );
    // 剥块/行注释（文档里含「⛔ 零 Math.random()」警示字样，非调用）。
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
    expect(code).not.toMatch(/Math\.random\s*\(/);
  });

  it('⑥ colorCueClimax 真链 = 仅 `sfx_color_complete`（⛔ 不再复用 `sfx_combo_t3`）+ 听觉闪烁 ≤3 Hz', async () => {
    const { createBeadsHarness, simpleTestLevel } = await import('./helpers.js');
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.av02-climax',
    });
    const grid = h.game.grid;
    // 只填色 1（pattern 列 0/3 × 5 行 = 10 格），色 2/3 留空 ⇒ 齐备引爆但不过关。
    const cells: Array<[number, number]> = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (grid.requiredColor(r, c) === 1) cells.push([r, c]);
      }
    }
    expect(cells.length).toBe(10);
    for (const [r, c] of cells) {
      const slot = h.game.giveTrayBead(1);
      h.game.selectTraySlot(slot);
      expect(h.game.tapGridCell(r, c)).toBe(true);
    }
    // 末珠触底引爆（飞行窗 + 余量）
    h.advance(FLIGHT_TRAY_TO_BOARD_MS / 1000 + 0.1);
    h.services.audio.flush(0);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_COLOR_COMPLETE)).toHaveLength(1);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_COMBO_T3)).toHaveLength(0);
    expect(h.game.phase, '色 2/3 未满 ⇒ 不过关').toBe('playing');
    // 听觉闪烁红线（systems-index §3.12 `AUDIO_HEARABLE_FLASH_HZ ≤ 3`）：
    // 实发紧急拍周期 = `AUDIO_URGENT_BEAT_PERIOD`（= TIMER_TICK 1.0s）⇒ 1 Hz ≤ 3 Hz。
    expect(1 / AUDIO_URGENT_BEAT_PERIOD).toBeLessThanOrEqual(3);
  });
});
