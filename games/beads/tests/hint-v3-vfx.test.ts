/**
 * `[WXG-T-1428]` 提示与动效 v3 聚焦单测（spec §3.2 / §3.3 / §6，WXG-T-1400 切片契约：
 * 1 域模块 ↔ 1 聚焦测试文件 ≤400L）。
 *
 * 覆盖面：
 * ① Toast `bold 28px` + 同文案同 tone 连发原地续命去重（§3.2）；
 * ② Scene 5 落钟强化：`ComboImpactPool` 1200ms 合并累加 / 450ms 金闪 / 1100ms 轻标
 *    自清 + `drawTimerBonusLabel` 文案与零图元静默腿 + `timerBounceScale` 包络（§3.2）；
 * ③ 外框猫爪四向通知泡：尾针四向几何 / 撤行内图标 / 缺图程序化猫爪浮雕降级腿（§3.2）；
 * ④ 挡路豆单色 hintBlue 虚线圆框 + `⌃⌃` 双折符（零位移）与 `LOCATE_CUTOUT_SCALE = 1.30`（§3.3）；
 * ⑤ 连击四档火星池 6/10/18/36（Float32Array 黄金角零分配）（§3.3）；
 * ⑥ 告急同频 `urgentClockEnvelope` 单一节拍包络（预警 1000 / 冲刺 600 / D1 静态）（§3.3）；
 * ⑦ 空中烟花 + 双彩带炮确定性粒子池（54 条 + 3 弹，零 `Math.random`，D1 静退）（§3.3）；
 * ⑧ 错填 180ms 契约常量 + 详情提示池 18 条 / 24px（§3.3）。
 *
 * 判例：K-245（快照浅拷标量、数组别名 ⇒ 数组腿按索引改写）；渲染半边 helper 与
 * `denied-press` / `combo-audio-sync` 同款（`buildBeadsFrame` 全帧口径）。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type DrawCommand, type PolygonCommand, type TextCommand, type BlitCommand } from '@wxgame/framework';
import {
  COMBO_SPARK_COUNTS,
  COMBO_SPARK_POOL_MAX,
  DEFAULT_TUNING,
  DENIED_PRESS_MS,
  DENIED_PRESS_SHAKE_PX,
  DENIED_PRESS_TROUGH_MS,
  DESIGN_W,
  LOCATE_CUTOUT_SCALE,
  TIME_FLY_MS,
  TIMER_BOUNCE_SCALE_MAX,
  TIMER_BONUS_FLASH_MS,
  TIMER_BONUS_LABEL_MS,
  TIMER_BONUS_MERGE_MS,
  URGENT_SPRINT_S,
} from '../src/config/tuning.js';
import { LEVEL_DETAIL_TIPS } from '../src/config/detail-tips.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { drawToast } from '../src/view/toast-view.js';
import { drawCatPawSpotlightBubble } from '../src/view/progressive-ui.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { drawTimerBonusLabel } from '../src/view/play-page/shared.js';
import { urgentClockEnvelope, timerBounceScale } from '../src/view/scene-vfx.js';
import { drawFinaleFireworks } from '../src/view/scene-vfx/finale-and-confetti.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { comboToastText } from '../src/systems/combo-vfx.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { ComboImpactPool } from '../src/game/beads-game/feedback-fx/combo-impact-pool.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

const FRAME = 1 / 60;

// ───────────────────────── 渲染半边 helper（denied-press 判例同款）

function renderModel(snap: BeadsSnapshot): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, 1334);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

const countKind = (cmds: readonly DrawCommand[], kind: DrawCommand['kind']): number =>
  cmds.filter((c) => c.kind === kind).length;

function deltaKind(snap: BeadsSnapshot, base: BeadsSnapshot, kind: DrawCommand['kind']): number {
  return countKind(renderModel(snap), kind) - countKind(renderModel(base), kind);
}

/** 6×5 可填盘（combo-audio-sync 同款夹具，够造飘字 / 定位脉冲腿）。 */
function mk(saveKey: string): Harness {
  return createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ pattern: ['x23123', '123123', '123123', '12312.', '231231'] })],
    saveKey,
    canStartRun: () => true,
  });
}

/** 独立 builder 直调捕获命令（不经全帧的纯视图函数腿）。 */
function capture(draw: (b: RenderModelBuilder) => void): readonly DrawCommand[] {
  const b = new RenderModelBuilder(DESIGN_W, 1334);
  b.begin();
  draw(b);
  return b.end().commands;
}

