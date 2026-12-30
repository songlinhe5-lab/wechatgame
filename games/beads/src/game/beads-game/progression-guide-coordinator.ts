/**
 * 进度与引导协调（协作模块） —— 自 `beads-game.ts` `#region public-progress-api` 的有状态业务段抽出（云合并注水、心流修饰器注入、局内首次引导门与单局试用珠面；只读查询 getter 留宿主）（Wave C5-R2c · WXG-T-1393，pure-refactor）。
 * 权威状态真源一律在宿主，经 Host 接口单向注入（getter 惰性回指，⛔ 反向引宿主、
 * ⛔ 同级协调器互引，跨协调器腿一律走 Host 回调）。逐行等价搬移：事件与埋点载荷、
 * RNG 消费序、热路径零新增分配、复位时序零变化。
 */
import { normalizePowerupLevels, type PowerupLevels } from '../../systems/powerup-upgrade.js';
import { resolveEffectiveApprenticeRankWithAura } from '../../systems/flow-aura.js';
import { resolveRunFlowModifiers, type RunFlowModifiers } from '../../systems/flow-modifiers.js';
import { apprenticeFlowModifiers, type ApprenticeRank } from '../../systems/apprentice-track.js';
import type { InRunGuideGate, InRunGuideName } from '../../systems/progressive-unlock.js';
import { isRegisteredStyleId } from '../../config/bead-styles/registry.js';
import { normalizePowerupLoadout, type AllPowerupType, type PowerupLevel, type PowerupLoadout } from '../../config/tuning/gameplay-powerups.js';

import type { BeadsLevelRaw } from '../../config/levels.js';
import type { Tray } from '../../entities/tray.js';
import type { GameSettings } from './game-settings.js';
import type { FeedbackFx } from './feedback-fx.js';
import { normalizeBeadsSave, toBeadsSavePatch, type BeadsSave } from '../save-schema.js';
import type { SaveManager } from '@wxgame/framework';
import type { BeadsEvents } from '../beads-game-types.js';
import type { BeadsPhase, GameMode } from '../state.js';

/** 主类装配给进度·引导协调器的宿主面（只读经 getter 惰性回指，写口一律落回本类真源）。 */
export interface ProgressionGuideCoordinatorHost {
  readonly _save: SaveManager<BeadsSave> | null; readonly _levels: readonly BeadsLevelRaw[];
  readonly _levelKeys: readonly string[]; readonly _mode: GameMode; readonly _settings: GameSettings;
  readonly _fx: FeedbackFx; readonly _tray: Tray; readonly _inRunGuideGate: InRunGuideGate;
  readonly _machine: { readonly current: BeadsPhase };
  _flowRaw: Partial<RunFlowModifiers>; _flowModifiers: RunFlowModifiers; _idleNeedMs: number;
  _apprenticeRank: ApprenticeRank; _powerupLevels: PowerupLevels; _flowAuraArmed: boolean;
  _hasApprenticeFlow: boolean; _apprenticeFlowSeal: boolean; _apprenticeFlowHandedOff: boolean;
  _inRunGuidesEnabled: boolean; _hourglassInventoryCount: number; _hourglassSlotEnabled: boolean;
  _activePowerupSlots: [AllPowerupType, AllPowerupType, AllPowerupType];
  _trialBeadStyle: string | null; readonly _runClockMs: number; _sprintBestScore: number;
  _sprintBestStage: number; _maxUnlockedIndex: number; _lastPlayedIndex: number; _onboardDone: boolean;
  _hydrateLedgerMirrors(save: BeadsSave): void; _hasEmptyOfColor(color: number): boolean;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
}

/** 进度·引导协调器。方法体自 `#region public-progress-api` 有状态段逐行等价搬移。 */
export class ProgressionGuideCoordinator {
  constructor(private readonly _host: ProgressionGuideCoordinatorHost) {}

