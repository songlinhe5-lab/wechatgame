/**
 * `[WXG-T-1247]` 对话框中间内容区重设计 · 包 2（对局侧 P05/P06/P07/P08a）定向回归
 * （spec `beads-dialog-content-play §6`）。
 *
 * 判据只钉工程可证面：
 * - **Scenario 1**：`DIALOG_CONTENT_TEXTURES` 全部键 ↔ `cocos/assets/textures/detail/` 投放件与
 *   `design/art/final/assets/detail/` @2x 母版一一对应；3 枚新增键在宿主
 *   `beads-blit-carrier.ts` 与 `dev/harness/main.ts` 的登记字面量在册（孤儿/断链 0 由
 *   `pnpm run check:assets` 机械守）；
 * - **Scenario 2**：3 枚新装饰图 + `adIcon` 前置标 `menuBitmapReady` 真/假**双腿**
 *   （真 = 预期 `blit`；假 = 零该 blit + 程序化降级腿在册）；P05 拱形三星 / 金豆币 /
 *   `2× 领豆` 双腿；P06 彩带 / 主分 / 双列凹槽卡；P07 无三色横杠 + 无白纸板交替行 + 暗木陈列架；
 *   P08a 暗木框 + `本局回放已播完`；
 * - **K-186 缩放**：P06 补间帧（`progress = 0.5`）全部子件满足 `a = frame*(b)` 且不越牌框；
 * - **Scenario 3**：外壳零改动（`DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` 数值与冻结态钉死）。
 * 金样 11 态零漂移由 `tests/ui-golden.test.ts` 全量守（本包仅 `clear`/`sprint-settle`/`finish` 三态按官采更新）。
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type DrawCommand, type RenderModel } from '@wxgame/framework';
import {
  CLEAR_CONTENT_BAND,
  CLEAR_ROLL_MS,
  DESIGN_H,
  DESIGN_W,
  FINISH_CONTENT_BAND,
  POWERUP_BADGE_SIZE,
  SPRINT_SETTLE_BAND,
} from '../src/config/tuning.js';
import { DIALOG_BUTTON_ROW, DIALOG_CONTENT_TEXTURES, DIALOG_PRESETS, computeDialogLayout } from '../src/config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, POWERUP_BADGE_GLYPH, STAR_GOLD, withAlpha } from '../src/view/palette.js';
import { estimateLabelWidth, WOOD_CONTENT_BG, WOOD_CONTENT_TEXT } from '../src/view/wood-controls.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import {
  SPRINT_SETTLE_NEW_BEST,
  SPRINT_SETTLE_SCORE_LABEL,
  sprintSettleLayout,
  sprintSettleRows,
} from '../src/systems/sprint-settle.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { FINISH_MAX_STARS_PER_LEVEL, finishPanelLayout, finishTotalStarsText } from '../src/systems/finish-panel.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { renderReplayPage } from '../src/view/replay-page.js';
import type { ReplayViewModel } from '../src/replay/view-model.js';
import { createBeadsHarness, simpleTestLevel, advancePastClearWave, type Harness } from './helpers.js';

const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_ROW_ALT = WOOD_CONTROL_INK.walnutRowAlt;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;

type Patch = Partial<Harness['game']['snapshot']>;

/** 静止态渲染（面板相位钉 `open`/1，patch 可覆盖；判例 = `clear-panel.test.ts`）。 */
function render(h: Harness, patch: Patch = {}): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, {
    ...h.game.snapshot,
    clearPanelModalState: 'open',
    clearPanelProgress: 1,
    // `[WXG-T-1291 · spec §3.4]` 金样/静态断言取 clear 滚动终值（`360ms` 分数/豆数滚动已走完）。
    clearPanelAgeMs: CLEAR_ROLL_MS,
    sprintSettleModalState: 'open',
    sprintSettleProgress: 1,
    finishPanelModalState: 'open',
    finishPanelProgress: 1,
    ...patch,
  }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

/** 填满整块棋盘（不推进时钟 ⇒ 通关剩余 = 总量 ⇒ ratio 1 ⇒ 3★；判例 = `clear-panel.test.ts`）。 */
function fillBoard(h: Harness): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = h.game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`tray full at (${r},${c})`);
      h.game.selectTraySlot(slot);
      if (!h.game.tapGridCell(r, c)) throw new Error(`place failed at (${r},${c})`);
    }
  }
}

/** 落一颗匹配珠子（取首个可填格应填色；不推进时钟 ⇒ 连击窗口不流逝）。 */
function placeOne(h: Harness): boolean {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = h.game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) return false;
      h.game.selectTraySlot(slot);
      return h.game.tapGridCell(r, c);
    }
  }
  return false;
}

function endSprint(h: Harness): void {
  while (h.game.phase === 'playing') h.advance(1);
  expect(h.game.phase).toBe('game-over');
}

/** 进入章末 FINISH（判例 = `p3-pressed-shelf.test.ts` S7 陈列条夹具）。 */
function finishHarness(key: string): Harness {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ id: 301 }), simpleTestLevel({ id: 302 })],
    saveKey: key,
  });
  h.game.goToLevel(1); // 只通第 2 关 ⇒ 第 1 格 = 空槽
  fillBoard(h);
  advancePastClearWave(h);
  const r = clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect;
  expect(h.game.tapDesign((r.xMin + r.xMax) / 2, (r.yMin + r.yMax) / 2)).toBe(true);
  expect(h.game.phase).toBe('finish');
  h.advance(2); // 9 行逐颗入场跑完
  return h;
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

// ────────────────────────────────── Scenario 1 · 纹理与资产门禁一致性