/** `rgba(r,g,b,a)` 尾段取 α（withAlpha 输出格式镜像）。 */
function alphaOf(fill: string | undefined): number {
  if (!fill) return NaN;
  return Number.parseFloat(fill.slice(fill.lastIndexOf(',') + 1, -1));
}

// ═════════════════════════ ① Toast 28px + 同文案去重（spec §3.2）

describe('[WXG-T-1428] Toast 28px 与同文案连发去重', () => {
  it('常规档字号 = bold 28px sans-serif；largeText 档走 bodyLarge', () => {
    const cmds = capture((b) => drawToast(b, '托槽已满，先腾个空位', 'info', 1, 0, false));
    const texts = cmds.filter(
      (c): c is TextCommand => c.kind === 'text' && c.text === '托槽已满，先腾个空位',
    );
    expect(texts, '主体 + 浅影两条同字号').toHaveLength(2);
    for (const t of texts) expect(t.font).toBe('bold 28px sans-serif');
    const big = capture((b) => drawToast(b, '大档文案', 'info', 1, 0, true));
    expect(
      big.find((c): c is TextCommand => c.kind === 'text' && c.text === '大档文案')!.font,
      'largeText 档主体走 bodyLarge',
    ).toBe(UI_FONT.bodyLarge);
  });

  it('同文案同 tone 连发 ⇒ 原地刷新 TTL 续命（保留 elapsed，不重播进场）；异文案重置', () => {
    const h = mk('wxgame.beads.test.hv3-toast');
    h.advance(FRAME);
    const play = (h.game as unknown as { _play: {
      _powerupHint: string; _hintTtlMs: number; _hintTotalMs: number; _hintElapsedMs: number; _hintTone: string;
    } })._play;
    const show = (t: string, tone: 'info' | 'warning'): void =>
      (h.game as unknown as { _showHint(t: string, ttl: number, tone: 'info' | 'warning'): void })
        ._showHint(t, 0, tone);
    show('熨贴片已就绪', 'info');
    const ttl = play._hintTtlMs;
    h.advance(0.5); // 500ms：进场淡入吃过后 elapsed > 0
    expect(play._hintElapsedMs).toBeGreaterThan(0);
    const elapsed = play._hintElapsedMs;
    show('熨贴片已就绪', 'info'); // 同文案同 tone ⇒ 续命
    expect(play._hintElapsedMs, '去重腿：elapsed 保留（不重播进场）').toBe(elapsed);
    expect(play._hintTtlMs).toBe(ttl);
    expect(play._hintTotalMs).toBe(ttl);
    show('熨贴片已就绪', 'warning'); // tone 不同 ⇒ 新弹
    expect(play._hintElapsedMs, '异 tone 视作新文案 ⇒ 重置重播').toBe(0);
    expect(play._hintTone).toBe('warning');
  });
});

// ═════════════════════════ ② Scene 5 落钟强化（spec §3.2）

