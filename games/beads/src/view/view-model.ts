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

import type { RenderModelBuilder } from '@wxgame/framework';
import {
  CLEAR_CONTENT_BAND,
  CLEAR_ROLL_MS,
  CLEAR_STAR_SPARK_COUNT,
  CLEAR_STAR_STEP_MS,
  DESIGN_W,
  FINISH_CONTENT_BAND,
  FINISH_STAR_SIZE,
  MENU_TEXTURES,
  PAUSE_BTN,
  tierSecondsFor,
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
import { CONFETTI_COLORS, STAR_GOLD, mixWith, withAlpha, type BeadInks, type BeadsPalette } from './palette.js';
import {
  CLEAR_PANEL_TITLE,
  DAILY_CLEAR_PANEL_TITLE,
  ZEN_CLEAR_PANEL_TITLE,
  clearArtisanOrderLabel,
  clearComboBonusLabel,
  clearComboLabel,
  clearPanelLabel,
  clearDialogFrame,
  clearPanelLayout,
} from '../systems/clear-panel.js';
import {
  FINISH_MAX_STARS_PER_LEVEL,
  FINISH_PANEL_TITLE,
  FINISH_PANEL_TITLE_CHAPTER,
  finishPanelLabel,
  finishPanelLayout,
  finishTotalStarsText,
} from '../systems/finish-panel.js';
import {
  SPRINT_SETTLE_NEW_BEST,
  SPRINT_SETTLE_SCORE_LABEL,
  SPRINT_SETTLE_TITLE,
  formatScore,
  sprintSettleLabel,
  sprintSettleLayout,
  sprintSettleRows,
} from '../systems/sprint-settle.js';
import {
  confettiFrame,
  confettiIsForeground,
  confettiQuad,
  rollDisplayInt,
} from './scene-vfx.js';
import type { ConfettiBeadState } from './scene-vfx.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { apprenticePauseAbilitySummary } from './locate-vfx.js';
// `[WXG-T-1222]` 包 3：对局侧弹窗唯一入口 = `drawDialogTemplate`（零残留 DialogShell 直调）。
import {
  computeDialogLayout,
  drawDialogTemplate,
  type DialogBox,
  type DialogExtraButtonSpec,
  type MutableDialogButtonSpec,
} from './dialog-template.js';
// `T-Fix-01`：木面内容框（`contentFrame: true` 档）内文字统一奶油白 + 深投影（单源 wood-controls）。
// `[WXG-T-1247]`：`estimateLabelWidth` = 包 1 前置图标避让同款零分配估宽（奖励行图文组居中消费）。
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT, estimateLabelWidth } from './wood-controls.js';
// `[WXG-T-1247]` 包 2：对局侧内容区暖木色单源（⛔ 裸 hex；wood-palette token 模块级预派生）。
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
// `[WXG-T-1247]` 包 2：对局侧 3 枚轻量装饰纹理键（`clearBeadCoin` / `sprintNewBest` / `finishLaurel`）。
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
// `[WXG-T-1222]` 包 3：平级前置遮罩（`{name}:scrim` 容器）取色/采样单源。
import { DIALOG_SCRIM, sampleDialogMotion, type MutableDialogMotionSample } from '../config/tuning/dialog.js';
// `[WXG-T-1222]` 包 3 Task 4.2：`view-model` 对 `DialogShell` 四件套的直调全部退场
//（pause/fail/buyConfirm/sprint-settle/clear/finish 全归 `drawDialogTemplate`）。
import { menuBitmapReady } from './meta-widgets.js';
import { UI_FONT, bodyFont, formatDurationCn, pressOffset, scrimFill } from './ui-theme.js';
import { drawPlayPage, type PlayPageRenderOptions } from './play-page.js';
import { drawRankPanel } from './rank-view.js';
import { starPoints, starPointsInto } from './shape-utils.js';
import { createTimeoutViewModel, updateTimeoutViewModel } from './timeout-view-model.js';
import { drawTimeoutView } from './timeout-view.js';

