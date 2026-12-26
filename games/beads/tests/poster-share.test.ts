/**
 * [WXG-T-1187] 成品海报一键生成与微信分享单测（判据 = spec.md §5 Scenarios 1–7）。
 *
 * 反假绿纪律（K-089）：mock 画布真实驱动 `Canvas2DRenderer` 落笔（fillText 记录串即
 * 渲染证据）；降级腿逐条注入「抛错 / 空返回」验证**能红**的路径确实回退。
 * K-245：跨帧读数不复用快照对象——本文件每次断言前重取 `view()` / 命令流。
 */
import { describe, expect, it, vi } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, NullAssetProvider, NullAudioBackend,
  NullSocialPort, RenderModelBuilder, Viewport, createRng,
  type EventMap, type GameServices, type ShareOptions,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import {
  CLEAR_PANEL_DELAY_MS, DESIGN_H, DESIGN_W, FLIGHT_TRAY_TO_BOARD_MS,
  POSTER_GEO, POSTER_H, POSTER_LEGACY_BADGE, POSTER_TAGLINE, POSTER_W,
  SHARE_IMAGE_REL, WALL_ROWS,
} from '../src/config/tuning.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { STAR_LABELS } from '../src/view/meta-widgets.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { WOOD_CONTENT_TEXT } from '../src/view/wood-controls.js';
import { buildPosterRenderModel, type PosterCardModel } from '../src/view/poster-view.js';
import {
  buildPosterShareTitle,
  exportPosterImage,
  sharePoster,
  type OffscreenCanvasFactory,
  type OffscreenCanvasLike,
  type PosterExportResult,
} from '../src/ui/poster-export.js';
import { fireShare } from '../src/game/beads-game/effects-dispatch.js';
import { simpleTestLevel } from './helpers.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { finishPanelLayout } from '../src/systems/finish-panel.js';

const SAVE = 'test.poster.save';
const META = 'test.poster.meta';
const NOW = 1796524800000;
const KEYS = levelIdentityKeys(LEVELS);

/** 记录 fillText 的结构化假画布（微信 = 带 toTempFilePathSync；Web = 带 toDataURL）。 */
function makeCanvas(impl: {
  temp?: (opts: { width: number; height: number; fileType?: string }) => string;
  url?: (type?: string) => string;
  noCtx?: boolean;
}): { canvas: OffscreenCanvasLike; texts: string[] } {
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(_t, prop: string) {
      if (prop === 'fillText') return (s: string) => { texts.push(String(s)); };
      return () => undefined;
    },
    set() { return true; },
  });
  const canvas: OffscreenCanvasLike = {
    width: 0,
    height: 0,
    getContext: () => (impl.noCtx ? null : (ctx as never)),
  };
  if (impl.temp) canvas.toTempFilePathSync = (opts) => impl.temp!(opts);
  if (impl.url) canvas.toDataURL = (type?: string) => impl.url!(type);
  return { canvas, texts };
}

interface RigOpts {
  factory?: OffscreenCanvasFactory;
  onPosterExported?: (r: PosterExportResult) => void;
  levels?: readonly ReturnType<typeof simpleTestLevel>[];
  noAssemble?: boolean;
  metaOverrides?: Record<string, unknown>;
}

function rig(saveOverrides: Record<string, unknown> = {}, opts: RigOpts = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const events = new EventBus<EventMap>();
  const services: GameServices = {
    events, input: new InputManager(), storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('poster-test'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(), platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
    share: (o?: ShareOptions) => { shareCalls.push(o ?? {}); },
  };
  const shareCalls: ShareOptions[] = [];
  storage.set(SAVE, JSON.stringify({
    ...defaultBeadsSave(), runs: 4, onboarded: true,
    maxUnlockedKey: KEYS[8], lastPlayedKey: KEYS[0], ...saveOverrides,
  }));
  storage.set(META, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8, ...opts.metaOverrides }));
  const shell = new BeadsShell({
    clock: () => NOW, initialScreen: 'menu', metaKey: META,
    ...(opts.factory !== undefined ? { createOffscreenCanvas: opts.factory } : {}),
    ...(opts.onPosterExported !== undefined ? { onPosterExported: opts.onPosterExported } : {}),
    play: {
      saveKey: SAVE,
      ...(opts.levels ? { levels: opts.levels } : {}),
      ...(opts.noAssemble ? { noBootAssembly: true } : {}),
    },
  });
  shell.init(services);
  return { shell, services, shareCalls, events };
}

