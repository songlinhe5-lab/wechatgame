/**
 * `WXG-T-1222` 包 3 · 回归门（spec `beads-dialog-template-play §6` Scenario 1–4）。
 *
 * 判据口径：几何 = `computeDialogLayout` 静止态单源（命中与绘制同源，§20-4）；
 * 静态零残留 = 全仓 `src/**` 机械扫描（kit 白名单外禁直调 chrome 四件套 / 零内联遮罩）；
 * 动效 = `sampleDialogMotion` Q 弹包络 + `reduceMotion` 零缩放；遮罩 = 平级前置
 * `{name}:scrim` 容器（真帧取证 pause，其余容器 id 扫描 + 既有专项套件守交互腿）。
 * 高屏档（750×1625）居中判据承 `dialog-center.test.ts`（WXG-T-323）。
 */
import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  checkUiContainerOrder,
  createRng,
  type DrawCommand,
  type EventMap,
  type GameServices,
  type RectCommand,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import {
  CLEAR_PANEL_DELAY_MS,
  DESIGN_H,
  DESIGN_W,
  FINISH_SHELF,
  GEAR_HIT_SIZE,
  HUD_BAND,
  TOUCH_MIN,
  dialogShiftY,
  liveDesignHeight,
  powerupBuyPrice,
  setLiveDesignHeight,
} from '../src/config/tuning.js';
import {
  DIALOG_BUTTON_ROW,
  DIALOG_SCRIM,
  computeDialogLayout,
  resetDialogLayoutCache,
  sampleDialogMotion,
  DIALOG_MOTION_IDLE,
  type DialogBox,
} from '../src/config/tuning/dialog.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { drawDialogTemplate } from '../src/view/dialog-template.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { UI_FONT, scrimFill } from '../src/view/ui-theme.js';
// `T-Fix-01`：木面内容框（`contentFrame: true` 档）内文字统一奶油白 + 深投影（真帧取证断言用）。
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from '../src/view/wood-controls.js';
import { renderReplayPage } from '../src/view/replay-page.js';
import { createReplayViewModel } from '../src/replay/view-model.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { pausePanelLayout, type PanelRect } from '../src/systems/pause-panel.js';
import { failConfirmLayout, failPanelLayout, hitFailConfirm } from '../src/systems/fail-panel.js';
import { buyConfirmLayout, hitBuyConfirm } from '../src/systems/buy-confirm-panel.js';
import { clearDialogFrame, clearPanelLayout, hitClearPanel } from '../src/systems/clear-panel.js';
import { hitSprintSettle, sprintSettleLayout } from '../src/systems/sprint-settle.js';
import { finishPanelLayout, hitFinishPanel } from '../src/systems/finish-panel.js';
import { hitReplayPage } from '../src/systems/replay-transport.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

/** 剥注释（扫描口径与 `check-architecture.mjs::stripComments` 对齐，⛔ 注释里提及不算命中）。 */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/** 全量 `src/**` 相对路径（仅 `.ts`）。 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

const ALL_SRC = walk(SRC_ROOT).map((p) => p.slice(SRC_ROOT.length + 1));
const readCode = (rel: string): string => stripComments(readFileSync(join(SRC_ROOT, rel), 'utf8'));

/** chrome 四件套 kit 白名单（与 `check-architecture.mjs §20-1` 同一口径，双门互证）。 */
const KIT_FILES = new Set([
  'view/ui-theme.ts',
  'view/palette.ts',
  'view/modal-frame.ts',
  'view/dialog-shell.ts',
  'view/dialog-template.ts',
]);