// #region entry-helpers 入口与辅助函数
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
  options?: PlayPageRenderOptions,
): void {
  const replayMode = options?.replayMode === true;
  // UI-41：对局页基础场景（伪震屏 / 底色 / HUD / 棋盘 / 缩放 / 托盘 / 展开 / 道具带 / 扫光 / 连击）
  // 收口在 `view/play-page.ts::drawPlayPage`，层序与拆分前逐字一致。
  // 缩放条仅 PLAYING 画：由 game 侧投影 `snap.showZoomControl`，视图层不再比较 phase（§20-3）。
  // `[WXG-T-1342]` 默认路径保持原调用形态（对局金样零漂移）；回放模式才透传选项。
  if (replayMode) {
    drawPlayPage(builder, snap, palette, inks, snap.showZoomControl, options);
  } else {
    drawPlayPage(builder, snap, palette, inks, snap.showZoomControl);
  }
  // `[WXG-T-1342]` 回放页：跳过结算彩带 / 相位横幅 / 买确认（它们属对局相位，不属回放画面）。
  if (replayMode) return;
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
  // 暂停 / 结算 / 通关的退出确认态：只画共用确认对话框，不叠画下层相位面板与彩带。
  if (snap.failConfirming && (name === 'pause' || name === 'clear' || name === 'finish')) {
    drawExitConfirmPanel(builder, snap, palette);
    return;
  }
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


// #region pause-panel 暂停面板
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
 * 暂停底双钮（模版钮行）的复用写槽（热路径零分配）。
 *
 * `[WXG-T-1222 后续 · 档位成对]` 用户 2026-12-10 令按**语义序**成对（同冲刺结算 `SPRINT_BTN_BUF`
 * 口径）：`[0]` 重玩本关 = `confirm` 金面（继续这局的主动作），`[1]` 回主菜单 = `cancel` 浅面。
 * 依据与偏离逐条见 `docs/architecture/ui-architecture-beads.md §12`（暂停原稿 `644:71` 两枚本为
 * 同一张奶油小钮 ⇒ 本改按统一模版的**深浅成对**口径走，非照该稿）。
 */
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
  const layout = pausePanelLayout(snap.mode, snap.assistAdUsable);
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
    computeDialogLayout('medium', 2, false),
    {
      titleKey: 'pause',
      title: '暂停',
      closePressed: false,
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

/** 暂停内容腿：`layout.buttons[0..1]` = resume / toggle-assist（方案 A：`[WXG-T-1248]` 456×112 ×2）。 */
function drawPauseContentLeg(b: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
  const snap = _pauseSnap as BeadsSnapshot;
  const palette = _pausePalette as BeadsPalette;
  const layout = _pauseLayout as ReturnType<typeof pausePanelLayout>;
  // 内容腿：`layout.buttons[0..1]` = resume / toggle-assist（方案 A 456×112 ×2，与底双钮同宽）。
  for (let i = 0; i < layout.buttons.length; i += 1) {
    const button = layout.buttons[i]!;
    if (button.id !== 'resume' && button.id !== 'toggle-assist') continue;
    const bw = frameLen(geo, button.rect.xMax - button.rect.xMin);
    const bh = frameLen(geo, button.rect.yMax - button.rect.yMin);
    const bx = frameX(geo, button.rect.xMin);
    const by = frameY(geo, button.rect.yMin) + pressDy(snap, button.id);
    const label = panelLabel(button.id, snap);
    if (button.id === 'resume') {
      drawPauseResumePill(b, bx, by, bw, bh, label, geo, palette);
    } else {
      // 方案 A 托管钮：位图腿 = `pauseAssistBg`（456×112；余 0 且未托管 α0.55 弱化）；
      // 缺图腿 = 奶油枫木金边药丸（`WOOD_CONTROL_INK.linenBg` + `amberTabBorder` 2.5px）。
      const tex = DIALOG_CONTENT_TEXTURES.pauseAssistBg;
      const dim = (!snap.assistAdUsable || snap.assistAdsLeft <= 0) && snap.assist !== 'bot';
      if (menuBitmapReady(tex)) {
        b.blit(tex, bx, by, bw, bh, dim ? { alpha: 0.55 } : undefined);
      } else {
        b.rect(bx, by, bw, bh, {
          fill: WOOD_CONTROL_INK.linenBg,
          stroke: WOOD_CONTROL_INK.amberTabBorder,
          lineWidth: frameLen(geo, 2.5), // K-186：线宽过 frame 同轴（T-Fix-02）
          radius: bh / 2,
        });
        if (dim) b.rect(bx, by, bw, bh, { fill: palette.clearMenuInk, alpha: 0.45, radius: bh / 2 });
      }
      // 左放统一 `ui_icon_ad` 60×60（`x = bx + 44`；缺图腿程序化暖木胶片播放小标）。
      const iconSize = frameLen(geo, PAUSE_ASSIST_ICON_SIZE);
      const iconX = bx + frameLen(geo, PAUSE_ASSIST_ICON_X);
      const iconCy = by + bh / 2;
      const adTex = DIALOG_CONTENT_TEXTURES.adIcon;
      if (menuBitmapReady(adTex)) {
        b.blit(adTex, iconX, iconCy - iconSize / 2, iconSize, iconSize);
      } else {
        const r = frameLen(geo, PAUSE_ASSIST_ICON_SIZE / 2 - 6);
        b.circle(iconX + iconSize / 2, iconCy, r, {
          fill: palette.slot,
          stroke: palette.slotBorder,
          lineWidth: frameLen(geo, 2),
        });
        // 缺图腿：播放三角以圆心光学居中（视觉中线 = x + 0.425w，`T-Fix-02` 修 7.8px 左偏）。
        drawPausePlayTriangle(b, iconX + iconSize / 2 - r * 0.425, iconCy, r, r, palette.clearMenuInk);
      }
      // 右侧两行左对齐（`x = bx + 118`）：主行恒「托管」（守 pause-settings 断言），
      // 副行 = `pauseAssistSubLabel` 三态动态文案。
      const textX = bx + frameLen(geo, PAUSE_ASSIST_TEXT_X);
      b.text(textX, by + bh - frameLen(geo, PAUSE_BTN.assist.titleCyDown), label, {
        fill: palette.clearMenuInk,
        font: frameFont(geo, UI_FONT.pauseAssist),
        align: 'left',
        baseline: 'middle',
      });
      b.text(textX, by + bh - frameLen(geo, PAUSE_BTN.assist.subCyDown), !snap.assistAdUsable && snap.assist !== 'bot' ? '暂未开放' : pauseAssistSubLabel(snap.assist, snap.assistAdsLeft), {
        fill: palette.pauseAssistSubInk,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'left',
        baseline: 'middle',
      });
    }
  }
  // `[WXG-T-1359 · spec §2.4/§3.2]` 学徒阶生效能力摘要：暂停木牌底部净区一行细字（rank 0 ⇒ 零图元）。
  const ability = apprenticePauseAbilitySummary(snap.apprenticeRank);
  if (ability !== '') {
    b.text(_content.x + _content.w / 2, _content.y + frameLen(geo, 11), ability, {
      fill: palette.pauseAssistSubInk,
      font: frameFont(geo, UI_FONT.plateSub),
      align: 'center',
      baseline: 'middle',
    });
  }
}

// ─────────────────────────────────────── P01 方案 A 专用件（[WXG-T-1248]，spec §3.3）

/**
 * `[WXG-T-1344]` 暂停「继续」主钮单源（游戏暂停面板与回放页模拟暂停面板共用）：
 * 位图腿 = `pauseResumeBg`（456×112），缺图腿 = 暖琥珀药丸；播放标（36×44）+ 文案整组居中。
 * 绘制序与参数逐字沿用旧 `drawPauseContentLeg` 的 resume 分支（对局金样零漂移）。
 */
export function drawPauseResumePill(
  b: RenderModelBuilder,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  label: string,
  geo: ModalFrameGeometry,
  palette: BeadsPalette,
): void {
  const bgTex = DIALOG_CONTENT_TEXTURES.pauseResumeBg;
  if (menuBitmapReady(bgTex)) {
    b.blit(bgTex, bx, by, bw, bh);
  } else {
    drawPausePillFallback(
      b, bx, by, bw, bh,
      WOOD_CONTROL_INK.confirmHiStroke, frameLen(geo, 2.5), // K-186：线宽过 frame 同轴（T-Fix-02）
    );
  }
  const font = frameFont(geo, UI_FONT.pauseResume);
  const iconW = frameLen(geo, PAUSE_PLAY_ICON_W);
  const iconH = frameLen(geo, PAUSE_PLAY_ICON_H);
  const labelW = estimateLabelWidth(label, font);
  const iconX = bx + (bw - frameLen(geo, PAUSE_PLAY_ICON_W + PAUSE_PLAY_ICON_GAP) - labelW) / 2;
  const cy = by + bh / 2;
  const playTex = DIALOG_CONTENT_TEXTURES.pausePlayIcon;
  if (menuBitmapReady(playTex)) {
    b.blit(playTex, iconX, cy - iconH / 2, iconW, iconH);
  } else {
    drawPausePlayTriangle(b, iconX, cy, iconW, iconH, palette.clearTextInk);
  }
  b.text(iconX + iconW + frameLen(geo, PAUSE_PLAY_ICON_GAP) + labelW / 2, cy, label, {
    fill: palette.clearTextInk,
    font,
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
}

/** P01 继续主钮播放标设计尺寸（@1x 36×44）与图文缝（spec §3.3 拍板档）。 */
const PAUSE_PLAY_ICON_W = 36;
const PAUSE_PLAY_ICON_H = 44;
const PAUSE_PLAY_ICON_GAP = 14;
/** P01 托管钮左标（统一 `ui_icon_ad`）60×60 与双行文本左锚（`T-Fix-03` 左移档：icon +34 /
 * text +104，图文缝 10px；默认副文案 bold 22px 估宽 ≈313 ⇒ 右缘安全余量 ≥39px，
 * 远离 456px 药丸圆弧内收区）。 */
const PAUSE_ASSIST_ICON_SIZE = 60;
const PAUSE_ASSIST_ICON_X = 34;
const PAUSE_ASSIST_TEXT_X = 104;

/**
 * `[WXG-T-1248]` 托管按钮副文案单源（spec §3.3 三态；纯函数）。主行恒 =
 * `panelLabel('toggle-assist')` =「托管」（状态只进副行，守 `pause-settings` 既有断言）。
 */
export function pauseAssistSubLabel(assist: 'off' | 'bot', assistAdsLeft: number): string {
  if (assist === 'bot') return '托管运行中 · 点击关闭托管';
  return assistAdsLeft > 0
    ? `看广告启动托管，今日还有 ${assistAdsLeft} 次`
    : '今日托管次数已用完';
}

/** 暖琥珀 12 阶渐变色带（`amberTabTop→amberTabBot` 模块级预计算 ⇒ 渲染热路径零分配，
 * `T-Fix-02`）。 */
const PAUSE_RESUME_GRAD_STOPS: readonly string[] = (() => {
  const stops: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    stops.push(mixWith(WOOD_CONTROL_INK.amberTabTop, WOOD_CONTROL_INK.amberTabBot, (i + 0.5) / 12));
  }
  return stops;
})();

/**
 * P01 缺图腿：圆角药丸 + 纵向平滑渐变（wood-controls `drawSmoothVerticalGradient` 同判例：
 * 12 带按 y-up「上亮下暗」排布 + 圆角侧向内收；色带走模块级 `PAUSE_RESUME_GRAD_STOPS`
 * 预计算 ⇒ 热路径零分配）。绘制序 = 填充底 → 12 渐变带 → **最后**叠纯描边
 * （防满宽不透明渐变带盖掉外框亮边，`T-Fix-02`）。
 */
function drawPausePillFallback(
  b: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeColor: string,
  lineWidth: number,
): void {
  const r = h / 2;
  b.rect(x, y, w, h, { fill: WOOD_CONTROL_INK.amberTabTop, radius: r });
  const steps = PAUSE_RESUME_GRAD_STOPS.length;
  const stripH = h / steps;
  for (let i = 0; i < steps; i += 1) {
    const stripY = y + h - (i + 1) * stripH;
    const midY = stripY + stripH * 0.5;
    const dy = Math.min(midY - y, y + h - midY);
    let dx = 0;
    if (dy < r) {
      const cd = r - dy;
      dx = Math.max(0, r - Math.sqrt(Math.max(0, r * r - cd * cd)));
    }
    const sw = w - 2 * dx;
    if (sw > 0) b.rect(x + dx, stripY, sw, stripH + 0.6, { fill: PAUSE_RESUME_GRAD_STOPS[i]! });
  }
  b.rect(x, y, w, h, { stroke: strokeColor, lineWidth, radius: r });
}

/** P01 缺图腿：程序化播放三角（`polygon3` 零分配； ivory/墨色由调用方传 token）。 */
function drawPausePlayTriangle(
  b: RenderModelBuilder,
  x: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
): void {
  const x0 = x;
  const x1 = x + w * 0.85;
  const yTop = cy + h / 2;
  const yBot = cy - h / 2;
  b.polygon3(x0, yBot, x0, yTop, x1, cy, { fill });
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

/**
 * 购买确认内容腿：价格行 + 余额行上下成对居中于内容区（`T-Fix-01`：木面内容框内奶油白 + 深投影）。
 * `[WXG-T-1262]`：`powerups-v2 §2.6` L1239「面板须显示单价与余额」⇒ 456×74 内容框内
 * 30px 两行各偏 ±17（半行 15 + 行距余量，⛔ 不出框）。
 */
function drawBuyConfirmContent(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  const cy = content.y + content.h / 2;
  const cx = content.x + content.w / 2;
  const opt = {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, UI_FONT.panelButton),
    align: 'center' as const,
    baseline: 'middle' as const,
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  };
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

// #region sprint-settle 冲刺结算面板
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
let _sprintLayout: ReturnType<typeof sprintSettleLayout> | null = null;

// ── [WXG-T-1247] 包 2 对局侧内容区暖木色（单源 = wood-palette；模块级预派生 ⇒ 热路径零分配）。
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
/** `[WXG-T-1270]` 从容一局结算说明行（星级封顶摘要；替代「再快N秒」差距提示，模块级常量 ⇒ 零分配）。 */
/** `[WXG-T-1270]` 从容一局结算提示行（`§3.5 v2.23`；导出供专项测试对拍，⛔ 测试外只读）。 */
export const CALM_SETTLE_HINT = '从容一局 · 封顶1★';
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const WALNUT_ROW_ALT = WOOD_CONTROL_INK.walnutRowAlt;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;
// T-Fix-03：月桂内盘 / 未得星填充预派生（模块级 ⇒ 热路径零分配；派生值恒等 ⇒ 命令流字符串不变、金样零漂移）。
const LAUREL_INNER_FILL = withAlpha(AMBER_TAB_TOP, 0.35);
const UNEARNED_STAR_FILL = withAlpha(WALNUT_INSET_BORDER, 0.45);
/**
 * `[WXG-T-1323]` 月桂环带下副题「本章荣耀总览」收敛柔和墨（用户 2026-12-16 令）：奶油
 * `warmCreamSub` 80% 透明度（`withAlpha` 模块级预派生 ⇒ 热路径零分配，判例 `LAUREL_INNER_FILL`）。
 * 对比度保守按 `walnutInset #4B2810` 底核算 ≈6.1:1 ≥ 4.5（19px/500 非大字号档口径）。
 */
const FINISH_SUB_INK = withAlpha(WARM_CREAM_SUB, 0.8);

/** 冲刺结算内容腿：`NEW BEST` 荣誉彩带 + 主分焦块 + 双列凹槽子卡（spec `beads-dialog-content-play §3.2-2`）。 */
function drawSprintSettleContent(b: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  const snap = _sprintSnap as BeadsSnapshot;
  const layout = _sprintLayout as ReturnType<typeof sprintSettleLayout>;
  // NEW BEST 荣誉彩带（`§8-11`：仅破纪录时渲染；K-253 双腿）：
  // 位图腿 blit 200×64（艺术字已烘图内，⛔ 不重绘重叠字）；缺图腿暖金双层彩带胶囊
  //（`amberTabTop` 底 + `goldAccent` 描边）+ `SPRINT_SETTLE_NEW_BEST` 固定 28px（BD-45）。
  if (snap.isNewBest) {
    const badge = layout.badge;
    const bx = frameX(geo, badge.xMin);
    const by = frameY(geo, badge.yMin);
    const bw = frameLen(geo, badge.xMax - badge.xMin);
    const bh = frameLen(geo, badge.yMax - badge.yMin);
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.sprintNewBest)) {
      b.blit(DIALOG_CONTENT_TEXTURES.sprintNewBest, bx, by, bw, bh);
    } else {
      b.rect(bx, by, bw, bh, { fill: AMBER_TAB_TOP, radius: frameLen(geo, 14) });
      b.rect(bx, by, bw, bh, {
        stroke: GOLD_ACCENT,
        lineWidth: frameLen(geo, 2.5),
        radius: frameLen(geo, 14),
      });
      b.text(
        frameX(geo, (badge.xMin + badge.xMax) / 2),
        frameY(geo, (badge.yMin + badge.yMax) / 2),
        SPRINT_SETTLE_NEW_BEST,
        // BD-45（WXG-T-127）：**固定 28px**，不走 bodyFont（E2 大字号）——数字/标题/按钮字号不随开关变化。
        { fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.hudSmall), align: 'center', baseline: 'middle' },
      );
    }
  }
  // 主分焦块（content 居中，⛔ content 已换算 ⇒ 横向直用）：`values[0]` 暖金大号粗体 + 深投影；
  // 轻标「本局得分」暖奶油副字。文案/格式 100% 单源 = `sprintSettleRows`。
  const values = sprintSettleRows({
    score: snap.score,
    bestStage: snap.sprintRunBestStage,
    bestStreak: snap.sprintRunBestStreak,
  });
  const cx = content.x + content.w / 2;
  b.text(cx, frameY(geo, layout.scoreY), values[0] ?? '', {
    fill: GOLD_ACCENT,
    font: frameFont(geo, UI_FONT.detailTitle),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -3, blur: 3 },
  });
  b.text(cx, frameY(geo, layout.scoreLabelY), SPRINT_SETTLE_SCORE_LABEL, {
    fill: WARM_CREAM_SUB,
    font: frameFont(geo, UI_FONT.cell),
    align: 'center',
    baseline: 'middle',
  });
  // 下半双列凹槽子卡（`walnutInset` 底 + `walnutInsetBorder` 1.5px 描边，radius 12）：
  // 标签（卡内上部 `warmCreamSub`）+ 值（卡内下部奶油白 + 深投影）；值仍单源 `sprintSettleRows`。
  for (let i = 0; i < layout.cards.length; i++) {
    const card = layout.cards[i]!;
    const cl = frameX(geo, card.card.xMin);
    const cb = frameY(geo, card.card.yMin);
    const cw = frameLen(geo, card.card.xMax - card.card.xMin);
    const ch = frameLen(geo, card.card.yMax - card.card.yMin);
    b.rect(cl, cb, cw, ch, {
      fill: WALNUT_INSET,
      stroke: WALNUT_INSET_BORDER,
      lineWidth: frameLen(geo, 1.5),
      radius: frameLen(geo, 12),
    });
    b.text(cl + cw / 2, cb + ch - frameLen(geo, 26), card.label, {
      fill: WARM_CREAM_SUB,
      font: frameFont(geo, UI_FONT.cell),
      align: 'center',
      baseline: 'middle',
    });
    // T-Fix-02（P06）：右卡值去冗余——「 最高连击 」→「 · 」（缩进 202 卡宽；
    // 单源 `sprintSettleRows` 不动，绘制侧收窄；左卡与 '—' 占位不受影响）。
    const v = i === 1 ? (values[i + 1] ?? '').replace(' 最高连击 ', ' · ') : values[i + 1] ?? '';
    b.text(cl + cw / 2, cb + ch - frameLen(geo, 58), v, {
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

// #region clear-panel 过关面板与星光
// ─────────────────────────────────── S7 结算·过关面板（ux-spec §3.4）

/**
 * `[WXG-T-947]` 结算面板星形点列 scratch（5 角 × 2 = 10 点）。
 * 用 `number[]` 保持 double 精度（`RenderModel.vertices` 是 Float64Array ⇒ 与旧写法逐字节同值）；
 * `builder.polygon` 建令当刻即拷贝（ADR-0024）⇒ 同一块可连续复用于 4 层 / 3 颗星。
 */
const CLEAR_STAR_POINTS: number[] = new Array(20).fill(0);
/** `[WXG-T-1291]` 结算星屑 4 角星点列 scratch（4 角 × 2 = 8 点；建令拷贝 ⇒ 可连续复用）。 */
const CLEAR_SPARK_POINTS: number[] = new Array(8).fill(0);
/** `[WXG-T-1291 · spec §3.5-6]` 普通关关卡总分 / 难度倍率副行 / 新纪录印章字体与文案。 */
/** 第三层级辅助提示字号（24px 温和弱化，largeText 时升至 30px）。 */
const CLEAR_HELPER_FONT = '24px sans-serif';
const CLEAR_HELPER_LARGE_FONT = '30px sans-serif';
/** `[WXG-T-1315]` 连击奖励总加时页脚行字号（22px，largeText 时 27px；落在 hint 行之下）。 */
const CLEAR_COMBO_BONUS_FONT = '22px sans-serif';
const CLEAR_COMBO_BONUS_LARGE_FONT = '27px sans-serif';
const CLEAR_NEW_BEST_FONT = 'bold 17px sans-serif';
const CLEAR_NEW_BEST_LABEL = '新纪录';
/** 新纪录切图内缎带区中心相对整图宽度的比例（左侧红章约占 36%，缎带 36%..100%）。 */
const CLEAR_NEW_BEST_RIBBON_CENTER_RATIO = 0.66;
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
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
/** 底三钮 id 序（与 `CLEAR_BTN_BUF` 槽位一一对应）。 */
const CLEAR_ROW_IDS = ['next', 'retry', 'menu'] as const;
/**
 * `[WXG-T-1222 后续 · §20-1 收口]` 两张特化钮写槽（回放 / 2× 领豆）：几何与可见门每帧刷进
 * kit 的 `extraButtons`，⛔ 页面侧不再直调 `drawDialogActionButton`（热路径零分配）。
 */
const CLEAR_EXTRA_BUF: DialogExtraButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.cell, x: 0, y: 0, w: 0, h: 0, visible: false },
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.label, x: 0, y: 0, w: 0, h: 0, visible: false },
];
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
  // 特化钮两枚：可见门与命中侧同门（无录像 / 无 2× 额度 ⇒ `visible=false` 整条不绘，
  // 隐藏时不拼文案 = 零分配）；坐标取 `clearPanelLayout` 的 buttons[3] / [4]（与热区同源）。
  const extra0 = CLEAR_EXTRA_BUF[0]!;
  extra0.visible = snap.clearReplayAvailable;
  if (extra0.visible) {
    const rr = _clearLayout.buttons[3]!.rect;
    extra0.label = clearPanelLabel('replay', snap.clearLastLevel, snap.mode);
    extra0.pressed = snap.pressedButton === 'replay';
    extra0.x = rr.xMin;
    extra0.y = rr.yMin;
    extra0.w = rr.xMax - rr.xMin;
    extra0.h = rr.yMax - rr.yMin;
  }
  const extra1 = CLEAR_EXTRA_BUF[1]!;
  extra1.visible = snap.clearDoubleAvailable;
  if (extra1.visible) {
    const bandBtn = _clearLayout.buttons[4]!.rect;
    extra1.pressed = snap.pressedButton === 'double-coins';
    // `[WXG-T-1247]` 统一广告标（spec §3.2-1）：`adIcon` 位图就绪 ⇒ 去 `▶ ` 兼容前缀 + 前置
    // `adIcon`（28px 设计档，kit 内经 `frameLen` 同比换算 K-186）；缺图腿保留 `'▶ 2× 领豆'`
    // 兼容既有单测。写槽每帧复位防跨帧残留（包 1 `skins-content` 判例同型）。
    const adReady = menuBitmapReady(DIALOG_CONTENT_TEXTURES.adIcon);
    extra1.label = adReady ? '2× 领豆' : clearPanelLabel('double-coins', snap.clearLastLevel, snap.mode);
    extra1.leadingIcon = adReady ? DIALOG_CONTENT_TEXTURES.adIcon : undefined;
    extra1.leadingIconSize = adReady ? 28 : undefined;
    // 视觉 56 高居中于 88 热区（spec §3.2-4）。
    extra1.x = bandBtn.xMin;
    extra1.y = bandBtn.yMin + (CLEAR_CONTENT_BAND.doubleHitH - CLEAR_CONTENT_BAND.doubleVisualH) / 2;
    extra1.w = CLEAR_CONTENT_BAND.doubleW;
    extra1.h = CLEAR_CONTENT_BAND.doubleVisualH;
  }
  drawDialogTemplate(
    builder,
    palette,
    clearDialogFrame(),
    {
      // [WXG-T-1189] 禅意完工态标题（Q3=A）；[WXG-T-1190] 每日通关态标题；普通/冲刺逐字不变。
      titleKey: snap.mode === 'zen' ? 'clearZen' : snap.mode === 'daily' ? 'clearDaily' : 'clear',
      title: snap.mode === 'zen' ? ZEN_CLEAR_PANEL_TITLE : snap.mode === 'daily' ? DAILY_CLEAR_PANEL_TITLE : CLEAR_PANEL_TITLE,
      // `[WXG-T-1247]`（spec §3.2-1）：9s 暗胡桃木聚光内容框开框；`clipContent: false` 保持
      //（不裁切回放钮与星级弹跳）。
      contentFrame: true,
      clipContent: false,
      modalState: snap.clearPanelModalState,
      progress: snap.clearPanelProgress,
      reduceMotion: snap.reduceMotion,
      buttons: CLEAR_BTN_BUF,
      extraButtons: CLEAR_EXTRA_BUF,
    },
    drawClearContentLeg,
  );
}

