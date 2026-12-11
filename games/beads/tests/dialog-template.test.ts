/**
 * `WXG-T-1217` 包 1A · DialogTemplate 单测（spec `beads-dialog-template-kit §6` Scenario 1–6）。
 *
 * 判据口径：几何 = 静止态布局数值；命中 = 预冻结常量同引用；动效 = 包络公式 + K-186 同轴对拍；
 * 遮罩 = UiRoot 命令流；异常 = 真 `RenderModelBuilder` 的 clip/unclip 与 alpha 配对。
 * 变异自证（K-144 族）记录见 `checklist.md`。
 */
import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder, nineSliceFxRead, type ModalPhase } from '@wxgame/framework';
import type { UiRoute } from '../src/ui/ui-root.js';
import { UiRoot } from '../src/ui/ui-root.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import type { BeadsPalette } from '../src/view/palette.js';
import { frameFont, frameLen, frameX, frameY } from '../src/view/modal-frame.js';
import { DESIGN_H, LEVEL_DETAIL_TEXTURES, TIMEOUT_TEXTURES, TOUCH_MIN, setLiveDesignHeight } from '../src/config/tuning.js';
import {
  DIALOG_BUTTON_ROW,
  DIALOG_CLOSE,
  DIALOG_MOTION,
  DIALOG_PRESETS,
  DIALOG_SCRIM,
  DIALOG_SHORT_HEIGHT_CANDIDATES,
  DIALOG_SHORT_TEXTURE,
} from '../src/config/tuning/dialog.js';
import {
  DIALOG_MOTION_IDLE,
  computeDialogLayout,
  dialogPlateFx,
  dialogRouteScrim,
  drawDialogTemplate,
  hitTestDialogTemplate,
  resetDialogLayoutCache,
  sampleDialogMotion,
  dialogFrameGeometry,
  type DialogLayout,
  type DialogTemplateSpec,
} from '../src/view/dialog-template.js';

/** 假色板（外壳消费键；色值断言一律走引用比较，⛔ 不读真 hex）。 */
const P = {
  plateTitleInk: '#plate-title-ink', clearTitleInk: '#clear-title-ink',
  shadowInk: '#shadow-ink', woodEdge: '#wood-edge', woodSheen: '#wood-sheen', woodText: '#wood-text',
  panel: '#panel', panelBorder: '#panel-border', text: '#text',
} as unknown as BeadsPalette;

interface Call { readonly kind: string; readonly args: readonly unknown[]; }

function recorder(): { calls: Call[]; builder: RenderModelBuilder } {
  const calls: Call[] = [];
  const push = (kind: string) => (...args: unknown[]) => { calls.push({ kind, args }); };
  return {
    calls,
    builder: {
      height: DESIGN_H,
      rect: push('rect'), line: push('line'), text: push('text'), blit: push('blit'),
      clip: push('clip'), unclip: push('unclip'),
      // `[T-Fix-02]` 组 alpha 非绘制命令不入流（静止帧已零调用，淡变帧由 Scenario 6-③ 真 builder 取证）。
      setAlpha: () => {}, resetAlpha: () => {},
      beginContainer: push('container'), endContainer: push('containerEnd'),
    } as unknown as RenderModelBuilder,
  };
}

function spec(over: Partial<DialogTemplateSpec> = {}): DialogTemplateSpec {
  return { titleKey: 'settings', title: '设置', ...over };
}

const IDLE: ModalPhase = 'open';

afterEach(() => {
  setMenuBitmapResolver();
  setLiveDesignHeight(DESIGN_H);
  resetDialogLayoutCache();
});