  /** Hydrate local save and memory mirrors from a merged cloud save document. */
  applyMergedSave(doc: BeadsSave): void {
    const save = this._host._save;
    if (!save || this._host._levels.length === 0) return;
    const normalized = normalizeBeadsSave(doc, this._host._levels.length, this._host._levelKeys);
    save.patch(toBeadsSavePatch(normalized.save, normalized.staleKeys));
    save.save();
    this._host._sprintBestScore = normalized.save.sprintBestScore;
    this._host._sprintBestStage = normalized.save.sprintBestStage;
    this._host._hydrateLedgerMirrors(normalized.save);
    this._host._maxUnlockedIndex = normalized.maxUnlockedIndex;
    this._host._lastPlayedIndex = normalized.lastPlayedIndex;
    this._host._onboardDone = normalized.save.onboarded;
    this._host._settings.load(normalized.save.settings);
  }

  /**
   * `[WXG-T-1349 · spec §3.1]` 注入本局心流修饰器的**唯一公开面**（学徒阶 / S12 `定心印` 的
   * 数据源归 `WXG-T-1351`，本单只提供注入口）：原始档存 `_flowRaw` 后一律经
   * `resolveRunFlowModifiers` 按当前模式收口（每日/冲刺 → 0 阶固定基准，⛔ 个人满配）。
   * 换关 / 重试经 `_setupLevel` 用同一原始档按新模式重解析。`raw` 省略 ⇒ 回默认基线。
   */
  setFlowModifiers(raw?: Partial<RunFlowModifiers>): void {
    this._host._flowRaw = raw ?? {};
    this._host._flowModifiers = resolveRunFlowModifiers(this._host._mode, this._host._flowRaw);
    // 中盘/残局阈值随钳位档归位（`_idleNeedMs` = 默认档读数，废 20s 退避后恒等于本局档）。
    this._host._idleNeedMs = this._host._flowModifiers.idleDelayMs;
  }

  /** `[WXG-T-1351]` 注入学徒阶（钳 `0..4`；供错点双闸门冷却与快照投影）。 */
  setApprenticeRank(rank: number): void {
    this._host._apprenticeRank = (Number.isFinite(rank) ? Math.max(0, Math.min(4, Math.trunc(rank))) : 0) as ApprenticeRank;
  }

  /**
   * `[WXG-T-1358 · spec §2.2]` 注入四型道具等级（清洗归一：非法/越界回 `1`，钳 `[1, 3]`）。
   * 账号级状态，⛔ 不经 `_resetPowerups` 重置。
   */
  setPowerupLevels(levels: Partial<Record<AllPowerupType, PowerupLevel>>): void {
    this._host._powerupLevels = normalizePowerupLevels(levels);
  }

  /**
   * `[WXG-T-1358 · spec §2.4]` 注入轨道二【灵光心流 A′】待激活态（仅 `normal` 生效；
   * 未毕业临时 `rank + 1`、毕业呈现 `graduated` 光韵标记）。切换即按 A′ 重算本局
   * 心流修饰器（若已注入学徒档），并同步快照只读投影。
   */
  setFlowAuraActive(armed: boolean): void {
    const next = armed === true;
    if (this._host._flowAuraArmed === next) return;
    this._host._flowAuraArmed = next;
    if (this._host._hasApprenticeFlow) this._refreshApprenticeFlow();
  }

  /**
   * `[WXG-T-1358 · spec §2.5]` 录像头修饰器快照：全默认 ⇒ `null`（旧录像不写 `modifiers`，
   * 保既有 `replay-*` 测试零破坏）。不 import `replay/**`（ADR-0038 分层），返回结构型。
   */
  getReplayModifiers(): {
    readonly powerupLevels: PowerupLevels;
    readonly flowAuraActive: boolean;
    readonly apprenticeRank: number;
  } | null {
    const lv = this._host._powerupLevels;
    const auraActive = this._host._mode === 'normal' && this._host._flowAuraArmed;
    const allDefault =
      lv.windowRestore === 1 &&
      lv.randomRestore === 1 &&
      lv.trayRestore === 1 &&
      lv.hourglass === 1;
    if (allDefault && !auraActive && this._host._apprenticeRank === 0) return null;
    return {
      powerupLevels: lv,
      flowAuraActive: auraActive,
      apprenticeRank: this._host._apprenticeRank,
    };
  }