describe('WXG-T-1247 Scenario 1 —— 纹理表与投放件/母版/宿主登记一一对应', () => {
  // `[WXG-T-1248]` 包 3 追加 3 暂停键（pauseResumeBg / pauseAssistBg / pausePlayIcon）⇒ 键集扩 11；
  // `[WXG-T-1291]` 阶段 2 D1 追加 3 心流/结算键（textures/ 根投放件 + `play/` 母版）⇒ 键集扩 14；
  // `[WXG-T-1294]` 阶段 2 D2 追加亚麻卷帘键（curtainLinen，投放件 `.jpg` + `play/` 母版）⇒ 键集扩 15；
  // `[WXG-T-1428]` 连击四档牌面 4 键先登记（投放件归 WXG-T-1427 美术轨后补，缺图全走
  //   程序化降级腿）⇒ 键集扩 19；cocosPending 腿只验 id 映射与 `play/` @2x 母版。
  const CASES: readonly {
    key: keyof typeof DIALOG_CONTENT_TEXTURES;
    file: string;
    cocosPath?: string;
    masterPath?: string;
    cocosPending?: boolean;
  }[] = [
    { key: 'memorialSeal', file: 'ui_memorial_seal' },
    { key: 'dailyPouch', file: 'ui_daily_pouch' },
    { key: 'staminaHeartEmpty', file: 'ui_stamina_heart_empty' },
    { key: 'rankEmptyCat', file: 'ui_rank_empty_cat' },
    { key: 'adIcon', file: 'ui_icon_ad' },
    { key: 'clearBeadCoin', file: 'ui_clear_bead_coin' },
    { key: 'sprintNewBest', file: 'ui_sprint_new_best' },
    { key: 'finishLaurel', file: 'ui_finish_laurel' },
    { key: 'pauseResumeBg', file: 'ui_pause_resume_bg' },
    { key: 'pauseAssistBg', file: 'ui_pause_assist_bg' },
    { key: 'pausePlayIcon', file: 'ui_pause_play_icon' },
    { key: 'newBestBadge', file: 'ui_badge_new_best', cocosPath: '../cocos/assets/textures/ui_badge_new_best.png', masterPath: '../design/art/final/assets/play/ui_badge_new_best.png' },
    { key: 'curtainLinen', file: 'ui_curtain_linen', cocosPath: '../cocos/assets/textures/ui_curtain_linen.jpg', masterPath: '../design/art/final/assets/play/ui_curtain_linen.png' },
    { key: 'comboPlaqueLv1Wood', file: 'ui_combo_plaque_lv1_wood_9s', cocosPath: '../cocos/assets/textures/ui_combo_plaque_lv1_wood_9s.png', masterPath: '../design/art/final/assets/play/ui_combo_plaque_lv1_wood_9s@2x.png', cocosPending: true },
    { key: 'comboPlaqueLv2Bronze', file: 'ui_combo_plaque_lv2_bronze_9s', cocosPath: '../cocos/assets/textures/ui_combo_plaque_lv2_bronze_9s.png', masterPath: '../design/art/final/assets/play/ui_combo_plaque_lv2_bronze_9s@2x.png', cocosPending: true },
    { key: 'comboPlaqueLv3Gold', file: 'ui_combo_plaque_lv3_gold_9s', cocosPath: '../cocos/assets/textures/ui_combo_plaque_lv3_gold_9s.png', masterPath: '../design/art/final/assets/play/ui_combo_plaque_lv3_gold_9s@2x.png', cocosPending: true },
    { key: 'comboPlaqueLv4Molten', file: 'ui_combo_plaque_lv4_molten_9s', cocosPath: '../cocos/assets/textures/ui_combo_plaque_lv4_molten_9s.png', masterPath: '../design/art/final/assets/play/ui_combo_plaque_lv4_molten_9s@2x.png', cocosPending: true },
    { key: 'galleryFrameCard', file: 'ui_gallery_frame_card' },
    { key: 'gallerySlotEmpty', file: 'ui_gallery_slot_empty' },
    { key: 'stampCardUnlocked9s', file: 'ui_stamp_card_unlocked_9s' },
    { key: 'stampCardLocked9s', file: 'ui_stamp_card_locked_9s' },
    { key: 'stampSealUnlocked', file: 'ui_stamp_seal_unlocked' },
    { key: 'galleryPillActive9s', file: 'ui_gallery_pill_active_9s' },
    { key: 'galleryPillOwned9s', file: 'ui_gallery_pill_owned_9s' },
    { key: 'galleryPillDark9s', file: 'ui_gallery_pill_dark_9s' },
    { key: 'galleryCertPanel9s', file: 'ui_gallery_cert_panel_9s' },
    { key: 'posterBgPegboard', file: 'ui_poster_bg_pegboard' },
    { key: 'posterRibbonGold', file: 'ui_poster_ribbon_gold' },
  ];
  it('全部键 id = `bitmap__ui_<file>` 且 cocos 投放件与 @2x 母版均在库（孤儿/断链 0；`[WXG-T-1428]` 4 键投放件待美术轨）', () => {
    expect(Object.keys(DIALOG_CONTENT_TEXTURES).sort()).toEqual(CASES.map((c) => c.key).sort());
    for (const { key, file, cocosPath, masterPath, cocosPending } of CASES) {
      expect(DIALOG_CONTENT_TEXTURES[key], key).toBe(`bitmap__${file}`);
      if (!cocosPending) {
        expect(
          existsSync(fileURLToPath(new URL(cocosPath ?? `../cocos/assets/textures/detail/${file}.png`, import.meta.url))),
          `cocos 投放件缺失：${file}.png`,
        ).toBe(true);
      }
      expect(
        existsSync(fileURLToPath(new URL(masterPath ?? `../design/art/final/assets/detail/${file}@2x.png`, import.meta.url))),
        `design 母版缺失：${file}${masterPath ? '' : '@2x'}.png`,
      ).toBe(true);
    }
  });

  it('包 2 新增 3 键在宿主双登记在册（beads-blit-carrier BITMAP_ASSETS + dev/harness MENU_FILE）', () => {
    const carrier = readFileSync(fileURLToPath(new URL('../cocos/assets/scripts/host/beads-blit-carrier.ts', import.meta.url)), 'utf8');
    const harnessMain = readFileSync(fileURLToPath(new URL('../../../dev/harness/main.ts', import.meta.url)), 'utf8');
    for (const file of ['ui_clear_bead_coin', 'ui_sprint_new_best', 'ui_finish_laurel']) {
      expect(carrier.includes(`'detail/${file}'`), `carrier 缺登记 detail/${file}`).toBe(true);
      expect(harnessMain.includes(`/detail-assets/${file}@2x.png`), `harness 缺登记 ${file}@2x`).toBe(true);
    }
  });

  it('P2-1 4 键在双宿主与 /play-assets/ 静态前缀均登记在册（beads-blit-carrier + dev/harness + serve-harness）', () => {
    const carrier = readFileSync(fileURLToPath(new URL('../cocos/assets/scripts/host/beads-blit-carrier.ts', import.meta.url)), 'utf8');
    const harnessMain = readFileSync(fileURLToPath(new URL('../../../dev/harness/main.ts', import.meta.url)), 'utf8');
    const serve = readFileSync(fileURLToPath(new URL('../../../tools/scripts/serve-harness.mjs', import.meta.url)), 'utf8');
    for (const file of ['ui_badge_new_best', 'ui_curtain_linen']) {
      expect(carrier.includes(`path: '${file}'`), `carrier 缺登记 ${file}`).toBe(true);
      expect(harnessMain.includes(`/play-assets/${file}.png`), `harness 缺登记 /play-assets/${file}.png`).toBe(true);
    }
    expect(serve.includes("'/play-assets/'"), 'serve-harness 缺 /play-assets/ 前缀').toBe(true);
    expect(serve.includes("'final', 'assets', 'play'"), 'serve-harness /play-assets/ 目录未指向 play 母版').toBe(true);
  });
});

