/**
 * `[2026-12-30 用户拍板 A]` 紧凑 3 槽道具栏 + 4 选 3 携带槽（Loadout）+ 装扮馆/详情双换装入口定向单测。
 */
import { describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  createRng,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  DEFAULT_POWERUP_LOADOUT,
  DESIGN_H,
  DESIGN_W,
  POWERUP_COMPACT_3_CARD_GAP,
  POWERUP_COMPACT_3_CARD_W,
  POWERUP_LOADOUT_SIZE,
  WALL_ROWS,
  benchPowerupOf,
  expandButtonLayout,
  normalizePowerupLoadout,
  powerupCardRects,
  swapPowerupSlot,
  swapSlotWithBench,
} from '../src/config/tuning.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync/crdt-merge.js';
import { META_SAVE_VERSION, defaultBeadsMeta, normalizeBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { createBeadsShell } from '../src/game/beads-shell.js';
import { hitPowerupCard } from '../src/game/beads-game/hit-test.js';
import { TutorialDirector } from '../src/systems/tutorial-director.js';
import { metaLayout } from '../src/view/meta-view.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPowerupBand } from '../src/view/play-page/draw-powerup-band.js';
import { resolvePowerupVfxDesignCoords } from '../src/view/powerup-vfx-coords.js';
import { createVfxEmitEvent, fillPowerupVfxEvent } from '../src/config/vfx-events.js';
import { simpleTestLevel } from './helpers.js';

function makeShell(metaKey: string, saveKey: string) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const storage = platform.createStorage();
  storage.set(saveKey, JSON.stringify({ ...defaultBeadsSave(), maxUnlockedLevel: 9 }));
  storage.set(metaKey, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8 }));
  const services: GameServices = {
    events: new EventBus(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('compact3-loadout'),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const shell = createBeadsShell({
    clock: () => 1_700_000_000_000,
    metaKey,
    hourglassSlotEnabled: true,
    powerupUpgradeEnabled: true,
    play: { saveKey, levels: [simpleTestLevel()], noBootAssembly: true },
  });
  shell.init(services);
  return { shell, storage };
}

describe('4 选 3 携带槽纯函数与持久化', () => {
  it('normalize / bench / swap / swapWithBench 全路径保持 3 件唯一', () => {
    expect(normalizePowerupLoadout(undefined)).toEqual([...DEFAULT_POWERUP_LOADOUT]);
    expect(normalizePowerupLoadout(['hourglass', 'hourglass', 'bad', 'trayRestore'])).toEqual([
      'hourglass',
      'trayRestore',
      'windowRestore',
    ]);
    expect(benchPowerupOf(['windowRestore', 'randomRestore', 'trayRestore'])).toBe('hourglass');
    expect(benchPowerupOf(['hourglass', 'randomRestore', 'trayRestore'])).toBe('windowRestore');

    // 对调已有槽
    expect(swapPowerupSlot(['windowRestore', 'randomRestore', 'trayRestore'], 0, 'trayRestore')).toEqual([
      'trayRestore',
      'randomRestore',
      'windowRestore',
    ]);
    // 替补换入
    expect(swapSlotWithBench(['windowRestore', 'randomRestore', 'trayRestore'], 2)).toEqual([
      'windowRestore',
      'randomRestore',
      'hourglass',
    ]);
  });

  it('BeadsMeta 不升版本号持久化 + CRDT LWW 合并', () => {
    expect(META_SAVE_VERSION).toBe(3);
    const oldRaw = { ...defaultBeadsMeta() } as Record<string, unknown>;
    delete oldRaw['activePowerupSlots'];
    const norm = normalizeBeadsMeta(oldRaw);
    expect(norm.meta.activePowerupSlots).toEqual([...DEFAULT_POWERUP_LOADOUT]);
    expect(norm.changed).toBe(true);

    const local = { ...defaultBeadsMeta(), activePowerupSlots: ['windowRestore', 'randomRestore', 'trayRestore'] as [any, any, any] };
    const remote = { ...defaultBeadsMeta(), activePowerupSlots: ['hourglass', 'randomRestore', 'trayRestore'] as [any, any, any] };
    expect(mergeBeadsMeta(local, remote, { localUpdatedAt: 100, remoteUpdatedAt: 200 }).activePowerupSlots).toEqual([
      'hourglass',
      'randomRestore',
      'trayRestore',
    ]);
    expect(mergeBeadsMeta(local, remote, { localUpdatedAt: 300, remoteUpdatedAt: 200 }).activePowerupSlots).toEqual([
      'windowRestore',
      'randomRestore',
      'trayRestore',
    ]);
  });
});

describe('紧凑 3 槽几何、渲染、VFX 起点与强引导安全门', () => {
  it('132×116 / gap 18 / startX 159 / 中槽对齐扩展按钮 / 左右下角各露 159px', () => {
    const rc = powerupCardRects(true);
    expect(rc).toHaveLength(POWERUP_LOADOUT_SIZE);
    expect(rc[0]!.w).toBe(POWERUP_COMPACT_3_CARD_W);
    expect(rc[1]!.x - (rc[0]!.x + rc[0]!.w)).toBe(POWERUP_COMPACT_3_CARD_GAP);
    expect(rc[0]!.x).toBe(159);
    expect(DESIGN_W - (rc[2]!.x + rc[2]!.w)).toBe(159);
    const exp = expandButtonLayout();
    expect(rc[1]!.x + rc[1]!.w / 2).toBe(exp.x + exp.w / 2);
  });

  it('沙漏装在槽 0 时：命中、VFX 起点、矢量兜底均动态跟随槽 0', () => {
    const slots = ['hourglass', 'windowRestore', 'trayRestore'] as const;
    const rc = powerupCardRects(true);
    expect(hitPowerupCard(rc[0]!.x + 40, rc[0]!.bottom + 40, true, slots)).toBe('hourglass');
    expect(hitPowerupCard(rc[2]!.x + 40, rc[2]!.bottom + 40, true, slots)).toBe('trayRestore');

    const { shell } = makeShell('test.compact3.vfx.meta', 'test.compact3.vfx.save');
    shell.play.setActivePowerupSlots(slots);
    const snap = shell.play.snapshot;
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, { powerupKind: 'hourglass', x: 0, y: 0, durationMs: 680 });
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.x).toBeCloseTo(rc[0]!.x + rc[0]!.w / 2, 4);

    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPowerupBand(b, snap, DEFAULT_PALETTE);
    const texts = b.end().commands.filter((c) => c.kind === 'text').map((c) => (c as { text?: string }).text);
    expect(texts).toContain('定格沙漏');
    void DEMO_BEAD_INKS;
  });

  it('沙漏未上阵时强引导屏蔽 scene4b_urgent_hourglass 防挖洞死锁', () => {
    const td = new TutorialDirector();
    const hostBase = {
      tutorialEnabled: true,
      levels: [{ id: 1 }],
      grid: { rows: 6, cols: 5, fillableTotal: 20, cell: () => ({ state: 'filled', colorIdx: 0, targetColorIdx: 0 }) },
      tray: { freeCount: 5, canExpand: false, capacity: 12, holdingCount: 0 },
      layout: { colCenterX: (c: number) => c * 32, rowCenterY: (r: number) => r * 32, cell: 30, pitch: 32 },
      timer: { remaining: 5 },
      mode: 'normal' as const,
      assist: 'off' as const,
      onboardDone: true,
      levelIndex: 1,
      level1ClearedBefore: true,
      hourglassInventoryCount: 2,
      hourglassSlotEnabled: true,
      powerupCastable: () => false,
      trayDrawRows: () => 1,
      readTutorialFlags: () => ({
        trayExpandFirstFreeUsed: true,
        tutorialTrayExpandDone: true,
        tutorialPowerupDone: true,
        tutorialHourglassDone: false,
      }),
      markTutorialFlag: () => {},
      completeOnboarding: () => {},
    };
    td.stepRun(1 / 60, { ...hostBase, activePowerupSlots: ['windowRestore', 'randomRestore', 'trayRestore'] } as never);
    expect(td.active).toBe(false);
    td.stepRun(1 / 60, { ...hostBase, activePowerupSlots: ['hourglass', 'randomRestore', 'trayRestore'] } as never);
    expect(td.scene).toBe('scene4b_urgent_hourglass');
  });
});

