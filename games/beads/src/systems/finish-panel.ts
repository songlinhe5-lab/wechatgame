/**
 * FinishPanel — 通关画面（S7 / `FINISH`）的**逻辑**：逐关入场节奏、星级总览布局与按钮
 * 几何 / 命中。开合时钟走四个结算弹窗共享的骨架（UI-33 ⇒ `result-panel.ts`）。
 *
 * 与其他系统同纪律：本模块**绝不触碰玩法状态**（不写网格 / 托盘 / 倒计时 / 存档）。星级
 * 数据由 `BeadsGame` 持有（`_starsByLevel` = 每关历史最好），本模块只做几何与呈现时序。
 *
 * `[WXG-T-1222]` 包 3：版面切模版 `tall` 3 钮（581×1044 木牌，隐叉，`clipContent`）——
 * 版面细则见 {@link finishPanelLayout} 与 spec `beads-dialog-template-play §3.2-6`。
 *
 * 冻结来源
 *  - 画面：`ux/ux-spec.md` §3.6「全屏庆祝 + 星级总览（8 关星数和）+「重玩第 1 关」
 *    +「回主菜单」副钮（v1.18 直派，go-menu 同语义）」；
 *  - 状态：`gdd/core-loop.md` §4 状态表 `FINISH | 通关画面（8 关全清） | 最后关 LEVEL_CLEAR
 *    确认 | 重玩第 1 关 → PLAYING`；判据 `core-loop §8-8`「第 8 关通过 → 进 FINISH；
 *    FINISH 可重玩第 1 关」；
 *  - 输入：`gdd/input-control.md` §2.3「LEVEL_CLEAR / GAME_OVER / FINISH：**仅**结算 / 失败
 *    面板按钮」⇒ 面板外点击零响应；`ux-spec §4` 矩阵行 `FINISH | 去冲刺* / 重玩第 1 关
 *    | 玩法·冲刺 / 玩法·L1`；
 *  - 副钮：`gdd/pause-settings.md` §2「去冲刺 = **副按钮**样式，不抢主钮」+ `ux-spec §8` U1
 *    （冲刺入口三处：结算过关页 / 通关画面 / 暂停面板）；
 *  - 动画：入 200ms / 出 150ms（与 S9 暂停面板、S7 结算面板同口径）。
 *
 * ⚠️ 三处**派生项**（GDD / UX 无明文，已登记台账）
 *  1. §3.6 只有一句画面描述、**未给几何** ⇒ 布局（标题位 / 8 行竖列 / 星尺寸）沿用结算
 *     面板的常量族与设计空间约定；
 *  2. `ux-spec §5`「逐颗 150ms」是**结算行 3 颗**的时序；总览最多 8×3 = 24 颗、逐颗要
 *     3.6s ✗ ⇒ 改为**逐关** 150ms（8 关 = 1.2s），同一关的 3 颗同时入场；
 *  3. 星级总览取值 = **每关历史最好**（重玩取 max）；该表**随存档跨重启保持**
 *     （S8 GDD §2.2 的 `stars`，WXG-T-071 落码 —— 此前为局内累计，冷启动丢失）。
 */

import { STAR_MAX } from '../config/tuning/gameplay-scoring.js';
import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';
import { FINISH_CONTENT_BAND, FINISH_LEVEL_STEP_MS, FINISH_SHELF, FINISH_STAR_GAP, FINISH_STAR_SIZE } from '../config/tuning/menu-clear.js';

import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import { rectContains, type PanelRect } from './pause-panel.js';
import { ResultPanelClock } from './result-panel.js';
import type { ModalPhase } from '@wxgame/framework';

/** 通关画面能请求的动作（动作由 `BeadsGame` 执行；分享属平台层，见 `beads-shell`）。
 *  `[WXG-T-1321]` 新增 `'next-arc'`（主钮门票分流的达成档，ux-spec §3.6 方案甲）；
 *  `'replay'` / `'sprint'` 保留类型完备（现役双钮版面不再产出）。 */
export type FinishPanelAction = 'replay' | 'sprint' | 'menu' | 'share' | 'close' | 'next-arc';

export interface FinishButton {
  readonly id: FinishPanelAction;
  readonly rect: PanelRect;
}

/** 星级总览的一行：小关名 + 3 颗星（行内居中）+ 得分（右对齐）三区（`[WXG-T-1320]`）。 */
export interface FinishRow {
  /** 1-based 关卡号（行名取 `BeadsLevelRaw.name`，空名回退「第 n 关」）。 */
  readonly level: number;
  /** 行中心 y。 */
  readonly y: number;
  /** 小关名标签的**中心** x（视图按 center 基线绘制，与按钮文案同口径）。 */
  readonly labelX: number;
  /** 3 颗星的中心 x（索引 0 = 最左；整簇居行中心）。 */
  readonly starX: readonly number[];
  /** 得分列右缘 x（视图按 right 基线绘制，右内缩 16）。 */
  readonly scoreX: number;
}