// ────────────────────────────────── Scenario 2 · P05 过关结算（内容框 / 拱形三星 / 金豆币 / 2× 领豆）

describe('WXG-T-1247 Scenario 2 · P05 过关结算', () => {
  function clearHarness(key: string): Harness {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel({ id: 95 })], saveKey: key });
    fillBoard(h);
    advancePastClearWave(h);
    return h;
  }

  it('9s 暗胡桃木聚光内容框在册（contentFrame 缺图腿 = WOOD_CONTENT_BG 满宽满面）；clipContent 保持 false', () => {
    const h = clearHarness('wxgame.beads.test.dcp-clear-frame');
    const content = computeDialogLayout('medium', 3, false).content;
    const cmds = render(h);
    const frame = rects(cmds).find((c) => c.fill === WOOD_CONTENT_BG && c.w === content.w && c.h === content.h);
    expect(frame, 'P05 内容框缺图腿满面在册').toBeDefined();
    expect(frame!.x).toBe(content.x);
  });

  it('拱形三星：中星上抬 archLift 且尺寸 ×archScale（缺图腿程序化五角星，逐字判例）', () => {
    const h = clearHarness('wxgame.beads.test.dcp-clear-stars');
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    buildBeadsFrame(builder, {
      ...h.game.snapshot,
      clearPanelModalState: 'open',
      clearPanelProgress: 1,
      clearStarsShown: 3,
      clearStarPopScale: 1,
    }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const model: RenderModel = builder.end();
    // 主五角星腿 = fill === STAR_GOLD（halo @0.16 / 高光 @0.55 / 阴影 @0.28 字面不同 ⇒ 恰 3 枚）。
    const mains = model.commands.filter(
      (c): c is Extract<DrawCommand, { kind: 'polygon' }> => c.kind === 'polygon' && c.fill === STAR_GOLD,
    );
    expect(mains, '3 颗主星').toHaveLength(3);
    const stat = (c: Extract<DrawCommand, { kind: 'polygon' }>) => {
      const pts = polygonVertices(model, c); // [x0,y0,x1,y1,…]（y-up 设计空间）
      let minY = Infinity;
      let maxY = -Infinity;
      let sum = 0;
      for (let i = 1; i < pts.length; i += 2) {
        const y = pts[i]!;
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        sum += y;
      }
      return { cy: sum / (pts.length / 2), h: maxY - minY };
    };
    const mid = stat(mains[1]!);
    const side0 = stat(mains[0]!);
    const side2 = stat(mains[2]!);
    expect(side0.cy).toBeCloseTo(side2.cy, 3); // 侧星同高
    expect(mid.cy).toBeCloseTo(side0.cy + CLEAR_CONTENT_BAND.archLift, 3); // 中星上抬 10
    expect(mid.h / side0.h).toBeCloseTo(CLEAR_CONTENT_BAND.archScale, 3); // ×1.08
  });

  it('金豆币双腿：真腿 blit 恰 1；假腿零 blit + 暖金双环小圆豆币；文本组金锚在册', () => {
    const h = clearHarness('wxgame.beads.test.dcp-clear-coin');
    // 选择性 resolver（判例 = clear-panel.test.ts）：身后 play 页 ad_badge 同键，
    // 全开 resolver 会让 play 侧 blit 混入计数。
    setMenuBitmapResolver((id) => id === DIALOG_CONTENT_TEXTURES.clearBeadCoin);
    let cmds = render(h, { clearCoins: 45 });
    const coin = blits(cmds, DIALOG_CONTENT_TEXTURES.clearBeadCoin);
    expect(coin, '真腿金豆币 blit 恰 1').toHaveLength(1);
    expect(coin[0]!.w).toBe(CLEAR_CONTENT_BAND.coinSize);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon)).toHaveLength(0); // 2× 不可见 ⇒ 零广告标
    expect(texts(cmds).some((t) => t.text === '+45 豆' && t.fill === GOLD_ACCENT)).toBe(true);
    setMenuBitmapResolver(() => false);
    cmds = render(h, { clearCoins: 45 });
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.clearBeadCoin)).toHaveLength(0);
    expect(circles(cmds).filter((c) => c.stroke === GOLD_ACCENT)).toHaveLength(1); // 外环
    expect(circles(cmds).some((c) => c.fill === AMBER_TAB_TOP)).toBe(true); // 内盘
    expect(texts(cmds).some((t) => t.text === '+45 豆' && t.fill === GOLD_ACCENT)).toBe(true);
  });

  it('2× 领豆双腿：真腿 = 去裸 ▶ 前缀 + adIcon 28² 前置；假腿 = 兼容文案 ▶ 2× 领豆 零图标', () => {
    const h = clearHarness('wxgame.beads.test.dcp-clear-double');
    setMenuBitmapResolver((id) => id === DIALOG_CONTENT_TEXTURES.adIcon); // 选择性：隔离 play 页同键徽标
    const btn = clearPanelLayout({ lastLevel: false }).buttons[4]!.rect; // double-coins 热区
    const inBtn = (c: Extract<DrawCommand, { kind: 'blit' }>): boolean =>
      c.x >= btn.xMin - 2 && c.x + c.w <= btn.xMax + 2 && c.y >= btn.yMin - 2 && c.y + c.h <= btn.yMax + 2;
    let cmds = render(h, { clearDoubleAvailable: true });
    const icons = blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon).filter(inBtn);
    expect(icons, '真腿 adIcon 在 2× 钮盒内恰 1（身后 play 页同键徽标不计）').toHaveLength(1);
    expect(icons[0]!.w).toBe(28);
    expect(texts(cmds).some((t) => t.text === '2× 领豆')).toBe(true);
    expect(texts(cmds).some((t) => t.text.startsWith('▶'))).toBe(false);
    setMenuBitmapResolver(() => false);
    cmds = render(h, { clearDoubleAvailable: true });
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon)).toHaveLength(0);
    expect(texts(cmds).some((t) => t.text === '▶ 2× 领豆')).toBe(true);
  });
});

