/**
 * T-087 feedback VFX — GAP-04 wrong/hint, GAP-03 onboarding, GAP-10 danger pulse.
 *
 * These lock the presentation-phase contract that `beads-game` writes into the
 * snapshot and `view-model` reads back (L5: render stays a pure function of the
 * snapshot). Each GAP gets a game-side phase assertion AND a command-level
 * render assertion, so neither the timer plumbing nor the ring drawing can rot
 * silently (the 假绿 class of defect this 波次 is chasing).
 */

import { describe, it, expect } from 'vitest';
import { RenderModelBuilder, type DrawCommand, type RectCommand, type TextCommand } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { SAVE_KEY } from '../src/game/save-schema.js';
import type { RewardedAdProvider } from '@wxgame/framework';
import { MockRewardedAdProvider } from '../../../packages/framework/src/platform/rewarded-ad.js';
import {
    BEAD_CELL,
    BEAD_PITCH,
    DANGER_PULSE_MS,
    DESIGN_H,
    DESIGN_W,
    EXPAND_BTN_H,
    EXPAND_BTN_HIT_H,
    EXPAND_BTN_LABEL,
    EXPAND_BTN_W,
    GEAR_HIT_SIZE,
    HUD_BAND,
    POWERUP_BAND,
    TRAY_BAND,
    TRAY_BASE_SLOTS,
    TRAY_COLS,
    TRAY_HIT_SIZE,
  TRAY_SLOT,
    TRAY_TIER_SLOTS,
    TRAY_FULL_PULSE_MS,
    WRONG_SHAKE_PX,
    WRONG_FX_MS,
    WRONG_FADE_IN_MS,
    WRONG_HOLD_MS,
    WRONG_FADE_OUT_MS,
    WRONG_FX_RESTART_GATE_MS,
    expandButtonLayout,
    trayLayout,
} from '../src/config/tuning.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { EXPAND_BTN_INK, EXPAND_BTN_TEXT } from '../src/view/palette.js';
import { PLAY_PLAN_D_TOKENS } from '../src/config/wood-palette.js';
import { PLAN_D_URGENT_GLOW } from '../src/view/play-page/shared.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, placeColor, simpleTestLevel, tapInFrame } from './helpers.js';
import type { Harness } from './helpers.js';
import type { BeadsSnapshot } from '../src/game/state.js';

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return builder.end().commands;
}

const URGENT_GLOW_PREFIX = withAlpha(PLAN_D_URGENT_GLOW, 0).slice(0, -2);

/** `[WXG-T-1434]` 告急红晕描边 α（HUD 告急脉冲通道）：`outer=false` 取内层实体描边，`outer=true` 取外层柔光描边。 */
function urgentGlowAlpha(cmds: readonly DrawCommand[], outer = true): number | undefined {
    const hits = cmds.filter(
        (c): c is RectCommand =>
            c.kind === 'rect' &&
            typeof c.stroke === 'string' &&
            c.stroke.startsWith(URGENT_GLOW_PREFIX) &&
            (c as unknown as { back?: boolean }).back === true,
    );
    const hit = outer ? hits[hits.length - 1] : hits[0];
    if (!hit?.stroke) return undefined;
    const m = /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.eE+-]+)\s*\)/.exec(hit.stroke);
    return m ? Number(m[1]) : undefined;
}

/** A stroke-only rounded rect ring = a `drawStateRing` state outline. */
const isRing = (cmd: DrawCommand, stroke: string): boolean =>
    cmd.kind === 'rect' && cmd.stroke === stroke && cmd.fill === undefined;

/** 按字面找一条 `text` 指令（BD-16 / BD-15 两个轻提示 describe 共用）。 */
const textCmd = (cmds: readonly DrawCommand[], want: string): TextCommand | undefined =>
    cmds.find((c) => c.kind === 'text' && c.text === want) as TextCommand | undefined;

