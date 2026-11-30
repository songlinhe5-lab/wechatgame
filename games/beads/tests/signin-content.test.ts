/**
 * 七日签到内容块（ADR-0032 §4「SigninModal 签到」；2026-11-30 Figma `512:36` 定稿重绘）。
 *
 * 验收原文：「金样本对拍」（`ui-golden.test.ts` 的 signin 态逐字零差异）。
 * 本文件钉住内容块自身：木牌几何（短背景框 549×586）、7 格版式（4 + 3 居中，逐格对齐稿面）、
 * 三态格绘制（已领 ✓ / 今日高亮 / 未领奖励）、副标题文案、领取｜返回 两钮可命中，
 * 以及「名片已撤除 / 标题与版式单源」静态门。
 *
 * ⚠ 签到入口已退役（Q5①，`ux-spec` §5.1b）：金样本与 metaLayout 仍经测试后门保留该态。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RenderModelBuilder } from '@wxgame/framework';
import { hitTestMeta, metaLayout } from '../src/view/meta-view.js';
import { SIGNIN_GEO, TOUCH_MIN } from '../src/config/tuning.js';
import {
    SIGNIN_HINT,
    SIGNIN_TITLE,
    drawSigninContent,
    signinButtonBox,
    signinCellLayout,
    signinSubtitle,
    type SigninBox,
} from '../src/view/signin-content.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** 静止态木牌（750×1334 设计空间，549×586 居中；y 向上 ⇒ 底缘 374）。 */
const PLATE: SigninBox = { x: 100.5, y: 374, w: 549, h: 586 };

interface Call {
    readonly kind: string;
    readonly args: readonly number[];
    readonly opts?: Record<string, unknown>;
    readonly text?: string;
}

function callsOf(fn: (b: RenderModelBuilder) => void): Call[] {
    const calls: Call[] = [];
    const b = {
        rect: (x: number, y: number, w: number, h: number, opts: Record<string, unknown>) =>
            calls.push({ kind: 'rect', args: [x, y, w, h], opts }),
        text: (x: number, y: number, text: string) =>
            calls.push({ kind: 'text', args: [x, y], text }),
    } as unknown as RenderModelBuilder;
    fn(b);
    return calls;
}