// ────────────────────────────────── Scenario 2 · P06 冲刺结算（彩带 / 主分 / 双列凹槽卡）

describe('WXG-T-1247 Scenario 2 · P06 冲刺结算', () => {
  function sprintHarness(key: string): Harness {
    const h = createBeadsHarness({ sprintTime: 120, saveKey: key });
    h.game.startSprint();
    expect(placeOne(h)).toBe(true); // score > 0 ⇒ 结算必 NEW BEST
    endSprint(h);
    return h;
  }

  it('真腿：NEW BEST 彩带 blit 恰 1；主分 goldAccent+detailTitle；轻标与双卡标签在册', () => {
    const h = sprintHarness('wxgame.beads.test.dcp-sprint-true');
    setMenuBitmapResolver(() => true);
    const cmds = render(h);
    const ribbon = blits(cmds, DIALOG_CONTENT_TEXTURES.sprintNewBest);
    expect(ribbon, '真腿彩带 blit 恰 1').toHaveLength(1);
    const badge = sprintSettleLayout().badge;
    expect(ribbon[0]!.w).toBe(SPRINT_SETTLE_BAND.badgeW);
    expect(ribbon[0]!.h).toBe(SPRINT_SETTLE_BAND.badgeH);
    expect(ribbon[0]!.x).toBe(badge.xMin);
    const values = sprintSettleRows({
      score: h.game.snapshot.score,
      bestStage: h.game.snapshot.sprintRunBestStage,
      bestStreak: h.game.snapshot.sprintRunBestStreak,
    });
    const score = texts(cmds).find((t) => t.text === values[0] && t.font === UI_FONT.detailTitle);
    expect(score, '主分焦块 = detailTitle 大号粗体').toBeDefined();
    expect(score!.fill).toBe(GOLD_ACCENT);
    expect(texts(cmds).some((t) => t.text === SPRINT_SETTLE_SCORE_LABEL)).toBe(true);
    expect(texts(cmds).some((t) => t.text === '最高梯位')).toBe(true);
    expect(texts(cmds).some((t) => t.text === '最高连击')).toBe(true);
    expect(texts(cmds).some((t) => t.text === values[1] && t.fill === WOOD_CONTENT_TEXT)).toBe(true);
  });

  it('假腿：零彩带 blit；暖金双层彩带胶囊（amberTabTop 底 + goldAccent 描边）+ 固定 28px NEW BEST（BD-45）', () => {
    const h = sprintHarness('wxgame.beads.test.dcp-sprint-false');
    setMenuBitmapResolver(() => false);
    const cmds = render(h);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.sprintNewBest)).toHaveLength(0);
    const badge = sprintSettleLayout().badge;
    const bw = badge.xMax - badge.xMin;
    const bh = badge.yMax - badge.yMin;
    expect(rects(cmds).some((c) => c.fill === AMBER_TAB_TOP && c.x === badge.xMin && c.w === bw && c.h === bh), '彩带底胶囊').toBe(true);
    expect(rects(cmds).some((c) => c.stroke === GOLD_ACCENT && c.x === badge.xMin && c.w === bw && c.h === bh), '金描边').toBe(true);
    const label = texts(cmds).find((t) => t.text === SPRINT_SETTLE_NEW_BEST);
    expect(label, 'NEW BEST 文本在册').toBeDefined();
    expect(label!.font).toBe('28px sans-serif'); // BD-45：固定 28px 不走 bodyFont
  });

  it('双列凹槽子卡：walnutInset 底 + walnutInsetBorder 描边两枚，同排不重叠', () => {
    const h = sprintHarness('wxgame.beads.test.dcp-sprint-cards');
    setMenuBitmapResolver(() => false);
    const cmds = render(h);
    const layout = sprintSettleLayout();
    const cardRects = rects(cmds).filter((c) => c.fill === WALNUT_INSET && c.stroke === WOOD_CONTROL_INK.walnutInsetBorder);
    expect(cardRects.length).toBeGreaterThanOrEqual(2);
    const [c0, c1] = layout.cards;
    for (const card of [c0!, c1!]) {
      const w = card.card.xMax - card.card.xMin;
      const hh = card.card.yMax - card.card.yMin;
      expect(cardRects.some((c) => c.x === card.card.xMin && c.w === w && c.h === hh), '子卡与 layout 同源').toBe(true);
    }
    expect(c0!.card.xMax).toBeLessThan(c1!.card.xMin);
  });

  it('T-Fix-04③：右卡值去冗余——「最高连击」仅卡标签一处，值文本缩进 202 卡宽', () => {
    const h = sprintHarness('wxgame.beads.test.dcp-sprint-value');
    setMenuBitmapResolver(() => false);
    const cmds = render(h);
    const hits = texts(cmds).filter((t) => t.text.includes('最高连击'));
    expect(hits, '「最高连击」仅子卡标签一处（值零重复）').toHaveLength(1);
    const card1 = sprintSettleLayout().cards[1]!.card;
    const cw = card1.xMax - card1.xMin;
    const value = texts(cmds).find((t) => t.x === card1.xMin + cw / 2 && t.fill === WOOD_CONTENT_TEXT);
    expect(value, '右卡值文本在册').toBeDefined();
    const values = sprintSettleRows({
      score: h.game.snapshot.score,
      bestStage: h.game.snapshot.sprintRunBestStage,
      bestStreak: h.game.snapshot.sprintRunBestStreak,
    });
    expect(value!.text).toBe(values[2]!.replace(' 最高连击 ', ' · '));
    expect(estimateLabelWidth(value!.text, value!.font!), '右卡值宽 < 202 卡宽').toBeLessThan(cw);
  });
});