function view(shell: BeadsShell) {
  return (shell as unknown as { _metaViewData(): Record<string, unknown> })._metaViewData();
}

function pointFor(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number) {
  const b = metaLayout(overlay, WALL_ROWS, shell.menuAnchors)
    .buttons.find((v) => v.id === id && (slot === undefined || v.slot === slot))!;
  return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}

/** 菜单 → 展厅 → 打开第 1 格纪念卡（3★ 已通）。 */
function openFirstCard(r: ReturnType<typeof rig>) {
  const p = pointFor(r.shell, 'none', 'open-gallery');
  expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
  const pick = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
  expect(r.shell.tapMeta(pick.x, pick.y)).toBe(true);
  expect(r.shell.overlay).toBe('gallery-card');
}

function posterModel(over: Partial<PosterCardModel> = {}): PosterCardModel {
  return {
    level: LEVELS[0]!,
    levelSeq: 1,
    chapterTitle: '曼陀罗',
    beadStyle: 'facet-4',
    beadSize: 'full',
    stars: 3,
    bestSettle: 880,
    colorCount: 5,
    beadCount: 120,
    tierLabel: '简单',
    ...over,
  };
}

describe('WXG-T-1187 Scenario 1 · 纪念卡钮组几何与命中同源', () => {
  // [WXG-T-1189 · TODO-MT-03] 双钮扩为对称三钮（返回 / 禅意重拼 / 分享海报）。
  // `[WXG-T-1220 包 2 · Task 4.1]` 钮行改由 `tall` 模版托管 ⇒ 几何同步为 `DIALOG_BUTTON_ROW.three`
  // （`146×76` 距 14、热区高 88）；牌居中设 84.5 ⇒ 三钮 x = 142 / 302 / 462，右缘 608。
  it('cardZen / cardShare 对称落位，总览页无底钮与禅意钮', () => {
    const card = metaLayout('gallery-card').buttons;
    const zen = card.find((b) => b.id === 'gallery-start-zen')!;
    const share = card.find((b) => b.id === 'gallery-share-poster')!;
    expect(zen.box.x).toBe(147);
    expect(zen.box.w).toBe(216);
    expect(zen.box.h).toBe(88);
    expect(share.box.x).toBe(387);
    expect(share.box.w).toBe(216);
    expect(share.box.h).toBe(88);
    expect(share.box.x - (zen.box.x + zen.box.w)).toBe(24);
    expect(share.box.x + share.box.w).toBe(603);
    const gallery = metaLayout('gallery').buttons;
    expect(gallery.some((b) => b.id === 'gallery-share-poster')).toBe(false);
    expect(gallery.some((b) => b.id === 'gallery-start-zen')).toBe(false);
  });

  it('纪念卡帧渲染「分享海报」确认钮且点击命中派发', () => {
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } });
    openFirstCard(r);
    const texts = frameTexts(r.shell);
    expect(texts).toContain('分享海报');
    expect(texts).toContain('禅意重拼');
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    r.shell.dispose();
  });
});

function frameTexts(shell: BeadsShell): string[] {
  shell.update(0.25); // `[WXG-T-1220 包 2 · Task 4.1]` 纪念卡整版走模版 ⇒ 推进 Q 弹至稳态才落笔
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands.filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
}