export interface FinishPanelLayout {
  /** `[WXG-T-1222]` 包 3：模版 tall 底板（581×1044，居中 + `dialogShiftY()`）。 */
  readonly panel: PanelRect;
  /** 庆祝标题中心 y（模版 `titleCenter`；绘制归 `drawDialogTemplate`）。 */
  readonly titleY: number;
  /** 「共 N / M ★」总星数中心 y（content 顶下 34）。 */
  readonly totalY: number;
  /** 星级总览各行（按关卡序；`levelCount > 9` 仍全产，视图 `clipContent` 裁切）。 */
  readonly rows: readonly FinishRow[];
  /** 三个按钮，视觉优先级序（主钮「重玩第 1 关」在前）。 */
  readonly buttons: readonly FinishButton[];
  /** 右上叉热区（命中返 `'close'`，退回过关弹窗）。 */
  readonly closeRect: PanelRect;
  /**
   * 作品陈列条（EP12-S7）：底板 + 逐关一格（与 `rows` 同序）。**纯展示、零热区**——
   * 不进 `buttons`，`hitFinishPanel` 永不命中它。
   *
   * ⚠ `[P2 追认 2026-12-11 用户裁]`：底部 9 小关陈列架**绘制已取消**（af34e579，与 Figma P07
   * 对齐）⇒ 本字段与 `FINISH_CONTENT_BAND.shelf*` **留作向后兼容**，现仅回归探针消费
   * （`dialog-content-play.test.ts` 断言「不再绘制」）——⛔ 不按死码清理删除。
   */
  readonly shelf: { readonly plate: PanelRect; readonly cells: readonly PanelRect[] };
}

/** 庆祝标题（`ux-spec §3.6` 全屏庆祝；文案为派生项）。 */
export const FINISH_PANEL_TITLE = '全部通关';
/**
 * `[WXG-T-923]` 章末（非全部内容）标题（用户 2026-11-12 裁「按范围分档」）：
 * 章 1 boss ⇒「本章通关」+ 本章行；章 2 boss（末关）⇒ {@link FINISH_PANEL_TITLE} + 全部行。
 */
export const FINISH_PANEL_TITLE_CHAPTER = '本章通关';
/** 每关满星数 —— 与存档 `stars` 的钳制上界同一常量（`tuning.ts §3.7` 的 `STAR_MAX`）。 */
export const FINISH_MAX_STARS_PER_LEVEL = STAR_MAX;

/**
 * `[WXG-T-1320]` 环心总星数**紧凑式**单源格式化器（用户 2026-12-16 令「共XX/XX星太宽，
 * 压到稻穗图案了」）：旧 `共 N / M ★` 38 粗体必越内盘净空 ⇒ 去两侧空格改 `共N/M★`
 * 并降 20 档。视图与单测共用本函数（⛔ 第二处模板字面）。
 */
