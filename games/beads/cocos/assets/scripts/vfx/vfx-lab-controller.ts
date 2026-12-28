/**
 * 《千面拼豆》VfxLab 可视化调试工坊控制器（Cocos Creator 3.8.8 壳层）。
 *
 * 严格遵循 `production/specs/beads-vfx-gpu-foundation-and-lab/spec.md §3.4`：
 * - 相对导入不带 `.js` 后缀
 * - 相对导入无后缀；无裸平台全局对象与全局随机调用
 * - 提供双主题切换、8 事件一键触发、舞台点按、0.1x–1.0x 慢放+单步、
 *   T3/T2/T1/T0/Auto 秒切、12 次/秒雪崩压测与实时性能 HUD
 */

import {
  _decorator,
  Button,
  Color,
  Component,
  EventTouch,
  Graphics,
  Label,
  Node,
  profiler,
  UITransform,
  Vec3,
} from 'cc';

import {
  createVfxEmitEvent,
  fillPowerupVfxEvent,
  resetVfxEmitEvent,
  type VfxEmitEvent,
  type VfxEventKind,
  type VfxPowerupKind,
  type VfxQualityTier,
  type VfxThemeId,
} from '../game/config/vfx-events';
import { BeadsVfxDirector } from './vfx-director';

const { ccclass } = _decorator;

const LAB_EVENTS: readonly VfxEventKind[] = [
  'flight-start',
  'flight-end',
  'impact',
  'combo',
  'color-wave',
  'powerup-sweep',
  'iron-finale',
  'victory-finale',
];

const LAB_SPEEDS: readonly number[] = [0.1, 0.25, 0.5, 1.0];

@ccclass('VfxLabController')
export class VfxLabController extends Component {
  private _director: BeadsVfxDirector | null = null;
  private _hudLabel: Label | null = null;
  private _theme: VfxThemeId = 'classic';
  private _paused = false;
  private _stressActive = false;
  private _stressTimerMs = 0;
  private _stressStep = 0;
  private readonly _reusableEvent: VfxEmitEvent = createVfxEmitEvent();
  private readonly _tmpTouchPos = new Vec3();
  private readonly _tmpLocalPos = new Vec3();

  onLoad(): void {
    profiler?.hideStats?.();
    this._director =
      this.getComponent(BeadsVfxDirector) ??
      this.node.addComponent(BeadsVfxDirector);
    this._buildStage();
    this._buildControls();
    void this._director.prewarmTheme(this._theme);
  }

