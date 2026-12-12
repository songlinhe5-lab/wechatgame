import { describe, expect, it } from 'vitest';
import {
  polygonVertices,
  RenderModelBuilder,
  type BlitCommand,
  type BlitFx,
  type PolygonCommand,
  type RenderModel,
  type UiSegment,
} from '../../src/core/render/render-model.js';

describe('RenderModelBuilder', () => {
  it('starts empty and records the design size', () => {
    const b = new RenderModelBuilder(750, 1334);
    const model = b.end();
    expect(model.designWidth).toBe(750);
    expect(model.designHeight).toBe(1334);
    expect(model.commands).toEqual([]);
  });

  it('emits rect/circle/line/text/polygon commands', () => {
    const b = new RenderModelBuilder(100, 100);
    b.begin('#000');
    b.rect(0, 0, 10, 10, { fill: '#fff', radius: 2 });
    b.circle(5, 5, 3, { fill: '#f00' });
    b.line(0, 0, 10, 10, '#0f0', 2);
    b.text(1, 2, 'hi', { align: 'center' });
    b.polygon([0, 0, 10, 0, 5, 10], { fill: '#00f' });
    const model = b.end();
    expect(model.background).toBe('#000');
    expect(model.commands.map((c) => c.kind)).toEqual([
      'rect',
      'circle',
      'line',
      'text',
      'polygon',
    ]);
  });

  it('omits the background when unset', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    expect('background' in b.end()).toBe(false);
  });

  it('begin() clears previous commands', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    expect(b.count).toBe(1);
    b.begin();
    expect(b.count).toBe(0);
    expect(b.end().commands).toEqual([]);
  });

  it('applies group alpha only while set (WXG-T-314)', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    // 静息（默认 alpha = 1）：零新字段 ⇒ 封箱基线零漂移。
    expect(b.end().commands[0]).toEqual({ kind: 'rect', x: 0, y: 0, w: 1, h: 1, fill: '#fff' });

    b.begin();
    b.setAlpha(0.5);
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    b.circle(1, 1, 1, { fill: '#000', alpha: 0.4 });
    b.line(0, 0, 1, 1, '#0f0');
    b.text(0, 0, 't');
    b.blit('tex', 0, 0, 1, 1, { alpha: 0.2 });
    b.resetAlpha();
    b.rect(0, 0, 2, 2, { fill: '#eee' });
    const cmds = b.end().commands;
    expect(cmds[0]).toMatchObject({ alpha: 0.5 });
    expect(cmds[1]).toMatchObject({ alpha: 0.2 }); // 命令自带 alpha 与之相乘
    expect(cmds[2]).toMatchObject({ alpha: 0.5 }); // line 无 alpha ⇒ 补组值
    expect(cmds[3]).toMatchObject({ alpha: 0.5 });
    expect(cmds[4]).toMatchObject({ alpha: 0.1 }); // 0.2 × 0.5
    expect('alpha' in cmds[5]!).toBe(false); // resetAlpha ⇒ 回归零字段

    // begin() 也复位：上一帧遗留的组透明度不得跨帧。
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    expect('alpha' in b.end().commands[0]!).toBe(false);
  });

  it('supports setBackground and resize', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.setBackground('#123456');
    b.resize(200, 300);
    const model = b.end();
    expect(model.background).toBe('#123456');
    expect(model.designWidth).toBe(200);
    expect(model.designHeight).toBe(300);
  });

  it('freezes the produced model and its command list', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.circle(0, 0, 1, { fill: '#fff' });
    const model = b.end();
    expect(Object.isFrozen(model)).toBe(true);
    expect(Object.isFrozen(model.commands)).toBe(true);
  });

  // F-9 / ADR-0024 §6-J2：本条在 arena 改造前只验 circle 标量 ⇒ 对 polygon 载荷无判别力。
  // 改造后它成为「否证零拷贝视图实现」的 discriminating 判据（DEC-2 选拷贝正是为了这条必绿）。
  it('J-2 returns a snapshot independent of later mutations (ADR-0024 §6-J2)', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.circle(0, 0, 1, { fill: '#fff' });
    b.polygon([0, 0, 10, 0, 5, 10], { fill: '#0f0' });
    const first = b.end();
    b.begin();
    b.circle(9, 9, 2, { fill: '#000' });
    b.polygon([1, 1, 2, 2, 3, 3], { fill: '#f00' }); // 同 arena 后续帧改写
    const second = b.end();

    expect(first.commands).toHaveLength(2);
    expect((first.commands[0] as { x: number }).x).toBe(0);
    // 红法（变异自证已实测，ADR-0024 §6「变异自证」条）：
    //  · 退回「按引用存 points」⇒ 本条读不回旧值（拿到最后一枚）；
    //  · 改 `end()` 交 `subarray` 零拷贝视图 ⇒ first 的顶点变成 [1,1,2,2,3,3]。
    expect(Array.from(polygonVertices(first, first.commands[1] as PolygonCommand)))
      .toEqual([0, 0, 10, 0, 5, 10]);
    expect(Array.from(polygonVertices(second, second.commands[1] as PolygonCommand)))
      .toEqual([1, 1, 2, 2, 3, 3]);
  });

  // ── WXG-T-211-A / ADR-0024：polygon 值语义（顶点 arena + 构建时拷贝）──────

  /** 4 枚三角形（含小数与负值 ⇒ 覆盖 `number[]` 的 Float64 语义面）。 */
  const J1_TRIS: readonly (readonly number[])[] = [
    [1, 2, 3, 4, 5, 6],
    [7, 8, 9, 10, 11, 12],
    [13, 14, 15, 16, 17, 18],
    [0.5, 0.25, -1.5, 2.5, 3.5, -0.125],
  ];

  /**
   * J-1 主锚判据：**故意复用同一块 scratch**（今天最危险的写法），逐枚入列前把入参
   * 抄进期望表，`end()` 后逐命令读回比对。实现退回「按引用 push」即整组全红
   * （每条命令都读到最后一枚的顶点）。
   */
  function j1Round(label: string, scratch: number[] | Float32Array): void {
    it(`J-1 ${label} scratch 被复用时逐命令仍是建令当刻的值（ADR-0024 §6-J1）`, () => {
      const b = new RenderModelBuilder(100, 100);
      const want: number[][] = [];
      b.begin();
      for (const tri of J1_TRIS) {
        for (let k = 0; k < 6; k += 1) scratch[k] = tri[k]!;
        // 关键：期望值在**下一次覆写之前**取，且取的是入参数组本身（不是命令）。
        want.push([scratch[0]!, scratch[1]!, scratch[2]!, scratch[3]!, scratch[4]!, scratch[5]!]);
        b.polygon(scratch, { fill: '#fff' });
      }
      const model = b.end();
      expect(model.commands).toHaveLength(J1_TRIS.length);
      model.commands.forEach((cmd, i) => {
        const poly = cmd as PolygonCommand;
        expect(poly.kind).toBe('polygon');
        // DEC-1：`points` 字段取消（不留兼容 getter ⇒ adapter 循环不逐命令分配视图）。
        expect('points' in poly).toBe(false);
        expect(Array.from(polygonVertices(model, poly)), `第 ${i} 枚串形`).toEqual(want[i]);
      });
    });
  }
  j1Round('number[]', [] as number[]);
  // Float32 → Float64 是无损方向（DEC-1 选 Float64 arena 的理由），故等值断言不需 ε。
  j1Round('Float32Array subarray', new Float32Array(8).subarray(0, 6));

  it('J-1b polygon3 标量入口与旧签名同载荷、且不读调用方数组', () => {
    const b = new RenderModelBuilder(100, 100);
    b.begin();
    b.polygon3(1, 2, 3, 4, 5, 6, { fill: '#0f0', alpha: 0.5 });
    b.polygon3(-0.5, 0.25, 1.5, -2.5, 3.5, 0.125, { fill: '#f00' });
    const model = b.end();
    const [a, c] = model.commands as [PolygonCommand, PolygonCommand];
    expect(a.count).toBe(3);
    expect(Array.from(polygonVertices(model, a))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(Array.from(polygonVertices(model, c))).toEqual([-0.5, 0.25, 1.5, -2.5, 3.5, 0.125]);
    expect(a.alpha).toBe(0.5);
  });

  it('J-4 arena 跨帧复用：writes 恒等 Σ count×2、水位线稳定后零扩容、空帧共享同一空表', () => {
    const b = new RenderModelBuilder(100, 100);
    const FRAMES = 200;
    const POLYS = 4096; // 满盘量级：32×32 格 × 4 枚/珠（tuning GRID_MAX_*）
    const scratch: number[] = [0, 0, 0, 0, 0, 0];

    const writes0 = b.vertexWrites;
    const reallocs0 = b.arenaReallocs;
    let reallocsAfterWarm = 0;
    let lastPolyModel: RenderModel | null = null;
    for (let f = 0; f < FRAMES; f += 1) {
      b.begin();
      for (let i = 0; i < POLYS; i += 1) {
        for (let k = 0; k < 6; k += 1) scratch[k] = (i + k) * 0.5;
        b.polygon(scratch, { fill: '#fff' });
      }
      lastPolyModel = b.end();
      if (f === 0) {
        // 暖帧后水位线必须已经稳定：ADR-0024 §6-J4 ①「水位线稳定后为 0」。
        // 注：字面 `arenaReallocs ≤ 1` 在「懒扩容 + 翻倍」下不可满足（首帧要 log2 次翻倍），
        //     且预分配一整帧会破「无 polygon 帧恒零分配」⇒ 判据写成**增量 0**（更强且不假绿）。
        reallocsAfterWarm = b.arenaReallocs;
        expect(reallocsAfterWarm - reallocs0, '首帧翻倍次数').toBeLessThanOrEqual(12);
      } else {
        expect(b.arenaReallocs, `第 ${f} 帧发生扩容 ⇒ arena 未被复用`).toBe(reallocsAfterWarm);
      }
    }

    // ② 口径锚：写入浮点数 === Σ count×2（逐命令独立可核）。
    expect(b.vertexWrites - writes0).toBe(FRAMES * POLYS * 6);
    const model = lastPolyModel!;
    let sum = 0;
    for (const cmd of model.commands) sum += (cmd as PolygonCommand).count * 2;
    expect(sum).toBe(POLYS * 6);
    expect(model.vertices.length).toBeGreaterThanOrEqual(sum);

    // ③ 无 polygon 帧：不分配、且与「上一空帧」同一引用（模块级 EMPTY_VERTS）。
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    const emptyA = b.end();
    expect(emptyA.vertices.length).toBe(0);
    const writes1 = b.vertexWrites;
    const reallocs1 = b.arenaReallocs;
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    const emptyB = b.end();
    expect(emptyB.vertices).toBe(emptyA.vertices); // 同一引用 ⇒ 恒零分配
    expect(b.vertexWrites).toBe(writes1); // 空帧不写顶点
    expect(b.arenaReallocs).toBe(reallocs1);
  });

  it('begin() 复位顶点游标但不丢容量（第二帧不再扩容）', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.polygon([0, 0, 1, 1, 2, 0], { fill: '#fff' });
    const cap0 = b.arenaCapacity;
    const reallocs0 = b.arenaReallocs;
    b.begin();
    b.polygon([0, 0, 1, 1, 2, 0], { fill: '#fff' });
    expect(b.arenaCapacity).toBe(cap0);
    expect(b.arenaReallocs).toBe(reallocs0);
    expect(b.vertexWrites).toBe(12);
  });

  it('passes through optional alpha on every primitive', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff', alpha: 0.5 });
    b.circle(0, 0, 1, { fill: '#fff', alpha: 0.25 });
    b.line(0, 0, 1, 1, '#fff', 1, 0.75);
    b.text(0, 0, 'x', { alpha: 0.1 });
    b.polygon([0, 0, 1, 1, 2, 0], { fill: '#fff', alpha: 0.9 });
    const model = b.end();
    expect(model.commands.map((c) => (c as { alpha?: number }).alpha)).toEqual([
      0.5, 0.25, 0.75, 0.1, 0.9,
    ]);
  });

  // ── WXG-T-256 / ADR-0030 S5′-4：**底图通道**（`back`）──────────────────────

  it('back 只落在显式声明的 rect/line 上；缺省不落键（seal / signature 零漂移）', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff', back: true });
    b.line(0, 0, 1, 1, '#fff', 1, undefined, true);
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    b.line(0, 0, 1, 1, '#fff', 1);
    const cmds = b.end().commands as unknown as ReadonlyArray<Record<string, unknown>>;
    expect([cmds[0]!.back, cmds[1]!.back]).toEqual([true, true]);
    expect('back' in cmds[2]!, '⛔ 不传就不落键（`JSON.stringify` 多一字节 = 封箱基准改漂）').toBe(false);
    expect('back' in cmds[3]!, 'line 同理').toBe(false);
  });

  // ── WXG-T-132 / ADR-0014：全局变换通道 ──────────────────────────────

  it('emits no transform field by default (identity frames stay byte-old)', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    const model = b.end();
    expect('transform' in model).toBe(false);
  });

  it('setTransform embeds scale + design-space anchor', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.setTransform(1.015, 5, 5);
    expect(b.end().transform).toEqual({ scale: 1.015, anchorX: 5, anchorY: 5 });
  });

  it('scale === 1 keeps the frame identity (no transform field)', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.setTransform(1, 3, 4);
    expect('transform' in b.end()).toBe(false);
  });

  it('begin() resets the transform to identity', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.setTransform(1.015, 5, 5);
    b.begin();
    expect('transform' in b.end()).toBe(false);
  });

  it('the produced transform object is frozen', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.setTransform(1.015, 5, 5);
    const t = b.end().transform!;
    expect(Object.isFrozen(t)).toBe(true);
  });
});

