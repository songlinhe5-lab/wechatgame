import { describe, expect, it } from 'vitest';
import { createTintBlitResolver } from '../../src/adapters/canvas2d/tint-blit-resolver.js';
import {
    mulTintFx,
    mulTintFxRead,
    nineSliceFxRead,
    nineSliceTintFx,
} from '../../src/core/bake/nine-slice-fx.js';
import type { TintSpriteCache } from '../../src/adapters/canvas2d/tint-sprite-cache.js';
import type { BlitCommand } from '../../src/core/render/render-model.js';

type Pixels = Uint8ClampedArray;
interface FakeCanvas {
    width: number;
    height: number;
    pixels: Pixels;
    getContext(t: '2d'): FakeCtx | null;
}
interface FakeCtx {
    drawImage(src: FakeCanvas | FakeSource, sx: number, sy: number, sw: number, sh: number,
              dx: number, dy: number, dw: number, dh: number): void;
    getImageData(sx: number, sy: number, sw: number, sh: number): { data: Pixels };
    putImageData(data: { data: Pixels }, dx: number, dy: number): void;
}
type FakeSource = Pixels & { width: number; height: number };

function makeSource(width: number, height: number, rgba: number[]): FakeSource {
    const data = new Uint8ClampedArray(width * height * 4);
    data.set(rgba);
    return Object.assign(data, { width, height });
}

function makeFactory() {
    const created: FakeCanvas[] = [];
    const create = (w: number, h: number): FakeCanvas => {
        const canvas: FakeCanvas = {
            width: w,
            height: h,
            pixels: new Uint8ClampedArray(w * h * 4),
            getContext: () => ctx,
        };
        const ctx: FakeCtx = {
            drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
                const srcPixels = 'pixels' in src ? src.pixels : src;
                if (sx === 0 && sy === 0 && sw === src.width && sh === src.height && dw === w && dh === h) {
                    canvas.pixels.set(srcPixels);
                    return;
                }
                // 最近邻拷贝子区域（覆盖 9-slice 3×3 分片测试）
                for (let y = 0; y < dh; y++) {
                    const syIdx = Math.min(src.height - 1, sy + Math.floor((y / Math.max(1, dh)) * sh));
                    for (let x = 0; x < dw; x++) {
                        const sxIdx = Math.min(src.width - 1, sx + Math.floor((x / Math.max(1, dw)) * sw));
                        const from = (syIdx * src.width + sxIdx) * 4;
                        const to = ((dy + y) * w + (dx + x)) * 4;
                        canvas.pixels[to] = srcPixels[from]!;
                        canvas.pixels[to + 1] = srcPixels[from + 1]!;
                        canvas.pixels[to + 2] = srcPixels[from + 2]!;
                        canvas.pixels[to + 3] = srcPixels[from + 3]!;
                    }
                }
            },
            getImageData(sx, sy, sw, sh) {
                const out = new Uint8ClampedArray(sw * sh * 4);
                for (let y = 0; y < sh; y++) {
                    const from = ((sy + y) * canvas.width + sx) * 4;
                    out.set(canvas.pixels.subarray(from, from + sw * 4), y * sw * 4);
                }
                return { data: out };
            },
            putImageData(img, dx, dy) {
                for (let y = 0; y < canvas.height - dy; y++) {
                    const to = ((dy + y) * canvas.width + dx) * 4;
                    canvas.pixels.set(
                        img.data.subarray(y * (canvas.width - dx) * 4, (y + 1) * (canvas.width - dx) * 4),
                        to,
                    );
                }
            },
        };
        created.push(canvas);
        return canvas;
    };
    return { create, created };
}

function cmd(textureId: string, w: number, h: number, fx?: BlitCommand['fx']): BlitCommand {
    return { kind: 'blit', textureId, x: 0, y: 0, w, h, ...(fx === undefined ? {} : { fx }) };
}

describe('nine-slice-fx · mulTint helpers', () => {
    it('mulTintFx 与 nineSliceTintFx 正确编码/解码 hex', () => {
        const mt = mulTintFx('#696187');
        expect(mulTintFxRead(mt)).toBe('#696187');
        expect(nineSliceFxRead(mt)).toBeUndefined();

        const nst = nineSliceTintFx(64, 48, '#9A6232');
        expect(nineSliceFxRead(nst)).toEqual({ capX: 64, capY: 48 });
        expect(mulTintFxRead(nst)).toBe('#9A6232');
    });

    it('缺键或空串返回 undefined', () => {
        expect(mulTintFxRead({ mulTint: '' })).toBeUndefined();
        expect(mulTintFxRead(undefined)).toBeUndefined();
    });
});

describe('createTintBlitResolver · mulTint & nineSlice+mulTint', () => {
    it('纯 mulTint：灰度像素 (200,200,200,180) × #804020 保留 alpha 并精确乘法', () => {
        const src = makeSource(1, 1, [200, 200, 200, 180]);
        const registry = { get: () => src };
        const { create, created } = makeFactory();
        const resolver = createTintBlitResolver({} as TintSpriteCache, registry, create);

        const out = resolver.resolve(cmd('wood', 1, 1, mulTintFx('#804020'))) as FakeCanvas;
        // round(200 * 128 / 255) = 100, round(200 * 64 / 255) = 50, round(200 * 32 / 255) = 25
        expect(Array.from(out.pixels)).toEqual([100, 50, 25, 180]);

        // 同键命中缓存
        const out2 = resolver.resolve(cmd('wood', 1, 1, mulTintFx('#804020')));
        expect(out2).toBe(out);
        expect(created).toHaveLength(1);
    });

    it('nineSliceTintFx：先乘色再 9-slice，不同皮肤各自缓存不串味', () => {
        // 3×3 灰度图（统一 255,255,255,255）
        const rgba: number[] = [];
        for (let i = 0; i < 9; i++) rgba.push(255, 255, 255, 255);
        const src = makeSource(3, 3, rgba);
        const registry = { get: () => src };
        const { create } = makeFactory();
        const resolver = createTintBlitResolver({} as TintSpriteCache, registry, create);

        const warm = resolver.resolve(cmd('panel', 6, 6, nineSliceTintFx(1, 1, '#9A6232'))) as FakeCanvas;
        const cool = resolver.resolve(cmd('panel', 6, 6, nineSliceTintFx(1, 1, '#696187'))) as FakeCanvas;
        expect(warm).not.toBe(cool);
        expect(Array.from(warm.pixels.subarray(0, 4))).toEqual([0x9a, 0x62, 0x32, 255]);
        expect(Array.from(cool.pixels.subarray(0, 4))).toEqual([0x69, 0x61, 0x87, 255]);
    });
});
