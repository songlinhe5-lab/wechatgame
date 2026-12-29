# Tasks — `WXG-T-1474`（`beads-vfx-v11-wave3c-colorwave-and-finale-polish`）

> **一键复制给执行端 IDE（Trae / Qoder / Cursor / CodeBuddy）的启动指令**：
> ```text
> 请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1474（beads-vfx-v11-wave3c-colorwave-and-finale-polish：单色正位去孤立大环、过关礼花避文字与烫豆蒸汽/收光/落点精修）。
>
> 请先完整阅读以下规划三件套：
> - production/specs/beads-vfx-v11-wave3c-colorwave-and-finale-polish/spec.md
> - production/specs/beads-vfx-v11-wave3c-colorwave-and-finale-polish/tasks.md
> - production/specs/beads-vfx-v11-wave3c-colorwave-and-finale-polish/checklist.md
>
> 核心纪律（严守）：
> 1. 严格在 spec.md §4 文件白名单内施工，零新增 src/scripts .ts 文件，零手改 .meta/.scene/.prefab；严守 K-045/K-243，保留工作树内已盲审 PASS 的 WXG-T-1470/1471/1473 与 14 份 Cocos 自动刷新 .meta，严禁触碰仓内并发 WXG-T-1472 等无关脏文件。
> 2. 严守红线：vfx-pool-runner.ts ≤ 320L、新单测 ≤ 300L；view-model.ts 严禁出现 snap.phase（守 §20-3）；vfx-event-coords.ts 重心计算严禁分配数组/对象；双主题 iron-steam.plist 保持预乘 1/771 与整包预算达标。
> 3. 完成后执行 pnpm run framework:sync && pnpm run framework:sync:check、pnpm run check:es5spread、pnpm run check:tasks、pnpm run check:links、pnpm run check:arch（确认本单 0 新增违例）、pnpm run typecheck（披露既有 table-mat-phase1-closeout.test.ts TS6133）、wc -l 核验行数，并运行 T-05 列出的全部 22 套 Vitest，全绿后回填 checklist.md（留 [R] 真机目检未勾）并汇报真实退出码。
> ```

---

## SubTasks（按依赖顺序执行）

### T-01：`color-wave` 锚点改为真实色块重心（`vfx-event-coords.ts`）
- **目标文件**：`games/beads/src/view/vfx-event-coords.ts`
- **具体改法**：
  1. 在 `resolveGameplayVfxDesignCoords` 中为 `ev.kind === 'color-wave'` 增加分支：若 `ev.anchorCol >= 0 && ev.anchorRow >= 0` 取该格中心；否则零分配遍历 `snap.cells` 累加 `!cell.void && cell.color === ev.tier` 格的屏幕坐标均值作为 `ev.x / ev.y`（`cnt === 0` 回落 `boardCx / boardCyDown`）。

### T-02：消除 0.2s 灰条闪跳并升级暖胡桃木浮标（`view-model.ts`）
- **目标文件**：`games/beads/src/view/view-model.ts`
- **具体改法**：
  1. 引入 `WOOD_CONTROL_INK`（`from '../config/wood-palette.js'`）；
  2. `drawBanners` 中 `if (gpuVfxActive && (snap.waveProgress > 0 || snap.subBanner !== ''))`（严禁读取 `snap.phase`）改为暖胡桃木胶囊（`fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.90)`、`stroke: WOOD_CONTROL_INK.goldAccent`、`lineWidth: 2`、文字 `fill: WOOD_CONTROL_INK.contentText`、`font: UI_FONT.panelButton`）；默认 `gpuVfxActive = false` 逐字节不变；
  3. 运行 `pnpm run framework:sync && pnpm run framework:sync:check`。