describe('装扮馆·道具页 与 关卡详情弹窗 双入口换装', () => {
  it('装扮馆·道具页支持替换上阵与对调；关卡详情页支持一键替补互换且同步至 play', () => {
    const { shell } = makeShell('test.compact3.ui.meta', 'test.compact3.ui.save');
    // 打开装扮馆 → 道具页
    const openSkinsBtn = metaLayout('none', WALL_ROWS).buttons.find((b) => b.id === 'open-skins')!;
    shell.tapMeta(openSkinsBtn.box.x + openSkinsBtn.box.w / 2, openSkinsBtn.box.y + openSkinsBtn.box.h / 2);
    const puTab = metaLayout('skins', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, undefined, 0, 16, 7, true)
      .buttons.find((b) => b.id === 'skins-tab-powerup')!;
    shell.tapMeta(puTab.box.x + puTab.box.w / 2, puTab.box.y + puTab.box.h / 2);
    expect(shell.overlay).toBe('skins');

    const skinsBtns = metaLayout('skins', WALL_ROWS, undefined, true, 'buy', 'powerup-upgrade', 0, undefined, false, undefined, 0, 16, 7, true).buttons;
    // 点第 4 行替补（hourglass）→ 点槽 1 完成替换
    const hgEquip = skinsBtns.find((b) => b.id === 'skin-powerup-equip' && b.slot === 3)!;
    const slot1 = skinsBtns.find((b) => b.id === 'skin-powerup-slot' && b.slot === 1)!;
    shell.tapMeta(hgEquip.box.x + hgEquip.box.w / 2, hgEquip.box.y + hgEquip.box.h / 2);
    shell.tapMeta(slot1.box.x + slot1.box.w / 2, slot1.box.y + slot1.box.h / 2);
    expect(shell.meta!.activePowerupSlots).toEqual(['windowRestore', 'hourglass', 'trayRestore']);
    expect(shell.play.activePowerupSlots).toEqual(['windowRestore', 'hourglass', 'trayRestore']);

    // 关装扮馆 → 进选关 → 开详情 → 点「配道具」直达装扮馆道具页完成替换 → 关闭自动返回详情页
    const closeBtn = skinsBtns.find((b) => b.id === 'close-skins')!;
    shell.tapMeta(closeBtn.box.x + closeBtn.box.w / 2, closeBtn.box.y + closeBtn.box.h / 2);
    const levelsBtn = metaLayout('none', WALL_ROWS).buttons.find((b) => b.id === 'open-levels')!;
    shell.tapMeta(levelsBtn.box.x + levelsBtn.box.w / 2, levelsBtn.box.y + levelsBtn.box.h / 2);
    const cell0 = metaLayout('levels', WALL_ROWS).buttons.find((b) => b.id === 'pick-level' && b.slot === 0)!;
    shell.tapMeta(cell0.box.x + cell0.box.w / 2, cell0.box.y + cell0.box.h / 2);
    expect(shell.overlay).toBe('level-detail');

    const detailBtns = metaLayout('level-detail', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0, undefined, false, undefined, 0, 16, 7, true, true).buttons;
    const openPuBtn = detailBtns.find((b) => b.id === 'detail-open-powerups')!;
    shell.tapMeta(openPuBtn.box.x + openPuBtn.box.w / 2, openPuBtn.box.y + openPuBtn.box.h / 2);
    expect(shell.overlay).toBe('skins');

    // 点第 2 行 randomRestore（替补）→ 点槽 0 完成替换
    const rrEquip = skinsBtns.find((b) => b.id === 'skin-powerup-equip' && b.slot === 1)!;
    const slot0 = skinsBtns.find((b) => b.id === 'skin-powerup-slot' && b.slot === 0)!;
    shell.tapMeta(rrEquip.box.x + rrEquip.box.w / 2, rrEquip.box.y + rrEquip.box.h / 2);
    shell.tapMeta(slot0.box.x + slot0.box.w / 2, slot0.box.y + slot0.box.h / 2);
    expect(shell.meta!.activePowerupSlots).toEqual(['randomRestore', 'hourglass', 'trayRestore']);
    expect(shell.play.activePowerupSlots).toEqual(['randomRestore', 'hourglass', 'trayRestore']);

    // 关闭装扮馆应自动返回原关卡详情页
    shell.tapMeta(closeBtn.box.x + closeBtn.box.w / 2, closeBtn.box.y + closeBtn.box.h / 2);
    expect(shell.overlay).toBe('level-detail');
  });
});
