/**
 * SynthAudioBackend 单元测试（WXG-T-096 / audio-spec §6.2 需求单）。
 *
 * 用**假 Web Audio**（记录型节点）跑，不依赖任何真 `AudioContext` ⇒ Node 可验，
 * 也顺带机验「引擎只用到最小 API 子集」这条 weapp 对偶实现的前提。
 *
 * 诚实边界：本文件能证明的是**结构与契约**（何时建 context、幂等、未登记 id 静默、
 * 复用面、BD-51 存活配方：一次性 clip 走预渲染 buffer + 无参 start + 静态增益），
 * **不能**证明「真的出声 / 时长 / 响度」——那是 `[B]`/`[R]`/`[P]` 道次
 * （A05-03/22/26/27），不得在此记为已验收。
 */

import { describe, expect, it } from 'vitest';

import type { AudioVoices } from '../../src/core/audio/audio.js';
import {
  SynthAudioBackend,
  WARMUP_FRAMES,
  type SynthBuffer,
  type SynthBufferSource,
  type SynthContext,
  type SynthInnerAudio,
  type SynthFilter,
  type SynthGain,
  type SynthNode,
  type SynthParam,
} from '../../src/platform/audio-synth.js';

interface Recorder {
  readonly gains: FakeGain[];
  readonly sources: FakeBufferSource[];
  readonly filters: FakeFilter[];
  readonly buffers: FakeBuffer[];
}

function fakeParam(): SynthParam {
  return { value: 0 };
}

class FakeNode implements SynthNode {
  connected: SynthNode[] = [];
  disconnects = 0;
  connect(target: SynthNode): unknown {
    this.connected.push(target);
    return target;
  }
  disconnect(): void {
    this.disconnects++;
  }
}

class FakeGain extends FakeNode {
  gain: SynthParam = fakeParam();
}

class FakeFilter extends FakeNode implements SynthFilter {
  type = 'lowpass';
  frequency: SynthParam = fakeParam();
}

class FakeBuffer implements SynthBuffer {
  readonly data: Float32Array;
  constructor(
    readonly length: number,
    readonly sampleRate: number,
  ) {
    this.data = new Float32Array(length);
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

class FakeBufferSource extends FakeNode implements SynthBufferSource {
  buffer: SynthBuffer | null = null;
  loop = false;
  playbackRate: SynthParam = fakeParam();
  /** 记的是**实参**：BD-51 判据要求 start() 无参（undefined），定时启动 = 静音风险。 */
  starts: (number | undefined)[] = [];
  stops: number[] = [];
  start(when?: number): void {
    this.starts.push(when);
  }
  stop(when = 0): void {
    this.stops.push(when);
  }
}

function fakeAudio(): { ctx: SynthContext; rec: Recorder } {
  const rec: Recorder = { gains: [], sources: [], filters: [], buffers: [] };
  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: new FakeNode(),
    createGain(): SynthGain {
      const node = new FakeGain();
      rec.gains.push(node);
      return node;
    },
    createBiquadFilter(): SynthFilter {
      const node = new FakeFilter();
      rec.filters.push(node);
      return node;
    },
    createBufferSource(): SynthBufferSource {
      const node = new FakeBufferSource();
      rec.sources.push(node);
      return node;
    },
    createBuffer(channels: number, length: number, sampleRate: number): SynthBuffer {
      void channels;
      const buffer = new FakeBuffer(length, sampleRate);
      rec.buffers.push(buffer);
      return buffer;
    },
    resume(): unknown {
      ctx.state = 'running';
      return undefined;
    },
  } as unknown as SynthContext & { state: string };
  return { ctx, rec };
}

const VOICES: AudioVoices = {
  sfx_test: { durationMs: 120, freq: 200, bus: 'sfx' },
  sfx_two_notes: {
    durationMs: 200,
    bus: 'sfx',
    notes: [
      { freq: 500, durMs: 100 },
      { freq: 700, startMs: 100, durMs: 100 },
    ],
  },
  sfx_noisy: { durationMs: 200, noise: true, bus: 'ui' },
  bgm_test: { durationMs: 4000, loopMs: 4000, bus: 'music', notes: [{ freq: 300, durMs: 4000 }] },
};

function makeBackend(opts: { unlocked?: boolean } = {}): {
  backend: SynthAudioBackend;
  rec: Recorder;
  ctx: SynthContext;
  warnings: string[];
} {
  const { ctx, rec } = fakeAudio();
  const warnings: string[] = [];
  const backend = new SynthAudioBackend(
    () => ctx,
    VOICES,
    { warn: (message) => warnings.push(message) },
  );
  if (opts.unlocked !== false) backend.unlock();
  return { backend, rec, ctx, warnings };
}

// [WXG-T-1259] 解锁静音预热的识别面：预热源 = 非 loop、buffer 长 `WARMUP_FRAMES` 的
// 全零源；预热缓冲 = 同长度 buffer。玩法产物断言一律走下面两个 helper，
// 不把预热源误计入「发了几声 / 渲了几块 buffer」。
function shotSources(rec: Recorder): FakeBufferSource[] {
  return rec.sources.filter((s) => !s.loop && !(s.buffer !== null && s.buffer.length === WARMUP_FRAMES));
}
function pcmBuffers(rec: Recorder): FakeBuffer[] {
  return rec.buffers.filter((b) => b.length !== WARMUP_FRAMES);
}

describe('SynthAudioBackend · context 生命周期（§4.4）', () => {
  it('构造期不创建 AudioContext（BOOT 不占首屏）', () => {
    const { ctx, rec } = fakeAudio();
    let opens = 0;
    const backend = new SynthAudioBackend(
      () => {
        opens++;
        return ctx;
      },
      VOICES,
    );
    expect(backend.contextReady).toBe(false);
    backend.play('sfx_test', { volume: 1, loop: false });
    expect(opens).toBe(0);
    expect(rec.sources).toHaveLength(0);
  });

  it('解锁前的一次性请求被丢弃；解锁前的 loop 请求在解锁瞬间补起', () => {
    const { ctx, rec } = fakeAudio();
    let opens = 0;
    const backend = new SynthAudioBackend(
      () => {
        opens++;
        return ctx;
      },
      VOICES,
    );
    backend.play('sfx_test', { volume: 1, loop: false });
    backend.play('bgm_test', { volume: 1, loop: true });
    expect(opens).toBe(0);
    backend.unlock();
    expect(opens).toBe(1);
    expect(backend.activeLoops()).toEqual(['bgm_test']);
    expect(shotSources(rec)).toHaveLength(0); // 丢掉的 sfx 不该补发
    expect(rec.sources.filter((s) => s.loop).length).toBe(1);
  });

  it('unlock() 幂等：重复调用不再开第二个 context，也不重启 loop', () => {
    const h = makeBackend();
    const sources = h.rec.sources.length;
    h.backend.unlock();
    h.backend.unlock();
    expect(h.rec.sources).toHaveLength(sources);
  });
});

describe('SynthAudioBackend · voice 表与静默契约（ADR-0013）', () => {
  it('未登记 id ⇒ 不发声 + 一次性 warn（不代为发明音色）', () => {
    const h = makeBackend();
    h.backend.play('sfx_unknown', { volume: 1, loop: false });
    h.backend.play('sfx_unknown', { volume: 1, loop: false });
    expect(shotSources(h.rec)).toHaveLength(0);
    expect(h.warnings.filter((w) => w.includes('sfx_unknown'))).toHaveLength(1);
  });

  it('按 bus 分增益组：music/sfx/ui 各一条，重复发声不新建', () => {
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 1, loop: false });
    h.backend.play('sfx_noisy', { volume: 1, loop: false });
    h.backend.play('bgm_test', { volume: 1, loop: true });
    // 三条 bus gain + 每 note 一条包络 gain；bus 面只 3 条。
    const busGains = h.rec.gains.filter((g) => g.connected.includes(h.ctx.destination as never));
    expect(busGains).toHaveLength(3);
  });

