# Tasks: 阶段 2 感官升级包 D2——暖木卷帘进关轻转场、微动效收口与 48×48 全感官终验

> **执行端启动指令（可直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `my-skills/wxgame-handoff-exec/SKILL.md` 承接 `WXG-T-1294`（2.8d-2 包 D2）：先执行 `git fetch origin && git checkout develop && git pull --ff-only`，完整阅读 `production/specs/beads-phase2-transition-polish-and-perf-verify/{spec,tasks,checklist}.md`，严格在 `spec.md §4` 白名单与 L1–L5 红线内顺序完成 Task 1–7（零改动 `packages/framework/**`、零改 `systems-index.md`、零新增 `src/*.ts`、零改 `.meta`、**零改动任何 UI 金样与封箱夹具**）。完成后跑完 `pnpm run framework:sync`、定向 `vitest`、`beads-ux03-bench.mjs`（含 `C4`）与全量 `pnpm run verify`（26/26 全绿），勾完 `tasks.md` / `checklist.md`（保留 `§4 [R]` 与 `§5` 盲审未勾）并提交推送至 `origin/develop`，回传提交 hash 与工具调用清单触发盲审。

- **Task ID**: `WXG-T-1294` ｜ **Base Commit**: `7764064d`

---

## Task 1：拷入亚麻卷帘贴图 + 补齐 P2-1/P2-2/P2-3（双宿主 4 键 + 崩溃流分保值）
- [ ] **T1.1 · 拷入 `ui_curtain_linen.jpg` 并完成 Cocos + Harness 4 键双登记（含 P2-1）**
  - 目标：`games/beads/cocos/assets/textures/ui_curtain_linen.jpg`、`games/beads/src/config/tuning/dialog.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`tools/scripts/serve-harness.mjs`、`dev/harness/main.ts`
  - 改法：自 `games/beads/design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready/ui_curtain_linen.jpg` 原样拷入 `cocos/assets/textures/`（⛔ 禁止手造 `.meta`）；`DIALOG_CONTENT_TEXTURES` 新增 `curtainLinen: 'bitmap__ui_curtain_linen'`；`beads-blit-carrier.ts` 追加 `curtainLinen` 登记；`serve-harness.mjs` 开放 `/play-assets/` 静态前缀指向 `games/beads/design/art/final/assets/play`；`dev/harness/main.ts::MENU_FILE` 追加 `comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge` / `curtainLinen` 4 键映射。
- [ ] **T1.2 · P2-2 `CrashSnapshot` 保留 `_runFlowScore` + P2-3 注释勘误**
  - 目标：`games/beads/src/game/crash-snapshot.ts`、`games/beads/src/game/beads-game/crash-snapshot-io.ts`、`games/beads/src/game/beads-game.ts`（顺手修正 `gameplay.ts` / `save-schema.ts` / `state.ts` / `clear-panel.ts` 内 `v2.26` 笔误注释为 `v2.27`）
  - 改法：`CrashSnapshot` 新增可选 `runFlowScore?: number`（`CRASH_VERSION` 保持 `1`，缺失/非法降级 `0`，向下取整钳 `[0, SETTLE_SCORE_MAX]`）；`CrashSnapshotHost` 与 `BeadsGame` 完成双向读写接线。
- 验证：`node tools/scripts/check-assets.mjs` & `pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-menu.test.ts tests/dialog-content-play.test.ts tests/crash-snapshot.test.ts`

## Task 2：呈现层常量、零分配纯函数与快照/FX 槽位扩展
- [ ] **T2.1 · 呈现层动效常量与 5 个纯函数**
  - 目标：`games/beads/src/config/tuning/motion.ts`、`games/beads/src/view/scene-vfx.ts`
  - 改法：新增 `LEVEL_ENTER_CURTAIN_MS = 380`、`DESELECT_DROP_MS = 110`、`TRAY_EXPAND_MS = 220`；在 `scene-vfx.ts` 实现零分配 `curtainSlideFraction`、`curtainOverlayAlpha`、`deselectDropLiftRatio`、`trayExpandDisplayHeight`、`trayExpandRowAlpha`。
- [ ] **T2.2 · 快照 FX 分片与 `FeedbackFx` 预分配单槽**
  - 目标：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`
  - 改法：按 `spec.md §3.3` 在 `BeadsSnapshot` 与 `FX_SHARD_FIELDS` 新增 8 个标量字段；在 `FeedbackFx` 新增 `armLevelEnterCurtain`、`armDeselectDrop`、`armTrayExpand` 与推进/投影逻辑；`resetForLevel()` 与 `clearComboPresentations()` 全量清零。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts`

## Task 3：玩法与壳层触发接线（进关卷帘 / 取消缓落 / 托盘抽屉展开）
- [ ] **T3.1 · `BeadsGame` 与 `BeadsShell` 接线**
  - 目标：`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-shell.ts`
  - 改法：`BeadsGame` 公开 `armLevelEnterCurtain()` 并在 `nextLevel()` / `retryLevel()` 装配后调用；`BeadsShell._startLevel` / `_startDaily` / `_startZen` 切入对局后调用 `this.play.armLevelEnterCurtain()`（`init()` 与裸 `goToLevel()` 不触发）；取消盘面/托盘选中且未发生落子/取回时调用 `armDeselectDrop`；`expandTray()` 扩容成功（非崩溃恢复）调用 `armTrayExpand(prevRows)`。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/selection-anchor.test.ts tests/tray-spawner.test.ts`