// 脏帧门控的内容指纹（WXG-T-248 / ADR-0030 §5.0.2）——App 侧「同则不重画」的
// 判据完全取决于下面这六条，逐条钉住契约与量化上限。
describe('RenderModelBuilder.signature', () => {
  /** 建一帧并取指纹（与 App._render 同序：begin → 填 → end → signature）。 */
  const sigOf = (b: RenderModelBuilder, fill: () => void): number => {
    b.begin();
    fill();
    b.end();
    return b.signature();
  };

  it('同内容逐帧重建 ⇒ 指纹相同（门控的前提）', () => {
    const b = new RenderModelBuilder(750, 1334);
    const fill = (): void => {
      b.setBackground('#123456');
      b.circle(10, 20, 5, { fill: '#fff', alpha: 0.5 });
      b.polygon3(0, 0, 4, 0, 0, 3, { fill: '#abc' });
    };
    const first = sigOf(b, fill);
    expect(sigOf(b, fill)).toBe(first);
    expect(sigOf(b, fill)).toBe(first);
  });

  it('几何 / 墨 / 背景 / 变换任一改变 ⇒ 指纹改变', () => {
    const b = new RenderModelBuilder(750, 1334);
    const base = sigOf(b, () => {
      b.rect(0, 0, 10, 10, { fill: '#fff' });
    });
    expect(sigOf(b, () => b.rect(1, 0, 10, 10, { fill: '#fff' }))).not.toBe(base);
    expect(sigOf(b, () => b.rect(0, 0, 10, 10, { fill: '#eee' }))).not.toBe(base);
    expect(sigOf(b, () => {
      b.setBackground('#000');
      b.rect(0, 0, 10, 10, { fill: '#fff' });
    })).not.toBe(base);
    expect(sigOf(b, () => {
      b.setTransform(1.02, 5, 5);
      b.rect(0, 0, 10, 10, { fill: '#fff' });
    })).not.toBe(base);
  });

  it('顶点改变但 offset/count 不变也算脏（arena 入哈希）', () => {
    const b = new RenderModelBuilder(100, 100);
    const a = sigOf(b, () => b.polygon([0, 0, 4, 0, 0, 3], { fill: '#fff' }));
    const c = sigOf(b, () => b.polygon([0, 0, 4, 0, 0, 9], { fill: '#fff' }));
    expect(c).not.toBe(a);
  });

  it('亚像素（< 1/64 设计px）变化按设计视为相同——分数间距不逐帧重画', () => {
    const b = new RenderModelBuilder(100, 100);
    const a = sigOf(b, () => b.rect(0, 0, 10, 10, { fill: '#fff' }));
    const c = sigOf(b, () => b.rect(0.01, 0, 10, 10, { fill: '#fff' }));
    expect(c).toBe(a);
    expect(sigOf(b, () => b.rect(0.2, 0, 10, 10, { fill: '#fff' }))).not.toBe(a);
  });

  it('命令数相同但逐值不同 ⇒ 不同（不因长度相等而漏判）', () => {
    const b = new RenderModelBuilder(100, 100);
    const a = sigOf(b, () => {
      b.rect(0, 0, 10, 10, { fill: '#fff' });
      b.rect(20, 0, 10, 10, { fill: '#000' });
    });
    const c = sigOf(b, () => {
      b.rect(0, 0, 10, 10, { fill: '#000' });
      b.rect(20, 0, 10, 10, { fill: '#fff' });
    });
    expect(c).not.toBe(a);
  });

  // `[WXG-T-250 / ADR-0030 §5.0.3]` 上限换档：`fx` 逐键入哈希 ⇒ blit 帧不再「恒判脏」。
  // 下面四条分别钉住：门控前提 / 错色漏画 / 数组载荷 / 有无 fx。
  it('blit 帧可判干净：同内容同指纹，fx（含数组载荷）变则脏', () => {
    const b = new RenderModelBuilder(100, 100);
    const sig = (fx?: Record<string, string | number | boolean | readonly number[]>): number =>
      sigOf(b, () => { b.blit('tex', 0, 0, 10, 10, fx === undefined ? {} : { fx }); });
    const base = sig({ base: '#fff' });
    expect(sig({ base: '#fff' })).toBe(base);
    expect(sig({ base: '#eee' })).not.toBe(base);
    expect(sig({ base: '#fff', matrix: [1, 2] })).not.toBe(sig({ base: '#fff', matrix: [1, 3] }));
    expect(sig()).not.toBe(base);
  });
});