describe('Scenario 1 —— 三档预设几何、内容限定与布局缓存', () => {
  it('tall 581×1044：0 钮内容 509×794 底距 54；2 钮内容高 694 距钮顶 24', () => {
    const l0 = computeDialogLayout('tall', 0);
    expect(l0.plate.w).toBe(581);
    expect(l0.plate.h).toBe(1044);
    expect(l0.content.w).toBe(581 - 36 * 2);
    expect(l0.content.h).toBe(794);
    expect(l0.content.y).toBe(l0.plate.y + 54);
    const l2 = computeDialogLayout('tall', 2);
    expect(l2.content.h).toBe(694);
    expect(l2.content.y).toBe(l2.buttons[0]!.visual.y + 76 + 24); // 内容底缘 = 钮顶缘 + 净距 24
    expect(l2.buttons[0]!.visual.y).toBe(l2.plate.y + 54);
  });

  it('medium 581×586：内容框 456×292 顶距 140、双钮 216×76 距 24 离底 54', () => {
    const l = computeDialogLayout('medium', 2);
    expect(l.plate.w).toBe(581);
    expect(l.plate.h).toBe(586);
    expect(l.content.w).toBe(456);
    expect(l.content.h).toBe(292);
    expect(l.plate.y + l.plate.h - (l.content.y + l.content.h)).toBe(140);
    const b0 = l.buttons[0]!;
    const b1 = l.buttons[1]!;
    expect(b0.visual.w).toBe(216);
    expect(b0.visual.h).toBe(76);
    expect(b1.visual.x - (b0.visual.x + b0.visual.w)).toBe(24);
    expect(b0.visual.y - l.plate.y).toBe(54);
    expect(b1.visual.x + b1.visual.w - l.plate.x).toBe(581 - 62.5); // 行居中（总宽 456 ⇒ 左右缘距各 62.5）
  });

  it('short 581×404：内容宽 456 高 110、双钮热区高 88、叉热区 56² 与内容零重叠', () => {
    const l = computeDialogLayout('short', 2);
    expect(l.plate.w).toBe(581);
    expect(l.plate.h).toBe(404);
    expect(l.content.w).toBe(456);
    expect(l.content.h).toBe(110);
    expect(l.buttons[0]!.hit.h).toBe(TOUCH_MIN);
    expect(l.closeHit!.w).toBe(DIALOG_CLOSE.hitMin);
    expect(l.closeHit!.h).toBe(DIALOG_CLOSE.hitMin);
    expect(l.closeHit!.y).toBeGreaterThan(l.content.y + l.content.h); // 叉带在内容带之上
  });

  it('同参同引用；setLiveDesignHeight 变更后重建（1625 档底缘位移 = dialogShiftY）', () => {
    const a = computeDialogLayout('medium', 2);
    expect(computeDialogLayout('medium', 2)).toBe(a);
    setLiveDesignHeight(1625);
    const b = computeDialogLayout('medium', 2);
    expect(b).not.toBe(a);
    expect(b.plate.y - a.plate.y).toBe(Math.round((1625 - DESIGN_H) / 2));
    setLiveDesignHeight(DESIGN_H);
    expect(computeDialogLayout('medium', 2)).not.toBe(b);
  });

  it('钮行常量与短档候选在册（spec §3.1 数值面）', () => {
    expect(DIALOG_BUTTON_ROW.btnH).toBe(76);
    expect(DIALOG_BUTTON_ROW.hitMinH).toBe(TOUCH_MIN);
    expect(DIALOG_BUTTON_ROW.gapFromContent).toBe(24);
    expect(DIALOG_SHORT_HEIGHT_CANDIDATES).toEqual([404]);
    expect(DIALOG_PRESETS.medium.nineSlice).toEqual({ capX: 120, capY: 300 });
    expect(DIALOG_PRESETS.tall.textureId).toBe(LEVEL_DETAIL_TEXTURES.dialogBg);
    expect(DIALOG_PRESETS.short.textureId).toBe(DIALOG_SHORT_TEXTURE);
    expect(DIALOG_PRESETS.short.nineSlice).toBeNull();
    expect(DIALOG_MOTION).toEqual({ enterMs: 200, exitMs: 150, enterScaleFrom: 0.86, exitScaleTo: 0.92, enterAlphaDurationFrac: 0.5 });
    expect(DIALOG_SCRIM.rgb).toEqual({ r: 42, g: 46, b: 67 });
    expect(DIALOG_SCRIM.alpha).toEqual({ normal: 0.5, light: 0.3 });
  });
});

