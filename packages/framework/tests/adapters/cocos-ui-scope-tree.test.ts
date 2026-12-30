/**
 * UI-60 P1（可证部分）· 容器 × 段层树的**引擎无关**内核
 * （正本 = `docs/architecture/adr/ADR-0033-ui-container-layer-ordering.md` DEC-1…4 / DEC-9）。
 *
 * 为什么单独立一个内核：`bindings.ts` 的 cc 腿只能由设备证，而「层怎么排、什么时候建、
 * 越界怎么办」这四条规则可以在 Node 里逐条钉死 ⇒ cc 侧只剩工厂薄壳。
 *
 * 钉死的规则：
 *  ① **懒建**：`enter` 不等于建层，只有真落笔（读 `current`）才建 ⇒ 与 `lastScopeCount`
 *     同口径，⛔ 不得按预估虚报 draw call（DEC-3 / 用户 Q2）；
 *  ② **容器序 = 出现序**（栈自下而上），**段序 = `UI_SEGMENT_ORDER` 枚举序**（不是绘制先后）；
 *  ③ 段作用域挂在容器作用域**之下**（父子，不是平铺兄弟）；
 *  ④ 越界与不配对不崩、不误建层（未进容器就开段 ⇒ 忽略；空栈退出 ⇒ no-op）。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  UI_DEBUG_SCOPE_ID,
  UI_SCOPE_CHANNEL_ORDER,
  UI_SCOPE_TOP_MOST_SIBLING,
  UiScopeTree,
  type UiScopeTreeHooks,
} from '../../src/adapters/cocos/ui-scope-tree.js';
import type { CocosGraphicsLike, CocosLabelSource, CocosUiScopeLike } from '../../src/adapters/cocos/cocos-renderer.js';
import type { UiScopeChannels } from '../../src/adapters/cocos/ui-scope-tree.js';

interface Created {
  key: string;
  parent: string;
  sibling: number;
  clears: number;
  releases: number;
}

/** 记一笔所有被建出来的作用域；`parent` 用可读字符串而非节点对象，方便逐条断言拓扑。 */
function makeTree(extra: Partial<UiScopeTreeHooks> = {}) {
  const created: Created[] = [];
  const nodeKey = new Map<unknown, string>();
  const stats = { defaultClears: 0, defaultReleases: 0 };
  const defaultGraphics = { clear: () => { stats.defaultClears += 1; } } as unknown as CocosGraphicsLike;
  const defaultLabels = {
    acquire: () => { throw new Error('unused'); },
    releaseAll: () => { stats.defaultReleases += 1; },
  } as unknown as CocosLabelSource;
  const root = { name: 'root' };
  const defaultBlitParent = { name: 'blit-ui' };
  const defaultScope: CocosUiScopeLike = { graphics: defaultGraphics, labels: defaultLabels };

  const hooks: UiScopeTreeHooks = {
    root,
    defaultScope,
    defaultBlitParent,
    create: (key, parent, sibling): UiScopeChannels => {
      const rec: Created = { key, parent: nodeKey.get(parent) ?? String(parent), sibling, clears: 0, releases: 0 };
      created.push(rec);
      const handle = { name: key };
      nodeKey.set(handle, key);
      return {
        handle,
        blitParent: handle,
        group: handle,
        graphics: { clear: () => { rec.clears += 1; } } as unknown as CocosGraphicsLike,
        labels: { acquire: () => { throw new Error('unused'); }, releaseAll: () => { rec.releases += 1; } } as unknown as CocosLabelSource,
      };
    },
    ...extra,
  };
  const tree = new UiScopeTree(hooks);
  nodeKey.set(root, 'root');
  nodeKey.set(defaultBlitParent, 'blit-ui');
  return { tree, created, stats, defaultScope, defaultBlitParent };
}