describe('SigninContent · 七日签到（Figma 512:36 定稿）', () => {
    it('木牌几何：短背景框 549×586 居中，几何单源 = SIGNIN_GEO', () => {
        expect(SIGNIN_GEO.plate).toMatchObject({ w: 549, h: 586 });
        expect(SIGNIN_TITLE).toBe('七日签到');
        expect(SIGNIN_HINT).toBe('每日限领一次 · 断签不清零');
    });

    it('7 格版式：上行 4 / 下行 3，逐格居中，对齐稿面 x=149/265/381/497、207/323/439', () => {
        const cells = signinCellLayout(PLATE);
        expect(cells).toHaveLength(7);
        // 上行：4×104 + 3×12 = 452 ⇒ 左缘 = 100.5 + (549−452)/2 = 149；顶 = 374+586−174 = 786 ⇒ 底 662。
        expect(cells[0]).toEqual({ x: 149, y: 662, w: 104, h: 124 });
        expect(cells[1]!.x).toBe(265);
        expect(cells[3]!.x).toBe(497);
        // 下行：3×104 + 2×12 = 336 ⇒ 左缘 = 100.5 + (549−336)/2 = 207；顶 = 662−136 = 526 ⇒ 底 526（稿 y684 ⇒ 1334−808）。
        expect(cells[4]).toEqual({ x: 207, y: 526, w: 104, h: 124 });
        expect(cells[6]!.x).toBe(439);
        // 全部落在木牌内。
        for (const c of cells) {
            expect(c.x).toBeGreaterThanOrEqual(PLATE.x);
            expect(c.x + c.w).toBeLessThanOrEqual(PLATE.x + PLATE.w);
            expect(c.y).toBeGreaterThanOrEqual(PLATE.y);
            expect(c.y + c.h).toBeLessThanOrEqual(PLATE.y + PLATE.h);
        }
    });

    it('带分离：格顶落标题中线之下 ≥ 20px；格底落钮顶之上 ≥ 20px', () => {
        const cells = signinCellLayout(PLATE);
        const titleCy = PLATE.y + PLATE.h - SIGNIN_GEO.title.cyDown;
        const topRowTop = Math.max(...cells.map((c) => c.y + c.h));
        expect(titleCy - topRowTop).toBeGreaterThanOrEqual(20);
        const btnTop = signinButtonBox(PLATE, 0).y + signinButtonBox(PLATE, 0).h;
        const bottomRowBottom = Math.min(...cells.map((c) => c.y));
        expect(bottomRowBottom - btnTop).toBeGreaterThanOrEqual(20);
    });

    it('副标题文案：第 N / 7 天 · 今日可领 | 今日已领（N = 今日序号 1 起）', () => {
        expect(signinSubtitle(2, true)).toBe('第 3 / 7 天 · 今日可领');
        expect(signinSubtitle(2, false)).toBe('第 3 / 7 天 · 今日已领');
        expect(signinSubtitle(0, true)).toBe('第 1 / 7 天 · 今日可领');
    });

    it('按钮：领取（confirm）居左、返回（cancel）居右，整行居中 @x=150/387，绘制钮 213×60', () => {
        const claim = signinButtonBox(PLATE, 0);
        const back = signinButtonBox(PLATE, 1);
        expect(claim).toMatchObject({ x: 150, w: 213, h: 60 });
        expect(back.x).toBe(387);
        expect(back.x - (claim.x + claim.w)).toBe(24);
    });

    it('弹窗布局同源：metaLayout 的 7 格 = signinCellLayout；领取｜返回两钮可命中，热区 ≥ TOUCH_MIN', () => {
        const layout = metaLayout('signin');
        expect(layout.signinCells).toEqual(signinCellLayout(PLATE));
        // `[WXG-T-479]` 名片撤除（2026-11-30 用户裁「drop」）⇒ 仅 领取｜返回。
        expect(layout.buttons.map((b) => b.id)).toEqual(['claim', 'back']);
        for (const b of layout.buttons) {
            const hit = hitTestMeta('signin', b.box.x + b.box.w / 2, b.box.y + b.box.h / 2);
            expect(hit?.id).toBe(b.id);
            expect(b.box.h).toBeGreaterThanOrEqual(TOUCH_MIN);
            expect(b.box.w).toBeGreaterThanOrEqual(TOUCH_MIN);
        }
    });

    it('三态格绘制：已领 ✓（深色罩）/ 今日黄色高亮 / 未领奖励（◆ 金币 + ❤ 心）', () => {
        const cells = signinCellLayout(PLATE);
        const calls = callsOf((b) => drawSigninContent(b, cells, 2, true));
        const rects = calls.filter((c) => c.kind === 'rect');
        const texts = calls.filter((c) => c.kind === 'text');
        // 7 木框 + 今日 1 层高亮 + 已领 2 层罩。
        expect(rects).toHaveLength(10);
        expect(texts.filter((c) => c.text === '✓')).toHaveLength(2);
        // 今日格（第 3 天）：黄色高亮叠层（α0.24）。
        const todayHi = rects.find((c) => c.opts?.alpha === 0.24);
        expect(todayHi?.args).toEqual([cells[2]!.x, cells[2]!.y, 104, 124]);
        // 已领罩：α0.45。
        expect(rects.filter((c) => c.opts?.alpha === 0.45)).toHaveLength(2);
        // 未领格保留奖励：第 3 天 ◆30 + ❤1；第 6 天 ◆60 无心。
        expect(texts.some((c) => c.text === '◆30')).toBe(true);
        expect(texts.some((c) => c.text === '❤1')).toBe(true);
        expect(texts.some((c) => c.text === '◆60')).toBe(true);
    });

    it('不可领取时今日格按已领画（✓ 计数 +1）', () => {
        const cells = signinCellLayout(PLATE);
        const calls = callsOf((b) => drawSigninContent(b, cells, 2, false));
        expect(calls.filter((c) => c.kind === 'text' && c.text === '✓')).toHaveLength(3);
    });

    it('单源 + 名片撤除：签到字面只在 signin-content；meta 视图件不得残留名片', () => {
        const meta = ['src/view/meta-view.ts', 'src/view/meta-layout.ts', 'src/view/meta-widgets.ts', 'src/view/meta-menu.ts']
            .map((p) => readFileSync(resolve(SRC_ROOT, p), 'utf8'))
            .join('\n');
        expect(meta).toContain('signinCellLayout(plate)');
        expect(meta).toContain('drawSigninPage(');
        expect(meta).not.toContain("'七日签到'");
        expect(meta).not.toContain('SIGNIN_REWARDS');
        expect(meta).not.toContain('open-profile');
        expect(meta).not.toContain('drawProfileContent');
    });
});
