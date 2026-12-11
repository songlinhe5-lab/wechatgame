/**
 * WXG-T-432 · S-3 好友榜面板**占位**判据（ADR-0035 §5.2 S-3 / 施工单 §4.1）。
 *
 * 直测 `systems/rank-panel.ts` 的状态机与收发边界；Provider 用框架的
 * `MockOpenDataProvider`（`send` 内**同步**回执 ⇒ 测试零 await、无计时）。
 * 协议面只锁「主域发了什么、收到什么」：`init` / `rank:query` / `render:visible`
 * 的条数与字段，以及失败码到面板状态的映射；好友明细**不进主域**（§3.1）。
 */
import { describe, expect, it, vi } from 'vitest';
import { MockOpenDataProvider, OPEN_DATA_VERSION } from '@wxgame/framework';
import type { HostToOpenData } from '@wxgame/framework';
import {
  RankPanel,
  RANK_QUERY_LIMIT,
  rankPanelLayout,
  rankStatusText,
  rankTheme,
} from '../src/systems/rank-panel.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';

/** 主题对象只造一次（深比较断言用；运行时主题不随面板变）。 */
const THEME = rankTheme(DEFAULT_PALETTE);

function makePanel(openSettings?: () => void): RankPanel {
  return new RankPanel(openSettings ? { theme: THEME, openSettings } : { theme: THEME });
}

function sentOf(mock: MockOpenDataProvider, type: HostToOpenData['type']): HostToOpenData[] {
  return mock.sent.filter((m) => m.type === type);
}

const centre = (r: { xMin: number; xMax: number; yMin: number; yMax: number }): [number, number] => [
  (r.xMin + r.xMax) / 2,
  (r.yMin + r.yMax) / 2,
];