describe('Scenario 2 —— 0/1/2/3 钮、叉显隐与同源命中', () => {
  it('showClose=false：无叉热区，点击原叉位落 content', () => {
    const l = computeDialogLayout('medium', 2, false);
    expect(l.closeCenter).toBeNull();
    expect(l.closeHit).toBeNull();
    const withClose = computeDialogLayout('medium', 2, true);
    expect(hitTestDialogTemplate(l, withClose.closeCenter!.cx, withClose.closeCenter!.cy)).toEqual({ kind: 'content' });
  });

  it('showClose=false ⇒ 绘制不发叉图元（无 44² rect）', () => {
    const off = recorder();
    drawDialogTemplate(off.builder, P, computeDialogLayout('medium', 2, false), spec());
    expect(off.calls.filter((c) => c.kind === 'rect' && c.args[2] === 44).length).toBe(0);
    const on = recorder();
    drawDialogTemplate(on.builder, P, computeDialogLayout('medium', 2, true), spec());
    expect(on.calls.filter((c) => c.kind === 'rect' && c.args[2] === 44).length).toBe(2); // 叉底 + 槽线
  });

  it('命中优先序 close → button → content → scrim，且同参返同引用常量', () => {
    const l = computeDialogLayout('medium', 2);
    expect(hitTestDialogTemplate(l, l.closeCenter!.cx, l.closeCenter!.cy)).toBe(hitTestDialogTemplate(l, l.closeCenter!.cx, l.closeCenter!.cy));
    expect(hitTestDialogTemplate(l, l.closeCenter!.cx, l.closeCenter!.cy).kind).toBe('close');
    for (const b of l.buttons) {
      const hit = hitTestDialogTemplate(l, b.visual.x + b.visual.w / 2, b.visual.y + b.visual.h / 2);
      expect(hit.kind).toBe('button');
      expect(hit).toBe(hitTestDialogTemplate(l, b.visual.x + b.visual.w / 2, b.visual.y + b.visual.h / 2));
    }
    expect(hitTestDialogTemplate(l, l.content.x + 10, l.content.y + 10).kind).toBe('content');
    expect(hitTestDialogTemplate(l, 5, 5).kind).toBe('scrim');
  });

  it('0/1/3 钮布局：钮数、3 钮 146×76 距 14 无重叠、1 钮宽 280', () => {
    expect(computeDialogLayout('medium', 0).buttons.length).toBe(0);
    const l1 = computeDialogLayout('medium', 1);
    expect(l1.buttons[0]!.visual.w).toBe(280);
    const l3 = computeDialogLayout('medium', 3);
    expect(l3.buttons.length).toBe(3);
    for (const b of l3.buttons) expect(b.visual.w).toBe(146);
    expect(l3.buttons[1]!.visual.x - (l3.buttons[0]!.visual.x + 146)).toBe(14);
    expect(l3.buttons[1]!.hit.x).toBeGreaterThanOrEqual(l3.buttons[0]!.hit.x + l3.buttons[0]!.hit.w);
    expect(l3.buttons[2]!.hit.x).toBeGreaterThanOrEqual(l3.buttons[1]!.hit.x + l3.buttons[1]!.hit.w);
  });

  it('pad 外扩只作用 close/button，plate 兜底不加 pad', () => {
    const l = computeDialogLayout('medium', 2);
    const edge = l.plate.x + l.plate.w;
    expect(hitTestDialogTemplate(l, edge + 4, l.plate.y + l.plate.h / 2).kind).toBe('scrim');
    expect(hitTestDialogTemplate(l, edge + 4, l.plate.y + l.plate.h / 2, 8).kind).toBe('scrim');
  });
});

