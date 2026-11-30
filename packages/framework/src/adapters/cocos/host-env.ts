/**
 * Engine multi-mini-game host environment adapter (A2b).
 *
 * Translates any `Platform` + `PlatformChannel` into the engine-layer capabilities
 * and quirks needed by Cocos bootstrap / touch / carrier scripts, eliminating direct
 * `wx.` / `tt.` global probes in `adapters/cocos` and `games/<game>/cocos`.
 */

import type { BuildEnv, PlatformChannel } from '../../core/ports/index.js';
import type { PlatformInfo } from '../../core/game/game.js';

export interface HostPlatformLike {
  readonly info: PlatformInfo;
  readonly buildEnv?: BuildEnv;
  getLaunchQuery?(): Readonly<Record<string, string>>;
  createOffscreenCanvas?(width: number, height: number): unknown | null;
  httpGet?(url: string): Promise<unknown>;
  httpPost?(url: string, body: unknown, headers?: Readonly<Record<string, string>>): Promise<unknown>;
}

export interface EnginePlatformQuirks {
  /** Mini-game raw screen Y increases downward; engine screen-to-UI mapping reads window height. */
  readonly touchUsesRawScreenY: boolean;
  /** Whether offscreen 2D canvas creation via host API is supported. */
  readonly supportsOffscreen2DCanvas: boolean;
  /** Whether first user gesture is required before WebAudio unlocks. */
  readonly requiresManualAudioUnlock: boolean;
  /** Whether platform supports subpackage on-demand loading. */
  readonly supportsSubpackages: boolean;
}

export interface EngineHostEnv {
  readonly channel: PlatformChannel;
  readonly isMiniGame: boolean;
  readonly debugAllowed: boolean;
  readonly quirks: EnginePlatformQuirks;
  getLaunchQuery(): Readonly<Record<string, string>>;
  createOffscreenCanvas(width: number, height: number): unknown | null;
  httpGet(url: string): Promise<unknown>;
  httpPost(url: string, body: unknown, headers?: Readonly<Record<string, string>>): Promise<unknown>;
}

const DEFAULT_CHANNEL: PlatformChannel = 'web';

function resolveQuirks(platform: HostPlatformLike, channel: PlatformChannel): EnginePlatformQuirks {
  const isMiniGame = platform.info.isMiniGame;
  const isWechatOrDouyin = channel === 'wechat' || channel === 'douyin' || isMiniGame;
  return {
    touchUsesRawScreenY: isWechatOrDouyin,
    supportsOffscreen2DCanvas: typeof platform.createOffscreenCanvas === 'function',
    requiresManualAudioUnlock: channel === 'web' || channel === 'wechat' || channel === 'douyin',
    supportsSubpackages: platform.info.capabilities?.has('subpackage') ?? isMiniGame,
  };
}

/**
 * Create an `EngineHostEnv` backed strictly by the given `Platform` contract.
 */
export function createEngineHostEnv(platform: HostPlatformLike): EngineHostEnv {
  const channel: PlatformChannel =
    platform.info.channel ?? (platform.info.isMiniGame ? 'wechat' : DEFAULT_CHANNEL);
  const quirks = resolveQuirks(platform, channel);
  const debugAllowed = platform.buildEnv?.debugAllowed ?? true;

  return {
    channel,
    isMiniGame: platform.info.isMiniGame,
    debugAllowed,
    quirks,
    getLaunchQuery(): Readonly<Record<string, string>> {
      return platform.getLaunchQuery?.() ?? {};
    },
    createOffscreenCanvas(width: number, height: number): unknown | null {
      return platform.createOffscreenCanvas?.(width, height) ?? null;
    },
    httpGet(url: string): Promise<unknown> {
      if (platform.httpGet) return platform.httpGet(url);
      return Promise.reject(new Error(`[host-env:${channel}] httpGet unavailable`));
    },
    httpPost(url: string, body: unknown, headers?: Readonly<Record<string, string>>): Promise<unknown> {
      if (platform.httpPost) return platform.httpPost(url, body, headers);
      return Promise.reject(new Error(`[host-env:${channel}] httpPost unavailable`));
    },
  };
}
