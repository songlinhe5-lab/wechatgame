/**
 * Beads view model — snapshot → draw commands.
 *
 * Pure function of the snapshot: same snapshot in, same commands out
 * (control-manifest §8; never mutates the game). Layout geometry lives in
 * `config/tuning.ts`; the play scene (HUD / board / tray / powerups / zoom)
 * moved to `view/play-page.ts` under UI-41. This file keeps the **门面**
 * `buildBeadsView` (§9-4) and the modal layers drawn above it:
 * pause / clear / fail / sprint-settle / finish / banners + confetti sandwich.
 */

import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import {
  CLEAR_BTN_SLICE,
  CLEAR_CONTENT_BAND,
  CLEAR_MENU_SLICE,
  CLEAR_NEXT_SLICE,
  CLEAR_PAPER_BTN_SLICE,
  DESIGN_W,
  FINISH_CONTENT_BAND,
  FINISH_STAR_SIZE,
  MENU_TEXTURES,
  PAUSE_BTN,
  tierSecondsFor,
  THUMB_MATRIX_N,
  THUMB_TOP_INSET,
  UI_CONTAINER,
  CONFETTI_COUNT,
  CONFETTI_NOFLY_YMIN,
  CONFETTI_NOFLY_YMAX,
  DAILY_CHALLENGE_BASE_COINS,
  DAILY_STREAK_MILESTONES,
  dialogShiftY,
  liveDesignHeight,
} from '../config/tuning.js';
import type { BeadsSnapshot } from '../game/state.js';
import { pausePanelLayout, type PanelButton } from '../systems/pause-panel.js';
import { COPY_TOKENS } from '../config/copy-tokens.js';
import { CONFETTI_COLORS, STAR_GOLD, withAlpha, type BeadInks, type BeadsPalette } from './palette.js';
import {
  CLEAR_PANEL_TITLE,
  DAILY_CLEAR_PANEL_TITLE,
  ZEN_CLEAR_PANEL_TITLE,
  clearPanelLabel,
  clearPanelLayout,
} from '../systems/clear-panel.js';
import {
  FINISH_MAX_STARS_PER_LEVEL,
  FINISH_PANEL_TITLE,
  FINISH_PANEL_TITLE_CHAPTER,
  finishPanelLabel,
  finishPanelLayout,
} from '../systems/finish-panel.js';
import {
  SPRINT_SETTLE_NEW_BEST,
  SPRINT_SETTLE_TITLE,
  sprintSettleLabel,
  sprintSettleLayout,
  sprintSettleRows,
} from '../systems/sprint-settle.js';
import { drawLevelThumb } from './menu-signage.js';
import {
  confettiFrame,
  confettiIsForeground,
  confettiQuad,
} from './scene-vfx.js';
import type { ConfettiBeadState } from './scene-vfx.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
// `[WXG-T-1222]` 包 3：对局侧弹窗唯一入口 = `drawDialogTemplate`（零残留 DialogShell 直调）。
import {
  computeDialogLayout,
  drawDialogTemplate,
  type DialogBox,
  type MutableDialogButtonSpec,
} from './dialog-template.js';
// `T-Fix-01`：木面内容框（`contentFrame: true` 档）内文字统一奶油白 + 深投影（单源 wood-controls）。
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
// `[WXG-T-1222]` 包 3：平级前置遮罩（`{name}:scrim` 容器）取色/采样单源。
import { DIALOG_SCRIM, sampleDialogMotion, type MutableDialogMotionSample } from '../config/tuning/dialog.js';
// `[WXG-T-1222]` 包 3 Task 4.2：`view-model` 对 `DialogShell` 四件套的直调全部退场
//（pause/fail/buyConfirm/sprint-settle/clear/finish 全归 `drawDialogTemplate`）。
import { drawButton, drawDashedRect } from './ui-widgets.js';
import { menuBitmapReady } from './meta-widgets.js';
import { UI_FONT, bodyFont, drawPaperPanel, formatDurationCn, pressOffset, scrimFill } from './ui-theme.js';
import { drawPlayPage } from './play-page.js';
import { drawRankPanel } from './rank-view.js';
import { starPoints, starPointsInto } from './shape-utils.js';
import { createTimeoutViewModel, updateTimeoutViewModel } from './timeout-view-model.js';
import { drawTimeoutView } from './timeout-view.js';

/** 按下态绘制 y 偏移（算法在 `ui-theme::pressOffset`，本包装只取快照字段）。 */
function pressDy(snap: BeadsSnapshot, id: string): number {
  return pressOffset(snap.pressedButton === id, snap.reduceMotion);
}

/** Panel button copy — v1.8 三钮（设置项已全部迁菜单 `settings` 弹窗） + EP15-S2 托管行. */
function panelLabel(id: PanelButton['id'], snap: BeadsSnapshot): string {
  switch (id) {
    case 'resume':
      return '继续';
    case 'restart':
      // [WXG-T-1189] 禅意暂停面板文案适配（Q3=A）。
      // [WXG-T-1190] 每日暂停面板 ⇒「重玩今日」（免体力 retry 同关）。
      return snap.mode === 'zen'
        ? '重新开始'
        : snap.mode === 'sprint'
          ? '重新冲刺'
          : snap.mode === 'daily'
            ? '重玩今日'
            : '重玩本关';
    case 'go-menu':
      return snap.mode === 'zen' ? '回展厅' : '回主菜单';
    case 'toggle-assist':
      // `[WXG-T-1170]` 用户裁定「照稿面文案，行为不动」：主行 = 稿「托管」，开/关读数退役
      //（副行「看广告启动 · 每日3次 · 保证1星」为静态稿文案；点击仍走 toggle-assist）。
      return '托管';
    default:
      return '';
  }
}

/**
 * `[WXG-T-440]` 对局相位面板种类 —— **单一真源**（`ui/phase-route-binder::PhaseModal` 是本类型的
 * 别名 re-export；`view` 层不反向 import `ui` 层，避免循环）。
 */
export type PlayPanelName = 'pause' | 'clear' | 'fail' | 'sprint-settle' | 'finish' | 'rank';

/**
 * 玩法**页面层**（= `play` 路由的 `draw`）。Read-only over the snapshot by construction.
 *
 * `[WXG-T-440 / ADR-0033 边界②]` 相位面板已注册成 modal 路由（{@link buildPhasePanel} 是它们的
 * draw）⇒ 本函数**不再画面板**，相位面板的容器边界由 `UiRoot.draw` 按路由统一发。
 * 留在这里的只有「与相位正交」的两类叠加物：买确认（`playing` 相位）、相位横幅。
 */