describe('WXG-T-1187 Scenario 2 · 5:4 纯矢量离屏渲染与材质透传', () => {
  it('工厂收 640×512、0×0 画布被显式写死、品牌与标语落笔、不改 play.beadStyle', () => {
    const stars = new Array(LEVELS.length).fill(0);
    stars[0] = 3;
    const { canvas, texts } = makeCanvas({ url: () => 'data:image/png;base64,AAA' });
    const factory = vi.fn<OffscreenCanvasFactory>(() => canvas);
    const r = rig({ starsByUid: Object.fromEntries(KEYS.map((k, i) => [k, stars[i]])) },
      { factory, metaOverrides: { ownedBeadStyleIds: ['facet-4', 'matte'] } });
    openFirstCard(r);
    const matte = pointFor(r.shell, 'gallery-card', 'gallery-select-style', 1);
    r.shell.tapMeta(matte.x, matte.y);
    expect(view(r.shell).galleryPreviewStyle).toBe('matte');
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.overlay).toBe('poster-preview');
    const confirm = pointFor(r.shell, 'poster-preview', 'gallery-poster-confirm');
    expect(r.shell.tapMeta(confirm.x, confirm.y)).toBe(true);
    expect(factory).toHaveBeenCalledWith(POSTER_W, POSTER_H);
    expect(canvas.width).toBe(POSTER_W);
    expect(canvas.height).toBe(POSTER_H);
    expect(texts).toContain('千面拼豆');
    expect(texts).toContain('一组组拼回完整画作');
    expect(texts.some((t) => t.includes('#1'))).toBe(true);
    // 所见即所得 = 局部预览材质，正式穿戴不动（L5）。
    expect(r.shell.play.beadStyle).not.toBe('matte');
    r.shell.dispose();
  });

  it('buildPosterRenderModel 材质透传：facet-4 与 matte 命令流不同、纯矢量零图片位', () => {
    const render = (style: string) => {
      const b = new RenderModelBuilder(POSTER_W, POSTER_H);
      b.begin();
      // `bestSettle = 0` ⇒ 统计次行走「材质 · 档位」标签腿（标签随 beadStyle 变，K-089 可红）。
      buildPosterRenderModel(b, posterModel({ beadStyle: style, bestSettle: 0 }), DEFAULT_PALETTE);
      return JSON.stringify(b.end().commands);
    };
    expect(render('matte')).not.toBe(render('facet-4'));
    expect(JSON.parse(render('facet-4')).some((c: { kind: string }) => c.kind === 'blit')).toBe(false);
  });
});

describe('WXG-T-1187 Scenario 3 · wx-temp / data-url 导出路径与提示', () => {
  it('toTempFilePathSync ⇒ wx-temp + 「海报已生成，正在分享」', () => {
    const { canvas } = makeCanvas({ temp: () => '/tmp/beads-poster-1.png' });
    const exported = vi.fn();
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } },
      { factory: () => canvas, onPosterExported: exported });
    openFirstCard(r);
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.overlay).toBe('poster-preview');
    const confirm = pointFor(r.shell, 'poster-preview', 'gallery-poster-confirm');
    expect(r.shell.tapMeta(confirm.x, confirm.y)).toBe(true);
    expect(exported).toHaveBeenCalledTimes(1);
    expect(exported.mock.calls[0]![0].kind).toBe('wx-temp');
    expect(exported.mock.calls[0]![0].imageUrl).toBe('/tmp/beads-poster-1.png');
    expect(view(r.shell).galleryShareHint).toBe('海报已生成，正在分享');
    r.shell.dispose();
  });

  it('toDataURL ⇒ data-url + 「已导出海报 PNG」；导出优先级 temp 在前', () => {
    const { canvas } = makeCanvas({ url: () => 'data:image/png;base64,BBB' });
    const exported = vi.fn();
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } },
      { factory: () => canvas, onPosterExported: exported });
    openFirstCard(r);
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    r.shell.tapMeta(p.x, p.y);
    expect(r.shell.overlay).toBe('poster-preview');
    const confirm = pointFor(r.shell, 'poster-preview', 'gallery-poster-confirm');
    r.shell.tapMeta(confirm.x, confirm.y);
    expect(exported.mock.calls[0]![0]).toMatchObject({ kind: 'data-url', imageUrl: 'data:image/png;base64,BBB' });
    expect(view(r.shell).galleryShareHint).toBe('已导出海报 PNG');
    const both = makeCanvas({ temp: () => '/tmp/both.png', url: () => 'data:image/png;base64,X' });
    expect(exportPosterImage(posterModel(), DEFAULT_PALETTE, () => both.canvas).kind).toBe('wx-temp');
    r.shell.dispose();
  });

  it('切材质 / 重开纪念卡清零 galleryShareHint', () => {
    const { canvas } = makeCanvas({ url: () => 'data:image/png;base64,CCC' });
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } },
      { factory: () => canvas, metaOverrides: { ownedBeadStyleIds: ['facet-4', 'matte'] } });
    openFirstCard(r);
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    r.shell.tapMeta(p.x, p.y);
    const confirm = pointFor(r.shell, 'poster-preview', 'gallery-poster-confirm');
    r.shell.tapMeta(confirm.x, confirm.y);
    expect(view(r.shell).galleryShareHint).not.toBe('');
    const matte = pointFor(r.shell, 'gallery-card', 'gallery-select-style', 1);
    r.shell.tapMeta(matte.x, matte.y);
    expect(view(r.shell).galleryShareHint).toBe('');
    r.shell.tapMeta(p.x, p.y);
    r.shell.tapMeta(confirm.x, confirm.y);
    const back = pointFor(r.shell, 'gallery-card', 'close-gallery-card');
    r.shell.tapMeta(back.x, back.y);
    expect(r.shell.overlay).toBe('gallery');
    const pick = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
    expect(r.shell.tapMeta(pick.x, pick.y)).toBe(true);
    expect(view(r.shell).galleryShareHint).toBe('');
    r.shell.dispose();
  });
});

