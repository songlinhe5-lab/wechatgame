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

describe('DefaultAdService [WXG-T-1202] 重试 / 插屏互斥 / 埋点补强', () => {
  function createRetryRewardedAd(secondShowFails = false): {
    instance: RawRewardedAdInstance;
    loadCalls: number;
    showCalls: number;
    triggerClose: (isEnded: boolean) => void;
    triggerError: (err: RawRewardedAdError) => void;
  } {
    let closeCb: ((res: RawRewardedAdClose) => void) | null = null;
    let errorCb: ((res: RawRewardedAdError) => void) | null = null;
    const state = {
      loadCalls: 0,
      showCalls: 0,
      triggerClose: (isEnded: boolean): void => {
        closeCb?.({ isEnded });
      },
      triggerError: (err: RawRewardedAdError): void => {
        errorCb?.(err);
      },
      instance: {
        load: (): Promise<unknown> => {
          state.loadCalls += 1;
          return Promise.resolve();
        },
        show: (): Promise<unknown> => {
          state.showCalls += 1;
          if (state.showCalls === 1 || secondShowFails) {
            return Promise.reject({ errCode: 1004, errMsg: 'ad expired' });
          }
          return Promise.resolve();
        },
        onError: (cb: (res: RawRewardedAdError) => void): void => {
          errorCb = cb;
        },
        onClose: (cb: (res: RawRewardedAdClose) => void): void => {
          closeCb = cb;
        },
        destroy: (): void => {},
      },
    };
    return state;
  }

  function createFakeInterstitial(withClose: boolean, showRejects = false): {
    ad: RawInterstitialAdInstance;
    showCalls: number;
    destroyed: boolean;
    triggerClose: () => void;
    triggerError: (err: RawRewardedAdError) => void;
  } {
    let closeCb: (() => void) | null = null;
    let errorCb: ((res: RawRewardedAdError) => void) | null = null;
    const state = {
      showCalls: 0,
      destroyed: false,
      triggerClose: (): void => {
        closeCb?.();
      },
      triggerError: (err: RawRewardedAdError): void => {
        errorCb?.(err);
      },
      ad: {
        load: (): Promise<unknown> => Promise.resolve(),
        show: (): Promise<unknown> => {
          state.showCalls += 1;
          return showRejects ? Promise.reject({ errMsg: 'show fail' }) : Promise.resolve();
        },
        onError: withClose
          ? (cb: (res: RawRewardedAdError) => void): void => {
              errorCb = cb;
            }
          : undefined,
        onClose: withClose
          ? (cb: () => void): void => {
              closeCb = cb;
            }
          : undefined,
        destroy: (): void => {
          state.destroyed = true;
        },
      } as RawInterstitialAdInstance,
    };
    return state;
  }

  it('rewarded show() first reject → load() → retry show() → rewarded on isEnded close', async () => {
    const fake = createRetryRewardedAd();
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      createRewardedAd: () => fake.instance,
    });
    const p = service.showRewarded('fail-continue');
    await flush();
    await flush();
    expect(fake.showCalls).toBe(2); // 首次 reject 后重载并重试一次
    expect(fake.loadCalls).toBeGreaterThanOrEqual(2);
    fake.triggerClose(true);
    expect((await p).status).toBe('rewarded');
  });

  it('rewarded retry show() failing again converges to error and releases busy', async () => {
    const fake = createRetryRewardedAd(true);
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      createRewardedAd: () => fake.instance,
    });
    const outcome = await service.showRewarded('fail-continue');
    expect(outcome.status).toBe('error');
    expect(fake.showCalls).toBe(2);
    // busy 已释放：下一次请求不再 busy（虽仍 error，但状态机可重入）
    expect((await service.showRewarded('fail-continue')).status).not.toBe('busy');
  });

  it('rewarded onError callback converges to error outcome', async () => {
    const fake = createFakeRewardedAd(true);
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      createRewardedAd: () => fake.instance,
    });
    const p = service.showRewarded('fail-continue');
    await flush();
    fake.triggerError({ errCode: 7, errMsg: 'network' });
    const outcome = await p;
    expect(outcome.status).toBe('error');
  });

  it('showInterstitial holds busy + audio hooks until onClose (idempotent exactly once)', async () => {
    const fakeR = createFakeRewardedAd(true);
    const fakeI = createFakeInterstitial(true);
    const onBeforeShow = vi.fn();
    const onAfterShow = vi.fn();
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      resolveInterstitialAdUnitId: () => 'adunit-i',
      createRewardedAd: () => fakeR.instance,
      createInterstitialAd: () => fakeI.ad,
      onBeforeShow,
      onAfterShow,
    });

    const p = service.showInterstitial('natural-break');
    expect(onBeforeShow).toHaveBeenCalledTimes(1);
    // 展示在飞：并发激励请求必须 busy
    expect((await service.showRewarded('fail-continue')).status).toBe('busy');
    expect(await p).toBe(true);
    // show 成功但 close 未到 ⇒ 仍 busy、音频仍暂停
    expect((await service.showRewarded('fail-continue')).status).toBe('busy');
    expect(onAfterShow).not.toHaveBeenCalled();

    fakeI.triggerClose();
    fakeI.triggerClose(); // 重复事件不得双调
    expect(onAfterShow).toHaveBeenCalledTimes(1);
    expect(onBeforeShow).toHaveBeenCalledTimes(1);
    // busy 释放
    const p3 = service.showRewarded('fail-continue');
    await flush();
    expect(onBeforeShow).toHaveBeenCalledTimes(2);
    fakeR.triggerClose(true);
    expect((await p3).status).toBe('rewarded');
  });

  it('showInterstitial onError and destroy() both release the lock exactly once', async () => {
    const fakeI = createFakeInterstitial(true);
    const onAfterShow = vi.fn();
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      resolveInterstitialAdUnitId: () => 'adunit-i',
      createRewardedAd: () => null,
      createInterstitialAd: () => fakeI.ad,
      onAfterShow,
    });
    expect(await service.showInterstitial('natural-break')).toBe(true);
    fakeI.triggerError({ errMsg: 'boom' });
    expect(onAfterShow).toHaveBeenCalledTimes(1);

    // destroy 兜底：在飞未 close 时 destroy 释放且恰 1 次
    const fakeI2 = createFakeInterstitial(true);
    const onAfterShow2 = vi.fn();
    const service2 = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      resolveInterstitialAdUnitId: () => 'adunit-i2',
      createRewardedAd: () => null,
      createInterstitialAd: () => fakeI2.ad,
      onAfterShow: onAfterShow2,
    });
    expect(await service2.showInterstitial('natural-break')).toBe(true);
    service2.destroy();
    expect(onAfterShow2).toHaveBeenCalledTimes(1);
    fakeI2.triggerClose();
    expect(onAfterShow2).toHaveBeenCalledTimes(1); // 幂等：close 后到不再双调
  });

  it('showInterstitial without onClose releases immediately; show() rejection returns false', async () => {
    const fakeI = createFakeInterstitial(false);
    const onBeforeShow = vi.fn();
    const onAfterShow = vi.fn();
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      resolveInterstitialAdUnitId: () => 'adunit-i',
      createRewardedAd: () => null,
      createInterstitialAd: () => fakeI.ad,
      onBeforeShow,
      onAfterShow,
    });
    expect(await service.showInterstitial('natural-break')).toBe(true);
    expect(onBeforeShow).toHaveBeenCalledTimes(1);
    expect(onAfterShow).toHaveBeenCalledTimes(1); // 无 onClose ⇒ 立即恢复

    const fakeBad = createFakeInterstitial(false, true);
    const service2 = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-r',
      resolveInterstitialAdUnitId: () => 'adunit-i',
      createRewardedAd: () => null,
      createInterstitialAd: () => fakeBad.ad,
      onBeforeShow,
      onAfterShow,
    });
    expect(await service2.showInterstitial('natural-break')).toBe(false);
    expect(onBeforeShow).toHaveBeenCalledTimes(2);
    expect(onAfterShow).toHaveBeenCalledTimes(2); // 抛错腿同样成对释放
  });

  it('preload reports ad_preload once per real load trigger', () => {
    const fake = createFakeRewardedAd(true);
    const track = vi.fn();
    const service = new DefaultAdService({
      resolveAdUnitId: () => 'adunit-p',
      createRewardedAd: () => fake.instance,
      analytics: { track, reportError: vi.fn() },
    });
    service.preload('fail-continue');
    expect(track).toHaveBeenCalledWith('ad_preload', {
      placement: 'fail-continue',
      adUnitId: 'adunit-p',
    });
    service.preload('fail-continue'); // loading/ready 在途 ⇒ 不重复上报
    expect(track).toHaveBeenCalledTimes(1);
  });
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
