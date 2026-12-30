/**
 * [WXG-T-1187] 海报离屏导出与分享派发（UI 绑定层，L6：`game/ → ui/ → view/`）。
 *
 * 落位理由：`check-architecture.mjs` L6-direction 禁 `game/**` 运行时 import `view/**`，
 * 离屏渲染编排必须走本层。全程降级优先：无画布 / 任一步抛错 ⇒ 静默回退静态
 * `share-card.jpg`，⛔ 绝不抛异常、绝不打断主流程。
 */
import {
  Canvas2DRenderer,
  createTintBlitResolver,
  NullSocialPort,
  RenderModelBuilder,
  Viewport,
  type BlitResolver,
  type Canvas2DLike,
  type GameServices,
  type ShareOptions,
  type TextureRegistry,
  type TintSpriteCache,
} from '@wxgame/framework';
import { POSTER_H, POSTER_SHARE_TITLE_MAX, POSTER_W, SHARE_IMAGE_REL } from '../config/tuning/poster.js';

import { COPY_TOKENS } from '../config/copy-tokens.js';
import { buildPosterRenderModel, posterArtName, type PosterCardModel } from '../view/poster-view.js';
import { formatDurationMmSs } from '../view/gallery-view.js';
import type { BeadsPalette } from '../view/palette.js';

/** 离屏画布结构化切片（微信 `canvas` / 浏览器 `HTMLCanvasElement` 均可结构适配）。 */
export interface OffscreenCanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): Canvas2DLike | null;
  toTempFilePathSync?(opts: {
    x: number; y: number; width: number; height: number;
    destWidth: number; destHeight: number; fileType?: 'png' | 'jpg'; quality?: number;
  }): string;
  toDataURL?(type?: string, quality?: number): string;
}

/** 宿主注入的离屏画布工厂（`BeadsBootstrap` = `hostEnv.createOffscreenCanvas`；harness = `document.createElement('canvas')`）。 */
export type OffscreenCanvasFactory = (width: number, height: number) => unknown | null;

/** `[WXG-T-1472]` 离屏海报导出纹理与染色解析器选项（缺失时安全回退无纹理路径）。 */
export interface PosterExportRenderOptions {
  readonly textureRegistry?: TextureRegistry;
  readonly blitResolver?: BlitResolver;
}

const EMPTY_TINT_CACHE = { get: () => undefined } as unknown as TintSpriteCache;
let _hostTextureRegistry: TextureRegistry | undefined;

/** 宿主侧登记已装载纹理注册表，供 `exportPosterImage` 默认消费（传入 `undefined` 清空）。 */
export function setPosterTextureRegistry(registry?: TextureRegistry): void {
  _hostTextureRegistry = registry;
}

export interface PosterExportResult {
  readonly kind: 'wx-temp' | 'data-url' | 'fallback';
  readonly imageUrl: string;
  readonly title: string;
  readonly query: string;
}

/** 红线禁词（`copy-tokens.ts` 口径：⛔ 商店名 / 夸大词 / 皮肤款数暗示）。 */
const TITLE_BANNED: readonly string[] = ['拼豆小铺', '免费', '无限', '一颗一颗'];

function stripBanned(text: string): string {
  let out = text;
  for (const word of TITLE_BANNED) out = out.split(word).join('');
  return out;
}

/** 确定性动态炫耀文案（恒 ≤ `POSTER_SHARE_TITLE_MAX` 字，首通耗时/老档分流）。 */
export function buildPosterShareTitle(model: PosterCardModel): string {
  // T-Fix-03：非整数星级取整钳位（2.5 ⇒ 2）；耗时须有限正数（Infinity 不拼 `00:00`）。
  const stars = Number.isFinite(model.stars) ? Math.max(0, Math.min(3, Math.floor(model.stars))) : 0;
  const starText = stars > 0 ? '★'.repeat(stars) : '';
  const assemble = (name: string): string => {
    const first = model.firstClear;
    return first !== undefined && Number.isFinite(first.elapsedMs) && first.elapsedMs > 0
      ? `千面拼豆｜${name}${starText}，${formatDurationMmSs(first.elapsedMs)}烫熨完工！`
      : `千面拼豆｜我拼出了「${name}」${starText}！`;
  };
  let name = posterArtName(model.level);
  let title = assemble(name);
  if (title.length > POSTER_SHARE_TITLE_MAX) {
    // 先截作品名（留末尾省略号）重拼；仍超长 ⇒ 硬截断。
    const over = title.length - POSTER_SHARE_TITLE_MAX;
    const keep = name.length - over - 1;
    name = keep > 0 ? `${name.slice(0, keep)}…` : '…';
    title = assemble(name);
  }
  if (title.length > POSTER_SHARE_TITLE_MAX) title = title.slice(0, POSTER_SHARE_TITLE_MAX);
  title = stripBanned(title);
  if (title === '') return COPY_TOKENS.share_title;
  return title;
}

