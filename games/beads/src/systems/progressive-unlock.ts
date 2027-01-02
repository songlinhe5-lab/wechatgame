/**
 * `[WXG-T-1351 · spec §2.2]` 渐进功能开启核心 —— 纯函数 / 确定性状态机（零引擎 / DOM / 存档）。
 *
 * 交付三件：
 *  1. {@link resolveProgressiveUnlock}：主界面 12 钮 + 次级入口开启矩阵（v4.6 §5.2）；
 *  2. {@link MetaNoticeQueue}：回厅全局单槽优先级队列（功能开启 > S12 印章横幅 > 道具首赠）；
 *  3. {@link InRunGuideGate}：局内 6 类首次场景轻气泡互斥状态机（§5.3）。
 *
 * 老档 / 测试夹具兼容铁律（§5.4）：`legacyFullUnlock === true || clearedCount >= 9` 时全部
 * 入口默认全解锁（`galleryRightTab: 'stamps'` / `powerupBarVisible: true` / `stampsUnlocked: true`）。
 * 零 `Math.random()` / `Date.now()`（引导门一切时序由调用方传 `nowMs`）。
 */

export interface ProgressiveUnlockFacts {
  readonly clearedCount: number;
  readonly firstThreeArcsStars: number;
  readonly coins: number;
  readonly hasFailedInArc0Opening: boolean;
  readonly usedPowerupCount: number;
  readonly isNextDayLogin: boolean;
  readonly clearedArc0Boss: boolean;
  readonly clearedArc2Boss: boolean;
  readonly legacyFullUnlock?: boolean;
}

export type GalleryRightTab = 'apprentice' | 'stamps';

export interface ProgressiveUnlockState {
  readonly start: boolean;
  readonly openSettings: boolean;
  readonly openGallery: boolean;
  readonly galleryRightTab: GalleryRightTab;
  readonly openSignin: boolean;
  readonly catPet: boolean;
  readonly openSkins: boolean;
  readonly clearSkinsBannerEligible: boolean;
  readonly carouselAndLevels: boolean;
  readonly botDemo: boolean;
  readonly powerupBarVisible: boolean;
  readonly openRank: boolean;
  readonly dailyPrepTabVisible: boolean;
  readonly openDaily: boolean;
  readonly stampsUnlocked: boolean;
  readonly s12HandedOff: boolean;
}