// ────────────────────────────────── Scenario 2 · P07 通关画面（月桂 / 交替行 / 暗木陈列架）

describe('WXG-T-1247 Scenario 2 · P07 通关画面', () => {
  it('真腿：月桂环 blit 恰 1（240×146）；环心总星 goldAccent + 轻字本章荣耀总览', () => {
    const h = finishHarness('wxgame.beads.test.dcp-finish-true');
    setMenuBitmapResolver(() => true);
    const cmds = render(h, { finishRowsShown: 2, finishRowPopScale: 1 });
    const laurel = blits(cmds, DIALOG_CONTENT_TEXTURES.finishLaurel);
    expect(laurel, '真腿月桂 blit 恰 1').toHaveLength(1);
    expect(laurel[0]!.w).toBe(FINISH_CONTENT_BAND.laurelW);
    expect(laurel[0]!.h).toBe(FINISH_CONTENT_BAND.laurelH);
    const total = h.game.snapshot.finishStars.reduce((a, c) => a + c, 0);
    const max = h.game.snapshot.finishStars.length * FINISH_MAX_STARS_PER_LEVEL;
    const head = texts(cmds).find((t) => t.text === finishTotalStarsText(total, max));
    expect(head, '环心总星行在册（紧凑式）').toBeDefined();
    expect(head!.fill).toBe(GOLD_ACCENT);
    // `[WXG-T-1323]` 副题「本章荣耀总览」收敛柔和锁定：奶油 80% + finishLaurelSub 19/500（文案不动）。
    const sub = texts(cmds).find((t) => t.text === '本章荣耀总览');
    expect(sub, '环带下副题在册').toBeDefined();
    expect(sub!.fill).toBe(withAlpha(WARM_CREAM_SUB, 0.8));
    expect(sub!.font).toBe(UI_FONT.finishLaurelSub);
  });

  it('假腿：零月桂 blit；程序化暖金荣誉椭圆环标在册；撤三色横杠（顶带零 accentPrimary/adBadge 矩形）', () => {
    const h = finishHarness('wxgame.beads.test.dcp-finish-false');
    setMenuBitmapResolver(() => false);
    const cmds = render(h, { finishRowsShown: 2, finishRowPopScale: 1 });
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.finishLaurel)).toHaveLength(0);
    const content = computeDialogLayout('tall', 2, true).content;
    const top = content.y + content.h;
    const cx = content.x + content.w / 2;
    const ring = circles(cmds).find((c) => c.stroke === GOLD_ACCENT && c.r === FINISH_CONTENT_BAND.laurelFallbackR);
    expect(ring, '缺图腿荣誉外环').toBeDefined();
    expect(ring!.x).toBe(cx);
    expect(circles(cmds).some((c) => c.fill !== undefined && c.fill.includes('0.35') && c.r === FINISH_CONTENT_BAND.laurelFallbackInnerR), '内盘 @0.35').toBe(true);
    // 撤原三段庆祝色杠：月桂带（top 下 118px 内）零 accentPrimary / adBadge 矩形。
    const bar = rects(cmds).filter(
      (c) => (c.fill === DEFAULT_PALETTE.accentPrimary || c.fill === DEFAULT_PALETTE.adBadge) && c.y >= top - 118 && c.y <= top,
    );
    expect(bar, '顶带零三色横杠残留').toEqual([]);
  });

  it('9 行总览零白纸板：深浅交替 walnutInset/walnutRowAlt + walnutInsetBorder 描边；关名奶油白', () => {
    const h = finishHarness('wxgame.beads.test.dcp-finish-rows');
    setMenuBitmapResolver(() => false);
    const cmds = render(h, { finishRowsShown: 2, finishRowPopScale: 1 });
    const content = computeDialogLayout('tall', 2, true).content;
    const band = FINISH_CONTENT_BAND;
    const rowLeft = content.x + (content.w - band.rowW) / 2;
    const layout = finishPanelLayout(2);
    // 旧行底（palette.panel 白纸矩形）彻底退场。
    expect(rects(cmds).some((c) => c.fill === DEFAULT_PALETTE.panel && c.x === rowLeft && Math.abs(c.h - band.rowH) < 1), '白纸行底残留').toBe(false);
    const scores = h.game.snapshot.finishScores;
    expect(scores, 'finishScores 与总览行同长').toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      const row = layout.rows[i]!;
      const want = i % 2 === 0 ? WALNUT_INSET : WALNUT_ROW_ALT;
      expect(
        rects(cmds).some((c) => c.fill === want && c.stroke === WOOD_CONTROL_INK.walnutInsetBorder && c.x === rowLeft && Math.abs(c.h - band.rowH) < 1),
        `第 ${i} 行交替暖胡桃木条`,
      ).toBe(true);
      // `[WXG-T-1320]` 行名 = 关表真名（夹具 `simpleTestLevel` = 「测试关」），空名才回退「第 n 关」。
      const levelName = h.game.snapshot.finishLevels[row.level - 1]?.name || `第 ${row.level} 关`;
      expect(texts(cmds).some((t) => t.text === levelName && t.fill === WOOD_CONTENT_TEXT)).toBe(true);
      const wantScore = (scores[i] ?? 0) > 0 ? `${scores[i]} 分` : '—';
      expect(texts(cmds).some((t) => t.text === wantScore && t.fill === WARM_CREAM_SUB), `第 ${i} 行得分列`).toBe(true);
    }
  });

  it('作品陈列架：已取消 9 小关缩略图拼接托盘（与 Figma P07 对齐）', () => {
    const h = finishHarness('wxgame.beads.test.dcp-finish-shelf');
    setMenuBitmapResolver(() => false);
    const cmds = render(h, { finishRowsShown: 2, finishRowPopScale: 1 });
    const { plate } = finishPanelLayout(2).shelf;
    const pw = plate.xMax - plate.xMin;
    const ph = plate.yMax - plate.yMin;
    expect(rects(cmds).some((c) => c.fill === DEFAULT_PALETTE.panel && c.x === plate.xMin && c.w === pw), '白纸陈列架残留').toBe(false);
    expect(rects(cmds).some((c) => c.fill === WOOD_CONTENT_BG && c.x === plate.xMin && c.w === pw && c.h === ph), '不再绘制底部 9 小关木托盘').toBe(false);
  });

  it('T-Fix-01/04①：月桂 blit 框 / 缺图腿环 cy±r / 9 行 rect 严格落回 content 盒（零越界，w/h>0）', () => {
    const h = finishHarness('wxgame.beads.test.dcp-finish-inbox');
    const content = computeDialogLayout('tall', 2, true).content;
    const inBox = (y: number, hh: number) => y >= content.y && y + hh <= content.y + content.h && hh > 0;
    // 真腿：月桂 blit 框（旧锚距底缘 top+28 被 `clipContent` 硬裁的回归钉）。
    setMenuBitmapResolver(() => true);
    const real = render(h, { finishRowsShown: 9, finishRowPopScale: 1, finishStars: [3, 3, 3, 3, 3, 3, 3, 3, 3] });
    const laurel = blits(real, DIALOG_CONTENT_TEXTURES.finishLaurel);
    expect(laurel, '真腿月桂 blit 恰 1').toHaveLength(1);
    expect(laurel[0]!.w, '月桂宽 > 0').toBeGreaterThan(0);
    expect(inBox(laurel[0]!.y, laurel[0]!.h), '月桂 blit 框 ∈ content 盒').toBe(true);
    // 缺图腿：荣誉外环 / 内盘 cy±r 落回 content 盒。
    setMenuBitmapResolver(() => false);
    const fake = render(h, { finishRowsShown: 9, finishRowPopScale: 1, finishStars: [3, 3, 3, 3, 3, 3, 3, 3, 3] });
    const rings = circles(fake).filter(
      (c) => c.r === FINISH_CONTENT_BAND.laurelFallbackR || c.r === FINISH_CONTENT_BAND.laurelFallbackInnerR,
    );
    expect(rings, '缺图腿外环+内盘在册').toHaveLength(2);
    for (const c of rings) {
      expect(inBox(c.y - c.r, c.r * 2), `环 cy±r ∈ content 盒 (r=${c.r})`).toBe(true);
    }
    // 9 行 rect 严格落回 content 盒（patch `finishStars` 撑满 9 关，免造 9 关流程）。
    const rowRects = rects(fake).filter(
      (c) => c.w === FINISH_CONTENT_BAND.rowW && Math.abs(c.h - FINISH_CONTENT_BAND.rowH) < 1,
    );
    expect(rowRects, '9 行全渲染').toHaveLength(9);
    for (const c of rowRects) {
      expect(c.w, '行宽 > 0').toBeGreaterThan(0);
      expect(inBox(c.y, c.h), '行 rect ∈ content 盒').toBe(true);
    }
  });
});

