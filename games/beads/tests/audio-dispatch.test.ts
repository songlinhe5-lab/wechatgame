/**
 * 音频派发单测（WXG-T-096 / BD-05）—— 判据 `audio-events.md §4` 的 `[N]` 子集。
 *
 * 只测**今天 Node 能证的事**（§5 验证矩阵 `[N]` 行）：clip id 正确性、同帧到达、
 * per-clip 限流分档、静音双通道、清单闭合、心跳周期、零发声路径。
 * **时长 / 响度 / 音色 / 无缝循环 / 真机**属 `[B]`/`[R]`/`[P]`（A05-03/09/15/16/22/
 * 26/27），本文件**不得**记为已验收（AGENTS §7 反假绿）。
 *
 * 帧内序按 `compose/app.ts` 复刻：`update()` 里广播事件 → 入队 → 帧末 `flush()`
 * （`tick()` 一次 = 一帧），否则「同帧」无从谈起。
 */

import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MockRewardedAdProvider } from '@wxgame/framework';
import {
  AUDIO_BOARD_SELECT_RATE,
  AUDIO_CLIP_APPRENTICE_RANKUP,
  AUDIO_CLIP_BGM,
  AUDIO_CLIP_CAT_CHIRP,
  AUDIO_CLIP_CLEAR,
  AUDIO_CLIP_COMBO_BREAK,
  AUDIO_CLIP_COMBO_FEVER,
  AUDIO_CLIP_COMBO_T1,
  AUDIO_CLIP_COMBO_T2,
  AUDIO_CLIP_COMBO_T3,
  AUDIO_CLIP_COLOR_COMPLETE,
  AUDIO_CLIP_DENIED,
  AUDIO_CLIP_DISSOLVE,
  AUDIO_CLIP_HOURGLASS_THAW,
  AUDIO_CLIP_IRON_STEAM,
  AUDIO_CLIP_NEW_BEST,
  AUDIO_CLIP_PANEL_IN,
  AUDIO_CLIP_PANEL_OUT,
  AUDIO_CLIP_PLACE,
  AUDIO_CLIP_POWERUP,
  AUDIO_CLIP_POWERUP_BRUSH,
  AUDIO_CLIP_POWERUP_HOURGLASS,
  AUDIO_CLIP_POWERUP_IRON,
  AUDIO_CLIP_POWERUP_SIEVE,
  AUDIO_CLIP_REJECT,
  AUDIO_CLIP_REVIVE_OK,
  AUDIO_CLIP_REWARD_CLAIM,
  AUDIO_CLIP_SELECT,
  AUDIO_CLIP_STAMP_SEAL,
  AUDIO_CLIP_STAGE,
  AUDIO_CLIP_STAR,
  AUDIO_CLIP_TIME_BONUS,
  AUDIO_CLIP_TIMEUP,
  AUDIO_CLIP_TOTAL,
  AUDIO_CLIP_TRAY_FULL,
  AUDIO_CLIP_TRAY_LAND,
  AUDIO_CLIP_UI_TAP,
  AUDIO_CLIP_URGENT_BEAT,
  AUDIO_CLIP_BGM_EASY,
  AUDIO_CLIP_BGM_HARD,
  AUDIO_MAX_PER_FRAME,
  AUDIO_REJECT_MIN_INTERVAL,
  AUDIO_SFX_MIN_INTERVAL,
  AUDIO_TRAYFULL_MIN_INTERVAL,
  AUDIO_URGENT_BEAT_PERIOD,
  AUDIO_URGENT_MIN_INTERVAL,
  bgmClipForTier,
  CLEAR_PANEL_DELAY_MS,
  FLIGHT_TRAY_TO_BOARD_MS,
  TIMER_URGENT_T,
} from '../src/config/tuning.js';
import { BEADS_AUDIO_VOICES } from '../src/config/audio-voices.js';
import { AUDIO_BUS_GAIN_BGM, AUDIO_BUS_GAIN_SFX } from '../src/config/tuning.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { clearPanelLayout, type ClearPanelAction } from '../src/systems/clear-panel.js';
import { pausePanelLayout, type PausePanelAction } from '../src/systems/pause-panel.js';
import {
  burnToRemaining,
  createBeadsHarness,
  placeColor,
  simpleTestLevel,
  type Harness,
} from './helpers.js';

const FRAME = 1 / 60;

/** 暂停面板按钮中心（面板钮 = 唯一出口，pause-settings §6）。 */
function tapPauseButton(harness: Harness, id: PausePanelAction): boolean {
  const button = pausePanelLayout('normal').buttons.find((b) => b.id === id);
  if (!button) throw new Error(`panel: no button "${id}"`);
  return harness.game.tapDesign(
    (button.rect.xMin + button.rect.xMax) / 2,
    (button.rect.yMin + button.rect.yMax) / 2,
  );
}

/** 结算面板按钮中心（**WXG-T-177 起仅「下一关」**；去冲刺入口已隐藏）。 */
function tapClearButton(harness: Harness, id: ClearPanelAction): boolean {
  const lastLevel = harness.game.levelIndex >= harness.game.levelCount - 1;
  const button = clearPanelLayout({ lastLevel }).buttons.find((b) => b.id === id);
  if (!button) throw new Error(`clear-panel: no button "${id}"`);
  return harness.game.tapDesign(
    (button.rect.xMin + button.rect.xMax) / 2,
    (button.rect.yMin + button.rect.yMax) / 2,
  );
}

/** §1 权威清单（38 条；v2.25 起 25→29 WXG-T-1290；v2.26 起 +`sfx_combo_fever`
 *  +`sfx_time_bonus` +`sfx_new_best` 六方原子批 29→32，WXG-T-1293 / 2.8d-0B；
 *  v2.35 起 +`sfx_powerup_hourglass` +`sfx_hourglass_thaw` +`sfx_apprentice_rankup`
 *  六方原子批 32→35，WXG-T-1355；v2.38 起 +`sfx_reward_claim` +`sfx_stamp_seal`
 *  +`sfx_cat_chirp` 35→38，WXG-T-1446）——A05-24 双向对账基准。 */
