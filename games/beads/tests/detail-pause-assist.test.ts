/**
 * `[WXG-T-1248]` M01 关卡详情星位对齐 + P01 暂停方案 A + 保星托管闭环定向回归
 * （spec `production/specs/beads-detail-pause-assist/` §6 Scenarios 1–3）。
 *
 * 纪律：
 * - **K-089 反假绿**：保星正腿配「无 `starGuarantee` 普通节拍」阴性对照（同局面必掉星）；
 * - **K-245 逐检查点**：断言前重取 `game.snapshot` / `shell.meta` 现值；
 * - 广告替身：Node 广播腿 `MockRewardedAdProvider.settle`（生产同分派，与 `positive-iaa` 同判例）；
 * - 几何只钉工程可证面（blit 命令 / 布局单源），语义判据不与既有专项重复
 *   （星账/命中住 `meta-level-detail`，珠面轮廓住 `level-detail-showcase`）。
 */

import { afterEach, describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  MockRewardedAdProvider,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  createRng,
  polygonVertices,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsHarness, placeColor, simpleTestLevel, type Harness } from './helpers.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { MetaState } from '../src/game/meta-state.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import {
  defaultBeadsMeta,
  META_SAVE_VERSION,
  normalizeBeadsMeta,
  type BeadsMeta,
} from '../src/game/meta-save-schema.js';
import { BotDriver } from '../src/bot/driver.js';
import { LEVELS } from '../src/config/levels.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { computeDialogLayout } from '../src/config/tuning/dialog.js';
import { pauseAssistSubLabel } from '../src/view/view-model.js';
import { metaLayout, setMenuBitmapResolver } from '../src/view/meta-view.js';
import { levelDetailBand } from '../src/view/meta-layout.js';
import { estimateLabelWidth } from '../src/view/wood-controls.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { LEVEL_DETAIL_TIPS } from '../src/config/detail-tips.js';
import { renderPlayFrame } from '../src/ui/play-binding.js';
import { BEADS_AD_PLACEMENTS } from '../src/config/ad-placements.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { DIALOG_CONTENT_TEXTURES } from '../src/config/tuning/dialog.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import {
  AD_UNAVAILABLE_HINT,
  ASSIST_AD_DAILY_LIMIT,
  ASSIST_AD_EXHAUSTED_HINT,
  DESIGN_H,
  DESIGN_W,
  GEAR_HIT_SIZE,
  HUD_BAND,
  LEVEL_DETAIL_CONTENT_BAND,
  LEVEL_DETAIL_GEO,
  LEVEL_DETAIL_TEXTURES,
  PAUSE_BTN,
  tierSecondsFor,
} from '../src/config/tuning.js';
import type { BeadsLevelRaw } from '../src/config/levels.js';

const DAY_MS = 25 * 60 * 60 * 1000; // > 24h ⇒ 必跨本地日（positive-iaa 同判例）
const START = 1_700_000_000_000;

// ══════════════════════════ Scenario 1 · M01 详情星行几何门（spec §6-1）

const DETAIL_META_KEY = 'test.detail-pause.meta';
const DETAIL_PLAY_KEY = 'test.detail-pause.play';

interface DetailRig {
  readonly shell: BeadsShell;
}