// ────────────────────────────────── Scenario 2 · P08a 回放结束（暗木框 + own-last 文案）

describe('WXG-T-1247 Scenario 2 · P08a 回放结束条', () => {
  const level = simpleTestLevel({ id: 2 });

  function replayCmds(source: 'own-last' | 'bot-demo'): readonly DrawCommand[] {
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.dcp-replay' });
    const model = {
      source,
      ended: true,
      playing: false,
      progress: 1,
      atMs: 1200,
      durationMs: 4000,
      speed: 1,
    } as unknown as ReplayViewModel;
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    renderReplayPage({ snapshot: h.game.snapshot, currentLevel: level, model }, DEFAULT_PALETTE, b);
    return b.end().commands;
  }

  it('own-last：暗胡桃木凹槽内容框 + 居中「本局回放已播完」（奶油白 + 深投影，hudSmall）', () => {
    setMenuBitmapResolver(() => false);
    const cmds = replayCmds('own-last');
    const content = computeDialogLayout('short', 2, false).content;
    expect(
      rects(cmds).some((c) => c.fill === WOOD_CONTENT_BG && c.w === content.w && c.h === content.h),
      'P08a 暗木凹槽内容框',
    ).toBe(true);
    const text = texts(cmds).find((t) => t.text === '本局回放已播完');
    expect(text, 'own-last 文案在册').toBeDefined();
    expect(text!.fill).toBe(WOOD_CONTENT_TEXT);
    expect(text!.font).toBe(UI_FONT.hudSmall);
    expect(text!.shadow, '深投影').toBeDefined();
    expect(texts(cmds).some((t) => t.text.startsWith('机器人完成'))).toBe(false);
  });

  it('bot-demo：显示「完成第 2 关 · 测试关」（关卡信息 + 关名），两态同一 contentFrame 档（对称）', () => {
    setMenuBitmapResolver(() => false);
    const cmds = replayCmds('bot-demo');
    const content = computeDialogLayout('short', 2, false).content;
    expect(rects(cmds).some((c) => c.fill === WOOD_CONTENT_BG && c.w === content.w && c.h === content.h)).toBe(true);
    expect(texts(cmds).some((t) => t.text === '完成第 2 关 · 测试关' && t.fill === WOOD_CONTENT_TEXT)).toBe(true);
    expect(texts(cmds).some((t) => t.text === '本局回放已播完')).toBe(false);
  });
});

