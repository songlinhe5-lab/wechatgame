import { describe, expect, it, vi } from 'vitest';
import {
  MiniGameBannerAdPort,
  MiniGamePlatform,
  NoopBannerAdPort,
  WechatMiniGameDriver,
} from '../../src/platform/index.js';
import type {
  MiniGameDriver,
  RawBannerAdInstance,
  RawBannerAdResizeEvent,
  RawBannerAdStyle,
  WxApi,
} from '../../src/platform/index.js';

type AdError = { errMsg?: string; errCode?: number };

function makeDriver(overrides: Partial<MiniGameDriver> = {}): MiniGameDriver {
  const base: Record<string, unknown> = {
    channel: 'wechat',
    capabilities: new Set(),
    isAvailable: true,
    createStorage: () => ({
      get: () => null,
      set: () => {},
      remove: () => {},
      keys: () => [],
      clear: () => {},
    }),
    getWindowMetrics: () => ({
      windowWidth: 390,
      windowHeight: 844,
      pixelRatio: 3,
      safeAreaTop: 0,
      safeAreaBottom: 0,
      capsuleRect: null,
    }),
    now: () => 0,
    requestFrame: () => ({ cancel: () => {} }),
    hasRewardedAdApi: () => false,
    onHide: () => () => {},
    onShow: () => () => {},
    getLaunchQuery: () => ({}),
  };
  return { ...base, ...overrides } as unknown as MiniGameDriver;
}

function makeRawAd() {
  let resizeCb: ((res: RawBannerAdResizeEvent) => void) | null = null;
  let errorCb: ((err: AdError) => void) | null = null;
  const ad = {
    style: { left: 0, top: 0, width: 390 } as { left?: number; top?: number; width?: number; height?: number },
    show: vi.fn(() => Promise.resolve()),
    hide: vi.fn(),
    destroy: vi.fn(),
    onResize: vi.fn((cb: (res: RawBannerAdResizeEvent) => void) => {
      resizeCb = cb;
    }),
    offResize: vi.fn((_cb: (res: RawBannerAdResizeEvent) => void) => {
      resizeCb = null;
    }),
    onError: vi.fn((cb: (err: AdError) => void) => {
      errorCb = cb;
    }),
    offError: vi.fn((_cb: (err: AdError) => void) => {
      errorCb = null;
    }),
    emitResize(res: RawBannerAdResizeEvent): void {
      resizeCb?.(res);
    },
    emitError(err: AdError): void {
      errorCb?.(err);
    },
  };
  return ad;
}

