/**
 * Block Blast browser dev harness.
 *
 * Boots `createBlockBlastGame()` through the real `@wxgame/framework` `App` +
 * `Canvas2DRenderer` composition root — the exact same `Game` contract that
 * Cocos Creator `BlockBlastBootstrap` will mount on WeChat Mini Game.
 */

import {
  App,
  Canvas2DRenderer,
  DevConsolePlugin,
  ErrorMonitorPlugin,
  PerfTelemetryPlugin,
  RenderPipeline,
} from '@wxgame/framework';
import {
  BOARD_SIZE,
  DESIGN_H,
  DESIGN_W,
  createBlockBlastGame,
} from '../../games/block-blast/src/index.js';

function must<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`block-blast harness: missing element "${selector}"`);
  return el;
}

const params = new URLSearchParams(window.location.search);
if (/^(off|0|false)$/i.test(params.get('hud') ?? '')) {
  document.body?.classList?.add('hud-off');
}

const canvas = must<HTMLCanvasElement>('#stage');
const rawCtx = canvas.getContext('2d');
if (!rawCtx) throw new Error('block-blast harness: 2D canvas context unavailable');
const ctx: CanvasRenderingContext2D = rawCtx;
const hud = must<HTMLDivElement>('#hud');
const helpPanel = must<HTMLDivElement>('#help');

// Hide breakout/beads level buttons (L1..L5) which do not apply to endless Block Blast.
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-level]')) {
  btn.style.display = 'none';
}

const game = createBlockBlastGame({
  seed: params.get('seed') ?? 'block-blast-harness',
  fresh: params.get('fresh') === '1',
  showDebugSkinControls: params.get('debugSkins') === '1',
});

const app = new App({
  game,
  designWidth: DESIGN_W,
  designHeight: DESIGN_H,
  dynamicHeight: true,
  seed: params.get('seed') ?? 'block-blast-harness',
  plugins: [new ErrorMonitorPlugin(), new PerfTelemetryPlugin(), new DevConsolePlugin()],
});

const dpr = Math.min(window.devicePixelRatio || 1, 2);
const renderer = new Canvas2DRenderer(ctx, app.viewport, { pixelRatio: dpr });
app.setRenderer(new RenderPipeline({ target: renderer }));

function fitCanvas(): void {
  const cssW = Math.max(1, window.innerWidth);
  const cssH = Math.max(1, window.innerHeight);
  canvas.width = Math.max(1, Math.floor(cssW * dpr));
  canvas.height = Math.max(1, Math.floor(cssH * dpr));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  app.resize(cssW, cssH);
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

function pushPointer(event: PointerEvent, phase: 'down' | 'move' | 'up' | 'cancel'): void {
  app.input.push({
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    phase,
    time: performance.now(),
  });
}

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture?.(event.pointerId);
  pushPointer(event, 'down');
  event.preventDefault();
});
canvas.addEventListener('pointermove', (event) => pushPointer(event, 'move'));
canvas.addEventListener('pointerup', (event) => pushPointer(event, 'up'));
canvas.addEventListener('pointercancel', (event) => pushPointer(event, 'cancel'));
canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

must<HTMLButtonElement>('#restart').addEventListener('click', () => {
  game.restartRun();
});

must<HTMLButtonElement>('#help-toggle').addEventListener('click', () => {
  helpPanel.classList.toggle('show');
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'h' || event.key === 'H') {
    helpPanel.classList.toggle('show');
  } else if (event.key === 'r' || event.key === 'R') {
    game.restartRun();
  } else if (event.key === 'f' || event.key === 'F') {
    game.refreshTray();
  }
});

function refreshHud(): void {
  const s = game.snapshot;
  const emptyCells = s.board.reduce((acc, row) => acc + row.filter((v) => v === 0).length, 0);
  const emptyPct = Math.round((emptyCells / (BOARD_SIZE * BOARD_SIZE)) * 100);
  hud.textContent =
    `[block-blast · framework] score ${s.score} · best ${s.bestScore} · combo ×${s.combo} · ` +
    `round ${s.round} · phase ${s.pacingPhase} · empty ${emptyPct}% · ` +
    `revives ${s.revivesUsed}/${s.maxRevivesPerRun}` +
    (s.isGameOver ? ' · GAME OVER' : '');
  requestAnimationFrame(refreshHud);
}

app.start();
requestAnimationFrame(refreshHud);

Object.assign(window as unknown as Record<string, unknown>, {
  __blockBlast: { app, game, fitCanvas },
});