function detailRig(): DetailRig {
  const now = START;
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const storage = platform.createStorage();
  storage.set(DETAIL_PLAY_KEY, JSON.stringify({ ...defaultBeadsSave(), maxUnlockedLevel: 9 }));
  storage.set(DETAIL_META_KEY, JSON.stringify({ ...defaultBeadsMeta() }));
  const events = new EventBus<EventMap>();
  const services: GameServices = {
    events,
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('detail-pause-seed'),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const shell = createBeadsShell({ clock: () => now, metaKey: DETAIL_META_KEY, play: { saveKey: DETAIL_PLAY_KEY } });
  shell.init(services);
  return { shell };
}

const detailBtn = (overlay: 'levels' | 'level-detail' | 'none', id: string, slot?: number): { box: { x: number; y: number; w: number; h: number } } =>
  metaLayout(overlay).buttons.find(
    (b) => b.id === id && (slot === undefined || b.slot === slot),
  ) as unknown as { box: { x: number; y: number; w: number; h: number } };

const detailCenter = (b: { box: { x: number; y: number; w: number; h: number } }): [number, number] => [
  b.box.x + b.box.w / 2,
  b.box.y + b.box.h / 2,
];

/** 主菜单 → 选关页 → 第 slot 格详情弹窗（并等淡入稳态）。 */
function openDetailAt(shell: BeadsShell, slot: number): void {
  const [lx, ly] = detailCenter(detailBtn('none', 'open-levels'));
  expect(shell.tapMeta(lx, ly), 'Boss 图位 = 选关入口').toBe(true);
  expect(shell.overlay).toBe('levels');
  const [px, py] = detailCenter(detailBtn('levels', 'pick-level', slot));
  expect(shell.tapMeta(px, py), '点格 → 开关卡详情').toBe(true);
  expect(shell.overlay).toBe('level-detail');
  for (let i = 0; i < 40; i += 1) shell.update(1 / 60); // 等淡入到 1（否则整层 alpha=0）
}

/** 走真渲染链拿一帧（命令坐标 = 设计空间：750×1334 下模版 scale=1，逐格锁定判例同前提）。 */
function frameOf(shell: BeadsShell) {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands as unknown as {
    kind: string;
    text?: string;
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    textureId?: string;
    fill?: string;
    alpha?: number;
  }[];
}

describe('Scenario 1 · M01 详情三星等大下移居中（spec §6-1）', () => {
  afterEach(() => setMenuBitmapResolver());

  it('位图腿：三枚星 blit 恒 58×60 等大、合宽水平中心 = band.cx、星底距难度行顶 ≥ 8', () => {
    setMenuBitmapResolver(
      (id) => id === LEVEL_DETAIL_TEXTURES.starEmpty || id === LEVEL_DETAIL_TEXTURES.starFilled,
    );
    const r = detailRig();
    openDetailAt(r.shell, 3); // 零得星 ⇒ 三枚空心（与 meta-level-detail 位图腿同档）

    const band = levelDetailBand();
    const stars = frameOf(r.shell).filter(
      (c) => c.kind === 'blit'
        && (c.textureId === LEVEL_DETAIL_TEXTURES.starEmpty || c.textureId === LEVEL_DETAIL_TEXTURES.starFilled),
    );
    expect(stars, '零得星 ⇒ 三枚空心星 blit').toHaveLength(3);
    const starW = LEVEL_DETAIL_GEO.stars.size;
    const starH = LEVEL_DETAIL_GEO.stars.h;
    expect(starW, '`[WXG-T-1344]` 放大突出后的星宽（58）').toBe(58);
    expect(starH, '星高（两枚 PNG 实测同尺寸 116×120 ⇒ 等比 58×60）').toBe(60);
    const ys = new Set(stars.map((s) => s.y));
    expect(ys.size, '三星同底线上下对齐').toBe(1);
    for (const s of stars) {
      expect(s.w, '逐枚等宽 58').toBe(58);
      expect(s.h, '逐枚等高 60').toBe(60);
      expect(s.y, '星 blit 底缘 = band.starsTop − 60').toBe(band.starsTop - starH);
    }
    // 合宽水平中心（3×58 + 2×gap12 = 198）：首枚左缘 + 合宽/2 = 内容轴。
    const xs = stars.map((s) => s.x!).sort((a, b) => a - b);
    const totalW = 3 * starW + 2 * LEVEL_DETAIL_GEO.stars.gap;
    expect(xs[2]! + starW - xs[0]!, '合宽 = 3×58+2×12').toBe(totalW);
    expect((xs[0]! + xs[2]! + starW) / 2, '合宽水平中心 = band.cx').toBeCloseTo(band.cx, 6);
    // 与第二行难度净空：星底缘严格高于难度行顶 ≥ 8（y-up；420 vs 396+14=410 ⇒ 10）。
    expect(stars[0]!.y! - (band.infoCy + 14), '星底 − 难度行顶 ≥ 8').toBeGreaterThanOrEqual(8);
    // 珠面底缘 = band.trayY 单源自证（完整轮廓判据住 level-detail-showcase §3/§4）。
    expect(band.trayY, '珠面台面 = 橱窗底缘 + thumbRise（tuning 单源）').toBe(
      band.showcaseY + LEVEL_DETAIL_CONTENT_BAND.thumbRise,
    );
  });

  it('信息行横向越框门：逐关实测难度行 / 第三行 / 全部教学提示外缘 ≤ 玻璃内腔半宽 − 16（单列居中）', () => {
    // 预算真源 = 橱窗位图 469 宽的**玻璃内腔 ≈422**（半宽 211 = 珠面上限 360 + 左右各 31，
    // 见 `level-detail.ts::thumbFit` 注的 `ui_detail_showcase@2x` 实扫），⛔ 不是 581 木牌档。
    const CAVITY_HALF = Math.round(LEVEL_DETAIL_GEO.showcase.w * (422 / 469) / 2);
    const MARGIN = 16;
    const half = (t: string, font: string) => estimateLabelWidth(t, font) / 2;
    let worstDiff = 0;
    let worstThird = 0;
    let worstThirdSample = '';
    let worstTip = 0;
    let worstTipSample = '';
    for (const level of LEVELS) {
      const d = difficultyOf(level);
      const minutes = Math.max(1, Math.round(level.time / 60));
      // 三串与视图逐字同形（`meta-level-detail-page.ts`）：⛔ 改视图文案必同批改本构造串。
      const diffHalf = half(`难度：${d.label}`, UI_FONT.detailDifficulty);
      const third = `${d.c}色·${d.n}豆·约${minutes}分钟`;
      const thirdHalf = half(third, UI_FONT.cell);
      if (diffHalf > worstDiff) worstDiff = diffHalf;
      if (thirdHalf > worstThird) {
        worstThird = thirdHalf;
        worstThirdSample = third;
      }
    }
    for (const tip of LEVEL_DETAIL_TIPS) {
      const w = half(tip, UI_FONT.detailHint);
      if (w > worstTip) {
        worstTip = w;
        worstTipSample = tip;
      }
    }
    expect(worstDiff, `难度行半宽 ≤ ${CAVITY_HALF - MARGIN}（内腔半宽 211 − 净距 16）`).toBeLessThanOrEqual(
      CAVITY_HALF - MARGIN,
    );
    expect(worstThird, `第三行半宽 ≤ ${CAVITY_HALF - MARGIN}（最宽样本 ${worstThirdSample}）`).toBeLessThanOrEqual(
      CAVITY_HALF - MARGIN,
    );
    expect(worstTip, `教学提示半宽 ≤ ${CAVITY_HALF - MARGIN}（最宽样本 ${worstTipSample}）`).toBeLessThanOrEqual(
      CAVITY_HALF - MARGIN,
    );
  });
});

// ══════════════════════════ Scenario 2 · P01 方案 A UI 与动态文案（spec §6-2）

const PAUSE_SAVE_KEY = 'test.detail-pause.pause';

/** 捕帧命令的工程可证面（与 frameOf 同款松类型）。 */
interface FrameCmd {
  kind: string;
  text?: string;
  textureId?: string;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  radius?: number;
  r?: number;
  font?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  alpha?: number;
}

interface PauseFrame {
  texts: string[];
  blits: FrameCmd[];
  rects: FrameCmd[];
}

interface PauseRig {
  readonly h: Harness;
  readonly game: BeadsGame;
  readonly left: { n: number };
  /** 进暂停稳态并捕 play 帧（Q 弹入场推进 0.3s，pause-settings 同口径）。 */
  pauseAndFrame(): PauseFrame;
}

function pauseRig(o: { adsLeft?: number } = {}): PauseRig {
  const h = createBeadsHarness({ noAssemble: true, saveKey: PAUSE_SAVE_KEY });
  const left = { n: o.adsLeft ?? ASSIST_AD_DAILY_LIMIT };
  h.game.setAssistAdHandlers({
    getAdsLeft: () => left.n,
    consumeAd: () => (left.n > 0 ? ((left.n -= 1), true) : false),
  });
  return {
    h,
    game: h.game,
    left,
    pauseAndFrame(): PauseFrame {
      const gear = { x: GEAR_HIT_SIZE / 2, y: (HUD_BAND.yMin + HUD_BAND.yMax) / 2 };
      expect(h.game.tapDesign(gear.x, gear.y), '齿轮 → 暂停').toBe(true);
      expect(h.game.phase).toBe('paused');
      h.advance(0.3); // `[WXG-T-1222]` 模版 Q 弹稳态（progress 0 = 零命令）
      const b = new RenderModelBuilder(750, 1334);
      b.begin();
      renderPlayFrame(h.game, b);
      const all = b.end().commands as unknown as FrameCmd[];
      return {
        texts: all.filter((c) => c.kind === 'text').map((c) => c.text ?? ''),
        blits: all.filter((c) => c.kind === 'blit'),
        rects: all.filter((c) => c.kind === 'rect'),
      };
    },
  };
}

describe('Scenario 2 · P01 方案 A 几何 / 双腿 / 三态文案（spec §6-2）', () => {
  afterEach(() => setMenuBitmapResolver());

  it('布局单源：继续/托管均 456×112、同宽同轴上下对齐（gap 22）且与底双钮行水平居中一致', () => {
    const layout = pausePanelLayout('normal');
    expect(layout.buttons.map((b) => b.id)).toEqual(['resume', 'toggle-assist', 'restart', 'go-menu']);
    const resume = layout.buttons.find((b) => b.id === 'resume')!.rect;
    const assist = layout.buttons.find((b) => b.id === 'toggle-assist')!.rect;
    const restart = layout.buttons.find((b) => b.id === 'restart')!.rect;
    const goMenu = layout.buttons.find((b) => b.id === 'go-menu')!.rect;
    expect(PAUSE_BTN.resume.w, 'PAUSE_BTN 续钮宽').toBe(456);
    expect(PAUSE_BTN.resume.h, 'PAUSE_BTN 续钮高').toBe(112);
    expect(PAUSE_BTN.assist.w).toBe(456);
    expect(PAUSE_BTN.assist.h).toBe(112);
    expect(resume.xMax - resume.xMin, '继续 456').toBe(456);
    expect(resume.yMax - resume.yMin, '继续 112').toBe(112);
    expect(assist.xMax - assist.xMin, '托管 456').toBe(456);
    expect(assist.yMax - assist.yMin, '托管 112').toBe(112);
    // 左右对齐：同宽同 x（上下堆叠）；resume 在托管上方，缝 = 22。
    expect(assist.xMin).toBe(resume.xMin);
    expect(resume.yMin - assist.yMax).toBe(22);
    // 与底双钮（216×76 左右并排行）水平居中同轴：上双钮轴 = 底双钮**行**中点。
    const cxOf = (r: typeof resume) => (r.xMin + r.xMax) / 2;
    expect(cxOf(resume), '继续钮轴 = 内容轴').toBe(cxOf(assist));
    expect(cxOf(resume), '上双钮轴 = 底双钮行中点').toBe((restart.xMin + goMenu.xMax) / 2);
  });

  it('位图腿：resume/assist 底各一条 456×112 blit + 播放标 36×44 + adIcon 60×60；默认态副文案「今日还有 3 次」', () => {
    const r = pauseRig();
    setMenuBitmapResolver(() => true);
    const f = r.pauseAndFrame();
    const resumeBg = f.blits.filter((c) => c.textureId === DIALOG_CONTENT_TEXTURES.pauseResumeBg);
    const assistBg = f.blits.filter((c) => c.textureId === DIALOG_CONTENT_TEXTURES.pauseAssistBg);
    expect(resumeBg, '继续底恰一条').toHaveLength(1);
    expect(assistBg, '托管底恰一条').toHaveLength(1);
    expect(resumeBg[0]!.w, '继续底 456×112').toBe(456);
    expect(resumeBg[0]!.h).toBe(112);
    expect(assistBg[0]!.w).toBe(456);
    expect(assistBg[0]!.h).toBe(112);
    expect(assistBg[0]!.alpha, '默认态（余 3）不弱化').toBeUndefined();
    const playIcon = f.blits.find((c) => c.textureId === DIALOG_CONTENT_TEXTURES.pausePlayIcon);
    expect(playIcon, '播放标在场').toBeDefined();
    expect(playIcon!.w, '播放标 36×44').toBe(36);
    expect(playIcon!.h).toBe(44);
    const adIcon = f.blits.filter((c) => c.textureId === DIALOG_CONTENT_TEXTURES.adIcon
      && c.w === 60
      && c.x !== undefined && assistBg[0]!.x !== undefined
      && c.x >= assistBg[0]!.x! && c.x < assistBg[0]!.x! + 456);
    expect(adIcon.length, '托管钮内 = 统一 adIcon 60² 恰一条（play 页他处 adIcon 消费不混计）').toBe(1);
    expect(f.texts, '主行恒「托管」').toContain('托管');
    expect(f.texts, '主行「继续」').toContain('继续');
    expect(f.texts, '默认副文案 = 余 3 态').toContain('看广告启动托管，今日还有 3 次');
    expect(f.texts.some((t) => t.includes('保证1星')), '⛔ 旧「保证1星」零残留').toBe(false);
  });

  it('缺图腿：零 3 键 blit、琥珀药丸在场；文案双腿一致（副行随快照）', () => {
    const r = pauseRig(); // 不设 resolver ⇒ 全缺图
    const f = r.pauseAndFrame();
    for (const key of [DIALOG_CONTENT_TEXTURES.pauseResumeBg, DIALOG_CONTENT_TEXTURES.pauseAssistBg, DIALOG_CONTENT_TEXTURES.pausePlayIcon]) {
      expect(f.blits.some((c) => c.textureId === key), `${key} 缺图 ⇒ 不 blit`).toBe(false);
    }
    expect(
      f.rects.some((c) => c.fill === WOOD_CONTROL_INK.amberTabTop),
      '继续钮 = 暖琥珀药丸（渐变首带）',
    ).toBe(true);
    expect(f.texts).toContain('托管');
    expect(f.texts).toContain('看广告启动托管，今日还有 3 次');
    expect(f.texts.some((t) => t.includes('保证1星')), '缺图腿同样零残留').toBe(false);
  });

  it('动态文案三态：余 0 ⇒ 用完文案 + blit α0.55 弱化；托管中 ⇒ 运行中文案', () => {
    // 余 0 腿（快照经 handlers 真源投影）
    const empty = pauseRig({ adsLeft: 0 });
    setMenuBitmapResolver(() => true);
    const fe = empty.pauseAndFrame();
    expect(fe.texts, '余 0 副文案').toContain('今日托管次数已用完');
    const assistBg = fe.blits.find((c) => c.textureId === DIALOG_CONTENT_TEXTURES.pauseAssistBg);
    expect(assistBg!.alpha, '余 0 且未托管 ⇒ blit α0.55').toBeCloseTo(0.55, 6);

    // 托管中腿（免费兼容档置位：未点广告门，仅验文案投影）
    const running = pauseRig();
    running.game.setAssist('bot');
    const fr = running.pauseAndFrame();
    expect(fr.texts, '托管中副文案').toContain('托管运行中 · 点击关闭托管');
    const assistBgR = fr.blits.find((c) => c.textureId === DIALOG_CONTENT_TEXTURES.pauseAssistBg);
    expect(assistBgR!.alpha, '托管中不弱化').toBeUndefined();
  });

  it('pauseAssistSubLabel 纯函数三态单源（主行不受状态污染）', () => {
    expect(pauseAssistSubLabel('off', 3)).toBe('看广告启动托管，今日还有 3 次');
    expect(pauseAssistSubLabel('off', 1)).toBe('看广告启动托管，今日还有 1 次');
    expect(pauseAssistSubLabel('off', 0)).toBe('今日托管次数已用完');
    expect(pauseAssistSubLabel('bot', 0)).toBe('托管运行中 · 点击关闭托管');
    expect(pauseAssistSubLabel('bot', 3)).toBe('托管运行中 · 点击关闭托管');
  });
});

// ══════════════════════════ Scenario 3 · 托管广告 / 每日 3 次 / 保星过关（spec §6-3）

/**
 * 保星夹具关：time=90（长关无 `STAR_TIER_FLOOR` 地板钳制）+ 缺省 tierK ⇒
 * T3 = 90×0.60 = 54s / T2 = 90×0.80 = 72s / 1★ 时钟 = 90s（daily 恒 1★ 档）。
 * ⚠ 短关（time=30）会被地板钳成 T3=22/T2=26，且正常局判星被色清奖秒扰动 —— 本文件已避开。
 */
const GUARANTEE_LEVEL = (): BeadsLevelRaw => simpleTestLevel({ time: 90 });

/** 6×5 全实盘填前 `count` 格（不推进时钟；起跑闸随首次放置开启）。 */
function partialFill(game: BeadsGame, count: number): void {
  let placed = 0;
  for (let row = 0; row < game.grid.rows && placed < count; row++) {
    for (let col = 0; col < game.grid.cols && placed < count; col++) {
      if (!game.grid.isFillable(row, col)) continue;
      if (!placeColor(game, game.grid.requiredColor(row, col), row, col)) {
        throw new Error(`partialFill: rejected at (${row},${col})`);
      }
      placed += 1;
    }
  }
  if (placed !== count) throw new Error(`partialFill: placed ${placed}/${count}`);
}

/**
 * 给托盘喂满全部空格的要求色珠。`BotCommand` 无供珠原语（策略只调 `selectTraySlot` /
 * `tapGridCell`）⇒ 供珠是夹具前置，非策略职责（`bot-driver.test` 错位装配局由 BOOT 布珠同理）。
 */
function feedTrayRemaining(game: BeadsGame): number {
  let fed = 0;
  for (let row = 0; row < game.grid.rows; row++) {
    for (let col = 0; col < game.grid.cols; col++) {
      const cell = game.grid.cell(row, col);
      if (!cell || cell.state !== 'empty' || !game.grid.isFillable(row, col)) continue;
      if (game.giveTrayBead(game.grid.requiredColor(row, col)) < 0) {
        throw new Error(`feedTrayRemaining: tray full at (${row},${col})`);
      }
      fed += 1;
    }
  }
  return fed;
}

const gearPoint = (): { x: number; y: number } => ({
  x: GEAR_HIT_SIZE / 2,
  y: (HUD_BAND.yMin + HUD_BAND.yMax) / 2,
});

/** 暂停面板 `toggle-assist` 格心直点（命中门与绘制同源 `pausePanelLayout`）。 */
function tapToggleAssist(game: BeadsGame): boolean {
  const b = pausePanelLayout('normal').buttons.find((x) => x.id === 'toggle-assist')!;
  return game.tapDesign((b.rect.xMin + b.rect.xMax) / 2, (b.rect.yMin + b.rect.yMax) / 2);
}

const tapGear = (game: BeadsGame): boolean => {
  const p = gearPoint();
  return game.tapDesign(p.x, p.y);
};

/** 手动日限句柄（game 级路由腿；跨日/持久化腿走真 `MetaState`）。 */
function manualHandlers(left: { n: number }) {
  return {
    getAdsLeft: () => left.n,
    consumeAd: () => (left.n > 0 ? ((left.n -= 1), true) : false),
  };
}

describe('Scenario 3 ①/② · 广告门路由：skip 不扣次、耗尽拒拉（game 级，spec §6-3 ①②）', () => {
  it('看广告中途关闭 ⇒ 零扣次、不开托管、暂停面板保留可重试', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [GUARANTEE_LEVEL()],
      saveKey: 'test.detail-pause.skip',
    });
    const left = { n: ASSIST_AD_DAILY_LIMIT };
    h.game.setAssistAdHandlers(manualHandlers(left));
    const ad = h.services.rewardedAd as MockRewardedAdProvider;

    expect(tapGear(h.game), '齿轮 → 暂停').toBe(true);
    expect(h.game.phase).toBe('paused');
    expect(tapToggleAssist(h.game), '托管钮 ⇒ 拉 bot-assist 激励').toBe(true);
    expect(ad.showing, '广播腿真实拉起').toBe(true);
    expect(ad.placement).toBe(BEADS_AD_PLACEMENTS.botAssist);

    ad.settle('skip');
    // K-245：断言前重取
    expect(left.n, '未看完 ⇒ 零扣次').toBe(ASSIST_AD_DAILY_LIMIT);
    expect(h.game.snapshot.assistAdsLeft).toBe(ASSIST_AD_DAILY_LIMIT);
    expect(h.game.assist, '⛔ 不开托管').toBe('off');
    expect(h.game.phase, '暂停面板保留可重试').toBe('paused');

    // 重试成功腿：同格再点 → complete ⇒ 扣次 + 开托管 + 自动回 playing。
    expect(tapToggleAssist(h.game), 'skip 后可重试').toBe(true);
    expect(ad.placement).toBe(BEADS_AD_PLACEMENTS.botAssist);
    ad.settle('complete');
    expect(left.n, '领奖扣次 3→2').toBe(ASSIST_AD_DAILY_LIMIT - 1);
    expect(h.game.assist).toBe('bot');
    expect(h.game.phase, '领奖后自动恢复 playing（暂停面板随 onEnter 收口）').toBe('playing');
    expect(h.game.snapshot.assistAdsLeft).toBe(ASSIST_AD_DAILY_LIMIT - 1);
  });

  it('连用至余 0 ⇒ 第 4 次拒拉广告并轻提示「今日托管次数已用完」', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [GUARANTEE_LEVEL()],
      saveKey: 'test.detail-pause.exhaust',
    });
    const left = { n: 0 }; // 直取耗尽态（扣次链路由 ①/③ 覆盖）
    h.game.setAssistAdHandlers(manualHandlers(left));
    const ad = h.services.rewardedAd as MockRewardedAdProvider;

    expect(tapGear(h.game)).toBe(true);
    expect(tapToggleAssist(h.game), '余 0 点托管 ⇒ 点击被面板消费（拒拉在动作层）').toBe(true);
    expect(ad.showing, '⛔ 不露假广告').toBe(false);
    expect(h.game.powerupHint).toBe(ASSIST_AD_EXHAUSTED_HINT);
    expect(h.game.assist).toBe('off');
    expect(h.game.phase).toBe('paused');
  });
});

