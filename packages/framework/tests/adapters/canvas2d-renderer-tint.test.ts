import { describe, expect, it } from 'vitest';
import { Canvas2DRenderer, type Canvas2DLike, type BlitResolver } from '../../src/adapters/canvas2d/canvas2d-renderer.js';
import { createTintBlitResolver } from '../../src/adapters/canvas2d/tint-blit-resolver.js';
import { TintSpriteCache, type TintCanvasFactory, type TintCanvasLike, type TintContext2DLike } from '../../src/adapters/canvas2d/tint-sprite-cache.js';
import {
  compositeTintMask,
  scaleStraightRgb,
  tintFx,
  tintFxDim,
  tintFxDimRead,
  tintFxDimStop,
} from '../../src/core/bake/tint-composite.js';
import type { BlitCommand, BlitFx } from '../../src/core/render/render-model.js';
import { Viewport } from '../../src/core/render/viewport.js';
import { RenderModelBuilder } from '../../src/core/render/render-model.js';

/**
 * `[WXG-T-226 EP12-B3 / ADR-0029 §8.1]` 渲染器的**取图钩子契约**。
 *
 * ⛔ 本文件**不改**既有 `canvas2d-renderer.test.ts`（封箱基准邻件，K-082）⇒ 另立新文件。
 *
 * ## 契约三条（逐条钉住）
 *
 * 1. **单一钩子**：渲染器只调 `resolve(cmd)`，⛔ 自己不解释 `fx`（换效果不用改渲染器）。
 * 2. **未注入 = 退回注册表**：与本批之前逐字节相同（V-5 绿线锚）。
 * 3. **resolver 总责**：它返回什么就贴什么；返回 `undefined` 即跳过，⛔ 渲染器不回落。
 */

interface Draw { image: object; x: number; y: number; w: number; h: number }

function mockCtx(draws: Draw[]): Canvas2DLike {
  const noop = () => { /* noop */ };
  return {
    save: noop, restore: noop, setTransform: noop, clearRect: noop, fillRect: noop,
    beginPath: noop, closePath: noop, rect: noop, arc: noop, moveTo: noop, lineTo: noop,
    translate: noop, scale: noop, fill: noop, stroke: noop, fillText: noop,
    drawImage: (image, x, y, w, h) => { draws.push({ image, x, y, w, h }); },
    fillStyle: '', strokeStyle: '', lineWidth: 0, globalAlpha: 1,
    font: '', textAlign: '', textBaseline: '',
  };
}

const MASK_TEXTURE = { id: 'mask-tex' };
const SPRITE = { id: 'composited-sprite' };

function makeRenderer(opts: { resolver?: BlitResolver; textures?: Record<string, object> } = {}) {
  const draws: Draw[] = [];
  const ctx = mockCtx(draws);
  const viewport = new Viewport(100, 100);
  viewport.resize(100, 100);
  const renderer = new Canvas2DRenderer(ctx, viewport, {
    textureRegistry: { get: (id) => opts.textures?.[id] },
    blitResolver: opts.resolver,
  });
  return { renderer, draws, ctx };
}

function blitModel(fx?: BlitFx): RenderModelBuilder {
  const b = new RenderModelBuilder(100, 100);
  b.begin();
  b.rect(0, 0, 100, 100, { fill: '#000000' });
  if (fx === undefined) b.blit('mask-tex', 10, 10, 30, 30);
  else b.blit('mask-tex', 10, 10, 30, 30, { fx });
  return b;
}

/** 一条命令一条 sprite 的假 cache（只验接线，不重复验合成数学）。 */
function stubCache() {
  const calls: { maskId: string; tint: string }[] = [];
  const cache = { get: (maskId: string, tint: string) => { calls.push({ maskId, tint }); return SPRITE; } };
  return { cache, calls };
}