describe('T-087 GAP-03 首屏引导', () => {
    // ── [WXG-T-239 · 2026-10-04 屏蔽] → [WXG-T-1153 · TODO-FLOW-06 恢复并重做] ──
    // `ONBOARDING_ENABLED` 已恢复 `true`；引导改为「首关 15 秒零文字 3 步软引导」。
    // 触发门 = 首关（`levelIndex===0 && levels[0]?.id===1`）+ 普通模式 PLAYING + 未退场；
    // 测试关（`simpleTestLevel()` id 90/91）零受扰 ⇒ 原「屏蔽态守卫」两腿改写为「非首关守卫」，
    // 并补一条首关激活正例（K-144：同一结论两种机制各留用例）。
    it('非首关（id 90 测试关）· 首玩也不引导：无呼吸环 + 三个指针全 -1', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t239-shielded-first',
        });
        h.game.giveTrayBead(1); // 首珠仍在托盘（夹具投放）—— 即便有首珠也不引导
        const s = h.game.snapshot;
        expect(s.phase).toBe('playing');
        // ⛔ 非首关：onboarding 恒 false，三个引导指针**恒 -1**（触发门在前短路 ⇒ 算法根本不执行）
        expect(s.onboarding).toBe(false);
        expect(s.guideSlot).toBe(-1);
        expect(s.hintRow).toBe(-1);
        expect(s.hintCol).toBe(-1);
        // 视图层：**没有**蓝呼吸环（原 GAP-03 的可见产物）
        expect(renderSnap(s).some((c) => isRing(c, DEFAULT_PALETTE.hintBlue))).toBe(false);
    });

    it('[WXG-T-1153] 首关（id 1）+ 新档 ⇒ 引导激活：指针非负 + 蓝呼吸环存在', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel({ id: 1 })],
            saveKey: 'wxgame.beads.test.t1153-active',
        });
        h.game.giveTrayBead(1);
        const s = h.game.snapshot;
        expect(s.phase).toBe('playing');
        expect(s.onboarding).toBe(true);
        expect(s.onboardingStep).toBeGreaterThanOrEqual(0);
        // 空盘（无错位珠）+ 托盘有可落珠 ⇒ 兜底腿 step 2：guideSlot 指托盘珠、hint 指首个同色空格。
        expect(s.guideSlot).toBe(0);
        expect(s.hintRow).toBeGreaterThanOrEqual(0);
        expect(s.hintCol).toBeGreaterThanOrEqual(0);
        expect(renderSnap(s).some((c) => isRing(c, DEFAULT_PALETTE.hintBlue))).toBe(true);
    });

    it('非首关：落子后仍不引导（指针保持 -1，不存在「先显示后消失」的中间态）', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t239-shielded-clear',
        });
        h.game.giveTrayBead(1);
        expect(h.game.snapshot.onboarding).toBe(false);

        // 正常落子（首个空格）—— 非首关下引导算法未跑，故用盘面首个空格而非 hint 坐标。
        // ⚠ 落子需**先选中托盘珠**（v2.0 供料关停后放置是两步：选珠 → 点格）。
        const s = h.game.snapshot;
        expect(h.game.selectTraySlot(0), '先选中托盘首珠').toBe(true);
        let placed = false;
        outer: for (let r = 0; r < s.gridRows; r++) {
            for (let c = 0; c < s.gridCols; c++) {
                const cell = s.cells[r * s.gridCols + c]!;
                if (cell.void || cell.state !== 'empty') continue;
                if (h.game.tapGridCell(r, c)) { placed = true; break outer; }
            }
        }
        expect(placed, '至少有一个空格可落').toBe(true);
        // ⛔ 非首关落子后**仍**无引导指针
        expect(h.game.snapshot.onboarding).toBe(false);
        expect(h.game.snapshot.hintRow).toBe(-1);
        expect(h.game.snapshot.guideSlot).toBe(-1);
    });

    it('returning player (runs>0 v2 存量档): zero onboarding from the first frame', () => {
        // WXG-T-097 BD-32：判定改显式 `onboarded` 标记后，「BOOT 未落子即退出」
        // **应**再看引导（这正是本 BD 修的洞）⇒ 回访老玩家场景改用 v2 存量档
        // （runs=5，normalize 一次性迁移 onboarded=true）表达。
        const storage = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
        storage.set(SAVE_KEY, JSON.stringify({
            version: 2,
            runs: 5,
            maxUnlockedLevel: 1,
            currentLevel: 1,
            sprintBestScore: 0,
            sprintBestStage: 0,
            starsByLevel: [],
            settings: { bgmMuted: false, sfxMuted: false, reduceMotion: false, largeText: false },
        }));
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: SAVE_KEY,
            storage,
        });
        h.advance(1 / 60);
        expect(h.game.snapshot.onboarding).toBe(false);
    });
});

describe('T-087 GAP-04 wrong 态', () => {
    it('a colour-mismatch reject arms a 200 ms danger shake on the rejected cell', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t087-wrong',
        });
        const game = h.game;
        // cell (0,0) wants colour 1; feed colour 2 → mismatch reject.
        const slot = game.giveTrayBead(2);
        expect(game.selectTraySlot(slot)).toBe(true);
        expect(game.tapGridCell(0, 0)).toBe(false); // rejected
        expect(h.last<{ row: number; col: number }>('bead:rejected')).toMatchObject({ row: 0, col: 0 });

        h.advance(1 / 60); // one step → progress > 0
        const s = game.snapshot;
        expect(s.wrongRow).toBe(0);
        expect(s.wrongCol).toBe(0);
        expect(s.wrongProgress).toBeGreaterThan(0);
        expect(s.wrongProgress).toBeLessThanOrEqual(1);

        // danger ring present on that cell while animating.
        expect(renderSnap(s).some((c) => isRing(c, DEFAULT_PALETTE.danger))).toBe(true);

        // After the 200 ms budget the fx clears itself.
        h.advance(0.35);
        expect(game.snapshot.wrongProgress).toBe(0);
        expect(game.snapshot.wrongRow).toBe(-1);
    });
});