// ─────────────────────────── 壳层 rig（真 MetaState 桥 + 保星过关）

const SHELL_META_KEY = 'test.detail-pause.shell.meta';
const SHELL_PLAY_KEY = 'test.detail-pause.shell.play';

interface ShellRig {
  readonly shell: BeadsShell;
  readonly play: BeadsGame;
  readonly ad: MockRewardedAdProvider;
  readonly iaa: { type: string; payload: Record<string, unknown> }[];
  advance(seconds: number, step?: number): void;
}

function shellRig(): ShellRig {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  storage.set(SHELL_META_KEY, JSON.stringify({ ...defaultBeadsMeta() }));
  const events = new EventBus<EventMap>();
  const iaa: ShellRig['iaa'] = [];
  (events as unknown as { on: (t: string, cb: (p: unknown) => void) => () => void }).on('iaa:rewarded', (p) =>
    iaa.push({ type: 'iaa:rewarded', payload: p as Record<string, unknown> }),
  );
  const services: GameServices = {
    events,
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('detail-pause-shell-seed'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info, // isMiniGame=false ⇒ 广播腿（MockRewardedAdProvider）
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const now = { t: START };
  const shell = createBeadsShell({
    clock: () => now.t,
    metaKey: SHELL_META_KEY,
    play: { saveKey: SHELL_PLAY_KEY, levels: [GUARANTEE_LEVEL()], armClockOnStart: true, noBootAssembly: true },
  });
  shell.init(services);
  return {
    shell,
    play: shell.play,
    ad: services.rewardedAd as MockRewardedAdProvider,
    iaa,
    advance(seconds: number, step = 1 / 60): void {
      const n = Math.max(1, Math.round(seconds / step));
      for (let i = 0; i < n; i++) shell.update(step);
    },
  };
}

describe('Scenario 3 ②/④ · 壳层端到端：真 MetaState 扣次 + 保星 3★ 过关（spec §6-3 ②④）', () => {
  it('余 3 时看完整广告 ⇒ meta 3→2 + 托管激活 + 自动回 playing；3★ 窗口内加速稳拿 3★', () => {
    const r = shellRig();
    expect(r.shell.meta!.assistAdsLeft, '真 MetaState 余 3').toBe(ASSIST_AD_DAILY_LIMIT);
    expect(r.shell.startGame(), '入局').toBe(true);
    expect(r.play.phase).toBe('playing');

    partialFill(r.play, 20); // 留 10 空（estCmds = 10×2+8 = 28）
    expect(feedTrayRemaining(r.play), '托盘喂剩余 10 珠（供珠 = 夹具前置）').toBe(10);
    const t3 = tierSecondsFor(90, 3); // 54s（time=90 长关无地板钳制）
    r.advance(t3 - 8); // elapsed ≈ 46s，距 3★ 截止线仅 8s（spec §6-3 ④ 字面情境）
    expect(r.play.elapsedPlayingMs / 1000, 'elapsed 锚 T3−8').toBeCloseTo(t3 - 8, 1);

    expect(tapGear(r.play)).toBe(true);
    expect(r.play.phase).toBe('paused');
    expect(tapToggleAssist(r.play)).toBe(true);
    expect(r.ad.showing).toBe(true);
    expect(r.ad.placement).toBe(BEADS_AD_PLACEMENTS.botAssist);
    r.ad.settle('complete');

    // K-245：断言前重取
    expect(r.shell.meta!.assistAdsLeft, 'meta 真源扣次 3→2').toBe(ASSIST_AD_DAILY_LIMIT - 1);
    expect(r.play.assistAdsLeft, '快照句柄同源').toBe(ASSIST_AD_DAILY_LIMIT - 1);
    expect(r.play.assist).toBe('bot');
    expect(r.play.phase, '自动恢复 playing').toBe('playing');
    expect(r.iaa.some((e) => e.type === 'iaa:rewarded' && e.payload.placement === BEADS_AD_PLACEMENTS.botAssist)).toBe(true);

    // 保星循环：壳层内部 driver（starGuarantee: true）动态压缩步间。
    let guard = 0;
    while (r.play.phase === 'playing' && guard++ < 4000) r.advance(1 / 60);
    expect(r.play.phase, '8s 窗口内通关').toBe('level-clear');
    expect(r.play.lastStars, '3★ 截止线前完成 ⇒ 真实 3★').toBe(3);
    expect(r.play.starsByLevel[0]).toBe(3);
  });
});

describe('Scenario 3 ④ · BotDriver starGuarantee 保星腿与阴性对照（spec §6-3 ④）', () => {
  interface GuaranteeRig {
    readonly h: Harness;
    readonly left: { n: number };
    ad: MockRewardedAdProvider;
  }

  function guaranteeRig(saveKey: string): GuaranteeRig {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [GUARANTEE_LEVEL()],
      saveKey,
    });
    const left = { n: ASSIST_AD_DAILY_LIMIT };
    h.game.setAssistAdHandlers(manualHandlers(left));
    return { h, left, ad: h.services.rewardedAd as MockRewardedAdProvider };
  }

  /**
   * 统一开局：**daily 模式**（`startDailyLevel` 免体力、恒 1★ 档时钟 30s、⛔ 零色清加时
   * ⇒ 判星 elapsed = 真实用时，区分度不被 normal 色清奖秒吞掉）+ 填 20 留 10 +
   * 托盘喂剩余 10 珠 → advance 到 `elapsedSec` → 暂停 → 托管广告发奖。
   */
  function armAssist(r: GuaranteeRig, elapsedSec: number): void {
    r.h.game.startDailyLevel(0, '2026-12-11');
    partialFill(r.h.game, 20);
    expect(feedTrayRemaining(r.h.game), '剩余 10 空格逐格供珠').toBe(10);
    r.h.advance(elapsedSec);
    expect(r.h.game.phase).toBe('playing');
    expect(tapGear(r.h.game)).toBe(true);
    expect(tapToggleAssist(r.h.game)).toBe(true);
    r.ad.settle('complete');
    expect(r.h.game.assist).toBe('bot');
    expect(r.h.game.phase).toBe('playing');
    expect(r.left.n).toBe(ASSIST_AD_DAILY_LIMIT - 1);
  }

  /** 手动 driver 循环（与 `bot-driver.test` runAssist 同构；shell 内部 tick 已由壳层腿覆盖）。 */
  function runDriver(r: GuaranteeRig, driver: BotDriver): void {
    let guard = 0;
    while (r.h.game.phase === 'playing' && guard++ < 4000) {
      r.h.advance(1 / 60);
      if (r.h.game.phase !== 'playing') break;
      const ev = driver.tick(1000 / 60, r.h.game);
      if (ev === 'stuck' || ev === 'exhausted') break;
    }
  }

  it('3★ 截止剩 8s 启动托管（elapsed = T3−8 = 46，锁 T3=54）：加速在 3★ 截止前过关真实拿 3★', () => {
    const r = guaranteeRig('test.detail-pause.g3');
    armAssist(r, tierSecondsFor(90, 3) - 8);
    runDriver(r, new BotDriver({ starGuarantee: true }));
    expect(r.h.game.phase, '截止线前通关').toBe('level-clear');
    expect(r.h.game.elapsedPlayingMs / 1000, '通关用时 ≤ T3=54（3★ 判据）').toBeLessThanOrEqual(tierSecondsFor(90, 3));
    expect(r.h.game.lastStars, '真实 3★').toBe(3);
  });

  it('1★ 倒计时剩 8s 启动托管（elapsed 82 > T2=72 ⇒ 锁 elapsed+remaining=90）：超时前稳拿 1★', () => {
    const r = guaranteeRig('test.detail-pause.g1');
    armAssist(r, 82);
    expect(r.h.game.remaining, '剩 8s（spec §6-3 ④ 字面情境）').toBeCloseTo(8, 1);
    runDriver(r, new BotDriver({ starGuarantee: true }));
    expect(r.h.game.phase, '超时前通关').toBe('level-clear');
    expect(r.h.game.elapsedPlayingMs / 1000, '通关用时 ∈ (T2, 90]（1★ 判据）').toBeGreaterThan(tierSecondsFor(90, 2));
    expect(r.h.game.lastStars, '恰 1★（⛔ 不得跳档）').toBe(1);
  });

  it('K-089 阴性对照：贴线 2s 窗口无 starGuarantee（恒 450ms 节拍）⇒ 滑出 3★ 截止线掉 2★', () => {
    const r = guaranteeRig('test.detail-pause.g0');
    armAssist(r, tierSecondsFor(90, 3) - 2); // elapsed 52，窗口仅 2s
    runDriver(r, new BotDriver()); // 无 starGuarantee ⇒ 无压缩
    expect(r.h.game.phase, '常规节拍靠剩余钟量仍能通关（不超时）').toBe('level-clear');
    expect(r.h.game.elapsedPlayingMs / 1000, '完成时已滑出 T3=54').toBeGreaterThan(tierSecondsFor(90, 3));
    expect(r.h.game.lastStars, '掉到 2★（与保星腿区分）').toBe(2);
  });
});

