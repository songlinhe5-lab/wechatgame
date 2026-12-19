/**
 * EP15-S4 · 回放页绘制（`ux/bot-replay-spec.md` §3.2 / §3.3）。
 *
 * `[WXG-T-1342]` 方案 A · 零新切图全复用：复用对局页只读渲染（`replayMode: true` 仅画背景 /
 * 棋盘 / 飞豆 / 托盘 / 扫光 / 连击 VFX），顶栏与底部传输带全量复用暖木贴图/组件
 * （`MENU_TEXTURES.btnCircle`、`MENU_TEXTURES.hudTimerWood`、`drawHollowOutlinedText`、
 * `WOOD_CONTROL_INK`），不再铺 `REPLAY_COVER_TOP/BOTTOM` 硬遮罩、不再用旧式 `drawButton`。
 * 几何统一取 `replayChromeLayout`（与 `systems/replay-transport.ts` 命中同源）。
 *
 * 视图层零状态：所有数字来自 {@link ReplayViewModel} 与影子快照；⛔ 不 import `replay/player`。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import {
  DESIGN_W,
  liveDesignHeight,
  MENU_TEXTURES,
  MENU_TOPBAR_VISUAL_D,
  TIMER_CAPSULE,
  TIMER_CAPSULE_SHADOW_DY,
  replayChromeLayout,
  type ReplayChromeLayout,
  type ReplaySafeMetrics,
} from '../config/tuning.js';
import type { BeadsLevelRaw } from '../config/levels.js';
import type { BeadsSnapshot } from '../game/state.js';
import type { ReplayViewModel } from '../replay/view-model.js';
import { beadInksFor, withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT, formatTime, scrimFill } from './ui-theme.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { buildBeadsView } from './view-model.js';
import { computeDialogLayout, drawDialogTemplate, type DialogBox, type MutableDialogButtonSpec } from './dialog-template.js';
import { DIALOG_SCRIM } from '../config/tuning/dialog.js';
import { frameFont, type ModalFrameGeometry } from './modal-frame.js';
// `T-Fix-01`：木面内容框（`contentFrame: true` 档）内文字统一奶油白 + 深投影（单源 wood-controls）。
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { drawHollowOutlinedText } from './play-page.js';

/** 进度条圆形滑块半径（设计 px）。 */
const REPLAY_KNOB_R = 12;
/** 倍速暖木钮圆角（与旧钮同档）。 */
const REPLAY_SPEED_RADIUS = 24;

export interface ReplayRenderSource {
  /** 影子快照（`ReplayPlayer.snapshot`；无效录像 = null）。 */
  readonly snapshot: Readonly<BeadsSnapshot> | null;
  readonly currentLevel: BeadsLevelRaw;
  readonly model: ReplayViewModel;
  /**
   * `[WXG-T-996]` 页面转场（`ux §5` 200/150ms）：0..1 不透明度 + 12px 纵向位移。
   * 缺省 = 静息帧（金样本 / 旧调用方零漂移）；`reduceMotion` 由壳层置为无位移。
   */
  readonly fade?: { readonly opacity: number; readonly dy: number };
  /** `[WXG-T-996]` seek 静态提示（「定位中…」，空 = 画正常时间标签）。 */
  readonly hint?: string;
}

/** 热路径复用写槽（每帧仅覆写字段，避免新建指标对象）。 */
const _replayMetricsBuf: { hudDy: number; safeTop: number; capsuleBottom: number; safeBottom: number } = {
  hudDy: 0,
  safeTop: 0,
  capsuleBottom: 0,
  safeBottom: 0,
};

function replayMetricsOf(snap: Readonly<BeadsSnapshot> | null): ReplaySafeMetrics | undefined {
  if (!snap) return undefined;
  _replayMetricsBuf.hudDy = snap.hudDy;
  _replayMetricsBuf.safeTop = snap.safeTop;
  _replayMetricsBuf.capsuleBottom = snap.capsuleBottom;
  _replayMetricsBuf.safeBottom = snap.safeBottom;
  return _replayMetricsBuf;
}

