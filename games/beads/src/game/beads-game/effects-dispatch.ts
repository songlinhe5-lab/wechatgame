/**
 * 效果派发（协作模块）—— BeadsGame 与平台副作用服务（音频 / 触觉 / 激励广告 / 分享）
 * 之间的**唯一派发面**。自 `beads-game.ts` 抽出（WXG-T-420 T5）：`_subscribe` 的音频
 * 订阅块、`_emit` 的触觉派生表、`_share` 的透传，以及三处 `ad.load()+ad.show()` 的
 * 广告 / 体力弹窗点火。
 *
 * 为什么是**模块函数**而非协作类：本模块**零实例状态**（只做「事件 → 副作用」的查表与
 * 转发），与 `hit-test.ts`（无状态命中几何）同型；上游 `feedback-fx.ts` 那类持时钟态的
 * 才需要类。⛔ 不为「统一形态」造无状态的壳（ponytail / YAGNI）。
 *
 * 边界（⛔ 不在本模块，留在 BeadsGame）：
 *   · 广告发奖的**状态路由** —— `_adKind` / `_watchingAd` / `_pendingRunStart` / 续时账 /
 *     相位机转移 / `_onAdRewarded` 的三岔裁决 / `_gateRunStart` 与体力闸门决策；
 *   · 广告回调（onRewarded / onClose / onError）的**装配** —— 它们把服务事件接回上述状态，
 *     属状态机接线而非副作用派发，仍住 `_subscribe`（订阅序不变）；
 *   · 何时发声 / 何时点火 / 何时分享的**判据**（相位、限流、闸门）—— 本模块只负责「发出去」。
 *
 * 行为红线：音频订阅序、clip 映射、触觉映射、ad load→show 序、share 透传口径**逐字保持**；
 * 端到端时序与限流由 `audio-dispatch.test.ts` 守，模块契约由 `effects-dispatch.test.ts` 守。
 */
import type {
  EventBus,
  EventMap,
  GameServices,
  HapticKind,
  RewardedAdPlacement,
  RewardedAdProvider,
} from '@wxgame/framework';
import { INTERSTITIAL_COOLDOWN_SEC, INTERSTITIAL_LEVEL_INTERVAL, INTERSTITIAL_MIN_CLEARS, TIMER_URGENT_T } from '../../config/tuning/gameplay-timer.js';
import {
  AUDIO_BOARD_SELECT_RATE,
  AUDIO_CLIP_COMBO_BREAK,
  AUDIO_CLIP_COMBO_T1,
  AUDIO_CLIP_COMBO_T2,
  AUDIO_CLIP_COMBO_T3,
  AUDIO_CLIP_COMBO_FEVER,
  AUDIO_CLIP_NEW_BEST,
  AUDIO_CLIP_TIME_BONUS,
  AUDIO_CLIP_PLACE,
  AUDIO_CLIP_REJECT,
  AUDIO_CLIP_SELECT,
  AUDIO_CLIP_STAGE,
  AUDIO_CLIP_TIMEUP,
  AUDIO_CLIP_TRAY_FULL,
  AUDIO_CLIP_URGENT_BEAT,
  // `[WXG-T-1351 · spec §2.6]` 学徒晋升 / 毕业出师音（WXG-T-1355 资产）。
  AUDIO_CLIP_APPRENTICE_RANKUP,
  // `[WXG-T-1356 · spec §2.4-4]` 定格沙漏双音（激活 / 解冻预警；WXG-T-1355 资产）。
  AUDIO_CLIP_POWERUP_HOURGLASS,
  AUDIO_CLIP_HOURGLASS_THAW,
  // [WXG-T-1290 · v2.25] 三道具专属音分流纯函数（未知/旧类型兜底 `sfx_powerup`，K-053）。
  powerupClipForType,
  AUDIO_NORMAL_COMBO_MILESTONE_RATE,
  AUDIO_NORMAL_COMBO_VOL_T1,
  AUDIO_NORMAL_COMBO_VOL_T2,
  AUDIO_NORMAL_COMBO_VOL_T3,
} from '../../config/tuning/audio.js';
import { COMBO_STREAK_TIERS } from '../../config/tuning/gameplay-scoring.js';
import { SHARE_IMAGE_REL } from '../../config/tuning/poster.js';
import { COPY_TOKENS } from '../../config/copy-tokens.js';
import {
  applyMaterialAudioRate,
  applyMaterialVolume,
  resolveBeadMaterialFeedback,
} from '../../config/bead-material-feedback.js';