describe('WXG-T-1187 Scenario 4 · 动态炫耀文案红线', () => {
  it('首通含 mm:ss；老档不伪造 00:00；恒 ≤30 字', () => {
    const withFirst = buildPosterShareTitle(posterModel({
      firstClear: { elapsedMs: 84320, stars: 3, clearedAtMs: NOW },
    }));
    expect(withFirst).toContain('01:24');
    expect(withFirst).toContain('烫熨完工');
    expect(withFirst.length).toBeLessThanOrEqual(30);
    const legacy = buildPosterShareTitle(posterModel());
    expect(legacy).toContain('我拼出了');
    expect(legacy).not.toContain('00:00');
    expect(legacy.length).toBeLessThanOrEqual(30);
  });

  it('25 字超长作品名截断留 … 且 ≤30 字', () => {
    const long = posterModel({
      level: { ...LEVELS[0]!, name: '龙'.repeat(25) },
      firstClear: { elapsedMs: 65000, stars: 3, clearedAtMs: NOW },
    });
    const title = buildPosterShareTitle(long);
    expect(title.length).toBeLessThanOrEqual(30);
    expect(title).toContain('…');
  });

  it('红线禁词剔除；空名兜底；兜底再空回退 COPY_TOKENS.share_title', () => {
    const banned = buildPosterShareTitle(posterModel({ level: { ...LEVELS[0]!, name: '免费无限挑战' } }));
    for (const word of ['拼豆小铺', '免费', '无限', '一颗一颗']) expect(banned).not.toContain(word);
    const empty = buildPosterShareTitle(posterModel({ level: { ...LEVELS[0]!, name: '   ' } }));
    expect(empty).toContain('拼豆作品');
    expect(COPY_TOKENS.share_title.length).toBeLessThanOrEqual(30);
  });
});

describe('WXG-T-1187 Scenario 5 · SocialPort 去重与 setPassiveShare', () => {
  const result: PosterExportResult = { kind: 'data-url', imageUrl: 'data:image/png;base64,Z', title: 'T', query: 'q' };

  it('非 Null social 优先：share / setPassiveShare 各恰 1 次，services.share 不重复', () => {
    const social = { share: vi.fn(), setPassiveShare: vi.fn() };
    const servicesShare = vi.fn();
    const services = { share: servicesShare, capabilities: { social } } as unknown as GameServices;
    sharePoster(services, result);
    expect(social.share).toHaveBeenCalledTimes(1);
    expect(social.setPassiveShare).toHaveBeenCalledTimes(1);
    expect(social.share).toHaveBeenCalledWith({ title: 'T', imageUrl: result.imageUrl, query: 'q' });
    expect(servicesShare).not.toHaveBeenCalled();
  });

  it('NullSocialPort ⇒ 回落 services.share 恰 1 次；抛错全程吞', () => {
    const servicesShare = vi.fn();
    const services = {
      share: servicesShare,
      capabilities: { social: new NullSocialPort() },
    } as unknown as GameServices;
    sharePoster(services, result);
    expect(servicesShare).toHaveBeenCalledTimes(1);
    const boom = {
      share: () => { throw new Error('wx down'); },
      capabilities: { social: { share: () => { throw new Error('nope'); }, setPassiveShare: () => { throw new Error('nope'); } } },
    } as unknown as GameServices;
    expect(() => sharePoster(boom, result)).not.toThrow();
  });
});