describe('WXG-T-102 wrong danger 描边单次脉冲 + 500ms 重启门（BD-29）', () => {
    /** `wrong` 格的 danger 只描边环（与 view-model 的 `drawStateRing` 同形）。 */
    const dangerRing = (cmds: readonly DrawCommand[]): RectCommand | undefined =>
        cmds.find(
            (c): c is RectCommand =>
                c.kind === 'rect' && c.stroke === DEFAULT_PALETTE.danger && c.fill === undefined,
        );

    /** 给定归一化进度 `p`（0..1）时 danger 描边环的 α（无环 ⇒ 0）。 */
    const alphaAt = (base: BeadsSnapshot, p: number, reduceMotion = false): number => {
        const cmd = dangerRing(
            renderSnap({ ...base, wrongRow: 0, wrongCol: 0, wrongProgress: p, reduceMotion }),
        );
        return cmd?.alpha ?? 0;
    };

    /** 造一个「已处于 wrong 态」的快照（(0,0) 空槽、需求色 1，给色 2 → mismatch）。 */
    const wrongBase = (saveKey: string): BeadsSnapshot => {
        const h = createBeadsHarness({
      noAssemble: true, levels: [simpleTestLevel()], saveKey });
        const slot = h.game.giveTrayBead(2);
        expect(h.game.selectTraySlot(slot)).toBe(true);
        expect(h.game.tapGridCell(0, 0)).toBe(false); // mismatch → 起播
        h.advance(1 / 60);
        const s = h.game.snapshot;
        expect(s.wrongRow).toBe(0);
        return s;
    };

    it('α 包络 = 淡入 60 → 保持 80 → 淡出 60，一次 fx 窗口内极值点 = 1（不往复）', () => {
        // 分段常量自洽：三段和 = `WRONG_FX_MS`（规格 ux-spec §5:180「＝200ms」）。
        expect(WRONG_FADE_IN_MS + WRONG_HOLD_MS + WRONG_FADE_OUT_MS).toBe(WRONG_FX_MS);

        const base = wrongBase('wxgame.beads.test.t102-envelope');

        // 分段锚点（ms）：淡入中点 → 0.75（ease-out）；保持中 → 1；淡出中点 → 0.75（ease-in）。
        const inMid = WRONG_FADE_IN_MS / 2;
        const holdMid = WRONG_FADE_IN_MS + WRONG_HOLD_MS / 2;
        const outMid = WRONG_FADE_IN_MS + WRONG_HOLD_MS + WRONG_FADE_OUT_MS / 2;
        expect(alphaAt(base, inMid / WRONG_FX_MS)).toBeCloseTo(0.75, 4);
        expect(alphaAt(base, holdMid / WRONG_FX_MS)).toBeCloseTo(1, 6);
        expect(alphaAt(base, outMid / WRONG_FX_MS)).toBeCloseTo(0.75, 4);
        // 两端归零：窗口入口 α≈0、出口 α=0（单次脉冲 ⇒ 起点与终点同一水平）。
        expect(alphaAt(base, 1 / WRONG_FX_MS)).toBeLessThan(0.05);
        expect(alphaAt(base, 1)).toBeCloseTo(0, 6);

        // 全窗采样 400 点：α 序列的**极值点**（峰 + 谷）计数 ≤1，且峰值命中 1。
        const N = 400;
        let prev = alphaAt(base, 1 / N);
        let dir = 0; // +1 上升 / -1 下降 / 0 平台
        let extrema = 0;
        let max = prev;
        for (let i = 2; i <= N; i++) {
            const cur = alphaAt(base, i / N);
            if (cur > max) max = cur;
            const d = cur > prev ? 1 : cur < prev ? -1 : 0;
            if (d !== 0) {
                if (dir !== 0 && d !== dir) extrema++; // 方向翻转 = 一个极值点
                dir = d;
            }
            prev = cur;
        }
        expect(extrema).toBe(1); // 旧实现 |sin(2πp)| 在此为 2 ⇒ 本断言锁死「单峰」回归
        expect(max).toBeCloseTo(1, 6);
    });

    it('reduceMotion：退静态红描边（α 恒 1，0 往复）+ 抖动位移归零', () => {
        const base = wrongBase('wxgame.beads.test.t102-reduce');

        // 静态：窗口内多处相位 α 恒 1（无任何起伏 ⇒ 0 往复）。
        for (const ms of [10, 60, 100, 140, 190]) {
            expect(alphaAt(base, ms / WRONG_FX_MS, true)).toBeCloseTo(1, 6);
        }

        // 抖动位移归零：同相位下 reduceMotion 档的环 x == 落位 x（位移通道关闭）。
        const at = (reduceMotion: boolean) =>
            renderSnap({ ...base, reduceMotion, wrongProgress: 0.125 });
        const shaken = dangerRing(at(false));
        const still = dangerRing(at(true));
        expect(shaken).toBeDefined();
        expect(still).toBeDefined();
        expect(shaken!.x - still!.x).toBeCloseTo(WRONG_SHAKE_PX, 3);
    });

    it('500ms 重启门：门内连点不重启（沿用相位 / 已结束则不给），门外重启', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t102-gate',
        });
        const game = h.game;
        h.advance(1 / 60); // 进 PLAYING
        const slot = game.giveTrayBead(2);

        // t≈16.7ms：首次拒绝 → 起播 fx。此后连点都**不重新选中**（拒绝不取珠，选择留存）。
        expect(game.selectTraySlot(slot)).toBe(true);
        expect(game.tapGridCell(0, 0)).toBe(false);
        h.advance(0.1); // +100ms ⇒ 相位 ≈ 100/200
        expect(game.snapshot.wrongProgress).toBeCloseTo(0.5, 1);

        // ① 门内、fx 仍在播（距起播 100ms < 500ms）：连点**不重启** ⇒ 相位继续推进。
        expect(game.tapGridCell(0, 0)).toBe(false);
        h.advance(1 / 60);
        expect(game.snapshot.wrongRow).toBe(0);
        expect(game.snapshot.wrongProgress).toBeGreaterThan(0.5); // 若重启会回落 ≈0.08

        // ② 门内、fx 已自然结束（≈383ms，仍 <500ms）：连点**不给任何视觉反馈**。
        h.advance(0.25);
        expect(game.snapshot.wrongProgress).toBe(0); // 200ms 到点已清
        expect(game.tapGridCell(0, 0)).toBe(false);
        h.advance(1 / 60);
        expect(game.snapshot.wrongProgress).toBe(0);
        expect(game.snapshot.wrongRow).toBe(-1);

        // ③ 跨过 500ms 门（≈950ms）：连点**重启** fx ⇒ 相位从小重新起。
        h.advance(WRONG_FX_RESTART_GATE_MS / 1000 + 0.05);
        expect(game.tapGridCell(0, 0)).toBe(false);
        h.advance(1 / 60);
        expect(game.snapshot.wrongRow).toBe(0);
        expect(game.snapshot.wrongProgress).toBeGreaterThan(0);
        expect(game.snapshot.wrongProgress).toBeLessThan(0.25); // 刚起播（非沿用旧相位）
    });
});

