/**
 * EP15-S4 · 结算回放入口 + 全屏回放页（WXG-T-989）。
 *
 * 判据（`gdd/bot-replay.md §8` / `ux/bot-replay-spec.md §3.1–§3.3`）：
 * - §8-4/7 入口显隐与「上一局」一致；无录像 / 非法 ⇒ 不可进、不崩；
 * - §8-9 播放 / 暂停 / 倍速 / 进度定位 / 播完结束条 / 退出返回；
 * - 结算面板回放钮 112×54 独立小钮（落内容框右下角）；
 * - 回放页命中域与几何同源（播放 96×96 / 倍速 112×88 / 进度 424×88 / 退出 88×88）。
 */

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { RenderModelBuilder, polygonVertices, type RenderModel } from '@wxgame/framework';
import { checkUiContainerOrder } from '@wxgame/framework';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import type { ReplayPlayer } from '../src/replay/player.js';
import type { BeadsLevelRaw } from '../src/config/levels.js';
import { LEVEL_TIME_MAX, DESIGN_W, DESIGN_H, MENU_TEXTURES, REPLAY_EXIT_RECT, REPLAY_PLAY_RECT, REPLAY_PROGRESS_HIT, REPLAY_SPEED_RECT, REPLAY_FX_SHIFT, REPLAY_SEEK_HINT_MS, SAFE_BOTTOM_H, TRAY_BAND, WALL_ROWS, replayChromeLayout } from '../src/config/tuning.js';
import { computeDialogLayout, DIALOG_BUTTON_ROW } from '../src/config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { clearPanelLayout, hitClearPanel, clearPanelLabel } from '../src/systems/clear-panel.js';
import { failPanelLayout } from '../src/systems/fail-panel.js';
import { sprintSettleLayout } from '../src/systems/sprint-settle.js';
import { finishPanelLayout, finishPanelLabel } from '../src/systems/finish-panel.js';
import { hitReplayPage } from '../src/systems/replay-transport.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { metaLayout } from '../src/view/meta-layout.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { renderReplayPage, type ReplayRenderSource } from '../src/view/replay-page.js';
import { createReplayViewModel, type ReplayViewModel } from '../src/replay/view-model.js';

const SINGLES_DIR = fileURLToPath(new URL('../design/levels/singles/', import.meta.url));
const STEP = 1 / 60;

function goldenLevel(): BeadsLevelRaw {
  const file = readdirSync(SINGLES_DIR).filter((f) => f.endsWith('.json')).sort()[0]!;
  return simpleTestLevel({ ...(JSON.parse(readFileSync(SINGLES_DIR + file, 'utf8')) as BeadsLevelRaw), time: LEVEL_TIME_MAX });
}

const centre = (r: { x: number; bottom: number; w: number; h: number }): { x: number; y: number } => ({
  x: r.x + r.w / 2,
  y: r.bottom + r.h / 2,
});

describe('EP15-S4 · 结算面板回放入口（§3.1）', () => {
  it('独立 112×54 小钮：有录像可点、无录像零响应；文案 = 回放', () => {
    const layout = clearPanelLayout({ lastLevel: false, showReplay: true });
    const replay = layout.buttons.find((b) => b.id === 'replay')!;
    expect(replay).toBeTruthy();
    expect(replay.rect.xMax - replay.rect.xMin).toBe(112);
    expect(replay.rect.yMax - replay.rect.yMin).toBe(54);
    expect(clearPanelLabel('replay', false)).toBe('回放');
    const hitX = (replay.rect.xMin + replay.rect.xMax) / 2;
    const hitY = (replay.rect.yMin + replay.rect.yMax) / 2;
    expect(hitClearPanel(hitX, hitY, { lastLevel: false, showReplay: true })).toBe('replay');
    expect(hitClearPanel(hitX, hitY, { lastLevel: false })).toBeNull(); // 无录像 ⇒ 不命中
  });
});

describe('EP15-S4 · 回放页命中域（§3.2）', () => {
  it('几何同源：播放 / 倍速 / 进度 / 退出；结束条只认双钮', () => {
    expect(hitReplayPage(centre(REPLAY_PLAY_RECT).x, centre(REPLAY_PLAY_RECT).y, false)).toBe('toggle');
    expect(hitReplayPage(centre(REPLAY_SPEED_RECT).x, centre(REPLAY_SPEED_RECT).y, false)).toBe('speed');
    expect(hitReplayPage(centre(REPLAY_PROGRESS_HIT).x, centre(REPLAY_PROGRESS_HIT).y, false)).toBe('seek');
    expect(hitReplayPage(centre(REPLAY_EXIT_RECT).x, centre(REPLAY_EXIT_RECT).y, false)).toBe('exit');
    expect(hitReplayPage(375, 900, false)).toBeNull(); // 棋盘区 = 零响应

    // `[WXG-T-1222]` 包 3 spec §3.2-7：结束条双钮热区 = 模版 short 钮行 hit（`[0]` 重播 / `[1]` 退出）。
    const endDlg = computeDialogLayout('short', 2, false);
    const endPrimary = endDlg.buttons[0]!.hit;
    const endSecondary = endDlg.buttons[1]!.hit;
    expect(hitReplayPage(endPrimary.x + endPrimary.w / 2, endPrimary.y + endPrimary.h / 2, true)).toBe('end-primary');
    expect(hitReplayPage(endSecondary.x + endSecondary.w / 2, endSecondary.y + endSecondary.h / 2, true)).toBe('end-secondary');
    expect(hitReplayPage(centre(REPLAY_PLAY_RECT).x, centre(REPLAY_PLAY_RECT).y, true)).toBeNull();
  });
});

/** `[WXG-T-1344]` 回放暂停面板同局暂停几何：按钮中心（resume / restart / go-menu）。 */
function pauseButtonCentre(id: 'resume' | 'restart' | 'go-menu'): { x: number; y: number } {
  const btn = pausePanelLayout('normal', false).buttons.find((b) => b.id === id);
  if (!btn) throw new Error(`暂停面板缺 ${id}`);
  return { x: (btn.rect.xMin + btn.rect.xMax) / 2, y: (btn.rect.yMin + btn.rect.yMax) / 2 };
}

/** `[WXG-T-1344]` 左上设置钮 → 模拟暂停面板 → 底右「退出」（淡出离页）。 */
function exitReplayViaPause(shell: BeadsShell): void {
  const gear = centre(REPLAY_EXIT_RECT);
  expect(shell.tapReplay(gear.x, gear.y), '设置钮拉起暂停面板').toBe(true);
  shell.update(0.25); // 200ms 面板入场走完
  const exit = pauseButtonCentre('go-menu');
  expect(shell.tapReplay(exit.x, exit.y), '暂停面板「退出」').toBe(true);
}

