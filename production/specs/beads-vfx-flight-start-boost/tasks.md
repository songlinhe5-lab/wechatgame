# WXG-T-1466 任务拆解与施工指引（`beads-vfx-flight-start-boost`）

- **Task ID**: `WXG-T-1466`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `68378b26eb4f53b79f185b25e0862d146c4d1e98`
- **Spec**: `production/specs/beads-vfx-flight-start-boost/spec.md`
- **Checklist**: `production/specs/beads-vfx-flight-start-boost/checklist.md`

---

## 1. 任务清单

### T-01 调优 `vfx-pool-runner.ts`（发射率修复 + 丝带放大 + 闪光与随弧彗星头光核 + 回收宽限）
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- **改动要点**：
  1. `QuadSlot` 增加 `upArcOnly: boolean`；`_createQuadPool` 初始化 `upArcOnly: false`；`_activateQuad` 与 `spawnEventQuad` 内 `emit` 末尾增加可选参数 `upArcOnly = false` 并赋值 `slot.upArcOnly = upArcOnly`。
  2. `_tickQuadArray`：当 `slot.curveLiftPx !== 0` 时，按 `slot.upArcOnly` 分流纯向上控制点 `(sx+ex)*0.5, (sy+ey)*0.5 + curveLiftPx` 与既有法向偏移控制点。
  3. `spawnRibbonArc`：将峰值透明钳制由 `Math.min(0.72, peakAlphaMul)` 提升为 `Math.min(0.86, peakAlphaMul)`。
  4. `spawnEventQuad`（`flight-start` 分支）：
     - `bw0 = Math.min(32, Math.max(22, cell * 0.62)) * batch.ribbonWidthMul`；
     - `spawnRibbonArc(..., Math.min(0.86, 0.80 * mp.alphaMul), 0.80, 0.30, true)`；
     - 起飞闪光（`batch.emitLaunchFlash`）：`0.50 → 1.35`, `120ms`, `cell * 1.45 * mp.flashScale`, `'outExpo'`；
     - 随弧彗星头光核（`batch.emitLaunchFlash || batch.emitTrailParticles`）：`q('flight-start', sL.x, sL.y, eL.x, eL.y, 0.85, 1.15, dur, 1, 'particle', false, pal.flashHex, cell * 1.25 * mp.flashScale, cell * 1.25 * mp.flashScale, del, lift, 'softGlow', 0, 0, 0, 0, 'outQuad', true)`。
  5. `spawnParticlePreset`：提前计算 `followArc`，设 `ps.emissionRate = followArc ? Math.max(40, Math.round(count / Math.max(0.08, arcDurMs * 0.001))) : Math.max(4, count * 2.2)`。
  6. `_tickPsArray`：随弧粒子回收宽限由 `s.durationMs + 360` 调整为 `s.durationMs + 640`。
- **硬约束**：整文件行数必须严格 **≤ 320 行**（当前 311 行，建议控制在 312–315 行）。

### T-02 调优双主题 `flight-trail.plist`
- **目标文件**：
  - `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`
  - `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`
- **改动要点**：严格按 `spec.md §3.2` 数值表更新两份 `.plist` 的 14 个参数键，保留原有色彩、旋转、混合模式及 XML 结构；不触碰 `.meta`。

### T-03 更新并补强单元测试
- **目标文件**：`games/beads/tests/vfx-flight-start-polish.test.ts`
- **改动要点**：
  1. 更新双主题 `flight-trail.plist` 数值断言以对齐 `spec.md §3.2`。
  2. 新增/更新针对 `WXG-T-1466` 的回归断言：
     - `followArc = true` 时 `ps.emissionRate >= 40` 且等于 `Math.max(40, Math.round(count / Math.max(0.08, arcDurMs * 0.001)))`；非 `followArc` 保持 `Math.max(4, count * 2.2)`；
     - `followArc` 粒子在 `dur + 400ms` 仍未截断、在 `dur + 640ms` 后完成回收；
     - 单飞 `flight-start` 同时激活起飞闪光（`120ms`）与随弧彗星头光核（`upArcOnly = true` 纯向上贝塞尔轨迹，中点高度与丝带/粒子一致），且丝带宽度/峰值透明达到新区间；
     - 批量 6 珠连飞时，次珠不叠加彗星头光核。

### T-04 门禁验收与台账回填
- **必跑验证命令**：
  ```bash
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts
  pnpm --filter @wechatgame/beads test -- \
    tests/vfx-flight-start-polish.test.ts \
    tests/vfx-dual-themes-static.test.ts \
    tests/vfx-m3-full-cutover.test.ts \
    tests/vfx-workshop-classic-lab.test.ts \
    tests/vfx-1d-lut-ramp.test.ts \
    tests/vfx-m4-wiring-and-sakura-atlas.test.ts \
    tests/vfx-powerup-gpu-burst.test.ts \
    tests/vfx-gpu-foundation.test.ts
  pnpm run typecheck
  pnpm run check:es5spread
  pnpm run framework:sync:check
  pnpm run check:tasks
  pnpm run check:links
  ```
- 回填 `checklist.md`（保留 `[R]` 真机目检项为未勾）、`production/TASKS.md` 与 `production/TASKS-DETAIL.md` 状态为 `🔄 待人工验收 [R]`。

---

## 2. 执行端启动指令（可直接复制粘贴至执行 IDE）

```text
请严格按规格包 `production/specs/beads-vfx-flight-start-boost/{spec,tasks,checklist}.md` 执行任务 `WXG-T-1466`（轻量单域微调）。

核心约束：
1. 仅允许修改白名单内 4 个业务/测试文件（`vfx-pool-runner.ts`、双主题 `flight-trail.plist`、`vfx-flight-start-polish.test.ts`）以及结单台账/checklist；严禁改动白名单外任何文件（仓内存在既有未提交脏文件，严禁还原、暂存或触碰，遵守 K-045/K-243）。
2. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts` 必须严格保持 ≤ 320 行，零新增 `.ts`，零手工改 `.meta`，零 `Math.random`。
3. 完成 T-01 ~ T-03 后，跑齐 T-04 全部 8 套 GPU VFX 单测与 5 项静态门禁（含 `wc -l`），回填 `checklist.md` 与 `production/TASKS.md` / `production/TASKS-DETAIL.md`（状态标为 `🔄 待人工验收 [R]`，留真机目检项由人工勾核），最后汇总结果。
```

---

## Review Fix Queue

> 盲审未开始；若盲审发现 P0/P1 缺陷，将由盲审轨按 `T-Fix-01..N` 写入本节。
