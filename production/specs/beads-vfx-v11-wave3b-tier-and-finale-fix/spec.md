# Spec — 《千面拼豆》光效 v1.1 真机 T0 双轨撕裂修复、2D 彩纸退让与烫豆横幅/礼花优化

- **Feature**: `beads-vfx-v11-wave3b-tier-and-finale-fix`
- **Task ID**: `WXG-T-1473`
- **Target**: `games/beads`（Governor 档位与 P90 策略 + `BeadsBootstrap` T0 互斥 + `view-model`/`play-binding`/`beads-shell` 2D 退让与烫豆浮标 + `vfx-pool-runner` 礼花侧翼环抱）
- **Orchestration Mode**: 轻量单域（承接工作树内已二次盲审 PASS 的 Wave 2 `WXG-T-1470` + Wave 3 `WXG-T-1471`；基于 `SVID_20261229_163905_1.mp4` 真机实拍取证，用户拍板 **选项 A**）
- **Base Commit**: `242732dce71a1fbd6a8361decc6948521d49639a`
- **Authoritative Sources**:
  - `games/beads/design/art/specs/vfx-design-principles.md`（v1.1，§5 / §6 / §8）
  - `games/beads/src/config/vfx-events.ts`（`VFX_TIER_BUDGETS` / `VFX_GOVERNOR_TUNING`）
  - 知识库必读：`K-045`（脏工作树隔离）、`K-243`（存量红只报不修）、`K-224`（并发台账不混提）

## 上下文读取预算声明（`WXG-T-1400`）

执行端必读文件总估算约 **14k tokens**（远低于 60k 阈值）：
- `games/beads/src/config/vfx-events.ts`（L70–145，~1.5k tok）
- `games/beads/src/systems/vfx-quality-governor.ts`（L95–265，~3.0k tok）
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（L155–175 & L220–245，~1.2k tok）
- `games/beads/src/view/view-model.ts`（L55–145 & L305–346，~2.8k tok）
- `games/beads/src/ui/play-binding.ts`（L1–77，~1.5k tok）
- `games/beads/src/game/beads-shell.ts`（L380–400，~0.6k tok）
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（L165–190，~0.8k tok）
- `games/beads/tests/vfx-quality-governor.test.ts`（L105–155 & L225–267，~2.0k tok）

---

## §1 真机实拍根因与本单目标（选项 A）

在 `SVID_20261229_163905_1.mp4` 真机验证中发现 1 个架构级 P0 根因 Bug 与 2 项独立视觉细节：

1. **P0 根治真机误降 `T0` 与「T0 下 2D 复活 + GPU 照发」双轨撕裂**：
   - `resolveStaticVfxTier` 原先对 `!probe.webgl2` 一刀切返回 `0`（而微信小游戏大量机型走 WebGL1，且本仓自定义 `.effect` 已实证在 WebGL1 流畅运行），加之 `p90DowngradeThresholdMs = 22` / `p90ConsecutiveWindows = 2` 对真机录屏/缩放抖动过严，导致真机锁死或秒降 `T0`；
   - 一旦落入 `T0`，`BeadsBootstrap.gpuPowerupVfxActive` 返回 `false`（复活全部 2D 兜底：褐色斜棍 `ironBandQuad`、0.32 厚白纸、2px 细白冲击环），而 `BeadsBootstrap` 的 `VFX_EVENT_BUS_TOPIC` 回调未拦 `d.tier <= 0`，导致 **GPU 与 2D 同时双画**，同时 `T0` 截断了 `color-wave`、`vfx-ring-dissolve`、`allowRimFlow` 与 80% 粒子；
   - 本单修复 WebGL1 封顶 `T2`（不杀成 `T0`）、放宽 P90 降档阈值为 `32ms / 3 连续窗`，并在 `BeadsBootstrap` 事件总线加 `d.tier <= 0` 互斥守卫，确保任意档位均**零双轨重叠**。
2. **P1 退让过关 2D 杂色碎纸（`drawConfetti`）**：
   - `view-model.ts` 中 `buildBeadsView` 的 36 枚远处 `drawConfetti(..., false)` 与 `buildPhasePanel` `clear` 相位的 8 枚近处 `drawConfetti(..., true)` 在 `gpuPowerupVfxActive === true` 时退让给 GPU `victory-finale` 礼花，消除红绿蓝 2D 小纸条与暖金 GPU 礼花混杂。