/**
 * 事件 → haptic kind 映射表（WXG-T-403）。
 *
 * 选则准则：
 * - 轻量连续反馈 → light（放珠 = 微振动确认）
 * - 中等反馈 → medium（连击递进、道具 = 值得"注意"的正反馈）
 * - 强反馈 → heavy（碰撞反弹、连击断裂 = 值得"警惕"的负反馈）
 * - 结算 → success / warning（过关/失败各一端）
 *
 * 故意不映射：tray/*, timer/*, settings/*, meta/*, game/*, sprint/* —
 * 要么太细要么是元事件。
 * ⚠ **[WXG-T-1165 · TODO-AV-02] `level:cleared → success` 已撤**：过关震动改由
 * `FeedbackFx.onIronDing`（烫熨段 2 终 / D1 / 快进落点）独占派发，消除 0ms 抢跑双震；
 * `level:cleared` 事件本身广播零改动（`hapticKindFor('level:cleared') === undefined`）。
 */
const HAPTIC_MAP: ReadonlyMap<string, HapticKind> = new Map<string, HapticKind>([
  ['bead:placed', 'light'],
  ['bead:rejected', 'heavy'],
  ['combo:up', 'medium'],
  ['combo:break', 'heavy'],
  ['level:failed', 'warning'],
  ['powerup:used', 'medium'],
  ['hourglass:activated', 'medium'],
  ['hourglass:thaw-warn', 'light'],
  // `[WXG-T-1291 · spec §3.5-7]` 飞钟到达闹钟帧 light / 结算破纪录盖印 success。
  ['timer:bonus-arrived', 'light'],
  ['clear:new-best', 'success'],
]);

/**
 * 事件类型 → 触觉 kind（`undefined` = 不派生）。`_emit` 在广播源事件后**同步**查此表并补发
 * `haptic:trigger`（时基不变：仍在 `_emit` 尾部，晚于该事件的所有总线订阅者）。
 * 调用方负责 `type === 'haptic:trigger'` 的防递归早退。
 */
export function hapticKindFor(type: string): HapticKind | undefined {
  return HAPTIC_MAP.get(type);
}

/**
 * [WXG-T-1167 · TODO-AV-04] 材质感知触觉派生：`bead:placed` 按现役珠面解析 WeChat 安全
 * 短震（`light`/`medium`，`null` ⇒ 不派生）；其余事件逐字委托 `hapticKindFor`。
 * `[WXG-T-1291 · v2.26 · spec §3.5]` 普通关 `combo:up` 四阶递进（Lv1 `light` / Lv2–3
 * `medium` / Lv4+ `heavy`）；未传载荷 /
 * 非普通模式逐字回落旧映射（冲刺与既有调用面零回归）。
 */
export function hapticKindForMaterial(
  type: string,
  materialId?: string,
  payload?: unknown,
  isNormalMode = false,
): HapticKind | undefined {
  if (type === 'bead:placed') return resolveBeadMaterialFeedback(materialId).placeHaptic ?? undefined;
  if (isNormalMode && type === 'combo:up') {
    const tier = (payload as { tier?: number } | undefined)?.tier;
    if (typeof tier === 'number') {
      if (tier >= 4) return 'heavy';
      if (tier === 1) return 'light';
      return 'medium';
    }
  }
  return hapticKindFor(type);
}

/** sfx 请求选项（与 `GameSettings.sfx` 同形；[WXG-T-1147] 触底拍地板/变调透传；[WXG-T-1167] 音量透传）。 */
export interface SfxOpts {
  readonly rate?: number;
  readonly minInterval?: number;
  readonly volume?: number;
}