// `[WXG-T-1115]` 底图通道平移：setBackPan 只在对局帧产出 backPan（菜单帧零分配、零字段）。
describe('RenderModelBuilder.setBackPan（WXG-T-1115）', () => {
  it('setBackPan → model.backPan；begin 复位 ⇒ 缺省帧不产字段', () => {
    const b = new RenderModelBuilder(100, 100);
    b.begin();
    expect(b.end().backPan).toBeUndefined();
    b.begin();
    b.setBackPan(3.5, -7);
    const m = b.end();
    expect(m.backPan).toEqual({ x: 3.5, y: -7 });
    b.begin();
    expect(b.end().backPan).toBeUndefined();
  });

  // `[WXG-T-1123]` 前置门（脏帧门控 / 建模跳过）只看 `signature()` 就决定「这帧能不能复用」。
  // 底图平移若不入指纹，纯平移帧会被判成「净」，于是珠子跟着相机走了、描边留在原地——
  // 半截冻屏。下面两条把 backPan 钉进指纹契约里（不含它 = 红）。
  it('只改 backPan（命令流逐字节相同）⇒ 指纹必须变', () => {
    const b = new RenderModelBuilder(100, 100);
    const sig = (x?: number, y?: number): number => {
      b.begin();
      b.rect(0, 0, 10, 10, { fill: '#fff', back: true });
      if (x !== undefined && y !== undefined) b.setBackPan(x, y);
      b.end();
      return b.signature();
    };
    const base = sig(0, 0);
    expect(sig(0, 0)).toBe(base);
    expect(sig(0.5, 0)).not.toBe(base);
    expect(sig(0, -3)).not.toBe(base);
    expect(sig(undefined, undefined)).not.toBe(base);
  });
});

