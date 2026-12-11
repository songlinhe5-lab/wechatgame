/**
 * DialogTemplate 实时交互预览器（`WXG-T-1218` Track 2；dev-only，不进生产包）。
 *
 * 挂载条件：`?game=beads&dialogPreview=<preset>[&chrome=0|1]`。
 * 直接消费包 1A（`WXG-T-1217`）真实 `DialogTemplate` API + 真实 `Canvas2DRenderer` +
 * 真实木牌位图（`ui_dialog_bg_tall@2x.png` / `ui_dialog_bg_short_compact@2x.png`；短模版
 * 404 定稿后专用 compact 纹理，`ui_dialog_bg_short@2x.png` 仅中模版九宫格复用）+
 * `ModalLifecycle` 60fps 驱动 Q 弹动效。
 */

import {
  ModalLifecycle,
  RenderModelBuilder,
  type RenderPipeline,
  type Viewport,
} from '@wxgame/framework';
import {
  DEFAULT_PALETTE,
  DIALOG_MOTION,
  DIALOG_SHORT_TEXTURE,
  LEVEL_DETAIL_TEXTURES,
  MENU_TEXTURES,
  TIMEOUT_TEXTURES,
  computeDialogLayout,
  dialogRouteScrim,
  drawDialogTemplate,
  hitTestDialogTemplate,
  sampleDialogMotion,
  type DialogBox,
  type DialogButtonCount,
  type DialogButtonSpec,
  type DialogLayout,
  type DialogScrimTier,
  type DialogSize,
  type DialogTitleKey,
  type ModalFrameGeometry,
} from '../../games/beads/src/index.js';
import {
  DESIGN_W,
  liveDesignHeight,
  setLiveDesignHeight,
} from '../../games/beads/src/config/tuning/layout.js';
import { frameFont, frameLen } from '../../games/beads/src/view/modal-frame.js';
import { UI_FONT, scrimFill } from '../../games/beads/src/view/ui-theme.js';
import {
  TEXT_SHADOW_DARK,
  WOOD_CONTENT_BG,
  WOOD_CONTENT_BORDER_YELLOW,
  WOOD_CONTENT_TEXT,
} from '../../games/beads/src/view/wood-controls.js';

export const DIALOG_PREVIEW_PRESETS = [
  'tall-0',
  'tall-2',
  'medium-2',
  'medium-3',
  'short-404',
  'short-404-framed',
  'short-404-light',
] as const;

export type DialogPreviewPresetName = (typeof DIALOG_PREVIEW_PRESETS)[number];

export interface DialogPreviewHandle {
  readonly ready: boolean;
  readonly presets: readonly string[];
  setPreset(name: string): void;
  replayEnter(): void;
  replayExit(): void;
}

type PreviewContentKind = 'tall-cards' | 'tall-list' | 'medium-unlock' | 'short-two-lines';

interface PresetConfig {
  readonly size: DialogSize;
  readonly heightOverride?: number;
  readonly buttonCount: DialogButtonCount;
  readonly showClose: boolean;
  readonly contentFrame: boolean;
  readonly scrimTier: DialogScrimTier;
  readonly titleKey: DialogTitleKey;
  readonly title: string;
  readonly contentKind: PreviewContentKind;
  readonly buttons?: readonly DialogButtonSpec[];
}