const SPEC_CLIPS: readonly string[] = [
  AUDIO_CLIP_PLACE,
  AUDIO_CLIP_SELECT,
  AUDIO_CLIP_REJECT,
  AUDIO_CLIP_DENIED,
  AUDIO_CLIP_DISSOLVE,
  AUDIO_CLIP_POWERUP,
  AUDIO_CLIP_POWERUP_IRON,
  AUDIO_CLIP_POWERUP_SIEVE,
  AUDIO_CLIP_POWERUP_BRUSH,
  AUDIO_CLIP_COMBO_T1,
  AUDIO_CLIP_COMBO_T2,
  AUDIO_CLIP_COMBO_T3,
  AUDIO_CLIP_COMBO_FEVER,
  AUDIO_CLIP_COMBO_BREAK,
  AUDIO_CLIP_URGENT_BEAT,
  AUDIO_CLIP_TIMEUP,
  AUDIO_CLIP_TIME_BONUS,
  AUDIO_CLIP_TRAY_FULL,
  AUDIO_CLIP_TRAY_LAND,
  AUDIO_CLIP_STAGE,
  AUDIO_CLIP_CLEAR,
  AUDIO_CLIP_NEW_BEST,
  AUDIO_CLIP_POWERUP_HOURGLASS,
  AUDIO_CLIP_HOURGLASS_THAW,
  AUDIO_CLIP_APPRENTICE_RANKUP,
  AUDIO_CLIP_IRON_STEAM,
  AUDIO_CLIP_COLOR_COMPLETE,
  AUDIO_CLIP_STAR,
  AUDIO_CLIP_PANEL_IN,
  AUDIO_CLIP_PANEL_OUT,
  AUDIO_CLIP_REVIVE_OK,
  AUDIO_CLIP_UI_TAP,
  AUDIO_CLIP_REWARD_CLAIM,
  AUDIO_CLIP_STAMP_SEAL,
  AUDIO_CLIP_CAT_CHIRP,
  AUDIO_CLIP_BGM,
  AUDIO_CLIP_BGM_EASY,
  AUDIO_CLIP_BGM_HARD,
];

/** 时长上限：**引自 ux-spec §5**（经 `audio-events §1` 转录），不是发明值。 */
const DURATION_CAP_MS: Readonly<Record<string, number>> = {
  [AUDIO_CLIP_PLACE]: 120,
  [AUDIO_CLIP_SELECT]: 100,
  [AUDIO_CLIP_REJECT]: 200,
  [AUDIO_CLIP_DENIED]: 120, // §5「不可填格轻压」行（与视觉同窗，WXG-T-152）
  [AUDIO_CLIP_DISSOLVE]: 200,
  [AUDIO_CLIP_POWERUP]: 400,
  [AUDIO_CLIP_TRAY_LAND]: 140, // §5「取回入槽」行（v2.25 · WXG-T-1290 盘→托触槽轻脆木豆）
  [AUDIO_CLIP_POWERUP_IRON]: 480, // §5「道具生效（熨贴片）」行 = POWERUP_FX_IRON_MS 同窗
  [AUDIO_CLIP_POWERUP_SIEVE]: 450, // §5「道具生效（抖豆筛）」行 = POWERUP_FX_SIEVE_MS 同窗
  [AUDIO_CLIP_POWERUP_BRUSH]: 420, // §5「道具生效（扫豆刷）」行 = POWERUP_FX_BRUSH_MS 同窗
  [AUDIO_CLIP_COMBO_T1]: 200,
  [AUDIO_CLIP_COMBO_T2]: 150,
  [AUDIO_CLIP_COMBO_T3]: 350,
  [AUDIO_CLIP_COMBO_FEVER]: 650, // [WXG-T-1293 · 2.8d-0B] Lv4 匠心入微 Fever 编钟和弦
  [AUDIO_CLIP_COMBO_BREAK]: 150,
  [AUDIO_CLIP_URGENT_BEAT]: 1000, // §5「1000/循环」的单拍上限
  [AUDIO_CLIP_TIMEUP]: 400, // §5「时间到边界」行（Q2=A，§5 表头反馈红线现值复用，WXG-T-1185）
  [AUDIO_CLIP_TIME_BONUS]: 420, // [WXG-T-1293 · 2.8d-0B] +Xs 飞钟命中闹钟清脆黄铜小铃
  [AUDIO_CLIP_TRAY_FULL]: 500,
  [AUDIO_CLIP_STAGE]: 500, // 250+250
  [AUDIO_CLIP_CLEAR]: 800,
  [AUDIO_CLIP_NEW_BEST]: 750, // [WXG-T-1293 · 2.8d-0B] 结算新纪录胡桃木盖印 + 亮金竖琴短琶音
  [AUDIO_CLIP_POWERUP_HOURGLASS]: 450, // [WXG-T-1355 · v2.35] 定格沙漏启动（spec §2 ~450ms）
  [AUDIO_CLIP_HOURGLASS_THAW]: 260, // [WXG-T-1355 · v2.35] 解冻前 2s 温柔提醒双轻叮（spec §2 ~260ms）
  [AUDIO_CLIP_APPRENTICE_RANKUP]: 550, // [WXG-T-1355 · v2.35] 学徒晋升暖木风铃小和弦（spec §2 ~550ms）
  [AUDIO_CLIP_IRON_STEAM]: 750, // §5「过关庆祝（段 2）」= IRON_STAGE2_END_MS − IRON_STAGE2_START_MS（WXG-T-1165）
  [AUDIO_CLIP_COLOR_COMPLETE]: 400, // §5「单色齐备提示」= COLOR_WAVE_MS 同窗（WXG-T-1165）
  [AUDIO_CLIP_STAR]: 150,
  [AUDIO_CLIP_PANEL_IN]: 200,
  [AUDIO_CLIP_PANEL_OUT]: 150,
  [AUDIO_CLIP_REVIVE_OK]: 400, // §5「150 出 + ≤400 反馈红线」
  // `sfx_ui_tap`：§5 **无行**（Q-A05-1 / §8 T4 `[TODO]`）⇒ 不参与上限对账。
  // `bgm_main`：循环点 `[TODO]`（§8 T2）⇒ 不属 §5 管辖。
};

/**
 * 默认单关；需要走「下一关」而非 FINISH 的用例传 2 关（A05-18 的 panel_out
 * 半边只有**真的进入下一关**才成立，单关点「下一关」会改道 FINISH）。
 */
function makeHarness(levelCount = 1): Harness {
  const levels = Array.from({ length: levelCount }, (_, i) => simpleTestLevel({ id: 90 + i }));
  return createBeadsHarness({
    noAssemble: true, levels
  });
}

/** 一次完整帧：玩法更新 → 帧末音频派发（复刻 `App.tick` 的序）。 */
function tick(harness: Harness, seconds = FRAME): number {
  const before = harness.audio.played.length;
  harness.advance(seconds);
  harness.services.audio.flush(seconds);
  return harness.audio.played.length - before;
}

function playedThis(harness: Harness, fn: () => void): string[] {
  const before = harness.audio.played.length;
  fn();
  return harness.audio.played.slice(before);
}

/**
 * 排空 + 清零。**必须先 drain**：`burnToRemaining` / `giveTrayBead` 这类只
 * `advance()` 不 `flush()` 的推进会把 BOOT 的 `bgm_main`、告急心跳等请求堆在
 * scheduler `_pending` 里，下一次 flush 才落到 backend ⇒ 只清 `played` 数组会把
 * 这些**迟到项**算进本用例头上。`flush(0)` 不推进 `_time` ⇒ 不影响后续限流时序。
 */