describe('T-087 GAP-10 告急脉冲', () => {
    it('urgent timer switches to danger and pulses its alpha over the 1 s loop', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t087-danger',
        });
        const base = h.game.snapshot;
        // `[WXG-T-1428]` 告急同频 → `[WXG-T-1434]` 告急红晕：单一节拍包络 `urgentClockEnvelope`
        // 驱动计时读数（α 恒 1）与 HUD 红晕描边（内层 0.78·pulse / 外层 0.3·pulse）；预警周期
        // 1000ms、活跃 340ms、pulse = sin(bt·π)，故 pulseClock=0 为休止谷、170 为活跃峰。
        const snapLo: BeadsSnapshot = { ...base, urgent: true, urgentVisual: true, pulseClock: 0 };
        const snapHi: BeadsSnapshot = { ...base, urgent: true, urgentVisual: true, pulseClock: 170 };

        // `[WXG-T-1261]` 告急锚点随方案 D 迁移：danger 红字退场 ⇒ 计时读数改 `urgentTimerText`
        // 象牙白（`[WXG-T-1434]` 起脉冲迁至红晕描边，读数 α 恒 1 为不变量）。
        const urgentText = (cmds: readonly DrawCommand[]) =>
            cmds.find(
                (c): c is Extract<DrawCommand, { kind: 'text' }> =>
                    c.kind === 'text' && c.fill === PLAY_PLAN_D_TOKENS.urgentTimerText,
            );

        const loCmds = renderSnap(snapLo);
        const hiCmds = renderSnap(snapHi);
        const loText = urgentText(loCmds);
        expect(loText, '告急计时读数在册（方案 D urgentTimerText 腿）').toBeDefined();
        expect(loText!.alpha ?? 1, '告急计时读数 α 恒 1（脉冲在红晕描边）').toBeCloseTo(1, 5);

        const loGlow = urgentGlowAlpha(loCmds, true);
        const hiGlow = urgentGlowAlpha(hiCmds, true);
        expect(loGlow, '告急红晕外描边在册（PLAN_D_URGENT_GLOW）').toBeDefined();
        expect(hiGlow, '告急红晕外描边在册（PLAN_D_URGENT_GLOW）').toBeDefined();
        expect(loGlow!, '休止谷 pulse=0 ⇒ 外描边 α=0').toBeCloseTo(0, 5);
        expect(hiGlow!, '活跃峰 pulse=1 ⇒ 外描边 0.3·pulse').toBeCloseTo(0.3, 5);
        expect(urgentGlowAlpha(hiCmds, false)!, '活跃峰 pulse=1 ⇒ 内描边 0.78·pulse').toBeCloseTo(0.78, 5);

        // Non-urgent ⇒ timer text is not danger at all.
        const calm = renderSnap({ ...base, urgent: false, pulseClock: 250 });
        expect(urgentText(calm)).toBeUndefined();

        // 时钟图标在册：方案 D 走 `hudClock` 容器 Ø26 实体圆（fill/stroke 随脉冲 α，r=13 唯一锚）。
        expect(
            renderSnap(snapLo).some(
                (c) =>
                    c.kind === 'circle' &&
                    c.r === 13 &&
                    // v1.24 HUD 底部化（WXG-T-141）：时钟住棋盘带**下方**（y > gridTop）。
                    c.y > snapLo.gridTop,
            ),
        ).toBe(true);
    });
});

describe('WXG-T-088 D1/E2 可访问性开关消费', () => {
    const firstRect = (
        cmds: readonly DrawCommand[],
        stroke: string,
    ): RectCommand | undefined =>
        cmds.find(
            (c): c is RectCommand => c.kind === 'rect' && c.stroke === stroke && c.fill === undefined,
        );
    const textWith = (
        cmds: readonly DrawCommand[],
        pred: (t: TextCommand) => boolean,
    ): TextCommand | undefined =>
        cmds.find((c): c is TextCommand => c.kind === 'text' && pred(c));

    it('D1 reduceMotion：告急脉冲静态化（红晕描边 α 恒定，不再 0↔0.3）', () => {
        const h = createBeadsHarness({
      noAssemble: true, saveKey: 'wxgame.beads.test.t088-danger' });
        const base = h.game.snapshot;
        // `[WXG-T-1434]` 告急脉冲迁至 HUD 红晕描边：pulsing 随 pulseClock 变化，reduceMotion 恒为 0.3×0.6。
        const danger = (cmds: readonly DrawCommand[]) =>
            textWith(cmds, (t) => t.fill === PLAY_PLAN_D_TOKENS.urgentTimerText);

        const pulsingLo = urgentGlowAlpha(renderSnap({ ...base, urgent: true, urgentVisual: true, pulseClock: 0, reduceMotion: false }));
        const pulsingHi = urgentGlowAlpha(renderSnap({ ...base, urgent: true, urgentVisual: true, pulseClock: 170, reduceMotion: false }));
        const stillLo = urgentGlowAlpha(renderSnap({ ...base, urgent: true, urgentVisual: true, pulseClock: 0, reduceMotion: true }));
        const stillHi = urgentGlowAlpha(renderSnap({ ...base, urgent: true, urgentVisual: true, pulseClock: 170, reduceMotion: true }));
        expect(pulsingLo, '告急红晕描边在册').toBeDefined();
        expect(pulsingHi, '告急红晕描边在册').toBeDefined();
        expect(stillLo, '减弱动效下告急红晕描边保留').toBeDefined();
        expect(danger(renderSnap({ ...base, urgent: true, urgentVisual: true, pulseClock: 0, reduceMotion: true }))).toBeDefined();
        expect(pulsingLo!, '休止谷 pulse=0').toBeCloseTo(0, 5);
        expect(pulsingHi!, '活跃峰 pulse=1 ⇒ 0.3').toBeCloseTo(0.3, 5);
        expect(stillLo!, '减弱动效静态 pulse=0.6 ⇒ 0.3×0.6').toBeCloseTo(0.3 * 0.6, 5);
        expect(stillHi!, '减弱动效不随 pulseClock 变化').toBeCloseTo(stillLo!, 10);
    });

    // [WXG-T-239] 本腿曾随 `ONBOARDING_ENABLED = false` 改写为「屏蔽态下环不存在」反向守卫，
    // 并留注「恢复引导时应改回原 α 断言」⇒ [WXG-T-1153 · TODO-FLOW-06 恢复] 本腿**照注复原**：
    // 首关（id 1）新档引导激活后，reduceMotion=false → 呼吸 α=breathe(0)=0.5；true → 静态环 α=1。
    it('D1 reduceMotion：引导呼吸环呼吸/静态（恢复腿）', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel({ id: 1 })],
            saveKey: 'wxgame.beads.test.t1153-d1',
        });
        h.game.giveTrayBead(1);
        expect(h.game.snapshot.onboarding).toBe(true);

        const pulsing = firstRect(
            renderSnap({ ...h.game.snapshot, reduceMotion: false, pulseClock: 0 }),
            DEFAULT_PALETTE.hintBlue,
        );
        const still = firstRect(
            renderSnap({ ...h.game.snapshot, reduceMotion: true, pulseClock: 0 }),
            DEFAULT_PALETTE.hintBlue,
        );
        expect(pulsing, '呼吸帧应有 hintBlue 环').toBeDefined();
        expect(pulsing!.alpha).toBeCloseTo(0.5, 5); // breathe(0) → lo
        expect(still, '减弱动效仍有静态环').toBeDefined();
        expect(still!.alpha).toBeCloseTo(1, 5);
    });

    it('D1 reduceMotion：错误抖动位移归零（±px → 0）', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t088-shake',
        });
        const game = h.game;
        const slot = game.giveTrayBead(2); // (0,0) 要求色 1，给色 2 → 色不符拒绝
        expect(game.selectTraySlot(slot)).toBe(true);
        expect(game.tapGridCell(0, 0)).toBe(false);
        h.advance(1 / 60);
        const s = game.snapshot;
        expect(s.wrongProgress).toBeGreaterThan(0);

        // 同一相位（p=0.125 → sin(π/2)=1，位移最大）对比抖动与静态。
        const shaken = firstRect(
            renderSnap({ ...s, reduceMotion: false, wrongProgress: 0.125 }),
            DEFAULT_PALETTE.danger,
        );
        const still = firstRect(
            renderSnap({ ...s, reduceMotion: true, wrongProgress: 0.125 }),
            DEFAULT_PALETTE.danger,
        );
        expect(shaken).toBeDefined();
        expect(still).toBeDefined();
        // 静态档无位移 → x 为落位；抖动档偏移一个 WRONG_SHAKE_PX。
        expect(shaken!.x - still!.x).toBeCloseTo(WRONG_SHAKE_PX, 3);
        // 减弱动效下红描边仍画（静态高亮），只是不再抖动/闪烁。
        expect(still!.alpha).toBeCloseTo(1, 5);
    });

    it('E2 largeText：正文/说明类字号放大，数字与标题不受影响', () => {
        const h = createBeadsHarness({
      noAssemble: true, saveKey: 'wxgame.beads.test.t088-large' });
        const base = h.game.snapshot;
        // `[WXG-T-1261]` `LV ` 小字随方案 D 退场（关标改 `UI_FONT.levelCellName` 恒 24 粗体、
        // 不随档）⇒ 正文类锚点迁道具卡标签（`bodyFont(largeText, 'sub')`）。
        const cardLabel = (snap: BeadsSnapshot) =>
            textWith(renderSnap(snap), (t) => t.text === '熨贴片');

        // F7⑤（v1.3）：HUD 小字最小 28px（22px 作废，art-bible §6 / a11y E1 floor）。
        expect(cardLabel({ ...base, largeText: false })!.font).toBe('28px sans-serif');
        expect(cardLabel({ ...base, largeText: true })!.font).toBe('35px sans-serif'); // 28 × 1.25

        // 倒计时数字（正文以外）在开关下字号不变。
        const timer = (snap: BeadsSnapshot) =>
            textWith(renderSnap(snap), (t) => /^\d+:\d\d$/.test(t.text));
        expect(timer({ ...base, largeText: true })!.font).toBe('bold 34px sans-serif'); // UI_FONT.stat 恒档
    });
});