/**
 * 过关面板内容腿（模版回调）：星 / 禅意·每日·普通三档文案行 / 发豆 /
 * 临时回放钮（内容框右下角）/ `2×` 领豆胶囊（右齐 content）。全部坐标与字号经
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
  // 回放钮落内容框右下角时，提示行改在「内容框左缘 → 回放钮左缘 − 净距」区间居中，避免长提示被钮压住。
  const replayReserve = snap.clearReplayAvailable ? band.replayRightInset + band.replayW + band.replayHintGap : 0;
  const hintCx = replayReserve > 0 ? (layout.content.xMin + layout.content.xMax - replayReserve) / 2 : DESIGN_W / 2;
  // 星级：金星位图 76 直径档（逐颗入场 + 弹跳缩放）；缺图 ⇒ 程序化五角星（旧腿）。
  // `[WXG-T-1247]` 拱形三星（spec §3.2-1）：中星（`i === 1`）中心上抬 `archLift 10` 且尺寸
  // 微放大 `×archScale 1.08`（y-up ⇒ 上抬 = +y），左右两星保持基准高度与尺寸。
  const hasStar = menuBitmapReady(MENU_TEXTURES.clearStar);
  const starR = (band.starSize / 2) * 0.92;
  // `[WXG-T-1291 · spec §3.5-6]` 最新落地星的弹跳进度（与 `ResultPanelClock.popScale` 同式：
  // 第 i 颗在 `i × CLEAR_STAR_STEP_MS` 入场，`CLEAR_STAR_STEP_MS` 内 0→1）。
  const latestStar = snap.clearStarsShown - 1;
  const starPopProgress =
    latestStar >= 0 && snap.clearPanelAgeMs > 0
      ? (snap.clearPanelAgeMs - latestStar * CLEAR_STAR_STEP_MS) / CLEAR_STAR_STEP_MS
      : 0;
  for (let i = 0; i < snap.clearStarsShown; i++) {
    const scale =
      i === snap.clearStarsShown - 1 && !snap.reduceMotion ? snap.clearStarPopScale : 1;
    if (scale <= 0) continue;
    const arch = i === 1 ? band.archScale : 1;
    const cx = layout.starX[i]!;
    const cy = layout.starsY + (i === 1 ? band.archLift : 0);
    if (i === latestStar && starPopProgress > 0 && starPopProgress < 1 && !snap.reduceMotion) {
      drawClearStarSparks(b, geo, cx, cy, band.starSize, starPopProgress);
    }
    if (hasStar) {
      const w = band.starSize * arch * scale;
      const h = w * (99 / 96);
      b.blit(MENU_TEXTURES.clearStar, frameX(geo, cx - w / 2), frameY(geo, cy - h / 2), frameLen(geo, w), frameLen(geo, h));
      continue;
    }
    const r = starR * arch * scale;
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
  // `[WXG-T-1247]`（spec §3.2-1）：9s 暗胡桃木聚光框内统一高对比 —— 主行（作品名 / 用时）
  // 奶油白 `WOOD_CONTENT_TEXT`、副行（无压完工 / 品质分 / 差距提示）暖金 `GOLD_ACCENT`，
  // 深投影单源 `TEXT_SHADOW_DARK`（⛔ `palette.clearTextInk` / 裸 shadowInk 投影退场）。
  const critLevel = snap.finishLevels[snap.levelIndex];
  // `[WXG-T-1189 · TODO-MT-03]` 禅意完工态（Q3=A）：星循环与 `+N 豆` 随 `clearStarsShown=0`、
  // `clearCoins=0` 天然退场；此处只把「用时/差距提示」换成作品名 + 无压完工副文。
  if (snap.mode === 'zen') {
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.starsY), critLevel ? critLevel.name : snap.levelName, {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), '无压烫熨完工', {
      fill: GOLD_ACCENT,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (snap.mode === 'daily' && critLevel) {
    // `[WXG-T-1190 · TODO-MT-04]` 每日结算（Q1=A）：用时 + 品质分（`score` 槽复用投影，
    // 用户 2026-12-06 裁定零新增快照字段）；⛔ 「再快N秒」差距提示（非主线评价）。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), `用时${formatDurationCn(Math.floor(elapsedRaw))}`, {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, UI_FONT.clearTime),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
    });
    b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), `品质分 ${snap.score}`, {
      fill: GOLD_ACCENT,
      font: frameFont(geo, bodyFont(snap.largeText, 'sub')),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (critLevel) {
    // 第一焦点（核心评价）：未达 3★ 以「用时 1分12秒」为主；已达 3★（普通关且有分）以「得分 14,949」为主 + 右侧「新纪录」印章。
    const elapsedRaw = Math.max(0, snap.clearElapsed);
    const elapsed = Math.floor(elapsedRaw);
    const showScorePrimary = snap.mode === 'normal' && snap.clearStars >= 3 && snap.clearScore > 0;
    if (showScorePrimary) {
      const rolledScore = rollDisplayInt(snap.clearScore, snap.clearPanelAgeMs, CLEAR_ROLL_MS, snap.reduceMotion);
      const scoreCx = snap.clearIsNewBest
        ? layout.content.xMin + (layout.newBestBadge.xMin - layout.content.xMin) / 2
        : DESIGN_W / 2;
      b.text(frameX(geo, scoreCx), frameY(geo, layout.timeY), `得分 ${formatScore(rolledScore)}`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.clearTime),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
      });
      if (snap.clearIsNewBest) {
        const badge = layout.newBestBadge;
        const bx = frameX(geo, badge.xMin);
        const by = frameY(geo, badge.yMin);
        const bw = frameLen(geo, badge.xMax - badge.xMin);
        const bh = frameLen(geo, badge.yMax - badge.yMin);
        if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.newBestBadge)) {
          b.blit(DIALOG_CONTENT_TEXTURES.newBestBadge, bx, by, bw, bh);
          b.text(bx + bw * CLEAR_NEW_BEST_RIBBON_CENTER_RATIO, by + bh / 2, CLEAR_NEW_BEST_LABEL, {
            fill: WOOD_CONTROL_INK.walnutInset,
            font: frameFont(geo, CLEAR_NEW_BEST_FONT),
            align: 'center',
            baseline: 'middle',
          });
        } else {
          b.rect(bx, by, bw, bh, { fill: AMBER_TAB_TOP, radius: bh / 2 });
          b.rect(bx, by, bw, bh, {
            stroke: GOLD_ACCENT,
            lineWidth: frameLen(geo, 2),
            radius: bh / 2,
          });
          b.text(bx + bw / 2, by + bh / 2, CLEAR_NEW_BEST_LABEL, {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, CLEAR_NEW_BEST_FONT),
            align: 'center',
            baseline: 'middle',
          });
        }
      }
    } else {
      b.text(frameX(geo, DESIGN_W / 2), frameY(geo, layout.timeY), `用时${formatDurationCn(elapsed)}`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.clearTime),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 2) },
      });
    }
    // 第三层级（弱化辅助行）：暖奶油副色 WARM_CREAM_SUB + 24px（大字号 30px）。
    const helperFont = frameFont(geo, snap.largeText ? CLEAR_HELPER_LARGE_FONT : CLEAR_HELPER_FONT);
    // `[WXG-T-1360 · T-Fix-03]` `hintY` 单槽互斥：学徒解锁/毕业行优先，跳过普通差距/连击辅助行，
    // 保证同帧 `hintY` 至多 1 条文本命令（`progressiveUnlock: false` 时该串恒空 ⇒ 零改动）。
    if (snap.clearApprenticeUnlockLine !== '') {
      b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), snap.clearApprenticeUnlockLine, {
        fill: GOLD_ACCENT,
        font: helperFont,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
      });
    } else if (snap.calmMode) {
      b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), CALM_SETTLE_HINT, {
        fill: WARM_CREAM_SUB,
        font: helperFont,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
      });
    } else if (snap.clearArtisanOrderTitle !== '') {
      b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), clearArtisanOrderLabel(snap.clearArtisanOrderTitle, snap.clearArtisanOrderFirst), {
        fill: WARM_CREAM_SUB,
        font: helperFont,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
      });
    } else if (!snap.revived && snap.clearStars < 3) {
      const nextTier = snap.clearStars + 1;
      const need = tierSecondsFor(critLevel.time, nextTier, critLevel.starTierK);
      const gap = Math.max(0, Math.ceil(elapsedRaw - need));
      if (gap > 0) {
        b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), `再快${formatDurationCn(gap)}可得${nextTier}★`, {
          fill: WARM_CREAM_SUB,
          font: helperFont,
          align: 'center',
          baseline: 'middle',
          shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
        });
      } else {
        const comboText = clearComboLabel(snap.clearMaxCombo);
        if (comboText !== '') {
          b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), comboText, {
            fill: WARM_CREAM_SUB,
            font: helperFont,
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
          });
        }
      }
    } else {
      const comboText = clearComboLabel(snap.clearMaxCombo);
      if (comboText !== '') {
        b.text(frameX(geo, hintCx), frameY(geo, layout.hintY), comboText, {
          fill: WARM_CREAM_SUB,
          font: helperFont,
          align: 'center',
          baseline: 'middle',
          shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
        });
      }
    }
  }

  // `[WXG-T-1315]` 连击奖励总加时页脚行：仅实际到账 > 0 时绘制（默认值 0 ⇒ 零命令，金样零漂移）；
  // 居中口径同提示行（回放钮可见时落在左侧安全区，不压回放钮）。
  const comboBonusText = clearComboBonusLabel(snap.clearComboBonusSec);
  if (comboBonusText !== '') {
    b.text(frameX(geo, hintCx), frameY(geo, layout.comboBonusY), comboBonusText, {
      fill: GOLD_ACCENT,
      font: frameFont(geo, snap.largeText ? CLEAR_COMBO_BONUS_LARGE_FONT : CLEAR_COMBO_BONUS_FONT),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  } else if (snap.clearNextTeaserLine !== '') {
    // `[WXG-T-1360 · T-Fix-03]` `comboBonusY` 单槽互斥：连击加时优先，空槽才画下关预告。
    b.text(frameX(geo, hintCx), frameY(geo, layout.comboBonusY), snap.clearNextTeaserLine, {
      fill: WARM_CREAM_SUB,
      font: frameFont(geo, snap.largeText ? CLEAR_COMBO_BONUS_LARGE_FONT : CLEAR_COMBO_BONUS_FONT),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) },
    });
  }

  // 发豆（原因句不再占版面；封顶时降到主文奶油白，仍可读）。
  // `[WXG-T-1190]` 每日首通行按发豆额反推里程碑原因（`clearCoins.reason` 派生，零快照字段）。
  // `[WXG-T-1247]`（spec §3.2-1）奖励行金豆币锚点（K-253 双腿）：`clearBeadCoin` 位图 36²
  // blit / 缺图腿程序化暖金双环小圆豆币；「币 + 缝 + 文本」图文组在 `rewardCx` 水平居中
  //（命令级无测宽 ⇒ 复用包 1 `estimateLabelWidth` 零分配估宽）；`2×` 钮可见时仍整体左移避让
  // 右侧胶囊（spec §3.2-4：content.x + (content.w − 176)/2）。主文 `goldAccent` 金锚。
  // `[WXG-T-1291 · spec §3.5-6]` 发豆数字同走 `rollDisplayInt`（360ms 滚动，reduceMotion 直出终值）。
  const dailyReason =
    snap.mode === 'daily' && snap.clearCoins > 0 ? dailyClearReasonText(snap.clearCoins) : '';
  if (snap.clearCoins > 0) {
    const cw = layout.content.xMax - layout.content.xMin;
    const rewardCx = snap.clearDoubleAvailable
      ? layout.content.xMin + (cw - band.doubleW) / 2
      : DESIGN_W / 2;
    const rolledCoins = rollDisplayInt(snap.clearCoins, snap.clearPanelAgeMs, CLEAR_ROLL_MS, snap.reduceMotion);
    const rewardText = dailyReason === '' ? `+${rolledCoins} 豆` : `+${rolledCoins} 豆 · ${dailyReason}`;
    const rewardFont = frameFont(geo, UI_FONT.clearReward);
    const textW = estimateLabelWidth(rewardText, rewardFont);
    const coinW = frameLen(geo, band.coinSize);
    const coinGapF = frameLen(geo, band.coinGap);
    const rewardCxF = frameX(geo, rewardCx);
    const rewardCyF = frameY(geo, layout.rewardY);
    const groupW = coinW + coinGapF + textW;
    const coinCxF = rewardCxF - groupW / 2 + coinW / 2;
    const textCxF = rewardCxF - groupW / 2 + coinW + coinGapF + textW / 2;
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.clearBeadCoin)) {
      b.blit(DIALOG_CONTENT_TEXTURES.clearBeadCoin, coinCxF - coinW / 2, rewardCyF - coinW / 2, coinW, coinW);
    } else {
      b.circle(coinCxF, rewardCyF, frameLen(geo, band.coinFallbackR), {
        stroke: GOLD_ACCENT,
        lineWidth: frameLen(geo, 2),
      });
      b.circle(coinCxF, rewardCyF, frameLen(geo, band.coinFallbackInnerR), { fill: AMBER_TAB_TOP });
    }
    b.text(textCxF, rewardCyF, rewardText, {
      fill: snap.clearCoinsCapped ? WOOD_CONTENT_TEXT : GOLD_ACCENT,
      font: rewardFont,
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 2), offsetY: frameLen(geo, -3), blur: frameLen(geo, 3) },
    });
  }

  // `[WXG-T-1360]` 渐进结算快捷钮（内容带底部净空左侧两枚；未开启零命令）。
  if (snap.clearSkinsShortcutVisible && layout.skinsShortcutRect !== undefined) {
    drawClearShortcutButton(b, geo, layout.skinsShortcutRect, '去装扮', snap.pressedButton === 'open-skins-shortcut');
  }
  if (snap.clearPostcardShareVisible && layout.postcardShareRect !== undefined) {
    drawClearShortcutButton(b, geo, layout.postcardShareRect, '寄明信片', snap.pressedButton === 'share-postcard');
  }

  // 特化钮（回放 / 2× 领豆）已于 `[WXG-T-1222 后续 · §20-1 收口]` 改由 kit 的
  // `drawDialogTemplate({ extraButtons })` 绘制（时序不变 = 内容腿之后、底钮行之前）。
}

/** `[WXG-T-1360]` 结算快捷钮木牌胶囊（与 `drawClearContent` 同域；纯绘制、零分配）。 */
function drawClearShortcutButton(
  b: RenderModelBuilder,
  geo: ModalFrameGeometry,
  rect: { readonly xMin: number; readonly yMin: number; readonly xMax: number; readonly yMax: number },
  label: string,
  pressed: boolean,
): void {
  const dy = pressed ? -3 : 0;
  const x = frameX(geo, rect.xMin);
  const y = frameY(geo, rect.yMin + dy);
  const w = frameLen(geo, rect.xMax - rect.xMin);
  const h = frameLen(geo, rect.yMax - rect.yMin);
  const r = h / 2;
  b.rect(x, y, w, h, { fill: AMBER_TAB_TOP, radius: r });
  b.rect(x, y, w, h, { stroke: GOLD_ACCENT, lineWidth: frameLen(geo, 2), radius: r });
  b.text(x + w / 2, y + h / 2, label, {
    fill: WOOD_CONTENT_TEXT,
    font: frameFont(geo, UI_FONT.cell),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -1), blur: frameLen(geo, 1) },
  });
}

