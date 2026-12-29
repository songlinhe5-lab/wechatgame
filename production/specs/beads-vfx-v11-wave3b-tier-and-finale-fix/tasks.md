# Tasks — `WXG-T-1473`（`beads-vfx-v11-wave3b-tier-and-finale-fix`）

> **一键复制给执行端 IDE（Trae / Qoder / Cursor / CodeBuddy）的启动指令**：
> ```text
> 请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1473（beads-vfx-v11-wave3b-tier-and-finale-fix：修复真机 T0 双轨撕裂、2D 彩纸退让与烫豆横幅/礼花优化）。
>
> 请先完整阅读以下规划三件套：
> - production/specs/beads-vfx-v11-wave3b-tier-and-finale-fix/spec.md
> - production/specs/beads-vfx-v11-wave3b-tier-and-finale-fix/tasks.md
> - production/specs/beads-vfx-v11-wave3b-tier-and-finale-fix/checklist.md
>
> 核心纪律（严守）：
> 1. 严格在 spec.md §4 文件白名单内施工，零新增 src/scripts .ts 文件，零手改 .meta/.scene/.prefab；严守 K-045/K-243，保留工作树内已盲审 PASS 的 WXG-T-1470/WXG-T-1471 及 14 份 Cocos 自动刷新 .meta，严禁触碰仓内并发 WXG-T-1472 等无关脏文件。
> 2. 严守行数/棘轮红线：vfx-pool-runner.ts ≤ 320L、vfx-events.ts ≤ 500L、beads-shell.ts 严守 0 行增量（仅改 L389 单行）；保持 BeadsBootstrap.ts 的 `this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0` 逐字不变；默认 gpuPowerupVfxActive=false 路径与改前逐字节一致（零金样漂移）。
> 3. 完成后执行 pnpm run framework:sync && pnpm run framework:sync:check、pnpm run check:es5spread、pnpm run check:tasks、pnpm run check:arch（确认本单 0 新增违例）、pnpm run typecheck（披露既有 table-mat-phase1-closeout.test.ts TS6133）、wc -l 核验行数，并运行 T-05 列出的全部 19 套 Vitest，全绿后回填 checklist.md（留 [R] 真机目检未勾）并汇报真实退出码。
> ```

---

## SubTasks（按依赖顺序执行）

### T-01：修复 WebGL1 封顶与 P90 降档阈值（`vfx-events.ts` & `vfx-quality-governor.ts`）
- **目标文件**：
  - `games/beads/src/config/vfx-events.ts`
  - `games/beads/src/systems/vfx-quality-governor.ts`
- **具体改法**：
  1. `vfx-events.ts`：`VFX_GOVERNOR_TUNING.p90DowngradeThresholdMs` 由 `22` 改为 `32`，`p90ConsecutiveWindows` 由 `2` 改为 `3`；
  2. `vfx-quality-governor.ts`：`resolveStaticVfxTier` 中移除位于 `maxTextureSize`/`highDpi` 之前的 `if (!probe.webgl2) return 0;`，改为在所有扣分项计算完毕后、`return clampTier(tier);` 之前执行 `if (!probe.webgl2) tier = Math.min(tier, 2);`。

### T-02：`BeadsBootstrap.ts` 补齐 `T0` 总线互斥守卫
- **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- **具体改法**：
  1. 保持 `get gpuPowerupVfxActive(): boolean` 逐字不变；
  2. 在 `onInit` 的 `VFX_EVENT_BUS_TOPIC` 回调入口将 `if (!d || !d.isReady) return;` 改为 `if (!d || !d.isReady || d.tier <= 0) return;`，确保 `T0` 退回 2D 兜底时主局总线绝不再叠发 GPU 特效。

### T-03：2D 彩纸退让与烫豆期间「过关！」上移浮标（`view-model.ts` / `play-binding.ts` / `beads-shell.ts`）
- **目标文件**：
  - `games/beads/src/view/view-model.ts`
  - `games/beads/src/ui/play-binding.ts`
  - `games/beads/src/game/beads-shell.ts`（**严守 0 行增量**）