## Task 4：对局视图渲染（亚麻卷帘 + 110ms 缓落 + 220ms 托盘抽屉）
- [ ] **T4.1 · `play-page.ts` 接入三项表现与 `reduceMotion` 退化**
  - 目标：`games/beads/src/view/play-page.ts`
  - 改法：新增 `drawLevelEnterCurtain`（`drawPlayPage` 末层，左右对称对开 + `curtainLinen` 位图双腿 / 程序化暖亚麻兜底，零裸 hex、不改 `BlitCommand`）；`drawGrid` 与 `drawTray` 接入 `deselectDropKind/Lift` 110ms 缓落；`drawTray` 接入 `trayExpandDisplayHeight` 底板向上展开与新增行 `trayExpandRowAlpha` 左→右错峰淡入；静态默认帧（三项进度均 0）零额外命令。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

## Task 5：`JV-1` 48×48 全感官压测、专项单测与随迁同步
- [ ] **T5.1 · 扩展 `beads-ux03-bench.mjs` `C4` 全感官满载通道并实跑取证**
  - 目标：`tools/scripts/beads-ux03-bench.mjs`
  - 改法：追加 `'C4'` 通道（在 `C3` 基础上叠加 16 冲击环 + 4 槽 Lv4 飘字 + Fever 盘缘 + 4 槽飞钟 + 计时弹跳 + 托盘抽屉展开 + 取消缓落 + 卷帘中点），实跑 `node --expose-gc --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/beads-ux03-bench.mjs --warmup=10 --frames=60` 并将 `SYN-48x48 C4` 读数记录进 `JV-2` 验收卡与回传报告。
- [ ] **T5.2 · 编写专项回归与随迁更新**
  - 目标：`games/beads/tests/phase2-transition-polish-and-perf.test.ts`（新增）、`games/beads/tests/ui-golden-scenes.ts`、`games/beads/tests/dialog-content-menu.test.ts`、`games/beads/tests/dialog-content-play.test.ts`
  - 改法：专项单测覆盖 `spec.md §6` S1–S5（含 `SYN-48x48` 全感官帧预算、`ShellPerfProbe` 60fps 稳态合约、≤1.5Hz 频闪守卫、`reduceMotion` 与 `runFlowScore` 崩溃恢复）；`ui-golden-scenes.ts` 仅 `play` 态推进越过 `LEVEL_ENTER_CURTAIN_MS`（守 11 态金样 0 漂移）；`dialog-content-{menu,play}.test.ts` 扩展 14→15 键并断言 P2-1/D2 4 键双宿主登记。
- 验证：`pnpm --filter @wxgame/beads exec vitest run tests/phase2-transition-polish-and-perf.test.ts tests/dialog-content-menu.test.ts tests/dialog-content-play.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

## Task 6：编写 `JV-2` 2.8 全阶段统一真机终验卡 + 同步镜像与全仓门禁
- [ ] **T6.1 · 落盘 `JV-2`（`WXG-T-1284`）2.8 统一真机终验卡**
  - 目标：`production/qa/beads/phase2-juice-device-acceptance.md`（新增）
  - 改法：整合阶段 2 全部 6 批（包 A / B / C / D0 / D1 / D2）真机多端验收表（iOS / Android / 鸿蒙）：Cocos `.meta` 导入核对（4 张新图）、7 条新 ElevenLabs SFX 听感表、短震舒适度、无广告位 12 槽托盘点选、四阶心流/关卡分/飞钟弹跳、卷帘/缓落/抽屉展开、`reduceMotion` 全关停、世界观五问护栏与 `JV-1 C4` 压测基线摘录。
- [ ] **T6.2 · 同步镜像与全仓 26/26 验证**
  - 运行 `pnpm run framework:sync` → `pnpm run framework:sync:check` → `node tools/scripts/check-assets.mjs` → `pnpm run typecheck` → `pnpm run verify`，要求 **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**。

## Task 7：勾选清单并提交推送
- [ ] 勾选本文件 Task 1–6 与 `checklist.md §1–§4`（保留 `§4 [R]` 与 `§5` 盲审收口未勾）。
- [ ] 核对 `git status -s` 严守白名单（⛔ 不夹带 `information.json`），`git commit`（禁 `--no-verify`）→ `git fetch origin` → `git push origin develop`，回传提交 hash、`C4` 压测读数与工具调用清单触发盲审。

---

## Review Fix Queue
*(由盲审端在发现缺陷时追加 `T-Fix-01..N`，当前为空)*
