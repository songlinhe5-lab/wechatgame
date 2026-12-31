/**
 * audio-synth.ts — 程序化音频合成引擎（WXG-T-096 / BD-05b，audio-spec §6.2 需求单）。
 *
 * 存在的理由：本仓库承诺 **主包内零音频文件**（`systems-index §3.12` 选型 + 判据
 * A05-25「产物内音频资产文件数 = 0、音频占用 = 0 KB」）⇒ 声音只能在运行时合成。
 * 本文件是那份「怎么合成」的**引擎**，而「每个 clip 长什么样」由游戏侧的 voice 表
 * 提供（`Game.audioVoices`，ADR-0013）——框架不认识 `sfx_place` 这类玩法 id。
 *
 * 住在这里而不是 `core/audio/audio.ts`：引擎必须触碰 `AudioContext`，而 L2 禁止
 * `core/**` 依赖 DOM / `wx`（`control-manifest.md`）。core 只留数据类型。
 *
 * ── 七项需求单的落点（audio-spec §6.2，正文摘要）─────────────────────────
 *  ① 实现 `AudioBackend` 三方法 + context 生命周期 → 本类 + `_ensureContext()`
 *  ② `play()` 对 loop clip **幂等**（A05-22）→ `_loops` 表：同一 id 已在播即直接返回，
 *     不重启缓冲位置
 *  ③ 按 bus 分增益组 → `_busNode()` 建 Music/SFX/UI 三条 gain 链；**增益一律 1**，
 *     因为 §3.12 把 `AUDIO_BUS_GAIN_*` 冻成 `[TODO]`（伪 dB 比静音更糟）
 *  ④ 可选 `setVolume(clipId, v)` → 本文件提供（ducking 的前置），core 暂不调用
 *  ⑤ priority/steal → **未做**（P2）。audio-events §3.1 已核算同帧最坏情形 ≤4 <
 *     `AUDIO_MAX_PER_FRAME=6` ⇒ MVP 用「入队序 + 限流」即无损，无需抢占
 *  ⑥ 节点复用满足热路径零分配 → 见下方「分配面」一节，**含一处诚实让步**
 *  ⑦ weapp 对偶实现 + iOS 解锁/退后台恢复 → `platform/weapp.ts`（本引擎按最小
 *     API 子集编程，两边共用）
 *
 * ── 分配面（⑥ 的诚实边界）──────────────────────────────────────────────
 *  Web Audio 的 `BufferSource` 是**一次性**节点（stop 后不可重启），所以「每次发声
 *  零分配」在该 runtime 下做不到。可复用的全部只建一次：三条 bus gain、每 clip 的
 *  filter、每 clip 的一次性渲染 buffer（WXG-T-162 后噪声也烘进去，不再单存 250 ms
 *  噪声块）、BGM 循环 buffer。一次性 clip 同 id 只渲染一次即缓存，剩下的短命节点
 *  = 每次发声一个 BufferSource + 一条包络 gain，数量由 `maxPerFrame`（冻结 = 6，
 *  §3.12 `AUDIO_MAX_PER_FRAME`）限界。真机 CPU 结论待 `[R]`（A05-27）。
 *
 * ── 自动播放解锁（audio-spec §4.4）─────────────────────────────────────
 *  context **不在构造时创建**。首次真实手势（`unlock()`，由平台侧监听器触发）才
 *  建；在那之前：一次性音效直接丢弃（autoplay policy 下本就无声，不是缺陷），
 *  loop 请求记入 `_wantedLoops`（**期望态**，与「正在播」的 `_loops` 分开），
 *  解锁瞬间补起 ⇒ BOOT 期的 `bgm_main` 不会丢。退后台 `suspend()` 只停「正在播」，
 *  期望态不动，回前台 `resume()` 据此补起（需求单第 7 项的 web 侧对偶）。
 *
 * ── 一次性音效一律**离线渲染成 buffer**（WXG-T-162 / 真机 BD-51）───────────
 *  旧实现用 OscillatorNode + `start(currentTime + offset)` + gain 的
 *  setValueAtTime / linearRampToValueAtTime 包络。微信 iOS 端
 *  `wx.createWebAudioContext().currentTime` 恒为 0、自动化时间轴不推进 ⇒
 *  所有依赖定时启动 / 斜坡的节点永远停在起始增益（≈ 0）——真机实测正是
 *  「BGM（离线 buffer + 静态增益 + 无参 start()）有声、全部一次性 SFX 静音」
 *  的分叉。现引擎**只允许**该存活配方：一次性 clip 预渲染成每 clip 缓存的
 *  PCM buffer（波形 / 滑音 / 多音 / 噪声 / 包络全部 CPU 侧算完），播放时
 *  BufferSource + 静态 gain + `start()` 无参。不得再引入任何
 *  AudioParam 时间自动化或 `start(when > 0)`。
 */

import { createRng } from '../core/math/rng.js';
import type {
  AudioBackend,
  AudioBus,
  AudioNote,
  AudioVoice,
  AudioVoices,
} from '../core/audio/audio.js';

/** ── 最小 Web Audio 结构面（同时兼容 `wx.createWebAudioContext()` 的子集）──── */

export interface SynthParam {
  value: number;
}

export interface SynthNode {
  connect(target: SynthNode): unknown;
  disconnect?(): void;
}

export interface SynthGain extends SynthNode {
  gain: SynthParam;
}

export interface SynthFilter extends SynthNode {
  type: string;
  frequency: SynthParam;
}

export interface SynthBuffer {
  readonly length: number;
  readonly sampleRate: number;
  readonly numberOfChannels?: number;
  getChannelData(channel: number): Float32Array;
}