  it('多音 clip 离线渲染进**同一块** buffer，只起一个源（WXG-T-162）', () => {
    const h = makeBackend();
    h.backend.play('sfx_two_notes', { volume: 1, loop: false });
    const shots = shotSources(h.rec);
    expect(shots).toHaveLength(1);
    const buffer = shots[0]!.buffer as FakeBuffer;
    expect(buffer.length).toBe(Math.floor(44100 * 0.2)); // 总长 = 两音首尾覆盖
    // 两段都有样本：包络/序列已在 CPU 侧烘完，不再依赖定时起振。
    const half = Math.floor(buffer.length / 2);
    let first = 0;
    let second = 0;
    for (let i = 0; i < half; i++) if (buffer.data[i] !== 0) first++;
    for (let i = half; i < buffer.length; i++) if (buffer.data[i] !== 0) second++;
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(0);
  });

  it('一次性 clip 渲染缓存复用：同 id 二次播放不再 createBuffer，但另起新源', () => {
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 1, loop: false });
    h.backend.play('sfx_test', { volume: 1, loop: false });
    const shotBuffers = h.rec.buffers.filter((b) => b.length === Math.floor(44100 * 0.12));
    expect(shotBuffers).toHaveLength(1);
    expect(shotSources(h.rec)).toHaveLength(2);
  });

  it('噪声 clip 烘进 per-clip buffer（确定性 RNG，L4）且同 id 复用', () => {
    const h = makeBackend();
    h.backend.play('sfx_noisy', { volume: 1, loop: false });
    h.backend.play('sfx_noisy', { volume: 1, loop: false });
    expect(h.rec.buffers.filter((b) => b.length === Math.floor(44100 * 0.2))).toHaveLength(1);
    const filled = pcmBuffers(h.rec)[0]!.data;
    let nonzero = 0;
    for (let i = 0; i < filled.length; i++) if (filled[i] !== 0) nonzero++;
    expect(nonzero).toBeGreaterThan(0); // 确实写进了样本（确定性 RNG，L4）
  });
});

describe('SynthAudioBackend · BD-51 存活配方（真机静音根因的机验面）', () => {
  it('一次性源全部无参 start()：不碰 currentTime 定时启动通道', () => {
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 1, loop: false });
    h.backend.play('sfx_two_notes', { volume: 1, loop: false });
    h.backend.play('sfx_noisy', { volume: 1, loop: false });
    const shots = shotSources(h.rec);
    expect(shots).toHaveLength(3);
    for (const src of shots) {
      expect(src.starts).toHaveLength(1);
      expect(src.starts[0]).toBeUndefined();
    }
  });

  it('播放链上的增益节点只吃静态 .value（SynthParam 已无时间自动化入口）', () => {
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 0.5, loop: false });
    const src = shotSources(h.rec)[0]!;
    const env = src.connected[0] as FakeGain;
    expect(env.gain.value).toBeCloseTo(0.5, 6);
    // 类型面即铁律面：SynthParam 只有 value，编译期就写不进自动化调用。
    expect(Object.keys(env.gain)).toEqual(['value']);
  });
});

describe('SynthAudioBackend · loop 幂等与停复（A05-21/22）', () => {
  it('重复 play(loop) 不重启位置：只有一个循环源', () => {
    const h = makeBackend();
    h.backend.play('bgm_test', { volume: 1, loop: true });
    h.backend.play('bgm_test', { volume: 1, loop: true });
    h.backend.play('bgm_test', { volume: 1, loop: true });
    const loops = h.rec.sources.filter((s) => s.loop);
    expect(loops).toHaveLength(1);
    expect(loops[0]!.starts).toHaveLength(1);
    expect(h.backend.activeLoops()).toEqual(['bgm_test']);
  });

  it('stop() 后期望态清除：再解锁不会自己响回来', () => {
    const h = makeBackend();
    h.backend.play('bgm_test', { volume: 1, loop: true });
    h.backend.stop('bgm_test');
    expect(h.backend.activeLoops()).toEqual([]);
    h.backend.resume();
    expect(h.backend.activeLoops()).toEqual([]);
  });

  it('suspend() 停曲但**保留期望态**，resume() 补起（退后台不丢 BGM）', () => {
    const h = makeBackend();
    h.backend.play('bgm_test', { volume: 1, loop: true });
    h.backend.suspend();
    expect(h.backend.activeLoops()).toEqual([]);
    h.backend.resume();
    expect(h.backend.activeLoops()).toEqual(['bgm_test']);
  });

  it('stopAll() 清循环与一次性源', () => {
    const h = makeBackend();
    h.backend.play('bgm_test', { volume: 1, loop: true });
    h.backend.play('sfx_test', { volume: 1, loop: false });
    h.backend.stopAll();
    expect(h.backend.activeLoops()).toEqual([]);
    for (const src of h.rec.sources) expect(src.stops.length).toBeGreaterThan(0);
  });

  it('循环缓冲只渲染一次（第二次起复用缓存）', () => {
    const h = makeBackend();
    h.backend.play('bgm_test', { volume: 1, loop: true });
    h.backend.stop('bgm_test');
    h.backend.play('bgm_test', { volume: 1, loop: true });
    const loopFrames = Math.floor(44100 * 4);
    expect(h.rec.buffers.filter((b) => b.length === loopFrames)).toHaveLength(1);
  });
});

describe('SynthAudioBackend · 零外部文件承诺（A05-25 的运行时面）', () => {
  it('usesExternalFiles() === false（合成路线不引 src URL）', () => {
    expect(SynthAudioBackend.usesExternalFiles()).toBe(false);
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 0.5, loop: false });
    for (const src of h.rec.sources) expect(src.buffer === null || src.buffer instanceof FakeBuffer).toBe(true);
  });

  it('setVolume() 夹到 [0,1]，且对**正在播的循环曲**当场改电平、不重启位置（需求单第 4 项）', () => {
    const h = makeBackend();
    h.backend.play('bgm_test', { volume: 1, loop: true });
    // 循环曲的 env 是唯一「不直连 destination」的那条 gain（bus 才直连）。
    const env = h.rec.gains.find((g) => !g.connected.includes(h.ctx.destination as never));
    expect(env, 'loop 包络 gain 未建').toBeDefined();
    expect(env!.gain.value).toBeCloseTo(1, 6);
    h.backend.setVolume('bgm_test', 5); // 越上界 ⇒ 夹到 1
    expect(env!.gain.value).toBeCloseTo(1, 6);
    h.backend.setVolume('bgm_test', -3); // 越下界 ⇒ 夹到 0（落在指数地板 EPS）
    expect(env!.gain.value).toBeLessThan(0.001);
    h.backend.setVolume('bgm_test', 0.4);
    expect(env!.gain.value).toBeCloseTo(0.4, 6);
    const loops = h.rec.sources.filter((s) => s.loop);
    expect(loops).toHaveLength(1);
    expect(loops[0]!.starts).toHaveLength(1); // 改电平不得变成重起一圈
  });

  it('setVolume() 后的一次性 clip 仍可正常下发（不抛、不静默吞掉）', () => {
    const h = makeBackend();
    h.backend.setVolume('sfx_test', 5);
    expect(() => h.backend.play('sfx_test', { volume: 1, loop: false })).not.toThrow();
    h.backend.setVolume('sfx_test', -3);
    expect(() => h.backend.play('sfx_test', { volume: 1, loop: false })).not.toThrow();
    expect(shotSources(h.rec)).toHaveLength(2);
  });
});