// ─────────────────────────── Meta 日计数 / 跨日归零 / 旧档兼容（spec §6-3 ③）

describe('Scenario 3 ③ · 每日 3 次持久化：扣尽 / 跨日归零 / 旧档归一 / 版本冻结', () => {
  const META_KEY = 'test.detail-pause.day.meta';

  interface DayRig {
    meta: MetaState;
    storage: ReturnType<NodePlatform['createStorage']>;
    advance(ms: number): void;
  }

  function dayRig(seed?: Partial<BeadsMeta>): DayRig {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    if (seed) storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), ...seed }));
    const now = { t: START };
    const meta = new MetaState({ storage, clock: () => now.t, metaKey: META_KEY });
    return { meta, storage, advance: (ms) => (now.t += ms) };
  }

  it('consumeAssistAd：3→0 用尽拒绝；落盘 assistAdToday=3；跨本地日归零恢复', () => {
    const r = dayRig();
    expect(r.meta.assistAdsLeft).toBe(ASSIST_AD_DAILY_LIMIT);
    expect(r.meta.canWatchAssistAd).toBe(true);
    for (let i = 0; i < ASSIST_AD_DAILY_LIMIT; i++) expect(r.meta.consumeAssistAd()).toBe(true);
    expect(r.meta.assistAdsLeft, '3 次用尽').toBe(0);
    expect(r.meta.canWatchAssistAd).toBe(false);
    expect(r.meta.consumeAssistAd(), '第 4 次拒绝').toBe(false);

    const raw = JSON.parse(r.storage.get(META_KEY)!) as Record<string, unknown>;
    expect(raw.assistAdToday, '当日已用次数落盘').toBe(ASSIST_AD_DAILY_LIMIT);
    expect(raw.assistAdDate, '日期键非空').not.toBe('');

    r.advance(DAY_MS);
    expect(r.meta.assistAdsLeft, '跨本地日 ⇒ 归零恢复 3 次').toBe(ASSIST_AD_DAILY_LIMIT);
    expect(r.meta.canWatchAssistAd).toBe(true);
  });

  it('重开 MetaState 读回当日计数（持久化而非内存态）', () => {
    const r = dayRig();
    expect(r.meta.consumeAssistAd()).toBe(true);
    expect(r.meta.consumeAssistAd()).toBe(true);
    const reopened = new MetaState({ storage: r.storage, clock: () => START, metaKey: META_KEY });
    expect(reopened.assistAdsLeft, '同 storage 重开 ⇒ 余 1').toBe(ASSIST_AD_DAILY_LIMIT - 2);
  });

  it('旧档缺 assistAd* ⇒ 补齐 0/\'\'、既有字段零丢失；越界钳位；META_SAVE_VERSION 冻结不升', () => {
    const legacy = defaultBeadsMeta() as unknown as Record<string, unknown>;
    delete legacy.assistAdToday;
    delete legacy.assistAdDate;
    legacy.coins = 123;
    const { meta, changed } = normalizeBeadsMeta(legacy);
    expect(meta.assistAdToday).toBe(0);
    expect(meta.assistAdDate).toBe('');
    expect(meta.coins, '既有字段零丢失').toBe(123);
    expect(changed, '补齐即档面变更').toBe(true);

    const wild = normalizeBeadsMeta({ ...defaultBeadsMeta(), assistAdToday: 99, assistAdDate: '2026-12-11' }).meta;
    expect(wild.assistAdToday, '超上限 ⇒ 钳冻结上限').toBe(ASSIST_AD_DAILY_LIMIT);
    const negative = normalizeBeadsMeta({ ...defaultBeadsMeta(), assistAdToday: -3 }).meta;
    expect(negative.assistAdToday, '负数 ⇒ 0').toBe(0);

    // `[WXG-T-1248]` 冻结锚：assistAd* 扁平追加**不升** META_SAVE_VERSION（未来升级须显式改此断言）。
    expect(META_SAVE_VERSION).toBe(3);
  });
});