export interface SynthBufferSource extends SynthNode {
  buffer: SynthBuffer | null;
  loop: boolean;
  playbackRate?: SynthParam;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface SynthContext extends SynthNode {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state?: string;
  readonly destination: SynthNode;
  createGain(): SynthGain;
  createBiquadFilter?(): SynthFilter;
  createBufferSource?(): SynthBufferSource;
  createBuffer?(channels: number, length: number, sampleRate: number): SynthBuffer;
  /**
   * 素材路线用（v1.52）。签名同时兼容两种 runtime：
   * 现代 Promise 式 `decodeAudioData(buf) → Promise<AudioBuffer>` 与
   * 旧回调式 `decodeAudioData(buf, success, error)`（微信 WebAudioContext 属后者一族）。
   */
  decodeAudioData?(
    data: ArrayBuffer,
    success?: (buffer: SynthBuffer) => void,
    error?: () => void,
  ): unknown;
  resume?(): unknown;
}

/**
 * 平台原生播放器最小面（长音频走这条，见 `AudioVoice.assetFile`）。
 * 只要求这 6 个成员：weapp `InnerAudioContext` 与 web `HTMLAudioElement` 都能一次适配，
 * 多出来的能力一概不要 —— 适配层越薄，两个平台的差异越少。
 */
export interface SynthInnerAudio {
  src: string;
  loop: boolean;
  volume: number;
  play(): void;
  stop(): void;
  /**
   * 可选：注册错误回调。**必须有**，否则"文件不存在/路径不对/格式不支持"这类失败在真机上是
   * 完全静默的（本次「手机没背景音乐」就是这么发现的）。回调参数是要进日志的原因文本。
   */
  onError?(cb: (message: string) => void): void;
  /**
   * 可选：退后台用 pause 而不是 stop+destroy。少一个实例就少一次整曲重下
   * （实测一次「失焦→回前台」用 stop 路线会再拉 721 KB）。缺此方法则回退 stop+destroy。
   */
  pause?(): void;
  /** 必须释放：weapp 的 InnerAudioContext 是原生实例，不 destroy 会漏。 */
  destroy(): void;
}

/** 引擎向宿主回报异常的出口（平台侧接到 `platform.log`，测试侧接收集器）。 */
export interface SynthHost {
  warn?(message: string): void;
  /** 可选单调时钟（ms，默认 Date.now），供并发密度衰减单测注入。 */
  nowMs?(): number;
  /** 可选定时器注入（默认 globalThis.setTimeout/clearTimeout），供 Ducking 确定性单测。 */
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
}

/** 一次性源的跟踪环容量：`maxPerFrame`(6) 下发面，留足余量且**只分配一次**。 */
const ACTIVE_RING = 48;
/** 电平地板（0 会让依赖对数的实现出问题，也听不出差别）。 */
const EPS = 0.0001;
/**
 * [WXG-T-1259] 解锁预热静音缓冲帧数（44.1 kHz 下 ≈ 5.8 ms）。
 * 只求把 `WebAudioContext` 的输出管线拨热——weapp 的 BGM 走 `assetFile` →
 * `InnerAudioContext`（原生播放器，另一条管线），**首个真实 SFX 的
 * `start()` 才是 WebAudio 侧第一次起流**，管线冷启动成本全部落在那一下
 * 点击上（真机实测「音效有点延迟」的可见成分之一）。预热源全零、直连
 * destination、无参 `start()`，符合 BD-51 存活配方且听感为零。
 */
export const WARMUP_FRAMES = 256;

// ── [WXG-T-1194] 并发密度衰减（180ms 窗连发自动微降增益防削波）与 BD-51 安全轻量
// BGM Ducking 的常量面。全部为引擎内部实现参数（非玩法调参，不进 §3）。
/** 密度统计窗（ms）：近 180ms 内已起播的非 music 一次性音计入并发数。 */
const DENSITY_WINDOW_MS = 180;
/** 密度时间戳环容量（零分配 4 槽，只统计最近 4 次起播）。 */
const DENSITY_RING = 4;
/** Ducking 触发的 SFX 最短时长（ms）：短瞬态不压 BGM（听感无收益、定时器净开销）。 */
const DUCK_MIN_DURATION_MS = 300;
/** Ducking 压低倍率（≈ -3.1 dB）：静态写 `.value` / `inner.volume`，零 AudioParam 自动化。 */
const DUCK_FACTOR = 0.7;
/** Ducking 保持期上限（ms）= `Math.min(voice.durationMs, 600)` 的钳顶。 */
const DUCK_HOLD_MAX_MS = 600;
/** 恢复步长（ms）：hold 结束后分 4 步 × 100ms 线性恢复（总 400ms）。 */
const DUCK_RECOVER_STEP_MS = 100;
/** 4 步恢复目标电平（0.70 → 1.0 线性等分）。 */
const DUCK_RECOVER_STEPS: readonly number[] = [0.775, 0.85, 0.925, 1.0];

interface ActiveShot {
  readonly node: SynthBufferSource;
  readonly clipId: string;
  readonly endAt: number;
}

/** 正在播的循环曲：留着 env 与基准电平，`setVolume` 才能**当场**生效（需求单第 4 项）。 */
interface ActiveLoop {
  readonly src: SynthBufferSource;
  readonly env: SynthGain;
  /** 调用方请求的电平（**未**乘 clipGain）；clipGain 由 `_clipVolume` 单独可改。 */
  readonly base: number;
  readonly voice: AudioVoice;
}

/** 单位相位 → 波形样本（离线渲染用，四波形对齐 WebAudio 同名振荡器的近似形状）。 */
/** 自带 base64 解码（不依赖 Buffer/atob —— weapp runtime 两者都不保证有）。 */
function base64Bytes(dataUri: string): Uint8Array | null {
  const b64 = dataUri.slice(dataUri.indexOf(',') + 1).replace(/\s+/g, '');
  if (!b64) return null;
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < A.length; i++) lookup[A.charCodeAt(i)] = i;
  const out = new Uint8Array(Math.floor((b64.length * 3) / 4));
  let o = 0, acc = 0, bits = 0;
  for (let i = 0; i < b64.length; i++) {
    const c = b64.charCodeAt(i);
    const v = c < 256 ? lookup[c] : -1;
    if (v < 0) continue; // '=' 与任何非法字符都跳过
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  // 必须是 slice（拷贝出精确长度的独立 buffer）：subarray 的 .buffer 仍按 3/4 估算超额分配，
  // 而 decodeAudioData 拿到的是**整个 ArrayBuffer**，尾部垃圾会让解码器报 "Unable to decode"。
  return o > 0 ? out.slice(0, o) : null;
}

function sampleWave(wave: string, phase: number): number {
  const p = phase - Math.floor(phase);
  if (wave === 'square') return p < 0.5 ? 1 : -1;
  if (wave === 'sawtooth') return 2 * p - 1;
  if (wave === 'triangle') return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
  return Math.sin(2 * Math.PI * p);
}

/** 识别 `subpackages/<name>/...` 形式的音频资源所属分包名；非分包路径返回 null。 */
function subpackageOfAsset(src?: string): string | null {
  const m = /^subpackages\/([^/]+)\//.exec(src ?? '');
  return m ? m[1]! : null;
}

export class SynthAudioBackend implements AudioBackend {
  private _ctx: SynthContext | null = null;
  private _unlocked = false;
  private readonly _buses = new Map<AudioBus, SynthGain>();
  private readonly _filters = new Map<string, SynthFilter>();
  /** clipId → 正在播的 loop 源（幂等契约 A05-22 的判据面）。 */
  private readonly _loops = new Map<string, ActiveLoop>();
  /** clipId → 期望电平（调用方基准值）：**正在播**与否都成立（解锁补起、退后台恢复的判据面）。 */
  private readonly _wantedLoops = new Map<string, number>();
  private readonly _active: (ActiveShot | null)[] = new Array(ACTIVE_RING).fill(null);
  private _activeSlot = 0;
  /** clipId → 渲染好的一次性缓冲（BD-51 存活配方，同 clip 复用）。 */
  private readonly _shotBuffers = new Map<string, SynthBuffer>();
  /** clipId → 渲染好的循环缓冲（无缝 loop，§3.2）。 */
  private readonly _loopBuffers = new Map<string, SynthBuffer>();
  /** clipId → 已解码的**素材** buffer（v1.52 改判：预制音频优先于运行时合成）。 */
  private readonly _assetBuffers = new Map<string, SynthBuffer>();
  private _assetsStarted = false;
  /** [WXG-T-1259] 解锁预热已做过（幂等；重复 unlock 不再起第二个静音源）。 */
  private _warmed = false;
  /** clipId → 正在播的原生播放器实例（文件路线，§4.1 v1.52 分流）。 */
  private readonly _inner = new Map<string, SynthInnerAudio>();
  /** 退后台暂停中的文件循环（期望态仍在 `_wantedLoops`，回前台原地续播，不重建实例）。 */
  private readonly _innerPaused = new Set<string>();
  /** 运行期报错过的文件 clip ⇒ 此后不再走文件路线（避免反复失败与递归重起）。 */
  private readonly _fileFailed = new Set<string>();
  /** 仍在异步加载中的音频分包（未就绪前暂缓打开文件，避免误入 `_fileFailed`）。 */
  private readonly _pendingSubpackages = new Set<string>();
  /** 已确认预载失败的音频分包（直接走合成回退，不静音）。 */
  private readonly _failedSubpackages = new Set<string>();
  private readonly _warned = new Set<string>();
  private readonly _clipVolume = new Map<string, number>();
  /** [WXG-T-1194] BGM Ducking 当前倍率（1.0 = 无 ducking；静态值，绝不进时间轴自动化）。 */
  private _musicDuck = 1;
  /** Ducking 保持期定时器（`_triggerDuck` 登记，`_resetDuck`/重触发清理）。 */
  private _duckHoldTimer: unknown = null;
  /** Ducking 恢复步定时器（链式 4 步，重触发即取消 ⛔ 绝不提前抬升）。 */
  private _duckStepTimer: unknown = null;
  /** [WXG-T-1194] 并发密度时间戳环（零分配 4 槽，只记非 music 一次性音起播时刻）。 */
  private readonly _densityTimes = new Float64Array(DENSITY_RING);
  private _densitySlot = 0;