  private _buildStage(): void {
    const stage = new Node('VfxLab_Stage');
    stage.layer = this.node.layer;
    const ui = stage.addComponent(UITransform);
    ui.setContentSize(750, 1334);
    const g = stage.addComponent(Graphics);
    g.fillColor = new Color(54, 38, 28, 255);
    g.rect(-375, -667, 750, 1334);
    g.fill();

    // 棋盘参考框 + 程序化 6×6 模拟拼豆盘面与托盘（纯 Graphics，零资产，直观检视特效叠压）
    g.fillColor = new Color(240, 228, 206, 255);
    g.roundRect(-250, -100, 500, 500, 18);
    g.fill();
    g.strokeColor = new Color(138, 92, 52, 255);
    g.lineWidth = 5;
    g.roundRect(-250, -100, 500, 500, 18);
    g.stroke();

    const beadPalette = [
      new Color(224, 108, 98, 255),  // 珊瑚红
      new Color(108, 178, 152, 255), // 青瓷绿
      new Color(236, 192, 92, 255),  // 暖金黄
      new Color(106, 156, 210, 255), // 晴空蓝
      new Color(238, 156, 168, 255), // 樱花粉
      new Color(176, 148, 206, 255), // 薰衣紫
    ];
    const pitch = 74;
    const bx0 = -pitch * 2.5;
    const by0 = 150 - pitch * 2.5;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const bx = bx0 + c * pitch;
        const by = by0 + r * pitch;
        g.fillColor = beadPalette[(r * 3 + c * 2) % beadPalette.length];
        g.circle(bx, by, 28);
        g.fill();
        g.fillColor = new Color(245, 236, 220, 220);
        g.circle(bx, by, 9);
        g.fill();
      }
    }

    // 模拟底槽托盘（供「扫豆刷」流光起播对照）
    g.fillColor = new Color(156, 98, 46, 255);
    g.roundRect(-230, -218, 460, 68, 16);
    g.fill();
    g.fillColor = new Color(241, 232, 216, 255);
    g.roundRect(-218, -208, 436, 48, 12);
    g.fill();
    for (let i = 0; i < 5; i++) {
      g.fillColor = beadPalette[i % beadPalette.length];
      g.circle(-140 + i * 70, -184, 18);
      g.fill();
      g.fillColor = new Color(241, 232, 216, 220);
      g.circle(-140 + i * 70, -184, 6);
      g.fill();
    }

    stage.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
      const loc = e.getUILocation();
      this._tmpTouchPos.set(loc.x, loc.y, 0);
      ui.convertToNodeSpaceAR(this._tmpTouchPos, this._tmpLocalPos);
      this.triggerEvent('impact', this._tmpLocalPos.x + 375, 667 - this._tmpLocalPos.y);
    });
    this.node.addChild(stage);
    stage.setSiblingIndex(0);
  }

  private _buildControls(): void {
    const hudNode = new Node('VfxLab_Hud');
    hudNode.layer = this.node.layer;
    hudNode.setPosition(0, 610, 0);
    const hudUi = hudNode.addComponent(UITransform);
    hudUi.setContentSize(720, 80);
    const hudLabel = hudNode.addComponent(Label);
    hudLabel.fontSize = 22;
    hudLabel.lineHeight = 28;
    hudLabel.color = new Color(255, 240, 210, 255);
    hudLabel.string = 'VfxLab Initializing...';
    this._hudLabel = hudLabel;
    this.node.addChild(hudNode);

    const panel = new Node('VfxLab_Panel');
    panel.layer = this.node.layer;
    panel.setPosition(0, -470, 0);
    this.node.addChild(panel);

    // 主题切换
    this._addButton(panel, '主题:切换', -240, 140, 180, () => {
      this._theme = this._theme === 'classic' ? 'window-sakura' : 'classic';
      if (this._director) void this._director.switchTheme(this._theme);
    });

    // 雪崩压测（12 次/秒）
    this._addButton(panel, '压测:12次/s', 0, 140, 190, () => {
      this._stressActive = !this._stressActive;
      this._stressTimerMs = 0;
    });

    // 暂停 / 单步
    this._addButton(panel, '暂停/继续', 190, 140, 140, () => {
      this._paused = !this._paused;
      this._director?.setPaused(this._paused);
    });
    this._addButton(panel, '单步', 310, 140, 90, () => {
      this._paused = true;
      this._director?.setPaused(true);
      this._director?.stepOnce(16.67);
    });

    // 四道具一键触发调试钮
    const powerups: ReadonlyArray<{ label: string; kind: VfxPowerupKind }> = [
      { label: '熨贴片', kind: 'windowRestore' },
      { label: '抖豆筛', kind: 'randomRestore' },
      { label: '扫豆刷', kind: 'trayRestore' },
      { label: '定格沙漏', kind: 'hourglass' },
    ];
    for (let i = 0; i < powerups.length; i++) {
      const pu = powerups[i];
      this._addButton(panel, pu.label, -255 + i * 170, 198, 158, () => {
        this.triggerPowerup(pu.kind);
      });
    }

    // 8 事件触发按钮（2 行 × 4 列）
    for (let i = 0; i < LAB_EVENTS.length; i++) {
      const kind = LAB_EVENTS[i];
      const col = i % 4;
      const row = Math.floor(i / 4);
      const bx = -255 + col * 170;
      const by = 70 - row * 56;
      this._addButton(panel, kind, bx, by, 158, () => {
        this.triggerEvent(kind, 375, 667);
      });
    }

    // 时间缩放
    for (let i = 0; i < LAB_SPEEDS.length; i++) {
      const sp = LAB_SPEEDS[i];
      this._addButton(panel, `${sp}x`, -240 + i * 110, -56, 96, () => {
        this._paused = false;
        this._director?.setPaused(false);
        this._director?.setTimeScale(sp);
      });
    }

    // 四档切换 + Auto
    const tiers: Array<{ label: string; value: VfxQualityTier | null }> = [
      { label: 'T3', value: 3 },
      { label: 'T2', value: 2 },
      { label: 'T1', value: 1 },
      { label: 'T0', value: 0 },
      { label: 'Auto', value: null },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      this._addButton(panel, t.label, -240 + i * 115, -112, 100, () => {
        this._director?.setTierOverride(t.value);
      });
    }
  }

  private _addButton(
    parent: Node,
    text: string,
    x: number,
    y: number,
    w: number,
    onClick: () => void,
  ): void {
    const btnNode = new Node(`Btn_${text}`);
    btnNode.layer = parent.layer;
    btnNode.setPosition(x, y, 0);
    const ui = btnNode.addComponent(UITransform);
    ui.setContentSize(w, 44);
    const g = btnNode.addComponent(Graphics);
    g.fillColor = new Color(92, 66, 48, 220);
    g.roundRect(-w * 0.5, -22, w, 44, 8);
    g.fill();

    const lblNode = new Node('Label');
    lblNode.layer = parent.layer;
    const lblUi = lblNode.addComponent(UITransform);
    lblUi.setContentSize(w - 8, 38);
    const lbl = lblNode.addComponent(Label);
    lbl.fontSize = 16;
    lbl.lineHeight = 20;
    lbl.color = new Color(255, 244, 225, 255);
    lbl.string = text;
    btnNode.addChild(lblNode);

    btnNode.addComponent(Button);
    btnNode.on(Button.EventType.CLICK, onClick);
    parent.addChild(btnNode);
  }

  triggerEvent(kind: VfxEventKind, x = 375, y = 667): void {
    if (!this._director) return;
    const ev = resetVfxEmitEvent(this._reusableEvent, kind);
    ev.x = x;
    ev.y = y;
    ev.toX = 375;
    ev.toY = 560;
    ev.cellSize = 48;
    ev.colorHex = this._theme === 'window-sakura' ? '#FF9EB8' : '#FFD480';
    ev.tier = 2;
    ev.stage = 1;
    ev.rectX = 105;
    ev.rectY = 397;
    ev.rectW = 540;
    ev.rectH = 540;
    this._director.emit(ev);
  }

  triggerPowerup(kind: VfxPowerupKind): void {
    if (!this._director) return;
    const ev = fillPowerupVfxEvent(this._reusableEvent, {
      powerupKind: kind,
      x: kind === 'hourglass' ? 615 : 375,
      y: kind === 'trayRestore' ? 880 : kind === 'hourglass' ? 1020 : 517,
      toX: 375,
      toY: kind === 'hourglass' ? 120 : 517,
      radiusPx: 3,
      beadCount: kind === 'hourglass' ? 0 : 6,
      freezeSec: kind === 'hourglass' ? 15 : 0,
      durationMs: kind === 'hourglass' ? 680 : kind === 'windowRestore' ? 650 : kind === 'randomRestore' ? 620 : 560,
    });
    this._director.emit(ev);
  }

  update(dt: number): void {
    if (this._stressActive) {
      this._stressTimerMs += dt * 1000;
      const intervalMs = 1000 / 12;
      while (this._stressTimerMs >= intervalMs) {
        this._stressTimerMs -= intervalMs;
        const idx = this._stressStep++;
        const x = 180 + ((idx * 97) % 390);
        const y = 460 + ((idx * 71) % 390);
        this.triggerEvent('impact', x, y);
        if (idx % 6 === 0) this.triggerEvent('combo', x, y);
        if (idx % 24 === 0) this.triggerEvent('victory-finale', 375, 667);
      }
    }

    if (this._hudLabel && this._director) {
      const s = this._director.getHudStats();
      this._hudLabel.string =
        `Theme:${s.themeId} | Tier:T${s.tier}(base T${s.baseTier}) | FPS:${s.fps} P90:${s.p90Ms}ms\n` +
        `DC:${s.drawCalls} | Particles:${s.activeParticles} | Pool:${s.poolInUse}/${s.poolCapacity} | Prewarm:${s.prewarmMs}ms`;
    }
  }
}
