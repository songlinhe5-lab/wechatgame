/**
 * [WXG-T-1156] 相机与盘面触摸的跨相位门禁（spec `beads-camera-phase-gate` §6 P1–P8）。
 *
 * 缺陷（Q2 裁定 = bug，用户 2026-12-03）：`InputRouter.readFrame` 相位无关地调用
 * `sliderHeld / boardHeld / releaseTap`，而控制器三条「按住中」路径不查 `playing`
 * ⇒ PLAYING 中开始的捏合 / 拖动 / 按住 / 滑杆拖拽在相位切走后仍然生效，违反
 * `input-control.md` 第 124 行「非 PLAYING 相位：相机旁路」与 §2.3 状态门禁。
 *
 * 夹具口径：
 * - 22×17 大盘（fit<1，恒等档下仍可放大 ⇒ 捏合张合必动 zoom；同 `board-camera.test.ts` 的 `bigTestLevel`）；
 * - 输入一律走 `gframe` 真输入链（K-038）；
 * - 相位切换 = `h.game.onPause()`（PAUSED）/ `burnToRemaining(h, 0)`（GAME_OVER）；
 * - 每条带「PLAYING 中同样操作会生效」的正向对照腿，防假绿（K-089）。
 *
 * ⚠ P5 说明：`ZOOM_CONTROLS_VISIBLE = false`（WXG-T-462 用户裁定，控件条整条隐藏）
 * ⇒ `zoomHit` 恒 null，滑轨经真链不可达；本单滑杆腿以私有写 `_zoomSliderDrag = true`
 * 直接钉「拖拽态在场」这一前置（私有读取判例同 `cameraOf`，spec tasks 1.1 授权沿用）。
 */
import { describe, expect, it } from 'vitest';
import {
  createBeadsHarness,
  simpleTestLevel,
  burnToRemaining,
  type Harness,
} from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import {
  BOARD_TAP_MOVE_THRESHOLD,
  DESIGN_W,
  LEVEL_TIME_MIN,
  PUZZLE_BAND,
  type BoardCamera,
} from '../src/config/tuning.js';
import { pausePanelLayout, rectContains } from '../src/systems/pause-panel.js';
import { failPanelLayout } from '../src/systems/fail-panel.js';

const STEP_S = 1 / 60;
const BC = 22;
const BR = 17;
const bandMid = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;

/** 一帧完整固定步（与 `board-camera.test.ts::gframe` 同形；本单 ⛔ 不 import 该文件）。 */
function gframe(
  h: Harness,
  samples: Array<{ id: number; x: number; y: number; phase: 'down' | 'move' | 'up' }>,
): void {
  h.input.beginFrame();
  for (const s of samples) h.input.push({ ...s, time: 0 });
  h.game.update(STEP_S);
  h.input.endFrame(STEP_S);
}

function gscreen(h: Harness, designX: number, designY: number): { x: number; y: number } {
  const s = { x: 0, y: 0 };
  h.services.viewport.designToScreen(s, designX, designY);
  return s;
}

function cameraOf(game: BeadsGame): BoardCamera {
  return (game as unknown as { _board: { camera: BoardCamera } })._board.camera;
}

/** 控制器只读面（私有读取判例，同 `board-camera.test.ts::ctrlOf`）。 */
function ctrlOf(game: BeadsGame): { state: string; glideSpeed: number; pinchDist0: number } {
  return (
    game as unknown as {
      _board: { state: string; glideSpeed: number; pinchDist0: number };
    }
  )._board;
}

/** P5 前置：私有写滑杆拖拽态（`ZOOM_CONTROLS_VISIBLE=false` ⇒ 真链不可达轨道，见文件头 ⚠）。 */
function forceSliderDrag(game: BeadsGame, on: boolean): void {
  (game as unknown as { _board: { _zoomSliderDrag: boolean } })._board._zoomSliderDrag = on;
}

/** 顶格档 + 1 行大盘（fit<1）；写法同 `board-camera.test.ts::bigTestLevel`。 */
function bigTestLevel(): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    id: 95,
    cols: BC,
    rows: BR,
    time: LEVEL_TIME_MIN,
    pattern: Array.from({ length: BR }, () => '123'.repeat(BC).slice(0, BC)),
  });
}

const gateHarness = (key: string): Harness =>
  createBeadsHarness({ noAssemble: true, levels: [bigTestLevel()], saveKey: `wxgame.beads.test.${key}` });