// ───────────────────────── 素材路线（v1.52 改判：预制音频优先于合成，失败必回退）
// 判据边界同本文件头注：这里只证**结构与回退**，不证「真的放得出声」——那是 `[B]`/`[R]`。

/** 'hello' 的 base64；用于机验自实现解码器（weapp 不保证有 atob / Buffer）。 */
const HELLO_B64 = 'aGVsbG8=';
const ASSET_VOICES: AudioVoices = {
  sfx_asset: { durationMs: 120, freq: 200, bus: 'sfx', asset: `data:audio/mpeg;base64,${HELLO_B64}` },
  sfx_plain: { durationMs: 120, freq: 200, bus: 'sfx' },
};

function fakeDecodeCtx(mode: 'callback' | 'promise' | 'error') {
  const { ctx, rec } = fakeAudio();
  const decoded = new FakeBuffer(7, 44100);
  const seen: Uint8Array[] = [];
  const c = ctx as unknown as SynthContext & {
    decodeAudioData?: (
      d: ArrayBuffer,
      ok?: (b: SynthBuffer) => void,
      bad?: (e?: unknown) => void,
    ) => unknown;
  };
  c.decodeAudioData = (d, ok, bad) => {
    seen.push(new Uint8Array(d));
    if (mode === 'callback') {
      ok?.(decoded);
      return undefined;
    }
    if (mode === 'error') {
      bad?.(new Error('fake reject'));
      return undefined;
    }
    return Promise.resolve(decoded);
  };
  return { ctx: c, rec, decoded, seen };
}

describe('素材路线 v1.52：asset 优先、解码失败必回退合成', () => {
  it('runtime 无 decodeAudioData ⇒ 忽略素材，仍走 notes 合成（不静音）', () => {
    const { ctx, rec } = fakeAudio();
    const b = new SynthAudioBackend(() => ctx, ASSET_VOICES);
    b.unlock();
    b.play('sfx_asset', { volume: 1, loop: false });
    expect(shotSources(rec)).toHaveLength(1);
    expect(shotSources(rec)[0]!.buffer).toBe(rec.buffers[rec.buffers.length - 1] ?? null); // 合成产物
  });

  it('回调式 decodeAudioData ⇒ 播的是解码返回的那块 buffer，且不再走 createBuffer 渲染', () => {
    const { ctx, rec, decoded, seen } = fakeDecodeCtx('callback');
    const b = new SynthAudioBackend(() => ctx, ASSET_VOICES);
    b.unlock();
    b.play('sfx_asset', { volume: 1, loop: false });
    expect(shotSources(rec)[0]!.buffer).toBe(decoded);
    expect(pcmBuffers(rec)).toHaveLength(0); // 没有再渲一遍合成
    // 自实现 base64 解码正确性：'aGVsbG8=' → h e l l o
    expect(Array.from(seen[0]!.subarray(0, 5))).toEqual([104, 101, 108, 108, 111]);
  });

  it('Promise 式 decodeAudioData ⇒ 同样命中素材', async () => {
    const { ctx, rec, decoded } = fakeDecodeCtx('promise');
    const b = new SynthAudioBackend(() => ctx, ASSET_VOICES);
    b.unlock();
    await Promise.resolve();
    b.play('sfx_asset', { volume: 1, loop: false });
    expect(shotSources(rec)[0]!.buffer).toBe(decoded);
  });

  it('解码报错 ⇒ 该 clip 回退合成，不静音（避免「有文件却放不出」新缺陷）', () => {
    const { ctx, rec, decoded } = fakeDecodeCtx('error');
    const b = new SynthAudioBackend(() => ctx, ASSET_VOICES);
    b.unlock();
    b.play('sfx_asset', { volume: 1, loop: false });
    expect(shotSources(rec)).toHaveLength(1);
    expect(shotSources(rec)[0]!.buffer).not.toBe(decoded);
    expect(pcmBuffers(rec).length).toBeGreaterThan(0);
  });

  it('无 asset 的 clip 完全不受影响（逐字走原合成路径）', () => {
    const { ctx, rec, decoded } = fakeDecodeCtx('callback');
    const b = new SynthAudioBackend(() => ctx, ASSET_VOICES);
    b.unlock();
    b.play('sfx_plain', { volume: 1, loop: false });
    expect(shotSources(rec)[0]!.buffer).not.toBe(decoded);
    expect(pcmBuffers(rec).length).toBeGreaterThan(0);
  });

  it('解码完成后补起期望中的 loop ⇒ BGM 不因解码晚于 play 而永久静默', async () => {
    const { ctx, rec, decoded } = fakeDecodeCtx('callback');
    const loopVoices: AudioVoices = {
      bgm_x: { durationMs: 1000, loopMs: 1000, bus: 'music', notes: [{ freq: 220, durMs: 1000 }], asset: `data:audio/mpeg;base64,${HELLO_B64}` },
    };
    const b = new SynthAudioBackend(() => ctx, loopVoices);
    b.play('bgm_x', { volume: 1, loop: true }); // 先于 unlock ⇒ 只进期望态
    expect(rec.sources).toHaveLength(0);
    b.unlock(); // 解码（同步回调）后应补起
    expect(rec.sources.some((s) => s.buffer === decoded)).toBe(true);
    expect(b.activeLoops()).toContain('bgm_x');
  });

  it('一次性素材解码后自动裁剪 ≥5ms 的 MP3 前导静音头（保留 2ms 预卷 + 2ms 淡入）', () => {
    const { ctx, rec } = fakeAudio();
    const sr = 22050;
    const silentHead = Math.round(0.05 * sr); // ~50ms MP3 编码延迟
    const bodyLen = 200;
    const raw = new FakeBuffer(silentHead + bodyLen, sr);
    const ch = raw.getChannelData();
    for (let i = silentHead; i < ch.length; i++) ch[i] = 0.8;
    const c = ctx as unknown as SynthContext & {
      decodeAudioData?: (d: ArrayBuffer, ok?: (b: SynthBuffer) => void) => unknown;
    };
    c.decodeAudioData = (_d, ok) => ok?.(raw);

    const b = new SynthAudioBackend(() => c, ASSET_VOICES);
    b.unlock();
    b.play('sfx_asset', { volume: 1, loop: false });

    const playedBuf = shotSources(rec)[0]!.buffer!;
    expect(playedBuf).not.toBe(raw);
    const preSamples = Math.round(0.002 * sr);
    expect(playedBuf.length).toBe(bodyLen + preSamples);
    // 2ms 预卷后即进入有效波形（淡入完成后回到 0.8），不再有 50ms 静音
    const out = playedBuf.getChannelData(0);
    expect(out[0]).toBe(0);
    expect(out[preSamples + Math.round(0.002 * sr) + 1]).toBeCloseTo(0.8, 4);
  });

  it('loop 素材（loopMs > 0）不裁剪前导，保护循环接缝', () => {
    const { ctx, rec } = fakeAudio();
    const sr = 22050;
    const raw = new FakeBuffer(2000, sr);
    raw.getChannelData().fill(0.5, 1000);
    const c = ctx as unknown as SynthContext & {
      decodeAudioData?: (d: ArrayBuffer, ok?: (b: SynthBuffer) => void) => unknown;
    };
    c.decodeAudioData = (_d, ok) => ok?.(raw);

    const loopVoices: AudioVoices = {
      bgm_x: { durationMs: 1000, loopMs: 1000, bus: 'music', notes: [{ freq: 220, durMs: 1000 }], asset: `data:audio/mpeg;base64,${HELLO_B64}` },
    };
    const b = new SynthAudioBackend(() => c, loopVoices);
    b.unlock();
    b.play('bgm_x', { volume: 1, loop: true });
    expect(rec.sources.some((s) => s.buffer === raw)).toBe(true);
  });
});