  constructor(
    private readonly _openContext: () => SynthContext | null,
    private readonly _voices: AudioVoices,
    private readonly _host: SynthHost = {},
    /** 长音频工厂；不传 ⇒ `assetFile` 一律回退合成路线（不静音）。 */
    private readonly _openInnerAudio?: (src: string) => SynthInnerAudio | null,
  ) { }

  /** 已创建并解锁的 context（诊断/测试用；构造期不得有声音资源）。 */
  get contextReady(): boolean {
    return this._ctx !== null;
  }

  /** 正在循环的 clip id 列表（测试与 `[B]` 道次取证用）。 */
  activeLoops(): string[] {
    // 两条通路互斥（文件起成功就不会进 `_loops`），故不需去重；
    // 也不用 `[...map.keys()]` —— ES5 展开门（check:es5spread）禁止。
    const out: string[] = [];
    this._inner.forEach((_v, id) => out.push(id));
    this._loops.forEach((_v, id) => out.push(id));
    return out;
  }

  /** 声明某音频分包正在预载：就绪前暂缓打开该分包下的 `assetFile`，防止竞态报错永久拉黑。 */
  markSubpackagePending(name: string): void {
    if (!name) return;
    this._pendingSubpackages.add(name);
    this._failedSubpackages.delete(name);
  }

  /** 分包预载完成通知：成功则清除该分包下旧失败记录并自动升级/起播期望中的真实 MP3；失败则立即回退合成。 */
  resolveSubpackage(name: string, ok: boolean): void {
    if (!name) return;
    this._pendingSubpackages.delete(name);
    if (ok) {
      this._failedSubpackages.delete(name);
      const failed = Array.from(this._fileFailed);
      for (let i = 0; i < failed.length; i += 1) {
        const clipId = failed[i]!;
        if (subpackageOfAsset(this._voices[clipId]?.assetFile) === name) {
          this._fileFailed.delete(clipId);
        }
      }
      const ctx = this._ctx;
      if (!this._unlocked || !ctx) return;
      const wanted = Array.from(this._wantedLoops);
      for (let i = 0; i < wanted.length; i += 1) {
        const [clipId, base] = wanted[i]!;
        const voice = this._voices[clipId];
        if (!voice || subpackageOfAsset(voice.assetFile) !== name) continue;
        if (this._inner.has(clipId)) continue;
        if (this._loops.has(clipId)) {
          this.stop(clipId, { keepWanted: true });
        }
        this._startLoop(clipId, voice, base, ctx);
      }
      return;
    }
    this._failedSubpackages.add(name);
    if (this._unlocked && this._ctx) {
      this._startWantedLoops();
    }
  }

  /**
   * 首次用户手势（`pointerdown` / `touchstart`）。幂等。
   * 解锁前：一次性请求被丢弃、loop 请求进 `_wantedLoops` 排队（§4.4）。
   */
  unlock(): void {
    this._unlocked = true;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.resume && ctx.state === 'suspended') {
      try {
        ctx.resume();
      } catch {
        /* 有些 runtime 不允许重复 resume；忽略即可 */
      }
    }
    this._warmup(ctx);
    this._decodeAssets(ctx);
    this._startWantedLoops();
  }

