# Tasks: 四道具 GPU 真机锚定、零偏色、粒型爆发与体验抛光

> 关联 Spec：`production/specs/beads-powerup-gpu-vfx-polish-and-sync/spec.md` ｜ Task ID：`WXG-T-1458`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-powerup-gpu-vfx-polish-and-sync/`（前置确认 WXG-T-1456 与 WXG-T-1457 均已完成）：
1. 完整阅读 `production/specs/beads-powerup-gpu-vfx-polish-and-sync/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、Cocos 相对导入无 `.js` 后缀、禁止裸 `wx.`、禁止 `Math.random()`、禁止 `cc_spriteTexture`、禁 `config/tuning.js` barrel）；不得触碰 `§5 Out of Scope` 与并发脏文件（`K-045`）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run cocos:check && pnpm run check:es5spread && pnpm run check:arch` 与定向 vitest，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 坐标锚定纯函数与 2D 因果弧线保留
  - [x] SubTask 1.1: 新增 `games/beads/src/view/powerup-vfx-coords.ts`（≤ 140L，直连 `config/tuning/*.js`）
    - **目标文件**：`games/beads/src/view/powerup-vfx-coords.ts`
    - **具体改法**：按 `spec.md §3.1` 实现原地覆写、零分配 `resolvePowerupVfxDesignCoords(ev, snap, designH)`，覆盖 `windowRestore` / `randomRestore` / `trayRestore` / `hourglass` 四道具锚点、矩形/半径换算与 `yDown = designH - yUp` 翻转。
    - **验证命令**：`pnpm run typecheck && pnpm run framework:sync`
  - [x] SubTask 1.2: GPU 退让门保留 2D `drawSwapArcs` 因果弧线
    - **目标文件**：`games/beads/src/view/play-page/powerup/vfx-burst.ts`、`games/beads/src/view/play-page/draw-powerup-band.ts`
    - **具体改法**：按 `spec.md §3.4`，`drawIronBurstAccent` 与 `drawSieveBurstAccent` 增加可选参数 `gpuPowerupVfxActive = false`，为 `true` 时跳过重叠面片/星屑但保留 `drawSwapArcs`；`drawBrushPowerupFx` 始终绘制 `drawSwapArcs`；严守 `draw-powerup-band.ts` ≤ 490L。
    - **验证命令**：`wc -l games/beads/src/view/play-page/draw-powerup-band.ts && pnpm --filter @wxgame/beads exec vitest run tests/powerup-v2-aiming-and-smart-vfx.test.ts`

- [x] Task 2: 材质零偏色与 `VfxPoolRunner` 能力扩展
  - [x] SubTask 2.1: 材质 `tintColor` / `secondaryColor` 置纯白
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`
    - **具体改法**：按 `spec.md §3.2`，`_rebuildMaterials` 将 `matDissolve`、`matLite`、`matRimFlow` 的 `tintColor` / `secondaryColor` 统一置纯白 `Color.WHITE`，默认色由 `vfx-pool-runner.ts` 喂入 `slot.sprite.color`。
    - **验证命令**：`pnpm run cocos:check`
  - [x] SubTask 2.2: `VfxPoolRunner` 支持 `delayMs`、`widthPx/heightPx`、`quadrant`、`curveLiftPx`
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
    - **具体改法**：按 `spec.md §3.5` 扩展 `QuadSlot` 与 `spawnPowerupSlot`（延迟期 `node.active = false`，矩形未传复位 `64×64`，支持象限切图与二次贝塞尔弯弧）；在 `spawnEventQuad` 默认色喂入 `manifest` 主题色；严守 ≤ 340L 与零热路径分配。
    - **验证命令**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts && pnpm run cocos:check`

- [x] Task 3: 四道具 M2 粒型爆发抛光与 `BeadsBootstrap` 全量联动
  - [x] SubTask 3.1: 升级 `powerup-gpu-fx.ts` 接入真实矩形、弯弧、象限粒型、`ParticleSystem2D` 预设与沙漏延迟起爆
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`
    - **具体改法**：按 `spec.md §3.5` 扩展 `PowerupGpuSpawnSpec` 与 `PowerupGpuFxHost.spawnParticlePreset`；四道具分别触发 `iron-steam`/`combo-burst`/`impact`/`color-wave` 粒子池，熨贴片按 `rectW×rectH` 贴合，扫豆刷与沙漏带 `curveLiftPx`，沙漏全屏波传 `delayMs: 240`。
    - **验证命令**：`pnpm run cocos:check`
  - [x] SubTask 3.2: `BeadsVfxDirector` 与 `BeadsBootstrap` 主题 / `reduceMotion` / 宽屏高度 / T0 / 坐标全联动
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`、`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
    - **具体改法**：按 `spec.md §3.3`，导演新增 `setDesignSize(w, h)` 并向 `PowerupGpuFxHost` 暴露 `spawnParticlePreset`（严守 ≤ 260L）；`BeadsBootstrap` 缓存并增量同步 `themeId` / `reduceMotion` / `liveDesignHeight()`，转发前调用 `resolvePowerupVfxDesignCoords`，`gpuPowerupVfxActive` 增加 `tier > 0` 守卫。
    - **验证命令**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-director.ts && pnpm run cocos:check`

- [x] Task 4: 聚焦单测、镜像同步与门禁自验
  - [x] SubTask 4.1: 新增 `games/beads/tests/powerup-gpu-vfx-polish.test.ts`（≤ 360L）
    - **目标文件**：`games/beads/tests/powerup-gpu-vfx-polish.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 5 场景（坐标锚定+Y翻转、`drawSwapArcs` 保留、零偏色断言、Bootstrap 联动与 T0 守卫、沙漏 `delayMs` 与粒型预设/壳层静态红线）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-gpu-vfx-polish.test.ts tests/powerup-gpu-vfx-events.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-dual-themes-static.test.ts tests/vfx-quality-governor.test.ts tests/vfx-gpu-foundation-static.test.ts`
  - [x] SubTask 4.2: 镜像同步与全静态门禁复检
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（脚本生成）
    - **具体改法**：确认零 `.js` 后缀违例、零新增裸 `wx.`、`powerup-vfx-coords.ts.meta` 留 `[R]` 待编辑器签发。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run cocos:check && pnpm run check:es5spread && pnpm run check:arch`

## Task Dependencies

- 本单强依赖 `WXG-T-1456` 与 `WXG-T-1457`
- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P0 - 契约破坏 / 并发覆写 / 超体量红线]**
  - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`
  - **具体修改要求**：回退或剥离并发会话于 12:51 混入的 8 格合图、`cat_paw_64`、`matRingFrost`/`matRimFrost`/`matGlazeSheen` 与 `WARM_SEC`/`FROST_SEC` 改动，使文件恢复到 `WXG-T-1458` 契约口径：`_rebuildMaterials` 中 `matDissolve`、`matLite` 的 `tintColor` 以及 `matRimFlow` 的 `tintColor` / `secondaryColor` 均严格置纯白 `Color.WHITE`，文件行数严格控制在 `≤ 280L`（满足 `spec.md §2 / §3.2` 与 `vfx-theme-manifest.test.ts` 硬上限）。若 8 格/冰裂材质属后续独立单，请在其独立分支/任务单提交，勿污染本单。
  - **验证命令**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts && pnpm --filter @wxgame/beads exec vitest run tests/powerup-gpu-vfx-polish.test.ts tests/vfx-theme-manifest.test.ts`

- [x] `T-Fix-02` **[P0 - 越界依赖 / 并发污染]**
  - **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
  - **具体修改要求**：移除并发会话于 12:53 混入的白名单外依赖 `import { resolveGameplayVfxDesignCoords } from './game/view/vfx-event-coords'`（第 36 行）及 `else { resolveGameplayVfxDesignCoords(ev, snap, designH); }` 分支（第 212–214 行），恢复仅调用 `resolvePowerupVfxDesignCoords(ev, snap, designH)`，避免按本单白名单提交后产生缺模块与 TS2339 编译断裂。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-gpu-vfx-polish.test.ts && git diff HEAD -- games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
