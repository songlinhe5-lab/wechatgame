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
  CLEAR_MENU_SLICE,
  CLEAR_NEXT_SLICE,
  CLEAR_PAPER_BTN_SLICE,
  CLEAR_STAR_SIZE,
  DESIGN_W,
  FINISH_ROW_H,
  FINISH_ROW_W,
  FINISH_STAR_SIZE,
  MENU_TEXTURES,
  PAUSE_BTN,
  LEVEL_DETAIL_TITLE_SHADOW,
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
} from '../config/tuning.js';
import type { BeadsSnapshot } from '../game/state.js';
import { pausePanelLayout, type PanelButton } from '../systems/pause-panel.js';
import { buyConfirmLayout } from '../systems/buy-confirm-panel.js';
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
import { drawModalFrame, drawModalScrim, frameFont, frameLen, frameX, frameY, modalFrameLayout } from './modal-frame.js';
import { drawButton, drawDashedRect } from './ui-widgets.js';
import { menuBitmapReady } from './meta-widgets.js';
import { UI_FONT, UI_SCRIM, bodyFont, drawPaperPanel, formatDurationCn, pressOffset } from './ui-theme.js';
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
function panelLabel(button: PanelButton, snap: BeadsSnapshot): string {
  switch (button.id) {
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
export type PlayPanelName = 'pause' | 'clear' | 'fail' | 'sprint-settle' | 'finish';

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
  // 买确认与相位正交（只在 `playing` 出现）⇒ 仍属页面层，但它自带全屏遮罩，需要自己的容器。
  if (snap.buyConfirmPrice > 0) {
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
  }
  // `[WXG-T-432]` 好友榜面板（ADR-0035 S-3）：结算上下文入口打开时叠在该相位面板之上。
  if (snap.rankPanel) drawRankPanel(builder, palette, snap.rankPanel);
}

/** 买确认容器 id（`UiRoot`/`bindings` 只按容器序排，id 仅供调试读）。 */
const BUY_SCOPE_ID = 'buy';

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
/**
 * `[WXG-T-1170]` Figma「暂停对话框」`644:71` **位图全还原**（用户裁定 A + 「托管照稿文案、
 * 行为不动」）：木板背景 blit + 三行钮面切图 + 稿面字号/墨色。缺图腿 = 纸面板 +
 * `drawButton` wood/paper 同几何回退（timeout 口径，⛔ 不做第二套版式）。
 *
 * 遮罩改由路由 `bitmapPhaseRoute` 注入平级前置容器（T-1097 判例：容器 Graphics 内联
 * 蒙版会罩暗容器 BlitLayerUI 位图）⇒ 本函数**不再画 scrim**；α 随进度的坡道退役
 * （fail/clear 同批先例），面板同比缩放动画保留（内容一律过 `frame*` 族）。
 */
function drawPausePanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.panelVisible) return;
  const t = Math.max(0, Math.min(1, snap.panelProgress));
  const layout = pausePanelLayout(snap.mode);
  const geo = modalFrameLayout(layout.panel, t);
  const plate = layout.panel;

  const board = menuBitmapReady(MENU_TEXTURES.pauseBoard);
  if (board) {
    builder.blit(
      MENU_TEXTURES.pauseBoard,
      frameX(geo, plate.xMin),
      frameY(geo, plate.yMin),
      frameLen(geo, plate.xMax - plate.xMin),
      frameLen(geo, plate.yMax - plate.yMin),
    );
  } else {
    drawPaperPanel(builder, geo.x, geo.y, geo.w, geo.h, palette, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel);
  }

  // 标题「暂停」：稿 64 ExtraBold #F9D8A7 + DROP_SHADOW(9,7 blur3 α0.8)（内阴影两枚
  // 不实现，判例同 timeout 板标题 §4.1 缺口）。纸面板回退 ⇒ 换深墨、去影。
  builder.text(geo.cx, frameY(geo, layout.titleY), '暂停', {
    fill: board ? palette.clearTitleInk : palette.text,
    font: frameFont(geo, UI_FONT.detailTitle),
    align: 'center',
    baseline: 'middle',
    ...(board
      ? {
          shadow: {
            color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha),
            offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx,
            offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown,
            blur: LEVEL_DETAIL_TITLE_SHADOW.blur,
          },
        }
      : {}),
  });

  for (const button of layout.buttons) {
    const bw = frameLen(geo, button.rect.xMax - button.rect.xMin);
    const bh = frameLen(geo, button.rect.yMax - button.rect.yMin);
    const bx = frameX(geo, button.rect.xMin);
    const by = frameY(geo, button.rect.yMin) + pressDy(snap, button.id);
    const pressed = snap.pressedButton === button.id;
    const label = panelLabel(button, snap);
    if (button.id === 'resume') {
      const tex = MENU_TEXTURES.pauseBtnResume;
      if (menuBitmapReady(tex)) {
        builder.blit(tex, bx, by, bw, bh);
        builder.text(bx + bw / 2, by + bh / 2, label, {
          fill: palette.clearTextInk,
          font: frameFont(geo, UI_FONT.pauseResume),
          align: 'center',
          baseline: 'middle',
        });
      } else {
        drawButton(builder, palette, bx, by, bw, bh, 'wood', UI_CONTAINER.radiusWood, label, frameFont(geo, UI_FONT.pauseResume), pressed);
      }
    } else if (button.id === 'toggle-assist') {
      const tex = MENU_TEXTURES.pauseBtnAssist;
      if (menuBitmapReady(tex)) {
        builder.blit(tex, bx, by, bw, bh);
        // 稿双行：主行 36 #3D2E1E（钮顶下 40）+ 副行 22 #6B4724（钮顶下 80；稿 18 低于
        // 可读档 ⇒ `plateSub` 22，判例同 T-614 副行 20→22）。
        const cx = bx + bw / 2;
        builder.text(cx, by + bh - frameLen(geo, PAUSE_BTN.assist.titleCyDown), label, {
          fill: palette.clearMenuInk,
          font: frameFont(geo, UI_FONT.pauseAssist),
          align: 'center',
          baseline: 'middle',
        });
        builder.text(cx, by + bh - frameLen(geo, PAUSE_BTN.assist.subCyDown), '看广告启动 · 每日3次 · 保证1星', {
          fill: palette.pauseAssistSubInk,
          font: frameFont(geo, UI_FONT.plateSub),
          align: 'center',
          baseline: 'middle',
        });
      } else {
        drawButton(builder, palette, bx, by, bw, bh, 'paper', UI_CONTAINER.radiusCard, label, frameFont(geo, UI_FONT.pauseAssist), pressed);
      }
    } else {
      const tex = MENU_TEXTURES.pauseBtnSmall;
      if (menuBitmapReady(tex)) {
        builder.blit(tex, bx, by, bw, bh);
        builder.text(bx + bw / 2, by + bh / 2, label, {
          fill: palette.clearMenuInk,
          font: frameFont(geo, UI_FONT.panelButton),
          align: 'center',
          baseline: 'middle',
        });
      } else {
        drawButton(builder, palette, bx, by, bw, bh, 'paper', UI_CONTAINER.radiusCard, label, frameFont(geo, UI_FONT.panelButton), pressed);
      }
    }
  }
}