  /**
   * [WXG-T-1259] 解锁即静音预热：起一段全零 buffer 源把输出管线拨热。
   * 动机（真机「音效有点延迟」的可见成分）：weapp 的 BGM 走 `assetFile` 文件路线
   * （`InnerAudioContext`，原生播放器管线），WebAudioContext 侧在首个真实 SFX 的
   * `start()` 之前**从未起过流**——音频输出单元冷启动的成本全部落在玩家第一次
   * 点击的那一下。预热源：全零样本（显式归零，不赌 runtime `createBuffer` 默认值）、
   * 直连 destination（不过 bus，不白建总线）、无参 `start()`（BD-51 同款），
   * 听感为零；登记进 `_active` 环（clipId 空 ⇒ 只被 `stopAll()` 扫到）。
   * 幂等：`_warmed` 只放行一次；回前台 `resume()` 不需要（loop 补起本身就是起流）。
   */
  private _warmup(ctx: SynthContext): void {
    if (this._warmed) return;
    this._warmed = true;
    const make = ctx.createBuffer;
    if (!make) return;
    let buffer: SynthBuffer | null = null;
    try {
      buffer = make.call(ctx, 1, WARMUP_FRAMES, ctx.sampleRate);
    } catch {
      return; // 预热是增益项，任何失败都静默让路（正常发声路径不受影响）
    }
    if (!buffer) return;
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 0;
    const src = ctx.createBufferSource?.();
    if (!src) return;
    src.buffer = buffer;
    src.loop = false;
    src.connect(ctx.destination);
    try {
      src.start();
    } catch {
      return;
    }
    this._track(src, '', ctx.currentTime + WARMUP_FRAMES / ctx.sampleRate);
  }

  /**
   * 解锁后解码素材（一次性、异步完成）。**解码失败不致命**：`_shotBuffer`/`_renderLoop`
   * 取不到素材就回退 notes 合成 ⇒ 游戏始终有声，且不产生「有文件却静音」的新缺陷。
   */
  private _decodeAssets(ctx: SynthContext): void {
    if (this._assetsStarted) return;
    this._assetsStarted = true;
    if (typeof ctx.decodeAudioData !== 'function') {
      this._warnOnce('runtime 无 decodeAudioData ⇒ 素材全部回退运行时合成（weapp 侧能力属 `[R]` 待验）');
      return;
    }
    for (const [clipId, voice] of Object.entries(this._voices)) {
      const asset = voice?.asset;
      if (!asset) continue;
      const bytes = base64Bytes(asset);
      if (!bytes) {
        this._warnOnce(`素材 base64 解析失败（clip=${clipId}）⇒ 回退合成`);
        continue;
      }
      const bytesBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      let settled = false;
      const done = (buffer: SynthBuffer): void => {
        if (settled) return;
        settled = true;
        const trimmed =
          voice.loopMs && voice.loopMs > 0 ? buffer : this._trimLeadingSilence(buffer, ctx);
        this._assetBuffers.set(clipId, trimmed);
        // loop 期望态可能已在解码完成前试过 ⇒ 补起一次（_startWantedLoops 幂等）
        this._startWantedLoops();
      };
      try {
        const r = ctx.decodeAudioData!(bytesBuf, done, (e?: unknown) => {
          if (settled) return;
          settled = true;
          this._warnOnce(`decodeAudioData 回调式失败（clip=${clipId}）⇒ 回退合成：${String(e)}`);
        });
        // Promise 式 runtime：部分浏览器回调与 Promise 会同时触发，由 settled 保证幂等
        if (r && typeof (r as Promise<SynthBuffer>).then === 'function') {
          (r as Promise<SynthBuffer>).then(done, (e: unknown) => {
            if (settled) return;
            settled = true;
            // 原因必须入日志：素材解码失败是静默回退，没有这行就永远查不到为什么
            this._warnOnce(`decodeAudioData promise 失败（clip=${clipId} bytes=${bytes.byteLength}）⇒ 回退合成：${String(e)}`);
          });
        }
      } catch (e) {
        this._warnOnce(`decodeAudioData 抛错（clip=${clipId}）⇒ 回退合成：${String(e)}`);
      }
    }
  }

  /**
   * 裁剪预解码一次性素材的 MP3 编码/解码前导静音头（典型 ~50ms @22.05kHz）：
   * 仅当头部静音 ≥ 5ms 且存在有效非零音频时才分配新缓冲并保留 2ms 淡入，
   * 既把「点击即发声」延迟压回 0ms，又略微降低驻留 PCM 内存。
   */
  private _trimLeadingSilence(buffer: SynthBuffer, ctx: SynthContext): SynthBuffer {
    const make = ctx.createBuffer;
    const sr = buffer.sampleRate;
    const len = buffer.length;
    if (typeof make !== 'function' || len <= 0 || sr <= 0) return buffer;
    try {
      const channels = Math.max(1, buffer.numberOfChannels ?? 1);
      let peak = 0;
      for (let c = 0; c < channels; c++) {
        const ch = buffer.getChannelData(c);
        for (let i = 0; i < ch.length; i++) {
          const a = Math.abs(ch[i]!);
          if (a > peak) peak = a;
        }
      }
      if (peak <= 0) return buffer;
      const th = peak * 0.01;
      let firstActive = len;
      for (let c = 0; c < channels; c++) {
        const ch = buffer.getChannelData(c);
        for (let i = 0; i < firstActive; i++) {
          if (Math.abs(ch[i]!) >= th) {
            firstActive = i;
            break;
          }
        }
      }
      const preSamples = Math.round(0.002 * sr);
      const trimStart = Math.max(0, firstActive - preSamples);
      const minTrim = Math.round(0.005 * sr);
      if (trimStart < minTrim || trimStart >= len) return buffer;
      const outLen = len - trimStart;
      const out = make.call(ctx, channels, outLen, sr);
      const fadeSamples = Math.min(outLen, Math.round(0.002 * sr));
      for (let c = 0; c < channels; c++) {
        const src = buffer.getChannelData(c);
        const dst = out.getChannelData(c);
        dst.set(src.subarray(trimStart));
        for (let i = 0; i < fadeSamples; i++) dst[i] = dst[i]! * (i / fadeSamples);
      }
      return out;
    } catch {
      return buffer;
    }
  }

  /** 回前台：补起期望中的 loop（不打断已解锁状态）。 */
  resume(): void {
    this._startWantedLoops();
  }