/** 暂停面板「继续」钮矩形中心（design 坐标）。 */
function resumeCenter(): { x: number; y: number } {
  const b = pausePanelLayout('normal').buttons.find((v) => v.id === 'resume');
  if (!b) throw new Error('前置：暂停面板无 resume 钮');
  return { x: (b.rect.xMin + b.rect.xMax) / 2, y: (b.rect.yMin + b.rect.yMax) / 2 };
}

/**
 * 失败面板「重试」钮矩形与 `PUZZLE_BAND` 的交集内落点（与 `hitFailPanel` 同档源）。
 * ⚠ 不用矩形「中心」：`reviveAvailable=true` 档（586 牌高）retry y∈[464,601]，
 * 中心 532.5 在带外；带重叠区 = y∈[560,601]（spec 侦察的 555–692 是 retryOnly 档）。
 * 取交集内一点即可同时满足「钮矩形内」+「盘面起手域」两个前置。
 */
function retryBandPoint(game: BeadsGame): { x: number; y: number } {
  const avail = (game as unknown as { _reviveAvailable(): boolean })._reviveAvailable();
  const b = failPanelLayout(avail).buttons.find((v) => v.id === 'retry');
  if (!b) throw new Error('前置：失败面板无 retry 钮');
  const y = Math.max(b.rect.yMin, PUZZLE_BAND.yMin) + 10;
  if (y >= Math.min(b.rect.yMax, PUZZLE_BAND.yMax)) {
    throw new Error('前置：retry 矩形与 PUZZLE_BAND 无交集，泄漏几何不成立');
  }
  return { x: (b.rect.xMin + b.rect.xMax) / 2, y };
}

