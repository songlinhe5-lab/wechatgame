/**
 * Beads view-model — 冲刺结算面板（`#region sprint-settle`）。
 *
 * Wave C3-R2 · `WXG-T-1395` pure-refactor：从 `view-model.ts` 原样迁入，
 * 行为、几何、渲染命令流零变化。
 * 依赖红线：⛔ 不反向引用宿主 view-model；⛔ 不引用 dialog shell；
 * ⛔ 零裸 hex（暖木色经 `WOOD_CONTROL_INK` 取）；⛔ 不与同级子模块互引。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import type { BeadsSnapshot } from '../../game/state.js';
import {
  SPRINT_SETTLE_NEW_BEST,
  SPRINT_SETTLE_SCORE_LABEL,
  SPRINT_SETTLE_TITLE,
  sprintSettleLabel,
  sprintSettleLayout,
  sprintSettleRows,
} from '../../systems/sprint-settle.js';
import type { BeadsPalette } from '../palette.js';
import {
  computeDialogLayout,
  drawDialogTemplate,
  type DialogBox,
  type MutableDialogButtonSpec,
} from '../dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../modal-frame.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from '../wood-controls.js';
import { WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { menuBitmapReady } from '../meta-widgets.js';
import { UI_FONT, bodyFont } from '../ui-theme.js';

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
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const AMBER_TAB_TOP = WOOD_CONTROL_INK.amberTabTop;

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

export function drawSprintSettle(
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
