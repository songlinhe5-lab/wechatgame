/**
 * P3 补原型：① 按下态（`snap.pressedButton` + 控件矩阵「按下」列）；② S7 作品陈列条（EP12-S7）；
 * ③ 主菜单按下态（`MetaViewData.pressed`）。
 *
 * 判据来源：screens.md 控件矩阵（T3 木 = 换 `woodFacePressed`、T1 纸 = 换 `cardPressed`、
 * 下沉 y+2、`reduceMotion` 只换面）；screens.md S5（陈列条：格 ≤160、条宽 ≤560、彩带禁飞带外、零热区）。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand as RenderCommand } from '@wxgame/framework';
import {
  DESIGN_H,
  DESIGN_W,
  FINISH_CONTENT_BAND,
  GEAR_HIT_SIZE,
  HUD_BAND,
  UI_PRESS_SINK,
} from '../src/config/tuning.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { finishPanelLayout } from '../src/systems/finish-panel.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, mixWith } from '../src/view/palette.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { buildMetaView, hitTestMeta, metaLayout, type MetaViewData } from '../src/view/meta-view.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { createBeadsHarness, simpleTestLevel, advancePastClearWave, type Harness } from './helpers.js';
import { renderPlayFrame } from '../src/ui/play-binding.js';

const STEP = 1 / 60;

/** 3662fa03 渐变化对齐：`wood-controls.ts::drawSmoothVerticalGradient` 的 12 段 stop 色集合
 * （同参同序推导 ⇒ 色改只动 `WOOD_CONTROL_INK` 单源，⛔ 复制字面色值）。 */
function gradStops(top: string, mid: string, bot: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    const t = (i + 0.5) / 12;
    out.push(t < 0.5 ? mixWith(top, mid, t * 2) : mixWith(mid, bot, (t - 0.5) * 2));
  }
  return out;
}

function frameOf(h: Harness): readonly RenderCommand[] {
  const b = new RenderModelBuilder(DESIGN_W, h.services.viewport.designHeight);
  b.begin();
  buildBeadsFrame(b, h.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return b.end().commands;
}

/** 真输入链一帧（同 board-input-timing.test.ts 判例）。 */
function input(h: Harness, phase: 'down' | 'move' | 'up' | null, dx = 0, dy = 0): void {
  h.input.beginFrame();
  if (phase) {
    const s = { x: 0, y: 0 };
    h.services.viewport.designToScreen(s, dx, dy);
    h.input.push({ id: 1, x: s.x, y: s.y, phase, time: 0 });
  }
  h.game.update(STEP);
  h.input.endFrame(STEP);
  renderPlayFrame(h.game, new RenderModelBuilder(DESIGN_W, DESIGN_H)); // 同步快照
}

function pausedHarness(key: string): Harness {
  const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key });
  h.advance(STEP);
  h.game.tapDesign(GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2);
  h.advance(1);
  expect(h.game.phase).toBe('paused');
  return h;
}

function fillBoard(h: Harness): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      h.game.selectTraySlot(h.game.giveTrayBead(grid.requiredColor(r, c)));
      h.game.tapGridCell(r, c);
    }
  }
}