const PRESET_MAP: Readonly<Record<DialogPreviewPresetName, PresetConfig>> = {
  'tall-0': {
    size: 'tall',
    buttonCount: 0,
    showClose: true,
    contentFrame: false,
    scrimTier: 'normal',
    titleKey: 'skins',
    title: '装扮馆',
    contentKind: 'tall-cards',
  },
  'tall-2': {
    size: 'tall',
    buttonCount: 2,
    showClose: true,
    contentFrame: false,
    scrimTier: 'normal',
    titleKey: 'skins',
    title: '装扮馆',
    contentKind: 'tall-list',
    buttons: [
      { label: '取消', variant: 'cancel' },
      { label: '确认', variant: 'confirm' },
    ],
  },
  'medium-2': {
    size: 'medium',
    buttonCount: 2,
    showClose: false,
    contentFrame: true,
    scrimTier: 'normal',
    titleKey: 'skinConfirmBuy',
    title: '确认解锁',
    contentKind: 'medium-unlock',
    buttons: [
      { label: '取消', variant: 'cancel' },
      { label: '确认购买', variant: 'confirm' },
    ],
  },
  'medium-3': {
    size: 'medium',
    buttonCount: 3,
    showClose: false,
    contentFrame: true,
    scrimTier: 'normal',
    titleKey: 'skinConfirmBuy',
    title: '确认解锁',
    contentKind: 'medium-unlock',
    buttons: [
      { label: '取消', variant: 'cancel' },
      { label: '试用1局', variant: 'cancel' },
      { label: '确认购买', variant: 'confirm' },
    ],
  },
  'short-404': {
    size: 'short',
    heightOverride: 404,
    buttonCount: 2,
    showClose: false,
    contentFrame: false,
    scrimTier: 'normal',
    titleKey: 'giveUpConfirm',
    title: '提示',
    contentKind: 'short-two-lines',
    buttons: [
      { label: '取消', variant: 'cancel' },
      { label: '确认', variant: 'confirm' },
    ],
  },
  'short-404-framed': {
    size: 'short',
    heightOverride: 404,
    buttonCount: 2,
    showClose: false,
    contentFrame: true,
    scrimTier: 'normal',
    titleKey: 'giveUpConfirm',
    title: '提示',
    contentKind: 'short-two-lines',
    buttons: [
      { label: '取消', variant: 'cancel' },
      { label: '确认', variant: 'confirm' },
    ],
  },
  'short-404-light': {
    size: 'short',
    heightOverride: 404,
    buttonCount: 2,
    showClose: false,
    contentFrame: false,
    scrimTier: 'light',
    titleKey: 'giveUpConfirm',
    title: '提示',
    contentKind: 'short-two-lines',
    buttons: [
      { label: '取消', variant: 'cancel' },
      { label: '确认', variant: 'confirm' },
    ],
  },
};

const DEFAULT_PRESET: DialogPreviewPresetName = 'medium-2';

const SAMPLE_BEAD_COLORS = ['#E85D4A', '#F3B63F', '#4EB87D', '#5299E0'] as const;
const SKIN_CARD_LABELS = ['经典光泽', '磨砂质感', '果冻透亮', '珍珠微光'] as const;

export interface MountDialogPreviewOptions {
  readonly canvas: HTMLCanvasElement;
  readonly viewport: Viewport;
  readonly renderPipeline: RenderPipeline;
  readonly menuRegistry: ReadonlyMap<string, object>;
  readonly initialPreset: string | null;
  readonly showChrome: boolean;
}

function resolvePresetName(name: string | null | undefined): DialogPreviewPresetName {
  if (name && Object.prototype.hasOwnProperty.call(PRESET_MAP, name)) {
    return name as DialogPreviewPresetName;
  }
  return DEFAULT_PRESET;
}

function buildButtonsForCount(
  count: DialogButtonCount,
  baseButtons: readonly DialogButtonSpec[] | undefined,
  pressedIdx: number,
): DialogButtonSpec[] {
  if (count === 0) return [];
  const source: readonly DialogButtonSpec[] =
    baseButtons && baseButtons.length === count
      ? baseButtons
      : count === 1
        ? [{ label: '确认', variant: 'confirm' }]
        : count === 2
          ? [
              { label: '取消', variant: 'cancel' },
              { label: '确认', variant: 'confirm' },
            ]
          : [
              { label: '取消', variant: 'cancel' },
              { label: '试用1局', variant: 'cancel' },
              { label: '确认购买', variant: 'confirm' },
            ];
  return source.map((b, i) => (pressedIdx === i ? { ...b, pressed: true } : b));
}