describe('WXG-T-1187 Scenario 6 · 降级韧性与零副作用', () => {
  it('无工厂 / 空画布 / 无 ctx / 抛错 ⇒ 一律 fallback 到 share-card.jpg', () => {
    expect(exportPosterImage(posterModel(), DEFAULT_PALETTE).imageUrl).toBe(SHARE_IMAGE_REL);
    expect(exportPosterImage(posterModel(), DEFAULT_PALETTE, () => null).kind).toBe('fallback');
    expect(exportPosterImage(posterModel(), DEFAULT_PALETTE, () => makeCanvas({ noCtx: true }).canvas).kind).toBe('fallback');
    expect(exportPosterImage(posterModel(), DEFAULT_PALETTE, () => { throw new Error('boom'); }).kind).toBe('fallback');
    const throwing = makeCanvas({ temp: () => { throw new Error('sync fail'); } });
    expect(exportPosterImage(posterModel(), DEFAULT_PALETTE, () => throwing.canvas).kind).toBe('fallback');
  });

  it('纪念卡分享零玩法副作用：体力 / 事件 / 弹窗态不动，异常不外抛', () => {
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } }, {
      factory: () => { throw new Error('canvas boom'); },
    });
    const counts: Record<string, number> = {};
    for (const type of ['board:selected', 'tray:stored', 'bead:placed', 'bead:rejected', 'powerup:used']) {
      counts[type] = 0;
      r.events.on(type, () => { counts[type]! += 1; });
    }
    openFirstCard(r);
    const stamina = r.shell.meta!.stamina;
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.overlay).toBe('poster-preview');
    const confirm = pointFor(r.shell, 'poster-preview', 'gallery-poster-confirm');
    expect(() => r.shell.tapMeta(confirm.x, confirm.y)).not.toThrow();
    expect(view(r.shell).galleryShareHint).toBe('已发起分享');
    expect(r.shareCalls[0]).toMatchObject({ imageUrl: SHARE_IMAGE_REL });
    expect(r.shell.meta!.stamina).toBe(stamina);
    expect(r.shell.overlay).toBe('gallery-card');
    for (const type of Object.keys(counts)) expect(counts[type], type).toBe(0);
    r.shell.dispose();
  });
});

describe('WXG-T-1187 Scenario 7 · FinishPanel 炫耀升级与独立 BeadsGame 兼容', () => {
  it('壳内通关页走动态海报管线（data-url 标题 + 分享派发）', () => {
    const { canvas } = makeCanvas({ url: () => 'data:image/png;base64,FIN' });
    const exported = vi.fn();
    const r = rig({}, { factory: () => canvas, onPosterExported: exported, levels: [simpleTestLevel()], noAssemble: true });
    const shell = r.shell;
    expect(shell.startGame()).toBe(true);
    const game = shell.play;
    const grid = game.grid;
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.cols; col += 1) {
        if (!grid.isFillable(row, col)) continue;
        const slot = game.giveTrayBead(grid.requiredColor(row, col));
        expect(slot).toBeGreaterThanOrEqual(0);
        game.selectTraySlot(slot);
        expect(game.tapGridCell(row, col)).toBe(true);
      }
    }
    expect(game.phase).toBe('level-clear');
    // 波浪门 = `CLEAR_PANEL_DELAY_MS` + 最长单珠飞行（C2 口径同 `advancePastClearWave`）；固定步长推进。
    const step = 1 / 60;
    for (let i = 0; i < Math.ceil(((CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.6) / step); i += 1) {
      shell.update(step);
    }
    const next = clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect;
    expect(game.tapDesign((next.xMin + next.xMax) / 2, (next.yMin + next.yMax) / 2)).toBe(true);
    expect(game.phase).toBe('finish');
    shell.update(0.4);
    const share = finishPanelLayout(game.levelCount).buttons.find((b) => b.id === 'share')!.rect;
    expect(game.tapDesign((share.xMin + share.xMax) / 2, (share.yMin + share.yMax) / 2)).toBe(true);
    expect(exported).toHaveBeenCalledTimes(1);
    expect(exported.mock.calls[0]![0]).toMatchObject({ kind: 'data-url', imageUrl: 'data:image/png;base64,FIN' });
    expect(r.shareCalls).toHaveLength(1);
    expect(r.shareCalls[0]!.title).toContain('千面拼豆');
    r.shell.dispose();
  });

  it('脱离壳的独立 BeadsGame 仍走 fireShare 静态卡（既有 100% 兼容）', () => {
    const h = createHarnessWithShare();
    fillAndFinish(h);
    const share = finishPanelLayout(h.game.levelCount).buttons.find((b) => b.id === 'share')!.rect;
    expect(h.game.tapDesign((share.xMin + share.xMax) / 2, (share.yMin + share.yMax) / 2)).toBe(true);
    expect(h.shareCalls).toHaveLength(1);
    expect(h.shareCalls[0]).toEqual({ title: COPY_TOKENS.share_title, imageUrl: SHARE_IMAGE_REL });
  });
});

