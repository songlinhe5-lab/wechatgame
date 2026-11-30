import { describe, expect, it, vi } from 'vitest';
import { createEngineHostEnv } from '../../src/adapters/cocos/host-env.js';
import {
  DouyinMiniGameDriver,
  MiniGamePlatform,
  NodePlatform,
  WebPlatform,
  WechatMiniGameDriver,
} from '../../src/platform/index.js';
import type { WxApi } from '../../src/platform/minigame/drivers/wechat.js';
import type { TtApi } from '../../src/platform/minigame/drivers/douyin.js';

function minimalWx(): WxApi {
  return {
    getStorageSync: () => '',
    setStorageSync: () => {},
    removeStorageSync: () => {},
    getStorageInfoSync: () => ({ keys: [] }),
    getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 3 }),
    getLaunchOptionsSync: () => ({ query: { carrier: 'off', studio: 'http://127.0.0.1:8787' } }),
    createCanvas: () => ({ tag: 'wx-canvas' }),
    loadSubpackage: () => ({}),
    request: ({ success }) => success?.({ data: { from: 'wx' }, statusCode: 200 }),
  };
}

function minimalTt(): TtApi {
  return {
    getStorageSync: () => '',
    setStorageSync: () => {},
    removeStorageSync: () => {},
    getStorageInfoSync: () => ({ keys: [] }),
    getSystemInfoSync: () => ({ windowWidth: 400, windowHeight: 860, pixelRatio: 2 }),
    getLaunchOptionsSync: () => ({ query: { blitdbg: '1' } }),
    createCanvas: () => ({ tag: 'tt-canvas' }),
    loadSubpackage: () => ({}),
    request: ({ success }) => success?.({ data: { from: 'tt' }, statusCode: 200 }),
  };
}

describe('Cocos EngineHostEnv (A2b)', () => {
  it('exposes WeChat channel quirks and delegates canvas/query/httpGet without wx globals', async () => {
    const platform = new MiniGamePlatform(new WechatMiniGameDriver(minimalWx()), {
      buildEnv: { mode: 'release', debugAllowed: false },
    });
    const env = createEngineHostEnv(platform);

    expect(env.channel).toBe('wechat');
    expect(env.isMiniGame).toBe(true);
    expect(env.debugAllowed).toBe(false);
    expect(env.quirks.touchUsesRawScreenY).toBe(true);
    expect(env.quirks.supportsOffscreen2DCanvas).toBe(true);
    expect(env.quirks.requiresManualAudioUnlock).toBe(true);
    expect(env.quirks.supportsSubpackages).toBe(true);
    expect(env.getLaunchQuery()).toEqual({ carrier: 'off', studio: 'http://127.0.0.1:8787' });
    expect(env.createOffscreenCanvas(128, 128)).toEqual({ tag: 'wx-canvas' });
    await expect(env.httpGet('https://studio.local/latest')).resolves.toEqual({ from: 'wx' });
  });

  it('exposes Douyin channel quirks and delegates canvas/query/httpGet without tt globals', async () => {
    const platform = new MiniGamePlatform(new DouyinMiniGameDriver(minimalTt()), {
      buildEnv: { mode: 'staging', debugAllowed: true },
    });
    const env = createEngineHostEnv(platform);

    expect(env.channel).toBe('douyin');
    expect(env.isMiniGame).toBe(true);
    expect(env.debugAllowed).toBe(true);
    expect(env.quirks.touchUsesRawScreenY).toBe(true);
    expect(env.quirks.supportsSubpackages).toBe(true);
    expect(env.getLaunchQuery()).toEqual({ blitdbg: '1' });
    expect(env.createOffscreenCanvas(256, 256)).toEqual({ tag: 'tt-canvas' });
    await expect(env.httpGet('https://studio.local/latest')).resolves.toEqual({ from: 'tt' });
  });

  it('handles Web and Node platforms cleanly', async () => {
    const web = createEngineHostEnv(new WebPlatform({ buildEnv: { mode: 'dev', debugAllowed: true } }));
    expect(web.channel).toBe('web');
    expect(web.isMiniGame).toBe(false);
    expect(web.quirks.touchUsesRawScreenY).toBe(false);
    expect(web.quirks.supportsSubpackages).toBe(false);

    const nodePlatform = new NodePlatform();
    nodePlatform.httpGet = vi.fn().mockResolvedValue({ ok: true });
    const nodeEnv = createEngineHostEnv(nodePlatform);
    expect(nodeEnv.channel).toBe('node');
    expect(nodeEnv.isMiniGame).toBe(false);
    expect(nodeEnv.quirks.touchUsesRawScreenY).toBe(false);
    await expect(nodeEnv.httpGet('http://example.test')).resolves.toEqual({ ok: true });
  });
});