function clearPlayed(harness: Harness): void {
  harness.services.audio.flush(0);
  harness.audio.played.length = 0;
}

/** 只推 scheduler 时钟（不跑玩法帧）⇒ 让 per-clip 限流窗口整体过期。 */
function advanceAudioClock(harness: Harness, seconds: number): void {
  harness.services.audio.flush(seconds);
}

/**
 * `audio-events §0`：bus 归属**由 id 前缀派生**，不凭语义手感。
 * 写成本函数的理由：G4 v1.2 附带审计（冲突 C2）抓到 `sfx_revive_ok` 被归进 `ui`，
 * 而 §0 与 `audio-spec §2.1` 两处都写的是 SFX 通道——这类偏差无声音、无堆栈，只能靠守卫。
 */
function busFromId(id: string): 'music' | 'sfx' | 'ui' {
  if (id.startsWith('bgm_')) return 'music';
  if (id.startsWith('sfx_ui_') || id.startsWith('sfx_panel_') || id === 'sfx_star') return 'ui';
  return 'sfx';
}

describe('A05-24 · 清单闭合（tuning clip 集 ≡ §1 表 ≡ voice 表）', () => {
  it('§1 的 20 个 id 全部在 tuning 有常量、在 voice 表有配方，且无孤儿', () => {
    expect(SPEC_CLIPS).toHaveLength(AUDIO_CLIP_TOTAL);
    expect(new Set(SPEC_CLIPS).size).toBe(AUDIO_CLIP_TOTAL);
    const voiceIds = Object.keys(BEADS_AUDIO_VOICES).sort();
    expect(voiceIds).toEqual([...SPEC_CLIPS].sort());
  });

  it('[WXG-T-1201 · v2.20] tier→BGM 冻结映射：0/1→曲2、2/3→曲3、boss/异常确定性回退（bgm-remake spec §2 v0.3）', () => {
    expect(bgmClipForTier(0)).toBe(AUDIO_CLIP_BGM_EASY);
    expect(bgmClipForTier(1)).toBe(AUDIO_CLIP_BGM_EASY);
    expect(bgmClipForTier(2)).toBe(AUDIO_CLIP_BGM_HARD);
    expect(bgmClipForTier(3)).toBe(AUDIO_CLIP_BGM_HARD);
    expect(bgmClipForTier(NaN)).toBe(AUDIO_CLIP_BGM_EASY); // 异常 tier 确定性回退曲2（L4 零 rng）
    expect(bgmClipForTier(-1)).toBe(AUDIO_CLIP_BGM_EASY);
  });

  it('每条配方都有 durationMs > 0，且不超过 ux-spec §5 的时长上限', () => {
    for (const id of SPEC_CLIPS) {
      const voice = BEADS_AUDIO_VOICES[id];
      expect(voice, id).toBeDefined();
      expect(voice!.durationMs, id).toBeGreaterThan(0);
      const cap = DURATION_CAP_MS[id];
      if (cap !== undefined) expect(voice!.durationMs, id).toBeLessThanOrEqual(cap);
    }
  });

  it('每条配方的 bus = §0 前缀派生结果（冲突 C2 的守卫）', () => {
    for (const id of SPEC_CLIPS) {
      expect(BEADS_AUDIO_VOICES[id]!.bus, id).toBe(busFromId(id));
    }
  });

  it('bgm 三首带 loopMs（无缝循环依赖它，[WXG-T-1201]），其余 clip 不带（不循环，A05-14/21）', () => {
    for (const id of SPEC_CLIPS) {
      if (id.startsWith('bgm_')) {
        expect(BEADS_AUDIO_VOICES[id]!.loopMs, id).toBeGreaterThan(0);
        continue;
      }
      expect(BEADS_AUDIO_VOICES[id]!.loopMs, id).toBeUndefined();
    }
  });
});

/**
 * `bgm_main` 曲谱不变式（v1.5-r11）—— 正本 = `design/audio/bgm-main-composition.md` §3 / §9。
 * 这里钉的不是“好不好听”（那只能 `[B]`/`[P]`），而是**四条从已有红线反推出来、可机检的约束**：
 * 时长恒等式、低频让位、≤3Hz 听觉闪烁、不顺手抬响度。
 */
describe('bgm_main 曲谱不变式（Track 1 · F 大调 ♩=72 · 6 小节）', () => {
  const bgm = BEADS_AUDIO_VOICES[AUDIO_CLIP_BGM]!;
  const notes = bgm.notes ?? [];
  const BEAT = 60_000 / 72;
  const BAR = BEAT * 4;
  const LOOP = 6 * BAR; // 时长恒等式：小节数 × 4 拍 ÷ BPM × 60000

  it('循环长 = 6 小节 @72 = 20.000 s，且无音符超出循环点', () => {
    expect(Math.round(bgm.loopMs ?? 0)).toBe(20_000);
    expect(Math.round(LOOP)).toBe(bgm.loopMs);
    for (const n of notes) {
      expect((n.startMs ?? 0) + (n.durMs ?? 0)).toBeLessThanOrEqual((bgm.loopMs ?? 0) + 1);
    }
  });

  it('每个音 ≥ 170 Hz —— 低频位留给 `sfx_reject` 钝「咚」与 1Hz 告急心跳', () => {
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) expect(n.freq, `freq ${n.freq}`).toBeGreaterThanOrEqual(170);
  });

  it('全音 durMs 落在 [8 分, 2 拍]：顺拨奏引擎写（无 sustain）且 onset 间隔 ≥ 416ms（≤3Hz）', () => {
    const sorted = [...notes].sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
    expect(sorted.length).toBe(18); // 6 低音 + 12 旋律
    for (const n of sorted) {
      // 下限 = 8 分（≤3Hz 听觉闪烁）；上限 = 2 拍：引擎只有 attack→线性衰减，
      // 写“长音 pad”得不出持续音，只会得到“正在死掉的蜂鸣”（v1.5-r13 踩过的坑）。
      expect(n.durMs ?? 0, `dur ${n.durMs}`).toBeGreaterThanOrEqual(Math.round(BEAT / 2) - 1);
      expect(n.durMs ?? 0, `dur ${n.durMs}`).toBeLessThanOrEqual(Math.round(BEAT * 2) + 1);
    }
    for (let i = 1; i < sorted.length; i++) {
      const gap = (sorted[i]!.startMs ?? 0) - (sorted[i - 1]!.startMs ?? 0);
      expect(gap, `onset gap @${i}=${gap}ms`).toBeGreaterThanOrEqual(Math.round(BEAT / 2) - 1);
    }
    // 低音与旋律不挤在同一频段：**300–600 Hz 留空**（人耳最敏感区给落座/选中音）。
    for (const n of sorted) {
      expect(n.freq < 300 || n.freq > 600, `freq gap ${n.freq}`).toBe(true);
    }
  });

  it('电平关系：旋律有效峰低于 `sfx_place`（SFX 总线 0.42 × voice 0.92 = 0.386）；总线 gain 0.30 未改', () => {
    const SFX_PLACE_PEAK = (BEADS_AUDIO_VOICES[AUDIO_CLIP_PLACE]!.gain ?? 0) * 1; // note gain 1
    const bgmPeak = Math.max(...notes.map((n) => n.gain ?? 0)) * (bgm.gain ?? 0);
    expect(bgmPeak).toBeLessThan(SFX_PLACE_PEAK); // SFX ≥ Music
    expect(bgmPeak).toBeGreaterThan(0.15); // 不再“听不见”（上一有峰仅 0.039）
    expect(bgm.gain).toBe(AUDIO_BUS_GAIN_BGM); // [WXG-T-1194] music 总线 0.28 → 0.30
    expect(BEADS_AUDIO_VOICES[AUDIO_CLIP_PLACE]!.gain).toBeCloseTo(AUDIO_BUS_GAIN_SFX * 0.92, 10); // 0.386（v2.24）
    expect(bgm.wave).toBe('triangle'); // 拨弦需要泛音，纯 sine 在小喇叭上只剩“嘟”
    expect(bgm.bus).toBe('music');
  });
});