/**
 * 音频派发订阅（WXG-T-096 / BD-05）：clip 选择**只**按 `audio-events §1` 的触发源事件，
 * 时长与限流不在这里发明（真源 = §1 表 + §3.2 分档 + §3.12 冻结值，均在 `GameSettings.sfx`
 * 与 tuning）。返回的 unsub 数组由调用方并入 `_unsubs`，`dispose()` 时统一解绑。
 *
 * ⛔ 注册序即原 `_subscribe` 音频块序，逐条对齐；调用点须在数据投影订阅（bead:placed →
 * tray.consumeNeeded）之后，保持同一事件上「投影先于发声」的既有先后。
 *
 * [WXG-T-1147 · TODO-FLOW-02] `isBatchLanding` = 批量抑制门：组落座队列在臂时 `bead:placed`
 * **不即时发声**（发声改由 `FeedbackFx` 触底拍接管，计划 §3.4）；解环/单发无队列 ⇒
 * 本即时声口径逐字不变。事件本身照发（`bead:placed` 事件序零改动）。
 *
 * [WXG-T-1167 · TODO-AV-04] 第五参 `getMaterialId` = 材质调制门：**未传 ⇒ 行为与现网
 * 100% 恒等**；传入 ⇒ 仅对物理接触双音（`bead:placed` 单发 / `tray:selected` /
 * `board:selected` 叠乘 `AUDIO_BOARD_SELECT_RATE`）透传 `rate`+`volume`，其余 clip 零调制。
 */