- **具体改法**：
  1. `view-model.ts`：
     - `buildBeadsView`：`const gpuVfxActive = options?.gpuPowerupVfxActive === true;`，`if (!gpuVfxActive) drawConfetti(builder, snap, false);`，`drawBanners(builder, snap, palette, gpuVfxActive);`；
     - `buildPhasePanel` 新增末位可选参数 `gpuPowerupVfxActive = false`，`case 'clear'` 中 `if (!gpuPowerupVfxActive) drawConfetti(builder, snap, true);`；
     - `drawBanners` 新增末位可选参数 `gpuVfxActive = false`：当 `gpuVfxActive && snap.waveProgress > 0` 时，在盘面上方净空带画紧凑暖胡桃圆角胶囊（`240×56`, `radius=28`, `pillY = Math.min(liveDesignHeight() - 210, Math.max(snap.gridTop + 44, liveDesignHeight() - 260))`，`fill: withAlpha(palette.bannerBackdrop, 0.72)`，`stroke: withAlpha(palette.woodSheen, 0.75)`，`lineWidth: 1.5`）+ 居中 `snap.banner` 文字（复用既有 `UI_FONT` 常量），并直接返回；默认 `gpuVfxActive = false` 逐字节保持原样；
  2. `play-binding.ts`：`renderPlayPanel(play, builder, name, gpuPowerupVfxActive = false)` 透传至 `buildPhasePanel`；
  3. `beads-shell.ts`：仅将 L389 改为 `panel: (b, name) => renderPlayPanel(this.play, b, name, options.isGpuPowerupVfxActive?.() === true),`（0 行增量）；
  4. 运行 `pnpm run framework:sync && pnpm run framework:sync:check`。

### T-04：微调 `victory-finale` 侧翼礼花环抱（`vfx-pool-runner.ts` ≤ 320L）
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- **具体改法**：
  1. 在 `victory-finale` 中将 `edgeX` 由 `0.44` 微收至 `0.40`、`baseY` 由 `-0.04` 调至 `-0.02`、`sy` 纵向散布由 `0.24` 扩至 `0.28`、上抛增量由 `240 + randFn() * 180` 调为 `185 + randFn() * 165`、滞空时长由 `1080 + 340` 调为 `1180 + 380`；
  2. 严守 `wc -l ≤ 320`（0 新增行）。

### T-05：同步既有 Governor 断言、新增聚焦测试并跑齐 19 套 Vitest 与门禁
- **目标文件**：
  - `games/beads/tests/vfx-quality-governor.test.ts`（仅同步 WebGL1 封顶 `2` 与 `32ms / 3 windows` 2 处断言）
  - 新增 `games/beads/tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts`（≤ 300L）
- **具体改法**：
  1. 在 `vfx-v11-wave3b-tier-and-finale-fix.test.ts` 覆盖 `spec.md §6` 全部 S1–S5；
  2. 运行全量门禁与 19 套定向 Vitest：
     - `pnpm run framework:sync:check`
     - `pnpm run check:es5spread && pnpm run check:tasks && pnpm run check:links`
     - `pnpm run check:arch`（确认本单白名单 0 新增违例）
     - `pnpm run typecheck`（披露既有 `table-mat-phase1-closeout.test.ts` TS6133）
     - `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/src/config/vfx-events.ts games/beads/src/game/beads-shell.ts games/beads/tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts`
     - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts tests/vfx-quality-governor.test.ts tests/vfx-v11-wave3-finale-and-assets.test.ts tests/vfx-v11-lifecycle-and-dedupe.test.ts tests/vfx-v11-visual-polish.test.ts tests/vfx-v11-core-remake.test.ts tests/vfx-1d-lut-ramp.test.ts tests/vfx-dual-themes-static.test.ts tests/vfx-flight-start-polish.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-m3-full-cutover.test.ts tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts tests/vfx-gpu-foundation-static.test.ts tests/powerup-gpu-vfx-polish.test.ts tests/powerup-gpu-vfx-events.test.ts tests/flow-combo-score-and-tray-fix.test.ts tests/confetti.test.ts tests/ui-golden.test.ts`

---

## Review Fix Queue

> （由独立盲审端 `wxgame-handoff-review` 在发现 P0/P1 时追加 `T-Fix-01..N`；当前为空。）
