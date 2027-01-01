/**
 * Beads view model — snapshot → draw commands.
 *
 * Pure function of the snapshot: same snapshot in, same commands out
 * (control-manifest §8; never mutates the game). Layout geometry lives in
 * `config/tuning.ts`; the play scene (HUD / board / tray / powerups / zoom)
 * moved to `view/play-page.ts` under UI-41. This file keeps the **门面**
 * `buildBeadsView` (§9-4) and the modal layers drawn above it:
 * pause / clear / fail / sprint-settle / finish / banners + confetti sandwich.
 *
 * Wave C3-R2 · `WXG-T-1395`：pause / sprint-settle / finish+confetti 三个面板已迁入
 * `view-model/` 子模块（与 `clear-panel.ts` 同构），本文件保留入口门面、买确认、失败弹窗与横幅。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';
import { TRAY_RESTORE_SLOT_CAPS } from '../config/tuning/gameplay-powerups.js';

import type { BeadsSnapshot } from '../game/state.js';
import { COPY_TOKENS } from '../config/copy-tokens.js';
import { withAlpha, type BeadInks, type BeadsPalette } from './palette.js';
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
import { frameFont, type ModalFrameGeometry } from './modal-frame.js';
import { UI_FONT, bodyFont, scrimFill } from './ui-theme.js';
import { drawPlayPage, type PlayPageRenderOptions } from './play-page.js';
import { drawRankPanel } from './rank-view.js';
import { createTimeoutViewModel, updateTimeoutViewModel } from './timeout-view-model.js';
import { drawTimeoutView } from './timeout-view.js';
import { CALM_SETTLE_HINT, drawClearPanel } from './view-model/clear-panel.js';
import { drawPausePanel } from './view-model/pause-panel.js';
import { drawSprintSettle } from './view-model/sprint-settle.js';
import { drawConfetti, drawFinishPanel } from './view-model/finish-screen.js';
export { CALM_SETTLE_HINT };
export { drawPauseResumePill, pauseAssistSubLabel } from './view-model/pause-panel.js';

// #region entry-helpers 入口与辅助函数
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
  options?: PlayPageRenderOptions,
): void {
  const replayMode = options?.replayMode === true;
  // UI-41：对局页基础场景（伪震屏 / 底色 / HUD / 棋盘 / 缩放 / 托盘 / 展开 / 道具带 / 扫光 / 连击）
  // 收口在 `view/play-page.ts::drawPlayPage`，层序与拆分前逐字一致。
  // 缩放条仅 PLAYING 画：由 game 侧投影 `snap.showZoomControl`，视图层不再比较 phase（§20-3）。
  // `[WXG-T-1342]` 默认路径保持原调用形态（对局金样零漂移）；回放或 GPU 退让模式透传选项。
  if (replayMode || options?.gpuPowerupVfxActive === true) {
    drawPlayPage(builder, snap, palette, inks, snap.showZoomControl, options);
  } else {
    drawPlayPage(builder, snap, palette, inks, snap.showZoomControl);
  }
  // `[WXG-T-1342]` 回放页：跳过结算彩带 / 相位横幅 / 买确认（它们属对局相位，不属回放画面）。
  if (replayMode) return;
  const gpuVfxActive = options?.gpuPowerupVfxActive === true;
  // G6 MAIN 36 枚：结算彩带的「远处」一半，恒在相位面板容器**之下**（§1.6.6 sandwich 的下半）。
  if (!gpuVfxActive) drawConfetti(builder, snap, false);
  // 相位横幅：面板可见时自身早退 ⇒ 落页面层与旧序等价。
  drawBanners(builder, snap, palette, gpuVfxActive);
  // 买确认与相位正交（只在 `playing` 出现）⇒ 仍属页面层。
  // `[WXG-T-1222]` 包 3：拆**平级前置** `'buy:scrim'` 容器（深蓝灰 `DIALOG_SCRIM` ×
  // Q 弹 `scrimAlphaMul`；T-1028 通道翻转判例：容器内联遮罩会罩暗 BlitLayerUI 木牌）+
  // `'buy'` 内容容器；`alpha <= 0` 整容器跳过（同 `UiRoot.draw` 口径）。
  if (snap.buyConfirmPrice > 0) {
    const m = sampleDialogMotion(snap.buyConfirmModalState, snap.buyConfirmProgress, snap.reduceMotion, BUY_MOTION_BUF);
    const alpha = DIALOG_SCRIM.alpha.normal * m.scrimAlphaMul;
    if (alpha > 0) {
      builder.beginContainer(BUY_SCRIM_SCOPE_ID);
      builder.rect(-1500, 0, DESIGN_W + 3000, liveDesignHeight(), { fill: scrimFill(DIALOG_SCRIM.rgb, alpha) });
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
  gpuPowerupVfxActive = false,
): void {
  // 暂停 / 结算 / 通关的退出确认态：只画共用确认对话框，不叠画下层相位面板与彩带。
  if (snap.failConfirming && (name === 'pause' || name === 'clear' || name === 'finish')) {
    drawExitConfirmPanel(builder, snap, palette);
    return;
  }
  switch (name) {
    case 'clear':
      drawClearPanel(builder, snap, palette);
      if (!gpuPowerupVfxActive) drawConfetti(builder, snap, true); // G6 FG 8 枚（近处）：结算面板之上，入禁飞带不画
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

/** 快照里当前可见的相位面板（方案 A：`finish` 叠加在 `clear` 之上 ⇒ 优先级高于 `clear`）。 */
export function panelOf(snap: BeadsSnapshot): PlayPanelName | null {
  if (snap.finishPanelVisible) return 'finish';
  if (snap.clearPanelVisible) return 'clear';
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
// #endregion

// #region buy-confirm 购买确认面板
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
/** 双通道道具弹窗底双钮复用写槽（`[0]` 看视频·主 / `[1]` 豆子购买·次，与命中同源 `dlg.buttons[0..1]`）。 */
const BUY_ROW_BTNS: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** 无广告位时仅保留单钮「豆子购买」。 */
const BUY_ROW_1_BTN: MutableDialogButtonSpec[] = [
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** `T-Fix-02`：内容腿槽位（价格 / 余额数字同帧消费）。 */
let _buyPrice = 0;
/** `[WXG-T-1262]` 余额读数槽位（`snap.buyConfirmBalance` 同帧抄写，热路径零分配）。 */
let _buyBalance = 0;
/** `[WXG-T-1518]` 扫豆刷等级上限提示槽位（非扫豆刷为空串，零影响既有两行布局）。 */
let _buyCapHint = '';

/**
 * 购买确认内容腿：非扫豆刷维持既有两行（价格/余额）；
 * 扫豆刷在 456×74 内容框内以两行紧凑呈现「LvX · 最多清 Y 槽(当前 Z 颗)」与「价格 · 余额」（零裁切）。
 */
function drawBuyConfirmContent(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  const cy = content.y + content.h / 2;
  const cx = content.x + content.w / 2;
  const opt = {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, _buyCapHint !== '' ? UI_FONT.cell : UI_FONT.panelButton),
    align: 'center' as const,
    baseline: 'middle' as const,
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  };
  if (_buyCapHint !== '') {
    b.text(cx, cy + 17, _buyCapHint, opt);
    const pTxt = COPY_TOKENS.powerup_buy_confirm_price.replace('{n}', `${_buyPrice}`);
    const bTxt = COPY_TOKENS.powerup_buy_confirm_balance.replace('{n}', `${_buyBalance}`);
    b.text(cx, cy - 17, `${pTxt} · ${bTxt}`, opt);
    return;
  }
  b.text(cx, cy + 17, COPY_TOKENS.powerup_buy_confirm_price.replace('{n}', `${_buyPrice}`), opt);
  b.text(cx, cy - 17, COPY_TOKENS.powerup_buy_confirm_balance.replace('{n}', `${_buyBalance}`), opt);
}

function drawBuyConfirm(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette): void {
  const price = snap.buyConfirmPrice;
  if (price <= 0) return;
  const adUsable = snap.buyConfirmAdUsable;
  let btns: MutableDialogButtonSpec[];
  if (adUsable) {
    BUY_ROW_BTNS[0]!.label = COPY_TOKENS.btn_watch_ad_label;
    BUY_ROW_BTNS[0]!.pressed = snap.pressedButton === 'buy-ad';
    BUY_ROW_BTNS[1]!.label = COPY_TOKENS.btn_buy_coins_label;
    BUY_ROW_BTNS[1]!.pressed = snap.pressedButton === 'buy-confirm';
    btns = BUY_ROW_BTNS;
  } else {
    BUY_ROW_1_BTN[0]!.label = COPY_TOKENS.btn_buy_coins_label;
    BUY_ROW_1_BTN[0]!.pressed = snap.pressedButton === 'buy-confirm';
    btns = BUY_ROW_1_BTN;
  }
  _buyPrice = price;
  _buyBalance = snap.buyConfirmBalance;
  if (snap.buyConfirmType === 'trayRestore') {
    const lv = snap.powerupLevels.trayRestore ?? 1;
    const cap = TRAY_RESTORE_SLOT_CAPS[lv];
    let holding = 0;
    for (let i = 0; i < snap.traySlots.length; i++) {
      const slot = snap.traySlots[i];
      if (slot && slot.state !== 'free') holding += 1;
    }
    _buyCapHint = holding > cap
      ? `扫豆刷 Lv${lv} · 最多清 ${cap} 槽 (当前 ${holding} 颗)`
      : `扫豆刷 Lv${lv} · 最多清 ${cap} 槽`;
  } else {
    _buyCapHint = '';
  }
  drawDialogTemplate(
    builder,
    palette,
    computeDialogLayout('short', adUsable ? 2 : 1, true),
    {
      titleKey: 'buyConfirm',
      title: COPY_TOKENS.powerup_buy_confirm_title,
      closePressed: snap.pressedButton === 'buy-close',
      buttons: btns,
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
// #endregion

// #region fail-panel 失败弹窗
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

/** 暂停 / 结算 / 通关的退出确认态：复用同一张确认对话框 VM（`confirming` 只画确认层）。 */
function drawExitConfirmPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  updateTimeoutViewModel(TIMEOUT_VM, snap);
  drawTimeoutView(builder, TIMEOUT_VM, palette);
}
// #endregion

// #region banners 相位横幅
// ─────────────────────────────────────────────────────────────────── banners

function drawBanners(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  gpuVfxActive = false,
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
  // [WXG-T-1484] GPU 过关定型展示期不再在进度条下硬插「过关!」胶囊（避免压到修长作品顶缘，1s 后直接弹结算大木牌）。
  if (gpuVfxActive && (snap.waveProgress > 0 || snap.subBanner !== '')) {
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
// #endregion