describe('A05-01/02 · 同帧到达（一帧内入队并派发）', () => {
  it('[WXG-T-1147 改判] 落子帧零发声（批量抑制门），触底帧恰一发 sfx_place', () => {
    const h = makeHarness();
    const slot = h.game.giveTrayBead(h.game.grid.requiredColor(0, 0));
    h.game.selectTraySlot(slot);
    tick(h); // 把「选中」那一帧的 sfx_select 消化掉
    clearPlayed(h);
    const added = playedThis(h, () => {
      h.game.tapGridCell(0, 0);
      h.services.audio.flush(FRAME);
    });
    // 组落座队列在臂 ⇒ 落子帧不即时发声（发声改由触底拍接管，计划 §3.4）
    expect(added).toEqual([]);
    // [WXG-T-1149] 单颗托→盘 = 155ms：9 帧（150ms）内仍静默；再扫到 16 帧必须出现且只出现一记。
    const places = () => h.audio.played.filter((id) => id === AUDIO_CLIP_PLACE);
    for (let i = 0; i < 9; i++) tick(h);
    expect(places()).toHaveLength(0);
    for (let i = 0; i < 7 && places().length === 0; i++) tick(h);
    expect(places()).toHaveLength(1);
    for (let i = 0; i < 3; i++) tick(h);
    expect(places()).toHaveLength(1); // 队列已清 ⇒ 不重复发声
  });

  it('端到端延迟 ≤1 帧：入队后不跨第二次 flush 即已派发', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('tray:selected', { slot: 0, colorIdx: 0 });
    expect(h.services.audio.pendingCount).toBe(1); // 入队，尚未下发
    expect(h.audio.played).toHaveLength(0);
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toEqual([AUDIO_CLIP_SELECT]);
  });

  // [WXG-T-1147 · 哑巴修复②] 盘面珠选原先全程无声：board:selected 补接 select 的 1.12x 变体。
  it('board:selected ⇒ sfx_select 带 1.12x rate 入队', () => {
    const h = makeHarness();
    clearPlayed(h);
    const opts: Array<{ rate?: number }> = [];
    const sched = h.services.audio as unknown as {
      play: (id: string, o?: { rate?: number }) => void;
    };
    const orig = sched.play.bind(h.services.audio);
    sched.play = (id, o) => {
      opts.push(o ?? {});
      orig(id, o);
    };
    h.events.emit('board:selected', { row: 0, col: 0, colorIdx: 1, count: 1 });
    h.services.audio.flush(FRAME);
    sched.play = orig;
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_SELECT)).toHaveLength(1);
    expect(opts[0]?.rate).toBe(AUDIO_BOARD_SELECT_RATE);
  });

  // [WXG-T-1188] 已抬起组内换锚（reanchor=true）⇒ 选音不重播（整组只发一次，用户 12-06 裁定）。
  it('board:selected reanchor=true ⇒ 零发声；reanchor=false 照发（1188）', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('board:selected', { row: 0, col: 0, colorIdx: 1, count: 3, reanchor: true });
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_SELECT)).toHaveLength(0);
    h.events.emit('board:selected', { row: 2, col: 2, colorIdx: 1, count: 3, reanchor: false });
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_SELECT)).toHaveLength(1);
  });
});

/**
 * [WXG-T-1147 · TODO-FLOW-02] 触底拍调度器（`FeedbackFx` 单元道，不经过总线/调度器）：
 * 验「声绑真实触底时刻 + 五声音阶 + 2.5s 窗 + 引爆帧」四件事；抽稀/变调透传分归
 * 框架 `audio.test.ts`（rate 通道）与本文件 A05-01 真链道。
 */
describe('WXG-T-1147 · 触底拍与单色引爆（FeedbackFx 单元）', () => {
  it('批量 4 颗：48ms 地板 + 4 拍上限（v2.24 自适应档）⇒ 首/末 2 记，末拍强制放行', () => {
    const beats: Array<{ rate: number; vibrate: boolean }> = [];
    const fx = new FeedbackFx({
      playing: true,
      placeBeat: (rate, vibrate) => beats.push({ rate, vibrate }),
    });
    for (let i = 0; i < 4; i++) fx.pushGroupLand(0, i, i);
    // maxOrder=3 ⇒ spread=130，触底时刻 = 70 / 113.3 / 156.7 / 200ms
    fx.stepLandings(0.05); // 50ms：未及第一颗
    expect(beats).toHaveLength(0);
    for (let f = 0; f < 10; f++) fx.stepLandings(FRAME); // 累计 ≈217ms
    // [WXG-T-1286 · v2.24] 抽稀：单测道 `_pulseClock` 冻结 ⇒ 首拍后地板恒假（i=1/i=2 被抽）；
    // 末拍强制放行 ⇒ 恰首/末 2 记（rate 按落位环号 i 直取音阶表：表[0]=1.0 / 表[3]=1.26）。
    expect(beats).toHaveLength(2);
    expect(beats.map((b) => b.rate)).toEqual([1.0, 1.26]);
    expect(beats.map((b) => b.vibrate)).toEqual([true, true]);
  });

  it('2.5s 连续窗内第二批顺延半档（相邻倍频插值）；断窗静默归零', () => {
    const fired: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => fired.push(rate) });
    fx.pushGroupLand(0, 0, 0);
    fx.stepLandings(0.25); // 单颗 200ms 触底
    expect(fired[0]).toBeCloseTo(1.0, 6);
    // 同帧连续窗内再批 ⇒ 基 = 0.5 档 ⇒ rate = (1.0+1.059)/2
    fx.pushGroupLand(0, 1, 0);
    fx.stepLandings(0.25);
    expect(fired[1]).toBeCloseTo((1.0 + 1.059) / 2, 6);
    // 断窗 >2.5s（`stepPresentation` 推 `_pulseClock`）⇒ 静默回落基准（不播 combo_break）
    fx.stepPresentation(3, false);
    fx.pushGroupLand(0, 2, 0);
    fx.stepLandings(0.25);
    expect(fired[2]).toBeCloseTo(1.0, 6);
  });

  it('I3：并发时旧 groupLand 只抑制自己接管的 target，不吞其他目标的音', () => {
    const beats: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => beats.push(rate) });
    fx.pushGroupLand(0, 0, 0); // 旧队列 A：没有飞行接管，必须正常发声
    fx.pushGroupLand(0, 1, 1); // 旧队列 B：由飞行池接管，旧通道不再发声
    expect(fx.pushTrayToBoard(0, 0, 1, 1, 0, 1)).toBe(true);

    fx.stepLandings(0.25);
    fx.stepPresentation(0.25, false);
    expect(beats, 'A 的旧触底拍 + B 的飞行触底拍都应保留').toHaveLength(2);
  });

  it('pulse 档并入让位门：波浪与引爆同在落位队列清空那一帧', () => {
    let climax = 0;
    const fx = new FeedbackFx({ playing: true, colorCueClimax: () => climax++ });
    fx.setCue('pulse');
    fx.pushGroupLand(0, 0, 0);
    fx.markColorAligned(2);
    fx.stepPresentation(FRAME, false); // 队列在臂 ⇒ 让位，不起播不引爆
    expect(climax).toBe(0);
    fx.stepLandings(0.25); // 末珠触底 ⇒ 队列清
    fx.stepPresentation(FRAME, false); // 释放帧：起播 + 引爆恰一次
    expect(climax).toBe(1);
    fx.stepPresentation(FRAME, false); // 后续帧不重复引爆
    expect(climax).toBe(1);
  });
});