function drawDashedRect(
  builder: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  stroke: string,
  lineWidth = 2,
  dash = 10,
  gap = 6,
): void {
  const step = dash + gap;
  for (let px = x; px < x + w; px += step) {
    const x2 = Math.min(x + w, px + dash);
    builder.line(px, y, x2, y, stroke, lineWidth);
    builder.line(px, y + h, x2, y + h, stroke, lineWidth);
  }
  for (let py = y; py < y + h; py += step) {
    const y2 = Math.min(y + h, py + dash);
    builder.line(x, py, x, y2, stroke, lineWidth);
    builder.line(x + w, py, x + w, y2, stroke, lineWidth);
  }
}

export function mountDialogTemplatePreview(opts: MountDialogPreviewOptions): DialogPreviewHandle {
  const { canvas, viewport, renderPipeline, menuRegistry, initialPreset, showChrome } = opts;

  // T-Fix-04 P2：预览页与原玩法 HUD/控制面板无关（chrome 调参条自带交互），
  // 统一隐藏 `#hud` / `#controls` / `#help`（`body.hud-off`，见 index.html）；
  // chrome=0 时同时保证 Playwright 截图画布纯净。
  document.body?.classList?.add('hud-off');

  let presetName: DialogPreviewPresetName = resolvePresetName(initialPreset);
  let cfg: PresetConfig = PRESET_MAP[presetName];

  const state = {
    size: cfg.size as DialogSize,
    heightOverride: cfg.heightOverride as number | undefined,
    buttonCount: cfg.buttonCount as DialogButtonCount,
    showClose: cfg.showClose,
    contentFrame: cfg.contentFrame,
    scrimTier: cfg.scrimTier as DialogScrimTier,
    showSafetyGuides: false,
    reduceMotion: false,
    closePressed: false,
    pressedButtonIdx: -1,
  };

  const lifecycle = new ModalLifecycle();
  // 首屏稳态直开（progress=1），便于 Playwright 750×1334 实图截图；重播按钮触发 200ms/150ms 动效。
  lifecycle.open(0);

  let hasRenderedWithBitmaps = false;

  const builder = new RenderModelBuilder(DESIGN_W, liveDesignHeight());

  const applyPreset = (name: string): void => {
    presetName = resolvePresetName(name);
    cfg = PRESET_MAP[presetName];
    state.size = cfg.size;
    state.heightOverride = cfg.heightOverride;
    state.buttonCount = cfg.buttonCount;
    state.showClose = cfg.showClose;
    state.contentFrame = cfg.contentFrame;
    state.scrimTier = cfg.scrimTier;
    state.closePressed = false;
    state.pressedButtonIdx = -1;
    lifecycle.reset();
    lifecycle.open(0);
    syncControls?.();
  };

  const replayEnter = (): void => {
    lifecycle.reset();
    lifecycle.open(DIALOG_MOTION.enterMs);
  };

  const replayExit = (): void => {
    lifecycle.open(0);
    lifecycle.close(DIALOG_MOTION.exitMs);
  };

  const drawBackdropAndScrim = (designH: number, scrimAlpha: number): void => {
    if (menuRegistry.has(MENU_TEXTURES.backdropFull)) {
      builder.blit(MENU_TEXTURES.backdropFull, 0, 0, DESIGN_W, designH);
    } else {
      // 缺背景图时铺主题底色与装饰珠阵，确保 0.5 / 0.3 遮罩对比清晰可见（T-Fix-04 P2：色值收口 palette）
      builder.rect(0, 0, DESIGN_W, designH, { fill: DEFAULT_PALETTE.background });
    }
    // 轻量装饰底纹（模拟主菜单/棋盘在遮罩下的透出质感）
    for (let i = 0; i < 6; i += 1) {
      const cx = 110 + (i % 3) * 265;
      const cy = i < 3 ? designH - 180 : 180;
      builder.circle(cx, cy, 42, {
        fill: SAMPLE_BEAD_COLORS[i % SAMPLE_BEAD_COLORS.length],
        alpha: 0.42,
      });
    }
    if (scrimAlpha > 0) {
      const routeScrim = dialogRouteScrim(state.scrimTier);
      builder.rect(0, 0, DESIGN_W, designH, {
        fill: scrimFill(routeScrim.scrimRgb, scrimAlpha),
      });
    }
  };

  const drawPreviewContent = (
    b: RenderModelBuilder,
    contentGeo: DialogBox,
    frameGeo: ModalFrameGeometry,
  ): void => {
    const s = frameGeo.scale;
    const kind = cfg.contentKind;
    if (kind === 'tall-cards') {
      const cols = 2;
      const rows = 2;
      const gap = frameLen(frameGeo, 18);
      const pad = frameLen(frameGeo, 8);
      const cellW = (contentGeo.w - pad * 2 - gap) / cols;
      const cellH = (contentGeo.h - pad * 2 - gap) / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const idx = r * cols + c;
          const x = contentGeo.x + pad + c * (cellW + gap);
          const y = contentGeo.y + contentGeo.h - pad - (r + 1) * cellH - r * gap;
          b.rect(x, y, cellW, cellH, {
            fill: WOOD_CONTENT_BG,
            stroke: WOOD_CONTENT_BORDER_YELLOW,
            lineWidth: Math.max(1, 3 * s),
            radius: frameLen(frameGeo, 16),
          });
          const beadR = frameLen(frameGeo, 40);
          b.circle(x + cellW / 2, y + cellH * 0.58, beadR, {
            fill: SAMPLE_BEAD_COLORS[idx],
            stroke: '#FFFFFF',
            lineWidth: Math.max(1, 2 * s),
          });
          b.circle(
            x + cellW / 2 - beadR * 0.3,
            y + cellH * 0.58 + beadR * 0.3,
            beadR * 0.24,
            { fill: '#FFFFFF', alpha: 0.65 },
          );
          b.text(x + cellW / 2, y + cellH * 0.22, SKIN_CARD_LABELS[idx], {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(frameGeo, UI_FONT.button),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2 * s, blur: 1 },
          });
        }
      }
      return;
    }

    if (kind === 'tall-list') {
      const rows = 4;
      const gap = frameLen(frameGeo, 16);
      const rowH = (contentGeo.h - gap * (rows - 1)) / rows;
      for (let i = 0; i < rows; i += 1) {
        const y = contentGeo.y + contentGeo.h - (i + 1) * rowH - i * gap;
        b.rect(contentGeo.x, y, contentGeo.w, rowH, {
          fill: WOOD_CONTENT_BG,
          stroke: WOOD_CONTENT_BORDER_YELLOW,
          lineWidth: Math.max(1, 2.5 * s),
          radius: frameLen(frameGeo, 14),
        });
        b.circle(
          contentGeo.x + frameLen(frameGeo, 52),
          y + rowH / 2,
          frameLen(frameGeo, 24),
          { fill: SAMPLE_BEAD_COLORS[i % SAMPLE_BEAD_COLORS.length] },
        );
        b.text(
          contentGeo.x + frameLen(frameGeo, 96),
          y + rowH / 2,
          `列表占位条目 #${i + 1}（内容高 ${Math.round(contentGeo.h / Math.max(0.01, s))}）`,
          {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(frameGeo, UI_FONT.body),
            align: 'left',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2 * s, blur: 1 },
          },
        );
      }
      return;
    }

    if (kind === 'medium-unlock') {
      const beadY = contentGeo.y + contentGeo.h * 0.66;
      const beadR = frameLen(frameGeo, 28);
      const spacing = frameLen(frameGeo, 76);
      const startX = contentGeo.x + contentGeo.w / 2 - spacing * 1.5;
      for (let i = 0; i < SAMPLE_BEAD_COLORS.length; i += 1) {
        const bx = startX + i * spacing;
        b.circle(bx, beadY, beadR, {
          fill: SAMPLE_BEAD_COLORS[i],
          stroke: '#FFFFFF',
          lineWidth: Math.max(1, 2 * s),
        });
        b.circle(bx - beadR * 0.28, beadY + beadR * 0.28, beadR * 0.24, {
          fill: '#FFFFFF',
          alpha: 0.65,
        });
      }
      b.text(
        contentGeo.x + contentGeo.w / 2,
        contentGeo.y + contentGeo.h * 0.34,
        '果冻透亮 · 珠面材质',
        {
          fill: WOOD_CONTENT_TEXT,
          font: frameFont(frameGeo, UI_FONT.panelButton),
          align: 'center',
          baseline: 'middle',
          shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2 * s, blur: 1 },
        },
      );
      b.text(
        contentGeo.x + contentGeo.w / 2,
        contentGeo.y + contentGeo.h * 0.16,
        '解锁后可在装扮馆随时切换',
        {
          fill: WOOD_CONTENT_TEXT,
          font: frameFont(frameGeo, '22px sans-serif'),
          align: 'center',
          baseline: 'middle',
        },
      );
      return;
    }

    // short-two-lines
    const textFill = state.contentFrame ? WOOD_CONTENT_TEXT : DEFAULT_PALETTE.text;
    b.text(
      contentGeo.x + contentGeo.w / 2,
      contentGeo.y + contentGeo.h * 0.66,
      '确定要放弃当前关卡进度吗？',
      {
        fill: textFill,
        font: frameFont(frameGeo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
        ...(state.contentFrame
          ? { shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2 * s, blur: 1 } }
          : {}),
      },
    );
    b.text(
      contentGeo.x + contentGeo.w / 2,
      contentGeo.y + contentGeo.h * 0.30,
      '放弃后将返回主菜单页面',
      {
        fill: textFill,
        font: frameFont(frameGeo, UI_FONT.body),
        align: 'center',
        baseline: 'middle',
        ...(state.contentFrame
          ? { shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2 * s, blur: 1 } }
          : {}),
      },
    );
  };

  const currentLayout = (): DialogLayout =>
    computeDialogLayout(
      state.size,
      state.buttonCount,
      state.showClose,
      state.size === 'short' ? state.heightOverride : undefined,
    );

  // T-Fix-04：60fps 热路径零分配 —— 按钮规格数组仅在（预设|钮数|按压位）变化时重建。
  let buttonsCacheKey: string | null = null;
  let buttonsCache: readonly DialogButtonSpec[] = [];
  const cachedButtons = (): readonly DialogButtonSpec[] => {
    const key = `${presetName}|${state.buttonCount}|${state.pressedButtonIdx}`;
    if (key !== buttonsCacheKey) {
      buttonsCacheKey = key;
      buttonsCache = buildButtonsForCount(state.buttonCount, cfg.buttons, state.pressedButtonIdx);
    }
    return buttonsCache;
  };

  // ── 指针交互（复用真实 hitTestDialogTemplate）
  // T-Fix-04：`closed` 态跳过命中（重播退出后点原叉位不得误触重播）。
  const isPreviewClosed = (): boolean => lifecycle.phase === 'closed';
  const pt = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    if (isPreviewClosed()) {
      state.closePressed = false;
      state.pressedButtonIdx = -1;
      return;
    }
    viewport.screenToDesign(pt, e.clientX, e.clientY);
    const hit = hitTestDialogTemplate(currentLayout(), pt.x, pt.y);
    state.closePressed = hit.kind === 'close';
    state.pressedButtonIdx = hit.kind === 'button' ? hit.index : -1;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (isPreviewClosed()) {
      state.closePressed = false;
      state.pressedButtonIdx = -1;
      return;
    }
    viewport.screenToDesign(pt, e.clientX, e.clientY);
    const hit = hitTestDialogTemplate(currentLayout(), pt.x, pt.y);
    if (hit.kind === 'close' && state.closePressed) {
      replayExit();
    }
    state.closePressed = false;
    state.pressedButtonIdx = -1;
  });
  canvas.addEventListener('pointercancel', () => {
    state.closePressed = false;
    state.pressedButtonIdx = -1;
  });

  // ── 悬浮交互调参条（chrome=1）
  let syncControls: (() => void) | null = null;
  if (showChrome && typeof document?.createElement === 'function') {
    const panel = document.createElement('div');
    panel.id = 'dialog-preview-panel';
    Object.assign(panel.style, {
      position: 'fixed',
      top: '12px',
      right: '12px',
      zIndex: '30',
      width: '280px',
      padding: '10px 12px',
      borderRadius: '10px',
      background: 'rgba(18, 22, 42, 0.90)',
      border: '1px solid #2c3355',
      color: '#ffffff',
      font: '12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace',
      backdropFilter: 'blur(6px)',
    });

    const row = (label: string, content: HTMLElement): HTMLDivElement => {
      const wrap = document.createElement('div');
      wrap.style.marginBottom = '8px';
      const lbl = document.createElement('div');
      lbl.textContent = label;
      lbl.style.color = '#a6aec8';
      lbl.style.marginBottom = '3px';
      wrap.append(lbl, content);
      return wrap;
    };

    const presetSelect = document.createElement('select');
    Object.assign(presetSelect.style, {
      width: '100%',
      padding: '4px 6px',
      background: '#1e2544',
      color: '#ffffff',
      border: '1px solid #2c3355',
      borderRadius: '6px',
    });
    for (const p of DIALOG_PREVIEW_PRESETS) {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = p;
      presetSelect.appendChild(opt);
    }
    presetSelect.addEventListener('change', () => applyPreset(presetSelect.value));

    const btnRow = document.createElement('div');
    btnRow.style.display = 'flex';
    btnRow.style.gap = '4px';
    const btnCountButtons: HTMLButtonElement[] = [];
    for (const c of [0, 1, 2, 3] as const) {
      const b = document.createElement('button');
      b.textContent = `${c}钮`;
      b.style.flex = '1';
      b.addEventListener('click', () => {
        state.buttonCount = c;
        syncControls?.();
      });
      btnCountButtons.push(b);
      btnRow.appendChild(b);
    }

    const toggleWrap = document.createElement('div');
    toggleWrap.style.display = 'grid';
    toggleWrap.style.gridTemplateColumns = '1fr 1fr';
    toggleWrap.style.gap = '4px 8px';
    toggleWrap.style.marginBottom = '8px';

    const makeToggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const lbl = document.createElement('label');
      lbl.style.display = 'flex';
      lbl.style.alignItems = 'center';
      lbl.style.gap = '4px';
      lbl.style.cursor = 'pointer';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = get();
      cb.addEventListener('change', () => {
        set(cb.checked);
        syncControls?.();
      });
      lbl.append(cb, document.createTextNode(label));
      toggleWrap.appendChild(lbl);
      return cb;
    };

    const cbClose = makeToggle('右上叉', () => state.showClose, (v) => { state.showClose = v; });
    const cbFrame = makeToggle('内容凹槽框', () => state.contentFrame, (v) => { state.contentFrame = v; });
    const cbLightScrim = makeToggle('轻量遮罩 0.3', () => state.scrimTier === 'light', (v) => { state.scrimTier = v ? 'light' : 'normal'; });
    const cbSafety = makeToggle('红虚线安全框', () => state.showSafetyGuides, (v) => { state.showSafetyGuides = v; });
    const cbReduce = makeToggle('reduceMotion', () => state.reduceMotion, (v) => { state.reduceMotion = v; });

    const animRow = document.createElement('div');
    animRow.style.display = 'flex';
    animRow.style.gap = '6px';
    animRow.style.marginBottom = '6px';
    const enterBtn = document.createElement('button');
    enterBtn.textContent = '重播弹入';
    enterBtn.style.flex = '1';
    enterBtn.addEventListener('click', replayEnter);
    const exitBtn = document.createElement('button');
    exitBtn.textContent = '重播弹出';
    exitBtn.style.flex = '1';
    exitBtn.addEventListener('click', replayExit);
    animRow.append(enterBtn, exitBtn);

    const statusLine = document.createElement('div');
    statusLine.style.color = '#38e1ff';
    statusLine.style.fontSize = '11px';

    panel.append(
      row('预设（7 档 · short 统一 404）', presetSelect),
      row('底部按钮数', btnRow),
      toggleWrap,
      animRow,
      statusLine,
    );
    document.body.appendChild(panel);

    syncControls = () => {
      presetSelect.value = presetName;
      for (let i = 0; i < btnCountButtons.length; i += 1) {
        btnCountButtons[i].style.borderColor = state.buttonCount === i ? '#38e1ff' : '#2c3355';
      }
      cbClose.checked = state.showClose;
      cbFrame.checked = state.contentFrame;
      cbLightScrim.checked = state.scrimTier === 'light';
      cbSafety.checked = state.showSafetyGuides;
      cbReduce.checked = state.reduceMotion;
      const lay = currentLayout();
      statusLine.textContent = `${lay.size} · ${lay.plate.w}×${lay.plate.h} · content ${lay.content.w}×${lay.content.h} · ${lifecycle.phase}`;
    };
    syncControls();
  }

  // ── 60fps 渲染驱动
  let lastTs = performance.now();
  // T-Fix-04：状态条实时反映 lifecycle.phase（含 replayEnter/replayExit 触发的相位跃迁）。
  let lastPhase = lifecycle.phase;
  const renderLoop = (now: number): void => {
    const dtMs = Math.min(50, Math.max(0, now - lastTs));
    lastTs = now;
    lifecycle.update(dtMs);
    if (lifecycle.phase !== lastPhase) {
      lastPhase = lifecycle.phase;
      syncControls?.();
    }

    const designH = viewport.designHeight;
    if (liveDesignHeight() !== designH) {
      setLiveDesignHeight(designH);
    }
    builder.resize(DESIGN_W, designH);
    builder.begin(DEFAULT_PALETTE.background);

    const layout = currentLayout();
    const motion = sampleDialogMotion(lifecycle.phase, lifecycle.progress, state.reduceMotion);
    const routeScrim = dialogRouteScrim(state.scrimTier);
    const scrimAlpha = routeScrim.scrimAlpha * motion.scrimAlphaMul;

    drawBackdropAndScrim(designH, scrimAlpha);

    drawDialogTemplate(
      builder,
      DEFAULT_PALETTE,
      layout,
      {
        titleKey: cfg.titleKey,
        title: cfg.title,
        closePressed: state.closePressed,
        buttons: cachedButtons(),
        contentFrame: state.contentFrame,
        modalState: lifecycle.phase,
        progress: lifecycle.progress,
        motion: 'pop',
        reduceMotion: state.reduceMotion,
      },
      drawPreviewContent,
    );

    if (state.showSafetyGuides && motion.alpha > 0) {
      drawDashedRect(builder, layout.content.x, layout.content.y, layout.content.w, layout.content.h, '#FF3B30', 2);
      if (layout.closeHit) {
        drawDashedRect(builder, layout.closeHit.x, layout.closeHit.y, layout.closeHit.w, layout.closeHit.h, '#38E1FF', 1.5, 6, 4);
      }
      for (const btn of layout.buttons) {
        drawDashedRect(builder, btn.hit.x, btn.hit.y, btn.hit.w, btn.hit.h, '#38E1FF', 1.5, 6, 4);
      }
    }

    const model = builder.end();
    renderPipeline.draw(model);

    if (
      !hasRenderedWithBitmaps &&
      menuRegistry.has(LEVEL_DETAIL_TEXTURES.dialogBg) &&
      menuRegistry.has(TIMEOUT_TEXTURES.plaque) &&
      menuRegistry.has(DIALOG_SHORT_TEXTURE)
    ) {
      hasRenderedWithBitmaps = true;
    }

    requestAnimationFrame(renderLoop);
  };
  requestAnimationFrame(renderLoop);

  return {
    get ready(): boolean {
      return (
        hasRenderedWithBitmaps &&
        menuRegistry.has(LEVEL_DETAIL_TEXTURES.dialogBg) &&
        menuRegistry.has(TIMEOUT_TEXTURES.plaque) &&
        menuRegistry.has(DIALOG_SHORT_TEXTURE)
      );
    },
    presets: DIALOG_PREVIEW_PRESETS,
    setPreset: applyPreset,
    replayEnter,
    replayExit,
  };
}