// ── `[WXG-T-1258]` 单态 signature + 字符串/冻结 fx 哈希缓存 + blit 槽池 + endLive ──
describe('RenderModelBuilder WXG-T-1258（spec §6 场景 1：单态 signature 全命令覆盖与可变/冻结 fx 语义）', () => {
  /** 可调字段的全体 12 种 DrawCommand 帧（含 text.shadow、back、overTiles、fx）。 */
  interface All12Fields {
    shadowOffsetY: number;
    lineBack: boolean;
    overTiles: boolean;
    containerId: string;
    segment: UiSegment;
    fxBase: string;
  }
  const BASE12: All12Fields = {
    shadowOffsetY: 2,
    lineBack: true,
    overTiles: true,
    containerId: 'modal:pause',
    segment: 'hud',
    fxBase: '#123456',
  };

  /** 按字段集填充一帧（覆盖全部 12 种命令 kind）。 */
  const fillAll12 = (b: RenderModelBuilder, f: All12Fields, fx: Record<string, unknown>): void => {
    b.setBackground('#111111');
    b.rect(0, 0, 10, 10, { fill: '#fff', stroke: '#000', lineWidth: 2, radius: 3, alpha: 0.5, back: true });
    b.circle(5, 5, 2, { fill: '#f00', stroke: '#0f0', lineWidth: 1, alpha: 0.25 });
    b.line(0, 0, 10, 10, '#00f', 2, 0.75, f.lineBack);
    b.text(1, 2, 'hello', {
      fill: '#fff', font: '16px sans', align: 'center', baseline: 'middle', alpha: 0.9,
      shadow: { color: '#000', offsetX: 1, offsetY: f.shadowOffsetY, blur: 3 },
    });
    b.polygon([0, 0, 10, 0, 5, 10], { fill: '#00f', stroke: '#000', lineWidth: 1, alpha: 0.5, back: false, overTiles: f.overTiles });
    b.blit('tex:bead:facet', 3, 4, 30, 30, { alpha: 0.8, fx: fx as unknown as BlitFx });
    b.clip(0, 0, 50, 50);
    b.unclip();
    b.beginContainer(f.containerId);
    b.endContainer();
    b.beginSegment(f.segment);
    b.endSegment();
    b.polygon3(0, 0, 1, 0, 0, 1, { fill: '#abc' });
  };

  /** 与 App._render 新序同构：begin → 填 → signature（门控前移后不再依赖 end()）。 */
  const sigAll12 = (b: RenderModelBuilder, f: All12Fields, fx: Record<string, unknown>): number => {
    b.begin();
    fillAll12(b, f, fx);
    return b.signature();
  };

  it('全 12 种命令同内容逐帧重建 ⇒ 指纹严格相等（门控前提）', () => {
    const b = new RenderModelBuilder(100, 100);
    const fx: Record<string, unknown> = { base: BASE12.fxBase, matrix: [1, 2, 3], flag: true };
    const first = sigAll12(b, BASE12, fx);
    expect(sigAll12(b, BASE12, fx)).toBe(first);
    expect(sigAll12(b, BASE12, fx)).toBe(first);
  });

  it('任一已知字段变更（shadow.offsetY / line.back / overTiles / container.id / segment）⇒ 指纹必变', () => {
    const b = new RenderModelBuilder(100, 100);
    const fx: Record<string, unknown> = { base: BASE12.fxBase, matrix: [1, 2, 3], flag: true };
    const base = sigAll12(b, BASE12, fx);
    expect(sigAll12(b, { ...BASE12, shadowOffsetY: 3 }, fx)).not.toBe(base);
    expect(sigAll12(b, { ...BASE12, lineBack: false }, fx)).not.toBe(base);
    expect(sigAll12(b, { ...BASE12, overTiles: false }, fx)).not.toBe(base);
    expect(sigAll12(b, { ...BASE12, containerId: 'modal:settings' }, fx)).not.toBe(base);
    expect(sigAll12(b, { ...BASE12, segment: 'modal' }, fx)).not.toBe(base);
  });

  it('未冻结 fx 原地改字段 ⇒ 指纹必变（实时哈希防误缓存）；数组载荷逐元素敏感', () => {
    const b = new RenderModelBuilder(100, 100);
    const fx: Record<string, unknown> = { base: '#ffffff', matrix: [1, 2, 3] };
    const base = sigAll12(b, BASE12, fx);
    // 同一 fx 对象引用、原地改 base ⇒ 旧身份缓存口径会漏判，实时哈希必判脏（K-102 宁多画）。
    fx.base = '#654321';
    expect(sigAll12(b, BASE12, fx)).not.toBe(base);
    // 数组载荷元素变化同样敏感。
    const base2 = sigAll12(b, BASE12, fx);
    fx.matrix = [1, 2, 4];
    expect(sigAll12(b, BASE12, fx)).not.toBe(base2);
  });

  it('冻结 fx 按对象身份缓存：同袋同指纹，换冻结袋指纹必变', () => {
    const b = new RenderModelBuilder(100, 100);
    const frozenA = Object.freeze({ base: '#ffffff', matrix: [1, 2, 3] });
    const frozenB = Object.freeze({ base: '#ffffff', matrix: [1, 2, 4] });
    const base = sigAll12(b, BASE12, frozenA);
    // 同一冻结袋（缓存命中路径）⇒ 稳定。
    expect(sigAll12(b, BASE12, frozenA)).toBe(base);
    // 不同冻结袋 ⇒ 必脏。
    expect(sigAll12(b, BASE12, frozenB)).not.toBe(base);
  });

  it('字符串哈希缓存超上限（>1024 唯一串）不抛错、清空回填后指纹仍确定', () => {
    const b = new RenderModelBuilder(100, 100);
    const sigWith = (id: string): number => {
      b.begin();
      b.blit(id, 0, 0, 10, 10);
      return b.signature();
    };
    const probe = sigWith('tex:probe'); // 洪泛前
    for (let i = 0; i < 1200; i += 1) sigWith(`tex:${i}`); // 超过 1024 ⇒ 缓存至少清空一轮
    expect(sigWith('tex:probe')).toBe(probe); // 清空回填后内容确定 ⇒ 同指纹（无状态泄漏）
  });
});