describe('Scenario 3 —— Q 弹动效、K-186 整体缩放与减弱动效退化', () => {
  it('open(1) / open(0.5) / opening(1) ⇒ DIALOG_MOTION_IDLE 原引用；closed(0) ⇒ 零引用常量', () => {
    expect(sampleDialogMotion('open', 1, false)).toBe(DIALOG_MOTION_IDLE);
    expect(sampleDialogMotion('open', 0.5, false)).toBe(DIALOG_MOTION_IDLE);
    expect(sampleDialogMotion('opening', 1, false)).toBe(DIALOG_MOTION_IDLE);
    expect(sampleDialogMotion('closed', 0, false).alpha).toBe(0);
    expect(sampleDialogMotion('closing', 0, false).alpha).toBe(0);
  });

  it('opening(0.67) 过冲 1.0<scale<1.04；opening(0.5) alpha=1、mul<1；out 写槽返同引用', () => {
    const s = sampleDialogMotion('opening', 0.67, false);
    expect(s.scale).toBeGreaterThan(1);
    expect(s.scale).toBeLessThan(1.04);
    const m = sampleDialogMotion('opening', 0.5, false);
    expect(m.alpha).toBe(1);
    expect(m.scrimAlphaMul).toBeLessThan(1);
    const buf = { scale: 0, alpha: 0, scrimAlphaMul: 0 };
    expect(sampleDialogMotion('opening', 0.5, false, buf)).toBe(buf);
    expect(buf.alpha).toBe(1);
  });

  it('closing 收敛：t→0 时 scale→0.92、alpha→0；closing(0.5) = (0.98, 0.75)', () => {
    const mid = sampleDialogMotion('closing', 0.5, false);
    expect(mid.scale).toBeCloseTo(0.98, 10);
    expect(mid.alpha).toBeCloseTo(0.75, 10);
    const end = sampleDialogMotion('closing', 0.001, false);
    expect(end.scale).toBeCloseTo(0.92, 2);
    expect(end.alpha).toBeCloseTo(0, 2);
  });

  it('reduceMotion ⇒ 恒 scale===1（纯淡入淡出）', () => {
    for (const [st, pr] of [['opening', 0.5], ['closing', 0.5], ['opening', 0.9]] as const) {
      expect(sampleDialogMotion(st, pr, true).scale).toBe(1);
    }
  });

  it('K-186 同轴：缩放帧全部子件满足 a = c + (b − c)·s 且字号同比；静止帧 frameFont 返原引用', () => {
    const l = computeDialogLayout('medium', 2);
    const idle = recorder();
    drawDialogTemplate(idle.builder, P, l, spec({ modalState: IDLE, progress: 1, buttons: [{ label: '确认', variant: 'confirm' }, { label: '取消', variant: 'cancel' }] }));
    const s = sampleDialogMotion('opening', 0.5, false).scale;
    const geo = dialogFrameGeometry(l.plate, s);
    const anim = recorder();
    drawDialogTemplate(anim.builder, P, l, spec({ modalState: 'opening', progress: 0.5, buttons: [{ label: '确认', variant: 'confirm' }, { label: '取消', variant: 'cancel' }] }));
    expect(anim.calls.length).toBe(idle.calls.length);
    // 容差 = 子件内部固定偏移 × |1−s|：整件漏缩（误差 ~100·|1−s|）必红。
    // 3662fa03 渐变化（12 段 strip）后子件内部固定偏移上限 16 → 32：strip 角部收窄 dx
    // 由非缩放常数 BTN_RADIUS 推导、strip 高带 stripH+0.6 固定加成 ⇒ 实测极值 ~23.4·|1−s|。
    const tol = 32 * Math.abs(1 - s) + 1e-9;
    const near = (got: unknown, want: number) => expect(Math.abs((got as number) - want)).toBeLessThanOrEqual(tol);
    for (let i = 0; i < idle.calls.length; i++) {
      const a = anim.calls[i]!;
      const b = idle.calls[i]!;
      expect(a.kind).toBe(b.kind);
      if (a.kind === 'rect' || a.kind === 'blit') {
        near(a.args[0], frameX(geo, b.args[0] as number));
        near(a.args[1], frameY(geo, b.args[1] as number));
        near(a.args[2], frameLen(geo, b.args[2] as number));
        near(a.args[3], frameLen(geo, b.args[3] as number));
      } else if (a.kind === 'text') {
        near(a.args[0], frameX(geo, b.args[0] as number));
        near(a.args[1], frameY(geo, b.args[1] as number));
        const optsA = a.args[3] as { font: string };
        const optsB = b.args[3] as { font: string };
        expect(optsA.font).toBe(frameFont(geo, optsB.font));
      } else if (a.kind === 'line') {
        near(a.args[0], frameX(geo, b.args[0] as number));
        near(a.args[1], frameY(geo, b.args[1] as number));
        near(a.args[2], frameX(geo, b.args[2] as number));
        near(a.args[3], frameY(geo, b.args[3] as number));
      }
    }
    // 静止帧：frameFont 恒等 ⇒ 标题 font 与原串同引用（金样零漂移精神）。
    const still = recorder();
    drawDialogTemplate(still.builder, P, l, spec());
    const title = still.calls.find((c) => c.kind === 'text')!;
    expect((title.args[3] as { font: string }).font).toBe(frameFont(dialogFrameGeometry(l.plate, 1), (title.args[3] as { font: string }).font));
  });
});