const DIRECT_CHROME = /drawDialog(?:Plate|Title|Close|ActionButton)\s*\(/;

const center = (r: { xMin: number; yMin: number; xMax: number; yMax: number }) => ({
  x: (r.xMin + r.xMax) / 2,
  y: (r.yMin + r.yMax) / 2,
});

/** `DialogBox` → 同构 `PanelRect`（y-up 下缘锚口径一致）。 */
const boxToRect = (b: DialogBox): PanelRect => ({ xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h });

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 0.5;
const sameRect = (a: PanelRect | undefined, b: PanelRect | undefined): boolean =>
  a !== undefined && b !== undefined &&
  near(a.xMin, b.xMin) && near(a.yMin, b.yMin) && near(a.xMax, b.xMax) && near(a.yMax, b.yMax);

/**
 * 八弹窗几何表（spec §6 Scenario 1 全量切入）：`dlg()` = 模版预设静止态布局，
 * `layout()` = 面板系统布局（panel / 底钮行 / 叉框须与之同源）。
 */
const ROWS: readonly {
  readonly name: string;
  readonly dlg: () => ReturnType<typeof computeDialogLayout>;
  readonly layout: () => { readonly panel: PanelRect; readonly buttons: readonly { readonly rect: PanelRect }[] };
  readonly close: boolean;
}[] = [
  { name: 'pause', dlg: () => computeDialogLayout('medium', 2, true), layout: () => pausePanelLayout('normal'), close: true },
  { name: 'timeout(revive)', dlg: () => computeDialogLayout('medium', 2, true), layout: () => failPanelLayout(true), close: true },
  { name: 'timeout(retry-only)', dlg: () => computeDialogLayout('short', 2, true), layout: () => failPanelLayout(false), close: true },
  { name: 'giveUpConfirm', dlg: () => computeDialogLayout('short', 2, true), layout: () => { const l = failConfirmLayout(); return { panel: l.plate, buttons: l.buttons }; }, close: true },
  { name: 'buyConfirm', dlg: () => computeDialogLayout('short', 2, true), layout: () => buyConfirmLayout(), close: true },
  { name: 'clear', dlg: () => clearDialogFrame(), layout: () => clearPanelLayout({ lastLevel: false }), close: false },
  { name: 'sprint-settle', dlg: () => computeDialogLayout('medium', 2, false), layout: () => sprintSettleLayout(), close: false },
  { name: 'finish', dlg: () => computeDialogLayout('tall', 2, true), layout: () => finishPanelLayout(9), close: true },
];

/** 底钮行过滤：hit 框 = `216/146 × 88`（`DIALOG_BUTTON_ROW` 两档 × `hitMinH`），按 x 升序。 */
function bottomRow(rects: readonly PanelRect[], dlg?: ReturnType<typeof computeDialogLayout>): PanelRect[] {
  return rects
    .filter(
      (r) =>
        near(r.yMax - r.yMin, DIALOG_BUTTON_ROW.hitMinH) &&
        (dlg
          ? dlg.buttons.some((b) => near(r.xMax - r.xMin, b.hit.w))
          : near(r.xMax - r.xMin, DIALOG_BUTTON_ROW.two.w) || near(r.xMax - r.xMin, DIALOG_BUTTON_ROW.three.w)),
    )
    .sort((a, b) => a.xMin - b.xMin);
}

function expectTemplateAligned(row: (typeof ROWS)[number]): void {
  const dlg = row.dlg();
  const L = row.layout();
  // ① 底板 = 模版 plate（三档预设 + dialogShiftY 逐机位移）。
  expect(sameRect(L.panel, boxToRect(dlg.plate)), `${row.name} panel ≡ dlg.plate`).toBe(true);
  // ② 底板严格居中（水平 DESIGN_W/2；垂直 = 实际设计高一半）。
  const pc = center(L.panel);
  expect(Math.abs(pc.x - DESIGN_W / 2), `${row.name} plate 水平居中`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(pc.y - liveDesignHeight() / 2), `${row.name} plate 垂直居中`).toBeLessThanOrEqual(0.5);
  // ③ 底钮行 = 模版 hit 框同源（仅对有钮档逐框对拍；timeout 0 钮档底行由内容腿自由锚定）。
  if (dlg.buttons.length > 0) {
    const bottom = bottomRow(L.buttons.map((b) => b.rect), dlg);
    expect(bottom, `${row.name} 底钮行数`).toHaveLength(dlg.buttons.length);
    for (let i = 0; i < dlg.buttons.length; i++) {
      expect(sameRect(bottom[i]!, boxToRect(dlg.buttons[i]!.hit)), `${row.name} 钮[${i}] hit ≡ dlg`).toBe(true);
      expect(dlg.buttons[i]!.hit.h, `${row.name} 钮[${i}] 热区 ≥88`).toBeGreaterThanOrEqual(TOUCH_MIN);
    }
  }
}

afterEach(() => {
  setLiveDesignHeight(DESIGN_H);
  resetDialogLayoutCache();
});

describe('包 3 回归门 · Scenario 1 全量切入与静态零残留', () => {
  it('非 kit 文件零 chrome 四件套直调；view-model 零 dialog-shell import（§20-1 机械守双门）', () => {
    for (const rel of ALL_SRC) {
      if (KIT_FILES.has(rel)) continue;
      expect(DIRECT_CHROME.test(readCode(rel)), `${rel} 直调四件套`).toBe(false);
    }
    expect(/from\s+['"].*dialog-shell/.test(readCode('view/view-model.ts')), 'view-model 零 dialog-shell import').toBe(false);
  });

  // `[WXG-T-1222 后续 · §20-1 收口]` 结算两张特化钮（回放 / 2× 领豆）改由 kit 代画：
  // 金样 `clear` 态已证「可见两枚 = 命令流逐字等价」，本例守另一腿 = 隐藏门与时序。
  it('kit 代画特化钮：visible=false 零命令，可见时紧跟内容腿且先于底钮行', () => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawDialogTemplate(
      b,
      DEFAULT_PALETTE,
      computeDialogLayout('medium', 1, false),
      {
        titleKey: 'clear',
        title: '通关',
        buttons: [{ label: '确定', variant: 'confirm' }],
        extraButtons: [
          { label: '甲', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.label, x: 40, y: 300, w: 120, h: 56, visible: true },
          { label: '乙', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.label, x: 40, y: 200, w: 120, h: 56, visible: false },
        ],
      },
      (bb) => {
        bb.rect(1, 1, 2, 2, { fill: '#ff0000' });
      },
    );
    const cmds = b.end().commands;
    const textAt = (t: string): number =>
      cmds.findIndex((c) => c.kind === 'text' && (c as { text?: string }).text === t);
    expect(textAt('乙'), '隐藏钮零命令（不占位不绘）').toBe(-1);
    const anchor = cmds.findIndex((c) => c.kind === 'rect' && (c as { fill?: string }).fill === '#ff0000');
    const jia = textAt('甲');
    expect(jia, '可见钮已绘').toBeGreaterThan(-1);
    expect(anchor, '特化钮在内容腿之后').toBeLessThan(jia);
    expect(jia, '特化钮在底钮行之前').toBeLessThan(textAt('确定'));
  });

  it('8 弹窗宿主全部经 drawDialogTemplate 且零内联遮罩（遮罩全走平级前置容器）', () => {
    for (const rel of ['view/view-model.ts', 'view/timeout-view.ts', 'view/replay-page.ts']) {
      const code = readCode(rel);
      expect(code.includes('drawDialogTemplate('), `${rel} 切模版`).toBe(true);
      expect(code.includes('drawModalScrim('), `${rel} 零内联遮罩`).toBe(false);
    }
  });

  it('标题恒暖杏金 #F9D8A7 64px（模版缺图腿单源）', () => {
    expect(DEFAULT_PALETTE.clearTitleInk).toBe('#F9D8A7');
    expect(UI_FONT.detailTitle).toContain('64px');
  });

  it('底板与底钮行 = computeDialogLayout 同源（八弹窗逐行对拍）', () => {
    for (const row of ROWS) expectTemplateAligned(row);
  });

  it('叉显隐规则：finish 与 buyConfirm 有叉框（= closeHit 单源），pause/timeout/giveUpConfirm/clear/sprint 隐叉', () => {
    const finishClose = finishPanelLayout(9).closeRect;
    const finishWant = boxToRect(computeDialogLayout('tall', 2, true).closeHit!);
    expect(sameRect(finishClose, finishWant), 'finish closeRect ≡ closeHit').toBe(true);
    const buyClose = buyConfirmLayout().closeRect;
    const buyWant = boxToRect(computeDialogLayout('short', 2, true).closeHit!);
    expect(sameRect(buyClose, buyWant), 'buyConfirm closeRect ≡ closeHit').toBe(true);
    for (const [name, got] of [
      ['pause', pausePanelLayout('normal').closeRect],
      ['giveUpConfirm', failConfirmLayout().closeRect],
    ] as [string, PanelRect][]) {
      expect(got.xMax - got.xMin, `${name} 隐叉`).toBe(0);
    }
    for (const revive of [true, false] as const) {
      const L = failPanelLayout(revive);
      expect(L.dismissHitRect.xMax - L.dismissHitRect.xMin, `timeout(${revive}) 隐叉`).toBe(0);
    }
    // 隐叉档：面板布局不暴露任何叉框（强决策弹窗无关闭出口）。
    expect((clearPanelLayout({ lastLevel: false }) as unknown as Record<string, unknown>).closeRect).toBeUndefined();
    expect((sprintSettleLayout() as unknown as Record<string, unknown>).closeRect).toBeUndefined();
  });
});

describe('包 3 回归门 · Scenario 2 高屏居中与命中同源', () => {
  it('750×1625 高屏：八弹窗底板仍居中于 liveDesignHeight()/2，底钮行热区 ≥88', () => {
    setLiveDesignHeight(1625);
    expect(dialogShiftY()).toBeGreaterThan(0);
    for (const row of ROWS) expectTemplateAligned(row);
  });

  it('B/C 类强决策弹窗无右上叉：pause/giveUpConfirm 点原叉区无关闭响应；buyConfirm 右上叉返 buy-cancel', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.dtpl-play-pause' });
    h.advance(1 / 60);
    expect(h.game.tapDesign(GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2)).toBe(true);
    expect(h.game.phase).toBe('paused');
    const medClose = center(boxToRect(computeDialogLayout('medium', 2, true).closeHit!));
    h.game.tapDesign(medClose.x, medClose.y);
    expect(h.game.phase).toBe('paused');
    const shortClose = center(boxToRect(computeDialogLayout('short', 2, true).closeHit!));
    expect(hitBuyConfirm(shortClose.x, shortClose.y)).toBe('buy-cancel');
    expect(hitFailConfirm(shortClose.x, shortClose.y)).toBeNull();
  });

  it('结算类强决策弹窗牌外点击零响应（input-control §2.3）', () => {
    const probes: [string, (x: number, y: number) => unknown, PanelRect][] = [
      ['clear', (x, y) => hitClearPanel(x, y, { lastLevel: false }), clearPanelLayout({ lastLevel: false }).panel],
      ['sprint-settle', hitSprintSettle, sprintSettleLayout().panel],
      ['finish', hitFinishPanel, finishPanelLayout(9).panel],
      ['giveUpConfirm', (x, y) => hitFailConfirm(x, y), failConfirmLayout().plate],
      ['buyConfirm', (x, y) => hitBuyConfirm(x, y), buyConfirmLayout().panel],
    ];
    for (const [name, hit, panel] of probes) {
      expect(hit(panel.xMin - 40, panel.yMin - 40), `${name} 牌外左下`).toBeNull();
      expect(hit(panel.xMax + 40, panel.yMax + 40), `${name} 牌外右上`).toBeNull();
    }
    // 回放结束条：条外零响应（ended=true 双钮之外）。
    const dlg = computeDialogLayout('short', 2, false);
    expect(hitReplayPage(dlg.plate.x - 40, dlg.plate.y - 40, true)).toBeNull();
  });
});

describe('包 3 回归门 · Scenario 3 Q 弹动效与平级前置遮罩', () => {
  it('入场中途 Q 弹过冲（scale > 1）；reduceMotion 零缩放；稳态 = IDLE 原引用', () => {
    let peak = 0;
    for (let p = 0.05; p < 1; p += 0.05) {
      peak = Math.max(peak, sampleDialogMotion('opening', p, false).scale);
    }
    expect(peak, 'Q 弹过冲').toBeGreaterThan(1);
    expect(sampleDialogMotion('opening', 0.5, true).scale).toBe(1); // reduceMotion：零缩放纯淡入淡出
    expect(sampleDialogMotion('open', 1, false)).toBe(DIALOG_MOTION_IDLE);
  });

  it('八组平级前置 `{name}:scrim` 容器接线在册（6 路由 + buy + replay-end）', () => {
    // UiRoot 对声明 `scrimAlpha` 的路由统一发 `` `${route.name}:scrim` `` 平级前置容器。
    expect(readCode('ui/ui-root.ts').includes('beginContainer(`${route.name}:scrim`)')).toBe(true);
    const binder = readCode('ui/phase-route-binder.ts');
    for (const id of ['pause', 'clear', 'fail', 'sprint-settle', 'finish', 'rank']) {
      expect(binder.includes(`'${id}'`), `路由 ${id}`).toBe(true);
    }
    expect(readCode('view/view-model.ts').includes("'buy:scrim'")).toBe(true);
    expect(readCode('view/replay-page.ts').includes("'replay-end:scrim'")).toBe(true);
    // buy 容器受 `buyConfirmPrice > 0` 门控（Scenario 4-③ 静态侧）。
    expect(readCode('view/view-model.ts').includes('snap.buyConfirmPrice > 0')).toBe(true);
  });

  it('真帧取证（pause）：`pause:scrim` 平级前置 + 遮罩在册 + 结构门零报错', () => {
    const rig = makeShellRig();
    expect(rig.startGame()).toBe(true);
    expect(rig.playPhase()).toBe('playing');
    rig.update(0.5); // 开局装配/入场走完 ⇒ 齿轮可点
    // 高屏 rig：HUD 带随 `snap.hudDy` 整体上移（1334 档真源 + 顶部净空），y 须加同款位移。
    const tapped = rig.tapDesign(
      GEAR_HIT_SIZE / 2,
      (HUD_BAND.yMin + HUD_BAND.yMax) / 2 + rig.hudDy(),
    );
    expect(tapped).toBe(true);
    expect(rig.playPhase()).toBe('paused');
    rig.update(0.25); // Q 弹入场走完（250ms > enterMs 200ms）⇒ 遮罩满浓度
    const cmds = rig.frame();
    const scrimAt = cmds.findIndex((c) => c.kind === 'container' && c.id === 'pause:scrim');
    const panelAt = cmds.findIndex((c) => c.kind === 'container' && c.id === 'pause');
    expect(scrimAt, '`pause:scrim` 容器在册').toBeGreaterThan(-1);
    expect(panelAt, '`pause` 容器在册且平级前置').toBeGreaterThan(scrimAt);
    const scrimRect = cmds.findIndex(
      (c, i) => i > scrimAt && i < panelAt && c.kind === 'rect' &&
        (c as RectCommand).fill === scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.normal),
    );
    expect(scrimRect, '深蓝灰遮罩落 `pause:scrim` 内（满浓度 0.5）').toBeGreaterThan(scrimAt);
    expect(checkUiContainerOrder(cmds)).toEqual([]);
  });
});