export function buildBeadsView(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  /** 珠色墨水组（v1.40 关卡色板；game 侧按当前关卡解析传入，热路径零分配）。 */
  inks: BeadInks,
): void {
  // UI-41：对局页基础场景（伪震屏 / 底色 / HUD / 棋盘 / 缩放 / 托盘 / 展开 / 道具带 / 扫光 / 连击）
  // 收口在 `view/play-page.ts::drawPlayPage`，层序与拆分前逐字一致。
  // 缩放条仅 PLAYING 画：由 game 侧投影 `snap.showZoomControl`，视图层不再比较 phase（§20-3）。
  drawPlayPage(builder, snap, palette, inks, snap.showZoomControl);
  // G6 MAIN 36 枚：结算彩带的「远处」一半，恒在相位面板容器**之下**（§1.6.6 sandwich 的下半）。
  drawConfetti(builder, snap, false);
  // 相位横幅：面板可见时自身早退 ⇒ 落页面层与旧序等价。
  drawBanners(builder, snap, palette);
  // 买确认与相位正交（只在 `playing` 出现）⇒ 仍属页面层。
  // `[WXG-T-1222]` 包 3：拆**平级前置** `'buy:scrim'` 容器（深蓝灰 `DIALOG_SCRIM` ×
  // Q 弹 `scrimAlphaMul`；T-1028 通道翻转判例：容器内联遮罩会罩暗 BlitLayerUI 木牌）+
  // `'buy'` 内容容器；`alpha <= 0` 整容器跳过（同 `UiRoot.draw` 口径）。
  if (snap.buyConfirmPrice > 0) {
    const m = sampleDialogMotion(snap.buyConfirmModalState, snap.buyConfirmProgress, snap.reduceMotion, BUY_MOTION_BUF);
    const alpha = DIALOG_SCRIM.alpha.normal * m.scrimAlphaMul;
    if (alpha > 0) {
      builder.beginContainer(BUY_SCRIM_SCOPE_ID);
      builder.rect(0, 0, DESIGN_W, liveDesignHeight(), { fill: scrimFill(DIALOG_SCRIM.rgb, alpha) });
      builder.endContainer();
    }
    builder.beginContainer(BUY_SCOPE_ID);
    drawBuyConfirm(builder, snap, palette);
    builder.endContainer();
  }
}

/**
 * `[WXG-T-440 / ADR-0033 边界②]` 相位面板的 `draw`（= `pause` / `clear` / `fail` /
 * `sprint-settle` / `finish` 五条 modal 路由的内容）。容器边界由 `UiRoot.draw` 包。
 *
 * 层序逐相位复刻搬栈前 `buildBeadsView` 的全局序（`clear` = 面板后画 FG，其余 = FG 先画），
 * 并把好友榜面板留在最上 ⇒ **视觉零漂移**，只有容器归属变了。
 */
export function buildPhasePanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  name: PlayPanelName,
): void {
  switch (name) {
    case 'clear':
      drawClearPanel(builder, snap, palette);
      drawConfetti(builder, snap, true); // G6 FG 8 枚（近处）：结算面板之上，入禁飞带不画
      break;
    case 'finish':
      drawConfetti(builder, snap, true);
      drawFinishPanel(builder, snap, palette);
      break;
    case 'pause':
      drawConfetti(builder, snap, true);
      drawPausePanel(builder, snap, palette);
      break;
    case 'fail':
      drawConfetti(builder, snap, true);
      drawFailPanel(builder, snap, palette);
      break;
    case 'sprint-settle':
      drawConfetti(builder, snap, true);
      drawSprintSettle(builder, snap, palette);
      break;
    case 'rank':
      // `[WXG-T-1222]` 包 3：对局侧好友榜升为独立 modal 路由（`rank:scrim` 平级前置遮罩
      // 由路由声明注入，本容器零内联遮罩；§6 Scenario 4-① 关榜后完整回下层相位面板）。
      if (snap.rankPanel) drawRankPanel(builder, palette, snap.rankPanel, snap.reduceMotion);
      break;
  }
}

/** 买确认容器 id（`UiRoot`/`bindings` 只按容器序排，id 仅供调试读）。 */
const BUY_SCOPE_ID = 'buy';
/** 平级前置遮罩容器 id（`buy` 的兄弟容器，先出现 ⇒ 整棵在 `buy` 之下）。 */
const BUY_SCRIM_SCOPE_ID = 'buy:scrim';
/** 买确认遮罩采样复用写槽（热路径零分配）。 */
const BUY_MOTION_BUF: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };

/** 快照里当前可见的相位面板（多者同时可见属异常，按固定优先级取第一）。 */
export function panelOf(snap: BeadsSnapshot): PlayPanelName | null {
  if (snap.clearPanelVisible) return 'clear';
  if (snap.finishPanelVisible) return 'finish';
  if (snap.panelVisible) return 'pause';
  if (snap.sprintSettleVisible) return 'sprint-settle';
  if (usesFailOverlay(snap)) return 'fail';
  return null;
}

/**
 * `[WXG-T-440]` **无导航栈场景的一帧**（Node 视图单测、harness 快照）：页面层 + 当前相位面板。
 *
 * 与生产路径同一批组件（{@link buildBeadsView} + {@link buildPhasePanel}），差别只有两点：
 * ① 不按路由栈而是按快照选面板；② **不包容器边界**（那是 `UiRoot.draw` 的职责，由 `ui-golden`
 * 对全部十一帧覆盖）。⛔ 生产绘制腿不得改调本函数（会绕开路由与容器）。
 */
export function buildBeadsFrame(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  inks: BeadInks,
): void {
  buildBeadsView(builder, snap, palette, inks);
  const panel = panelOf(snap);
  if (panel) buildPhasePanel(builder, snap, palette, panel);
}


// ───────────────────────────────────────────────── S9 pause panel (ux-spec §3.3)

/**
 * Scrim + dialog, drawn last but before banners so an overlaid banner (e.g. the
 * PAUSED caption) still reads above it. Read-only: everything comes from the
 * snapshot and the static `pausePanelLayout()` used by the router too.
 *
 * Animation: scrim alpha and plate scale ramp monotonically with
 * `snap.panelProgress` for `PANEL_IN_MS` ms in / `PANEL_OUT_MS` ms out
 * (ux-spec §5) — a single ramp per direction, so nothing can exceed the
 * ≤3 Hz flicker red line.
 */
/** 暂停底双钮（模版钮行）的复用写槽（热路径零分配；variant 恒 `cancel`）。 */
const PAUSE_ROW_BTNS: MutableDialogButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** 底双钮 id 序（与 `PAUSE_ROW_BTNS` 槽位一一对应）。 */
const PAUSE_ROW_IDS: readonly PanelButton['id'][] = ['restart', 'go-menu'];
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _pauseSnap: BeadsSnapshot | null = null;
let _pausePalette: BeadsPalette | null = null;
let _pauseLayout: ReturnType<typeof pausePanelLayout> | null = null;

/**
 * `[WXG-T-1170]` Figma「暂停对话框」`644:71` **位图全还原**（用户裁定 A + 「托管照稿文案、
 * 行为不动」）。
 *
 * `[WXG-T-1222]` 包 3：整版切 `drawDialogTemplate('tall', 2 钮, showClose:true)` ——
 * 底板 / 标题（暖杏金）/ 右上叉 / 底双钮（216×76 木面）全归模版；内容腿只绘「继续」
 * 400×128 与「托管」400×112（全部过 `frame*` 同轴换算，K-186）；遮罩由路由
 * `dialogPhaseRoute('pause')` 的平级前置 `pause:scrim` 容器注入（本容器零内联遮罩）。
 * 按下态：底双钮经 `spec.buttons[].pressed`，右上叉 `closePressed`，内容腿 `pressDy`。
 */
function drawPausePanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.panelVisible) return;
  const layout = pausePanelLayout(snap.mode);
  // 模版底双钮（`restart` / `go-menu`，与命中同源 `dlg.buttons[0..1]`）。
  for (let i = 0; i < 2; i += 1) {
    const b = PAUSE_ROW_BTNS[i]!;
    const id = PAUSE_ROW_IDS[i]!;
    b.label = panelLabel(id, snap);
    b.pressed = snap.pressedButton === id;
  }
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _pauseSnap = snap;
  _pausePalette = palette;
  _pauseLayout = layout;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('tall', 2, true),
    {
      titleKey: 'pause',
      title: '暂停',
      closePressed: snap.pressedButton === 'pause-close',
      buttons: PAUSE_ROW_BTNS,
      contentFrame: false,
      clipContent: true,
      modalState: snap.panelModalState,
      progress: snap.panelProgress,
      reduceMotion: snap.reduceMotion,
    },
    drawPauseContentLeg,
  );
}

/** 暂停内容腿：`layout.buttons[0..1]` = resume / toggle-assist（继续 400×128 + 托管 400×112）。 */
function drawPauseContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  const snap = _pauseSnap as BeadsSnapshot;
  const palette = _pausePalette as BeadsPalette;
  const layout = _pauseLayout as ReturnType<typeof pausePanelLayout>;
  // 内容腿：`layout.buttons[0..1]` = resume / toggle-assist（继续 400×128 + 托管 400×112）。
  for (let i = 0; i < 2; i += 1) {
    const button = layout.buttons[i]!;
    const bw = frameLen(geo, button.rect.xMax - button.rect.xMin);
    const bh = frameLen(geo, button.rect.yMax - button.rect.yMin);
    const bx = frameX(geo, button.rect.xMin);
    const by = frameY(geo, button.rect.yMin) + pressDy(snap, button.id);
    const pressed = snap.pressedButton === button.id;
    const label = panelLabel(button.id, snap);
    if (button.id === 'resume') {
      const tex = MENU_TEXTURES.pauseBtnResume;
      if (menuBitmapReady(tex)) {
        b.blit(tex, bx, by, bw, bh);
        b.text(bx + bw / 2, by + bh / 2, label, {
          fill: palette.clearTextInk,
          font: frameFont(geo, UI_FONT.pauseResume),
          align: 'center',
          baseline: 'middle',
        });
      } else {
        // `T-Fix-03`：圆角随模版缩放同比（`frameLen`，撤裸设计 px 常量）。
        drawButton(b, palette, bx, by, bw, bh, 'wood', frameLen(geo, UI_CONTAINER.radiusWood), label, frameFont(geo, UI_FONT.pauseResume), pressed);
      }
    } else {
      const tex = MENU_TEXTURES.pauseBtnAssist;
      if (menuBitmapReady(tex)) {
        b.blit(tex, bx, by, bw, bh);
        // 稿双行：主行 36 #3D2E1E（钮顶下 40）+ 副行 22 #6B4724（钮顶下 80；稿 18 低于
        // 可读档 ⇒ `plateSub` 22，判例同 T-614 副行 20→22）。
        const cx = bx + bw / 2;
        b.text(cx, by + bh - frameLen(geo, PAUSE_BTN.assist.titleCyDown), label, {
          fill: palette.clearMenuInk,
          font: frameFont(geo, UI_FONT.pauseAssist),
          align: 'center',
          baseline: 'middle',
        });
        b.text(cx, by + bh - frameLen(geo, PAUSE_BTN.assist.subCyDown), '看广告启动 · 每日3次 · 保证1星', {
          fill: palette.pauseAssistSubInk,
          font: frameFont(geo, UI_FONT.plateSub),
          align: 'center',
          baseline: 'middle',
        });
      } else {
        // `T-Fix-03`：圆角随模版缩放同比（`frameLen`，撤裸设计 px 常量）。
        drawButton(b, palette, bx, by, bw, bh, 'paper', frameLen(geo, UI_CONTAINER.radiusCard), label, frameFont(geo, UI_FONT.pauseAssist), pressed);
      }
    }
  }
}

// ─────────────────────────────────────── 道具购买确认（ux-spec §3.7）

/**
 * 豆子购买确认弹窗（§3.6 v1.80 唯一出口）。
 *
 * `[WXG-T-1222]` 包 3：整版切 `drawDialogTemplate('short', 2 钮, showClose:true)` ——
 * 撤内联 `drawModalScrim`（遮罩归平级前置 `buy:scrim` 容器，见 `buildBeadsView`）与
 * DialogShell 直调；内容腿 = 价格行「花 {n} 豆」居中于内容区（全部过 `frame*`，K-186）；
 * 右上叉按下态经 `closePressed`（`'buy-close'`）。Q 弹动效走 `snap.buyConfirmModalState`
 * / `snap.buyConfirmProgress`（`BeadsGame._buyConfirmModal` 同源投影）。
 *
 * 只读：价从快照来（`snap.buyConfirmPrice`）、文案从 `COPY_TOKENS` 来、几何从布局来。
 */
/** 购买确认底双钮复用写槽（`[0]` 取消 / `[1]` 确定，与命中同源 `dlg.buttons[0..1]`）。 */
const BUY_ROW_BTNS: MutableDialogButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** `T-Fix-02`：内容腿槽位（价格数字同帧消费）。 */
let _buyPrice = 0;

/** 购买确认内容腿：价格行居中于内容区（`T-Fix-01`：木面内容框内奶油白 + 深投影）。 */
function drawBuyConfirmContent(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  b.text(content.x + content.w / 2, content.y + content.h / 2, COPY_TOKENS.powerup_buy_confirm_price.replace('{n}', `${_buyPrice}`), {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, UI_FONT.panelButton),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
}

function drawBuyConfirm(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette): void {
  const price = snap.buyConfirmPrice;
  if (price <= 0) return;
  BUY_ROW_BTNS[0]!.label = COPY_TOKENS.btn_cancel_label;
  BUY_ROW_BTNS[0]!.pressed = snap.pressedButton === 'buy-cancel';
  BUY_ROW_BTNS[1]!.label = COPY_TOKENS.btn_confirm_label;
  BUY_ROW_BTNS[1]!.pressed = snap.pressedButton === 'buy-confirm';
  _buyPrice = price;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('short', 2, true),
    {
      titleKey: 'buyConfirm',
      title: COPY_TOKENS.powerup_buy_confirm_title,
      closePressed: snap.pressedButton === 'buy-close',
      buttons: BUY_ROW_BTNS,
      contentFrame: true,
      clipContent: true,
      modalState: snap.buyConfirmModalState,
      progress: snap.buyConfirmProgress,
      reduceMotion: snap.reduceMotion,
    },
    drawBuyConfirmContent,
  );
}

function usesFailOverlay(snap: BeadsSnapshot): boolean {
  return snap.failOverlayActive;
}

// ─────────────────────────────────────── sprint settle (ux-spec §3.5 左列)