/**
 * `[WXG-T-1291 · spec §3.5-6]` 最新落地星的 6 枚放射暖金星屑（仅在星弹跳进度
 * `(0,1)` 且非 `reduceMotion` 时调用；黄金角派生确定性布局，零 RNG、零分配）。
 */
function drawClearStarSparks(
  b: RenderModelBuilder,
  geo: ModalFrameGeometry,
  cx: number,
  cy: number,
  starSize: number,
  progress: number,
): void {
  const alpha = (1 - progress) * 0.95;
  if (alpha <= 0) return;
  const dist = starSize * (0.48 + 0.34 * progress);
  const sparkR = starSize * 0.11 * (1 - 0.5 * progress);
  for (let k = 0; k < CLEAR_STAR_SPARK_COUNT; k++) {
    const ang = (k * Math.PI * 2) / CLEAR_STAR_SPARK_COUNT + 0.35;
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    starPointsInto(CLEAR_SPARK_POINTS, frameX(geo, sx), frameY(geo, sy), frameLen(geo, sparkR), 4, (ang * 180) / Math.PI);
    b.polygon(CLEAR_SPARK_POINTS, { fill: withAlpha(STAR_GOLD, alpha) });
  }
}
// #endregion

// #region confetti 结算彩带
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
// #endregion

