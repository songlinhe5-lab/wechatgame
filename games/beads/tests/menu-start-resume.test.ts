import { describe, expect, it } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, NullAssetProvider, NullAudioBackend,
  RenderModelBuilder, Viewport, createRng,
  type EventMap, type GameServices, type RewardedAdProvider, type ShareOptions,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { isPlacementAdUsable } from '../src/config/ad-placements.js';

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

interface RigOpts {
  /** 真机空位形态：isMiniGame + 能力位声明齐但 `isPlacementEnabled` 恒 false（方案 A）。 */
  readonly emptyMiniGameAds?: boolean;
  readonly staminaCur?: number;
}

function rig(saveOverrides: Record<string, unknown> = {}, opts: RigOpts = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const shareCalls: ShareOptions[] = [];
  const rewardedAd: RewardedAdProvider = {
    load() {}, isReady() { return false; }, show() {},
    onRewarded() { return () => {}; }, onClose() { return () => {}; },
    onError() { return () => {}; }, destroy() {},
  };
  const services = {
    events: new EventBus<EventMap>(), input: new InputManager(),
    storage: platform.createStorage(),
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('start-resume-test'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: opts.emptyMiniGameAds ? { ...platform.info, isMiniGame: true } : platform.info,
    rewardedAd,
    share: (o?: ShareOptions) => { shareCalls.push(o ?? {}); },
    // 空位桩：位级守卫（isPlacementEnabled）全 false；其余方法不在被测路径上。
    ...(opts.emptyMiniGameAds
      ? { capabilities: { ads: { isPlacementEnabled: () => false } } }
      : {}),
  } as unknown as GameServices;
  services.storage.set(SAVE, JSON.stringify({
    ...defaultBeadsSave(), runs: 4, onboarded: true, ...saveOverrides,
  }));
  services.storage.set(META, JSON.stringify({
    ...defaultBeadsMeta(), staminaCur: opts.staminaCur ?? 8,
  }));
  let now = NOW;
  const shell = new BeadsShell({
    clock: () => now, initialScreen: 'menu', metaKey: META,
    play: { saveKey: SAVE, noBootAssembly: true },
  });
  shell.init(services);
  return { shell, storage: services.storage, services, shareCalls, setNow: (v: number) => { now = v; } };
}

describe('主钮目标关（WXG-T-1288 口径：解锁范围内第一个 0 星关）', () => {
  it('回放旧关把续玩位棘轮回已通关关 → startGame 仍进前沿 0 星关，而非打过的进度', () => {
    // 真实档：L0/L1 已通关（1/2 星）、L2 已解锁未打；玩家回放 L0 ⇒ 续玩位落回 0。
    const r = rig({
      maxUnlockedKey: KEYS[2],
      lastPlayedKey: KEYS[0],
      starsByUid: { [KEYS[0]]: 1, [KEYS[1]]: 2 },
    });
    expect(r.shell.startGame()).toBe(true);
    // 修复前：`lastPlayedIndex` = 0 ⇒ 重进已通关旧关；修复后：前沿 = 第一个 0 星关 index 2
    expect(r.shell.play.levelIndex).toBe(2);
  });

  it('通关 index 1 → 回主菜单 → startGame 进入新解锁前沿 index 2，而非重进已通关', () => {
    const r = rig({
      maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1],
      starsByUid: { [KEYS[0]]: 2 },
    });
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

  it('当前大关打通但下一章门票未达（差星）⇒ 主钮直开章末 boss（与续玩位无关）', () => {
    // 前 9 关全通关（≥1★）但 20★ < 24★ 门票门槛；续玩位被中间旧关占住（如回放后停在 L6）。
    const stars: Record<string, number> = {};
    const vals = [3, 3, 2, 2, 2, 2, 2, 2, 2];
    for (let i = 0; i < vals.length; i += 1) stars[KEYS[i]!] = vals[i]!;
    const r = rig({ maxUnlockedKey: KEYS[8], lastPlayedKey: KEYS[5], starsByUid: stars });
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.levelIndex, '应直开章末 boss index 8，而非续玩位 index 5').toBe(8);
  });

  it('当前大关打通且门票达成（27★ ≥ 24★）⇒ 仍按 ③ 推进到下一章章首（既有口径不回退）', () => {
    const stars: Record<string, number> = {};
    for (let i = 0; i < 9; i += 1) stars[KEYS[i]!] = 3;
    const r = rig({ maxUnlockedKey: KEYS[8], lastPlayedKey: KEYS[8], starsByUid: stars });
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.levelIndex).toBe(9);
  });
});

function metaView(shell: BeadsShell): Record<string, unknown> {
  return (shell as unknown as { _metaViewData(): Record<string, unknown> })._metaViewData();
}