// ────────────────────────────────── K-186 · P06 补间缩放不越界

// ────────────────────────────────── T-Fix-04② · play 页广告角标双腿（spec §3.2-5）

describe('WXG-T-1247 T-Fix-04② · play 页 adIcon 广告标双腿（WXG-T-1261 判据对齐方案 D）', () => {
  function playHarness(key: string): Harness {
    const h = createBeadsHarness({ saveKey: key });
    expect(h.game.phase).toBe('playing');
    return h;
  }
  /** 免费次数全耗尽 ⇒ 三卡全落豆价档；`trayCanExpand: false` 摘除 `btn_expand` 视频位。 */
  const PRICE_TIER = { powerupFreeUses: { windowRestore: 0, randomRestore: 0, trayRestore: 0 }, trayCanExpand: false };
  // 方案 D 实测档：btn_expand 左置广告指示 `iconSize = 32`（play-page 木钮腿；#12 放大）；
  // 道具卡角标 `badgeSize = POWERUP_BADGE_SIZE + 2 = 30`（位图腿 blit / 缺图腿矢量同尺寸）。
  const EXPAND_ICON = 32;
  const CARD_BADGE = POWERUP_BADGE_SIZE + 2;

  it('真腿：btn_expand adIcon blit 32²，免费卡零 adIcon（数字角标腿）', () => {
    const h = playHarness('wxgame.beads.test.dcp-play-ad-true');
    setMenuBitmapResolver(() => true);
    const icon = blits(render(h), DIALOG_CONTENT_TEXTURES.adIcon);
    expect(icon.length, '真腿 btn_expand adIcon blit ≥1').toBeGreaterThanOrEqual(1);
    for (const c of icon) {
      expect(c.w, 'adIcon 宽 = 32').toBe(EXPAND_ICON);
      expect(c.h, 'adIcon 高 = 32').toBe(EXPAND_ICON);
    }
  });

  it('豆价档（位图）：3 卡 adIcon blit 30²，零 adBadge 矢量 rect', () => {
    const h = playHarness('wxgame.beads.test.dcp-play-ad-price');
    setMenuBitmapResolver(() => true);
    const cmds = render(h, PRICE_TIER);
    const icon = blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon);
    expect(icon.length, '豆价档位图腿 3 卡 adIcon blit ≥3').toBeGreaterThanOrEqual(3);
    for (const c of icon) {
      expect(c.w, '卡角标 adIcon 宽 = 30').toBe(CARD_BADGE);
      expect(c.h, '卡角标 adIcon 高 = 30').toBe(CARD_BADGE);
    }
    const badges = rects(cmds).filter((c) => c.fill === DEFAULT_PALETTE.adBadge);
    expect(badges, '位图腿零 adBadge 矢量角标').toHaveLength(0);
  });

  it('假腿（缺图·豆价档）：零 adIcon blit，adBadge 30² 矢量 + ▶ 图元在册', () => {
    const h = playHarness('wxgame.beads.test.dcp-play-ad-false');
    setMenuBitmapResolver(() => false);
    const cmds = render(h, PRICE_TIER);
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon), '假腿零 adIcon blit').toHaveLength(0);
    const badges = rects(cmds).filter(
      (c) => c.fill === DEFAULT_PALETTE.adBadge && c.w === CARD_BADGE && c.h === CARD_BADGE,
    );
    expect(badges.length, '3 卡豆价矢量角标在册').toBeGreaterThanOrEqual(3);
    const glyphs = cmds.filter(
      (c) => c.kind === 'polygon' && (c as { fill?: unknown }).fill === POWERUP_BADGE_GLYPH,
    );
    expect(glyphs.length, '角标内 ▶ 播放图元在册').toBeGreaterThanOrEqual(3);
  });

  it('道具用尽（无广告能力）：不置灰图标、不重复显示「已用完」，仅右上角醒目「0」角标（零 adIcon）', () => {
    const h = playHarness('wxgame.beads.test.dcp-play-empty-no-ad');
    setMenuBitmapResolver(() => true);
    const cmds = render(h, { ...PRICE_TIER, powerupAdUsable: false });
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon)).toHaveLength(0);
    expect(texts(cmds).filter((t) => t.text === '已用完')).toHaveLength(0);
    expect(texts(cmds).filter((t) => t.text === '0')).toHaveLength(3);
    const zeroBadges = rects(cmds).filter(
      (c) => c.fill === DEFAULT_PALETTE.danger && c.w === CARD_BADGE && c.h === CARD_BADGE,
    );
    expect(zeroBadges).toHaveLength(3);
  });

  it('道具用尽（有广告能力）：不置灰图标、不叠「已用完」，仅右上角 adIcon', () => {
    const h = playHarness('wxgame.beads.test.dcp-play-empty-with-ad');
    setMenuBitmapResolver(() => true);
    const cmds = render(h, { ...PRICE_TIER, powerupAdUsable: true });
    expect(blits(cmds, DIALOG_CONTENT_TEXTURES.adIcon).length).toBeGreaterThanOrEqual(3);
    expect(texts(cmds).filter((t) => t.text === '已用完')).toHaveLength(0);
  });

  it('道具用尽点击弹出购买框：有广告出「看视频 + 豆子购买」，无广告只出「豆子购买」', () => {
    const h = playHarness('wxgame.beads.test.dcp-play-buy-ad-branch');
    h.game.setPowerupFreeDepleted({ windowRestore: true });
    h.game.usePowerup('windowRestore');
    expect(h.game.snapshot.buyConfirmPrice).toBeGreaterThan(0);
    const withAdTexts = texts(render(h, { buyConfirmAdUsable: true, buyConfirmModalState: 'open', buyConfirmProgress: 1 })).map((t) => t.text);
    expect(withAdTexts).toContain('看视频');
    expect(withAdTexts).toContain('豆子购买');
    const noAdTexts = texts(render(h, { buyConfirmAdUsable: false, buyConfirmModalState: 'open', buyConfirmProgress: 1 })).map((t) => t.text);
    expect(noAdTexts).not.toContain('看视频');
    expect(noAdTexts).toContain('豆子购买');
  });
});