export function renderReplayPage(
  src: ReplayRenderSource,
  palette: BeadsPalette,
  builder: RenderModelBuilder,
): void {
  builder.setBackground(palette.background);
  const model = src.model;
  // `[WXG-T-996]` 转场：底色恒不透明，内容层整体淡入淡出 + 12px 位移（棋盘为复用整页层，不位移）。
  const alpha = src.fade?.opacity ?? 1;
  const dy = src.fade?.dy ?? 0;
  if (alpha < 1) builder.setAlpha(alpha);
  if (src.snapshot) {
    // `[WXG-T-1342]` 复用对局页场景但关掉 HUD / 道具带 / 展开钮 / 相机导航 / 进关卷帘与震屏变换。
    buildBeadsView(builder, src.snapshot, palette, beadInksFor(src.currentLevel), { replayMode: true });
  }

  const layout = replayChromeLayout(replayMetricsOf(src.snapshot));
  // 转场 dy 仅作用于回放控件层（背景/棋盘/托盘不位移）；`replayMode` 已跳过 `shakeS`。
  drawExitButton(builder, layout, dy);
  drawStatusPlaque(builder, model, layout, dy);
  drawLevelTitle(builder, src, layout, dy);
  drawTransportBand(builder, model, layout, dy, src.hint);

  if (model.ended) drawReplayEndBar(builder, palette, model, src.currentLevel.id);
  if (alpha < 1) builder.resetAlpha();
}

/** 顶栏左：复用圆木底 `btnCircle`（缺图回退暖木圆底）+ 返回箭头矢量。 */
function drawExitButton(builder: RenderModelBuilder, layout: ReplayChromeLayout, dy: number): void {
  const r = layout.exitRect;
  const cx = r.x + r.w / 2;
  const cy = r.bottom + r.h / 2 + dy;
  const d = MENU_TOPBAR_VISUAL_D;
  if (menuBitmapReady(MENU_TEXTURES.btnCircle)) {
    builder.blit(MENU_TEXTURES.btnCircle, cx - d / 2, cy - d / 2, d, d);
  } else {
    builder.circle(cx, cy, d / 2, {
      fill: WOOD_CONTROL_INK.confirmBg,
      stroke: WOOD_CONTROL_INK.confirmStroke,
      lineWidth: 2.5,
    });
  }
  const ink = WOOD_CONTROL_INK.confirmText;
  builder.line(cx + 12, cy, cx - 12, cy, ink, 4);
  builder.line(cx - 12, cy, cx - 3, cy + 10, ink, 4);
  builder.line(cx - 12, cy, cx - 3, cy - 10, ink, 4);
}

/** 顶栏中：复用闹钟木牌 `hudTimerWood`（缺图回退暖木胶囊）显示来源与状态。 */
function drawStatusPlaque(
  builder: RenderModelBuilder,
  model: ReplayViewModel,
  layout: ReplayChromeLayout,
  dy: number,
): void {
  const capW = TIMER_CAPSULE.w;
  const capH = TIMER_CAPSULE.h;
  const capLeft = DESIGN_W / 2 - capW / 2;
  const cy = layout.statusCy + dy;
  const capBottom = cy - capH / 2;
  if (menuBitmapReady(MENU_TEXTURES.hudTimerWood)) {
    builder.blit(MENU_TEXTURES.hudTimerWood, capLeft, capBottom, capW, capH);
  } else {
    builder.rect(capLeft, capBottom - TIMER_CAPSULE_SHADOW_DY, capW, capH, {
      fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.38),
      radius: TIMER_CAPSULE.radius,
    });
    builder.rect(capLeft, capBottom, capW, capH, {
      fill: WOOD_CONTROL_INK.confirmBg,
      stroke: WOOD_CONTROL_INK.confirmStroke,
      lineWidth: 2.5,
      radius: TIMER_CAPSULE.radius,
    });
    builder.rect(capLeft + 18, capBottom + capH - 6, capW - 36, 3, {
      fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.6),
      radius: 1.5,
    });
  }
  const sourceLabel = model.source === 'bot-demo' ? '机器人演示' : '我的上一局';
  const statusLabel = model.ended ? '已结束' : model.playing ? '回放中' : '已暂停';
  builder.text(DESIGN_W / 2, cy, `${sourceLabel} · ${statusLabel}`, {
    fill: WOOD_CONTROL_INK.confirmText,
    font: UI_FONT.hudSmall,
    align: 'center',
    baseline: 'middle',
  });
}

