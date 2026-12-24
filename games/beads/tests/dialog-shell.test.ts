/**
 * `WXG-T-1207` DialogShell 单测（spec `beads-dialog-shell-kit §6` Scenario 1–4、6–7）。
 *
 * 本包**只立契约与唯一入口、不改任何弹窗绘制调用** ⇒ 核心验收 = 入口转发**零行为差**
 * （命令流逐字节相同）+ 标题两腿 + `scale === 1` 恒等（K-186）+ 金样本零漂移（ui-golden 守）。
 * 变异自证 M1–M4（Scenario 7，K-144）为施工期手工施加（临时改 `dialog-shell.ts` 跑本文件），
 * 记录见 `checklist.md` §3。
 */
import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RenderModelBuilder } from '@wxgame/framework';
import { withAlpha, type BeadsPalette } from '../src/view/palette.js';
import { UI_FONT, drawPaperPanel } from '../src/view/ui-theme.js';
import { drawCloseInset } from '../src/view/meta-widgets.js';
import { drawWoodActionButton } from '../src/view/wood-controls.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { modalFrameLayout, type ModalFrameGeometry } from '../src/view/modal-frame.js';
import {
  drawDialogPlate,
  drawDialogClose,
  drawDialogActionButton,
  drawDialogTitle,
} from '../src/view/dialog-shell.js';
import {
  DIALOG_CLOSE,
  DIALOG_TITLE_TEXTURES,
  DIALOG_TITLE_BOX,
  type DialogTitleKey,
} from '../src/config/tuning/dialog.js';
import { LEVEL_DETAIL_TEXTURES, LEVEL_DETAIL_TITLE_SHADOW, UI_CONTAINER } from '../src/config/tuning.js';

/** 假色板（仅外壳消费键；⛔ 不读真 hex，色值断言一律走引用比较）。 */
const P = {
  plateTitleInk: '#plate-title-ink',
  shadowInk: '#shadow-ink',
  woodEdge: '#wood-edge',
  woodSheen: '#wood-sheen',
  woodText: '#wood-text',
  panel: '#panel',
  panelBorder: '#panel-border',
} as unknown as BeadsPalette;

interface Call {
  readonly kind: 'rect' | 'line' | 'text' | 'blit';
  readonly args: readonly unknown[];
}

/** 假 builder 记录指令流（与 `ui-widgets.test.ts` 同族写法，加 `blit` 通道）。 */
function recorder(): { calls: Call[]; builder: RenderModelBuilder } {
  const calls: Call[] = [];
  const push = (kind: Call['kind']) => (...args: unknown[]) => {
    calls.push({ kind, args });
  };
  return {
    calls,
    builder: { rect: push('rect'), line: push('line'), text: push('text'), blit: push('blit') } as unknown as RenderModelBuilder,
  };
}

/** 命令流「逐字节相同」判据 = 序列化后全等（含参数顺序与数值）。 */
function stream(calls: Call[]): string {
  return JSON.stringify(calls);
}

function opts(call: Call): Record<string, unknown> {
  return call.args[call.kind === 'text' ? 3 : call.kind === 'rect' ? 4 : 4] as Record<string, unknown>;
}

/** 面板边界（量级同暂停面板），供 `modalFrameLayout` 造静止 / 0.9 两档 geo。 */
const PANEL = { xMin: 95, yMin: 150, xMax: 655, yMax: 868 };
const GEO_IDLE: ModalFrameGeometry = modalFrameLayout(PANEL, 1);
const GEO_IN: ModalFrameGeometry = modalFrameLayout(PANEL, 0);

afterEach(() => {
  // 复位 resolver 注入桩（缺省全 false ⇒ 程序化腿），并还原测试内临时改过的两张 tuning 表。
  setMenuBitmapResolver();
  const tex = DIALOG_TITLE_TEXTURES as unknown as Record<string, string>;
  const box = DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>;
  for (const key of ['failTimeout', 'giveUpConfirm', 'settings'] as const) {
    tex[key] = '';
    box[key] = { w: 0, h: 0 };
  }
});