export function attachAudioCues(
  bus: EventBus<EventMap>,
  sfx: (clipId: string, opts?: SfxOpts) => void,
  isBatchLanding: () => boolean = () => false,
  isNormalMode: () => boolean = () => false,
  getMaterialId?: () => string,
): (() => void)[] {
  return [
    bus.on('bead:placed', () => {
      if (isBatchLanding()) return;
      if (!getMaterialId) {
        sfx(AUDIO_CLIP_PLACE);
        return;
      }
      const place = resolveBeadMaterialFeedback(getMaterialId()).place;
      if (place.rateMul === 1 && place.volumeMul === 1) sfx(AUDIO_CLIP_PLACE);
      else
        sfx(AUDIO_CLIP_PLACE, {
          rate: applyMaterialAudioRate(1, place.rateMul),
          volume: applyMaterialVolume(place.volumeMul),
        });
    }),
    bus.on('tray:selected', () => {
      if (!getMaterialId) {
        sfx(AUDIO_CLIP_SELECT);
        return;
      }
      const select = resolveBeadMaterialFeedback(getMaterialId()).select;
      if (select.rateMul === 1 && select.volumeMul === 1) sfx(AUDIO_CLIP_SELECT);
      else
        sfx(AUDIO_CLIP_SELECT, {
          rate: applyMaterialAudioRate(1, select.rateMul),
          volume: applyMaterialVolume(select.volumeMul),
        });
    }),
    // [WXG-T-1147 · 哑巴修复②] 盘面珠选原先全程无声：补接同 clip 的 1.12x 变体（计划 §3.4）。
    // [WXG-T-1188] 已抬起组内换锚（`reanchor`）⇒ **零发声**（整组只发一次，用户 12-06 裁定；
    // 事件本身照发，视觉锚转移不受影响）。
    bus.on('board:selected', (payload) => {
      if ((payload as { reanchor?: boolean }).reanchor) return;
      if (!getMaterialId) {
        sfx(AUDIO_CLIP_SELECT, { rate: AUDIO_BOARD_SELECT_RATE });
        return;
      }
      const select = resolveBeadMaterialFeedback(getMaterialId()).select;
      const rate = applyMaterialAudioRate(AUDIO_BOARD_SELECT_RATE, select.rateMul);
      const volume = applyMaterialVolume(select.volumeMul);
      if (volume === 1) sfx(AUDIO_CLIP_SELECT, { rate });
      else sfx(AUDIO_CLIP_SELECT, { rate, volume });
    }),
    bus.on('bead:rejected', () => sfx(AUDIO_CLIP_REJECT)),
    // [WXG-T-1171 · AV-05] `powerup:used` 只播魔法"叮"：溶解"沙"退出播放（同手势叠声挤，
    //         先写测试后改派发，K-089）。⛔ `AUDIO_CLIP_DISSOLVE` 表项保留不删（K-053 /
    //         A05-24 对账仍 22），随烫熨段历史与 G2 卡语义重立时可复用。
    //         `affectedCells` 为空 ⇒ **零发声**（powerups §4 零噪声原则）。
    //         BD-49（WXG-T-151 实证 / WXG-T-154 修复）：v1.22 payload 改名旧字段
    //         `affectedSlots` 残留读本分支恒 undefined 早退 ⇒ 真链零发声；现读 L171 契约字段。
    bus.on('powerup:used', (payload) => {
      const cells = (payload as { affectedCells?: readonly { row: number; col: number }[] }).affectedCells;
      if (!cells || cells.length === 0) return;
      // [WXG-T-1290 · v2.25] 三道具各自发专属音（iron/sieve/brush），旧类型/未知兜底 `sfx_powerup`。
      sfx(powerupClipForType((payload as { type?: unknown }).type));
    }),
    // `[WXG-T-1356 · spec §2.4-4]` 定格沙漏：激活 → 沙漏音；解冻预警（最后 2s）→ 解冻音。
    bus.on('hourglass:activated', () => sfx(AUDIO_CLIP_POWERUP_HOURGLASS)),
    bus.on('hourglass:thaw-warn', () => sfx(AUDIO_CLIP_HOURGLASS_THAW)),
    // A05-08：三档分流不串音；`tier=0`（未升档）零发声。
    // [WXG-T-1286 · v2.24] 普通关解除硬静音（[WXG-T-1171 · AV-05] 口径退役）：改柔和增益
    //         `AUDIO_NORMAL_COMBO_VOL_T1/T2/T3`；Lv3 `+3` 里程碑（`streak > COMBO_STREAK_TIERS[2]`）
    //         叠 `rate = AUDIO_NORMAL_COMBO_MILESTONE_RATE`（1.06）。冲刺逐字不变。medium 触觉照旧。
    bus.on('combo:up', (payload) => {
      const tier = (payload as { tier: number }).tier;
      if (isNormalMode()) {
        const streak = (payload as { streak?: number }).streak;
        if (tier >= 4) {
          // `[WXG-T-1291 · spec §3.5-7]` 心流 Lv4 Fever 达成 / 每 +5 拍里程碑：真采样 `sfx_combo_fever`。
          sfx(AUDIO_CLIP_COMBO_FEVER);
        } else if (tier === 3) {
          const milestone = typeof streak === 'number' && streak > COMBO_STREAK_TIERS[2];
          sfx(
            AUDIO_CLIP_COMBO_T3,
            milestone
              ? { volume: AUDIO_NORMAL_COMBO_VOL_T3, rate: AUDIO_NORMAL_COMBO_MILESTONE_RATE }
              : { volume: AUDIO_NORMAL_COMBO_VOL_T3 },
          );
        } else if (tier === 2) sfx(AUDIO_CLIP_COMBO_T2, { volume: AUDIO_NORMAL_COMBO_VOL_T2 });
        else if (tier === 1) sfx(AUDIO_CLIP_COMBO_T1, { volume: AUDIO_NORMAL_COMBO_VOL_T1 });
        return;
      }
      if (tier >= 4) sfx(AUDIO_CLIP_COMBO_T3);
      else if (tier === 3) sfx(AUDIO_CLIP_COMBO_T3);
      else if (tier === 2) sfx(AUDIO_CLIP_COMBO_T2);
      else if (tier === 1) sfx(AUDIO_CLIP_COMBO_T1);
    }),
    // `[WXG-T-1291 · spec §3.5-7]` 飞钟到达闹钟帧（清色奖秒与心流连击加时共用）：真采样 `sfx_time_bonus`。
    bus.on('timer:bonus-arrived', () => sfx(AUDIO_CLIP_TIME_BONUS)),
    // `[WXG-T-1291 · spec §3.5-7]` 结算面板揭晓刷新本关纪录：真采样 `sfx_new_best`（触觉由 HAPTIC_MAP 派生 success）。
    bus.on('clear:new-best', () => sfx(AUDIO_CLIP_NEW_BEST)),
    // [WXG-T-1171 · AV-05 改判 A05-10] `wrong` 断连**任意模式静默**（放错反馈只剩低"咚"
    //         + heavy 震动，原双音同帧糊）。[WXG-T-1166 · TODO-AV-03] 普通模式 `timeout`
    //         静默保留；冲刺 `timeout` 仍播。`combo:break → heavy` 触觉表逐字不动。
    bus.on('combo:break', (payload) => {
      const reason = (payload as { reason?: string }).reason;
      if (reason === 'wrong') return;
      if (reason === 'timeout' && isNormalMode()) return;
      sfx(AUDIO_CLIP_COMBO_BREAK);
    }),
    // A05-D7：首拍由 `timer:urgent` **边沿**驱动，后续每拍由 `timer:tick` 驱动；
    //         同帧两条都到 ⇒ scheduler 入队去重 + 0.9s 限流 ⇒ 仍恰一拍。
    bus.on('timer:urgent', () => sfx(AUDIO_CLIP_URGENT_BEAT)),
    bus.on('timer:tick', (payload) => {
      const remaining = (payload as { remaining: number }).remaining;
      if (remaining <= TIMER_URGENT_T) sfx(AUDIO_CLIP_URGENT_BEAT);
    }),
    // A05-14：每次 `tray:full` 恰 1 次（**不循环**；500ms 呼吸属视觉，互不驱动）。
    // ⛔ v2.0 供料关停（WXG-T-136）：`tray:full` 玩法侧零发射（systems-index §4 作废），
    // 本监听为**死路径保留**——满槽告警视觉改由槽态驱动（view-model 读 `freeSlots`），
    // 不经本事件；供料复活时自动恢复发声。`AUDIO_CLIP_TRAY_FULL` 仍留在 A05-24
    // 19-clip 闭合集内（audio-events §1 未删行，音频域文件本单禁改）。
    bus.on('tray:full', () => sfx(AUDIO_CLIP_TRAY_FULL)),
    bus.on('sprint:stage', () => sfx(AUDIO_CLIP_STAGE)),
    // `[WXG-T-1351 · spec §2.6]` 学徒阶晋升 / 毕业出师事件 → 暖木风铃小和弦。
    bus.on('apprentice:rankup', () => sfx(AUDIO_CLIP_APPRENTICE_RANKUP)),
    // [WXG-T-1185 · Q3=A] 结束边界音：归零边沿（game-over onEnter）恰 1 次中性「时间到」
    // 双音（普通关 + 冲刺终局同边沿，零分支；状态机天然单次 ⇒ 限流 0，判例 = iron_steam）。
    // 触觉 `level:failed → warning`（L71 表）逐字不动；心跳停拍时序（A05-12）零改动。
    bus.on('level:failed', () => sfx(AUDIO_CLIP_TIMEUP)),
    // [WXG-T-1165 · TODO-AV-02] `level:cleared → sfx_clear` 订阅已撤：过关"叮"由
    // `FeedbackFx.onIronDing`（烫熨段 2 终 1050ms / D1 400ms / 快进落点）独占，
    // 消除与 `level:cleared` 0ms 抢跑的同帧双响；事件广播与 payload 零改动。
  ];
}