describe('WXG-T-1247 K-186 —— P06 冲刺结算补间帧全部子件同轴缩放且不越牌框', () => {
  it('progress = 0.5 时全子件零非正宽高且落回缩放后牌框（模版自身 frame* 换算，⛔ 不钉内部缓动）', () => {
    const h = createBeadsHarness({ sprintTime: 120, saveKey: 'wxgame.beads.test.dcp-sprint-k186' });
    h.game.startSprint();
    expect(placeOne(h)).toBe(true);
    endSprint(h);
    setMenuBitmapResolver(() => false);
    const draw = (modalState: 'open' | 'opening', progress: number): readonly DrawCommand[] => {
      const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      builder.begin();
      buildBeadsFrame(builder, {
        ...h.game.snapshot,
        sprintSettleModalState: modalState,
        sprintSettleProgress: progress,
      }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
      return builder.end().commands;
    };
    const idle = draw('open', 1);
    const anim = draw('opening', 0.5);
    expect(anim.length).toBe(idle.length);
    // 圈定弹窗子件 = 静止帧落在 medium 牌框内的命令（身后 play 页 HUD 静止件在牌框外，
    // 不随弹窗缩放，⛔ 不参与）。buildBeadsFrame 直绘无路由容器（容器由 UiRoot.draw 发）。
    const plate0 = computeDialogLayout('medium', 2, false).plate;
    const inIdlePlate = (x: number, y: number, w: number, h: number): boolean =>
      x >= plate0.x - 2 && y >= plate0.y - 2 && x + w <= plate0.x + plate0.w + 2 && y + h <= plate0.y + plate0.h + 2;
    // 牌级矩形（底板/柔投影，≥ 静止 content 0.95 且非全屏遮罩）推导**缩放后**牌框 ⇒ 不依赖内部缓动采样。
    const content = computeDialogLayout('medium', 2, false).content;
    const isFullScreen = (w: number, hh: number) => w >= DESIGN_W - 1 && hh >= DESIGN_H - 1;
    const isPlateLevel = (w: number, hh: number) => !isFullScreen(w, hh) && w >= content.w * 0.95 && hh >= content.h * 0.95;
    const plate = rects(anim).filter((c) => isPlateLevel(c.w, c.h));
    expect(plate.length, '缩放牌框矩形在册').toBeGreaterThan(0);
    const tol = 8; // 描边/圆角光栅余量
    const bxMin = Math.min(...plate.map((c) => c.x)) - tol;
    const bxMax = Math.max(...plate.map((c) => c.x + c.w)) + tol;
    const byMin = Math.min(...plate.map((c) => c.y)) - tol;
    const byMax = Math.max(...plate.map((c) => c.y + c.h)) + tol;
    for (let i = 0; i < anim.length; i += 1) {
      const a = anim[i]!;
      const b = idle[i]!;
      expect(a.kind).toBe(b.kind);
      if (a.kind === 'rect' || a.kind === 'blit') {
        const bi = b as typeof a;
        const label = `cmd#${i} ${a.kind} fill=${(a as { fill?: string }).fill ?? ''}`;
        expect(a.w, `${label} w > 0`).toBeGreaterThan(0);
        expect(a.h, `${label} h > 0`).toBeGreaterThan(0);
        if (!isPlateLevel(a.w, a.h) && inIdlePlate(bi.x, bi.y, bi.w, bi.h)) {
          expect(
            a.x >= bxMin && a.x + a.w <= bxMax && a.y >= byMin && a.y + a.h <= byMax,
            `${label} 越牌框 box=[${bxMin},${bxMax}]×[${byMin},${byMax}] got=[${a.x},${a.y},${a.w},${a.h}] idle=[${bi.x},${bi.y},${bi.w},${bi.h}]`,
          ).toBe(true);
        }
      } else if (a.kind === 'text') {
        const bt = b as typeof a;
        if (inIdlePlate(bt.x, bt.y, 0, 0)) {
          expect(
            a.x >= bxMin && a.x <= bxMax && a.y >= byMin && a.y <= byMax,
            `cmd#${i} text 越牌框`,
          ).toBe(true);
        }
      }
    }
  });
});

// ────────────────────────────────── Scenario 3 · 外壳零改动

describe('WXG-T-1247 Scenario 3 —— 通用外壳零改动', () => {
  it('DIALOG_PRESETS / DIALOG_BUTTON_ROW 保持冻结且数值与 spec §3.1 一致（零 diff）', () => {
    expect(Object.isFrozen(DIALOG_PRESETS)).toBe(true);
    expect(Object.isFrozen(DIALOG_BUTTON_ROW)).toBe(true);
    expect(DIALOG_PRESETS.tall.w).toBe(581);
    expect(DIALOG_PRESETS.tall.h).toBe(1044);
    expect(DIALOG_PRESETS.medium.contentTopInset).toBe(140);
    expect(DIALOG_BUTTON_ROW.btnH).toBe(76);
    expect(DIALOG_BUTTON_ROW.two.w).toBe(216);
    expect(DIALOG_BUTTON_ROW.two.gap).toBe(24);
    expect(DIALOG_BUTTON_ROW.three.w).toBe(146);
  });
});
