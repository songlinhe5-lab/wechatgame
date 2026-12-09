# Tasks: 对话框统一样式模版 · 包 1（DialogTemplate 契约、动效、遮罩与 Harness 预览）

> 关联 Spec：`production/specs/beads-dialog-template-kit/spec.md` ｜ Task ID：`WXG-T-1217`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-template-kit/`：
1. 完整阅读 `production/specs/beads-dialog-template-kit/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045` / `K-052` / `K-186` / `K-253` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()、view 中禁用 `phase ===` 命名防触发 `check:arch §20-3`）；不得触碰 `§5 Out of Scope` 及工作树 3 个预存脏件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；完成后同步 Cocos 镜像（`pnpm run framework:sync`）、生成 Harness 预览截图（`node tools/scripts/capture-dialog-template-preview.mjs` 落 `temp/dialog-template-preview/`，⛔ 不入库）、运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单与截图文件路径。
```

## Tasks

- [ ] Task 1: 模版配置常量、外壳原语扩展与路由遮罩进度支持
  - [ ] SubTask 1.1: 扩展 `games/beads/src/config/tuning/dialog.ts`
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`
    - **具体改法**：按 `spec.md §3.1` 新增类型与冻结常量 `DIALOG_BUTTON_ROW`、`DIALOG_SHORT_HEIGHT_CANDIDATES`、`DIALOG_PRESETS`（`tall` / `medium` / `short`）、`DIALOG_SCRIM`、`DIALOG_MOTION`；既有 `DIALOG_CLOSE`、`DialogTitleKey`、`DIALOG_TITLE_TEXTURES`、`DIALOG_TITLE_BOX` 逐字保留零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck`
  - [ ] SubTask 1.2: 向后兼容扩展 `games/beads/src/view/dialog-shell.ts`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：按 `spec.md §3.2` 给 `drawDialogPlate` 增可选末参 `fx?: BlitFx`（未传时调用 5 参 `builder.blit` 零变化），给 `drawDialogClose` 增可选末参 `geo?: ModalFrameGeometry`（省略或 `scale === 1` 时零变化，缩放期同比缩放 `visual` 与 `arm`），新增 `dialogTitleFill(palette)` 返回 `palette.clearTitleInk`。⛔ 严禁从 `dialog-shell.ts` 导入 `dialog-template.ts`（保持 DAG 无环）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`
  - [ ] SubTask 1.3: 扩展 `games/beads/src/ui/ui-root.ts` 的 `UiRoute.scrimProgress`
    - **目标文件**：`games/beads/src/ui/ui-root.ts`
    - **具体改法**：按 `spec.md §3.3` 新增可选 `scrimProgress?: () => number`，`UiRoot.draw` 在 `{route.name}:scrim` 注入前乘以 `clamp01(scrimProgress())`（缺省恒 `1`，`<= 0` 跳过容器）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-root.test.ts tests/modal-scrim-layer.test.ts`

- [ ] Task 2: 实现 `DialogTemplate` 统一模版层与公共导出
  - [ ] SubTask 2.1: 新建 `games/beads/src/view/dialog-template.ts`
    - **目标文件**：`games/beads/src/view/dialog-template.ts`
    - **具体改法**：按 `spec.md §3.4` 实现：
      - `computeDialogLayout` + `resetDialogLayoutCache`（按 `liveDesignHeight()` 失效并缓存；正确算 `plate`、`titleCenter`、`closeCenter/closeHit`、`content` 与 0/1/2/3 钮 `visual/hit`）；
      - `sampleDialogMotion` + `DIALOG_MOTION_IDLE`（复用 `@wxgame/framework` 的 `Easings.easeOutBack`/`easeInQuad`/`easeOutQuad`，形参名用 `modalState` 避开 `§20-3` 正则，支持 `reduceMotion` 零缩放退化与 `out` 复用零分配）；
      - `dialogFrameGeometry`（支持 `scale > 1` 轻微过冲与 `out` 复用）；
      - `hitTestDialogTemplate`（静止态单源命中，返回预冻结常量零分配）；
      - `dialogRouteScrim` 与 `dialogPlateFx`（模块级预建 `nineSliceFx`）；
      - `drawDialogTemplate`（模块级复用缓冲零分配，`try/finally` 保障 `clip`/`unclip` 与 `setAlpha`/`resetAlpha` 严格配对，全部子件走 `frameX/frameY/frameLen/frameFont` 守 K-186）。
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck && pnpm run check:arch && pnpm run check:es5spread`
  - [ ] SubTask 2.2: 在 `games/beads/src/index.ts` 导出公共模版契约
    - **目标文件**：`games/beads/src/index.ts`
    - **具体改法**：补充 `export * from './config/tuning/dialog.js'`、`export * from './view/dialog-shell.js'`、`export * from './view/dialog-template.js'`（确保无同名冲突）。
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 3: 补齐单测、金样零漂移校验与 Cocos 镜像同步
  - [ ] SubTask 3.1: 新建 `games/beads/tests/dialog-template.test.ts`
    - **目标文件**：`games/beads/tests/dialog-template.test.ts`
    - **具体改法**：完整覆盖 `spec.md §6` Scenario 1–6：
      - 三档几何、0/1/2/3 钮宽距与热区无重叠、缓存同引用与 `setLiveDesignHeight` 失效重建；
      - `showClose = false` 零叉渲染与命中穿透到 `content`、`hitTestDialogTemplate` 优先序与常量同引用；
      - `sampleDialogMotion` 各相位数值（`opening` 过冲 >1、前半 alpha 满、`closing` 收至 0.92、`open` 原引用、`reduceMotion` 恒 `scale=1`）+ K-186 全元素缩放同轴断言；
      - `dialogRouteScrim` + `UiRoot.draw` 常规/轻量两档与动态 `scrimProgress`（0 / 0.5 / 1 / 缺省）；
      - 位图已注册（长板无 fx / 中短板带 nineSlice fx 且无双投影）与未注册（纸面板回退）+ 默认标题色 `palette.clearTitleInk`；
      - 边界与异常安全（`closed`/`progress=0` 零命令、极端 `heightOverride`、`drawContent` 抛错仍配对 `unclip`/`resetAlpha`、`buttons` 长度不匹配安全截断）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts tests/dialog-shell.test.ts tests/ui-root.test.ts tests/modal-frame.test.ts tests/modal-scrim-layer.test.ts tests/dialog-center.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 3.2: 同步 Cocos 脚本镜像并校验
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 同步 `dialog.ts`、`dialog-shell.ts`、`dialog-template.ts`、`ui-root.ts`、`index.ts` 到 Cocos 镜像目录，并用 `framework:sync:check` 核验零漂移。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`