describe('UI-60 P1 — 层树内核', () => {
  it('[WXG-T-1028] 容器四通道顺序：位图在矢量之前（否则木牌盖掉程序化关闭叉）', () => {
    expect(UI_SCOPE_CHANNEL_ORDER).toEqual(['blit', 'graphics', 'labels', 'segments']);
    expect(UI_SCOPE_CHANNEL_ORDER.indexOf('blit')).toBeLessThan(UI_SCOPE_CHANNEL_ORDER.indexOf('graphics'));
  });

  it('未发层级命令 ⇒ 当前层就是旧那两个提交体，一个节点也不建', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    expect(tree.current).toBe(tree.defaultScope);
    expect(tree.blitParent).toBeDefined();
    expect(created).toHaveLength(0);
  });

  it('懒建：只 enter 容器未落笔（不读 current）⇒ 不建层，与 lastScopeCount 同口径', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    tree.enterContainer('menu');
    tree.enterSegment('hud');
    tree.exitSegment();
    tree.exitContainer();
    expect(created).toHaveLength(0);
    expect(tree.current).toBe(tree.defaultScope);
  });

  it('落笔才建，且同帧重复读复用同一作用域（⛔ 每命令建节点）', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    tree.enterContainer('menu');
    const a = tree.current;
    const b = tree.current;
    expect(a).toBe(b);
    expect(created).toHaveLength(1);
    expect(created[0]!.key).toBe('menu');
  });

  it('容器序 = 出现序（栈自下而上），父节点都是 UI 根', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    tree.enterContainer('menu'); void tree.current; tree.exitContainer();
    tree.enterContainer('play'); void tree.current; tree.exitContainer();
    expect(created.map((c) => [c.key, c.parent, c.sibling])).toEqual([
      ['menu', 'root', 0],
      ['play', 'root', 1],
    ]);
  });

  it('段序 = UI_SEGMENT_ORDER 枚举序，不是绘制先后；且段挂在容器之下', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    tree.enterContainer('menu');
    tree.enterSegment('toast'); void tree.current; tree.exitSegment();
    tree.enterSegment('page'); void tree.current; tree.exitSegment();
    tree.enterSegment('modal'); void tree.current; tree.exitSegment();
    tree.exitContainer();
    const byKey = new Map(created.map((c) => [c.key, c]));
    expect(byKey.get('menu·modal')!.sibling).toBe(2);
    expect(byKey.get('menu·page')!.sibling).toBe(0);
    expect(byKey.get('menu·toast')!.sibling).toBe(3);
    // 三个段都挂在容器作用域下（父子），容器作用域自己是 root 的第 0 个子
    expect(byKey.get('menu·modal')!.parent).toBe('menu');
    expect(byKey.get('menu·page')!.parent).toBe('menu');
    expect(byKey.get('menu·toast')!.parent).toBe('menu');
    expect(byKey.get('menu')!.parent).toBe('root');
  });

  it('容器未开段 ⇒ 归本容器默认段（画在容器层自己，段层在它之上）', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    tree.enterContainer('menu');
    const containerScope = tree.current;      // 未标段
    tree.enterSegment('hud');
    const hudScope = tree.current;
    expect(containerScope).not.toBe(hudScope);
    expect(created.map((c) => [c.key, c.sibling])).toEqual([['menu', 0], ['menu·hud', 1]]);
  });

  it('帧首清层：每个已建作用域清一次图形、归还一次标签；栈回到默认层', () => {
    const { tree, created, stats } = makeTree();
    tree.beginFrame();
    tree.enterContainer('menu'); tree.enterSegment('modal'); void tree.current;
    expect(created).toHaveLength(2);
    tree.beginFrame();
    expect(created.every((c) => c.clears === 1 && c.releases === 1)).toBe(true);
    // 默认层也一起清（它就是旧那两个提交体）：本例跳过了两次 beginFrame ⇒ 2 次
    expect(stats.defaultClears).toBe(2);
    expect(stats.defaultReleases).toBe(2);
    expect(tree.current).toBe(tree.defaultScope);
    expect(created).toHaveLength(2);
  });

  it('越界与不配对：未进容器就开段 ⇒ 忽略不建层；空栈退出不抛', () => {
    const { tree, created } = makeTree();
    tree.beginFrame();
    tree.enterSegment('modal');
    expect(tree.current).toBe(tree.defaultScope);
    expect(created).toHaveLength(0);
    expect(() => { tree.exitSegment(); tree.exitContainer(); tree.exitSegment(); }).not.toThrow();
    expect(tree.current).toBe(tree.defaultScope);
  });

  it('位图腿归属随作用域切换（P1 的静态位图要挂进本层，不再压不住遮罩）', () => {
    const { tree, created, defaultBlitParent } = makeTree();
    tree.beginFrame();
    expect(tree.blitParent).toBe(defaultBlitParent);   // 未进层级 ⇒ 旧 BlitLayerUI
    tree.enterContainer('menu'); tree.enterSegment('modal');
    void tree.current;                                  // 落笔才建层
    const scoped = tree.blitParent;
    expect(created.some((c) => c.key === 'menu·modal' && c.parent === 'menu')).toBe(true);
    expect(scoped).not.toBe(defaultBlitParent);
    tree.exitSegment(); tree.exitContainer();
    expect(tree.blitParent).toBe(defaultBlitParent);    // 出层即回落
  });
});

