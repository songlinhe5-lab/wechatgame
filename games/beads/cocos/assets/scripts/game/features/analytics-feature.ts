/**
 * Game analytics feature (A3): forwards key gameplay/meta bus notifications
 * to `services.capabilities?.analytics` with zero coupling to shell internals.
 */

import type { AnalyticsParams, GameFeature } from '../../framework/index';
import type { BeadsFeatureContext } from './types';

export class AnalyticsFeature implements GameFeature<BeadsFeatureContext> {
  readonly id = 'analytics';
  private readonly _unsubs: Array<() => void> = [];

  init(ctx: BeadsFeatureContext): void {
    const analytics = ctx.services.capabilities?.analytics;
    const events = ctx.services.events;
    if (!analytics) return;

    const sub = (eventName: string, mapPayload: (payload: unknown) => AnalyticsParams): void => {
      this._unsubs.push(
        events.on(eventName, (payload: unknown) => {
          analytics.track(eventName, mapPayload(payload));
        }),
      );
    };

    sub('level:cleared', (payload) => {
      const p = (payload ?? {}) as { levelId?: string; stars?: number; remaining?: number };
      return {
        levelId: p.levelId ?? '',
        stars: p.stars ?? 0,
        remaining: p.remaining ?? 0,
      };
    });

    sub('level:failed', (payload) => {
      const p = (payload ?? {}) as { levelId?: string };
      return { levelId: p.levelId ?? '' };
    });

    sub('powerup:used', (payload) => {
      const p = (payload ?? {}) as { type?: string };
      return { type: p.type ?? '' };
    });

    sub('tray:expanded', () => ({}));

    sub('meta:overlay', (payload) => {
      const p = (payload ?? {}) as { open?: boolean; name?: string };
      return { open: !!p.open, name: p.name ?? 'none' };
    });
  }

  dispose(): void {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]!();
    }
    this._unsubs.length = 0;
  }
}