describe('EP15-S4 · 结算 → 回放 → 退出 全链（壳层）', () => {
  it('托管过关生成录像；回放页可暂停 / 倍速 / seek / 播完 / 退出回结算', () => {
    const level = goldenLevel();
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.replaypage' });
    const shell = new BeadsShell({
      clock: () => 0,
      metaKey: 'wxgame.beads.test.replaypage-meta',
      initialScreen: 'play',
      play: { levels: [level] },
    });
    shell.init(h.services);
    expect(shell.screen).toBe('play');

    shell.play.setAssist('bot');
    let guard = 0;
    while (shell.play.phase === 'playing' && guard++ < 100000) shell.update(STEP);
    expect(shell.play.phase).toBe('level-clear');
    shell.update(STEP); // 刷新快照 / 录制收尾

    const rec = shell.replayRecorder.lastRecording;
    expect(rec).not.toBeNull();
    expect(shell.play.snapshot.clearReplayAvailable).toBe(true);

    expect(shell.enterReplay('own-last')).toBe(true);
    expect(shell.screen).toBe('replay');

    // 渲染不崩且确有绘制指令。
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    expect(builder.end().commands.length).toBeGreaterThan(0);

    // 暂停 → 恢复。
    const play = centre(REPLAY_PLAY_RECT);
    expect(shell.replayViewModel.playing).toBe(true);
    expect(shell.tapReplay(play.x, play.y)).toBe(true);
    expect(shell.replayViewModel.playing).toBe(false);
    shell.tapReplay(play.x, play.y);
    expect(shell.replayViewModel.playing).toBe(true);

    // 倍速 1x → 2x。
    const speed = centre(REPLAY_SPEED_RECT);
    shell.tapReplay(speed.x, speed.y);
    expect(shell.replayViewModel.speed).toBe(2);

    // 进度定位到 50%（暂停态下 seek 生效，仍在回放页）。
    const progress = centre(REPLAY_PROGRESS_HIT);
    shell.tapReplay(progress.x, progress.y);
    expect(shell.replayViewModel.progress).toBeGreaterThan(0.4);
    expect(shell.replayViewModel.progress).toBeLessThan(0.6);
    expect(shell.screen).toBe('replay');

    // 定位到末尾 ⇒ 结束条 ⇒ 「退出」回结算（play 屏、相位不变）。
    shell.tapReplay(REPLAY_PROGRESS_HIT.x + REPLAY_PROGRESS_HIT.w, progress.y);
    expect(shell.replayViewModel.ended).toBe(true);
    // `[WXG-T-1222]` 包 3：退出钮热区 = 模版 short 钮行 `buttons[1].hit`（与命中同源）。
    const exitHit = computeDialogLayout('short', 2, false).buttons[1]!.hit;
    expect(shell.tapReplay(exitHit.x + exitHit.w / 2, exitHit.y + exitHit.h / 2)).toBe(true);
    // `[WXG-T-996]` 退出 = 150ms 淡出后才离页（ux §5）。
    expect(shell.screen).toBe('replay');
    shell.update(0.16);
    expect(shell.screen).toBe('play');
    expect(shell.play.phase).toBe('level-clear');
    expect(shell.play.snapshot.clearReplayAvailable).toBe(true);
  });
});

describe('EP15-S4 · 无录像不崩（§8-7）', () => {
  it('无「上一局」⇒ 进回放页返回 false，屏幕不动', () => {
    const level = goldenLevel();
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.replayempty' });
    const shell = new BeadsShell({
      clock: () => 0,
      metaKey: 'wxgame.beads.test.replayempty-meta',
      initialScreen: 'play',
      play: { levels: [level] },
    });
    shell.init(h.services);
    expect(shell.enterReplay('own-last')).toBe(false);
    expect(shell.screen).toBe('play');
    expect(shell.tapReplay(375, 100)).toBe(false);
  });
});

// ─────────────────────────────────────────── EP15-S4 尾账：§8-5 / §8-6 / §8-7 / §8-9

interface SandboxPeek {
  readonly game: BeadsGame;
  readonly services: { readonly storage: unknown };
}

/** 取当前回放页的影子实例（私有字段只读访问；⛔ 不写回）。 */
function sandboxOf(shell: BeadsShell): SandboxPeek | null {
  const player = (shell as unknown as { _replayPlayer: { _sandbox?: SandboxPeek | null } | null })._replayPlayer;
  return player?._sandbox ?? null;
}

/** 菜单起步夹具（演示入口腿）。 */
function menuRig(tag: string): { level: BeadsLevelRaw; h: ReturnType<typeof createBeadsHarness>; shell: BeadsShell } {
  const level = goldenLevel();
  const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: `wxgame.beads.test.${tag}` });
  const shell = new BeadsShell({
    clock: () => 0,
    metaKey: `wxgame.beads.test.${tag}-meta`,
    initialScreen: 'menu',
    play: { levels: [level] },
  });
  shell.init(h.services);
  return { level, h, shell };
}

function demoButtonOf(shell: BeadsShell): { x: number; y: number } {
  const btn = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons.find((b) => b.id === 'bot-demo');
  if (!btn) throw new Error('主菜单缺 bot-demo 入口');
  return { x: btn.box.x + btn.box.w / 2, y: btn.box.y + btn.box.h / 2 };
}

/** `[WXG-T-1343]` 弹窗内钮包围盒（选关 / 关卡详情）。 */
function metaBoxOf(shell: BeadsShell, overlay: 'levels' | 'level-detail', id: string, slot?: number): { x: number; y: number; w: number; h: number } {
  const btn = metaLayout(overlay, WALL_ROWS, shell.menuAnchors).buttons.find(
    (b) => b.id === id && (slot === undefined || b.slot === slot),
  );
  if (!btn) throw new Error(`${overlay} 缺 ${id}`);
  return btn.box;
}