describe('包 3 回归门 · Scenario 4 边界态', () => {
  it.each([1, 8, 9, 12])('finish levelCount=%i：布局零抛错、货架格 ≤ cellMax 且零热区', (n) => {
    const L = finishPanelLayout(n);
    expect(L.rows.length).toBe(n);
    for (const c of L.shelf.cells) {
      expect(c.xMax - c.xMin).toBeLessThanOrEqual(FINISH_SHELF.cellMax);
      expect(hitFinishPanel((c.xMin + c.xMax) / 2, (c.yMin + c.yMax) / 2)).toBeNull();
    }
  });

  it('clear：无录像 / 2× 不可用 ⇒ 特化钮零热区；可用 ⇒ 命中同源', () => {
    const L = clearPanelLayout({ lastLevel: false });
    const rc = center(L.buttons.find((b) => b.id === 'replay')!.rect);
    const dc = center(L.buttons.find((b) => b.id === 'double-coins')!.rect);
    expect(hitClearPanel(rc.x, rc.y, { lastLevel: false, showReplay: false, showDoubleCoins: true })).toBeNull();
    expect(hitClearPanel(dc.x, dc.y, { lastLevel: false, showReplay: true, showDoubleCoins: false })).toBeNull();
    expect(hitClearPanel(rc.x, rc.y, { lastLevel: false, showReplay: true, showDoubleCoins: false })).toBe('replay');
    expect(hitClearPanel(dc.x, dc.y, { lastLevel: false, showReplay: false, showDoubleCoins: true })).toBe('double-coins');
  });

  it('replay ended=false 零结束钮命中；ended=true 双钮 = 模版 short 双钮同源', () => {
    const dlg = computeDialogLayout('short', 2, false);
    const p0 = center(boxToRect(dlg.buttons[0]!.hit));
    const p1 = center(boxToRect(dlg.buttons[1]!.hit));
    expect(hitReplayPage(p0.x, p0.y, false)).not.toBe('end-primary');
    expect(hitReplayPage(p1.x, p1.y, false)).not.toBe('end-secondary');
    expect(hitReplayPage(p0.x, p0.y, true)).toBe('end-primary');
    expect(hitReplayPage(p1.x, p1.y, true)).toBe('end-secondary');
  });
});

