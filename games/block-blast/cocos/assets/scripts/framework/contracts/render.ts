/**
 * @frozen-contract ADR-0040
 * L0 Core Contracts — engine-agnostic rendering model, renderer port, and render passes.
 */

export type TextAlign = 'left' | 'center' | 'right';
export type TextBaseline = 'top' | 'middle' | 'bottom';

export interface TextShadow {
  readonly color: string;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly blur?: number;
}

export type BlitFxValue = string | number | boolean | readonly number[];
export type BlitFx = Readonly<Record<string, BlitFxValue>>;

export interface BlitOptions {
  readonly alpha?: number;
  readonly fx?: BlitFx;
  /** `[WXG-T-1465]` true ⇒ 落到静态底衬层 BackBlitLayer（Background 之上、BoardOutline/BlitLayer 之下，不随盘面缩放平移）。 */
  readonly back?: boolean;
}

export type UiSegment = 'page' | 'hud' | 'modal' | 'toast';

export const UI_SEGMENT_ORDER: readonly UiSegment[] = Object.freeze([
  'page',
  'hud',
  'modal',
  'toast',
]);

export interface RenderTransform {
  readonly scale: number;
  readonly anchorX: number;
  readonly anchorY: number;
}

export interface RectCommand {
  readonly kind: 'rect';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly lineWidth?: number;
  readonly radius?: number;
  readonly alpha?: number;
  readonly back?: boolean;
}

export interface CircleCommand {
  readonly kind: 'circle';
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly lineWidth?: number;
  readonly alpha?: number;
}

export interface LineCommand {
  readonly kind: 'line';
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly stroke: string;
  readonly lineWidth: number;
  readonly alpha?: number;
  readonly back?: boolean;
}

export interface TextCommand {
  readonly kind: 'text';
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly fill?: string;
  readonly font?: string;
  readonly align?: TextAlign;
  readonly baseline?: TextBaseline;
  readonly alpha?: number;
  readonly shadow?: TextShadow;
}

export interface PolygonCommand {
  readonly kind: 'polygon';
  readonly offset: number;
  readonly count: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly lineWidth?: number;
  readonly alpha?: number;
  readonly back?: boolean;
  readonly overTiles?: boolean;
}

export interface BlitCommand {
  readonly kind: 'blit';
  readonly textureId: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly alpha?: number;
  readonly fx?: BlitFx;
  readonly back?: boolean;
}

export interface ClipCommand {
  readonly kind: 'clip';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface UnclipCommand {
  readonly kind: 'unclip';
}

export interface ContainerCommand {
  readonly kind: 'container';
  readonly id: string;
}

export interface ContainerEndCommand {
  readonly kind: 'containerEnd';
}

export interface SegmentCommand {
  readonly kind: 'segment';
  readonly segment: UiSegment;
}

export interface SegmentEndCommand {
  readonly kind: 'segmentEnd';
}

export type DrawCommand =
  | RectCommand
  | CircleCommand
  | LineCommand
  | TextCommand
  | PolygonCommand
  | BlitCommand
  | ClipCommand
  | UnclipCommand
  | ContainerCommand
  | ContainerEndCommand
  | SegmentCommand
  | SegmentEndCommand;

export interface RenderModel {
  readonly designWidth: number;
  readonly designHeight: number;
  readonly background?: string;
  readonly transform?: RenderTransform;
  readonly commands: readonly DrawCommand[];
  readonly backPan?: { readonly x: number; readonly y: number; readonly scale?: number };
  readonly vertices: Float64Array;
}

/** Unified rendering backend contract implemented by Canvas2D, Cocos, or headless renderers. */
export interface Renderer {
  draw(model: RenderModel, alpha?: number): void;
  resize?(width: number, height: number): void;
  dispose?(): void;
}

/** Optional pre/post hook inside a {@link Renderer} pipeline. */
export interface RenderPass {
  readonly id: string;
  enabled?: boolean;
  beforeDraw?(model: RenderModel, alpha: number): RenderModel | void;
  afterDraw?(model: RenderModel, alpha: number): void;
  dispose?(): void;
}

export interface RenderBackendCapabilities {
  readonly backend: 'canvas2d' | 'cocos' | 'webgl' | 'headless';
  readonly supportsClip: boolean;
  readonly supportsBlitFx: boolean;
  readonly supportsScopedContainers: boolean;
}
