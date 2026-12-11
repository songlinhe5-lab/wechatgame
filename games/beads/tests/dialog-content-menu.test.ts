/**
 * `[WXG-T-1246]` 对话框中间内容区重设计 · 包 1（菜单侧 6 弹窗）定向回归（spec `beads-dialog-content-menu §6`）。
 *
 * 判据只钉工程可证面：
 * - **Scenario 1**：`DIALOG_CONTENT_TEXTURES` 5 键 ↔ `cocos/assets/textures/detail/` 投放件与
 *   `design/art/final/assets/detail/` 母版一一对应（宿主注册一致性由 `pnpm run check:assets` 机械守）；
 * - **Scenario 2**：4 枚装饰图 `menuBitmapReady` 真/假**双腿**（真 = 预期 `blit`；假 = 零该 blit +
 *   程序化降级腿在册）；M11a/b 零残留白纸 `palette.panel` 填充；
 * - **K-186 缩放**：补间帧（`progress = 0.5`）全部内容子件满足 `a = c + (b − c)·s` 且不越 `content` 盒；
 * - **Scenario 3**：外壳零改动（`DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` 数值与冻结态钉死）。
 * 金样 13/13 零漂移由 `tests/ui-golden.test.ts` 全量守（本包 6 弹窗均不在 11 态内）。
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, NullAssetProvider, NullAudioBackend,
  RenderModelBuilder, Viewport, createRng, type DrawCommand, type EventMap, type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { DESIGN_H, DESIGN_W, UI_CONTAINER, WALL_ROWS } from '../src/config/tuning.js';
import { DIALOG_BUTTON_ROW, DIALOG_CONTENT_TEXTURES, DIALOG_PRESETS } from '../src/config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { drawRankPanel } from '../src/view/rank-view.js';
import type { RankPanelView } from '../src/systems/rank-panel.js';
import { computeDialogLayout, dialogFrameGeometry, sampleDialogMotion } from '../src/view/dialog-template.js';
import { frameFont, frameLen, frameX, frameY } from '../src/view/modal-frame.js';

const SAVE = 'test.dialog-content-menu.save';
const META = 'test.dialog-content-menu.meta';
const NOW = 1796524800000;
const KEYS = levelIdentityKeys(LEVELS);

type SaveOverrides = Partial<ReturnType<typeof defaultBeadsSave>>;
type MetaOverrides = Partial<ReturnType<typeof defaultBeadsMeta>>;

// ── [WXG-T-1246] 期望降级腿色（与视图侧模块级预派生同式；⛔ 断言写死推导结果防静默漂移）。
const EMPTY_CELL_TEXT = `rgba(230,207,168,0.65)`;
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;

function rig(metaOverrides: MetaOverrides = {}, saveOverrides: SaveOverrides = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const events = new EventBus<EventMap>();
  const input = new InputManager();
  const services: GameServices = {
    events, input, storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('dialog-content-menu-test'), viewport: new Viewport(750, 1334),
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
  return { shell };
}

/** 展厅夹具：第 1/2 关已通关（3★ + 2★），第 3 格起未收藏（与 `gallery.test.ts` Scenario 3 同款）。 */
function galleryStars(): SaveOverrides {
  const stars = new Array(LEVELS.length).fill(0);
  stars[0] = 3;
  stars[1] = 2;
  return { starsByUid: Object.fromEntries(KEYS.map((k, i) => [k, stars[i]])) };
}

type Box = { x: number; y: number; w: number; h: number };
const centerOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

function pointFor(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number) {
  const b = metaLayout(overlay, WALL_ROWS, shell.menuAnchors).buttons.find(
    (v) => v.id === id && (slot === undefined || v.slot === slot),
  )!;
  return centerOf(b.box);
}

/** 推进 Q 弹至稳态后取全量指令流（同 `gallery.test.ts` / `dialog-center.test.ts` 判例）。 */
function frame(shell: BeadsShell): readonly DrawCommand[] {
  shell.update(0.25);
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands;
}

