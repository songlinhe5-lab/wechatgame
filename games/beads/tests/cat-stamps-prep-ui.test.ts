/**
 * `[WXG-T-1334 · P3-B2]` 咪豆 4 场景 / 工坊日历·每日备料单 / 展厅·手艺印章册 UI 验收。
 *
 * 判据 = `production/specs/beads-phase3-cat-stamps-prep-ui/spec.md §6`（正常 / 边界 / 异常三段）。
 * 纪律：不改既有测试与 `ui-golden` 夹具（K-051）；所有色值断言只读 `WOOD_CONTROL_INK` / `palette`
 * 单源；K-186 缩放等式逐条复算；测试帧每次重取命令流（不复用快照）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RenderModelBuilder,
  type BlitCommand,
  type CircleCommand,
  type DrawCommand,
  type RectCommand,
  type TextCommand,
} from '@wxgame/framework';
import {
  DESIGN_H,
  DESIGN_W,
  GALLERY_GEO,
  MENU_SIGNIN_DOT_R,
  MENU_TEXTURES,
  POSTER_H,
  POSTER_W,
  SHOP_CAT_BUBBLES,
  SHOP_CAT_BUBBLE_MAX_CHARS,
  SHOP_CAT_SCENE_BOXES,
  SHOP_CAT_TEXTURES,
  TOUCH_MIN,
  WALL_ROWS,
  menuAnchors,
} from '../src/config/tuning.js';
import { computeDialogLayout, sampleDialogMotion } from '../src/config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { LEVELS } from '../src/config/levels.js';
import { dialogFrameGeometry } from '../src/view/dialog-template.js';
import { frameFont, frameLen, frameX, frameY } from '../src/view/modal-frame.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { drawShopCat, shopCatTextureId } from '../src/view/wood-controls.js';
import {
  buildMetaModal,
  buildMetaView,
  hitTestMeta,
  metaLayout,
  type MetaViewData,
} from '../src/view/meta-view.js';
import { DEFAULT_MENU_ANCHORS, anchoredGeo, shopCatMenuHitBox } from '../src/view/meta-layout.js';
import {
  SIGNIN_HINT,
  SIGNIN_CALENDAR_GEO,
  dailyPrepCardBoxes,
  dailyPrepChestBox,
  drawSigninPage,
  signinSubtitle,
} from '../src/view/signin-content.js';
import {
  GALLERY_TAB_OFFSET,
  STAMPS_PAGE_SIZE,
  drawGalleryPage,
  stampsCardBoxes,
  stampsPagerBoxes,
  stampsTotalPages,
} from '../src/view/gallery-view.js';
import { buildPosterRenderModel, type PosterCardModel } from '../src/view/poster-view.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import type {
  Box,
  DailyPrepTaskView,
  DailyPrepViewData,
  ShopCatViewData,
  StampCategory,
  StampItemView,
  StampsViewData,
} from '../src/view/meta-types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BEADS_ROOT = resolve(HERE, '..');
const SRC_ROOT = resolve(BEADS_ROOT, 'src');
const CAT_TEXTURE_VALUES: readonly string[] = Object.values(SHOP_CAT_TEXTURES);

afterEach(() => {
  setMenuBitmapResolver(undefined);
});

// ───────────────────────────────────────────── 夹具与取证辅助

function allowOnly(ids: readonly string[]): void {
  const set = new Set(ids);
  setMenuBitmapResolver((id) => set.has(id));
}

function metaData(over: Partial<MetaViewData> = {}): MetaViewData {
  const base: MetaViewData = {
    stamina: 5,
    staminaMax: 5,
    coins: 0,
    overlay: 'none',
    signinDay: 0,
    canClaim: true,
    bgmMuted: false,
    sfxMuted: false,
    reduceMotion: false,
    largeText: false,
    vibrate: true,
    debugInfo: false,
    debugGuides: false,
    beadStyle: 'facet-4',
    beadSize: 'full',
    skinId: 'tokens',
    levelCount: LEVELS.length,
    currentLevelIndex: 0,
    maxUnlockedLevel: LEVELS.length,
    starsByLevel: Object.freeze(LEVELS.map(() => 0)),
    wallSlots: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8]),
    wallLevels: Object.freeze(LEVELS.slice(0, 9)),
    carouselLevel: LEVELS[0]!,
  };
  return Object.freeze({ ...base, ...over }) as MetaViewData;
}

function cat(over: Partial<ShopCatViewData> = {}): ShopCatViewData {
  return {
    visible: true,
    pose: 'sunbathe',
    frameIndex: 0,
    accessoryId: null,
    bubbleText: null,
    canPetRewardToday: false,
    styleSet: 'style2',
    ...over,
  };
}

function prep(over: Partial<DailyPrepViewData> = {}): DailyPrepViewData {
  const tasks: DailyPrepTaskView[] = [
    { id: 'd0', title: '任务一', progress: 1, target: 3, rewardCoins: 20, claimed: false, completed: false },
    { id: 'd1', title: '任务二', progress: 3, target: 3, rewardCoins: 30, claimed: false, completed: true },
    { id: 'd2', title: '任务三', progress: 5, target: 5, rewardCoins: 40, claimed: true, completed: true },
  ];
  return {
    dateKey: '2026-12-18',
    tasks,
    weeklyChestStep: 5,
    weeklyChestTarget: 7,
    weeklyChestClaimable: true,
    canSwapTaskAd: true,
    ...over,
  };
}

const STAMP_CATEGORIES: readonly StampCategory[] = ['progress', 'collection', 'craft', 'companion'];

function stamps(over: Partial<StampsViewData> = {}): StampsViewData {
  const items: StampItemView[] = [];
  for (let i = 0; i < 16; i += 1) {
    items.push({
      id: `stamp-${i + 1}`,
      category: STAMP_CATEGORIES[i % STAMP_CATEGORIES.length]!,
      title: `印章${i + 1}`,
      desc: `描述${i + 1}`,
      unlocked: i < 10,
      isNew: i === 0,
      rewardCoins: 10 + i,
    });
  }
  return {
    items: Object.freeze(items),
    unlockedCount: 10,
    totalCount: 16,
    hasUnread: true,
    ...over,
  };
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

function renderFrame(
  fn: (b: RenderModelBuilder) => void,
  w = DESIGN_W,
  h = DESIGN_H,
): readonly DrawCommand[] {
  const b = new RenderModelBuilder(w, h);
  b.begin();
  fn(b);
  return b.end().commands;
}

const textsOf = (cmds: readonly DrawCommand[]): string[] =>
  cmds.filter((c): c is TextCommand => c.kind === 'text').map((c) => c.text);

const blitsOf = (cmds: readonly DrawCommand[]): BlitCommand[] =>
  cmds.filter((c): c is BlitCommand => c.kind === 'blit');

const catBlits = (cmds: readonly DrawCommand[]): BlitCommand[] =>
  blitsOf(cmds).filter((c) => CAT_TEXTURE_VALUES.includes(c.textureId));

const circlesOf = (cmds: readonly DrawCommand[]): CircleCommand[] =>
  cmds.filter((c): c is CircleCommand => c.kind === 'circle');

const rectsOf = (cmds: readonly DrawCommand[]): RectCommand[] =>
  cmds.filter((c): c is RectCommand => c.kind === 'rect');

function boxesOverlap(a: Box, b: Box): boolean {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

function findText(cmds: readonly DrawCommand[], text: string): TextCommand | undefined {
  return cmds.find((c): c is TextCommand => c.kind === 'text' && c.text === text);
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function walkTs(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkTs(full, out);
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

// ───────────────────────────────────────────── 1. 咪豆原语与纹理

describe('[WXG-T-1334] 咪豆原语、纹理映射与 6 键资产', () => {
  it('shopCatTextureId 覆盖双套 6 姿态并消费全部 6 键；SHOP_CAT_TEXTURES 不污染 MENU_TEXTURES', () => {
    expect(Object.keys(SHOP_CAT_TEXTURES)).toHaveLength(6);
    const values = Object.values(SHOP_CAT_TEXTURES);
    expect(new Set(values).size).toBe(6);
    const menuValues = new Set<string>(Object.values(MENU_TEXTURES));
    for (const v of values) expect(menuValues.has(v), `${v} 不得进 MENU_TEXTURES`).toBe(false);

    expect(shopCatTextureId(undefined, 'sunbathe')).toBe(SHOP_CAT_TEXTURES.style2Sunbathe);
    expect(shopCatTextureId('style2', 'wait_door')).toBe(SHOP_CAT_TEXTURES.style2Sunbathe);
    expect(shopCatTextureId('style2', 'nap')).toBe(SHOP_CAT_TEXTURES.style2Nap);
    expect(shopCatTextureId('style2', 'tilt_inspect')).toBe(SHOP_CAT_TEXTURES.style2Nap);
    expect(shopCatTextureId('style2', 'pounce_bead')).toBe(SHOP_CAT_TEXTURES.style2Pounce);
    expect(shopCatTextureId('style2', 'celebrate')).toBe(SHOP_CAT_TEXTURES.style2Pounce);
    expect(shopCatTextureId('style5', 'sunbathe')).toBe(SHOP_CAT_TEXTURES.style5Sunbathe);
    expect(shopCatTextureId('style5', 'wait_door')).toBe(SHOP_CAT_TEXTURES.style5Sunbathe);
    expect(shopCatTextureId('style5', 'nap')).toBe(SHOP_CAT_TEXTURES.style5Nap);
    expect(shopCatTextureId('style5', 'tilt_inspect')).toBe(SHOP_CAT_TEXTURES.style5Nap);
    expect(shopCatTextureId('style5', 'pounce_bead')).toBe(SHOP_CAT_TEXTURES.style5Pounce);
    expect(shopCatTextureId('style5', 'celebrate')).toBe(SHOP_CAT_TEXTURES.style5Pounce);

    const used = new Set<string>();
    const poses = ['sunbathe', 'wait_door', 'nap', 'tilt_inspect', 'pounce_bead', 'celebrate'] as const;
    for (const styleSet of ['style2', 'style5'] as const) {
      for (const pose of poses) used.add(shopCatTextureId(styleSet, pose));
    }
    expect(used.size).toBe(6);
  });

  it('气泡短句不超 12 字；SHOP_CAT_SCENE_BOXES 四场景几何齐备', () => {
    expect(SHOP_CAT_BUBBLE_MAX_CHARS).toBe(12);
    for (const text of Object.values(SHOP_CAT_BUBBLES)) {
      expect(Array.from(text).length, text).toBeLessThanOrEqual(SHOP_CAT_BUBBLE_MAX_CHARS);
    }
    expect(SHOP_CAT_SCENE_BOXES.menu).toMatchObject({ x: 18, yDown: 866, w: 128, h: 128 });
    expect(SHOP_CAT_SCENE_BOXES.poster).toMatchObject({ x: 486, y: 24, w: 120, h: 120 });
    expect(SHOP_CAT_SCENE_BOXES.poster.w).toBe(SHOP_CAT_SCENE_BOXES.poster.h);
  });

  it('drawShopCat 不可见 / 未就绪 ⇒ 返 false 零命令；1:1 底居中；气泡按空白门控', () => {
    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const hidden = renderFrame((b) => {
      const r = drawShopCat(b, { x: 10, y: 20, w: 200, h: 100 }, undefined, 0, true);
      expect(r).toBe(false);
    });
    expect(hidden).toHaveLength(0);

    const invisible = renderFrame((b) => {
      const r = drawShopCat(b, { x: 10, y: 20, w: 200, h: 100 }, cat({ visible: false }), 0, true);
      expect(r).toBe(false);
    });
    expect(invisible).toHaveLength(0);

    setMenuBitmapResolver(() => false);
    const notReady = renderFrame((b) => {
      const r = drawShopCat(b, { x: 10, y: 20, w: 200, h: 100 }, cat(), 0, true);
      expect(r).toBe(false);
    });
    expect(notReady).toHaveLength(0);

    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const box = { x: 10, y: 20, w: 200, h: 100 };
    const bubbleBox = { x: 18, y: 40, w: 196, h: 44 };
    const noBubble = renderFrame((b) => {
      expect(drawShopCat(b, box, cat(), 0, true, undefined, bubbleBox)).toBe(true);
    });
    expect(blitsOf(noBubble)).toHaveLength(1);
    expect(blitsOf(noBubble)[0]).toMatchObject({ textureId: SHOP_CAT_TEXTURES.style2Sunbathe, x: 60, y: 20, w: 100, h: 100 });
    expect(rectsOf(noBubble)).toHaveLength(0);
    expect(textsOf(noBubble)).toHaveLength(0);

    const blankBubble = renderFrame((b) => {
      expect(drawShopCat(b, box, cat({ bubbleText: ' ' }), 0, true, undefined, bubbleBox)).toBe(true);
    });
    expect(rectsOf(blankBubble)).toHaveLength(0);

    const withBubble = renderFrame((b) => {
      expect(drawShopCat(b, box, cat({ bubbleText: SHOP_CAT_BUBBLES.petGreeting }), 0, true, undefined, bubbleBox)).toBe(true);
    });
    const bubbleRect = rectsOf(withBubble).find((r) => r.fill === WOOD_CONTROL_INK.linenBg);
    expect(bubbleRect).toMatchObject({ x: 18, y: 40, w: 196, h: 44, stroke: WOOD_CONTROL_INK.amberTabBorder });
    const bubbleText = textsOf(withBubble);
    expect(bubbleText).toEqual([SHOP_CAT_BUBBLES.petGreeting]);
    expect(findText(withBubble, SHOP_CAT_BUBBLES.petGreeting)?.fill).toBe(WOOD_CONTROL_INK.linenText);
  });

  it('程序化微动效：reduceMotion 静止；否则确定性呼吸 / 挤压（无 Math.random）', () => {
    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe, SHOP_CAT_TEXTURES.style2Pounce]);
    const box = { x: 0, y: 0, w: 100, h: 100 };
    const measure = (c: ShopCatViewData, timeSec: number, reduceMotion: boolean): BlitCommand => {
      const cmds = renderFrame((b) => {
        expect(drawShopCat(b, box, c, timeSec, reduceMotion)).toBe(true);
      });
      return blitsOf(cmds)[0]!;
    };
    const stillA = measure(cat({ pose: 'sunbathe' }), 0, true);
    const stillB = measure(cat({ pose: 'sunbathe' }), 7.3, true);
    expect(stillB).toEqual(stillA);
    expect(stillA.w).toBe(100);
    expect(stillA.h).toBe(100);

    const breatheUp = measure(cat({ pose: 'sunbathe' }), 0.3, false);
    expect(breatheUp.w).toBeCloseTo(102.5, 5);
    expect(breatheUp.h).toBeCloseTo(102.5, 5);
    expect(breatheUp.x).toBeCloseTo(50 - breatheUp.w / 2, 5);
    expect(breatheUp.y).toBe(0);
    const breatheDown = measure(cat({ pose: 'sunbathe' }), 0.9, false);
    expect(breatheDown.w).toBeCloseTo(97.5, 5);
    expect(breatheDown.h).toBeCloseTo(97.5, 5);

    const pounce = measure(cat({ pose: 'pounce_bead' }), 0.175, false);
    expect(pounce.w).toBeCloseTo(97, 5);
    expect(pounce.h).toBeCloseTo(105, 5);

    const repeatA = renderFrame((b) => {
      drawShopCat(b, box, cat({ pose: 'sunbathe' }), 0.37, false);
    });
    const repeatB = renderFrame((b) => {
      drawShopCat(b, box, cat({ pose: 'sunbathe' }), 0.37, false);
    });
    expect(JSON.stringify(repeatA)).toBe(JSON.stringify(repeatB));
  });
});

// ───────────────────────────────────────────── 2. 咪豆 4 场景与零指令降级

describe('[WXG-T-1334] 咪豆 4 场景绘制与零指令降级', () => {
  it('场景 1 主菜单：缺省 / 不可见 / 未就绪零指令；双套纹理 + 气泡 + 13 钮零重叠', () => {
    allowOnly([]);
    const baseline = renderFrame((b) => buildMetaView(b, metaData(), DEFAULT_PALETTE));
    const hidden = renderFrame((b) => buildMetaView(b, metaData({ shopCat: cat({ visible: false }) }), DEFAULT_PALETTE));
    expect(JSON.stringify(hidden)).toBe(JSON.stringify(baseline));
    const noResolver = renderFrame((b) => buildMetaView(b, metaData({ shopCat: cat() }), DEFAULT_PALETTE));
    expect(JSON.stringify(noResolver)).toBe(JSON.stringify(baseline));

    const g = anchoredGeo(DEFAULT_MENU_ANCHORS);
    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const withCat = renderFrame((b) =>
      buildMetaView(
        b,
        metaData({
          shopCat: cat({ styleSet: 'style2', pose: 'sunbathe', bubbleText: SHOP_CAT_BUBBLES.petGreeting }),
          shopCatTimeSec: 0,
          reduceMotion: true,
        }),
        DEFAULT_PALETTE,
      ),
    );
    const catBlit = catBlits(withCat);
    expect(catBlit).toHaveLength(1);
    expect(catBlit[0]).toMatchObject({
      textureId: SHOP_CAT_TEXTURES.style2Sunbathe,
      x: g.catBox.x,
      y: g.catBox.y,
      w: 128,
      h: 128,
    });
    expect(catBlit[0]!.w).toBe(catBlit[0]!.h);
    const bubble = rectsOf(withCat).find((r) => r.fill === WOOD_CONTROL_INK.linenBg && r.w === 196 && r.h === 44);
    expect(bubble).toMatchObject({ x: g.catBubbleBox.x, y: g.catBubbleBox.y, w: 196, h: 44 });
    expect(textsOf(withCat)).toContain(SHOP_CAT_BUBBLES.petGreeting);

    allowOnly([SHOP_CAT_TEXTURES.style5Nap]);
    const style5 = renderFrame((b) =>
      buildMetaView(
        b,
        metaData({ shopCat: cat({ styleSet: 'style5', pose: 'nap' }), shopCatTimeSec: 7.3, reduceMotion: true }),
        DEFAULT_PALETTE,
      ),
    );
    expect(catBlits(style5)).toHaveLength(1);
    expect(catBlits(style5)[0]).toMatchObject({
      textureId: SHOP_CAT_TEXTURES.style5Nap,
      x: g.catBox.x,
      y: g.catBox.y,
      w: 128,
      h: 128,
    });

    const layout = metaLayout('none');
    // `[WXG-T-1335 §3.5]`：菜单 12→13 钮（追加 `'cat-pet'` 热区 = `catBox`，与旧 12 钮零重叠）。
    expect(layout.buttons).toHaveLength(13);
    expect(layout.buttons.some((b) => b.id === 'cat-pet')).toBe(true);
    // 零重叠口径取生产 harness 锚定档（shell `menuAnchors` 无刘海/Home 条真值 0，见 beads-shell.ts:952）；
    // 未知宿主悲观兜底 `DEFAULT_MENU_ANCHORS`（st=120/sb=68 @1334）不是真机组合。
    const harnessAnchors = menuAnchors({
      safeTopDp: 0,
      capsuleBottomDp: null,
      safeBottomDp: 0,
      windowWidthDp: 375,
      designHeight: 1334,
    });
    const harnessLayout = metaLayout('none', WALL_ROWS, harnessAnchors);
    expect(harnessLayout.buttons).toHaveLength(13);
    const catPet = harnessLayout.buttons.find((b) => b.id === 'cat-pet')!;
    expect(catPet.box).toBe(anchoredGeo(harnessAnchors).catBox);
    const hit = shopCatMenuHitBox(harnessAnchors);
    expect(hit).toBe(anchoredGeo(harnessAnchors).catBox);
    for (const btn of harnessLayout.buttons) {
      if (btn.id === 'cat-pet') continue; // 自身热区 = catBox（与 `hit` 同盒，不属重叠缺陷）
      expect(boxesOverlap(btn.box, hit), `${btn.id} 与咪豆热区重叠`).toBe(false);
    }
  });

  it('场景 2 工坊日历：tall 双页签零跳动 + 咪豆 1:1 + 未就绪零指令', () => {
    const tall1 = computeDialogLayout('tall', 1, true);
    const tall0 = computeDialogLayout('tall', 0, true);
    expect(tall1.content.y + tall1.content.h).toBe(tall0.content.y + tall0.content.h);

    const layout = metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'calendar');
    const ids = layout.buttons.map((b) => b.id);
    expect(ids).toContain('signin-tab-calendar');
    expect(ids).toContain('signin-tab-prep');
    expect(ids).toContain('claim');
    expect(ids).toContain('close-signin');
    expect(ids.filter((id) => id === 'dismiss-signin')).toHaveLength(4);
    expect(layout.signinCells).toHaveLength(7);
    expect(SIGNIN_CALENDAR_GEO.rowTopDown).toBe(114);

    const data = metaData({
      overlay: 'signin',
      signinTab: 'calendar',
      signinDay: 2,
      canClaim: true,
      shopCat: cat({ styleSet: 'style5', pose: 'wait_door' }),
      reduceMotion: true,
    });
    allowOnly([SHOP_CAT_TEXTURES.style5Sunbathe]);
    const cmds = renderFrame((b) => drawSigninPage(b, data, DEFAULT_PALETTE, layout));
    const texts = textsOf(cmds);
    expect(texts).toContain('工坊日历');
    expect(texts).toContain('每日备料单');
    expect(texts).toContain(signinSubtitle(2, true));
    expect(texts).toContain(SIGNIN_HINT);

    const dc = tall1.content as Box;
    const box = { x: dc.x + dc.w - SHOP_CAT_SCENE_BOXES.signin.w, y: dc.y + SHOP_CAT_SCENE_BOXES.signin.insetBottom, w: 160, h: 88 };
    const blit = catBlits(cmds);
    expect(blit).toHaveLength(1);
    expect(blit[0]).toMatchObject({
      textureId: SHOP_CAT_TEXTURES.style5Sunbathe,
      x: box.x + box.w / 2 - 44,
      y: box.y,
      w: 88,
      h: 88,
    });

    // 场景 2 未就绪 ⇒ 与缺省零指令一致（牌 / 页签 / 7 格照常）
    allowOnly([]);
    const baseCmds = renderFrame((b) =>
      drawSigninPage(b, metaData({ overlay: 'signin', signinTab: 'calendar', signinDay: 2, canClaim: true, reduceMotion: true }), DEFAULT_PALETTE, layout),
    );
    const notReadyCmds = renderFrame((b) =>
      drawSigninPage(b, metaData({ overlay: 'signin', signinTab: 'calendar', signinDay: 2, canClaim: true, shopCat: cat(), reduceMotion: true }), DEFAULT_PALETTE, layout),
    );
    expect(catBlits(notReadyCmds)).toHaveLength(0);
    expect(JSON.stringify(notReadyCmds)).toBe(JSON.stringify(baseCmds));
  });

  it('场景 3 展厅空态咪豆：空态画 144² 右下角，非空态与兼容门零咪豆', () => {
    const dc = computeDialogLayout('tall', 0, true).content as Box;
    const wallData = (over: Partial<MetaViewData> = {}): MetaViewData =>
      metaData({
        overlay: 'gallery',
        galleryTab: 'wall',
        galleryTotalCleared: 0,
        galleryTotalLevels: 9,
        galleryTotalStars: 0,
        galleryMaxStars: 27,
        gallerySlots: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8]),
        galleryLevels: Object.freeze(LEVELS.slice(0, 9)),
        starsByLevel: Object.freeze(LEVELS.map(() => 0)),
        galleryArcTitle: '第一幕',
        galleryArcCleared: 0,
        galleryArcTotal: 9,
        galleryArcIndex: 0,
        galleryArcCount: 1,
        shopCat: cat(),
        reduceMotion: true,
        ...over,
      });

    const wallLayout = metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'wall', 0, 16);
    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const emptyCmds = renderFrame((b) => drawGalleryPage(b, wallData(), DEFAULT_PALETTE, wallLayout));
    const blit = catBlits(emptyCmds);
    expect(blit).toHaveLength(1);
    expect(blit[0]).toMatchObject({
      textureId: SHOP_CAT_TEXTURES.style2Sunbathe,
      x: dc.x + dc.w - SHOP_CAT_SCENE_BOXES.galleryEmpty.insetRight - 144,
      y: dc.y + SHOP_CAT_SCENE_BOXES.galleryEmpty.insetBottom,
      w: 144,
      h: 144,
    });
    expect(blit[0]!.w).toBe(blit[0]!.h);
    expect(textsOf(emptyCmds)).toContain('作品墙');
    expect(textsOf(emptyCmds)).toContain('手艺印章');

    const stars = LEVELS.map((_, i) => (i === 0 ? 3 : 0));
    const nonEmpty = renderFrame((b) =>
      drawGalleryPage(b, wallData({ galleryTotalCleared: 1, galleryTotalStars: 3, starsByLevel: Object.freeze(stars) }), DEFAULT_PALETTE, wallLayout),
    );
    expect(catBlits(nonEmpty)).toHaveLength(0);

    // 兼容门（未传 galleryTab / stamps）：即使 data 带 shopCat 且零收藏，也零咪豆 / 零页签
    const compatLayout = metaLayout('gallery');
    expect(compatLayout.buttons.some((b) => b.id === 'gallery-tab-wall')).toBe(false);
    const compatData = metaData({ overlay: 'gallery', galleryTotalCleared: 0, shopCat: cat(), reduceMotion: true });
    const compatWithCat = renderFrame((b) => drawGalleryPage(b, compatData, DEFAULT_PALETTE, compatLayout));
    const compatPlain = renderFrame((b) => drawGalleryPage(b, metaData({ overlay: 'gallery', reduceMotion: true }), DEFAULT_PALETTE, compatLayout));
    expect(catBlits(compatWithCat)).toHaveLength(0);
    expect(JSON.stringify(compatWithCat)).toBe(JSON.stringify(compatPlain));

    // 未就绪 ⇒ 与缺省一致
    allowOnly([]);
    const wallPlain = renderFrame((b) =>
      drawGalleryPage(b, wallData({ shopCat: undefined }), DEFAULT_PALETTE, wallLayout),
    );
    expect(catBlits(wallPlain)).toHaveLength(0);
  });

  it('场景 4 成品明信片：静态 120² 位于 right-top；缺省 / 不可见 / 未就绪零新增指令；无气泡', () => {
    const renderPoster = (model: PosterCardModel): readonly DrawCommand[] =>
      renderFrame((b) => buildPosterRenderModel(b, model, DEFAULT_PALETTE), POSTER_W, POSTER_H);

    allowOnly([]);
    const baseline = renderPoster(posterModel());
    expect(catBlits(baseline)).toHaveLength(0);
    const hidden = renderPoster(posterModel({ shopCat: cat({ visible: false }) }));
    expect(JSON.stringify(hidden)).toBe(JSON.stringify(baseline));
    const notReady = renderPoster(posterModel({ shopCat: cat() }));
    expect(JSON.stringify(notReady)).toBe(JSON.stringify(baseline));

    allowOnly([SHOP_CAT_TEXTURES.style5Pounce]);
    const cmds = renderPoster(
      posterModel({
        shopCat: cat({ styleSet: 'style5', pose: 'pounce_bead', bubbleText: SHOP_CAT_BUBBLES.newWork }),
      }),
    );
    const blit = catBlits(cmds);
    expect(blit).toHaveLength(1);
    expect(blit[0]).toMatchObject({
      textureId: SHOP_CAT_TEXTURES.style5Pounce,
      x: SHOP_CAT_SCENE_BOXES.poster.x,
      y: SHOP_CAT_SCENE_BOXES.poster.y,
      w: SHOP_CAT_SCENE_BOXES.poster.w,
      h: SHOP_CAT_SCENE_BOXES.poster.h,
    });
    expect(textsOf(cmds)).not.toContain(SHOP_CAT_BUBBLES.newWork);
  });
});

// ───────────────────────────────────────────── 3. 工坊日历 / 每日备料单

describe('[WXG-T-1334] 工坊日历 / 每日备料单双页签与同源布局', () => {
  it('每日备料单几何单源：3 卡 + 周宝箱盒与热区逐项对齐', () => {
    const dc = computeDialogLayout('tall', 0, true).content as Box;
    const top = dc.y + dc.h;
    const cards = dailyPrepCardBoxes(dc);
    expect(cards).toHaveLength(3);
    expect(cards[0]!.card).toEqual({ x: dc.x, y: top - 80 - 124, w: dc.w, h: 124 });
    expect(cards[0]!.card.y - cards[1]!.card.y).toBe(124 + 14);
    expect(cards[1]!.card.y - cards[2]!.card.y).toBe(124 + 14);
    for (const c of cards) {
      expect(c.claimHit).toEqual({
        x: c.card.x + c.card.w - 12 - 112,
        y: c.card.y + (124 - 88) / 2,
        w: 112,
        h: 88,
      });
      expect(c.swapHit).toEqual({
        x: c.card.x + 8,
        y: c.card.y + (124 - 88) / 2,
        w: 88,
        h: 88,
      });
      expect(c.claimHit.w).toBeGreaterThanOrEqual(TOUCH_MIN);
      expect(c.claimHit.h).toBeGreaterThanOrEqual(TOUCH_MIN);
      expect(c.swapHit.w).toBeGreaterThanOrEqual(TOUCH_MIN);
      expect(c.swapHit.h).toBeGreaterThanOrEqual(TOUCH_MIN);
    }
    const chest = dailyPrepChestBox(dc);
    expect(chest.chestCard).toEqual({ x: dc.x, y: top - 500 - 160, w: dc.w, h: 160 });
    expect(chest.chestHit).toEqual({
      x: dc.x + dc.w - 12 - 168,
      y: chest.chestCard.y + (160 - 88) / 2,
      w: 168,
      h: 88,
    });
    expect(chest.chestCard.y + chest.chestCard.h).toBeLessThanOrEqual(cards[2]!.card.y);
    expect(top - (chest.chestCard.y + chest.chestCard.h)).toBe(500);
    expect(top - (cards[2]!.card.y + cards[2]!.card.h)).toBe(80 + 2 * (124 + 14));
  });

  it('daily-prep 布局：canSwapTaskAd 决定 daily-prep-swap 热区零幽灵；三任务 + 周宝箱渲染', () => {
    const withSwap = metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'daily-prep', true);
    const noSwap = metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'daily-prep', false);
    expect(withSwap).not.toBe(noSwap);

    const claimSlots = withSwap.buttons.filter((b) => b.id === 'daily-prep-claim').map((b) => b.slot);
    expect(claimSlots).toEqual([0, 1, 2]);
    const swapSlots = withSwap.buttons.filter((b) => b.id === 'daily-prep-swap').map((b) => b.slot);
    expect(swapSlots).toEqual([0, 1, 2]);
    expect(withSwap.buttons.filter((b) => b.id === 'daily-prep-chest')).toHaveLength(1);
    expect(withSwap.buttons.some((b) => b.id === 'signin-tab-calendar')).toBe(true);
    expect(withSwap.buttons.some((b) => b.id === 'signin-tab-prep')).toBe(true);
    expect(noSwap.buttons.some((b) => b.id === 'daily-prep-swap')).toBe(false);
    expect(noSwap.buttons.filter((b) => b.id === 'dismiss-signin')).toHaveLength(4);

    // 逐任务槽位掩码（meta-view 按「未领且未完成」派生）：仅登记可换槽位，已领/已完成槽零幽灵热区
    const prepDc = computeDialogLayout('tall', 0, true).content as Box;
    const prepCards = dailyPrepCardBoxes(prepDc);
    const onlySlot0 = metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'daily-prep', true, undefined, 0, 16, 1);
    expect(onlySlot0).not.toBe(withSwap);
    expect(onlySlot0).not.toBe(metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'daily-prep', true, undefined, 0, 16, 2));
    expect(onlySlot0.buttons.filter((b) => b.id === 'daily-prep-swap').map((b) => b.slot)).toEqual([0]);
    const slot0Swap = prepCards[0]!.swapHit;
    const slot1Swap = prepCards[1]!.swapHit;
    expect(
      hitTestMeta(
        'signin',
        slot0Swap.x + slot0Swap.w / 2,
        slot0Swap.y + slot0Swap.h / 2,
        undefined, 0, true, 'buy', 'bead-style', 0, 'daily-prep', true, undefined, 0, 16, 1,
      )?.id,
    ).toBe('daily-prep-swap');
    expect(
      hitTestMeta(
        'signin',
        slot1Swap.x + slot1Swap.w / 2,
        slot1Swap.y + slot1Swap.h / 2,
        undefined, 0, true, 'buy', 'bead-style', 0, 'daily-prep', true, undefined, 0, 16, 1,
      )?.id,
    ).not.toBe('daily-prep-swap');
    expect(
      metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'daily-prep', true, undefined, 0, 16, 0).buttons.some(
        (b) => b.id === 'daily-prep-swap',
      ),
    ).toBe(false);

    const tabPrep = withSwap.buttons.find((b) => b.id === 'signin-tab-prep')!;
    expect(
      hitTestMeta(
        'signin',
        tabPrep.box.x + tabPrep.box.w / 2,
        tabPrep.box.y + tabPrep.box.h / 2,
        undefined, 0, true, 'buy', 'bead-style', 0, 'daily-prep', true,
      )?.id,
    ).toBe('signin-tab-prep');

    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const data = metaData({
      overlay: 'signin',
      signinTab: 'daily-prep',
      dailyPrep: prep(),
      shopCat: cat(),
      reduceMotion: true,
    });
    const cmds = renderFrame((b) => drawSigninPage(b, data, DEFAULT_PALETTE, withSwap));
    const texts = textsOf(cmds);
    for (const s of [
      '工坊日历', '每日备料单', '任务一', '任务二', '任务三',
      '+20豆', '+30豆', '+40豆', '1/3', '3/3', '5/5',
      '周宝箱', '5/7', '领取100豆', '进行中', '领取', '已领',
    ]) {
      expect(texts, s).toContain(s);
    }
    expect(texts.filter((t) => t === '换')).toHaveLength(1);
    expect(catBlits(cmds)).toHaveLength(1);

    // canSwapTaskAd=false ⇒ 无「换」绘制且热区零幽灵
    allowOnly([]);
    const noSwapData = metaData({
      overlay: 'signin',
      signinTab: 'daily-prep',
      dailyPrep: prep({ canSwapTaskAd: false }),
      reduceMotion: true,
    });
    const noSwapCmds = renderFrame((b) => drawSigninPage(b, noSwapData, DEFAULT_PALETTE, noSwap));
    expect(textsOf(noSwapCmds)).not.toContain('换');
    const dc = computeDialogLayout('tall', 0, true).content as Box;
    const swapHit = dailyPrepCardBoxes(dc)[0]!.swapHit;
    const hit = hitTestMeta(
      'signin',
      swapHit.x + swapHit.w / 2,
      swapHit.y + swapHit.h / 2,
      undefined, 0, true, 'buy', 'bead-style', 0, 'daily-prep', false,
    );
    expect(hit?.id).not.toBe('daily-prep-swap');

    // 周宝箱未满：差 N 天文案
    const claimPending = renderFrame((b) =>
      drawSigninPage(
        b,
        metaData({
          overlay: 'signin',
          signinTab: 'daily-prep',
          dailyPrep: prep({ weeklyChestClaimable: false, weeklyChestStep: 5, weeklyChestTarget: 7 }),
          reduceMotion: true,
        }),
        DEFAULT_PALETTE,
        noSwap,
      ),
    );
    expect(textsOf(claimPending)).toContain('差2天');
    expect(textsOf(claimPending)).not.toContain('领取100豆');
  });

  it('meta-view 透传双页签布局：buildMetaModal 每日备料单按 canSwapTaskAd 切换热区/绘制', () => {
    const withSwap = renderFrame((b) =>
      buildMetaModal(b, metaData({ overlay: 'signin', signinTab: 'daily-prep', dailyPrep: prep(), reduceMotion: true }), DEFAULT_PALETTE),
    );
    expect(textsOf(withSwap)).toContain('周宝箱');
    expect(textsOf(withSwap)).toContain('换');

    const noSwap = renderFrame((b) =>
      buildMetaModal(b, metaData({ overlay: 'signin', signinTab: 'daily-prep', dailyPrep: prep({ canSwapTaskAd: false }), reduceMotion: true }), DEFAULT_PALETTE),
    );
    expect(textsOf(noSwap)).toContain('周宝箱');
    expect(textsOf(noSwap)).not.toContain('换');
    expect(JSON.stringify(noSwap)).not.toBe(JSON.stringify(withSwap));
  });
});

// ───────────────────────────────────────────── 4. 展厅 / 手艺印章册

describe('[WXG-T-1334] 作品墙 / 手艺印章双页签与 16 枚分页', () => {
  it('印章册几何与分页：8/页、2×4、页码钳位、分页器不压卡', () => {
    expect(STAMPS_PAGE_SIZE).toBe(8);
    expect(stampsTotalPages(16)).toBe(2);
    expect(stampsTotalPages(8)).toBe(1);
    expect(stampsTotalPages(9)).toBe(2);
    expect(stampsTotalPages(0)).toBe(1);
    expect(stampsTotalPages(-3)).toBe(1);

    const dc = computeDialogLayout('tall', 0, true).content as Box;
    const top = dc.y + dc.h;
    const page0 = stampsCardBoxes(dc, 0, 16);
    const page1 = stampsCardBoxes(dc, 1, 16);
    expect(page0).toHaveLength(8);
    expect(page1).toHaveLength(8);
    expect(page0[0]).toEqual({ x: dc.x, y: top - 132 - 122, w: 247.5, h: 122 });
    expect(page0[1]!.x).toBe(dc.x + 247.5 + 14);
    expect(page0[2]!.y).toBe(page0[0]!.y - 122 - 12);
    for (const box of page0) {
      expect(box.x).toBeGreaterThanOrEqual(dc.x);
      expect(box.x + box.w).toBeLessThanOrEqual(dc.x + dc.w + 1e-9);
      expect(box.y).toBeGreaterThanOrEqual(dc.y);
      expect(box.y + box.h).toBeLessThanOrEqual(dc.y + dc.h + 1e-9);
    }
    const minCardY = Math.min(...page0.map((b) => b.y));
    expect(stampsCardBoxes(dc, 99, 16)).toEqual(page1);
    expect(stampsCardBoxes(dc, -1, 16)).toEqual(page0);
    expect(stampsCardBoxes(dc, 1, 10)).toHaveLength(2);

    const pager = stampsPagerBoxes(dc);
    expect(pager.prev.w).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(pager.prev.h).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(pager.next.w).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(pager.next.h).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(pager.prev.y).toBe(dc.y + 28);
    expect(pager.next.y).toBe(dc.y + 28);
    expect(pager.prev.x).toBe(dc.x + dc.w / 2 - 56 - 88);
    expect(pager.next.x).toBe(dc.x + dc.w / 2 + 56);
    expect(pager.labelCx).toBe(dc.x + dc.w / 2);
    expect(pager.labelCy).toBe(dc.y + 28 + 44);
    expect(pager.prev.y + pager.prev.h).toBeLessThan(minCardY);
  });

  it('stamps 布局与渲染：16 枚 1/2 & 2/2、红点、汇总条、越界页钳位、零咪豆', () => {
    const layout0 = metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'stamps', 0, 16);
    const layout8 = metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'stamps', 0, 8);
    const ids = layout0.buttons.map((b) => b.id);
    expect(ids).toContain('gallery-tab-wall');
    expect(ids).toContain('gallery-tab-stamps');
    expect(ids).toContain('stamps-page-prev');
    expect(ids).toContain('stamps-page-next');
    expect(ids).toContain('close-gallery');
    expect(ids.filter((id) => id === 'dismiss-gallery')).toHaveLength(4);
    expect(layout8.buttons.some((b) => b.id === 'stamps-page-prev')).toBe(false);
    expect(layout8.buttons.some((b) => b.id === 'stamps-page-next')).toBe(false);

    const tabStamps = layout0.buttons.find((b) => b.id === 'gallery-tab-stamps')!;
    expect(
      hitTestMeta(
        'gallery',
        tabStamps.box.x + tabStamps.box.w / 2,
        tabStamps.box.y + tabStamps.box.h / 2,
        undefined, 0, true, 'buy', 'bead-style', 0, undefined, false, 'stamps', 0, 16,
      )?.id,
    ).toBe('gallery-tab-stamps');
    const next = layout0.buttons.find((b) => b.id === 'stamps-page-next')!;
    expect(
      hitTestMeta(
        'gallery',
        next.box.x + next.box.w / 2,
        next.box.y + next.box.h / 2,
        undefined, 0, true, 'buy', 'bead-style', 0, undefined, false, 'stamps', 0, 16,
      )?.id,
    ).toBe('stamps-page-next');

    // 即使 data 携带可见 shopCat，印章页也零咪豆绘制（场景 3 仅属空态作品墙）
    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const renderStamps = (page: number, dataOver: Partial<MetaViewData> = {}, lay = layout0): readonly DrawCommand[] =>
      renderFrame((b) =>
        drawGalleryPage(
          b,
          metaData({ overlay: 'gallery', galleryTab: 'stamps', stamps: stamps(), stampsPage: page, shopCat: cat(), reduceMotion: true, ...dataOver }),
          DEFAULT_PALETTE,
          lay,
        ),
      );

    const p0 = renderStamps(0);
    expect(catBlits(p0)).toHaveLength(0);
    const t0 = textsOf(p0);
    expect(t0).toContain('手艺印章  已收集 10/16');
    expect(t0).toContain('1/2');
    for (let i = 1; i <= 8; i += 1) {
      expect(t0, `印章${i}`).toContain(`印章${i}`);
      expect(t0, `描述${i}`).toContain(`描述${i}`);
    }
    expect(t0).toContain('+10豆');
    for (let i = 9; i <= 16; i += 1) expect(t0).not.toContain(`印章${i}`);
    const redDots0 = circlesOf(p0).filter((c) => c.fill === DEFAULT_PALETTE.danger && c.stroke === DEFAULT_PALETTE.panel);
    expect(redDots0).toHaveLength(2);
    expect(redDots0.some((c) => c.r === MENU_SIGNIN_DOT_R && Math.abs(c.x - (tabStamps.box.x + tabStamps.box.w - MENU_SIGNIN_DOT_R - 2)) < 1e-9)).toBe(true);

    const p1 = renderStamps(1);
    expect(catBlits(p1)).toHaveLength(0);
    const t1 = textsOf(p1);
    expect(t1).toContain('手艺印章  已收集 10/16');
    expect(t1).toContain('2/2');
    for (let i = 9; i <= 16; i += 1) expect(t1, `印章${i}`).toContain(`印章${i}`);
    for (let i = 1; i <= 8; i += 1) expect(t1).not.toContain(`印章${i}`);
    const redDots1 = circlesOf(p1).filter((c) => c.fill === DEFAULT_PALETTE.danger && c.stroke === DEFAULT_PALETTE.panel);
    expect(redDots1).toHaveLength(1);

    // 越界页恒钳 [0, 1]
    expect(textsOf(renderStamps(99))).toEqual(t1);
    expect(textsOf(renderStamps(-1))).toEqual(t0);

    // 单页（8 枚）无分页器绘制
    const single = renderStamps(0, { stamps: stamps({ totalCount: 8, unlockedCount: 4 }) }, layout8);
    expect(textsOf(single)).toContain('手艺印章  已收集 4/8');
    expect(textsOf(single)).not.toContain('1/2');
    expect(textsOf(single)).not.toContain('印章9');
  });

  it('双页签作品墙：整体下移 GALLERY_TAB_OFFSET、兼容门逐字零漂移、缓存键隔离', () => {
    expect(GALLERY_TAB_OFFSET).toBe(68);
    const compat = metaLayout('gallery');
    const wall = metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'wall', 0, 16);
    const stampsLayout = metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'stamps', 0, 16);
    expect(compat).not.toBe(wall);
    expect(wall).not.toBe(stampsLayout);
    expect(metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'wall', 0, 16)).toBe(wall);

    expect(compat.buttons.some((b) => b.id === 'gallery-tab-wall')).toBe(false);
    expect(wall.buttons.some((b) => b.id === 'gallery-tab-wall')).toBe(true);
    expect(wall.buttons.some((b) => b.id === 'gallery-tab-stamps')).toBe(true);
    const compatArc = compat.buttons.find((b) => b.id === 'gallery-prev-arc')!;
    const wallArc = wall.buttons.find((b) => b.id === 'gallery-prev-arc')!;
    expect(wallArc.box.y).toBe(compatArc.box.y - GALLERY_TAB_OFFSET);
    const compatPick = compat.buttons.find((b) => b.id === 'gallery-pick' && b.slot === 0)!;
    const wallPick = wall.buttons.find((b) => b.id === 'gallery-pick' && b.slot === 0)!;
    expect(wallPick.box.y).toBe(compatPick.box.y - GALLERY_TAB_OFFSET);
    expect(compat.buttons.filter((b) => b.id === 'gallery-pick')).toHaveLength(9);
    expect(wall.buttons.filter((b) => b.id === 'gallery-pick')).toHaveLength(9);
    const dc = computeDialogLayout('tall', 0, true).content as Box;
    for (const pick of wall.buttons.filter((b) => b.id === 'gallery-pick')) {
      expect(pick.box.y).toBeGreaterThanOrEqual(dc.y);
      expect(pick.box.y + pick.box.h).toBeLessThanOrEqual(dc.y + dc.h);
    }
    const g = GALLERY_GEO;
    expect(wallPick.box.h).toBe(g.wall.cellH);
  });
});

// ───────────────────────────────────────────── 5. K-186 补间缩放

describe('[WXG-T-1334] K-186 补间缩放等式（drawShopCat / 备料单卡 / 印章卡）', () => {
  const motion = sampleDialogMotion('opening', 0.5, false);
  const dlg0 = computeDialogLayout('tall', 0, true);
  const geo = dialogFrameGeometry(dlg0.plate, motion.scale);

  it('drawShopCat 坐标 / 宽高随面板中心同比缩放', () => {
    expect(motion.scale).not.toBe(1);
    allowOnly([SHOP_CAT_TEXTURES.style2Sunbathe]);
    const box = { x: 100, y: 200, w: 120, h: 120 };
    const cmds = renderFrame((b) => {
      expect(drawShopCat(b, box, cat(), 0, true, geo)).toBe(true);
    });
    const blit = blitsOf(cmds)[0]!;
    const cxDesign = box.x + box.w / 2;
    expect(blit.x).toBeCloseTo(geo.cx + (cxDesign - geo.cx) * motion.scale - (box.w * motion.scale) / 2, 4);
    expect(blit.y).toBeCloseTo(geo.cy + (box.y - geo.cy) * motion.scale, 4);
    expect(blit.w).toBeCloseTo(box.w * motion.scale, 4);
    expect(blit.h).toBeCloseTo(box.h * motion.scale, 4);
    expect(blit.x).toBeCloseTo(frameX(geo, cxDesign) - frameLen(geo, box.w) / 2, 6);
    expect(blit.y).toBeCloseTo(frameY(geo, box.y), 6);
  });

  it('每日备料单卡与印章卡文本坐标 / 字号随补间缩放（frameX/Y/Font）', () => {
    const layout = metaLayout('signin', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, 'daily-prep', true);
    const steadyPrep = renderFrame((b) =>
      drawSigninPage(b, metaData({ overlay: 'signin', signinTab: 'daily-prep', dailyPrep: prep(), reduceMotion: false }), DEFAULT_PALETTE, layout),
    );
    const scaledPrep = renderFrame((b) =>
      drawSigninPage(
        b,
        metaData({
          overlay: 'signin',
          signinTab: 'daily-prep',
          dailyPrep: prep(),
          modalState: 'opening',
          modalProgress: 0.5,
          reduceMotion: false,
        }),
        DEFAULT_PALETTE,
        layout,
      ),
    );
    const prep0 = findText(steadyPrep, '周宝箱')!;
    const prep1 = findText(scaledPrep, '周宝箱')!;
    expect(prep0).toBeDefined();
    expect(prep1).toBeDefined();
    expect(prep1.x).toBeCloseTo(frameX(geo, prep0.x), 4);
    expect(prep1.y).toBeCloseTo(frameY(geo, prep0.y), 4);
    expect(prep0.x).toBeCloseTo(geo.cx + (prep1.x - geo.cx) / motion.scale, 4);
    expect(prep1.font).toBe(frameFont(geo, prep0.font ?? UI_FONT.labelBold));

    const stampsLayout = metaLayout('gallery', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, 'stamps', 0, 16);
    const steadyStamps = renderFrame((b) =>
      drawGalleryPage(b, metaData({ overlay: 'gallery', galleryTab: 'stamps', stamps: stamps(), reduceMotion: false }), DEFAULT_PALETTE, stampsLayout),
    );
    const scaledStamps = renderFrame((b) =>
      drawGalleryPage(
        b,
        metaData({
          overlay: 'gallery',
          galleryTab: 'stamps',
          stamps: stamps(),
          modalState: 'opening',
          modalProgress: 0.5,
          reduceMotion: false,
        }),
        DEFAULT_PALETTE,
        stampsLayout,
      ),
    );
    const card0 = findText(steadyStamps, '印章1')!;
    const card1 = findText(scaledStamps, '印章1')!;
    expect(card0).toBeDefined();
    expect(card1).toBeDefined();
    expect(card1.x).toBeCloseTo(frameX(geo, card0.x), 4);
    expect(card1.y).toBeCloseTo(frameY(geo, card0.y), 4);
    expect(card0.x).toBeCloseTo(geo.cx + (card1.x - geo.cx) / motion.scale, 4);
    expect(card1.font).toBe(frameFont(geo, card0.font ?? UI_FONT.labelBold));

    // reduceMotion ⇒ 缩放恒为 1（只淡变不缩放）
    expect(sampleDialogMotion('opening', 0.5, true).scale).toBe(1);
  });
});

// ───────────────────────────────────────────── 6. 静态门与资产

describe('[WXG-T-1334] 零裸 hex、调用面与 6 键资产文件存在性', () => {
  it('8 个视图源码去注释后零裸 hex 字面', () => {
    const files = [
      'view/meta-types.ts',
      'view/wood-controls.ts',
      'view/meta-menu.ts',
      'view/poster-view.ts',
      'view/signin-content.ts',
      'view/gallery-view.ts',
      'view/meta-layout.ts',
      'view/meta-view.ts',
    ];
    for (const rel of files) {
      const code = stripComments(readFileSync(resolve(SRC_ROOT, rel), 'utf8'));
      const hexes = code.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
      expect(hexes, `${rel} 不得出现裸 hex`).toEqual([]);
    }
  });

  it('drawShopCat 调用面仅限 4 场景视图 + 原语定义（对局 / 其他视图 0 节点）', () => {
    const callers = new Set<string>();
    for (const full of walkTs(SRC_ROOT)) {
      const code = stripComments(readFileSync(full, 'utf8'));
      if (/\bdrawShopCat\s*\(/.test(code)) {
        callers.add(full.slice(SRC_ROOT.length + 1).split('\\').join('/'));
      }
    }
    expect([...callers].sort()).toEqual([
      'view/gallery-view.ts',
      'view/meta-menu.ts',
      'view/poster-view.ts',
      'view/signin-content.ts',
      'view/wood-controls.ts',
    ]);
  });

  it('6 键与宿主 BITMAP_ASSETS / 投放 PNG 逐条匹配', () => {
    const carrier = readFileSync(
      resolve(BEADS_ROOT, 'cocos/assets/scripts/host/beads-blit-carrier.ts'),
      'utf8',
    );
    const entries = new Map<string, string>();
    for (const m of carrier.matchAll(/\[SHOP_CAT_TEXTURES\.(\w+)\]:\s*\{\s*path:\s*'([^']+)'/g)) {
      entries.set(m[1]!, m[2]!);
    }
    const keys = Object.keys(SHOP_CAT_TEXTURES);
    expect(entries.size).toBe(6);
    const paths = new Set<string>();
    for (const key of keys) {
      const rel = entries.get(key);
      expect(rel, `${key} 未在 BITMAP_ASSETS 登记`).toBeDefined();
      expect(paths.has(rel!), `路径重复 ${rel}`).toBe(false);
      paths.add(rel!);
      const png = resolve(BEADS_ROOT, 'design/art/final/assets', `${rel!}.png`);
      expect(existsSync(png), `缺投放件 ${png}`).toBe(true);
    }
    expect(paths.size).toBe(6);
  });
});
