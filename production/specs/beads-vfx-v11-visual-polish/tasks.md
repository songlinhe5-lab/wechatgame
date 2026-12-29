# Tasks — `beads-vfx-v11-visual-polish`（`WXG-T-1468`）

> 执行前请先阅读 `production/specs/beads-vfx-v11-visual-polish/spec.md`，严守 §4 白名单、零新增 `src/`/`scripts/` `.ts` 与 `.meta`、`vfx-pool-runner.ts ≤ 320L` 及 K-045 脏树隔离。

## 执行端启动指令（可直接复制给 Trae / Qoder / Cursor / CodeBuddy）

```text
请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1468（beads-vfx-v11-visual-polish，真机录屏 4 项视觉拔高）。

请先阅读规划三件套：
- production/specs/beads-vfx-v11-visual-polish/spec.md
- production/specs/beads-vfx-v11-visual-polish/tasks.md
- production/specs/beads-vfx-v11-visual-polish/checklist.md

核心纪律（务必严守）：
1. 严格限定 spec.md §4 文件白名单，零新增 src/scripts `.ts` 文件，零手工改 `.meta`/`.plist`/`.effect`；严守 K-045/K-243，禁止触碰、暂存或还原仓内无关脏文件。
2. 原地重绘 `atlas_classic_512x256.png` 仅允许改动 `ribbonBrush` 格 `(128,128,128×128)`，其余 7 格一像素不动；`gen-vfx-sakura-atlas8.py` 升级 4px 安全边与厚实 `ribbonBrush`；两分包严格守住预算（classic ≤ 52KB / sakura ≤ 50KB）。
3. 严守 `vfx-pool-runner.ts ≤ 320L`、零 `Math.random()`、零 `.js` Cocos 相对后缀、零裸 `wx.`/`tt.`、零主题 ID 硬编码。
4. 完成后运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run check:es5spread`、`pnpm run check:tasks`、`pnpm run check:arch`、`pnpm run typecheck` 及全部 10 套定向 Vitest，全部验证后回填 `checklist.md`（保留 `[R]` 真机目检未勾）与台账状态为 `🔄 待人工验收 [R]`。
```

---

## Task Dependencies

`Task 1 (双主题 ribbonBrush 合图重绘)` + `Task 2 (Classic flight-trail 切 sparkle)` → `Task 3 (vfx-pool-runner.ts 4 项回调与修复)` → `Task 4 (像素/契约单测与全门禁)`

---

## Task 1：重制双主题 8 格合图的 `ribbonBrush` 厚度与 4px 安全边
- **目标文件**：
  - `tools/scripts/patch-vfx-classic-ribbon.py`（新建）
  - `tools/scripts/gen-vfx-sakura-atlas8.py`
  - `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
  - `games/beads/cocos/assets/bundles/vfx-sakura/atlas_sakura_512x256.png`