export function finishTotalStarsText(total: number, max: number): string {
  return `共${total}/${max}★`;
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

/** `DialogBox`（y-up 下缘锚）→ `PanelRect`。 */
function boxToRect(b: DialogBox): PanelRect {
  return { xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h };
}

let _cache: { levelCount: number; firstLevel: number; nextArcOpen: boolean; layout: FinishPanelLayout } | null = null;
let _cacheH = -1;

/**
 * 静态几何，按（关数, 首行关号, 主钮门票档, 逐机高）缓存一份（布局运行时不变 ⇒ 不逐帧分配）。
 * `[WXG-T-923]` `firstLevel` = 总览首行**关号**（章末 = 本章首关；全部通关 = 1）。
 * `[WXG-T-1321]` `nextArcOpen` = 下一章门票是否已开（真源 = `BeadsGame` 进 FINISH 时的
 * `canAdvanceAcrossArc` 同一闸门，ADR-0034 S-4）⇒ 只切**主钮 id**（`'next-arc'` / `'menu'`），
 * 几何逐字节不变（`ux-spec §3.6` 方案甲：底双钮固定几何）。
 * `[WXG-T-1222]` 包 3（spec §3.2-6）：布局单源切 `computeDialogLayout('tall', 2, true)` ——
 * `panel` = 模版底板；双钮直取 `dlg.buttons[0..1].hit`；总星行 / 总览行 / 陈列条
 * 紧凑锚定 `509×694` 内容带（`FINISH_CONTENT_BAND`）。
 */
export function finishPanelLayout(levelCount: number, firstLevel = 1, nextArcOpen = false): FinishPanelLayout {
  const h = liveDesignHeight();
  if (
    _cache
    && _cache.levelCount === levelCount
    && _cache.firstLevel === firstLevel
    && _cache.nextArcOpen === nextArcOpen
    && _cacheH === h
  ) {
    return _cache.layout;
  }
  _cache = { levelCount, firstLevel, nextArcOpen, layout: build(levelCount, firstLevel, nextArcOpen) };
  _cacheH = h;
  return _cache.layout;
}

function build(levelCount: number, firstLevel: number, nextArcOpen: boolean): FinishPanelLayout {
  const band = FINISH_CONTENT_BAND;
  const dlg = computeDialogLayout('tall', 2, true);
  const content = dlg.content;
  const top = content.y + content.h;
  const titleY = dlg.titleCenter.cy;
  const totalY = top - band.totalFromTop;
  const left = content.x + (content.w - band.rowW) / 2;
  const right = left + band.rowW;
  const starsW = FINISH_STAR_SIZE * 3 + FINISH_STAR_GAP * 2;
  // `[WXG-T-1320]` 行三区改版：星簇**居行中心**（旧右齐簇退役）；小关名列左锚 center @ left+110；
  // 得分列右对齐右缘内缩 16。纯展示几何（hitFinishPanel 只吃按钮 / 叉，行零热区）。
  const firstStar = (left + right) / 2 - starsW / 2 + FINISH_STAR_SIZE / 2;

  // 末行下缘钉 `top − 486`（y-up），向前按 pitch = 48 逐行上排；`levelCount > 9` 仍全产
  //（视图 `clipContent: true` 裁切于内容区，几何仍在按钮之上，spec §3.2-6）。
  const rows: FinishRow[] = [];
  for (let i = 0; i < levelCount; i++) {
    rows.push({
      level: firstLevel + i,
      y: top - band.rowsBottomFromTop + band.rowH / 2 + (levelCount - 1 - i) * band.rowPitch,
      labelX: left + 110,
      starX: [0, 1, 2].map((k) => firstStar + k * (FINISH_STAR_SIZE + FINISH_STAR_GAP)),
      scoreX: right - 16,
    });
  }

  // `[WXG-T-1321]` 主钮按门票分流（ux-spec §3.6 方案甲）：下一章已开 ⇒「进入下一章」直达；
  // 门票未开 / 无下一章（全部通关）⇒「去选关」（补星引导在选关页「下关差 X★」）。副钮恒「炫耀一下」。
  const primaryId: FinishPanelAction = nextArcOpen ? 'next-arc' : 'menu';
  // 方案 A：叠加在过关弹窗之上，底双钮 主(next-arc|menu) / share + 右上叉（叉 → 退回过关弹窗）。
  const buttons: FinishButton[] = [
    { id: primaryId, rect: boxToRect(dlg.buttons[0]!.hit) },
    { id: 'share', rect: boxToRect(dlg.buttons[1]!.hit) },
  ];
  return {
    panel: boxToRect(dlg.plate),
    titleY,
    totalY,
    rows,
    buttons,
    closeRect: boxToRect(dlg.closeHit!),
    shelf: buildShelf(levelCount, rows, content),
  };
}

/**
 * 陈列条（spec §3.2-6）：夹在 `min(末行下缘, content 底上 188)` 与 `content 底上 8` 之间、
 * 水平居中；格边取宽/高两向可容纳的较小值（上限 `FINISH_SHELF.cellMax`，零溢出——
 * 底板宽以 `min(FINISH_SHELF.w, content.w)` 封顶）。
 *
 * ⚠ 向后兼容腿（P2 追认 2026-12-11）：绘制侧已撤（view-model.ts 不消费本返回值），
 * 仅为回归探针与几何兼容保留。
 */
function buildShelf(
  levelCount: number,
  rows: readonly FinishRow[],
  content: DialogBox,
): FinishPanelLayout['shelf'] {
  const S = FINISH_SHELF;
  const band = FINISH_CONTENT_BAND;
  const rowsBottom = rows.length > 0
    ? rows[rows.length - 1]!.y - band.rowH / 2
    : content.y + band.shelfTopCapFromBottom;
  const top = Math.min(rowsBottom, content.y + band.shelfTopCapFromBottom);
  const bottom = content.y + band.shelfBottomFromBottom;
  const n = Math.max(1, levelCount);
  const byW = (Math.min(S.w, content.w) - 2 * S.pad - (n - 1) * S.gap) / n;
  const byH = top - bottom - 2 * S.pad;
  const cell = Math.max(0, Math.floor(Math.min(S.cellMax, byW, byH)));
  const plateW = n * cell + (n - 1) * S.gap + 2 * S.pad;
  const plateH = cell + 2 * S.pad;
  const plateX = (DESIGN_W - plateW) / 2;
  const plateY = bottom + (top - bottom - plateH) / 2;
  const cells: PanelRect[] = [];
  for (let i = 0; i < levelCount; i++) {
    cells.push(rect(plateX + S.pad + i * (cell + S.gap), plateY + S.pad, cell, cell));
  }
  return { plate: rect(plateX, plateY, plateW, plateH), cells };
}

/**
 * 按钮文案（`ux-spec §4` 矩阵行；「回主菜单」= 暂停面板 go-menu 同语义）。
 * 与结算面板不同：**主钮是「重玩第 1 关」**（`core-loop §4` 把「重玩第 1 关 → PLAYING」
 * 定为本状态的推进出口之一），菜单钮按 v1.18 退为副钮，冲刺入口按 U1 保留分支。
 */
export function finishPanelLabel(id: FinishPanelAction): string {
  // `[WXG-T-1321]` 主钮按门票分流（ux-spec §3.6 方案甲）：达成档直达下一章首关；
  // 未达成 / 无下一章 ⇒ 去选关（补星引导由选关页木牌「下关差 X★」承接）。
  if (id === 'next-arc') return '进入下一章';
  if (id === 'close') return '关闭';
  if (id === 'sprint') return '▶ 去冲刺';
  if (id === 'share') return '炫耀一下';
  if (id === 'menu') return '去选关';
  return '重玩第 1 关';
}

/** 命中测试（按钮外的任何点击 → null ⇒ 调用方零响应，`input-control §2.3`）。
 *  `[WXG-T-1321]` `nextArcOpen` = 主钮门票档：与绘制同参才复用缓存（§20-4 命中与绘制同布局）。 */
export function hitFinishPanel(x: number, y: number, nextArcOpen = false): FinishPanelAction | null {
  // §20-4：命中与绘制同布局 —— 优先复用画笔刚建的缓存实例（主钮档一致才复用）；
  // 冷启无缓存 / 档位不同时按单行建一份，不让缓存来回顶。
  const layout = _cache && _cache.nextArcOpen === nextArcOpen
    ? _cache.layout
    : finishPanelLayout(1, 1, nextArcOpen);
  if (rectContains(layout.closeRect, x, y)) return 'close';
  for (const button of layout.buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  return null;
}

/**
 * 面板生命周期走共享骨架（UI-33）：入 200ms / 出 150ms、入场即可点、退场零响应；
 * 逐关入场（`FINISH_LEVEL_STEP_MS`，派生口径见模块头注）由同一公式排出。
 */
export class FinishPanel {
  private readonly _clock = new ResultPanelClock();
  /** `[WXG-T-1321]` 主钮门票档（进 FINISH 时由 `BeadsGame` 注入；命中与绘制同参，§20-4）。 */
  private _nextArcOpen = false;

  /** 进 FINISH 前注入下一章门票档（`true` ⇒ 主钮「进入下一章」，否则「去选关」）。 */
  setNextArcOpen(open: boolean): void {
    this._nextArcOpen = open;
  }

  open(): void {
    this._clock.open();
  }

  close(): void {
    this._clock.close();
  }

  update(dtMs: number): void {
    this._clock.update(dtMs);
  }

  get visible(): boolean {
    return this._clock.visible;
  }

  get interactive(): boolean {
    return this._clock.interactive;
  }

  get progress(): number {
    return this._clock.progress;
  }

  /** `[WXG-T-1222]` 包 3：开合相位（模版动效单源投影；`ModalPhase` 恒名 `modalState`，§20-3）。 */
  get phase(): ModalPhase {
    return this._clock.phase;
  }

  /** 已入场的**关数**（`0..count`）：第 `i` 关在 `i × FINISH_LEVEL_STEP_MS` 时入场；退场中恒 0。 */
  rowsShown(count: number): number {
    return this._clock.popsShown(count, FINISH_LEVEL_STEP_MS);
  }

  /** 第 `index` 行的入场缩放（0 → 1.2 → 1 弹跳；之后恒 1）。纯呈现量。 */
  rowPopScale(index: number): number {
    return this._clock.popScale(index, FINISH_LEVEL_STEP_MS);
  }

  hitTest(x: number, y: number): FinishPanelAction | null {
    if (!this.interactive) return null;
    return hitFinishPanel(x, y, this._nextArcOpen);
  }
}