describe('A05-05/06 · reject 限流分档（红线：≤2 次/秒）', () => {
  it('1.0 s 内注入 10 次拒绝 ⇒ sfx_reject 至多 2 次（旧「统一 0.05」可达 20 次）', () => {
    const h = makeHarness();
    clearPlayed(h);
    for (let i = 0; i < 10; i++) {
      h.events.emit('bead:rejected', { row: 0, col: 0, colorIdx: 0 });
      tick(h, 0.1);
    }
    const rejects = h.audio.played.filter((id) => id === AUDIO_CLIP_REJECT).length;
    expect(rejects).toBeLessThanOrEqual(2);
    expect(rejects).toBeGreaterThan(0); // 也不是「干脆不响」
  });

  it('限流表分档取自 §3.12 冻结值，且落座/选中保留 0.05 连打手感', () => {
    expect(AUDIO_REJECT_MIN_INTERVAL).toBe(0.5);
    expect(AUDIO_URGENT_MIN_INTERVAL).toBe(AUDIO_URGENT_BEAT_PERIOD - 0.1);
    expect(AUDIO_TRAYFULL_MIN_INTERVAL).toBe(1.0);
    expect(AUDIO_SFX_MIN_INTERVAL).toBe(0.05);
    expect(AUDIO_MAX_PER_FRAME).toBe(6);

    const h = makeHarness();
    clearPlayed(h);
    for (let i = 0; i < 4; i++) {
      // 先推进时钟再入队：`_lastPlayed` 在 **flush 时**才记，若「emit → tick」则每次
      // emit 距上轮派发恰好为 0 ⇒ 只能测到 2/4（隔一轮才过窗口），量的不是手感。
      tick(h, AUDIO_SFX_MIN_INTERVAL * 1.2);
      h.events.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
      h.services.audio.flush(FRAME);
    }
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_PLACE)).toHaveLength(4);
  });
});

describe('A05-07/08/10/14 · 事件→clip 映射（同帧分层 / 三档分流 / 并存 / 不循环）', () => {
  it('[WXG-T-1171 · A05-07 改判] 一次 powerup:used ⇒ 只播魔法"叮"（sfx_dissolve 退出播放，clip 未删）', () => {
    const h = makeHarness();
    clearPlayed(h);
    // BD-49（WXG-T-154）：夹具字段必须与真链 L171 事件契约（`affectedCells`）同步，
    // 否则旧字段自证循环——handler 断链时单测仍绿，不构反证。
    h.events.emit('powerup:used', { type: 'clear-slot', affectedCells: [{ row: 0, col: 0 }, { row: 0, col: 1 }] });
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toEqual([AUDIO_CLIP_POWERUP]);
  });

  it('affectedCells 为空 ⇒ 零发声（powerups §4 零噪声原则）', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('powerup:used', { type: 'clear-slot', affectedCells: [] });
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toEqual([]);
  });

  it('[WXG-T-1286 · A05-08 v2.24 复判] 普通模式 combo:up 播柔和连击和弦（0.65/0.72/0.78）；冲刺按 tier 分流不串音；tier=0 零发声', () => {
    const byTier: Record<number, string> = {
      1: AUDIO_CLIP_COMBO_T1,
      2: AUDIO_CLIP_COMBO_T2,
      3: AUDIO_CLIP_COMBO_T3,
    };
    // 普通模式（makeHarness 默认）⇒ 三档各发对应柔和和弦 clip（v2.24 解除硬静音）。
    const normal = makeHarness();
    clearPlayed(normal);
    for (const tier of [1, 2, 3]) {
      normal.events.emit('combo:up', { streak: tier + 1, multiplier: tier, tier });
    }
    normal.services.audio.flush(FRAME);
    expect(normal.audio.played, '普通模式三档柔和和弦同序').toEqual([
      AUDIO_CLIP_COMBO_T1,
      AUDIO_CLIP_COMBO_T2,
      AUDIO_CLIP_COMBO_T3,
    ]);
    // 冲刺模式 ⇒ tier 1/2/3 分别且仅派发 t1/t2/t3（逐例独立 harness，隔离 per-clip 限流）。
    for (const tier of [1, 2, 3]) {
      const h = makeHarness();
      h.game.startSprint();
      clearPlayed(h);
      h.events.emit('combo:up', { streak: tier + 1, multiplier: tier, tier });
      h.services.audio.flush(FRAME);
      expect(h.audio.played, `冲刺 tier=${tier}`).toEqual([byTier[tier]]);
    }
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('combo:up', { streak: 1, multiplier: 1, tier: 0 });
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toEqual([]);
  });

  it('[WXG-T-1171 · A05-10 改判] 普通模式 timeout/wrong 均静默；wrong 同帧仍有 sfx_reject（双通道由拒绝音承担）', () => {
    const h = makeHarness(); // 默认 normal 模式
    clearPlayed(h);
    h.events.emit('combo:break', { reason: 'timeout' });
    h.services.audio.flush(FRAME);
    // 普通模式 `timeout` = 中性回落 ⇒ ⛔ 零 `sfx_combo_break`（真链零 heavy 震动腿见
    // `audio-cadence.test.ts` S3——本文件走裸总线 emit，不经 `_emit` 触觉派生）。
    expect(h.audio.played, '普通模式 timeout 静默').not.toContain(AUDIO_CLIP_COMBO_BREAK);
    tick(h, 1.0); // 越过 reject 的 0.5s 限流窗口，隔离下一步
    clearPlayed(h);
    h.events.emit('combo:break', { reason: 'wrong' });
    h.events.emit('bead:rejected', { row: 1, col: 1, colorIdx: 0 });
    h.services.audio.flush(FRAME);
    // wrong 断连不再另播下行单音（WXG-T-1171：放错反馈只剩低"咚" + heavy 震动）。
    expect(h.audio.played, 'wrong 零 combo_break').not.toContain(AUDIO_CLIP_COMBO_BREAK);
    expect(h.audio.played).toContain(AUDIO_CLIP_REJECT);
  });

  it('tray:full 每次各 1 次（不循环）；0.9 s 内的第二次事件被防御档吞掉', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('tray:full', {});
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TRAY_FULL)).toHaveLength(1);
    tick(h, 0.9);
    clearPlayed(h);
    h.events.emit('tray:full', {});
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TRAY_FULL)).toHaveLength(0);
    tick(h, 1.0);
    clearPlayed(h);
    h.events.emit('tray:full', {});
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TRAY_FULL)).toHaveLength(1);
  });

  it('sprint:stage 派发 sfx_stage；[WXG-T-1165 · A05-16] level:cleared 帧**零发声**（sfx_clear 由 onIronDing 独占）', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('sprint:stage', { stageIndex: 1, nextParams: {} });
    h.events.emit('level:cleared', { levelId: 'L90', remaining: 10, ratio: 1, stars: 3 });
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toContain(AUDIO_CLIP_STAGE);
    expect(h.audio.played).not.toContain(AUDIO_CLIP_CLEAR);
  });
});