export interface RewardedAdHandlers {
  onRewarded: () => void;
  onDismissed?: () => void;
  onError?: () => void;
}

/**
 * 激励广告 / 体力弹窗点火单点：`load(placement)` → `show()`（序即真机契约）。
 * 「宿主无广告位」「已在飞」「相位不符」等**降级 / 闸门判据**由调用方先决（属状态机），
 * 本函数只在已决定点火后把两步入服务。
 */
export function fireRewardedAd(ad: RewardedAdProvider, placement: RewardedAdPlacement): void {
  ad.load(placement);
  ad.show();
}

/**
 * 统一激励广告请求入口（A2）：
 * - 真小游戏宿主（`isMiniGame && capabilities.ads`）走原子化 `AdService.showRewarded(placement)`；
 * - Node / Web harness 等非小游戏宿主继续走 `services.rewardedAd` 既有事件流以兼容测试替身。
 */
export function requestRewardedAd(
  services: GameServices,
  placement: RewardedAdPlacement,
  handlers: RewardedAdHandlers,
): void {
  const adService = services.platform.isMiniGame ? services.capabilities?.ads : undefined;
  if (adService) {
    void adService.showRewarded(placement).then(
      (outcome) => {
        if (outcome.status === 'rewarded') {
          handlers.onRewarded();
        } else if (outcome.status === 'skipped') {
          handlers.onDismissed?.();
        } else {
          handlers.onError?.();
        }
      },
      () => {
        handlers.onError?.();
      },
    );
    return;
  }
  fireRewardedAd(services.rewardedAd, placement);
}