describe('[WXG-T-1428] Scene 5：合并累加 / 金闪 / 轻标', () => {
  it('冻结常量：金闪 450ms / 轻标 1100ms / 合并窗 1200ms（§3.2 数值真源镜像）', () => {
    expect(TIMER_BONUS_FLASH_MS).toBe(450);
    expect(TIMER_BONUS_LABEL_MS).toBe(1100);
    expect(TIMER_BONUS_MERGE_MS).toBe(1200);
  });

  it('飞钟到点：reason 0 ⇒ 连击加时 / reason 1 ⇒ 心流奖励；1200ms 窗内累加 +5→+10；过窗重开', () => {
    const pool = new ComboImpactPool({ ironOrWaveActive: () => false, resetTransitionPolish: () => {} });
    pool.armTimeBonusFly(5, 1, 0, 0); // 心流加时
    pool._stepTimeFlies(TIME_FLY_MS); // 到点：弹跳 + 金闪 + 轻标同帧起播
    expect(pool.timerLabelKind).toBe(1);
    expect(pool.timerLabelSeconds).toBe(5);
    expect(pool.timerBounceElapsedMs).toBe(0);
    expect(pool.timerFlashElapsedMs).toBe(0);
    // 合并窗未过再来一枚 ⇒ 原地累加（不堆叠）
    pool.armTimeBonusFly(5, 1, 0, 0);
    pool._stepTimeFlies(TIME_FLY_MS);
    expect(pool.timerLabelSeconds, '1200ms 内连发原地合并 +5s → +10s').toBe(10);
    expect(pool.timerLabelElapsedMs).toBe(0);
    // 轻标 1100ms 到点自清
    pool._stepTimerBonus(TIMER_BONUS_LABEL_MS + 1);
    expect(pool.timerLabelKind).toBe(0);
    expect(pool.timerLabelSeconds).toBe(0);
    // 清标后再到一枚 ⇒ 重开单枚（不复活旧累加值）
    pool.armTimeBonusFly(3, 0, 0, 0); // reason 0（清色奖秒 legacy）⇒ 连击加时档
    pool._stepTimeFlies(TIME_FLY_MS);
    expect(pool.timerLabelKind).toBe(2);
    expect(pool.timerLabelSeconds).toBe(3);
    // 金闪 450ms 到点归 -1（零残留）
    pool._stepTimerBonus(TIMER_BONUS_FLASH_MS + 1);
    expect(pool.timerFlashElapsedMs).toBe(-1);
  });

  it('drawTimerBonusLabel：文案 / 越界零图元 / 尾段淡出 / reduceMotion 静态满 α', () => {
    const snap = (k: number, sec: number, p: number, rm = false): BeadsSnapshot =>
      ({ ...createSnapshot(DEFAULT_TUNING), timerBonusKind: k, timerBonusSeconds: sec, timerBonusProgress: p, reduceMotion: rm }) as BeadsSnapshot;
    const leg = (k: number, sec: number, p: number, rm = false): readonly DrawCommand[] =>
      capture((b) => drawTimerBonusLabel(b, snap(k, sec, p, rm), 200));
    expect(leg(0, 5, 0.5), 'kind=0 ⇒ 默认帧零图元').toHaveLength(0);
    expect(leg(1, 5, 0), 'progress=0 ⇒ 零图元').toHaveLength(0);
    expect(leg(1, 0, 0.5), 'sec=0 ⇒ 零图元').toHaveLength(0);
    const flow = leg(1, 5, 0.5);
    const flowText = flow.find((c): c is TextCommand => c.kind === 'text')!;
    expect(flowText.text, 'kind 1 = 心流奖励').toBe('心流奖励 +5s');
    const combo = leg(2, 10, 0.5);
    expect((combo.find((c): c is TextCommand => c.kind === 'text')!).text, 'kind 2 = 连击加时').toBe('连击加时 +10s');
    expect(alphaOf(flowText.fill), '窗中段满 α').toBe(1);
    const fade = leg(1, 5, 0.95).find((c): c is TextCommand => c.kind === 'text')!;
    expect(alphaOf(fade.fill), 'p>0.85 尾段线性淡出').toBeCloseTo((1 - 0.95) / 0.15, 6);
    const rm = leg(1, 5, 0.95, true).find((c): c is TextCommand => c.kind === 'text')!;
    expect(alphaOf(rm.fill), 'D1 静态满 α').toBe(1);
  });

  it('timerBounceScale：单峰 sin 包络（0.5 峰值 = 上限）；D1 / 越界恒 1', () => {
    expect(timerBounceScale(0, false)).toBe(1);
    expect(timerBounceScale(1, false)).toBe(1);
    expect(timerBounceScale(NaN, false)).toBe(1);
    expect(timerBounceScale(0.5, true), 'reduceMotion 恒 1').toBe(1);
    expect(timerBounceScale(0.5, false)).toBeCloseTo(TIMER_BOUNCE_SCALE_MAX, 6);
  });
});

// ═════════════════════════ ③ 外框猫爪四向通知泡（spec §3.2）