/**
 * `[ADR-0033 §S1]` 恒置顶容器（调试层：性能覆层 + 安全区标定线必须永远看得见）。
 * 序仍由内核决定 —— 宿主只拿到一个哨兵值去 clamp 到末位，⛔ 不在宿主侧另算序。
 */
describe('UI-60 P1 — 恒置顶容器（topMost）', () => {
  it('建层时兄弟位取哨兵值，而不是出现序', () => {
    const { tree, created } = makeTree({ topMost: UI_DEBUG_SCOPE_ID });
    tree.beginFrame();
    tree.enterContainer('settings');
    void tree.current;                  // 落笔才建层
    tree.exitContainer();
    tree.enterContainer(UI_DEBUG_SCOPE_ID);
    void tree.current;
    expect(created.map((c) => [c.key, c.sibling])).toEqual([
      ['settings', 0],
      [UI_DEBUG_SCOPE_ID, UI_SCOPE_TOP_MOST_SIBLING],
    ]);
  });

  it('每次进入都压回末位（后来新建的容器会把它顶下去）；非置顶容器不触发', () => {
    const raised: string[] = [];
    const { tree } = makeTree({
      topMost: UI_DEBUG_SCOPE_ID,
      raise: (scope) => raised.push((scope.handle as { name: string }).name),
    });
    tree.beginFrame();
    tree.enterContainer('settings');
    void tree.current;
    tree.exitContainer();
    tree.enterContainer(UI_DEBUG_SCOPE_ID);
    expect(raised, '首次进入时层还没建 ⇒ 无 raise').toEqual([]);
    void tree.current;
    tree.exitContainer();
    tree.beginFrame();
    tree.enterContainer('settings');
    tree.enterContainer(UI_DEBUG_SCOPE_ID);
    expect(raised, '已建层后每次进入都重压').toEqual([UI_DEBUG_SCOPE_ID]);
  });
});

/**
 * `[ADR-0037]` 逐容器裁切子树：容器内 `builder.clip` 不再走全局 clipHost
 * （那会把位图腿挂到容器外），而是建一棵带模板矩形的子作用域 + 一个「裁切后置层」。
 */