/**
 * 分享卡配图（WXG-T-590）：仓内正本 = `games/beads/share/share-card.jpg`（640×512 · 5:4，
 * 云端 qwen-image-3.0 出图，生成史见 `design/art/proposals/share-card-20261107/`）。
 * 构建期由 `tools/scripts/build-cocos.mjs::stageShareAssets` 拷到产物**根目录同名文件**
 * （Cocos 依赖分析不认运行期字符串路径 ⇒ 图放 `assets/` 会被剔除或落进 uuid 分桶）。
 * 微信 `shareAppMessage.imageUrl` 接受**代码包内相对路径** ⇒ 此处只写文件名。
 * `[WXG-T-1187]` 常量单源已上移 `config/tuning/poster.ts::SHARE_IMAGE_REL`（海报导出
 * 兜底轨与本静态轨共用），此处只余注释锚。
 */

/**
 * 分享透传（WXG-T-405）：直接交给平台层 `services.share?.()`，宿主无分享能力（Node/harness）
 * 时静默 noop，分享抛错一律吞掉（⛔ 分享失败不得打断玩法）。
 *
 * 卡片内容：标题读 `COPY_TOKENS.share_title`（WXG-T-589，设计表 `tokens.md §7` 已登记，
 * ⛔ 不在本模块散落字面）；配图走 `SHARE_IMAGE_REL`（WXG-T-590）。
 */
export function fireShare(services: GameServices): void {
  const share = services.share;
  if (!share) return;
  try {
    share({ title: COPY_TOKENS.share_title, imageUrl: SHARE_IMAGE_REL });
  } catch {
    /* ignore */
  }
}

// ───────────────── [WXG-T-1191 · TODO-MT-05] 统一 IAA 漏斗 + 自然断点插屏频控

/** IAA 激励漏斗阶段（§4 v2.16：`iaa:offer/click/rewarded/dismissed/error`）。 */
export type IaaFunnelStage = 'offer' | 'click' | 'rewarded' | 'dismissed' | 'error';

/** 激励漏斗 payload（`dismissed` / `error` 腿无 `coins`）。 */
export interface IaaFunnelPayload {
  readonly placement: string;
  readonly levelId?: string;
  readonly styleId?: string;
  readonly coins?: number;
}

/** 插屏评估结果 payload（§4 v2.16 `iaa:interstitial`，每次评估/尝试恰 1 条）。 */
export interface IaaInterstitialPayload {
  readonly placement: string;
  readonly trigger: string;
  readonly shown: boolean;
  readonly reason: string;
}