/** 顶栏下：镂空描边关标（有章节归属 → `回放 · 第X-X关 大关名 小关名`，否则回退 `回放 · 第 N 关`）。 */
function drawLevelTitle(
  builder: RenderModelBuilder,
  src: ReplayRenderSource,
  layout: ReplayChromeLayout,
  dy: number,
): void {
  const snap = src.snapshot;
  const title = snap && snap.arcSeq > 0
    ? `回放 · 第${snap.arcSeq}-${snap.levelInArc}关 ${snap.arcTitle}${snap.levelName ? ` ${snap.levelName}` : ''}`
    : `回放 · 第 ${src.currentLevel.id} 关`;
  drawHollowOutlinedText(builder, DESIGN_W / 2, layout.levelInfoY + dy, title, UI_FONT.levelCellName);
}

/** 底部传输带：播放/暂停圆木钮 + 暖木进度条（轨道/填充/圆形滑块/时间）+ 倍速暖木钮。 */
function drawTransportBand(
  builder: RenderModelBuilder,
  model: ReplayViewModel,
  layout: ReplayChromeLayout,
  dy: number,
  hint: string | undefined,
): void {
  // 左：播放 / 暂停圆木钮（复用 btnCircle，缺图回退暖木圆底 + ▶/⏸ 矢量）。
  const play = layout.playRect;
  const playCx = play.x + play.w / 2;
  const playCy = play.bottom + play.h / 2 + dy;
  if (menuBitmapReady(MENU_TEXTURES.btnCircle)) {
    builder.blit(MENU_TEXTURES.btnCircle, play.x, play.bottom + dy, play.w, play.h);
  } else {
    builder.circle(playCx, playCy, play.w / 2, {
      fill: WOOD_CONTROL_INK.confirmBg,
      stroke: WOOD_CONTROL_INK.confirmStroke,
      lineWidth: 2.5,
    });
  }
  drawTransportIcon(builder, model.playing, playCx, playCy);

  // 中：暖木轨道 + 填充 + 圆形滑块（progress 钳位 [0,1]）。
  const track = layout.progressTrack;
  const trackBottom = track.bottom + dy;
  builder.rect(track.x, trackBottom, track.w, track.h, {
    fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.9),
    stroke: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.8),
    lineWidth: 1.5,
    radius: track.h / 2,
  });
  const progress = model.progress > 0 ? (model.progress < 1 ? model.progress : 1) : 0;
  if (progress > 0) {
    builder.rect(track.x, trackBottom, Math.max(track.h, track.w * progress), track.h, {
      fill: WOOD_CONTROL_INK.goldAccent,
      radius: track.h / 2,
    });
  }
  builder.circle(track.x + track.w * progress, trackBottom + track.h / 2, REPLAY_KNOB_R, {
    fill: WOOD_CONTROL_INK.confirmText,
    stroke: WOOD_CONTROL_INK.confirmStroke,
    lineWidth: 2,
  });

  // 时间标签「已播 / 总长」；seek 后 250ms 内改画静态「定位中…」（不做转圈）。
  const atSec = Number.isFinite(model.atMs) ? Math.floor(model.atMs / 1000) : 0;
  const durSec = Number.isFinite(model.durationMs) ? Math.floor(model.durationMs / 1000) : 0;
  builder.text(DESIGN_W / 2, layout.timeLabelY + dy, hint && hint.length > 0
    ? hint
    : `${formatTime(atSec)} / ${formatTime(durSec)}`, {
    fill: WOOD_CONTROL_INK.linenText,
    font: UI_FONT.hudSmall,
    align: 'center',
    baseline: 'middle',
  });

  // 右：倍速暖木钮（`1x/2x/4x`，文案即状态）。
  const speed = layout.speedRect;
  const speedBottom = speed.bottom + dy;
  builder.rect(speed.x, speedBottom - TIMER_CAPSULE_SHADOW_DY, speed.w, speed.h, {
    fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.35),
    radius: REPLAY_SPEED_RADIUS,
  });
  builder.rect(speed.x, speedBottom, speed.w, speed.h, {
    fill: WOOD_CONTROL_INK.confirmBg,
    stroke: WOOD_CONTROL_INK.confirmStroke,
    lineWidth: 2.5,
    radius: REPLAY_SPEED_RADIUS,
  });
  builder.rect(speed.x + 14, speedBottom + speed.h - 7, Math.max(0, speed.w - 28), 3, {
    fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.55),
    radius: 1.5,
  });
  builder.text(speed.x + speed.w / 2, speedBottom + speed.h / 2, `${model.speed}x`, {
    fill: WOOD_CONTROL_INK.confirmText,
    font: UI_FONT.button,
    align: 'center',
    baseline: 'middle',
  });
}