  /** `[WXG-T-1358 · spec §2.4]` 按 A′ 有效阶位重算学徒心流修饰器（⛔ 绝不提前交棒定心印）。 */
  _refreshApprenticeFlow(): void {
    const resolved = resolveEffectiveApprenticeRankWithAura(this._host._mode, this._host._apprenticeRank, this._host._flowAuraArmed);
    this.setFlowModifiers(
      apprenticeFlowModifiers(resolved.effectiveRank, this._host._apprenticeFlowSeal, this._host._apprenticeFlowHandedOff),
    );
  }

  /**
   * `[WXG-T-1351 · spec §2.1]` 学徒阶 + S12 `定心印` → 心流修饰器并直喂本局（`setApprenticeRank`
   * + `setFlowModifiers`；每日/冲刺由 `resolveRunFlowModifiers` 模式策略固定 0 阶）。
   * `[WXG-T-1358 · spec §2.4]` 叠加轨道二 A′：`s12HandedOff` 只认真实阶位，预览 `rank + 1` 绝不提前交棒。
   */
  applyApprenticeFlowModifiers(rank: number, hasDingXinSeal: boolean, s12HandedOff = rank >= 4): void {
    this.setApprenticeRank(rank);
    this._host._hasApprenticeFlow = true;
    this._host._apprenticeFlowSeal = hasDingXinSeal === true;
    this._host._apprenticeFlowHandedOff = s12HandedOff === true;
    this._refreshApprenticeFlow();
    // `[WXG-T-1359 · spec §2.4]` rank >= 1 且正在普通关新局 ⇒ 武装 1.5s 开局轻飘暖木小标
    // （切关新局另由 `_setupLevel` 武装）。
    if ((this._host._apprenticeRank >= 1 || this._host._flowAuraArmed) && this._host._mode === 'normal' && this._host._machine.current === 'playing') {
      this._host._fx.armOpeningTag(this._openingTagText());
    }
  }

  /**
   * `[WXG-T-1359 · spec §2.4]` 局内 6 类首次引导总开关（**默认 `false`** 保既有单测与
   * `ui-golden` 零漂移；`WXG-T-1360` 在 `progressiveUnlock: true` 时开启）。关闭 ⇒ 撤当前泡。
   */
  setInRunGuidesEnabled(enabled: boolean): void {
    this._host._inRunGuidesEnabled = enabled === true;
    if (!this._host._inRunGuidesEnabled) this._host._inRunGuideGate.dismiss();
  }

  /** `[WXG-T-1359 · spec §2.4]` 沙漏库存注入（默认 `0`；供 `WXG-T-1356` 接库存）。 */
  setHourglassInventoryCount(count: number): void {
    this._host._hourglassInventoryCount = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  }

  setHourglassSlotEnabled(enabled: boolean): void {
    this._host._hourglassSlotEnabled = enabled === true;
  }

  setActivePowerupSlots(slots: PowerupLoadout): void {
    this._host._activePowerupSlots = normalizePowerupLoadout(slots);
  }

  _openingTagText(): string {
    if (this._host._mode === 'normal' && this._host._flowAuraArmed) {
      return this._host._apprenticeRank < 4 ? '灵光心流 · 手感升阶' : '灵光心流 · 赏豆加持';
    }
    switch (this._host._apprenticeRank) {
      case 1:
        return '学徒 1 阶 · 残局提示已生效';
      case 2:
        return '学徒 2 阶 · 寻珠指路已开启';
      case 3:
        return '学徒 3 阶 · 中盘提示升级';
      case 4:
        return '学徒 4 阶 · 满配能力生效';
      default:
        return '';
    }
  }