- **动作**：
  1. 编写确定性脚本 `tools/scripts/patch-vfx-classic-ribbon.py`（零 `random`，仅 `numpy + Pillow`）：
     - 读入 `atlas_classic_512x256.png` 转为 RGBA，**逐像素保留其余 7 格**，仅重绘 `(128, 128, 128×128)` `ribbonBrush` 格：`rib_y = exp(-(v*v)*4.2)`、`core = exp(-(v*v)*14.0)`、水平端 `|u| ∈ [0.74, 0.94]` 柔顺渐隐、四周 `4px` 绝对透明 + RGB 外溢防黑边、暖金底边 + 乳金亮芯；FASTOCTREE `colors=192` 量化写回并打印有效厚度占比与新字节数。
  2. 运行 `python3 tools/scripts/patch-vfx-classic-ribbon.py`。
  3. 更新 `tools/scripts/gen-vfx-sakura-atlas8.py`：
     - `finalize_cell` 四周透明安全边由 `2px` 改为 `4px`；
     - `ribbonBrush` 改为 `rib_y = np.exp(-(v * v) * 4.5)`、`rib_core = np.exp(-(v * v) * 14.0)`（中心柔粉白亮芯 + 饱满樱粉承色羽边）。
  4. 运行 `python3 tools/scripts/gen-vfx-sakura-atlas8.py`。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts`。

## Task 2：Classic `flight-trail` 颗粒切换至 `sparkle` 四角星芒
- **目标文件**：
  - `games/beads/src/config/vfx-theme-manifest.ts`
  - `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`
- **动作**：
  1. 将 `DEFAULT_CLASSIC_MANIFEST.presets['flight-trail'].slot8` 改为 `'sparkle'`。
  2. 将 `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json` 中 `presets['flight-trail'].slot8` 改为 `"sparkle"`（`vfx-sakura` 保持 `"secondarySprite"` 不动）。
  3. 运行 `pnpm run framework:sync` 同步镜像。
- **验证**：`pnpm run framework:sync:check` + `pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-manifest.test.ts`。

## Task 3：`vfx-pool-runner.ts` 4 项回调、避让与首帧 alpha 修复（≤ 320L）
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- **动作**：
  1. `presetSlotFor8Atlas`：`'flight-trail'` 默认回落改为 `'sparkle'`（显式 `slot8` 优先）。
  2. `flight-start`：
     - `bw0` 回调至 `Math.min(34, Math.max(24, cell * 0.66)) * batch.ribbonWidthMul`；
     - Quad 空气余韵微尘改读 `const trailSlot: VfxSpriteSlotKey = manifest.presets['flight-trail'].slot8 ?? 'sparkle';`，槽位使用 `i % 2 === 0 ? 'sparkle' : trailSlot`。
  3. `impact` 首帧 `softGlow` 闪点：尺寸改为 `cell * 1.12`，时长改为 `75`，末尾传入 `upArcOnly = false, peakAlpha = 0.54`。
  4. `combo` 主环：尺寸改为 `const cDiam = Math.round(cell * 3.1)`，时长改为 `260`，末尾传入 `peakAlpha = 0.62`。
  5. `_activateQuad`：写入初始颜色时乘 `peakAlpha`：`const c = parseHexColor(colorHex, this._tmpColor); c.a = Math.max(1, Math.min(255, Math.round(255 * peakAlpha))); slot.sprite.color = c;`；并在 `clearActiveSlots` 的 `clrQ` 中复位 `s.peakAlpha = 1; s.upArcOnly = false;`。
  6. 确认 `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts ≤ 320`。
- **验证**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（≤ 320）。

## Task 4：像素/契约专项单测、全门禁自验与台账回填
- **目标文件**：
  - `games/beads/tests/vfx-v11-visual-polish.test.ts`（新建，≤ 300L）
  - `games/beads/tests/vfx-flight-start-polish.test.ts`（仅同步更新 `bw0` 断言）
  - `production/specs/beads-vfx-v11-visual-polish/checklist.md`
  - `production/TASKS.md`、`production/TASKS-DETAIL.md`
- **动作**：
  1. 新建 `vfx-v11-visual-polish.test.ts`，覆盖 spec §6 S1–S3（含使用纯 Node `zlib.inflateSync` 解码两张 PNG 校验 `ribbonBrush` 有效厚度占比 `[48%, 68%]` 与四周 `4px` 全透明、Classic `flight-trail.slot8 === 'sparkle'` / Sakura `=== 'secondarySprite'`、`vfx-pool-runner.ts ≤ 320L` 与 4 项回调/首帧 alpha 修复静态契约）。
  2. 更新 `vfx-flight-start-polish.test.ts` 中 `bw0` 断言为 `Math.min(34, Math.max(24, cell * 0.66)) * batch.ribbonWidthMul`。
  3. 运行同步与全部门禁：
     ```bash
     pnpm run framework:sync
     pnpm run framework:sync:check
     wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/tests/vfx-v11-visual-polish.test.ts
     pnpm run check:es5spread
     pnpm run check:tasks
     pnpm run check:arch
     pnpm run typecheck
     pnpm --filter @wxgame/beads exec vitest run \
       tests/vfx-v11-visual-polish.test.ts \
       tests/vfx-v11-core-remake.test.ts \
       tests/vfx-flight-start-polish.test.ts \
       tests/vfx-theme-manifest.test.ts \
       tests/vfx-m3-full-cutover.test.ts \
       tests/vfx-workshop-classic-lab.test.ts \
       tests/vfx-m4-wiring-and-sakura-atlas.test.ts \
       tests/vfx-gpu-foundation-static.test.ts \
       tests/vfx-dual-themes-static.test.ts \
       tests/powerup-gpu-vfx-polish.test.ts
     ```
  4. 回填 `checklist.md` 自动项（保留 `[R]` 真机目检未勾）及 `production/TASKS.md` / `production/TASKS-DETAIL.md` 状态为 `🔄 待人工验收 [R]`。

---

## Review Fix Queue

> 盲审未开始；若盲审发现 P0/P1 缺陷，将由盲审轨按 `T-Fix-01..N` 写入本节。