### T-03：升级 `vfx-pool-runner.ts`（≤ 320L）：去 `color-wave` 大环、过关粒子上移顶拱、蒸汽/第3拍/落点精修
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- **具体改法**：
  1. `impact`：环色改 `st === 'celadon-crackle' ? '#6CC6B5' : blendFlightColorHex(ev.colorHex, manifest.ringProfile.tintHex, 0.45)`，传 `peakAlpha = 0.72`；
  2. `color-wave`：**删除** `460×460` `ring`，保留 `sheen`（`380ms`, `0.45α`）与 6 枚星芒（`d = 85 + (i % 2) * 36`, `320ms`, `0.85α`）；
  3. `iron-finale`：`emitSteam` 升级为 `py + 150 + randFn() * 90`、`0.58, 1.78, 960`、`150, 150`、`0.56α`；Stage 3（与 Stage 0 预览 `s2`）`sheen` 改用 `pal.accentHex` + `0.45α`；Stage 3 8 枚星芒升至 `56, 56`、`560ms`、交替 `pal.accentHex` / `manifest.rimProfile.tintHex`；
  4. `victory-finale`：16 枚侧翼 Quad 水平偏移收为 `70 + randFn() * 95`（保留 `designW * 0.40` 与 `1180 + Math.round(randFn() * 380)`）；`spawnParticlePreset` 将 `isRain` 改为 `const topFinale = presetKey === 'victory-finale' && assets.manifest.finaleTemplate !== 'radial-bloom'` 并锚定 `(0, designH * 0.36)`；
  5. 严守 `wc -l ≤ 320`。

### T-04：柔化 `vfx-ring-dissolve.effect` 与升级双主题 `iron-steam.plist`
- **目标文件**：
  - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
  - `games/beads/cocos/assets/bundles/vfx-classic/particles/iron-steam.plist`
  - `games/beads/cocos/assets/bundles/vfx-sakura/particles/iron-steam.plist`
- **具体改法**：
  1. `vfx-ring-dissolve.effect`：`highlightRgb` 白混权 `0.48 → 0.30`，`finalAlbedo` 中 `innerFilament` 权重 `0.55 → 0.28`；
  2. 双主题 `iron-steam.plist`：`startColorAlpha` `1 → 0.52`、`startParticleSize` `38 → 56`、`finishParticleSize` `96 → 132`、`gravityy` `85 → 120`、`sourcePositionVariancey` `45 → 70`、`particleLifespan` `0.72 → 0.90`（保 `blendFuncSource=1 / blendFuncDestination=771`）。

### T-05：同步 1 处既有字面量断言、新增聚焦测试并跑齐 22 套 Vitest 与静态门禁
- **目标文件**：
  - `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`（仅同步 L227 `0.62, 1.72, 780 → 0.58, 1.78, 960`）
  - 新增 `games/beads/tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts`（≤ 300L）
- **具体改法**：
  1. 新单测覆盖 `spec.md §6` 全部 S1–S5；
  2. 运行全量门禁与 22 套 Vitest：
     - `pnpm run framework:sync:check && pnpm run check:es5spread && pnpm run check:tasks && pnpm run check:links`
     - `pnpm run check:arch`（确认白名单 0 新增违例）
     - `pnpm run typecheck`（披露既有 `table-mat-phase1-closeout.test.ts` TS6133）
     - `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts`
     - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts tests/vfx-quality-governor.test.ts tests/vfx-v11-wave3-finale-and-assets.test.ts tests/vfx-v11-lifecycle-and-dedupe.test.ts tests/vfx-v11-visual-polish.test.ts tests/vfx-v11-core-remake.test.ts tests/vfx-1d-lut-ramp.test.ts tests/vfx-dual-themes-static.test.ts tests/vfx-flight-start-polish.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-m3-full-cutover.test.ts tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts tests/vfx-gpu-foundation-static.test.ts tests/powerup-gpu-vfx-polish.test.ts tests/powerup-gpu-vfx-events.test.ts tests/flow-combo-score-and-tray-fix.test.ts tests/confetti.test.ts tests/flight-fx.test.ts tests/combo-audio-sync.test.ts tests/combo-toast-edge-clamp.test.ts`

---

## Review Fix Queue

> （由独立盲审端 `wxgame-handoff-review` 在发现 P0/P1 时追加 `T-Fix-01..N`；当前为空。）
