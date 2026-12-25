# Tasks: 《拼豆》提示与动效 v3 与双层引导框架落码

> 关联 Spec：`production/specs/beads-hint-v3-tutorial-and-vfx/spec.md` ｜ Task ID：`WXG-T-1428`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-hint-v3-tutorial-and-vfx/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：存在未勾选 `T-Fix-*` 时先修复再继续未完任务。
3. 严守 `spec.md §4` 白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 `palette`/`wood-palette`、禁 `Math.random()`）；新切片直连 `config/tuning/<subfile>.js`（禁 barrel）；不触碰 `§5 Out of Scope`；需改白名单外文件先停下回报。
4. 按依赖逐项完成 `## Tasks`，每项跑通定向单测后勾选 `[x]`；收尾执行 `pnpm run framework:sync`、官方 `tests/ui-golden-capture.ts`（如有帧漂移并登记 `§12`）、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 与 `pnpm run verify`，更新 `checklist.md` 并回传工具调用清单。
```

## Tasks

- [x] Task 1: Layer A 强引导导演（`TutorialDirector` + 存档/CRDT 4 字段 + Scene 1/3/4/4B + `tutorial-spotlight.ts`）
  - [x] SubTask 1.1: 新建纯状态机与存档 4 字段兼容迁入
    - **目标文件**：`games/beads/src/systems/tutorial-director.ts`、`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/meta-state/shop-inventory.ts`、`games/beads/src/game/cloud-sync/crdt-merge.ts`
    - **具体改法**：实现单槽优先级互斥、同局最多 1 次、模式屏蔽、4 个扁平布尔字段（老档默认 `false`）与 CRDT 合并（或集语义）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts`
  - [x] SubTask 1.2: 接入 Scene 1（7 步连片闭环 / `1000ms` 步 1 / 落豆后开表）、Scene 3（无视广告位首次限免扩槽）、Scene 4（卡关前拦截 / 效果落地后扣次）、Scene 4B（`≤15s` 且有沙漏）与 `tutorial-spotlight.ts`
    - **目标文件**：`games/beads/src/view/tutorial-spotlight.ts`、`games/beads/src/systems/onboarding.ts`、`games/beads/src/game/beads-game/{board-interaction-coordinator,powerup-coordinator,run-flow-coordinator,run-flow-ops,input-router,snapshot-projection,step-hint-coordinator}.ts`、`games/beads/src/game/state/play.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：冻表走 `_freezeTotalSec` 补偿；Scene 1 步 4 气泡翻上；暗区连点 ≥2 次脉冲提示；整场完成才落档
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts`

- [x] Task 2: Layer B 常驻正反馈（Scene 5 落钟叠加轻标 + Toast 28px 去重 + 外框猫爪四向泡）
  - [x] SubTask 2.1: 实现 Scene 5 每次加时落钟弹跳/数字金闪/时钟下轻标（`1200ms` 原地合并累加）与 Toast `bold 28px` + 同文案去重续命
    - **目标文件**：`games/beads/src/view/toast-view.ts`、`games/beads/src/config/tuning/motion-feedback.ts`、`games/beads/src/game/beads-game/run-flow-ops.ts`、`games/beads/src/game/beads-shell/menu-start-coordinator.ts`、`games/beads/src/view/play-page/draw-hud.ts`、`games/beads/src/ui/ui-root.ts`
    - **具体改法**：零堆分配、不冻表、不遮挡操作
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts`
  - [x] SubTask 2.2: 升级 `drawCatPawSpotlightBubble` 为外框猫爪浮雕 + 四向大尾针（`up/down/left/right`）并接 `MENU_TEXTURES.catPawBubble9s`
    - **目标文件**：`games/beads/src/view/progressive-ui.ts`、`games/beads/src/view/meta-menu.ts`、`games/beads/src/config/tuning/menu-textures.ts`
    - **具体改法**：撤除行内猫爪图标；估宽改用 `estimateLabelWidth`；缺图走程序化外框猫爪浮雕降级腿
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts`

- [x] Task 3: 棋盘提示与四大动效重做 + 5 枚 9-slice 注册
  - [x] SubTask 3.1: 挡路豆覆盖式单色蓝圆框 + 定位环全圆形去 `source=0` + `LOCATE_CUTOUT_SCALE = 1.30`
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/overlays-locate.ts`、`games/beads/src/config/tuning/motion-flight.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game/feedback-fx/powerup-locate-fx.ts`
    - **具体改法**：挡路豆撤 `liftPx` 位移；迁移并移除 `source=0` 旧单环分支
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-ui.test.ts`
  - [x] SubTask 3.2: 连击 4 档牌面与 36 槽火星粒子池 + 同频告急闹钟（背板静止）+ `180ms` 错填抖动 + 180 槽空中烟花礼花 + 18 条 `24px` 详情提示
    - **目标文件**：`games/beads/src/config/{detail-tips,wood-palette}.ts`、`games/beads/src/config/tuning/{dialog,motion-hint}.ts`、`games/beads/src/view/ui-theme.ts`、`games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/view/play-page/{shared,draw-hud,draw-combo-vfx}.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`、`games/beads/src/view/scene-vfx/{ui-motion-and-hints,finale-and-confetti}.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`dev/harness/main.ts`
    - **具体改法**：严格使用模块级预分配 `Float32Array` 粒子池与黄金比/黄金角确定性轨迹（零 `Math.random()`、零分配）；登记 5 枚新 9-slice 键且缺图全走高保真程序化降级腿
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts tests/meta-level-detail.test.ts tests/v4-urgent-hint-vfx-ui.test.ts tests/flow-combo-score-and-tray-fix.test.ts`

- [x] Task 4: 聚焦测试、镜像同步、金样重抓与全量门禁
  - [x] SubTask 4.1: 新增聚焦单测 `tutorial-director.test.ts` 与 `hint-v3-vfx.test.ts`（各 ≤400L）并随迁既有受影响断言
    - **目标文件**：`games/beads/tests/tutorial-director.test.ts`、`games/beads/tests/hint-v3-vfx.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部正常、边界、异常及 `LEVELS[0]` 连片簇不变式
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts tests/hint-v3-vfx.test.ts`
  - [x] SubTask 4.2: 同步框架镜像、官方 `ui-golden-capture.ts` 重抓（如有帧变化）并登记 `ui-architecture-beads.md §12`，跑通全量门禁
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：禁止手改夹具 JSON；确认 `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` / `verify` 全绿
    - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（共享部分快照字段）
- Task 3 depends on Task 1（`overlays-locate` / `draw-hud` 无冲突串行合入）
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
