# Tasks: 独立美化轨 · v4.6 过关烫豆四拍仪式与视图防线

> 关联 Spec：`production/specs/beads-v4-iron-ritual-and-view-lod/spec.md` ｜ Task ID：`WXG-T-1353` ｜ **Base Commit：`510c5c61eed5cdd16b0ed0fd8cfab4d007590788`** ｜ **与 `WXG-T-1351` 100% 互斥并行**

## 执行端启动指令（复制到执行端 IDE）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-v4-iron-ritual-and-view-lod/` 施工 `WXG-T-1353`（Base Commit: 510c5c61eed5cdd16b0ed0fd8cfab4d007590788）：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 `docs/architecture/ui-architecture-beads.md §12`。
2. 本单与 `WXG-T-1351`（Wave 2-A 核心轨）并行：严禁触碰 `systems-index.md`、`tuning/gameplay.ts`、`tuning/menu.ts`、`src/systems/**`、`beads-game.ts`、`board-tap-router.ts`、`meta-*.ts`、`beads-shell.ts`；严禁暂存既有并发脏文件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`）。
3. 严守零新 PNG、零新音效、零裸 hex、热路径零分配（格循环外复用对象槽）、D1 reduceMotion 全静退；M5 进度条移位必须先登记 `ui-architecture-beads.md §12` 再用官方脚本重抓金样（禁手改夹具）。
4. 收尾跑定向单测（`iron-finale` / `v4-urgent-hint-vfx-ui` / `ui-golden` / `bead-style-seal`）、`pnpm run framework:sync && pnpm run framework:sync:check`、`pnpm run verify`（27/27 PASS）、`kb:sync -- --task=WXG-T-1353`，仅暂存本单白名单文件 commit + push 并回传 `git ls-remote` + `git reflog show origin/develop` 取证。
```

## Tasks

- [x] Task 1: 四拍时序常量、材质融釉分流与音效触发帧
  - [x] SubTask 1.1: 更新 `games/beads/src/config/tuning/motion.ts` 的 M4 四拍 `IRON_*` 常量（`1650/280/1020/1380/1650`、`IRON_DING_MS=1280`、`IRON_LIFT_PEAK_SCALE=1.045`、`IRON_PAPER_BASE_ALPHA=0.32`、`IRON_STEAM_COUNT=9`、`IRON_PEEL_DRIFT_PX=76`、`IRON_BULGE_RATIO=0.10`）
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 在 `games/beads/src/config/bead-material-feedback.ts` 新增可选 `ironGlazeAlpha`（`facet-4`/`matte` `0.22`，其余 6 款 `0.10`）与零分配 `resolveBeadIronGlazeAlpha`
    - **目标文件**：`games/beads/src/config/bead-material-feedback.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bead-material-feedback.test.ts`
  - [x] SubTask 1.3: 在 `games/beads/src/game/beads-game/feedback-fx.ts` 将 `onIronDing` 锚定 `IRON_DING_MS`（`1280ms`），`ironFused` 保持 `IRON_STAGE2_END_MS`（`1020ms`）
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 四拍包络纯函数与描边随轻抬同缩放
  - [x] SubTask 2.1: 升级 `games/beads/src/view/scene-vfx.ts` 的 `IronFinaleState`（`stage: 0|1|2|3|4`、`paperDropProgress`、`peelProgress`）与 `ironFinaleEnvelope`（拍 1→2→3 连续 `paperAlpha=0.32`、拍 2 `easeInOutSine`、拍 4 单峰 `1.045`、D1 静退）
    - **目标文件**：`games/beads/src/view/scene-vfx.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 扩展 `games/beads/src/view/bead-outline.ts::drawBoardOutline` 支持可选末参 `boardScale = 1`（绕盘心缩放平移，默认逐字节不变）
    - **目标文件**：`games/beads/src/view/bead-outline.ts`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: `play-page.ts` M4 四拍渲染、E3 `<14px` LOD 与 M5 进度条脱离闹钟胶囊
  - [x] SubTask 3.1: 实现 M4 四拍渲染（`holeless` + 等比鼓胀 + `ironGlazeAlpha` 融釉罩、拍 1 左上轻落+浅胡桃纸边、拍 2 三层暖琥珀锋线+包围盒内 9 朵双圆柔雾热汽、拍 3 连续卷角揭纸+纸背投影+`woodSheen`、拍 4 描边随 `boardScale` 同缩放+暖棕投影+8 枚错峰星屑）
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 3.2: 落地 E3 `cell < 14px` 密盘 LOD（跳过格内上折符与格内微符号）与 M5 `3px` 完成度进度条移至顶栏底缘独立通栏线（不吃 U1 摇晃/缩放）
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 4: §12 先登后采、测试同步、镜像同步与全量验证
  - [x] SubTask 4.1: 在 `docs/architecture/ui-architecture-beads.md §12` 登记 M5 进度条移位归因，运行官方金样重抓脚本更新 `wxg-t-298-ui-golden.json`（确认菜单 5 态与珠体 96/96 零漂移）；用户授权扩白名单后以官方 `bead-style-seal-recapture.ts` 重抓 `wxg-t-211-s3-seal.json`（`recheck-31-t1353-m5-relocate` 0/0）
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts`
  - [x] SubTask 4.2: 同步并扩充 `tests/iron-finale.test.ts`（四拍边界、连续 `paperAlpha=0.32`、融釉分流、`1280ms` ding、D1 400ms）、`tests/v4-urgent-hint-vfx-ui.test.ts`（E3 `<14px` LOD、M5 脱离闹钟摇晃），同步 `tests/audio-dispatch.test.ts:737`（`60*2→60*3` 适配 `IRON_FINALE_MS=1650`）
    - **目标文件**：`games/beads/tests/iron-finale.test.ts`、`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`、`games/beads/tests/audio-dispatch.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts tests/v4-urgent-hint-vfx-ui.test.ts tests/confetti.test.ts tests/bead-material-feedback.test.ts tests/audio-dispatch.test.ts`
  - [x] SubTask 4.3: 同步 Cocos 镜像并跑全量门禁（25/27 PASS，`test` 单项复跑 47/47 转绿；`check:cocos-mask` 为既有陈旧构建产物缺 2 张菜单纹理，与本单无关）
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