/** `[WXG-T-1343]` 弹窗内钮中心（选关 / 关卡详情）。 */
function metaCenterOf(shell: BeadsShell, overlay: 'levels' | 'level-detail', id: string, slot?: number): { x: number; y: number } {
  const box = metaBoxOf(shell, overlay, id, slot);
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/** `[WXG-T-1343]` 看演示实链：主菜单「看演示」→ 选关（已开通格）→ 关卡详情「看演示」→ 回放页。 */
function enterDemoReplay(shell: BeadsShell, slot = 0): void {
  const demo = demoButtonOf(shell);
  expect(shell.tapMeta(demo.x, demo.y)).toBe(true);
  expect(shell.overlay).toBe('levels');
  const pick = metaCenterOf(shell, 'levels', 'pick-level', slot);
  expect(shell.tapMeta(pick.x, pick.y)).toBe(true);
  expect(shell.overlay).toBe('level-detail');
  const start = metaCenterOf(shell, 'level-detail', 'start-detail');
  expect(shell.tapMeta(start.x, start.y)).toBe(true);
  expect(shell.screen).toBe('replay');
}

describe('EP15-S4 · 演示/回放零副作用（§8-5 钱包 / 体力 / 发豆 spy）', () => {
  it('演示进入 + 播完：真实 meta 四腿零调用、金币/体力不变、影子用私有 storage', () => {
    const { h, shell } = menuRig('replayzero');
    const meta = shell.meta!;
    const spies = [
      vi.spyOn(meta, 'addCoins'),
      vi.spyOn(meta, 'addStamina'),
      vi.spyOn(meta, 'grantClearCoins'),
      vi.spyOn(meta, 'spendStamina'),
    ];
    const coins = meta.coins;
    const stamina = meta.stamina;
    enterDemoReplay(shell);

    const sandbox = sandboxOf(shell);
    expect(sandbox, '影子实例缺失').toBeTruthy();
    expect(sandbox!.game.replaySandboxActive).toBe(true);
    expect((sandbox!.game as unknown as { _onClearCoins?: unknown })._onClearCoins, '影子不得注入宿主发豆回调').toBeUndefined();
    expect(sandbox!.services.storage, '影子必须用私有存档，⛔ 触真实 storage').not.toBe(h.services.storage);

    // 播完全程（含终局那一步）。
    const player = (shell as unknown as { _replayPlayer: ReplayPlayer })._replayPlayer;
    let guard = 0;
    while (!player.ended && guard++ < 20000) player.tick(1000);
    expect(player.ended).toBe(true);

    for (const spy of spies) expect(spy, spy.getMockName()).not.toHaveBeenCalled();
    expect(meta.coins, '演示不得改真实钱包').toBe(coins);
    expect(meta.stamina, '演示不得扣/加真实体力').toBe(stamina);
  });
});

describe('EP15-S4 · 回放入口唯一性（§8-6 逐相位入口矩阵）', () => {
  it('视频回放钮只在 ClearPanel；失败 / 冲刺 / 通关面板零视频回放入口', () => {
    // ClearPanel：回放钮 = 显隐在**命中腿**裁（布局恒留位，`showReplay=false` ⇒ 不可点、不可见）。
    // 回放钮中心取布局实际矩形（不写死坐标：临时入口，位置随时可调）。
    const rp = clearPanelLayout({ lastLevel: false, showReplay: true }).buttons.find((b) => b.id === 'replay')!.rect;
    const rx = (rp.xMin + rp.xMax) / 2;
    const ry = (rp.yMin + rp.yMax) / 2;
    expect(hitClearPanel(rx, ry, { lastLevel: false, showReplay: true })).toBe('replay');
    expect(hitClearPanel(rx, ry, { lastLevel: false, showReplay: false })).toBeNull();
    expect(failPanelLayout(true).buttons.some((b) => String(b.id) === 'replay')).toBe(false);
    expect(failPanelLayout(false).buttons.some((b) => String(b.id) === 'replay')).toBe(false);
    expect(sprintSettleLayout().buttons.some((b) => String(b.id) === 'replay')).toBe(false);
    // FINISH 现为方案 A（「关闭」+「炫耀一下」），零视频回放入口。
    expect(finishPanelLabel('close')).toBe('关闭');
    expect(finishPanelLayout(3).buttons.some((b) => b.id === 'replay')).toBe(false);
  });

  it('play 相位点回放坐标：零动作（tapReplay 恒 false，相位 / 屏幕不变）', () => {
    const level = goldenLevel();
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.replayphase' });
    const shell = new BeadsShell({
      clock: () => 0,
      metaKey: 'wxgame.beads.test.replayphase-meta',
      initialScreen: 'play',
      play: { levels: [level] },
    });
    shell.init(h.services);
    expect(shell.screen).toBe('play');
    const phase = shell.play.phase;
    const play = centre(REPLAY_PLAY_RECT);
    expect(shell.tapReplay(play.x, play.y), 'play 相位回放页坐标不接任何动作').toBe(false);
    expect(shell.screen).toBe('play');
    expect(shell.play.phase).toBe(phase);
  });
});

describe('EP15-S4 · 回放页零玩法输入（§8-7 公开命令 spy）', () => {
  it('回放页点棋盘 / 托盘 / 道具位：影子公开命令调用数恒 0', () => {
    const level = goldenLevel();
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.replaycmd' });
    const shell = new BeadsShell({
      clock: () => 0,
      metaKey: 'wxgame.beads.test.replaycmd-meta',
      initialScreen: 'play',
      play: { levels: [level] },
    });
    shell.init(h.services);
    shell.play.setAssist('bot');
    let guard = 0;
    while (shell.play.phase === 'playing' && guard++ < 100000) shell.update(STEP);
    expect(shell.play.phase).toBe('level-clear');
    shell.update(STEP);
    expect(shell.enterReplay('own-last')).toBe(true);
    const sandbox = sandboxOf(shell);
    expect(sandbox).toBeTruthy();
    // 冻结注入后再打 spy（进入回放瞬间的 step=0 注入不计入本次断言）。
    (shell as unknown as { _replayPlayer: ReplayPlayer })._replayPlayer.pause();
    const game = sandbox!.game;
    const commandSpies = [
      vi.spyOn(game, 'selectBoardBead'),
      vi.spyOn(game, 'tapGridCell'),
      vi.spyOn(game, 'selectTraySlot'),
      vi.spyOn(game, 'retrieveSelectedGroup'),
      vi.spyOn(game, 'usePowerup'),
      vi.spyOn(game, 'expandTray'),
    ];
    // 棋盘区 / 托盘带 / 顶部 HUD / 屏底 —— 回放页里全是零响应坐标。
    for (const [x, y] of [[375, 900], [375, 600], [80, 180], [375, 1000], [660, 60]] as const) {
      shell.tapReplay(x, y);
      expect(shell.screen, `(${x},${y}) 不得离开回放页`).toBe('replay');
    }
    for (const spy of commandSpies) expect(spy, spy.getMockName()).not.toHaveBeenCalled();
  });
});

describe('EP15-S4 · 主菜单演示入口（§8-9 / WXG-T-1343 选关前置）', () => {
  it('「看演示」→ 选关 → 关卡详情（CTA「看演示」）→ 回放页（bot-demo）→ 退出回菜单；不扣心、不占「上一局」槽', () => {
    const { h, shell } = menuRig('replaydemo');
    const stamina = shell.meta!.stamina;
    let overlayEvents = 0;
    h.events.on('meta:overlay', () => {
      overlayEvents += 1;
    });
    // 菜单按钮文案 = 令牌值（渲染指令取证）。
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    const texts = builder.end().commands.filter((c) => c.kind === 'text').map((c) => String((c as { text?: string }).text ?? ''));
    expect(texts).toContain('看演示');

    // 第一跳：看演示 → 选关弹窗（未进回放、不扣心）。
    const demo = demoButtonOf(shell);
    expect(shell.tapMeta(demo.x, demo.y)).toBe(true);
    expect(shell.overlay).toBe('levels');
    expect(shell.screen).toBe('menu');
    expect(overlayEvents, '开选关发 1 条打开事件').toBe(1);
    expect(shell.meta!.stamina).toBe(stamina);
    // 未解锁格仍不可点。
    const locked = metaCenterOf(shell, 'levels', 'pick-level', 1);
    expect(shell.tapMeta(locked.x, locked.y)).toBe(false);
    expect(shell.overlay).toBe('levels');

    // 第二跳：点已开通关卡 → 关卡详情，CTA 文案 = 看演示（非「开始游戏」）。
    const pick = metaCenterOf(shell, 'levels', 'pick-level', 0);
    expect(shell.tapMeta(pick.x, pick.y)).toBe(true);
    expect(shell.overlay).toBe('level-detail');
    shell.update(0.25); // 弹窗入场补间走完（首帧 alpha=0 ⇒ 不画内容）
    const startBox = metaBoxOf(shell, 'level-detail', 'start-detail');
    const b2 = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b2.begin();
    shell.buildRenderModel(b2);
    const detailTexts = b2.end().commands
      .filter((c) => c.kind === 'text')
      .map((c) => c as unknown as { text?: string; x: number; y: number })
      .filter((t) => Math.abs(t.x - (startBox.x + startBox.w / 2)) < 4 && Math.abs(t.y - (startBox.y + startBox.h / 2)) < 8)
      .map((t) => String(t.text ?? ''));
    expect(detailTexts).toContain('看演示');
    expect(detailTexts).not.toContain('开始游戏');

    // 第三跳：详情「看演示」→ 回放页（bot-demo）。
    const start = metaCenterOf(shell, 'level-detail', 'start-detail');
    expect(shell.tapMeta(start.x, start.y)).toBe(true);
    expect(shell.screen).toBe('replay');
    expect(shell.replayViewModel.visible).toBe(true);
    expect(shell.replayViewModel.source).toBe('bot-demo');
    expect(shell.replayRecorder.lastRecording, '演示录像不得占用「上一局」槽').toBeNull();
    expect(shell.meta!.stamina, '演示入口不扣心').toBe(stamina);
    expect(overlayEvents, '开选关 + 开详情共 2 条打开事件，进回放不再发').toBe(2);

    exitReplayViaPause(shell);
    expect(shell.screen).toBe('replay'); // 淡出中
    shell.update(0.16); // 150ms 淡出结束
    expect(shell.screen).toBe('menu');
    expect(shell.overlay).toBe('none');
    expect(shell.meta!.stamina).toBe(stamina);
  });

  it('[WXG-T-1344] 详情「看演示」CTA 走通用对话框按钮方案（模版 extraButtons confirm 木面 + 通用 280×76 尺寸）', () => {
    const { shell } = menuRig('replaydemobtn');
    const demo = demoButtonOf(shell);
    expect(shell.tapMeta(demo.x, demo.y)).toBe(true);
    const pick = metaCenterOf(shell, 'levels', 'pick-level', 0);
    expect(shell.tapMeta(pick.x, pick.y)).toBe(true);
    shell.update(0.25); // 弹窗入场补间走完
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    const cmds = builder.end().commands as unknown as Array<{
      kind: string; text?: string; fill?: string; font?: string; stroke?: string; x?: number; y?: number; w?: number; h?: number;
    }>;
    const startBox = metaBoxOf(shell, 'level-detail', 'start-detail');
    const cta = cmds.find(
      (c) => c.kind === 'text' && c.text === '看演示'
        && Math.abs((c.x ?? 0) - (startBox.x + startBox.w / 2)) < 2
        && Math.abs((c.y ?? 0) - (startBox.y + startBox.h / 2)) < 3,
    );
    expect(cta, '「看演示」文案在场（居中于 start-detail 热区中心）').toBeDefined();
    expect(cta!.fill, '通用 confirm 钮字色').toBe(WOOD_CONTROL_INK.confirmText);
    expect(cta!.font, '通用底部钮字号（UI_FONT.label）').toBe(UI_FONT.label);
    // 通用单钮档 = 280×76（DIALOG_BUTTON_ROW.one.w × btnH），居中于 start-detail 热区中心。
    const bw = DIALOG_BUTTON_ROW.one.w;
    const bh = DIALOG_BUTTON_ROW.btnH;
    const bx = startBox.x + (startBox.w - bw) / 2;
    const by = startBox.y + (startBox.h - bh) / 2;
    const body = cmds.find(
      (c) => c.kind === 'rect' && c.stroke === WOOD_CONTROL_INK.confirmStroke
        && Math.abs((c.x ?? 0) - bx) < 0.5 && Math.abs((c.y ?? 0) - by) < 0.5 && c.w === bw && c.h === bh,
    );
    expect(body, '通用 confirm 木面钮主体 = 通用尺寸 280×76，与 start-detail 热区同心').toBeDefined();
  });

  it('所选关即演示关：选第 2 关 → 录像 context.levelIndex = 1', () => {
    const levels = [
      simpleTestLevel({ id: 1, name: '甲关' }),
      simpleTestLevel({ id: 2, name: '乙关' }),
    ];
    const h = createBeadsHarness({ noAssemble: true, levels, saveKey: 'wxgame.beads.test.replaypick2' });
    h.services.storage.set('wxgame.beads.test.replaypick2', JSON.stringify({
      ...defaultBeadsSave(),
      maxUnlockedKey: 'L00002',
    }));
    const shell = new BeadsShell({
      clock: () => 0,
      metaKey: 'wxgame.beads.test.replaypick2-meta',
      initialScreen: 'menu',
      play: { saveKey: 'wxgame.beads.test.replaypick2', levels },
    });
    shell.init(h.services);
    const demo = demoButtonOf(shell);
    expect(shell.tapMeta(demo.x, demo.y)).toBe(true);
    const pick = metaCenterOf(shell, 'levels', 'pick-level', 1);
    expect(shell.tapMeta(pick.x, pick.y)).toBe(true);
    expect(shell.overlay).toBe('level-detail');
    const start = metaCenterOf(shell, 'level-detail', 'start-detail');
    expect(shell.tapMeta(start.x, start.y)).toBe(true);
    expect(shell.screen).toBe('replay');
    expect(shell.replayViewModel.levelId).toBe('l2');
  });

  it('无可用演示（buildBotDemo ⇒ null）：留详情弹窗、零事件、不扣心', () => {
    const { h, shell } = menuRig('replaydemoempty');
    const demo = demoButtonOf(shell);
    expect(shell.tapMeta(demo.x, demo.y)).toBe(true);
    const pick = metaCenterOf(shell, 'levels', 'pick-level', 0);
    expect(shell.tapMeta(pick.x, pick.y)).toBe(true);
    expect(shell.overlay).toBe('level-detail');
    const stamina = shell.meta!.stamina;
    const events = h.emitted.length;
    let overlayEvents = 0;
    h.events.on('meta:overlay', () => {
      overlayEvents += 1;
    });
    vi.spyOn(shell, 'buildBotDemo').mockReturnValue(null);
    const start = metaCenterOf(shell, 'level-detail', 'start-detail');
    expect(shell.tapMeta(start.x, start.y)).toBe(false);
    expect(shell.screen).toBe('menu');
    expect(shell.overlay, '失败留详情弹窗（不空白）').toBe('level-detail');
    expect(shell.replayViewModel.visible).toBe(false);
    expect(h.emitted.length, '零新事件').toBe(events);
    expect(overlayEvents, '零 meta:overlay').toBe(0);
    expect(shell.meta!.stamina).toBe(stamina);
  });
});

describe('EP15-T996 · 回放页文案 / 图标 / 动效（C4/C5/C11/C12/C13/C15）', () => {
  const renderTexts = (shell: BeadsShell): Array<{ text: string; y: number; alpha?: number; font?: string }> => {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    return builder.end().commands
      .filter((c) => c.kind === 'text')
      .map((c) => c as unknown as { text: string; y: number; alpha?: number; font?: string });
  };
  const enterDemo = (shell: BeadsShell): void => {
    enterDemoReplay(shell);
    shell.update(0.25); // 200ms 入场完成
  };

  const renderModel = (shell: BeadsShell): RenderModel => {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    return builder.end();
  };
  /** ▶ 图标 = 全部顶点落在播放钮矩形内的 polygon（棋盘自身的多边形状不在此框内）。 */
  const hasPlayTriangle = (m: RenderModel): boolean => m.commands.some((c) => {
    if (c.kind !== 'polygon') return false;
    const v = polygonVertices(m, c);
    for (let i = 0; i < v.length; i += 2) {
      const x = v[i]!;
      const y = v[i + 1]!;
      if (x < REPLAY_PLAY_RECT.x || x > REPLAY_PLAY_RECT.x + REPLAY_PLAY_RECT.w) return false;
      if (y < REPLAY_PLAY_RECT.bottom || y > REPLAY_PLAY_RECT.bottom + REPLAY_PLAY_RECT.h) return false;
    }
    return true;
  });

  it('C4/C5/C11/C13：暖木复用退出钮、播放图标随状态、演示结束副文案、状态牌/时间 28', () => {
    const { level, shell } = menuRig('replaycopy');
    enterDemo(shell);
    const playing = renderTexts(shell);
    // `[WXG-T-1342]` 退出改为暖木圆钮 + 矢量箭头（旧「←退出」文字腿退役）。
    expect(playing.some((t) => t.text === '←退出'), '旧文字退出钮不得残留').toBe(false);
    const replayModel = renderModel(shell);
    expect(
      replayModel.commands.some((c) => c.kind === 'circle' && (c as { fill?: string }).fill === WOOD_CONTROL_INK.confirmBg),
      '缺图腿回退暖木圆底/胶囊',
    ).toBe(true);
    const status = playing.find((t) => t.text === '演示中');
    expect(status, '状态牌 = 演示中').toBeTruthy();
    expect(status!.font).toBe(UI_FONT.stat);
    expect(status!.y).toBe(replayChromeLayout().statusCy);
    expect(playing.some((t) => t.text === '回放中' || t.text === '机器人演示 · 回放中'), '旧状态牌文字退役').toBe(false);
    expect(playing.some((t) => t.text === '暂停' || t.text === '播放' || t.text === '重播'), 'C5 不得留文字腿').toBe(false);

    // 播放中 = ⏸（无 ▶）；暂停后 = ▶（播放钮框内的三角）。
    expect(hasPlayTriangle(renderModel(shell)), '播放中不应画 ▶').toBe(false);
    const play = centre(REPLAY_PLAY_RECT);
    expect(shell.tapReplay(play.x, play.y)).toBe(true);
    expect(hasPlayTriangle(renderModel(shell)), '暂停应画 ▶').toBe(true);

    // 播完：演示结束 + 完成关卡信息与关名。
    shell.tapReplay(REPLAY_PROGRESS_HIT.x + REPLAY_PROGRESS_HIT.w, centre(REPLAY_PROGRESS_HIT).y);
    const ended = renderTexts(shell);
    expect(ended.some((t) => t.text === '演示结束')).toBe(true);
    expect(ended.some((t) => t.text === `完成第 ${level.id} 关 · ${level.name}`), 'C11 副文案含关卡号 + 关名').toBe(true);
    expect(ended.some((t) => t.text === '再看一遍')).toBe(true);
  });

  it('C12：seek 提交后 250ms 内画「定位中…」，到期回时间标签', () => {
    const { shell } = menuRig('replayhint');
    enterDemo(shell);
    const play = centre(REPLAY_PLAY_RECT);
    shell.tapReplay(play.x, play.y); // 暂停，排除时间自走
    expect(shell.tapReplay(centre(REPLAY_PROGRESS_HIT).x, centre(REPLAY_PROGRESS_HIT).y)).toBe(true);
    expect(renderTexts(shell).some((t) => t.text === '定位中…')).toBe(true);
    shell.update(REPLAY_SEEK_HINT_MS / 1000 + 0.02);
    const after = renderTexts(shell);
    expect(after.some((t) => t.text === '定位中…'), '阈值到期后提示退场').toBe(false);
    expect(after.some((t) => /^\d{2}:\d{2} \/ \d{2}:\d{2}$/.test(t.text)), '回时间标签').toBe(true);
  });

  it('C15：入场淡入 + 12px 上移；退出 150ms 后才离页；reduceMotion 整段关停', () => {
    const { shell } = menuRig('replayfx');
    enterDemoReplay(shell);
    const baseInfoY = replayChromeLayout().levelInfoY;
    const t0 = renderTexts(shell).find((t) => t.text.startsWith('回放 · 第'));
    expect(t0?.alpha).toBe(0);
    expect(t0?.y).toBe(baseInfoY - REPLAY_FX_SHIFT);
    shell.update(0.1); // 200ms 的一半
    const t1 = renderTexts(shell).find((t) => t.text.startsWith('回放 · 第'));
    expect(t1?.alpha).toBeCloseTo(0.5, 5);
    shell.update(0.11);
    const t2 = renderTexts(shell).find((t) => t.text.startsWith('回放 · 第'));
    expect(t2?.alpha ?? 1).toBe(1);
    expect(t2?.y).toBe(baseInfoY);

    exitReplayViaPause(shell);
    expect(shell.screen).toBe('replay');
    shell.update(0.075);
    expect(shell.screen, '150ms 未到不离页').toBe('replay');
    shell.update(0.08);
    expect(shell.screen).toBe('menu');

    // reduceMotion：无位移 / 无淡入，退出同帧离页。
    const rm = menuRig('replayfxrm');
    rm.shell.play.applySettingsAction('toggle-reduce-motion');
    expect(rm.shell.play.reduceMotion).toBe(true);
    enterDemo(rm.shell);
    const r0 = renderTexts(rm.shell).find((t) => t.text.startsWith('回放 · 第'));
    expect(r0?.alpha ?? 1).toBe(1);
    expect(r0?.y).toBe(baseInfoY);
    exitReplayViaPause(rm.shell);
    expect(rm.shell.screen).toBe('menu');
  });
});

describe('EP15 · 冷启无残留（§8-14）', () => {
  it('会话 1 进回放页 → dispose → 同存档冷启新壳：无录像 / 无回放态 / 可正常开局', () => {
    const level = goldenLevel();
    const saveKey = 'wxgame.beads.test.replaycold';
    const h1 = createBeadsHarness({ noAssemble: true, levels: [level], saveKey });
    const s1 = new BeadsShell({
      clock: () => 0,
      metaKey: `${saveKey}-meta`,
      initialScreen: 'menu',
      play: { levels: [level] },
    });
    s1.init(h1.services);
    enterDemoReplay(s1);
    expect(s1.replayRecorder.lastRecording, '演示不落盘、不占上一局槽').toBeNull();
    s1.dispose();

    // 冷启 = 新进程 / 新壳，同一份宿主存档（生产首屏直进对局）。
    const h2 = createBeadsHarness({ noAssemble: true, levels: [level], saveKey });
    const s2 = new BeadsShell({
      clock: () => 0,
      metaKey: `${saveKey}-meta`,
      initialScreen: 'play',
      play: { levels: [level] },
    });
    s2.init(h2.services);
    expect(s2.screen).toBe('play');
    expect(s2.play.phase).toBe('playing');
    expect(s2.replayViewModel.visible, '冷启不得残留回放页').toBe(false);
    expect(s2.replayRecorder.lastRecording).toBeNull();
    expect(s2.replayRecorder.active).toBeNull();
    // 回放页坐标在冷启对局里零动作 / 不进回放。
    expect(s2.tapReplay(centre(REPLAY_PLAY_RECT).x, centre(REPLAY_PLAY_RECT).y)).toBe(false);
    expect(s2.screen).toBe('play');
    // 菜单仍可正常开局。
    s2.showMenu();
    const start = metaLayout('none', WALL_ROWS, s2.menuAnchors).buttons.find((b) => b.id === 'start');
    expect(start).toBeTruthy();
    expect(s2.tapMeta(start!.box.x + start!.box.w / 2, start!.box.y + start!.box.h / 2)).toBe(true);
    expect(s2.screen).toBe('play');
    expect(s2.play.phase).toBe('playing');
  });
});

// ─────────────────────────────────────────── WXG-T-1342 方案 A（全量暖木复用 / 动态布局 / 拖动 seek）

function renderModelOf(shell: BeadsShell): RenderModel {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  shell.buildRenderModel(builder);
  return builder.end();
}

function renderTextsOf(shell: BeadsShell): Array<{ text: string; x: number; y: number; font?: string; alpha?: number }> {
  return renderModelOf(shell).commands
    .filter((c) => c.kind === 'text')
    .map((c) => c as unknown as { text: string; x: number; y: number; font?: string; alpha?: number });
}

describe('WXG-T-1342 · 回放页全量暖木复用与动态布局', () => {
  it('无硬遮罩 / 无对局 chrome；暖木贴图键与镂空关标复用', () => {
    const { level, shell } = menuRig('replayreuse');
    enterDemoReplay(shell);
    shell.update(0.25);

    // 缺图腿：无整幅 REPLAY_COVER_TOP/BOTTOM 遮罩矩形；无 hudClock 容器；暖木回退色在场。
    const fallbackModel = renderModelOf(shell);
    const rects = fallbackModel.commands
      .filter((c) => c.kind === 'rect')
      .map((c) => c as unknown as { x: number; y: number; w: number; h: number; fill?: string });
    const covers = rects.filter((r) => r.x === 0 && r.w === DESIGN_W && (r.h === 260 || r.h === DESIGN_H - 1100));
    expect(covers, '硬遮罩覆盖矩形必须移除').toHaveLength(0);
    const containers = fallbackModel.commands
      .filter((c) => c.kind === 'container')
      .map((c) => (c as unknown as { id: string }).id);
    expect(containers, 'drawHud 的 hudClock 容器不得出现').not.toContain('hudClock');
    expect(
      fallbackModel.commands.some((c) => c.kind === 'circle' && (c as unknown as { fill?: string }).fill === WOOD_CONTROL_INK.confirmBg)
      || rects.some((r) => r.fill === WOOD_CONTROL_INK.confirmBg),
      '缺图回退暖木底色在场',
    ).toBe(true);
    const texts = renderTextsOf(shell);
    const title = texts.find((t) => t.text.startsWith('回放 · 第'));
    expect(title, '镂空关标在场').toBeTruthy();
    expect(title!.text, '大关归属关标格式：回放 · 第X-X关 大关名 小关名').toContain('回放 · 第');
    expect(level.id).toBeGreaterThan(0);
    expect(texts.some((t) => t.text === '演示中')).toBe(true);
    expect(texts.some((t) => t.text === '托管中'), '对局 HUD 托管徽标不得绘制').toBe(false);
    expect(texts.some((t) => /^\d{2}:\d{2}$/.test(t.text)), '对局倒计时文字不得绘制').toBe(false);

    // 位图腿：复用 btnCircle / hudTimerWood，且不画道具带 / 展开钮。
    setMenuBitmapResolver((id) =>
      id === MENU_TEXTURES.btnCircle
      || id === MENU_TEXTURES.hudTimerWood
      || id === MENU_TEXTURES.powerupCard9s
      || id === MENU_TEXTURES.btnConfirm9s);
    try {
      const bitmapModel = renderModelOf(shell);
      const blitIds = bitmapModel.commands
        .filter((c) => c.kind === 'blit')
        .map((c) => (c as unknown as { textureId: string }).textureId);
      expect(blitIds).toContain(MENU_TEXTURES.btnCircle);
      expect(blitIds).toContain(MENU_TEXTURES.hudTimerWood);
      expect(blitIds, '道具卡不在回放页').not.toContain(MENU_TEXTURES.powerupCard9s);
      expect(blitIds, '展开钮不在回放页').not.toContain(MENU_TEXTURES.btnConfirm9s);
    } finally {
      setMenuBitmapResolver(undefined);
    }
  });

  it('长屏/安全区动态布局与命中同源', () => {
    const base = replayChromeLayout();
    const m = { hudDy: 120, safeTop: 44, capsuleBottom: 160, safeBottom: 96 };
    const dyn = replayChromeLayout(m);
    expect(dyn.exitRect.bottom).toBeGreaterThan(base.exitRect.bottom);
    expect(dyn.statusCy).toBeGreaterThan(base.statusCy);
    expect(dyn.levelInfoY).toBeGreaterThan(base.levelInfoY);
    expect(dyn.playRect.bottom).toBeGreaterThan(base.playRect.bottom);
    // 底缘避开安全区、顶缘不压托盘带，时间文字恒在安全区之上。
    expect(dyn.playRect.bottom).toBeGreaterThanOrEqual(SAFE_BOTTOM_H);
    expect(dyn.playRect.bottom).toBeGreaterThanOrEqual(m.safeBottom);
    expect(dyn.playRect.bottom + dyn.playRect.h).toBeLessThanOrEqual(TRAY_BAND.yMin);
    expect(dyn.speedRect.bottom + dyn.speedRect.h).toBeLessThanOrEqual(TRAY_BAND.yMin);
    expect(dyn.progressHit.bottom + dyn.progressHit.h).toBeLessThanOrEqual(TRAY_BAND.yMin);
    expect(dyn.timeLabelY - 14).toBeGreaterThanOrEqual(m.safeBottom);
    expect(replayChromeLayout({ hudDy: 0, safeTop: 0, capsuleBottom: 0, safeBottom: 0 })).toEqual(base);

    // 同源命中：动态布局按钮中心命中；基准旧退出坐标不再误命中。
    expect(hitReplayPage(centre(dyn.exitRect).x, centre(dyn.exitRect).y, false, dyn)).toBe('exit');
    expect(hitReplayPage(centre(dyn.playRect).x, centre(dyn.playRect).y, false, dyn)).toBe('toggle');
    expect(hitReplayPage(centre(dyn.progressHit).x, centre(dyn.progressHit).y, false, dyn)).toBe('seek');
    expect(hitReplayPage(centre(dyn.speedRect).x, centre(dyn.speedRect).y, false, dyn)).toBe('speed');
    expect(hitReplayPage(centre(base.exitRect).x, centre(base.exitRect).y, false, dyn)).toBeNull();
  });

  it('进度条圆形滑块随 progress 渲染且钳位 [0,1]；空快照安全降级', () => {
    const level = goldenLevel();
    const base = replayChromeLayout();
    const trackCy = base.progressTrack.bottom + base.progressTrack.h / 2;
    const renderWith = (over: Partial<ReplayViewModel>): RenderModel => {
      const model: ReplayViewModel = { ...createReplayViewModel(), visible: true, source: 'own-last', ...over };
      const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      builder.begin();
      renderReplayPage({ snapshot: null, currentLevel: level, model }, DEFAULT_PALETTE, builder);
      return builder.end();
    };
    const knobXOf = (m: RenderModel): number | undefined => {
      const circles = m.commands
        .filter((c) => c.kind === 'circle')
        .map((c) => c as unknown as { x: number; y: number; r: number });
      return circles.find((c) =>
        Math.abs(c.y - trackCy) < 0.01 && c.x >= base.progressTrack.x - 0.01 && c.x <= base.progressTrack.x + base.progressTrack.w + 0.01,
      )?.x;
    };

    const over = renderWith({ progress: 1.5, atMs: 0, durationMs: 0, speed: 1, playing: false });
    expect(knobXOf(over)).toBeCloseTo(base.progressTrack.x + base.progressTrack.w, 5);
    const under = renderWith({ progress: -0.5, atMs: 0, durationMs: 0, speed: 1, playing: false });
    expect(knobXOf(under)).toBeCloseTo(base.progressTrack.x, 5);
    const mid = renderWith({ progress: 0.5, atMs: 0, durationMs: 0, speed: 1, playing: false });
    expect(knobXOf(mid)).toBeCloseTo(base.progressTrack.x + base.progressTrack.w * 0.5, 5);

    const texts = over.commands
      .filter((c) => c.kind === 'text')
      .map((c) => (c as unknown as { text: string }).text);
    expect(texts, '空快照时间显示 00:00 / 00:00').toContain('00:00 / 00:00');
    expect(texts).toContain(`回放 · 第 ${level.id} 关`);
    // NaN 也安全降级为 0 刻度（不抛错、不产生 NaN 文本）。
    const nan = renderWith({ progress: Number.NaN, atMs: Number.NaN, durationMs: Number.NaN, speed: 1, playing: false });
    expect(knobXOf(nan)).toBeCloseTo(base.progressTrack.x, 5);
    expect(nan.commands.some((c) => c.kind === 'text' && String((c as unknown as { text: string }).text).includes('NaN'))).toBe(false);
  });

  it('拖动 seek（justDown → isDown 移动 → justUp）与淡出吞输入', () => {
    const level = goldenLevel();
    const h = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'wxgame.beads.test.replaydrag' });
    const shell = new BeadsShell({
      clock: () => 0,
      metaKey: 'wxgame.beads.test.replaydrag-meta',
      initialScreen: 'play',
      play: { levels: [level] },
    });
    shell.init(h.services);
    shell.play.setAssist('bot');
    let guard = 0;
    while (shell.play.phase === 'playing' && guard++ < 100000) shell.update(STEP);
    shell.update(STEP);
    expect(shell.enterReplay('own-last')).toBe(true);
    const play = centre(REPLAY_PLAY_RECT);
    expect(shell.tapReplay(play.x, play.y)).toBe(true); // 暂停，排除时钟自走
    expect(shell.replayViewModel.playing).toBe(false);

    const screenOf = (designX: number, designY: number): { x: number; y: number } => {
      const s = { x: 0, y: 0 };
      h.services.viewport.designToScreen(s, designX, designY);
      return s;
    };
    const press = (phase: 'down' | 'move' | 'up', designX: number, designY: number): void => {
      const s = screenOf(designX, designY);
      h.input.beginFrame();
      h.input.push({ id: 1, x: s.x, y: s.y, phase, time: 0 });
      shell.update(STEP);
      h.input.endFrame(STEP);
    };

    const hit = replayChromeLayout().progressHit;
    const y = hit.bottom + hit.h / 2;
    press('down', hit.x + hit.w * 0.25, y);
    expect(shell.replayViewModel.progress).toBeGreaterThan(0.2);
    expect(shell.replayViewModel.progress).toBeLessThan(0.3);

    press('move', hit.x + hit.w * 0.75, y);
    expect(shell.replayViewModel.progress).toBeGreaterThan(0.7);
    expect(shell.replayViewModel.progress).toBeLessThan(0.8);
    expect(renderTextsOf(shell).some((t) => t.text === '定位中…'), '拖动中显示静态定位提示').toBe(true);

    press('up', hit.x + hit.w * 0.75, y);
    const settled = shell.replayViewModel.progress;
    // justUp 结束拖动：在进度条外按下并拖入进度条不误触 seek。
    press('down', 375, 900);
    press('move', hit.x + hit.w * 0.9, y);
    expect(shell.replayViewModel.progress).toBeCloseTo(settled, 5);
    press('up', hit.x + hit.w * 0.9, y);
    expect(shell.replayViewModel.progress).toBeCloseTo(settled, 5);

    // 淡出转场中：全部输入被吞（设置钮 → 暂停面板「退出」后拖动不得改变进度）。
    const exit = centre(replayChromeLayout().exitRect);
    press('down', exit.x, exit.y);
    expect(shell.screen).toBe('replay');
    const panelExit = pauseButtonCentre('go-menu');
    expect(shell.tapReplay(panelExit.x, panelExit.y), '暂停面板「退出」').toBe(true);
    const fading = shell.replayViewModel.progress;
    press('move', hit.x + hit.w * 0.05, y);
    press('up', hit.x + hit.w * 0.05, y);
    expect(shell.replayViewModel.progress).toBeCloseTo(fading, 5);
    shell.update(0.2);
    expect(shell.screen).toBe('play');
  });
});

