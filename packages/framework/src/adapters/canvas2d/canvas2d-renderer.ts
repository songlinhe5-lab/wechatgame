/**
 * Canvas2D render adapter.
 *
 * Consumes the engine-agnostic {@link RenderModel} and paints it with the
 * standard 2D context API. Two consumers:
 *  - the browser dev harness (`dev/harness`), for visual iteration without the
 *    Cocos editor installed;
 *  - unit tests, via a recording mock context (see
 *    `tests/adapters/canvas2d-renderer.test.ts`).
 *
 * The context type is declared structurally rather than importing lib.dom types
 * so this file stays runnable under Node.
 */

import type {
  BlitCommand,
  DrawCommand,
  RenderBackendCapabilities,
  RenderModel,
  Renderer,
} from '../../contracts/render.js';
import type { Viewport } from '../../core/render/viewport.js';

/**
 * A canvas paint style: a CSS colour string, or an opaque `CanvasGradient` /
 * `CanvasPattern`.
 *
 * Declared as `string | object` rather than `string` so a real
 * `CanvasRenderingContext2D` (whose `fillStyle` is a three-way union) is
 * structurally assignable to {@link Canvas2DLike} without pulling lib.dom into
 * this file. The renderer only ever *writes* these properties.
 */
export type CanvasPaintStyle = string | object;

/** The subset of `CanvasRenderingContext2D` this renderer uses. */
export interface Canvas2DLike {
  save(): void;
  restore(): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  rect(x: number, y: number, w: number, h: number): void;
  /** 矩形裁切。测试用的假上下文可以不实现；真 canvas 一定有。 */
  clip?(): void;
  arc(x: number, y: number, r: number, startAngle: number, endAngle: number): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
  /** `[WXG-T-220 / ADR-0026]` Used by `blit` commands to draw pre-baked textures. */
  drawImage?(image: object, x: number, y: number, w: number, h: number): void;
  fillStyle: CanvasPaintStyle;
  strokeStyle: CanvasPaintStyle;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  /** `[WXG-T-604]` 文字投影。可选：测试假上下文可不实现（真 canvas 一定有）。 */
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
}

/**
 * `[WXG-T-220 / ADR-0026]` Texture registry injected by the adapter layer.
 * The core layer only stores `textureId` strings; this resolves them to
 * concrete image sources the Canvas2D context can draw.
 */
export interface TextureRegistry {
  get(textureId: string): object | undefined;
}

/**
 * `[WXG-T-226 EP12-B3 / ADR-0029 §8.1]` **blit 取图解析器**（宿主 / adapter 层注入）。
 *
 * ## 契约（总责语义，⛔ 三态只有两态）
 *
 * - 返回可 `drawImage` 的对象 ⇒ 贴它。
 * - 返回 `undefined` ⇒ **显式跳过该 blit**（⛔ 不得回默认注册表把裸 mask 贴出去）。
 * - **命令带 `fx` ⇒ 本接口总责**：即使返回 `undefined` 也不得回落
 *   （2026-10-03 由 `canvas2d-renderer-tint.test.ts` 抓到的真 bug：回落 = 用错色渲染）。
 *
 * ## 为什么要「一个钩子」而不是「每效果一个分支」
 *
 * 衡量命令层的尺子只有一个：**加第 N 种效果要改几处**。本接口让答案是
 * 「**渲染器 0 处 + core 0 处**，只加 1 个实现」—— 即 Material / Strategy + 依赖倒置的标准形态。
 *
 * ⛔ 未注入 ⇒ 退化为「按 `textureId` 查注册表」，即本批之前的行为（V-5 绿线锚）。
 */
export interface BlitResolver {
    resolve(cmd: BlitCommand): object | undefined;
}

export interface Canvas2DRendererOptions {
  /**
   * When true, applies the viewport letterbox transform (scale + y-flip so
   * design space origin is bottom-left). Set false if the host already
   * configured a matching transform.
   */
  readonly applyViewportTransform?: boolean;
  /**
   * Device pixel ratio the host baked into the canvas backing store
   * (`canvas.width === cssWidth * pixelRatio`). The viewport fit is in CSS px
   * (ADR-0011 §3), so the drawing transform is prefixed by this factor to land
   * in device pixels. DPR is a renderer concern only — it never enters
   * {@link Viewport} or `InputManager` (L2). Defaults to 1.
   */
  readonly pixelRatio?: number;
  /**
   * `[WXG-T-220 / ADR-0026]` Texture registry for `blit` commands. If absent,
   * `blit` commands are silently skipped (vector fallback path).
   */
  readonly textureRegistry?: TextureRegistry;
  /**
   * `[WXG-T-226 EP12-B3 / ADR-0029 §8.1]` 取图解析器（消费 `blit` 的 `fx` 效果槽）。
   * 若缺省 ⇒ 退化为「按 `textureId` 查 `textureRegistry`」= 本批之前的行为。
   */
  readonly blitResolver?: BlitResolver;
}