describe('Scenario 1 —— drawDialogPlate 两腿', () => {
  it('位图就绪腿 = 只 1 条 blit、零投影图元（阴影已烘在位图里）', () => {
    setMenuBitmapResolver((id) => id === LEVEL_DETAIL_TEXTURES.plaque);
    const { calls, builder } = recorder();
    drawDialogPlate(builder, P, 10, 20, 100, 50, LEVEL_DETAIL_TEXTURES.plaque);
    expect(calls.map((c) => c.kind)).toEqual(['blit']);
    expect(calls[0]!.args).toEqual([LEVEL_DETAIL_TEXTURES.plaque, 10, 20, 100, 50]);
  });

  it('位图未就绪腿 = drawPaperPanel 等价命令流（柔投影 + 1px 描边，圆角 radiusPanel）', () => {
    setMenuBitmapResolver(() => false);
    const a = recorder();
    drawDialogPlate(a.builder, P, 10, 20, 100, 50, LEVEL_DETAIL_TEXTURES.plaque);
    const b = recorder();
    drawPaperPanel(b.builder, 10, 20, 100, 50, P, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel);
    expect(stream(a.calls)).toBe(stream(b.calls));
    // 纸面板腿构成 = 投影 rect + 面 rect（含 stroke），且圆角取 UI_CONTAINER.radiusPanel。
    expect(a.calls.map((c) => c.kind)).toEqual(['rect', 'rect']);
    expect(opts(a.calls[1]!).radius).toBe(UI_CONTAINER.radiusPanel);
    expect(opts(a.calls[1]!).stroke).toBe(P.panelBorder);
  });

  it('省略 textureId = 同缺图腿（不查 resolver）', () => {
    setMenuBitmapResolver(() => true); // 即便全就绪，未传 id 也必须走缺图腿
    const a = recorder();
    drawDialogPlate(a.builder, P, 0, 0, 80, 40);
    const b = recorder();
    drawPaperPanel(b.builder, 0, 0, 80, 40, P, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel);
    expect(stream(a.calls)).toBe(stream(b.calls));
  });
});

describe('Scenario 2 —— drawDialogClose 零行为差', () => {
  for (const pressed of [false, true]) {
    it(`pressed=${pressed}：与 drawCloseInset(44, 44, 11) 命令流逐字节相同`, () => {
      const a = recorder();
      drawDialogClose(a.builder, P, 600, 980, pressed);
      const b = recorder();
      drawCloseInset(b.builder, P, 600, 980, 44, 44, 11, pressed);
      expect(stream(a.calls)).toBe(stream(b.calls));
    });
  }

  it('hitMin=56 仅契约登记，不产出任何图元（流与 drawCloseInset 全等已含此断言）', () => {
    expect(DIALOG_CLOSE).toEqual({ visual: 44, hitMin: 56, arm: 11 });
  });
});

describe('Scenario 3 —— drawDialogActionButton 零行为差', () => {
  for (const variant of ['confirm', 'cancel'] as const) {
    for (const highlighted of [false, true]) {
      for (const pressed of [false, true]) {
        for (const reduceMotion of [false, true]) {
          it(`${variant}/h=${highlighted}/p=${pressed}/rm=${reduceMotion}：与 drawWoodActionButton 逐字节相同`, () => {
            const a = recorder();
            drawDialogActionButton(a.builder, 100, 200, 240, 88, '确认', 'bold 32px sans-serif', variant, highlighted, pressed, reduceMotion);
            const b = recorder();
            drawWoodActionButton(b.builder, 100, 200, 240, 88, '确认', 'bold 32px sans-serif', variant, highlighted, pressed, reduceMotion);
            expect(stream(a.calls)).toBe(stream(b.calls));
          });
        }
      }
    }
  }

  // `[WXG-T-1222 后续 · §8-⑧]` 底钮不可用态弱化上收到绘制入口（`disabled` 末位形参）。
  it('`disabled` 腿：入口与木面族单源仍逐字节相同（转发零行为差）', () => {
    const a = recorder();
    drawDialogActionButton(a.builder, 100, 200, 240, 88, '确认', 'bold 32px sans-serif', 'confirm', false, true, false, true);
    const b = recorder();
    drawWoodActionButton(b.builder, 100, 200, 240, 88, '确认', 'bold 32px sans-serif', 'confirm', false, true, false, true);
    expect(stream(a.calls)).toBe(stream(b.calls));
  });

  it('`confirm` + `disabled` 走独立灰度命令流（不复用 `cancel` Normal，也不吃高亮）', () => {
    const a = recorder();
    drawWoodActionButton(a.builder, 100, 200, 240, 88, '今日已领完', 'bold 32px sans-serif', 'confirm', true, true, false, true);
    const b = recorder();
    drawWoodActionButton(b.builder, 100, 200, 240, 88, '今日已领完', 'bold 32px sans-serif', 'confirm', false, false, false, true);
    const c = recorder();
    drawWoodActionButton(c.builder, 100, 200, 240, 88, '今日已领完', 'bold 32px sans-serif', 'cancel', false, false, false, false);
    // disabled 屏蔽 highlighted/pressed，且与 cancel Normal 区分（各自走灰度态）
    expect(stream(a.calls)).toBe(stream(b.calls));
    expect(stream(b.calls)).not.toBe(stream(c.calls));
  });
});