describe('BannerAdPort', () => {
  it('NoopBannerAdPort is unconfigured and performs no-ops', () => {
    const port = new NoopBannerAdPort();
    expect(port.configured).toBe(false);
    expect(port.heightDp).toBe(0);
    expect(() => {
      port.show();
      port.hide();
      port.destroy();
    }).not.toThrow();
    const unsub = port.onResize(() => {});
    expect(() => unsub()).not.toThrow();
  });

  it('empty/blank adUnitId or missing driver API never calls createBannerAd', () => {
    const create = vi.fn(() => makeRawAd() as unknown as RawBannerAdInstance);
    const withApi = makeDriver({ createBannerAd: create });
    for (const id of [undefined, '', '   ']) {
      const port = new MiniGameBannerAdPort(withApi, id);
      expect(port.configured).toBe(false);
      expect(port.heightDp).toBe(0);
    }
    expect(create).not.toHaveBeenCalled();
    const noApi = new MiniGameBannerAdPort(makeDriver(), 'adunit-1');
    expect(noApi.configured).toBe(false);
    noApi.show();
    noApi.hide();
    noApi.destroy();
  });

  it('creates a bottom-docked instance from window metrics and configures itself', () => {
    const raw = makeRawAd();
    const create = vi.fn((_id: string, _style: RawBannerAdStyle) => raw as unknown as RawBannerAdInstance);
    const port = new MiniGameBannerAdPort(makeDriver({ createBannerAd: create }), ' adunit-demo ');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith('adunit-demo', { left: 0, width: 390, top: 744 });
    expect(port.configured).toBe(true);
    expect(port.heightDp).toBe(0);
  });

  it('onResize updates heightDp, re-docks style.top and broadcasts valid heights only', () => {
    const raw = makeRawAd();
    const driver = makeDriver({
      createBannerAd: () => raw as unknown as RawBannerAdInstance,
    });
    const port = new MiniGameBannerAdPort(driver, 'adunit-1');
    const a = vi.fn();
    const b = vi.fn();
    const unsubA = port.onResize(a);
    port.onResize(b);

    raw.emitResize({ height: 90, width: 390 });
    expect(port.heightDp).toBe(90);
    expect(raw.style.top).toBe(754);
    expect(a).toHaveBeenCalledWith(90);
    expect(b).toHaveBeenCalledWith(90);

    unsubA();
    raw.emitResize({ height: 120 });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenLastCalledWith(120);
    expect(raw.style.top).toBe(724);

    for (const bad of [{ height: 0 }, { height: -20 }, { height: Number.NaN }, { height: Infinity }, {}]) {
      raw.emitResize(bad);
    }
    expect(port.heightDp).toBe(120);
    expect(raw.style.top).toBe(724);
    expect(b).toHaveBeenCalledTimes(2);

    raw.emitResize({ height: 900 });
    expect(port.heightDp).toBe(900);
    expect(raw.style.top).toBe(0);
  });

  it('show swallows sync throws and promise rejections; onError stays silent', async () => {
    const raw = makeRawAd();
    raw.show.mockImplementationOnce(() => Promise.reject(new Error('banner failed')));
    const port = new MiniGameBannerAdPort(
      makeDriver({ createBannerAd: () => raw as unknown as RawBannerAdInstance }),
      'adunit-1',
    );
    expect(() => port.show()).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();

    raw.show.mockImplementationOnce(() => {
      throw new Error('sync show failure');
    });
    expect(() => port.show()).not.toThrow();
    expect(() => raw.emitError({ errMsg: 'load fail', errCode: 1004 })).not.toThrow();
    expect(() => port.hide()).not.toThrow();
    expect(raw.hide).toHaveBeenCalledTimes(1);
  });

  it('destroy unbinds listeners, clears subscribers and destroys the instance', () => {
    const raw = makeRawAd();
    const port = new MiniGameBannerAdPort(
      makeDriver({ createBannerAd: () => raw as unknown as RawBannerAdInstance }),
      'adunit-1',
    );
    const cb = vi.fn();
    port.onResize(cb);
    port.destroy();
    expect(raw.offResize).toHaveBeenCalledTimes(1);
    expect(raw.offError).toHaveBeenCalledTimes(1);
    expect(raw.hide).toHaveBeenCalled();
    expect(raw.destroy).toHaveBeenCalledTimes(1);

    raw.show.mockClear();
    raw.hide.mockClear();
    port.show();
    port.hide();
    expect(raw.show).not.toHaveBeenCalled();
    expect(raw.hide).not.toHaveBeenCalled();
    expect(cb).not.toHaveBeenCalled();
  });
});

describe('MiniGamePlatform & WechatMiniGameDriver banner wiring', () => {
  it('createBannerAdPort degrades to Noop without id or driver API and configures otherwise', () => {
    const noApi = new MiniGamePlatform(makeDriver(), {});
    const noop = noApi.createBannerAdPort('adunit-1');
    expect(noop.configured).toBe(false);

    const raw = makeRawAd();
    const create = vi.fn(() => raw as unknown as RawBannerAdInstance);
    const withApi = new MiniGamePlatform(makeDriver({ createBannerAd: create }), {});
    const blank = withApi.createBannerAdPort('  ');
    expect(blank.configured).toBe(false);
    expect(create).not.toHaveBeenCalled();
    const configured = withApi.createBannerAdPort('adunit-2');
    expect(configured.configured).toBe(true);
    expect(create).toHaveBeenCalledWith('adunit-2', { left: 0, width: 390, top: 744 });
  });

  it('WechatMiniGameDriver exposes banner-ad capability and delegates createBannerAd', () => {
    const raw = makeRawAd();
    const wxCreate = vi.fn((_opts: { adUnitId: string; style: RawBannerAdStyle }) => raw);
    const wxBase: Record<string, unknown> = {
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
      createBannerAd: wxCreate,
    };
    const driver = new WechatMiniGameDriver(wxBase as unknown as WxApi);
    expect(driver.capabilities.has('banner-ad')).toBe(true);
    const style: RawBannerAdStyle = { left: 0, top: 744, width: 390 };
    expect(driver.createBannerAd('', style)).toBeNull();
    expect(wxCreate).not.toHaveBeenCalled();
    expect(driver.createBannerAd('adunit-3', style)).toBe(raw);
    expect(wxCreate).toHaveBeenCalledWith({
      adUnitId: 'adunit-3',
      style: { left: 0, top: 744, width: 390 },
    });

    const withoutApi = new WechatMiniGameDriver({
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
    } as unknown as WxApi);
    expect(withoutApi.capabilities.has('banner-ad')).toBe(false);
    expect(withoutApi.createBannerAd('adunit-3', style)).toBeNull();
  });
});
