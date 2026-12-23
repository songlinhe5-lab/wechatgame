/**
 * ReplayCoordinator — 回放页域（Wave C4 剥离自 beads-shell.ts）。
 * 纯逻辑、引擎无关；`BeadsShell` 经 {@link ReplayCoordinatorHost} 单向注入屏幕 / 关卡墙 /
 * play / services / 指针 / 录制器与切屏动作，本模块**严禁 import `../beads-shell.js`**
 * （保 `cycles = 0`、零 `R-1-child-to-host`）；`tick(dt)` 内 5 步顺序与原 `update()` 回放段
 * （旧 L1619–1627）逐行等价。pure-refactor：零行为变化 / 零视觉变化 / 零存档变更。
 */

import type { GameServices, RenderModelBuilder } from '@wxgame/framework';
import { ModalLifecycle } from '@wxgame/framework';
import { PANEL_IN_MS, PANEL_OUT_MS } from '../../config/tuning/menu-clear.js';
import { REPLAY_FX_SHIFT, REPLAY_SEEK_HINT_MS, replayChromeLayout, type ReplayChromeLayout, type ReplaySafeMetrics } from '../../config/tuning/replay-ui.js';
import { REPLAY_SPEEDS } from '../../config/tuning/replay.js';

import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { BeadsGame } from '../beads-game.js';
import type { ShellScreen } from '../../ui/phase-route-binder.js';
import { ReplayRecorder, type ReplayRecording } from '../../replay/recorder.js';
import { precomputeBotDemo } from '../../replay/demo.js';
import { ReplayPlayer } from '../../replay/player.js';
import { createReplayViewModel, writeReplayViewModel, type ReplayViewModel } from '../../replay/view-model.js';
import { hitReplayPage } from '../../systems/replay-transport.js';
import { renderReplayBinding } from '../../ui/replay-binding.js';

/** 最小单向宿主接口（`BeadsShell` 结构实现）：回放页只经此读屏幕 / 关卡墙 / play / 输入与切屏动作，⛔ 不反向依赖宿主类型。 */
export interface ReplayCoordinatorHost {
    readonly screen: ShellScreen;
    readonly wallBaseLevels: readonly BeadsLevelRaw[];
    readonly play: BeadsGame;
    readonly services: GameServices | null;
    readonly pointer: { x: number; y: number };
    readonly replayRecorder: ReplayRecorder;
    /**
     * `[WXG-T-1383]` 走宿主公开方法而非本模块 {@link ReplayCoordinator.buildBotDemo}：
     * 保既有测试 `vi.spyOn(shell, 'buildBotDemo')` 白盒拦截语义零漂移（见
     * `tests/replay-page.test.ts`「无可用演示」用例）。
     */
    buildBotDemo(levelIndex?: number): ReplayRecording | null;
    resetPhaseTo(screen: ShellScreen): void;
    syncPlayPhase(): void;
    cancelPageFx(): void;
}

export class ReplayCoordinator {
    private readonly _host: ReplayCoordinatorHost;

    /** EP15-S4 回放会话（null = 不在回放页）。 */
    private _player: ReplayPlayer | null = null;
    /** `[WXG-T-996]` 回放页转场（1 = 淡入 / -1 = 淡出 / 0 = 静息；时长复用 200/150）。 */
    private _fxDir: 1 | -1 | 0 = 0;
    private _fxT = 0;
    /** `[WXG-T-996]` seek 静态提示（「定位中…」）与剩余可见毫秒。 */
    private _hint = '';
    private _hintMs = 0;
    /** `[WXG-T-1342]` 进度条拖动 seek 状态（justDown 命中 seek 开启，抬起 / 离页 / 淡出结束）。 */
    private _seeking = false;
    /** `[WXG-T-1342]` 动态布局指标复用写槽（热路径零分配）。 */
    private readonly _metricsBuf: { hudDy: number; safeTop: number; capsuleBottom: number; safeBottom: number } = {
        hudDy: 0,
        safeTop: 0,
        capsuleBottom: 0,
        safeBottom: 0,
    };
    private _returnScreen: ShellScreen = 'play';
    private readonly _vm: ReplayViewModel = createReplayViewModel();
    /** `[WXG-T-1344]` 回放页模拟暂停面板（设置钮触发；与对局暂停面板同模版动效）。 */
    private readonly _pauseModal = new ModalLifecycle();
    /** `[WXG-T-1344]` 打开暂停面板前是否在播放（「继续」仅在此前在播时恢复播放）。 */
    private _pauseWasPlaying = false;