describe('T-097 BD-16 无效落点轻提示（ux-spec §5 / input-control §8-7）[WXG-T-1173 文案腿已删]', () => {
    /** 复刻 view-model 的格心公式（§3.3 冻结常量），不引内部布局对象。 */
    const cellCenter = (snap: BeadsSnapshot, row: number, col: number) => ({
        x: snap.gridLeft + BEAD_CELL / 2 + BEAD_PITCH * col,
        y: snap.gridTop - BEAD_CELL / 2 - BEAD_PITCH * row,
    });

    it('无选中珠点可落空格 → 静默（[WXG-T-1173] BD-16 文案腿已删）；零请求、零事件', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t097-hint-on',
        });
        h.game.giveTrayBead(1); // v2.0（WXG-T-136）：供料关停 ⇒ 死路径塞珠：托盘持珠但**未选中**
        const before = h.game.snapshot;
        expect(before.traySelected).toBe(-1);

        const p = cellCenter(before, 2, 1);
        const plays = h.audio.played.length;
        tapInFrame(h, p.x, p.y);

        const s = h.game.snapshot;
        // [WXG-T-1173 · K-053 划线] 旧「先选一颗珠子」文案腿已删 ⇒ 无选中点空格静默，
        // 指路改由闲置静止蓝环接手（`systems/idle-hint.ts`）；用例保留，断言反转。
        // §8-7 判据：S3 计数 0 —— 前置缺口不产生任何请求；通道**静默**
        // （`audio-events §1` 无对应 clip，不得新造）。
        expect(h.count('bead:placed')).toBe(0);
        expect(h.count('bead:rejected')).toBe(0);
        expect(h.audio.played).toHaveLength(plays);

        // 视图层：⛔ 不得再出现该文案的文本命令（旧断言：格心居中文本）。
        expect(textCmd(renderSnap(s), '先选一颗珠子')).toBeUndefined();

        // 通道全程静默（旧「窗口内恒亮、过窗即清」语义随文案腿一并删除）。
        h.advance(0.2);
    });

    it('已填格维持 §8-5 零反馈帧：无选中再点它不给轻提示', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t097-hint-filled',
        });
        // v2.0（WXG-T-136）：供料关停 ⇒ 夹具珠直接投放并落子（原「首供后 placeAnyMatching」作废）。
        expect(placeColor(h.game, h.game.grid.requiredColor(0, 0), 0, 0)).toBe(true);

        const snap = h.game.snapshot;
        const idx = snap.cells.findIndex((c) => c.state === 'filled');
        expect(idx).toBeGreaterThanOrEqual(0);
        const row = Math.floor(idx / snap.gridCols);
        const col = idx % snap.gridCols;
        const plays = h.audio.played.length;

        tapInFrame(h, cellCenter(snap, row, col).x, cellCenter(snap, row, col).y);

        const after = h.game.snapshot;
        expect(after.cells[idx]!.state).toBe('filled'); // 世界态未被改动
        expect(h.count('bead:placed')).toBe(1); // 只有此前那一次合法落子
        expect(h.count('bead:rejected')).toBe(0);
        expect(h.audio.played).toHaveLength(plays);
        expect(textCmd(renderSnap(after), '先选一颗珠子')).toBeUndefined();
    });
});

