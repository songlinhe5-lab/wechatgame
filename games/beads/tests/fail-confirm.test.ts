/**
 * `[WXG-T-1004]` Fail 弹窗右上角 ✕ + 放弃确认对话框（用户 2026-11-17 令
 * 「右上角加叉按钮，点后弹确认退出对话框」，推翻 WXG-T-614 稿面「无关闭出口」裁定）。
 * 判据：① ✕ 恒在牌右上角（两档牌高同口径，命中与绘制同源）；② confirm 态模态——
 * 只认两钮、板外点击吞掉；③ confirm-yes 上报回菜单意图、confirm-no 回 Fail 弹窗；
 * ④ 离开 game-over 必清确认态（retry 直调也不残留）；⑤ VM 预分配复用、文字锚与
 * failConfirmLayout 单源（⛔ 视图不得私抄 tuning 数值）。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, LEVEL_DETAIL_TITLE_SHADOW, TIMEOUT_GEO } from '../src/config/tuning.js';
import { computeDialogLayout } from '../src/config/tuning/dialog.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import {
    FAIL_CONFIRM_MSG,
    FAIL_CONFIRM_NO,
    FAIL_CONFIRM_TITLE,
    FAIL_CONFIRM_YES,
    FAIL_PANEL_TITLE,
    failConfirmLayout,
    failPanelLabel,
    failPanelLayout,
    hitFailConfirm,
} from '../src/systems/fail-panel.js';
import { DEFAULT_PALETTE, mixWith, withAlpha } from '../src/view/palette.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from '../src/view/wood-controls.js';
import { createTimeoutViewModel, updateTimeoutViewModel } from '../src/view/timeout-view-model.js';
import { drawTimeoutView } from '../src/view/timeout-view.js';
import { buildPhasePanel } from '../src/view/view-model.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import { createBeadsHarness, simpleTestLevel, tapInFrame, type Harness } from './helpers.js';

/** 3662fa03 渐变化对齐：`wood-controls.ts::drawSmoothVerticalGradient` 的 12 段 stop 色集合
 * （同参同序推导 ⇒ 色改只动 `WOOD_CONTROL_INK` 单源，⛔ 复制字面色值）。 */
function gradStops(top: string, mid: string, bot: string): string[] {
    const out: string[] = [];
    for (let i = 0; i < 12; i += 1) {
        const t = (i + 0.5) / 12;
        out.push(t < 0.5 ? mixWith(top, mid, t * 2) : mixWith(mid, bot, (t - 0.5) * 2));
    }
    return out;
}
const CONFIRM_GRAD_STOPS = gradStops(WOOD_CONTROL_INK.confirmTop, WOOD_CONTROL_INK.confirmBg, WOOD_CONTROL_INK.confirmBot);
const CANCEL_GRAD_STOPS = gradStops(WOOD_CONTROL_INK.cancelTop, WOOD_CONTROL_INK.cancelBg, WOOD_CONTROL_INK.cancelBot);

const center = (r: { xMin: number; yMin: number; xMax: number; yMax: number }) => ({
    x: (r.xMin + r.xMax) / 2,
    y: (r.yMin + r.yMax) / 2,
});

function failHarness(onMenuRequest?: () => void): Harness {
    const harness = createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel()],
        saveKey: 'wxgame.beads.test.fail-confirm',
        ...(onMenuRequest ? { onMenuRequest } : {}),
    });
    while (harness.game.phase === 'playing') harness.advance(0.5);
    expect(harness.game.phase).toBe('game-over');
    return harness;
}