describe('[WXG-T-1428] 猫爪四向通知泡（缺图降级腿）', () => {
  const ANCHOR = { x: 210, y: 600, w: 120, h: 120 };
  const TEXT = '全局通知文案';
  const paw = (dir: 'up' | 'down' | 'left' | 'right', rm = false): readonly DrawCommand[] =>
    capture((b) => drawCatPawSpotlightBubble(b, ANCHOR, TEXT, DEFAULT_PALETTE, rm, dir));

  it('四向：气泡相对锚点分居对应侧 + 尾针 polygon 1 枚；行内猫爪图标已撤', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      const cmds = paw(dir);
      const texts = cmds.filter((c): c is TextCommand => c.kind === 'text');
      expect(texts, `${dir}：仅 1 条 text`).toHaveLength(1);
      expect(texts[0]!.text, `${dir}：文案原样（⛔ 无行内猫爪图标）`).toBe(TEXT);
      expect(countKind(cmds, 'polygon'), `${dir}：大尾针 1 枚`).toBe(1);
    }
    const ay = ANCHOR.y + ANCHOR.h / 2;
    const ax = ANCHOR.x + ANCHOR.w / 2;
    const ty = (cmds: readonly DrawCommand[]): number => (cmds.find((c) => c.kind === 'text') as TextCommand).y;
    const tx = (cmds: readonly DrawCommand[]): number => (cmds.find((c) => c.kind === 'text') as TextCommand).x;
    expect(ty(paw('down')), 'down ⇒ 泡在锚点下（y 更大）').toBeGreaterThan(ay);
    expect(ty(paw('up')), 'up ⇒ 泡在锚点上（y 更小）').toBeLessThan(ay);
    expect(tx(paw('left')), 'left ⇒ 尾针指左，泡在锚点右侧').toBeGreaterThan(ax);
    expect(tx(paw('right')), 'right ⇒ 尾针指右，泡在锚点左侧').toBeLessThan(ax);
  });

  it('缺图降级腿：零 blit + 深胡桃金边 rect + 左上/右下两枚猫爪浮雕（各 4 circle）；D1 去投影影', () => {
    const cmds = paw('down');
    expect(countKind(cmds, 'blit'), 'Node 环境位图未就绪 ⇒ 降级腿零 blit').toBe(0);
    expect(countKind(cmds, 'circle'), '两枚角缘猫爪浮雕 × 4 圆垫').toBe(8);
    expect(countKind(cmds, 'rect'), '投影影 + 内底 + 高亮条').toBe(3);
    expect(countKind(paw('down', true), 'rect'), 'reduceMotion：投影影不画').toBe(2);
  });
});

// ═════════════════════════ ④ 挡路豆虚线圆框 + 定位环家族（spec §3.3）

describe('[WXG-T-1428] 挡路豆与定位抠窗', () => {
  // 模块常量镜像（overlays-locate 私有；判例 = combo-audio-sync TOAST_X_MARGIN）。
  const BLOCKER_RING_DASHES = 16;
  const BLOCKER_CARET_LINES = 4;

  it('LOCATE_CUTOUT_SCALE 1.35 → 1.30（§3.3 冻结值）', () => {
    expect(LOCATE_CUTOUT_SCALE).toBeCloseTo(1.3, 10);
  });

  it('kind=2 挡路豆：单色 hintBlue 虚线圆框 16 弧段 + 格顶 ⌃⌃ 双折符 4 线；珠体零位移', () => {
    const h = mk('wxgame.beads.test.hv3-blocker');
    h.advance(FRAME);
    const base = { ...h.game.snapshot };
    const snap = {
      ...base,
      locatePulseSource: 1, locatePulseRow: 1, locatePulseCol: 1,
      locatePulseProgress: 0.5, locatePulseKind: 2, locateHoldProgress: 0,
    } as BeadsSnapshot;
    const cmds = renderModel(snap);
    const baseCmds = renderModel(base);
    expect(countKind(cmds, 'blit'), '零 liftPx：blit 集合与基帧一致（珠体静止）').toBe(countKind(baseCmds, 'blit'));
    // 单色口径：新增线段全部落在 hintBlue 同族 rgba 前缀上（withAlpha 只改 α 尾段）。
    const hb = hexToRgbPrefix(DEFAULT_PALETTE.hintBlue);
    const hbLines = (cs: readonly DrawCommand[]): number =>
      cs.filter((c) => c.kind === 'line' && ((c as { stroke?: string }).stroke ?? '').startsWith(hb)).length;
    expect(hbLines(cmds) - hbLines(baseCmds), '虚线 16 + 双折符 4 全数 hintBlue 单色').toBe(BLOCKER_RING_DASHES + BLOCKER_CARET_LINES);
    expect(deltaKind(snap, base, 'circle'), 'E2 收拢三层夹心环照常（3 circle）').toBe(3);
  });
});