3. **P1 烫豆期间「过关！」横幅退让上移 + 过关外圈礼花侧翼环抱**：
   - `drawBanners` 在 `gpuVfxActive && snap.waveProgress > 0` 期间不再在 `y = 700` 画 200px 全宽深灰幕布腰斩向日葵与热浪，改为在盘面上方净空带画紧凑暖胡桃浮标胶囊（默认 `gpuVfxActive = false` 逐字节不变）；
   - `vfx-pool-runner.ts` 微调 `victory-finale` 左右礼花炮口与滞空，让 16 枚礼花清晰环抱结算木牌左右两侧与顶部。

---

## §2 架构红线与既有约束

1. **零新增 `src/` 与 `scripts/` `.ts` 文件**（防 L1 `.meta` 债）；禁止手改 `.scene`/`.prefab`/`.meta`。
2. **严守模块行数与棘轮红线**：
   - `vfx-pool-runner.ts` **≤ 320 行**（当前 318L，0 新增行）
   - `vfx-events.ts` **≤ 500 行**（当前 491L，0 新增行）
   - `beads-shell.ts` **严守 0 行增量**（仅修改 L389 单行，不得抬高行数）
3. **守既有契约**：
   - `BeadsBootstrap.ts` 保持 `get gpuPowerupVfxActive(): boolean { return this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0; }` 逐字不变（满足 `powerup-gpu-vfx-polish.test.ts` & `vfx-m3-full-cutover.test.ts` 既有锚点）；
   - `buildBeadsView` / `buildPhasePanel` / `drawBanners` / `renderPlayPanel` 在缺省 `gpuPowerupVfxActive = false` 下与修改前**逐字节完全等价**（保 `ui-golden*.test.ts` 与 `confetti.test.ts` 零漂移）。
4. **K-045 / K-243 工作树隔离**：严禁触碰/还原/暂存仓内既有并发脏文件（`WXG-T-1472` 等），并完整保留工作树内已盲审 PASS 的 `WXG-T-1470`、`WXG-T-1471` 及 14 份 Cocos 自动刷新 `.meta`。

---

## §3 接口与数值契约

### 3.1 Governor 降档与 WebGL1 策略（`vfx-events.ts` & `vfx-quality-governor.ts`）

1. **`games/beads/src/config/vfx-events.ts`（`VFX_GOVERNOR_TUNING`）**：
   - `p90DowngradeThresholdMs`: `22` → **`32`**（避免 30fps / 录屏 / 轻微 GC 抖动误触发降档）；
   - `p90ConsecutiveWindows`: `2` → **`3`**（连续 3 个 30 帧窗 ≈ 3 秒持续 > 32ms 才降 1 档）。
2. **`games/beads/src/systems/vfx-quality-governor.ts`（`resolveStaticVfxTier`）**：
   - 删除原先位于高分屏检测之前的 `if (!probe.webgl2) return 0;`；
   - 保留 `maxTextureSize < 4096`、`highDpiPixelThreshold`（`tier <= 2` 时减 1）、`historicalDowngradeStreak >= 2` 的既有扣分逻辑；
   - 在上述扣分之后、`return clampTier(tier);` 之前补 WebGL1 封顶：`if (!probe.webgl2) tier = Math.min(tier, 2);`（旗舰机 `benchmarkLevel >= 40` 在 WebGL1 下仍得 `T2`，中端机 `25..39` 得 `T2` 或高分屏 `T1`，低端机 `< 15` 与 `reduceMotion` 仍落 `T0`）。

### 3.2 `BeadsBootstrap.ts` T0 总线互斥守卫

- 保持 `get gpuPowerupVfxActive(): boolean` 仍为 `return this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0;`；
- 在 `onInit` 的 `VFX_EVENT_BUS_TOPIC` 监听回调中，将：
  `if (!d || !d.isReady) return;`
  升级为：
  `if (!d || !d.isReady || d.tier <= 0) return;`