describe('[WXG-T-1156] 跨相位门禁：进行中触摸切相位即取消（input-control L124 / §2.3）', () => {
  it('P1 捏合进行中 onPause：首帧起 state=idle、pinchDist0=0、camera 逐位冻结；对照=不切相位 zoom 必变', () => {
    const h = gateHarness('t1156-p1');
    const gl = ctrlOf(h.game);
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    expect(gl.state, '前置：双指在场 ⇒ pinching').toBe('pinching');
    gframe(h, [{ id: 2, x: p2.x + 40, y: p2.y, phase: 'move' }]);
    expect(cameraOf(h.game).zoom, '前置：本帧确实缩放过（⛔ 空转）').not.toBe(1);
    h.game.onPause();
    expect(h.game.phase).toBe('paused');
    const frozen = { ...cameraOf(h.game) };
    for (let i = 1; i <= 3; i++) {
      gframe(h, [
        { id: 1, x: p1.x - i * 30, y: p1.y, phase: 'move' },
        { id: 2, x: p2.x + 40 + i * 30, y: p2.y, phase: 'move' },
      ]);
      expect(gl.state, `切相位后第 ${i} 帧已取消`).toBe('idle');
      expect(gl.pinchDist0, `切相位后第 ${i} 帧锚距已清`).toBe(0);
      expect(cameraOf(h.game), `暂停期第 ${i} 帧相机逐位不变`).toEqual(frozen);
    }
    gframe(h, [{ id: 1, x: p1.x - 90, y: p1.y, phase: 'up' }]);
    gframe(h, [{ id: 2, x: p2.x + 130, y: p2.y, phase: 'up' }]);
    expect(cameraOf(h.game), '取消后抬手不产生任何相机副作用').toEqual(frozen);
    // 正向对照：不切相位，同样张合 ⇒ zoom 必变（防「捏合本来就不生效」式假绿）。
    const h2 = gateHarness('t1156-p1-ctrl');
    gframe(h2, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h2, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    gframe(h2, [{ id: 2, x: p2.x + 40, y: p2.y, phase: 'move' }]);
    const z0 = cameraOf(h2.game).zoom;
    gframe(h2, [{ id: 2, x: p2.x + 120, y: p2.y, phase: 'move' }]);
    expect(cameraOf(h2.game).zoom, '对照：PLAYING 中继续张开 ⇒ zoom 变化').not.toBe(z0);
  });

  it('P2 拖动进行中 onPause：继续拖动相机冻结、抬手不进 gliding 且后续帧不动、零派发；对照=PLAYING 拖动必移相机', () => {
    const h = gateHarness('t1156-p2');
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    const p = gscreen(h, DESIGN_W / 2, bandMid);
    expect(40, '前置：每帧位移越 tap 阈').toBeGreaterThan(BOARD_TAP_MOVE_THRESHOLD);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 4; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    expect(gl.state, '前置：已进 panning').toBe('panning');
    h.game.onPause();
    const frozen = { ...cameraOf(h.game) };
    for (let i = 1; i <= 3; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
      expect(cameraOf(h.game), `暂停期继续拖动第 ${i} 帧相机逐位不变`).toEqual(frozen);
    }
    gframe(h, [{ id: 1, x, y: p.y, phase: 'up' }]);
    expect(gl.state, '取消后抬手不得转 gliding').not.toBe('gliding');
    gframe(h, []);
    gframe(h, []);
    expect(cameraOf(h.game), '抬手后两帧相机仍逐位不变').toEqual(frozen);
    expect(h.count('board:selected'), '全程零派发').toBe(ev0);
    // 正向对照：不切相位，同样拖速 ⇒ offsetX 必变。
    const h2 = gateHarness('t1156-p2-ctrl');
    const p2 = gscreen(h2, DESIGN_W / 2, bandMid);
    gframe(h2, [{ id: 1, x: p2.x, y: p2.y, phase: 'down' }]);
    for (let i = 0; i < 4; i++) {
      gframe(h2, [{ id: 1, x: p2.x + (i + 1) * 40, y: p2.y, phase: 'move' }]);
    }
    expect(ctrlOf(h2.game).state).toBe('panning');
    expect(cameraOf(h2.game).offsetX, '对照：PLAYING 中拖动 ⇒ 相机平移').not.toBe(0);
  });

  it('P3 跨相位点击泄漏（PAUSED）：pendingTap 中 onPause 后原地抬手 ⇒ 仍 paused、零派发；对照=PAUSED 新按下同点抬起可恢复', () => {
    const c = resumeCenter();
    expect(rectContains(pausePanelLayout('normal').buttons.find((b) => b.id === 'resume')!.rect, c.x, c.y), '前置：中心在钮矩形内').toBe(true);
    expect(c.y >= PUZZLE_BAND.yMin && c.y <= PUZZLE_BAND.yMax, '前置：resume 中心落在 PUZZLE_BAND（泄漏几何成立）').toBe(true);
    const h = gateHarness('t1156-p3');
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    const p = gscreen(h, c.x, c.y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    expect(gl.state, '前置：盘面起手已登记 pendingTap').toBe('pendingTap');
    h.game.onPause();
    expect(h.game.phase).toBe('paused');
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(h.game.phase, '跨相位抬手不得提交点击（⛔ 不得误触「继续」）').toBe('paused');
    expect(h.count('board:selected'), '跨相位抬手零派发').toBe(ev0);
    // 正向对照：PAUSED 中「新」按下并同点抬起 ⇒ 恢复 playing（证明按钮本身可用、落点无歧义）。
    const h2 = gateHarness('t1156-p3-ctrl');
    h2.game.onPause();
    expect(h2.game.phase).toBe('paused');
    const p2 = gscreen(h2, c.x, c.y);
    gframe(h2, [{ id: 1, x: p2.x, y: p2.y, phase: 'down' }]);
    gframe(h2, [{ id: 1, x: p2.x, y: p2.y, phase: 'up' }]);
    expect(h2.game.phase, '对照：PAUSED 中新点击「继续」⇒ 回 playing').toBe('playing');
  });

  it('P4 跨相位点击泄漏（GAME_OVER）：pendingTap 中倒计时归零后原地抬手 ⇒ 仍 game-over、关卡未重开；对照=GAME_OVER 新按下同点抬起可重试', () => {
    const h = gateHarness('t1156-p4');
    // 仅重试档（_reviveCount=1）下底行「重试本关」热区（y∈[513,601]）与 PUZZLE_BAND 相交。
    (h.game as unknown as { _reviveCount: number })._reviveCount = 1;
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    const c = retryBandPoint(h.game);
    const avail = (h.game as unknown as { _reviveAvailable(): boolean })._reviveAvailable();
    expect(rectContains(failPanelLayout(avail).buttons.find((b) => b.id === 'retry')!.rect, c.x, c.y), '前置：落点在 retry 矩形内').toBe(true);
    expect(c.y >= PUZZLE_BAND.yMin && c.y <= PUZZLE_BAND.yMax, '前置：落点落在 PUZZLE_BAND（泄漏几何成立）').toBe(true);
    const p = gscreen(h, c.x, c.y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    expect(gl.state, '前置：盘面起手已登记 pendingTap').toBe('pendingTap');
    burnToRemaining(h, 0);
    expect(h.game.phase, '前置：已推到 game-over').toBe('game-over');
    const remaining0 = h.game.remaining;
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(h.game.phase, '跨相位抬手不得提交点击（⛔ 不得看不到失败面板就被重开）').toBe('game-over');
    expect(h.game.remaining, '关卡未重开（计时未复位）').toBe(remaining0);
    expect(h.count('board:selected'), '跨相位抬手零派发').toBe(ev0);
    // 正向对照：GAME_OVER 中「新」按下 retry 中心并抬起 ⇒ 回 playing（按钮本身可用）。
    const h2 = gateHarness('t1156-p4-ctrl');
    (h2.game as unknown as { _reviveCount: number })._reviveCount = 1;
    burnToRemaining(h2, 0);
    expect(h2.game.phase).toBe('game-over');
    const p2 = gscreen(h2, c.x, c.y);
    gframe(h2, [{ id: 1, x: p2.x, y: p2.y, phase: 'down' }]);
    gframe(h2, [{ id: 1, x: p2.x, y: p2.y, phase: 'up' }]);
    expect(h2.game.phase, '对照：GAME_OVER 中新点击「重试」⇒ 回 playing').toBe('playing');
  });

  it('P5 滑杆拖拽中 onPause：后续移动不改倍率、抬手后仍不改；对照=PLAYING 中拖拽倍率必变（⚠ 私有写拖拽态，见文件头）', () => {
    const h = gateHarness('t1156-p5');
    const p = gscreen(h, DESIGN_W / 2, bandMid);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    forceSliderDrag(h.game, true);
    gframe(h, [{ id: 1, x: p.x + 60, y: p.y, phase: 'move' }]);
    const z0 = cameraOf(h.game).zoom;
    expect(z0, '前置：PLAYING 拖拽已改倍率').not.toBe(1);
    h.game.onPause();
    const frozen = { ...cameraOf(h.game) };
    for (let i = 1; i <= 3; i++) {
      gframe(h, [{ id: 1, x: p.x + 60 + i * 50, y: p.y, phase: 'move' }]);
      expect(cameraOf(h.game), `暂停期沿轨道继续拖第 ${i} 帧倍率不变`).toEqual(frozen);
    }
    gframe(h, [{ id: 1, x: p.x + 210, y: p.y, phase: 'up' }]);
    gframe(h, []);
    expect(cameraOf(h.game), '抬手后相机仍逐位不变').toEqual(frozen);
    // 正向对照：不切相位，同一段轨道移动 ⇒ zoom 继续变化。
    const h2 = gateHarness('t1156-p5-ctrl');
    const p2 = gscreen(h2, DESIGN_W / 2, bandMid);
    gframe(h2, [{ id: 1, x: p2.x, y: p2.y, phase: 'down' }]);
    forceSliderDrag(h2.game, true);
    gframe(h2, [{ id: 1, x: p2.x + 60, y: p2.y, phase: 'move' }]);
    const z1 = cameraOf(h2.game).zoom;
    gframe(h2, [{ id: 1, x: p2.x + 160, y: p2.y, phase: 'move' }]);
    expect(cameraOf(h2.game).zoom, '对照：PLAYING 中继续拖 ⇒ zoom 变化').not.toBe(z1);
  });

  it('P6 取消后可正常恢复（不卡死）：抬手→真链「继续」回 PLAYING→单指拖动 / 双指捏合照常', () => {
    const h = gateHarness('t1156-p6');
    const gl = ctrlOf(h.game);
    const p = gscreen(h, DESIGN_W / 2, bandMid);
    // 先制造一次「拖动中切走相位再抬手」的取消（P2 同节奏）。
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 4; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    h.game.onPause();
    gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    expect(gl.state, '前置：暂停期首帧已取消').toBe('idle');
    gframe(h, [{ id: 1, x, y: p.y, phase: 'up' }]);
    // 真链点「继续」回 PLAYING。
    const c = resumeCenter();
    const pr = gscreen(h, c.x, c.y);
    gframe(h, [{ id: 1, x: pr.x, y: pr.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: pr.x, y: pr.y, phase: 'up' }]);
    expect(h.game.phase, '前置：真链恢复 playing').toBe('playing');
    // 新单指拖动 ⇒ pendingTap → panning、相机平移。
    const q = gscreen(h, DESIGN_W / 2, bandMid);
    gframe(h, [{ id: 1, x: q.x, y: q.y, phase: 'down' }]);
    expect(gl.state).toBe('pendingTap');
    const ox0 = cameraOf(h.game).offsetX;
    for (let i = 0; i < 4; i++) {
      gframe(h, [{ id: 1, x: q.x + (i + 1) * 40, y: q.y, phase: 'move' }]);
    }
    expect(gl.state, '恢复后拖动照常进 panning').toBe('panning');
    expect(cameraOf(h.game).offsetX, '恢复后平移生效').not.toBe(ox0);
    gframe(h, [{ id: 1, x: q.x + 160, y: q.y, phase: 'up' }]);
    // 新双指捏合 ⇒ pinching、zoom 变化。
    const a = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const b = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    gframe(h, [{ id: 1, x: a.x, y: a.y, phase: 'down' }]);
    gframe(h, [{ id: 2, x: b.x, y: b.y, phase: 'down' }]);
    expect(gl.state, '恢复后捏合照常进 pinching').toBe('pinching');
    const z0 = cameraOf(h.game).zoom;
    gframe(h, [{ id: 2, x: b.x + 60, y: b.y, phase: 'move' }]);
    expect(cameraOf(h.game).zoom, '恢复后缩放生效').not.toBe(z0);
  });

  it('P7 未进 PLAYING 的触摸不受影响（与 Base 口径一致）：非 PLAYING 新起触摸零改动；gliding 跨相位由 step 清速', () => {
    // a) PAUSED 中新起双指：state 保持 idle、相机不动（同 D1 口径，本单补独立腿）。
    const h = gateHarness('t1156-p7a');
    const gl = ctrlOf(h.game);
    h.game.onPause();
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const frozen = { ...cameraOf(h.game) };
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    expect(gl.state, '非 PLAYING 起手不进 pendingTap').toBe('idle');
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    for (let i = 1; i <= 2; i++) {
      gframe(h, [
        { id: 1, x: p1.x - i * 30, y: p1.y, phase: 'move' },
        { id: 2, x: p2.x + i * 30, y: p2.y, phase: 'move' },
      ]);
      expect(gl.state).toBe('idle');
      expect(cameraOf(h.game), `非 PLAYING 新触摸第 ${i} 帧相机不变`).toEqual(frozen);
    }
    // 正向对照：同手势在 PLAYING 中进 pinching 且 zoom 变化。
    const h2 = gateHarness('t1156-p7a-ctrl');
    gframe(h2, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h2, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    expect(ctrlOf(h2.game).state).toBe('pinching');
    gframe(h2, [{ id: 2, x: p2.x + 60, y: p2.y, phase: 'move' }]);
    expect(cameraOf(h2.game).zoom, '对照：PLAYING 中捏合生效').not.toBe(1);
    // b) gliding 中切走相位：step 既有护栏清速回 idle（⛔ 不经 _cancelGesture），相机随后不动。
    const h3 = gateHarness('t1156-p7b');
    const gl3 = ctrlOf(h3.game);
    const q = gscreen(h3, DESIGN_W / 2, bandMid);
    gframe(h3, [{ id: 1, x: q.x, y: q.y, phase: 'down' }]);
    for (let i = 1; i <= 4; i++) {
      gframe(h3, [{ id: 1, x: q.x + i * 60, y: q.y, phase: 'move' }]);
    }
    gframe(h3, [{ id: 1, x: q.x + 240, y: q.y, phase: 'up' }]);
    expect(gl3.state, '前置：快甩抬手 ⇒ gliding').toBe('gliding');
    const frozenB = { ...cameraOf(h3.game) };
    h3.game.onPause();
    gframe(h3, []);
    expect(gl3.state, '非 PLAYING 首帧 step 清速回 idle').toBe('idle');
    gframe(h3, []);
    gframe(h3, []);
    expect(cameraOf(h3.game), '清速后相机逐位不变（无人驾驶不起飞）').toEqual(frozenB);
  });
});