/** Draw a {@link RenderModel} onto a 2D context. */
export class Canvas2DRenderer implements Renderer {
  readonly capabilities: RenderBackendCapabilities = Object.freeze({
    backend: 'canvas2d',
    supportsClip: true,
    supportsBlitFx: true,
    supportsScopedContainers: true,
  });
  private readonly _applyTransform: boolean;
  private readonly _dpr: number;
  private readonly _textures: TextureRegistry | undefined;
  /** 见 `BlitResolver`。缺省 = 直接查注册表（构造期定一次，热路径零分支成本）。 */
  private readonly _resolve: BlitResolver;
  /**
   * `[WXG-T-1115]` 本帧底图通道平移（`model.backPan`，仅作用于 back polygon =
   * 盘面剪影描边）。Cocos 侧把它乘到 Outline 层节点上，这里在落笔时平移同源
   * 量 ⇒ 两端视觉逐位一致。缺省 = null（零平移，旧行为）。
   */
  private _backPan: { readonly x: number; readonly y: number; readonly scale?: number } | null = null;

  constructor(
    private readonly _ctx: Canvas2DLike,
    private readonly _viewport: Viewport,
    options: Canvas2DRendererOptions = {},
  ) {
    this._applyTransform = options.applyViewportTransform ?? true;
    this._dpr = options.pixelRatio && options.pixelRatio > 0 ? options.pixelRatio : 1;
    this._textures = options.textureRegistry;
    this._resolve = options.blitResolver ?? {
      // 缺省 = 本批之前的行为：按 `textureId` 查注册表（V-5 绿线锚）。
      resolve: (cmd: BlitCommand) => this._textures?.get(cmd.textureId),
    };
  }

  /** Render one frame. Does not clear unless the model has a background. */
  draw(model: RenderModel): void {
    const ctx = this._ctx;
    const fit = this._viewport.fit;
    const dpr = this._dpr;

    // `[WXG-T-1115]` 帧首取平移（模型冻结对象，直接持有引用即可——本帧内只读）。
    this._backPan = model.backPan ?? null;

    ctx.save();
    if (this._applyTransform) {
      // `fit` is expressed in CSS px (ADR-0011 §3); the backing store is
      // CSS px × dpr, so every axis — scale *and* translation — is prefixed by
      // dpr. With dpr = 1 this collapses to the plain CSS-px letterbox.
      const s = fit.scale * dpr;
      ctx.setTransform(s, 0, 0, -s, fit.offsetX * dpr, (fit.offsetY + fit.viewHeight) * dpr);
    }

    // Whole-frame transform (WXG-T-132 / ADR-0014): composed *after* the fit
    // matrix so it operates in design coordinates regardless of the y-flip.
    // Applied before the background ⇒ the background participates, and a
    // scale > 1 about an interior anchor only ever pushes content edges outward
    // (overflow is clipped by the canvas) — the letterbox bands sit outside the
    // transformed design rect and stay untouched. Absent ⇒ exact old path.
    const t = model.transform;
    if (t) {
      ctx.translate(t.anchorX, t.anchorY);
      ctx.scale(t.scale, t.scale);
      ctx.translate(-t.anchorX, -t.anchorY);
    }

    if (model.background) {
      ctx.fillStyle = model.background;
      ctx.fillRect(0, 0, this._viewport.designWidth, this._viewport.designHeight);
    }

    for (const cmd of model.commands) {
      this._drawCommand(cmd, model.vertices);
    }

    ctx.restore();
  }