const texts = (cmds: readonly DrawCommand[]) => cmds.filter(
    (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text',
);

function frame(s: BeadsSnapshot): readonly DrawCommand[] {
    const vm = createTimeoutViewModel();
    updateTimeoutViewModel(vm, s);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawTimeoutView(b, vm, DEFAULT_PALETTE);
    return b.end().commands;
}

/** 确认态静止帧（`open`/1 钉住，⛔ 不吃 harness 动效中段相位）。 */
function confirmFrame(h: Harness): readonly DrawCommand[] {
    return frame({ ...h.game.snapshot, failConfirming: true, failModalState: 'open', failProgress: 1 });
}

describe('WXG-T-1004 ✕ 命中面（右上角，两档牌高）', () => {
    it.each([true, false])('reviveAvailable=%s：C 类强决策弹窗无右上角 ✕（dismissRect/dismissHitRect 为空矩形）', (revive) => {
        const layout = failPanelLayout(revive);
        const dr = layout.dismissRect;
        const hr = layout.dismissHitRect;
        expect(dr.xMax - dr.xMin).toBe(0);
        expect(dr.yMax - dr.yMin).toBe(0);
        expect(hr.xMax - hr.xMin).toBe(0);
        expect(hr.yMax - hr.yMin).toBe(0);
        const dlg = computeDialogLayout(revive ? 'medium' : 'short', 0, false);
        expect(dlg.closeHit).toBeNull();
    });
});

describe('WXG-T-1004 放弃确认对话框布局与命中', () => {
    it('549×404 模版短档屏居中；左取消右确定；中心命中各自 id；板外 null；无右上叉', () => {
        const cl = failConfirmLayout();
        const dlg = computeDialogLayout('short', 2, false);
        expect(cl.plate.xMax - cl.plate.xMin).toBe(TIMEOUT_GEO.plate.w);
        expect(cl.plate.yMax - cl.plate.yMin).toBe(TIMEOUT_GEO.plate.hRetryOnly);
        expect((cl.plate.xMin + cl.plate.xMax) / 2).toBe(DESIGN_W / 2);
        expect((cl.plate.yMin + cl.plate.yMax) / 2).toBe(DESIGN_H / 2);
        const no = cl.buttons.find((b) => b.id === 'confirm-no')!;
        const yes = cl.buttons.find((b) => b.id === 'confirm-yes')!;
        expect(no.rect.xMax).toBeLessThan(yes.rect.xMin);
        expect(hitFailConfirm(center(no.rect).x, center(no.rect).y)).toBe('confirm-no');
        expect(hitFailConfirm(center(yes.rect).x, center(yes.rect).y)).toBe('confirm-yes');
        expect(hitFailConfirm(10, 10)).toBeNull();
        expect(dlg.closeHit).toBeNull();
        expect(cl.titleY).toBe(dlg.titleCenter.cy);
        expect(cl.msgY).toBe(dlg.content.y + dlg.content.h / 2);
    });
});

describe('WXG-T-1004 ViewModel 契约', () => {
    it('缺省非确认态；failConfirming ⇒ 钮框与布局同引用；逐帧复用同一预分配对象', () => {
        const harness = failHarness();
        const snap = harness.game.snapshot;
        const vm = createTimeoutViewModel();
        updateTimeoutViewModel(vm, snap);
        expect(vm.confirming).toBe(false);
        const slot0 = vm.confirmButtons[0];
        const confirming: BeadsSnapshot = { ...snap, failConfirming: true, pressedButton: 'dismiss' };
        updateTimeoutViewModel(vm, confirming);
        expect(vm.confirming).toBe(true);
        expect(vm.dismissPressed).toBe(true);
        const cl = failConfirmLayout();
        expect(vm.confirmPlate).toBe(cl.plate);
        expect(vm.confirmButtons[0]!.rect).toBe(cl.buttons[0]!.rect);
        expect(vm.confirmButtons[1]!.rect).toBe(cl.buttons[1]!.rect);
        expect(vm.confirmTitleY).toBe(cl.titleY);
        expect(vm.confirmMsgY).toBe(cl.msgY);
        updateTimeoutViewModel(vm, confirming);
        expect(vm.confirmButtons[0]).toBe(slot0);
    });
});

describe('[WXG-T-1051] 放弃确认层可读性与排布（用户 2026-11-24 实帧）', () => {
    it('说明字 = 木面内容框奶油白 + 深投影（`T-Fix-01`：contentFrame 木面档，撤旧纸面板 textDim 口径）', () => {
        const harness = failHarness();
        const ts = texts(confirmFrame(harness));
        const title = ts.find((t) => t.text === FAIL_CONFIRM_TITLE)!;
        const msg = ts.find((t) => t.text === FAIL_CONFIRM_MSG)!;
        expect(title.fill, '标题须模版统一暖杏金（dialogTitleFill = clearTitleInk，用户 2026-12-09 拍板③）').toBe(DEFAULT_PALETTE.clearTitleInk);
        expect(msg.fill, '说明须奶油白（WOOD_CONTENT_TEXT，深木面 #6B3D1B 上可读）').toBe(WOOD_CONTENT_TEXT);
        expect(msg.shadow?.color, '说明带深投影（TEXT_SHADOW_DARK）').toBe(TEXT_SHADOW_DARK);
        expect(title.fill, '⛔ 木牌米白字画在白纸面板上').not.toBe(DEFAULT_PALETTE.woodText);
    });

    it('确认态不叠画底牌：⛔ 零「时间到」标题与主钮文案（labels 恒压 graphics ⇒ 会穿透面板）', () => {
        const harness = failHarness();
        const ts = texts(confirmFrame(harness));
        expect(ts.some((t) => t.text === FAIL_PANEL_TITLE), '底牌「时间到」不画').toBe(false);
        expect(ts.some((t) => t.text === failPanelLabel('retry')), '底牌主钮文案不画').toBe(false);
        expect(ts.some((t) => t.text === FAIL_CONFIRM_TITLE), '确认层标题必画').toBe(true);
    });

    it('说明字框整颗在按钮带之上：`msgCyDown` 落进按钮区 ⇒ 说明压按钮（实帧可见重叠）', () => {
        const cl = failConfirmLayout();
        const btnTop = Math.max(...cl.buttons.map((b) => b.rect.yMax));
        expect(cl.msgY - 28 / 2, '说明字底须高于按钮上沿').toBeGreaterThan(btnTop);
        // 大字号档说明 35px、标题 64px：两者之间不得叠字。
        expect(cl.titleY - 64 / 2, '标题字底须高于说明字顶').toBeGreaterThan(cl.msgY + 35 / 2);
    });
});

describe('[WXG-T-1209] 包 C · 放弃确认子框走 DialogShell 入口（E7 投影 / E12 木面族）', () => {
    it('标题 = 外壳缺图腿：detailTitle + 投影（plateTitleInk α0.8 · 9/−7/blur3）——E7 新增投影静态门', () => {
        const harness = failHarness();
        const ts = texts(confirmFrame(harness));
        const title = ts.find((t) => t.text === FAIL_CONFIRM_TITLE)!;
        expect(title.font, '标题字号须统一 detailTitle（64px）').toBe(UI_FONT.detailTitle);
        expect(title.shadow, 'E7：外壳恒发投影，删 shadow 直绘即红').toBeDefined();
        expect(title.shadow!.color).toBe(withAlpha(DEFAULT_PALETTE.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha));
        expect(title.shadow!.offsetX).toBe(LEVEL_DETAIL_TITLE_SHADOW.dx);
        expect(title.shadow!.offsetY).toBe(-LEVEL_DETAIL_TITLE_SHADOW.dyDown);
        expect(title.shadow!.blur).toBe(LEVEL_DETAIL_TITLE_SHADOW.blur);
    });

    it('双钮 = 木面族（confirm/cancel 面单源色），⛔ 旧 success/hintBlue 自绘 rect 退场——E12', () => {
        const harness = failHarness();
        const cmds = confirmFrame(harness);
        const rects = cmds.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');
        const cl = failConfirmLayout();
        const yes = cl.buttons.find((b) => b.id === 'confirm-yes')!;
        const no = cl.buttons.find((b) => b.id === 'confirm-no')!;
        // 3662fa03 渐变化：钮内不再有 fill == confirmBg 的整段 rect，面判据改 =
        // 「钮位 x 上存在 fill ∈ confirm 渐变 stop 色集合的 rect」（钮存在、落位、面色语义不变）。
        expect(rects.some((r) => r.x === yes.rect.xMin && r.fill !== undefined && CONFIRM_GRAD_STOPS.includes(r.fill)), '确定钮 = 木面 confirm 族').toBe(true);
        expect(rects.some((r) => r.x === no.rect.xMin && r.fill !== undefined && CANCEL_GRAD_STOPS.includes(r.fill)), '取消钮 = 木面 cancel 族').toBe(true);
        expect(rects.some((r) => r.fill === DEFAULT_PALETTE.success || r.fill === DEFAULT_PALETTE.hintBlue), 'E12：旧绿/蓝自绘面不得残留').toBe(false);
    });
});

describe('WXG-T-1004 绘制契约', () => {
    it('确认态画四文案且标题/说明锚与布局单源；非确认态零确认文案', () => {
        const harness = failHarness();
        const snap = harness.game.snapshot;
        const cl = failConfirmLayout();
        const confirming = confirmFrame(harness);
        const ts = texts(confirming);
        const title = ts.find((t) => t.text === FAIL_CONFIRM_TITLE)!;
        const msg = ts.find((t) => t.text === FAIL_CONFIRM_MSG)!;
        expect(title).toBeDefined();
        expect(msg).toBeDefined();
        expect(title.y).toBe(cl.titleY);
        expect(msg.y).toBe(cl.msgY);
        expect(ts.some((t) => t.text === FAIL_CONFIRM_YES)).toBe(true);
        expect(ts.some((t) => t.text === FAIL_CONFIRM_NO)).toBe(true);
        const yesLabel = ts.find((t) => t.text === FAIL_CONFIRM_YES)!;
        const noLabel = ts.find((t) => t.text === FAIL_CONFIRM_NO)!;
        expect(yesLabel.font).toBe(UI_FONT.panelButton);
        expect(noLabel.font).toBe(UI_FONT.panelButton);
        const plain = texts(frame({ ...snap, failModalState: 'open', failProgress: 1 }));
        expect(plain.some((t) => t.text === FAIL_CONFIRM_TITLE)).toBe(false);
    });
});

describe('WXG-T-1004 真链路由（状态机 → 快照）', () => {
    it('时间到弹窗无 ✕（点击原右上角位置无效）；离开 game-over 必清确认态', () => {
        const harness = failHarness();
        const dlg = computeDialogLayout(harness.game.snapshot.reviveAvailable ? 'medium' : 'short', 0, true);
        tapInFrame(harness, dlg.closeCenter!.cx, dlg.closeCenter!.cy);
        expect(harness.game.snapshot.failConfirming).toBe(false);
        expect(harness.game.retryLevel()).toBe(true);
        expect(harness.game.phase).toBe('playing');
        expect(harness.game.snapshot.failConfirming).toBe(false);
    });
});

function fillBoard(h: Harness): void {
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r += 1) {
        for (let c = 0; c < grid.cols; c += 1) {
            if (!grid.isFillable(r, c)) continue;
            const slot = h.game.giveTrayBead(grid.requiredColor(r, c));
            expect(slot).toBeGreaterThanOrEqual(0);
            expect(h.game.selectTraySlot(slot)).toBe(true);
            expect(h.game.tapGridCell(r, c)).toBe(true);
        }
    }
}