// ───────────────────────── 文件路线 v1.52（长音频走原生播放器，动机是 JS 堆不驻 PCM）
// 分流规则：`assetFile` 命中 ⇒ 不起 WebAudio 缓冲；原生不可用 ⇒ **回退合成**（BGM 不能因为
// 文件通路失败而整首没声）。这里只证结构与释放，`[R]` 真机上 InnerAudioContext 的实际播放
// 与 loop 接缝质量不在本文件可证范围。

class FakeInner implements SynthInnerAudio {
  src = '';
  loop = false;
  volume = 1;
  plays = 0;
  stops = 0;
  pauses = 0;
  destroys = 0;
  private _errCb: ((m: string) => void) | null = null;
  constructor(private readonly _fail = false) {}
  onError(cb: (m: string) => void): void {
    this._errCb = cb;
  }
  /** 模拟真机最常见的失败：文件没进包 / 路径不对（判据要证明它会回退合成而不是静默没声）。 */
  emitError(message = 'errCode=-1 file not found'): void {
    this._errCb?.(message);
  }
  play(): void {
    if (this._fail) throw new Error('play blocked');
    this.plays++;
  }
  pause(): void {
    this.pauses++;
  }
  stop(): void {
    this.stops++;
  }
  destroy(): void {
    this.destroys++;
  }
}


const FILE_VOICES: AudioVoices = {
  bgm_file: { durationMs: 40_000, loopMs: 40_000, bus: 'music', gain: 0.3, notes: [{ freq: 220, durMs: 1000 }], assetFile: 'audio/bgm_main.mp3' },
};