describe('[ADR-0037] 逐容器裁切（clip 子树 + 后置层）', () => {
  /** 裁切子树记账（`parent` 读 group.name，与真实宿主的 Node.name 同形）。 */
  function clipRig() {
    const clips: { key: string; parent: string; rect: number[]; sets: number[] }[] = [];
    const rig = makeTree({
      createClip: (key, group, x, y, w, h) => {
        const rec = {
          key,
          parent: (group as { name?: string }).name ?? String(group),
          rect: [x, y, w, h],
          sets: [] as number[],
        };
        clips.push(rec);
        const handle = { name: key };
        return {
          handle,
          blitParent: handle,
          group: handle,
          graphics: { clear: () => undefined } as unknown as CocosGraphicsLike,
          labels: {
            acquire: () => { throw new Error('unused'); },
            releaseAll: () => undefined,
          } as unknown as CocosLabelSource,
          setRect: (nx: number, ny: number, nw: number, nh: number) => { rec.sets.push(nx, ny, nw, nh); },
        };
      },
    });
    return { ...rig, clips };
  }

  it('容器内 enterClip ⇒ 建 `容器·clip` 子树并切过去；exitClip ⇒ 切到同组的后置层', () => {
    const { tree, created, clips, defaultScope } = clipRig();
    tree.beginFrame();
    tree.enterContainer('settings');
    expect(tree.enterClip(10, 20, 300, 400), '容器内 = 逐容器裁切接管').toBe(true);
    expect(clips).toEqual([{ key: 'settings·clip', parent: 'settings', rect: [10, 20, 300, 400], sets: [] }]);
    const clipScope = tree.current;
    expect(clipScope).not.toBe(defaultScope);
    expect(tree.blitParent, '位图腿跟着进裁切子树').toBe((clipScope as { blitParent?: unknown }).blitParent);

    tree.exitClip();
    const post = tree.current;
    expect(post, 'unclip 后不再是裁切子树').not.toBe(clipScope);
    expect(created.some((c) => c.key === 'settings·post' && c.parent === 'settings')).toBe(true);
  });

  it('未进容器 / 宿主未实现 createClip ⇒ false（渲染器回落全局 clipHost）', () => {
    const { tree } = clipRig();
    tree.beginFrame();
    expect(tree.enterClip(0, 0, 10, 10)).toBe(false);

    const plain = makeTree();
    plain.tree.beginFrame();
    plain.tree.enterContainer('settings');
    expect(plain.tree.enterClip(0, 0, 10, 10)).toBe(false);
    expect(plain.tree.current, '不支持裁切的宿主行为不变 = 容器默认层').not.toBe(plain.tree.defaultScope);
  });

  it('同一容器一帧内重复裁切 ⇒ 第二次 false（warn 一次），不误建第二棵子树', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { tree, clips } = clipRig();
    tree.beginFrame();
    tree.enterContainer('settings');
    expect(tree.enterClip(0, 0, 10, 10)).toBe(true);
    expect(tree.enterClip(0, 0, 20, 20)).toBe(false);
    expect(clips).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('跨帧复用同一棵子树：只 setRect，不重建；后置层也只建一次', () => {
    const { tree, created, clips } = clipRig();
    tree.beginFrame();
    tree.enterContainer('settings');
    tree.enterClip(0, 0, 10, 10);
    tree.exitClip();
    tree.beginFrame();
    tree.enterContainer('settings');
    expect(tree.enterClip(5, 6, 70, 80)).toBe(true);
    expect(clips).toHaveLength(1);
    expect(clips[0]!.sets).toEqual([5, 6, 70, 80]);
    expect(created.filter((c) => c.key === 'settings·post')).toHaveLength(1);
  });
});

// ───────────────────────── WXG-T-1154 · P0-6：延迟首建容器的帧内单调序校验
// 旧「容器序 = 首现兄弟位」在**绘制序与首现序相反**时翻车：`panel` 先建（兄弟位 0），
// `flights` 直到有飞行帧才首建（兄弟位 1 ⇒ 永远压住弹窗）。修法 = `enterContainer`
// 帧内游标：重入的早建容器若序被逆转 ⇒ `raise` 压回后来者之上；正常按序帧零 `raise`。

describe('WXG-T-1154 P0-6 — 延迟首建容器不再恒压先建弹窗', () => {
  it('先建 panel 再首建 flights ⇒ 重入 panel 自动 raise，其后稳态帧零 raise', () => {
    const raised: string[] = [];
    const { tree } = makeTree({ raise: (scope) => { raised.push(String((scope.handle as { name: string }).name)); } });
    // 帧 1：只有 panel（无飞行 ⇒ flights 不存在）。
    tree.beginFrame();
    tree.enterContainer('panel');
    void tree.current;
    tree.exitContainer();
    // 帧 2：绘制序 flights → panel；flights 首建兄弟位更靠后 ⇒ 旧实现 panel 被压。
    tree.beginFrame();
    tree.enterContainer('flights');
    void tree.current;
    tree.exitContainer();
    tree.enterContainer('panel');
    void tree.current;
    tree.exitContainer();
    expect(raised, 'panel 重入被 raise 回 flights 之上').toEqual(['panel']);
    // 帧 3+：序已修正 ⇒ 同绘制序零额外引擎调用。
    for (let i = 0; i < 3; i++) {
      tree.beginFrame();
      tree.enterContainer('flights');
      void tree.current;
      tree.exitContainer();
      tree.enterContainer('panel');
      void tree.current;
      tree.exitContainer();
    }
    expect(raised, '稳态帧零 raise').toEqual(['panel']);
  });

  it('正常按序（首建即按绘制序）⇒ 全程零 raise；游标不干扰懒建', () => {
    const raised: string[] = [];
    const { tree, created } = makeTree({ raise: (scope) => { raised.push(String((scope.handle as { name: string }).name)); } });
    for (let i = 0; i < 4; i++) {
      tree.beginFrame();
      tree.enterContainer('grid');
      void tree.current;
      tree.exitContainer();
      tree.enterContainer('flights');
      void tree.current;
      tree.exitContainer();
      tree.enterContainer('panel');
      void tree.current;
      tree.exitContainer();
    }
    expect(raised).toHaveLength(0);
    expect(created.filter((c) => c.parent === 'root')).toHaveLength(3); // 每容器只建一次（跨帧复用）
  });

  it('未落笔（own 不存在）的容器不参与 raise；topMost 调试层行为不变', () => {
    const raised: string[] = [];
    const { tree } = makeTree({
      topMost: UI_DEBUG_SCOPE_ID,
      raise: (scope) => { raised.push(String((scope.handle as { name: string }).name)); },
    });
    tree.beginFrame();
    tree.enterContainer('panel'); // 只 enter 不落笔 ⇒ own null
    tree.exitContainer();
    tree.beginFrame();
    tree.enterContainer('flights');
    void tree.current;
    tree.exitContainer();
    tree.enterContainer('panel'); // own 仍 null ⇒ 无从 raise（建层时按最新兄弟位落位）
    void tree.current;
    tree.exitContainer();
    tree.enterContainer(UI_DEBUG_SCOPE_ID);
    void tree.current;
    tree.exitContainer();
    expect(raised, '调试层首建不 raise（建层即置顶）').toEqual([]);
    // 帧 3：再进调试层 ⇒ 既有 §S1 语义每次压回末位（与新游标互不干扰）。
    tree.beginFrame();
    tree.enterContainer(UI_DEBUG_SCOPE_ID);
    void tree.current;
    tree.exitContainer();
    expect(raised, '调试层每次进入都压回末位（既有语义不变）').toEqual([UI_DEBUG_SCOPE_ID]);
  });
});

describe('WXG-T-1487 — toast 曾被 raise 后再开新弹窗仍必须置顶于新弹窗之上', () => {
  function makePhysicalTree() {
    const children: string[] = [];
    const raised: string[] = [];
    const defaultGraphics = { clear: () => undefined } as unknown as CocosGraphicsLike;
    const defaultLabels = { acquire: () => { throw new Error('unused'); }, releaseAll: () => undefined } as unknown as CocosLabelSource;
    const tree = new UiScopeTree({
      root: { name: 'root' },
      defaultScope: { graphics: defaultGraphics, labels: defaultLabels },
      defaultBlitParent: { name: 'blit-ui' },
      create: (key, _parent, sibling): UiScopeChannels => {
        const idx = Math.max(0, Math.min(sibling, children.length));
        children.splice(idx, 0, key);
        const handle = { name: key };
        return {
          handle, blitParent: handle, group: handle,
          graphics: { clear: () => undefined } as unknown as CocosGraphicsLike,
          labels: { acquire: () => { throw new Error('unused'); }, releaseAll: () => undefined } as unknown as CocosLabelSource,
        };
      },
      raise: (scope) => {
        const key = String((scope.handle as { name: string }).name);
        raised.push(key);
        const i = children.indexOf(key);
        if (i >= 0) { children.splice(i, 1); children.push(key); }
      },
    });
    return { tree, children, raised };
  }

  it('toast 首建 → dialogA 顶起 toast → 再开新 dialogB → toast 必再次 raise 且稳态零 raise', () => {
    const { tree, children, raised } = makePhysicalTree();
    tree.beginFrame(); tree.enterContainer('toast'); void tree.current; tree.exitContainer();
    tree.beginFrame();
    tree.enterContainer('dialogA'); void tree.current; tree.exitContainer();
    tree.enterContainer('toast'); void tree.current; tree.exitContainer();
    expect(children[children.length - 1]).toBe('toast');
    expect(raised).toEqual(['toast']);

    tree.beginFrame();
    tree.enterContainer('dialogB'); void tree.current; tree.exitContainer();
    expect(children[children.length - 1]).toBe('dialogB');

    tree.beginFrame();
    tree.enterContainer('dialogB'); void tree.current; tree.exitContainer();
    tree.enterContainer('toast'); void tree.current; tree.exitContainer();
    expect(children[children.length - 1]).toBe('toast');
    expect(raised).toEqual(['toast', 'toast']);

    // 稳态帧：不再重复 raise
    tree.beginFrame();
    tree.enterContainer('dialogB'); void tree.current; tree.exitContainer();
    tree.enterContainer('toast'); void tree.current; tree.exitContainer();
    expect(raised).toEqual(['toast', 'toast']);
  });

  it('连续切换 dialogA → dialogB → dialogC 时 toast 每次均物理置顶', () => {
    const { tree, children } = makePhysicalTree();
    for (const dlg of ['dialogA', 'dialogB', 'dialogC']) {
      tree.beginFrame();
      tree.enterContainer(dlg); void tree.current; tree.exitContainer();
      tree.enterContainer('toast'); void tree.current; tree.exitContainer();
      expect(children[children.length - 1], `${dlg} 后 toast 必在末位`).toBe('toast');
    }
  });

  it('先 enter 未落笔的延迟容器，后于其他容器首次落笔时物理落在末位', () => {
    const { tree, children } = makePhysicalTree();
    tree.beginFrame();
    tree.enterContainer('panel'); tree.exitContainer();
    tree.beginFrame();
    tree.enterContainer('dialog'); void tree.current; tree.exitContainer();
    tree.enterContainer('panel'); void tree.current; tree.exitContainer();
    expect(children).toEqual(['dialog', 'panel']);
  });
});