  /**
   * 退后台 / 切走（A05-27 的 `[R]` 半边；weapp `onHide`、web `visibilitychange` 接这里）。
   * 只停实际发声，**不清期望态** —— 否则回前台会「BGM 再也不响」。
   */
  suspend(): void {
    // 两条循环通路都要停：合成 loop 在 `_loops`，文件 loop 在 `_inner`。
    // 漏 `_inner` 的后果是「退后台 BGM 继续响」——判据 audio-synth.test「suspend 必须停文件路线」拦下过。
    // 文件路线优先 pause（保留实例与位置）：stop+destroy 会让回前台重建实例并**重下整曲**（实测 721 KB）。
    for (const [clipId, inner] of Array.from(this._inner)) {
      if (typeof inner.pause === 'function') {
        try {
          inner.pause();
          this._innerPaused.add(clipId);
        } catch {
          this.stop(clipId, { keepWanted: true });
        }
        continue;
      }
      this.stop(clipId, { keepWanted: true }); // 平台无 pause ⇒ 退回旧行为
    }
    for (const clipId of Array.from(this._loops.keys())) this.stop(clipId, { keepWanted: true });
    // [WXG-T-1194] 退后台 ⇒ Ducking 恢复定时器已无意义：清空并复位（回前台不提前抬升残留）。
    this._resetDuck();
  }

  private _startWantedLoops(): void {
    const ctx = this._ctx;
    if (!ctx) return;
    // 暂停中的文件实例原地续播（保留播放位置，且避免重新拉整曲）
    for (const clipId of Array.from(this._innerPaused)) {
      if (!this._wantedLoops.has(clipId)) {
        this._innerPaused.delete(clipId);
        continue;
      }
      const inner = this._inner.get(clipId);
      if (inner) {
        try {
          inner.play();
        } catch {
          /* 续播失败 ⇒ 下面按新建处理路径也不走，静音风险由 `[R]` 真机复核 */
        }
        this._innerPaused.delete(clipId);
      } else {
        this._innerPaused.delete(clipId);
      }
    }
    for (const [clipId, base] of Array.from(this._wantedLoops)) {
      if (this._loops.has(clipId) || this._inner.has(clipId)) continue;
      const voice = this._voices[clipId];
      if (voice) this._startLoop(clipId, voice, base, ctx);
    }
  }

  /**
   * 需求单第 4 项：per-clip 电平（ducking 前置）。core 目前不调用，留给后续。
   * 正在播的循环曲**当场**改 env 增益（不重启位置）；一次性音在下发时取值。
   */
  setVolume(clipId: string, volume: number): void {
    const v = volume < 0 ? 0 : volume > 1 ? 1 : volume;
    this._clipVolume.set(clipId, v);
    // [WXG-T-1194] 统一经 `_applyMusicVolumes` 刷新（含 Ducking 倍率，口径单一 K-174）。
    this._applyMusicVolumes();
  }

  play(clipId: string, opts: { volume: number; loop: boolean; rate?: number }): void {
    const voice = this._voices[clipId];
    if (!voice) {
      // 未登记 ⇒ **不发明音色**（框架里没有声音库，见 ADR-0013 的取舍）。
      this._warnOnce(`clip "${clipId}" 无 voice 登记 ⇒ 静默跳过（新增音效请先改 audio-events §1 与游戏侧 voice 表）`);
      return;
    }
    const ctx = this._unlocked ? this._ensureContext() : null;
    const volume = opts.volume * (this._clipVolume.get(clipId) ?? 1);
    if (opts.loop && voice.loopMs && voice.loopMs > 0) {
      // 期望态先记账（存**基准值**）：即便此刻没有 context，解锁/回前台时也要补起，
      // 且补起时读的是**当时**的 `setVolume` 结果。
      this._wantedLoops.set(clipId, opts.volume);
      if (ctx) this._startLoop(clipId, voice, opts.volume, ctx);
      return;
    }
    if (ctx) this._startOneShot(clipId, voice, volume, ctx, opts.rate ?? 1);
  }

  /** `keepWanted`：退后台停曲用 —— 停实际发声但保留「应该还在播」的事实。 */
  stop(clipId: string, opts: { keepWanted?: boolean } = {}): void {
    if (!opts.keepWanted) this._wantedLoops.delete(clipId);
    const loop = this._loops.get(clipId);
    if (loop) {
      this._loops.delete(clipId);
      try {
        loop.src.stop();
      } catch {
        /* 已结束的源 stop() 会抛；静音语义仍成立 */
      }
      loop.src.disconnect?.();
      loop.env.disconnect?.();
    }
    this._innerPaused.delete(clipId);
    const inner = this._inner.get(clipId);
    if (inner) {
      this._inner.delete(clipId);
      try {
        inner.stop();
      } catch {
        /* 已停的实例再 stop 会抛；静音语义仍成立 */
      }
      try {
        inner.destroy();
      } catch {
        /* 同上 */
      }
    }
    const ctx = this._ctx;
    const now = ctx ? ctx.currentTime : 0;
    for (let i = 0; i < this._active.length; i++) {
      const shot = this._active[i];
      if (!shot || shot.clipId !== clipId) continue;
      this._active[i] = null;
      try {
        shot.node.stop(now);
      } catch {
        /* 同上 */
      }
    }
    // [WXG-T-1194] 停 music clip（bgm）⇒ Ducking 随之终结：清定时器 + 复位 1.0。
    if ((this._voices[clipId]?.bus ?? 'sfx') === 'music') this._resetDuck();
  }

  stopAll(): void {
    for (const clipId of Array.from(this._inner.keys())) this.stop(clipId);
    for (const clipId of Array.from(this._loops.keys())) this.stop(clipId);
    for (let i = 0; i < this._active.length; i++) {
      const shot = this._active[i];
      if (!shot) continue;
      this._active[i] = null;
      try {
        shot.node.stop(this._ctx ? this._ctx.currentTime : 0);
      } catch {
        /* 同上 */
      }
    }
    this._resetDuck(); // [WXG-T-1194] 全停 ⇒ Ducking 定时器清空、倍率复位 1.0
  }

  /** 供平台侧做产物/运行时自检（零文件承诺的机读面）。 */
  static usesExternalFiles(): boolean {
    return false;
  }

  // ── internals ──────────────────────────────────────────────────────────

  private _ensureContext(): SynthContext | null {
    if (this._ctx) return this._ctx;
    try {
      this._ctx = this._openContext();
    } catch (err) {
      this._warnOnce(`AudioContext 创建失败 ⇒ 本次会话静音：${String(err)}`);
      this._ctx = null;
    }
    return this._ctx;
  }