/** 冲刺结算底双钮复用写槽（`[0]` 再来一局 / `[1]` 返回关卡，与命中同源 `dlg.buttons[0..1]`）。 */
const SPRINT_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];

/**
 * 冲刺结算面板（`GAME_OVER` · 冲刺态）：三行内容（单局 / 最高梯位 / 最高连击）+ NEW BEST
 * 角标（`score-combo §8-11`：**仅破纪录时渲染**）+ 底双钮。**不画续时主钮**（§3.5 明文：
 * 「冲刺归零：不出现续时主钮，只走左列冲刺结算」）。
 *
 * `[WXG-T-1222]` 包 3（spec §3.2-5）：整版切 `drawDialogTemplate('medium', 2, false)` ——
 * 底板 / 标题（暖杏金 64px）/ 双钮全归模版；内容腿（角标 + 3 行统计）全过 `frame*`。
 * 遮罩由路由 `dialogPhaseRoute('sprint-settle')` 的平级前置 `{sprint-settle}:scrim` 容器注入。
 *
 * 几何取自 `sprintSettleLayout()`（与命中测试**同一真源**），文案取自 `sprintSettleRows()`
 * （纯函数）——视图不自持数据、不自持计时。
 */
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _sprintSnap: BeadsSnapshot | null = null;
let _sprintPalette: BeadsPalette | null = null;
let _sprintLayout: ReturnType<typeof sprintSettleLayout> | null = null;

/** 冲刺结算内容腿：NEW BEST 角标 + 3 行统计（`T-Fix-01`：木面内容框内奶油白 + 深投影）。 */
function drawSprintSettleContent(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  const snap = _sprintSnap as BeadsSnapshot;
  const palette = _sprintPalette as BeadsPalette;
  const layout = _sprintLayout as ReturnType<typeof sprintSettleLayout>;
  // NEW BEST 角标（`§8-11`：仅破纪录时渲染；水平居中于 content 顶下 22）。
  if (snap.isNewBest) {
    const badge = layout.badge;
    b.rect(frameX(geo, badge.xMin), frameY(geo, badge.yMin), frameLen(geo, badge.xMax - badge.xMin), frameLen(geo, badge.yMax - badge.yMin), {
      fill: palette.accentPrimary, // F6：NEW BEST 角标 → accent_primary（§3.5）。
      radius: frameLen(geo, 8),
    });
    b.text(
      frameX(geo, (badge.xMin + badge.xMax) / 2),
      frameY(geo, (badge.yMin + badge.yMax) / 2),
      SPRINT_SETTLE_NEW_BEST,
      // BD-45（WXG-T-127）：**固定 28px**，不走 bodyFont（E2 大字号）—— F7⑤ 明文
      // 「数字/标题/按钮字号不随开关变化」，角标属该族；且 35px「NEW BEST」实测
      // 183px 会再度溢出 168 底衬（宽度按 28px 的 147px 闭口计算）。
      { fill: palette.panel, font: frameFont(geo, UI_FONT.hudSmall), align: 'center', baseline: 'middle' },
    );
  }
  const values = sprintSettleRows({
    score: snap.score,
    bestStage: snap.sprintRunBestStage,
    bestStreak: snap.sprintRunBestStreak,
  });
  for (let i = 0; i < layout.rows.length; i++) {
    const row = layout.rows[i]!;
    if (row.label) {
      b.text(frameX(geo, row.labelX), frameY(geo, row.y), row.label, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
      });
    }
    b.text(frameX(geo, row.valueX), frameY(geo, row.y), values[i] ?? '', {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, bodyFont(snap.largeText, 'hudSmall')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
  }
}

function drawSprintSettle(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.sprintSettleVisible) return;
  const layout = sprintSettleLayout();
  SPRINT_BTN_BUF[0]!.label = sprintSettleLabel('again');
  SPRINT_BTN_BUF[0]!.pressed = snap.pressedButton === 'again';
  SPRINT_BTN_BUF[1]!.label = sprintSettleLabel('back');
  SPRINT_BTN_BUF[1]!.pressed = snap.pressedButton === 'back';
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _sprintSnap = snap;
  _sprintPalette = palette;
  _sprintLayout = layout;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('medium', 2, false),
    {
      titleKey: 'sprintSettle',
      title: SPRINT_SETTLE_TITLE,
      // `T-Fix-01`（spec §3.1 行 6）：统计行坐木面内容框 ⇒ 开框 + 开裁切。
      contentFrame: true,
      clipContent: true,
      modalState: snap.sprintSettleModalState,
      progress: snap.sprintSettleProgress,
      reduceMotion: snap.reduceMotion,
      buttons: SPRINT_BTN_BUF,
    },
    drawSprintSettleContent,
  );
}

// ─────────────────────────────── fail overlay（倒计时结束弹窗，ux-spec §3.5 / timeout-panel-spec）

/** 持续型 VM：模块级一张，逐帧覆写（⛔ 每帧不得新建，`ui-architecture-beads §5`）。 */
const TIMEOUT_VM = createTimeoutViewModel();

/**
 * 装配门面：相位判定留在本文件（Presenter 侧），展示数据投影与绘制分别下沉到
 * `timeout-view-model.ts` / `timeout-view.ts`。几何与文案真源仍是 `systems/fail-panel.ts`
 * ⇒ **绘制与命中同源**；本函数不自持任何布局数字。
 */
function drawFailPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!usesFailOverlay(snap)) return;
  updateTimeoutViewModel(TIMEOUT_VM, snap);
  drawTimeoutView(builder, TIMEOUT_VM, palette);
}

// ─────────────────────────────────── S7 结算·过关面板（ux-spec §3.4）

/**
 * `[WXG-T-947]` 结算面板星形点列 scratch（5 角 × 2 = 10 点）。
 * 用 `number[]` 保持 double 精度（`RenderModel.vertices` 是 Float64Array ⇒ 与旧写法逐字节同值）；
 * `builder.polygon` 建令当刻即拷贝（ADR-0024）⇒ 同一块可连续复用于 4 层 / 3 颗星。
 */
const CLEAR_STAR_POINTS: number[] = new Array(20).fill(0);
/** `[WXG-T-947]` 布局查询的两种选项（模块级常量 ⇒ 热路径不逐帧建对象）。 */
const CLEAR_OPTS_NORMAL = { lastLevel: false } as const;
const CLEAR_OPTS_LAST = { lastLevel: true } as const;

/**
 * 结算·过关面板（`ux-spec §3.4` v1.58 · `[WXG-T-949]`，Figma `过关结算 269:44`）：
 * 遮罩 + **545×585 整张木牌**（四角铆钉 / 标题凹槽 / 自带阴影）+ 96×99 金星
 * + 用时 / `+N 豆` / 未满 3★ 的差距提示（双钮下方）+ 主 279×106 / 次 192×101 双钮。
 * 面板本身是**静态卡**（不接进度补间，见 `systems/clear-panel.ts` 头注）。
 *
 * 几何/文案/动作全在 `systems/clear-panel.ts`（与命中测试同源）；本函数只画。
 * 星级节奏来自快照（`clearStarsShown` / `clearStarPopScale`）——面板逻辑按
 * ux-spec §5「逐颗 150ms」推进，视图**不自持计时**。
 */