describe('包 3 回归门 · T-Fix 返工真帧取证（WXG-T-1222 二轮）', () => {
  it('T-Fix-04① buyConfirm 真帧：`buy:scrim`+`buy` 平级前置，价格行 = 木面奶油白 + 深投影', () => {
    const rig = makeShellRig({ levels: [simpleTestLevel()], noAssemble: true });
    expect(rig.startGame()).toBe(true);
    rig.update(0.5);
    buildMisplaced(rig.game(), 12); // 受控错位局面（powerup-buy-confirm 判例同链）
    expect(rig.game().usePowerup('windowRestore')).toBe(true);
    rig.update(0.5); // 相 B 归位落地
    expect(rig.game().usePowerup('windowRestore'), '免费额度尽 ⇒ 只弹确认').toBe(false);
    rig.update(0.3); // Q 弹入场走完 ⇒ 稳态帧
    const cmds = rig.frame();
    const scrimAt = containerAt(cmds, 'buy:scrim');
    const panelAt = containerAt(cmds, 'buy');
    expect(scrimAt, '`buy:scrim` 容器在册').toBeGreaterThan(-1);
    expect(panelAt, '`buy` 容器在册且平级前置').toBeGreaterThan(scrimAt);
    const price = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> =>
        c.kind === 'text' &&
        c.text === COPY_TOKENS.powerup_buy_confirm_price.replace('{n}', String(powerupBuyPrice('windowRestore'))),
    );
    expect(price, '价格行「花 {n} 豆」入流').toBeDefined();
    expect(price!.fill, '价格行 = 奶油白（T-Fix-01：木面内容框可读性）').toBe(WOOD_CONTENT_TEXT);
    expect(price!.shadow?.color, '价格行深投影（T-Fix-01）').toBe(TEXT_SHADOW_DARK);
    expect(checkUiContainerOrder(cmds)).toEqual([]);
  });

  it('T-Fix-04② replay-end（bot-demo）真帧：`replay-end:scrim`+`replay-end` 平级前置，副文 = 奶油白 + 深投影', () => {
    const level = simpleTestLevel();
    const vm = createReplayViewModel();
    vm.source = 'bot-demo';
    vm.ended = true;
    const b = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
    b.begin();
    renderReplayPage({ snapshot: null, currentLevel: level, model: vm }, DEFAULT_PALETTE, b);
    const cmds = b.end().commands;
    const scrimAt = containerAt(cmds, 'replay-end:scrim');
    const panelAt = containerAt(cmds, 'replay-end');
    expect(scrimAt, '`replay-end:scrim` 容器在册').toBeGreaterThan(-1);
    expect(panelAt, '`replay-end` 容器在册且平级前置').toBeGreaterThan(scrimAt);
    const sub = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> =>
        c.kind === 'text' && c.text === `完成第 ${level.id} 关 · ${level.name}`,
    );
    expect(sub, '演示结束副文入流').toBeDefined();
    expect(sub!.fill, '副文 = 奶油白（T-Fix-01：木面内容框可读性，撤 text+α0.85）').toBe(WOOD_CONTENT_TEXT);
    expect(sub!.shadow?.color, '副文深投影（T-Fix-01）').toBe(TEXT_SHADOW_DARK);
    expect(checkUiContainerOrder(cmds)).toEqual([]);
  });

  it('T-Fix-04③ 过关态好友榜真帧：`rank:scrim`+`rank` 压顶；关榜回 `clear:scrim`+`clear`', () => {
    const rig = makeShellRig({ levels: [simpleTestLevel({ id: 91 })], noAssemble: true });
    expect(rig.startGame()).toBe(true);
    advanceRig(rig, 0.2);
    fillPlayBoard(rig);
    expect(rig.playPhase()).toBe('level-clear');
    advanceRig(rig, CLEAR_PANEL_DELAY_MS / 1000 + 0.6); // 波浪延迟走完 ⇒ 结算木牌全开
    let cmds = rig.frame();
    expect(containerAt(cmds, 'clear:scrim'), '`clear:scrim` 在册').toBeGreaterThan(-1);
    expect(containerAt(cmds, 'clear'), '`clear` 平级前置').toBeGreaterThan(containerAt(cmds, 'clear:scrim'));
    expect(containerAt(cmds, 'rank'), '开榜前零 rank 容器').toBe(-1);
    // 开好友榜（Node 无 open-data provider ⇒ `openRank` 授权闸门直落同步开门腿）。
    rig.game().openRank('settle-total', '');
    advanceRig(rig, 0.3); // rank Q 弹入场走完
    cmds = rig.frame();
    expect(containerAt(cmds, 'rank:scrim'), '`rank:scrim` 在册').toBeGreaterThan(-1);
    expect(containerAt(cmds, 'rank'), '`rank` 平级前置（压顶路由）').toBeGreaterThan(containerAt(cmds, 'rank:scrim'));
    expect(containerAt(cmds, 'clear:scrim'), '压顶 = clear 路由已弹栈（syncPhase 幂等对账）').toBe(-1);
    // 关榜 ⇒ 弹回原相位面板。
    rig.game().closeRank();
    advanceRig(rig, 0.3);
    cmds = rig.frame();
    expect(containerAt(cmds, 'rank'), '关榜后零 rank 容器').toBe(-1);
    expect(containerAt(cmds, 'clear:scrim'), '`clear:scrim` 回归').toBeGreaterThan(-1);
    expect(containerAt(cmds, 'clear'), '`clear` 回归且平级前置').toBeGreaterThan(containerAt(cmds, 'clear:scrim'));
    expect(checkUiContainerOrder(cmds)).toEqual([]);
  });

  it('T-Fix-04④ pause 入场 1/60s 真帧：scale < 0.999、标题字号同比缩放、遮罩 0 < α < 0.5', () => {
    const rig = makeShellRig();
    expect(rig.startGame()).toBe(true);
    rig.update(0.5); // 开局装配/入场走完 ⇒ 齿轮可点
    expect(rig.tapDesign(GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2 + rig.hudDy())).toBe(true);
    expect(rig.playPhase()).toBe('paused');
    rig.update(1 / 60); // 恰推一帧：progress ≈ 1/60 ÷ 200ms ⇒ 入场中途（Q 弹未到位）
    const cmds = rig.frame();
    const scrimAt = containerAt(cmds, 'pause:scrim');
    expect(scrimAt, '`pause:scrim` 容器在册').toBeGreaterThan(-1);
    // 遮罩渐变中：深蓝灰 α = 0.5 × scrimAlphaMul ∈ (0, 0.5)。
    const rgb = DIALOG_SCRIM.rgb;
    const scrim = cmds.find(
      (c, i): c is RectCommand =>
        i > scrimAt && c.kind === 'rect' &&
        (c as RectCommand).fill?.startsWith(`rgba(${rgb.r},${rgb.g},${rgb.b},`) === true,
    );
    expect(scrim, '深蓝灰遮罩矩形落 `pause:scrim` 内').toBeDefined();
    const fill = scrim!.fill!;
    const alpha = Number(fill.slice(fill.lastIndexOf(',') + 1, -1));
    expect(alpha, '遮罩已起步').toBeGreaterThan(0);
    expect(alpha, '遮罩未满浓度（入场中途）').toBeLessThan(DIALOG_SCRIM.alpha.normal);
    // 标题字号同比缩走（`frameFont` = 64px × scale；scale < 0.999 ⇒ px 严格低于 64）。
    const title = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === '暂停',
    );
    expect(title, '暂停标题入流').toBeDefined();
    const pxMatch = /(\d+(?:\.\d+)?)px/.exec(title!.font!)!;
    const px = Number(pxMatch[1]!);
    expect(px, '字号已同比缩放（scale < 0.999）').toBeLessThan(64 * 0.999);
    expect(px, '缩放非塌缩（入场刚起步而非闭合）').toBeGreaterThan(0);
    expect(checkUiContainerOrder(cmds)).toEqual([]);
  });
});