/** `[WXG-T-996]` 传输带图标（C5）：playing = 两根竖条（⏸），暂停 / 播完 = 三角（▶）。 */
function drawTransportIcon(
  builder: RenderModelBuilder,
  playing: boolean,
  cx: number,
  cy: number,
): void {
  const ink = WOOD_CONTROL_INK.confirmText;
  if (playing) {
    builder.rect(cx - 15, cy - 17, 10, 34, { fill: ink, radius: 3 });
    builder.rect(cx + 5, cy - 17, 10, 34, { fill: ink, radius: 3 });
    return;
  }
  // 三角右偏 3px 做视觉居中（几何重心在 1/3 处）。
  builder.polygon([cx + 17, cy, cx - 11, cy + 19, cx - 11, cy - 19], { fill: ink });
}

/** 回放结束底双钮复用写槽（`[0]` 重播主钮 / `[1]` 退出，与命中同源 `dlg.buttons[0..1]`）。 */
const REPLAY_END_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.button },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button },
];
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 关卡号经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _demoLevelId = 0;

/**
 * 演示结束内容腿：副文案「机器人完成了第 N 关」居中于 content（`ux §3.3`）。
 * `content` 由模版传入时**已是换算后坐标**（`_contentGeoBuf` 全过 `frame*`），⛔ 不得再套
 * `frameX/frameY`（双重换算，T-Fix-03）；`T-Fix-01`：木面内容框内奶油白 + 深投影。
 */
function drawReplayDemoContent(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  b.text(content.x + content.w / 2, content.y + content.h / 2, `机器人完成了第 ${_demoLevelId} 关`, {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, UI_FONT.hudSmall),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
}

/**
 * `[WXG-T-1247]` own-last 内容腿（spec `beads-dialog-content-play §3.2-4`）：居中
 * 「本局回放已播完」（奶油白 + 深投影），补齐与 `P08b 演示结束` 对称统一的暖木凹槽体验。
 * `content` 由模版传入时**已是换算后坐标**，⛔ 不得再套 `frameX/frameY`（T-Fix-03 判例）。
 */
function drawReplayOwnContent(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  b.text(content.x + content.w / 2, content.y + content.h / 2, '本局回放已播完', {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, UI_FONT.hudSmall),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
}

/**
 * 结束条（`[WXG-T-1222]` 包 3 spec §3.2-7；`[WXG-T-1247]` 包 2 spec §3.2-4 收口）：
 * 拆**平级前置** `'replay-end:scrim'` 容器（深蓝灰 `DIALOG_SCRIM` × normal 0.5 恒浓度，
 * 先出现 ⇒ 整棵在 `'replay-end'` 容器之下）+ `'replay-end'` 容器，内调
 * `drawDialogTemplate('short', 2, false)` —— `[WXG-T-1247]` 起 `own-last` 与 `bot-demo`
 * **统一** `contentFrame: true, clipContent: true`（暗胡桃木凹槽内容框）；
 * `bot-demo` 副文「机器人完成了第 N 关」/ `own-last` 副文「本局回放已播完」各走模块级内容腿。
 */
function drawReplayEndBar(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  model: ReplayViewModel,
  levelId: number,
): void {
  const demo = model.source === 'bot-demo';
  builder.beginContainer('replay-end:scrim');
  builder.rect(0, 0, DESIGN_W, liveDesignHeight(), {
    fill: scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.normal),
  });
  builder.endContainer();
  builder.beginContainer('replay-end');
  REPLAY_END_BTN_BUF[0]!.label = demo ? '再看一遍' : '重播';
  REPLAY_END_BTN_BUF[1]!.label = '退出';
  _demoLevelId = levelId;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('short', 2, false),
    {
      titleKey: demo ? 'demoEnd' : 'replayEnd',
      title: demo ? '演示结束' : '回放结束',
      // `[WXG-T-1247]`（spec §3.2-4）：两态统一开暗胡桃木凹槽内容框 + 开裁切（P08a/P08b 对称）。
      contentFrame: true,
      clipContent: true,
      buttons: REPLAY_END_BTN_BUF,
    },
    demo ? drawReplayDemoContent : drawReplayOwnContent,
  );
  builder.endContainer();
}

/** 命中（设计坐标）类型：口径归 `systems/replay-transport.ts`（壳可直用，⛔ 壳不 import view）。 */
export type { ReplayHit } from '../systems/replay-transport.js';