const blits = (cmds: readonly DrawCommand[], id: string) => cmds.filter(
  (c): c is Extract<DrawCommand, { kind: 'blit' }> => c.kind === 'blit' && c.textureId === id,
);
const rects = (cmds: readonly DrawCommand[]) => cmds.filter(
  (c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect',
);
const circles = (cmds: readonly DrawCommand[]) => cmds.filter(
  (c): c is Extract<DrawCommand, { kind: 'circle' }> => c.kind === 'circle',
);
const texts = (cmds: readonly DrawCommand[]) => cmds.filter(
  (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text',
);

afterEach(() => setMenuBitmapResolver(undefined));

// ────────────────────────────────────────────── Scenario 1 · 纹理与资产门禁一致性

describe('WXG-T-1246 Scenario 1 —— 纹理表与投放件/母版一一对应', () => {
  const CASES: readonly { key: keyof typeof DIALOG_CONTENT_TEXTURES; file: string }[] = [
    { key: 'memorialSeal', file: 'ui_memorial_seal' },
    { key: 'dailyPouch', file: 'ui_daily_pouch' },
    { key: 'staminaHeartEmpty', file: 'ui_stamina_heart_empty' },
    { key: 'rankEmptyCat', file: 'ui_rank_empty_cat' },
    { key: 'adIcon', file: 'ui_icon_ad' },
  ];
  it('5 键 id = `bitmap__ui_<file>` 且 cocos 投放件与 @2x 母版均在库（孤儿/断链 0）', () => {
    expect(Object.keys(DIALOG_CONTENT_TEXTURES).sort()).toEqual(
      CASES.map((c) => c.key).sort(),
    );
    for (const { key, file } of CASES) {
      expect(DIALOG_CONTENT_TEXTURES[key], key).toBe(`bitmap__${file}`);
      expect(
        existsSync(fileURLToPath(new URL(`../cocos/assets/textures/detail/${file}.png`, import.meta.url))),
        `cocos 投放件缺失：${file}.png`,
      ).toBe(true);
      expect(
        existsSync(fileURLToPath(new URL(`../design/art/final/assets/detail/${file}@2x.png`, import.meta.url))),
        `design 母版缺失：${file}@2x.png`,
      ).toBe(true);
    }
  });
});

// ────────────────────────────────────────────── Scenario 2 · 双腿渲染与无白板回归

describe('WXG-T-1246 Scenario 2 —— 装饰图双腿渲染与 M11 无白板', () => {
  it('M08 展厅：章名行 goldAccent + 未藏格暗胡桃凹槽（假腿）+ 已藏格暖亚麻展陈内衬（真腿）', () => {
    const r = rig({}, galleryStars());
    const p = pointFor(r.shell, 'none', 'open-gallery');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    // 假腿：零装饰 blit；章名行高对比色 + 未收藏奶油字 + 凹槽底在册。
    setMenuBitmapResolver(() => false);
    let cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.memorialSeal)).toHaveLength(0);
    const arcLine = texts(cmds).find((t) => t.fill === GOLD_ACCENT && t.text.includes('/'));
    expect(arcLine, '章名行改 goldAccent').toBeDefined();
    expect(texts(cmds).some((t) => t.text === '未收藏' && t.fill === EMPTY_CELL_TEXT)).toBe(true);
    expect(rects(cmds).some((c) => c.fill === WALNUT_INSET)).toBe(true);
    // 真腿：已收藏格展陈内衬（linenBg）+ 暖金星行在册。
    setMenuBitmapResolver(() => true);
    cmds = frame(r.shell);
    expect(rects(cmds).some((c) => c.fill === WOOD_CONTROL_INK.linenBg)).toBe(true);
    expect(texts(cmds).some((t) => t.fill === GOLD_ACCENT && t.text === '★★★')).toBe(true);
    r.shell.dispose();
  });

  it('M09 纪念卡：真腿 = 右下火漆章 blit 恰 1；假腿 = 零 blit + 程序化双环圆章', () => {
    const r = rig({}, galleryStars());
    expect(r.shell.tapMeta(pointFor(r.shell, 'none', 'open-gallery').x, pointFor(r.shell, 'none', 'open-gallery').y)).toBe(true);
    expect(r.shell.tapMeta(pointFor(r.shell, 'gallery', 'gallery-pick', 0).x, pointFor(r.shell, 'gallery', 'gallery-pick', 0).y)).toBe(true);
    expect(r.shell.overlay).toBe('gallery-card');
    setMenuBitmapResolver(() => true);
    let cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.memorialSeal)).toHaveLength(1);
    setMenuBitmapResolver(() => false);
    cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.memorialSeal)).toHaveLength(0);
    // 缺图腿：暖金外环（α0.9）+ 深红芯（α0.85）两枚圆在册。
    expect(circles(cmds).some((c) => c.fill === `rgba(255,214,90,0.9)`)).toBe(true);
    expect(circles(cmds).some((c) => c.fill === `rgba(255,124,107,0.85)`)).toBe(true);
    r.shell.dispose();
  });

  it('M10 每日挑战：第 3/7 天里程碑豆袋真腿 blit 恰 2；假腿 = 暖金小圆点降级', () => {
    const r = rig();
    const p = pointFor(r.shell, 'none', 'open-daily');
    expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
    expect(r.shell.overlay).toBe('daily');
    setMenuBitmapResolver(() => true);
    let cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.dailyPouch)).toHaveLength(2);
    setMenuBitmapResolver(() => false);
    cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.dailyPouch)).toHaveLength(0);
    expect(circles(cmds).filter((c) => c.fill === GOLD_ACCENT)).toHaveLength(2);
    r.shell.dispose();
  });

  it('M06 体力不足：真腿 = 心徽 + 底钮前置广告标（文案去 ▶）；假腿 = 兼容文案 ▶ 零图标', () => {
    const r = rig({ staminaCur: 0 });
    const cell = metaLayout('levels', WALL_ROWS).buttons.filter((b) => b.id === 'pick-level')[0]!;
    expect(r.shell.tapMeta(pointFor(r.shell, 'none', 'open-levels').x, pointFor(r.shell, 'none', 'open-levels').y)).toBe(true);
    expect(r.shell.tapMeta(cell.box.x + cell.box.w / 2, cell.box.y + cell.box.h / 2)).toBe(true);
    const start = metaLayout('level-detail').buttons.find((b) => b.id === 'start-detail')!;
    expect(r.shell.tapMeta(start.box.x + start.box.w / 2, start.box.y + start.box.h / 2)).toBe(true);
    expect(r.shell.overlay).toBe('stamina-empty');
    setMenuBitmapResolver(() => true);
    let cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.staminaHeartEmpty)).toHaveLength(1);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon)).toHaveLength(1);
    expect(texts(cmds).some((t) => t.text === `领 5 体力`)).toBe(true);
    expect(texts(cmds).some((t) => t.text.startsWith('▶'))).toBe(false);
    setMenuBitmapResolver(() => false);
    cmds = frame(r.shell);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.staminaHeartEmpty)).toHaveLength(0);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon)).toHaveLength(0);
    expect(texts(cmds).some((t) => t.text === `▶ 领 5 体力`)).toBe(true);
    r.shell.dispose();
  });

  it('M11a/b 好友榜：双态零残留 `palette.panel` 白纸填充；空态卡真腿 = 三花猫 blit、假腿 = 爪印徽', () => {
    const r = rig();
    const entry = metaLayout('none', WALL_ROWS, r.shell.menuAnchors).buttons.find((b) => b.id === 'open-rank')!;
    expect(r.shell.tapMeta(entry.box.x + entry.box.w / 2, entry.box.y + entry.box.h / 2)).toBe(true);
    r.shell.update(0.25);
    // 圈定 `rank` 容器（底页菜单仍有纸元件 ⇒ 全帧断言过宽）。
    const rankFrame = (): readonly DrawCommand[] => {
      const cmds = frame(r.shell);
      const begin = cmds.findIndex((c) => c.kind === 'container' && c.id === 'rank');
      const end = cmds.findIndex((c, i) => i > begin && c.kind === 'containerEnd');
      return cmds.slice(begin, end);
    };
    setMenuBitmapResolver(() => true);
    let cmds = rankFrame();
    // 旧空态卡签名 = `panel` 底 + `radiusCard` 圆角（外壳纸面板缺图腿 = `radiusPanel`，不冲突）。
    const paperCard = (cs: readonly DrawCommand[]) => rects(cs).some(
      (c) => c.fill === DEFAULT_PALETTE.panel && c.radius === UI_CONTAINER.radiusCard,
    );
    expect(paperCard(cmds)).toBe(false);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.rankEmptyCat)).toHaveLength(1);
    setMenuBitmapResolver(() => false);
    cmds = rankFrame();
    expect(paperCard(cmds)).toBe(false);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.rankEmptyCat)).toHaveLength(0);
    expect(circles(cmds).filter((c) => c.fill === WALNUT_INSET).length).toBeGreaterThan(0);
    r.shell.dispose();
  });

  it('M11 双 Tab（直接绘腿）：激活档暖琥珀木质 Tab、未选档暗胡桃凹槽，热区零改动', () => {
    const base: RankPanelView = {
      visible: true, progress: 1, modalState: 'open', interactive: true,
      state: 'loading', count: 0, board: 'settle-total', settings: false,
      canvas: false, tabs: true,
    };
    const draw = (view: RankPanelView): readonly DrawCommand[] => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawRankPanel(b, DEFAULT_PALETTE, view);
      return b.end().commands;
    };
    setMenuBitmapResolver(() => false);
    const cmds = draw(base);
    expect(rects(cmds).some((c) => c.fill === AMBER_TAB_TOP)).toBe(true);
    expect(rects(cmds).some((c) => c.fill === WALNUT_INSET)).toBe(true);
    // 切到 daily 榜：激活档跟随 board，热区表（`rankPanelLayout`）零改动的断言归 `rank-panel.test.ts`。
    const flipped = draw({ ...base, board: 'daily' });
    expect(rects(flipped).some((c) => c.fill === AMBER_TAB_TOP)).toBe(true);
  });
});

