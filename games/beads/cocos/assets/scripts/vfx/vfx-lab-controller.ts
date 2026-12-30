/**
 * 《千面拼豆》VfxLab v2 黄金样板可视化调试工坊控制器（Cocos Creator 3.8.8 壳层）。
 * - 接入真实渲染管线（RenderModelBuilder + CocosRenderModelRenderer + BeadsBlitCarrier）：
 *   直接绘制真机桌面垫（暖米棉纸 / 浅樱亚麻 / 青瓷素布 / 胡桃浅木垫 / 冷紫灰 / 深木工坊）、
 *   真实盘面目标格底槽、真实珠面（tint mask 实图 + 矢量回退）与真实暖木托盘，所见即真机融合效果；
 * - 支持 4 款正式珠面材质（facet-4 / jelly / pearl / celadon-crackle）切换、落豆挤压动画与材质联动；
 * - 支持「旧版 Additive ⇄ 新版午后工坊」一键 A/B 实时对照、三花店猫微彩蛋开关与 3 套沉浸连播剧本；
 * - 相对导入无后缀；零伪随机全局调用；零热路径对象分配。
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
  CocosRenderModelRenderer,
  createColorFactory,
  RenderModelBuilder,
  Viewport,
  type CocosBlitCarrierLike,
  type CocosLabelLike,
  type CocosLabelSource,
} from '../framework/index';
import {
  CELADON_CLOTH_SKIN,
  SAKURA_LINEN_SKIN,
  WALNUT_LIGHT_SKIN,
  type BeadsSkin,
} from '../game/config/skins/registry';
import { COOL_VIOLET_SKIN } from '../game/config/skins/cool-violet';
import { WARM_PAPER_SKIN } from '../game/config/skins/warm-paper';
import { MENU_TEXTURES } from '../game/config/tuning';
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
import { drawEmptySocket, drawFilledBead, drawTargetTile } from '../game/view/bead-render';
import { menuBitmapReady } from '../game/view/meta-widgets';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../game/view/palette';
import { drawTableMatSurface } from '../game/view/table-mat-surface';
import { uiTintFxForSkin } from '../game/view/ui-tint-fx';
import { maybeCreateBeadsBlitCarrier } from '../host/beads-blit-carrier';
import { BeadsVfxDirector } from './vfx-director';

const { ccclass } = _decorator;

interface BgPreset {
  readonly id: string;
  readonly label: string;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly isLight: boolean;
  readonly skin: BeadsSkin | null;
}

const BG_PRESETS: readonly BgPreset[] = [
  { id: 'warm-paper', label: '暖米棉纸', r: 241, g: 232, b: 216, isLight: true, skin: WARM_PAPER_SKIN },
  { id: 'sakura-linen', label: '浅樱亚麻', r: 244, g: 231, b: 234, isLight: true, skin: SAKURA_LINEN_SKIN },
  { id: 'celadon-cloth', label: '青瓷素布', r: 226, g: 239, b: 233, isLight: true, skin: CELADON_CLOTH_SKIN },
  { id: 'walnut-light', label: '胡桃浅木', r: 222, g: 212, b: 198, isLight: true, skin: WALNUT_LIGHT_SKIN },
  { id: 'cool-violet', label: '冷紫灰', r: 236, g: 234, b: 243, isLight: true, skin: COOL_VIOLET_SKIN },
  { id: 'dark-wood', label: '深木工坊', r: 54, g: 38, b: 28, isLight: false, skin: null },
];

const BEAD_STYLES: readonly { id: string; label: string }[] = [
  { id: 'facet-4', label: '四棱晶豆' },
  { id: 'jelly', label: '果冻透豆' },
  { id: 'amber-beeswax', label: '琥珀蜜蜡' },
  { id: 'pearl', label: '贝母珠光' },
  { id: 'ceramic-glaze', label: '窑釉陶瓷' },
  { id: 'celadon-crackle', label: '青瓷开片' },
  { id: 'matte', label: '哑光磨砂' },
  { id: 'wood-lacquer', label: '木漆器物' },
];

const EXTREME_BEAD_COLORS: readonly { label: string; hex: string }[] = [
  { label: '纯黑', hex: '#1C1C22' },
  { label: '纯白', hex: '#FBFBF8' },
  { label: '饱和红', hex: '#D9483B' },
];

const LAB_EVENTS: readonly VfxEventKind[] = [
  'flight-start', 'flight-end', 'impact', 'combo',
  'color-wave', 'powerup-sweep', 'iron-finale', 'victory-finale',
];

const LAB_SPEEDS: readonly number[] = [0.25, 0.5, 1.0];

/**
 * 9×9 真实拼豆样本图案（小猫暖心杯垫）：
 * 正数 = 已填珠色索引（对应 DEMO_BEAD_INKS）；负数 = 未填目标空槽（-colorIdx）；0 = 留白。
 * 底部行为 row=0（框架设计坐标系 y 向上）。
 */