  private _warnOnce(message: string): void {
    if (this._warned.has(message)) return;
    this._warned.add(message);
    this._host.warn?.(message);
  }

  /** ③ 三总线：结构照 §3.12 建，**增益 1.0**（`AUDIO_BUS_GAIN_*` = `[TODO]`）。 */
  private _busNode(bus: AudioBus, ctx: SynthContext): SynthNode {
    let node = this._buses.get(bus);
    if (!node) {
      node = ctx.createGain();
      node.gain.value = 1;
      node.connect(ctx.destination);
      this._buses.set(bus, node);
    }
    return node;
  }

  private _outputFor(voice: AudioVoice, ctx: SynthContext): SynthNode {
    const bus: AudioBus = voice.bus ?? 'sfx';
    const busNode = this._busNode(bus, ctx);
    if (!voice.filter || !ctx.createBiquadFilter) return busNode;
    let filter = this._filters.get(voice.filter + String(voice.filterFreq ?? 0));
    if (!filter) {
      filter = ctx.createBiquadFilter!();
      filter.type = voice.filter;
      filter.frequency.value = voice.filterFreq ?? 20000;
      filter.connect(busNode);
      this._filters.set(voice.filter + String(voice.filterFreq ?? 0), filter);
    }
    return filter;
  }

  private _track(node: SynthBufferSource, clipId: string, endAt: number): void {
    this._active[this._activeSlot] = { node, clipId, endAt };
    this._activeSlot = (this._activeSlot + 1) % ACTIVE_RING;
  }

  /**
   * 一次性 clip 播放（BD-51 存活配方）：预渲染 buffer + BufferSource + 静态增益 +
   * **无参** `start()`。不碰任何 AudioParam 时间自动化，也不 `start(when > 0)` ——
   * 微信 iOS 的 `currentTime` 恒为 0，这两条路都通向永久静音。
   * `rate`（[WXG-T-1147] 五声音阶变调）是**构造期一次性静态赋值**（同增益判例），
   * 不进任何时间轴自动化；weapp WebAudioContext 对 `playbackRate` 的支持需 `[R]` 复核。
   */
  private _startOneShot(
    clipId: string,
    voice: AudioVoice,
    volume: number,
    ctx: SynthContext,
    rate = 1,
  ): void {
    // [WXG-T-1194] 素材/合成分流判定必须在 `_shotBuffer` 之前：合成回退会把渲染结果
    // 写进 `_shotBuffers`，之后 `has()` 就不再能区分两条轨。
    const fromAsset = this._assetBuffers.has(clipId);
    const buffer = this._shotBuffer(clipId, voice, ctx);
    if (!buffer) return;
    const src = ctx.createBufferSource?.();
    if (!src) {
      this._warnOnce('runtime 缺 createBufferSource ⇒ 一次性音效静音（离线渲染路线受阻，需 `[R]` 复核）');
      return;
    }
    src.buffer = buffer;
    src.loop = false;
    // `[WXG-T-1154 · P0-2]` `rate` 加固：非有限正数（NaN / ≤0 / Infinity）一律按原速降级。
    const effRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
    if (effRate !== 1 && src.playbackRate) {
      try {
        src.playbackRate.value = effRate;
      } catch {
        // 特定小游戏运行时 `playbackRate` 只读抛错 ⇒ 原速降级，零抛错（ADR-0042）。
      }
    }
    // [WXG-T-1194] 并发密度衰减：近 180ms 已起播的非 music 一次性音数 → 1.0/0.88/0.78/0.70。
    // 时间戳环在 start() 前登记（music 一次性音不占密度槽），衰减因子按**不含当前声**的历史计算。
    const density = this._densityFactor((voice.bus ?? 'sfx') === 'music');
    const env = ctx.createGain();
    // 素材轨补乘 `voice.gain`（v1.52 起被丢弃的二级响度轴）并**直连 bus** 绕过旧合成轨
    // `voice.filter`（MP3 素材已离线滤波，二次误滤波 = Web/弱 Biquad 真机听感分裂）。
    // 合成回退轨：`voice.gain` 已烘进 `_shotBuffer`（不双乘），滤波链保持原状。
    env.gain.value = fromAsset
      ? Math.max(EPS, volume * (voice.gain ?? 1) * density)
      : Math.max(EPS, volume * density);
    src.connect(env);
    env.connect(fromAsset ? this._busNode(voice.bus ?? 'sfx', ctx) : this._outputFor(voice, ctx));
    src.start();
    // 变调后实际时长 = 样本时长 / rate（自清环登记跟着物理终点走）。
    this._track(src, clipId, ctx.currentTime + buffer.length / (buffer.sampleRate * effRate));
    // [WXG-T-1194] BD-51 安全轻量 BGM Ducking：长 SFX 让 BGM 静态压低 0.70×，
    // hold `min(durationMs, 600)` 后 4 步 × 100ms 恢复。⛔ 零 AudioParam 自动化。
    // 仅在有活跃 music 循环（文件 `_inner` / 合成 `_loops`）时触发，无 BGM 不白挂定时器。
    if (
      (voice.bus ?? 'sfx') !== 'music' &&
      voice.durationMs >= DUCK_MIN_DURATION_MS &&
      (this._inner.size > 0 || this._loops.size > 0)
    ) {
      this._triggerDuck(voice.durationMs);
    }
  }

  /** [WXG-T-1194] 密度因子：4 槽时间戳环统计近 180ms 非 music 起播数（不含当前声）。 */
  private _densityFactor(isMusic: boolean): number {
    const nowMs = this._host.nowMs ? this._host.nowMs() : Date.now();
    let recent = 0;
    for (let i = 0; i < DENSITY_RING; i++) {
      const t = this._densityTimes[i]!;
      if (t > 0 && nowMs - t < DENSITY_WINDOW_MS) recent++;
    }
    if (!isMusic) {
      this._densityTimes[this._densitySlot] = nowMs;
      this._densitySlot = (this._densitySlot + 1) % DENSITY_RING;
    }
    return recent >= 3 ? 0.7 : recent === 2 ? 0.78 : recent === 1 ? 0.88 : 1;
  }