// ────────────────────────────────────────────── K-186 · 补间缩放不越界

describe('WXG-T-1246 K-186 —— 好友榜补间帧全部子件同轴缩放且不越 content 盒', () => {
  it('progress = 0.5 时 blit/rect/text 坐标满足 a = c + (b − c)·s 且落回缩放后 content 盒', () => {
    const base: RankPanelView = {
      visible: true, progress: 1, modalState: 'open', interactive: true,
      state: 'loading', count: 0, board: 'settle-total', settings: false,
      canvas: false, tabs: true,
    };
    const draw = (view: RankPanelView): readonly DrawCommand[] => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawRankPanel(b, DEFAULT_PALETTE, view);
      return b.end().commands;
    };
    setMenuBitmapResolver(() => false);
    const idle = draw(base);
    const s = sampleDialogMotion('opening', 0.5, false).scale;
    const geo = dialogFrameGeometry(computeDialogLayout('tall', 0, true).plate, s);
    const anim = draw({ ...base, modalState: 'opening', progress: 0.5 });
    expect(anim.length).toBe(idle.length);
    const tol = 16 * Math.abs(1 - s) + 1e-9;
    const near = (got: number, want: number, label: string) =>
      expect(Math.abs(got - want), label).toBeLessThanOrEqual(tol);
    const content = computeDialogLayout('tall', 0, true).content;
    const contentW = frameLen(geo, content.w);
    const contentH = frameLen(geo, content.h);
    // 牌级底板 / 投影命令（覆盖整个 content 盒者）不参与「不越 content 盒」断言。
    const isPlateLevel = (w: number, h: number) => w >= contentW * 0.95 && h >= contentH * 0.95;
    const inBox = (x: number, y: number, w: number, h: number) =>
      x >= geo.x - tol && y >= geo.y - tol && x + w <= geo.x + geo.w + tol && y + h <= geo.y + geo.h + tol;
    for (let i = 0; i < idle.length; i += 1) {
      const a = anim[i]!;
      const b = idle[i]!;
      expect(a.kind).toBe(b.kind);
      if (a.kind === 'rect' || a.kind === 'blit') {
        const label = `cmd#${i} ${a.kind} fill=${(a as { fill?: string }).fill ?? ''}`;
        near(a.x, frameX(geo, (b as typeof a).x), `${label} .x`);
        near(a.y, frameY(geo, (b as typeof a).y), `${label} .y`);
        near(a.w, frameLen(geo, (b as typeof a).w), `${label} .w`);
        near(a.h, frameLen(geo, (b as typeof a).h), `${label} .h`);
        if (!isPlateLevel(a.w, a.h)) {
          expect(inBox(a.x, a.y, a.w, a.h), `${label} 越牌框`).toBe(true);
        }
      } else if (a.kind === 'text') {
        const tlabel = `cmd#${i} text`;
        near(a.x, frameX(geo, (b as typeof a).x), `${tlabel} .x`);
        near(a.y, frameY(geo, (b as typeof a).y), `${tlabel} .y`);
        expect(a.font).toBe(frameFont(geo, (b as typeof a).font ?? ''));
      }
    }
  });
});

// ────────────────────────────────────────────── Scenario 3 · 外壳零改动

describe('WXG-T-1246 Scenario 3 —— 通用外壳零改动', () => {
  it('DIALOG_PRESETS / DIALOG_BUTTON_ROW 保持冻结且数值与 spec §3.1 一致（零 diff）', () => {
    expect(Object.isFrozen(DIALOG_PRESETS)).toBe(true);
    expect(Object.isFrozen(DIALOG_BUTTON_ROW)).toBe(true);
    expect(DIALOG_PRESETS.tall.w).toBe(581);
    expect(DIALOG_PRESETS.tall.h).toBe(1044);
    expect(DIALOG_PRESETS.tall.contentSideInset).toBe(36);
    expect(DIALOG_PRESETS.medium.contentTopInset).toBe(140);
    expect(DIALOG_BUTTON_ROW.btnH).toBe(76);
    expect(DIALOG_BUTTON_ROW.two.w).toBe(216);
    expect(DIALOG_BUTTON_ROW.two.gap).toBe(24);
    expect(DIALOG_BUTTON_ROW.three.w).toBe(146);
  });
});
