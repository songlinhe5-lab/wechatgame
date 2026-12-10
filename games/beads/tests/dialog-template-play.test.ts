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
  DESIGN_H,
  DESIGN_W,
  FINISH_SHELF,
  GEAR_HIT_SIZE,
  HUD_BAND,
  TOUCH_MIN,
  dialogShiftY,
  liveDesignHeight,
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
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { UI_FONT, scrimFill } from '../src/view/ui-theme.js';
import { pausePanelLayout, type PanelRect } from '../src/systems/pause-panel.js';
import { failConfirmLayout, failPanelLayout, hitFailConfirm } from '../src/systems/fail-panel.js';
import { buyConfirmLayout, hitBuyConfirm } from '../src/systems/buy-confirm-panel.js';
import { clearPanelLayout, hitClearPanel } from '../src/systems/clear-panel.js';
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
  { name: 'pause', dlg: () => computeDialogLayout('tall', 2, true), layout: () => pausePanelLayout('normal'), close: true },
  { name: 'timeout(revive)', dlg: () => computeDialogLayout('medium', 0, true), layout: () => failPanelLayout(true), close: true },
  { name: 'timeout(retry-only)', dlg: () => computeDialogLayout('short', 0, true), layout: () => failPanelLayout(false), close: true },
  { name: 'giveUpConfirm', dlg: () => computeDialogLayout('short', 2, true), layout: () => { const l = failConfirmLayout(); return { panel: l.plate, buttons: l.buttons }; }, close: true },
  { name: 'buyConfirm', dlg: () => computeDialogLayout('short', 2, true), layout: () => buyConfirmLayout(), close: true },
  { name: 'clear', dlg: () => computeDialogLayout('medium', 3, false), layout: () => clearPanelLayout({ lastLevel: false }), close: false },
  { name: 'sprint-settle', dlg: () => computeDialogLayout('medium', 2, false), layout: () => sprintSettleLayout(), close: false },
  { name: 'finish', dlg: () => computeDialogLayout('tall', 3, false), layout: () => finishPanelLayout(9), close: false },
];

/** 底钮行过滤：hit 框 = `216/146 × 88`（`DIALOG_BUTTON_ROW` 两档 × `hitMinH`），按 x 升序。 */
function bottomRow(rects: readonly PanelRect[]): PanelRect[] {
  return rects
    .filter(
      (r) =>
        near(r.yMax - r.yMin, DIALOG_BUTTON_ROW.hitMinH) &&
        (near(r.xMax - r.xMin, DIALOG_BUTTON_ROW.two.w) || near(r.xMax - r.xMin, DIALOG_BUTTON_ROW.three.w)),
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
    const bottom = bottomRow(L.buttons.map((b) => b.rect));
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

  it('叉显隐规则：pause/timeout/giveUpConfirm/buyConfirm 有叉框（= closeHit 单源），clear/sprint/finish 隐叉', () => {
    const withClose: [string, PanelRect, PanelRect][] = [
      ['pause', pausePanelLayout('normal').closeRect, boxToRect(computeDialogLayout('tall', 2, true).closeHit!)],
      ['giveUpConfirm', failConfirmLayout().closeRect, boxToRect(computeDialogLayout('short', 2, true).closeHit!)],
      ['buyConfirm', buyConfirmLayout().closeRect, boxToRect(computeDialogLayout('short', 2, true).closeHit!)],
    ];
    for (const [name, got, want] of withClose) expect(sameRect(got, want), `${name} closeRect ≡ closeHit`).toBe(true);
    for (const revive of [true, false] as const) {
      const L = failPanelLayout(revive);
      const dlg = computeDialogLayout(revive ? 'medium' : 'short', 0, true);
      expect(sameRect(L.dismissHitRect, boxToRect(dlg.closeHit!)), `timeout(${revive}) dismissHit ≡ closeHit`).toBe(true);
    }
    // 隐叉档：面板布局不暴露任何叉框（强决策弹窗无关闭出口）。
    expect((clearPanelLayout({ lastLevel: false }) as unknown as Record<string, unknown>).closeRect).toBeUndefined();
    expect((sprintSettleLayout() as unknown as Record<string, unknown>).closeRect).toBeUndefined();
    expect((finishPanelLayout(9) as unknown as Record<string, unknown>).closeRect).toBeUndefined();
  });
});

describe('包 3 回归门 · Scenario 2 高屏居中与命中同源', () => {
  it('750×1625 高屏：八弹窗底板仍居中于 liveDesignHeight()/2，底钮行热区 ≥88', () => {
    setLiveDesignHeight(1625);
    expect(dialogShiftY()).toBeGreaterThan(0);
    for (const row of ROWS) expectTemplateAligned(row);
  });

  it('右上叉行为三连：pause 点叉恢复对局；buyConfirm 点叉取消；giveUpConfirm 点叉返 confirm-no', () => {
    // pause：真输入链，点右上叉 = 恢复（`'resume'` 提交）。
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.dtpl-play-pause' });
    h.advance(1 / 60);
    expect(h.game.tapDesign(GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2)).toBe(true);
    expect(h.game.phase).toBe('paused');
    const cc = center(pausePanelLayout('normal').closeRect);
    expect(h.game.tapDesign(cc.x, cc.y)).toBe(true);
    expect(h.game.phase).toBe('playing');
    // buyConfirm / giveUpConfirm：纯几何命中（状态腿由 powerup-buy-confirm / fail-confirm 专项守）。
    const bc = center(buyConfirmLayout().closeRect);
    expect(hitBuyConfirm(bc.x, bc.y)).toBe('buy-cancel');
    const fc = center(failConfirmLayout().closeRect);
    expect(hitFailConfirm(fc.x, fc.y)).toBe('confirm-no');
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

// ───────────────────────── 真帧取证装置（承 dialog-center.test.ts rig 判例） ─────────────────────────

const PLAY_KEY = 'test.dtpl-play.play';
const META_KEY = 'test.dtpl-play.meta';
const SCREEN_W_DP = 1128;
const SCREEN_H_DP = 2444;

interface ShellRig {
  startGame(): boolean;
  playPhase(): string;
  hudDy(): number;
  tapDesign(x: number, y: number): boolean;
  update(dt: number): void;
  frame(): readonly DrawCommand[];
}

function makeShellRig(): ShellRig {
  const platform = new NodePlatform({ width: SCREEN_W_DP, height: SCREEN_H_DP, pixelRatio: 3 });
  const storage = platform.createStorage();
  storage.set(PLAY_KEY, JSON.stringify(defaultBeadsSave()));
  storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8 }));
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
  const shell: BeadsShell = createBeadsShell({ clock: () => 1_000, metaKey: META_KEY, play: { saveKey: PLAY_KEY } });
  shell.init(services);
  return {
    startGame: () => shell.startGame(),
    playPhase: () => shell.play.phase,
    hudDy: () => shell.play.snapshot.hudDy,
    tapDesign: (x, y) => shell.play.tapDesign(x, y),
    update: (dt) => shell.update(dt),
    frame: () => {
      const b = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
      b.begin();
      shell.buildRenderModel(b);
      return b.end().commands;
    },
  };
}