// #region finish-screen 通关画面
// ──────────────────────────────────────────── S7 finish screen (ux-spec §3.6)

/** 通关底双钮复用写槽（与命中同源 `dlg.buttons[0..1]`：主钮 = 门票档 `next-arc|menu` / 次 = share）。
 * `T-Fix-01`（spec §3.1 行 7）：share「炫耀一下」= 木面确认族 ⇒ variant `confirm`（金面）。 */
const FINISH_BTN_BUF: MutableDialogButtonSpec[] = [
  { label: '', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];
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
  const layout = finishPanelLayout(levelCount, snap.finishFirstLevel, snap.finishNextArcOpen);
  // `[WXG-T-1321]` 主钮 id 随门票档（`layout.buttons` 单源）—— 绘制与命中同参（§20-4）。
  for (let i = 0; i < FINISH_BTN_BUF.length && i < layout.buttons.length; i += 1) {
    const id = layout.buttons[i]!.id;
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
    computeDialogLayout('tall', 2, true),
    {
      // 标题按范围分档（`[WXG-T-923]`）：全部开放内容通关 =「全部通关」；其余章末 =「本章通关」。
      titleKey: snap.finishAllClear ? 'finishAll' : 'finishChapter',
      title: snap.finishAllClear ? FINISH_PANEL_TITLE : FINISH_PANEL_TITLE_CHAPTER,
      closePressed: snap.pressedButton === 'close',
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

/** 通关面板内容腿（模版回调，全 `frame*` 换算）：荣誉月桂环带 / 环心总星行 / 交替暖胡桃木总览 / 暗木作品陈列架。 */
function drawFinishContent(
  b: RenderModelBuilder,
  snap: BeadsSnapshot,
  _palette: BeadsPalette,
  layout: ReturnType<typeof finishPanelLayout>,
  levelCount: number,
  geo: ModalFrameGeometry,
): void {
  const band = FINISH_CONTENT_BAND;
  const content = computeDialogLayout('tall', 2, true).content;
  const top = content.y + content.h;
  const cx = frameX(geo, content.x + content.w / 2);

  // 顶部荣誉金月桂环带（spec §3.2-3；撤原 3 段庆祝色杠；K-253 双腿）：
  // 位图腿 blit `240×146`（`finishLaurel`）；缺图腿程序化暖金荣誉椭圆环标
  //（`goldAccent` 外环 + `amberTabTop` 内盘，几何 = `FINISH_CONTENT_BAND.laurelFallback*`）。
  const laurelCyF = frameY(geo, top - band.laurelCenterFromTop);
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.finishLaurel)) {
    b.blit(
      DIALOG_CONTENT_TEXTURES.finishLaurel,
      cx - frameLen(geo, band.laurelW) / 2,
      laurelCyF - frameLen(geo, band.laurelH) / 2,
      frameLen(geo, band.laurelW),
      frameLen(geo, band.laurelH),
    );
  } else {
    b.circle(cx, laurelCyF, frameLen(geo, band.laurelFallbackR), {
      stroke: GOLD_ACCENT,
      lineWidth: frameLen(geo, 3),
    });
    b.circle(cx, laurelCyF, frameLen(geo, band.laurelFallbackInnerR), {
      fill: LAUREL_INNER_FILL,
    });
  }

  // 环心总星行（`goldAccent` 粗体 + 深投影；`[WXG-T-1320]` 紧凑式 `共N/M★` + 20 档，免压稻穗纹）
  // + 环带下轻字「本章荣耀总览」（`[WXG-T-1323]` 收敛柔和：`finishLaurelSub` 19/500 + `FINISH_SUB_INK`
  // 奶油 80%；措辞与位置 156 不动）。
  const total = snap.finishStars.reduce((a, c) => a + c, 0);
  b.text(cx, laurelCyF, finishTotalStarsText(total, levelCount * FINISH_MAX_STARS_PER_LEVEL), {
    fill: GOLD_ACCENT,
    font: frameFont(geo, UI_FONT.finishRing),
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
  });
  b.text(cx, frameY(geo, top - band.laurelSubFromTop), '本章荣耀总览', {
    fill: FINISH_SUB_INK,
    font: frameFont(geo, UI_FONT.finishLaurelSub),
    align: 'center',
    baseline: 'middle',
  });

  // 星级总览：深浅交替暖胡桃木圆角条（奇数行 `walnutInset` / 偶数行 `walnutRowAlt`，
  // `walnutInsetBorder` 1px 描边 radius 10 —— 彻底消除原白纸 `palette.panel` 行底！）；
  // `[WXG-T-1320]` 行三区：小关名（`BeadsLevelRaw.name`，空名回退「第 n 关」，`levelCellName` 档）
  // + 得星 + 得分列（`N 分` / 无记录 `—`，`finishRowScore` 档右对齐）。
  // 逐关入场（`finishRowsShown`）与弹跳缩放 100% 保留；D1 减弱动效 → 静态高亮。
  const rowLeft = content.x + (content.w - band.rowW) / 2;
  for (let i = 0; i < snap.finishRowsShown && i < layout.rows.length; i++) {
    const row = layout.rows[i]!;
    const scale = i === snap.finishRowsShown - 1 && !snap.reduceMotion ? snap.finishRowPopScale : 1;
    if (scale <= 0) continue;
    b.rect(frameX(geo, rowLeft), frameY(geo, row.y - band.rowH / 2), frameLen(geo, band.rowW), frameLen(geo, band.rowH), {
      fill: i % 2 === 0 ? WALNUT_INSET : WALNUT_ROW_ALT,
      stroke: WALNUT_INSET_BORDER,
      lineWidth: frameLen(geo, 1),
      radius: frameLen(geo, 10),
    });
    const levelName = snap.finishLevels[row.level - 1]?.name || `第 ${row.level} 关`;
    b.text(frameX(geo, row.labelX), frameY(geo, row.y), levelName, {
      fill: WOOD_CONTENT_TEXT,
      font: frameFont(geo, UI_FONT.levelCellName),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    const stars = snap.finishStars[i] ?? 0;
    const r = (FINISH_STAR_SIZE / 2) * 0.92 * scale;
    for (let k = 0; k < 3; k++) {
      b.polygon(starPoints(frameX(geo, row.starX[k]!), frameY(geo, row.y), frameLen(geo, r), 5, 90), {
        fill: k < stars ? STAR_GOLD : UNEARNED_STAR_FILL,
      });
    }
    const score = snap.finishScores[i] ?? 0;
    b.text(frameX(geo, row.scoreX), frameY(geo, row.y), score > 0 ? `${score} 分` : '—', {
      fill: WARM_CREAM_SUB,
      font: frameFont(geo, UI_FONT.finishRowScore),
      align: 'right',
      baseline: 'middle',
    });
  }

  // 底部 9 小关缩略图陈列架已取消（2026-12-11 用户裁定，同步 Figma P07 · 704:438）。
}
// #endregion


// #region banners 相位横幅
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
// #endregion