// ══════════════════════════ Review Fix Queue · T-Fix-01..04 回归（spec Review Fix Queue）

describe('T-Fix-01 ① · 真实错位装配盘 + 极紧倒计时单拍跨多 BotAction 批处理', () => {
  /** BOOT 错位装配关：5 组显式 swaps（≤ `MISPLACED_PAIRS_MAX`=8，全 2-环）⇒ misplaced = 10、empty = 0。 */
  const misplacedLevel = (): BeadsLevelRaw =>
    simpleTestLevel({
      time: 90,
      swaps: [[0, 0, 0, 1], [0, 2, 0, 3], [0, 4, 0, 5], [1, 0, 1, 1], [1, 2, 1, 3]],
    });

  it('满盘错位局（misplaced=10 / empty=0）：1★ 截止前单拍 moves 增量 > 1 且真实过关', () => {
    const h = createBeadsHarness({ levels: [misplacedLevel()], saveKey: 'test.detail-pause.misplaced' });
    const left = { n: ASSIST_AD_DAILY_LIMIT };
    h.game.setAssistAdHandlers(manualHandlers(left));

    h.game.startDailyLevel(0, '2026-12-11');
    // K-245：夹具自证（断言前重取现值）——「工作量全在错位珠」的满盘装配盘。
    expect(h.game.grid.misplacedCount, '5 组 swaps ⇒ 10 颗错位珠在盘').toBe(10);
    expect(h.game.grid.fillableTotal - h.game.grid.filledCount, '满盘装配 ⇒ 零空位（旧逐格扫描算出 remBeads=0 的病灶）').toBe(0);

    h.advance(88.5); // elapsed 88.5 > T2=72 ⇒ 锁 1★ 截止 = elapsed + remaining = 90
    expect(h.game.remaining, '剩 1.5s ⇒ safeRemMs 触 80ms 地板、stepMs < dtMs').toBeCloseTo(1.5, 1);
    expect(tapGear(h.game), '齿轮 → 暂停').toBe(true);
    expect(tapToggleAssist(h.game), '托管钮 ⇒ 拉 bot-assist 激励').toBe(true);
    const ad = h.services.rewardedAd as MockRewardedAdProvider;
    expect(ad.placement).toBe(BEADS_AD_PLACEMENTS.botAssist);
    ad.settle('complete');
    expect(h.game.assist).toBe('bot');
    expect(h.game.phase, '领奖自动回 playing').toBe('playing');

    const driver = new BotDriver({ starGuarantee: true });
    let maxMovesInOneTick = 0;
    let guard = 0;
    while (h.game.phase === 'playing' && guard++ < 4000) {
      h.advance(1 / 60);
      if (h.game.phase !== 'playing') break;
      const before = driver.moves;
      const ev = driver.tick(1000 / 60, h.game);
      maxMovesInOneTick = Math.max(maxMovesInOneTick, driver.moves - before);
      if (ev === 'stuck' || ev === 'exhausted') break;
    }
    expect(maxMovesInOneTick, '单拍跨多 BotAction 批处理（moves 增量 > 1）').toBeGreaterThan(1);
    expect(h.game.phase, '1★ 截止线前通关').toBe('level-clear');
    expect(h.game.elapsedPlayingMs / 1000, '通关用时 ≤ 90s（1★ 判据）').toBeLessThanOrEqual(90);
    expect(h.game.lastStars, '真实 1★').toBe(1);
  });
});