/**
 * `[WXG-T-1190]` 每日首通奖励原因行（`clearCoins.reason` 派生）：按发豆额反推
 * 里程碑（`coins − base = bonus` ⇒ 命中 `DAILY_STREAK_MILESTONES` ⇒ 「第N日加赠」）。
 * 非里程碑额 ⇒ 只报「每日首通」。
 */
function dailyClearReasonText(coins: number): string {
  const bonus = coins - DAILY_CHALLENGE_BASE_COINS;
  if (bonus <= 0) return '每日首通';
  for (const ms of DAILY_STREAK_MILESTONES) {
    if (ms.bonusCoins === bonus) return `每日首通 · 第${ms.day}日加赠`;
  }
  return '每日首通';
}

/** `[WXG-T-1222]` 包 3：过关底三钮复用写槽（`[0..2]` 与命中同源 `dlg.buttons[0..2]`）。 */
const CLEAR_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.clearNext },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.clearMenu },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.clearMenu },
];
/** 底三钮 id 序（与 `CLEAR_BTN_BUF` 槽位一一对应）。 */
const CLEAR_ROW_IDS = ['next', 'retry', 'menu'] as const;
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _clearSnap: BeadsSnapshot | null = null;
let _clearPalette: BeadsPalette | null = null;
let _clearLayout: ReturnType<typeof clearPanelLayout> | null = null;

/** 过关内容腿（`T-Fix-02`：经槽位转发既有 `drawClearContent`）。 */
function drawClearContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  drawClearContent(b, _clearSnap as BeadsSnapshot, _clearPalette as BeadsPalette, _clearLayout as ReturnType<typeof clearPanelLayout>, geo);
}

/**
 * 结算·过关面板（`[WXG-T-1222]` 包 3 spec §3.2-4，前版 `ux-spec §3.4` v1.58 `[WXG-T-949]`）：
 * 整版切 `drawDialogTemplate('medium', 3, false)` —— 底板（medium 木牌）/ 标题（暖杏金 64px）
 * / 底三钮（146×76 木面族）全归模版；内容腿（星 / 用时 / `+N 豆`+`2×` 胶囊 / 差距提示 /
 * 临时回放钮）全过 `frame*` 同轴换算（K-186），星级入场节奏仍取自快照。
 * 遮罩由路由平级前置 `{clear}:scrim` 容器注入（本容器零内联，T-1097 判例）。
 *
 * 几何/文案/动作全在 `systems/clear-panel.ts`（与命中测试同源）；本函数只画。
 */
function drawClearPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.clearPanelVisible) return;
  for (let i = 0; i < CLEAR_ROW_IDS.length; i += 1) {
    const id = CLEAR_ROW_IDS[i]!;
    CLEAR_BTN_BUF[i]!.label = clearPanelLabel(id, snap.clearLastLevel, snap.mode);
    CLEAR_BTN_BUF[i]!.pressed = snap.pressedButton === id;
  }
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _clearSnap = snap;
  _clearPalette = palette;
  _clearLayout = clearPanelLayout(snap.clearLastLevel ? CLEAR_OPTS_LAST : CLEAR_OPTS_NORMAL);
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('medium', 3, false),
    {
      // [WXG-T-1189] 禅意完工态标题（Q3=A）；[WXG-T-1190] 每日通关态标题；普通/冲刺逐字不变。
      titleKey: snap.mode === 'zen' ? 'clearZen' : snap.mode === 'daily' ? 'clearDaily' : 'clear',
      title: snap.mode === 'zen' ? ZEN_CLEAR_PANEL_TITLE : snap.mode === 'daily' ? DAILY_CLEAR_PANEL_TITLE : CLEAR_PANEL_TITLE,
      contentFrame: false,
      clipContent: false,
      modalState: snap.clearPanelModalState,
      progress: snap.clearPanelProgress,
      reduceMotion: snap.reduceMotion,
      buttons: CLEAR_BTN_BUF,
    },
    drawClearContentLeg,
  );
}

/**
 * 过关面板内容腿（模版回调）：星 / 禅意·每日·普通三档文案行 / 发豆 /
 * 临时回放钮（牌框右上）/ `2×` 领豆胶囊（右齐 content）。全部坐标与字号经
 * `frameX/frameY/frameLen/frameFont` 同比换算（K-186）。
 */
