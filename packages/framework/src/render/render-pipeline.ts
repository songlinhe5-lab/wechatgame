/**
 * L2 Render Subsystem — composable {@link Renderer} pipeline with pluggable {@link RenderPass} hooks.
 */

import type { RenderModel, RenderPass, Renderer } from '../contracts/render.js';

export interface RenderPipelineOptions {
  readonly target: Renderer;
  readonly passes?: readonly RenderPass[];
}

export class RenderPipeline implements Renderer {
  private readonly _target: Renderer;
  private readonly _passes: RenderPass[] = [];

  constructor(options: RenderPipelineOptions) {
    this._target = options.target;
    if (options.passes) {
      for (let i = 0; i < options.passes.length; i += 1) {
        this._passes.push(options.passes[i]!);
      }
    }
  }

  get target(): Renderer {
    return this._target;
  }

  get passCount(): number {
    return this._passes.length;
  }

  addPass(pass: RenderPass): this {
    this._passes.push(pass);
    return this;
  }

  removePass(id: string): boolean {
    for (let i = 0; i < this._passes.length; i += 1) {
      if (this._passes[i]!.id === id) {
        this._passes.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  setPassEnabled(id: string, enabled: boolean): void {
    for (let i = 0; i < this._passes.length; i += 1) {
      const p = this._passes[i]!;
      if (p.id === id) {
        p.enabled = enabled;
        return;
      }
    }
  }

  draw(model: RenderModel, alpha = 1): void {
    let current = model;
    for (let i = 0; i < this._passes.length; i += 1) {
      const pass = this._passes[i]!;
      if (pass.enabled === false) continue;
      const next = pass.beforeDraw?.(current, alpha);
      if (next) current = next;
    }

    this._target.draw(current, alpha);

    for (let i = 0; i < this._passes.length; i += 1) {
      const pass = this._passes[i]!;
      if (pass.enabled === false) continue;
      pass.afterDraw?.(current, alpha);
    }
  }

  resize(width: number, height: number): void {
    this._target.resize?.(width, height);
  }

  dispose(): void {
    for (let i = this._passes.length - 1; i >= 0; i -= 1) {
      this._passes[i]!.dispose?.();
    }
    this._target.dispose?.();
  }
}