function count(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** 主界面 12 钮 + 次级入口渐进开启矩阵（纯函数）。 */
export function resolveProgressiveUnlock(facts: ProgressiveUnlockFacts): ProgressiveUnlockState {
  const cleared = count(facts.clearedCount);
  const stars = count(facts.firstThreeArcsStars);
  const coins = count(facts.coins);
  const usedPowerups = count(facts.usedPowerupCount);
  const arc0Boss = facts.clearedArc0Boss === true;
  const arc2Boss = facts.clearedArc2Boss === true;
  const legacy = facts.legacyFullUnlock === true || cleared >= 9;

  const stampsUnlocked = legacy || cleared >= 9 || arc0Boss;
  const s12HandedOff = cleared >= 27 || arc2Boss;

  if (legacy) {
    return {
      start: true,
      openSettings: true,
      openGallery: true,
      galleryRightTab: 'stamps',
      openSignin: true,
      catPet: true,
      openSkins: true,
      clearSkinsBannerEligible: coins >= 150,
      carouselAndLevels: true,
      botDemo: true,
      powerupBarVisible: true,
      openRank: true,
      dailyPrepTabVisible: true,
      openDaily: true,
      stampsUnlocked: true,
      s12HandedOff,
    };
  }

  return {
    start: true,
    openSettings: true,
    // `[2026-12-26]` 调整开启顺序：L01 先开 7 日签到（即时领奖 + D1 留存），L02 再开展厅。
    openGallery: cleared >= 2,
    galleryRightTab: stampsUnlocked ? 'stamps' : 'apprentice',
    openSignin: cleared >= 1,
    catPet: cleared >= 2,
    openSkins: coins >= 150 || cleared >= 4,
    clearSkinsBannerEligible: coins >= 150,
    carouselAndLevels: cleared >= 4,
    botDemo: cleared >= 4 || facts.hasFailedInArc0Opening === true,
    // `[WXG-T-1517]` 道具栏前移至 L02（通关 L01 即开），避免底部长时间空位；L01 保持纯净核心教学。
    powerupBarVisible: cleared >= 1 || usedPowerups > 0,
    openRank: cleared >= 5 || stars >= 12,
    dailyPrepTabVisible: cleared >= 7 || facts.isNextDayLogin === true,
    openDaily: cleared >= 9 || arc0Boss,
    stampsUnlocked,
    s12HandedOff,
  };
}

// ─────────────────────────────────────────────────────── MetaNoticeQueue

export type MetaNoticeKind = 'feature_unlock' | 's12_stamp_banner' | 'powerup_first_gift';

export interface MetaNotice {
  /** 幂等去重键（同 id 全账号只入队一次）。 */
  readonly id: string;
  readonly kind: MetaNoticeKind;
  readonly [key: string]: unknown;
}

const NOTICE_PRIORITY: Readonly<Record<MetaNoticeKind, number>> = Object.freeze({
  feature_unlock: 3,
  s12_stamp_banner: 2,
  powerup_first_gift: 1,
});

/**
 * 回厅全局单槽 `MetaNoticeQueue`：优先级 `feature_unlock (3) > s12_stamp_banner (2) >
 * powerup_first_gift (1)`；同 `id` 幂等去重；`dequeue()` 每次最多弹出 1 条（同优先级 FIFO）。
 */
export class MetaNoticeQueue<T extends MetaNotice = MetaNotice> {
  private _items: T[] = [];
  private readonly _seenIds = new Set<string>();

  /** 当前入队条数。 */
  get size(): number {
    return this._items.length;
  }

  /** 入队；非法字段 / 同 id 重复 ⇒ 返回 `false` 且零副作用。 */
  enqueue(notice: T): boolean {
    if (!notice || typeof notice.id !== 'string' || notice.id === '') return false;
    const priority = NOTICE_PRIORITY[notice.kind];
    if (priority === undefined) return false;
    if (this._seenIds.has(notice.id)) return false;
    this._seenIds.add(notice.id);
    this._items.push(notice);
    return true;
  }

  /** 查看队首（最高优先级，不改队列）；空 ⇒ `null`。 */
  peek(): T | null {
    if (this._items.length === 0) return null;
    let best = 0;
    let bestPriority = NOTICE_PRIORITY[this._items[0]!.kind];
    for (let i = 1; i < this._items.length; i += 1) {
      const p = NOTICE_PRIORITY[this._items[i]!.kind];
      if (p > bestPriority) {
        best = i;
        bestPriority = p;
      }
    }
    return this._items[best]!;
  }

  /** 弹出最高优先级 1 条并移除（同优先级按入队先后）；空 ⇒ `null`。 */
  dequeue(): T | null {
    const top = this.peek();
    if (top === null) return null;
    const idx = this._items.indexOf(top);
    if (idx >= 0) this._items.splice(idx, 1);
    return top;
  }

  /** 清空当前待弹队列（已入队 id 去重档保留，防重复播报）。 */
  clear(): void {
    this._items = [];
  }
}

// ─────────────────────────────────────────────────────── InRunGuideGate

/**
 * 局内 6 类首次场景触发轻气泡序号（位索引 `0..5`；同时支持下标与具名访问）。
 * 普通级：`tray_batch_pair`(0) / `large_board_zoom`(1) / `flow_combo_lv2`(3)；
 * 急救级：`blocked_zero_empty`(2) / `urgent_with_hourglass`(4) / `tray_near_full`(5)。
 */
export type InRunGuideName =
  | 'tray_batch_pair'
  | 'large_board_zoom'
  | 'blocked_zero_empty'
  | 'flow_combo_lv2'
  | 'urgent_with_hourglass'
  | 'tray_near_full';

export interface InRunGuideIds extends ReadonlyArray<InRunGuideName> {
  readonly tray_batch_pair: 0;
  readonly large_board_zoom: 1;
  readonly blocked_zero_empty: 2;
  readonly flow_combo_lv2: 3;
  readonly urgent_with_hourglass: 4;
  readonly tray_near_full: 5;
}

const GUIDE_NAMES: readonly InRunGuideName[] = Object.freeze([
  'tray_batch_pair',
  'large_board_zoom',
  'blocked_zero_empty',
  'flow_combo_lv2',
  'urgent_with_hourglass',
  'tray_near_full',
]);

export const IN_RUN_GUIDE_IDS: InRunGuideIds = Object.freeze(
  Object.assign([...GUIDE_NAMES], {
    tray_batch_pair: 0,
    large_board_zoom: 1,
    blocked_zero_empty: 2,
    flow_combo_lv2: 3,
    urgent_with_hourglass: 4,
    tray_near_full: 5,
  }),
) as InRunGuideIds;

export type InRunGuideLevel = 'normal' | 'emergency';

/** 位数索引 → 等级（普通 / 急救）。非法索引 ⇒ `null`。 */
export function guideLevelOf(id: number | InRunGuideName): InRunGuideLevel | null {
  const bit = guideBitOf(id);
  if (bit < 0) return null;
  return bit === 2 || bit === 4 || bit === 5 ? 'emergency' : 'normal';
}

function guideBitOf(id: number | InRunGuideName): number {
  if (typeof id === 'number') {
    return Number.isInteger(id) && id >= 0 && id < GUIDE_NAMES.length ? id : -1;
  }
  switch (id) {
    case 'tray_batch_pair':
      return 0;
    case 'large_board_zoom':
      return 1;
    case 'blocked_zero_empty':
      return 2;
    case 'flow_combo_lv2':
      return 3;
    case 'urgent_with_hourglass':
      return 4;
    case 'tray_near_full':
      return 5;
    default:
      return -1;
  }
}

/** 普通教学泡最小间隔（ms）与单局上限（条）。 */
export const IN_RUN_GUIDE_NORMAL_INTERVAL_MS = 10000;
export const IN_RUN_GUIDE_MAX_NORMAL_PER_RUN = 2;

/**
 * 局内首次引导轻气泡互斥门（确定性 `nowMs` 入参，⛔ 不读挂钟）：
 *  - 同屏最多 1 条；
 *  - 普通泡间隔 `>= 10000ms` 且单局最多 2 条；
 *  - **仅急救泡可打断当前普通泡**；
 *  - `seenGuideMask` 按位持久化，全账号每条仅 1 次。
 */
export class InRunGuideGate {
  private _seenGuideMask: number;
  private _activeGuideId = -1;
  private _activeLevel: InRunGuideLevel | null = null;
  private _lastNormalShownMs: number | null = null;
  private _normalShownThisRun = 0;

  constructor(seenGuideMask = 0) {
    this._seenGuideMask = count(seenGuideMask);
  }

  /** 已见位掩码（供存档持久化 `seenGuideMask`）。 */
  get seenGuideMask(): number {
    return this._seenGuideMask;
  }

  /** 当前同屏引导位索引（`-1` = 无）。 */
  get activeGuideId(): number {
    return this._activeGuideId;
  }

  /** 当前同屏引导位索引别名。 */
  get activeId(): number {
    return this._activeGuideId;
  }

  /** 当前同屏引导等级（无 ⇒ `null`）。 */
  get activeLevel(): InRunGuideLevel | null {
    return this._activeLevel;
  }

  /** 本局已弹普通泡条数。 */
  get normalShownThisRun(): number {
    return this._normalShownThisRun;
  }

  /** 同步账号已见位掩码（读档 / 云合并后注入）。 */
  setSeenGuideMask(mask: number): void {
    this._seenGuideMask = count(mask);
  }

  /** 某条引导是否已在本账号出现过。 */
  isSeen(id: number | InRunGuideName): boolean {
    const bit = guideBitOf(id);
    return bit >= 0 && (this._seenGuideMask & (1 << bit)) !== 0;
  }

  /**
   * 新局复位：清同屏条、单局普通计数与普通间隔锚；⛔ 不清 `seenGuideMask`（全账号一次）。
   * `nowMs` 保留以对齐纯确定性入参口径（不读挂钟）。
   */
  resetRun(_nowMs = 0): void {
    this._activeGuideId = -1;
    this._activeLevel = null;
    this._lastNormalShownMs = null;
    this._normalShownThisRun = 0;
  }

  /** 复位别名（壳层按局初始化时调用）。 */
  startRun(nowMs = 0): void {
    this.resetRun(nowMs);
  }

  /** 当前是否允许展示该条（不改变状态；纯判定）。 */
  canShow(id: number | InRunGuideName, nowMs: number): boolean {
    const bit = guideBitOf(id);
    if (bit < 0 || !Number.isFinite(nowMs)) return false;
    if ((this._seenGuideMask & (1 << bit)) !== 0) return false;
    const level = guideLevelOf(bit)!;
    if (this._activeGuideId >= 0) {
      const activeLevel = this._activeLevel;
      // 同屏最多 1 条；仅急救泡可打断当前普通泡。
      if (activeLevel !== 'normal' || level !== 'emergency') return false;
    }
    if (level === 'normal') {
      if (this._normalShownThisRun >= IN_RUN_GUIDE_MAX_NORMAL_PER_RUN) return false;
      if (
        this._lastNormalShownMs !== null
        && nowMs - this._lastNormalShownMs < IN_RUN_GUIDE_NORMAL_INTERVAL_MS
      ) {
        return false;
      }
    }
    return true;
  }

  /**
   * 尝试展示一条首次引导：通过全部互斥/节流/幂等门 ⇒ 置位 `seenGuideMask`、成为当前同屏条，
   * 返回 `true`；否则 `false` 且零副作用。
   */
  tryTrigger(id: number | InRunGuideName, nowMs: number): boolean {
    if (!this.canShow(id, nowMs)) return false;
    const bit = guideBitOf(id);
    const level = guideLevelOf(bit)!;
    this._seenGuideMask |= 1 << bit;
    this._activeGuideId = bit;
    this._activeLevel = level;
    if (level === 'normal') {
      this._lastNormalShownMs = nowMs;
      this._normalShownThisRun += 1;
    }
    return true;
  }

  /** 别名：`request` / `trigger` / `requestGuide`（均委托 `tryTrigger`）。 */
  request(id: number | InRunGuideName, nowMs: number): boolean {
    return this.tryTrigger(id, nowMs);
  }

  trigger(id: number | InRunGuideName, nowMs: number): boolean {
    return this.tryTrigger(id, nowMs);
  }

  requestGuide(id: number | InRunGuideName, nowMs: number): boolean {
    return this.tryTrigger(id, nowMs);
  }

  /** 结束当前同屏引导（点击关闭 / 定时结束）；无在屏 ⇒ `false`。 */
  dismiss(): boolean {
    if (this._activeGuideId < 0) return false;
    this._activeGuideId = -1;
    this._activeLevel = null;
    return true;
  }

  /** 别名 `dismissActive`。 */
  dismissActive(): boolean {
    return this.dismiss();
  }
}