describe('RenderModelBuilder WXG-T-1258（spec §6 场景 2：reuseCommands + endLive 稳态零扩容与跨帧零串味）', () => {
  it('两帧各 500 blit：帧间 blitPoolCapacity 零扩容，第 2 帧 alpha/fx 全 undefined（零串味）', () => {
    const b = new RenderModelBuilder(100, 100, { reuseCommands: true });
    b.begin();
    for (let i = 0; i < 500; i += 1) b.blit(`tex:${i % 8}`, i, 0, 10, 10, { alpha: 0.5, fx: { base: '#fff' } });
    const m1 = b.endLive();
    expect(m1.commands).toHaveLength(500);
    expect((m1.commands[0] as BlitCommand).alpha).toBe(0.5);
    const cap1 = b.blitPoolCapacity;
    expect(cap1).toBe(500);

    b.begin();
    for (let i = 0; i < 500; i += 1) b.blit(`tex:${i % 8}`, i, 0, 10, 10);
    const m2 = b.endLive();
    expect(b.blitPoolCapacity, '稳态零扩容（零新对象分配）').toBe(cap1);
    for (let i = 0; i < 500; i += 1) {
      const blit = m2.commands[i] as BlitCommand;
      expect(blit.kind).toBe('blit');
      expect(blit.textureId, `第 ${i} 条 textureId 正确覆写`).toBe(`tex:${i % 8}`);
      expect(blit.x, `第 ${i} 条坐标正确覆写`).toBe(i);
      expect(blit.alpha, `第 ${i} 条 alpha 跨帧清零`).toBeUndefined();
      expect(blit.fx, `第 ${i} 条 fx 跨帧清零`).toBeUndefined();
    }
    // JSON 口径：缺省字段不落序列化（undefined 不落 JSON ⇒ 封箱基线零漂移）。
    expect(JSON.stringify(m2.commands[0])).not.toContain('"alpha"');
    expect(JSON.stringify(m2.commands[0])).not.toContain('"fx"');
  });

  it('reuseCommands 帧指纹：同内容同指纹，alpha/fx/坐标任一变更判脏（槽池复用不破坏门控）', () => {
    const b = new RenderModelBuilder(100, 100, { reuseCommands: true });
    const sigOf = (alpha: number | undefined, base: string | undefined): number => {
      b.begin();
      b.blit('tex', 0, 0, 10, 10, alpha === undefined && base === undefined ? undefined : { alpha, fx: base === undefined ? undefined : { base } });
      return b.signature();
    };
    const clean = sigOf(0.5, '#fff');
    expect(sigOf(0.5, '#fff')).toBe(clean);
    expect(sigOf(0.6, '#fff')).not.toBe(clean);
    expect(sigOf(0.5, '#eee')).not.toBe(clean);
    expect(sigOf(undefined, undefined)).not.toBe(clean);
  });

  it('endLive 活视图契约：外壳复用、commands 直指内部数组、空帧共享空表、字段缺省 undefined', () => {
    const b = new RenderModelBuilder(320, 480);
    b.begin('#123456');
    b.setBackPan(5, 6);
    b.setTransform(1.5, 10, 20);
    b.polygon([0, 0, 4, 0, 0, 3], { fill: '#fff' });
    const live = b.endLive();
    expect(live.designWidth).toBe(320);
    expect(live.designHeight).toBe(480);
    expect(live.background).toBe('#123456');
    expect(live.transform).toEqual({ scale: 1.5, anchorX: 10, anchorY: 20 });
    expect(live.backPan).toEqual({ x: 5, y: 6 });
    expect(live.commands).toHaveLength(1);
    expect(Array.from(live.vertices)).toEqual([0, 0, 4, 0, 0, 3]);
    // commands 直指内部数组：同帧多次 endLive 同引用（零拷贝）。
    expect(b.endLive().commands).toBe(live.commands);
    expect(b.endLive().vertices).toBe(live.vertices);

    // 恒等变换 + 无 backPan 帧：字段缺省（外壳不产出小对象），内容照常可读。
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    const idle = b.endLive();
    expect(idle.transform).toBeUndefined();
    expect(idle.backPan).toBeUndefined();
    expect(idle.background).toBeUndefined();
    expect(idle.vertices.length).toBe(0);

    // 空顶点帧与 end() 共享同一 EMPTY_VERTS 引用（恒零分配）。
    b.begin();
    b.rect(0, 0, 1, 1, { fill: '#fff' });
    expect(b.end().vertices).toBe(b.endLive().vertices);
  });

  it('默认构造（无 options）end() 仍冻结独立快照（ADR-0024 J-2 逐字保留；复用模式不开启）', () => {
    const b = new RenderModelBuilder(10, 10);
    b.begin();
    b.blit('tex', 0, 0, 5, 5, { alpha: 0.5 });
    const first = b.end();
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.commands)).toBe(true);
    b.begin();
    b.blit('tex2', 1, 1, 6, 6);
    expect((first.commands[0] as BlitCommand).textureId).toBe('tex');
    expect((first.commands[0] as BlitCommand).alpha).toBe(0.5);
    // 默认不复用：新建命令对象（跨帧引用零共享）。
    expect(b.blitPoolCapacity).toBe(0);
  });
});