    constructor(host: ReplayCoordinatorHost) {
        this._host = host;
    }

    /** EP15-S4：回放页只读视图模型（每帧由 {@link render} 原地写；测试/调试同源）。 */
    get viewModel(): Readonly<ReplayViewModel> {
        return writeReplayViewModel(this._vm, this._player);
    }

    /**
     * `[WXG-T-1383]` 播放器只读探针（等价原 `BeadsShell._replayPlayer`）：宿主白盒测试直取该字段
     * 调 `.pause()/.tick()`，经此兼容转发，⛔ 不回写（对齐 `stamina-economy.ts::anchor` 探针先例）。
     */
    get player(): ReplayPlayer | null {
        return this._player;
    }

    /** EP15-S2 演示：预计算指定关（缺省 = 「当前最远解锁关」）的 `bot-demo` 录像（跑不完 ⇒ null）。 */
    buildBotDemo(levelIndex?: number): ReplayRecording | null {
        const host = this._host;
        const index = levelIndex ?? Math.max(0, host.play.maxUnlockedLevel - 1);
        return precomputeBotDemo({
            levels: host.wallBaseLevels,
            levelIndex: index,
            starsBefore: host.play.starsByLevelRaw[index] ?? 0,
        });
    }

    /** 进入回放页（`source='own-last'` 由结算面板钮触发；`'bot-demo'` 由菜单演示入口触发，可选指定关）。 */
    enter(source: 'own-last' | 'bot-demo', levelIndex?: number): boolean {
        const host = this._host;
        if (host.screen === 'replay') return false;
        const rec = source === 'bot-demo' ? host.buildBotDemo(levelIndex) : host.replayRecorder.lastRecording;
        if (!rec) return false;
        const player = new ReplayPlayer(rec, {
            levels: host.wallBaseLevels,
            tuning: host.play.tuning,
        });
        if (!player.valid) {
            player.dispose();
            return false; // §8-12：非法数据 ⇒ 入口禁用、不崩溃
        }
        this._player?.dispose();
        this._player = player;
        this._returnScreen = host.screen;
        host.resetPhaseTo('replay');
        host.cancelPageFx();
        this._hint = '';
        this._hintMs = 0;
        this._seeking = false;
        this._pauseModal.reset();
        this._pauseWasPlaying = false;
        this._beginFx(1);
        return true;
    }

    /** 每帧推进（对齐原 `update()` 回放段 L1619–1627 的五步顺序，⛔ 不可打乱）。 */
    tick(dt: number): void {
        this._pauseModal.update(dt * 1000); // `[WXG-T-1344]` 回放暂停面板开合时钟
        this._player?.tick(dt * 1000);
        this._stepFx(dt);
        if (this._hintMs > 0) {
            this._hintMs = Math.max(0, this._hintMs - dt * 1000);
            if (this._hintMs === 0) this._hint = '';
        }
        if (this._host.screen !== 'replay') return; // 淡出终点已离页
        this._readInput();
    }

    /** 后台切走（`onPause`）：暂停回放（仅在页内时被宿主调用）。 */
    pauseForHide(): void {
        this._player?.pause();
    }

    /** 销毁：释放回放播放器（对齐原 `dispose()` L1767–1768）。 */
    dispose(): void {
        this._player?.dispose();
        this._player = null;
    }