describe('文件路线 v1.52：assetFile 走原生播放器，不可用必回退合成', () => {
  it('命中 assetFile ⇒ 用原生实例播放，且完全不建 WebAudio 缓冲（JS 堆不驻 PCM）', () => {
    const { ctx, rec } = fakeAudio();
    const inner = new FakeInner();
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => inner);
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    expect(inner.plays).toBe(1);
    expect(inner.src).toBe('audio/bgm_main.mp3');
    expect(inner.loop).toBe(true);
    expect(inner.volume).toBeCloseTo(0.3, 6); // base 1 × voice.gain 0.3
    expect(pcmBuffers(rec)).toHaveLength(0); // ⚠ 关键：没有 40 s × 44.1 kHz 的 PCM
    expect(b.activeLoops()).toEqual(['bgm_file']);
  });

  it('重复 play(loop) 幂等 ⇒ 不重启播放位置（A05-22）', () => {
    const { ctx } = fakeAudio();
    const inner = new FakeInner();
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => inner);
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    b.play('bgm_file', { volume: 1, loop: true });
    expect(inner.plays).toBe(1);
  });

  // [BGM 互斥] 首次进游戏双 BGM 修复判据：切曲序「stop(旧)+play(新)」的 stop 两层都可能
  // 失效——① AudioScheduler 的 play 帧末才 flush，stop 却即时直达 ⇒ 同帧两次切曲时旧请求
  // 仍在队列里，flush 双双起播；② weapp InnerAudioContext 还在缓冲时 stop() 拦不住随后的
  // 起播（首次手势解锁当帧切曲正好踩中）。收口：**新 loop 起播 = 唯一在播 loop**。
  it('loop 互斥：新 loop 起播 ⇒ 旧 loop（文件路线）必停，恒只有一首 BGM', () => {
    const { ctx } = fakeAudio();
    const inners = new Map<string, FakeInner>();
    const voices: AudioVoices = {
      bgm_a: { ...FILE_VOICES.bgm_file!, assetFile: 'audio/bgm_a.mp3' },
      bgm_b: { ...FILE_VOICES.bgm_file!, assetFile: 'audio/bgm_b.mp3' },
    };
    const b = new SynthAudioBackend(() => ctx, voices, {}, (src) => {
      const f = new FakeInner();
      inners.set(src, f);
      return f;
    });
    b.unlock();
    b.play('bgm_a', { volume: 1, loop: true });
    // 模拟 stop 失效（weapp 缓冲期 stop 不拦起播）：旧曲不显式停，直接 play 新曲
    b.play('bgm_b', { volume: 1, loop: true });
    expect(b.activeLoops()).toEqual(['bgm_b']);
    expect(inners.get('audio/bgm_a.mp3')!.stops).toBeGreaterThan(0);
    expect(inners.get('audio/bgm_b.mp3')!.plays).toBe(1);
  });

  it('loop 互斥：合成路线同样只保最后一首（期望态不残留旧曲 ⇒ 解码/回前台不复活）', () => {
    const { ctx } = fakeAudio();
    const voices: AudioVoices = {
      bgm_c: { durationMs: 40_000, loopMs: 40_000, bus: 'music', gain: 0.3, notes: [{ freq: 220, durMs: 1000 }] },
      bgm_d: { durationMs: 40_000, loopMs: 40_000, bus: 'music', gain: 0.3, notes: [{ freq: 262, durMs: 1000 }] },
    };
    const b = new SynthAudioBackend(() => ctx, voices); // 无工厂 ⇒ 全走合成
    b.unlock();
    b.play('bgm_c', { volume: 1, loop: true });
    b.play('bgm_d', { volume: 1, loop: true }); // 竞态形状：旧曲未经 stop 直接换新
    expect(b.activeLoops()).toEqual(['bgm_d']);
    b.resume(); // 回前台补起：期望态里不得复活旧曲
    expect(b.activeLoops()).toEqual(['bgm_d']);
  });

  it('无原生工厂 ⇒ 回退合成 loop（缓冲照旧渲染，BGM 仍响）', () => {
    const { ctx, rec } = fakeAudio();
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES);
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    expect(pcmBuffers(rec).length).toBeGreaterThan(0);
    expect(rec.sources.some((s) => s.loop)).toBe(true);
  });

  it('工厂返回 null / play() 抛错 ⇒ 都回退合成，不留半死实例', () => {
    const { ctx, rec } = fakeAudio();
    const b1 = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => null);
    b1.unlock();
    b1.play('bgm_file', { volume: 1, loop: true });
    expect(pcmBuffers(rec).length).toBeGreaterThan(0);

    const { ctx: ctx2, rec: rec2 } = fakeAudio();
    const bad = new FakeInner(true);
    const b2 = new SynthAudioBackend(() => ctx2, FILE_VOICES, {}, () => bad);
    b2.unlock();
    b2.play('bgm_file', { volume: 1, loop: true });
    expect(bad.destroys).toBe(1); // 抛错后必须释放，否则原生实例泄漏
    expect(pcmBuffers(rec2).length).toBeGreaterThan(0);
  });

  it('suspend 必须让文件路线的 BGM 闭嘴（退后台仍在响 = 事故）', () => {
    const { ctx } = fakeAudio();
    const made: FakeInner[] = [];
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => {
      const i = new FakeInner();
      made.push(i);
      return i;
    });
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    b.suspend();
    expect(made[0]!.pauses).toBe(1); // 有 pause ⇒ 走暂停，不销毁
    expect(made[0]!.destroys).toBe(0);
    expect(b.activeLoops()).toEqual(['bgm_file']); // 期望态仍在（A05-27 半边）
  });

  it('回前台复用同一实例续播 ⇒ 不重建、不重下整曲（stop+destroy 路线实测每次多拉 721 KB）', () => {
    const { ctx } = fakeAudio();
    const made: FakeInner[] = [];
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => {
      const i = new FakeInner();
      made.push(i);
      return i;
    });
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    b.suspend();
    b.resume();
    expect(made).toHaveLength(1); // 关键：没有新建实例
    expect(made[0]!.plays).toBe(2); // 原地 play() 续播
    expect(made[0]!.destroys).toBe(0);
    b.stopAll();
    expect(made[0]!.destroys).toBe(1); // 真停曲才释放
  });

  it('平台无 pause ⇒ 回退 stop+destroy（不留活口），回前台再新建', () => {
    const { ctx } = fakeAudio();
    // 朴素对象假件：FakeInner 的 pause 是**原型方法**，delete 删不掉（会伪装成"有 pause"，
    // 上一版本判据就是这么假绿的）⇒ 要模拟老平台只能真的不给这个成员。
    class NoPause {
      src = '';
      loop = false;
      volume = 1;
      plays = 0;
      stops = 0;
      destroys = 0;
      play(): void {
        this.plays++;
      }
      stop(): void {
        this.stops++;
      }
      destroy(): void {
        this.destroys++;
      }
    }
    const made: NoPause[] = [];
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => {
      const i = new NoPause();
      made.push(i);
      return i;
    });
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    b.suspend();
    expect(made[0]!.stops).toBe(1);
    expect(made[0]!.destroys).toBe(1);
    b.resume();
    expect(made).toHaveLength(2);
    expect(b.activeLoops()).toEqual(['bgm_file']);
  });

  it('setVolume（ducking）落到原生 volume，不重启播放', () => {
    const { ctx } = fakeAudio();
    const inner = new FakeInner();
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => inner);
    b.unlock();
    b.play('bgm_file', { volume: 0.5, loop: true });
    const before = inner.plays;
    b.setVolume('bgm_file', 0.5);
    expect(inner.volume).toBeCloseTo(0.5 * 0.5 * 0.3, 6); // base × perClip × voice.gain
    expect(inner.plays).toBe(before);
  });

  it('运行期报错（真机典型：文件没进包/路径不对）⇒ 报出原因 + 销毁 + **回退合成续响**，不自旋', () => {
    const { ctx, rec } = fakeAudio();
    const warned: string[] = [];
    const inner = new FakeInner();
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, { warn: (m) => warned.push(m) }, () => inner);
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: true });
    expect(pcmBuffers(rec)).toHaveLength(0); // 先走文件路线，没建 PCM
    inner.emitError();
    expect(warned.some((w) => w.includes('audio/bgm_porch') || w.includes('bgm_file'))).toBe(true);
    expect(warned.some((w) => w.includes('file not found'))).toBe(true); // 原因必须进日志
    expect(inner.destroys).toBe(1);
    expect(pcmBuffers(rec).length).toBeGreaterThan(0); // 关键：回退合成，BGM 仍响
    expect(b.activeLoops()).toContain('bgm_file');
    // 再报一次不应重复起合成、也不应重新尝试文件路线（不自旋）
    const buffers = pcmBuffers(rec).length;
    inner.emitError();
    expect(pcmBuffers(rec)).toHaveLength(buffers);
  });

  it('一次性音（loop=false）不受文件路线影响 ⇒ 仍走预渲染 buffer', () => {
    const { ctx, rec } = fakeAudio();
    const inner = new FakeInner();
    const b = new SynthAudioBackend(() => ctx, FILE_VOICES, {}, () => inner);
    b.unlock();
    b.play('bgm_file', { volume: 1, loop: false });
    expect(inner.plays).toBe(0);
    expect(pcmBuffers(rec).length).toBeGreaterThan(0);
  });
});

// ───────────────────────── rate 变调加固（WXG-T-1154 · P0-2 / ADR-0042）
// 契约面：`AudioPlayOptions.rate?` 为可选向后兼容扩展；非法值（≤0 / NaN / Infinity）
// 与「运行时 playbackRate 缺失 / 只读」一律**原速降级、零抛错**（K-108：静默降级
// 必须有机验，不许裸奔）。

describe('SynthAudioBackend · rate 变调与非法值降级（ADR-0042）', () => {
  it('合法 rate ⇒ 写入 playbackRate.value 并照常起源', () => {
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 1, loop: false, rate: 1.26 });
    const src = shotSources(h.rec)[0]!;
    expect(src.playbackRate.value).toBeCloseTo(1.26, 6);
    expect(src.starts).toHaveLength(1);
  });

  it('rate 缺省 / = 1 ⇒ 完全不碰 playbackRate（逐字 = 旧原速路径）', () => {
    const h = makeBackend();
    h.backend.play('sfx_test', { volume: 1, loop: false });
    h.backend.play('sfx_two_notes', { volume: 1, loop: false, rate: 1 });
    for (const src of h.rec.sources) expect(src.playbackRate.value).toBe(0); // 假件初值 0 = 从未写入
  });

  it('非法 rate（0 / 负 / NaN / Infinity）⇒ 原速降级零抛错，源仍起', () => {
    const h = makeBackend();
    for (const bad of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => h.backend.play('sfx_test', { volume: 1, loop: false, rate: bad })).not.toThrow();
    }
    const shots = shotSources(h.rec);
    expect(shots).toHaveLength(4);
    for (const src of shots) expect(src.playbackRate.value).toBe(0); // 未下发任何变调
  });

  it('运行时 playbackRate 缺失 ⇒ 静默跳过变调、不抛（weapp 老内核面）', () => {
    const { ctx, rec } = fakeAudio();
    (ctx as unknown as { createBufferSource: () => SynthBufferSource }).createBufferSource =
      () => {
        const bare = new FakeBufferSource();
        delete (bare as Partial<SynthBufferSource>).playbackRate;
        rec.sources.push(bare);
        return bare as SynthBufferSource;
      };
    const b = new SynthAudioBackend(() => ctx, VOICES);
    b.unlock();
    expect(() => b.play('sfx_test', { volume: 1, loop: false, rate: 1.498 })).not.toThrow();
    const src = shotSources(rec)[0]!;
    expect(src.starts).toHaveLength(1); // 原速仍发声（⛔ 不是吞掉）
  });

  it('运行时 playbackRate.value 写入抛错 ⇒ try/catch 兜底，源仍起（特定小游戏内核）', () => {
    const { ctx, rec } = fakeAudio();
    (ctx as unknown as { createBufferSource: () => SynthBufferSource }).createBufferSource =
      () => {
        const src = new FakeBufferSource();
        Object.defineProperty(src.playbackRate, 'value', {
          get: () => 0,
          set: () => {
            throw new Error('playbackRate.value is read-only here');
          },
          configurable: true,
        });
        rec.sources.push(src);
        return src;
      };
    const b = new SynthAudioBackend(() => ctx, VOICES);
    b.unlock();
    expect(() => b.play('sfx_test', { volume: 1, loop: false, rate: 2 })).not.toThrow();
    expect(shotSources(rec)).toHaveLength(1);
  });
});

