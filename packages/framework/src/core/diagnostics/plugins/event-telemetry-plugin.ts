/**
 * Passive EventBus telemetry & breadcrumb collector plugin (E2).
 * Listens to a declarative list of game/shell events without invading gameplay classes.
 */

import type { AppPlugin, AppPluginContext } from '../types.js';

export const DEFAULT_TELEMETRY_EVENTS: readonly string[] = [
  'level:cleared',
  'level:failed',
  'powerup:used',
  'tray:expanded',
  'meta:overlay',
];

export interface EventTelemetryPluginOptions {
  readonly events?: readonly string[];
  readonly recordBreadcrumbs?: boolean;
}

export class EventTelemetryPlugin implements AppPlugin {
  readonly id = 'event-telemetry';
  private readonly _eventNames: readonly string[];
  private readonly _recordBreadcrumbs: boolean;
  private readonly _unsubs: Array<() => void> = [];

  constructor(options: EventTelemetryPluginOptions = {}) {
    this._eventNames = options.events ?? DEFAULT_TELEMETRY_EVENTS;
    this._recordBreadcrumbs = options.recordBreadcrumbs ?? true;
  }

  onInit(ctx: AppPluginContext): void {
    for (let i = 0; i < this._eventNames.length; i += 1) {
      const eventName = this._eventNames[i]!;
      this._unsubs.push(
        ctx.services.events.on(eventName, (payload: unknown) => {
          const obj =
            payload !== null && typeof payload === 'object' && !Array.isArray(payload)
              ? (payload as Readonly<Record<string, unknown>>)
              : payload !== undefined
                ? { value: payload }
                : {};
          if (this._recordBreadcrumbs) {
            ctx.diagnostics.breadcrumbs.record('event', eventName, obj);
          }
          ctx.diagnostics.record('event', eventName, obj);
        }),
      );
    }
  }

  onDispose(): void {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]!();
    }
    this._unsubs.length = 0;
  }
}