// ───────────────────────── 真帧取证装置（承 dialog-center.test.ts rig 判例） ─────────────────────────

const PLAY_KEY = 'test.dtpl-play.play';
const META_KEY = 'test.dtpl-play.meta';
const SCREEN_W_DP = 1128;
const SCREEN_H_DP = 2444;

/** `container` 命令定位（id 容器在册 / 平级前置断言共用）。 */
const containerAt = (cmds: readonly DrawCommand[], id: string): number =>
  cmds.findIndex((c) => c.kind === 'container' && c.id === id);

/** 逐帧步进（单次大 dt 会被钳制 ⇒ 铁幕演出 / 模版计时走不完，`ui-golden-scenes.advance` 判例）。 */
function advanceRig(rig: ShellRig, seconds: number): void {
  const steps = Math.max(1, Math.round(seconds / (1 / 60)));
  for (let i = 0; i < steps; i++) rig.update(1 / 60);
}

/** 装配受控错位局面（`powerup-buy-confirm.test.ts::buildMisplaced` 逐字同款）。 */
function buildMisplaced(game: BeadsGame, swaps: number): void {
  const grid = game.grid;
  const flat: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') flat.push({ row: r, col: c });
    }
  }
  for (const { row, col } of flat) grid.fill(row, col, grid.requiredColor(row, col));
  const used = new Set<number>();
  let done = 0;
  for (let a = 0; a < flat.length && done < swaps; a++) {
    if (used.has(a)) continue;
    for (let b = a + 1; b < flat.length && done < swaps; b++) {
      if (used.has(b)) continue;
      if (grid.requiredColor(flat[a]!.row, flat[a]!.col) === grid.requiredColor(flat[b]!.row, flat[b]!.col)) continue;
      const ba = grid.cell(flat[a]!.row, flat[a]!.col)!.beadColorIdx;
      const bb = grid.cell(flat[b]!.row, flat[b]!.col)!.beadColorIdx;
      grid.setBead(flat[a]!.row, flat[a]!.col, bb);
      grid.setBead(flat[b]!.row, flat[b]!.col, ba);
      used.add(a);
      used.add(b);
      done += 1;
      break;
    }
  }
}

