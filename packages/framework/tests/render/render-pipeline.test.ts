import { describe, expect, it, vi } from 'vitest';
import type { RenderModel, RenderPass, Renderer } from '../../src/contracts/render.js';
import { RenderModelBuilder, RenderPipeline, Viewport } from '../../src/render/index.js';
import { Canvas2DRenderer, type Canvas2DLike } from '../../src/adapters/canvas2d/index.js';
import { CocosRenderModelRenderer, createColorFactory } from '../../src/adapters/cocos/index.js';

function stubCanvas2D(): Canvas2DLike {
  return {
    save: () => {},
    restore: () => {},
    setTransform: () => {},
    clearRect: () => {},
    fillRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    rect: () => {},
    arc: () => {},
    moveTo: () => {},
    lineTo: () => {},
    translate: () => {},
    scale: () => {},
    fill: () => {},
    stroke: () => {},
    fillText: () => {},
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
}

describe('RenderPipeline & Renderer Conformance', () => {
  it('runs beforeDraw/afterDraw passes in order, transforms model, and forwards resize/dispose', () => {
    const order: string[] = [];
    const target: Renderer = {
      draw: vi.fn((model) => {
        order.push(`draw:${model.background ?? 'none'}`);
      }),
      resize: vi.fn((w, h) => order.push(`resize:${w}x${h}`)),
      dispose: vi.fn(() => order.push('target-dispose')),
    };

    const p1: RenderPass = {
      id: 'tint-bg',
      beforeDraw(model) {
        order.push('p1-before');
        return { ...model, background: '#112233' };
      },
      afterDraw() {
        order.push('p1-after');
      },
      dispose() {
        order.push('p1-dispose');
      },
    };
    const p2: RenderPass = {
      id: 'disabled-pass',
      enabled: false,
      beforeDraw() {
        order.push('should-not-run');
      },
    };

    const pipeline = new RenderPipeline({ target, passes: [p1, p2] });
    expect(pipeline.target).toBe(target);
    const builder = new RenderModelBuilder(750, 1334);
    builder.begin();
    const model = builder.end();

    pipeline.draw(model, 0.5);
    expect(order).toEqual(['p1-before', 'draw:#112233', 'p1-after']);

    pipeline.setPassEnabled('disabled-pass', true);
    pipeline.draw(model, 1);
    expect(order).toContain('should-not-run');

    expect(pipeline.removePass('disabled-pass')).toBe(true);
    expect(pipeline.passCount).toBe(1);

    pipeline.resize(390, 844);
    pipeline.dispose();
    expect(order.slice(-3)).toEqual(['resize:390x844', 'p1-dispose', 'target-dispose']);
  });

  it('accepts Canvas2DRenderer and CocosRenderModelRenderer as uniform Renderer backends', () => {
    const vp = new Viewport(750, 1334);
    vp.resize(375, 667);

    const canvasRenderer = new Canvas2DRenderer(stubCanvas2D(), vp);
    const cocosRenderer = new CocosRenderModelRenderer(
      {
        clear: () => {},
        fillColor: { r: 0, g: 0, b: 0, a: 255 },
        strokeColor: { r: 0, g: 0, b: 0, a: 255 },
        lineWidth: 1,
        rect: () => {},
        circle: () => {},
        moveTo: () => {},
        lineTo: () => {},
        close: () => {},
        fill: () => {},
        stroke: () => {},
      },
      { acquire: () => ({ setText: () => {}, setPosition: () => {}, setFontSize: () => {}, setColor: () => {}, setAlign: () => {}, setVisible: () => {} }), releaseAll: () => {} },
      createColorFactory((r, g, b, a) => ({ r, g, b, a })),
      vp,
    );

    expect(canvasRenderer.capabilities).toEqual({
      backend: 'canvas2d',
      supportsClip: true,
      supportsBlitFx: true,
      supportsScopedContainers: true,
    });
    expect(cocosRenderer.capabilities).toEqual({
      backend: 'cocos',
      supportsClip: true,
      supportsBlitFx: true,
      supportsScopedContainers: true,
    });

    const builder = new RenderModelBuilder(750, 1334);
    builder.begin();
    builder.rect(10, 20, 100, 50, { fill: '#ffffff' });
    const model: RenderModel = builder.end();

    const backends: readonly Renderer[] = [canvasRenderer, cocosRenderer];
    for (const r of backends) {
      expect(() => r.draw(model)).not.toThrow();
    }
  });
});