// ─────────────────────────────────────── 道具购买确认（ux-spec §3.7）

/**
 * 豆子购买确认弹窗（§3.6 v1.80 唯一出口）。**静态出图、无进出场**（与 `ux-spec §5`
 * 弹窗动效表的差异已登记 `[待 art]`）；几何与命中同走 `buyConfirmLayout()`。
 *
 * 只读：价从快照来（`snap.buyConfirmPrice`）、文案从 `COPY_TOKENS` 来、几何从布局来。
 */
function drawBuyConfirm(builder: RenderModelBuilder, snap: BeadsSnapshot, palette: BeadsPalette): void {
  const price = snap.buyConfirmPrice;
  if (price <= 0) return;
  const layout = buyConfirmLayout();
  const geo = drawModalFrame(builder, {
    panel: layout.panel,
    progress: 1,
    scrimRgb: UI_SCRIM.canvas,
    scrimAlpha: UI_SCRIM.alpha,
    palette,
    radius: UI_CONTAINER.radiusPanel,
    shadowAlpha: UI_CONTAINER.shadowAlphaPanel,
  });

  builder.text(geo.cx, layout.titleY, COPY_TOKENS.powerup_buy_confirm_title.replace('{n}', `${price}`), {
    fill: palette.text,
    font: UI_FONT.label,
    align: 'center',
    baseline: 'middle',
  });

  for (const button of layout.buttons) {
    const bw = button.rect.xMax - button.rect.xMin;
    const bh = button.rect.yMax - button.rect.yMin;
    const bx = button.rect.xMin;
    const by = button.rect.yMin;
    const primary = button.id === 'buy-confirm';
    drawButton(
      builder,
      palette,
      bx,
      by,
      bw,
      bh,
      primary ? 'wood' : 'paper',
      primary ? UI_CONTAINER.radiusWood : UI_CONTAINER.radiusCard,
      primary ? COPY_TOKENS.btn_confirm_label : COPY_TOKENS.btn_cancel_label,
      UI_FONT.panelButton,
      snap.pressedButton === button.id,
    );
  }
}

