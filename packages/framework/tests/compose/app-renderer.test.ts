import { describe, expect, it, vi } from 'vitest';
import { App } from '../../src/compose/app.js';
import type { Renderer, RenderPass } from '../../src/contracts/render.js';
import type { Game, GameServices } from '../../src/core/game/game.js';
import type { RenderModelBuilder } from '../../src/core/render/render-model.js';
import { NodePlatform } from '../../src/platform/node.js';
import { RenderPipeline } from '../../src/render/render-pipeline.js';

function createStubGame(): { game: Game; services(): GameServices; setCounter: (n: number) => void } {
  let svc!: GameServices;
  let counter = 0;
  const game: Game = {
    id: 'renderer-test-stub',
    init(services) {
      svc = services;
    },
    update() {},
    buildRenderModel(b: RenderModelBuilder) {
      b.rect(0, 0, 10 + counter, 10, { fill: '#ffffff' });
    },
  };
  return {
    game,
    services: () => svc,
    setCounter: (n) => {
      counter = n;
    },
  };
}

describe('App Renderer & RenderPipeline integration (ADR-0041)', () => {
  it('accepts options.renderer, draws on dirty frames, skips clean frames, and forwards resize/dispose', () => {
    const stub = createStubGame();
    const draw = vi.fn();
    const resize = vi.fn();
    const dispose = vi.fn();
    const renderer: Renderer = { draw, resize, dispose };

    const app = new App({
      game: stub.game,
      platform: new NodePlatform(),
      renderer,
    });
    expect(app.renderer).toBe(renderer);

    app.startHostDriven();
    app.tick(1 / 60);
    expect(draw).toHaveBeenCalledTimes(1);

    // Clean frame with identical signature is skipped by dirtyGate
    app.tick(1 / 60);
    expect(draw).toHaveBeenCalledTimes(1);

    // Mutating model content invalidates signature and redraws
    stub.setCounter(5);
    app.tick(1 / 60);
    expect(draw).toHaveBeenCalledTimes(2);

    // resize forwards to renderer and invalidates dirty gate
    app.resize(400, 800);
    expect(resize).toHaveBeenCalledWith(400, 800);
    app.tick(1 / 60);
    expect(draw).toHaveBeenCalledTimes(3);

    app.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('supports setRenderer(RenderPipeline), runs passes, invalidates dirty gate, and records DrawCostReading', () => {
    const stub = createStubGame();
    const order: string[] = [];
    const target: Renderer = {
      draw: vi.fn((model) => {
        order.push(`draw:${model.commands.length}`);
      }),
      resize: vi.fn((w, h) => order.push(`resize:${w}x${h}`)),
      dispose: vi.fn(() => order.push('dispose-target')),
    };
    const pass: RenderPass = {
      id: 'trace-pass',
      beforeDraw() {
        order.push('before');
      },
      afterDraw() {
        order.push('after');
      },
      dispose() {
        order.push('dispose-pass');
      },
    };
    const pipeline = new RenderPipeline({ target, passes: [pass] });

    const app = new App({
      game: stub.game,
      platform: new NodePlatform(),
    });
    const onRender = vi.fn();
    app.onRender = onRender;
    app.startHostDriven();

    // First frame uses onRender; reading drawCost enables cost measurement
    const cost = stub.services().readDrawCost!();
    app.tick(1 / 60);
    expect(onRender).toHaveBeenCalledTimes(1);
    expect(cost.commands).toBe(1);
    expect(cost.paintCalls).toBe(1);

    // Switching renderer via setRenderer invalidates dirty gate even when model hasn't changed
    app.setRenderer(pipeline);
    expect(app.renderer).toBe(pipeline);
    app.tick(1 / 60);

    expect(target.draw).toHaveBeenCalledTimes(1);
    expect(onRender).toHaveBeenCalledTimes(2);
    expect(order).toEqual(['before', 'draw:1', 'after']);

    app.resize(375, 667);
    expect(order).toContain('resize:375x667');

    app.dispose();
    expect(order.slice(-2)).toEqual(['dispose-pass', 'dispose-target']);
  });
});