describe('T-Fix-04 ② · mergeBeadsMeta 托管日计数合并（spec §3.4 云合并）', () => {
  const day = (today: number, date: string): BeadsMeta => ({
    ...defaultBeadsMeta(),
    assistAdToday: today,
    assistAdDate: date,
  });

  it('同日取最大值（防双端各自扣次绕过日上限）', () => {
    const merged = mergeBeadsMeta(day(1, '2026-12-11'), day(2, '2026-12-11'));
    expect(merged.assistAdToday, '同日 max(1,2) = 2').toBe(2);
    expect(merged.assistAdDate).toBe('2026-12-11');
  });

  it('跨日取新日期侧计数（旧日用量不混入新日）', () => {
    const merged = mergeBeadsMeta(day(2, '2026-12-10'), day(0, '2026-12-11'));
    expect(merged.assistAdToday, '远端为新日 ⇒ 取远端侧 0').toBe(0);
    expect(merged.assistAdDate, '新日期胜出').toBe('2026-12-11');
    const flipped = mergeBeadsMeta(day(3, '2026-12-11'), day(2, '2026-12-10'));
    expect(flipped.assistAdToday, '本地为新日 ⇒ 3').toBe(3);
    expect(flipped.assistAdDate).toBe('2026-12-11');
  });
});