// ───────────────────────── [WXG-T-1194] 素材轨增益纠偏 / 去二次滤波、并发密度衰减与
// BD-51 安全轻量 BGM Ducking（spec §6 S1 / S2）。判据边界同本文件头注：只证结构与契约。

const CALM_VOICES: AudioVoices = {
  // 素材轨（带 voice.gain 与 filter）：应**乘** gain 且**绕过** filter（spec S1）。
  sfx_asset_g: {
    durationMs: 400,
    freq: 200,
    bus: 'sfx',
    gain: 0.25,
    filter: 'lowpass',
    filterFreq: 900,
    asset: `data:audio/mpeg;base64,${HELLO_B64}`,
  },
  // 合成回退轨（带 voice.gain 与 filter）：**不双乘**（gain 已烘进 buffer）且保留 filter。
  sfx_synth_g: { durationMs: 400, freq: 200, bus: 'sfx', gain: 0.5, filter: 'lowpass', filterFreq: 900 },
  // 短音：低于 Ducking 门（300ms）。
  sfx_short: { durationMs: 120, freq: 200, bus: 'sfx' },
  // 长音：触发 Ducking。
  sfx_long: { durationMs: 400, freq: 200, bus: 'sfx' },
  bgm_loop: { durationMs: 4000, loopMs: 4000, bus: 'music', gain: 0.3, notes: [{ freq: 220, durMs: 1000 }] },
};

/** 手动定时器队列（Ducking 确定性单测注入面；Ducking 任一时刻至多 1 个挂起定时器）。 */
function fakeTimers(): {
  host: { setTimer(fn: () => void, ms: number): unknown; clearTimer(handle: unknown): void };
  seenMs: number[];
  /** 运行当前唯一挂起定时器（无挂起则抛错，防测试静默空转）。 */
  runOne(): void;
  run(id: number): void;
  size(): number;
} {
  const pending = new Map<number, { fn: () => void; ms: number }>();
  const seenMs: number[] = [];
  let nextId = 1;
  return {
    host: {
      setTimer(fn, ms) {
        const id = nextId++;
        seenMs.push(ms);
        pending.set(id, { fn, ms });
        return id;
      },
      clearTimer(handle) {
        pending.delete(handle as number);
      },
    },
    seenMs,
    runOne() {
      const first = pending.keys().next();
      if (first.done) throw new Error('fakeTimers: 没有挂起定时器（测试序与实现序不符）');
      this.run(first.value);
    },
    run(id: number) {
      const t = pending.get(id);
      pending.delete(id);
      t?.fn();
    },
    size: () => pending.size,
  };
}

/** 最近一条循环源的包络 gain（stop/重启后旧 gain 失效，必须按最新源取）。 */
function lastLoopEnv(rec: Recorder): FakeGain {
  const loops = rec.sources.filter((s) => s.loop);
  return loops[loops.length - 1]!.connected[0] as FakeGain;
}

describe('[WXG-T-1194] 素材轨纠偏：乘 voice.gain + 绕过二次滤波（spec S1）', () => {
  it('素材轨 env.gain = volume × voice.gain，且直连 bus（不进 voice.filter）', () => {
    const { ctx, rec, decoded } = fakeDecodeCtx('callback');
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES);
    b.unlock();
    b.play('sfx_asset_g', { volume: 1, loop: false });
    const src = shotSources(rec)[0]!;
    expect(src.buffer).toBe(decoded);
    const env = src.connected[0] as FakeGain;
    expect(env.gain.value).toBeCloseTo(0.25, 6); // 1 × 0.25 × 密度因子 1.0
    // env 直连的是 bus gain（bus gain 直连 destination），⛔ 不是 lowpass filter。
    const out = env.connected[0] as FakeGain;
    expect(rec.filters).toHaveLength(0);
    expect(out.connected).toContain(ctx.destination as never);
  });

  it('素材轨乘调用方 volume：volume 0.5 ⇒ env = 0.5 × 0.25', () => {
    const { ctx, rec } = fakeDecodeCtx('callback');
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES);
    b.unlock();
    b.play('sfx_asset_g', { volume: 0.5, loop: false });
    const env = (shotSources(rec)[0]!.connected[0]) as FakeGain;
    expect(env.gain.value).toBeCloseTo(0.125, 6);
  });

  it('合成回退轨不双乘 voice.gain，且仍走 voice.filter（逐字旧路径）', () => {
    const { ctx, rec } = fakeAudio();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES);
    b.unlock();
    b.play('sfx_synth_g', { volume: 1, loop: false });
    const src = shotSources(rec)[0]!;
    expect(pcmBuffers(rec)).toHaveLength(1); // 走了合成渲染
    const env = src.connected[0] as FakeGain;
    expect(env.gain.value).toBeCloseTo(1, 6); // 只乘 volume；gain 0.5 已烘进 buffer
    expect(env.connected[0]).toBe(rec.filters[0]); // 进 lowpass
  });
});

describe('[WXG-T-1194] 并发密度衰减（180ms 窗 4 槽环，spec S1）', () => {
  it('4 连发增益因子依次 1.0 → 0.88 → 0.78 → 0.70；越过 180ms 静默窗恢复 1.0', () => {
    const { ctx, rec } = fakeAudio();
    let now = 1000;
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, { nowMs: () => now });
    b.unlock();
    for (const gap of [0, 10, 20, 30]) {
      now = 1000 + gap;
      b.play('sfx_short', { volume: 1, loop: false });
    }
    const shots = shotSources(rec);
    expect(shots).toHaveLength(4);
    const gains = shots.map((s) => (s.connected[0] as FakeGain).gain.value);
    expect(gains[0]).toBeCloseTo(1, 6);
    expect(gains[1]).toBeCloseTo(0.88, 6);
    expect(gains[2]).toBeCloseTo(0.78, 6);
    expect(gains[3]).toBeCloseTo(0.7, 6);
    now = 1300; // 距上一次起播 270ms > 180ms 窗
    b.play('sfx_short', { volume: 1, loop: false });
    const fifth = shotSources(rec)[4]!;
    expect((fifth.connected[0] as FakeGain).gain.value).toBeCloseTo(1, 6);
  });

  it('music 一次性音不计入并发环（只有非 music 起播推进密度）', () => {
    const { ctx, rec } = fakeAudio();
    let now = 1000;
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, { nowMs: () => now });
    b.unlock();
    b.play('sfx_short', { volume: 1, loop: false }); // 非 music #1（登记）
    now = 1010;
    b.play('bgm_loop', { volume: 1, loop: false }); // music 一次性音（不登记）
    now = 1020;
    b.play('sfx_short', { volume: 1, loop: false }); // 若 music 占槽 ⇒ recent=2 ⇒ 0.78
    const shots = shotSources(rec);
    expect(shots).toHaveLength(3);
    const gains = shots.map((s) => (s.connected[0] as FakeGain).gain.value);
    expect(gains[0]).toBeCloseTo(1, 6);
    expect(gains[1]).toBeCloseTo(0.88, 6); // music 自身也按非 music 历史取因子
    expect(gains[2]).toBeCloseTo(0.88, 6); // 判别点：music 未占槽 ⇒ recent 仍 = 1
  });
});