describe('T-097 BD-15 btn_expand 路由与占位（input-control §2.1/§2.2 · powerups §2.6 布局 A）', () => {
    const eb = expandButtonLayout();
    /** 热区中心（= 视觉框中心，二者同心）。 */
    const BTN_MID = { x: eb.hitX + eb.hitW / 2, y: eb.hitBottom + eb.hitH / 2 };

    function adSpy(): { provider: RewardedAdProvider; calls: string[] } {
        const calls: string[] = [];
        const inner = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createRewardedAdProvider();
        const provider = new Proxy(inner, {
            get(target, prop, receiver) {
                const value = Reflect.get(target, prop, receiver);
                if (typeof value !== 'function') return value;
                return (...args: unknown[]) => {
                    calls.push(String(prop));
                    return (value as (...a: unknown[]) => unknown).apply(target, args);
                };
            },
        }) as RewardedAdProvider;
        return { provider, calls };
    }

    const mk = (provider?: RewardedAdProvider) =>
        createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t097-expand',
            ...(provider ? { rewardedAd: provider } : {}),
        });

    /** Node 宿主 = `MockRewardedAdProvider(null)`（等显式 settle），与 `revive.test` 同口径。 */
    const mockAd = (h: Harness): MockRewardedAdProvider =>
        h.services.rewardedAd as unknown as MockRewardedAdProvider;

    it('基础档点热区中心 → 吞掉 + 拉 tray-expand 位，看完升到 24 槽（§3.4 v1.83）', () => {
        const spy = adSpy();
        const h = mk(spy.provider);
        h.advance(1 / 60); // 首供已在托盘（v1.17 GAP-02）

        const plays = h.audio.played.length;
        expect(h.game.tray.capacity).toBe(TRAY_BASE_SLOTS);
        expect(TRAY_BASE_SLOTS).toBe(TRAY_TIER_SLOTS[0]);

        // 吞掉：路由命中优先级 4，不落到槽/格（`input-control §2.1`）。
        expect(h.game.tapDesign(BTN_MID.x, BTN_MID.y)).toBe(true);
        expect(spy.calls).toContain('load');
        expect(spy.calls).toContain('show');
        expect(h.game.watchingAd).toBe(true);
        // 未看完 ⇒ 容量不动（先广告后扩容，⛔ 不是点了就给）。
        expect(h.game.tray.capacity).toBe(TRAY_BASE_SLOTS);
        expect(h.game.powerups.usedCount).toBe(0);
        // 静默：`audio-events §1` 无占位点击音，不得新造。
        expect(h.audio.played).toHaveLength(plays);

        mockAd(h).settle('complete');
        expect(h.game.tray.capacity).toBe(TRAY_TIER_SLOTS[1]); // 24 槽
        expect(h.count('tray:expanded')).toBe(1);
    });

    it('广告失败 ⇒ 不免费白送扩容，托盘保持 12 槽（Phase1 A2 安全收口）', () => {
        const h = mk();
        h.advance(1 / 60);
        expect(h.game.tapDesign(BTN_MID.x, BTN_MID.y)).toBe(true);
        expect(h.game.watchingAd).toBe(true);

        mockAd(h).settle('error');

        expect(h.game.watchingAd).toBe(false);
        expect(h.game.tray.capacity).toBe(TRAY_TIER_SLOTS[0]);
        expect(h.count('tray:expanded')).toBe(0);
    });

    it('两档之后顶档（48 槽）⇒ 按钮消失、`trayCanExpand` 为假、不可再拉广告', () => {
        const h = mk();
        h.advance(1 / 60);
        expect(h.game.expandTray()).toBe(true); // 24
        expect(h.game.expandTray()).toBe(true); // 48
        expect(h.game.tray.capacity).toBe(TRAY_TIER_SLOTS[2]);
        expect(h.game.snapshot.trayCanExpand).toBe(false);
        expect(h.game.expandTray()).toBe(false); // 顶档：机制层直接拒

        const emitted = h.emitted.length;
        const calls = mockAd(h).placement;
        expect(h.game.requestTrayExpand()).toBe(false); // 顶档：不再拉广告
        expect(mockAd(h).placement).toBe(calls);
        expect(h.emitted.length).toBe(emitted);
    });

    it('PAUSED 下点扩展零响应（遮罩吞掉，§8-1）', () => {
        const h = mk();
        h.advance(1 / 60);
        tapInFrame(h, GEAR_HIT_SIZE / 2, (HUD_BAND.yMin + HUD_BAND.yMax) / 2);
        expect(h.game.phase).toBe('paused');
        const emitted = h.emitted.length;

        tapInFrame(h, BTN_MID.x, BTN_MID.y);

        expect(h.emitted.length).toBe(emitted);
        expect(h.game.phase).toBe('paused');
    });

    it('几何：热区 132×88（accessibility C1）、视觉同心、与槽热区/道具带零重叠', () => {
        expect([eb.hitW, eb.hitH]).toEqual([EXPAND_BTN_W, EXPAND_BTN_HIT_H]);
        expect([EXPAND_BTN_W, EXPAND_BTN_HIT_H]).toEqual([132, 88]);
        // 视觉高 48 < 88 ⇒ 只扩热区不改视觉，二者同心。
        expect([eb.w, eb.h]).toEqual([EXPAND_BTN_W, EXPAND_BTN_H]);
        expect(eb.bottom + eb.h / 2).toBeCloseTo(eb.hitBottom + eb.hitH / 2, 6);
        // 落在 `TRAY_BAND` 带下沿之内（§3.4 v1.20）。
        expect(eb.hitBottom).toBeGreaterThanOrEqual(TRAY_BAND.yMin);
        expect(eb.hitBottom + eb.hitH).toBeLessThanOrEqual(TRAY_BAND.yMax);
        // 与 `POWERUP_BAND`（顶 200）不侵。
        expect(eb.hitBottom).toBeGreaterThan(POWERUP_BAND.yMax);
        // `[WXG-T-1082 · 用户 2026-11-26 裁定]` **放宽「零重叠」**：用户要求「扩展按钮压住一部分底槽」
        // ⇒ 按钮热区与槽热区在几何上必然重叠（T-1082 面板整体下移后，2 行档末槽底 282 vs 按钮热区顶 304）。
        // 新判据：① 热区重叠量 ≤ `EXPAND_BTN_SLOT_HIT_OVERLAP`（24dp，留给 §8-2 仲裁的口径）；
        // ② **槽体**（`TRAY_SLOT` 方块）不得被按钮**视觉框**压住（容差 4dp，覆盖圆角/描边余量）。
        const half = TRAY_HIT_SIZE / 2;
        {
            const lay = trayLayout(Math.ceil(TRAY_BASE_SLOTS / TRAY_COLS));
            for (let row = 0; row < Math.ceil(TRAY_BASE_SLOTS / TRAY_COLS); row++) {
                const cy = lay.slotCenterY(row);
                expect(eb.hitBottom + eb.hitH - (cy - half), `第 ${row} 行热区重叠量`).toBeLessThanOrEqual(24);
                expect(cy - TRAY_SLOT / 2, `第 ${row} 行槽体不得被按钮视觉框压住`)
                    .toBeGreaterThan(eb.bottom + eb.h - 4);
            }
        }
    });

    it('渲染：胶囊底 + 「扩展」白字 + 常驻 ad_badge 角标（§1.3 / §1.4）', () => {
        const h = mk();
        h.advance(1 / 60);
        const cmds = renderSnap(h.game.snapshot);
        const rects = cmds.filter((c): c is RectCommand => c.kind === 'rect');

        const capsule = rects.find(
            (r) => r.fill === EXPAND_BTN_INK && r.w === EXPAND_BTN_W && r.h === EXPAND_BTN_H,
        );
        expect(capsule).toBeDefined();
        expect(capsule!.x).toBeCloseTo(eb.x, 6);
        expect(capsule!.y).toBeCloseTo(eb.bottom, 6);

        expect(textCmd(cmds, EXPAND_BTN_LABEL)).toBeDefined();

        // `[WXG-T-1261]` 角标腿随方案 D 随迁：adBadge 28² 矩形角标退场 ⇒ btn_expand 木钮左置
        // 广告指示（位图腿 = `adIcon` 24² blit；缺图腿 = ▶ 三角 polygon，`EXPAND_BTN_TEXT` 墨）。
        // rig 无位图 resolver ⇒ 取缺图腿钉「指示图元在册」（顶点在缓冲、命令仅带 fill ⇒ 只钉存在与墨色）。
        const glyph = cmds.find(
            (c): c is Extract<DrawCommand, { kind: 'polygon' }> =>
                c.kind === 'polygon' && (c as { fill?: unknown }).fill === EXPAND_BTN_TEXT,
        );
        expect(glyph).toBeDefined();
    });
});