describe('WXG-T-432 S-3 · RankPanel 状态机与 Provider 收发', () => {
  it('无 provider：打开落 unsupported、面板可见，且一条消息都不发', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const panel = makePanel();
    panel.attach(mock);
    panel.attach(null); // 宿主无 openData 能力（Node / web / 旧宿主）
    panel.open('settle-total', '');

    expect(panel.state).toBe('unsupported');
    expect(panel.visible).toBe(true);
    expect(panel.view().visible).toBe(true);
    expect(mock.sent).toEqual([]);
  });

  it('rows:3 ⇒ ready / count=3；render:visible + init + **恰一条** rank:query', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle-total', '');

    expect(panel.state).toBe('ready');
    expect(panel.count).toBe(3);
    expect(panel.view().state).toBe('ready');
    expect(mock.sent.map((m) => m.type)).toEqual(['render:visible', 'init', 'rank:query']);
    expect(mock.sent[0]).toEqual({ type: 'render:visible', visible: true });
    expect(mock.sent[1]).toEqual({
      type: 'init',
      version: OPEN_DATA_VERSION,
      theme: THEME,
      board: 'settle-total',
    });

    const queries = sentOf(mock, 'rank:query');
    expect(queries).toHaveLength(1);
    expect(queries[0]).toEqual({
      type: 'rank:query',
      board: 'settle-total',
      key: '',
      order: 'desc',
      limit: RANK_QUERY_LIMIT,
    });
    expect(RANK_QUERY_LIMIT).toBe(10);
    expect(rankStatusText('ready', 3)).toBe('共 3 位好友上榜');
  });

  it('rows:0 ⇒ empty（distinct 文案）', () => {
    const mock = new MockOpenDataProvider({ rows: 0 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle-total', '');

    expect(panel.state).toBe('empty');
    expect(panel.count).toBe(0);
    expect(rankStatusText('empty', 0)).toBe('还没有好友上榜，去邀请一位');
  });

  it('failCode: no-auth ⇒ no-auth；api-missing ⇒ fail（不同文案，同一协议码）', () => {
    for (const [code, state, text] of [
      ['no-auth', 'no-auth', '未授权，无法显示好友榜'],
      ['api-missing', 'fail', '好友榜暂时打不开，稍后再试'],
    ] as const) {
      const mock = new MockOpenDataProvider({ rows: 3, failCode: code });
      const panel = makePanel();
      panel.attach(mock);
      panel.open('settle-total', '');
      expect(panel.state).toBe(state);
      expect(sentOf(mock, 'rank:query')).toHaveLength(1);
      expect(rankStatusText(state, 0)).toBe(text);
    }
  });

  // `[WXG-T-1190 · TODO-MT-04]` 双 Tab「总榜 / 今日挑战」（Q4=A）。
  describe('daily 双 Tab', () => {
    const dailyPanel = (opts: { rows?: number } = {}) => {
      const mock = new MockOpenDataProvider({ rows: 3, ...opts });
      const panel = new RankPanel({
        theme: THEME,
        dailyDateKey: () => '2026-12-6',
      });
      panel.attach(mock);
      return { panel, mock };
    };

    it('布局：tabs 态 buttons = back/settings/close/tab-total/tab-daily，几何守约', () => {
      const layout = rankPanelLayout(true, true);
      expect(layout.buttons.map((b) => b.id)).toEqual([
        'back',
        'settings',
        'close',
        'tab-total',
        'tab-daily',
      ]);
      const tabA = layout.buttons[3]!.rect;
      const tabB = layout.buttons[4]!.rect;
      expect(tabA.xMax - tabA.xMin).toBe(240);
      expect(tabA.yMax - tabA.yMin).toBe(88); // 热区 ≥ TOUCH_MIN
      expect(tabB.xMin - tabA.xMax).toBe(29); // gap
      // 视觉 h=56 居中 cyDown=192 ⇒ 热区中线 = tabsY
      expect((tabA.yMin + tabA.yMax) / 2).toBeCloseTo(layout.tabsY, 6);
      // 叠放序（y 向上）：title > subtitle > status > back 钮顶缘（既有约束零破坏）
      expect(layout.titleY).toBeGreaterThan(layout.subtitleY);
      expect(layout.subtitleY).toBeGreaterThan(layout.statusY);
      expect(layout.statusY).toBeGreaterThan(layout.buttons[0]!.rect.yMax);
      // 缺省 hasTabs=false ⇒ 既有单榜布局逐字节不变
      const plain = rankPanelLayout(true);
      expect(plain.buttons.map((b) => b.id)).toEqual(['back', 'settings', 'close']);
    });

    it('open(settle-total) ⇒ tabs 激活；open(settle) ⇒ 无 tabs（本关榜不切日）', () => {
      const { panel } = dailyPanel();
      panel.open('settle-total', '');
      expect(panel.view().tabs).toBe(true);
      expect(panel.view().board).toBe('settle-total');
      panel.close();
      panel.open('settle', 'L1');
      expect(panel.view().tabs).toBe(false);
    });

    it('无 dailyDateKey 注入 ⇒ 恒无 tabs（后向兼容）', () => {
      const panel = makePanel();
      panel.open('settle-total', '');
      expect(panel.view().tabs).toBe(false);
    });

    it('tap(tab-daily) ⇒ 就地切榜：重发 init+rank:query（key=当日键），board=daily', () => {
      const { panel, mock } = dailyPanel();
      panel.open('settle-total', '');
      const before = mock.sent.length;
      panel.tap('tab-daily');
      expect(panel.view().board).toBe('daily');
      expect(panel.key).toBe('2026-12-6');
      // 就地切榜 ⇒ ⛔ `render:visible` 重发（不重播开合），只有 `init` + 子域 ready 回执后 `rank:query`。
      const after = mock.sent.slice(before);
      expect(after.map((m) => m.type)).toEqual(['init', 'rank:query']);
      const init = after[0] as { board: string };
      const query = after[1] as { board: string; key: string };
      expect(init.board).toBe('daily');
      expect(query.board).toBe('daily');
      expect(query.key).toBe('2026-12-6');
    });

    it('同 board+key 再点 ⇒ 零重发（幂等）', () => {
      const { panel, mock } = dailyPanel();
      panel.open('daily', '2026-12-6');
      const before = mock.sent.length;
      panel.tap('tab-daily');
      expect(mock.sent.length).toBe(before);
    });

    it('切回 tab-total ⇒ key 清空、board=settle-total', () => {
      const { panel } = dailyPanel();
      panel.open('daily', '2026-12-6');
      panel.tap('tab-total');
      expect(panel.view().board).toBe('settle-total');
      expect(panel.key).toBe('');
    });

    // [T-Fix-02] 未授权态切 Tab ⇒ 保持 no-auth、只换 board/key，⛔ 重发 init/rank:query。
    it('authDenied 切 Tab：no-auth 保持、board/key 更新、零 init/rank:query（Mock 宿主）', () => {
      const { panel, mock } = dailyPanel();
      panel.open('settle-total', '', true);
      expect(panel.state).toBe('no-auth');
      const before = mock.sent.length;
      panel.tap('tab-daily');
      expect(panel.state).toBe('no-auth');
      expect(panel.view().board).toBe('daily');
      expect(panel.key).toBe('2026-12-6');
      expect(mock.sent.slice(before).map((m) => m.type)).toEqual([]);
    });

    it('authDenied 切 Tab：画布宿主同样零发（⛔ 误落 ready 空画布）', () => {
      const sent: HostToOpenData[] = [];
      const canvasProvider = {
        sharedCanvas: { width: 10, height: 10 },
        send(message: HostToOpenData) {
          sent.push(message);
        },
        onMessage: () => () => {},
        destroy: () => {},
      };
      const panel = new RankPanel({
        theme: THEME,
        dailyDateKey: () => '2026-12-6',
      });
      panel.attach(canvasProvider);
      panel.open('settle-total', '', true);
      expect(panel.state).toBe('no-auth');
      const before = sent.length;
      panel.tap('tab-daily');
      expect(panel.state).toBe('no-auth');
      expect(panel.view().board).toBe('daily');
      expect(sent.slice(before)).toEqual([]);
    });

    it('daily 态 ✕/back 仍走 close（buttons 序不变 ⇒ 既有热区零漂移）', () => {
      const { panel, mock } = dailyPanel();
      panel.open('daily', '2026-12-6');
      panel.tap('close');
      expect(mock.sent[mock.sent.length - 1]).toEqual({ type: 'render:visible', visible: false });
    });
  });

  it('version:0 ⇒ incompatible，且**不发** rank:query（版本闸门在 query 之前）', () => {
    const mock = new MockOpenDataProvider({ version: 0 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle-total', '');

    expect(panel.state).toBe('incompatible');
    expect(sentOf(mock, 'rank:query')).toEqual([]);
    expect(mock.sent.map((m) => m.type)).toEqual(['render:visible', 'init']);
    expect(rankStatusText('incompatible', 0)).toBe('好友榜版本不匹配，请更新后再试');
  });

  it('close() ⇒ 末条 render:visible{false}；退场期满 visible=false', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle-total', '');
    panel.close();

    expect(mock.sent[mock.sent.length - 1]).toEqual({ type: 'render:visible', visible: false });
    expect(panel.visible).toBe(true); // 退场期仍绘制
    panel.update(200); // > PANEL_OUT_MS
    expect(panel.visible).toBe(false);
    expect(panel.view().visible).toBe(false);
    expect(panel.progress).toBe(0);
  });

  it('detach() 后回执不再改状态（退订生效）', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle-total', '');
    expect(panel.state).toBe('ready');

    panel.detach();
    mock.emit({ type: 'rank:error', board: 'settle-total', code: 'api-missing' });
    expect(panel.state).toBe('ready');
    expect(panel.count).toBe(3);
  });

  it('hitTest 命中「关闭 ✕」；授权宿主才有 settings 钮，钩子只调一次', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const plain = makePanel();
    plain.attach(mock);
    plain.open('settle-total', '');
    const closeBtn = rankPanelLayout(false).buttons.find((b) => b.id === 'close')!.rect;
    expect(plain.hitTest(...centre(closeBtn))).toBe('close');
    expect(plain.view().settings).toBe(false);

    const hook = vi.fn();
    const withSettings = makePanel(hook);
    const authMock = mock as MockOpenDataProvider & { requestAuth(): Promise<boolean> };
    authMock.requestAuth = async () => true;
    withSettings.attach(authMock);
    withSettings.open('settle-total', '');
    expect(withSettings.view().settings).toBe(true);
    const settings = rankPanelLayout(true).buttons[1]!;
    expect(settings.id).toBe('settings');
    expect(withSettings.hitTest(...centre(settings.rect))).toBe('settings');
    withSettings.tap('settings');
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it('画布宿主：open 不等 ready，直接发 query 并落 ready', () => {
    const sent: HostToOpenData[] = [];
    const canvasProvider = {
      sharedCanvas: { width: 10, height: 10 },
      send(message: HostToOpenData) {
        sent.push(message);
      },
      onMessage: () => () => {},
      destroy: () => {},
    };
    const panel = makePanel();
    panel.attach(canvasProvider);
    panel.open('settle-total', '');

    expect(panel.state).toBe('ready');
    expect(panel.view().canvas).toBe(true);
    expect(sent.map((m) => m.type)).toEqual([
      'render:visible',
      'render:resize',
      'init',
      'rank:query',
    ]);
  });

  it('授权拒绝：落 no-auth，且只发 render:visible', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle-total', '', true);

    expect(panel.state).toBe('no-auth');
    expect(mock.sent.map((m) => m.type)).toEqual(['render:visible']);
  });

  it('其它 board 的回执被忽略（board 不匹配 ⇒ state/count 不变）', () => {
    const mock = new MockOpenDataProvider({ rows: 3 });
    const panel = makePanel();
    panel.attach(mock);
    panel.open('settle', 'lvl-01');
    expect(panel.state).toBe('ready');
    expect(panel.count).toBe(3);
    expect(panel.board).toBe('settle');

    mock.emit({ type: 'rank:ready', board: 'settle-total', count: 9 });
    mock.emit({ type: 'rank:error', board: 'settle-total', code: 'no-auth' });
    expect(panel.state).toBe('ready');
    expect(panel.count).toBe(3);
    expect(panel.view().board).toBe('settle');
  });

  it('纵向序：标题 > 副标 > 状态行 > 关闭钮（y 向上；防整版上下颠倒）', () => {
    const layout = rankPanelLayout(true);
    expect(layout.titleY).toBeGreaterThan(layout.subtitleY);
    expect(layout.subtitleY).toBeGreaterThan(layout.statusY);
    expect(layout.statusY).toBeGreaterThan(layout.buttons[0]!.rect.yMax);
  });
});
