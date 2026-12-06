/**
 * Beads open-data subdomain entry (ADR-0035 §5.2 S-4).
 *
 * Runs inside WeChat's open data context: it receives host messages, reads
 * friends' total-score KV, and paints the list into `sharedCanvas`. The host
 * copies that canvas into a texture. There is **no** reverse channel, so this
 * module never posts messages back.
 */

import { isHostToOpenData, OPEN_DATA_VERSION, type OpenDataTheme } from './protocol.generated.js';
import {
  DAILY_KV_KEY,
  markSelf,
  parseDailyFriendRows,
  parseFriendRows,
  sortRows,
  topRows,
  TOTAL_KV_KEY,
  type FriendRow,
  type SelfInfo,
} from './rank-data.js';
import { renderRank, type Ctx2D } from './render.js';

interface RawImage {
  src: string;
  onload?: (() => void) | null;
  onerror?: (() => void) | null;
}

interface RawCanvas {
  width: number;
  height: number;
  getContext(type: '2d'): Ctx2D | null;
}

interface RawFriendItem {
  openid?: string;
  nickname?: string;
  avatarUrl?: string;
  KVDataList?: Array<{ key?: string; value?: string }>;
}

interface RawWx {
  onMessage(cb: (data: unknown) => void): void;
  getSharedCanvas?(): RawCanvas;
  getFriendCloudStorage?(opts: {
    keyList: string[];
    success?: (res: { data?: RawFriendItem[] }) => void;
    fail?: () => void;
  }): void;
  getUserInfo?(opts: {
    success?: (res: { userInfo?: { nickName?: string; avatarUrl?: string } }) => void;
    fail?: () => void;
  }): void;
  createImage?(): RawImage;
}

declare const wx: RawWx;

let theme: OpenDataTheme | null = null;
let width = 0;
let height = 0;
let dpr = 1;
let visible = false;
let loading = false;
let incompatible = false;
let limit = 10;
let currentBoard = 'settle-total';
let currentKey = '';
let requestSeq = 0;
let rows: FriendRow[] = [];
let self: SelfInfo | null = null;
let canvas: RawCanvas | null = null;
let ctx: Ctx2D | null = null;

const avatarCache = new Map<string, RawImage>();
const avatarFailed = new Set<string>();

function ensureCanvas(): RawCanvas | null {
  if (canvas) return canvas;
  canvas = wx.getSharedCanvas?.() ?? null;
  return canvas;
}

function applyResize(logicalWidth: number, logicalHeight: number, ratio: number): void {
  width = logicalWidth;
  height = logicalHeight;
  dpr = ratio;
  const target = ensureCanvas();
  if (target) {
    target.width = Math.max(1, Math.round(logicalWidth * ratio));
    target.height = Math.max(1, Math.round(logicalHeight * ratio));
  }
  ctx = target?.getContext('2d') ?? null;
  if (ctx) ctx.scale(ratio, ratio);
}

function render(): void {
  if (!visible || !theme || !ctx || width <= 0 || height <= 0) return;
  renderRank(ctx, {
    width,
    height,
    dpr,
    theme,
    rows,
    loading,
    incompatible,
    avatarOf: (row) => avatarCache.get(row.id) ?? null,
  });
}

function readSelf(): void {
  const api = wx.getUserInfo;
  if (typeof api !== 'function') return;
  api.call(wx, {
    success: (res) => {
      self = {
        nickname: res.userInfo?.nickName,
        avatarUrl: res.userInfo?.avatarUrl,
      };
      if (rows.length > 0) {
        rows = topRows(sortRows(markSelf(rows, self)), limit);
        render();
      }
    },
    fail: () => {
      self = null;
    },
  });
}

function preloadAvatars(): void {
  const create = wx.createImage;
  if (typeof create !== 'function') return;
  for (const row of rows) {
    if (!row.avatarUrl || avatarCache.has(row.id) || avatarFailed.has(row.id)) continue;
    try {
      const image = create.call(wx);
      image.onload = () => {
        avatarCache.set(row.id, image);
        render();
      };
      image.onerror = () => {
        avatarFailed.add(row.id);
      };
      image.src = row.avatarUrl;
    } catch {
      avatarFailed.add(row.id);
    }
  }
}

function fetchRows(): void {
  const api = wx.getFriendCloudStorage;
  if (typeof api !== 'function') {
    loading = false;
    rows = [];
    render();
    return;
  }
  const seq = (requestSeq += 1);
  const daily = currentBoard === 'daily';
  loading = true;
  render();
  try {
    api.call(wx, {
      keyList: [daily ? DAILY_KV_KEY : TOTAL_KV_KEY],
      success: (res) => {
        if (seq !== requestSeq) return;
        const parsed = daily ? parseDailyFriendRows(res, currentKey) : parseFriendRows(res);
        rows = topRows(sortRows(markSelf(parsed, self)), limit);
        loading = false;
        preloadAvatars();
        render();
      },
      fail: () => {
        if (seq !== requestSeq) return;
        rows = [];
        loading = false;
        render();
      },
    });
  } catch {
    if (seq === requestSeq) {
      rows = [];
      loading = false;
      render();
    }
  }
}

wx.onMessage((raw: unknown) => {
  if (!isHostToOpenData(raw)) return;
  switch (raw.type) {
    case 'init':
      theme = raw.theme;
      currentBoard = raw.board;
      incompatible = raw.version !== OPEN_DATA_VERSION;
      loading = !incompatible;
      render();
      break;
    case 'rank:query':
      limit = raw.limit;
      currentBoard = raw.board;
      currentKey = raw.key;
      if (!self) readSelf();
      fetchRows();
      break;
    case 'rank:refresh':
      fetchRows();
      break;
    case 'render:resize':
      applyResize(raw.width, raw.height, raw.dpr);
      render();
      break;
    case 'render:visible':
      visible = raw.visible;
      if (visible) render();
      break;
  }
});