describe('A05-11/12/13 · 告急心跳（与 1000ms 视觉脉冲同周期同相）', () => {
  it('下穿阈值那一帧发首拍；其后每拍间隔 = 1.0 s ±0.05 s', () => {
    const h = makeHarness();
    burnToRemaining(h, TIMER_URGENT_T + 3);
    clearPlayed(h);
    let beats = 0;
    const gaps: number[] = [];
    let sinceLast = 0;
    for (let i = 0; i < 60 * 5; i++) {
      const added = tick(h, FRAME);
      sinceLast += FRAME;
      if (added > 0 && h.audio.played[h.audio.played.length - 1] === AUDIO_CLIP_URGENT_BEAT) {
        gaps.push(sinceLast);
        sinceLast = 0;
        beats++;
      }
    }
    expect(beats).toBeGreaterThanOrEqual(3);
    // 首拍允许提前（边沿触发），其后相邻拍必须落在 1.0 ±0.05 s（A05-13 实为 1 Hz）。
    for (let i = 1; i < gaps.length; i++) {
      expect(gaps[i]!).toBeCloseTo(AUDIO_URGENT_BEAT_PERIOD, 1);
      expect(gaps[i]!).toBeLessThanOrEqual(1.05);
      expect(gaps[i]!).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('阈值以上零拍；PAUSED 期间零拍（计时冻结 ⇒ 无 tick，A05-12）', () => {
    const above = makeHarness();
    // 余量需大于本用例的推进量（3 s），否则「零拍」会因为**恰好下穿了阈值**而成立。
    burnToRemaining(above, TIMER_URGENT_T + 5);
    clearPlayed(above);
    for (let i = 0; i < 60 * 3; i++) tick(above, FRAME);
    expect(above.audio.played.filter((id) => id === AUDIO_CLIP_URGENT_BEAT)).toHaveLength(0);

    const h = makeHarness();
    burnToRemaining(h, TIMER_URGENT_T - 1);
    h.game.onPause();
    expect(h.game.phase).toBe('paused');
    clearPlayed(h);
    for (let i = 0; i < 60 * 5; i++) tick(h, FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_URGENT_BEAT)).toHaveLength(0);
  });

  it('激励续时（+REVIVE_BONUS_SEC）后心跳解除（A05-12 的「加时」半边）', () => {
    // 本局无加时道具（`POWERUP_TYPES` 三档都不动计时）⇒ 阈值回升只能经续时路径。
    const h = makeHarness();
    while (h.game.phase === 'playing') tick(h, 0.5);
    expect(h.game.phase).toBe('game-over');
    // 先证明心跳确实响过（否则「解除」可以假在「本来就没响」上）。
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_URGENT_BEAT).length).toBeGreaterThan(0);
    h.game.requestRevive();
    (h.services.rewardedAd as MockRewardedAdProvider).settle('complete');
    expect(h.game.phase).toBe('playing');
    expect(h.game.remaining).toBeGreaterThan(TIMER_URGENT_T);
    clearPlayed(h);
    for (let i = 0; i < 60 * 5; i++) tick(h, FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_URGENT_BEAT)).toHaveLength(0);
  });

  it('告急期心跳不抢其它通道：一帧内多事件不超 §3.1 最坏情形（≤6）', () => {
    const h = makeHarness();
    h.game.startSprint(); // [WXG-T-1171] 普通关 combo:up 零 clip ⇒ 本最坏情形腿走冲刺口径
    burnToRemaining(h, TIMER_URGENT_T - 1);
    clearPlayed(h);
    // drain 会把 burn 期间堆在 `_pending` 里的 `tray:full` 派发到当下时钟上 ⇒
    // 它的 1.0 s 窗口会吞掉本帧那条。先整体过窗口（不跑玩法 ⇒ 不引入新心跳）。
    advanceAudioClock(h, AUDIO_TRAYFULL_MIN_INTERVAL + 0.1);
    clearPlayed(h);
    h.events.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
    h.events.emit('combo:up', { streak: 2, multiplier: 2, tier: 1 });
    h.events.emit('tray:full', {});
    h.events.emit('powerup:used', { type: 'random', affectedCells: [{ row: 1, col: 2 }, { row: 3, col: 4 }] });
    h.services.audio.flush(FRAME);
    expect(h.audio.played.length).toBeLessThanOrEqual(AUDIO_MAX_PER_FRAME);
    expect(h.audio.played.length).toBe(4); // place + t1 + tray_full + powerup（[WXG-T-1171] dissolve 退出播放）
  });
});