// ── `[T-Fix-02]` 反碰撞：可选字段存在位图（同值不同字段组合指纹严格不等）────
describe('RenderModelBuilder T-Fix-02（signature 可选字段存在位图，消字段互换碰撞）', () => {
  const b = new RenderModelBuilder(100, 100);
  const sig = (fill: () => void): number => {
    b.begin();
    fill();
    return b.signature();
  };

  it('rect：fill vs stroke 同值互换指纹必变', () => {
    expect(sig(() => b.rect(0, 0, 10, 10, { stroke: '#fff' })))
      .not.toBe(sig(() => b.rect(0, 0, 10, 10, { fill: '#fff' })));
  });

  it('rect：lineWidth / radius / alpha / back 同值（1）四种字段两两不等', () => {
    const lw = sig(() => b.rect(0, 0, 10, 10, { lineWidth: 1 }));
    const radius = sig(() => b.rect(0, 0, 10, 10, { radius: 1 }));
    const alpha = sig(() => b.rect(0, 0, 10, 10, { alpha: 1 }));
    const back = sig(() => b.rect(0, 0, 10, 10, { back: true }));
    expect(new Set([lw, radius, alpha, back]).size, '四种同值字段指纹两两互异').toBe(4);
  });

  it('circle：fill vs stroke 同值互换指纹必变', () => {
    expect(sig(() => b.circle(5, 5, 2, { stroke: '#f00' })))
      .not.toBe(sig(() => b.circle(5, 5, 2, { fill: '#f00' })));
  });

  it('line：alpha=1 vs back=true（旧实现同为量化 1 ⇒ 碰撞）指纹必变', () => {
    expect(sig(() => b.line(0, 0, 10, 10, '#0f0', 1, 1)))
      .not.toBe(sig(() => b.line(0, 0, 10, 10, '#0f0', 1, undefined, true)));
  });

  it('polygon：back=true vs overTiles=true（同为布尔 1 ⇒ 碰撞）指纹必变', () => {
    expect(sig(() => b.polygon3(0, 0, 4, 0, 0, 3, { back: true })))
      .not.toBe(sig(() => b.polygon3(0, 0, 4, 0, 0, 3, { overTiles: true })));
  });

  it('text：fill vs font 同值互换必变；shadow 有无与 shadow.blur 有无亦各自敏感', () => {
    expect(sig(() => b.text(1, 2, 'hi', { font: '#fff' })))
      .not.toBe(sig(() => b.text(1, 2, 'hi', { fill: '#fff' })));
    const noShadow = sig(() => b.text(1, 2, 'hi', { fill: '#fff' }));
    const withShadow = sig(() => b.text(1, 2, 'hi', { fill: '#fff', shadow: { color: '#000', offsetX: 1, offsetY: 2 } }));
    expect(withShadow).not.toBe(noShadow);
    expect(sig(() => b.text(1, 2, 'hi', { fill: '#fff', shadow: { color: '#000', offsetX: 1, offsetY: 2, blur: 0 } })))
      .not.toBe(withShadow);
  });

  it('blit：alpha vs fx 存在位图互异；缺省（双无）与单有必变', () => {
    const clean = sig(() => b.blit('tex', 0, 0, 10, 10));
    const withAlpha = sig(() => b.blit('tex', 0, 0, 10, 10, { alpha: 1 }));
    const withFx = sig(() => b.blit('tex', 0, 0, 10, 10, { fx: { base: '#fff' } }));
    expect(withAlpha).not.toBe(clean);
    expect(withFx).not.toBe(clean);
    // 同值不同字段（alpha 数字 1 vs fx 袋哈希）亦不等。
    expect(withAlpha).not.toBe(withFx);
  });
});