function usesFailOverlay(snap: BeadsSnapshot): boolean {
  return snap.failOverlayActive;
}

// ─────────────────────────────────────── sprint settle (ux-spec §3.5 左列)

/**
 * 冲刺结算面板（`GAME_OVER` · 冲刺态）：三行内容（单局 / 最高梯位 / 最高连击）+ NEW BEST
 * 角标（`score-combo §8-11`：**仅破纪录时渲染**）+ 双钮。**不画续时主钮**（§3.5 明文：
 * 「冲刺归零：不出现续时主钮，只走左列冲刺结算」）。
 *
 * 几何取自 `sprintSettleLayout()`（与命中测试**同一真源**），文案取自 `sprintSettleRows()`
 * （纯函数）——视图不自持数据、不自持计时。
 */
function drawSprintSettle(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.sprintSettleVisible) return;
  const layout = sprintSettleLayout();
  const plate = layout.panel;

  // UI-22：遮罩收口（冲刺结算底板是手绘单层，无投影/无描边，按登记不并入纸面板）。
  drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha);
  builder.rect(plate.xMin, plate.yMin, plate.xMax - plate.xMin, plate.yMax - plate.yMin, {
    fill: palette.panel,
    stroke: palette.slotBorder,
    lineWidth: 1,
    radius: 24,
  });

  builder.text(DESIGN_W / 2, layout.titleY, SPRINT_SETTLE_TITLE, {
    fill: palette.text,
    font: UI_FONT.panelTitle,
    align: 'center',
    baseline: 'middle',
  });
  if (snap.isNewBest) {
    const badge = layout.badge;
    builder.rect(badge.xMin, badge.yMin, badge.xMax - badge.xMin, badge.yMax - badge.yMin, {
      fill: palette.accentPrimary, // F6：NEW BEST 角标 → accent_primary（§3.5）。
      radius: 8,
    });
    builder.text(
      (badge.xMin + badge.xMax) / 2,
      (badge.yMin + badge.yMax) / 2,
      SPRINT_SETTLE_NEW_BEST,
      // BD-45（WXG-T-127）：**固定 28px**，不走 bodyFont（E2 大字号）—— F7⑤ 明文
      // 「数字/标题/按钮字号不随开关变化」，角标属该族；且 35px「NEW BEST」实测
      // 183px 会再度溢出 168 底衬（sprint-settle.ts 的宽度按 28px 的 147px 闭口计算）。
      { fill: palette.panel, font: UI_FONT.hudSmall, align: 'center', baseline: 'middle' },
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
      builder.text(row.labelX, row.y, row.label, {
        fill: palette.textDim,
        font: bodyFont(snap.largeText, 'sub'),
        align: 'center',
        baseline: 'middle',
      });
    }
    builder.text(row.valueX, row.y, values[i] ?? '', {
      fill: palette.text,
      font: bodyFont(snap.largeText, 'hudSmall'),
      align: 'center',
      baseline: 'middle',
    });
  }

  for (const button of layout.buttons) {
    const bw = button.rect.xMax - button.rect.xMin;
    const bh = button.rect.yMax - button.rect.yMin;
    const primary = button.id === 'again';
    const pressed = snap.pressedButton === button.id;
    const by = button.rect.yMin + pressDy(snap, button.id);
    builder.rect(button.rect.xMin, by, bw, bh, {
      fill: primary
        ? (pressed ? palette.woodFacePressed : palette.accentPrimary) // F6：主钮 → accent_primary（≡ woodFace）。
        : pressed ? palette.cardPressed : palette.panel,
      stroke: primary ? palette.accentPrimary : palette.slotBorder,
      lineWidth: 1,
      radius: 20,
    });
    builder.text(
      button.rect.xMin + bw / 2,
      by + bh / 2,
      sprintSettleLabel(button.id),
      {
        fill: primary ? palette.panel : palette.textDim, // F6：主钮白字（深藏青底）。
        font: UI_FONT.panelButton,
        align: 'center',
        baseline: 'middle',
      },
    );
  }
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

