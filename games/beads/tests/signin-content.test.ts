/**
 * 七日签到内容块（ADR-0032 §4「SigninModal 签到」；2026-11-30 Figma `512:36` 定稿重绘）。
 *
 * 验收原文：「金样本对拍」（`ui-golden.test.ts` 的 signin 态逐字零差异）。
 * `[WXG-T-1220 §3.2-5]` 包 2 后本弹窗整版走 `medium` 模版：本文件钉住**模版单源几何**
 *（牌 549×586 / 内容框 456×256 / 两钮 216×76 距 24 / 新增右上叉与牌外关闭）、
 * 7 格内容带版式（4 + 3 居中）、三态格绘制（已领 ✓ / 今日高亮 / 未领奖励）、副标题文案，
 * 以及「名片已撤除 / 标题与版式单源 / 无模版外自画壳」静态门。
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
import { computeDialogLayout, DIALOG_CLOSE } from '../src/config/tuning/dialog.js';
import {
    SIGNIN_HINT,
    SIGNIN_TITLE,
    drawSigninContent,
    signinCellLayout,
    signinSubtitle,
    type SigninBox,
} from '../src/view/signin-content.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** medium 模版静止态（750×1334）：牌 549×586 居中（底缘 374）/ 内容框 456×256（底缘 564）。 */
const DLG = computeDialogLayout('medium', 2, true);
const PLATE: SigninBox = DLG.plate as SigninBox;
const CONTENT: SigninBox = DLG.content as SigninBox;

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
    it('木牌几何：medium 模版单源 549×586 居中，内容框 456×256', () => {
        expect(PLATE).toMatchObject({ x: 100.5, y: 374, w: 549, h: 586 });
        expect(CONTENT).toMatchObject({ x: 147, y: 564, w: 456, h: 256 });
        expect(SIGNIN_TITLE).toBe('七日签到');
        expect(SIGNIN_HINT).toBe('每日限领一次 · 断签不清零');
    });

    it('7 格版式：上行 4 / 下行 3，逐格居中，对齐稿面 x=149/265/381/497、207/323/439', () => {
        const cells = signinCellLayout(CONTENT);
        expect(cells).toHaveLength(7);
        // 上行：4×104 + 3×12 = 452 ⇒ 左缘 = 147 + (456−452)/2 = 149；格顶 = 820−28 = 792 ⇒ 底 700。
        expect(cells[0]).toEqual({ x: 149, y: 700, w: 104, h: 92 });
        expect(cells[1]!.x).toBe(265);
        expect(cells[3]!.x).toBe(497);
        // 下行：3×104 + 2×12 = 336 ⇒ 左缘 = 147 + (456−336)/2 = 207；顶 = 792−(92+8) = 692 ⇒ 底 600。
        expect(cells[4]).toEqual({ x: 207, y: 600, w: 104, h: 92 });
        expect(cells[6]!.x).toBe(439);
        // 全部落在模版内容框内（`clipContent` 下零裁切）。
        for (const c of cells) {
            expect(c.x).toBeGreaterThanOrEqual(CONTENT.x);
            expect(c.x + c.w).toBeLessThanOrEqual(CONTENT.x + CONTENT.w);
            expect(c.y).toBeGreaterThanOrEqual(CONTENT.y);
            expect(c.y + c.h).toBeLessThanOrEqual(CONTENT.y + CONTENT.h);
        }
    });

    it('带分离：副标题 + 7 格 + 提示 ≤ 内容框高；格顶落标题中线之下 ≥ 20px；格底落钮顶之上 ≥ 20px', () => {
        const cells = signinCellLayout(CONTENT);
        // 内容带预算（spec §3.2-5）：副标题行 28 + 两行格 192 + 提示行 32 = 252 ≤ 256。
        const b = SIGNIN_GEO.band;
        expect(b.rowTopDown + 2 * SIGNIN_GEO.cell.h + SIGNIN_GEO.cell.gapY + 32).toBeLessThanOrEqual(CONTENT.h);
        const titleCy = DLG.titleCenter.cy;
        const topRowTop = Math.max(...cells.map((c) => c.y + c.h));
        expect(titleCy - topRowTop).toBeGreaterThanOrEqual(20);
        const btnTop = DLG.buttons[0]!.visual.y + DLG.buttons[0]!.visual.h;
        const bottomRowBottom = Math.min(...cells.map((c) => c.y));
        expect(bottomRowBottom - btnTop).toBeGreaterThanOrEqual(20);
        // 副标题 / 提示行中线均在内容框内（不压牌边）。
        const contentTop = CONTENT.y + CONTENT.h;
        expect(contentTop - b.subtitleCyDown).toBeLessThan(contentTop);
        expect(contentTop - b.hintCyDown).toBeGreaterThan(CONTENT.y);
    });

    it('副标题文案：第 N / 7 天 · 今日可领 | 今日已领（N = 今日序号 1 起）', () => {
        expect(signinSubtitle(2, true)).toBe('第 3 / 7 天 · 今日可领');
        expect(signinSubtitle(2, false)).toBe('第 3 / 7 天 · 今日已领');
        expect(signinSubtitle(0, true)).toBe('第 1 / 7 天 · 今日可领');
    });

    it('按钮行：领取（confirm）居左、返回（cancel）居右，整行居中 @x=147/387，模版钮 216×76 距 24', () => {
        const claim = DLG.buttons[0]!.visual;
        const back = DLG.buttons[1]!.visual;
        expect(claim).toMatchObject({ x: 147, y: 464, w: 216, h: 76 });
        expect(back.x).toBe(387);
        expect(back.x - (claim.x + claim.w)).toBe(24);
        // 热区与模版同引用（同心外扩至 `TOUCH_MIN`，⛔ 不再按稿面 60 高自算）。
        expect(DLG.buttons[0]!.hit.h).toBeGreaterThanOrEqual(TOUCH_MIN);
    });

    it('弹窗布局同源：metaLayout 的 7 格 = signinCellLayout(content)；两钮 + 右上叉 + 牌外四带可命中', () => {
        const layout = metaLayout('signin');
        expect(layout.signinCells).toEqual(signinCellLayout(CONTENT));
        // `[WXG-T-479]` 名片撤除（2026-11-30 用户裁「drop」）⇒ 仅 领取｜返回；
        // `[WXG-T-1220 §3.2-5]` 新增右上叉 `close-signin` 与牌外四带 `dismiss-signin`。
        expect(layout.buttons.map((b) => b.id)).toEqual([
            'claim', 'back', 'close-signin',
            'dismiss-signin', 'dismiss-signin', 'dismiss-signin', 'dismiss-signin',
        ]);
        // 钮 / 叉热区与模版同一引用（§20-4 画与撞同源）。
        expect(layout.buttons[0]!.box).toBe(DLG.buttons[0]!.hit);
        expect(layout.buttons[1]!.box).toBe(DLG.buttons[1]!.hit);
        expect(layout.buttons[2]!.box).toBe(DLG.closeHit);
        for (const b of layout.buttons) {
            const hit = hitTestMeta('signin', b.box.x + b.box.w / 2, b.box.y + b.box.h / 2);
            expect(hit?.id).toBe(b.id);
        }
        // 触控地板：底部两钮 ≥ TOUCH_MIN；右上关闭叉 = medium 预设契约档 `DIALOG_CLOSE.hitMin`（56，
        // 与 tall 预设的 TOUCH_MIN 88 不同档——预设差异已由 `dialog-template.test.ts` 钉住）。
        for (const b of layout.buttons.slice(0, 2)) {
            expect(b.box.h).toBeGreaterThanOrEqual(TOUCH_MIN);
            expect(b.box.w).toBeGreaterThanOrEqual(TOUCH_MIN);
        }
        expect(layout.buttons[2]!.box).toMatchObject({ w: DIALOG_CLOSE.hitMin, h: DIALOG_CLOSE.hitMin });
        // 牌外（遮罩区）与右上叉各自命中；牌内空白不得被 dismiss 吞掉。
        expect(hitTestMeta('signin', 20, 20)?.id).toBe('dismiss-signin');
        expect(hitTestMeta('signin', DLG.plate.x + DLG.plate.w / 2, DLG.plate.y + 40)?.id).toBeUndefined();
    });

    it('三态格绘制：已领 ✓（深色罩）/ 今日黄色高亮 / 未领奖励（◆ 金币 + ❤ 心）', () => {
        const cells = signinCellLayout(CONTENT);
        const calls = callsOf((b) => drawSigninContent(b, cells, 2, true));
        const rects = calls.filter((c) => c.kind === 'rect');
        const texts = calls.filter((c) => c.kind === 'text');
        // 7 木框 + 今日 1 层高亮 + 已领 2 层罩。
        expect(rects).toHaveLength(10);
        expect(texts.filter((c) => c.text === '✓')).toHaveLength(2);
        // 今日格（第 3 天）：黄色高亮叠层（α0.24）。
        const todayHi = rects.find((c) => c.opts?.alpha === 0.24);
        expect(todayHi?.args).toEqual([cells[2]!.x, cells[2]!.y, 104, 92]);
        // 已领罩：α0.45。
        expect(rects.filter((c) => c.opts?.alpha === 0.45)).toHaveLength(2);
        // 未领格保留奖励：第 3 天 ◆30 + ❤1；第 6 天 ◆60 无心。
        expect(texts.some((c) => c.text === '◆30')).toBe(true);
        expect(texts.some((c) => c.text === '❤1')).toBe(true);
        expect(texts.some((c) => c.text === '◆60')).toBe(true);
    });

    it('不可领取时今日格按已领画（✓ 计数 +1）', () => {
        const cells = signinCellLayout(CONTENT);
        const calls = callsOf((b) => drawSigninContent(b, cells, 2, false));
        expect(calls.filter((c) => c.kind === 'text' && c.text === '✓')).toHaveLength(3);
    });

    it('单源 + 名片撤除：签到字面只在 signin-content；meta 视图件不得残留名片', () => {
        const meta = ['src/view/meta-view.ts', 'src/view/meta-layout.ts', 'src/view/meta-widgets.ts', 'src/view/meta-menu.ts']
            .map((p) => readFileSync(resolve(SRC_ROOT, p), 'utf8'))
            .join('\n');
        expect(meta).toContain('signinCellLayout(');
        expect(meta).toContain('drawSigninPage(');
        expect(meta).not.toContain("'七日签到'");
        expect(meta).not.toContain('SIGNIN_REWARDS');
        expect(meta).not.toContain('open-profile');
        expect(meta).not.toContain('drawProfileContent');
        // `[WXG-T-1220 §3.2-5]` 整版走模版 ⇒ 牌 / 标题 / 底钮不得再由本件自画（静态门）。
        const signin = readFileSync(resolve(SRC_ROOT, 'src/view/signin-content.ts'), 'utf8');
        expect(signin).toContain('drawDialogTemplate(');
        for (const dead of ['drawDialogTitle(', 'drawDialogActionButton(', 'builder.blit(', 'drawPaperPanel(']) {
            expect(signin, `${dead} 应由模版单源接管`).not.toContain(dead);
        }
    });
});
