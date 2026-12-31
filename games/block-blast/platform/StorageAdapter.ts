import type { GameSaveState } from '../src/core/types.js';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const DEFAULT_SAVE_KEY = 'wxgame:block-blast:save:v1';

interface WxStorageApi {
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, data: unknown): void;
  removeStorageSync(key: string): void;
}

function resolveWxStorage(): WxStorageApi | null {
  const g = globalThis as { wx?: Partial<WxStorageApi> };
  if (
    g.wx &&
    typeof g.wx.getStorageSync === 'function' &&
    typeof g.wx.setStorageSync === 'function' &&
    typeof g.wx.removeStorageSync === 'function'
  ) {
    return g.wx as WxStorageApi;
  }
  return null;
}

/**
 * Thin WeChat Mini Game storage wrapper for instant kill-background resume.
 * Lives outside `src/` to keep gameplay core strictly platform-free.
 */
export class StorageAdapter {
  private readonly key: string;
  private readonly backend: StorageLike;

  constructor(key: string = DEFAULT_SAVE_KEY, backend?: StorageLike) {
    this.key = key;
    if (backend) {
      this.backend = backend;
      return;
    }
    const wxApi = resolveWxStorage();
    if (wxApi) {
      this.backend = {
        getItem(k: string): string | null {
          const raw = wxApi.getStorageSync(k);
          return typeof raw === 'string' && raw.length > 0 ? raw : null;
        },
        setItem(k: string, v: string): void {
          wxApi.setStorageSync(k, v);
        },
        removeItem(k: string): void {
          wxApi.removeStorageSync(k);
        },
      };
      return;
    }
    const memory = new Map<string, string>();
    this.backend = {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => {
        memory.set(k, v);
      },
      removeItem: (k) => {
        memory.delete(k);
      },
    };
  }

  save(state: GameSaveState): void {
    this.backend.setItem(this.key, JSON.stringify(state));
  }

  load(): GameSaveState | null {
    const raw = this.backend.getItem(this.key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as GameSaveState;
    } catch {
      return null;
    }
  }

  clear(): void {
    this.backend.removeItem(this.key);
  }
}