describe('Scenario 4 —— 统一路由遮罩与动态渐变（UiRoot 命令流）', () => {
  function rootOf(route: UiRoute): Call[] {
    const root = new UiRoot({ debugState: () => ({ enabled: false }) as never });
    root.push(route);
    const { calls, builder } = recorder();
    root.draw(builder, P);
    return calls;
  }

  it('dialogRouteScrim 声明件：normal=0.5 / light=0.3 / 带 progress 时透传', () => {
    expect(dialogRouteScrim()).toEqual({ scrimRgb: DIALOG_SCRIM.rgb, scrimAlpha: 0.5 });
    expect(dialogRouteScrim('light')).toEqual({ scrimRgb: DIALOG_SCRIM.rgb, scrimAlpha: 0.3 });
    const fn = () => 1;
    expect(dialogRouteScrim('normal', fn).scrimProgress).toBe(fn);
  });

  it('p=0.5 ⇒ alpha=0.25 蒙版；p=0 ⇒ 不发 scrim 容器；缺省 progress ⇒ 恒浓逐字节同旧', () => {
    let p = 0.5;
    const dyn = rootOf({ name: 'dlg', kind: 'modal', draw: () => {}, ...dialogRouteScrim('normal', () => p) });
    const scrim = dyn.find((c) => c.kind === 'rect')!;
    expect((scrim.args[4] as { fill: string }).fill).toBe('rgba(42,46,67,0.25)');
    p = 0;
    const off = rootOf({ name: 'dlg', kind: 'modal', draw: () => {}, ...dialogRouteScrim('normal', () => p) });
    expect(off.some((c) => c.kind === 'container' && c.args[0] === 'dlg:scrim')).toBe(false);
    expect(off.filter((c) => c.kind === 'rect').length).toBe(0);
    const fixed = rootOf({ name: 'dlg', kind: 'modal', draw: () => {}, ...dialogRouteScrim('light') });
    expect((fixed.find((c) => c.kind === 'rect')!.args[4] as { fill: string }).fill).toBe('rgba(42,46,67,0.3)');
  });
});