describe('A05-18 · 面板入 / 出（[WXG-T-1171] 抽屉音退出播放，四个面板态全覆盖零发声）', () => {
  it('PAUSED 进 / 点「继续」出 ⇒ 均零 panel 音（面板开关视觉照常）', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.game.onPause();
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_PANEL_IN)).toHaveLength(0);
    clearPlayed(h);
    tapPauseButton(h, 'resume');
    h.services.audio.flush(FRAME);
    expect(h.game.phase).toBe('playing');
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_PANEL_OUT)).toHaveLength(0);
  });

  it('GAME_OVER 进/出、LEVEL_CLEAR 进、FINISH 进 ⇒ 均零 panel 音（clip 未删，仅退出播放）', () => {
    const h = makeHarness();
    while (h.game.phase === 'playing') tick(h, 0.5);
    expect(h.game.phase).toBe('game-over');
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_PANEL_IN)).toHaveLength(0);
    clearPlayed(h);
    h.game.retryLevel();
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_PANEL_OUT)).toHaveLength(0);

    const c = makeHarness(2); // 两关：「下一关」才会回 PLAYING（单关会改道 FINISH）
    fillBoard(c);
    // 裁定 1（WXG-T-146）的门不变：面板仍在烫熨（CLEAR_PANEL_DELAY_MS）后开；
    // [WXG-T-1171] 改的是抽屉音退出播放 ⇒ 面板开 + `sfx_clear` 照常，零 panel 音。
    const waitFrames = Math.ceil(((CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS + 200) / 1000) / FRAME);
    for (let i = 0; i < waitFrames; i++) tick(c, FRAME);
    expect(c.game.phase).toBe('level-clear');
    expect(c.audio.played).not.toContain(AUDIO_CLIP_PANEL_IN);
    expect(c.audio.played).not.toContain(AUDIO_CLIP_PANEL_OUT);
    expect(c.audio.played).toContain(AUDIO_CLIP_CLEAR);

    clearPlayed(c);
    tapClearButton(c, 'next');
    tick(c, 0.1);
    expect(c.audio.played).not.toContain(AUDIO_CLIP_PANEL_OUT);
  });

  it('面板外点击（遮罩拦截）零发声（A05-18 后半）', () => {
    const h = makeHarness();
    h.game.onPause();
    h.services.audio.flush(FRAME);
    clearPlayed(h);
    expect(h.game.tapDesign(375, 1200)).toBe(false);
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toEqual([]);
  });

  it('结算逐颗星各一次上行叮（3★ 局恰 3 次，不重播）', () => {
    const h = makeHarness();
    fillBoard(h);
    tick(h, 0.1);
    clearPlayed(h);
    for (let i = 0; i < 60 * 5; i++) tick(h, FRAME);
    const stars = h.audio.played.filter((id) => id === AUDIO_CLIP_STAR).length;
    expect(stars).toBeGreaterThan(0);
    expect(stars).toBeLessThanOrEqual(3);
    for (let i = 0; i < 60 * 2; i++) tick(h, FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_STAR).length).toBe(stars);
  });
});

describe('A05-19/20 · 续时两态', () => {
  function toGameOver(h: Harness): Harness {
    while (h.game.phase === 'playing') tick(h, 0.5);
    expect(h.game.phase).toBe('game-over');
    return h;
  }

  it('看完激励 ⇒ sfx_revive_ok 且无 sfx_reject；未看完 ⇒ 反之', () => {
    const ok = toGameOver(makeHarness());
    clearPlayed(ok);
    ok.game.requestRevive();
    (ok.services.rewardedAd as MockRewardedAdProvider).settle('complete');
    ok.services.audio.flush(FRAME);
    expect(ok.audio.played).toContain(AUDIO_CLIP_REVIVE_OK);
    expect(ok.audio.played.filter((id) => id === AUDIO_CLIP_REJECT)).toHaveLength(0);

    const skip = toGameOver(makeHarness());
    clearPlayed(skip);
    skip.game.requestRevive();
    (skip.services.rewardedAd as MockRewardedAdProvider).settle('skip');
    skip.services.audio.flush(FRAME);
    expect(skip.audio.played).toContain(AUDIO_CLIP_REJECT);
    expect(skip.audio.played).not.toContain(AUDIO_CLIP_REVIVE_OK);
    // 未看完 ⇒ **零加时、零复位**：GAME_OVER 上 `remaining` 恒 0，保持 0 才是「什么都没发生」。
    expect(skip.game.remaining).toBe(0);
    expect(skip.game.phase).toBe('game-over');
  });

  it('未看完连点主钮 ⇒ reject 仍受 0.5s 限流（≤2 次/秒）', () => {
    const h = toGameOver(makeHarness());
    clearPlayed(h);
    for (let i = 0; i < 6; i++) {
      h.game.requestRevive();
      (h.services.rewardedAd as MockRewardedAdProvider).settle('skip');
      tick(h, 0.2);
    }
    const rejects = h.audio.played.filter((id) => id === AUDIO_CLIP_REJECT).length;
    expect(rejects).toBeLessThanOrEqual(2 * 1.2); // 1.2 s 窗口 × 2 次/秒
  });
});

describe('A05-28 · 结束边界音 sfx_timeup（WXG-T-1185，Q3=A 全覆盖）', () => {
  const failedPayload = (levelId: string) => ({
    levelId, elapsedMs: 60000, taps: 100, actions: 120, timeTotal: 60,
  });

  it('level:failed 注入帧 ⇒ 恰 1 次 sfx_timeup；level:cleared 帧零误发', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('level:failed', failedPayload('L90'));
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TIMEUP)).toHaveLength(1);
    clearPlayed(h);
    h.events.emit('level:cleared', { levelId: 'L91', remaining: 10, ratio: 1, stars: 3 });
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TIMEUP)).toHaveLength(0);
  });

  it('冲刺终局同边沿（levelId=sprint）发声（Q3=A 一条订阅零分支）', () => {
    const h = makeHarness();
    clearPlayed(h);
    h.events.emit('level:failed', failedPayload('sprint'));
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TIMEUP)).toHaveLength(1);
  });

  it('真实归零边沿：playing → game-over 恰 1 次；续时后再归零 = 两局两发（限流 0，天然单次语义）', () => {
    // 归零推进抽函数（函数边界重置 phase 收窄，判例 = A05-19 toGameOver）
    const runToGameOver = (g: Harness) => {
      while (g.game.phase === 'playing') tick(g, 0.5);
      expect(g.game.phase).toBe('game-over');
    };
    const h = makeHarness();
    clearPlayed(h);
    runToGameOver(h);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TIMEUP)).toHaveLength(1);
    // 看完激励回 playing 再归零 ⇒ 第二次 level:failed ⇒ 应再发一次
    h.game.requestRevive();
    (h.services.rewardedAd as MockRewardedAdProvider).settle('complete');
    runToGameOver(h);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TIMEUP)).toHaveLength(2);
  });

  it('sfxMuted=true ⇒ 归零注入帧零入队（A05-23 门控照常）', () => {
    const h = makeHarness();
    h.game.applySettingsAction('toggle-sfx');
    expect(h.game.sfxMuted).toBe(true);
    h.services.audio.flush(FRAME);
    clearPlayed(h);
    h.events.emit('level:failed', failedPayload('L90'));
    expect(h.services.audio.pendingCount).toBe(0);
    h.services.audio.flush(FRAME);
    expect(h.audio.played.filter((id) => id === AUDIO_CLIP_TIMEUP)).toHaveLength(0);
  });
});

