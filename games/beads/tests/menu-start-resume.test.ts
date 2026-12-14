import { describe, expect, it } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, NullAssetProvider, NullAudioBackend,
  Viewport, createRng,
  type EventMap, type GameServices, type RewardedAdProvider, type ShareOptions,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';

const SAVE = 'test.startresume.save';
const META = 'test.startresume.meta';
const NOW = 1796524800000;
const KEYS = levelIdentityKeys(LEVELS);

function advanceFrames(shell: BeadsShell, seconds: number, step = 1 / 60): void {
  const n = Math.max(1, Math.round(seconds / step));
  for (let i = 0; i < n; i += 1) shell.update(step);
}

/** 逐格 give→select→tap 拼满当前盘 ⇒ level-clear（同 zen-mode 手法）。 */
function fillBoard(game: BeadsGame): void {
  const grid = game.grid;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      if (!grid.isFillable(row, col)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(row, col));
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(game.selectTraySlot(slot)).toBe(true);
      expect(game.tapGridCell(row, col)).toBe(true);
    }
  }
}

function rig(saveOverrides: Record<string, unknown> = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const shareCalls: ShareOptions[] = [];
  const rewardedAd: RewardedAdProvider = {
    load() {}, isReady() { return false; }, show() {},
    onRewarded() { return () => {}; }, onClose() { return () => {}; },
    onError() { return () => {}; }, destroy() {},
  };
  const services: GameServices = {
    events: new EventBus<EventMap>(), input: new InputManager(),
    storage: platform.createStorage(),
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('start-resume-test'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(), platform: platform.info,
    rewardedAd,
    share: (o?: ShareOptions) => { shareCalls.push(o ?? {}); },
  };
  services.storage.set(SAVE, JSON.stringify({
    ...defaultBeadsSave(), runs: 4, onboarded: true, ...saveOverrides,
  }));
  services.storage.set(META, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8 }));
  const shell = new BeadsShell({
    clock: () => NOW, initialScreen: 'menu', metaKey: META,
    play: { saveKey: SAVE, noBootAssembly: true },
  });
  shell.init(services);
  return { shell, storage: services.storage, shareCalls };
}

describe('主钮续玩位（真机反馈 2026-12-14）：过关回菜单后「开始游戏」直推新解锁关', () => {
  it('通关 index 1 → 回主菜单 → startGame 进入续玩位 index 2，而非重进已通关', () => {
    const r = rig({ maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1] });
    const { shell } = r;
    expect(shell.startGame()).toBe(true);
    expect(shell.play.levelIndex).toBe(1);
    advanceFrames(shell, 1 / 60);
    fillBoard(shell.play);
    advanceFrames(shell, 0.2); // 结算链：星账 / 续玩位落档（`_persistProgress`）
    const save = JSON.parse(String(r.storage.get(SAVE))) as { lastPlayedKey: string };
    expect(save.lastPlayedKey).toBe(KEYS[2]); // 存档续玩位已推进（既有行为，此处锚定）
    shell.showMenu(); // 结算页「回主界面」同链路（menu-from-clear）
    shell.startGame();
    // 修复前：重进已通关（载入关 `_levelIndex` 停在 1）；修复后：直推续玩位 2
    expect(shell.play.levelIndex).toBe(2);
  });
});