function fallbackResult(title: string, query: string): PosterExportResult {
  return { kind: 'fallback', imageUrl: SHARE_IMAGE_REL, title, query };
}

/**
 * 离屏渲染并导出海报。导出优先级：微信 `toTempFilePathSync` → Web `toDataURL` → 静态兜底；
 * 任一步缺失或抛错均降级 `fallback`，绝不外抛。
 */
export function exportPosterImage(
  model: PosterCardModel,
  palette: BeadsPalette,
  factory?: OffscreenCanvasFactory,
  options?: PosterExportRenderOptions,
): PosterExportResult {
  const title = buildPosterShareTitle(model);
  const query = `from=poster&level=${encodeURIComponent(model.level.uid ?? String(model.levelSeq))}`;
  try {
    if (!factory) return fallbackResult(title, query);
    const raw = factory(POSTER_W, POSTER_H);
    if (raw === null || raw === undefined) return fallbackResult(title, query);
    const canvas = raw as OffscreenCanvasLike;
    if (typeof canvas.getContext !== 'function') return fallbackResult(title, query);
    // 微信关键补丁：`wx.createCanvas()` 忽略宽高参数 ⇒ getContext 前显式写死画幅。
    canvas.width = POSTER_W;
    canvas.height = POSTER_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return fallbackResult(title, query);
    const viewport = new Viewport(POSTER_W, POSTER_H);
    viewport.resize(POSTER_W, POSTER_H);
    const builder = new RenderModelBuilder(POSTER_W, POSTER_H);
    builder.begin();
    buildPosterRenderModel(builder, model, palette);
    const textureRegistry = options?.textureRegistry ?? _hostTextureRegistry;
    const blitResolver = options?.blitResolver ?? (
      textureRegistry
        ? createTintBlitResolver(EMPTY_TINT_CACHE, textureRegistry, (w, h) => {
          const c = factory(w, h) as OffscreenCanvasLike;
          if (c) {
            c.width = w;
            c.height = h;
          }
          return c as never;
        })
        : undefined
    );
    new Canvas2DRenderer(ctx, viewport, {
      applyViewportTransform: true,
      pixelRatio: 1,
      ...(textureRegistry ? { textureRegistry } : {}),
      ...(blitResolver ? { blitResolver } : {}),
    }).draw(builder.end());
    if (typeof canvas.toTempFilePathSync === 'function') {
      const path = canvas.toTempFilePathSync({
        x: 0, y: 0, width: POSTER_W, height: POSTER_H,
        destWidth: POSTER_W, destHeight: POSTER_H, fileType: 'png',
      });
      if (typeof path === 'string' && path !== '') {
        return { kind: 'wx-temp', imageUrl: path, title, query };
      }
    }
    if (typeof canvas.toDataURL === 'function') {
      const dataUrl = canvas.toDataURL('image/png');
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        return { kind: 'data-url', imageUrl: dataUrl, title, query };
      }
    }
  } catch {
    /* 降级静默 */
  }
  return fallbackResult(title, query);
}

/**
 * 分享派发：先同步刷新被动分享位，再按「非 Null 的 `SocialPort.share` 优先、
 * 否则 `services.share`」去重派发（防微信侧重复拉起面板）。全程吞错。
 */
export function sharePoster(services: GameServices | undefined, result: PosterExportResult): void {
  const payload: ShareOptions = { title: result.title, imageUrl: result.imageUrl, query: result.query };
  const social = services?.capabilities?.social;
  try {
    social?.setPassiveShare?.(payload);
  } catch {
    /* ignore */
  }
  try {
    if (social && !(social instanceof NullSocialPort) && typeof social.share === 'function') {
      social.share(payload);
    } else if (typeof services?.share === 'function') {
      services.share(payload);
    } else if (social && typeof social.share === 'function') {
      social.share(payload);
    }
  } catch {
    /* 分享失败绝不抛异常 */
  }
}