describe('WXG-T-1187 T-Fix-01..03 · 一轮盲审返工硬断言', () => {
  /** 海报离屏命令流中的全部 text 命令（含 x/y/fill/font/shadow/align，供版式与对比度断言）。 */
  function posterTexts(model: PosterCardModel): Array<{
    x: number; y: number; text: string; fill?: string; font?: string;
    shadow?: unknown; align?: string;
  }> {
    const b = new RenderModelBuilder(POSTER_W, POSTER_H);
    b.begin();
    buildPosterRenderModel(b, model, DEFAULT_PALETTE);
    return b.end().commands.filter((c) => c.kind === 'text') as Array<{
      x: number; y: number; text: string; fill?: string; font?: string;
      shadow?: unknown; align?: string;
    }>;
  }

  it('T-Fix-01：深棕木底全部文本不用低对比暗墨 palette.text / palette.textDim', () => {
    const texts = posterTexts(posterModel());
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) {
      expect(t.fill, `「${t.text}」fill`).not.toBe(DEFAULT_PALETTE.text);
      expect(t.fill, `「${t.text}」fill`).not.toBe(DEFAULT_PALETTE.textDim);
    }
    const name = texts.find((t) => t.y === POSTER_GEO.nameY)!;
    expect(name.fill).toBe(WOOD_CONTENT_TEXT); // 作品名亮墨 + 阴影（T-Fix-01 ①）
    expect(name.shadow).toBeDefined();
    const tagline = texts.find((t) => t.text === POSTER_TAGLINE)!;
    expect(tagline.fill).toBe(DEFAULT_PALETTE.plateSubInk); // 标语 6.0:1（T-Fix-01 ②）
  });

  it('T-Fix-02：标语移入右列（x = infoX + infoW/2 ≥ artFrame 右缘、22px cell）', () => {
    const tagline = posterTexts(posterModel()).find((t) => t.text === POSTER_TAGLINE)!;
    expect(tagline).toBeDefined();
    expect(tagline.x).toBe(POSTER_GEO.infoX + POSTER_GEO.infoW / 2);
    expect(tagline.x).toBeGreaterThanOrEqual(POSTER_GEO.artFrame.x + POSTER_GEO.artFrame.w);
    expect(tagline.y).toBe(POSTER_GEO.taglineY);
    expect(tagline.font).toBe(UI_FONT.cell);
    expect(tagline.align).toBe('center');
  });

  it('T-Fix-02：右列字号收敛——作品名 30px 且超 7 字截断留 …；统计行 22px 左距 x+12', () => {
    const long = posterModel({ level: { ...LEVELS[0]!, name: '龙'.repeat(12) } });
    const texts = posterTexts(long);
    const name = texts.find((t) => t.y === POSTER_GEO.nameY)!;
    expect(name.font).toBe(UI_FONT.panelButton); // bold 30px ≤ 30
    expect(name.text.endsWith('…')).toBe(true);
    expect([...name.text].length).toBeLessThanOrEqual(7); // 6 字 + … ≈ 210px ≤ infoW 228
    const stats = posterTexts(posterModel({
      colorCount: 12, beadCount: 280, tierLabel: '超难',
    })).find((t) => t.text === '12色 · 280豆 · 超难')!;
    expect(stats).toBeDefined();
    expect(stats.font).toBe(UI_FONT.cell); // 22px ≤ 22
    expect(stats.x).toBe(POSTER_GEO.statsBox.x + 12);
  });

  it('T-Fix-03：stars 2.5 取整钳位为 ★★☆；elapsedMs: Infinity 走老档腿不拼 00:00', () => {
    const half = posterTexts(posterModel({ stars: 2.5 }));
    expect(half.find((t) => t.y === POSTER_GEO.starsY)!.text).toBe(STAR_LABELS[2]);
    const inf = { elapsedMs: Infinity, stars: 3, clearedAtMs: NOW };
    const infTitle = buildPosterShareTitle(posterModel({ stars: 2.5, firstClear: inf }));
    expect(infTitle).toContain('我拼出了');
    expect(infTitle).toContain('「爱心」★★！'); // Math.floor(2.5)=2，恰好两星不升不落
    expect(infTitle).not.toContain('00:00');
    expect(infTitle).not.toContain('NaN');
    const row1 = posterTexts(posterModel({ firstClear: inf }))
      .find((t) => t.y === POSTER_GEO.statsRowY[0])!;
    expect(row1.text).toBe(POSTER_LEGACY_BADGE);
  });

  it('T-Fix-03：galleryShareHint 用 palette.text（纸白回退底上高对比可见）', () => {
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } }); // 无工厂 ⇒ fallback ⇒ 「已发起分享」
    openFirstCard(r);
    const p = pointFor(r.shell, 'gallery-card', 'gallery-share-poster');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.overlay).toBe('poster-preview');
    const confirm = pointFor(r.shell, 'poster-preview', 'gallery-poster-confirm');
    expect(r.shell.tapMeta(confirm.x, confirm.y)).toBe(true);
    expect(view(r.shell).galleryShareHint).toBe('已发起分享');
    r.shell.update(0.25); // `[WXG-T-1220 包 2 · Task 4.1]` 整版走模版 ⇒ 推进 Q 弹至稳态才落笔
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    r.shell.buildRenderModel(b);
    const hint = b.end().commands
      .filter((c) => c.kind === 'text')
      .map((c) => c as { kind: string; text: string; fill?: string })
      .find((c) => c.text === '已发起分享')!;
    expect(hint).toBeDefined();
    expect(hint.fill).toBe(DEFAULT_PALETTE.text);
    r.shell.dispose();
  });
});