const LAB_PATTERN_9X9: readonly (readonly number[])[] = [
  [0, 0, -4, 4, 4, 4, -4, 0, 0],
  [0, -4, 4, 5, 5, 5, 4, -4, 0],
  [-3, 4, 5, 1, 5, 1, 5, 4, -3],
  [3, 4, 5, 5, 2, 5, 5, 4, 3],
  [3, 4, 1, 5, 5, 5, 1, 4, 3],
  [0, 4, 4, 5, 5, 5, 4, 4, 0],
  [0, 2, 4, 4, 3, 4, 4, 2, 0],
  [0, 2, 2, 0, 0, 0, 2, 2, 0],
  [0, -2, 0, 0, 0, 0, 0, -2, 0],
];

const TRAY_SAMPLE_COLORS: readonly number[] = [1, 2, 3, 4, 5, 6];

interface ScriptCue {
  readonly atMs: number;
  readonly kind: VfxEventKind;
  readonly label?: string;
  readonly powerup?: VfxPowerupKind;
  readonly tier?: number;
  readonly stage?: number;
  readonly flightOrder?: number;
  readonly beadCount?: number;
  readonly neighborMask?: number;
  readonly x?: number;
  readonly y?: number;
  readonly toX?: number;
  readonly toY?: number;
}

const SCRIPT_A_DAILY: readonly ScriptCue[] = [
  { atMs: 0, kind: 'flight-start', label: 'A:高频1', stage: 1, flightOrder: 0, beadCount: 4, x: 230, y: 798, toX: 275, toY: 517 },
  { atMs: 140, kind: 'impact', label: 'A:连落1', tier: 1, stage: 0, beadCount: 4, neighborMask: 2, x: 275, y: 517 },
  { atMs: 210, kind: 'flight-start', label: 'A:高频2', stage: 1, flightOrder: 1, beadCount: 4, x: 302, y: 798, toX: 345, toY: 485 },
  { atMs: 350, kind: 'impact', label: 'A:连落2', tier: 1, stage: 0, beadCount: 4, neighborMask: 10, x: 345, y: 485 },
  { atMs: 420, kind: 'flight-start', label: 'A:高频3', stage: 1, flightOrder: 2, beadCount: 4, x: 374, y: 798, toX: 415, toY: 517 },
  { atMs: 560, kind: 'impact', label: 'A:尾豆定音', tier: 2, stage: 1, beadCount: 4, neighborMask: 13, x: 415, y: 517 },
  { atMs: 740, kind: 'combo', label: 'A:连击Lv2', tier: 2, x: 415, y: 517 },
  { atMs: 980, kind: 'flight-start', label: 'A:单颗', stage: 2, flightOrder: 0, beadCount: 1, x: 446, y: 540, toX: 375, toY: 450 },
  { atMs: 1140, kind: 'impact', label: 'A:咬合微光', tier: 0, stage: 1, beadCount: 1, neighborMask: 11, x: 375, y: 450 },
];

/** v1.1 §8 升级：剧本 B 由旧 SCRIPT_B_POWERUPS 升级为 SCRIPT_B_BATCH20（20 颗满批并发，含 TRAY_TO_BOARD + BOARD_TO_BOARD）。 */
const SCRIPT_B_BATCH20: readonly ScriptCue[] = Array.from({ length: 20 }, (_, i) => ({
  atMs: Math.floor(i / 4) * 90,
  kind: 'flight-start' as const,
  label: `B:满批${i + 1}/20`,
  stage: i < 12 ? 1 : 2,
  flightOrder: i,
  beadCount: 20,
  x: i < 12 ? 195 + (i % 6) * 72 : 210 + ((i - 12) % 4) * 95,
  y: i < 12 ? 798 : 610 - Math.floor((i - 12) / 4) * 70,
  toX: 225 + (i % 5) * 75,
  toY: 390 + Math.floor(i / 5) * 72,
}));