  private _drawCommand(cmd: DrawCommand, verts: Float64Array): void {
    const ctx = this._ctx;
    switch (cmd.kind) {
      case 'rect': {
        ctx.beginPath();
        if (cmd.radius && cmd.radius > 0) this._roundedRect(cmd.x, cmd.y, cmd.w, cmd.h, cmd.radius);
        else ctx.rect(cmd.x, cmd.y, cmd.w, cmd.h);
        this._paint(cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
        break;
      }
      case 'circle': {
        ctx.beginPath();
        ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
        this._paint(cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
        break;
      }
      case 'line': {
        ctx.beginPath();
        ctx.moveTo(cmd.x1, cmd.y1);
        ctx.lineTo(cmd.x2, cmd.y2);
        ctx.globalAlpha = cmd.alpha ?? 1;
        ctx.strokeStyle = cmd.stroke;
        ctx.lineWidth = cmd.lineWidth;
        ctx.stroke();
        break;
      }
      case 'polygon': {
        // Arena spelling of the old `pts.length < 4` gate; skip behaviour is kept
        // verbatim (ADR-0024 DEC-4). `verts` is passed in rather than reached for
        // via a helper: a per-command view would allocate on the hot path.
        const n = cmd.count;
        if (n < 2) break;
        const o = cmd.offset;
        // `[WXG-T-1115]` back polygon（盘面剪影描边）以恒等相机坐标发出，落笔时
        // 平移 `model.backPan` —— 与 Cocos Outline 层节点平移同源，视觉逐位一致。
        // back 的 rect/line（托盘面板，屏幕空间）不平移。
        const pan = cmd.back ? this._backPan : null;
        const dx = pan ? pan.x : 0;
        const dy = pan ? pan.y : 0;
        const bs = pan?.scale ?? 1;
        ctx.beginPath();
        ctx.moveTo(verts[o]! * bs + dx, verts[o + 1]! * bs + dy);
        for (let k = 1; k < n; k += 1) ctx.lineTo(verts[o + k * 2]! * bs + dx, verts[o + k * 2 + 1]! * bs + dy);
        ctx.closePath();
        this._paint(cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
        break;
      }
      case 'text': {
        ctx.globalAlpha = cmd.alpha ?? 1;
        ctx.fillStyle = cmd.fill ?? '#ffffff';
        ctx.font = cmd.font ?? '24px sans-serif';
        ctx.textAlign = cmd.align ?? 'left';
        let baseline = cmd.baseline ?? 'middle';
        // `[WXG-T-604]` 文字投影：Canvas 的 shadowOffset / shadowBlur 按设备像素
        // 生效、不受 CTM 缩放（实测 Chrome），故乘有效设备比例；y 取负把设计空间
        // y-up 换成设备 y-down。
        const shadow = cmd.shadow;
        const shadowScale = this._applyTransform ? this._viewport.fit.scale * this._dpr : 1;
        if (shadow) {
          ctx.shadowColor = shadow.color;
          ctx.shadowBlur = (shadow.blur ?? 0) * shadowScale;
          ctx.shadowOffsetX = shadow.offsetX * shadowScale;
          ctx.shadowOffsetY = -shadow.offsetY * shadowScale;
        }
        if (this._applyTransform) {
          // The design transform flips Y (y-up). Left as-is that mirrors every
          // glyph vertically (GAP-08). Undo the flip *locally* around the
          // anchor so only text is affected — the global matrix must stay
          // flipped or the vector symbols ▲▽♥◐ break (ADR-0011 §4.2.5).
          // Re-flipping inverts the vertical baseline, so top/bottom swap.
          ctx.save();
          ctx.translate(cmd.x, cmd.y);
          ctx.scale(1, -1);
          if (baseline === 'top') baseline = 'bottom';
          else if (baseline === 'bottom') baseline = 'top';
          ctx.textBaseline = baseline;
          ctx.fillText(cmd.text, 0, 0);
          ctx.restore();
        } else {
          ctx.textBaseline = baseline;
          ctx.fillText(cmd.text, cmd.x, cmd.y);
        }
        if (shadow) {
          // 阴影是 ctx 状态，必须就地清掉，否则后续 rect / blit 会一起带影。
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
        }
        break;
      }
      case 'clip': {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cmd.x, cmd.y, cmd.w, cmd.h);
        ctx.clip?.();
        break;
      }
      case 'unclip': {
        ctx.restore();
        break;
      }
      case 'blit': {
        // [WXG-T-220 / ADR-0026] Texture blit. The core layer only stores
        // `textureId`; we resolve it via the injected registry. Missing texture
        // or no `drawImage` on the context ⇒ silently skip (vector fallback).
        //
        // [WXG-T-226 EP12-B3 / ADR-0029 §8.1] **单一解析钩子**：渲染器**不认识任何效果**
        // （无 `if (cmd.fx?…)` 之类分支）——效果语义全在注入的 `BlitResolver` 里。
        // 「带 fx ⇒ 总责、不回落」的契约写死在 `BlitResolver` 注释里。
        const tex = this._resolve.resolve(cmd);
        if (tex && this._ctx.drawImage) {
          this._ctx.globalAlpha = cmd.alpha ?? 1;
          if (this._applyTransform) {
            // Design space is y-up (global transform flips Y); drawImage expects
            // y-down. Flip around the blit rect's center so the texture lands
            // right-side up.
            this._ctx.save();
            this._ctx.translate(0, cmd.y * 2 + cmd.h);
            this._ctx.scale(1, -1);
            this._ctx.drawImage(tex, cmd.x, cmd.y, cmd.w, cmd.h);
            this._ctx.restore();
          } else {
            // No global y-flip ⇒ texture is already in the same orientation as
            // the vector commands (y-down). Draw directly.
            this._ctx.drawImage(tex, cmd.x, cmd.y, cmd.w, cmd.h);
          }
        }
        break;
      }
    }
  }

  private _paint(fill: string | undefined, stroke: string | undefined, lineWidth: number, alpha: number | undefined): void {
    const ctx = this._ctx;
    ctx.globalAlpha = alpha ?? 1;
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  private _roundedRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this._ctx;
    const radius = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arc(x + w - radius, y + radius, radius, -Math.PI / 2, 0);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arc(x + w - radius, y + h - radius, radius, 0, Math.PI / 2);
    ctx.lineTo(x + radius, y + h);
    ctx.arc(x + radius, y + h - radius, radius, Math.PI / 2, Math.PI);
    ctx.lineTo(x, y + radius);
    ctx.arc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
    ctx.closePath();
  }
}