describe('T-Fix-04 ③ · bot-assist error 腿与托管中免费关闭（spec §3.4）', () => {
  it('广告拉起后 error ⇒ _watchingAd 复位可重试、iaa:error、轻提示、零扣次、不开托管', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [GUARANTEE_LEVEL()],
      saveKey: 'test.detail-pause.aderr',
    });
    const left = { n: ASSIST_AD_DAILY_LIMIT };
    h.game.setAssistAdHandlers(manualHandlers(left));
    const ad = h.services.rewardedAd as MockRewardedAdProvider;
    const errors: { placement?: string }[] = [];
    (h.events as unknown as { on: (t: string, cb: (p: unknown) => void) => () => void }).on(
      'iaa:error',
      (p) => errors.push(p as { placement?: string }),
    );

    expect(tapGear(h.game), '齿轮 → 暂停').toBe(true);
    expect(tapToggleAssist(h.game), '托管钮真实拉起').toBe(true);
    expect(ad.showing).toBe(true);
    ad.settle('error');
    // K-245：断言前重取
    expect(left.n, 'error 腿零扣次').toBe(ASSIST_AD_DAILY_LIMIT);
    expect(h.game.assist, '⛔ 不开托管').toBe('off');
    expect(h.game.phase, '暂停面板保留').toBe('paused');
    expect(errors, 'iaa:error 漏斗恰 1 条').toHaveLength(1);
    expect(errors[0]!.placement).toBe(BEADS_AD_PLACEMENTS.botAssist);
    expect(h.game.powerupHint, '友好轻提示').toBe(AD_UNAVAILABLE_HINT);
    // `_watchingAd` 已复位：同格可立即重试（若卡 true ⇒ 点按被静默吞掉）。
    expect(tapToggleAssist(h.game), 'error 后可重试').toBe(true);
    expect(ad.showing, '重试真实再拉起').toBe(true);
    ad.settle('complete');
    expect(left.n, '重试成功扣次 3→2').toBe(ASSIST_AD_DAILY_LIMIT - 1);
    expect(h.game.assist).toBe('bot');
  });

  it('托管运行中点暂停页托管钮 ⇒ 免费关闭（bot → off、零扣次、不拉广告）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [GUARANTEE_LEVEL()],
      saveKey: 'test.detail-pause.freeclose',
    });
    const left = { n: ASSIST_AD_DAILY_LIMIT };
    h.game.setAssistAdHandlers(manualHandlers(left));
    const ad = h.services.rewardedAd as MockRewardedAdProvider;

    h.game.setAssist('bot');
    expect(tapGear(h.game), '托管中进暂停').toBe(true);
    expect(tapToggleAssist(h.game), '托管中点托管钮 = 关闭').toBe(true);
    // K-245：断言前重取
    expect(h.game.assist, 'bot → off').toBe('off');
    expect(ad.showing, '⛔ 不拉广告').toBe(false);
    expect(left.n, '免费关闭零扣次').toBe(ASSIST_AD_DAILY_LIMIT);
  });
});