describe('Scenario 4 —— drawDialogTitle 两腿 + scale === 1 恒等', () => {
  it('本批全表空串 ⇒ 缺图腿：font 引用恒等、shadow ≡ LEVEL_DETAIL_TITLE_SHADOW、fill 透传', () => {
    const { calls, builder } = recorder();
    drawDialogTitle(builder, P, 375, 800, 'levelDetail', '关卡详情', P.plateTitleInk);
    expect(calls.map((c) => c.kind)).toEqual(['text']);
    const o = opts(calls[0]!);
    expect(o.font).toBe(UI_FONT.detailTitle); // 同一引用，非新串
    expect(o.fill).toBe(P.plateTitleInk);
    const shadow = o.shadow as Record<string, unknown>;
    expect(shadow.offsetX).toBe(LEVEL_DETAIL_TITLE_SHADOW.dx);
    expect(shadow.offsetY).toBe(-LEVEL_DETAIL_TITLE_SHADOW.dyDown);
    expect(shadow.blur).toBe(LEVEL_DETAIL_TITLE_SHADOW.blur);
    expect(shadow.color).toBe(withAlpha(P.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha));
  });

  it('resolver 就绪但 box={0,0} ⇒ 纹理腿不可达，仍走缺图腿', () => {
    setMenuBitmapResolver(() => true);
    const { calls, builder } = recorder();
    drawDialogTitle(builder, P, 375, 800, 'failTimeout', '时间到', P.woodText);
    expect(calls.map((c) => c.kind)).toEqual(['text']);
  });

  it('纹理腿（测试内注入非零 box + 就绪 resolver）= 只 1 条 blit 且零 text，立即收口', () => {
    (DIALOG_TITLE_TEXTURES as unknown as Record<string, string>).failTimeout = 'tex_title_fail';
    (DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>).failTimeout = { w: 180, h: 64 };
    setMenuBitmapResolver(() => true);
    const { calls, builder } = recorder();
    drawDialogTitle(builder, P, 375, 800, 'failTimeout', '时间到', P.woodText);
    expect(calls.map((c) => c.kind)).toEqual(['blit']);
    expect(calls[0]!.args).toEqual(['tex_title_fail', 375 - 90, 800 - 32, 180, 64]);
  });

  it('两个不同 key 各自取 DIALOG_TITLE_BOX[key]（⛔ 不共用单一框）', () => {
    const tex = DIALOG_TITLE_TEXTURES as unknown as Record<string, string>;
    const box = DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>;
    tex.failTimeout = 'tex_a';
    box.failTimeout = { w: 180, h: 64 };
    tex.giveUpConfirm = 'tex_b';
    box.giveUpConfirm = { w: 360, h: 64 };
    setMenuBitmapResolver(() => true);
    const a = recorder();
    drawDialogTitle(a.builder, P, 375, 800, 'failTimeout', '时间到', P.woodText);
    const b = recorder();
    drawDialogTitle(b.builder, P, 375, 800, 'giveUpConfirm', '确定放弃本关？', P.woodText);
    expect(a.calls[0]!.args.slice(3)).toEqual([180, 64]);
    expect(b.calls[0]!.args.slice(3)).toEqual([360, 64]);
  });

  it('两张表覆盖全部 28 个 key 且同键集（类型系统外的机械守）', () => {
    const texKeys = Object.keys(DIALOG_TITLE_TEXTURES);
    // `[WXG-T-1222]` 包 3：`replayEnd` / `demoEnd` 回放结束卡按宿主拆键 ⇒ 22 → 24；
    // `[WXG-T-1265]` 公告 / 通用提示弹窗 ⇒ 24 → 26；`[2026-12-15]` 残局续玩 `resumeConfirm` ⇒ 26 → 27；
    // 重置游戏确认弹窗 `resetConfirm` ⇒ 27 → 28。
    expect(texKeys.length).toBe(28);
    expect(Object.keys(DIALOG_TITLE_BOX).length).toBe(28);
    expect(new Set(Object.keys(DIALOG_TITLE_BOX))).toEqual(new Set(texKeys));
  });

  it('geo 省略 vs scale===1：命令流逐字节相同（K-186 恒等，零分配）', () => {
    expect(GEO_IDLE.scale).toBe(1);
    const a = recorder();
    drawDialogTitle(a.builder, P, 375, 800, 'settings', '设置', P.plateTitleInk);
    const b = recorder();
    drawDialogTitle(b.builder, P, 375, 800, 'settings', '设置', P.plateTitleInk, GEO_IDLE);
    expect(stream(a.calls)).toBe(stream(b.calls));
    expect(opts(b.calls[0]!).font).toBe(UI_FONT.detailTitle);
  });

  it('scale=0.9：font 按 frameFont 换算（64 → 57.6）、blit 框按 frameLen 换算', () => {
    expect(GEO_IN.scale).toBeCloseTo(0.9, 10);
    const { calls, builder } = recorder();
    drawDialogTitle(builder, P, 375, 800, 'settings', '设置', P.plateTitleInk, GEO_IN);
    expect(opts(calls[0]!).font).toBe('bold 57.6px sans-serif');
    // 纹理腿同口径：注入非零 box 后 blit 宽高 = box × scale（与 frameLen 同式，位级相等）。
    (DIALOG_TITLE_TEXTURES as unknown as Record<string, string>).settings = 'tex_settings';
    (DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>).settings = { w: 200, h: 64 };
    setMenuBitmapResolver(() => true);
    const t = recorder();
    drawDialogTitle(t.builder, P, 375, 800, 'settings', '设置', P.plateTitleInk, GEO_IN);
    expect(t.calls[0]!.args[3]).toBe(200 * GEO_IN.scale);
    expect(t.calls[0]!.args[4]).toBe(64 * GEO_IN.scale);
  });
});