// ─────────────────────────────────────────── WXG-T-1344（回放页暂停面板 / 状态牌同位 / 演示结束关名）

describe('WXG-T-1344 · 回放页模拟暂停面板与顶栏同位', () => {
  it('左上设置钮 → 模拟暂停面板（对局同模版：继续 + 再看一遍/退出）；面板期全域零响应；继续恢复播放', () => {
    const { shell } = menuRig('replaypause');
    enterDemoReplay(shell);
    shell.update(0.25);
    expect(shell.replayViewModel.playing).toBe(true);

    const gear = centre(REPLAY_EXIT_RECT);
    expect(shell.tapReplay(gear.x, gear.y), '设置钮拉起暂停面板').toBe(true);
    expect(shell.replayViewModel.playing, '开面板即暂停回放').toBe(false);
    shell.update(0.25); // 200ms 入场走完

    const model = renderModelOf(shell);
    expect(checkUiContainerOrder(model.commands)).toEqual([]);
    const containers = model.commands
      .filter((c) => c.kind === 'container')
      .map((c) => (c as unknown as { id: string }).id);
    expect(containers, '暂停遮罩平级前置').toContain('replay-pause:scrim');
    expect(containers).toContain('replay-pause');
    expect(containers.indexOf('replay-pause:scrim')).toBeLessThan(containers.indexOf('replay-pause'));

    const texts = renderTextsOf(shell).map((t) => t.text);
    expect(texts).toContain('暂停');
    expect(texts).toContain('继续');
    expect(texts).toContain('再看一遍');
    expect(texts).toContain('退出');
    expect(texts, '已暂停态写入顶部状态牌').toContain('已暂停');

    // 面板期：点棋盘 / 播放钮 / 倍速钮零响应。
    expect(shell.tapReplay(375, 900)).toBe(false);
    const play = centre(REPLAY_PLAY_RECT);
    expect(shell.tapReplay(play.x, play.y)).toBe(false);
    const speed = centre(REPLAY_SPEED_RECT);
    expect(shell.tapReplay(speed.x, speed.y)).toBe(false);
    expect(shell.replayViewModel.playing).toBe(false);
    expect(shell.replayViewModel.speed).toBe(1);

    // 「继续」：面板收起 + 此前在播 ⇒ 恢复播放。
    const resume = pauseButtonCentre('resume');
    expect(shell.tapReplay(resume.x, resume.y)).toBe(true);
    expect(shell.replayViewModel.playing).toBe(true);
    shell.update(0.25); // 150ms 退场走完
    expect(renderTextsOf(shell).map((t) => t.text), '面板收起后不再绘「暂停」').not.toContain('暂停');
  });

  it('暂停前非播放态：继续保持暂停；「再看一遍」归零并开始播放；「退出」淡出离页', () => {
    const { shell } = menuRig('replaypause2');
    enterDemoReplay(shell);
    shell.update(0.25);
    const play = centre(REPLAY_PLAY_RECT);
    expect(shell.tapReplay(play.x, play.y)).toBe(true);
    expect(shell.replayViewModel.playing).toBe(false);
    const progress = centre(REPLAY_PROGRESS_HIT);
    shell.tapReplay(progress.x, progress.y);
    expect(shell.replayViewModel.progress).toBeGreaterThan(0.3);

    const gear = centre(REPLAY_EXIT_RECT);
    expect(shell.tapReplay(gear.x, gear.y)).toBe(true);
    shell.update(0.25);
    const resume = pauseButtonCentre('resume');
    expect(shell.tapReplay(resume.x, resume.y)).toBe(true);
    expect(shell.replayViewModel.playing, '暂停前未播放 ⇒ 继续不开播').toBe(false);
    shell.update(0.25);

    // 再开面板 → 点「再看一遍」⇒ 归零并开始播放、面板收起。
    shell.tapReplay(gear.x, gear.y);
    shell.update(0.25);
    const restart = pauseButtonCentre('restart');
    expect(shell.tapReplay(restart.x, restart.y)).toBe(true);
    expect(shell.replayViewModel.playing).toBe(true);
    expect(shell.replayViewModel.progress, '重播归零').toBe(0);
    shell.update(0.25);
    expect(renderTextsOf(shell).map((t) => t.text)).not.toContain('暂停');

    // 再开面板 → 底右「退出」⇒ 150ms 淡出后离页。
    shell.tapReplay(gear.x, gear.y);
    shell.update(0.25);
    const exit = pauseButtonCentre('go-menu');
    expect(shell.tapReplay(exit.x, exit.y)).toBe(true);
    expect(shell.screen).toBe('replay');
    shell.update(0.16);
    expect(shell.screen).toBe('menu');
  });

  it('状态牌 = hudTimerCy 同位（safeMetrics 透传）；暂停面板动效帧安全且遮罩/面板成对', () => {
    const level = goldenLevel();
    const m = { hudDy: 120, safeTop: 44, capsuleBottom: 160, safeBottom: 96 };
    const layout = replayChromeLayout(m);
    const model: ReplayViewModel = {
      ...createReplayViewModel(),
      visible: true,
      source: 'bot-demo',
      playing: true,
      progress: 0.4,
      atMs: 2000,
      durationMs: 5000,
      speed: 1,
    };
    const renderWith = (over: Partial<ReplayRenderSource> = {}): RenderModel => {
      const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      builder.begin();
      renderReplayPage({ snapshot: null, currentLevel: level, model, safeMetrics: m, ...over }, DEFAULT_PALETTE, builder);
      return builder.end();
    };
    const textsOf = (rm: RenderModel): Array<{ text: string; x: number; y: number; font?: string }> =>
      rm.commands
        .filter((c) => c.kind === 'text')
        .map((c) => c as unknown as { text: string; x: number; y: number; font?: string });

    const base = renderWith();
    const status = textsOf(base).find((t) => t.text === '演示中');
    expect(status, '状态牌使用动态布局纵坐标').toBeTruthy();
    expect(status!.y).toBe(layout.statusCy);
    expect(status!.font).toBe(UI_FONT.stat);
    expect(layout.statusCy, '安全区指标生效（与基准档不同）').not.toBe(replayChromeLayout().statusCy);

    // 暂停面板半程帧：容器良构、无 NaN。
    const half = renderWith({ pauseModalState: 'opening', pauseProgress: 0.5 });
    expect(checkUiContainerOrder(half.commands)).toEqual([]);
    expect(half.commands.some((c) => c.kind === 'text' && String((c as { text?: string }).text).includes('NaN'))).toBe(false);
    const containers = half.commands
      .filter((c) => c.kind === 'container')
      .map((c) => (c as unknown as { id: string }).id);
    expect(containers).toContain('replay-pause:scrim');
    expect(containers).toContain('replay-pause');
    expect(containers.indexOf('replay-pause:scrim')).toBeLessThan(containers.indexOf('replay-pause'));
    // 闭合态不画面板。
    const closed = renderWith({ pauseModalState: 'closed', pauseProgress: 0 });
    expect(textsOf(closed).map((t) => t.text)).not.toContain('暂停');
  });
});