describe('T-Fix-02/03 ④ · P01 缩放帧 K-186 同比缩放 + 副文案右缘安全边界', () => {
  afterEach(() => setMenuBitmapResolver());

  /** 整帧命令流（含多边形顶点模型，供圆心居中判据）。 */
  function fullPauseFrame(game: BeadsGame): { cmds: FrameCmd[]; model: ReturnType<RenderModelBuilder['end']> } {
    const b = new RenderModelBuilder(750, 1334);
    b.begin();
    renderPlayFrame(game, b);
    const model = b.end();
    return { cmds: model.commands as unknown as FrameCmd[], model };
  }

  function pauseAtProgress(r: PauseRig, progressFloor: number): number {
    const gear = gearPoint();
    expect(r.h.game.tapDesign(gear.x, gear.y), '齿轮 → 暂停').toBe(true);
    for (let i = 0; i < 60 && r.h.game.snapshot.panelProgress < progressFloor; i += 1) {
      r.h.advance(1 / 60);
    }
    return r.h.game.snapshot.panelProgress;
  }

  it('panelProgress≈0.5：两根药丸描边 lineWidth = 2.5 × geo.scale（K-186 连内容一起缩）', () => {
    const r = pauseRig(); // 缺图腿 ⇒ 程序化药丸
    const progress = pauseAtProgress(r, 0.5);
    expect(progress, '补间中点帧可驾').toBeGreaterThanOrEqual(0.5);
    const { cmds } = fullPauseFrame(r.h.game);
    const strokes = cmds.filter((c) => c.kind === 'rect' && c.stroke !== undefined && (c.radius ?? 0) > 40);
    expect(strokes, '继续/托管两根 456×112 药丸描边（r=56）恰各 1').toHaveLength(2);
    for (const s of strokes) {
      // geo.scale 由**同帧同矩形**实测宽反推（panelProgress 是线性时间参，几何走 Q 弹缓动
      // ⇒ scale 不得由 progress 线性推算）；K-186 判据 = 线宽与宽同乘同一 scale。
      const scale = s.w! / 456;
      expect(s.lineWidth, `lineWidth = 2.5 × geo.scale（本帧 scale=${scale.toFixed(4)}）`).toBeCloseTo(2.5 * scale, 6);
    }
    expect(Math.abs(strokes[0]!.w! - 456), '确为补间中点帧（几何非静息 456）').toBeGreaterThan(0.5);
  });

  it('静息帧（scale=1）：描边 lineWidth 恰 2.5（K-186 scale===1 返原值）', () => {
    const r = pauseRig();
    r.pauseAndFrame(); // settled
    const { cmds } = fullPauseFrame(r.h.game);
    const strokes = cmds.filter((c) => c.kind === 'rect' && c.stroke !== undefined && (c.radius ?? 0) > 40);
    expect(strokes).toHaveLength(2);
    for (const s of strokes) expect(s.lineWidth, 'scale=1 ⇒ 原值 2.5').toBe(2.5);
  });

  it('T-Fix-03：托管图标左锚 +34、图文缝 10px、副文案右缘安全余量 ≥ 17px', () => {
    const r = pauseRig();
    setMenuBitmapResolver(() => true);
    const gear = gearPoint();
    expect(r.h.game.tapDesign(gear.x, gear.y)).toBe(true);
    r.h.advance(0.3);
    const { cmds } = fullPauseFrame(r.h.game);
    const assistBg = cmds.find((c) => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.pauseAssistBg);
    expect(assistBg, '托管底 blit 在场').toBeDefined();
    const adIcon = cmds.find((c) => c.kind === 'blit' && c.textureId === DIALOG_CONTENT_TEXTURES.adIcon
      && c.w === 60
      && c.x! >= assistBg!.x! && c.x! < assistBg!.x! + 456
      && c.y! >= assistBg!.y! && c.y! < assistBg!.y! + 112);
    const sub = cmds.find((c) => c.kind === 'text' && c.text === pauseAssistSubLabel('off', 3));
    expect(adIcon, '托管钮内 adIcon 在场').toBeDefined();
    expect(sub, '默认态副文案在场（align left ⇒ x = 左锚）').toBeDefined();
    expect(sub!.font, '副行 = plateSub 22 粗（估宽同源）').toBe(UI_FONT.plateSub);
    expect(adIcon!.x! - assistBg!.x!, '图标左锚 +34（T-Fix-03 左移档）').toBe(34);
    expect(sub!.x! - (adIcon!.x! + 60), '图标-文字缝 10px').toBe(10);
    const width = estimateLabelWidth(sub!.text!, UI_FONT.plateSub);
    expect(456 - (sub!.x! - assistBg!.x! + width), '副文案右缘安全余量 ≥ 17px（456 药丸右缘前）').toBeGreaterThanOrEqual(17);
  });

  it('T-Fix-02：缺图腿播放三角以圆心光学居中（视觉中线偏差 ≤ 0.5px）', () => {
    const r = pauseRig(); // 缺图腿
    const gear = gearPoint();
    expect(r.h.game.tapDesign(gear.x, gear.y)).toBe(true);
    r.h.advance(0.3);
    const { cmds, model } = fullPauseFrame(r.h.game);
    const circles = cmds.filter((c) => c.kind === 'circle' && Math.abs((c.r ?? 0) - 24) < 0.01);
    expect(circles, '托管缺图腿播放圆（r=24）恰 1 个').toHaveLength(1);
    const circle = circles[0]!;
    const inCircle = cmds
      .filter((c) => c.kind === 'polygon')
      .map((p) => polygonVertices(model, p as never))
      .filter((pts) => {
        for (let i = 0; i < pts.length; i += 2) {
          // 圆内判定：全部顶点落在圆盘内（x/y 双轴，排除 x 带上其他珠面片）。
          if (Math.abs(pts[i]! - circle.x!) > (circle.r ?? 0) + 0.5) return false;
          if (Math.abs(pts[i + 1]! - circle.y!) > (circle.r ?? 0) + 0.5) return false;
        }
        return true;
      });
    expect(inCircle, '圆内三角恰 1 个（继续钮三角不在圆内）').toHaveLength(1);
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < inCircle[0]!.length; i += 2) {
      minX = Math.min(minX, inCircle[0]![i]!);
      maxX = Math.max(maxX, inCircle[0]![i]!);
    }
    expect(Math.abs((minX + maxX) / 2 - circle.x!), '三角视觉中线 = 圆心 x（修 7.8px 左偏）').toBeLessThanOrEqual(0.5);
  });

  it('未开广告能力（assistAdUsable=false）：不显示托管按钮，继续按钮在内容区上下居中，且旧托管热区零响应', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.pause-no-ad',
    });
    (h.services as { rewardedAdAvailable?: boolean }).rewardedAdAvailable = false;
    const gear = gearPoint();
    expect(h.game.tapDesign(gear.x, gear.y)).toBe(true);
    h.advance(0.3);
    expect(h.game.snapshot.assistAdUsable).toBe(false);

    const layoutNoAssist = pausePanelLayout('normal', false);
    expect(layoutNoAssist.buttons.map((b) => b.id)).toEqual(['resume', 'restart', 'go-menu']);
    const dlg = computeDialogLayout('medium', 2, false);
    const resumeRect = layoutNoAssist.buttons[0]!.rect;
    expect((resumeRect.yMin + resumeRect.yMax) / 2).toBeCloseTo(dlg.content.y + dlg.content.h / 2, 5);

    const { cmds } = fullPauseFrame(h.game);
    expect(cmds.some((c) => c.kind === 'text' && c.text === '托管')).toBe(false);
    expect(cmds.some((c) => c.kind === 'text' && c.text === '继续')).toBe(true);

    // 点旧托管按钮位置不得触发托管（热区已移除）。
    const oldAssist = pausePanelLayout('normal', true).buttons.find((b) => b.id === 'toggle-assist')!.rect;
    expect(h.game.tapDesign((oldAssist.xMin + oldAssist.xMax) / 2, (oldAssist.yMin + oldAssist.yMax) / 2)).toBe(false);
  });
});
