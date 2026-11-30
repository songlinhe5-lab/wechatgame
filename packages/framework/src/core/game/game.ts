/**
 * The `Game` contract — the seam between a mini-game and the framework.
 *
 * A game is *pure simulation + a description of what to draw*. It receives
 * services (events, input, audio, storage, rng, viewport, assets) and must not
 * know which engine is hosting it. The hosting adapter calls, in order, each
 * frame:
 *
 *   1. `update(dt)`             — fixed-timestep simulation
 *   2. `buildRenderModel(b)`    — write the frame's draw commands
 *
 * `buildRenderModel` MUST be read-only with respect to game state. That rule is
 * what keeps the "UI holds no game state" guarantee honest (see ADR-0002).
 */

import type { EventBus, EventMap } from '../events/event-bus.js';
import type { InputManager } from '../input/input-manager.js';
import type { AudioScheduler, AudioVoices } from '../audio/audio.js';
import type { Storage } from '../save/storage.js';
import type { Rng } from '../math/rng.js';
import type { Viewport } from '../render/viewport.js';
import type { RenderModelBuilder } from '../render/render-model.js';
import type { RewardedAdProvider } from '../ads/rewarded-ad.js';
import type { OpenDataProvider } from '../opendata/provider.js';
import type { HapticKind, ShareOptions } from '../haptics.js';
import type { DrawCostReading, PerformanceSnapshot } from '../performance/performance.js';
import type { BuildEnv, CapabilityPorts } from '../ports/index.js';

import type { CapsuleRect } from '../../contracts/primitives.js';
import type { PlatformInfo } from '../../contracts/platform.js';
import type { AssetProvider, TextureHandle } from '../../contracts/runtime.js';

export type { AssetProvider, CapsuleRect, PlatformInfo, TextureHandle };

/** Everything a game may depend on. Constructed by the App, injected once. */
export interface GameServices {
  readonly events: EventBus<EventMap>;
  readonly input: InputManager;
  readonly audio: AudioScheduler;
  readonly storage: Storage;
  readonly rng: Rng;
  /** Wall-clock milliseconds (`Date.now()` in production, virtual/fake in tests). */
  readonly clock?: () => number;
  readonly viewport: Viewport;
  readonly assets: AssetProvider;
  readonly platform: PlatformInfo;
  /** Build mode & debug permission (populated by App; defaults to dev when omitted in tests). */
  readonly env?: BuildEnv;
  /** High-level capability ports (ads, analytics, cloud, social, lifecycle). */
  readonly capabilities?: CapabilityPorts;
  /** Optional rewarded-video. Always present; weapp ships a Noop until approved. */
  readonly rewardedAd: RewardedAdProvider;
  /**
   * 激励入口可用态（WXG-T-470）：由 App 从 `PlatformInfo.rewardedAdConfigured` 透传。
   * `undefined`（web/node/harness 未声明）⇒ 消费端 `?? true` 保旧语义；weapp 无
   * 广告位 ⇒ `false` ⇒ 激励入口（复活/扩容/加心）在 UI 层隐藏（X-07 选 B）。
   */
  readonly rewardedAdAvailable?: boolean;
  /**
   * Optional open-data provider (friend leaderboard, ADR-0035). Undefined when the
   * host has no open data domain; Node/web/weapp-before-S-5 deliver nothing.
   */
  readonly openData?: OpenDataProvider;
  /** Optional tactile feedback callback. Undefined when the host cannot vibrate. */
  readonly haptic?: (kind: HapticKind) => void;
  /** Optional share trigger. Undefined when the host has no native share sheet. */
  readonly share?: (opts?: ShareOptions) => void;
  /** Subscribe to OTA "new version ready" event. Undefined on hosts without OTA. */
  readonly onUpdateReady?: (callback: () => void) => () => void;
  /** Trigger an OTA restart. Undefined on hosts without OTA. */
  readonly applyUpdate?: () => void;
  /** Subscribe to low-memory warning event. Undefined on hosts without OTA/memory mgmt. */
  readonly onMemoryWarning?: (callback: () => void) => () => void;
  /** Platform-agnostic HTTP GET. Undefined when the host has no network access. */
  readonly httpGet?: (url: string) => Promise<unknown>;
  /** Set preferred render frame rate (30 or 60). Weapp only; others noop. */
  readonly setPreferredFps?: (fps: 30 | 60) => void;
  /** Pull a runtime performance snapshot (WXG-T-414). Zero args — platform keeps its own counters. */
  readonly getPerformance?: () => PerformanceSnapshot;
  /**
   * `[WXG-T-1110]` 上一渲染帧的**绘制成本**（`onRender` 内的墙钟 EMA + 本帧下笔次数）。
   *
   * 供游戏侧性能覆层读：几何重建发生在宿主渲染器里，游戏自己量不到。首帧前 /
   * 未接线的宿主读到的 `drawMs` 为 0（消费端 `> 0` 才显示，⛔ 不要拿 0 当「秒开」）。
   * `App` 恒接线；仅当有人读过一次后才逐帧统计 `paintCalls`（release 路径零额外开销）。
   */
  readonly readDrawCost?: () => DrawCostReading;
}

export interface Game {
  /** Stable identifier, also used to namespace save keys. */
  readonly id: string;
  /**
   * Clip id → synthesis recipe for this game's sounds. Pure data, owned by the
   * game (the framework must not know `sfx_place` exists); the App hands it to
   * `Platform.createAudioBackend` so the adapter can render it.
   *
   * Absent ⇒ the backend has nothing to render, which is the honest state for a
   * game that has not registered voices yet（未登记的 clip **不发声**，backend 不
   * 代为发明音色）。决策记录：ADR-0013（WXG-T-096）。
   */
  readonly audioVoices?: AudioVoices;
  /** Called once, before the first `update`. */
  init(services: GameServices): void;
  /** Fixed-timestep simulation. `dt` is always the loop's `fixedDt`. */
  update(dt: number): void;
  /** Write this frame's draw commands. MUST NOT mutate game state. */
  buildRenderModel(builder: RenderModelBuilder): void;
  /** App moved to the background (WeChat `onHide`). Pause timers here. */
  onPause?(): void;
  /** App returned to the foreground. */
  onResume?(): void;
  /** Tear down; release pooled objects and unsubscribe. */
  dispose?(): void;
}

/** A trivial content-free asset provider, used before real assets load. */
export class NullAssetProvider implements AssetProvider {
  has(): boolean {
    return false;
  }
  getTexture(): TextureHandle | undefined {
    return undefined;
  }
  getRaw(): unknown {
    return undefined;
  }
}

/** Map-backed asset provider — what the dev harness and tests use. */
export class MapAssetProvider implements AssetProvider {
  private readonly _textures = new Map<string, TextureHandle>();
  private readonly _raw = new Map<string, unknown>();

  setTexture(id: string, handle: TextureHandle): this {
    this._textures.set(id, handle);
    return this;
  }

  setRaw(id: string, value: unknown): this {
    this._raw.set(id, value);
    return this;
  }

  has(id: string): boolean {
    return this._textures.has(id) || this._raw.has(id);
  }

  getTexture(id: string): TextureHandle | undefined {
    return this._textures.get(id);
  }

  getRaw(id: string): unknown {
    return this._raw.get(id);
  }
}