// ══════════════════ T-097 BD-10 满槽告警面板描边（ux-spec §5 / assets-spec §1.5）══════════════════
describe('T-097 BD-10 满槽告警面板描边', () => {
    // v1.83 三档：基础档 = 12 槽（1 行）；仍可扩容 ⇒ 面板另含**一行虚线预览**（面板高按绘制行数）。
    const lay1 = trayLayout(Math.ceil(TRAY_BASE_SLOTS / TRAY_COLS) + 1);

    /**
     * 面板尺寸那条 danger 描边环。`wrong` 态用的也是 `palette.danger`
     * （`drawStateRing` 单格尺寸）⇒ 只能按**几何**分辨，不按颜色。
     */
    const panelRing = (cmds: readonly DrawCommand[]): RectCommand | undefined =>
        cmds.find(
            (c): c is RectCommand =>
                c.kind === 'rect' &&
                c.fill === undefined &&
                c.stroke === DEFAULT_PALETTE.danger &&
                Math.abs(c.w - lay1.panelW) < 1e-6 &&
                Math.abs(c.h - lay1.panelH) < 1e-6,
        );

    /** 灌满基线容量（白盒给料，绕开供料节奏——本条只测表现层通道）。 */
    function mkFull(saveKey: string): Harness {
        const h = createBeadsHarness({
      noAssemble: true, levels: [simpleTestLevel()], saveKey });
        h.advance(1 / 60);
        for (let i = 0; i < TRAY_BASE_SLOTS; i++) h.game.giveTrayBead(1);
        h.advance(1 / 60);
        return h;
    }

    /** 连续 `n` 帧的描边 α 序列（每帧重跑 `buildBeadsFrame`，L5 纯函数）。 */
    function alphaSeq(h: Harness, n: number): number[] {
        const out: number[] = [];
        for (let f = 0; f < n; f++) {
            const ring = panelRing(renderSnap(h.game.snapshot));
            out.push(ring ? ring.alpha ?? 1 : NaN);
            h.advance(1 / 60);
        }
        return out;
    }

    it('满槽：面板边缘 2px danger 描边，几何与 trayLayout() 同源', () => {
        const h = mkFull('wxgame.beads.test.t097-full');
        const s = h.game.snapshot;
        expect(s.traySlots.every((sl) => sl.state !== 'free')).toBe(true);

        const ring = panelRing(renderSnap(s));
        expect(ring).toBeDefined();
        expect(ring!.lineWidth).toBe(2);
        expect(ring!.x).toBeCloseTo(lay1.panelX, 6);
        expect(ring!.y).toBeCloseTo(lay1.panelBottom, 6);
    });

    it('未满槽：零面板描边（不得常驻红框）', () => {
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.t097-notfull',
        });
        h.advance(1 / 60);
        h.game.giveTrayBead(1);
        h.advance(1 / 60);
        expect(h.game.snapshot.traySlots.some((sl) => sl.state === 'free')).toBe(true);
        expect(panelRing(renderSnap(h.game.snapshot))).toBeUndefined();
    });

    it('呼吸：α 在 0.6↔1.0 间往返，周期 = TRAY_FULL_PULSE_MS（2Hz ≤3Hz）', () => {
        const h = mkFull('wxgame.beads.test.t097-breathe');
        const seq = alphaSeq(h, 90);
        expect(seq.every((a) => !Number.isNaN(a))).toBe(true);

        const periodFrames = Math.round(TRAY_FULL_PULSE_MS / (1000 / 60)); // 周期 = 30 帧
        expect(periodFrames).toBe(30);
        // 整周期同相（±0 容差 0.02）；半周期必有明显差值（三角波不会“常亮”）。
        for (let f = 0; f + periodFrames < seq.length; f++) {
            expect(Math.abs(seq[f]! - seq[f + periodFrames]!)).toBeLessThan(0.02);
        }
        const half = Math.round(periodFrames / 2); // 15 帧 = 半周期
        let maxDelta = 0;
        for (let f = 0; f + half < seq.length; f++) {
            maxDelta = Math.max(maxDelta, Math.abs(seq[f]! - seq[f + half]!));
        }
        expect(maxDelta).toBeGreaterThan(0.1);
        expect(Math.min(...seq)).toBeCloseTo(0.6, 1);
        expect(Math.max(...seq)).toBeCloseTo(1, 1);
        // 单周期 500ms ⇒ 1s 内两档往返，非「常亮」也非高频闪。
        expect(new Set(seq.slice(0, 60).map((a) => a.toFixed(3))).size).toBeGreaterThanOrEqual(2);
    });

    it('D1 减弱动效：描边保留但 α 恒 1（退静态，不消失）', () => {
        const h = mkFull('wxgame.beads.test.t097-reduce');
        // v1.8：D1 开关已迁菜单 settings overlay；动作入口与渲染判据不变。
        h.game.applySettingsAction('toggle-reduce-motion');
        expect(h.game.reduceMotion).toBe(true);

        const seq = alphaSeq(h, 40);
        expect(seq.every((a) => !Number.isNaN(a))).toBe(true); // 通道仍在
        expect(seq.every((a) => a === 1)).toBe(true); // 但不动
    });

    /**
     * 自相关估周期：返回使 `seq[f] == seq[f+lag]` 对全部 `f` 成立的最小 `lag`（帧）。
     * 不用「签名种数 ≥2」这种弱断言（可被其它动画伪满足，探针修订 17 同口径）。
     */
    function estPeriod(seq: readonly number[], tol = 0.02): number | null {
        for (let lag = 5; lag * 2 <= seq.length; lag++) {
            let same = true;
            for (let f = 0; f + lag < seq.length; f++) {
                if (Math.abs(seq[f]! - seq[f + lag]!) > tol) {
                    same = false;
                    break;
                }
            }
            if (same) return lag;
        }
        return null;
    }

    /** HUD 告急红晕外描边 α（`[WXG-T-1434]` 告急脉冲通道：`stroke: withAlpha(PLAN_D_URGENT_GLOW, 0.3*pulse)`）。 */
    function hudIconAlpha(cmds: readonly DrawCommand[]): number {
        const a = urgentGlowAlpha(cmds, true);
        return a === undefined ? NaN : a;
    }

    it('叠加（timer-gameover §8-10）：告急与满槽两区各自往复，各自 ≤3Hz', () => {
        // 单一实例内同时造出「告急 + 满槽」——两个主体同屏才有 §8-10 可谈。
        // 夹具（v2.0 修订，WXG-T-136）：供料关停 ⇒ 满槽改由 giveTrayBead 死路径直接
        // 灌满（原「A′ 下合法供料自然灌满」前提作废）；告急仍由最短关 180s 自然流到阈值。
        const rows = Array.from({ length: 12 }, (_, i) =>
            Array.from({ length: 13 }, (_, j) => String(((i + j) % 3) + 1)).join(''),
        );
        const h = createBeadsHarness({
      noAssemble: true,
            levels: [simpleTestLevel({ id: 92, rows: 12, cols: 13, time: 180, pattern: rows })],
            saveKey: 'wxgame.beads.test.t097-overlay',
        });
        for (let i = 0; i < TRAY_BASE_SLOTS; i++) {
            expect(h.game.giveTrayBead(1)).toBeGreaterThanOrEqual(0);
        }
        expect(h.game.snapshot.traySlots.every((sl) => sl.state !== 'free')).toBe(true);
        for (let t = 0; t < 200 && !h.game.snapshot.urgent; t++) h.advance(1);
        expect(h.game.snapshot.urgent).toBe(true);
        expect(h.game.phase).toBe('playing');

        const tray: number[] = [];
        const hud: number[] = [];
        for (let f = 0; f < 140; f++) {
            const cs = renderSnap(h.game.snapshot);
            const ring = panelRing(cs);
            tray.push(ring ? ring.alpha ?? 1 : NaN);
            hud.push(hudIconAlpha(cs));
            h.advance(1 / 60);
        }
        // 两主体同时在场上（满槽描边在告急期间仍存在）。
        expect(tray.every((a) => !Number.isNaN(a))).toBe(true);
        expect(hud.every((a) => !Number.isNaN(a)), '告急红晕描边通道在册').toBe(true);
        // 分区计数（`ux-spec §5` 红线口径：闪烁 = 同一区域内 α 的往复）⇒ 两区不合并。
        const trayLag = estPeriod(tray);
        const hudLag = estPeriod(hud);
        // 周期容差取 §8-10 / ux-spec §5 现文的 ±50 ms（= ±3 帧）；不自行加严。
        // HUD 实测 59 帧属量化：告急脉冲相位源 = 倒计时累计，与 `_pulseClock` 不同累加。
        const lagMs = (lag: number | null): number => (lag === null ? NaN : (lag * 1000) / 60);
        expect(Math.abs(lagMs(trayLag) - TRAY_FULL_PULSE_MS)).toBeLessThanOrEqual(50);
        expect(Math.abs(lagMs(hudLag) - DANGER_PULSE_MS)).toBeLessThanOrEqual(50);
        expect(1000 / lagMs(trayLag)).toBeLessThanOrEqual(3);
        expect(1000 / lagMs(hudLag)).toBeLessThanOrEqual(3);
        // 两区不重叠（§3.4 v1.20 带定义）⇒ 不构成「同一区域双振荡器叠加」。
        expect(TRAY_BAND.yMax).toBeLessThan(HUD_BAND.yMin);
    });
});