describe('Scenario 5 —— 位图腿（九宫格）/ 缺图腿兜底 + 暖杏金标题', () => {
  it('位图就绪：tall 发 blit(dialogBg) 无 fx（5 参）；medium/short 发 blit(plaque, {fx: 120/300})，均不叠投影 rect', () => {
    setMenuBitmapResolver(() => true);
    const tall = recorder();
    drawDialogTemplate(tall.builder, P, computeDialogLayout('tall', 0, false), spec());
    const tb = tall.calls.find((c) => c.kind === 'blit')!;
    expect(tb.args[0]).toBe(LEVEL_DETAIL_TEXTURES.dialogBg);
    expect(tb.args.length).toBe(5);
    expect(tall.calls.filter((c) => c.kind === 'rect').length).toBe(0); // 底板零投影
    const med = recorder();
    drawDialogTemplate(med.builder, P, computeDialogLayout('medium', 2), spec());
    const mb = med.calls.find((c) => c.kind === 'blit')!;
    expect(mb.args[0]).toBe(TIMEOUT_TEXTURES.plaque);
    expect(nineSliceFxRead((mb.args[5] as { fx: never }).fx)).toEqual({ capX: 120, capY: 300 });
    expect(dialogPlateFx('tall')).toBeUndefined();
    expect(dialogPlateFx('short')).toBeUndefined();
    expect(dialogPlateFx('medium')).toBe(dialogPlateFx('medium')); // 模块级预构同引用
  });

  it('位图未注册 ⇒ 回退 drawPaperPanel（投影 + 描边两 rect、零 blit）', () => {
    setMenuBitmapResolver(() => false);
    const { calls, builder } = recorder();
    drawDialogTemplate(builder, P, computeDialogLayout('medium', 0), spec());
    expect(calls.some((c) => c.kind === 'blit')).toBe(false);
    expect(calls.filter((c) => c.kind === 'rect').length).toBeGreaterThanOrEqual(2);
  });

  it('缺省 titleFill = palette.clearTitleInk；显式 titleFill 覆盖', () => {
    const { calls, builder } = recorder();
    drawDialogTemplate(builder, P, computeDialogLayout('tall', 0), spec());
    const title = calls.find((c) => c.kind === 'text')!;
    expect((title.args[3] as { fill: string }).fill).toBe(P.clearTitleInk);
    const b = recorder();
    drawDialogTemplate(b.builder, P, computeDialogLayout('tall', 0), spec({ titleFill: P.text }));
    expect((b.calls.find((c) => c.kind === 'text')!.args[3] as { fill: string }).fill).toBe(P.text);
  });
});