describe('Canvas2DRenderer · 取图钩子（EP12-B3 / ADR-0029 §8.1）', () => {
  it('契约 1：渲染器只调 resolve(cmd)，⛔ 自己不解释 fx', () => {
    const seen: string[] = [];
    const { renderer, draws } = makeRenderer({
      resolver: { resolve: (cmd) => { seen.push(cmd.textureId); return SPRITE; } },
      textures: { 'mask-tex': MASK_TEXTURE },
    });
    renderer.draw(blitModel(tintFx('#fdf6e9')).end());
    expect(seen).toEqual(['mask-tex']);
    expect(draws).toHaveLength(1);
    expect(draws[0]!.image).toBe(SPRITE);
  });

  it('契约 2：未注入 resolver ⇒ 退回注册表（V-5 绿线锚）', () => {
    const { renderer, draws } = makeRenderer({ textures: { 'mask-tex': MASK_TEXTURE } });
    renderer.draw(blitModel().end());
    expect(draws).toHaveLength(1);
    expect(draws[0]!.image).toBe(MASK_TEXTURE);
  });

  it('契约 2：未注入 resolver 且注册表也没有 ⇒ 静默跳过（不抛）', () => {
    const { renderer, draws } = makeRenderer();
    expect(() => renderer.draw(blitModel().end())).not.toThrow();
    expect(draws).toHaveLength(0);
  });

  it('契约 3：resolver 返回 undefined ⇒ 跳过，⛔ 渲染器不回落去贴裸 mask', () => {
    const { renderer, draws } = makeRenderer({
      resolver: { resolve: () => undefined },
      textures: { 'mask-tex': MASK_TEXTURE },
    });
    renderer.draw(blitModel(tintFx('#fdf6e9')).end());
    expect(draws).toHaveLength(0);
  });

  it('契约 3：resolver 对无 fx 的 blit 也有决定权（总责语义）', () => {
    // ⛔ 这不是「无 fx 就该问注册表」—— 那是 helper 的分流职责，不是渲染器的
    const { renderer, draws } = makeRenderer({
      resolver: { resolve: () => SPRITE },
      textures: { 'mask-tex': MASK_TEXTURE },
    });
    renderer.draw(blitModel().end());
    expect(draws[0]!.image).toBe(SPRITE);
  });
});