describe('Scenario 6 —— 边界 / 空状态 / 异常', () => {
  it('titleKey 越界（联合类型外值）⇒ 两表查得 undefined ⇒ 落缺图腿，不抛错不发 blit', () => {
    setMenuBitmapResolver(() => true); // 即便全就绪，越界 key 也不得发 blit
    const { calls, builder } = recorder();
    expect(() => drawDialogTitle(builder, P, 375, 800, 'nope' as DialogTitleKey, '标题', P.plateTitleInk)).not.toThrow();
    expect(calls.map((c) => c.kind)).toEqual(['text']);
  });

  it('text = 空串 ⇒ 缺图腿照发空文本命令（与 builder.text 口径一致）', () => {
    const { calls, builder } = recorder();
    drawDialogTitle(builder, P, 375, 800, 'rank', '', P.plateTitleInk);
    expect(calls.length).toBe(1);
    expect(calls[0]!.args[2]).toBe('');
  });

  it('drawDialogPlate 传 w=0 / h=0 ⇒ 零尺寸图元不抛错（两腿各一例）', () => {
    const a = recorder();
    expect(() => drawDialogPlate(a.builder, P, 0, 0, 0, 0)).not.toThrow();
    expect(a.calls.map((c) => c.kind)).toEqual(['rect', 'rect']);
    setMenuBitmapResolver(() => true);
    const b = recorder();
    expect(() => drawDialogPlate(b.builder, P, 0, 0, 0, 0, LEVEL_DETAIL_TEXTURES.plaque)).not.toThrow();
    expect(b.calls.map((c) => c.kind)).toEqual(['blit']);
  });

  it('resolver 抛错 ⇒ 标题腿不冒泡（box={0,0} 短路不到 resolver；非零 box 被捕获落缺图腿）', () => {
    setMenuBitmapResolver(() => {
      throw new Error('host resolver boom');
    });
    const a = recorder();
    expect(() => drawDialogTitle(a.builder, P, 375, 800, 'failTimeout', '时间到', P.woodText)).not.toThrow();
    expect(a.calls.map((c) => c.kind)).toEqual(['text']); // box {0,0} ⇒ 短路，resolver 根本不被调
    (DIALOG_TITLE_TEXTURES as unknown as Record<string, string>).failTimeout = 'tex_title_fail';
    (DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>).failTimeout = { w: 180, h: 64 };
    const b = recorder();
    expect(() => drawDialogTitle(b.builder, P, 375, 800, 'failTimeout', '时间到', P.woodText)).not.toThrow();
    expect(b.calls.map((c) => c.kind)).toEqual(['text']); // 抛错被吞 ⇒ 缺图腿兜底
  });
});

describe('静态门 —— dialog-shell.ts 热路径零分配机械守（与既有守卫测试同族）', () => {
  it('源码（去注释后）不含 new / .map( / .filter(', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const raw = readFileSync(resolve(root, 'src', 'view', 'dialog-shell.ts'), 'utf8');
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/\bnew\s/);
    expect(code).not.toContain('.map(');
    expect(code).not.toContain('.filter(');
  });
});