interface ShellRig {
  startGame(): boolean;
  playPhase(): string;
  hudDy(): number;
  tapDesign(x: number, y: number): boolean;
  update(dt: number): void;
  frame(): readonly DrawCommand[];
  /** 原局访问器（`T-Fix-04` 真帧取证：usePowerup / openRank / 棋盘填充腿）。 */
  game(): BeadsGame;
}

/** 填满整块棋盘（`ui-golden-scenes.ts` 判例同款：通关时 ratio = 1 ⇒ 3★）。 */
function fillPlayBoard(rig: ShellRig): void {
  const game = rig.game();
  for (let r = 0; r < game.grid.rows; r++) {
    for (let c = 0; c < game.grid.cols; c++) {
      if (!game.grid.isFillable(r, c)) continue;
      const slot = game.giveTrayBead(game.grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`托盘满：(${r},${c})`);
      game.selectTraySlot(slot);
      if (!game.tapGridCell(r, c)) throw new Error(`落珠失败：(${r},${c})`);
    }
  }
}

function makeShellRig(opts?: {
  /** 关卡表；缺省 = 生产默认装配局。 */
  levels?: ReturnType<typeof simpleTestLevel>[];
  /** 空盘启动（过关/好友榜取证腿，`ui-golden-scenes.ts` 判例同参）。 */
  noAssemble?: boolean;
}): ShellRig {
  const platform = new NodePlatform({ width: SCREEN_W_DP, height: SCREEN_H_DP, pixelRatio: 3 });
  const storage = platform.createStorage();
  // `[WXG-T-1428]` 本文件主体是对话框模板回归而非引导 ⇒ 存档预置 Layer A 完成态
  //（否则新档首局触发 Scene 1 强引导，暗区吞点 ⇒ pause 齿轮点击被路由吞）。
  storage.set(PLAY_KEY, JSON.stringify({ ...defaultBeadsSave(), onboarded: true }));
  storage.set(META_KEY, JSON.stringify({
    ...defaultBeadsMeta(), staminaCur: 8,
    trayExpandFirstFreeUsed: true, tutorialTrayExpandDone: true,
    tutorialPowerupDone: true, tutorialHourglassDone: true,
  }));
  const viewport = new Viewport(DESIGN_W, DESIGN_H, true);
  viewport.resize(SCREEN_W_DP, SCREEN_H_DP);
  const services: GameServices = {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('dialog-template-play'),
    viewport,
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const shell: BeadsShell = createBeadsShell({
    clock: () => 1_000,
    metaKey: META_KEY,
    play: {
      saveKey: PLAY_KEY,
      ...(opts?.levels ? { levels: opts.levels } : {}),
      ...(opts?.noAssemble ? { noBootAssembly: true } : {}),
    },
  });
  shell.init(services);
  return {
    startGame: () => shell.startGame(),
    playPhase: () => shell.play.phase,
    hudDy: () => shell.play.snapshot.hudDy,
    tapDesign: (x, y) => shell.play.tapDesign(x, y),
    update: (dt) => shell.update(dt),
    game: () => shell.play,
    frame: () => {
      const b = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
      b.begin();
      shell.buildRenderModel(b);
      return b.end().commands;
    },
  };
}