    render(builder: RenderModelBuilder): void {
        const host = this._host;
        const player = this._player;
        if (!player) {
            builder.setBackground(host.play.palette.background);
            return;
        }
        writeReplayViewModel(this._vm, player);
        const levelIndex = player.recording.context.levelIndex;
        // `[WXG-T-996]` 转场投影：淡入 = 从 12px 下方上移；淡出 = 下移；reduceMotion 无位移。
        const dir = this._fxDir;
        const t = this._fxT;
        const opacity = dir === 1 ? t : dir === -1 ? 1 - t : 1;
        const dy = host.play.reduceMotion ? 0
            : dir === 1 ? -REPLAY_FX_SHIFT * (1 - t)
                : dir === -1 ? -REPLAY_FX_SHIFT * t : 0;
        renderReplayBinding(
            {
                snapshot: player.snapshot,
                currentLevel: host.wallBaseLevels[levelIndex] ?? host.wallBaseLevels[0]!,
                model: this._vm,
                fade: { opacity, dy },
                hint: this._hint,
                safeMetrics: this._metricsOfPlay(),
                pauseModalState: this._pauseModal.phase,
                pauseProgress: this._pauseModal.progress,
                pauseReduceMotion: host.play.reduceMotion,
            },
            host.play.palette,
            builder,
        );
    }

    /** 回放页点击（设计坐标）：传输带 / 结束条 / 暂停面板；其余位置零响应（结束条与面板期全域吞）。 */
    tap(x: number, y: number): boolean {
        const player = this._player;
        if (!player) return false;
        // `[WXG-T-996]` 淡出中：吞掉所有输入（页已不可交互，等 `_finishExit`）。
        if (this._fxDir === -1) return true;
        this._seeking = false;
        const pausePhase = this._pauseModal.phase;
        // `[WXG-T-1344]` 暂停面板退场 150ms：吞掉全部输入（不穿透到传输带）。
        if (pausePhase === 'closing') return true;
        const pauseOpen = pausePhase === 'opening' || pausePhase === 'open';
        const layout = this._layout();
        const hit = hitReplayPage(x, y, player.ended, layout, pauseOpen);
        switch (hit) {
            case 'exit':
                // `[WXG-T-1344]` 左上设置钮 ⇒ 暂停回放并拉起模拟暂停面板（与对局暂停面板同款）。
                if (player.playing) {
                    this._pauseWasPlaying = true;
                    player.pause();
                } else {
                    this._pauseWasPlaying = false;
                }
                this._pauseModal.open(PANEL_IN_MS);
                return true;
            case 'pause-resume':
                this._pauseModal.close(PANEL_OUT_MS);
                if (this._pauseWasPlaying) player.play();
                this._pauseWasPlaying = false;
                return true;
            case 'pause-restart':
                this._pauseModal.close(PANEL_OUT_MS);
                this._pauseWasPlaying = false;
                this._hint = '';
                this._hintMs = 0;
                player.seek(0);
                player.play();
                return true;
            case 'pause-exit':
                this._pauseModal.reset();
                this._pauseWasPlaying = false;
                this._requestExit();
                return true;
            case 'end-secondary':
                this._requestExit();
                return true;
            case 'toggle':
            case 'end-primary':
                if (player.ended) {
                    player.seek(0);
                    player.play();
                } else if (player.playing) {
                    player.pause();
                } else {
                    player.play();
                }
                return true;
            case 'speed': {
                const speeds = REPLAY_SPEEDS;
                const next = speeds[(speeds.indexOf(player.speed) + 1) % speeds.length]!;
                player.setSpeed(next);
                return true;
            }
            case 'seek': {
                this._seeking = true;
                const t = (x - layout.progressHit.x) / layout.progressHit.w;
                player.seek(Math.round(Math.max(0, Math.min(1, t)) * player.durationStep));
                // `[WXG-T-996]` 静态「定位中…」：同步 seek 无法在阻塞期出帧 ⇒ 定长覆盖 250ms 窗口。
                this._hint = '定位中…';
                this._hintMs = REPLAY_SEEK_HINT_MS;
                return true;
            }
            default:
                return false;
        }
    }