describe('P3 · 面板按下态（snap.pressedButton）', () => {
  // T1 纸钮：v1.8（WXG-T-934）起暂停面板只剩次级钮 `go-menu`（纸面材质）；
  // 按下只亮按下态、抬起才提交，且本夹具未挂 menu 回调 ⇒ 适合钉换面而不改相位。
  const paper = pausePanelLayout('normal').buttons.find((b) => b.id === 'go-menu')!;
  const cx = (paper.rect.xMin + paper.rect.xMax) / 2;
  const cy = (paper.rect.yMin + paper.rect.yMax) / 2;

  it('按住 → 命中钮 id 入快照；抬起 → null；面板外按住 → null', () => {
    const h = pausedHarness('wxgame.beads.test.p3-press');
    input(h, 'down', cx, cy);
    expect(h.game.snapshot.pressedButton).toBe('go-menu');
    input(h, 'move', cx, cy);
    expect(h.game.snapshot.pressedButton).toBe('go-menu');
    input(h, 'up', cx, cy);
    expect(h.game.snapshot.pressedButton).toBeNull();
    input(h, 'down', 5, 5);
    expect(h.game.snapshot.pressedButton).toBeNull();
  });

  it('主钮抬起才提交：按住帧仍在 PAUSED（按下态已亮），抬起帧才切相位（WXG-T-295）', () => {
    const h = pausedHarness('wxgame.beads.test.p3-press-commit');
    const r = pausePanelLayout('normal').buttons.find((b) => b.id === 'resume')!.rect;
    const cx0 = (r.xMin + r.xMax) / 2;
    const cy0 = (r.yMin + r.yMax) / 2;
    input(h, 'down', cx0, cy0);
    // 旧行为「按下即提交 ⇒ 本帧相位已切走」；v2.13 起提交后移到抬起帧，本帧只亮按下态。
    expect(h.game.phase).toBe('paused');
    expect(h.game.snapshot.pressedButton).toBe('resume');
    input(h, 'up', cx0, cy0);
    expect(h.game.phase).toBe('playing');
    // 抬起提交那帧手指已离开 ⇒ 按下态同帧灭（旧「面板淡出期内续亮到淡完」的承载理由随时基
    // 消解：切相位与起淡出现发生在同一抬起帧，而该帧 `isDown` 已为 false）。
    expect(h.game.snapshot.pressedButton).toBeNull();
  });

  it('视觉：木面钮换 HI 高亮面并下沉 UI_PRESS_SINK；reduceMotion 只换面不位移（包 3 模版木面族）', () => {
    const h = pausedHarness('wxgame.beads.test.p3-press-view');
    // 3662fa03 渐变化：`drawWoodActionButton` 12 段 strip ⇒ 钮内不再存在 fill == cancelHiMid
    // 的整段 rect；按下态判据改 = 「钮位 x 存在 fill ∈ cancelHi 渐变 stop 色集合的 rect」。
    const cancelHiStops = gradStops(WOOD_CONTROL_INK.cancelHiTop, WOOD_CONTROL_INK.cancelHiMid, WOOD_CONTROL_INK.cancelHiBot);
    const cancelStops = gradStops(WOOD_CONTROL_INK.cancelTop, WOOD_CONTROL_INK.cancelBg, WOOD_CONTROL_INK.cancelBot);
    const face = (cmds: readonly RenderCommand[], stops: string[]) =>
      cmds.find((c) => c.kind === 'rect' && c.fill !== undefined && stops.includes(c.fill) && Math.abs(c.x - paper.rect.xMin) < 1);
    expect(face(frameOf(h), cancelHiStops)).toBeUndefined();

    input(h, 'down', cx, cy);
    const pressed = face(frameOf(h), cancelHiStops);
    expect(pressed).toBeDefined();
    // 下沉判据：按下帧 HI strip 相对未按下帧 Normal strip（两帧钮几何同构 ⇒ 同序首枚
    // 中带 strip 同位），下沉 UI_PRESS_SINK；reduceMotion 帧 HI 面仍在未按下位。
    const idle = { ...h.game.snapshot, pressedButton: null };
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    buildBeadsFrame(b, idle, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const base = face(b.end().commands, cancelStops);
    expect(base).toBeDefined();

    const still = { ...h.game.snapshot, reduceMotion: true };
    const b2 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b2.begin();
    buildBeadsFrame(b2, still, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const rm = face(b2.end().commands, cancelHiStops);
    expect(rm).toBeDefined();
    expect((pressed as { y: number }).y).toBeCloseTo((base as { y: number }).y - UI_PRESS_SINK, 5);
    expect((rm as { y: number }).y).toBeCloseTo((base as { y: number }).y, 5);
  });

  it('结算面板木主钮按下 ⇒ confirm 高亮渐变组（包 3 模版木面族）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel(), simpleTestLevel({ id: 2 })], saveKey: 'wxgame.beads.test.p3-press-clear' });
    fillBoard(h);
    advancePastClearWave(h);
    const r = clearPanelLayout({ lastLevel: false }).buttons.find((b) => b.id === 'next')!.rect;
    input(h, 'down', (r.xMin + r.xMax) / 2, (r.yMin + r.yMax) / 2);
    expect(h.game.snapshot.pressedButton).toBe('next');
    // 3662fa03 渐变化：模版钮按下 = `confirmHi*` 12 段渐变组（wood-controls 单源），
    // 不再是 palette.woodFacePressed 换面，也没有 fill == confirmHiMid 的整段中带面
    // ⇒ 判据改 = 「存在 fill ∈ confirmHi 渐变 stop 色集合的 rect」。
    const confirmHiStops = gradStops(WOOD_CONTROL_INK.confirmHiTop, WOOD_CONTROL_INK.confirmHiMid, WOOD_CONTROL_INK.confirmHiBot);
    expect(frameOf(h).some((c) => c.kind === 'rect' && c.fill !== undefined && confirmHiStops.includes(c.fill))).toBe(true);
  });
});

describe('P3 · 通关星级总览行铺满内容区（无底部 9 小关陈列架）', () => {
  it.each([1, 8, 9])('%i 关：总览行全部入牌内内容带（不压按钮，不再绘制陈列架）', (n) => {
    const L = finishPanelLayout(n);
    expect(L.rows).toHaveLength(n);
    const lastRowBottom = L.rows[L.rows.length - 1]!.y - FINISH_CONTENT_BAND.rowH / 2;
    const firstRowTop = L.rows[0]!.y + FINISH_CONTENT_BAND.rowH / 2;
    expect(firstRowTop).toBeLessThanOrEqual(L.panel.yMax);
    expect(lastRowBottom).toBeGreaterThanOrEqual(L.panel.yMin);
    for (const b of L.buttons) expect(lastRowBottom).toBeGreaterThanOrEqual(b.rect.yMax);
  });
});

describe('P3 · 主菜单按下态（MetaViewData.pressed）', () => {
  it('shell：按住 ⇒ pressed = 命中钮（不派发）；抬到同一钮才派发并清按下态（WXG-T-295）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.p3-menu' });
    const shell = new BeadsShell({ clock: () => 0, metaKey: 'wxgame.beads.test.p3-menu-meta', initialScreen: 'menu', play: { levels: [simpleTestLevel()] } });
    shell.init(h.services);
    const gear = metaLayout('none', undefined, shell.menuAnchors).buttons.find((b) => b.id === 'open-settings')!;
    const gx = gear.box.x + gear.box.w / 2;
    const gy = gear.box.y + gear.box.h / 2;
    const s = { x: 0, y: 0 };
    h.services.viewport.designToScreen(s, gx, gy);
    const data = (shell as unknown as { _viewData: MetaViewData })._viewData;

    h.input.beginFrame();
    h.input.push({ id: 1, x: s.x, y: s.y, phase: 'down', time: 0 });
    shell.update(STEP);
    h.input.endFrame(STEP);
    // 旧行为本帧已按「按下即提交」切到 settings（pressed 按新 overlay 求）；v2.13 起抬起才提交
    // ⇒ 本帧 overlay 未动，pressed 按**当前（未切）**overlay 的同一钮。
    expect(shell.overlay).toBe('none');
    // P3-C4：壳层命中腿改传全参（15 参）⇒ layout 缓存桶与本行缺省参腿不同源，
    // 引用不再同一但字段逐值相等 ⇒ 改深比较（断言语义不削弱： pressed 仍必等于该坐标命中钮）。
    expect(data.pressed).toEqual(hitTestMeta('none', gx, gy, shell.menuAnchors));

    h.input.beginFrame();
    h.input.push({ id: 1, x: s.x, y: s.y, phase: 'up', time: 0 });
    shell.update(STEP);
    h.input.endFrame(STEP);
    expect(shell.overlay).toBe('settings');
    expect(data.pressed).toBeNull();
  });

  it('视图：程序化 CTA 按下 ⇒ woodFacePressed + 下沉；reduceMotion 不位移', () => {
    const base: MetaViewData = {
      stamina: 5, staminaMax: 5, coins: 0, overlay: 'none', signinDay: 0, canClaim: false,
      bgmMuted: false, sfxMuted: false, reduceMotion: false, largeText: false, vibrate: true, debugInfo: false, debugGuides: false,
      beadStyle: 'facet-4', beadSize: 'm' as MetaViewData['beadSize'], skinId: 'default',
      levelCount: 0, currentLevelIndex: 0, maxUnlockedLevel: 1, starsByLevel: [], wallSlots: [], wallLevels: [],
      carouselLevel: undefined,
    };
    const start = metaLayout('none').buttons.find((b) => b.id === 'start')!;
    const draw = (d: MetaViewData) => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      buildMetaView(b, d, DEFAULT_PALETTE);
      return b.end().commands;
    };
    const face = (cmds: readonly RenderCommand[], fill: string) =>
      cmds.find((c) => c.kind === 'rect' && c.fill === fill && c.x === start.box.x);
    const idle = face(draw(base), DEFAULT_PALETTE.accentPrimary)!;
    const down = face(draw({ ...base, pressed: start }), DEFAULT_PALETTE.woodFacePressed)!;
    expect(down).toBeDefined();
    expect((down as { y: number }).y).toBe((idle as { y: number }).y - UI_PRESS_SINK);
    const still = face(draw({ ...base, pressed: start, reduceMotion: true }), DEFAULT_PALETTE.woodFacePressed)!;
    expect((still as { y: number }).y).toBe((idle as { y: number }).y);
  });
});
