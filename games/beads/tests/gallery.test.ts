import { describe, expect, it } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, NullAssetProvider, NullAudioBackend,
  RenderModelBuilder, Viewport, createRng, type EventMap, type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { ARCS } from '../src/config/arcs.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { DEFAULT_BEAD_STYLE_ID, skinHallStyleIds } from '../src/config/bead-styles/registry.js';
import { DESIGN_H, DESIGN_W, GALLERY_GEO, STAR_MAX, WALL_ROWS, tierSecondsFor } from '../src/config/tuning.js';
import { computeDialogLayout } from '../src/view/dialog-template.js';
import { hitTestMeta, metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { drawBeadFace } from '../src/view/menu-signage.js';
import { formatDateYmd, formatDurationMmSs } from '../src/view/gallery-view.js';

const SAVE = 'test.gallery.save';
const META = 'test.gallery.meta';
const NOW = 1796524800000;
const KEYS = levelIdentityKeys(LEVELS);

type SaveOverrides = Partial<ReturnType<typeof defaultBeadsSave>>;
type MetaOverrides = Partial<ReturnType<typeof defaultBeadsMeta>>;

function rig(saveOverrides: SaveOverrides = {}, metaOverrides: MetaOverrides = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const events = new EventBus<EventMap>();
  const input = new InputManager();
  const services: GameServices = {
    events, input, storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('gallery-test'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(), platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  storage.set(SAVE, JSON.stringify({
    ...defaultBeadsSave(), runs: 4, onboarded: true,
    maxUnlockedKey: KEYS[8], lastPlayedKey: KEYS[0], ...saveOverrides,
  }));
  storage.set(META, JSON.stringify({ ...defaultBeadsMeta(), ...metaOverrides }));
  const shell = new BeadsShell({ clock: () => NOW, initialScreen: 'menu', metaKey: META,
    play: { saveKey: SAVE } });
  shell.init(services);
  const counts: Record<string, number> = {};
  for (const type of ['board:selected', 'tray:stored', 'bead:placed', 'bead:rejected', 'powerup:used', 'meta:overlay']) {
    counts[type] = 0;
    events.on(type, () => { counts[type]! += 1; });
  }
  return { shell, storage, counts, events };
}

function pointFor(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number) {
  // `[WXG-T-1335 §3.6]` 展厅双页签实链：壳层命中恒传 `galleryTab='wall'` ⇒ 取点同步（钮盒下移 GALLERY_TAB_OFFSET）。
  const b = metaLayout(overlay, WALL_ROWS, shell.menuAnchors, true, 'buy', 'bead-style', 0, undefined, false, overlay === 'gallery' ? 'wall' : undefined)
    .buttons.find((v) => v.id === id && (slot === undefined || v.slot === slot))!;
  return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}

function view(shell: BeadsShell) {
  return (shell as unknown as { _metaViewData(): Record<string, unknown> })._metaViewData();
}

function frame(shell: BeadsShell) {
  shell.update(0.25); // `[WXG-T-1220 包 2 · Task 4.1]` 展厅整版走模版 ⇒ 推进 Q 弹至稳态才落笔（同 `beads-shell.test.ts` 判例）
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands;
}

function face(ironed: boolean) {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  drawBeadFace(b, LEVELS[0]!, 0, 0, 300, 300, DEFAULT_PALETTE,
    undefined, DEFAULT_BEAD_STYLE_ID, undefined, 'center', false, undefined, ironed);
  return b.end().commands;
}

describe('WXG-T-1186 Gallery', () => {
  it('Scenario 1: menu button opens gallery with read-only totals and zero gameplay events', () => {
    const stars = new Array(LEVELS.length).fill(0);
    stars[0] = 3; stars[1] = 2; stars[2] = 1;
    const r = rig({ starsByUid: Object.fromEntries(KEYS.map((k, i) => [k, stars[i]])) });
    const stamina = r.shell.meta!.stamina;
    const p = pointFor(r.shell, 'none', 'open-gallery');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.overlay).toBe('gallery');
    expect(r.counts['meta:overlay']).toBe(1);
    const v = view(r.shell);
    expect(v.galleryTotalCleared).toBe(3);
    expect(v.galleryTotalLevels).toBe(LEVELS.length);
    expect(v.galleryTotalStars).toBe(6);
    expect(v.galleryMaxStars).toBe(LEVELS.length * STAR_MAX);
    expect(v.galleryArcTitle).toBe(ARCS[0]!.title);
    expect(v.galleryArcCleared).toBe(3);
    expect(v.galleryArcTotal).toBe(9);
    expect(v.gallerySlots).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect((v.galleryLevels as unknown[] | undefined)?.every((l) => l !== undefined)).toBe(true);
    expect(r.shell.meta!.stamina).toBe(stamina);
    expect(frame(r.shell).some((c) => c.kind === 'text' && (c as { text: string }).text === '拼豆展厅')).toBe(true);
    expect(frame(r.shell).some((c) => c.kind === 'text' && (c as { text: string }).text.includes('3/9'))).toBe(true);
    for (const type of ['board:selected', 'tray:stored', 'bead:placed', 'bead:rejected', 'powerup:used']) {
      expect(r.counts[type], type).toBe(0);
    }
    r.shell.dispose();
  });

  it('Scenario 2: chapter stepping clamps both ends and reuses stable buffers', () => {
    const r = rig();
    r.shell.tapMeta(pointFor(r.shell, 'none', 'open-gallery').x, pointFor(r.shell, 'none', 'open-gallery').y);
    const slots = view(r.shell).gallerySlots;
    expect(r.shell.tapMeta(pointFor(r.shell, 'gallery', 'gallery-prev-arc').x, pointFor(r.shell, 'gallery', 'gallery-prev-arc').y)).toBe(true);
    expect(view(r.shell).galleryArcIndex).toBe(0);
    const next = pointFor(r.shell, 'gallery', 'gallery-next-arc');
    r.shell.tapMeta(next.x, next.y);
    expect(view(r.shell).galleryArcIndex).toBe(1);
    expect(view(r.shell).galleryArcTitle).toBe(ARCS[1]!.title);
    expect(view(r.shell).galleryArcTotal).toBe(9);
    expect(view(r.shell).gallerySlots).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    for (let i = 0; i < ARCS.length + 2; i += 1) {
      r.shell.tapMeta(next.x, next.y);
    }
    expect(view(r.shell).galleryArcIndex).toBe(ARCS.length - 1);
    expect(view(r.shell).gallerySlots).toBe(slots);
    expect(frame(r.shell).length).toBeGreaterThan(0);
    r.shell.dispose();
  });

  it('Scenario 3: cleared cells open cards; uncleared and out-of-range cells are silent', () => {
    const stars = new Array(LEVELS.length).fill(0);
    stars[0] = 3; stars[1] = 2;
    const r = rig({ starsByUid: Object.fromEntries(KEYS.map((k, i) => [k, stars[i]])) });
    const p = pointFor(r.shell, 'none', 'open-gallery');
    r.shell.tapMeta(p.x, p.y);
    const before = r.counts['meta:overlay'];
    const uncleared = pointFor(r.shell, 'gallery', 'gallery-pick', 2);
    expect((view(r.shell).gallerySlots as unknown[])[2]).toBe(2);
    expect(r.shell.tapMeta(uncleared.x, uncleared.y)).toBe(false);
    expect(r.shell.overlay).toBe('gallery');
    expect(r.counts['meta:overlay']).toBe(before);
    expect(hitTestMeta('gallery', -20, -20)).toBeNull();
    const second = pointFor(r.shell, 'gallery', 'gallery-pick', 1);
    expect(r.shell.tapMeta(second.x, second.y)).toBe(true);
    expect(r.shell.overlay).toBe('gallery-card');
    expect(view(r.shell).galleryCardLevelIndex).toBe(1);
    expect(view(r.shell).galleryCardSeq).toBe(2);
    const texts = frame(r.shell).filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
    expect(texts).toContain(`初见集 · ${LEVELS[1]!.name} #2`);
    expect(texts).toContain('完成纪念卡');
    r.shell.dispose();
  });

  it('Scenario 4: first clear is written once and survives a faster replay', () => {
    const r = rig();
    const game = r.shell.play;
    const internal = game as unknown as {
      _playingMs: number;
      _timer: { total: number; tick(dt: number): unknown };
      _machine: { transition(name: string): boolean };
    };
    game.goToLevel(0);
    internal._playingMs = 84320;
    internal._timer.tick(tierSecondsFor(game.currentLevel.time, 2));
    expect(internal._machine.transition('level-clear')).toBe(true);
    const first = game.firstClearForLevel(0)!;
    expect(first).toEqual({ elapsedMs: 84320, stars: 2, clearedAtMs: NOW });
    game.goToLevel(0);
    internal._playingMs = 45000;
    internal._timer.tick(tierSecondsFor(game.currentLevel.time, 3));
    expect(internal._machine.transition('level-clear')).toBe(true);
    expect(game.firstClearForLevel(0)).toEqual(first);
    expect(game.starsByLevelRaw[0]).toBe(3);
    expect(game.settleBestForLevel(0)).toBeGreaterThan(0);
    r.shell.dispose();
  });

  it('Scenario 5: style preview is local, locked styles hint, and double stack closes layer by layer', () => {
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } }, { ownedBeadStyleIds: [DEFAULT_BEAD_STYLE_ID, 'matte'] });
    const p = pointFor(r.shell, 'none', 'open-gallery');
    r.shell.tapMeta(p.x, p.y);
    const pick = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
    r.shell.tapMeta(pick.x, pick.y);
    const matte = pointFor(r.shell, 'gallery-card', 'gallery-select-style', 1);
    r.shell.tapMeta(matte.x, matte.y);
    expect(view(r.shell).galleryPreviewStyle).toBe('matte');
    expect(view(r.shell).galleryLockedHint).toBe('');
    expect(r.shell.play.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
    const jelly = pointFor(r.shell, 'gallery-card', 'gallery-select-style', 2);
    r.shell.tapMeta(jelly.x, jelly.y);
    expect(view(r.shell).galleryPreviewStyle).toBe('matte');
    expect(view(r.shell).galleryLockedHint).toContain('装扮馆解锁');
    expect(r.shell.play.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
    const back = pointFor(r.shell, 'gallery-card', 'close-gallery-card');
    r.shell.tapMeta(back.x, back.y);
    expect(r.shell.overlay).toBe('gallery');
    const close = pointFor(r.shell, 'gallery', 'close-gallery');
    r.shell.tapMeta(close.x, close.y);
    expect(r.shell.overlay).toBe('none');
    expect(r.shell.play.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
    r.shell.dispose();
  });

  it('Scenario 6: legacy save shows early-version fallback instead of fabricated 00:00', () => {
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } });
    const p = pointFor(r.shell, 'none', 'open-gallery');
    r.shell.tapMeta(p.x, p.y);
    const pick = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
    r.shell.tapMeta(pick.x, pick.y);
    const texts = frame(r.shell).filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
    expect(texts).toContain('早期版本通关');
    expect(texts).not.toContain('首通 00:00 · ');
    r.shell.dispose();
  });

  it('T-Fix-04: catalogue number is the global 1-based level index (A01 first level = #10)', () => {
    const stars = new Array(LEVELS.length).fill(0);
    stars[9] = 3;
    const r = rig({ starsByUid: Object.fromEntries(KEYS.map((k, i) => [k, stars[i]])) });
    const p = pointFor(r.shell, 'none', 'open-gallery');
    r.shell.tapMeta(p.x, p.y);
    const next = pointFor(r.shell, 'gallery', 'gallery-next-arc');
    r.shell.tapMeta(next.x, next.y);
    expect(view(r.shell).galleryArcTitle).toBe(ARCS[1]!.title);
    const first = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
    expect(r.shell.tapMeta(first.x, first.y)).toBe(true);
    expect(view(r.shell).galleryCardLevelIndex).toBe(9);
    expect(view(r.shell).galleryCardSeq).toBe(10);
    r.shell.dispose();
  });

  it('T-Fix-05: zero-timestamp first clear renders no dangling separator', () => {
    const r = rig({
      starsByUid: { [KEYS[0]!]: 3 },
      firstClearByUid: { [KEYS[0]!]: { elapsedMs: 84320, stars: 2, clearedAtMs: 0 } },
    });
    const p = pointFor(r.shell, 'none', 'open-gallery');
    r.shell.tapMeta(p.x, p.y);
    const pick = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
    r.shell.tapMeta(pick.x, pick.y);
    const texts = frame(r.shell).filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
    expect(texts).toContain('首通 01:24');
    expect(texts.some((t) => t.endsWith(' · '))).toBe(false);
    r.shell.dispose();
  });

  it('T-Fix-05: locked-style hint sits between artwork bottom and style bar (no overlap)', () => {
    const r = rig({ starsByUid: { [KEYS[0]!]: 3 } });
    const p = pointFor(r.shell, 'none', 'open-gallery');
    r.shell.tapMeta(p.x, p.y);
    const pick = pointFor(r.shell, 'gallery', 'gallery-pick', 0);
    r.shell.tapMeta(pick.x, pick.y);
    const jelly = pointFor(r.shell, 'gallery-card', 'gallery-select-style', 2);
    r.shell.tapMeta(jelly.x, jelly.y);
    expect(view(r.shell).galleryLockedHint).toContain('装扮馆解锁');
    const hint = frame(r.shell).find((c) => c.kind === 'text' && (c as { text: string }).text.includes('装扮馆解锁')) as
      | { y: number; fill?: string }
      | undefined;
    expect(hint).toBeDefined();
    expect(hint!.fill).toBe(DEFAULT_PALETTE.danger);
    // `[WXG-T-1220 包 2 · Task 4.1]` 锚定内容带：提示中线落在珠面底缘与 pill 视觉顶缘之间（零重叠）。
    const c = computeDialogLayout('tall', 3, true).content;
    const band = GALLERY_GEO.cardBand;
    const s = GALLERY_GEO.cardStyles;
    const beadBottom = c.y + c.h - band.beadTopDown - band.beadSize;
    const stylesVisualTop = c.y + c.h - band.stylesTopDown - (s.h - s.visualH) / 2;
    expect(hint!.y).toBeLessThan(beadBottom);
    expect(hint!.y).toBeGreaterThan(stylesVisualTop);
    r.shell.dispose();
  });

  it('all interactive gallery/card hit boxes are at least 88 and do not overlap', () => {
    for (const overlay of ['gallery', 'gallery-card'] as const) {
      const buttons = metaLayout(overlay).buttons.filter((b) => !b.id.startsWith('dismiss-'));
      for (const b of buttons) {
        expect(b.box.w, `${overlay}/${b.id}`).toBeGreaterThanOrEqual(88);
        expect(b.box.h, `${overlay}/${b.id}`).toBeGreaterThanOrEqual(88);
      }
      for (let i = 0; i < buttons.length; i += 1) {
        for (let j = i + 1; j < buttons.length; j += 1) {
          const a = buttons[i]!.box;
          const b = buttons[j]!.box;
          const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlap, `${overlay}: ${buttons[i]!.id}/${buttons[j]!.id}`).toBe(false);
        }
      }
    }
  });

  it('ironed rendering removes holes and closes seams while default remains different', () => {
    const normal = face(false);
    const ironed = face(true);
    expect(JSON.stringify(ironed)).not.toBe(JSON.stringify(normal));
    expect(ironed.filter((c) => c.kind === 'circle').length)
      .toBeLessThan(normal.filter((c) => c.kind === 'circle').length);
    expect(ironed.some((c) => c.kind === 'polygon')).toBe(true);
    expect(formatDurationMmSs(84320)).toBe('01:24');
    expect(formatDurationMmSs(-1)).toBe('00:00');
    expect(formatDurationMmSs(Number.NaN)).toBe('00:00');
    expect(formatDateYmd(0)).toBe('');
    expect(formatDateYmd(NOW)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('style registry order is the preview slots', () => {
    // `[WXG-T-1335 §3.3]` 匠艺珠面注册后⇒ 8 款（既有四款序不变，新四款尾部追加）。
    expect(skinHallStyleIds()).toEqual(['facet-4', 'matte', 'jelly', 'pearl', 'wood-lacquer', 'ceramic-glaze', 'celadon-crackle', 'amber-beeswax']);
  });
});