- [ ] Task 4: Harness 模版交互预览页与 Playwright 750×1334 实图截图
  - [ ] SubTask 4.1: 新建 `dev/harness/dialog-template-preview.ts` 并接入 `dev/harness/main.ts`
    - **目标文件**：`dev/harness/dialog-template-preview.ts`、`dev/harness/main.ts`
    - **具体改法**：
      - 当 URL 含 `?game=beads&dialogPreview=<preset>` 时挂载预览层（无此参数时 `main.ts` 行为 100% 不变）；
      - 复用真实 `Canvas2DRenderer`、`menuRegistry`（加载真实 `ui_dialog_bg_tall@2x.png` / `ui_dialog_bg_short@2x.png` 位图）与 `ModalLifecycle`；
      - 内置 9 个命名预设：`tall-0`（装扮馆 2×2 卡示例）、`tall-2`（长板+双钮）、`medium-2`（确认解锁 4 珠+名称+提示+双钮）、`medium-3`（中板+三钮）、`short-380`、`short-404`、`short-404-framed`、`short-440-framed`、`short-404-light`；
      - 悬浮调试条支持一键切换预设、0/1/2/3 钮、右上叉开关、内容凹槽框开关、遮罩 0.5/0.3、内容安全区红虚线框开关、以及「重播弹入 / 弹出」实时观摩 Q 弹动效；挂 `window.__beads.dialogPreview`（含 `ready` 标志与 `setPreset(name)` 方法）供截图脚本同步。
    - **验证命令**：`node tools/scripts/serve-harness.mjs --build-only`
  - [ ] SubTask 4.2: 新建 `tools/scripts/capture-dialog-template-preview.mjs` 并导出审阅截图
    - **目标文件**：`tools/scripts/capture-dialog-template-preview.mjs`
    - **具体改法**：参考 `tools/scripts/carrier-bench.mjs` 的 Playwright 解析与本地 harness 服务，视口 `750×1334`（隐藏调试条 `?dialogPreview=<preset>&chrome=0`），等真实木牌位图加载完毕后逐张截图到 gitignored `temp/dialog-template-preview/<preset>.png`（共 9 张，覆盖长/中/短三档与短模版 380/404/440 无框&带框对比 + 遮罩 0.3/0.5 对比）。运行脚本确认 9 张 PNG 均非空有效。
    - **验证命令**：`node tools/scripts/capture-dialog-template-preview.mjs && ls -lh temp/dialog-template-preview/`

- [ ] Task 5: 全量门禁验收与回报整理
  - [ ] SubTask 5.1: 跑全量门禁并回填 `checklist.md`
    - **目标文件**：`production/specs/beads-dialog-template-kit/tasks.md`、`production/specs/beads-dialog-template-kit/checklist.md`
    - **具体改法**：依次运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run verify`，确认工作树仅含白名单文件（未触碰 3 个预存脏件），勾选 `checklist.md` 并回传工具调用清单 + `temp/dialog-template-preview/*.png` 路径供用户审阅。
    - **验证命令**：`pnpm run typecheck && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2
- Task 5 depends on Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