describe('Scenario 6 —— 边界、越界输入与异常安全', () => {
  it('① closed / progress<=0 ⇒ 零命令零回调', () => {
    let touched = 0;
    const a = recorder();
    drawDialogTemplate(a.builder, P, computeDialogLayout('medium', 2), spec({ modalState: 'closed' }), () => { touched += 1; });
    expect(a.calls.length).toBe(0);
    const b = recorder();
    drawDialogTemplate(b.builder, P, computeDialogLayout('medium', 2), spec({ modalState: 'opening', progress: 0 }), () => { touched += 1; });
    expect(b.calls.length).toBe(0);
    expect(touched).toBe(0);
  });

  it('② heightOverride：NaN/0 回退预设高（T-Fix-02 归一后与无 override 同引用）；过小钳位保 content.h >= 0', () => {
    const base = computeDialogLayout('short', 2);
    expect(computeDialogLayout('short', 2, true, Number.NaN)).toBe(base);
    expect(computeDialogLayout('short', 2, true, 0)).toBe(base);
    expect(computeDialogLayout('short', 2, true, -12)).toBe(base);
    expect(computeDialogLayout('short', 2, true, Number.POSITIVE_INFINITY)).toBe(base);
    const tiny = computeDialogLayout('short', 2, true, 100);
    expect(tiny.plate.h).toBe(140 + 76 + 24 + 54);
    expect(tiny.content.h).toBe(0);
    expect(computeDialogLayout('short', 2, true, 440).plate.h).toBe(440);
  });

  it('③ drawContent 抛错 ⇒ unclip 与 resetAlpha 仍成对（真 builder 命令流取证）', () => {
    const builder = new RenderModelBuilder(750, DESIGN_H);
    builder.begin();
    expect(() => drawDialogTemplate(builder, P, computeDialogLayout('medium', 2), spec(), () => {
      throw new Error('content boom');
    })).toThrow('content boom');
    const cmds = builder.end().commands;
    const clips = cmds.filter((c) => c.kind === 'clip').length;
    const unclips = cmds.filter((c) => c.kind === 'unclip').length;
    expect(clips).toBe(1);
    expect(unclips).toBe(1);
    // 异常后组 alpha 已复位 ⇒ 后续命令零 alpha 字段。
    builder.rect(0, 0, 10, 10, { fill: '#fff' });
    const after = builder.end().commands[0]!;
    expect('alpha' in after).toBe(false);
  });

  it('④ buttons 长度不匹配 ⇒ Math.min 安全截断（多给不越界、少给不崩）', () => {
    const l = computeDialogLayout('medium', 2);
    const over = recorder();
    expect(() => drawDialogTemplate(over.builder, P, l, spec({ buttons: [
      { label: 'A', variant: 'confirm' }, { label: 'B', variant: 'cancel' }, { label: 'C', variant: 'cancel' },
    ] }))).not.toThrow();
    const under = recorder();
    expect(() => drawDialogTemplate(under.builder, P, l, spec({ buttons: [{ label: 'A', variant: 'confirm' }] }))).not.toThrow();
    // 截断证据：多给一钮的命令数 = 少给一钮 + 单钮绘制增量。
    // 3662fa03 渐变化：单钮 = rect×17（外阴影 + 顶高光 + 底倒角 + 渐变底衬 + 12 strip + 描边）+ text×1 = 18。
    const one = recorder();
    drawDialogTemplate(one.builder, P, l, spec({ buttons: [{ label: 'A', variant: 'confirm' }, { label: 'B', variant: 'cancel' }] }));
    expect(over.calls.length).toBe(one.calls.length);
    expect(under.calls.length).toBe(one.calls.length - 18);
  });

  it('clipContent=false ⇒ 零 clip；缺省 true ⇒ clip/unclip 配对包住 drawContent 回调', () => {
    const a = recorder();
    drawDialogTemplate(a.builder, P, computeDialogLayout('medium', 2), spec({ clipContent: false }), () => { a.calls.push({ kind: 'cb', args: [] }); });
    expect(a.calls.some((c) => c.kind === 'clip')).toBe(false);
    const b = recorder();
    drawDialogTemplate(b.builder, P, computeDialogLayout('medium', 2), spec(), () => { b.calls.push({ kind: 'cb', args: [] }); });
    const clipAt = b.calls.findIndex((c) => c.kind === 'clip');
    const cbAt = b.calls.findIndex((c) => c.kind === 'cb');
    const unclipAt = b.calls.findIndex((c) => c.kind === 'unclip');
    expect(clipAt).toBeLessThan(cbAt);
    expect(cbAt).toBeLessThan(unclipAt);
  });

  it('contentFrame：medium 缺省开（发 456 宽凹槽 rect）、tall 缺省关、显式覆盖', () => {
    const med = recorder();
    drawDialogTemplate(med.builder, P, computeDialogLayout('medium', 2), spec());
    expect(med.calls.some((c) => c.kind === 'rect' && c.args[2] === 456)).toBe(true);
    const tall = recorder();
    drawDialogTemplate(tall.builder, P, computeDialogLayout('tall', 2), spec());
    expect(tall.calls.some((c) => c.kind === 'rect' && c.args[2] === 509)).toBe(false);
    const on = recorder();
    drawDialogTemplate(on.builder, P, computeDialogLayout('tall', 2), spec({ contentFrame: true }));
    expect(on.calls.some((c) => c.kind === 'rect' && c.args[2] === 509)).toBe(true);
  });
});

