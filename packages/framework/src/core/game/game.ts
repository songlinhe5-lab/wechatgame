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
import type { AudioScheduler } from '../audio/audio.js';
import type { Viewport } from '../render/viewport.js';
import type { RenderModelBuilder } from '../render/render-model.js';

import type { CapsuleRect } from '../../contracts/primitives.js';
import type { PlatformInfo } from '../../contracts/platform.js';
import type {
  AssetProvider,
  GameContract,
  GameServicesContract,
  TextureHandle,
} from '../../contracts/runtime.js';

export type { AssetProvider, CapsuleRect, PlatformInfo, TextureHandle };

/** Everything a game may depend on. Constructed by the App, injected once. */
export interface GameServices
  extends GameServicesContract<EventBus<EventMap>, InputManager, AudioScheduler, Viewport> {}

export interface Game extends GameContract<GameServices, RenderModelBuilder> {}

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