describe('WXG-T-1268 · 方案 A 空位降级（真机裁定 A「无死入口」）', () => {
  const emptyAds = {
    platform: { isMiniGame: true },
    rewardedAdAvailable: true,
    capabilities: { ads: { isPlacementEnabled: () => false } },
  } as never;

  it('位级守卫单源：空位 / 显式无 API ⇒ false；未声明能力（Node/Web）与无宿主 ⇒ true', () => {
    const miniEmpty = { platform: { isMiniGame: true }, capabilities: { ads: { isPlacementEnabled: () => false } } };
    const miniConfigured = { platform: { isMiniGame: true }, capabilities: { ads: { isPlacementEnabled: () => true } } };
    const explicitNone = { rewardedAdAvailable: false };
    const nodeHost = { platform: { isMiniGame: false } };
    expect(isPlacementAdUsable(miniEmpty as never, 'x')).toBe(false);
    expect(isPlacementAdUsable(miniConfigured as never, 'x')).toBe(true);
    expect(isPlacementAdUsable(explicitNone as never, 'x')).toBe(false);
    expect(isPlacementAdUsable(nodeHost as never, 'x')).toBe(true);
    expect(isPlacementAdUsable(null, 'x')).toBe(true);
    expect(isPlacementAdUsable(emptyAds, 'x')).toBe(false); // rewardedAdAvailable=true 但位级空 ⇒ 仍 false
  });

  it('真机空位：0 心点「开始」弹体力不足弹窗（禁用加心钮投影），不拉假广告', () => {
    const r = rig({ maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1] }, { emptyMiniGameAds: true, staminaCur: 0 });
    expect(r.shell.startGame()).toBe(false);
    expect(r.shell.overlay, '0 心 + 空位 ⇒ 体力不足弹窗反馈，而非无声死点击').toBe('stamina-empty');
    expect(r.shell.play.levelIndex).toBe(1); // 未进关
    expect(metaView(r.shell).heartAdsLeft, '空位 ⇒ 投影 0').toBe(0);
    expect(metaView(r.shell).heartAdUsable, '空位 ⇒ 广告能力未开启').toBe(false);
    const texts = menuTexts(r.shell);
    expect(texts.some((t) => t.includes('今日视频领体力次数已用完'))).toBe(false);
    expect(texts.some((t) => t.includes('今日已领完'))).toBe(false);
    expect(texts).toContain('体力恢复中');
    expect(texts.some((t) => t.includes('距离下次恢复还剩'))).toBe(true);
  });

  it('真机空位：扩槽点击 = 首档限免直开 24 槽（true + 无异常），已配位宿主不弹体力窗直接拉广告腿', () => {
    const r = rig({}, { emptyMiniGameAds: true });
    expect(r.shell.play.requestTrayExpand()).toBe(true);
    expect(r.shell.play.tray.capacity).toBe(24);
    const r2 = rig({ maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1] }, { staminaCur: 0 });
    expect(r2.shell.startGame()).toBe(false);
    expect(r2.shell.overlay, 'Node/未声明能力宿主保演示语义（直接广播腿，无弹窗）').toBe('none');
  });
});


function menuTexts(shell: BeadsShell): string[] {
  const b = new RenderModelBuilder(750, 1334);
  shell.buildRenderModel(b);
  const model = b.end();
  return model.commands
    .filter((c) => c.kind === 'text')
    .map((c) => (c as Extract<typeof c, { kind: 'text' }>).text);
}

describe('首页心/豆实时刷新（体力恢复与钱包变化当帧可见）', () => {
  it('玩法期间壁钟推进 8 分钟 ⇒ 回首页首帧心数即由 1/8 变为 2/8（不依赖下一次 update）', () => {
    const r = rig({ maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1] }, { staminaCur: 2 });
    const { shell } = r;
    expect(shell.startGame()).toBe(true); // 扣 1 心 ⇒ 1/8
    expect(shell.meta!.stamina).toBe(1);
    r.setNow(NOW + 8 * 60 * 1000);
    advanceFrames(shell, 0.1);
    shell.showMenu();
    expect(menuTexts(shell)).toContain('2/8');
  });

  it('首页体力弹窗倒计时结束 ⇒ 弹窗心数当帧刷新', () => {
    const r = rig({ maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1] }, { emptyMiniGameAds: true, staminaCur: 0 });
    const { shell } = r;
    expect(shell.startGame()).toBe(false);
    expect(shell.overlay).toBe('stamina-empty');
    expect(menuTexts(shell)).toContain('♥ 0 / 8');
    r.setNow(NOW + 8 * 60 * 1000);
    advanceFrames(shell, 1 / 60);
    const after = menuTexts(shell);
    expect(after).toContain('♥ 1 / 8');
    expect(after).toContain('1/8');
  });

  it('钱包变化（发豆）⇒ 首页资源条豆数实时刷新', () => {
    const r = rig({ maxUnlockedKey: KEYS[1], lastPlayedKey: KEYS[1] });
    const { shell } = r;
    const meta = shell.meta!;
    const before = meta.coins;
    if (shell.startGame()) {
      meta.addCoins(50);
      shell.showMenu();
    }
    const after = menuTexts(shell);
    expect(after).toContain(String(before + 50));
  });
});