const SCRIPT_C_FINALE: readonly ScriptCue[] = [
  { atMs: 0, kind: 'combo', label: 'C:连击Lv3', tier: 3, x: 375, y: 517 },
  { atMs: 320, kind: 'combo', label: 'C:连击Lv4', tier: 4, x: 375, y: 517 },
  { atMs: 640, kind: 'powerup-sweep', label: 'C:熨贴片', powerup: 'windowRestore' },
  { atMs: 1220, kind: 'color-wave', label: 'C:单色齐备', tier: 2, x: 375, y: 517 },
  { atMs: 1760, kind: 'iron-finale', label: 'C:烫豆拍1', stage: 1, tier: 3, x: 375, y: 517 },
  { atMs: 2420, kind: 'iron-finale', label: 'C:烫豆拍2', stage: 2, tier: 3, x: 375, y: 517 },
  { atMs: 3120, kind: 'iron-finale', label: 'C:烫豆拍3', stage: 3, tier: 3, x: 375, y: 517 },
  { atMs: 3680, kind: 'victory-finale', label: 'C:外圈礼花', tier: 4, x: 375, y: 517 },
];

const LAB_POWERUPS: readonly VfxPowerupKind[] = ['windowRestore', 'randomRestore', 'trayRestore', 'hourglass'];

const NOOP_LABEL: CocosLabelLike = {
  setText(): void { /* noop */ },
  setPosition(): void { /* noop */ },
  setFontSize(): void { /* noop */ },
  setColor(): void { /* noop */ },
  setAlign(): void { /* noop */ },
  setVisible(): void { /* noop */ },
};

const NOOP_LABELS: CocosLabelSource = {
  acquire: () => NOOP_LABEL,
  releaseAll(): void { /* noop */ },
};

@ccclass('VfxLabController')
export class VfxLabController extends Component {
  private _director: BeadsVfxDirector | null = null;
  private _hudLabel: Label | null = null;
  private _boardGroup: Node | null = null;
  private _renderer: CocosRenderModelRenderer | null = null;
  private _builder: RenderModelBuilder | null = null;
  private _carrier: CocosBlitCarrierLike | null = null;
  private _bgBtnLabel: Label | null = null;
  private _styleBtnLabel: Label | null = null;
  private _beadColorBtnLabel: Label | null = null;
  private _abBtnLabel: Label | null = null;
  private _pawBtnLabel: Label | null = null;

  private _theme: VfxThemeId = 'classic';
  private _bgIdx = 0; // 默认 0 = #F1E8D8 暖米棉纸真机底
  private _styleIdx = 0;
  private _beadColorIdx = 2; // 默认饱和红，循环 纯黑/纯白/饱和红
  private _timeScale = 1.0;
  private _paused = false;
  private _stressActive = false;
  private _stressTimerMs = 0;
  private _stressStep = 0;
  private _triggerCount = 0;
  private _squashMs = 0;
  private _carrierWarmupDone = false;
  private _extraRefreshTimerMs = 1200;

  private _activeScript: readonly ScriptCue[] | null = null;
  private _scriptElapsedMs = 0;
  private _scriptCursor = 0;
  private _lastCueLabel = 'Idle';
  private _powerupCycleIdx = 0;

  private readonly _reusableEvent: VfxEmitEvent = createVfxEmitEvent();
  private readonly _tmpTouchPos = new Vec3();
  private readonly _tmpLocalPos = new Vec3();
  private readonly _hudDarkColor = new Color(62, 42, 30, 255);
  private readonly _hudLightColor = new Color(255, 240, 210, 255);

  onLoad(): void {
    profiler?.hideStats?.();
    this._director = this.getComponent(BeadsVfxDirector) ?? this.node.addComponent(BeadsVfxDirector);
    // 实验室默认锁定 T3 极致档，防止编辑器预览启动卡顿触发 Governor 自动降到 T0 而屏蔽道具/单色波
    this._director.setTierOverride(3);
    this._buildRealStage();
    this._buildControls();
    this._redrawStage();
    void this._director.prewarmTheme(this._theme);
  }