function drawClearPanel(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  if (!snap.clearPanelVisible) return;
  const layout = clearPanelLayout(snap.clearLastLevel ? CLEAR_OPTS_LAST : CLEAR_OPTS_NORMAL);
  const plate = layout.panel;
  const pw = plate.xMax - plate.xMin;
  const ph = plate.yMax - plate.yMin;
  // `[2026-11-21]` v2 整张木牌已投放（Cocos 宿主登记 + 编辑器签发 `.meta`）⇒ 恒走位图腿；
  // v1 旧纸面板 / 9-slice 木框 / 木纹标题牌降级腿已按用户裁定清理（缺图由宿主 `_bail` 嚷，K-108）。
  // `[WXG-T-1097]` 内联蒙版撤除：结算板是**位图腿**（`clearPanelBoard` blit ⇒ 容器 BlitLayerUI），
  // 本容器 Graphics 内联蒙版会罩暗位图（用户真机报「蒙版在上层」）⇒ 路由声明 scrimAlpha/scrimRgb，
  // UiRoot 以平级前置容器 `{clear}:scrim` 注入（先出现 ⇒ 整棵在 {clear} 容器之下）。
  builder.blit(MENU_TEXTURES.clearPanelBoard, plate.xMin, plate.yMin, pw, ph);

  // 标题：新版木牌已带凹槽；64 粗体 + 深棕投影（Figma drop 9/7 blur 3；内阴影不另绘）。
  // [WXG-T-1189] 禅意完工态标题（Q3=A）；普通/冲刺逐字不变。
  // [WXG-T-1190] 每日通关态标题「每日通关」；普通/冲刺逐字不变。
  builder.text(DESIGN_W / 2, layout.titleY, snap.mode === 'zen' ? ZEN_CLEAR_PANEL_TITLE : snap.mode === 'daily' ? DAILY_CLEAR_PANEL_TITLE : CLEAR_PANEL_TITLE, {
    fill: palette.clearTitleInk,
    font: UI_FONT.detailTitle,
    align: 'center',
    baseline: 'middle',
    shadow: {
      color: withAlpha(palette.shadowInk, 0.75),
      offsetX: 9,
      offsetY: -7,
      blur: 3,
    },
  });

  // 星级：新版金星位图 96×99（逐颗入场 + 弹跳缩放）；缺图 ⇒ 程序化五角星（旧腿）。
  const hasStar = menuBitmapReady(MENU_TEXTURES.clearStar);
  const starR = (CLEAR_STAR_SIZE / 2) * 0.92;
  for (let i = 0; i < snap.clearStarsShown; i++) {
    const scale =
      i === snap.clearStarsShown - 1 && !snap.reduceMotion ? snap.clearStarPopScale : 1;
    if (scale <= 0) continue;
    const cx = layout.starX[i]!;
    const cy = layout.starsY;
    if (hasStar) {
      const w = CLEAR_STAR_SIZE * scale;
      const h = w * (99 / 96);
      builder.blit(MENU_TEXTURES.clearStar, cx - w / 2, cy - h / 2, w, h);
      continue;
    }
    const r = starR * scale;
    builder.polygon(starPointsInto(CLEAR_STAR_POINTS, cx, cy, r + 5, 5, 90), {
      fill: withAlpha(STAR_GOLD, 0.16),
    });
    builder.polygon(starPointsInto(CLEAR_STAR_POINTS, cx, cy - 3, r, 5, 90), {
      fill: withAlpha(palette.shadowInk, 0.28),
    });
    builder.polygon(starPointsInto(CLEAR_STAR_POINTS, cx, cy, r, 5, 90), {
      fill: STAR_GOLD,
      stroke: withAlpha(palette.shadowInk, 0.55),
      lineWidth: 2,
    });
    builder.polygon(starPointsInto(CLEAR_STAR_POINTS, cx, cy + 2, r * 0.55, 5, 90), {
      fill: withAlpha(palette.panel, 0.55),
    });
  }

  // 用时 / 豆 / 差距提示（`[WXG-T-949]`：Figma 38 / 56 字号；提示放双钮下方）。
  const critLevel = snap.finishLevels[snap.levelIndex];
  // `[WXG-T-1189 · TODO-MT-03]` 禅意完工态（Q3=A）：星循环与 `+N 豆` 随 `clearStarsShown=0`、
  // `clearCoins=0` 天然退场；此处只把「用时/差距提示」换成作品名 + 无压完工副文。
  if (snap.mode === 'zen') {
    builder.text(DESIGN_W / 2, layout.starsY, critLevel ? critLevel.name : snap.levelName, {
      fill: palette.clearTextInk,
      font: UI_FONT.clearTime,
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: 2, offsetY: -3, blur: 2 },
    });
    builder.text(DESIGN_W / 2, layout.timeY, '无压烫熨完工', {
      fill: palette.clearTextInk,
      font: bodyFont(snap.largeText, 'sub'),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.55), offsetX: 1, offsetY: -2, blur: 1 },
    });
  } else if (snap.mode === 'daily' && critLevel) {
    // `[WXG-T-1190 · TODO-MT-04]` 每日结算（Q1=A）：用时 + 品质分（`score` 槽复用投影，
    // 用户 2026-12-06 裁定零新增快照字段）；⛔ 「再快N秒」差距提示（非主线评价）。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    builder.text(DESIGN_W / 2, layout.timeY, `用时${formatDurationCn(Math.floor(elapsedRaw))}`, {
      fill: palette.clearTextInk,
      font: UI_FONT.clearTime,
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: 2, offsetY: -3, blur: 2 },
    });
    builder.text(DESIGN_W / 2, layout.hintY, `品质分 ${snap.score}`, {
      fill: palette.clearTextInk,
      alpha: 0.9,
      font: bodyFont(snap.largeText, 'sub'),
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.55), offsetX: 1, offsetY: -2, blur: 1 },
    });
  } else if (critLevel) {
    // `[WXG-T-945]` 用时只读 `clearElapsed`（本局时钟 + 续时加时 − 剩余）；⛔ 不用 1★ 时钟减剩余。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    const elapsed = Math.floor(elapsedRaw);
    builder.text(DESIGN_W / 2, layout.timeY, `用时${formatDurationCn(elapsed)}`, {
      fill: palette.clearTextInk,
      font: UI_FONT.clearTime,
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: 2, offsetY: -3, blur: 2 },
    });
    // 只在「未满 3★」时提示差距；续时局不印（星级与用时无关）。
    if (!snap.revived && snap.clearStars < 3) {
      const nextTier = snap.clearStars + 1;
      const need = tierSecondsFor(critLevel.time, nextTier, critLevel.starTierK);
      const gap = Math.max(0, Math.ceil(elapsedRaw - need));
      if (gap > 0) {
        builder.text(DESIGN_W / 2, layout.hintY, `再快${formatDurationCn(gap)}可得${nextTier}★`, {
          fill: palette.clearTextInk,
          alpha: 0.9,
          // `[WXG-T-946]` 说明行接 E2 大字号（28 → 35）；数字 / 标题 / 按钮不随开关缩放。
          font: bodyFont(snap.largeText, 'sub'),
          align: 'center',
          baseline: 'middle',
          shadow: { color: withAlpha(palette.shadowInk, 0.55), offsetX: 1, offsetY: -2, blur: 1 },
        });
      }
    }
  }

  // 发豆（原因句不再占版面；封顶时降到用时同色，仍可读）。
  // `[WXG-T-1190]` 每日首通行按发豆额反推里程碑原因（`clearCoins.reason` 派生，零快照字段）。
  const dailyReason =
    snap.mode === 'daily' && snap.clearCoins > 0 ? dailyClearReasonText(snap.clearCoins) : '';
  if (snap.clearCoins > 0) {
    // `[WXG-T-1191]` 2× 钮可见时豆文本中心左移 x=262 避让右侧胶囊钮；不可见恒居中原位（§3.3.2）。
    const rewardCx = snap.clearDoubleAvailable ? 262 : DESIGN_W / 2;
    builder.text(rewardCx, layout.rewardY, dailyReason === '' ? `+${snap.clearCoins} 豆` : `+${snap.clearCoins} 豆 · ${dailyReason}`, {
      fill: snap.clearCoinsCapped ? palette.clearTextInk : palette.clearRewardInk,
      font: UI_FONT.clearReward,
      align: 'center',
      baseline: 'middle',
      shadow: { color: withAlpha(palette.shadowInk, 0.9), offsetX: 2, offsetY: -3, blur: 3 },
    });
  }

  // 双钮：新版整枚位图（主橙 / 次奶油）；缺图 ⇒ 旧 9-slice / 纯色降级腿。
  for (const button of layout.buttons) {
    // EP15-S4：独立回放钮只在「有可播上一局」时出图（无录像 ⇒ 隐藏、零热区）。
    if (button.id === 'replay' && !snap.clearReplayAvailable) continue;
    const bw = button.rect.xMax - button.rect.xMin;
    const bh = button.rect.yMax - button.rect.yMin;
    const label = clearPanelLabel(button.id, snap.clearLastLevel, snap.mode);
    const pressed = snap.pressedButton === button.id;
    const by = button.rect.yMin + pressDy(snap, button.id);
    // `[WXG-T-1191 · TODO-MT-05]` 2× 领豆钮（spec §3.3.2）：不可见 ⇒ 不绘（命中侧同门零热区）；
    // 可见 ⇒ 88 命中盒内垂直居中 64px 高胶囊（y=601..665），主腿复用 `clearNextBtn` 9-slice，
    // 缺图退化既有木系 token（⛔ 裸 hex、⛔ 新增 palette 键）。
    if (button.id === 'double-coins') {
      if (!snap.clearDoubleAvailable) continue;
      const dblH = 64;
      const vy = by + (bh - dblH) / 2;
      if (menuBitmapReady(MENU_TEXTURES.clearNextBtn)) {
        builder.blit(MENU_TEXTURES.clearNextBtn, button.rect.xMin, vy, bw, dblH, {
          fx: nineSliceFx(CLEAR_NEXT_SLICE.capX, CLEAR_NEXT_SLICE.capY),
        });
        if (pressed) {
          builder.rect(button.rect.xMin, vy, bw, dblH, {
            fill: withAlpha(palette.shadowInk, 0.12), radius: 24,
          });
        }
      } else if (menuBitmapReady(MENU_TEXTURES.btnWood)) {
        builder.blit(MENU_TEXTURES.btnWood, button.rect.xMin, vy, bw, dblH, {
          fx: nineSliceFx(CLEAR_BTN_SLICE.capX, CLEAR_BTN_SLICE.capY),
        });
      } else {
        builder.rect(button.rect.xMin, vy, bw, dblH, {
          fill: pressed ? palette.cardPressed : palette.panel,
          stroke: palette.woodEdge,
          lineWidth: 2,
          radius: UI_CONTAINER.radiusCard,
        });
      }
      builder.text(button.rect.xMin + bw / 2, vy + dblH / 2, label, {
        fill: palette.clearTextInk,
        font: UI_FONT.label,
        align: 'center',
        baseline: 'middle',
        shadow: { color: withAlpha(palette.shadowInk, 0.9), offsetX: 2, offsetY: -3, blur: 2 },
      });
      continue;
    }
    if (button.id === 'next') {
      if (menuBitmapReady(MENU_TEXTURES.clearNextBtn)) {
        // 9-slice（`CLEAR_NEXT_SLICE`）：主钮与回放钮尺寸不同，端帽保圆角。
        builder.blit(MENU_TEXTURES.clearNextBtn, button.rect.xMin, by, bw, bh, {
          fx: nineSliceFx(CLEAR_NEXT_SLICE.capX, CLEAR_NEXT_SLICE.capY),
        });
        if (pressed) {
          builder.rect(button.rect.xMin, by, bw, bh, {
            fill: withAlpha(palette.shadowInk, 0.12), radius: 24,
          });
        }
        builder.text(button.rect.xMin + bw / 2, by + bh / 2, label, {
          fill: palette.clearTextInk,
          font: UI_FONT.clearNext,
          align: 'center',
          baseline: 'middle',
          shadow: { color: withAlpha(palette.shadowInk, 0.9), offsetX: 2, offsetY: -3, blur: 2 },
        });
      } else {
        // 旧木主钮 9-slice（源 300×92，端帽 76）；按下降压不换形。
        // `[WXG-T-1019]` 用户裁定「连腿清理」：按下态专用纹退场（v2 双钮就绪后本腿不可达，
        // 仅缺图异常时兜底）⇒ 按下只保留 pressDy 位移。
        const btnTex = MENU_TEXTURES.btnWood;
        if (menuBitmapReady(MENU_TEXTURES.btnWood)) {
          builder.blit(btnTex, button.rect.xMin, by, bw, bh, {
            fx: nineSliceFx(CLEAR_BTN_SLICE.capX, CLEAR_BTN_SLICE.capY),
          });
          builder.text(button.rect.xMin + bw / 2, by + bh / 2, label, {
            fill: palette.woodText, font: UI_FONT.clearNext, align: 'center', baseline: 'middle',
          });
        } else {
          drawButton(builder, palette, button.rect.xMin, by, bw, bh, 'wood', UI_CONTAINER.radiusWood, label, UI_FONT.clearNext, pressed);
        }
      }
    } else if (menuBitmapReady(MENU_TEXTURES.clearMenuBtn)) {
      // 9-slice（`CLEAR_MENU_SLICE`）：次钮 192×101 与回放钮 160×96 共用底图。
      builder.blit(MENU_TEXTURES.clearMenuBtn, button.rect.xMin, by, bw, bh, {
        fx: nineSliceFx(CLEAR_MENU_SLICE.capX, CLEAR_MENU_SLICE.capY),
      });
      if (pressed) {
        builder.rect(button.rect.xMin, by, bw, bh, {
          fill: withAlpha(palette.shadowInk, 0.08), radius: 24,
        });
      }
      builder.text(button.rect.xMin + bw / 2, by + bh / 2, label, {
        fill: palette.clearMenuInk,
        font: UI_FONT.clearMenu,
        align: 'center',
        baseline: 'middle',
      });
    } else if (menuBitmapReady(MENU_TEXTURES.btnPaper)) {
      builder.blit(MENU_TEXTURES.btnPaper, button.rect.xMin, by, bw, bh, {
        fx: nineSliceFx(CLEAR_PAPER_BTN_SLICE.capX, CLEAR_PAPER_BTN_SLICE.capY),
      });
      if (pressed) {
        builder.rect(button.rect.xMin, by, bw, bh, {
          fill: withAlpha(palette.shadowInk, 0.10), radius: UI_CONTAINER.radiusCard,
        });
      }
      builder.text(button.rect.xMin + bw / 2, by + bh / 2, label, {
        fill: palette.text,
        font: UI_FONT.clearMenu,
        align: 'center',
        baseline: 'middle',
      });
    } else {
      builder.rect(button.rect.xMin, by, bw, bh, {
        fill: pressed ? palette.cardPressed : palette.panel,
        stroke: palette.woodEdge,
        lineWidth: 2,
        radius: UI_CONTAINER.radiusCard,
      });
      builder.rect(button.rect.xMin + 8, by + bh - 5, bw - 16, 2, {
        fill: withAlpha(palette.woodFace, 0.35), radius: 1,
      });
      builder.text(button.rect.xMin + bw / 2, by + bh / 2, label, {
        fill: palette.text,
        font: UI_FONT.clearMenu,
        align: 'center',
        baseline: 'middle',
      });
    }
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

/**
 * 通关画面（FINISH）：全屏庆祝 + 星级总览（每关最好星级 + 总星数）+ 双钮。
 *
 * 与结算面板同纪律：几何全部取自 `finishPanelLayout()`（与命中测试**同一真源**——
 * 画出来的按钮不可能与点击落点不一致）；入场节奏取自快照（`finishRowsShown` /
 * `finishRowPopScale`），**视图不自持计时**。数据只有 `snap.finishStars`（每关 0..3），
 * 视图不推断任何玩法状态。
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

  // 全屏遮罩（量值同 ux-spec §3.3，与两个面板一致）+ 顶部三条庆祝色带
  // （程序化，零外部资产；呼应 §3.6「全屏庆祝」）。
  drawModalScrim(builder, UI_SCRIM.canvas, UI_SCRIM.alpha);
  const bands = [palette.accentPrimary, palette.adBadge, palette.accentPrimary]; // F6：暖橙→中性强调。
  for (let i = 0; i < bands.length; i++) {
    builder.rect((i * DESIGN_W) / 3, builder.height - 14, DESIGN_W / 3, 14, { fill: bands[i]! });
  }

  // 标题按范围分档（`[WXG-T-923]`）：全部开放内容通关 =「全部通关」；其余章末 =「本章通关」。
  builder.text(DESIGN_W / 2, layout.titleY, snap.finishAllClear ? FINISH_PANEL_TITLE : FINISH_PANEL_TITLE_CHAPTER, {
    fill: palette.text,
    font: UI_FONT.panelTitle,
    align: 'center',
    baseline: 'middle',
  });
  const total = snap.finishStars.reduce((a, b) => a + b, 0);
  builder.text(
    DESIGN_W / 2,
    layout.totalY,
    `共 ${total} / ${levelCount * FINISH_MAX_STARS_PER_LEVEL} ★`,
    { fill: STAR_GOLD, font: bodyFont(snap.largeText, 'sub'), align: 'center', baseline: 'middle' }, // F6：星数金。
  );

  // 星级总览：逐关入场（`finishRowsShown`），最新一行按弹跳缩放；未得的星画暗色。
  const rowLeft = DESIGN_W / 2 - FINISH_ROW_W / 2;
  for (let i = 0; i < snap.finishRowsShown && i < layout.rows.length; i++) {
    const row = layout.rows[i]!;
    // D1 减弱动效：通关行弹跳缩放 → 静态高亮。
    const scale = i === snap.finishRowsShown - 1 && !snap.reduceMotion ? snap.finishRowPopScale : 1;
    if (scale <= 0) continue;
    builder.rect(rowLeft, row.y - FINISH_ROW_H / 2, FINISH_ROW_W, FINISH_ROW_H, {
      fill: withAlpha(palette.panel, 0.92),
      stroke: withAlpha(palette.slotBorder, 0.6),
      lineWidth: 1,
      radius: 14,
    });
    builder.text(row.labelX, row.y, `第 ${row.level} 关`, {
      fill: palette.text,
      font: bodyFont(snap.largeText, 'sub'),
      align: 'center',
      baseline: 'middle',
    });
    const stars = snap.finishStars[i] ?? 0;
    const r = (FINISH_STAR_SIZE / 2) * 0.92 * scale;
    for (let k = 0; k < 3; k++) {
      builder.polygon(starPoints(row.starX[k]!, row.y, r, 5, 90), {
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
    drawPaperPanel(builder, shelf.plate.xMin, shelf.plate.yMin, pw, ph, palette, UI_CONTAINER.radiusCard, UI_CONTAINER.shadowAlphaPanel);
    for (let i = 0; i < snap.finishRowsShown && i < shelf.cells.length; i++) {
      const c = shelf.cells[i]!;
      const cell = c.xMax - c.xMin;
      const level = snap.finishLevels[i];
      if (level !== undefined && (snap.finishStars[i] ?? 0) > 0) {
        drawLevelThumb(builder, level, c.xMin, c.yMin, cell, cell + THUMB_TOP_INSET, THUMB_MATRIX_N, cell);
      } else {
        drawDashedRect(builder, c.xMin, c.yMin, cell, cell, palette.slotBorder);
      }
    }
  }

  // 主 / 副双钮：主钮 = 「重玩第 1 关」（`core-loop §4` 本状态的推进出口），
  // 副钮 = 「回主菜单」（go-menu 同语义，core-loop v2.3；U1 去冲刺仍隐藏）。
  for (const button of layout.buttons) {
    const bw = button.rect.xMax - button.rect.xMin;
    const bh = button.rect.yMax - button.rect.yMin;
    const primary = button.id === 'replay';
    const pressed = snap.pressedButton === button.id;
    const by = button.rect.yMin + pressDy(snap, button.id);
    builder.rect(button.rect.xMin, by, bw, bh, {
      fill: primary
        ? (pressed ? palette.woodFacePressed : palette.accentPrimary) // F6：主钮 → accent_primary（≡ woodFace）。
        : pressed ? palette.cardPressed : palette.panel,
      stroke: primary ? palette.accentPrimary : palette.slotBorder,
      lineWidth: 1,
      radius: 20,
    });
    builder.text(
      button.rect.xMin + bw / 2,
      by + bh / 2,
      finishPanelLabel(button.id),
      {
        fill: primary ? palette.panel : palette.textDim, // F6：主钮白字（深藏青底）。
        font: UI_FONT.panelButton,
        align: 'center',
        baseline: 'middle',
      },
    );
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