    // ───────────────────────────────────────────────────────────── internals

    /** `[WXG-T-996]` 回放页进出转场（`ux §5` 200/150；`reduceMotion` = 整段关停，沿用 D1 口径）。 */
    private _beginFx(dir: 1 | -1): void {
        if (this._host.play.reduceMotion) {
            this._fxDir = 0;
            this._fxT = 0;
            if (dir === -1) this._finishExit();
            return;
        }
        if (dir === -1 && this._fxDir === -1) return;
        this._fxDir = dir;
        this._fxT = 0;
    }

    private _stepFx(dt: number): void {
        const dir = this._fxDir;
        if (dir === 0) return;
        const durMs = dir === 1 ? PANEL_IN_MS : PANEL_OUT_MS;
        this._fxT += dt * (1000 / durMs);
        if (this._fxT < 1) return;
        this._fxT = 0;
        this._fxDir = 0;
        if (dir === -1) this._finishExit();
    }

    private _requestExit(): void {
        const player = this._player;
        if (!player) return;
        player.pause(); // 淡出期冻结末帧
        this._beginFx(-1);
    }

    private _finishExit(): void {
        const player = this._player;
        this._player = null;
        player?.dispose();
        this._fxDir = 0;
        this._fxT = 0;
        this._hint = '';
        this._hintMs = 0;
        this._seeking = false;
        this._pauseModal.reset();
        this._pauseWasPlaying = false;
        this._host.resetPhaseTo(this._returnScreen);
        if (this._returnScreen === 'play') this._host.syncPlayPhase();
    }

    /** `[WXG-T-1344]` 真实对局侧安全区指标（顶部面板与游戏闹钟同位；复用写槽）。 */
    private _metricsOfPlay(): ReplaySafeMetrics {
        const snap = this._host.play.snapshot;
        this._metricsBuf.hudDy = snap.hudDy;
        this._metricsBuf.safeTop = snap.safeTop;
        this._metricsBuf.capsuleBottom = snap.capsuleBottom;
        this._metricsBuf.safeBottom = snap.safeBottom;
        return this._metricsBuf;
    }

    /** `[WXG-T-1342]` 回放 chrome 布局（与绘制同源；指标取真实对局侧安全区）。 */
    private _layout(): ReplayChromeLayout {
        return replayChromeLayout(this._metricsOfPlay());
    }

    private _readInput(): void {
        const host = this._host;
        const services = host.services;
        if (!services) return;
        const snap = services.input.snapshot;
        services.viewport.screenToDesign(host.pointer, snap.x, snap.y);
        // `[WXG-T-996]` 淡出中：吞掉全部输入（含拖动），等 `_finishExit`。
        if (this._fxDir === -1) {
            this._seeking = false;
            if (snap.justDown) this.tap(host.pointer.x, host.pointer.y);
            return;
        }
        if (snap.justDown) this.tap(host.pointer.x, host.pointer.y);
        if (!snap.isDown || snap.justUp) {
            this._seeking = false;
            return;
        }
        const player = this._player;
        if (!player || !this._seeking) return;
        // `[WXG-T-1342]` 拖动 seek：持续按指针 x 映射进度条比例更新目标步（仅步数变化才重演）。
        const layout = this._layout();
        const t = (host.pointer.x - layout.progressHit.x) / layout.progressHit.w;
        const ratio = t <= 0 ? 0 : t >= 1 ? 1 : t;
        const target = Math.round(ratio * player.durationStep);
        if (target !== player.step) {
            player.seek(target);
            // `[WXG-T-996]` 静态「定位中…」：同步 seek 无法在阻塞期出帧 ⇒ 定长覆盖 250ms 窗口。
            this._hint = '定位中…';
            this._hintMs = REPLAY_SEEK_HINT_MS;
        }
    }
}
