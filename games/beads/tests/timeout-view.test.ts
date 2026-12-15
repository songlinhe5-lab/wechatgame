/**
 * `[WXG-T-614]` 倒计时结束弹窗 View/ViewModel 契约（用户令「按照 view viewmodel 架构设计」）。
 * 判据只钉工程可证面：① 持续型 VM 逐帧复用同一预分配对象、钮框与命中**同引用**；
 * ② 位图腿三枚 blit（木牌带九宫格 fx）+ 文字让开烘入图标；③ 缺图 ⇒ 同几何程序化回退（零 blit）；
 * ④ 广告在播 ⇒ 主钮禁用双通道；⑤ 仅重试档牌高 404 + 说明行。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, nineSliceFx, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, REVIVE_BONUS_SEC, TIMEOUT_GEO, TIMEOUT_TEXTURES, reviveBonusFor } from '../src/config/tuning.js';
import { DIALOG_SHORT_TEXTURE } from '../src/config/tuning/dialog.js';
import { failConfirmLayout, failPanelHint, failPanelLayout } from '../src/systems/fail-panel.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { createTimeoutViewModel, updateTimeoutViewModel } from '../src/view/timeout-view-model.js';
import { drawTimeoutView } from '../src/view/timeout-view.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import { createBeadsHarness, simpleTestLevel, tapInFrame } from './helpers.js';

const snap = (override: Partial<BeadsSnapshot> = {}): BeadsSnapshot => {
    const harness = createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel()],
        saveKey: 'wxgame.beads.test.timeout.view',
    });
    while (harness.game.phase === 'playing') harness.advance(0.5);
    // `[WXG-T-1222]` 包 3：默认钉静止态（`open`/1）——harness 快照的 fail 相位停在动效中段
    //（测试循环退出即不再推进），缺省覆盖会把全部几何缩放到非静止值。
    return { ...harness.game.snapshot, failModalState: 'open', failProgress: 1, ...override };
};

const frame = (ready: (id: string) => boolean, s: BeadsSnapshot): readonly DrawCommand[] => {
    setMenuBitmapResolver(ready);
    const vm = createTimeoutViewModel();
    updateTimeoutViewModel(vm, s);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawTimeoutView(b, vm, DEFAULT_PALETTE);
    return b.end().commands;
};
const blits = (cmds: readonly DrawCommand[], id: string) => cmds.filter(
    (c): c is Extract<DrawCommand, { kind: 'blit' }> => c.kind === 'blit' && c.textureId === id,
);
const texts = (cmds: readonly DrawCommand[]) => cmds.filter(
    (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text',
);

afterEach(() => setMenuBitmapResolver(undefined));

describe('WXG-T-614 倒计时结束弹窗 View/ViewModel', () => {
    it('持续型 VM：逐帧写同一预分配对象，钮框与 failPanelLayout 同引用（绘制命中同源）', () => {
        const vm = createTimeoutViewModel();
        const slot0 = vm.buttons[0];
        const s = snap();
        updateTimeoutViewModel(vm, s);
        updateTimeoutViewModel(vm, { ...s, pressedButton: 'revive' });
        expect(vm.buttons[0]).toBe(slot0);
        expect(vm.buttonCount).toBe(3);
        const layout = failPanelLayout(true);
        expect(vm.plate).toBe(layout.panel);
        expect(vm.buttons[0]!.rect).toBe(layout.buttons[0]!.rect);
        expect(vm.buttons[1]!.rect).toBe(layout.buttons[1]!.rect);
        expect(vm.buttons[2]!.rect).toBe(layout.buttons[2]!.rect);
        // 按下态只动 pressDy，⛔ 不动框（命中不随按下位移）。
        expect(vm.buttons[0]!.pressDy).not.toBe(0);
        expect(vm.buttons[0]!.rect).toBe(layout.buttons[0]!.rect);
    });

    it('位图腿：木牌九宫格 + 续时大钮 blit + 底部双钮（重试本关 / 回主菜单）', () => {
        const s = snap();
        const cmds = frame(() => true, s);
        const plaque = blits(cmds, TIMEOUT_TEXTURES.plaque);
        expect(plaque).toHaveLength(1);
        expect(plaque[0]!.fx).toEqual(nineSliceFx(TIMEOUT_GEO.slice.capX, TIMEOUT_GEO.slice.capY));
        const layout = failPanelLayout(true);
        expect(plaque[0]!.x).toBe(layout.panel.xMin);
        expect(plaque[0]!.w).toBe(TIMEOUT_GEO.plate.w);
        expect(plaque[0]!.h).toBe(TIMEOUT_GEO.plate.h);
        const cont = blits(cmds, TIMEOUT_TEXTURES.continueBtn);
        expect(cont).toHaveLength(1);
        expect(cont[0]!.x).toBe(layout.buttons[0]!.rect.xMin);
        expect(cont[0]!.y).toBe(layout.buttons[0]!.rect.yMin);
        expect(cont[0]!.w).toBe(layout.buttons[0]!.rect.xMax - layout.buttons[0]!.rect.xMin);
        // 底部双钮已弱化为模版木面钮，不再走 retryBtn 独立大钮位图。
        expect(blits(cmds, TIMEOUT_TEXTURES.retryBtn)).toHaveLength(0);
        // 续时主行描边四向垫底 + 面字 = 5 条；面字横锚 = 钮左 + 稿面 textCx。
        const reviveTexts = texts(cmds).filter((t) => t.text === '继续本关');
        expect(reviveTexts).toHaveLength(5);
        const face = reviveTexts.filter((t) => t.shadow !== undefined);
        expect(face).toHaveLength(1);
        expect(face[0]!.x).toBe(layout.buttons[0]!.rect.xMin + TIMEOUT_GEO.continueBtn.textCx);
        expect(texts(cmds).some((t) => t.text === '重试本关')).toBe(true);
        expect(texts(cmds).some((t) => t.text === '回主菜单')).toBe(true);
        expect(texts(cmds).some((t) => t.text === `看广告能增加${reviveBonusFor(s.timeTotal)}秒时间`)).toBe(true);
    });

    it('缺图 ⇒ 同几何程序化回退：零 blit、续时钮面纯色、文字回钮心（⛔ 不留左偏）', () => {
        const cmds = frame(() => false, snap());
        expect(cmds.filter((c) => c.kind === 'blit')).toHaveLength(0);
        const layout = failPanelLayout(true);
        const faces = cmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect'
                && c.fill === DEFAULT_PALETTE.success,
        );
        expect(faces).toHaveLength(1);
        expect(faces[0]!.x).toBe(layout.buttons[0]!.rect.xMin);
        expect(faces[0]!.h).toBe(TIMEOUT_GEO.continueBtn.h);
        const reviveFace = texts(cmds).find((t) => t.text === '继续本关' && t.shadow !== undefined)!;
        const r = layout.buttons[0]!.rect;
        expect(reviveFace.x).toBe((r.xMin + r.xMax) / 2);
    });

    it('广告在播 ⇒ 主钮禁用双通道（woodFaceDisabled 面 + 60% 字），续时钮位图退场', () => {
        const cmds = frame(() => true, snap({ watchingAd: true }));
        expect(blits(cmds, TIMEOUT_TEXTURES.continueBtn)).toHaveLength(0);
        expect(blits(cmds, TIMEOUT_TEXTURES.retryBtn)).toHaveLength(0);
        const disabled = cmds.filter(
            (c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFaceDisabled,
        );
        expect(disabled).toHaveLength(1);
        expect(disabled[0]!.w).toBe(TIMEOUT_GEO.continueBtn.w);
        const label = texts(cmds).find((t) => t.text === '继续本关')!;
        expect(label.fill).toBe('rgba(255,246,232,0.6)');
        expect(label.shadow).toBeUndefined();
    });

    it('仅重试档（已续时）：牌高 404、说明行「本关已续时」、底部左右双钮（重试本关 / 回主菜单）', () => {
        const s = snap({ reviveAvailable: false, revived: true });
        const cmds = frame(() => true, s);
        // 仅重试档 = 模版 short 档 ⇒ 底板纹理切短模版专用 id（`DIALOG_SHORT_TEXTURE`，无九宫格）。
        const plaque = blits(cmds, DIALOG_SHORT_TEXTURE)[0]!;
        expect(plaque.fx).toBeUndefined();
        expect(plaque.h).toBe(TIMEOUT_GEO.plate.hRetryOnly);
        expect(blits(cmds, TIMEOUT_TEXTURES.continueBtn)).toHaveLength(0);
        expect(blits(cmds, TIMEOUT_TEXTURES.retryBtn)).toHaveLength(0);
        const layout = failPanelLayout(false);
        expect(layout.buttons.map((b) => b.id)).toEqual(['retry', 'menu']);
        expect(texts(cmds).some((t) => t.text === '本关已续时')).toBe(true);
        expect(texts(cmds).some((t) => t.text === '重试本关')).toBe(true);
        expect(texts(cmds).some((t) => t.text === '回主菜单')).toBe(true);
        // 中心不变式（WXG-T-323）：两档牌中心 = 设计帧中心 + 逐机位移。
        expect(plaque.y + plaque.h / 2).toBe(DESIGN_H / 2);
    });

    it('未开广告能力（reviveAvailable=false 且 revived=false）：不显示「本关已续时」', () => {
        const s = snap({ reviveAvailable: false, revived: false });
        const cmds = frame(() => true, s);
        const plaque = blits(cmds, DIALOG_SHORT_TEXTURE)[0]!;
        expect(plaque.h).toBe(TIMEOUT_GEO.plate.hRetryOnly);
        expect(texts(cmds).some((t) => t.text === '本关已续时')).toBe(false);
        expect(texts(cmds).some((t) => t.text === '重试本关')).toBe(true);
        expect(texts(cmds).some((t) => t.text === '回主菜单')).toBe(true);
    });

    it('F7⑤ 钮族固定档：largeText 只动说明行，⛔ 不动钮内主行/副行（WXG-T-617 无障碍批裁定守卫）', () => {
        const faceFont = (cmds: readonly DrawCommand[], label: string) =>
            texts(cmds).find((t) => t.text === label && t.shadow !== undefined)!.font;
        const hintFont = (cmds: readonly DrawCommand[]) =>
            texts(cmds).find((t) => t.text.startsWith('看广告能增加'))!.font;
        const normal = frame(() => true, snap());
        const large = frame(() => true, snap({ largeText: true }));
        expect(faceFont(large, '继续本关')).toBe(faceFont(normal, '继续本关'));
        expect(hintFont(large)).toBe(hintFont(normal));
        // 说明行属说明类 ⇒ 随 largeText（仅重试档才有）：28 → 35 两档必须不同。
        const subFont = (cmds: readonly DrawCommand[]) =>
            texts(cmds).find((t) => t.text === '本关已续时')!.font;
        const subN = frame(() => true, snap({ reviveAvailable: false, revived: true }));
        const subL = frame(() => true, snap({ reviveAvailable: false, revived: true, largeText: true }));
        expect(subFont(subL)).not.toBe(subFont(subN));
    });

    it('按本关总时长缩放续时文案，大关 600s 显示 +210 秒且同秒数复用同一字符串引用', () => {
        const s = snap({ timeTotal: 600 });
        const cmds = frame(() => true, s);
        expect(texts(cmds).some((t) => t.text === '看广告能增加210秒时间')).toBe(true);
        expect(failPanelHint(210)).toBe(failPanelHint(210));
        expect(failPanelHint()).toBe(`看广告能增加${REVIVE_BONUS_SEC}秒时间`);
    });
});

describe('[WXG-T-1209] 包 C · C 类强决策时间到弹窗无关闭叉', () => {
    it('时间到弹窗 dismissRect / dismissHitRect 为空且不绘制右上叉', () => {
        const layout = failPanelLayout(true);
        expect(layout.dismissRect.xMax - layout.dismissRect.xMin).toBe(0);
        expect(layout.dismissHitRect.xMax - layout.dismissHitRect.xMin).toBe(0);
    });

    it.each([true, false])('reviveAvailable=%s：点击底部右钮「回主菜单」先弹确认，取消保持、确定放弃才触发 onMenuRequest', (revive) => {
        let menuCalls = 0;
        const harness = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel()],
            saveKey: 'wxgame.beads.test.timeout.menu',
            onMenuRequest: () => { menuCalls += 1; },
        });
        if (!revive) (harness.game as unknown as { _reviveCount: number })._reviveCount = 1;
        while (harness.game.phase === 'playing') harness.advance(0.5);
        expect(harness.game.phase).toBe('game-over');
        const menuBtn = failPanelLayout(revive).buttons.find((b) => b.id === 'menu')!;
        const cx = (menuBtn.rect.xMin + menuBtn.rect.xMax) / 2;
        const cy = (menuBtn.rect.yMin + menuBtn.rect.yMax) / 2;
        tapInFrame(harness, cx, cy);
        expect(menuCalls).toBe(0);
        expect(harness.game.snapshot.failConfirming).toBe(true);
        const cl = failConfirmLayout();
        const centerOf = (r: { xMin: number; yMin: number; xMax: number; yMax: number }) => ({
            x: (r.xMin + r.xMax) / 2,
            y: (r.yMin + r.yMax) / 2,
        });
        const no = centerOf(cl.buttons.find((b) => b.id === 'confirm-no')!.rect);
        const yes = centerOf(cl.buttons.find((b) => b.id === 'confirm-yes')!.rect);
        tapInFrame(harness, no.x, no.y);
        expect(harness.game.snapshot.failConfirming).toBe(false);
        expect(menuCalls).toBe(0);
        expect(harness.game.phase).toBe('game-over');
        tapInFrame(harness, cx, cy);
        expect(harness.game.snapshot.failConfirming).toBe(true);
        tapInFrame(harness, yes.x, yes.y);
        expect(menuCalls).toBe(1);
        expect(harness.game.snapshot.failConfirming).toBe(false);
    });
});