- 语义闭环：`tier > 0` ⇒ GPU 独家渲染 + 2D 全量退让；`tier === 0` ⇒ 2D 兜底独家渲染 + 主局 GPU 事件总线静默（`VfxLab` 直调 `d.emit()` 不受影响）。

### 3.3 2D 彩纸退让与烫豆顶部浮标（`view-model.ts` / `play-binding.ts` / `beads-shell.ts`）

1. **`games/beads/src/view/view-model.ts`**：
   - `buildBeadsView`：
     - `const gpuVfxActive = options?.gpuPowerupVfxActive === true;`
     - `if (!gpuVfxActive) drawConfetti(builder, snap, false);`
     - `drawBanners(builder, snap, palette, gpuVfxActive);`
   - `buildPhasePanel(builder, snap, palette, name, gpuPowerupVfxActive = false)`：
     - `case 'clear'`：`drawClearPanel(builder, snap, palette); if (!gpuPowerupVfxActive) drawConfetti(builder, snap, true);`
   - `drawBanners(builder, snap, palette, gpuVfxActive = false)`：
     - 当 `gpuVfxActive && snap.waveProgress > 0`（烫豆仪式期间）：
       - 计算顶部净空锚点：`const pillW = 240, pillH = 56;`、`const topLimit = liveDesignHeight() - 210;`、`const pillY = Math.min(topLimit, Math.max(snap.gridTop + 44, liveDesignHeight() - 260));`
       - 画 1 个圆角暖胡桃胶囊 `builder.rect((DESIGN_W - pillW) / 2, pillY - pillH / 2, pillW, pillH, { fill: withAlpha(palette.bannerBackdrop, 0.72), stroke: withAlpha(palette.woodSheen, 0.75), lineWidth: 1.5, radius: pillH / 2 })` + 居中文字 `builder.text(DESIGN_W / 2, pillY, snap.banner, { fill: palette.bannerText, font: bodyFont(snap.largeText, 'title'), align: 'center', baseline: 'middle' })`（若 `bodyFont` 无 `'title'` 键，改用 `UI_FONT.title` 或 `UI_FONT.section`，须复用已有字体常量不造裸字号），随后直接 `return;` —— 彻底避免 `y = 700` 全宽 200px 灰条腰斩向日葵与热浪；
     - 其余情况（`!gpuVfxActive` 或非烫豆横幅）保持原 200px 逻辑 100% 不变。
2. **`games/beads/src/ui/play-binding.ts`**：
   - `renderPlayPanel(play, builder, name, gpuPowerupVfxActive = false)` 透传 `gpuPowerupVfxActive` 到 `buildPhasePanel`。
3. **`games/beads/src/game/beads-shell.ts`（0 行增量）**：
   - 仅修改 L389：`panel: (b, name) => renderPlayPanel(this.play, b, name, options.isGpuPowerupVfxActive?.() === true),`。

### 3.4 过关外圈礼花侧翼环抱微调（`vfx-pool-runner.ts` ≤ 320L）

- 在 `ev.kind === 'victory-finale'` 中（保持 0 新增行）：
  - `edgeX = Math.round(designW * 0.40)`（原 `0.44`，向木牌左右两侧微收）；
  - `baseY = Math.round(-designH * 0.02)`、`sy = baseY + randFn() * (designH * 0.28)`（覆盖弹窗腰部至肩部）；
  - 上抛终点 `sy + 185 + randFn() * 165`（原 `240 + 180`，防止过快冲出顶栏）；
  - 滞空时长 `1180 + Math.round(randFn() * 380)`（原 `1080 + 340`），延长飘落仪式感。

---

## §4 文件变更白名单（Hard Whitelist）