function drawClearContent(
  b: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  layout: ReturnType<typeof clearPanelLayout>,
  geo: ModalFrameGeometry,
): void {
  const band = CLEAR_CONTENT_BAND;
  // 星级：金星位图 76 直径档（逐颗入场 + 弹跳缩放）；缺图 ⇒ 程序化五角星（旧腿）。
  const hasStar = menuBitmapReady(MENU_TEXTURES.clearStar);
  const starR = (band.starSize / 2) * 0.92;
  for (let i = 0; i < snap.clearStarsShown; i++) {
    const scale =
      i === snap.clearStarsShown - 1 && !snap.reduceMotion ? snap.clearStarPopScale : 1;
    if (scale <= 0) continue;
    const cx = layout.starX[i]!;
    const cy = layout.starsY;
    if (hasStar) {
      const w = band.starSize * scale;
      const h = w * (99 / 96);
      b.blit(MENU_TEXTURES.clearStar, frameX(geo, cx - w / 2), frameY(geo, cy - h / 2), frameLen(geo, w), frameLen(geo, h));
      continue;
    }
    const r = starR * scale;
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy), frameLen(geo, r + 5), 5, 90), {
      fill: withAlpha(STAR_GOLD, 0.16),
    });
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy - 3), frameLen(geo, r), 5, 90), {
      fill: withAlpha(palette.shadowInk, 0.28),
    });
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy), frameLen(geo, r), 5, 90), {
      fill: STAR_GOLD,
      stroke: withAlpha(palette.shadowInk, 0.55),
      lineWidth: frameLen(geo, 2),
    });
    b.polygon(starPointsInto(CLEAR_STAR_POINTS, frameX(geo, cx), frameY(geo, cy + 2), frameLen(geo, r * 0.55), 5, 90), {
      fill: withAlpha(palette.panel, 0.55),
    });
  }

  // 用时 / 豆 / 差距提示（spec §3.2-4：content 顶下 114 / 176 / 232 三段节奏）。
  const critLevel = snap.finishLevels[snap.levelIndex];
  // `[WXG-T-1189 · TODO-MT-03]` 禅意完工态（Q3=A）：星循环与 `+N 豆` 随 `clearStarsShown=0`、
  // `clearCoins=0` 天然退场；此处只把「用时/差距提示」换成作品名 + 无压完工副文。
  if (snap.mode === 'zen') {
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.starsY), critLevel ? critLevel.name : snap.levelName, {
      fill: palette.clearTextInk,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), '无压烫熨完工', {
      fill: palette.clearTextInk,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.55), offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (snap.mode === 'daily' && critLevel) {
    // `[WXG-T-1190 · TODO-MT-04]` 每日结算（Q1=A）：用时 + 品质分（`score` 槽复用投影，
    // 用户 2026-12-06 裁定零新增快照字段）；⛔ 「再快N秒」差距提示（非主线评价）。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), `用时${formatDurationCn(Math.floor(elapsedRaw))}`, {
      fill: palette.clearTextInk,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.hintY), `品质分 ${snap.score}`, {
      fill: palette.clearTextInk,
      alpha: 0.9,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.55), offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (critLevel) {
    // `[WXG-T-945]` 用时只读 `clearElapsed`（本局时钟 + 续时加时 − 剩余）；⛔ 不用 1★ 时钟减剩余。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    const elapsed = Math.floor(elapsedRaw);
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), `用时${formatDurationCn(elapsed)}`, {
      fill: palette.clearTextInk,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    // 只在「未满 3★」时提示差距；续时局不印（星级与用时无关）。
    if (!snap.revived && snap.clearStars < 3) {
      const nextTier = snap.clearStars + 1;
      const need = tierSecondsFor(critLevel.time, nextTier, critLevel.starTierK);
      const gap = Math.max(0, Math.ceil(elapsedRaw - need));
      if (gap > 0) {
        b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.hintY), `再快${formatDurationCn(gap)}可得${nextTier}★`, {
          fill: palette.clearTextInk,
          alpha: 0.9,
          // `[WXG-T-946]` 说明行接 E2 大字号（28 → 35）；数字 / 标题 / 按钮不随开关缩放。
          font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
          align: 'center',
          baseline: 'middle',
          shadow: { color: withAlpha(palette.shadowInk, 0.55), offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
        });
      }
    }
  }

  // 发豆（原因句不再占版面；封顶时降到用时同色，仍可读）。
  // `[WXG-T-1190]` 每日首通行按发豆额反推里程碑原因（`clearCoins.reason` 派生，零快照字段）。
  // `[WXG-T-1191]` 2× 钮可见时豆文本中心左移避让右侧胶囊（spec §3.2-4：content.x + (content.w − 176)/2）。
  const dailyReason =
    snap.mode === 'daily' && snap.clearCoins > 0 ? dailyClearReasonText(snap.clearCoins) : '';
  if (snap.clearCoins > 0) {
    const cw = layout.content.xMax - layout.content.xMin;
    const rewardCx = snap.clearDoubleAvailable
      ? layout.content.xMin + (cw - band.doubleW) / 2
      : DESIGN_W / 2;
    b.text(frameX(geo, rewardCx), frameY(geo, layout.rewardY), dailyReason === '' ? `+${snap.clearCoins} 豆` : `+${snap.clearCoins} 豆 · ${dailyReason}`, {
      fill: snap.clearCoinsCapped ? palette.clearTextInk : palette.clearRewardInk,
      font: frameFont(geo, UI_FONT.clearReward),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.9), offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 3) },
    });
  }

  // 特化钮 ①：临时回放钮（EP15-S4；无录像 ⇒ 不绘，命中侧同门零热区）。
  if (snap.clearReplayAvailable) {
    const r = layout.buttons[3]!.rect;
    const label = clearPanelLabel('replay', snap.clearLastLevel, snap.mode);
    const pressed = snap.pressedButton === 'replay';
    const by = r.yMin + pressDy(snap, 'replay');
    const x = frameX(geo, r.xMin);
    const y = frameY(geo, by);
    const w = frameLen(geo, r.xMax - r.xMin);
    const h = frameLen(geo, r.yMax - r.yMin);
    if (menuBitmapReady(MENU_TEXTURES.clearMenuBtn)) {
      // 9-slice（`CLEAR_MENU_SLICE`）。
      b.blit(MENU_TEXTURES.clearMenuBtn, x, y, w, h, {
        fx: nineSliceFx(CLEAR_MENU_SLICE.capX, CLEAR_MENU_SLICE.capY),
      });
      if (pressed) {
        b.rect(x, y, w, h, {
          fill: withAlpha(palette.shadowInk, 0.08), radius: frameLen(geo, 24),
        });
      }
      b.text(frameX(geo, r.xMin + (r.xMax - r.xMin) / 2), frameY(geo, by + (r.yMax - r.yMin) / 2), label, {
        fill: palette.clearMenuInk,
        font: frameFont(geo, UI_FONT.clearMenu),
        align: 'center',
        baseline: 'middle',
      });
    } else if (menuBitmapReady(MENU_TEXTURES.btnPaper)) {
      b.blit(MENU_TEXTURES.btnPaper, x, y, w, h, {
        fx: nineSliceFx(CLEAR_PAPER_BTN_SLICE.capX, CLEAR_PAPER_BTN_SLICE.capY),
      });
      if (pressed) {
        b.rect(x, y, w, h, {
          fill: withAlpha(palette.shadowInk, 0.10), radius: frameLen(geo, UI_CONTAINER.radiusCard),
        });
      }
      b.text(frameX(geo, r.xMin + (r.xMax - r.xMin) / 2), frameY(geo, by + (r.yMax - r.yMin) / 2), label, {
        fill: palette.text,
        font: frameFont(geo, UI_FONT.clearMenu),
        align: 'center',
        baseline: 'middle',
      });
    } else {
      b.rect(x, y, w, h, {
        fill: pressed ? palette.cardPressed : palette.panel,
        stroke: palette.woodEdge,
        lineWidth: frameLen(geo, 2),
        radius: frameLen(geo, UI_CONTAINER.radiusCard),
      });
      b.rect(x + frameLen(geo, 8), y + h - frameLen(geo, 5), w - frameLen(geo, 16), frameLen(geo, 2), {
        fill: withAlpha(palette.woodFace, 0.35), radius: frameLen(geo, 1),
      });
      b.text(frameX(geo, r.xMin + (r.xMax - r.xMin) / 2), frameY(geo, by + (r.yMax - r.yMin) / 2), label, {
        fill: palette.text,
        font: frameFont(geo, UI_FONT.clearMenu),
        align: 'center',
        baseline: 'middle',
      });
    }
  }

  // 特化钮 ②：`[WXG-T-1191]` 2× 领豆胶囊（spec §3.2-4：视觉 56 高居中于 88 热区，右齐 content）。
  if (snap.clearDoubleAvailable) {
    const bandBtn = layout.buttons[4]!.rect;
    const label = clearPanelLabel('double-coins', snap.clearLastLevel, snap.mode);
    const pressed = snap.pressedButton === 'double-coins';
    const dblH = band.doubleVisualH;
    const vy = bandBtn.yMin + (band.doubleHitH - dblH) / 2;
    const x = frameX(geo, bandBtn.xMin);
    const y = frameY(geo, vy);
    const w = frameLen(geo, band.doubleW);
    const h = frameLen(geo, dblH);
    if (menuBitmapReady(MENU_TEXTURES.clearNextBtn)) {
      // 9-slice（`CLEAR_NEXT_SLICE`）：胶囊与主钮尺寸不同，端帽保圆角。
      b.blit(MENU_TEXTURES.clearNextBtn, x, y, w, h, {
        fx: nineSliceFx(CLEAR_NEXT_SLICE.capX, CLEAR_NEXT_SLICE.capY),
      });
      if (pressed) {
        b.rect(x, y, w, h, {
          fill: withAlpha(palette.shadowInk, 0.12), radius: frameLen(geo, 24),
        });
      }
    } else if (menuBitmapReady(MENU_TEXTURES.btnWood)) {
      b.blit(MENU_TEXTURES.btnWood, x, y, w, h, {
        fx: nineSliceFx(CLEAR_BTN_SLICE.capX, CLEAR_BTN_SLICE.capY),
      });
    } else {
      b.rect(x, y, w, h, {
        fill: pressed ? palette.cardPressed : palette.panel,
        stroke: palette.woodEdge,
        lineWidth: frameLen(geo, 2),
        radius: frameLen(geo, UI_CONTAINER.radiusCard),
      });
    }
    b.text(frameX(geo, bandBtn.xMin + band.doubleW / 2), frameY(geo, vy + dblH / 2), label, {
      fill: palette.clearTextInk,
      font: frameFont(geo, UI_FONT.label),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.9), offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
  }
}