const rectCenter = (r: { xMin: number; yMin: number; xMax: number; yMax: number }) => ({
    x: (r.xMin + r.xMax) / 2,
    y: (r.yMin + r.yMax) / 2,
});

describe('退出确认统一覆盖（暂停 / 结算回主菜单）', () => {
    it('暂停面板 go-menu 先弹确认：确认态只画确认框，取消回暂停、确定放弃才上报', () => {
        let menuCalls = 0;
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.exit-confirm.pause',
            onMenuRequest: () => { menuCalls += 1; },
        });
        (h.game as unknown as { _requestPause(intent: 'manual'): void })._requestPause('manual');
        expect(h.game.phase).toBe('paused');
        const gm = rectCenter(pausePanelLayout('normal').buttons.find((b) => b.id === 'go-menu')!.rect);
        tapInFrame(h, gm.x, gm.y);
        expect(menuCalls).toBe(0);
        expect(h.game.phase).toBe('paused');
        expect(h.game.snapshot.failConfirming).toBe(true);
        // 确认态只画确认对话框，不叠画暂停面板内容。
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        buildPhasePanel(b, h.game.snapshot, DEFAULT_PALETTE, 'pause');
        const ts = texts(b.end().commands);
        expect(ts.some((t) => t.text === FAIL_CONFIRM_TITLE)).toBe(true);
        expect(ts.some((t) => t.text === '暂停')).toBe(false);
        // 确认态吞掉下层暂停面板按钮（点「继续」不生效）。
        const resume = rectCenter(pausePanelLayout('normal').buttons.find((v) => v.id === 'resume')!.rect);
        tapInFrame(h, resume.x, resume.y);
        expect(h.game.phase).toBe('paused');
        expect(h.game.snapshot.failConfirming).toBe(true);
        // 取消 → 回暂停面板。
        const cl = failConfirmLayout();
        const no = rectCenter(cl.buttons.find((v) => v.id === 'confirm-no')!.rect);
        tapInFrame(h, no.x, no.y);
        expect(h.game.snapshot.failConfirming).toBe(false);
        expect(menuCalls).toBe(0);
        expect(h.game.phase).toBe('paused');
        // 再次 go-menu → 确定放弃 → 上报回菜单。
        tapInFrame(h, gm.x, gm.y);
        expect(h.game.snapshot.failConfirming).toBe(true);
        const yes = rectCenter(cl.buttons.find((v) => v.id === 'confirm-yes')!.rect);
        tapInFrame(h, yes.x, yes.y);
        expect(menuCalls).toBe(1);
        expect(h.game.snapshot.failConfirming).toBe(false);
    });

    it('普通结算面板回主界面先弹确认：取消保持结算，确定放弃才上报', () => {
        let menuCalls = 0;
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.exit-confirm.clear',
            onMenuRequest: () => { menuCalls += 1; },
        });
        fillBoard(h);
        expect(h.game.phase).toBe('level-clear');
        h.advance(3);
        expect(h.game.snapshot.clearPanelVisible).toBe(true);
        const menu = rectCenter(clearPanelLayout({ lastLevel: false }).buttons.find((v) => v.id === 'menu')!.rect);
        tapInFrame(h, menu.x, menu.y);
        expect(menuCalls).toBe(0);
        expect(h.game.phase).toBe('level-clear');
        expect(h.game.snapshot.failConfirming).toBe(true);
        const cl = failConfirmLayout();
        const no = rectCenter(cl.buttons.find((v) => v.id === 'confirm-no')!.rect);
        tapInFrame(h, no.x, no.y);
        expect(h.game.snapshot.failConfirming).toBe(false);
        expect(h.game.phase).toBe('level-clear');
        expect(menuCalls).toBe(0);
        tapInFrame(h, menu.x, menu.y);
        const yes = rectCenter(cl.buttons.find((v) => v.id === 'confirm-yes')!.rect);
        tapInFrame(h, yes.x, yes.y);
        expect(menuCalls).toBe(1);
        expect(h.game.snapshot.failConfirming).toBe(false);
    });

    it('暂停面板 restart（重玩本关）先弹确认：取消保持暂停，确定放弃才重开本关', () => {
        let menuCalls = 0;
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.exit-confirm.restart',
            onMenuRequest: () => { menuCalls += 1; },
        });
        h.advance(10);
        const beforeRem = h.game.remaining;
        expect(beforeRem).toBeLessThan(300);
        (h.game as unknown as { _requestPause(intent: 'manual'): void })._requestPause('manual');
        expect(h.game.phase).toBe('paused');
        const restartBtn = rectCenter(pausePanelLayout('normal').buttons.find((b) => b.id === 'restart')!.rect);
        tapInFrame(h, restartBtn.x, restartBtn.y);
        expect(h.game.phase).toBe('paused');
        expect(h.game.snapshot.failConfirming).toBe(true);
        const cl = failConfirmLayout();
        const no = rectCenter(cl.buttons.find((v) => v.id === 'confirm-no')!.rect);
        tapInFrame(h, no.x, no.y);
        expect(h.game.snapshot.failConfirming).toBe(false);
        expect(h.game.phase).toBe('paused');
        expect(h.game.remaining).toBe(beforeRem);
        tapInFrame(h, restartBtn.x, restartBtn.y);
        expect(h.game.snapshot.failConfirming).toBe(true);
        const yes = rectCenter(cl.buttons.find((v) => v.id === 'confirm-yes')!.rect);
        tapInFrame(h, yes.x, yes.y);
        expect(menuCalls).toBe(0);
        expect(h.game.snapshot.failConfirming).toBe(false);
        expect(h.game.phase).toBe('playing');
        expect(h.game.remaining).toBeGreaterThan(299);
    });
});