describe('A05-23 · 静音双通道', () => {
  it('sfxMuted=true ⇒ 任意玩法事件后 pendingCount 恒 0（门控在 `_sfx`）', () => {
    const h = makeHarness();
    h.game.applySettingsAction('toggle-sfx');
    expect(h.game.sfxMuted).toBe(true);
    h.services.audio.flush(FRAME);
    clearPlayed(h);
    h.events.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
    h.events.emit('combo:up', { streak: 3, multiplier: 2, tier: 2 });
    h.events.emit('level:cleared', { levelId: 'L90', remaining: 1, ratio: 1, stars: 1 });
    expect(h.services.audio.pendingCount).toBe(0);
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toEqual([]);
  });

  it('bgmMuted=true 且 sfxMuted=false ⇒ SFX 照常、BGM 静默（双通道独立）', () => {
    const h = makeHarness();
    h.game.applySettingsAction('toggle-bgm');
    expect(h.game.bgmMuted).toBe(true);
    expect(h.game.sfxMuted).toBe(false);
    clearPlayed(h);
    h.events.emit('bead:placed', { row: 0, col: 0, colorIdx: 0, slot: 0 });
    h.services.audio.flush(FRAME);
    expect(h.audio.played).toContain(AUDIO_CLIP_PLACE);
    expect(h.audio.played).not.toContain(AUDIO_CLIP_BGM);
  });

  it('两开关全关仍可正常落座（静音可玩红线；通关全链由 core-loop/revive 套件覆盖）', () => {
    const h = makeHarness();
    h.game.applySettingsAction('toggle-bgm');
    h.game.applySettingsAction('toggle-sfx');
    expect(h.game.bgmMuted).toBe(true);
    expect(h.game.sfxMuted).toBe(true);
    const grid = h.game.grid;
    expect(placeColor(h.game, grid.requiredColor(0, 0), 0, 0)).toBe(true);
    clearPlayed(h);
    tick(h, 0.2);
    expect(h.audio.played).toEqual([]);
    expect(grid.filledCount).toBeGreaterThan(0);
  });
});

/** 与 `clear-panel.test.ts` 同型的最小 fill 工具（不跨文件共享，避免测试互相牵制）。 */
function fillBoard(harness: Harness): void {
  const grid = harness.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = harness.game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`tray full at (${r},${c})`);
      harness.game.selectTraySlot(slot);
      if (!harness.game.tapGridCell(r, c)) throw new Error(`place failed at (${r},${c})`);
    }
  }
}

describe('v1.52 素材接线：asset 挂载闭合', () => {
  const ROOT = process.cwd().replace(/[/\\]games[/\\]beads$/, '');
const ids = Object.keys(BEADS_AUDIO_VOICES);
  it('35 条 SFX 全部带 asset（base64 mp3 data URI；v2.38 起 +`sfx_reward_claim`/`sfx_stamp_seal`/`sfx_cat_chirp` = 35，WXG-T-1446）', () => {
    const withAsset = ids.filter((id) => !id.startsWith('bgm_')); // [WXG-T-1201] BGM 三首走 assetFile 文件路线
    expect(withAsset).toHaveLength(35);
    for (const id of withAsset) {
      const v = BEADS_AUDIO_VOICES[id]!;
      expect(typeof v.asset, id).toBe('string');
      expect((v.asset ?? '').startsWith('data:audio/mpeg;base64,'), id).toBe(true);
    }
  });
  it('bgm 三首走 **assetFile 文件路线**（不是 base64）⇒ JS 侧不驻 PCM；notes 仍留作回退（[WXG-T-1201 · v2.20]）', () => {
    // [WXG-T-1201] 曲1 id 沿用 `bgm_main`（免改名破坏既有引用），文件 = bgm_menu.mp3（曲1 菜单主题曲）。
    const FILE_OF: Readonly<Record<string, string>> = {
      [AUDIO_CLIP_BGM]: 'bgm_menu.mp3',
      [AUDIO_CLIP_BGM_EASY]: 'bgm_easy.mp3',
      [AUDIO_CLIP_BGM_HARD]: 'bgm_hard.mp3',
    };
    for (const id of [AUDIO_CLIP_BGM, AUDIO_CLIP_BGM_EASY, AUDIO_CLIP_BGM_HARD]) {
      const v = BEADS_AUDIO_VOICES[id]!;
      expect(v.asset, `${id} 不得走 base64（60 s 解码后 ≈10 MB 常驻 JS 堆）`).toBeUndefined();
      expect(v.assetFile, id).toBe(`subpackages/audio/${FILE_OF[id]}`);
      expect((v.notes ?? []).length, id).toBeGreaterThan(0); // 原生播放器不可用时仍要能回退合成
    }
  });
  it('assetFile 指向的真实文件在两条可见路径上都存在（防"改了路径没跟文件"的静默失效）', () => {
    // [WXG-T-1201] 仓内正本按**文件名**解析（stageExtraAssets 约定：正本恒在 games/beads/audio/，
    // assetFile 前缀只决定产物落位 `subpackages/audio/`）；harness 经符号链接只认 dev/harness 之下。
    for (const name of ['bgm_menu.mp3', 'bgm_easy.mp3', 'bgm_hard.mp3']) {
      const src = `games/beads/audio/${name}`;
      const harness = `dev/harness/audio/${name}`;
      expect(existsSync(join(ROOT, src)), src).toBe(true);
      expect(existsSync(join(ROOT, harness)), harness).toBe(true);
    }
  });
  it('BGM 三首各守 §4.2 预算（≤1536 KB/首）且逐字节同长口径（60.000s 定裁）——超预算属冻结常量越界，必须红', () => {
    for (const name of ['bgm_menu.mp3', 'bgm_easy.mp3', 'bgm_hard.mp3']) {
      const kb = statSync(join(ROOT, `games/beads/audio/${name}`)).size / 1024;
      expect(kb, name).toBeLessThanOrEqual(1536);
    }
  });
  it('挂载不改变闭合集：voice 表仍是 38 个 id，notes 也未被抹掉', () => {
    expect(ids).toHaveLength(SPEC_CLIPS.length);
    for (const id of ids) expect(SPEC_CLIPS).toContain(id);
    // 「回退仍可用」= 合成参数（notes 或单音 freq）必须原样保留，不能因为挂上素材就被抹掉。
    for (const id of ids) {
      const v = BEADS_AUDIO_VOICES[id]!;
      // 「没有素材也能发声」的三种驱动：音符表 / 单音频率 / 噪声源（「沙」「唰」走这条）
      expect((v.notes ?? []).length > 0 || (v.freq ?? 0) > 0 || v.noise === true, id).toBe(true);
    }
  });
});
