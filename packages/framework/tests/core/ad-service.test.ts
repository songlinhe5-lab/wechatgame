import { describe, expect, it, vi } from 'vitest';
import {
  DefaultAdService,
  ProviderBackedAdService,
  type RawInterstitialAdInstance,
  type RawRewardedAdClose,
  type RawRewardedAdError,
  type RawRewardedAdInstance,
} from '../../src/core/ads/ad-service.js';
import { MockRewardedAdProvider, NoopRewardedAdProvider } from '../../src/platform/rewarded-ad.js';

function createFakeRewardedAd(autoLoad = true): {
  instance: RawRewardedAdInstance;
  loadCalls: number;
  showCalls: number;
  destroyed: boolean;
  triggerClose: (isEnded: boolean) => void;
  triggerError: (err: RawRewardedAdError) => void;
} {
  let closeCb: ((res: RawRewardedAdClose) => void) | null = null;
  let errorCb: ((res: RawRewardedAdError) => void) | null = null;
  const state = {
    loadCalls: 0,
    showCalls: 0,
    destroyed: false,
    triggerClose: (isEnded: boolean): void => {
      closeCb?.({ isEnded });
    },
    triggerError: (err: RawRewardedAdError): void => {
      errorCb?.(err);
    },
    instance: {
      load: (): Promise<unknown> => {
        state.loadCalls += 1;
        return autoLoad ? Promise.resolve() : Promise.reject({ errCode: 1004, errMsg: 'no ad' });
      },
      show: (): Promise<unknown> => {
        state.showCalls += 1;
        return Promise.resolve();
      },
      onError: (cb: (res: RawRewardedAdError) => void): void => {
        errorCb = cb;
      },
      onClose: (cb: (res: RawRewardedAdClose) => void): void => {
        closeCb = cb;
      },
      destroy: (): void => {
        state.destroyed = true;
      },
    },
  };
  return state;
}

describe('DefaultAdService & ProviderBackedAdService', () => {
  it('returns unavailable when placement adUnitId is unconfigured', async () => {
    const createRewardedAd = vi.fn(() => null);
    const service = new DefaultAdService({
      resolveAdUnitId: () => undefined,
      createRewardedAd,
    });

    expect(service.isPlacementEnabled('fail-continue')).toBe(false);
    const outcome = await service.showRewarded('fail-continue');
    expect(outcome.status).toBe('unavailable');
    expect(createRewardedAd).not.toHaveBeenCalled();
  });

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  it('handles full rewarded playback, audio hooks, analytics, and close outcomes', async () => {
    const fake = createFakeRewardedAd(true);
    const track = vi.fn();
    const onBeforeShow = vi.fn();
    const onAfterShow = vi.fn();
    const service = new DefaultAdService({
      resolveAdUnitId: (p) => (p === 'tray-expand' ? 'adunit-tray-1' : undefined),
      createRewardedAd: () => fake.instance,
      onBeforeShow,
      onAfterShow,
      analytics: { track, reportError: vi.fn() },
    });

    expect(service.isPlacementEnabled('tray-expand')).toBe(true);
    const p1 = service.showRewarded('tray-expand');
    await flush();
    expect(onBeforeShow).toHaveBeenCalledTimes(1);
    expect(fake.showCalls).toBe(1);

    // Concurrent call while busy must return busy immediately without creating/showing another
    const busyOutcome = await service.showRewarded('tray-expand');
    expect(busyOutcome.status).toBe('busy');

    fake.triggerClose(true);
    const outcome1 = await p1;
    expect(outcome1.status).toBe('rewarded');
    expect(onAfterShow).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('ad_show', { placement: 'tray-expand', adUnitId: 'adunit-tray-1' });
    expect(track).toHaveBeenCalledWith('ad_complete', { placement: 'tray-expand', adUnitId: 'adunit-tray-1' });

    // Skipped close returns 'skipped'
    const p2 = service.showRewarded('tray-expand');
    await flush();
    fake.triggerClose(false);
    const outcome2 = await p2;
    expect(outcome2.status).toBe('skipped');
  });

  it('reports error outcome and destroys pooled instances cleanly', async () => {
    const fake = createFakeRewardedAd(false);
    let interstitialDestroyed = false;
    const fakeInterstitial: RawInterstitialAdInstance = {
      show: () => Promise.resolve(),
      destroy: () => {
        interstitialDestroyed = true;
      },
    };
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      resolveInterstitialAdUnitId: () => 'adunit-i',
      createRewardedAd: () => fake.instance,
      createInterstitialAd: () => fakeInterstitial,
    });

    const outcome = await service.showRewarded('fail-continue');
    expect(outcome.status).toBe('error');

    await service.showInterstitial?.('level-clear');
    service.destroy();
    expect(fake.destroyed).toBe(true);
    expect(interstitialDestroyed).toBe(true);
    expect((await service.showRewarded('fail-continue')).status).toBe('unavailable');
  });

  it('wraps legacy RewardedAdProvider with ProviderBackedAdService', async () => {
    const noop = new NoopRewardedAdProvider();
    const disabledService = new ProviderBackedAdService(noop, false);
    expect(disabledService.isPlacementEnabled('fail-continue')).toBe(false);
    expect((await disabledService.showRewarded('fail-continue')).status).toBe('unavailable');

    const enabledNoop = new ProviderBackedAdService(noop, true);
    expect((await enabledNoop.showRewarded('fail-continue')).status).toBe('error');

    const mock = new MockRewardedAdProvider(null);
    const mockService = new ProviderBackedAdService(mock);
    expect(mockService.isPlacementEnabled('fail-continue')).toBe(true);
    const pending = mockService.showRewarded('fail-continue');
    mock.settle('complete');
    expect((await pending).status).toBe('rewarded');
  });
});