describe('Review Fix Queue —— T-Fix-01 / T-Fix-02（盲审一轮返工）', () => {
  it('T-Fix-01：motion=none ⇒ opening(0.5) 恒等于静止帧命令流', () => {
    const l = computeDialogLayout('medium', 2);
    const idle = recorder();
    drawDialogTemplate(idle.builder, P, l, spec({ modalState: IDLE, progress: 1 }));
    const none = recorder();
    drawDialogTemplate(none.builder, P, l, spec({ modalState: 'opening', progress: 0.5, motion: 'none' }));
    expect(none.calls).toEqual(idle.calls);
  });

  it('T-Fix-01：motion=none 且 closed ⇒ 仍零命令零回调', () => {
    let touched = 0;
    const { calls, builder } = recorder();
    drawDialogTemplate(builder, P, computeDialogLayout('medium', 2), spec({ modalState: 'closed', motion: 'none' }), () => { touched += 1; });
    expect(calls.length).toBe(0);
    expect(touched).toBe(0);
  });

  it('T-Fix-02：progress=NaN/±Infinity ⇒ MOTION_ZERO（alpha=0）且 drawDialogTemplate 零命令', () => {
    expect(sampleDialogMotion('opening', Number.NaN, false).alpha).toBe(0);
    expect(sampleDialogMotion('closing', Number.NaN, false).alpha).toBe(0);
    expect(sampleDialogMotion('opening', Number.POSITIVE_INFINITY, false).alpha).toBe(0);
    expect(sampleDialogMotion('opening', Number.NaN, true).alpha).toBe(0);
    const { calls, builder } = recorder();
    drawDialogTemplate(builder, P, computeDialogLayout('medium', 2), spec({ modalState: 'opening', progress: Number.NaN }));
    expect(calls.length).toBe(0);
  });

  it('T-Fix-02 · P2：静止帧 setAlpha 零调用；淡变帧恰一次且成对复位', () => {
    const l = computeDialogLayout('medium', 2);
    let sets = 0;
    let resets = 0;
    const a = recorder();
    a.builder.setAlpha = () => { sets += 1; };
    a.builder.resetAlpha = () => { resets += 1; };
    drawDialogTemplate(a.builder, P, l, spec({ modalState: IDLE, progress: 1 }));
    expect(sets).toBe(0);
    expect(resets).toBe(0);
    const b = recorder();
    b.builder.setAlpha = () => { sets += 1; };
    b.builder.resetAlpha = () => { resets += 1; };
    drawDialogTemplate(b.builder, P, l, spec({ modalState: 'opening', progress: 0.3 })); // alpha=0.6 <1 ⇒ 淡变帧
    expect(sets).toBe(1);
    expect(resets).toBe(1);
  });
});

describe('静态门 —— dialog-template.ts 红线机械守', () => {
  const SRC = (): string => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    return readFileSync(resolve(root, 'src', 'view', 'dialog-template.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  };
  /** `[T-Fix-01]`：纯几何 / 命中 / 动效采样已下沉 tuning ⇒ 单源侧的静态判据源。 */
  const TUNING_SRC = (): string => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    return readFileSync(resolve(root, 'src', 'config', 'tuning', 'dialog.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  };
  it('零 new / .map( / .filter(（热路径零分配）；零 rgba/hex（§20-2）；无 phase/screen/overlay === （§20-3）', () => {
    const code = SRC();
    expect(code).not.toMatch(/\bnew\s/);
    expect(code).not.toContain('.map(');
    expect(code).not.toContain('.filter(');
    expect(code).not.toMatch(/['"](?:rgba?|hsla?)\(/);
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(code).not.toMatch(/\b(screen|overlay|phase)\s*[!=]==/);
  });
  it('布局/命中产物恒冻结（`Object.freeze` 在案；`[T-Fix-01]` 后单源在 tuning）', () => {
    // 冻结腿随单源下移 ⇒ 判据改读 `config/tuning/dialog.ts`（⛔ 不是削弱断言）；
    // 同时守住本件仍从该单源 re-export（对外契约不变）。
    expect(TUNING_SRC()).toContain('Object.freeze');
    expect(SRC()).toContain("from '../config/tuning/dialog.js'");
    const l: DialogLayout = computeDialogLayout('medium', 2);
    expect(Object.isFrozen(l)).toBe(true);
    expect(Object.isFrozen(l.plate)).toBe(true);
    expect(Object.isFrozen(l.buttons)).toBe(true);
  });
});