describe('[WXG-T-1194] BD-51 安全轻量 BGM Ducking（spec S1/S2）', () => {
  it('短音（durationMs < 300）不触发 Ducking；长音压 BGM 0.70× 且不重启播放位置', () => {
    const { ctx, rec } = fakeAudio();
    const timers = fakeTimers();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, timers.host);
    b.unlock();
    b.play('bgm_loop', { volume: 1, loop: true });
    const env = lastLoopEnv(rec);
    expect(env.gain.value).toBeCloseTo(0.3, 6);
    b.play('sfx_short', { volume: 1, loop: false });
    expect(timers.size()).toBe(0);
    expect(env.gain.value).toBeCloseTo(0.3, 6);
    b.play('sfx_long', { volume: 1, loop: false });
    expect(env.gain.value).toBeCloseTo(0.3 * 0.7, 6); // 静态压低至 0.70×
    expect(timers.size()).toBe(1); // 仅 hold 定时器
    const loops = rec.sources.filter((s) => s.loop);
    expect(loops).toHaveLength(1);
    expect(loops[0]!.starts).toHaveLength(1); // ⛔ 不重启播放位置
  });

  it('hold = min(durationMs, 600)：400ms 长音 hold 400ms', () => {
    const { ctx } = fakeAudio();
    const timers = fakeTimers();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, timers.host);
    b.unlock();
    b.play('bgm_loop', { volume: 1, loop: true });
    b.play('sfx_long', { volume: 1, loop: false });
    expect(timers.seenMs).toEqual([400]);
  });

  it('hold 结束后 4 步 × 100ms 线性恢复 0.775 → 0.85 → 0.925 → 1.0', () => {
    const { ctx, rec } = fakeAudio();
    const timers = fakeTimers();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, timers.host);
    b.unlock();
    b.play('bgm_loop', { volume: 1, loop: true });
    const env = lastLoopEnv(rec);
    b.play('sfx_long', { volume: 1, loop: false });
    expect(env.gain.value).toBeCloseTo(0.3 * 0.7, 6);
    timers.runOne(); // hold 到期（本身不改电平）⇒ 恢复链第 1 步挂起
    expect(env.gain.value).toBeCloseTo(0.3 * 0.7, 6);
    timers.runOne(); // 第 1 步 @+100ms
    expect(env.gain.value).toBeCloseTo(0.3 * 0.775, 6);
    timers.runOne();
    expect(env.gain.value).toBeCloseTo(0.3 * 0.85, 6);
    timers.runOne();
    expect(env.gain.value).toBeCloseTo(0.3 * 0.925, 6);
    timers.runOne();
    expect(env.gain.value).toBeCloseTo(0.3, 6); // 第 4 步 ⇒ 1.0×
    expect(timers.size()).toBe(0); // 链自然耗尽，无悬空回调
    expect(timers.seenMs).toEqual([400, 100, 100, 100, 100]);
  });

  it('恢复期连续重触发：取消旧恢复链并重置 holdMs，绝不提前抬升', () => {
    const { ctx, rec } = fakeAudio();
    const timers = fakeTimers();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, timers.host);
    b.unlock();
    b.play('bgm_loop', { volume: 1, loop: true });
    const env = lastLoopEnv(rec);
    b.play('sfx_long', { volume: 1, loop: false });
    timers.runOne(); // hold 到期 ⇒ 恢复链挂起
    timers.runOne(); // 第 1 步 ⇒ 0.775
    expect(env.gain.value).toBeCloseTo(0.3 * 0.775, 6);
    b.play('sfx_long', { volume: 1, loop: false }); // 重触发：取消恢复链 + 重置 holdMs
    expect(env.gain.value).toBeCloseTo(0.3 * 0.7, 6); // 立即压回 0.70（不提前抬升）
    expect(timers.seenMs[timers.seenMs.length - 1]).toBe(400); // 新 hold 重置
    timers.runOne(); // 新 hold 到期
    for (let i = 0; i < 4; i++) timers.runOne(); // 4 步走完
    expect(env.gain.value).toBeCloseTo(0.3, 6);
    expect(timers.size()).toBe(0);
  });

  it('Ducking 期间 stop(bgm) / suspend() / stopAll() 清空定时器并复位 1.0（零悬空回调、零抛错）', () => {
    const { ctx, rec } = fakeAudio();
    const timers = fakeTimers();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, timers.host);
    b.unlock();
    b.play('bgm_loop', { volume: 1, loop: true });
    let env = lastLoopEnv(rec);

    b.play('sfx_long', { volume: 1, loop: false });
    expect(env.gain.value).toBeCloseTo(0.3 * 0.7, 6);
    expect(() => b.stop('bgm_loop')).not.toThrow();
    expect(timers.size()).toBe(0);
    b.play('bgm_loop', { volume: 1, loop: true }); // 重起 BGM 验证复位
    env = lastLoopEnv(rec);
    expect(env.gain.value).toBeCloseTo(0.3, 6); // 复位 1.0

    b.play('sfx_long', { volume: 1, loop: false });
    expect(() => b.suspend()).not.toThrow();
    expect(timers.size()).toBe(0);
    b.resume();
    b.play('bgm_loop', { volume: 1, loop: true });
    env = lastLoopEnv(rec);
    expect(env.gain.value).toBeCloseTo(0.3, 6);

    b.play('sfx_long', { volume: 1, loop: false });
    expect(() => b.stopAll()).not.toThrow();
    expect(timers.size()).toBe(0);
    b.play('bgm_loop', { volume: 1, loop: true });
    env = lastLoopEnv(rec);
    expect(env.gain.value).toBeCloseTo(0.3, 6);
  });

  it('Ducking 只认活跃 music 循环：无 BGM 时长音照常发声、不挂定时器', () => {
    const { ctx, rec } = fakeAudio();
    const timers = fakeTimers();
    const b = new SynthAudioBackend(() => ctx, CALM_VOICES, timers.host);
    b.unlock();
    b.play('sfx_long', { volume: 1, loop: false });
    expect(timers.size()).toBe(0);
    expect(shotSources(rec)).toHaveLength(1);
  });
});