/** 漏斗点火单点：`iaa:<stage>` 广播（AnalyticsFeature 侧透传，本模块不查能力）。 */
export function emitIaaFunnel(
  events: EventBus<EventMap>,
  stage: IaaFunnelStage,
  payload: IaaFunnelPayload,
): void {
  events.emit(`iaa:${stage}`, payload);
}

export function emitIaaInterstitial(
  events: EventBus<EventMap>,
  payload: IaaInterstitialPayload,
): void {
  events.emit('iaa:interstitial', payload);
}

/**
 * 插屏点火（与 {@link requestRewardedAd} 同族降级口径）：仅小游戏宿主且有
 * `showInterstitial` 能力时点火；无能力 / 抛错 / reject 一律 `onDone(false)`，
 * **永不阻断游戏流转**。回调在微任务或同步发生，调用方不得依赖其时序。
 */
export function requestInterstitialAd(
  services: GameServices,
  placement: string,
  onDone: (shown: boolean) => void,
): void {
  const ads = services.platform.isMiniGame ? services.capabilities?.ads : undefined;
  if (!ads?.showInterstitial) {
    onDone(false);
    return;
  }
  try {
    void ads.showInterstitial(placement).then(
      (shown) => onDone(Boolean(shown)),
      () => onDone(false),
    );
  } catch {
    onDone(false);
  }
}

/**
 * 自然断点插屏纯频控状态机（§3.11 v2.16 Q3=A 冻结三常量）。零引擎依赖、零 IO；
 * 时钟注入（同 `MetaState` 判例）。评估与展示解耦：`evaluate` 只读，`markShown`
 * 仅在插屏**真实展示成功**后调用。
 */
export class InterstitialPacer {
  private readonly _clock: () => number;
  private readonly _minClears: number;
  private readonly _levelInterval: number;
  private readonly _cooldownMs: number;
  /** 账号累计普通过关数（构造可用已通关数初始化，防新 session 重置新手保护）。 */
  private _totalClears: number;
  private _clearsSinceLast: number;
  /** 上次插屏/激励发奖时刻；`-Infinity` = 从未（首次评估天然过冷却门）。 */
  private _lastAdMs: number;

  constructor(options: {
    readonly clock: () => number;
    readonly minClears?: number;
    readonly levelInterval?: number;
    readonly cooldownSec?: number;
    readonly totalClears?: number;
  }) {
    this._clock = options.clock;
    this._minClears = options.minClears ?? INTERSTITIAL_MIN_CLEARS;
    this._levelInterval = options.levelInterval ?? INTERSTITIAL_LEVEL_INTERVAL;
    this._cooldownMs = (options.cooldownSec ?? INTERSTITIAL_COOLDOWN_SEC) * 1000;
    this._totalClears = options.totalClears ?? 0;
    this._clearsSinceLast = 0;
    this._lastAdMs = -Infinity;
  }

  /** 普通关过关记账（`level:cleared` 且 `mode === 'normal'` 时由壳层调用）。 */
  recordNormalClear(): void {
    this._totalClears += 1;
    this._clearsSinceLast += 1;
  }

  /** 任意激励视频看完发奖 ⇒ 重置冷却（§3.11 v2.16 协同注）。 */
  recordRewardedAd(): void {
    this._lastAdMs = this._clock();
  }

  /** 三门顺序裁决：新手保护 → 过关间隔 → 冷却（只读，零副作用）。 */
  evaluate():
    | { readonly allowed: true }
    | { readonly allowed: false; readonly reason: 'newbie' | 'interval' | 'cooldown' } {
    if (this._totalClears < this._minClears) return { allowed: false, reason: 'newbie' };
    if (this._clearsSinceLast < this._levelInterval) return { allowed: false, reason: 'interval' };
    if (this._clock() - this._lastAdMs < this._cooldownMs) return { allowed: false, reason: 'cooldown' };
    return { allowed: true };
  }

  /** 插屏真实展示成功记账。 */
  markShown(): void {
    this._clearsSinceLast = 0;
    this._lastAdMs = this._clock();
  }
}