  /** [WXG-T-1194] 依 `_musicDuck` 刷新全部活跃 music 静态电平（文件路线 `_inner` + 合成 `_loops`）。 */
  private _applyMusicVolumes(): void {
    const duck = this._musicDuck;
    this._inner.forEach((inner, clipId) => {
      const voice = this._voices[clipId];
      inner.volume = Math.max(0, (this._wantedLoops.get(clipId) ?? 1) * (this._clipVolume.get(clipId) ?? 1) * (voice?.gain ?? 1) * duck);
    });
    this._loops.forEach((loop, clipId) => {
      loop.env.gain.value = Math.max(EPS, loop.base * (this._clipVolume.get(clipId) ?? 1) * (loop.voice.gain ?? 1) * duck);
    });
  }

  private _timerSet(): (fn: () => void, ms: number) => unknown {
    return this._host.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  }

  private _timerClear(): (handle: unknown) => void {
    return this._host.clearTimer ?? ((handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  private _cancelDuckTimers(): void {
    const clear = this._timerClear();
    if (this._duckHoldTimer !== null) {
      clear(this._duckHoldTimer);
      this._duckHoldTimer = null;
    }
    if (this._duckStepTimer !== null) {
      clear(this._duckStepTimer);
      this._duckStepTimer = null;
    }
  }

  /** [WXG-T-1194] Ducking 触发：压至 0.70 并刷新全部 music 静态电平；重触发重置 holdMs（绝不提前抬升）。 */
  private _triggerDuck(durationMs: number): void {
    this._cancelDuckTimers();
    this._musicDuck = DUCK_FACTOR;
    this._applyMusicVolumes();
    const setTimer = this._timerSet();
    const holdMs = Math.min(durationMs, DUCK_HOLD_MAX_MS);
    this._duckHoldTimer = setTimer(() => {
      this._duckHoldTimer = null;
      this._scheduleDuckStep(0);
    }, holdMs);
  }

  /** hold 结束后的 4 步线性恢复链（每步 100ms；链上任一环被重触发/停止打断即作废）。 */
  private _scheduleDuckStep(step: number): void {
    const setTimer = this._timerSet();
    this._duckStepTimer = setTimer(() => {
      this._duckStepTimer = null;
      this._musicDuck = DUCK_RECOVER_STEPS[step] ?? 1;
      this._applyMusicVolumes();
      if (step + 1 < DUCK_RECOVER_STEPS.length) this._scheduleDuckStep(step + 1);
    }, DUCK_RECOVER_STEP_MS);
  }

  /** stop(bgm) / stopAll() / suspend() 共用：清全部定时器并复位 `_musicDuck = 1.0`。 */
  private _resetDuck(): void {
    this._cancelDuckTimers();
    if (this._musicDuck !== 1) {
      this._musicDuck = 1;
      this._applyMusicVolumes();
    }
  }

  /** clipId → 一次性渲染缓存：同 clip 只 CPU 算一次（复用面，⑥）。 */
  private _shotBuffer(clipId: string, voice: AudioVoice, ctx: SynthContext): SynthBuffer | null {
    const asset = this._assetBuffers.get(clipId);
    if (asset) return asset; // v1.52：素材优先；未解码/解码失败则继续走合成
    const cached = this._shotBuffers.get(clipId);
    if (cached) return cached;
    const make = ctx.createBuffer;
    if (!make) {
      this._warnOnce('runtime 缺 createBuffer ⇒ 无法预渲染一次性音效（离线渲染路线受阻，需 `[R]` 复核）');
      return null;
    }
    const notes: readonly AudioNote[] = voice.notes && voice.notes.length
      ? voice.notes
      : [{ freq: voice.freq ?? 440, glideTo: voice.glideTo, durMs: voice.durationMs }];
    let totalMs = 0;
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i]!;
      const span = (note.startMs ?? 0) + (note.durMs ?? voice.durationMs);
      if (span > totalMs) totalMs = span;
    }
    const sampleRate = ctx.sampleRate;
    const frames = Math.max(1, Math.floor((sampleRate * totalMs) / 1000));
    const buffer = make.call(ctx, 1, frames, sampleRate);
    const data = buffer.getChannelData(0);
    const attackFrames = Math.max(1, Math.floor((sampleRate * (voice.attackMs ?? 6)) / 1000));
    // L4：噪声是**素材**而非玩法随机，仍走 `createRng(seed)` 保同 clip 确定性渲染。
    const rng = voice.noise ? createRng(`wxg-audio-noise:${clipId}`) : null;
    for (let n = 0; n < notes.length; n++) {
      const note = notes[n]!;
      const startFrame = Math.floor((sampleRate * (note.startMs ?? 0)) / 1000);
      const durFrames = Math.max(1, Math.floor((sampleRate * (note.durMs ?? voice.durationMs)) / 1000));
      const endFrame = Math.min(frames, startFrame + durFrames);
      const peak = (note.gain ?? 1) * (voice.gain ?? 1);
      const atk = Math.min(attackFrames, durFrames);
      const decay = Math.max(1, durFrames - atk);
      const f0 = note.freq;
      const f1 = note.glideTo ?? note.freq;
      let phase = 0;
      for (let i = startFrame; i < endFrame; i++) {
        const rel = i - startFrame;
        // 滑音：频率线性插值，与旧 linearRampToValueAtTime 同形。
        phase += (f0 + ((f1 - f0) * rel) / durFrames) / sampleRate;
        const sample = rng ? rng.next() * 2 - 1 : sampleWave(voice.wave ?? 'sine', phase);
        // 包络：attack 爬升 → 余段线性落到 0（旧实现 peak→EPS 斜坡的烘千版）。
        const env = rel < atk ? rel / atk : Math.max(0, 1 - (rel - atk) / decay);
        data[i] = (data[i] ?? 0) + sample * peak * env;
      }
    }
    this._shotBuffers.set(clipId, buffer);
    return buffer;
  }

  /** 无缝循环：把 `loopMs` 乐句**离线渲染成一块 buffer**，用 `source.loop` 循环。 */
  private _startLoop(clipId: string, voice: AudioVoice, base: number, ctx: SynthContext): void {
    // [BGM 互斥] 新 loop 起播 ⇒ 清场：停掉其它在播 loop 并清其期望态，恒只保本 clip。
    // 动机（首次进游戏双 BGM）：切曲序「stop(旧) + play(新)」里 stop 两层都可能失效——
    // ① `AudioScheduler` 的 play 帧末才 flush、stop 即时直达 ⇒ 同帧两次切曲时旧请求仍在
    //    队列里，flush 双双起播（开机装配帧 + 落菜单切曲正是同帧）；② weapp
    //    InnerAudioContext 尚在缓冲时 stop() 拦不住随后的起播（首次手势解锁当帧切曲踩中）。
    // 在所有 loop 起播的唯一收口处互斥 ⇒ 任意调用序（play / 解锁补起 / 解码补起 / 回前台 /
    // 报错回退合成）都收敛单曲；旧曲期望态一并清掉 ⇒ 之后不会从 `_wantedLoops` 复活。
    // ponytail: 单 BGM 假设——将来若要分层音乐（多 loop 叠加），需给 play 加显式同组参数再放开。
    for (const id of Array.from(this._inner.keys())) {
      if (id !== clipId) this.stop(id);
    }
    for (const id of Array.from(this._loops.keys())) {
      if (id !== clipId) this.stop(id);
    }
    if (voice.assetFile && !this._fileFailed.has(clipId) && this._startFileLoop(clipId, voice, base)) return;
    if (this._loops.has(clipId)) return; // ② 幂等：不重启位置
    const src = ctx.createBufferSource?.();
    const buffer = src ? this._renderLoop(clipId, voice, ctx) : null;
    if (!src || !buffer) {
      this._warnOnce(`loop clip "${clipId}" 无法渲染循环缓冲 ⇒ 本曲静音（A05-22 待 runtime 复核）`);
      return;
    }
    src.buffer = buffer;
    src.loop = true;
    const env = ctx.createGain();
    // [WXG-T-1194] Ducking 期新起 loop 也按当前倍率落位（刷新口径统一 `_applyMusicVolumes`）。
    env.gain.value = Math.max(EPS, base * (this._clipVolume.get(clipId) ?? 1) * (voice.gain ?? 1) * this._musicDuck);
    src.connect(env);
    env.connect(this._outputFor(voice, ctx));
    src.start();
    this._loops.set(clipId, { src, env, base, voice });
  }

  /**
   * 文件路线起循环。**返回 false = 不可用**，调用方继续走合成（这条兜底不能省：
   * 原生播放器缺失/建不起来时，宁可回到"能响但音质是合成的"，也不要"彻底没 BGM"）。
   */
  private _startFileLoop(clipId: string, voice: AudioVoice, base: number): boolean {
    if (this._inner.has(clipId)) return true; // 幂等：已在播就不重启位置（A05-22）
    if (this._fileFailed.has(clipId)) return false; // 报过错 ⇒ 直接走合成，不再自旋
    const make = this._openInnerAudio;
    const src = voice.assetFile;
    if (!make || !src) return false;
    const pkg = subpackageOfAsset(src);
    if (pkg && this._pendingSubpackages.has(pkg)) return true; // 分包加载中：等待 resolveSubpackage 升级起播，不拉黑也不退合成
    if (pkg && this._failedSubpackages.has(pkg)) return false; // 分包已确认失败：直接回退合成路线
    let inner: SynthInnerAudio | null = null;
    try {
      inner = make(src);
    } catch (e) {
      this._warnOnce(`assetFile 创建失败（clip=${clipId} src=${src}）⇒ 回退合成路线`);
      return false;
    }
    if (!inner) return false;
    inner.src = src;
    inner.loop = true;
    // [WXG-T-1194] Ducking 期新起文件循环同样按当前倍率落位。
    inner.volume = Math.max(0, base * (this._clipVolume.get(clipId) ?? 1) * (voice.gain ?? 1) * this._musicDuck);
    let handled = false;
    const failAndFallback = (message: string, warnText: string): void => {
      if (handled) return;
      handled = true;
      this._warnOnce(warnText);
      this._fileFailed.add(clipId);
      if (this._inner.get(clipId) === inner) this._inner.delete(clipId);
      try {
        inner!.stop();
      } catch {
        /* 已经错了，停不掉也不影响回退 */
      }
      try {
        inner!.destroy();
      } catch {
        /* 同上 */
      }
      void message;
      const ctx2 = this._ctx;
      const base2 = this._wantedLoops.get(clipId) ?? base;
      if (ctx2 && this._wantedLoops.has(clipId)) this._startLoop(clipId, voice, base2, ctx2);
    };
    this._inner.set(clipId, inner);
    inner.onError?.((message: string) => {
      // 真机最常见的是「文件没进包 / 路径不对」：报出来 + 永久回退合成，绝不静默没声。
      failAndFallback(
        message,
        `assetFile 播放失败（clip=${clipId} src=${src}）⇒ 本 clip 回退合成路线：${message}`,
      );
    });
    try {
      inner.play();
    } catch {
      handled = true;
      if (this._inner.get(clipId) === inner) this._inner.delete(clipId);
      try {
        inner.destroy();
      } catch {
        /* 平台差异：已销毁再 destroy 会抛 */
      }
      this._warnOnce(`assetFile play() 抛错（clip=${clipId}）⇒ 回退合成路线`);
      return false;
    }
    return true;
  }

  private _renderLoop(clipId: string, voice: AudioVoice, ctx: SynthContext): SynthBuffer | null {
    const asset = this._assetBuffers.get(clipId);
    if (asset) return asset;
    const cached = this._loopBuffers.get(clipId);
    if (cached) return cached;
    const make = ctx.createBuffer;
    if (!make) return null;
    const loopMs = voice.loopMs ?? 0;
    const frames = Math.max(1, Math.floor((ctx.sampleRate * loopMs) / 1000));
    const buffer = make.call(ctx, 1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const notes = voice.notes ?? [];
    for (let n = 0; n < notes.length; n++) {
      const note = notes[n]!;
      const freq = note.freq;
      const startFrame = Math.floor((ctx.sampleRate * (note.startMs ?? 0)) / 1000);
      const durFrame = Math.max(1, Math.floor((ctx.sampleRate * (note.durMs ?? loopMs)) / 1000));
      const peak = (note.gain ?? 1) * (voice.gain ?? 1);
      const attack = Math.max(1, Math.floor((ctx.sampleRate * (voice.attackMs ?? 40)) / 1000));
      const release = Math.max(1, Math.floor((ctx.sampleRate * (voice.releaseMs ?? 120)) / 1000));
      const limit = Math.min(frames, startFrame + durFrame);
      for (let i = startFrame; i < limit; i++) {
        const t = (i - startFrame) / ctx.sampleRate;
        const envIn = Math.min(1, (i - startFrame) / attack);
        const envOut = Math.min(1, (limit - i) / release);
        data[i] = (data[i] ?? 0) + Math.sin(2 * Math.PI * freq * t) * peak * envIn * envOut;
      }
    }
    this._loopBuffers.set(clipId, buffer);
    return buffer;
  }
}