// ───────────────────────── [WXG-T-1259] 解锁静音预热（真机「音效有点延迟」首响对策）
// 动机：weapp 的 BGM 走 assetFile → InnerAudioContext（原生播放器管线），WebAudioContext
// 侧在首个真实 SFX 的 start() 之前从未起过流 ⇒ 管线冷启动成本全落在第一次点击。
// 判据边界同本文件头注：只证结构（起了一个什么源），不证「真机快了多少 ms」（[R]）。
describe('[WXG-T-1259] 解锁静音预热', () => {
  function warmupSources(rec: Recorder): FakeBufferSource[] {
    return rec.sources.filter((s) => !s.loop && s.buffer !== null && s.buffer.length === WARMUP_FRAMES);
  }

  it('unlock() 起一个 WARMUP_FRAMES 全零静音源：无参 start、直连 destination、不建 gain/filter', () => {
    const { ctx, rec } = fakeAudio();
    const b = new SynthAudioBackend(() => ctx, VOICES);
    expect(rec.sources).toHaveLength(0); // 构造/解锁前零源
    b.unlock();
    const warm = warmupSources(rec);
    expect(warm).toHaveLength(1);
    const buf = warm[0]!.buffer as FakeBuffer;
    let nonzero = 0;
    for (let i = 0; i < buf.data.length; i++) if (buf.data[i] !== 0) nonzero++;
    expect(nonzero).toBe(0); // 静音保证：显式归零，不赌 runtime createBuffer 默认值
    expect(warm[0]!.starts).toHaveLength(1);
    expect(warm[0]!.starts[0]).toBeUndefined(); // BD-51 同款：无参 start()
    expect(warm[0]!.connected[0]).toBe(ctx.destination); // 不过 bus，不白建总线
    expect(rec.gains).toHaveLength(0);
    expect(rec.filters).toHaveLength(0);
    expect(b.activeLoops()).toEqual([]); // 预热不是 loop，不进期望态
  });

  it('预热幂等：重复 unlock() 不起第二个预热源；stopAll() 把它一并停掉', () => {
    const h = makeBackend();
    expect(warmupSources(h.rec)).toHaveLength(1);
    h.backend.unlock();
    h.backend.unlock();
    expect(warmupSources(h.rec)).toHaveLength(1);
    h.backend.stopAll();
    expect(warmupSources(h.rec)[0]!.stops.length).toBeGreaterThan(0);
  });
});

describe('分包预载竞态门控与 InnerAudio onError 注册顺序', () => {
  const SUBPKG_VOICES: AudioVoices = {
    bgm_main: {
      durationMs: 4000,
      loopMs: 4000,
      bus: 'music',
      gain: 0.3,
      assetFile: 'subpackages/audio/bgm_menu.mp3',
      notes: [{ freq: 300, durMs: 4000 }],
    },
  };

  function makeFakeInner(events: string[]): SynthInnerAudio & { played: number; destroyed: number; triggerError: (msg: string) => void } {
    let errCb: ((msg: string) => void) | null = null;
    const inner: SynthInnerAudio & { played: number; destroyed: number; triggerError: (msg: string) => void } = {
      src: '',
      loop: false,
      volume: 1,
      played: 0,
      destroyed: 0,
      play() {
        events.push('play');
        inner.played += 1;
      },
      onError(cb) {
        events.push('onError');
        errCb = cb;
      },
      pause() {
        events.push('pause');
      },
      stop() {
        events.push('stop');
      },
      destroy() {
        events.push('destroy');
        inner.destroyed += 1;
      },
      triggerError(msg: string) {
        errCb?.(msg);
      },
    };
    return inner;
  }

  it('pending 期间 unlock + play 不提前建播放器也不落合成；resolveSubpackage(true) 后立即起播真实 MP3', () => {
    const { ctx, rec } = fakeAudio();
    const events: string[] = [];
    const created: ReturnType<typeof makeFakeInner>[] = [];
    const b = new SynthAudioBackend(
      () => ctx,
      SUBPKG_VOICES,
      {},
      () => {
        const inner = makeFakeInner(events);
        created.push(inner);
        return inner;
      },
    );
    b.markSubpackagePending('audio');
    b.unlock();
    b.play('bgm_main', { volume: 0.8, loop: true });
    expect(created).toHaveLength(0);
    expect(rec.sources.filter((s) => s.loop)).toHaveLength(0);

    b.resolveSubpackage('audio', true);
    expect(created).toHaveLength(1);
    expect(created[0]!.src).toBe('subpackages/audio/bgm_menu.mp3');
    expect(created[0]!.played).toBe(1);
    expect(rec.sources.filter((s) => s.loop)).toHaveLength(0);
    expect(b.activeLoops()).toEqual(['bgm_main']);
  });

  it('pending 期间 unlock + play，resolveSubpackage(false) 后立即回退合成循环（不静音）', () => {
    const { ctx, rec } = fakeAudio();
    const created: ReturnType<typeof makeFakeInner>[] = [];
    const b = new SynthAudioBackend(
      () => ctx,
      SUBPKG_VOICES,
      {},
      () => {
        const inner = makeFakeInner([]);
        created.push(inner);
        return inner;
      },
    );
    b.markSubpackagePending('audio');
    b.unlock();
    b.play('bgm_main', { volume: 0.8, loop: true });
    expect(created).toHaveLength(0);

    b.resolveSubpackage('audio', false);
    expect(created).toHaveLength(0);
    expect(rec.sources.filter((s) => s.loop)).toHaveLength(1);
    expect(b.activeLoops()).toEqual(['bgm_main']);
  });

  it('inner.onError 必须在 inner.play() 之前注册，且同步 play() 抛错时安全回退合成', () => {
    const { ctx, rec } = fakeAudio();
    const events: string[] = [];
    const b = new SynthAudioBackend(
      () => ctx,
      SUBPKG_VOICES,
      {},
      () => makeFakeInner(events),
    );
    b.unlock();
    b.play('bgm_main', { volume: 0.9, loop: true });
    expect(events.indexOf('onError')).toBeGreaterThanOrEqual(0);
    expect(events.indexOf('onError')).toBeLessThan(events.indexOf('play'));

    const { ctx: ctx2, rec: rec2 } = fakeAudio();
    const events2: string[] = [];
    const b2 = new SynthAudioBackend(
      () => ctx2,
      SUBPKG_VOICES,
      {},
      () => {
        const inner = makeFakeInner(events2);
        inner.play = () => {
          events2.push('play-throw');
          throw new Error('sync fail');
        };
        return inner;
      },
    );
    b2.unlock();
    b2.play('bgm_main', { volume: 0.9, loop: true });
    expect(events2).toEqual(['onError', 'play-throw', 'destroy']);
    expect(rec2.sources.filter((s) => s.loop)).toHaveLength(1);
    expect(rec.sources.filter((s) => s.loop)).toHaveLength(0);
  });

  it('分包曾失败回退合成后，resolveSubpackage(true) 会清掉旧黑名单并自动升级回文件路线', () => {
    const { ctx, rec } = fakeAudio();
    const created: ReturnType<typeof makeFakeInner>[] = [];
    const b = new SynthAudioBackend(
      () => ctx,
      SUBPKG_VOICES,
      {},
      () => {
        const inner = makeFakeInner([]);
        created.push(inner);
        return inner;
      },
    );
    b.unlock();
    b.play('bgm_main', { volume: 0.8, loop: true });
    expect(created).toHaveLength(1);
    created[0]!.triggerError('errCode=10002 not ready yet');
    expect(rec.sources.filter((s) => s.loop)).toHaveLength(1);

    b.resolveSubpackage('audio', true);
    expect(created).toHaveLength(2);
    expect(created[1]!.played).toBe(1);
    expect(b.activeLoops()).toEqual(['bgm_main']);
  });
});