/** `#rrggbb` → `rgba(r,g,b,` 前缀（withAlpha 输出格式镜像）。 */
function hexToRgbPrefix(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`;
}

// ═════════════════════════ ⑤ 连击四档火星池（spec §3.3）

describe('[WXG-T-1428] 连击四档火星粒子池', () => {
  it('池预算与档位计数：36 槽 Float32Array，Lv1/2/3/4 = 6/10/18/36', () => {
    expect(COMBO_SPARK_POOL_MAX).toBe(36);
    expect([...COMBO_SPARK_COUNTS]).toEqual([6, 10, 18, 36]);
  });

  it('飘字牌面火星：4 角星芒 + 圆火星 + 四档牌面叠加；D1 火星整支关停', () => {
    const h = mk('wxgame.beads.test.hv3-spark');
    h.advance(FRAME);
    const base = { ...h.game.snapshot };
    const mkToast = (tier: number, rm = false): BeadsSnapshot =>
      ({
        ...base,
        reduceMotion: rm,
        comboToastCount: 1,
        comboToastStreaks: [10, 0, 0, 0],
        comboToastTiers: [tier, 0, 0, 0],
        comboToastRows: [0, -1, -1, -1],
        comboToastCols: [0, -1, -1, -1],
        comboToastProgress: [0.5, 0, 0, 0],
      }) as BeadsSnapshot;
    // `[WXG-T-1434]` 每第 3 枚改旋转 4 角星 polygon（偶数星另叠暖白圆心）：Lv1/2/3/4 星数 = 2/4/6/12；
    // 圆 = 非星火星 + 偶数星暖白圆心（+ Lv2 4 铜钉 + Lv4 冲击波 1）；Lv3/Lv4 扫光与 Lv4 皇冠另计 polygon。
    for (const [tier, circles, polys] of [[1, 5, 2], [2, 12, 4], [3, 15, 7], [4, 31, 14]] as const) {
      expect(deltaKind(mkToast(tier), base, 'circle'), `Lv${tier} 火星池圆增量`).toBe(circles);
      expect(deltaKind(mkToast(tier), base, 'polygon'), `Lv${tier} 星芒/扫光/皇冠 polygon 增量`).toBe(polys);
    }
    expect(deltaKind(mkToast(4, true), base, 'circle'), 'D1 火星池整支关停').toBe(0);
    expect(deltaKind(mkToast(4, true), base, 'polygon'), 'D1 仅保留静态皇冠').toBe(1);
  });

  it('[T-Fix-06] Lv4 皇冠位图腿：等比整张 blit（w/h=248/84，⛔ 9-slice fx）', () => {
    setMenuBitmapResolver((id) => id.includes('combo_plaque_lv4'));
    try {
      const h = mk('wxgame.beads.test.hv3-crown');
      h.advance(FRAME);
      const base = { ...h.game.snapshot };
      const snap = {
        ...base,
        comboToastCount: 1,
        comboToastStreaks: [10, 0, 0, 0],
        comboToastTiers: [4, 0, 0, 0],
        comboToastRows: [0, -1, -1, -1],
        comboToastCols: [0, -1, -1, -1],
        comboToastProgress: [0.5, 0, 0, 0],
      } as BeadsSnapshot;
      const crown = renderModel(snap).find(
        (c): c is BlitCommand => c.kind === 'blit' && (c as BlitCommand).textureId.includes('combo_plaque_lv4'),
      );
      expect(crown, 'Lv4 皇冠位图就绪 ⇒ blit').toBeDefined();
      expect(crown!.fx, '⛔ 9-slice fx ⇒ 等比整张（防中轴皇冠横拉）').toBeUndefined();
      expect(crown!.w / crown!.h, '保形宽高比 ≈ 248/84').toBeCloseTo(248 / 84, 1);
      expect(crown!.w / crown!.h, '窄于旧 9-slice 316/78 横拉').toBeLessThan(316 / 78);
      // `[T-Fix-07]` y-up 主文字下移避让顶缘皇冠：同条件（progress/row/col 相同 ⇒ `comboToastEnvelopeInto` 逐字忽略 tier
      // ⇒ ty/sc 恒等）下 Lv4 主体 y 严格小于 Lv3 主体 y（约差 `7 * sc`）；⛔ 反向（上移压皇冠）。
      const snap3 = { ...snap, comboToastTiers: [3, 0, 0, 0] } as BeadsSnapshot;
      const bodyY = (s: BeadsSnapshot, tier: number): number => {
        const label = comboToastText(10, tier);
        const ys = renderModel(s)
          .filter((c): c is TextCommand => c.kind === 'text' && c.text === label)
          .map((c) => c.y);
        expect(ys.length, `Lv${tier} 主文字（阴影 + 主体）= 2 条`).toBe(2);
        return Math.max(...ys); // y-up：主体 = 较大 y（阴影在其上方 1dp = 较小 y）
      };
      const y3 = bodyY(snap3, 3);
      const y4 = bodyY(snap, 4);
      expect(y4, 'Lv4 主文字下移 ⇒ 主体 y 严格小于 Lv3（同条件）').toBeLessThan(y3);
    } finally {
      setMenuBitmapResolver();
    }
  });
});

// ═════════════════════════ ⑥ 告急闹钟同频包络（spec §3.3）

describe('[WXG-T-1428] urgentClockEnvelope 单一节拍包络', () => {
  // 模块常量镜像（ui-motion-and-hints 私有；`[WXG-T-1434]` 同频锁相）。
  const WARN_ACTIVE = 340;
  const SPRINT_ACTIVE = 320;
  const WARN_ANG = 0.2;
  const SPRINT_ANG = 0.34;

  it('非告急全零；预警/冲刺周期与相位；背板不摇（scale 恒 1）；D1 静态', () => {
    const snapOf = (remaining: number, visual: boolean, sprint: boolean, clock: number, rm = false) => {
      const e = urgentClockEnvelope(remaining, visual, sprint, clock, rm);
      return { angle: e.angleRad, pulse: e.pulse, tint: e.tintSprint, scale: e.scale }; // 共享对象即刻取标量（K-245）
    };
    const off = snapOf(30, false, false, 150);
    expect([off.angle, off.pulse, off.tint, off.scale], '非告急 ⇒ 全零静息').toEqual([0, 0, false, 1]);
    // 预警档：period 1000、active 340；clock 85 ⇒ bt = 0.25
    const warnQ = snapOf(12, true, false, WARN_ACTIVE * 0.25);
    const beatQ = Math.sin(Math.PI * 0.25);
    expect(warnQ.pulse, 'pulse = sin(bt·π)，bt=0.25').toBeCloseTo(beatQ, 6);
    expect(warnQ.angle, 'angle = sin(bt·5π)·0.20·beatEnv').toBeCloseTo(Math.sin(1.25 * Math.PI) * WARN_ANG * beatQ, 6);
    expect(warnQ.tint, 'remaining 12 > 5 ⇒ 非冲刺染色').toBe(false);
    // 活跃峰（bt = 0.5）：beatEnv = 1，sin(2.5π) = 1 ⇒ 角度峰值 + pulse 峰值同频
    const warnPeak = snapOf(12, true, false, WARN_ACTIVE * 0.5);
    expect(warnPeak.pulse, '活跃峰 pulse = 1').toBeCloseTo(1, 6);
    expect(warnPeak.angle, '活跃峰 angle = 0.20 rad').toBeCloseTo(WARN_ANG, 6);
    // 活跃段之外相位归零（包络间歇 = 同频可辨的"拍隙"）
    const gap = snapOf(12, true, false, WARN_ACTIVE + 1);
    expect([gap.angle, gap.pulse], 'phase 越过活跃段 ⇒ 归零').toEqual([0, 0]);
    // 冲刺档：remaining ≤ 5s 自动切 sprint 节拍 600ms/320ms/0.34 rad
    const sprintQ = snapOf(URGENT_SPRINT_S - 1, true, false, SPRINT_ACTIVE * 0.25);
    expect(sprintQ.tint, 'remaining ≤ URGENT_SPRINT_S ⇒ 冲刺染色').toBe(true);
    expect(sprintQ.pulse).toBeCloseTo(beatQ, 6);
    expect(sprintQ.angle).toBeCloseTo(Math.sin(1.25 * Math.PI) * SPRINT_ANG * beatQ, 6);
    const sprintPeak = snapOf(URGENT_SPRINT_S - 1, true, false, SPRINT_ACTIVE * 0.5);
    expect(sprintPeak.angle, '冲刺活跃峰 = 0.34 rad').toBeCloseTo(SPRINT_ANG, 6);
    expect(snapOf(URGENT_SPRINT_S - 1, true, false, SPRINT_ACTIVE + 1).pulse, '冲刺拍隙归零').toBe(0);
    // D1：角度停摆、染色仍给、pulse 静态可辨（冲刺 0.9 / 预警 0.6）
    const rmWarn = snapOf(12, true, false, 150, true);
    expect([rmWarn.angle, rmWarn.pulse, rmWarn.tint], 'reduceMotion 预警静态').toEqual([0, 0.6, false]);
    const rm = snapOf(4, true, false, 150, true);
    expect([rm.angle, rm.pulse, rm.tint], 'reduceMotion 冲刺静态').toEqual([0, 0.9, true]);
  });
});

// ═════════════════════════ ⑦ 空中烟花 + 双彩带炮（spec §3.3）

describe('[WXG-T-1428] drawFinaleFireworks 确定性粒子池', () => {
  const fw = (p: number, rm = false): readonly DrawCommand[] => {
    const snap = { ...createSnapshot(DEFAULT_TUNING), confettiProgress: p, reduceMotion: rm } as BeadsSnapshot;
    return capture((b) => drawFinaleFireworks(b, snap));
  };

  it('p≤0 / p≥1 / reduceMotion ⇒ 零图元（静退）', () => {
    expect(fw(0)).toHaveLength(0);
    expect(fw(1)).toHaveLength(0);
    expect(fw(0.5, true), 'D1 静退零粒子').toHaveLength(0);
  });

  it('中段帧 = 96 polygon（54 彩带 + 42 四角星屑）+ 3 环 + 72 拖尾线 + 77 圆；两次调用逐命令一致（零 Math.random）', () => {
    const mid = fw(0.5);
    // 彩带：54 条全在 α>0.01 门内（u=0.526 ≤ 0.75 ⇒ α=1）；另 3 弹 × 14 旋转 4 角星屑 polygon。
    expect(countKind(mid, 'polygon'), '双炮 27×2 翻滚彩纸条 + 3×14 星屑').toBe(54 + 14 * 3);
    expect(countKind(mid, 'line'), '3 弹 × 24 拖尾线').toBe(72);
    expect(countKind(mid, 'circle'), '3 扩散环 + 72 星头 + 2 闪光球').toBe(3 + 72 + 2);
    const again = fw(0.5);
    expect(JSON.stringify(again), '确定性：同参两次逐命令一致').toBe(JSON.stringify(mid));
  });

  it('[T-Fix-04] 中段帧彩纸条落屏：全部主射角 x ∈ (0, DESIGN_W)，左炮质心 x>24、右炮质心 x<726', () => {
    const b = new RenderModelBuilder(DESIGN_W, 1334);
    b.begin();
    drawFinaleFireworks(b, { ...createSnapshot(DEFAULT_TUNING), confettiProgress: 0.5, reduceMotion: false } as BeadsSnapshot);
    const model = b.end();
    const polys = model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon');
    expect(polys.length, '54 彩纸条 + 42 星屑先于烟花圆/线发射').toBe(54 + 14 * 3);
    const centers = polys.slice(0, 54).map((c) => {
      const v = polygonVertices(model, c);
      let sx = 0;
      for (let i = 0; i < c.count; i++) sx += v[i * 2]!;
      return sx / c.count;
    });
    const centroid = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(centers.every((x) => x > 0 && x < DESIGN_W), '彩纸条质心不得整体射向屏外').toBe(true);
    expect(centroid(centers.slice(0, 27)), '左炮内移：质心 x>24').toBeGreaterThan(24);
    expect(centroid(centers.slice(27)), '右炮内移：质心 x<726').toBeLessThan(DESIGN_W - 24);
  });
});

// ═════════════════════════ ⑧ 错填 180ms 契约 + 详情提示池（spec §3.3）

describe('[WXG-T-1428] 契约常量镜像', () => {
  it('错填抖动：180ms 窗口 / 40ms 谷 / ±6px（行为腿归 denied-press 判例）', () => {
    expect(DENIED_PRESS_MS).toBe(180);
    expect(DENIED_PRESS_TROUGH_MS).toBe(40);
    expect(DENIED_PRESS_SHAKE_PX).toBe(6);
  });

  it('详情提示池 9 → 18 条（单条 ≤20 字）；detailHint 18px → 24px', () => {
    expect(LEVEL_DETAIL_TIPS).toHaveLength(18);
    for (const tip of LEVEL_DETAIL_TIPS) expect([...tip].length, tip).toBeLessThanOrEqual(20);
    expect(UI_FONT.detailHint).toBe('24px sans-serif');
  });
});
