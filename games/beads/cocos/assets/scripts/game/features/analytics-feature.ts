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
      const p = (payload ?? {}) as {
        levelId?: string; stars?: number; remaining?: number;
        elapsedMs?: number; taps?: number; actions?: number; timeTotal?: number; firstClear?: boolean;
      };
      return {
        levelId: p.levelId ?? '',
        stars: p.stars ?? 0,
        remaining: p.remaining ?? 0,
        // `[WXG-T-1180]` LV-04 校准样本字段透传（旧形状 payload 兜底 0/false）。
        elapsedMs: p.elapsedMs ?? 0,
        taps: p.taps ?? 0,
        actions: p.actions ?? 0,
        timeTotal: p.timeTotal ?? 0,
        firstClear: p.firstClear ?? false,
      };
    });

    sub('level:failed', (payload) => {
      const p = (payload ?? {}) as {
        levelId?: string; elapsedMs?: number; taps?: number; actions?: number; timeTotal?: number;
      };
      return {
        levelId: p.levelId ?? '',
        elapsedMs: p.elapsedMs ?? 0,
        taps: p.taps ?? 0,
        actions: p.actions ?? 0,
        timeTotal: p.timeTotal ?? 0,
      };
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

    // `[WXG-T-1191]` IAA 转化漏斗透传（§4 v2.16 六条 `iaa:*`）：payload 已是扁平
    // 基元字段，剔除 `undefined`（可选腿缺字段 ⇒ 不上报空值）后原样交给 AnalyticsPort。
    const iaaParams = (payload: unknown): AnalyticsParams => {
      const p = (payload ?? {}) as Record<string, unknown>;
      const out: Record<string, string | number | boolean> = {};
      const keys = Object.keys(p);
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i]!;
        const v = p[k];
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
      }
      return out;
    };
    sub('iaa:offer', iaaParams);
    sub('iaa:click', iaaParams);
    sub('iaa:rewarded', iaaParams);
    sub('iaa:dismissed', iaaParams);
    sub('iaa:error', iaaParams);
    sub('iaa:interstitial', iaaParams);

    // `[WXG-T-1356 · spec §2.4-5]` 库存化道具/沙漏生效埋点透传（复用 `iaaParams` 扁平基元过滤）。
    sub('powerup_inventory_used', iaaParams);

    // `[WXG-T-1333]` 运营留存埋点转发（复用 `iaaParams` 扁平基元过滤器，零空值上报）。
    sub('cat:petted', iaaParams);
    sub('cat:style-changed', iaaParams);
    sub('stamp:unlocked', iaaParams);
    sub('daily_prep:claimed', iaaParams);
    sub('daily_prep:weekly_chest', iaaParams);
    sub('daily_prep:swapped', iaaParams);
    sub('signin:claimed', iaaParams);
    sub('wallet:changed', iaaParams);

    // `[WXG-T-1349 · spec §3.5]` v4 心流/提示漏斗 3 项埋点转发（payload 发射侧已按
    // 扁平基元约束 ⇒ 同一 `iaaParams` 过滤器，⛔ 不新增映射器）。
    sub('hint_triggered', iaaParams);
    sub('level_fail_reason', iaaParams);
    sub('arc_gate_blocked', iaaParams);

    // `[WXG-T-1351 · spec §2.6]` 学徒晋升漏斗事件转发（复用扁平基元过滤器）。
    sub('apprentice_rank_up', iaaParams);
  }

  dispose(): void {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]!();
    }
    this._unsubs.length = 0;
  }
}