  /** `[WXG-T-1351]` 同步账号已见引导位掩码（读档 / 云合并后注入）。 */
  setSeenGuideMask(mask: number): void {
    this._host._inRunGuideGate.setSeenGuideMask(mask);
  }

  /**
   * `[WXG-T-1351]` 尝试触发一条局内首次引导（确定性运行钟 `_runClockMs` 入参）：
   * 通过互斥/节流/幂等门 ⇒ 置位 `seenGuideMask` 并广播 `in_run_guide`，返回 `true`。
   */
  tryInRunGuide(id: number | InRunGuideName): boolean {
    if (!this._host._inRunGuideGate.tryTrigger(id, this._host._runClockMs)) return false;
    this._host._emit('in_run_guide', {
      guideId: this._host._inRunGuideGate.activeGuideId,
      level: this._host._inRunGuideGate.activeLevel ?? 'normal',
      mode: this._host._mode,
    });
    return true;
  }

  /** 结束当前同屏局内引导（无在屏 ⇒ `false`）。 */
  dismissInRunGuide(): boolean {
    return this._host._inRunGuideGate.dismiss();
  }

  /**
   * `[WXG-T-1359 · spec §2.4]` 6 类真实玩法事件 → 首次引导统一入口：仅总开关开且
   * `mode === 'normal'` 时走 `InRunGuideGate`（互斥/节流/幂等仍由门管）。
   */
  _tryShowInRunGuide(id: InRunGuideName | number): void {
    if (!this._host._inRunGuidesEnabled || this._host._mode !== 'normal') return;
    this.tryInRunGuide(id);
  }

  /** `[WXG-T-1359 · spec §2.4]` 选中珠色在盘面 0 空格 ⇒ 命中挡路豆提示事件。 */
  _maybeGuideBlockedZeroEmpty(color: number): void {
    if (color <= 0) return;
    if (this._host._hasEmptyOfColor(color)) return;
    this._tryShowInRunGuide('blocked_zero_empty');
  }

  /** `[WXG-T-1359 · spec §2.4]` 托盘入珠后 2 类引导：同色 ≥2 普通 / 空槽 ≤2 急救。 */
  _afterTrayInsert(): void {
    if (!this._host._inRunGuidesEnabled || this._host._mode !== 'normal') return;
    if (this._hasTraySameColorPair()) this._tryShowInRunGuide('tray_batch_pair');
    if (this._host._tray.freeCount <= 2) this._tryShowInRunGuide('tray_near_full');
  }

  /** `[WXG-T-1359 · spec §2.4]` 托盘是否已有任一同色 ≥2 颗（O(槽²) 扫描零分配）。 */
  _hasTraySameColorPair(): boolean {
    const cap = this._host._tray.capacity;
    for (let i = 0; i < cap; i++) {
      const a = this._host._tray.slot(i);
      if (!a || a.state === 'free' || a.colorIdx <= 0) continue;
      for (let j = i + 1; j < cap; j++) {
        const b = this._host._tray.slot(j);
        if (!b || b.state === 'free') continue;
        if (b.colorIdx === a.colorIdx) return true;
      }
    }
    return false;
  }

  /**
   * `[WXG-T-1191]` 设置单局试用珠面（spec §3.4.1：非空时校验 `isRegisteredStyleId`，
   * 非法忽略；`null` = 清空）。写入口仅 shell 的 material-trial 发奖腿。
   */
  setTrialBeadStyle(styleId: string | null): void {
    if (styleId === null) {
      this._host._trialBeadStyle = null;
      return;
    }
    if (!isRegisteredStyleId(styleId)) return; // 非法 id ⇒ 忽略（同 normalizeSettings 降级门）
    this._host._trialBeadStyle = styleId;
  }

  /** `[WXG-T-1191]` 清空单局试用珠面（本局结束/离局自动回退腿，§3.4.1）。 */
  clearTrialBeadStyle(): void {
    this._host._trialBeadStyle = null;
  }
}