// ───────────────────────────── G6 结算彩带（assets-spec §1.6.6 · WXG-T-153）

/** 逐帧复用的标量态槽（只被同步读取，命令不持本对象 ⇒ 热路径零分配）。 */
const CONFETTI_SCRATCH: ConfettiBeadState = { x: 0, y: 0, theta: 0, alpha: 0 };

/**
 * 【WXG-T-128 裁定 B（用户 2026-09-17）】规格「预分配 352-float scratch」的**真实现**：
 * 44 枚 × 8 floats 一次性预分配，每枚固定占 `[idx×8, idx×8+8)` 段、逐帧整段重写；
 * `polygon()` 收 `subarray` 视图。`[WXG-T-211-A / ADR-0024]`：该视图现在**建令当刻被
 * 拷进帧内 arena**（值语义），旧契约注的「当帧构建、当帧消费 / 跨帧不得改写」纪律作废；
 * 预分配本身仍有效——它省下的是每帧 44 次数组分配。
 * 兑现 `assets-spec §1.6.6` 落码回写注的待裁差异（原「逐枚新建 8-float」作废）。
 */
const CONFETTI_POINTS = new Float32Array(CONFETTI_COUNT * 8);

/**
 * G6 `vfx_confetti`：结算面板入场期 44 枚程序化彩带（零 RNG，idx 派生）。
 * 两层 sandwich（层序死规格）：MAIN 在 `drawClearPanel` 前（scrim 压住），FG 在后；
 * FG 枚当 y ∈ [447,934]（按钮行下缘 → 标题木牌上缘，`[WXG-T-946]` 按现役 520×470 面板修正），
 * 入禁飞带**跳过绘制** ⇒ 保按钮 / 星级 / 标题可辨识；
 * `[WXG-T-323]` 结算面板逐机上移后，带缘跟面板同源位移（基准档位移 0 ⇒ 逐字不变）。
 * MAIN 不受限。D1（`reduceMotion`）= **整条关停**（纯装饰、零信息量，§1.6.6）。
 * 点列 = 预分配 `CONFETTI_POINTS` 的固定段（裁定 B，见上）；只在 800ms 窗口内分派。
 */
function drawConfetti(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  foreground: boolean,
): void {
  const p = snap.confettiProgress;
  if (p <= 0 || snap.reduceMotion) return;
  // 禁飞带与面板同源：循环外算一次（⛔ 逐枚取）。
  const shift = dialogShiftY();
  for (let idx = 0; idx < CONFETTI_COUNT; idx++) {
    if (confettiIsForeground(idx) !== foreground) continue;
    const f = confettiFrame(idx, p, CONFETTI_SCRATCH, builder.height);
    // 禁飞带：不是淡出，是不画（可读性硬约束，accessibility C1）。
    if (foreground && f.y >= CONFETTI_NOFLY_YMIN + shift && f.y <= CONFETTI_NOFLY_YMAX + shift) continue;
    if (f.alpha <= 0) continue;
    confettiQuad(f.x, f.y, f.theta, CONFETTI_POINTS, idx * 8);
    builder.polygon(CONFETTI_POINTS.subarray(idx * 8, idx * 8 + 8), {
      fill: withAlpha(CONFETTI_COLORS[idx % CONFETTI_COLORS.length]!, f.alpha),
    });
  }
}

// ──────────────────────────────────────────── S7 finish screen (ux-spec §3.6)

/** 通关底三钮复用写槽（`[0..2]` 与命中同源 `dlg.buttons[0..2]`：replay 主 / share 次 / menu 副）。
 * `T-Fix-01`（spec §3.1 行 7）：share「炫耀一下」= 木面确认族 ⇒ variant `confirm`（金面）。 */
const FINISH_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** 底三钮 id 序（与 `FINISH_BTN_BUF` 槽位一一对应）。 */
const FINISH_ROW_IDS = ['replay', 'share', 'menu'] as const;
/** `T-Fix-02`：内容腿为模块级函数 ⇒ 快照 / 版面经模块级槽位**同帧**消费（gallery-view 模具）。 */
let _finishSnap: BeadsSnapshot | null = null;
let _finishPalette: BeadsPalette | null = null;
let _finishLayout: ReturnType<typeof finishPanelLayout> | null = null;
let _finishLevelCount = 0;

/** 通关内容腿（`T-Fix-02`：经槽位转发既有 `drawFinishContent`）。 */
function drawFinishContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  drawFinishContent(b, _finishSnap as BeadsSnapshot, _finishPalette as BeadsPalette, _finishLayout as ReturnType<typeof finishPanelLayout>, _finishLevelCount, geo);
}

/**
 * 通关画面（FINISH）：模版 tall 木牌 + 星级总览（每关最好星级 + 总星数）+ 底三钮。
 *
 * 与结算面板同纪律：几何全部取自 `finishPanelLayout()`（与命中测试**同一真源**——
 * 画出来的按钮不可能与点击落点不一致）；入场节奏取自快照（`finishRowsShown` /
 * `finishRowPopScale`），**视图不自持计时**。数据只有 `snap.finishStars`（每关 0..3），
 * 视图不推断任何玩法状态。
 *
 * `[WXG-T-1222]` 包 3（spec §3.2-6）：整版切 `drawDialogTemplate('tall', 3, false)` ——
 * 底板 / 标题（暖杏金 64px）/ 底三钮全归模版；撤内联遮罩与 `DialogShell` 直调
 * （遮罩归路由平级前置 `{finish}:scrim` 容器）；内容腿（庆祝色带 / 总星行 / 总览 /
 * 陈列条）全过 `frame*`，`clipContent: true` 裁切于内容区。
 */
function drawFinishPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.finishPanelVisible) return;
  const levelCount = snap.finishStars.length;
  if (levelCount === 0) return;
  const layout = finishPanelLayout(levelCount, snap.finishFirstLevel);
  for (let i = 0; i < FINISH_ROW_IDS.length; i += 1) {
    const id = FINISH_ROW_IDS[i]!;
    FINISH_BTN_BUF[i]!.label = finishPanelLabel(id);
    FINISH_BTN_BUF[i]!.pressed = snap.pressedButton === id;
  }
  // `T-Fix-02`：内容腿 = 模块级命名函数（gallery-view 模具），数据经槽位同帧消费。
  _finishSnap = snap;
  _finishPalette = palette;
  _finishLayout = layout;
  _finishLevelCount = levelCount;
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('tall', 3, false),
    {
      // 标题按范围分档（`[WXG-T-923]`）：全部开放内容通关 =「全部通关」；其余章末 =「本章通关」。
      titleKey: snap.finishAllClear ? 'finishAll' : 'finishChapter',
      title: snap.finishAllClear ? FINISH_PANEL_TITLE : FINISH_PANEL_TITLE_CHAPTER,
      contentFrame: false,
      clipContent: true,
      modalState: snap.finishPanelModalState,
      progress: snap.finishPanelProgress,
      reduceMotion: snap.reduceMotion,
      buttons: FINISH_BTN_BUF,
    },
    drawFinishContentLeg,
  );
}

/** 通关面板内容腿（模版回调，全 `frame*` 换算）：色带 / 总星行 / 星级总览 / 作品陈列条。 */
function drawFinishContent(
  b: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  layout: ReturnType<typeof finishPanelLayout>,
  levelCount: number,
  geo: ModalFrameGeometry,
): void {
  const band = FINISH_CONTENT_BAND;
  const content = computeDialogLayout('tall', 3, false).content;
  const top = content.y + content.h;

  // 顶部 3 段庆祝色带（spec §3.2-6：高 10、各占 content.w/3，落内容区顶缘 [top−10, top]；
  // 程序化零外部资产，呼应 §3.6「全屏庆祝」）。`T-Fix-02`：三段直绘（撤逐帧数组分配）。
  const segW = frameLen(geo, content.w / 3);
  const bandY = frameY(geo, top - band.bandsH);
  const bandH = frameLen(geo, band.bandsH);
  b.rect(frameX(geo, content.x), bandY, segW, bandH, { fill: palette.accentPrimary }); // F6：暖橙→中性强调。
  b.rect(frameX(geo, content.x + content.w / 3), bandY, segW, bandH, { fill: palette.adBadge });
  b.rect(frameX(geo, content.x + (content.w / 3) * 2), bandY, segW, bandH, { fill: palette.accentPrimary });

  const total = snap.finishStars.reduce((a, c) => a + c, 0);
  b.text(
    frameX(geo, DESIGN_W / 2),
    frameY(geo, layout.totalY),
    `共 ${total} / ${levelCount * FINISH_MAX_STARS_PER_LEVEL} ★`,
    { fill: STAR_GOLD, font: frameFont(geo, bodyFont(snap.largeText, 'sub')), align: 'center', baseline: 'middle' }, // F6：星数金。
  );

  // 星级总览：逐关入场（`finishRowsShown`），最新一行按弹跳缩放；未得的星画暗色。
  const rowLeft = content.x + (content.w - band.rowW) / 2;
  for (let i = 0; i < snap.finishRowsShown && i < layout.rows.length; i++) {
    const row = layout.rows[i]!;
    // D1 减弱动效：通关行弹跳缩放 → 静态高亮。
    const scale = i === snap.finishRowsShown - 1 && !snap.reduceMotion ? snap.finishRowPopScale : 1;
    if (scale <= 0) continue;
    b.rect(frameX(geo, rowLeft), frameY(geo, row.y - band.rowH / 2), frameLen(geo, band.rowW), frameLen(geo, band.rowH), {
      fill: withAlpha(palette.panel, 0.92),
      stroke: withAlpha(palette.slotBorder, 0.6),
      lineWidth: frameLen(geo, 1),
      radius: frameLen(geo, 14),
    });
    b.text(frameX(geo, row.labelX), frameY(geo, row.y), `第 ${row.level} 关`, {
      fill: palette.text,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
    });
    const stars = snap.finishStars[i] ?? 0;
    const r = (FINISH_STAR_SIZE / 2) * 0.92 * scale;
    for (let k = 0; k < 3; k++) {
      b.polygon(starPoints(frameX(geo, row.starX[k]!), frameY(geo, row.y), frameLen(geo, r), 5, 90), {
        fill: k < stars ? STAR_GOLD : withAlpha(palette.slotBorder, 0.45), // F6：结算星金。
      });
    }
  }

  // S7 作品陈列条（EP12-S7 · screens.md S5）：纸底板 + 逐关一格，随总览行同步入场；
  // 已通关（星 > 0）= 珠拼缩略，未通关 = 虚线空槽。纯展示、零热区。
  const shelf = layout.shelf;
  if (snap.finishRowsShown > 0 && shelf.cells.length > 0) {
    const pw = shelf.plate.xMax - shelf.plate.xMin;
    const ph = shelf.plate.yMax - shelf.plate.yMin;
    drawPaperPanel(b, frameX(geo, shelf.plate.xMin), frameY(geo, shelf.plate.yMin), frameLen(geo, pw), frameLen(geo, ph), palette, frameLen(geo, UI_CONTAINER.radiusCard), UI_CONTAINER.shadowAlphaPanel);
    for (let i = 0; i < snap.finishRowsShown && i < shelf.cells.length; i++) {
      const c = shelf.cells[i]!;
      const cell = c.xMax - c.xMin;
      const level = snap.finishLevels[i];
      if (level !== undefined && (snap.finishStars[i] ?? 0) > 0) {
        drawLevelThumb(b, level, frameX(geo, c.xMin), frameY(geo, c.yMin), frameLen(geo, cell), frameLen(geo, cell + THUMB_TOP_INSET), THUMB_MATRIX_N, frameLen(geo, cell));
      } else {
        drawDashedRect(b, frameX(geo, c.xMin), frameY(geo, c.yMin), frameLen(geo, cell), frameLen(geo, cell), palette.slotBorder);
      }
    }
  }
}


// ─────────────────────────────────────────────────────────────────── banners

function drawBanners(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  // The pause dialog carries its own 暂停 title — don't double-print the phase
  // banner on top of it (ux-spec §3.3 shows one caption, not two).
  if (
    !snap.banner ||
    snap.panelVisible ||
    snap.clearPanelVisible ||
    snap.finishPanelVisible ||
    snap.sprintSettleVisible ||
    usesFailOverlay(snap)
  ) {
    return;
  }
  const bannerY = 700;
  builder.rect(0, bannerY - 90, DESIGN_W, 200, {
    fill: withAlpha(palette.bannerBackdrop, 0.55),
  });
  builder.text(DESIGN_W / 2, bannerY, snap.banner, {
    fill: palette.bannerText,
    font: UI_FONT.banner,
    align: 'center',
    baseline: 'middle',
  });
  if (snap.subBanner) {
    builder.text(DESIGN_W / 2, bannerY - 64, snap.subBanner, {
      fill: withAlpha(palette.bannerText, 0.75),
      font: bodyFont(snap.largeText, 'sub'),
      align: 'center',
      baseline: 'middle',
    });
  }
  // 冲刺态的结算内容（单局 / 最高梯位 / 最高连击）已由 `drawSprintSettle` 承担：
  // 本函数在结算面板可见时整体早退（见上方守卫），故此处不再画占位行。
}