  private _buildRealStage(): void {
    const stage = new Node('VfxLab_Stage');
    stage.layer = this.node.layer;
    const ui = stage.addComponent(UITransform);
    ui.setContentSize(750, 1334);

    // 底层：真实桌面底色 + 台面垫程序化肌理（back: true 恒压在珠面之下）
    const backNode = new Node('VfxLab_BackGraphics');
    backNode.layer = this.node.layer;
    backNode.addComponent(UITransform).setContentSize(750, 1334);
    const backGraphics = backNode.addComponent(Graphics);
    stage.addChild(backNode);

    const uiLayer = new Node('VfxLab_BlitLayerUI');
    uiLayer.layer = this.node.layer;
    uiLayer.addComponent(UITransform).setContentSize(750, 1334);
    stage.addChild(uiLayer);

    // 棋盘与珠面容器（置于托盘 9-slice 之上，承载真实 BlitLayer 珠面贴图 + 矢量回退层，支持落豆轻压反馈）
    const boardGroup = new Node('VfxLab_BoardGroup');
    boardGroup.layer = this.node.layer;
    boardGroup.addComponent(UITransform).setContentSize(750, 1334);
    stage.addChild(boardGroup);
    this._boardGroup = boardGroup;

    const blitLayer = new Node('VfxLab_BlitLayer');
    blitLayer.layer = this.node.layer;
    blitLayer.addComponent(UITransform).setContentSize(750, 1334);
    boardGroup.addChild(blitLayer);

    const mainNode = new Node('VfxLab_MainGraphics');
    mainNode.layer = this.node.layer;
    mainNode.addComponent(UITransform).setContentSize(750, 1334);
    const mainGraphics = mainNode.addComponent(Graphics);
    boardGroup.addChild(mainNode);

    // 接入真机同款 BeadsBlitCarrier（加载 mainres / textures 真实珠面 mask 与 9-slice 暖木托盘）
    const carrier = maybeCreateBeadsBlitCarrier(blitLayer, uiLayer);
    this._carrier = carrier;
    const warmup = (carrier as { warmupPromise?: Promise<number> | null } | null)?.warmupPromise;
    if (warmup) {
      void warmup.then(() => {
        this._carrierWarmupDone = true;
        this._extraRefreshTimerMs = 900;
        if (this.isValid) this._redrawStage();
      });
    }

    const viewport = new Viewport(750, 1334);
    const colors = createColorFactory((r, g, b, a) => new Color(r, g, b, a));
    this._builder = new RenderModelBuilder(750, 1334, { reuseCommands: true });
    this._renderer = new CocosRenderModelRenderer(mainGraphics, NOOP_LABELS, colors, viewport, {
      convertToCenteredOrigin: true,
      backGraphics,
      blitCarrier: carrier ?? undefined,
    });

    stage.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
      const loc = e.getUILocation();
      this._tmpTouchPos.set(loc.x, loc.y, 0);
      ui.convertToNodeSpaceAR(this._tmpTouchPos, this._tmpLocalPos);
      this._playBoardSquash();
      this.triggerEvent('impact', this._tmpLocalPos.x + 375, 667 - this._tmpLocalPos.y, 2);
    });
    this.node.addChild(stage);
    stage.setSiblingIndex(0);
  }

  private _redrawStage(): void {
    const builder = this._builder;
    const renderer = this._renderer;
    if (!builder || !renderer) return;

    const bg = BG_PRESETS[this._bgIdx];
    const skin = bg.skin;
    const palette = skin ? skin.tokens : DEFAULT_PALETTE;
    const styleId = BEAD_STYLES[this._styleIdx].id;
    const bgHex = skin
      ? skin.tokens.background
      : `#${bg.r.toString(16).padStart(2, '0')}${bg.g.toString(16).padStart(2, '0')}${bg.b.toString(16).padStart(2, '0')}`;

    builder.begin(bgHex);
    // 1. 真实桌面垫背景肌理（back: true 恒压珠面之下）
    if (skin && skin.pattern !== 'none') {
      drawTableMatSurface(builder, skin, 0, 0, 750, 1334, true, false, 1);
    }

    // 2. 真实拼豆盘面底衬框（中心 = 框架坐标 (375, 817) ⇔ Cocos 本地 (0, +150) ⇔ VFX (375, 517)）
    const boardX = 125;
    const boardY = 567;
    const boardW = 500;
    const boardH = 500;
    builder.rect(boardX, boardY, boardW, boardH, {
      fill: palette.panel,
      stroke: palette.panelBorder,
      lineWidth: 3,
      radius: 20,
      back: true,
    });

    // 3. 9×9 真实拼豆盘面（目标格底 tile + 真实空槽 + 真实珠面 mask / 矢量）
    const pitch = 50;
    const cellSize = 46;
    const startX = 375 - 4 * pitch;
    const startY = 817 - 4 * pitch;
    for (let r = 0; r < 9; r++) {
      const row = LAB_PATTERN_9X9[r];
      for (let c = 0; c < 9; c++) {
        const val = row[c];
        if (val === 0) continue;
        const cx = startX + c * pitch;
        const cy = startY + r * pitch;
        const colorIdx = Math.abs(val);
        const tilePainted = drawTargetTile(builder, cx, cy, colorIdx, DEMO_BEAD_INKS, pitch, {
          maskGauge: 'holed',
          styleId,
        });
        if (val > 0) {
          drawFilledBead(builder, cx, cy, colorIdx, {
            size: cellSize,
            targetColorIdx: colorIdx,
            inks: DEMO_BEAD_INKS,
            styleId,
            maskGauge: 'holed',
          });
        } else {
          drawEmptySocket(builder, cx, cy, palette, cellSize, colorIdx, DEMO_BEAD_INKS, tilePainted, 0, {
            maskGauge: 'holed',
            styleId,
          });
        }
      }
    }

    // 4. 真实暖木托盘（框架坐标中心 (375, 536) ⇔ Cocos 本地 (0, -131) ⇔ VFX (375, 798)）
    const trayX = 135;
    const trayY = 494;
    const trayW = 480;
    const trayH = 82;
    const uiFx = uiTintFxForSkin(skin?.id);
    if (menuBitmapReady(MENU_TEXTURES.trayOuter9s)) {
      builder.blit(MENU_TEXTURES.trayOuter9s, trayX, trayY, trayW, trayH, { fx: uiFx.trayOuter });
    } else {
      builder.rect(trayX, trayY, trayW, trayH, {
        fill: uiFx.tokens.woodFrameTint,
        stroke: palette.panelBorder,
        lineWidth: 2,
        radius: 16,
        back: true,
      });
    }
    if (menuBitmapReady(MENU_TEXTURES.trayInner9s)) {
      builder.blit(MENU_TEXTURES.trayInner9s, trayX + 14, trayY + 12, trayW - 28, trayH - 24, { fx: uiFx.trayInner });
    } else {
      builder.rect(trayX + 14, trayY + 12, trayW - 28, trayH - 24, {
        fill: palette.slot,
        stroke: palette.slotBorder,
        lineWidth: 2,
        radius: 12,
        back: true,
      });
    }
    for (let i = 0; i < TRAY_SAMPLE_COLORS.length; i++) {
      const tx = 195 + i * 72;
      const ty = 535;
      drawFilledBead(builder, tx, ty, TRAY_SAMPLE_COLORS[i], {
        size: 44,
        inks: DEMO_BEAD_INKS,
        styleId,
        maskGauge: 'holed',
      });
    }

    renderer.draw(builder.endLive());
    if (this._hudLabel) this._hudLabel.color = bg.isLight ? this._hudDarkColor : this._hudLightColor;
  }

  private _buildControls(): void {
    const hudNode = new Node('VfxLab_Hud');
    hudNode.layer = this.node.layer;
    hudNode.setPosition(0, 612, 0);
    hudNode.addComponent(UITransform).setContentSize(724, 96);
    const hudLabel = hudNode.addComponent(Label);
    hudLabel.fontSize = 19;
    hudLabel.lineHeight = 25;
    hudLabel.color = this._hudDarkColor;
    hudLabel.string = 'VfxLab v2 Initializing...';
    this._hudLabel = hudLabel;
    this.node.addChild(hudNode);

    const panel = new Node('VfxLab_Panel');
    panel.layer = this.node.layer;
    panel.setPosition(0, -458, 0);
    this.node.addChild(panel);

    // 第 1 排（y=+224）：真实台面垫 / 珠面材质 / 三极端豆色 / A/B 对照 / 猫爪
    this._bgBtnLabel = this._addButton(panel, '底色:暖米棉纸', -280, 224, 146, () => {
      this._bgIdx = (this._bgIdx + 1) % BG_PRESETS.length;
      if (this._bgBtnLabel) this._bgBtnLabel.string = `底色:${BG_PRESETS[this._bgIdx].label}`;
      this._redrawStage();
    });
    this._styleBtnLabel = this._addButton(panel, '珠面:四棱晶豆', -132, 224, 138, () => {
      this._styleIdx = (this._styleIdx + 1) % BEAD_STYLES.length;
      const st = BEAD_STYLES[this._styleIdx];
      if (this._styleBtnLabel) this._styleBtnLabel.string = `珠面:${st.label}`;
      this._director?.setBeadStyle(st.id);
      this._redrawStage();
    });
    this._beadColorBtnLabel = this._addButton(panel, '豆色:饱和红', 10, 224, 134, () => {
      this._beadColorIdx = (this._beadColorIdx + 1) % EXTREME_BEAD_COLORS.length;
      const bc = EXTREME_BEAD_COLORS[this._beadColorIdx];
      if (this._beadColorBtnLabel) this._beadColorBtnLabel.string = `豆色:${bc.label}`;
    });
    this._abBtnLabel = this._addButton(panel, '模式:午后工坊', 152, 224, 140, () => {
      if (!this._director) return;
      const next = !this._director.legacyAdditiveMode;
      this._director.setLegacyAdditiveMode(next);
      if (this._abBtnLabel) this._abBtnLabel.string = next ? '模式:旧Additive' : '模式:午后工坊';
    });
    this._pawBtnLabel = this._addButton(panel, '猫爪:ON', 292, 224, 126, () => {
      if (!this._director) return;
      const next = !this._director.catPawEasterEggEnabled;
      this._director.setCatPawEasterEggEnabled(next);
      if (this._pawBtnLabel) this._pawBtnLabel.string = next ? '猫爪:ON' : '猫爪:OFF';
    });

    // 第 2 排（y=+170）：3 套 §8 验收连播剧本钮
    this._addButton(panel, '剧本A:高频连点', -235, 170, 220, () => this._startScript(SCRIPT_A_DAILY));
    this._addButton(panel, '剧本B:20颗满批', 0, 170, 220, () => this._startScript(SCRIPT_B_BATCH20));
    this._addButton(panel, '剧本C:烫豆过关', 235, 170, 220, () => this._startScript(SCRIPT_C_FINALE));

    // 第 3 排（y=+116）：四道具一键触发
    const powerups: ReadonlyArray<{ label: string; kind: VfxPowerupKind }> = [
      { label: '熨贴片', kind: 'windowRestore' },
      { label: '抖豆筛', kind: 'randomRestore' },
      { label: '扫豆刷', kind: 'trayRestore' },
      { label: '定格沙漏', kind: 'hourglass' },
    ];
    for (let i = 0; i < powerups.length; i++) {
      const pu = powerups[i];
      this._addButton(panel, pu.label, -255 + i * 170, 116, 158, () => this.triggerPowerup(pu.kind));
    }

    // 第 4–5 排（y=+62 / +10）：8 事件触发按钮
    for (let i = 0; i < LAB_EVENTS.length; i++) {
      const kind = LAB_EVENTS[i];
      this._addButton(panel, kind, -255 + (i % 4) * 170, 62 - Math.floor(i / 4) * 52, 158, () => {
        if (kind === 'powerup-sweep') {
          const nextKind = LAB_POWERUPS[this._powerupCycleIdx % LAB_POWERUPS.length];
          this._powerupCycleIdx++;
          this.triggerPowerup(nextKind);
        } else if (kind === 'flight-start') {
          this.triggerEvent(kind, 267, 798, 2, 375, 517);
        } else {
          this.triggerEvent(kind, 375, 517, kind === 'combo' ? 4 : 2);
        }
      });
    }

    // 第 6 排（y=-44）：主题 / 压测 / 暂停 / 单步 / 倍速
    this._addButton(panel, '主题:切换', -275, -44, 130, () => {
      this._theme = this._theme === 'classic' ? 'window-sakura' : 'classic';
      if (this._director) void this._director.switchTheme(this._theme);
    });
    this._addButton(panel, '压测:12/s', -135, -44, 130, () => {
      this._stressActive = !this._stressActive;
      this._stressTimerMs = 0;
    });
    this._addButton(panel, '暂停', -10, -44, 96, () => {
      this._paused = !this._paused;
      this._director?.setPaused(this._paused);
    });
    this._addButton(panel, '单步', 92, -44, 88, () => {
      this._paused = true;
      this._director?.setPaused(true);
      this._director?.stepOnce(16.67);
    });
    for (let i = 0; i < LAB_SPEEDS.length; i++) {
      const sp = LAB_SPEEDS[i];
      this._addButton(panel, `${sp}x`, 186 + i * 74, -44, 68, () => {
        this._paused = false;
        this._timeScale = sp;
        this._director?.setPaused(false);
        this._director?.setTimeScale(sp);
      });
    }

    // 第 7 排（y=-98）：T3~T0 + Auto
    const tiers: Array<{ label: string; value: VfxQualityTier | null }> = [
      { label: 'T3', value: 3 }, { label: 'T2', value: 2 },
      { label: 'T1', value: 1 }, { label: 'T0', value: 0 }, { label: 'Auto', value: null },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      this._addButton(panel, t.label, -240 + i * 120, -98, 108, () => {
        this._director?.setTierOverride(t.value);
      });
    }
  }

  private _addButton(
    parent: Node, text: string, x: number, y: number, w: number, onClick: () => void,
  ): Label {
    const btnNode = new Node(`Btn_${text}`);
    btnNode.layer = parent.layer;
    btnNode.setPosition(x, y, 0);
    btnNode.addComponent(UITransform).setContentSize(w, 42);
    const g = btnNode.addComponent(Graphics);
    g.fillColor = new Color(92, 66, 48, 228);
    g.roundRect(-w * 0.5, -21, w, 42, 8);
    g.fill();

    const lblNode = new Node('Label');
    lblNode.layer = parent.layer;
    lblNode.addComponent(UITransform).setContentSize(w - 8, 36);
    const lbl = lblNode.addComponent(Label);
    lbl.fontSize = 15;
    lbl.lineHeight = 19;
    lbl.color = new Color(255, 244, 225, 255);
    lbl.string = text;
    btnNode.addChild(lblNode);

    btnNode.addComponent(Button);
    btnNode.on(Button.EventType.CLICK, onClick);
    parent.addChild(btnNode);
    return lbl;
  }

  private _startScript(cues: readonly ScriptCue[]): void {
    this._activeScript = cues;
    this._scriptElapsedMs = 0;
    this._scriptCursor = 0;
  }

  private _playBoardSquash(): void {
    this._squashMs = 140;
  }

  triggerEvent(kind: VfxEventKind, x = 375, y = 517, tier = 2, toX = 375, toY = 517, stage?: number, flightOrder = 0, beadCount = 1, neighborMask = 0): void {
    if (!this._director) return;
    const ev = resetVfxEmitEvent(this._reusableEvent, kind);
    ev.x = x; ev.y = y; ev.toX = toX; ev.toY = toY;
    ev.cellSize = 50;
    const injectBead = kind === 'flight-start' || kind === 'impact' || kind === 'color-wave';
    ev.colorHex = injectBead
      ? EXTREME_BEAD_COLORS[this._beadColorIdx].hex
      : (this._theme === 'window-sakura' ? '#FF9EB8' : '#D99438');
    ev.tier = tier; ev.stage = stage ?? (kind === 'iron-finale' ? 0 : 1);
    ev.flightOrder = flightOrder; ev.beadCount = beadCount; ev.neighborMask = neighborMask;
    ev.rectX = 125; ev.rectY = 267; ev.rectW = 500; ev.rectH = 500;
    if (this._director.emit(ev, BEAD_STYLES[this._styleIdx].id)) {
      this._triggerCount++;
    } else {
      this._lastCueLabel = `${kind}(T0拦截)`;
    }
  }

  triggerPowerup(kind: VfxPowerupKind): void {
    if (!this._director) return;
    const ev = fillPowerupVfxEvent(this._reusableEvent, {
      powerupKind: kind,
      x: kind === 'hourglass' ? 615 : 375,
      y: kind === 'trayRestore' ? 798 : kind === 'hourglass' ? 980 : 517,
      toX: 375,
      toY: kind === 'hourglass' ? 120 : 517,
      rectW: kind === 'windowRestore' ? 300 : 0,
      rectH: kind === 'windowRestore' ? 300 : 0,
      radiusPx: 3,
      beadCount: kind === 'hourglass' ? 0 : 6,
      freezeSec: kind === 'hourglass' ? 15 : 0,
      durationMs: kind === 'hourglass' ? 680 : kind === 'windowRestore' ? 650 : kind === 'randomRestore' ? 620 : 560,
    });
    if (this._director.emit(ev, BEAD_STYLES[this._styleIdx].id)) {
      this._triggerCount++;
    } else {
      this._lastCueLabel = `${kind}(T0拦截)`;
    }
  }

  update(dt: number): void {
    const dtMs = dt * 1000;
    // 分包扩展珠面（jelly / pearl / celadon-crackle）与 9-slice 托盘后台异步加载完后自动刷新一次
    if (this._carrierWarmupDone && this._extraRefreshTimerMs > 0) {
      this._extraRefreshTimerMs -= dtMs;
      if (this._extraRefreshTimerMs <= 0) this._redrawStage();
    }

    if (this._squashMs > 0 && this._boardGroup) {
      this._squashMs = Math.max(0, this._squashMs - dtMs);
      const t = 1 - this._squashMs / 140;
      const sx = 1 + 0.018 * Math.sin(t * Math.PI);
      const sy = 1 - 0.015 * Math.sin(t * Math.PI);
      this._boardGroup.setScale(sx, sy, 1);
    }

    if (this._activeScript && !this._paused) {
      this._scriptElapsedMs += dtMs * this._timeScale;
      while (this._scriptCursor < this._activeScript.length) {
        const cue = this._activeScript[this._scriptCursor];
        if (this._scriptElapsedMs < cue.atMs) break;
        this._scriptCursor++;
        this._lastCueLabel = cue.label ?? cue.kind;
        if (cue.powerup) {
          this.triggerPowerup(cue.powerup);
        } else {
          if (cue.kind === 'impact') this._playBoardSquash();
          this.triggerEvent(cue.kind, cue.x ?? 375, cue.y ?? 517, cue.tier ?? 2, cue.toX ?? 375, cue.toY ?? 517, cue.stage, cue.flightOrder ?? 0, cue.beadCount ?? 1, cue.neighborMask ?? 0);
        }
      }
      if (this._scriptCursor >= this._activeScript.length) this._activeScript = null;
    }

    if (this._stressActive && !this._paused) {
      this._stressTimerMs += dtMs;
      const intervalMs = 1000 / 12;
      while (this._stressTimerMs >= intervalMs) {
        this._stressTimerMs -= intervalMs;
        const idx = this._stressStep++;
        const x = 180 + ((idx * 97) % 390);
        const y = 340 + ((idx * 71) % 350);
        this.triggerEvent('impact', x, y, 2);
        if (idx % 6 === 0) this.triggerEvent('combo', x, y, 4);
        if (idx % 24 === 0) this.triggerEvent('victory-finale', 375, 517, 4);
      }
    }

    if (this._hudLabel && this._director) {
      const s = this._director.getHudStats();
      const modeStr = s.legacyAdditive ? 'LegacyAdd' : 'Workshop';
      const pawStr = s.catPawEnabled ? 'ON' : 'OFF';
      const artTag = this._carrierWarmupDone ? 'RealTint' : 'Vector';
      this._hudLabel.string =
        `Bg:${BG_PRESETS[this._bgIdx].label} | ${modeStr} | T${s.tier} | ${this._timeScale}x | Paw:${pawStr} | ${s.beadStyle}(${artTag})\n` +
        `FPS:${s.fps} P90:${s.p90Ms}ms | DC:${s.drawCalls} | Ptc:${s.activeParticles} | Rib:${s.ribbonInUse}/24 | ${this._lastCueLabel} #${this._triggerCount}`;
    }
  }
}