describe('createTintBlitResolver · 着色策略接线', () => {
  it('有 fx ⇒ 取合成 sprite（并把 base 颜色透传下去）', () => {
    const { cache, calls } = stubCache();
    const resolver = createTintBlitResolver(cache as unknown as TintSpriteCache, { get: () => MASK_TEXTURE });
    const out = resolver.resolve(blitModel(tintFx('#fdf6e9')).end().commands[1] as BlitCommand);
    expect(calls).toEqual([{ maskId: 'mask-tex', tint: '#fdf6e9' }]);
    expect(out).toBe(SPRITE);
  });

  it('无 fx ⇒ 走注册表（不碰合成）', () => {
    const { cache, calls } = stubCache();
    const resolver = createTintBlitResolver(cache as unknown as TintSpriteCache, { get: () => MASK_TEXTURE });
    const out = resolver.resolve(blitModel().end().commands[1] as BlitCommand);
    expect(calls).toHaveLength(0);
    expect(out).toBe(MASK_TEXTURE);
  });

  it('fx 存在但 base 不可用 ⇒ undefined（跳过，⛔ 不回落贴裸 mask）', () => {
    const { cache, calls } = stubCache();
    const resolver = createTintBlitResolver(cache as unknown as TintSpriteCache, { get: () => MASK_TEXTURE });
    const cmd = blitModel({ base: 123 } as unknown as BlitFx).end().commands[1] as BlitCommand;
    expect(resolver.resolve(cmd)).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it('真 cache 接线：合成失败 ⇒ undefined（逐条降级不中断整帧）', () => {
    const failing: TintCanvasFactory = {
      createCanvas(width: number, height: number): TintCanvasLike {
        const ctx: TintContext2DLike = {
          drawImage: () => { /* noop */ },
          getImageData: () => ({ data: new Uint8ClampedArray(width * height * 4) }),
          putImageData: () => { throw new Error('OOM'); },
        };
        return { width, height, getContext: () => ctx };
      },
    };
    const cache = new TintSpriteCache(failing, { get: () => ({}) }, {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      flipY: false,
      size: 8,
    });
    const resolver = createTintBlitResolver(cache, { get: () => MASK_TEXTURE });
    const cmd = blitModel(tintFx('#fdf6e9')).end().commands[1] as BlitCommand;
    expect(resolver.resolve(cmd)).toBeUndefined();
    expect(cache.stats.errors).toBe(1);
  });
});

// ── [WXG-T-1172] Focus Dim 乘暗：fx 键、后置乘式与满档缓存腿 ───────────────────

describe('tint-composite · Focus Dim 键与 scaleStraightRgb（WXG-T-1172）', () => {
  it('tintFxDim 返回恰好 { base, dim, dimStop }（键序固定，⛔ 无 alpha 键）', () => {
    const fx = tintFxDim('#fdf6e9', 0.13, 0.26);
    expect(Object.keys(fx)).toEqual(['base', 'dim', 'dimStop']);
    expect(fx.base).toBe('#fdf6e9');
    expect(fx.dim).toBe(0.13);
    expect(fx.dimStop).toBe(0.26);
  });

  it('tintFxDimRead：仅有限数且 > 0 才返回；tintFxDimStop：另需 ≤ 1', () => {
    expect(tintFxDimRead(undefined)).toBeUndefined();
    expect(tintFxDimRead({})).toBeUndefined();
    expect(tintFxDimRead({ dim: 0 })).toBeUndefined();
    expect(tintFxDimRead({ dim: -0.2 })).toBeUndefined();
    expect(tintFxDimRead({ dim: Number.NaN })).toBeUndefined();
    expect(tintFxDimRead({ dim: '0.26' })).toBeUndefined();
    expect(tintFxDimRead({ dim: 0.26 })).toBe(0.26);
    expect(tintFxDimStop({ dimStop: 0 })).toBeUndefined();
    expect(tintFxDimStop({ dimStop: 1.2 })).toBeUndefined();
    expect(tintFxDimStop({ dimStop: Number.POSITIVE_INFINITY })).toBeUndefined();
    expect(tintFxDimStop({ dimStop: 'x' })).toBeUndefined();
    expect(tintFxDimStop({ dimStop: 1 })).toBe(1);
    expect(tintFxDimStop({ dimStop: 0.26 })).toBe(0.26);
  });

  it('scaleStraightRgb：先合成再乘 ≠ 先乘基色再合成；A 不动；shape=0 纹素仍 0', () => {
    // 纹素 ①：d=0.70 / l=0 / shape=1（暗层）；纹素 ②：d=1 / l≈0.502 / shape=1（亮层，
    // 两口径在此分裂）；纹素 ③：shape=0（compositeTintMask 已清零 RGB）。
    const mask = new Uint8ClampedArray([
      179, 0, 255, 255,
      255, 128, 255, 255,
      0, 0, 0, 255,
    ]);
    const rgb = { r: 253, g: 246, b: 233 };
    const k = 0.74;
    const dst = new Uint8ClampedArray(12);
    compositeTintMask(dst, mask, rgb);
    const before = Uint8ClampedArray.from(dst);
    scaleStraightRgb(dst, k);
    for (let i = 0; i < 8; i += 4) {
      expect(dst[i]).toBe(Math.round(before[i]! * k));
      expect(dst[i + 1]).toBe(Math.round(before[i + 1]! * k));
      expect(dst[i + 2]).toBe(Math.round(before[i + 2]! * k));
      expect(dst[i + 3]).toBe(before[i + 3]); // A 不动
    }
    // 反证：先把基色乘 k 再合成（被禁口径），亮层纹素不等。
    const alt = new Uint8ClampedArray(12);
    compositeTintMask(alt, mask, {
      r: Math.round(rgb.r * k), g: Math.round(rgb.g * k), b: Math.round(rgb.b * k),
    });
    expect(alt[4]).not.toBe(dst[4]);
    // shape=0 乘后仍全 0；负 k 钳 0（A 仍不动）；k=1 恒等；NaN ⇒ 无操作（P2-③ 防御收口）。
    expect([dst[8], dst[9], dst[10], dst[11]]).toEqual([0, 0, 0, 0]);
    const buf = new Uint8ClampedArray([10, 20, 30, 40]);
    const snap = Uint8ClampedArray.from(buf);
    scaleStraightRgb(buf, 1);
    expect(Array.from(buf)).toEqual(Array.from(snap));
    scaleStraightRgb(buf, -1);
    expect(Array.from(buf)).toEqual([0, 0, 0, 40]);
    buf.set(snap);
    scaleStraightRgb(buf, Number.NaN);
    expect(Array.from(buf)).toEqual(Array.from(snap)); // 无守卫时 NaN 乘后 coerced 成 0 ⇒ 本例必红
  });
});

/** 满档烘面假画布：`drawImage` 吃假 sprite 的 `data`，`putImageData` 落盘可检。 */
function fakeBakeCanvas(w: number, h: number, log: { created: number }) {
  log.created += 1;
  let src: Uint8ClampedArray | null = null;
  let out = new Uint8ClampedArray(w * h * 4);
  const canvas = {
    width: w,
    height: h,
    pixels: () => out,
    getContext: (_t: '2d') => ({
      drawImage: (image: object) => {
        const d = (image as { data?: Uint8ClampedArray }).data;
        src = d ? Uint8ClampedArray.from(d) : new Uint8ClampedArray(w * h * 4);
      },
      getImageData: () => ({ data: Uint8ClampedArray.from(src ?? new Uint8ClampedArray(w * h * 4)) }),
      putImageData: (data: { data: Uint8ClampedArray }) => { out = Uint8ClampedArray.from(data.data); },
    }),
  };
  return canvas;
}

describe('createTintBlitResolver · Focus Dim 满档缓存腿（WXG-T-1172）', () => {
  it('不同 dim、同 dimStop ⇒ 只合成只烘一张；无 dim 命令走原缓存不进满档', () => {
    const SPRITE_FAKE = {
      width: 2, height: 1,
      data: new Uint8ClampedArray([200, 100, 50, 255, 0, 0, 0, 0]),
    };
    const calls: { maskId: string; tint: string }[] = [];
    const cache = { get: (maskId: string, tint: string) => { calls.push({ maskId, tint }); return SPRITE_FAKE; } };
    const log = { created: 0 };
    const createCanvas = ((w: number, h: number) => fakeBakeCanvas(w, h, log)) as unknown as (
      w: number, h: number
    ) => { width: number; height: number } | null;
    const resolver = createTintBlitResolver(
      cache as unknown as TintSpriteCache, { get: () => MASK_TEXTURE }, createCanvas as never,
    );
    const r1 = resolver.resolve(blitModel(tintFxDim('#a11b23', 0.1, 0.26)).end().commands[1] as BlitCommand);
    expect(calls).toHaveLength(1); // 首次：合成（cache.get）一次
    expect(log.created).toBe(1); // 烘满档一张
    const r2 = resolver.resolve(blitModel(tintFxDim('#a11b23', 0.26, 0.26)).end().commands[1] as BlitCommand);
    expect(r2).toBe(r1); // 斜坡中段与满档命中同一张
    expect(calls).toHaveLength(1); // ⛔ 不重新合成
    expect(log.created).toBe(1); // ⛔ 不重烘
    // 像素：RGB = 合成结果乘 k=1−0.26 取整，A 不动，shape=0 纹素仍 0。
    const baked = (r1 as { pixels(): Uint8ClampedArray }).pixels();
    expect([baked[0], baked[1], baked[2], baked[3]]).toEqual([
      Math.round(200 * 0.74), Math.round(100 * 0.74), Math.round(50 * 0.74), 255,
    ]);
    expect(Array.from(baked.subarray(4, 8))).toEqual([0, 0, 0, 0]);
    // 未带 dim 的同 base 命令 ⇒ 原缓存，⛔ 不进满档、也不串满档缓存。
    const r3 = resolver.resolve(blitModel(tintFx('#a11b23')).end().commands[1] as BlitCommand);
    expect(r3).toBe(SPRITE_FAKE);
    expect(calls).toHaveLength(2);
    expect(log.created).toBe(1);
  });

  it('dim 命令不带 alpha ⇒ 渲染 globalAlpha 恒 1（退让不用透明度）', () => {
    const { renderer, ctx, draws } = makeRenderer({
      resolver: { resolve: () => SPRITE },
      textures: { 'mask-tex': MASK_TEXTURE },
    });
    renderer.draw(blitModel(tintFxDim('#fdf6e9', 0.26, 0.26)).end());
    expect(draws).toHaveLength(1);
    expect(ctx.globalAlpha).toBe(1);
  });
});