### 允许修改
1. `games/beads/src/config/vfx-events.ts`（+ Cocos 镜像）
2. `games/beads/src/systems/vfx-quality-governor.ts`（+ Cocos 镜像）
3. `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
4. `games/beads/src/view/view-model.ts`（+ Cocos 镜像）
5. `games/beads/src/ui/play-binding.ts`（+ Cocos 镜像）
6. `games/beads/src/game/beads-shell.ts`（+ Cocos 镜像，**严守 0 行增量**）
7. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（**严守 ≤ 320L**）
8. `games/beads/tests/vfx-quality-governor.test.ts`（仅同步已追认的 WebGL1 封顶 `2` 与 `32ms / 3 windows` 2 处断言）

### 允许新增
9. `games/beads/tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts`（≤ 300L 聚焦测试）

### 允许更新（自检与台账）
10. `production/specs/beads-vfx-v11-wave3b-tier-and-finale-fix/{checklist,tasks}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`

### 严格禁止触碰
- ⛔ 禁止新增任何 `src/`/`scripts/` `.ts` 文件，禁止手改 `.scene`/`.prefab`/`.meta`；
- ⛔ 禁止改动 `overlays-finale.ts`、Shader、PNG、`.plist`、`vfx-director.ts`、`vfx-theme-loader.ts`、`systems-index.md §3`；
- ⛔ 禁止触碰、暂存或还原仓内并发脏文件（`WXG-T-1472` 等），并保留工作树内 `WXG-T-1470` / `WXG-T-1471` 改动。

---

## §5 Out of Scope

1. 不重绘任何合图 PNG、LUT 或 `.plist`（Wave 3 已盲审 PASS）。
2. 不改动 `VfxTierBudget`（T0–T3 四个预算档本身的字段数值不变）。
3. 不改动 `ui-golden` 金样本（默认 `gpuPowerupVfxActive = false` 逐字节兼容）。

---

## §6 验收场景（WHEN / THEN）

- **S1（WebGL1 不锁 T0 + P90 合理放宽）**：
  - `resolveStaticVfxTier({ benchmarkLevel: 45, webgl2: false, screenWidth: 412, screenHeight: 915, pixelRatio: 3 })` 返回 **`2`**（T2）；
  - `resolveStaticVfxTier({ benchmarkLevel: 30, webgl2: false, screenWidth: 375, screenHeight: 812, pixelRatio: 2 })` 返回 **`2`**（T2）；
  - `resolveStaticVfxTier({ benchmarkLevel: 10, webgl2: false })` 仍返回 **`0`**；`reduceMotion: true` 仍返回 **`0`**；
  - `VFX_GOVERNOR_TUNING.p90DowngradeThresholdMs === 32` 且 `p90ConsecutiveWindows === 3`：连续 2 个 `25ms` 窗**不降档**；连续 3 个 `35ms` 窗才降 1 档。
- **S2（`BeadsBootstrap` T0 互斥无双画）**：
  - `BeadsBootstrap.ts` 同时保留 `this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0` 与 `VFX_EVENT_BUS_TOPIC` 回调的 `d.tier <= 0` 早退守卫。
- **S3（2D 彩纸退让 + 金样零漂移）**：
  - `buildBeadsView(..., { gpuPowerupVfxActive: true })` 在 `confettiProgress = 0.4` 时 **0 枚 2D `drawConfetti` 多边形**；缺省 `options` 或 `false` 时完整保留 36 枚；
  - `buildPhasePanel(..., 'clear', true)` **0 枚前景 2D 彩纸多边形**；默认 `false` 保留前景彩纸。
- **S4（烫豆期间横幅上移浮标）**：
  - `buildBeadsView(..., { gpuPowerupVfxActive: true })` 在 `banner = '过关！'` 且 `waveProgress = 0.5` 时，**无 `h = 200` 全宽灰幕布**，改为在盘面上方（`y > snap.gridTop` 或 `y >= liveDesignHeight() - 260`）输出 1 枚宽 `240` 高 `56` 圆角胶囊 + `'过关！'` 文字；`gpuPowerupVfxActive = false` 时仍输出原 `y = 700, h = 200` 幕布。
- **S5（礼花侧翼与全量门禁）**：
  - `vfx-pool-runner.ts ≤ 320L` 且包含 `designW * 0.40` 与 `1180 + Math.round(randFn() * 380)`；
  - `framework:sync:check`、`check:es5spread`、`check:tasks`、`check:links`、`check:arch`（本单 0 新增违例）及全部 19 套 Vitest（含 `vfx-quality-governor`、`confetti`、`ui-golden` 与新测）全绿。