// ── 独立 BeadsGame 夹具（helpers.createBeadsHarness 无 share 位，此处自带） ──

function createHarnessWithShare() {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const shareCalls: ShareOptions[] = [];
  const services: GameServices = {
    events: new EventBus<EventMap>(), input: new InputManager(), storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('poster-standalone'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(), platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
    share: (o?: ShareOptions) => { shareCalls.push(o ?? {}); },
  };
  const game = new BeadsGame({
    levels: [simpleTestLevel()], saveKey: 'test.poster.standalone',
    noBootAssembly: true, armClockOnStart: true,
  });
  game.init(services);
  return { game, shareCalls } as const;
}

function fillAndFinish(h: { game: BeadsGame; shareCalls: ShareOptions[] }) {
  const game = h.game;
  const grid = game.grid;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      if (!grid.isFillable(row, col)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(row, col));
      if (slot < 0) throw new Error(`tray full at (${row},${col})`);
      game.selectTraySlot(slot);
      if (!game.tapGridCell(row, col)) throw new Error(`place failed at (${row},${col})`);
    }
  }
  expect(game.phase).toBe('level-clear');
  // 波浪期门（C2 口径同 `advancePastClearWave`，独立夹具无 advance 包装 ⇒ 直推帧）。
  const step = 1 / 60;
  for (let i = 0; i < Math.ceil((CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 / step) + 6; i += 1) {
    game.update(step);
  }
  const next = clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect;
  expect(game.tapDesign((next.xMin + next.xMax) / 2, (next.yMin + next.yMax) / 2)).toBe(true);
  expect(game.phase).toBe('finish');
}

// 顶层导入 fireShare 仅用于「静态轨口径不变」锚（K-089：证明被删常量仍单源）。
it('fireShare 静态轨仍导出 share-card.jpg（SHARE_IMAGE_REL 单源上移后行为逐字不变）', () => {
  const calls: ShareOptions[] = [];
  fireShare({ share: (o?: ShareOptions) => { calls.push(o ?? {}); } } as unknown as GameServices);
  expect(calls[0]).toEqual({ title: COPY_TOKENS.share_title, imageUrl: SHARE_IMAGE_REL });
});
